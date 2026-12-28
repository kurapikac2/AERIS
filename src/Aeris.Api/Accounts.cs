using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.ComponentModel.DataAnnotations;

public sealed record Register(string? Company, string Name, string Email, string Password, string? Token, Preferences Settings);
public sealed record Credentials(string Email, string Password, string? Code);
public sealed record Preferences(string Theme, string Tone, string Language, string Target, bool Solid, string Zone);
public sealed record InvitationLookup(string Token);
public sealed record Invite(string Email, string Role, string Office);
public sealed record RoleInput(string Role);
public sealed record CodeInput(string Code);
public static class Accounts
{
    static string Email(string? value)
    {
        var email = value.Clean(200).ToLowerInvariant();
        return new EmailAddressAttribute().IsValid(email) ? email : throw new Fault("invalid");
    }
    static string Hash(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
    static void Apply(Employee u, Preferences p)
    {
        u.Theme = p.Theme.Choice("uz", "cn", "sky"); u.Tone = p.Tone.Choice("day", "night");
        u.Language = p.Language.Lang(); u.Target = p.Target.Lang(); u.Solid = p.Solid;
        u.Zone = p.Zone.Choice("Asia/Tashkent", "Asia/Shanghai", "UTC");
    }
    static async Task<IResult> Enter(HttpContext c, Store db, Employee e)
    {
        var session = new Session { Person = e.Id, Device = string.Concat(c.Request.Headers.UserAgent.ToString().Take(180)), Expires = DateTime.UtcNow.AddHours(12) };
        db.Sessions.Add(session);
        db.Notify(e, "login");
        await db.SaveChangesAsync();
        var identity = new ClaimsIdentity([new(ClaimTypes.NameIdentifier, e.Id), new("sid", session.Id)], "aeris");
        await c.SignInAsync("aeris", new ClaimsPrincipal(identity), new AuthenticationProperties { ExpiresUtc = session.Expires });
        return Results.Ok(new { e.Id });
    }
    public static void MapIdentityEndpoints(this WebApplication app)
    {
        app.MapGet("/api/start", async (Store db, HttpContext c, ITranslationProvider provider) =>
            new { first = !await db.Companies.AnyAsync(), signed = c.User.Identity?.IsAuthenticated == true, translation = provider.Available });
        app.MapPost("/api/auth/office", async (InvitationLookup request, Store db) =>
        {
            var hash = Hash(request.Token.Clean(200));
            var office = await db.Invitations.Where(i => i.Hash == hash && i.Expires > DateTime.UtcNow)
                .Select(i => i.Office).SingleOrDefaultAsync() ?? throw new Fault("invite", 403);
            return new { office };
        });
        app.MapPost("/api/auth/register", async (Register r, Store db, UserManager<Employee> users, HttpContext c) =>
        {
            await using var tx = await db.Database.BeginTransactionAsync();
            await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(843901)");
            var email = Email(r.Email);
            if (r.Password is not { Length: >= 12 and <= 200 } || string.IsNullOrWhiteSpace(r.Password) || r.Settings is null) throw new Fault("password");
            var u = new Employee { Name = r.Name.Clean(60), Email = email, UserName = email };
            Apply(u, r.Settings);
            if (!await db.Companies.AnyAsync() && string.IsNullOrEmpty(r.Token))
            {
                var org = new Company { Name = r.Company.Clean() };
                db.Companies.Add(org);
                u.Org = org.Id; u.Role = "admin"; u.Office = u.Theme == "cn" ? "cn" : "uz";
            }
            else
            {
                var hash = Hash(r.Token ?? "");
                var entry = await db.Invitations.SingleOrDefaultAsync(i => i.Hash == hash && i.Email == email && i.Expires > DateTime.UtcNow)
                    ?? throw new Fault("invite", 403);
                u.Org = entry.Org; u.Role = entry.Role; u.Office = entry.Office;
                db.Invitations.Remove(entry);
            }
            if (!(await users.CreateAsync(u, r.Password)).Succeeded) throw new Fault("account");
            var result = await Enter(c, db, u);
            await tx.CommitAsync(); return result;
        });
        app.MapPost("/api/auth/login", async (Credentials r, Store db, UserManager<Employee> users, HttpContext c) =>
        {
            var u = await users.FindByEmailAsync(Email(r.Email));
            if (u == null || !u.Active || await users.IsLockedOutAsync(u) || r.Password is not { Length: > 0 and <= 200 }) throw new Fault("credentials", 401);
            var valid = await users.CheckPasswordAsync(u, r.Password);
            if (valid && u.TwoFactorEnabled)
            {
                if (string.IsNullOrWhiteSpace(r.Code)) throw new Fault("factor", 401);
                valid = await users.VerifyTwoFactorTokenAsync(u, TokenOptions.DefaultAuthenticatorProvider, r.Code)
                    || (await users.RedeemTwoFactorRecoveryCodeAsync(u, r.Code)).Succeeded;
            }
            if (!valid) { await users.AccessFailedAsync(u); throw new Fault("credentials", 401); }
            await users.ResetAccessFailedCountAsync(u);
            return await Enter(c, db, u);
        });
    }
    public static void MapAccount(this RouteGroupBuilder api)
    {
        api.MapPost("/preferences", (Preferences p, HttpContext c) => { Apply(c.Me(), p); return Results.NoContent(); });
        api.MapPost("/invites", async (Invite r, HttpContext c, Store db) =>
        {
            var u = c.Me(); u.Admin();
            var email = Email(r.Email);
            if (await db.Users.AnyAsync(x => x.Email == email)) throw new Fault("account", 409);
            await db.Invitations.Where(i => i.Org == u.Org && i.Email == email).ExecuteDeleteAsync();
            var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
            db.Invitations.Add(new() { Org = u.Org, Email = email, Office = r.Office.Choice("uz", "cn"), Role = r.Role.Choice("staff", "coordinator", "admin"), Hash = Hash(token), Expires = DateTime.UtcNow.AddHours(24) });
            db.Notify(u, "invite"); return new { token };
        });
        api.MapGet("/audit", async (HttpContext c, Store db) =>
        {
            var e = c.Me(); e.Admin();
            return await db.Changes.Where(x => x.Org == e.Org &&
                (x.Kind == "login" || x.Kind == "invite" || x.Kind == "role" || x.Kind == "disable" || x.Kind == "membership" || x.Kind == "phrase" || x.Kind == "mfa"))
                .OrderByDescending(x => x.Created).Take(60).Select(x => new { x.Actor, x.Kind, x.Created }).ToListAsync();
        });
        api.MapPost("/roles/{id}", async (string id, RoleInput r, HttpContext c, Store db) =>
        {
            var e = c.Me(); e.Admin();
            var user = await db.Users.SingleOrDefaultAsync(x => x.Org == e.Org && x.Active && x.Id == id && x.Id != e.Id) ?? throw new Fault("denied", 403);
            user.Role = r.Role.Choice("admin", "coordinator", "staff");
            db.Notify(e, "role"); return Results.NoContent();
        });
        api.MapPost("/disable/{id}", async (string id, HttpContext c, Store db, Connections live) =>
        {
            var u = c.Me(); u.Admin();
            var other = await db.Users.SingleOrDefaultAsync(x => x.Id == id && x.Org == u.Org && x.Id != u.Id) ?? throw new Fault("denied", 403);
            other.Active = false;
            foreach (var s in await db.Sessions.Where(s => s.Person == id).ToListAsync()) { live.Drop(s.Id); db.Sessions.Remove(s); }
            db.Notify(u, "disable"); return Results.NoContent();
        });
        api.MapGet("/sessions", async (HttpContext c, Store db) =>
        {
            var sid = c.User.FindFirstValue("sid");
            return await db.Sessions.Where(s => s.Person == c.Me().Id && s.Expires > DateTime.UtcNow)
                .Select(s => new { s.Id, s.Device, s.Created, current = s.Id == sid }).ToListAsync();
        });
        api.MapPost("/logout/{id}", async (string id, HttpContext c, Store db, Connections live) =>
        {
            var sid = c.User.FindFirstValue("sid");
            if (id == "self") id = sid!;
            var session = await db.Sessions.SingleOrDefaultAsync(s => s.Id == id && s.Person == c.Me().Id) ?? throw new Fault("denied", 403);
            db.Sessions.Remove(session); live.Drop(id);
            if (id == sid) await c.SignOutAsync("aeris");
            return Results.NoContent();
        });
        api.MapPost("/mfa/key", async (HttpContext c, UserManager<Employee> users) =>
        {
            var u = c.Me(); if (u.TwoFactorEnabled) throw new Fault("invalid");
            await users.ResetAuthenticatorKeyAsync(u);
            return new { key = await users.GetAuthenticatorKeyAsync(u) };
        });
        api.MapPost("/mfa/confirm", async (CodeInput r, HttpContext c, UserManager<Employee> users, Store db, Connections live) =>
        {
            var u = c.Me();
            if (u.TwoFactorEnabled || !await users.VerifyTwoFactorTokenAsync(u, TokenOptions.DefaultAuthenticatorProvider, r.Code.Clean(10))) throw new Fault("invalid");
            if (!(await users.SetTwoFactorEnabledAsync(u, true)).Succeeded) throw new Fault("invalid");
            var sid = c.User.FindFirstValue("sid");
            foreach (var s in await db.Sessions.Where(x => x.Person == u.Id && x.Id != sid).ToListAsync()) { db.Sessions.Remove(s); live.Drop(s.Id); }
            db.Notify(u, "mfa");
            return new { codes = await users.GenerateNewTwoFactorRecoveryCodesAsync(u, 8) };
        });
    }
}
