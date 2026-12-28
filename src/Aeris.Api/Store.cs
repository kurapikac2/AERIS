using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

public sealed class Employee : IdentityUser
{
    public string Org { get; set; } = "";
    public string Name { get; set; } = "";
    public string Role { get; set; } = "staff";
    public string Office { get; set; } = "uz";
    public string Language { get; set; } = "ru";
    public string Target { get; set; } = "ru";
    public string Theme { get; set; } = "uz";
    public string Tone { get; set; } = "day";
    public string Zone { get; set; } = "Asia/Tashkent";
    public bool Solid { get; set; }
    public bool Active { get; set; } = true;
}
public abstract class Row
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public DateTime Created { get; set; } = DateTime.UtcNow;
}
public sealed class Company : Row { public string Name { get; set; } = ""; }
public sealed class Session : Row
{
    public string Person { get; set; } = "";
    public string Device { get; set; } = "";
    public DateTime Expires { get; set; }
}
public sealed class Invitation : Row
{
    public string Org { get; set; } = "";
    public string Email { get; set; } = "";
    public string Office { get; set; } = "";
    public string Role { get; set; } = "";
    public string Hash { get; set; } = "";
    public DateTime Expires { get; set; }
}
public sealed class Room : Row
{
    public string Org { get; set; } = "";
    public string Owner { get; set; } = "";
    public string Kind { get; set; } = "";
    public string Title { get; set; } = "";
    public long Last { get; set; }
    public string? DirectKey { get; set; }
    public string? Route { get; set; }
    public DateTime? Departure { get; set; }
}
public sealed class Member : Row
{
    public string RoomId { get; set; } = "";
    public string Person { get; set; } = "";
    public long Seen { get; set; }
    public long Delivered { get; set; }
    public string Mode { get; set; } = "auto";
    public bool Pinned { get; set; }
    public bool Muted { get; set; }
}
public sealed class Note : Row
{
    public string RoomId { get; set; } = "";
    public string Author { get; set; } = "";
    public string Key { get; set; } = "";
    public string Fingerprint { get; set; } = "";
    public long Seq { get; set; }
    public int Revision { get; set; } = 1;
    public string Body { get; set; } = "";
    public string Locale { get; set; } = "";
    public bool Removed { get; set; }
    public bool Important { get; set; }
    public bool Pinned { get; set; }
    public string? Reply { get; set; }
    public string? FileName { get; set; }
    public string? FileType { get; set; }
}
public sealed class Blob : Row
{
    public byte[] Content { get; set; } = [];
    public string Status { get; set; } = "checking";
}
public sealed class Handover : Row
{
    public string Author { get; set; } = "";
    public string Recipient { get; set; } = "";
    public string RoomId { get; set; } = "";
    public string[] Items { get; set; } = [];
    public string Comment { get; set; } = "";
    public DateTime? Accepted { get; set; }
}
public sealed class Mark : Row
{
    public string NoteId { get; set; } = "";
    public string Person { get; set; } = "";
    public string Kind { get; set; } = "";
}
public sealed class WorkItem : Row
{
    public string RoomId { get; set; } = "";
    public string Source { get; set; } = "";
    public string Owner { get; set; } = "";
    public string Title { get; set; } = "";
    public string Creator { get; set; } = "";
    public DateTime Due { get; set; }
    public string Status { get; set; } = "open";
    public int Revision { get; set; } = 1;
    public string History { get; set; } = "";
}
public sealed class Phrase : Row
{
    public string Org { get; set; } = "";
    public string Source { get; set; } = "";
    public string Target { get; set; } = "";
    public string Original { get; set; } = "";
    public string Value { get; set; } = "";
}
public sealed class Translation : Row
{
    public string NoteId { get; set; } = "";
    public int Revision { get; set; }
    public string Target { get; set; } = "";
    public string Source { get; set; } = "";
    public string Version { get; set; } = "";
    public string Text { get; set; } = "";
    public string Status { get; set; } = "waiting";
    public string Person { get; set; } = "";
}
public sealed class Change : Row
{
    public string RoomId { get; set; } = "";
    public string Org { get; set; } = "";
    public string Actor { get; set; } = "";
    public string Kind { get; set; } = "";
    public bool Sent { get; set; }
}
public sealed class Store(DbContextOptions<Store> options) : IdentityDbContext<Employee>(options)
{
    public DbSet<Company> Companies => Set<Company>();
    public DbSet<Session> Sessions => Set<Session>();
    public DbSet<Invitation> Invitations => Set<Invitation>();
    public DbSet<Room> Rooms => Set<Room>();
    public DbSet<Member> Members => Set<Member>();
    public DbSet<Note> Notes => Set<Note>();
    public DbSet<Mark> Marks => Set<Mark>();
    public DbSet<Translation> Translations => Set<Translation>();
    public DbSet<WorkItem> Tasks => Set<WorkItem>();
    public DbSet<Change> Changes => Set<Change>();
    public DbSet<Phrase> Phrases => Set<Phrase>();
    public DbSet<Handover> Handover => Set<Handover>();
    public DbSet<Blob> Blobs => Set<Blob>();
    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);
        b.Entity<Room>().HasIndex(x => x.DirectKey).IsUnique();
        b.Entity<Member>().HasIndex(x => new { x.Person, x.RoomId }).IsUnique();
        b.Entity<Note>().HasIndex(x => new { x.RoomId, x.Seq }).IsUnique();
        b.Entity<Note>().HasIndex(x => new { x.RoomId, x.Author, x.Key }).IsUnique();
        b.Entity<WorkItem>().HasIndex(x => x.Source).IsUnique();
        b.Entity<Mark>().HasIndex(x => new { x.NoteId, x.Person, x.Kind }).IsUnique();
        b.Entity<Invitation>().HasIndex(x => x.Hash).IsUnique();
        b.Entity<Translation>().HasIndex(x => new { x.NoteId, x.Revision, x.Source, x.Target, x.Version }).IsUnique();
        b.Entity<Change>().HasIndex(x => new { x.Sent, x.Created });
        foreach (var t in new[] { typeof(Member), typeof(Note), typeof(WorkItem) })
            b.Entity(t).HasOne(typeof(Room)).WithMany().HasForeignKey("RoomId");
        foreach (var t in new[] { typeof(Mark), typeof(Translation) })
            b.Entity(t).HasOne(typeof(Note)).WithMany().HasForeignKey("NoteId");
    }
    public void Notify(Employee u, string kind, string room = "") =>
        Changes.Add(new() { Org = u.Org, RoomId = room, Kind = kind, Actor = u.Id });
    public async Task<Member> Access(Employee e, string id)
    {
        return await Members.FirstOrDefaultAsync(m => m.Person == e.Id && m.RoomId == id &&
            Rooms.Any(r => r.Id == id && r.Org == e.Org)) ?? throw new Fault("denied", 403);
    }
}
public sealed class Fault(string code, int status = 400) : Exception(code) { public int Status => status; }
public static class Rules
{
    public static string Clean(this string? value, int max = 80)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > max || value.Contains('\0')) throw new Fault("invalid");
        return value.Trim();
    }
    public static string Choice(this string? value, params string[] allowed) =>
        allowed.Contains(value) ? value! : throw new Fault("invalid");
    public static string Lang(this string? value) => value.Choice("ru", "uz", "zh", "en");
    public static Employee Me(this HttpContext c) => c.Items["employee"] as Employee ?? throw new Fault("login", 401);
    public static void Admin(this Employee e) { if (e.Role != "admin") throw new Fault("denied", 403); }
}


