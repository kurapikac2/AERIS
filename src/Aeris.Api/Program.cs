using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddDbContext<Store>(o => o.UseNpgsql(builder.Configuration.GetConnectionString("Aeris")));
builder.Services.AddIdentityCore<Employee>(o =>
{
    o.Password.RequiredLength = 12;
    o.Password.RequireDigit = o.Password.RequireLowercase = o.Password.RequireUppercase = o.Password.RequireNonAlphanumeric = false;
    o.Lockout.MaxFailedAccessAttempts = 6;
    o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);
    o.User.RequireUniqueEmail = true;
}).AddEntityFrameworkStores<Store>().AddDefaultTokenProviders();
builder.Services.AddAuthentication("aeris").AddCookie("aeris", o =>
{
    o.Cookie.Name = "aeris.sid";
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.HttpOnly = true;
    o.SlidingExpiration = false;
    o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
    o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
});
builder.Services.AddAuthorization();
builder.Services.AddSignalR();
builder.Services.AddHostFiltering(o => o.AllowedHosts = ["127.0.0.1", "localhost", "[::1]"]);
builder.Services.AddRateLimiter(opt =>
{
    opt.RejectionStatusCode = 429;
    opt.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(c =>
    {
        var auth = c.Request.Path.StartsWithSegments("/api/auth") && c.Request.Method == "POST";
        return RateLimitPartition.GetFixedWindowLimiter($"{auth}-{c.Connection.RemoteIpAddress}",
            _ => new() { PermitLimit = auth ? 24 : 1200, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 });
    });
});
builder.Services.AddSingleton<Connections>();
builder.Services.AddSingleton<ITranslationProvider, LocalTranslator>();
builder.Services.AddHostedService<Delivery>();
builder.Services.AddHostedService<FileChecks>();
builder.Services.AddHostedService<TranslatorWorker>();
var app = builder.Build();
await using (var scope = app.Services.CreateAsyncScope())
{
    await scope.ServiceProvider.GetRequiredService<Store>().Database.MigrateAsync();
}
app.Use(async (c, next) =>
{
    c.Response.Headers["X-Content-Type-Options"] = "nosniff";
    c.Response.Headers["Referrer-Policy"] = "no-referrer";
    c.Response.Headers["Content-Security-Policy"] = "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'";
    var req = c.Request;
    if (req.Path.StartsWithSegments("/api") || req.Path.StartsWithSegments("/live"))
    {
        c.Response.Headers.CacheControl = "no-store";
        if (req.Headers.TryGetValue("Origin", out var origin) && origin != $"{req.Scheme}://{req.Host}" ||
           req.Method != "GET" && req.Path.StartsWithSegments("/api") && req.Headers["X-Aeris"] != "1")
        {
            c.Response.StatusCode = 403; return;
        }
    }
    try { await next(); }
    catch (Fault e) when (!c.Response.HasStarted)
    {
        c.Response.StatusCode = e.Status; await c.Response.WriteAsJsonAsync(new { error = e.Message });
    }
});
app.UseHostFiltering();
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.Use(async (c, next) =>
{
    if (c.User.Identity?.IsAuthenticated == true)
    {
        var db = c.RequestServices.GetRequiredService<Store>();
        var id = c.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var sid = c.User.FindFirstValue("sid");
        var person = await db.Users.SingleOrDefaultAsync(u => u.Id == id && u.Active &&
            db.Sessions.Any(s => s.Person == u.Id && s.Id == sid && s.Expires > DateTime.UtcNow));
        if (person == null) { await c.SignOutAsync("aeris"); c.Response.StatusCode = 401; return; }
        c.Items["employee"] = person;
    }
    await next();
});
app.MapHub<Live>("/live", o => o.CloseOnAuthenticationExpiration = true).RequireAuthorization();
app.MapIdentityEndpoints();
var api = app.MapGroup("/api").RequireAuthorization();
api.AddEndpointFilter(async (ctx, next) =>
{
    var c = ctx.HttpContext;
    var db = c.RequestServices.GetRequiredService<Store>();
    var read = c.Request.Method == "GET" || c.GetEndpoint()?.Metadata.GetMetadata<History.ReadOnly>() != null;
    await using var tx = await db.Database.BeginTransactionAsync(read ? System.Data.IsolationLevel.RepeatableRead : System.Data.IsolationLevel.ReadCommitted);
    var me = c.Me();
    if (!read) await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock(hashtext({me.Org}))");
    await db.Entry(me).ReloadAsync();
    var sid = c.User.FindFirstValue("sid");
    if (!me.Active || !await db.Sessions.AnyAsync(s => s.Id == sid && s.Person == me.Id && s.Expires > DateTime.UtcNow)) throw new Fault("login", 401);
    var result = await next(ctx);
    await db.SaveChangesAsync();
    await tx.CommitAsync();
    return result;
});
api.MapAccount();
api.MapMessenger();
app.MapFallback("/api/{**path}", () => Results.NotFound());
app.MapFallbackToFile("index.html");
app.Run();
public partial class Program { }

