using Microsoft.EntityFrameworkCore;
using System.Diagnostics;
using System.Security.Cryptography;

public sealed record ShiftRequest(string Recipient, string[] Items, string Comment);
public static class Operations
{
    public static void MapOperations(this RouteGroupBuilder api)
    {
        api.MapPost("/rooms/{id}/handover", async (string id, ShiftRequest shift, Store db, HttpContext c) =>
        {
            var e = c.Me(); await db.Access(e, id);
            if (e.Role == "staff" || shift.Recipient == e.Id || !await db.Members.AnyAsync(m => m.RoomId == id && m.Person == shift.Recipient && db.Users.Any(u => u.Id == m.Person && u.Active)))
                throw new Fault("denied", 403);
            if (shift.Items is not { Length: > 0 and <= 100 } || await db.Tasks.CountAsync(x => x.RoomId == id && x.Status != "done" && shift.Items.Contains(x.Id)) != shift.Items.Length)
                throw new Fault("conflict", 409);
            db.Handover.Add(new() { Author = e.Id, RoomId = id, Recipient = shift.Recipient, Items = shift.Items, Comment = shift.Comment.Clean(500) });
            db.Notify(e, "handover", id); return Results.NoContent();
        });
        api.MapPost("/handover/{id}/accept", async (string id, Store db, HttpContext c) =>
        {
            var e = c.Me(); var shift = await db.Handover.SingleOrDefaultAsync(x => x.Id == id && x.Recipient == e.Id) ?? throw new Fault("denied", 403);
            await db.Access(e, shift.RoomId);
            shift.Accepted ??= DateTime.UtcNow;
            db.Notify(e, "accepted", shift.RoomId); return Results.NoContent();
        });
        api.MapPost("/rooms/{id}/upload", Upload);
        api.MapGet("/files/{id}", async (string id, HttpContext c, Store db) =>
        {
            var note = await db.Notes.SingleOrDefaultAsync(x => x.Id == id && !x.Removed) ?? throw new Fault("denied", 403);
            await db.Access(c.Me(), note.RoomId);
            var blob = await db.Blobs.SingleOrDefaultAsync(x => x.Id == id && x.Status == "clean") ?? throw new Fault("blocked", 403);
            return Results.File(blob.Content, "application/octet-stream", note.FileName);
        });
    }
    static async Task<IResult> Upload(string id, HttpContext c, Store db)
    {
        var e = c.Me(); await db.Access(e, id);
        var room = await db.Rooms.SingleAsync(x => x.Id == id);
        if (room.Kind == "channel" && room.Owner != e.Id) throw new Fault("denied", 403);
        if (!c.Request.HasFormContentType || c.Request.ContentLength is null or > 21100000) throw new Fault("format");
        var form = await c.Request.ReadFormAsync(c.RequestAborted);
        if (form.Files.Count != 1 || form.Files[0].Length is <= 0 or > 20971520) throw new Fault("format");
        var file = form.Files[0];
        var name = Path.GetFileName(file.FileName.Replace('\\', '/')).Clean(140);
        if (name.Any(char.IsControl) || name.Contains('\u202e')) throw new Fault("format");
        using var content = new MemoryStream();
        await file.CopyToAsync(content, c.RequestAborted);
        var bytes = content.ToArray();
        var type = Path.GetExtension(name).ToLowerInvariant() switch
        {
            ".pdf" when bytes.AsSpan().StartsWith("%PDF-"u8) => "application/pdf",
            ".jpg" or ".jpeg" when bytes.AsSpan().StartsWith(new byte[] { 255, 216, 255 }) => "image/jpeg",
            ".png" when bytes.AsSpan().StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }) => "image/png",
            _ => throw new Fault("format")
        };
        if (type != file.ContentType) throw new Fault("format");
        var key = form["key"].ToString().Clean(80);
        var hash = Convert.ToHexString(SHA256.HashData(bytes));
        var prev = await db.Notes.SingleOrDefaultAsync(x => x.RoomId == id && x.Author == e.Id && x.Key == key);
        if (prev != null)
        {
            if (prev.Fingerprint != hash || prev.FileName != name) throw new Fault("conflict", 409);
            return Results.Ok(new { prev.Id });
        }
        var note = new Note { RoomId = id, Seq = ++room.Last, Author = e.Id, Body = name, Key = key, Fingerprint = hash, FileName = name, FileType = type, Locale = e.Language };
        db.Notes.Add(note); db.Blobs.Add(new() { Id = note.Id, Content = bytes });
        db.Notify(e, "file", id); return Results.Ok(new { note.Id });
    }
}
public sealed class FileChecks(IServiceScopeFactory scopes, ILogger<FileChecks> log) : BackgroundService
{
    static async Task<bool> Scan(Blob file, string name, CancellationToken ct)
    {
        if (!OperatingSystem.IsWindows()) return false;
        var exe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Windows Defender", "MpCmdRun.exe");
        if (!File.Exists(exe)) return false;
        var target = Path.Combine(Path.GetTempPath(), "aeris-" + Guid.NewGuid().ToString("N") + Path.GetExtension(name));
        try
        {
            await File.WriteAllBytesAsync(target, file.Content, ct);
            using var scan = Process.Start(new ProcessStartInfo(exe)
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                ArgumentList = { "-Scan", "-ScanType", "3", "-File", target }
            })!;
            using var timer = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timer.CancelAfter(TimeSpan.FromSeconds(60));
            await scan.WaitForExitAsync(timer.Token);
            if (scan.ExitCode != 0 || !File.Exists(target)) return false;
            var scanned = await File.ReadAllBytesAsync(target, ct);
            return file.Content.SequenceEqual(scanned);
        }
        finally { File.Delete(target); }
    }
    protected override async Task ExecuteAsync(CancellationToken token)
    {
        while (!token.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<Store>();
                var file = await db.Blobs.FirstOrDefaultAsync(x => x.Status == "checking", token);
                if (file != null)
                {
                    var note = await db.Notes.FindAsync([file.Id], token);
                    if (note?.FileName == null) db.Blobs.Remove(file);
                    else
                    {
                        file.Status = "blocked";
                        try { if (await Scan(file, note.FileName, token)) file.Status = "clean"; }
                        catch (Exception ex) { log.LogWarning("File remains quarantined {Kind}", ex.GetType().Name); }
                        var sender = await db.Users.SingleAsync(x => x.Id == note.Author, token);
                        db.Notify(sender, "scan", note.RoomId);
                    }
                    await db.SaveChangesAsync(token);
                }
            }
            catch (Exception ex) when (!token.IsCancellationRequested) { log.LogWarning("Scanner retry {Kind}", ex.GetType().Name); }
            await Task.Delay(1500, token);
        }
    }
}

