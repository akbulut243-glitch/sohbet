using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace SohbetApp
{
    public class UserRecord
    {
        public string id { get; set; }
        public string username { get; set; }
        public string displayName { get; set; }
        public string passwordHash { get; set; }
        public string passwordSalt { get; set; }
        public string avatarColor { get; set; }
        public string bio { get; set; }
        public string role { get; set; }
        public bool banned { get; set; }
        public List<string> blockedUserIds { get; set; }
        public List<string> contactIds { get; set; }
        public long createdAt { get; set; }
        public long lastSeen { get; set; }

        public UserRecord()
        {
            role = "user";
            blockedUserIds = new List<string>();
            contactIds = new List<string>();
        }
    }

    public class GroupRecord
    {
        public string id { get; set; }
        public string name { get; set; }
        public string description { get; set; }
        public string avatarColor { get; set; }
        public string createdBy { get; set; }
        public List<string> memberIds { get; set; }
        public long createdAt { get; set; }

        public GroupRecord()
        {
            memberIds = new List<string>();
        }
    }

    public class GroupCallRoom
    {
        public string groupId { get; set; }
        public string callId { get; set; }
        public string callType { get; set; }
        public string startedBy { get; set; }
        public long startedAt { get; set; }
        public HashSet<string> participantIds { get; set; }

        public GroupCallRoom()
        {
            participantIds = new HashSet<string>();
        }
    }

    public class MessageRecord
    {
        public string id { get; set; }
        public string conversationId { get; set; }
        public string senderId { get; set; }
        public string recipientId { get; set; }
        public string text { get; set; }
        public string imageData { get; set; }
        public long createdAt { get; set; }
        public List<string> readBy { get; set; }
        public bool deleted { get; set; }

        public MessageRecord()
        {
            readBy = new List<string>();
        }
    }

    public class SessionRecord
    {
        public string id { get; set; }
        public string token { get; set; }
        public string userId { get; set; }
        public string userAgent { get; set; }
        public long createdAt { get; set; }
    }

    public class DatabaseModel
    {
        public List<UserRecord> users { get; set; }
        public List<GroupRecord> groups { get; set; }
        public List<MessageRecord> messages { get; set; }
        public List<SessionRecord> sessions { get; set; }

        public DatabaseModel()
        {
            users = new List<UserRecord>();
            groups = new List<GroupRecord>();
            messages = new List<MessageRecord>();
            sessions = new List<SessionRecord>();
        }
    }

    public class ClientConnection
    {
        public string ConnectionId { get; private set; }
        public string UserId { get; private set; }
        public WebSocket Socket { get; private set; }
        private readonly SemaphoreSlim _sendLock = new SemaphoreSlim(1, 1);

        public ClientConnection(string userId, WebSocket socket)
        {
            ConnectionId = Guid.NewGuid().ToString("N");
            UserId = userId;
            Socket = socket;
        }

        public async Task SendJsonAsync(string json)
        {
            if (Socket.State != WebSocketState.Open) return;
            var bytes = Encoding.UTF8.GetBytes(json);
            await _sendLock.WaitAsync().ConfigureAwait(false);
            try
            {
                if (Socket.State == WebSocketState.Open)
                {
                    await Socket.SendAsync(
                        new ArraySegment<byte>(bytes),
                        WebSocketMessageType.Text,
                        true,
                        CancellationToken.None
                    ).ConfigureAwait(false);
                }
            }
            catch { }
            finally
            {
                _sendLock.Release();
            }
        }
    }

    public class Program
    {
        private static readonly object DbLock = new object();
        private static DatabaseModel Db = new DatabaseModel();
        private static readonly Dictionary<string, GroupCallRoom> GroupCalls = new Dictionary<string, GroupCallRoom>();
        private static string DbFilePath;
        private static string PublicDir;
        private static string ConfiguredAdminUsername = string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ADMIN_USERNAME"))
            ? "akbulut243"
            : Environment.GetEnvironmentVariable("ADMIN_USERNAME").Trim().ToLowerInvariant();
        private static string ConfiguredAdminPassword = string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ADMIN_PASSWORD"))
            ? "1353"
            : Environment.GetEnvironmentVariable("ADMIN_PASSWORD");
        private static readonly ConcurrentDictionary<string, ClientConnection> Connections = new ConcurrentDictionary<string, ClientConnection>();
        private static readonly Regex UsernameRegex = new Regex("^[a-z0-9._-]{3,20}$", RegexOptions.Compiled);
        private static readonly Regex ImageDataRegex = new Regex("^data:image/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$", RegexOptions.Compiled);
        private static readonly string[] DefaultColors = new[]
        {
            "#00a884", "#6366f1", "#ec4899", "#f59e0b",
            "#3b82f6", "#8b5cf6", "#14b8a6", "#ef4444"
        };

        private static JavaScriptSerializer CreateSerializer()
        {
            var s = new JavaScriptSerializer();
            s.MaxJsonLength = 16 * 1024 * 1024;
            return s;
        }

        private static long NowMs()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
        }

        private static string GenerateRandomToken(int byteCount)
        {
            var bytes = new byte[byteCount];
            using (var rng = new RNGCryptoServiceProvider()) { rng.GetBytes(bytes); }
            var sb = new StringBuilder(byteCount * 2);
            for (int i = 0; i < bytes.Length; i++) sb.Append(bytes[i].ToString("x2"));
            return sb.ToString();
        }

        private static void HashPassword(string password, out string hashBase64, out string saltBase64)
        {
            var salt = new byte[16];
            using (var rng = new RNGCryptoServiceProvider()) { rng.GetBytes(salt); }
            using (var pbkdf2 = new Rfc2898DeriveBytes(password, salt, 50000))
            {
                var hash = pbkdf2.GetBytes(32);
                hashBase64 = Convert.ToBase64String(hash);
                saltBase64 = Convert.ToBase64String(salt);
            }
        }

        private static bool VerifyPassword(string password, string storedHashBase64, string storedSaltBase64)
        {
            try
            {
                var salt = Convert.FromBase64String(storedSaltBase64);
                var expected = Convert.FromBase64String(storedHashBase64);
                using (var pbkdf2 = new Rfc2898DeriveBytes(password, salt, 50000))
                {
                    var actual = pbkdf2.GetBytes(32);
                    if (actual.Length != expected.Length) return false;
                    int diff = 0;
                    for (int i = 0; i < actual.Length; i++) diff |= actual[i] ^ expected[i];
                    return diff == 0;
                }
            }
            catch { return false; }
        }

        private static void LoadDatabase()
        {
            lock (DbLock)
            {
                if (File.Exists(DbFilePath))
                {
                    try
                    {
                        var json = File.ReadAllText(DbFilePath, Encoding.UTF8);
                        var loaded = CreateSerializer().Deserialize<DatabaseModel>(json);
                        if (loaded != null)
                        {
                            Db = loaded;
                            if (Db.users == null) Db.users = new List<UserRecord>();
                            if (Db.groups == null) Db.groups = new List<GroupRecord>();
                            if (Db.messages == null) Db.messages = new List<MessageRecord>();
                            if (Db.sessions == null) Db.sessions = new List<SessionRecord>();

                            bool dirty = false;
                            bool hasAdmin = Db.users.Any(u => u.role == "admin");
                            for (int i = 0; i < Db.users.Count; i++)
                            {
                                var u = Db.users[i];
                                if (!string.IsNullOrEmpty(ConfiguredAdminUsername))
                                {
                                    var exp = u.username == ConfiguredAdminUsername ? "admin" : "user";
                                    if (u.role != exp) { u.role = exp; dirty = true; }
                                }
                                else if (string.IsNullOrEmpty(u.role))
                                {
                                    u.role = (!hasAdmin && i == 0) ? "admin" : "user";
                                    if (u.role == "admin") hasAdmin = true;
                                    dirty = true;
                                }
                                if (u.blockedUserIds == null) { u.blockedUserIds = new List<string>(); dirty = true; }
                                if (u.contactIds == null) { u.contactIds = new List<string>(); dirty = true; }
                            }
                            foreach (var g in Db.groups)
                            {
                                if (g.memberIds == null) { g.memberIds = new List<string>(); dirty = true; }
                            }
                            foreach (var s in Db.sessions)
                            {
                                if (string.IsNullOrEmpty(s.id)) { s.id = "s_" + Guid.NewGuid().ToString("N").Substring(0, 8); dirty = true; }
                                if (string.IsNullOrEmpty(s.userAgent)) { s.userAgent = "Tarayıcı"; dirty = true; }
                            }
                            if (dirty) SaveDatabaseLocked();
                        }
                    }
                    catch (Exception ex)
                    {
                        Console.WriteLine("Veritabani okuma uyarisi: " + ex.Message);
                        Db = new DatabaseModel();
                    }
                }

                // Ensure default Super Admin (akbulut243 / 1353) always exists
                var adminUser = Db.users.FirstOrDefault(u => u.username == ConfiguredAdminUsername);
                if (adminUser == null)
                {
                    string h, s;
                    HashPassword(ConfiguredAdminPassword, out h, out s);
                    var now = NowMs();
                    Db.users.Add(new UserRecord
                    {
                        id = "u_admin_" + Guid.NewGuid().ToString("N").Substring(0, 6),
                        username = ConfiguredAdminUsername,
                        displayName = "Yönetici",
                        passwordHash = h,
                        passwordSalt = s,
                        avatarColor = "#f59e0b",
                        bio = "Sistem Yöneticisi",
                        role = "admin",
                        banned = false,
                        blockedUserIds = new List<string>(),
                        contactIds = new List<string>(),
                        createdAt = now,
                        lastSeen = now
                    });
                    SaveDatabaseLocked();
                }
                else if (adminUser.role != "admin" || adminUser.banned)
                {
                    adminUser.role = "admin";
                    adminUser.banned = false;
                    SaveDatabaseLocked();
                }
            }
        }

        private static void SaveDatabaseLocked()
        {
            try
            {
                var dir = Path.GetDirectoryName(DbFilePath);
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                var tmpPath = DbFilePath + ".tmp";
                var json = CreateSerializer().Serialize(Db);
                File.WriteAllText(tmpPath, json, Encoding.UTF8);
                if (File.Exists(DbFilePath)) File.Replace(tmpPath, DbFilePath, null);
                else File.Move(tmpPath, DbFilePath);
            }
            catch (Exception ex)
            {
                Console.WriteLine("Veritabani kayit hatasi: " + ex.Message);
            }
        }

        private static bool IsUserOnline(string userId)
        {
            return Connections.Values.Any(c => c.UserId == userId && c.Socket.State == WebSocketState.Open);
        }

        private static List<string> GetOnlineUserIds()
        {
            return Connections.Values
                .Where(c => c.Socket.State == WebSocketState.Open)
                .Select(c => c.UserId)
                .Distinct()
                .ToList();
        }

        private static Dictionary<string, object> ToPublicUser(UserRecord u, bool includePrivate)
        {
            var dict = new Dictionary<string, object>
            {
                { "id", u.id },
                { "username", u.username },
                { "displayName", u.displayName },
                { "avatarColor", string.IsNullOrEmpty(u.avatarColor) ? "#00a884" : u.avatarColor },
                { "bio", u.bio ?? "" },
                { "role", string.IsNullOrEmpty(u.role) ? "user" : u.role },
                { "banned", u.banned },
                { "createdAt", u.createdAt },
                { "lastSeen", u.lastSeen },
                { "online", IsUserOnline(u.id) }
            };
            if (includePrivate)
            {
                dict["blockedUserIds"] = u.blockedUserIds != null ? new List<string>(u.blockedUserIds) : new List<string>();
                dict["contactIds"] = u.contactIds != null ? new List<string>(u.contactIds) : new List<string>();
            }
            return dict;
        }

        private static Dictionary<string, object> ToPublicGroupLocked(GroupRecord g)
        {
            GroupCallRoom room;
            Dictionary<string, object> activeCall = null;
            if (GroupCalls.TryGetValue(g.id, out room) && room.participantIds.Count > 0)
            {
                activeCall = new Dictionary<string, object>
                {
                    { "callId", room.callId },
                    { "callType", room.callType },
                    { "startedBy", room.startedBy },
                    { "participantIds", room.participantIds.ToList() }
                };
            }
            return new Dictionary<string, object>
            {
                { "id", g.id },
                { "conversationId", "grp:" + g.id },
                { "name", g.name },
                { "description", g.description ?? "" },
                { "avatarColor", string.IsNullOrEmpty(g.avatarColor) ? "#00a884" : g.avatarColor },
                { "createdBy", g.createdBy },
                { "memberIds", new List<string>(g.memberIds) },
                { "createdAt", g.createdAt },
                { "activeCall", activeCall }
            };
        }

        private static HashSet<string> GetVisibleUserIdsLocked(UserRecord viewer)
        {
            var ids = new HashSet<string>();
            ids.Add(viewer.id);
            if (viewer.contactIds != null)
            {
                foreach (var cid in viewer.contactIds) ids.Add(cid);
            }
            foreach (var g in Db.groups)
            {
                if (g.memberIds != null && g.memberIds.Contains(viewer.id))
                {
                    foreach (var mid in g.memberIds) ids.Add(mid);
                }
            }
            foreach (var m in Db.messages)
            {
                if (m.conversationId != null && m.conversationId.StartsWith("dm:"))
                {
                    if (m.senderId == viewer.id && !string.IsNullOrEmpty(m.recipientId)) ids.Add(m.recipientId);
                    else if (m.recipientId == viewer.id && !string.IsNullOrEmpty(m.senderId)) ids.Add(m.senderId);
                }
            }
            return ids;
        }

        private static List<string> GetRelatedAudienceLocked(string subjectUserId)
        {
            var audience = new HashSet<string>();
            audience.Add(subjectUserId);
            foreach (var u in Db.users)
            {
                if (u.role == "admin") audience.Add(u.id);
                if (u.contactIds != null && u.contactIds.Contains(subjectUserId)) audience.Add(u.id);
            }
            foreach (var g in Db.groups)
            {
                if (g.memberIds != null && g.memberIds.Contains(subjectUserId))
                {
                    foreach (var mid in g.memberIds) audience.Add(mid);
                }
            }
            foreach (var m in Db.messages)
            {
                if (m.conversationId != null && m.conversationId.StartsWith("dm:"))
                {
                    if (m.senderId == subjectUserId && !string.IsNullOrEmpty(m.recipientId)) audience.Add(m.recipientId);
                    else if (m.recipientId == subjectUserId && !string.IsNullOrEmpty(m.senderId)) audience.Add(m.senderId);
                }
            }
            return audience.ToList();
        }

        private static List<string> GetAdminUserIdsLocked()
        {
            return Db.users.Where(u => u.role == "admin").Select(u => u.id).ToList();
        }

        private static string SummarizeUserAgent(string ua)
        {
            if (string.IsNullOrWhiteSpace(ua)) return "Bilinmeyen Tarayıcı";
            string browser = "Tarayıcı";
            if (ua.Contains("Edg/")) browser = "Microsoft Edge";
            else if (ua.Contains("Chrome/")) browser = "Google Chrome";
            else if (ua.Contains("Firefox/")) browser = "Mozilla Firefox";
            else if (ua.Contains("Safari/")) browser = "Safari";

            string os = "";
            if (ua.Contains("Windows")) os = "Windows";
            else if (ua.Contains("Android")) os = "Android";
            else if (ua.Contains("iPhone") || ua.Contains("iPad")) os = "iOS";
            else if (ua.Contains("Mac OS")) os = "macOS";
            else if (ua.Contains("Linux")) os = "Linux";

            return string.IsNullOrEmpty(os) ? browser : (browser + " (" + os + ")");
        }

        private static string MakeDmConversationId(string userA, string userB)
        {
            return string.CompareOrdinal(userA, userB) <= 0
                ? "dm:" + userA + ":" + userB
                : "dm:" + userB + ":" + userA;
        }

        private static bool CanAccessConversationLocked(string userId, string conversationId, out string otherUserId, out GroupRecord group)
        {
            otherUserId = null;
            group = null;
            if (string.IsNullOrEmpty(conversationId)) return false;

            if (conversationId.StartsWith("dm:"))
            {
                var parts = conversationId.Split(':');
                if (parts.Length != 3) return false;
                if (parts[1] == userId) { otherUserId = parts[2]; return true; }
                if (parts[2] == userId) { otherUserId = parts[1]; return true; }
                return false;
            }

            if (conversationId.StartsWith("grp:"))
            {
                var gid = conversationId.Substring(4);
                var g = Db.groups.FirstOrDefault(x => x.id == gid);
                if (g != null && g.memberIds != null && g.memberIds.Contains(userId))
                {
                    group = g;
                    return true;
                }
            }
            return false;
        }

        private static UserRecord AuthenticateToken(string token)
        {
            if (string.IsNullOrWhiteSpace(token)) return null;
            lock (DbLock)
            {
                var session = Db.sessions.FirstOrDefault(s => s.token == token);
                if (session == null) return null;
                var u = Db.users.FirstOrDefault(x => x.id == session.userId);
                if (u == null || u.banned) return null;
                return u;
            }
        }

        private static string ExtractToken(HttpListenerRequest req)
        {
            var auth = req.Headers["Authorization"];
            if (!string.IsNullOrEmpty(auth) && auth.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            {
                return auth.Substring(7).Trim();
            }
            var qs = req.QueryString["token"];
            if (!string.IsNullOrEmpty(qs)) return qs.Trim();
            return null;
        }

        private static async Task SendJsonResponse(HttpListenerResponse res, int statusCode, object payload)
        {
            var json = CreateSerializer().Serialize(payload);
            var bytes = Encoding.UTF8.GetBytes(json);
            res.StatusCode = statusCode;
            res.ContentType = "application/json; charset=utf-8";
            res.ContentLength64 = bytes.Length;
            res.Headers["Cache-Control"] = "no-store";
            res.Headers["Access-Control-Allow-Origin"] = "*";
            res.Headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
            res.Headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS";
            await res.OutputStream.WriteAsync(bytes, 0, bytes.Length).ConfigureAwait(false);
            res.OutputStream.Close();
        }

        private static async Task<Dictionary<string, object>> ReadJsonBody(HttpListenerRequest req)
        {
            using (var reader = new StreamReader(req.InputStream, Encoding.UTF8))
            {
                var body = await reader.ReadToEndAsync().ConfigureAwait(false);
                if (string.IsNullOrWhiteSpace(body)) return new Dictionary<string, object>();
                var parsed = CreateSerializer().DeserializeObject(body) as Dictionary<string, object>;
                return parsed ?? new Dictionary<string, object>();
            }
        }

        private static string GetString(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict != null && dict.TryGetValue(key, out val) && val != null) return val.ToString();
            return "";
        }

        private static bool GetBool(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict != null && dict.TryGetValue(key, out val) && val is bool) return (bool)val;
            return false;
        }

        private static List<string> GetStringList(Dictionary<string, object> dict, string key)
        {
            var res = new List<string>();
            object val;
            if (dict != null && dict.TryGetValue(key, out val) && val != null)
            {
                var arr = val as object[];
                if (arr != null)
                {
                    foreach (var item in arr) if (item != null) res.Add(item.ToString());
                }
                else
                {
                    var list = val as System.Collections.IEnumerable;
                    if (list != null && !(val is string))
                    {
                        foreach (var item in list) if (item != null) res.Add(item.ToString());
                    }
                }
            }
            return res;
        }

        private static async Task BroadcastToUsersAsync(IEnumerable<string> userIds, object payload)
        {
            var set = new HashSet<string>(userIds);
            var json = CreateSerializer().Serialize(payload);
            var tasks = Connections.Values
                .Where(c => set.Contains(c.UserId) && c.Socket.State == WebSocketState.Open)
                .Select(c => c.SendJsonAsync(json))
                .ToArray();
            await Task.WhenAll(tasks).ConfigureAwait(false);
        }

        private static async Task KickUserConnectionsAsync(string userId, string reasonType, string message)
        {
            var targets = Connections.Values.Where(c => c.UserId == userId).ToList();
            var json = CreateSerializer().Serialize(new { type = reasonType, message = message });
            foreach (var c in targets)
            {
                try
                {
                    await c.SendJsonAsync(json).ConfigureAwait(false);
                    if (c.Socket.State == WebSocketState.Open)
                    {
                        await c.Socket.CloseAsync(WebSocketCloseStatus.PolicyViolation, reasonType, CancellationToken.None).ConfigureAwait(false);
                    }
                }
                catch { }
            }
        }

        private static string GetMimeType(string filePath)
        {
            var ext = Path.GetExtension(filePath).ToLowerInvariant();
            switch (ext)
            {
                case ".html": return "text/html; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".js": return "application/javascript; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
                case ".webmanifest": return "application/manifest+json; charset=utf-8";
                case ".svg": return "image/svg+xml";
                case ".png": return "image/png";
                case ".jpg":
                case ".jpeg": return "image/jpeg";
                case ".ico": return "image/x-icon";
                default: return "application/octet-stream";
            }
        }

        private static async Task ServeStaticFile(HttpListenerContext ctx, string urlPath)
        {
            var rel = urlPath == "/" ? "index.html" : urlPath.TrimStart('/');
            rel = rel.Replace('/', Path.DirectorySeparatorChar);
            var fullPublic = Path.GetFullPath(PublicDir);
            var fullTarget = Path.GetFullPath(Path.Combine(fullPublic, rel));

            if (!fullTarget.StartsWith(fullPublic, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullTarget))
            {
                ctx.Response.StatusCode = 404;
                var msg = Encoding.UTF8.GetBytes("Sayfa bulunamadi");
                ctx.Response.ContentType = "text/plain; charset=utf-8";
                ctx.Response.ContentLength64 = msg.Length;
                await ctx.Response.OutputStream.WriteAsync(msg, 0, msg.Length).ConfigureAwait(false);
                ctx.Response.OutputStream.Close();
                return;
            }

            var bytes = File.ReadAllBytes(fullTarget);
            ctx.Response.StatusCode = 200;
            ctx.Response.ContentType = GetMimeType(fullTarget);
            ctx.Response.ContentLength64 = bytes.Length;
            ctx.Response.Headers["Cache-Control"] = "no-cache";
            await ctx.Response.OutputStream.WriteAsync(bytes, 0, bytes.Length).ConfigureAwait(false);
            ctx.Response.OutputStream.Close();
        }

        private static async Task HandleHttpRequest(HttpListenerContext ctx)
        {
            var req = ctx.Request;
            var res = ctx.Response;
            var path = req.Url.AbsolutePath;
            var method = req.HttpMethod.ToUpperInvariant();

            bool serverError = false;
            try
            {
                if (method == "OPTIONS")
                {
                    res.StatusCode = 204;
                    res.Headers["Access-Control-Allow-Origin"] = "*";
                    res.Headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
                    res.Headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS";
                    res.Close();
                    return;
                }

                if (path == "/ws" && req.IsWebSocketRequest)
                {
                    await HandleWebSocket(ctx).ConfigureAwait(false);
                    return;
                }

                if (path == "/health")
                {
                    await SendJsonResponse(res, 200, new { status = "ok", storage = "json" }).ConfigureAwait(false);
                    return;
                }

                if (!path.StartsWith("/api/"))
                {
                    await ServeStaticFile(ctx, path).ConfigureAwait(false);
                    return;
                }

                // Register
                if (path == "/api/auth/register" && method == "POST")
                {
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var rawUsername = GetString(body, "username").Trim().ToLowerInvariant();
                    var displayName = GetString(body, "displayName").Trim();
                    var password = GetString(body, "password");
                    var avatarColor = GetString(body, "avatarColor").Trim();

                    if (!UsernameRegex.IsMatch(rawUsername))
                    {
                        await SendJsonResponse(res, 400, new { error = "Kullanıcı adı 3-20 karakter olmalı; yalnızca küçük harf, rakam, '.', '_' veya '-' içerebilir." }).ConfigureAwait(false);
                        return;
                    }
                    if (string.IsNullOrWhiteSpace(displayName) || displayName.Length > 40)
                    {
                        await SendJsonResponse(res, 400, new { error = "Görünen ad 1-40 karakter arasında olmalıdır." }).ConfigureAwait(false);
                        return;
                    }
                    if (string.IsNullOrEmpty(password) || password.Length < 4)
                    {
                        await SendJsonResponse(res, 400, new { error = "Şifre en az 4 karakter olmalıdır." }).ConfigureAwait(false);
                        return;
                    }
                    if (!Regex.IsMatch(avatarColor, "^#[0-9a-fA-F]{6}$"))
                    {
                        avatarColor = DefaultColors[Math.Abs(rawUsername.GetHashCode()) % DefaultColors.Length];
                    }

                    string hash, salt;
                    HashPassword(password, out hash, out salt);

                    UserRecord newUser;
                    string token;
                    var ua = SummarizeUserAgent(req.UserAgent);
                    lock (DbLock)
                    {
                        if (Db.users.Any(u => u.username == rawUsername))
                        {
                            newUser = null;
                            token = null;
                        }
                        else
                        {
                            var now = NowMs();
                            var isOwner = !string.IsNullOrEmpty(ConfiguredAdminUsername)
                                ? (rawUsername == ConfiguredAdminUsername)
                                : (Db.users.Count == 0);
                            newUser = new UserRecord
                            {
                                id = "u_" + Guid.NewGuid().ToString("N").Substring(0, 10),
                                username = rawUsername,
                                displayName = displayName,
                                passwordHash = hash,
                                passwordSalt = salt,
                                avatarColor = avatarColor,
                                bio = "Merhaba! Sohbet uygulamasına katıldım.",
                                role = isOwner ? "admin" : "user",
                                banned = false,
                                blockedUserIds = new List<string>(),
                                contactIds = new List<string>(),
                                createdAt = now,
                                lastSeen = now
                            };
                            Db.users.Add(newUser);
                            token = GenerateRandomToken(32);
                            Db.sessions.Add(new SessionRecord
                            {
                                id = "s_" + Guid.NewGuid().ToString("N").Substring(0, 8),
                                token = token,
                                userId = newUser.id,
                                userAgent = ua,
                                createdAt = now
                            });
                            SaveDatabaseLocked();
                        }
                    }

                    if (newUser == null)
                    {
                        await SendJsonResponse(res, 409, new { error = "Bu kullanıcı adı zaten alınmış." }).ConfigureAwait(false);
                        return;
                    }

                    List<string> adminIds;
                    lock (DbLock) { adminIds = GetAdminUserIdsLocked(); }
                    await BroadcastToUsersAsync(adminIds, new { type = "user_registered", user = ToPublicUser(newUser, false) }).ConfigureAwait(false);
                    await SendJsonResponse(res, 201, new { token = token, user = ToPublicUser(newUser, true) }).ConfigureAwait(false);
                    return;
                }

                // Login & Admin Login
                if ((path == "/api/auth/login" || path == "/api/auth/admin-login") && method == "POST")
                {
                    var isAdminEndpoint = path == "/api/auth/admin-login";
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var rawUsername = GetString(body, "username").Trim().ToLowerInvariant().TrimStart('@');
                    var password = GetString(body, "password");

                    UserRecord user;
                    lock (DbLock) { user = Db.users.FirstOrDefault(u => u.username == rawUsername); }

                    if (user == null || !VerifyPassword(password, user.passwordHash, user.passwordSalt))
                    {
                        await SendJsonResponse(res, 401, new { error = "Kullanıcı adı veya şifre hatalı." }).ConfigureAwait(false);
                        return;
                    }
                    if (isAdminEndpoint && user.role != "admin")
                    {
                        await SendJsonResponse(res, 403, new { error = "Bu hesap yönetici (Admin) yetkisine sahip değil." }).ConfigureAwait(false);
                        return;
                    }
                    if (user.banned)
                    {
                        await SendJsonResponse(res, 403, new { error = "Hesabınız yönetici tarafından askıya alınmıştır." }).ConfigureAwait(false);
                        return;
                    }

                    var token = GenerateRandomToken(32);
                    var ua = SummarizeUserAgent(req.UserAgent);
                    lock (DbLock)
                    {
                        var now = NowMs();
                        user.lastSeen = now;
                        Db.sessions.Add(new SessionRecord
                        {
                            id = "s_" + Guid.NewGuid().ToString("N").Substring(0, 8),
                            token = token,
                            userId = user.id,
                            userAgent = ua,
                            createdAt = now
                        });
                        SaveDatabaseLocked();
                    }

                    await SendJsonResponse(res, 200, new { token = token, user = ToPublicUser(user, true) }).ConfigureAwait(false);
                    return;
                }

                // Authenticated endpoints
                var authToken = ExtractToken(req);
                var currentUser = AuthenticateToken(authToken);
                if (currentUser == null)
                {
                    await SendJsonResponse(res, 401, new { error = "Oturum geçersiz veya süresi dolmuş." }).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/auth/logout" && method == "POST")
                {
                    lock (DbLock) { Db.sessions.RemoveAll(s => s.token == authToken); SaveDatabaseLocked(); }
                    await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/me" && method == "GET")
                {
                    await SendJsonResponse(res, 200, new { user = ToPublicUser(currentUser, true) }).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/me" && method == "PUT")
                {
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var displayName = GetString(body, "displayName").Trim();
                    var bio = GetString(body, "bio").Trim();
                    var avatarColor = GetString(body, "avatarColor").Trim();

                    if (string.IsNullOrWhiteSpace(displayName) || displayName.Length > 40)
                    {
                        await SendJsonResponse(res, 400, new { error = "Görünen ad 1-40 karakter olmalıdır." }).ConfigureAwait(false);
                        return;
                    }
                    if (bio.Length > 120) bio = bio.Substring(0, 120);

                    lock (DbLock)
                    {
                        currentUser.displayName = displayName;
                        currentUser.bio = bio;
                        if (Regex.IsMatch(avatarColor, "^#[0-9a-fA-F]{6}$")) currentUser.avatarColor = avatarColor;
                        SaveDatabaseLocked();
                    }

                    List<string> audience;
                    lock (DbLock) { audience = GetRelatedAudienceLocked(currentUser.id); }
                    await BroadcastToUsersAsync(audience, new { type = "user_updated", user = ToPublicUser(currentUser, false) }).ConfigureAwait(false);
                    await SendJsonResponse(res, 200, new { user = ToPublicUser(currentUser, true) }).ConfigureAwait(false);
                    return;
                }

                // ================= CONTACTS =================
                if (path == "/api/contacts" && method == "POST")
                {
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var targetUsername = GetString(body, "username").Trim().ToLowerInvariant().TrimStart('@');
                    if (string.IsNullOrEmpty(targetUsername))
                    {
                        await SendJsonResponse(res, 400, new { error = "Lütfen bir kullanıcı adı girin." }).ConfigureAwait(false);
                        return;
                    }

                    UserRecord target = null;
                    string errMsg = null;
                    lock (DbLock)
                    {
                        target = Db.users.FirstOrDefault(u => u.username == targetUsername && !u.banned);
                        if (target == null) errMsg = "Bu kullanıcı adına sahip bir hesap bulunamadı.";
                        else if (target.id == currentUser.id) errMsg = "Kendinizi kişi olarak ekleyemezsiniz.";
                        else
                        {
                            if (currentUser.contactIds == null) currentUser.contactIds = new List<string>();
                            if (!currentUser.contactIds.Contains(target.id))
                            {
                                currentUser.contactIds.Add(target.id);
                                SaveDatabaseLocked();
                            }
                        }
                    }

                    if (errMsg != null)
                    {
                        await SendJsonResponse(res, target == null ? 404 : 400, new { error = errMsg }).ConfigureAwait(false);
                        return;
                    }

                    await SendJsonResponse(res, 200, new { user = ToPublicUser(target, false), contactIds = currentUser.contactIds }).ConfigureAwait(false);
                    return;
                }

                if (path.StartsWith("/api/contacts/") && method == "DELETE")
                {
                    var targetId = path.Substring("/api/contacts/".Length);
                    lock (DbLock)
                    {
                        if (currentUser.contactIds != null)
                        {
                            currentUser.contactIds.RemoveAll(id => id == targetId);
                            SaveDatabaseLocked();
                        }
                    }
                    await SendJsonResponse(res, 200, new { ok = true, contactIds = currentUser.contactIds ?? new List<string>() }).ConfigureAwait(false);
                    return;
                }

                // ================= GROUPS =================
                if (path == "/api/groups" && method == "GET")
                {
                    List<Dictionary<string, object>> myGroups;
                    lock (DbLock)
                    {
                        myGroups = Db.groups
                            .Where(g => g.memberIds != null && g.memberIds.Contains(currentUser.id))
                            .OrderByDescending(g => g.createdAt)
                            .Select(g => ToPublicGroupLocked(g))
                            .ToList();
                    }
                    await SendJsonResponse(res, 200, new { groups = myGroups }).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/groups" && method == "POST")
                {
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var name = GetString(body, "name").Trim();
                    var description = GetString(body, "description").Trim();
                    var avatarColor = GetString(body, "avatarColor").Trim();
                    var requestedIds = GetStringList(body, "memberIds");

                    if (string.IsNullOrWhiteSpace(name) || name.Length > 50)
                    {
                        await SendJsonResponse(res, 400, new { error = "Grup adı 1-50 karakter olmalıdır." }).ConfigureAwait(false);
                        return;
                    }
                    if (description.Length > 150) description = description.Substring(0, 150);
                    if (!Regex.IsMatch(avatarColor, "^#[0-9a-fA-F]{6}$"))
                    {
                        avatarColor = DefaultColors[Math.Abs(name.GetHashCode()) % DefaultColors.Length];
                    }

                    GroupRecord grp;
                    Dictionary<string, object> pubGroup;
                    List<Dictionary<string, object>> memberProfiles;
                    lock (DbLock)
                    {
                        var members = new HashSet<string>();
                        members.Add(currentUser.id);
                        foreach (var mid in requestedIds)
                        {
                            if (Db.users.Any(u => u.id == mid && !u.banned)) members.Add(mid);
                        }
                        grp = new GroupRecord
                        {
                            id = "g_" + Guid.NewGuid().ToString("N").Substring(0, 10),
                            name = name,
                            description = description,
                            avatarColor = avatarColor,
                            createdBy = currentUser.id,
                            memberIds = members.ToList(),
                            createdAt = NowMs()
                        };
                        Db.groups.Add(grp);
                        SaveDatabaseLocked();
                        pubGroup = ToPublicGroupLocked(grp);
                        memberProfiles = Db.users.Where(u => members.Contains(u.id)).Select(u => ToPublicUser(u, false)).ToList();
                    }

                    await BroadcastToUsersAsync(grp.memberIds, new
                    {
                        type = "group_created",
                        group = pubGroup,
                        members = memberProfiles
                    }).ConfigureAwait(false);

                    await SendJsonResponse(res, 201, new { group = pubGroup, members = memberProfiles }).ConfigureAwait(false);
                    return;
                }

                // POST /api/groups/{id}/members
                if (path.StartsWith("/api/groups/") && path.EndsWith("/members") && method == "POST")
                {
                    var gid = path.Substring("/api/groups/".Length, path.Length - "/api/groups/".Length - "/members".Length);
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var uname = GetString(body, "username").Trim().ToLowerInvariant().TrimStart('@');
                    var uid = GetString(body, "userId").Trim();

                    Dictionary<string, object> pubGroup = null;
                    List<string> audience = null;
                    List<Dictionary<string, object>> memberProfiles = null;
                    string errMsg = null;

                    lock (DbLock)
                    {
                        var grp = Db.groups.FirstOrDefault(g => g.id == gid);
                        if (grp == null || !grp.memberIds.Contains(currentUser.id))
                        {
                            errMsg = "Grup bulunamadı veya yetkiniz yok.";
                        }
                        else
                        {
                            UserRecord target = !string.IsNullOrEmpty(uid)
                                ? Db.users.FirstOrDefault(u => u.id == uid && !u.banned)
                                : Db.users.FirstOrDefault(u => u.username == uname && !u.banned);
                            if (target == null)
                            {
                                errMsg = "Eklenecek kullanıcı bulunamadı.";
                            }
                            else
                            {
                                if (!grp.memberIds.Contains(target.id))
                                {
                                    grp.memberIds.Add(target.id);
                                    SaveDatabaseLocked();
                                }
                                pubGroup = ToPublicGroupLocked(grp);
                                audience = new List<string>(grp.memberIds);
                                memberProfiles = Db.users.Where(u => grp.memberIds.Contains(u.id)).Select(u => ToPublicUser(u, false)).ToList();
                            }
                        }
                    }

                    if (errMsg != null)
                    {
                        await SendJsonResponse(res, 400, new { error = errMsg }).ConfigureAwait(false);
                        return;
                    }

                    await BroadcastToUsersAsync(audience, new { type = "group_updated", group = pubGroup, members = memberProfiles }).ConfigureAwait(false);
                    await SendJsonResponse(res, 200, new { group = pubGroup, members = memberProfiles }).ConfigureAwait(false);
                    return;
                }

                // DELETE /api/groups/{id}/members/{uid}
                if (path.StartsWith("/api/groups/") && path.Contains("/members/") && method == "DELETE")
                {
                    var rest = path.Substring("/api/groups/".Length);
                    var idx = rest.IndexOf("/members/", StringComparison.Ordinal);
                    var gid = rest.Substring(0, idx);
                    var targetUid = rest.Substring(idx + "/members/".Length);

                    Dictionary<string, object> pubGroup = null;
                    List<string> remaining = null;
                    bool deletedGroup = false;
                    string errMsg = null;

                    lock (DbLock)
                    {
                        var grp = Db.groups.FirstOrDefault(g => g.id == gid);
                        if (grp == null || !grp.memberIds.Contains(currentUser.id))
                        {
                            errMsg = "Grup bulunamadı.";
                        }
                        else if (targetUid != currentUser.id && grp.createdBy != currentUser.id && currentUser.role != "admin")
                        {
                            errMsg = "Yalnızca grup kurucusu üye çıkarabilir.";
                        }
                        else
                        {
                            grp.memberIds.RemoveAll(id => id == targetUid);
                            if (grp.memberIds.Count == 0)
                            {
                                Db.groups.Remove(grp);
                                Db.messages.RemoveAll(m => m.conversationId == "grp:" + gid);
                                GroupCalls.Remove(gid);
                                deletedGroup = true;
                                remaining = new List<string>();
                            }
                            else
                            {
                                if (grp.createdBy == targetUid) grp.createdBy = grp.memberIds[0];
                                pubGroup = ToPublicGroupLocked(grp);
                                remaining = new List<string>(grp.memberIds);
                            }
                            SaveDatabaseLocked();
                        }
                    }

                    if (errMsg != null)
                    {
                        await SendJsonResponse(res, 403, new { error = errMsg }).ConfigureAwait(false);
                        return;
                    }

                    await BroadcastToUsersAsync(new[] { targetUid }, new { type = "group_removed", groupId = gid }).ConfigureAwait(false);
                    if (!deletedGroup && remaining != null && remaining.Count > 0)
                    {
                        await BroadcastToUsersAsync(remaining, new { type = "group_updated", group = pubGroup }).ConfigureAwait(false);
                    }
                    await SendJsonResponse(res, 200, new { ok = true, group = pubGroup }).ConfigureAwait(false);
                    return;
                }

                // DELETE /api/groups/{id}
                if (path.StartsWith("/api/groups/") && method == "DELETE")
                {
                    var gid = path.Substring("/api/groups/".Length);
                    List<string> oldMembers = null;
                    string errMsg = null;
                    lock (DbLock)
                    {
                        var grp = Db.groups.FirstOrDefault(g => g.id == gid);
                        if (grp == null) errMsg = "Grup bulunamadı.";
                        else if (grp.createdBy != currentUser.id && currentUser.role != "admin") errMsg = "Grubu yalnızca kurucusu silebilir.";
                        else
                        {
                            oldMembers = new List<string>(grp.memberIds);
                            Db.groups.Remove(grp);
                            Db.messages.RemoveAll(m => m.conversationId == "grp:" + gid);
                            GroupCalls.Remove(gid);
                            SaveDatabaseLocked();
                        }
                    }
                    if (errMsg != null)
                    {
                        await SendJsonResponse(res, 403, new { error = errMsg }).ConfigureAwait(false);
                        return;
                    }
                    await BroadcastToUsersAsync(oldMembers, new { type = "group_removed", groupId = gid }).ConfigureAwait(false);
                    await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                    return;
                }

                // ================= ACCOUNT PANEL ENDPOINTS (EACH USER MANAGES OWN ACCOUNT) =================
                if (path == "/api/account/overview" && method == "GET")
                {
                    Dictionary<string, object> payload;
                    lock (DbLock)
                    {
                        var sentCount = Db.messages.Count(m => m.senderId == currentUser.id && !m.deleted);
                        var recvCount = Db.messages.Count(m => m.recipientId == currentUser.id && !m.deleted);
                        var dmConvs = Db.messages
                            .Where(m => m.conversationId.StartsWith("dm:") && (m.senderId == currentUser.id || m.recipientId == currentUser.id))
                            .Select(m => m.conversationId).Distinct().Count();
                        var sessions = Db.sessions
                            .Where(s => s.userId == currentUser.id)
                            .OrderByDescending(s => s.createdAt)
                            .Select(s => new Dictionary<string, object>
                            {
                                { "id", s.id }, { "userAgent", s.userAgent ?? "Tarayıcı" },
                                { "createdAt", s.createdAt }, { "isCurrent", s.token == authToken }
                            }).ToList();
                        var blockedIds = currentUser.blockedUserIds ?? new List<string>();
                        var blockedUsers = Db.users.Where(u => blockedIds.Contains(u.id)).Select(u => ToPublicUser(u, false)).ToList();

                        payload = new Dictionary<string, object>
                        {
                            { "user", ToPublicUser(currentUser, true) },
                            { "stats", new Dictionary<string, object>
                                {
                                    { "totalMessagesSent", sentCount },
                                    { "totalMessagesReceived", recvCount },
                                    { "dmConversationsCount", dmConvs },
                                    { "activeSessionsCount", sessions.Count },
                                    { "joinedAt", currentUser.createdAt }
                                }
                            },
                            { "sessions", sessions },
                            { "blockedUsers", blockedUsers }
                        };
                    }
                    await SendJsonResponse(res, 200, payload).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/account/password" && method == "PUT")
                {
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var currentPwd = GetString(body, "currentPassword");
                    var newPwd = GetString(body, "newPassword");
                    if (!VerifyPassword(currentPwd, currentUser.passwordHash, currentUser.passwordSalt))
                    {
                        await SendJsonResponse(res, 400, new { error = "Mevcut şifreniz hatalı." }).ConfigureAwait(false);
                        return;
                    }
                    if (string.IsNullOrEmpty(newPwd) || newPwd.Length < 4)
                    {
                        await SendJsonResponse(res, 400, new { error = "Yeni şifre en az 4 karakter olmalıdır." }).ConfigureAwait(false);
                        return;
                    }
                    string hash, salt;
                    HashPassword(newPwd, out hash, out salt);
                    lock (DbLock) { currentUser.passwordHash = hash; currentUser.passwordSalt = salt; SaveDatabaseLocked(); }
                    await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/account/sessions/revoke-others" && method == "POST")
                {
                    int removedCount;
                    lock (DbLock)
                    {
                        removedCount = Db.sessions.RemoveAll(s => s.userId == currentUser.id && s.token != authToken);
                        SaveDatabaseLocked();
                    }
                    await SendJsonResponse(res, 200, new { ok = true, removedCount = removedCount }).ConfigureAwait(false);
                    return;
                }

                if (path.StartsWith("/api/account/sessions/") && method == "DELETE")
                {
                    var sessId = path.Substring("/api/account/sessions/".Length);
                    bool removed;
                    lock (DbLock)
                    {
                        removed = Db.sessions.RemoveAll(s => s.userId == currentUser.id && s.id == sessId && s.token != authToken) > 0;
                        if (removed) SaveDatabaseLocked();
                    }
                    if (!removed)
                    {
                        await SendJsonResponse(res, 400, new { error = "Oturum bulunamadı veya mevcut oturum buradan kapatılamaz." }).ConfigureAwait(false);
                        return;
                    }
                    await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                    return;
                }

                if (path.StartsWith("/api/account/block/") && (method == "POST" || method == "DELETE"))
                {
                    var targetId = path.Substring("/api/account/block/".Length);
                    if (targetId == currentUser.id)
                    {
                        await SendJsonResponse(res, 400, new { error = "Kendinizi engelleyemezsiniz." }).ConfigureAwait(false);
                        return;
                    }
                    lock (DbLock)
                    {
                        if (currentUser.blockedUserIds == null) currentUser.blockedUserIds = new List<string>();
                        if (method == "POST") { if (!currentUser.blockedUserIds.Contains(targetId)) currentUser.blockedUserIds.Add(targetId); }
                        else currentUser.blockedUserIds.RemoveAll(id => id == targetId);
                        SaveDatabaseLocked();
                    }
                    await SendJsonResponse(res, 200, new { ok = true, blockedUserIds = currentUser.blockedUserIds }).ConfigureAwait(false);
                    return;
                }

                // ================= ADMIN PANEL ENDPOINTS =================
                if (path.StartsWith("/api/admin/"))
                {
                    if (currentUser.role != "admin")
                    {
                        await SendJsonResponse(res, 403, new { error = "Bu işlem için yönetici (Admin) yetkisi gereklidir." }).ConfigureAwait(false);
                        return;
                    }

                    if (path == "/api/admin/overview" && method == "GET")
                    {
                        Dictionary<string, object> payload;
                        lock (DbLock)
                        {
                            var msgCounts = Db.messages.Where(m => !m.deleted).GroupBy(m => m.senderId).ToDictionary(g => g.Key, g => g.Count());
                            var users = Db.users
                                .OrderByDescending(u => u.role == "admin")
                                .ThenBy(u => u.displayName, StringComparer.CurrentCultureIgnoreCase)
                                .Select(u => { var d = ToPublicUser(u, false); int cnt; d["messageCount"] = msgCounts.TryGetValue(u.id, out cnt) ? cnt : 0; return d; })
                                .ToList();
                            var activeMsgs = Db.messages.Where(m => !m.deleted).ToList();
                            var groups = Db.groups
                                .OrderByDescending(g => g.createdAt)
                                .Select(g =>
                                {
                                    var gd = ToPublicGroupLocked(g);
                                    gd["messageCount"] = activeMsgs.Count(m => m.conversationId == "grp:" + g.id);
                                    return gd;
                                })
                                .ToList();

                            var userLookup = Db.users.ToDictionary(u => u.id, u => u);
                            var groupLookup = Db.groups.ToDictionary(g => g.id, g => g);
                            var recentMsgs = activeMsgs
                                .OrderByDescending(m => m.createdAt)
                                .Take(80)
                                .Select(m =>
                                {
                                    UserRecord su; UserRecord ru; GroupRecord gr;
                                    string senderName = userLookup.TryGetValue(m.senderId, out su) ? su.displayName + " (@" + su.username + ")" : m.senderId;
                                    string targetName = "";
                                    if (m.conversationId.StartsWith("grp:"))
                                    {
                                        var gid = m.conversationId.Substring(4);
                                        targetName = "Grup: " + (groupLookup.TryGetValue(gid, out gr) ? gr.name : gid);
                                    }
                                    else if (!string.IsNullOrEmpty(m.recipientId) && userLookup.TryGetValue(m.recipientId, out ru))
                                    {
                                        targetName = ru.displayName + " (@" + ru.username + ")";
                                    }
                                    return new Dictionary<string, object>
                                    {
                                        { "id", m.id },
                                        { "conversationId", m.conversationId },
                                        { "senderId", m.senderId },
                                        { "senderName", senderName },
                                        { "targetName", targetName },
                                        { "text", m.text ?? "" },
                                        { "hasImage", !string.IsNullOrEmpty(m.imageData) },
                                        { "createdAt", m.createdAt }
                                    };
                                })
                                .ToList();

                            payload = new Dictionary<string, object>
                            {
                                { "stats", new Dictionary<string, object>
                                    {
                                        { "totalUsers", Db.users.Count },
                                        { "onlineUsers", GetOnlineUserIds().Count },
                                        { "bannedUsers", Db.users.Count(u => u.banned) },
                                        { "totalMessages", activeMsgs.Count },
                                        { "totalGroups", Db.groups.Count },
                                        { "activeGroupCalls", GroupCalls.Values.Count(r => r.participantIds.Count > 0) }
                                    }
                                },
                                { "users", users },
                                { "groups", groups },
                                { "recentMessages", recentMsgs }
                            };
                        }
                        await SendJsonResponse(res, 200, payload).ConfigureAwait(false);
                        return;
                    }

                    // Admin reset any user's password: PUT /api/admin/users/{id}/password
                    if (path.StartsWith("/api/admin/users/") && path.EndsWith("/password") && method == "PUT")
                    {
                        var targetId = path.Substring("/api/admin/users/".Length, path.Length - "/api/admin/users/".Length - "/password".Length);
                        var body = await ReadJsonBody(req).ConfigureAwait(false);
                        var newPwd = GetString(body, "newPassword");
                        if (string.IsNullOrEmpty(newPwd) || newPwd.Length < 4)
                        {
                            await SendJsonResponse(res, 400, new { error = "Yeni şifre en az 4 karakter olmalıdır." }).ConfigureAwait(false);
                            return;
                        }
                        string hash, salt;
                        HashPassword(newPwd, out hash, out salt);
                        bool found = false;
                        lock (DbLock)
                        {
                            var t = Db.users.FirstOrDefault(u => u.id == targetId);
                            if (t != null) { t.passwordHash = hash; t.passwordSalt = salt; SaveDatabaseLocked(); found = true; }
                        }
                        if (!found) { await SendJsonResponse(res, 404, new { error = "Kullanıcı bulunamadı." }).ConfigureAwait(false); return; }
                        await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                        return;
                    }

                    // Admin force-logout (kick) any user: POST /api/admin/users/{id}/kick
                    if (path.StartsWith("/api/admin/users/") && path.EndsWith("/kick") && method == "POST")
                    {
                        var targetId = path.Substring("/api/admin/users/".Length, path.Length - "/api/admin/users/".Length - "/kick".Length);
                        if (targetId == currentUser.id) { await SendJsonResponse(res, 400, new { error = "Kendi oturumunuzu buradan atamazsınız." }).ConfigureAwait(false); return; }
                        lock (DbLock) { Db.sessions.RemoveAll(s => s.userId == targetId); SaveDatabaseLocked(); }
                        await KickUserConnectionsAsync(targetId, "account_banned", "Oturumunuz yönetici tarafından sonlandırıldı.").ConfigureAwait(false);
                        await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                        return;
                    }

                    // Admin join any group: POST /api/admin/groups/{id}/join
                    if (path.StartsWith("/api/admin/groups/") && path.EndsWith("/join") && method == "POST")
                    {
                        var gid = path.Substring("/api/admin/groups/".Length, path.Length - "/api/admin/groups/".Length - "/join".Length);
                        Dictionary<string, object> pubGrp = null;
                        List<Dictionary<string, object>> memProfs = null;
                        lock (DbLock)
                        {
                            var g = Db.groups.FirstOrDefault(x => x.id == gid);
                            if (g != null)
                            {
                                if (!g.memberIds.Contains(currentUser.id)) { g.memberIds.Add(currentUser.id); SaveDatabaseLocked(); }
                                pubGrp = ToPublicGroupLocked(g);
                                memProfs = Db.users.Where(u => g.memberIds.Contains(u.id)).Select(u => ToPublicUser(u, false)).ToList();
                            }
                        }
                        if (pubGrp == null) { await SendJsonResponse(res, 404, new { error = "Grup bulunamadı." }).ConfigureAwait(false); return; }
                        await SendJsonResponse(res, 200, new { group = pubGrp, members = memProfs }).ConfigureAwait(false);
                        return;
                    }

                    // Admin broadcast announcement to all users: POST /api/admin/broadcast
                    if (path == "/api/admin/broadcast" && method == "POST")
                    {
                        var body = await ReadJsonBody(req).ConfigureAwait(false);
                        var text = GetString(body, "text").Trim();
                        if (string.IsNullOrEmpty(text)) { await SendJsonResponse(res, 400, new { error = "Duyuru metni boş olamaz." }).ConfigureAwait(false); return; }
                        if (text.Length > 2000) text = text.Substring(0, 2000);
                        List<string> targetUserIds;
                        lock (DbLock)
                        {
                            targetUserIds = Db.users.Where(u => u.id != currentUser.id && !u.banned).Select(u => u.id).ToList();
                        }
                        int sent = 0;
                        foreach (var tid in targetUserIds)
                        {
                            var d = new Dictionary<string, object>
                            {
                                { "recipientId", tid },
                                { "text", "📢 Yönetici Duyurusu:\n" + text }
                            };
                            var r = await ProcessSendMessage(currentUser, d).ConfigureAwait(false);
                            if (r.Item1 == null) sent++;
                        }
                        await SendJsonResponse(res, 200, new { ok = true, sentCount = sent }).ConfigureAwait(false);
                        return;
                    }

                    if (path == "/api/admin/users" && method == "POST")
                    {
                        var body = await ReadJsonBody(req).ConfigureAwait(false);
                        var rawUsername = GetString(body, "username").Trim().ToLowerInvariant();
                        var displayName = GetString(body, "displayName").Trim();
                        var password = GetString(body, "password");
                        var avatarColor = GetString(body, "avatarColor").Trim();

                        if (!UsernameRegex.IsMatch(rawUsername)) { await SendJsonResponse(res, 400, new { error = "Geçersiz kullanıcı adı." }).ConfigureAwait(false); return; }
                        if (string.IsNullOrWhiteSpace(displayName) || displayName.Length > 40) { await SendJsonResponse(res, 400, new { error = "Görünen ad 1-40 karakter olmalıdır." }).ConfigureAwait(false); return; }
                        if (string.IsNullOrEmpty(password) || password.Length < 4) { await SendJsonResponse(res, 400, new { error = "Şifre en az 4 karakter olmalıdır." }).ConfigureAwait(false); return; }
                        if (!Regex.IsMatch(avatarColor, "^#[0-9a-fA-F]{6}$")) avatarColor = DefaultColors[Math.Abs(rawUsername.GetHashCode()) % DefaultColors.Length];

                        string hash, salt;
                        HashPassword(password, out hash, out salt);
                        UserRecord created = null;
                        lock (DbLock)
                        {
                            if (!Db.users.Any(u => u.username == rawUsername))
                            {
                                var now = NowMs();
                                created = new UserRecord
                                {
                                    id = "u_" + Guid.NewGuid().ToString("N").Substring(0, 10),
                                    username = rawUsername,
                                    displayName = displayName,
                                    passwordHash = hash,
                                    passwordSalt = salt,
                                    avatarColor = avatarColor,
                                    bio = "Yönetici tarafından eklendi.",
                                    role = "user",
                                    banned = false,
                                    blockedUserIds = new List<string>(),
                                    contactIds = new List<string>(),
                                    createdAt = now,
                                    lastSeen = now
                                };
                                Db.users.Add(created);
                                SaveDatabaseLocked();
                            }
                        }
                        if (created == null) { await SendJsonResponse(res, 409, new { error = "Bu kullanıcı adı zaten mevcut." }).ConfigureAwait(false); return; }
                        var pub = ToPublicUser(created, false);
                        List<string> admIds;
                        lock (DbLock) { admIds = GetAdminUserIdsLocked(); }
                        await BroadcastToUsersAsync(admIds, new { type = "user_registered", user = pub }).ConfigureAwait(false);
                        await SendJsonResponse(res, 201, new { user = pub }).ConfigureAwait(false);
                        return;
                    }

                    if (path.StartsWith("/api/admin/users/") && path.EndsWith("/role") && method == "PUT")
                    {
                        await SendJsonResponse(res, 403, new { error = "Panel erişimi yalnızca tek sahip (yönetici) hesabına özeldir." }).ConfigureAwait(false);
                        return;
                    }

                    if (path.StartsWith("/api/admin/users/") && path.EndsWith("/ban") && method == "PUT")
                    {
                        var targetId = path.Substring("/api/admin/users/".Length, path.Length - "/api/admin/users/".Length - "/ban".Length);
                        var body = await ReadJsonBody(req).ConfigureAwait(false);
                        var banFlag = GetBool(body, "banned");
                        UserRecord target = null;
                        string errMsg = null;
                        lock (DbLock)
                        {
                            target = Db.users.FirstOrDefault(u => u.id == targetId);
                            if (target == null) errMsg = "Kullanıcı bulunamadı.";
                            else if (target.id == currentUser.id) errMsg = "Kendi hesabınızı yasaklayamazsınız.";
                            else
                            {
                                target.banned = banFlag;
                                if (banFlag) Db.sessions.RemoveAll(s => s.userId == target.id);
                                SaveDatabaseLocked();
                            }
                        }
                        if (errMsg != null) { await SendJsonResponse(res, 400, new { error = errMsg }).ConfigureAwait(false); return; }
                        if (banFlag) await KickUserConnectionsAsync(target.id, "account_banned", "Hesabınız yönetici tarafından askıya alındı.").ConfigureAwait(false);
                        List<string> aud;
                        lock (DbLock) { aud = GetRelatedAudienceLocked(target.id); }
                        await BroadcastToUsersAsync(aud, new { type = "user_updated", user = ToPublicUser(target, false) }).ConfigureAwait(false);
                        await SendJsonResponse(res, 200, new { user = ToPublicUser(target, false) }).ConfigureAwait(false);
                        return;
                    }

                    if (path.StartsWith("/api/admin/users/") && method == "DELETE")
                    {
                        var targetId = path.Substring("/api/admin/users/".Length);
                        string errMsg = null;
                        List<string> aud = null;
                        lock (DbLock)
                        {
                            var target = Db.users.FirstOrDefault(u => u.id == targetId);
                            if (target == null) errMsg = "Kullanıcı bulunamadı.";
                            else if (target.id == currentUser.id) errMsg = "Kendi hesabınızı silemezsiniz.";
                            else
                            {
                                aud = GetRelatedAudienceLocked(targetId);
                                Db.users.RemoveAll(u => u.id == targetId);
                                Db.sessions.RemoveAll(s => s.userId == targetId);
                                Db.messages.RemoveAll(m => m.senderId == targetId || m.recipientId == targetId);
                                foreach (var u in Db.users)
                                {
                                    if (u.blockedUserIds != null) u.blockedUserIds.RemoveAll(id => id == targetId);
                                    if (u.contactIds != null) u.contactIds.RemoveAll(id => id == targetId);
                                }
                                foreach (var g in Db.groups)
                                {
                                    if (g.memberIds != null) g.memberIds.RemoveAll(id => id == targetId);
                                }
                                Db.groups.RemoveAll(g => g.memberIds == null || g.memberIds.Count == 0);
                                SaveDatabaseLocked();
                            }
                        }
                        if (errMsg != null) { await SendJsonResponse(res, 400, new { error = errMsg }).ConfigureAwait(false); return; }
                        await KickUserConnectionsAsync(targetId, "account_deleted", "Hesabınız yönetici tarafından silindi.").ConfigureAwait(false);
                        await BroadcastToUsersAsync(aud, new { type = "user_deleted", userId = targetId }).ConfigureAwait(false);
                        await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                        return;
                    }

                    await SendJsonResponse(res, 404, new { error = "Yönetici uç noktası bulunamadı." }).ConfigureAwait(false);
                    return;
                }

                // Visible users (self + contacts + group members + DM partners)
                if (path == "/api/users" && method == "GET")
                {
                    List<Dictionary<string, object>> list;
                    List<string> visibleOnline;
                    lock (DbLock)
                    {
                        var visibleIds = GetVisibleUserIdsLocked(currentUser);
                        list = Db.users
                            .Where(u => visibleIds.Contains(u.id))
                            .OrderBy(u => u.displayName, StringComparer.CurrentCultureIgnoreCase)
                            .Select(u => ToPublicUser(u, u.id == currentUser.id))
                            .ToList();
                        visibleOnline = GetOnlineUserIds().Where(id => visibleIds.Contains(id)).ToList();
                    }
                    await SendJsonResponse(res, 200, new { users = list, onlineUserIds = visibleOnline }).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/conversations" && method == "GET")
                {
                    var summaries = new List<Dictionary<string, object>>();
                    lock (DbLock)
                    {
                        var relevant = Db.messages.Where(m =>
                        {
                            string other; GroupRecord grp;
                            return CanAccessConversationLocked(currentUser.id, m.conversationId, out other, out grp);
                        });
                        foreach (var g in relevant.GroupBy(m => m.conversationId))
                        {
                            var lastMsg = g.OrderByDescending(m => m.createdAt).FirstOrDefault();
                            var unread = g.Count(m => !m.deleted && m.senderId != currentUser.id && (m.readBy == null || !m.readBy.Contains(currentUser.id)));
                            summaries.Add(new Dictionary<string, object>
                            {
                                { "conversationId", g.Key },
                                { "lastMessage", lastMsg },
                                { "unreadCount", unread }
                            });
                        }
                    }
                    await SendJsonResponse(res, 200, new { conversations = summaries }).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/messages" && method == "GET")
                {
                    var convId = req.QueryString["conversationId"] ?? "";
                    List<MessageRecord> msgs = null;
                    bool allowed;
                    lock (DbLock)
                    {
                        string otherId; GroupRecord grp;
                        allowed = CanAccessConversationLocked(currentUser.id, convId, out otherId, out grp);
                        if (allowed)
                        {
                            msgs = Db.messages.Where(m => m.conversationId == convId).OrderBy(m => m.createdAt).Take(500).ToList();
                        }
                    }
                    if (!allowed)
                    {
                        await SendJsonResponse(res, 403, new { error = "Bu sohbete erişim yetkiniz yok." }).ConfigureAwait(false);
                        return;
                    }
                    await SendJsonResponse(res, 200, new { conversationId = convId, messages = msgs }).ConfigureAwait(false);
                    return;
                }

                if (path == "/api/messages" && method == "POST")
                {
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var result = await ProcessSendMessage(currentUser, body).ConfigureAwait(false);
                    if (result.Item1 != null) { await SendJsonResponse(res, 400, new { error = result.Item1 }).ConfigureAwait(false); return; }
                    await SendJsonResponse(res, 201, new { message = result.Item2 }).ConfigureAwait(false);
                    return;
                }

                if (path.StartsWith("/api/messages/") && method == "DELETE")
                {
                    var msgId = path.Substring("/api/messages/".Length);
                    var ok = await ProcessDeleteMessage(currentUser, msgId).ConfigureAwait(false);
                    if (!ok) { await SendJsonResponse(res, 404, new { error = "Mesaj bulunamadı veya silme yetkiniz yok." }).ConfigureAwait(false); return; }
                    await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                    return;
                }

                await SendJsonResponse(res, 404, new { error = "Uç nokta bulunamadı." }).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                Console.WriteLine("HTTP Hatasi [" + path + "]: " + ex.Message);
                serverError = true;
            }

            if (serverError)
            {
                try { await SendJsonResponse(res, 500, new { error = "Sunucu hatası oluştu." }).ConfigureAwait(false); } catch { }
            }
        }

        private static async Task<Tuple<string, MessageRecord>> ProcessSendMessage(UserRecord sender, Dictionary<string, object> payload)
        {
            if (sender.banned) return Tuple.Create<string, MessageRecord>("Hesabınız askıya alınmıştır.", null);

            var convId = GetString(payload, "conversationId").Trim();
            var recipientId = GetString(payload, "recipientId").Trim();
            var text = GetString(payload, "text").Trim();
            var imageData = GetString(payload, "imageData").Trim();
            var clientTempId = GetString(payload, "clientTempId");

            if (string.IsNullOrEmpty(text) && string.IsNullOrEmpty(imageData))
                return Tuple.Create<string, MessageRecord>("Boş mesaj gönderilemez.", null);
            if (text.Length > 4000) text = text.Substring(0, 4000);
            if (!string.IsNullOrEmpty(imageData) && (imageData.Length > 3 * 1024 * 1024 || !ImageDataRegex.IsMatch(imageData)))
                return Tuple.Create<string, MessageRecord>("Geçersiz veya çok büyük görsel (en fazla ~2MB).", null);

            if (string.IsNullOrEmpty(convId))
            {
                if (string.IsNullOrEmpty(recipientId))
                    return Tuple.Create<string, MessageRecord>("Lütfen bir sohbet seçin.", null);
                convId = MakeDmConversationId(sender.id, recipientId);
            }

            List<string> audience = null;
            MessageRecord msg = null;
            string err = null;

            lock (DbLock)
            {
                string otherId; GroupRecord grp;
                if (!CanAccessConversationLocked(sender.id, convId, out otherId, out grp))
                {
                    err = "Bu sohbete mesaj gönderme yetkiniz yok.";
                }
                else if (grp != null)
                {
                    recipientId = "";
                    audience = new List<string>(grp.memberIds);
                }
                else
                {
                    recipientId = otherId;
                    var recipient = Db.users.FirstOrDefault(u => u.id == recipientId && !u.banned);
                    if (recipient == null) err = "Alıcı kullanıcı bulunamadı.";
                    else if (sender.blockedUserIds != null && sender.blockedUserIds.Contains(recipientId)) err = "Bu kullanıcıyı engellediniz.";
                    else if (recipient.blockedUserIds != null && recipient.blockedUserIds.Contains(sender.id)) err = "Bu kullanıcıya mesaj gönderemezsiniz.";
                    else audience = new List<string> { sender.id, recipientId };
                }

                if (err == null)
                {
                    msg = new MessageRecord
                    {
                        id = "m_" + Guid.NewGuid().ToString("N").Substring(0, 12),
                        conversationId = convId,
                        senderId = sender.id,
                        recipientId = recipientId,
                        text = text,
                        imageData = imageData,
                        createdAt = NowMs(),
                        readBy = new List<string> { sender.id },
                        deleted = false
                    };
                    Db.messages.Add(msg);
                    SaveDatabaseLocked();
                }
            }

            if (err != null) return Tuple.Create<string, MessageRecord>(err, null);

            await BroadcastToUsersAsync(audience, new
            {
                type = "new_message",
                message = msg,
                senderUser = ToPublicUser(sender, false),
                clientTempId = clientTempId
            }).ConfigureAwait(false);

            return Tuple.Create<string, MessageRecord>(null, msg);
        }

        private static async Task<bool> ProcessDeleteMessage(UserRecord user, string messageId)
        {
            MessageRecord target;
            List<string> audience = null;
            lock (DbLock)
            {
                target = Db.messages.FirstOrDefault(m => m.id == messageId && (m.senderId == user.id || user.role == "admin") && !m.deleted);
                if (target == null) return false;
                target.deleted = true;
                target.text = "";
                target.imageData = "";
                SaveDatabaseLocked();

                string otherId; GroupRecord grp;
                if (CanAccessConversationLocked(target.senderId, target.conversationId, out otherId, out grp))
                {
                    audience = grp != null ? new List<string>(grp.memberIds) : new List<string> { target.senderId, otherId };
                }
            }

            if (audience != null)
            {
                await BroadcastToUsersAsync(audience, new
                {
                    type = "message_deleted",
                    messageId = target.id,
                    conversationId = target.conversationId
                }).ConfigureAwait(false);
            }
            return true;
        }

        private static async Task ProcessMarkRead(UserRecord user, string conversationId)
        {
            var updatedIds = new List<string>();
            List<string> audience = null;
            lock (DbLock)
            {
                string otherId; GroupRecord grp;
                if (!CanAccessConversationLocked(user.id, conversationId, out otherId, out grp)) return;

                var unread = Db.messages.Where(m =>
                    m.conversationId == conversationId && !m.deleted && m.senderId != user.id &&
                    (m.readBy == null || !m.readBy.Contains(user.id))).ToList();
                foreach (var m in unread)
                {
                    if (m.readBy == null) m.readBy = new List<string>();
                    m.readBy.Add(user.id);
                    updatedIds.Add(m.id);
                }
                if (updatedIds.Count > 0)
                {
                    SaveDatabaseLocked();
                    audience = grp != null ? new List<string>(grp.memberIds) : new List<string> { user.id, otherId };
                }
            }

            if (updatedIds.Count > 0 && audience != null)
            {
                await BroadcastToUsersAsync(audience, new
                {
                    type = "messages_read",
                    conversationId = conversationId,
                    readByUserId = user.id,
                    messageIds = updatedIds
                }).ConfigureAwait(false);
            }
        }

        private static async Task RemoveUserFromGroupCall(string userId, string groupId)
        {
            List<string> groupMembers = null;
            List<string> remainingParticipants = null;
            bool ended = false;
            string callId = null;

            lock (DbLock)
            {
                GroupCallRoom room;
                if (!GroupCalls.TryGetValue(groupId, out room)) return;
                if (!room.participantIds.Remove(userId)) return;
                callId = room.callId;
                remainingParticipants = room.participantIds.ToList();
                var grp = Db.groups.FirstOrDefault(g => g.id == groupId);
                groupMembers = grp != null ? new List<string>(grp.memberIds) : new List<string>(remainingParticipants);

                if (room.participantIds.Count == 0)
                {
                    GroupCalls.Remove(groupId);
                    ended = true;
                }
            }

            if (ended)
            {
                await BroadcastToUsersAsync(groupMembers, new
                {
                    type = "group_call_ended",
                    groupId = groupId,
                    callId = callId
                }).ConfigureAwait(false);
            }
            else
            {
                await BroadcastToUsersAsync(groupMembers, new
                {
                    type = "group_call_peer_left",
                    groupId = groupId,
                    callId = callId,
                    userId = userId,
                    participantIds = remainingParticipants
                }).ConfigureAwait(false);
            }
        }

        private static async Task HandleWebSocket(HttpListenerContext ctx)
        {
            var token = ExtractToken(ctx.Request);
            var user = AuthenticateToken(token);
            if (user == null) { ctx.Response.StatusCode = 401; ctx.Response.Close(); return; }

            HttpListenerWebSocketContext wsCtx;
            try { wsCtx = await ctx.AcceptWebSocketAsync(null).ConfigureAwait(false); }
            catch { ctx.Response.StatusCode = 500; ctx.Response.Close(); return; }

            var ws = wsCtx.WebSocket;
            var conn = new ClientConnection(user.id, ws);
            var wasOnline = IsUserOnline(user.id);
            Connections[conn.ConnectionId] = conn;

            lock (DbLock) { user.lastSeen = NowMs(); }

            try
            {
                List<string> initialOnline;
                List<string> presenceAudience;
                lock (DbLock)
                {
                    var vis = GetVisibleUserIdsLocked(user);
                    initialOnline = GetOnlineUserIds().Where(id => vis.Contains(id)).ToList();
                    presenceAudience = GetRelatedAudienceLocked(user.id);
                }

                await conn.SendJsonAsync(CreateSerializer().Serialize(new
                {
                    type = "connected",
                    userId = user.id,
                    onlineUserIds = initialOnline
                })).ConfigureAwait(false);

                if (!wasOnline)
                {
                    await BroadcastToUsersAsync(presenceAudience, new
                    {
                        type = "presence",
                        userId = user.id,
                        online = true,
                        lastSeen = user.lastSeen
                    }).ConfigureAwait(false);
                }

                var buffer = new byte[16384];
                bool closedByClient = false;
                while (ws.State == WebSocketState.Open && !closedByClient)
                {
                    using (var ms = new MemoryStream())
                    {
                        WebSocketReceiveResult result;
                        do
                        {
                            result = await ws.ReceiveAsync(new ArraySegment<byte>(buffer), CancellationToken.None).ConfigureAwait(false);
                            if (result.MessageType == WebSocketMessageType.Close)
                            {
                                await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "Kapatiliyor", CancellationToken.None).ConfigureAwait(false);
                                closedByClient = true;
                                break;
                            }
                            ms.Write(buffer, 0, result.Count);
                            if (ms.Length > 4 * 1024 * 1024) break;
                        } while (!result.EndOfMessage);

                        if (!closedByClient && result.MessageType == WebSocketMessageType.Text && ms.Length <= 4 * 1024 * 1024)
                        {
                            var raw = Encoding.UTF8.GetString(ms.ToArray());
                            await HandleWebSocketMessage(conn, user, raw).ConfigureAwait(false);
                        }
                    }
                }
            }
            catch { }
            finally
            {
                ClientConnection removed;
                Connections.TryRemove(conn.ConnectionId, out removed);
                try
                {
                    if (ws.State == WebSocketState.Open || ws.State == WebSocketState.CloseReceived) ws.Abort();
                    ws.Dispose();
                }
                catch { }
            }

            if (!IsUserOnline(user.id))
            {
                List<string> activeGroupCallIds;
                List<string> offlineAudience;
                var now = NowMs();
                lock (DbLock)
                {
                    user.lastSeen = now;
                    SaveDatabaseLocked();
                    offlineAudience = GetRelatedAudienceLocked(user.id);
                    activeGroupCallIds = GroupCalls.Values.Where(r => r.participantIds.Contains(user.id)).Select(r => r.groupId).ToList();
                }
                foreach (var gid in activeGroupCallIds)
                {
                    await RemoveUserFromGroupCall(user.id, gid).ConfigureAwait(false);
                }
                await BroadcastToUsersAsync(offlineAudience, new
                {
                    type = "presence",
                    userId = user.id,
                    online = false,
                    lastSeen = now
                }).ConfigureAwait(false);
            }
        }

        private static async Task HandleWebSocketMessage(ClientConnection conn, UserRecord user, string rawJson)
        {
            Dictionary<string, object> payload;
            try
            {
                payload = CreateSerializer().DeserializeObject(rawJson) as Dictionary<string, object>;
                if (payload == null) return;
            }
            catch { return; }

            var type = GetString(payload, "type");
            if (type == "ping") { await conn.SendJsonAsync("{\"type\":\"pong\"}").ConfigureAwait(false); return; }

            if (type == "send_message")
            {
                var res = await ProcessSendMessage(user, payload).ConfigureAwait(false);
                if (res.Item1 != null)
                    await conn.SendJsonAsync(CreateSerializer().Serialize(new { type = "error", message = res.Item1 })).ConfigureAwait(false);
                return;
            }

            if (type == "mark_read") { await ProcessMarkRead(user, GetString(payload, "conversationId")).ConfigureAwait(false); return; }
            if (type == "delete_message") { await ProcessDeleteMessage(user, GetString(payload, "messageId")).ConfigureAwait(false); return; }

            if (type == "typing")
            {
                var convId = GetString(payload, "conversationId");
                var isTyping = GetBool(payload, "isTyping");
                List<string> targets = null;
                lock (DbLock)
                {
                    string otherId; GroupRecord grp;
                    if (!CanAccessConversationLocked(user.id, convId, out otherId, out grp)) return;
                    targets = grp != null
                        ? grp.memberIds.Where(id => id != user.id).ToList()
                        : new List<string> { otherId };
                }
                await BroadcastToUsersAsync(targets, new { type = "typing", conversationId = convId, userId = user.id, isTyping = isTyping }).ConfigureAwait(false);
                return;
            }

            // ================= 1-TO-1 WEBRTC CALL SIGNALING =================
            if (type == "call_invite" || type == "call_accept" || type == "call_reject" ||
                type == "call_end" || type == "webrtc_offer" || type == "webrtc_answer" || type == "webrtc_ice")
            {
                var targetUserId = GetString(payload, "targetUserId").Trim();
                var callId = GetString(payload, "callId").Trim();
                if (string.IsNullOrEmpty(targetUserId) || targetUserId == user.id) return;

                string blockError = null;
                bool targetExists = false;
                lock (DbLock)
                {
                    var target = Db.users.FirstOrDefault(u => u.id == targetUserId && !u.banned);
                    if (target != null)
                    {
                        targetExists = true;
                        if (user.blockedUserIds != null && user.blockedUserIds.Contains(targetUserId)) blockError = "Bu kullanıcıyı engellediniz.";
                        else if (target.blockedUserIds != null && target.blockedUserIds.Contains(user.id)) blockError = "Bu kullanıcıya arama yapılamıyor.";
                    }
                }
                if (!targetExists) { await conn.SendJsonAsync(CreateSerializer().Serialize(new { type = "call_error", callId = callId, message = "Kullanıcı bulunamadı." })).ConfigureAwait(false); return; }
                if (blockError != null) { await conn.SendJsonAsync(CreateSerializer().Serialize(new { type = "call_error", callId = callId, message = blockError })).ConfigureAwait(false); return; }
                if (type == "call_invite" && !IsUserOnline(targetUserId)) { await conn.SendJsonAsync(CreateSerializer().Serialize(new { type = "call_error", callId = callId, message = "Kullanıcı şu an çevrimdışı." })).ConfigureAwait(false); return; }

                var relay = new Dictionary<string, object>();
                foreach (var kv in payload) relay[kv.Key] = kv.Value;
                relay["fromUserId"] = user.id;
                await BroadcastToUsersAsync(new[] { targetUserId }, relay).ConfigureAwait(false);
                return;
            }

            // ================= GROUP WEBRTC CALL SIGNALING (MESH) =================
            if (type == "group_call_start" || type == "group_call_join")
            {
                var groupId = GetString(payload, "groupId").Trim();
                var callType = GetString(payload, "callType").Trim() == "video" ? "video" : "audio";

                GroupCallRoom room = null;
                List<string> existingPeers = null;
                List<string> otherGroupMembers = null;
                string groupName = "";
                bool isNewRoom = false;

                lock (DbLock)
                {
                    var grp = Db.groups.FirstOrDefault(g => g.id == groupId);
                    if (grp == null || !grp.memberIds.Contains(user.id)) return;
                    groupName = grp.name;

                    if (!GroupCalls.TryGetValue(groupId, out room))
                    {
                        isNewRoom = true;
                        room = new GroupCallRoom
                        {
                            groupId = groupId,
                            callId = "gc_" + Guid.NewGuid().ToString("N").Substring(0, 10),
                            callType = callType,
                            startedBy = user.id,
                            startedAt = NowMs()
                        };
                        GroupCalls[groupId] = room;
                    }

                    existingPeers = room.participantIds.Where(id => id != user.id).ToList();
                    room.participantIds.Add(user.id);
                    otherGroupMembers = grp.memberIds.Where(id => id != user.id).ToList();
                }

                await conn.SendJsonAsync(CreateSerializer().Serialize(new
                {
                    type = "group_call_joined",
                    groupId = groupId,
                    callId = room.callId,
                    callType = room.callType,
                    existingPeerIds = existingPeers,
                    participantIds = existingPeers.Concat(new[] { user.id }).ToList()
                })).ConfigureAwait(false);

                if (existingPeers.Count > 0)
                {
                    await BroadcastToUsersAsync(existingPeers, new
                    {
                        type = "group_call_peer_joined",
                        groupId = groupId,
                        callId = room.callId,
                        userId = user.id,
                        user = ToPublicUser(user, false),
                        participantIds = existingPeers.Concat(new[] { user.id }).ToList()
                    }).ConfigureAwait(false);
                }

                var nonJoinedMembers = otherGroupMembers.Where(id => !existingPeers.Contains(id)).ToList();
                if (nonJoinedMembers.Count > 0)
                {
                    await BroadcastToUsersAsync(nonJoinedMembers, new
                    {
                        type = isNewRoom ? "group_call_ring" : "group_call_update",
                        groupId = groupId,
                        groupName = groupName,
                        callId = room.callId,
                        callType = room.callType,
                        fromUserId = user.id,
                        participantIds = existingPeers.Concat(new[] { user.id }).ToList()
                    }).ConfigureAwait(false);
                }
                return;
            }

            if (type == "group_call_leave")
            {
                var groupId = GetString(payload, "groupId").Trim();
                await RemoveUserFromGroupCall(user.id, groupId).ConfigureAwait(false);
                return;
            }

            if (type == "group_webrtc_offer" || type == "group_webrtc_answer" || type == "group_webrtc_ice")
            {
                var groupId = GetString(payload, "groupId").Trim();
                var targetUserId = GetString(payload, "targetUserId").Trim();
                if (string.IsNullOrEmpty(targetUserId) || targetUserId == user.id) return;

                bool allowed = false;
                lock (DbLock)
                {
                    var grp = Db.groups.FirstOrDefault(g => g.id == groupId);
                    if (grp != null && grp.memberIds.Contains(user.id) && grp.memberIds.Contains(targetUserId))
                    {
                        allowed = true;
                    }
                }
                if (!allowed) return;

                var relay = new Dictionary<string, object>();
                foreach (var kv in payload) relay[kv.Key] = kv.Value;
                relay["fromUserId"] = user.id;
                await BroadcastToUsersAsync(new[] { targetUserId }, relay).ConfigureAwait(false);
            }
        }

        public static void Main(string[] args)
        {
            Console.OutputEncoding = Encoding.UTF8;
            int port = 8080;
            if (args.Length > 0)
            {
                int parsed;
                if (int.TryParse(args[0], out parsed) && parsed > 0 && parsed < 65536) port = parsed;
            }

            var baseDir = AppDomain.CurrentDomain.BaseDirectory;
            if (Directory.Exists(Path.Combine(baseDir, "public")))
            {
                PublicDir = Path.Combine(baseDir, "public");
                DbFilePath = Path.Combine(baseDir, "data", "db.json");
            }
            else
            {
                var parent = Directory.GetParent(baseDir.TrimEnd(Path.DirectorySeparatorChar)).FullName;
                PublicDir = Path.Combine(parent, "public");
                DbFilePath = Path.Combine(parent, "data", "db.json");
            }

            LoadDatabase();

            var listener = new HttpListener();
            var prefix = string.Format("http://localhost:{0}/", port);
            listener.Prefixes.Add(prefix);
            try { listener.Start(); }
            catch (Exception ex) { Console.WriteLine("Sunucu baslatilamadi (" + prefix + "): " + ex.Message); Environment.Exit(1); return; }

            Console.WriteLine("==========================================");
            Console.WriteLine("  Sohbet Uygulamasi Sunucusu Calisiyor!");
            Console.WriteLine("  Adres: " + prefix);
            Console.WriteLine("  Veritabani: " + DbFilePath);
            Console.WriteLine("==========================================");

            while (listener.IsListening)
            {
                try
                {
                    var ctx = listener.GetContext();
                    Task.Run(() => HandleHttpRequest(ctx));
                }
                catch (HttpListenerException) { break; }
                catch (Exception ex) { Console.WriteLine("Istek hatasi: " + ex.Message); }
            }
        }
    }
}
