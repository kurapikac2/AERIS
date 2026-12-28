using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using System.Collections.Concurrent;

public sealed class Connections
{
    readonly ConcurrentDictionary<string, (string Id, Action Stop)> active = new();
    public void Add(HubCallerContext ctx) => active[ctx.ConnectionId] = (ctx.User!.FindFirst("sid")!.Value, ctx.Abort);
    public void Remove(string key) => active.TryRemove(key, out _);
    public void Drop(string sid)
    {
        foreach (var item in active.Values.Where(c => c.Id == sid)) item.Stop();
    }
}
public sealed class Live(Connections live) : Hub
{
    public override Task OnConnectedAsync() { live.Add(Context); return base.OnConnectedAsync(); }
    public override Task OnDisconnectedAsync(Exception? error) { live.Remove(Context.ConnectionId); return base.OnDisconnectedAsync(error); }
}
// The live channel only carries invalidations. Authorized reads pull the current projection.
public sealed class Delivery(IServiceScopeFactory scopes, IHubContext<Live> hub, ILogger<Delivery> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken token)
    {
        while (!token.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<Store>();
                var entries = await db.Changes.Where(e => !e.Sent).OrderBy(e => e.Created).Take(100).ToListAsync(token);
                foreach (var g in entries.GroupBy(e => (e.Org, e.RoomId)))
                {
                    var (org, room) = g.Key;
                    var ids = await db.Users.Where(u => u.Org == org && u.Active && (room == "" ||
                        db.Members.Any(m => m.RoomId == room && m.Person == u.Id))).Select(u => u.Id).ToListAsync(token);
                    await hub.Clients.Users(ids).SendAsync("sync", token);
                    foreach (var e in g) e.Sent = true;
                }
                if (entries.Count > 0) await db.SaveChangesAsync(token);
            }
            catch (Exception e) when (!token.IsCancellationRequested) { log.LogWarning("Delivery retry {Kind}", e.GetType().Name); }
            await Task.Delay(240, token);
        }
    }
}
