using Microsoft.EntityFrameworkCore;
using System.Diagnostics;
using System.Text.Json;
using System.Text.RegularExpressions;

public interface ITranslationProvider
{
    bool Available { get; }
    Task<string?> Translate(string text, string source, string target, CancellationToken ct);
}
public sealed class LocalTranslator(IConfiguration options) : ITranslationProvider, IDisposable
{
    readonly string? python = options["AERIS_PYTHON"], script = options["AERIS_SCRIPT"], model = options["AERIS_MODEL"];
    public bool Available => File.Exists(python) && File.Exists(script) && File.Exists(Path.Combine(model ?? "", "model.bin"));
    Process? child;
    public async Task<string?> Translate(string text, string source, string target, CancellationToken ct)
    {
        if (!Available) return null;
        if (child == null || child.HasExited)
        {
            var info = new ProcessStartInfo(python!) { CreateNoWindow = true, UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true };
            info.ArgumentList.Add(script!); info.ArgumentList.Add(model!);
            info.Environment.Clear();
            foreach (var key in new[] { "SystemRoot", "TEMP", "TMP", "PATH", "HOME", "USERPROFILE" }) info.Environment[key] = Environment.GetEnvironmentVariable(key);
            info.Environment["PYTHONUTF8"] = "1";
            child = Process.Start(info)!;
        }
        try
        {
            await child.StandardInput.WriteLineAsync(JsonSerializer.Serialize(new[] { source, target, text }));
            return JsonSerializer.Deserialize<string>(await child.StandardOutput.ReadLineAsync(ct) ?? "null");
        }
        catch { Dispose(); throw; }
    }
    public void Dispose() { if (child is { HasExited: false }) child.Kill(); child?.Dispose(); child = null; }
}
public static class Languages
{
    public const string Version = "m2m-418-v1";
    public static string Detect(string text, string hint)
    {
        if (Regex.IsMatch(text, @"[\u3400-\u9fff]")) return "zh";
        if (Regex.IsMatch(text, @"[А-Яа-яЁё]")) return "ru";
        if (Regex.IsMatch(text, @"[a-zA-Z]")) return hint == "uz" || Regex.IsMatch(text, @"[oOgG]['ʻ’‘]") ? "uz" : "en";
        return hint;
    }
    static readonly Regex Protected = new(@"https?://\S+|@[\p{L}_0-9]+|[A-Z]{2,4}\s?\d+|\b[A-Z]{3}\b|\d+(?:[.,:/-]\d+)*(?:\s?(?:kg|кг|USD|CNY|UZS|%))?", RegexOptions.CultureInvariant);
    public static bool Valid(string original, string? result)
    {
        if (string.IsNullOrWhiteSpace(result) || result.Contains('\0') || result.Length > 24000) return false;
        if (Regex.IsMatch(result, @"\b(\p{L}{2,})\b(?:[\s.,]+\1\b){2,}", RegexOptions.IgnoreCase, TimeSpan.FromMilliseconds(100))) return false;
        return Protected.Matches(original).Select(x => x.Value).SequenceEqual(Protected.Matches(result).Select(x => x.Value));
    }
    // Keep identifiers and numbers out of the model.
    public static async Task<string?> Run(Note note, Translation job, ITranslationProvider provider, CancellationToken ct)
    {
        var text = note.Body;
        if (text.Length > 1500) return null;
        var segments = new List<string>();
        var pos = 0;
        async Task Segment(string part)
        {
            if (!part.Any(char.IsLetter)) { segments.Add(part); return; }
            var translated = await provider.Translate(part.Trim(), job.Source, job.Target, ct);
            if (!Valid(part, translated)) throw new InvalidDataException();
            segments.Add((part.StartsWith(' ') ? " " : "") + translated + (part.EndsWith(' ') ? " " : ""));
        }
        foreach (Match match in Protected.Matches(text))
        {
            await Segment(text[pos..match.Index]); segments.Add(match.Value); pos = match.Index + match.Length;
        }
        await Segment(text[pos..]);
        var result = string.Concat(segments);
        return Valid(text, result) && text != result ? result : null;
    }
}
public sealed class TranslatorWorker(IServiceScopeFactory scopes, ITranslationProvider provider, ILogger<TranslatorWorker> logger) : BackgroundService
{
    public static bool Current(Note? n, Translation job) => n is { Removed: false } && n.Revision == job.Revision;
    protected override async Task ExecuteAsync(CancellationToken token)
    {
        while (!token.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<Store>();
                var job = await db.Translations.AsNoTracking().Where(t => t.Status == "waiting").OrderBy(t => t.Created).FirstOrDefaultAsync(token);
                if (job == null) { await Task.Delay(400, token); continue; }
                var n = await db.Notes.AsNoTracking().SingleOrDefaultAsync(x => x.Id == job.NoteId, token);
                var person = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == job.Person && u.Active, token);
                string? result = null;
                if (Current(n, job) && person != null && await db.Members.AnyAsync(m => m.RoomId == n!.RoomId && m.Person == person.Id, token))
                {
                    using var limit = CancellationTokenSource.CreateLinkedTokenSource(token);
                    limit.CancelAfter(TimeSpan.FromSeconds(10));
                    try { result = await Languages.Run(n!, job, provider, limit.Token); }
                    catch (Exception ex) { logger.LogWarning("Translation rejected {Reason}", ex.GetType().Name); }
                }
                await using var tx = await db.Database.BeginTransactionAsync(token);
                if (person != null) await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock(hashtext({person.Org}))", token);
                var row = await db.Translations.SingleOrDefaultAsync(t => t.Id == job.Id && t.Status == "waiting", token);
                if (row == null) continue;
                var current = await db.Notes.FindAsync([job.NoteId], token);
                if (person == null || !Current(current, job) || !await db.Users.AnyAsync(u => u.Id == person.Id && u.Active, token) ||
                    !await db.Members.AnyAsync(m => m.RoomId == current!.RoomId && m.Person == person.Id, token)) db.Translations.Remove(row);
                else
                {
                    row.Text = result ?? ""; row.Status = result == null ? "failed" : "done";
                    db.Notify(person, "translation", current!.RoomId);
                }
                await db.SaveChangesAsync(token); await tx.CommitAsync(token);
            }
            catch (Exception ex) when (!token.IsCancellationRequested) { logger.LogWarning("Worker retry {Kind}", ex.GetType().Name); await Task.Delay(1000, token); }
        }
    }
}
