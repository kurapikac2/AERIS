using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Hosting;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Npgsql;
using Xunit;
using Microsoft.Extensions.DependencyInjection;

public class Workflow
{
    [Fact]
    public void OldTranslationIsNeverCurrent()
    {
        var n = new Note { Body = "会议", Revision = 3 };
        var job = new Translation { Revision = 3 };
        Assert.True(TranslatorWorker.Current(n, job));
        n.Revision++;
        Assert.False(TranslatorWorker.Current(n, job));
        n.Removed = true; job.Revision++;
        Assert.False(TranslatorWorker.Current(n, job));
    }
    [Theory]
    [InlineData("TAS 23:45 / PEK 02:45 (+1)", "TAS 23:45 / PEK 02:45 (+1)", true)]
    [InlineData("TAS 23:45 / PEK 02:45 (+1)", "PEK 23:45 / TAS 02:45 (+1)", false)]
    [InlineData("123 kg", "123", false)]
    [InlineData("hello", "salom salom salom salom", false)]
    public void RejectCorruptedValues(string original, string result, bool expected) => Assert.Equal(expected, Languages.Valid(original, result));

    [Fact]
    public async Task RoomBoundariesAndResends()
    {
        var cs = new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("AERIS_TEST_DB") ?? throw new Exception("AERIS_TEST_DB required"));
        Assert.EndsWith("_test", cs.Database);
        var schema = "qa_" + Guid.NewGuid().ToString("N");
        await using var conn = new NpgsqlConnection(cs.ConnectionString);
        await conn.OpenAsync();
        await new NpgsqlCommand($"CREATE SCHEMA {schema}", conn).ExecuteNonQueryAsync();
        cs.SearchPath = schema;
        try
        {
            await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(b => b.UseSetting("ConnectionStrings:Aeris", cs.ConnectionString));
            HttpClient Client()
            {
                var client = factory.CreateClient(); client.DefaultRequestHeaders.Add("X-Aeris", "1"); return client;
            }
            using var a = Client(); using var b = Client(); using var other = Client();
            async Task<JsonElement> Post(HttpClient user, string path, object body)
            {
                var res = await user.PostAsJsonAsync("/api/" + path, body);
                res.EnsureSuccessStatusCode();
                return res.StatusCode == HttpStatusCode.NoContent ? default : await res.Content.ReadFromJsonAsync<JsonElement>();
            }
            async Task<string> Register(HttpClient user, string email, string? token)
            {
                var res = await Post(user, "auth/register", new
                {
                    company = "QA",
                    name = email,
                    email,
                    password = Guid.NewGuid().ToString(),
                    token,
                    settings = new { theme = "uz", tone = "day", language = "ru", target = "ru", zone = "Asia/Tashkent", solid = false }
                });
                return res.GetProperty("id").GetString()!;
            }
            var aid = await Register(a, "a@example.invalid", null);
            var link = await Post(a, "invites", new { email = "b@example.invalid", role = "staff", office = "cn" });
            var bid = await Register(b, "b@example.invalid", link.GetProperty("token").GetString());
            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<Store>();
                var org = new Company { Name = "Other" }; db.Companies.Add(org);
                var outsider = new Employee { UserName = "c@example.invalid", Email = "c@example.invalid", Org = org.Id, Name = "c" };
                var manager = scope.ServiceProvider.GetRequiredService<Microsoft.AspNetCore.Identity.UserManager<Employee>>();
                var secret = Guid.NewGuid().ToString();
                Assert.True((await manager.CreateAsync(outsider, secret)).Succeeded);
                await Post(other, "auth/login", new { email = outsider.Email, password = secret });
            }
            var chat = (await Post(a, "rooms", new { kind = "group", title = "QA", people = new[] { bid } })).GetProperty("id").GetString();
            var room = "rooms/" + chat;
            var path = room + "/messages";
            var calls = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => Post(b, path, new { key = "once", text = "Meeting" })));
            var nid = calls.First().GetProperty("id").GetString();
            Assert.All(calls, x => Assert.Equal(nid, x.GetProperty("id").GetString()));
            Assert.Equal(1, (await a.GetFromJsonAsync<JsonElement>("/api/" + room)).GetArrayLength());
            Assert.Equal(HttpStatusCode.Conflict, (await b.PostAsJsonAsync("/api/" + path, new { key = "once", text = "different" })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await other.GetAsync("/api/" + room)).StatusCode);
            var window = room + "/window";
            Assert.Equal(HttpStatusCode.NotFound, (await a.GetAsync("/api/unknown-route")).StatusCode);
            foreach (var invalidWindow in new object[]
            {
                new { anchor = nid, before = 1 },
                new { anchor = nid, after = 0 },
                new { before = 1, after = 0 },
                new { query = new string('x', 501) }
            })
                Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync("/api/" + window, invalidWindow)).StatusCode);
            var anchored = await Post(a, window, new { anchor = nid });
            Assert.Equal(nid, anchored.GetProperty("notes")[0].GetProperty("id").GetString());
            Assert.Equal(HttpStatusCode.Forbidden, (await other.PostAsJsonAsync("/api/" + window, new { })).StatusCode);
            var page = await Post(a, window, new { query = "meeT" });
            Assert.Equal(nid, page.GetProperty("notes")[0].GetProperty("id").GetString());
            var version = page.GetProperty("version").GetString();
            Assert.Equal(HttpStatusCode.NoContent, (await a.PostAsJsonAsync("/api/" + window, new { query = "meeT", version })).StatusCode);
            Assert.Equal(HttpStatusCode.Conflict, (await a.PostAsJsonAsync("/api/tasks", new { title = "Old", owner = bid, source = nid, revision = 2, due = "2027-01-31T17:30:00Z" })).StatusCode);
            await Post(a, "tasks", new { revision = 1, title = "Report", owner = bid, source = nid, due = "2027-01-31T17:30:00Z" });
            var task = (await a.GetFromJsonAsync<JsonElement>("/api/home")).GetProperty("tasks")[0];
            var taskPath = "tasks/" + task.GetProperty("id").GetString();
            await Post(b, taskPath, new { status = "doing", revision = 1 });
            Assert.Equal(HttpStatusCode.Conflict, (await a.PostAsJsonAsync("/api/" + taskPath, new { status = "done", revision = 1 })).StatusCode);
            await Post(a, path, new { key = "localized", text = "Запись 414 · O‘zbekiston" });
            var localized = await Post(b, window, new { query = "запись 414 · o'z" });
            Assert.Single(localized.GetProperty("notes").EnumerateArray());
            await Post(a, room + "/remove/" + bid, new { });
            Assert.Equal(HttpStatusCode.Forbidden, (await b.GetAsync("/api/" + room)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await b.PostAsJsonAsync("/api/" + path, new { key = "again", text = "Test" })).StatusCode);
            await Post(a, "disable/" + bid, new { });
            Assert.Equal(HttpStatusCode.Unauthorized, (await b.GetAsync("/api/home")).StatusCode);
        }
        finally { await new NpgsqlCommand($"DROP SCHEMA {schema} CASCADE", conn).ExecuteNonQueryAsync(); }
    }
}

