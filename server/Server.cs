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
        public long createdAt { get; set; }
        public long lastSeen { get; set; }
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
        public string token { get; set; }
        public string userId { get; set; }
        public long createdAt { get; set; }
    }

    public class DatabaseModel
    {
        public List<UserRecord> users { get; set; }
        public List<MessageRecord> messages { get; set; }
        public List<SessionRecord> sessions { get; set; }

        public DatabaseModel()
        {
            users = new List<UserRecord>();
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
            catch
            {
                // Connection likely dropped; cleanup happens in receive loop
            }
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
        private static string DbFilePath;
        private static string PublicDir;
        private static readonly ConcurrentDictionary<string, ClientConnection> Connections = new ConcurrentDictionary<string, ClientConnection>();
        private static readonly Regex UsernameRegex = new Regex("^[a-z0-9._-]{3,20}$", RegexOptions.Compiled);
        private static readonly Regex ImageDataRegex = new Regex("^data:image/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$", RegexOptions.Compiled);
        private static readonly string[] DefaultColors = new[]
        {
            "#6366f1", "#ec4899", "#10b981", "#f59e0b",
            "#3b82f6", "#8b5cf6", "#14b8a6", "#ef4444"
        };

        private static JavaScriptSerializer CreateSerializer()
        {
            var s = new JavaScriptSerializer();
            s.MaxJsonLength = 16 * 1024 * 1024; // 16 MB
            return s;
        }

        private static long NowMs()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
        }

        private static string GenerateRandomToken(int byteCount)
        {
            var bytes = new byte[byteCount];
            using (var rng = new RNGCryptoServiceProvider())
            {
                rng.GetBytes(bytes);
            }
            var sb = new StringBuilder(byteCount * 2);
            for (int i = 0; i < bytes.Length; i++)
            {
                sb.Append(bytes[i].ToString("x2"));
            }
            return sb.ToString();
        }

        private static void HashPassword(string password, out string hashBase64, out string saltBase64)
        {
            var salt = new byte[16];
            using (var rng = new RNGCryptoServiceProvider())
            {
                rng.GetBytes(salt);
            }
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
                    for (int i = 0; i < actual.Length; i++)
                    {
                        diff |= actual[i] ^ expected[i];
                    }
                    return diff == 0;
                }
            }
            catch
            {
                return false;
            }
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
                            if (Db.messages == null) Db.messages = new List<MessageRecord>();
                            if (Db.sessions == null) Db.sessions = new List<SessionRecord>();
                        }
                    }
                    catch (Exception ex)
                    {
                        Console.WriteLine("Veritabani okuma uyarisi: " + ex.Message);
                        Db = new DatabaseModel();
                    }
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
                if (File.Exists(DbFilePath))
                {
                    File.Replace(tmpPath, DbFilePath, null);
                }
                else
                {
                    File.Move(tmpPath, DbFilePath);
                }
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

        private static Dictionary<string, object> ToPublicUser(UserRecord u)
        {
            return new Dictionary<string, object>
            {
                { "id", u.id },
                { "username", u.username },
                { "displayName", u.displayName },
                { "avatarColor", string.IsNullOrEmpty(u.avatarColor) ? "#6366f1" : u.avatarColor },
                { "bio", u.bio ?? "" },
                { "createdAt", u.createdAt },
                { "lastSeen", u.lastSeen },
                { "online", IsUserOnline(u.id) }
            };
        }

        private static string MakeDmConversationId(string userA, string userB)
        {
            return string.CompareOrdinal(userA, userB) <= 0
                ? "dm:" + userA + ":" + userB
                : "dm:" + userB + ":" + userA;
        }

        private static bool CanAccessConversation(string userId, string conversationId, out string otherUserId)
        {
            otherUserId = null;
            if (conversationId == "general") return true;
            if (string.IsNullOrEmpty(conversationId) || !conversationId.StartsWith("dm:")) return false;
            var parts = conversationId.Split(':');
            if (parts.Length != 3) return false;
            if (parts[1] == userId)
            {
                otherUserId = parts[2];
                return true;
            }
            if (parts[2] == userId)
            {
                otherUserId = parts[1];
                return true;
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
                return Db.users.FirstOrDefault(u => u.id == session.userId);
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
            if (dict != null && dict.TryGetValue(key, out val) && val != null)
            {
                return val.ToString();
            }
            return "";
        }

        private static bool GetBool(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict != null && dict.TryGetValue(key, out val) && val is bool)
            {
                return (bool)val;
            }
            return false;
        }

        private static async Task BroadcastToAllAsync(object payload)
        {
            var json = CreateSerializer().Serialize(payload);
            var tasks = Connections.Values
                .Where(c => c.Socket.State == WebSocketState.Open)
                .Select(c => c.SendJsonAsync(json))
                .ToArray();
            await Task.WhenAll(tasks).ConfigureAwait(false);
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

        private static string GetMimeType(string filePath)
        {
            var ext = Path.GetExtension(filePath).ToLowerInvariant();
            switch (ext)
            {
                case ".html": return "text/html; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".js": return "application/javascript; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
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
                // WebSocket endpoint
                if (path == "/ws" && req.IsWebSocketRequest)
                {
                    await HandleWebSocket(ctx).ConfigureAwait(false);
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
                    lock (DbLock)
                    {
                        if (Db.users.Any(u => u.username == rawUsername))
                        {
                            // Release lock before awaiting
                            newUser = null;
                            token = null;
                        }
                        else
                        {
                            var now = NowMs();
                            newUser = new UserRecord
                            {
                                id = "u_" + Guid.NewGuid().ToString("N").Substring(0, 10),
                                username = rawUsername,
                                displayName = displayName,
                                passwordHash = hash,
                                passwordSalt = salt,
                                avatarColor = avatarColor,
                                bio = "Merhaba! Sohbet uygulamasına katıldım.",
                                createdAt = now,
                                lastSeen = now
                            };
                            Db.users.Add(newUser);
                            token = GenerateRandomToken(32);
                            Db.sessions.Add(new SessionRecord { token = token, userId = newUser.id, createdAt = now });
                            SaveDatabaseLocked();
                        }
                    }

                    if (newUser == null)
                    {
                        await SendJsonResponse(res, 409, new { error = "Bu kullanıcı adı zaten alınmış." }).ConfigureAwait(false);
                        return;
                    }

                    var pubUser = ToPublicUser(newUser);
                    await BroadcastToAllAsync(new { type = "user_registered", user = pubUser }).ConfigureAwait(false);
                    await SendJsonResponse(res, 201, new { token = token, user = pubUser }).ConfigureAwait(false);
                    return;
                }

                // Login
                if (path == "/api/auth/login" && method == "POST")
                {
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var rawUsername = GetString(body, "username").Trim().ToLowerInvariant();
                    var password = GetString(body, "password");

                    UserRecord user;
                    lock (DbLock)
                    {
                        user = Db.users.FirstOrDefault(u => u.username == rawUsername);
                    }

                    if (user == null || !VerifyPassword(password, user.passwordHash, user.passwordSalt))
                    {
                        await SendJsonResponse(res, 401, new { error = "Kullanıcı adı veya şifre hatalı." }).ConfigureAwait(false);
                        return;
                    }

                    var token = GenerateRandomToken(32);
                    lock (DbLock)
                    {
                        user.lastSeen = NowMs();
                        Db.sessions.Add(new SessionRecord { token = token, userId = user.id, createdAt = NowMs() });
                        SaveDatabaseLocked();
                    }

                    await SendJsonResponse(res, 200, new { token = token, user = ToPublicUser(user) }).ConfigureAwait(false);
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

                // Logout
                if (path == "/api/auth/logout" && method == "POST")
                {
                    lock (DbLock)
                    {
                        Db.sessions.RemoveAll(s => s.token == authToken);
                        SaveDatabaseLocked();
                    }
                    await SendJsonResponse(res, 200, new { ok = true }).ConfigureAwait(false);
                    return;
                }

                // Get current user
                if (path == "/api/me" && method == "GET")
                {
                    await SendJsonResponse(res, 200, new { user = ToPublicUser(currentUser) }).ConfigureAwait(false);
                    return;
                }

                // Update profile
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
                        if (Regex.IsMatch(avatarColor, "^#[0-9a-fA-F]{6}$"))
                        {
                            currentUser.avatarColor = avatarColor;
                        }
                        SaveDatabaseLocked();
                    }

                    var pub = ToPublicUser(currentUser);
                    await BroadcastToAllAsync(new { type = "user_updated", user = pub }).ConfigureAwait(false);
                    await SendJsonResponse(res, 200, new { user = pub }).ConfigureAwait(false);
                    return;
                }

                // List users
                if (path == "/api/users" && method == "GET")
                {
                    List<Dictionary<string, object>> list;
                    lock (DbLock)
                    {
                        list = Db.users
                            .OrderBy(u => u.displayName, StringComparer.CurrentCultureIgnoreCase)
                            .Select(u => ToPublicUser(u))
                            .ToList();
                    }
                    await SendJsonResponse(res, 200, new { users = list, onlineUserIds = GetOnlineUserIds() }).ConfigureAwait(false);
                    return;
                }

                // List conversation summaries
                if (path == "/api/conversations" && method == "GET")
                {
                    var summaries = new List<Dictionary<string, object>>();
                    lock (DbLock)
                    {
                        var relevant = Db.messages.Where(m =>
                        {
                            string other;
                            return CanAccessConversation(currentUser.id, m.conversationId, out other);
                        });

                        var grouped = relevant.GroupBy(m => m.conversationId);
                        foreach (var g in grouped)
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

                // Get messages for a conversation
                if (path == "/api/messages" && method == "GET")
                {
                    var convId = req.QueryString["conversationId"] ?? "general";
                    string otherId;
                    if (!CanAccessConversation(currentUser.id, convId, out otherId))
                    {
                        await SendJsonResponse(res, 403, new { error = "Bu sohbete erişim yetkiniz yok." }).ConfigureAwait(false);
                        return;
                    }

                    List<MessageRecord> msgs;
                    lock (DbLock)
                    {
                        msgs = Db.messages
                            .Where(m => m.conversationId == convId)
                            .OrderBy(m => m.createdAt)
                            .Take(500)
                            .ToList();
                    }
                    await SendJsonResponse(res, 200, new { conversationId = convId, messages = msgs }).ConfigureAwait(false);
                    return;
                }

                // Send message via HTTP fallback
                if (path == "/api/messages" && method == "POST")
                {
                    var body = await ReadJsonBody(req).ConfigureAwait(false);
                    var result = await ProcessSendMessage(currentUser, body).ConfigureAwait(false);
                    if (result.Item1 != null)
                    {
                        await SendJsonResponse(res, 400, new { error = result.Item1 }).ConfigureAwait(false);
                        return;
                    }
                    await SendJsonResponse(res, 201, new { message = result.Item2 }).ConfigureAwait(false);
                    return;
                }

                // Delete message via HTTP
                if (path.StartsWith("/api/messages/") && method == "DELETE")
                {
                    var msgId = path.Substring("/api/messages/".Length);
                    var ok = await ProcessDeleteMessage(currentUser, msgId).ConfigureAwait(false);
                    if (!ok)
                    {
                        await SendJsonResponse(res, 404, new { error = "Mesaj bulunamadı veya silme yetkiniz yok." }).ConfigureAwait(false);
                        return;
                    }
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
                try
                {
                    await SendJsonResponse(res, 500, new { error = "Sunucu hatası oluştu." }).ConfigureAwait(false);
                }
                catch { }
            }
        }

        private static async Task<Tuple<string, MessageRecord>> ProcessSendMessage(UserRecord sender, Dictionary<string, object> payload)
        {
            var convId = GetString(payload, "conversationId").Trim();
            var recipientId = GetString(payload, "recipientId").Trim();
            var text = GetString(payload, "text").Trim();
            var imageData = GetString(payload, "imageData").Trim();
            var clientTempId = GetString(payload, "clientTempId");

            if (string.IsNullOrEmpty(text) && string.IsNullOrEmpty(imageData))
            {
                return Tuple.Create<string, MessageRecord>("Boş mesaj gönderilemez.", null);
            }
            if (text.Length > 4000)
            {
                text = text.Substring(0, 4000);
            }
            if (!string.IsNullOrEmpty(imageData))
            {
                if (imageData.Length > 3 * 1024 * 1024 || !ImageDataRegex.IsMatch(imageData))
                {
                    return Tuple.Create<string, MessageRecord>("Geçersiz veya çok büyük görsel (en fazla ~2MB PNG/JPG/GIF/WEBP).", null);
                }
            }

            if (string.IsNullOrEmpty(convId))
            {
                if (!string.IsNullOrEmpty(recipientId))
                {
                    convId = MakeDmConversationId(sender.id, recipientId);
                }
                else
                {
                    convId = "general";
                }
            }

            string otherId;
            if (!CanAccessConversation(sender.id, convId, out otherId))
            {
                return Tuple.Create<string, MessageRecord>("Bu sohbete mesaj gönderme yetkiniz yok.", null);
            }

            if (convId != "general")
            {
                recipientId = otherId;
                lock (DbLock)
                {
                    if (!Db.users.Any(u => u.id == recipientId))
                    {
                        return Tuple.Create<string, MessageRecord>("Alıcı kullanıcı bulunamadı.", null);
                    }
                }
            }
            else
            {
                recipientId = "";
            }

            var msg = new MessageRecord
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

            lock (DbLock)
            {
                Db.messages.Add(msg);
                SaveDatabaseLocked();
            }

            var evt = new
            {
                type = "new_message",
                message = msg,
                clientTempId = clientTempId
            };

            if (convId == "general")
            {
                await BroadcastToAllAsync(evt).ConfigureAwait(false);
            }
            else
            {
                await BroadcastToUsersAsync(new[] { sender.id, recipientId }, evt).ConfigureAwait(false);
            }

            return Tuple.Create<string, MessageRecord>(null, msg);
        }

        private static async Task<bool> ProcessDeleteMessage(UserRecord user, string messageId)
        {
            MessageRecord target;
            string otherId = null;
            lock (DbLock)
            {
                target = Db.messages.FirstOrDefault(m => m.id == messageId && m.senderId == user.id && !m.deleted);
                if (target == null) return false;
                target.deleted = true;
                target.text = "";
                target.imageData = "";
                SaveDatabaseLocked();
            }

            CanAccessConversation(user.id, target.conversationId, out otherId);
            var evt = new
            {
                type = "message_deleted",
                messageId = target.id,
                conversationId = target.conversationId
            };

            if (target.conversationId == "general")
            {
                await BroadcastToAllAsync(evt).ConfigureAwait(false);
            }
            else
            {
                await BroadcastToUsersAsync(new[] { user.id, otherId }, evt).ConfigureAwait(false);
            }
            return true;
        }

        private static async Task ProcessMarkRead(UserRecord user, string conversationId)
        {
            string otherId;
            if (!CanAccessConversation(user.id, conversationId, out otherId)) return;

            var updatedIds = new List<string>();
            lock (DbLock)
            {
                var unread = Db.messages.Where(m =>
                    m.conversationId == conversationId &&
                    !m.deleted &&
                    m.senderId != user.id &&
                    (m.readBy == null || !m.readBy.Contains(user.id))
                ).ToList();

                foreach (var m in unread)
                {
                    if (m.readBy == null) m.readBy = new List<string>();
                    m.readBy.Add(user.id);
                    updatedIds.Add(m.id);
                }

                if (updatedIds.Count > 0)
                {
                    SaveDatabaseLocked();
                }
            }

            if (updatedIds.Count > 0)
            {
                var evt = new
                {
                    type = "messages_read",
                    conversationId = conversationId,
                    readByUserId = user.id,
                    messageIds = updatedIds
                };

                if (conversationId == "general")
                {
                    await BroadcastToAllAsync(evt).ConfigureAwait(false);
                }
                else
                {
                    await BroadcastToUsersAsync(new[] { user.id, otherId }, evt).ConfigureAwait(false);
                }
            }
        }

        private static async Task HandleWebSocket(HttpListenerContext ctx)
        {
            var token = ExtractToken(ctx.Request);
            var user = AuthenticateToken(token);
            if (user == null)
            {
                ctx.Response.StatusCode = 401;
                ctx.Response.Close();
                return;
            }

            HttpListenerWebSocketContext wsCtx;
            try
            {
                wsCtx = await ctx.AcceptWebSocketAsync(null).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                Console.WriteLine("WebSocket kabul hatasi: " + ex.Message);
                ctx.Response.StatusCode = 500;
                ctx.Response.Close();
                return;
            }

            var ws = wsCtx.WebSocket;
            var conn = new ClientConnection(user.id, ws);
            var wasOnline = IsUserOnline(user.id);
            Connections[conn.ConnectionId] = conn;

            lock (DbLock)
            {
                user.lastSeen = NowMs();
            }

            try
            {
                await conn.SendJsonAsync(CreateSerializer().Serialize(new
                {
                    type = "connected",
                    userId = user.id,
                    onlineUserIds = GetOnlineUserIds()
                })).ConfigureAwait(false);

                if (!wasOnline)
                {
                    await BroadcastToAllAsync(new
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
                            if (ms.Length > 4 * 1024 * 1024)
                            {
                                await conn.SendJsonAsync(CreateSerializer().Serialize(new { type = "error", message = "Mesaj boyutu çok büyük." })).ConfigureAwait(false);
                                break;
                            }
                        } while (!result.EndOfMessage);

                        if (!closedByClient && result.MessageType == WebSocketMessageType.Text && ms.Length <= 4 * 1024 * 1024)
                        {
                            var raw = Encoding.UTF8.GetString(ms.ToArray());
                            await HandleWebSocketMessage(conn, user, raw).ConfigureAwait(false);
                        }
                    }
                }
            }
            catch
            {
                // Client disconnected abruptly
            }
            finally
            {
                ClientConnection removed;
                Connections.TryRemove(conn.ConnectionId, out removed);

                try
                {
                    if (ws.State == WebSocketState.Open || ws.State == WebSocketState.CloseReceived)
                    {
                        ws.Abort();
                    }
                    ws.Dispose();
                }
                catch { }
            }

            if (!IsUserOnline(user.id))
            {
                var now = NowMs();
                lock (DbLock)
                {
                    user.lastSeen = now;
                    SaveDatabaseLocked();
                }
                await BroadcastToAllAsync(new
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
            catch
            {
                return;
            }

            var type = GetString(payload, "type");
            if (type == "ping")
            {
                await conn.SendJsonAsync("{\"type\":\"pong\"}").ConfigureAwait(false);
                return;
            }

            if (type == "send_message")
            {
                var res = await ProcessSendMessage(user, payload).ConfigureAwait(false);
                if (res.Item1 != null)
                {
                    await conn.SendJsonAsync(CreateSerializer().Serialize(new { type = "error", message = res.Item1 })).ConfigureAwait(false);
                }
                return;
            }

            if (type == "mark_read")
            {
                var convId = GetString(payload, "conversationId");
                await ProcessMarkRead(user, convId).ConfigureAwait(false);
                return;
            }

            if (type == "delete_message")
            {
                var msgId = GetString(payload, "messageId");
                await ProcessDeleteMessage(user, msgId).ConfigureAwait(false);
                return;
            }

            if (type == "typing")
            {
                var convId = GetString(payload, "conversationId");
                var isTyping = GetBool(payload, "isTyping");
                string otherId;
                if (!CanAccessConversation(user.id, convId, out otherId)) return;

                var evt = new
                {
                    type = "typing",
                    conversationId = convId,
                    userId = user.id,
                    isTyping = isTyping
                };

                if (convId == "general")
                {
                    var json = CreateSerializer().Serialize(evt);
                    var tasks = Connections.Values
                        .Where(c => c.UserId != user.id && c.Socket.State == WebSocketState.Open)
                        .Select(c => c.SendJsonAsync(json))
                        .ToArray();
                    await Task.WhenAll(tasks).ConfigureAwait(false);
                }
                else if (!string.IsNullOrEmpty(otherId))
                {
                    await BroadcastToUsersAsync(new[] { otherId }, evt).ConfigureAwait(false);
                }
            }
        }

        public static void Main(string[] args)
        {
            Console.OutputEncoding = Encoding.UTF8;
            int port = 8080;
            if (args.Length > 0)
            {
                int parsed;
                if (int.TryParse(args[0], out parsed) && parsed > 0 && parsed < 65536)
                {
                    port = parsed;
                }
            }

            var baseDir = AppDomain.CurrentDomain.BaseDirectory;
            // Expect executable in project root or server/ subfolder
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

            try
            {
                listener.Start();
            }
            catch (Exception ex)
            {
                Console.WriteLine("Sunucu baslatilamadi (" + prefix + "): " + ex.Message);
                Environment.Exit(1);
                return;
            }

            Console.WriteLine("==========================================");
            Console.WriteLine("  Sohbet Uygulamasi Sunucusu Calisiyor!");
            Console.WriteLine("  Adres: " + prefix);
            Console.WriteLine("  Veritabani: " + DbFilePath);
            Console.WriteLine("  Kapatmak icin Ctrl+C tuslarina basin.");
            Console.WriteLine("==========================================");

            while (listener.IsListening)
            {
                try
                {
                    var ctx = listener.GetContext();
                    Task.Run(() => HandleHttpRequest(ctx));
                }
                catch (HttpListenerException)
                {
                    break;
                }
                catch (Exception ex)
                {
                    Console.WriteLine("Istek kabul hatasi: " + ex.Message);
                }
            }
        }
    }
}
