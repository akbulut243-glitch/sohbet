"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = parseInt(process.env.PORT || "8080", 10);
const HOST = "0.0.0.0";
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const DATABASE_URL = (process.env.DATABASE_URL || "").trim();

const USERNAME_RE = /^[a-z0-9._-]{3,20}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const IMAGE_DATA_RE = /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const DEFAULT_COLORS = [
  "#6366f1", "#ec4899", "#10b981", "#f59e0b",
  "#3b82f6", "#8b5cf6", "#14b8a6", "#ef4444"
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

// ================= PASSWORD HASHING (PBKDF2) =================
function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.pbkdf2(password, salt, 60000, 32, "sha256", (err, derived) => {
      if (err) return reject(err);
      resolve({
        hash: derived.toString("base64"),
        salt: salt.toString("base64")
      });
    });
  });
}

function verifyPassword(password, storedHash, storedSalt) {
  return new Promise((resolve) => {
    try {
      const salt = Buffer.from(storedSalt, "base64");
      const expected = Buffer.from(storedHash, "base64");
      crypto.pbkdf2(password, salt, 60000, 32, "sha256", (err, actual) => {
        if (err || actual.length !== expected.length) return resolve(false);
        resolve(crypto.timingSafeEqual(actual, expected));
      });
    } catch (_) {
      resolve(false);
    }
  });
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}

function shortId(prefix, len = 10) {
  return prefix + crypto.randomBytes(Math.ceil(len / 2)).toString("hex").slice(0, len);
}

// ================= SIMPLE RATE LIMITER (AUTH) =================
const authRateMap = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxReqs = 25;
  if (authRateMap.size > 5000) {
    for (const [k, v] of authRateMap.entries()) {
      if (now > v.resetAt) authRateMap.delete(k);
    }
  }
  const entry = authRateMap.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 1;
    entry.resetAt = now + windowMs;
  } else {
    entry.count += 1;
  }
  authRateMap.set(ip, entry);
  return entry.count > maxReqs;
}

// ================= STORAGE ABSTRACTION (POSTGRES OR JSON) =================
let store = null;

function createJsonStore() {
  let db = { users: [], messages: [], sessions: [] };

  function load() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, "utf8");
        const parsed = JSON.parse(raw);
        db.users = Array.isArray(parsed.users) ? parsed.users : [];
        db.messages = Array.isArray(parsed.messages) ? parsed.messages : [];
        db.sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
      }
    } catch (err) {
      console.error("JSON veritabani okuma uyarisi:", err.message);
    }
  }

  function save() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DB_FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(db), "utf8");
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error("JSON veritabani kayit hatasi:", err.message);
    }
  }

  load();

  return {
    mode: "json",
    async init() {},
    async findUserByUsername(username) {
      return db.users.find((u) => u.username === username) || null;
    },
    async findUserById(id) {
      return db.users.find((u) => u.id === id) || null;
    },
    async createUser(user) {
      db.users.push(user);
      save();
      return user;
    },
    async updateUser(id, patch) {
      const u = db.users.find((x) => x.id === id);
      if (!u) return null;
      Object.assign(u, patch);
      save();
      return u;
    },
    async listUsers() {
      return [...db.users].sort((a, b) => a.displayName.localeCompare(b.displayName, "tr"));
    },
    async createSession(session) {
      db.sessions.push(session);
      save();
    },
    async findSession(token) {
      return db.sessions.find((s) => s.token === token) || null;
    },
    async deleteSession(token) {
      db.sessions = db.sessions.filter((s) => s.token !== token);
      save();
    },
    async addMessage(msg) {
      db.messages.push(msg);
      save();
      return msg;
    },
    async getMessages(conversationId, limit = 500) {
      return db.messages
        .filter((m) => m.conversationId === conversationId)
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(-limit);
    },
    async getConversationsForUser(userId) {
      const grouped = new Map();
      for (const m of db.messages) {
        if (!canAccessConversation(userId, m.conversationId).allowed) continue;
        let entry = grouped.get(m.conversationId);
        if (!entry) {
          entry = { conversationId: m.conversationId, lastMessage: m, unreadCount: 0 };
          grouped.set(m.conversationId, entry);
        }
        if (m.createdAt >= entry.lastMessage.createdAt) {
          entry.lastMessage = m;
        }
        if (!m.deleted && m.senderId !== userId && !(m.readBy || []).includes(userId)) {
          entry.unreadCount += 1;
        }
      }
      return Array.from(grouped.values());
    },
    async markConversationRead(conversationId, userId) {
      const updatedIds = [];
      for (const m of db.messages) {
        if (
          m.conversationId === conversationId &&
          !m.deleted &&
          m.senderId !== userId &&
          !(m.readBy || []).includes(userId)
        ) {
          if (!Array.isArray(m.readBy)) m.readBy = [];
          m.readBy.push(userId);
          updatedIds.push(m.id);
        }
      }
      if (updatedIds.length > 0) save();
      return updatedIds;
    },
    async deleteMessage(messageId, senderId) {
      const target = db.messages.find((m) => m.id === messageId && m.senderId === senderId && !m.deleted);
      if (!target) return null;
      target.deleted = true;
      target.text = "";
      target.imageData = "";
      save();
      return target;
    }
  };
}

function createPostgresStore(connString) {
  const { Pool } = require("pg");
  const useSsl = !/localhost|127\.0\.0\.1/i.test(connString);
  const pool = new Pool({
    connectionString: connString,
    ssl: useSsl ? { rejectUnauthorized: false } : false
  });

  function mapUser(row) {
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      passwordHash: row.password_hash,
      passwordSalt: row.password_salt,
      avatarColor: row.avatar_color,
      bio: row.bio || "",
      createdAt: Number(row.created_at),
      lastSeen: Number(row.last_seen)
    };
  }

  function mapMsg(row) {
    if (!row) return null;
    return {
      id: row.id,
      conversationId: row.conversation_id,
      senderId: row.sender_id,
      recipientId: row.recipient_id || "",
      text: row.text || "",
      imageData: row.image_data || "",
      createdAt: Number(row.created_at),
      readBy: Array.isArray(row.read_by) ? row.read_by : [],
      deleted: !!row.deleted
    };
  }

  return {
    mode: "postgres",
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          display_name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          password_salt TEXT NOT NULL,
          avatar_color TEXT NOT NULL,
          bio TEXT NOT NULL DEFAULT '',
          created_at BIGINT NOT NULL,
          last_seen BIGINT NOT NULL
        )
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at BIGINT NOT NULL
        )
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY,
          conversation_id TEXT NOT NULL,
          sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          recipient_id TEXT NOT NULL DEFAULT '',
          text TEXT NOT NULL DEFAULT '',
          image_data TEXT NOT NULL DEFAULT '',
          created_at BIGINT NOT NULL,
          read_by JSONB NOT NULL DEFAULT '[]'::jsonb,
          deleted BOOLEAN NOT NULL DEFAULT FALSE
        )
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages (conversation_id, created_at)
      `);
    },
    async findUserByUsername(username) {
      const r = await pool.query("SELECT * FROM users WHERE username = $1", [username]);
      return mapUser(r.rows[0]);
    },
    async findUserById(id) {
      const r = await pool.query("SELECT * FROM users WHERE id = $1", [id]);
      return mapUser(r.rows[0]);
    },
    async createUser(user) {
      await pool.query(
        `INSERT INTO users (id, username, display_name, password_hash, password_salt, avatar_color, bio, created_at, last_seen)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [user.id, user.username, user.displayName, user.passwordHash, user.passwordSalt, user.avatarColor, user.bio, user.createdAt, user.lastSeen]
      );
      return user;
    },
    async updateUser(id, patch) {
      const current = await this.findUserById(id);
      if (!current) return null;
      const next = Object.assign({}, current, patch);
      await pool.query(
        `UPDATE users SET display_name=$2, bio=$3, avatar_color=$4, last_seen=$5 WHERE id=$1`,
        [id, next.displayName, next.bio, next.avatarColor, next.lastSeen]
      );
      return next;
    },
    async listUsers() {
      const r = await pool.query("SELECT * FROM users ORDER BY LOWER(display_name) ASC");
      return r.rows.map(mapUser);
    },
    async createSession(session) {
      await pool.query(
        "INSERT INTO sessions (token, user_id, created_at) VALUES ($1,$2,$3)",
        [session.token, session.userId, session.createdAt]
      );
    },
    async findSession(token) {
      const r = await pool.query("SELECT token, user_id, created_at FROM sessions WHERE token = $1", [token]);
      if (!r.rows[0]) return null;
      return { token: r.rows[0].token, userId: r.rows[0].user_id, createdAt: Number(r.rows[0].created_at) };
    },
    async deleteSession(token) {
      await pool.query("DELETE FROM sessions WHERE token = $1", [token]);
    },
    async addMessage(msg) {
      await pool.query(
        `INSERT INTO messages (id, conversation_id, sender_id, recipient_id, text, image_data, created_at, read_by, deleted)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,
        [msg.id, msg.conversationId, msg.senderId, msg.recipientId, msg.text, msg.imageData, msg.createdAt, JSON.stringify(msg.readBy), msg.deleted]
      );
      return msg;
    },
    async getMessages(conversationId, limit = 500) {
      const r = await pool.query(
        `SELECT * FROM (
           SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT $2
         ) sub ORDER BY created_at ASC`,
        [conversationId, limit]
      );
      return r.rows.map(mapMsg);
    },
    async getConversationsForUser(userId) {
      const r = await pool.query(
        `SELECT * FROM messages
         WHERE conversation_id = 'general'
            OR conversation_id LIKE $1
            OR conversation_id LIKE $2
         ORDER BY created_at ASC`,
        [`dm:${userId}:%`, `dm:%:${userId}`]
      );
      const grouped = new Map();
      for (const row of r.rows) {
        const m = mapMsg(row);
        if (!canAccessConversation(userId, m.conversationId).allowed) continue;
        let entry = grouped.get(m.conversationId);
        if (!entry) {
          entry = { conversationId: m.conversationId, lastMessage: m, unreadCount: 0 };
          grouped.set(m.conversationId, entry);
        }
        if (m.createdAt >= entry.lastMessage.createdAt) {
          entry.lastMessage = m;
        }
        if (!m.deleted && m.senderId !== userId && !m.readBy.includes(userId)) {
          entry.unreadCount += 1;
        }
      }
      return Array.from(grouped.values());
    },
    async markConversationRead(conversationId, userId) {
      const r = await pool.query(
        `UPDATE messages
         SET read_by = read_by || to_jsonb($2::text)
         WHERE conversation_id = $1
           AND deleted = FALSE
           AND sender_id <> $2
           AND NOT (read_by ? $2)
         RETURNING id`,
        [conversationId, userId]
      );
      return r.rows.map((x) => x.id);
    },
    async deleteMessage(messageId, senderId) {
      const r = await pool.query(
        `UPDATE messages
         SET deleted = TRUE, text = '', image_data = ''
         WHERE id = $1 AND sender_id = $2 AND deleted = FALSE
         RETURNING *`,
        [messageId, senderId]
      );
      return mapMsg(r.rows[0]);
    }
  };
}

// ================= CONNECTIONS & HELPERS =================
const connections = new Set(); // { ws, userId }

function isUserOnline(userId) {
  for (const c of connections) {
    if (c.userId === userId && c.ws.readyState === WebSocket.OPEN) return true;
  }
  return false;
}

function getOnlineUserIds() {
  const set = new Set();
  for (const c of connections) {
    if (c.ws.readyState === WebSocket.OPEN) set.add(c.userId);
  }
  return Array.from(set);
}

function toPublicUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarColor: u.avatarColor || "#6366f1",
    bio: u.bio || "",
    createdAt: u.createdAt,
    lastSeen: u.lastSeen,
    online: isUserOnline(u.id)
  };
}

function makeDmId(u1, u2) {
  return u1 <= u2 ? `dm:${u1}:${u2}` : `dm:${u2}:${u1}`;
}

function canAccessConversation(userId, convId) {
  if (convId === "general") return { allowed: true, otherUserId: null };
  if (!convId || !convId.startsWith("dm:")) return { allowed: false, otherUserId: null };
  const parts = convId.split(":");
  if (parts.length !== 3) return { allowed: false, otherUserId: null };
  if (parts[1] === userId) return { allowed: true, otherUserId: parts[2] };
  if (parts[2] === userId) return { allowed: true, otherUserId: parts[1] };
  return { allowed: false, otherUserId: null };
}

function broadcastAll(payload, excludeUserId = null) {
  const raw = JSON.stringify(payload);
  for (const c of connections) {
    if (c.ws.readyState === WebSocket.OPEN && (!excludeUserId || c.userId !== excludeUserId)) {
      c.ws.send(raw);
    }
  }
}

function broadcastUsers(userIds, payload) {
  const set = new Set(userIds);
  const raw = JSON.stringify(payload);
  for (const c of connections) {
    if (c.ws.readyState === WebSocket.OPEN && set.has(c.userId)) {
      c.ws.send(raw);
    }
  }
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Istek boyutu cok buyuk."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (_) {
        resolve({});
      }
    });
    req.on("error", reject);
  });
}

function extractToken(req, urlObj) {
  const auth = req.headers.authorization || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return (urlObj.searchParams.get("token") || "").trim();
}

async function authenticate(token) {
  if (!token) return null;
  const session = await store.findSession(token);
  if (!session) return null;
  return store.findUserById(session.userId);
}

function serveStatic(res, pathname) {
  const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const fullPublic = path.resolve(PUBLIC_DIR);
  const fullTarget = path.resolve(fullPublic, rel);

  if (!fullTarget.startsWith(fullPublic) || !fs.existsSync(fullTarget) || fs.statSync(fullTarget).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Sayfa bulunamadi");
    return;
  }

  const ext = path.extname(fullTarget).toLowerCase();
  const data = fs.readFileSync(fullTarget);
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Content-Length": data.length,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN"
  });
  res.end(data);
}

// ================= MESSAGE OPERATIONS =================
async function processSendMessage(sender, payload) {
  let convId = String(payload.conversationId || "").trim();
  let recipientId = String(payload.recipientId || "").trim();
  let text = String(payload.text || "").trim();
  const imageData = String(payload.imageData || "").trim();
  const clientTempId = String(payload.clientTempId || "");

  if (!text && !imageData) {
    return { error: "Boş mesaj gönderilemez." };
  }
  if (text.length > 4000) text = text.slice(0, 4000);
  if (imageData && (imageData.length > 3 * 1024 * 1024 || !IMAGE_DATA_RE.test(imageData))) {
    return { error: "Geçersiz veya çok büyük görsel (en fazla ~2MB PNG/JPG/GIF/WEBP)." };
  }

  if (!convId) {
    convId = recipientId ? makeDmId(sender.id, recipientId) : "general";
  }

  const access = canAccessConversation(sender.id, convId);
  if (!access.allowed) {
    return { error: "Bu sohbete mesaj gönderme yetkiniz yok." };
  }

  if (convId !== "general") {
    recipientId = access.otherUserId;
    const targetUser = await store.findUserById(recipientId);
    if (!targetUser) return { error: "Alıcı kullanıcı bulunamadı." };
  } else {
    recipientId = "";
  }

  const msg = {
    id: shortId("m_", 12),
    conversationId: convId,
    senderId: sender.id,
    recipientId,
    text,
    imageData,
    createdAt: Date.now(),
    readBy: [sender.id],
    deleted: false
  };

  await store.addMessage(msg);

  const evt = { type: "new_message", message: msg, clientTempId };
  if (convId === "general") {
    broadcastAll(evt);
  } else {
    broadcastUsers([sender.id, recipientId], evt);
  }

  return { message: msg };
}

async function processDeleteMessage(user, messageId) {
  const deleted = await store.deleteMessage(messageId, user.id);
  if (!deleted) return false;

  const access = canAccessConversation(user.id, deleted.conversationId);
  const evt = {
    type: "message_deleted",
    messageId: deleted.id,
    conversationId: deleted.conversationId
  };

  if (deleted.conversationId === "general") {
    broadcastAll(evt);
  } else {
    broadcastUsers([user.id, access.otherUserId], evt);
  }
  return true;
}

async function processMarkRead(user, conversationId) {
  const access = canAccessConversation(user.id, conversationId);
  if (!access.allowed) return;

  const updatedIds = await store.markConversationRead(conversationId, user.id);
  if (updatedIds.length === 0) return;

  const evt = {
    type: "messages_read",
    conversationId,
    readByUserId: user.id,
    messageIds: updatedIds
  };

  if (conversationId === "general") {
    broadcastAll(evt);
  } else {
    broadcastUsers([user.id, access.otherUserId], evt);
  }
}

// ================= HTTP SERVER =================
const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = urlObj.pathname;
  const method = (req.method || "GET").toUpperCase();
  const clientIp = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").toString().split(",")[0].trim();

  try {
    if (pathname === "/health") {
      return sendJson(res, 200, { status: "ok", storage: store.mode });
    }

    if (!pathname.startsWith("/api/")) {
      return serveStatic(res, pathname);
    }

    // Register
    if (pathname === "/api/auth/register" && method === "POST") {
      if (isRateLimited(clientIp)) {
        return sendJson(res, 429, { error: "Çok fazla deneme yaptınız. Lütfen biraz bekleyin." });
      }
      const body = await readJsonBody(req);
      const username = String(body.username || "").trim().toLowerCase();
      const displayName = String(body.displayName || "").trim();
      const password = String(body.password || "");
      let avatarColor = String(body.avatarColor || "").trim();

      if (!USERNAME_RE.test(username)) {
        return sendJson(res, 400, { error: "Kullanıcı adı 3-20 karakter olmalı; yalnızca küçük harf, rakam, '.', '_' veya '-' içerebilir." });
      }
      if (!displayName || displayName.length > 40) {
        return sendJson(res, 400, { error: "Görünen ad 1-40 karakter arasında olmalıdır." });
      }
      if (password.length < 4) {
        return sendJson(res, 400, { error: "Şifre en az 4 karakter olmalıdır." });
      }
      if (!HEX_COLOR_RE.test(avatarColor)) {
        avatarColor = DEFAULT_COLORS[username.charCodeAt(0) % DEFAULT_COLORS.length];
      }

      const existing = await store.findUserByUsername(username);
      if (existing) {
        return sendJson(res, 409, { error: "Bu kullanıcı adı zaten alınmış." });
      }

      const { hash, salt } = await hashPassword(password);
      const now = Date.now();
      const user = {
        id: shortId("u_", 10),
        username,
        displayName,
        passwordHash: hash,
        passwordSalt: salt,
        avatarColor,
        bio: "Merhaba! Sohbet uygulamasına katıldım.",
        createdAt: now,
        lastSeen: now
      };

      await store.createUser(user);
      const token = randomToken(32);
      await store.createSession({ token, userId: user.id, createdAt: now });

      const pub = toPublicUser(user);
      broadcastAll({ type: "user_registered", user: pub });
      return sendJson(res, 201, { token, user: pub });
    }

    // Login
    if (pathname === "/api/auth/login" && method === "POST") {
      if (isRateLimited(clientIp)) {
        return sendJson(res, 429, { error: "Çok fazla deneme yaptınız. Lütfen biraz bekleyin." });
      }
      const body = await readJsonBody(req);
      const username = String(body.username || "").trim().toLowerCase();
      const password = String(body.password || "");

      const user = await store.findUserByUsername(username);
      if (!user || !(await verifyPassword(password, user.passwordHash, user.passwordSalt))) {
        return sendJson(res, 401, { error: "Kullanıcı adı veya şifre hatalı." });
      }

      const now = Date.now();
      await store.updateUser(user.id, { lastSeen: now });
      const token = randomToken(32);
      await store.createSession({ token, userId: user.id, createdAt: now });

      return sendJson(res, 200, { token, user: toPublicUser({ ...user, lastSeen: now }) });
    }

    // Authenticated endpoints
    const token = extractToken(req, urlObj);
    const currentUser = await authenticate(token);
    if (!currentUser) {
      return sendJson(res, 401, { error: "Oturum geçersiz veya süresi dolmuş." });
    }

    if (pathname === "/api/auth/logout" && method === "POST") {
      await store.deleteSession(token);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/api/me" && method === "GET") {
      return sendJson(res, 200, { user: toPublicUser(currentUser) });
    }

    if (pathname === "/api/me" && method === "PUT") {
      const body = await readJsonBody(req);
      const displayName = String(body.displayName || "").trim();
      const bio = String(body.bio || "").trim().slice(0, 120);
      const avatarColor = String(body.avatarColor || "").trim();

      if (!displayName || displayName.length > 40) {
        return sendJson(res, 400, { error: "Görünen ad 1-40 karakter olmalıdır." });
      }

      const patch = { displayName, bio };
      if (HEX_COLOR_RE.test(avatarColor)) patch.avatarColor = avatarColor;

      const updated = await store.updateUser(currentUser.id, patch);
      const pub = toPublicUser(updated);
      broadcastAll({ type: "user_updated", user: pub });
      return sendJson(res, 200, { user: pub });
    }

    if (pathname === "/api/users" && method === "GET") {
      const users = (await store.listUsers()).map(toPublicUser);
      return sendJson(res, 200, { users, onlineUserIds: getOnlineUserIds() });
    }

    if (pathname === "/api/conversations" && method === "GET") {
      const conversations = await store.getConversationsForUser(currentUser.id);
      return sendJson(res, 200, { conversations });
    }

    if (pathname === "/api/messages" && method === "GET") {
      const convId = urlObj.searchParams.get("conversationId") || "general";
      if (!canAccessConversation(currentUser.id, convId).allowed) {
        return sendJson(res, 403, { error: "Bu sohbete erişim yetkiniz yok." });
      }
      const messages = await store.getMessages(convId, 500);
      return sendJson(res, 200, { conversationId: convId, messages });
    }

    if (pathname === "/api/messages" && method === "POST") {
      const body = await readJsonBody(req);
      const result = await processSendMessage(currentUser, body);
      if (result.error) return sendJson(res, 400, { error: result.error });
      return sendJson(res, 201, { message: result.message });
    }

    if (pathname.startsWith("/api/messages/") && method === "DELETE") {
      const msgId = decodeURIComponent(pathname.slice("/api/messages/".length));
      const ok = await processDeleteMessage(currentUser, msgId);
      if (!ok) return sendJson(res, 404, { error: "Mesaj bulunamadı veya silme yetkiniz yok." });
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { error: "Uç nokta bulunamadı." });
  } catch (err) {
    console.error("HTTP Hatasi:", err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: "Sunucu hatası oluştu." });
    }
  }
});

// ================= WEBSOCKET SERVER =================
const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

server.on("upgrade", async (req, socket, head) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (urlObj.pathname !== "/ws") {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }
    const token = extractToken(req, urlObj);
    const user = await authenticate(token);
    if (!user) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, user);
    });
  } catch (_) {
    socket.destroy();
  }
});

wss.on("connection", async (ws, user) => {
  const wasOnline = isUserOnline(user.id);
  const conn = { ws, userId: user.id };
  connections.add(conn);

  const now = Date.now();
  try {
    await store.updateUser(user.id, { lastSeen: now });
  } catch (err) {
    console.error("WS lastSeen guncelleme hatasi:", err.message);
  }

  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: "connected",
      userId: user.id,
      onlineUserIds: getOnlineUserIds()
    }));
  }

  if (!wasOnline) {
    broadcastAll({ type: "presence", userId: user.id, online: true, lastSeen: now });
  }

  ws.on("message", async (raw) => {
    try {
      let payload;
      try {
        payload = JSON.parse(raw.toString("utf8"));
      } catch (_) {
        return;
      }

      const type = payload.type;
      if (type === "ping") {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "pong" }));
        return;
      }
      if (type === "send_message") {
        const res = await processSendMessage(user, payload);
        if (res.error && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "error", message: res.error }));
        }
        return;
      }
      if (type === "mark_read") {
        await processMarkRead(user, String(payload.conversationId || ""));
        return;
      }
      if (type === "delete_message") {
        await processDeleteMessage(user, String(payload.messageId || ""));
        return;
      }
      if (type === "typing") {
        const convId = String(payload.conversationId || "");
        const isTyping = !!payload.isTyping;
        const access = canAccessConversation(user.id, convId);
        if (!access.allowed) return;
        const evt = { type: "typing", conversationId: convId, userId: user.id, isTyping };
        if (convId === "general") {
          broadcastAll(evt, user.id);
        } else if (access.otherUserId) {
          broadcastUsers([access.otherUserId], evt);
        }
      }
    } catch (err) {
      console.error("WS mesaj isleme hatasi:", err);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "error", message: "Sunucu hatası oluştu." }));
      }
    }
  });

  ws.on("close", async () => {
    connections.delete(conn);
    if (!isUserOnline(user.id)) {
      const lastSeen = Date.now();
      try {
        await store.updateUser(user.id, { lastSeen });
      } catch (_) {}
      broadcastAll({ type: "presence", userId: user.id, online: false, lastSeen });
    }
  });
});

// ================= STARTUP =================
async function start() {
  store = DATABASE_URL ? createPostgresStore(DATABASE_URL) : createJsonStore();
  await store.init();

  server.listen(PORT, HOST, () => {
    console.log("==========================================");
    console.log("  Sohbet Uygulamasi Sunucusu Calisiyor!");
    console.log(`  Port: ${PORT} | Depolama: ${store.mode.toUpperCase()}`);
    console.log("==========================================");
  });
}

start().catch((err) => {
  console.error("Sunucu baslatma hatasi:", err);
  process.exit(1);
});
