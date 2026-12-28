using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

public static class History
{
    // Search text belongs in the request body, not in URLs or request logs.
    public sealed record ReadOnly;
    public sealed record Window(long? Before, long? After, string? Anchor, string? Query, string? Version);
    const int Size = 48;

    public static async Task<IResult> Load(string id, Window w, HttpContext c, Store db)
    {
        var user = c.Me();
        var access = await db.Access(user, id);
        var room = db.Notes.AsNoTracking().Where(n => n.RoomId == id);
        var matches = room;
        var anchored = !string.IsNullOrEmpty(w.Anchor);
        if (w.Query is { Length: > 500 } || w.Before < 1 || w.After < 0 ||
            (w.Before.HasValue && w.After.HasValue) ||
            (anchored && (w.Before.HasValue || w.After.HasValue)))
            throw new Fault("invalid");
        if (!string.IsNullOrWhiteSpace(w.Query))
        {
            var word = w.Query.Trim().ToLowerInvariant().Replace('ʻ', '\'').Replace('’', '\'').Replace('‘', '\'').Replace('ʼ', '\'');
            var showTranslations = access.Mode != "off";
            matches = room.Where(n => !n.Removed && (
                EF.Functions.Collate(n.Body, "und-x-icu").ToLower().Replace("ʻ", "'").Replace("’", "'").Replace("‘", "'").Replace("ʼ", "'").Contains(word) ||
                showTranslations && n.Author != user.Id && n.FileName == null &&
                EF.Functions.Collate(db.Phrases.Where(x => x.Org == user.Org && x.Source == n.Locale && x.Target == user.Target && x.Original == n.Body)
                    .Select(x => x.Value).FirstOrDefault() ??
                db.Translations.Where(x => x.NoteId == n.Id && x.Target == user.Target && x.Revision == n.Revision && x.Version == Languages.Version)
                    .OrderByDescending(x => x.Created).Select(x => x.Text).FirstOrDefault() ?? "", "und-x-icu")
                    .ToLower().Replace("ʻ", "'").Replace("’", "'").Replace("‘", "'").Replace("ʼ", "'").Contains(word)));
        }

        long? after = w.After;
        if (anchored)
        {
            var seq = await matches.Where(n => n.Id == w.Anchor).Select(n => (long?)n.Seq).SingleOrDefaultAsync()
                ?? throw new Fault("conflict", 409);
            after = Math.Max(0, seq - Size / 2);
        }
        var slice = after is long start
            ? matches.Where(n => n.Seq > start).OrderBy(n => n.Seq)
            : (w.Before is long end ? matches.Where(n => n.Seq < end) : matches).OrderByDescending(n => n.Seq);
        var keys = await slice.Select(n => n.Seq).Take(Size).ToArrayAsync();
        var min = keys.Length == 0 ? 0 : keys.Min();
        var max = keys.Length == 0 ? 0 : keys.Max();
        var older = min > 1 && await matches.AnyAsync(n => n.Seq < min);
        var newer = max > 0 && await matches.AnyAsync(n => n.Seq > max);
        var notes = await Messenger.Project(room.Where(n => keys.Contains(n.Seq)), db, user);
        var pins = await room.Where(n => n.Pinned && !n.Removed).OrderByDescending(n => n.Seq)
            .Select(n => new { n.Id, body = n.Body.Substring(0, 80) }).Take(Size).ToListAsync();
        // Acknowledgements, file scans, translations and edits can change without moving Last.
        var page = new { notes, pins, older, newer };
        var version = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(page)));
        return version == w.Version ? Results.NoContent() : Results.Ok(new { notes, pins, older, newer, version });
    }
}
