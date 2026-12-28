using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;

public sealed record CreateRoom(string Kind, string? Title, string[] People, string? Route, DateTime? Departure);
public sealed record Send(string Key, string Text, string? Reply, bool Important, string? Locale);
public sealed record Update(string Kind, string? Text, int Revision, string? Source);
public sealed record Receipt(long Seq, bool Read);
public sealed record NewTask(string Source, string Owner, string Title, DateTime Due, int Revision);
public sealed record SetTask(string Status, int Revision);
public sealed record Term(string Original, string Value, string Source, string Target);

public static class Messenger
{
    public static void MapMessenger(this RouteGroupBuilder api)
    {
        api.MapOperations();
        api.MapGet("/home", Home);
        api.MapPost("/rooms", Create);
        api.MapGet("/rooms/{id}", Read);
        api.MapPost("/rooms/{id}/window", History.Load).WithMetadata(new History.ReadOnly());
        api.MapPost("/rooms/{id}/messages", Post);
        api.MapPost("/notes/{id}", Act);
        api.MapPost("/rooms/{id}/receipt", async (string id, Receipt r, HttpContext c, Store db) =>
        {
            var e = c.Me(); var m = await db.Access(e, id);
            var seq = Math.Min(r.Seq, await db.Rooms.Where(a => a.Id == id).Select(a => a.Last).SingleAsync());
            if (m.Delivered < seq || r.Read && m.Seen < seq)
            {
                m.Delivered = Math.Max(m.Delivered, seq); if (r.Read) m.Seen = Math.Max(m.Seen, seq);
                db.Notify(e, "receipt", id);
            }
            return Results.NoContent();
        });
        api.MapPost("/rooms/{id}/option/{key}", async (string id, string key, HttpContext c, Store db) =>
        {
            var m = await db.Access(c.Me(), id);
            if (key == "pin") m.Pinned = !m.Pinned;
            else if (key == "mute") m.Muted = !m.Muted;
            else m.Mode = key.Choice("auto", "manual", "off");
            return Results.NoContent();
        });
        api.MapPost("/rooms/{id}/remove/{person}", async (string id, string person, HttpContext c, Store db) =>
        {
            var e = c.Me(); await db.Access(e, id); var room = await db.Rooms.SingleAsync(r => r.Id == id);
            if (room.Kind == "direct" || room.Owner == person || room.Owner != e.Id && person != e.Id) throw new Fault("denied", 403);
            await db.Members.Where(m => m.RoomId == id && m.Person == person).ExecuteDeleteAsync();
            db.Notify(e, "membership"); return Results.NoContent();
        });
        api.MapPost("/tasks", async (NewTask t, HttpContext c, Store db) =>
        {
            var e = c.Me(); var n = await db.Notes.SingleOrDefaultAsync(n => n.Id == t.Source && !n.Removed) ?? throw new Fault("denied", 403);
            await db.Access(e, n.RoomId);
            if (t.Revision != n.Revision) throw new Fault("conflict", 409);
            if (!await db.Members.AnyAsync(m => m.RoomId == n.RoomId && m.Person == t.Owner && db.Users.Any(u => u.Id == m.Person && u.Active))
              || t.Due.Kind != DateTimeKind.Utc) throw new Fault("invalid");
            if (await db.Tasks.AnyAsync(a => a.Source == t.Source)) throw new Fault("conflict", 409);
            db.Tasks.Add(new()
            {
                RoomId = n.RoomId,
                Source = t.Source,
                Creator = e.Id,
                Owner = t.Owner,
                Title = t.Title.Clean(160),
                Due = t.Due,
                History = $"open|{e.Id}|{DateTime.UtcNow:O}"
            });
            db.Notify(e, "task", n.RoomId); return Results.NoContent();
        });
        api.MapPost("/tasks/{id}", async (string id, SetTask change, HttpContext c, Store db) =>
        {
            var e = c.Me(); var t = await db.Tasks.FindAsync(id) ?? throw new Fault("denied", 403);
            await db.Access(e, t.RoomId);
            if (t.Owner != e.Id && t.Creator != e.Id) throw new Fault("denied", 403);
            if (change.Revision != t.Revision) throw new Fault("conflict", 409);
            t.Status = change.Status.Choice("open", "doing", "done"); t.Revision++;
            t.History += $"\n{t.Status}|{e.Id}|{DateTime.UtcNow:O}";
            db.Notify(e, "task", t.RoomId); return Results.NoContent();
        });
        api.MapPost("/phrases", async (Term t, HttpContext c, Store db) =>
        {
            var e = c.Me(); e.Admin();
            var text = t.Original.Clean(450); var value = t.Value.Clean(450);
            if (t.Source.Lang() == t.Target.Lang() || !Languages.Valid(text, value)) throw new Fault("invalid");
            await db.Phrases.Where(x => x.Org == e.Org && x.Original == text && x.Target == t.Target && x.Source == t.Source).ExecuteDeleteAsync();
            db.Phrases.Add(new() { Org = e.Org, Source = t.Source, Target = t.Target, Original = text, Value = value });
            db.Notify(e, "phrase"); return Results.NoContent();
        });
    }
    static async Task<object> Home(HttpContext c, Store db, ITranslationProvider translator)
    {
        var e = c.Me();
        var org = await db.Companies.SingleAsync(x => x.Id == e.Org);
        var allowed = db.Members.Where(m => m.Person == e.Id).Select(m => m.RoomId);
        var people = await db.Users.Where(u => u.Org == e.Org).Select(u => new { u.Id, u.Name, u.Office, u.Role, u.Active }).ToListAsync();
        var rooms = await db.Rooms.Where(r => r.Org == e.Org && allowed.Contains(r.Id))
            .Select(r => new
            {
                r.Id,
                r.Kind,
                r.Owner,
                r.Title,
                r.Last,
                r.Created,
                r.Route,
                r.Departure,
                members = db.Members.Where(m => m.RoomId == r.Id).Select(m => new { m.Person, m.Seen, m.Delivered }).ToArray(),
                options = db.Members.Where(m => m.RoomId == r.Id && m.Person == e.Id).Select(m => new { m.Pinned, m.Muted, m.Mode, m.Seen }).First(),
                latest = db.Notes.Where(n => n.RoomId == r.Id && n.Seq == r.Last).Select(n => new { n.Author, n.Created, n.Removed, n.Body }).FirstOrDefault()
            }).ToListAsync();
        var tasks = await db.Tasks.Where(t => allowed.Contains(t.RoomId)).Select(t => new { t.Id, t.Title, t.Owner, t.Due, t.Source, t.Status, t.RoomId, t.Creator, t.Revision, t.History }).ToListAsync();
        var shifts = await db.Handover.Where(s => allowed.Contains(s.RoomId) && (s.Author == e.Id || s.Recipient == e.Id))
            .OrderByDescending(s => s.Created).Select(s => new { s.Id, s.Author, s.Recipient, s.RoomId, s.Items, s.Comment, s.Accepted, s.Created }).ToListAsync();
        return new
        {
            shifts,
            company = org.Name,
            me = new { e.Id, e.Name, e.Role, e.Email, e.TwoFactorEnabled, e.Language, e.Target, e.Theme, e.Zone, e.Solid, e.Tone },
            people,
            rooms,
            tasks,
            translation = translator.Available
        };
    }
    static async Task<object> Create(CreateRoom r, HttpContext c, Store db)
    {
        var e = c.Me(); var kind = r.Kind.Choice("direct", "group", "channel", "flight");
        var ids = (r.People ?? []).Append(e.Id).Distinct().Order().ToArray();
        if (ids.Length is < 2 or > 100 || await db.Users.CountAsync(x => x.Org == e.Org && x.Active && ids.Contains(x.Id)) != ids.Length) throw new Fault("invalid");
        var room = new Room { Org = e.Org, Owner = e.Id, Kind = kind };
        if (kind == "direct")
        {
            if (ids.Length != 2) throw new Fault("invalid");
            room.DirectKey = string.Join(':', ids);
            var found = await db.Rooms.SingleOrDefaultAsync(x => x.DirectKey == room.DirectKey);
            if (found != null) return new { found.Id };
        }
        else room.Title = r.Title.Clean();
        if (kind == "flight")
        {
            if (e.Role == "staff") throw new Fault("denied", 403);
            if (!Regex.IsMatch(r.Route ?? "", "^[A-Z]{3}-[A-Z]{3}$") || r.Departure?.Kind != DateTimeKind.Utc) throw new Fault("invalid");
            room.Route = r.Route; room.Departure = r.Departure;
        }
        db.Rooms.Add(room);
        foreach (var id in ids) db.Members.Add(new() { RoomId = room.Id, Person = id });
        db.Notify(e, "room", room.Id); return new { room.Id };
    }
    static async Task<object> Read(string id, HttpContext c, Store db)
    {
        var e = c.Me(); await db.Access(e, id);
        return await Project(db.Notes.Where(n => n.RoomId == id), db, e);
    }

    internal static async Task<object> Project(IQueryable<Note> query, Store db, Employee e)
    {
        var notes = await query.OrderBy(n => n.Seq).Select(n => new
        {
            n.Id,
            n.Seq,
            n.Author,
            n.Created,
            n.Body,
            n.Reply,
            quoted = db.Notes.Where(q => q.RoomId == n.RoomId && q.Id == n.Reply)
                .Select(q => new { q.Id, q.Removed, body = q.Body.Substring(0, 90) }).FirstOrDefault(),
            n.Important,
            n.Pinned,
            n.Removed,
            n.Revision,
            n.Locale,
            n.FileName,
            scan = db.Blobs.Where(b => b.Id == n.Id).Select(b => b.Status).FirstOrDefault(),
            marks = db.Marks.Where(x => x.NoteId == n.Id).Select(x => new { x.Person, x.Kind }).ToArray(),
            phrase = db.Phrases.Where(x => x.Org == e.Org && x.Source == n.Locale && x.Target == e.Target && x.Original == n.Body).Select(x => x.Value).FirstOrDefault(),
            translation = db.Translations.Where(x => x.NoteId == n.Id && x.Target == e.Target && x.Revision == n.Revision && x.Version == Languages.Version)
                .OrderByDescending(x => x.Created).Select(x => new { x.Status, x.Text, x.Source }).FirstOrDefault()
        }).ToListAsync();
        return notes;
    }
    static string Check(string? raw)
    {
        var text = raw.Clean(32000);
        if (new System.Globalization.StringInfo(text).LengthInTextElements > 8000) throw new Fault("invalid");
        return text;
    }
    static async Task<object> Post(string id, Send r, HttpContext c, Store db)
    {
        var e = c.Me(); await db.Access(e, id);
        var room = await db.Rooms.SingleAsync(a => a.Id == id);
        if (room.Kind == "channel" && room.Owner != e.Id) throw new Fault("denied", 403);
        var key = r.Key.Clean(80);
        var fingerprint = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(r)));
        var prev = await db.Notes.SingleOrDefaultAsync(n => n.RoomId == id && n.Author == e.Id && n.Key == key);
        if (prev != null)
        {
            if (prev.Fingerprint != fingerprint) throw new Fault("conflict", 409);
            return new { prev.Id, prev.Seq, prev.Revision, prev.Created };
        }
        if (r.Reply != null && !await db.Notes.AnyAsync(n => n.Id == r.Reply && n.RoomId == id && !n.Removed)) throw new Fault("invalid");
        var text = Check(r.Text);
        var n = new Note
        {
            RoomId = id,
            Author = e.Id,
            Body = text,
            Key = key,
            Seq = ++room.Last,
            Important = r.Important,
            Reply = r.Reply,
            Locale = r.Locale?.Lang() ?? Languages.Detect(text, e.Language),
            Fingerprint = fingerprint
        };
        db.Notes.Add(n); db.Notify(e, "message", id);
        return new { n.Id, n.Seq, n.Revision, n.Created };
    }
    static async Task<IResult> Act(string id, Update r, HttpContext c, Store db, ITranslationProvider provider)
    {
        var e = c.Me();
        var n = await db.Notes.SingleOrDefaultAsync(x => x.Id == id && !x.Removed) ?? throw new Fault("denied", 403);
        var m = await db.Access(e, n.RoomId);
        if (n.Revision != r.Revision) throw new Fault("conflict", 409);
        switch (r.Kind)
        {
            case "translate":
                if (n.FileName != null || !provider.Available || m.Mode == "off") throw new Fault("unavailable", 409);
                var from = r.Source?.Lang() ?? n.Locale;
                if (from == e.Target) throw new Fault("invalid");
                var existing = await db.Translations.SingleOrDefaultAsync(t => t.NoteId == id && t.Target == e.Target && t.Revision == n.Revision && t.Source == from && t.Version == Languages.Version);
                if (existing != null && existing.Status != "failed") return Results.NoContent();
                if (existing != null) { existing.Status = "waiting"; existing.Person = e.Id; existing.Created = DateTime.UtcNow; }
                else db.Translations.Add(new() { Person = e.Id, NoteId = id, Target = e.Target, Source = from, Revision = n.Revision, Version = Languages.Version });
                break;
            case "edit":
            case "remove":
                if (n.Author != e.Id) throw new Fault("denied", 403);
                n.Removed = r.Kind == "remove"; n.Body = n.Removed ? "" : Check(r.Text); n.Revision++;
                n.Locale = Languages.Detect(n.Body, e.Language);
                if (n.FileName != null && !n.Removed) throw new Fault("invalid");
                if (n.Removed)
                {
                    n.Pinned = false; n.FileName = null;
                    await db.Blobs.Where(b => b.Id == id).ExecuteDeleteAsync();
                }
                await db.Translations.Where(t => t.NoteId == id).ExecuteDeleteAsync();
                await db.Marks.Where(t => t.NoteId == id).ExecuteDeleteAsync();
                break;
            case "pin":
                if (!await db.Rooms.AnyAsync(x => x.Id == n.RoomId && (x.Owner == e.Id || x.Kind == "direct"))) throw new Fault("denied", 403);
                n.Pinned = !n.Pinned; break;
            case "like":
            case "ack":
                var mark = await db.Marks.SingleOrDefaultAsync(x => x.NoteId == id && x.Person == e.Id && x.Kind == r.Kind);
                if (mark == null) db.Marks.Add(new() { NoteId = id, Person = e.Id, Kind = r.Kind });
                else if (r.Kind == "like") db.Marks.Remove(mark);
                break;
            default: throw new Fault("invalid");
        }
        db.Notify(e, r.Kind, n.RoomId);
        return Results.NoContent();
    }
}

