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
const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || "akbulut243").trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "1353";

const USERNAME_RE = /^[a-z0-9._-]{3,20}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const IMAGE_DATA_RE = /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
const DEFAULT_COLORS = [
  "#00a884", "#6366f1", "#ec4899", "#f59e0b",
  "#3b82f6", "#8b5cf6", "#14b8a6", "#ef4444"
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.pbkdf2(password, salt, 60000, 32, "sha256", (err, derived) => {
      if (err) return reject(err);
      resolve({ hash: derived.toString("base64"), salt: salt.toString("base64") });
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
    } catch (_) { resolve(false); }
  });
}

function randomToken(bytes = 32) { return crypto.randomBytes(bytes).toString("hex"); }
function shortId(prefix, len = 10) { return prefix + crypto.randomBytes(Math.ceil(len / 2)).toString("hex").slice(0, len); }

function summarizeUserAgent(ua) {
  const s = String(ua || "");
  if (!s) return "Bilinmeyen Tarayıcı";
  let browser = "Tarayıcı";
  if (s.includes("Edg/")) browser = "Microsoft Edge";
  else if (s.includes("Chrome/")) browser = "Google Chrome";
  else if (s.includes("Firefox/")) browser = "Mozilla Firefox";
  else if (s.includes("Safari/")) browser = "Safari";
  let os = "";
  if (s.includes("Windows")) os = "Windows";
  else if (s.includes("Android")) os = "Android";
  else if (s.includes("iPhone") || s.includes("iPad")) os = "iOS";
  else if (s.includes("Mac OS")) os = "macOS";
  else if (s.includes("Linux")) os = "Linux";
  return os ? `${browser} (${os})` : browser;
}

const authRateMap = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  if (authRateMap.size > 5000) {
    for (const [k, v] of authRateMap.entries()) if (now > v.resetAt) authRateMap.delete(k);
  }
  const entry = authRateMap.get(ip) || { count: 0, resetAt: now + 60000 };
  if (now > entry.resetAt) { entry.count = 1; entry.resetAt = now + 60000; }
  else entry.count += 1;
  authRateMap.set(ip, entry);
  return entry.count > 25;
}

// ================= ACTIVE GROUP CALL ROOMS (IN-MEMORY) =================
const groupCalls = new Map(); // groupId -> { groupId, callId, callType, startedBy, startedAt, participantIds: Set }

// ================= STORAGE ABSTRACTION (POSTGRES OR JSON) =================
let store = null;

function createJsonStore() {
  let db = { users: [], groups: [], messages: [], sessions: [] };

  function load() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
        db.users = Array.isArray(parsed.users) ? parsed.users : [];
        db.groups = Array.isArray(parsed.groups) ? parsed.groups : [];
        db.messages = Array.isArray(parsed.messages) ? parsed.messages : [];
        db.sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
        let hasAdmin = db.users.some((u) => u.role === "admin");
        db.users.forEach((u, idx) => {
          if (ADMIN_USERNAME) u.role = u.username === ADMIN_USERNAME ? "admin" : "user";
          else if (!u.role) { u.role = !hasAdmin && idx === 0 ? "admin" : "user"; if (u.role === "admin") hasAdmin = true; }
          if (typeof u.banned !== "boolean") u.banned = false;
          if (!Array.isArray(u.blockedUserIds)) u.blockedUserIds = [];
          if (!Array.isArray(u.contactIds)) u.contactIds = [];
        });
        db.groups.forEach((g) => { if (!Array.isArray(g.memberIds)) g.memberIds = []; });
        db.sessions.forEach((s) => { if (!s.id) s.id = shortId("s_", 8); if (!s.userAgent) s.userAgent = "Tarayıcı"; });
      }
    } catch (err) { console.error("JSON okuma uyarisi:", err.message); }
  }

  function save() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DB_FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(db), "utf8");
      fs.renameSync(tmp, DB_FILE);
    } catch (err) { console.error("JSON kayit hatasi:", err.message); }
  }

  load();

  return {
    mode: "json",
    async init() {},
    async countUsers() { return db.users.length; },
    async findUserByUsername(username) { return db.users.find((u) => u.username === username) || null; },
    async findUserById(id) { return db.users.find((u) => u.id === id) || null; },
    async createUser(user) { db.users.push(user); save(); return user; },
    async updateUser(id, patch) {
      const u = db.users.find((x) => x.id === id);
      if (!u) return null;
      Object.assign(u, patch); save(); return u;
    },
    async deleteUser(id) {
      const idx = db.users.findIndex((u) => u.id === id);
      if (idx === -1) return false;
      db.users.splice(idx, 1);
      db.sessions = db.sessions.filter((s) => s.userId !== id);
      db.messages = db.messages.filter((m) => m.senderId !== id && m.recipientId !== id);
      db.users.forEach((u) => {
        if (Array.isArray(u.blockedUserIds)) u.blockedUserIds = u.blockedUserIds.filter((b) => b !== id);
        if (Array.isArray(u.contactIds)) u.contactIds = u.contactIds.filter((c) => c !== id);
      });
      db.groups.forEach((g) => { g.memberIds = (g.memberIds || []).filter((m) => m !== id); });
      db.groups = db.groups.filter((g) => g.memberIds.length > 0);
      save();
      return true;
    },
    async listUsers() { return [...db.users].sort((a, b) => a.displayName.localeCompare(b.displayName, "tr")); },

    // Groups
    async listGroupsForUser(userId) {
      return db.groups.filter((g) => (g.memberIds || []).includes(userId)).sort((a, b) => b.createdAt - a.createdAt);
    },
    async listAllGroups() { return [...db.groups]; },
    async findGroupById(id) { return db.groups.find((g) => g.id === id) || null; },
    async createGroup(grp) { db.groups.push(grp); save(); return grp; },
    async updateGroup(id, patch) {
      const g = db.groups.find((x) => x.id === id);
      if (!g) return null;
      Object.assign(g, patch); save(); return g;
    },
    async deleteGroup(id) {
      const before = db.groups.length;
      db.groups = db.groups.filter((g) => g.id !== id);
      db.messages = db.messages.filter((m) => m.conversationId !== `grp:${id}`);
      if (db.groups.length !== before) save();
      return db.groups.length !== before;
    },

    // Sessions
    async createSession(session) { db.sessions.push(session); save(); },
    async findSession(token) { return db.sessions.find((s) => s.token === token) || null; },
    async listUserSessions(userId) { return db.sessions.filter((s) => s.userId === userId).sort((a, b) => b.createdAt - a.createdAt); },
    async deleteSession(token) { db.sessions = db.sessions.filter((s) => s.token !== token); save(); },
    async deleteSessionById(userId, sessionId, currentToken) {
      const before = db.sessions.length;
      db.sessions = db.sessions.filter((s) => !(s.userId === userId && s.id === sessionId && s.token !== currentToken));
      if (db.sessions.length !== before) save();
      return db.sessions.length !== before;
    },
    async revokeOtherSessions(userId, currentToken) {
      const before = db.sessions.length;
      db.sessions = db.sessions.filter((s) => !(s.userId === userId && s.token !== currentToken));
      const rem = before - db.sessions.length;
      if (rem > 0) save();
      return rem;
    },
    async deleteAllUserSessions(userId) { db.sessions = db.sessions.filter((s) => s.userId !== userId); save(); },

    // Messages
    async addMessage(msg) { db.messages.push(msg); save(); return msg; },
    async getMessages(conversationId, limit = 500) {
      return db.messages.filter((m) => m.conversationId === conversationId).sort((a, b) => a.createdAt - b.createdAt).slice(-limit);
    },
    async getAllActiveMessages() { return db.messages.filter((m) => !m.deleted); },
    async getUserStats(userId) {
      const sent = db.messages.filter((m) => m.senderId === userId && !m.deleted).length;
      const recv = db.messages.filter((m) => m.recipientId === userId && !m.deleted).length;
      const dmSet = new Set();
      db.messages.forEach((m) => { if (m.conversationId.startsWith("dm:") && (m.senderId === userId || m.recipientId === userId)) dmSet.add(m.conversationId); });
      return { totalMessagesSent: sent, totalMessagesReceived: recv, dmConversationsCount: dmSet.size };
    },
    async getDmPartnerIds(userId) {
      const set = new Set();
      for (const m of db.messages) {
        if (m.conversationId && m.conversationId.startsWith("dm:")) {
          if (m.senderId === userId && m.recipientId) set.add(m.recipientId);
          else if (m.recipientId === userId && m.senderId) set.add(m.senderId);
        }
      }
      return Array.from(set);
    },
    async getConversationsForUser(userId) {
      const myGroupConvIds = new Set(db.groups.filter((g) => (g.memberIds || []).includes(userId)).map((g) => `grp:${g.id}`));
      const grouped = new Map();
      for (const m of db.messages) {
        const isMyDm = m.conversationId.startsWith("dm:") && (m.senderId === userId || m.recipientId === userId);
        const isMyGrp = myGroupConvIds.has(m.conversationId);
        if (!isMyDm && !isMyGrp) continue;
        let entry = grouped.get(m.conversationId);
        if (!entry) { entry = { conversationId: m.conversationId, lastMessage: m, unreadCount: 0 }; grouped.set(m.conversationId, entry); }
        if (m.createdAt >= entry.lastMessage.createdAt) entry.lastMessage = m;
        if (!m.deleted && m.senderId !== userId && !(m.readBy || []).includes(userId)) entry.unreadCount += 1;
      }
      return Array.from(grouped.values());
    },
    async markConversationRead(conversationId, userId) {
      const updatedIds = [];
      for (const m of db.messages) {
        if (m.conversationId === conversationId && !m.deleted && m.senderId !== userId && !(m.readBy || []).includes(userId)) {
          if (!Array.isArray(m.readBy)) m.readBy = [];
          m.readBy.push(userId);
          updatedIds.push(m.id);
        }
      }
      if (updatedIds.length > 0) save();
      return updatedIds;
    },
    async deleteMessage(messageId, actor) {
      const target = db.messages.find((m) => m.id === messageId && (m.senderId === actor.id || actor.role === "admin") && !m.deleted);
      if (!target) return null;
      target.deleted = true; target.text = ""; target.imageData = ""; save();
      return target;
    }
  };
}

function createPostgresStore(connString) {
  const { Pool } = require("pg");
  const useSsl = !/localhost|127\.0\.0\.1/i.test(connString);
  const pool = new Pool({ connectionString: connString, ssl: useSsl ? { rejectUnauthorized: false } : false });

  const mapUser = (row) => row ? ({
    id: row.id, username: row.username, displayName: row.display_name,
    passwordHash: row.password_hash, passwordSalt: row.password_salt,
    avatarColor: row.avatar_color, bio: row.bio || "", role: row.role || "user",
    banned: !!row.banned,
    blockedUserIds: Array.isArray(row.blocked_user_ids) ? row.blocked_user_ids : [],
    contactIds: Array.isArray(row.contact_ids) ? row.contact_ids : [],
    createdAt: Number(row.created_at), lastSeen: Number(row.last_seen)
  }) : null;

  const mapGroup = (row) => row ? ({
    id: row.id, name: row.name, description: row.description || "",
    avatarColor: row.avatar_color || "#00a884", createdBy: row.created_by,
    memberIds: Array.isArray(row.member_ids) ? row.member_ids : [],
    createdAt: Number(row.created_at)
  }) : null;

  const mapMsg = (row) => row ? ({
    id: row.id, conversationId: row.conversation_id, senderId: row.sender_id,
    recipientId: row.recipient_id || "", text: row.text || "", imageData: row.image_data || "",
    createdAt: Number(row.created_at), readBy: Array.isArray(row.read_by) ? row.read_by : [], deleted: !!row.deleted
  }) : null;

  return {
    mode: "postgres",
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL,
          password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, avatar_color TEXT NOT NULL,
          bio TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'user', banned BOOLEAN NOT NULL DEFAULT FALSE,
          blocked_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb, contact_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at BIGINT NOT NULL, last_seen BIGINT NOT NULL
        )
      `);
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user'");
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS banned BOOLEAN NOT NULL DEFAULT FALSE");
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb");
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS contact_ids JSONB NOT NULL DEFAULT '[]'::jsonb");
      await pool.query(`
        CREATE TABLE IF NOT EXISTS groups (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
          avatar_color TEXT NOT NULL DEFAULT '#00a884', created_by TEXT NOT NULL,
          member_ids JSONB NOT NULL DEFAULT '[]'::jsonb, created_at BIGINT NOT NULL
        )
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY, id TEXT NOT NULL DEFAULT '',
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          user_agent TEXT NOT NULL DEFAULT 'Tarayıcı', created_at BIGINT NOT NULL
        )
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL,
          sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          recipient_id TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '',
          image_data TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL,
          read_by JSONB NOT NULL DEFAULT '[]'::jsonb, deleted BOOLEAN NOT NULL DEFAULT FALSE
        )
      `);
      await pool.query("CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages (conversation_id, created_at)");
    },
    async countUsers() { return (await pool.query("SELECT COUNT(*)::int AS cnt FROM users")).rows[0].cnt; },
    async findUserByUsername(u) { return mapUser((await pool.query("SELECT * FROM users WHERE username = $1", [u])).rows[0]); },
    async findUserById(id) { return mapUser((await pool.query("SELECT * FROM users WHERE id = $1", [id])).rows[0]); },
    async createUser(u) {
      await pool.query(
        `INSERT INTO users (id, username, display_name, password_hash, password_salt, avatar_color, bio, role, banned, blocked_user_ids, contact_ids, created_at, last_seen)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13)`,
        [u.id, u.username, u.displayName, u.passwordHash, u.passwordSalt, u.avatarColor, u.bio, u.role || "user", !!u.banned, JSON.stringify(u.blockedUserIds || []), JSON.stringify(u.contactIds || []), u.createdAt, u.lastSeen]
      );
      return u;
    },
    async updateUser(id, patch) {
      const cur = await this.findUserById(id);
      if (!cur) return null;
      const n = Object.assign({}, cur, patch);
      await pool.query(
        `UPDATE users SET display_name=$2, bio=$3, avatar_color=$4, last_seen=$5, password_hash=$6, password_salt=$7, role=$8, banned=$9, blocked_user_ids=$10::jsonb, contact_ids=$11::jsonb WHERE id=$1`,
        [id, n.displayName, n.bio, n.avatarColor, n.lastSeen, n.passwordHash, n.passwordSalt, n.role, !!n.banned, JSON.stringify(n.blockedUserIds || []), JSON.stringify(n.contactIds || [])]
      );
      return n;
    },
    async deleteUser(id) {
      await pool.query("DELETE FROM messages WHERE sender_id = $1 OR recipient_id = $1", [id]);
      const r = await pool.query("DELETE FROM users WHERE id = $1", [id]);
      return r.rowCount > 0;
    },
    async listUsers() { return (await pool.query("SELECT * FROM users ORDER BY LOWER(display_name) ASC")).rows.map(mapUser); },

    async listGroupsForUser(userId) {
      const r = await pool.query("SELECT * FROM groups WHERE member_ids ? $1 ORDER BY created_at DESC", [userId]);
      return r.rows.map(mapGroup);
    },
    async listAllGroups() { return (await pool.query("SELECT * FROM groups")).rows.map(mapGroup); },
    async findGroupById(id) { return mapGroup((await pool.query("SELECT * FROM groups WHERE id = $1", [id])).rows[0]); },
    async createGroup(g) {
      await pool.query(
        "INSERT INTO groups (id, name, description, avatar_color, created_by, member_ids, created_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)",
        [g.id, g.name, g.description || "", g.avatarColor || "#00a884", g.createdBy, JSON.stringify(g.memberIds || []), g.createdAt]
      );
      return g;
    },
    async updateGroup(id, patch) {
      const cur = await this.findGroupById(id);
      if (!cur) return null;
      const n = Object.assign({}, cur, patch);
      await pool.query(
        "UPDATE groups SET name=$2, description=$3, avatar_color=$4, created_by=$5, member_ids=$6::jsonb WHERE id=$1",
        [id, n.name, n.description || "", n.avatarColor || "#00a884", n.createdBy, JSON.stringify(n.memberIds || [])]
      );
      return n;
    },
    async deleteGroup(id) {
      await pool.query("DELETE FROM messages WHERE conversation_id = $1", [`grp:${id}`]);
      const r = await pool.query("DELETE FROM groups WHERE id = $1", [id]);
      return r.rowCount > 0;
    },

    async createSession(s) {
      await pool.query("INSERT INTO sessions (token, id, user_id, user_agent, created_at) VALUES ($1,$2,$3,$4,$5)", [s.token, s.id, s.userId, s.userAgent || "Tarayıcı", s.createdAt]);
    },
    async findSession(token) {
      const r = await pool.query("SELECT token, id, user_id, user_agent, created_at FROM sessions WHERE token = $1", [token]);
      if (!r.rows[0]) return null;
      return { token: r.rows[0].token, id: r.rows[0].id || shortId("s_", 8), userId: r.rows[0].user_id, userAgent: r.rows[0].user_agent || "Tarayıcı", createdAt: Number(r.rows[0].created_at) };
    },
    async listUserSessions(userId) {
      const r = await pool.query("SELECT token, id, user_id, user_agent, created_at FROM sessions WHERE user_id = $1 ORDER BY created_at DESC", [userId]);
      return r.rows.map((row) => ({ token: row.token, id: row.id || row.token.slice(0, 10), userId: row.user_id, userAgent: row.user_agent || "Tarayıcı", createdAt: Number(row.created_at) }));
    },
    async deleteSession(token) { await pool.query("DELETE FROM sessions WHERE token = $1", [token]); },
    async deleteSessionById(userId, sessionId, currentToken) {
      return (await pool.query("DELETE FROM sessions WHERE user_id = $1 AND id = $2 AND token <> $3", [userId, sessionId, currentToken])).rowCount > 0;
    },
    async revokeOtherSessions(userId, currentToken) {
      return (await pool.query("DELETE FROM sessions WHERE user_id = $1 AND token <> $2", [userId, currentToken])).rowCount;
    },
    async deleteAllUserSessions(userId) { await pool.query("DELETE FROM sessions WHERE user_id = $1", [userId]); },

    async addMessage(m) {
      await pool.query(
        "INSERT INTO messages (id, conversation_id, sender_id, recipient_id, text, image_data, created_at, read_by, deleted) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)",
        [m.id, m.conversationId, m.senderId, m.recipientId, m.text, m.imageData, m.createdAt, JSON.stringify(m.readBy), m.deleted]
      );
      return m;
    },
    async getMessages(convId, limit = 500) {
      const r = await pool.query("SELECT * FROM (SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT $2) sub ORDER BY created_at ASC", [convId, limit]);
      return r.rows.map(mapMsg);
    },
    async getAllActiveMessages() {
      return (await pool.query("SELECT id, conversation_id, sender_id, recipient_id, text, (image_data <> '') AS has_img, created_at, deleted FROM messages WHERE deleted = FALSE")).rows.map((row) => ({
        ...mapMsg(row),
        imageData: row.has_img ? "1" : ""
      }));
    },
    async getUserStats(userId) {
      const r1 = await pool.query("SELECT COUNT(*)::int AS cnt FROM messages WHERE sender_id = $1 AND deleted = FALSE", [userId]);
      const r2 = await pool.query("SELECT COUNT(*)::int AS cnt FROM messages WHERE recipient_id = $1 AND deleted = FALSE", [userId]);
      const r3 = await pool.query("SELECT COUNT(DISTINCT conversation_id)::int AS cnt FROM messages WHERE conversation_id LIKE 'dm:%' AND (sender_id = $1 OR recipient_id = $1)", [userId]);
      return { totalMessagesSent: r1.rows[0].cnt, totalMessagesReceived: r2.rows[0].cnt, dmConversationsCount: r3.rows[0].cnt };
    },
    async getDmPartnerIds(userId) {
      const r = await pool.query("SELECT DISTINCT CASE WHEN sender_id = $1 THEN recipient_id ELSE sender_id END AS partner FROM messages WHERE conversation_id LIKE 'dm:%' AND (sender_id = $1 OR recipient_id = $1)", [userId]);
      return r.rows.map((x) => x.partner).filter(Boolean);
    },
    async getConversationsForUser(userId) {
      const myGroups = await this.listGroupsForUser(userId);
      const grpConvIds = myGroups.map((g) => `grp:${g.id}`);
      const r = await pool.query(
        "SELECT * FROM messages WHERE conversation_id LIKE $1 OR conversation_id LIKE $2 OR conversation_id = ANY($3::text[]) ORDER BY created_at ASC",
        [`dm:${userId}:%`, `dm:%:${userId}`, grpConvIds]
      );
      const grouped = new Map();
      for (const row of r.rows) {
        const m = mapMsg(row);
        let entry = grouped.get(m.conversationId);
        if (!entry) { entry = { conversationId: m.conversationId, lastMessage: m, unreadCount: 0 }; grouped.set(m.conversationId, entry); }
        if (m.createdAt >= entry.lastMessage.createdAt) entry.lastMessage = m;
        if (!m.deleted && m.senderId !== userId && !m.readBy.includes(userId)) entry.unreadCount += 1;
      }
      return Array.from(grouped.values());
    },
    async markConversationRead(convId, userId) {
      const r = await pool.query("UPDATE messages SET read_by = read_by || to_jsonb($2::text) WHERE conversation_id = $1 AND deleted = FALSE AND sender_id <> $2 AND NOT (read_by ? $2) RETURNING id", [convId, userId]);
      return r.rows.map((x) => x.id);
    },
    async deleteMessage(messageId, actor) {
      const r = actor.role === "admin"
        ? await pool.query("UPDATE messages SET deleted = TRUE, text = '', image_data = '' WHERE id = $1 AND deleted = FALSE RETURNING *", [messageId])
        : await pool.query("UPDATE messages SET deleted = TRUE, text = '', image_data = '' WHERE id = $1 AND sender_id = $2 AND deleted = FALSE RETURNING *", [messageId, actor.id]);
      return mapMsg(r.rows[0]);
    }
  };
}

// ================= HELPERS =================
const connections = new Set();

function isUserOnline(userId) {
  for (const c of connections) if (c.userId === userId && c.ws.readyState === WebSocket.OPEN) return true;
  return false;
}

function getOnlineUserIds() {
  const set = new Set();
  for (const c of connections) if (c.ws.readyState === WebSocket.OPEN) set.add(c.userId);
  return Array.from(set);
}

function toPublicUser(u, includePrivate = false) {
  const obj = {
    id: u.id, username: u.username, displayName: u.displayName,
    avatarColor: u.avatarColor || "#00a884", bio: u.bio || "",
    role: u.role || "user", banned: !!u.banned,
    createdAt: u.createdAt, lastSeen: u.lastSeen, online: isUserOnline(u.id)
  };
  if (includePrivate) {
    obj.blockedUserIds = Array.isArray(u.blockedUserIds) ? [...u.blockedUserIds] : [];
    obj.contactIds = Array.isArray(u.contactIds) ? [...u.contactIds] : [];
  }
  return obj;
}

function toPublicGroup(g) {
  const room = groupCalls.get(g.id);
  const activeCall = room && room.participantIds.size > 0
    ? { callId: room.callId, callType: room.callType, startedBy: room.startedBy, participantIds: Array.from(room.participantIds) }
    : null;
  return {
    id: g.id, conversationId: `grp:${g.id}`, name: g.name,
    description: g.description || "", avatarColor: g.avatarColor || "#00a884",
    createdBy: g.createdBy, memberIds: [...(g.memberIds || [])],
    createdAt: g.createdAt, activeCall
  };
}

async function getVisibleUserIds(viewer) {
  const set = new Set([viewer.id]);
  (viewer.contactIds || []).forEach((id) => set.add(id));
  const [partners, myGroups] = await Promise.all([
    store.getDmPartnerIds(viewer.id),
    store.listGroupsForUser(viewer.id)
  ]);
  partners.forEach((id) => set.add(id));
  myGroups.forEach((g) => (g.memberIds || []).forEach((id) => set.add(id)));
  return set;
}

async function getRelatedAudience(subjectUserId) {
  const set = new Set([subjectUserId]);
  const [users, partners, myGroups] = await Promise.all([
    store.listUsers(),
    store.getDmPartnerIds(subjectUserId),
    store.listGroupsForUser(subjectUserId)
  ]);
  users.forEach((u) => {
    if (u.role === "admin") set.add(u.id);
    if ((u.contactIds || []).includes(subjectUserId)) set.add(u.id);
  });
  partners.forEach((id) => set.add(id));
  myGroups.forEach((g) => (g.memberIds || []).forEach((id) => set.add(id)));
  return Array.from(set);
}

async function getAdminUserIds() {
  return (await store.listUsers()).filter((u) => u.role === "admin").map((u) => u.id);
}

function makeDmId(u1, u2) { return u1 <= u2 ? `dm:${u1}:${u2}` : `dm:${u2}:${u1}`; }

async function canAccessConversation(userId, convId) {
  if (!convId) return { allowed: false, otherUserId: null, group: null };
  if (convId.startsWith("dm:")) {
    const parts = convId.split(":");
    if (parts.length !== 3) return { allowed: false, otherUserId: null, group: null };
    if (parts[1] === userId) return { allowed: true, otherUserId: parts[2], group: null };
    if (parts[2] === userId) return { allowed: true, otherUserId: parts[1], group: null };
    return { allowed: false, otherUserId: null, group: null };
  }
  if (convId.startsWith("grp:")) {
    const g = await store.findGroupById(convId.slice(4));
    if (g && (g.memberIds || []).includes(userId)) {
      return { allowed: true, otherUserId: null, group: g };
    }
  }
  return { allowed: false, otherUserId: null, group: null };
}

function broadcastUsers(userIds, payload) {
  const set = new Set(userIds);
  const raw = JSON.stringify(payload);
  for (const c of connections) if (c.ws.readyState === WebSocket.OPEN && set.has(c.userId)) c.ws.send(raw);
}

function kickUserConnections(userId, reasonType, message) {
  const raw = JSON.stringify({ type: reasonType, message });
  for (const c of connections) {
    if (c.userId === userId) {
      try { if (c.ws.readyState === WebSocket.OPEN) { c.ws.send(raw); c.ws.close(1008, reasonType); } } catch (_) {}
    }
  }
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS"
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) { reject(new Error("Istek boyutu cok buyuk.")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try { const text = Buffer.concat(chunks).toString("utf8"); resolve(text ? JSON.parse(text) : {}); }
      catch (_) { resolve({}); }
    });
    req.on("error", reject);
  });
}

function extractToken(req, urlObj) {
  const auth = req.headers.authorization || "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return (urlObj.searchParams.get("token") || "").trim();
}

async function authenticate(token) {
  if (!token) return null;
  const session = await store.findSession(token);
  if (!session) return null;
  const u = await store.findUserById(session.userId);
  if (!u || u.banned) return null;
  return u;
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

// ================= MESSAGE & GROUP CALL OPERATIONS =================
async function processSendMessage(sender, payload) {
  const freshSender = (await store.findUserById(sender.id)) || sender;
  if (freshSender.banned) return { error: "Hesabınız askıya alınmıştır." };

  let convId = String(payload.conversationId || "").trim();
  let recipientId = String(payload.recipientId || "").trim();
  let text = String(payload.text || "").trim();
  const imageData = String(payload.imageData || "").trim();
  const clientTempId = String(payload.clientTempId || "");

  if (!text && !imageData) return { error: "Boş mesaj gönderilemez." };
  if (text.length > 4000) text = text.slice(0, 4000);
  if (imageData && (imageData.length > 3 * 1024 * 1024 || !IMAGE_DATA_RE.test(imageData))) {
    return { error: "Geçersiz veya çok büyük görsel (en fazla ~2MB)." };
  }
  if (!convId) {
    if (!recipientId) return { error: "Lütfen bir sohbet seçin." };
    convId = makeDmId(freshSender.id, recipientId);
  }

  const access = await canAccessConversation(freshSender.id, convId);
  if (!access.allowed) return { error: "Bu sohbete mesaj gönderme yetkiniz yok." };

  let audience = [];
  if (access.group) {
    recipientId = "";
    audience = [...access.group.memberIds];
  } else {
    recipientId = access.otherUserId;
    const targetUser = await store.findUserById(recipientId);
    if (!targetUser || targetUser.banned) return { error: "Alıcı kullanıcı bulunamadı." };
    if ((freshSender.blockedUserIds || []).includes(recipientId)) return { error: "Bu kullanıcıyı engellediniz." };
    if ((targetUser.blockedUserIds || []).includes(freshSender.id)) return { error: "Bu kullanıcıya mesaj gönderemezsiniz." };
    audience = [freshSender.id, recipientId];
  }

  const msg = {
    id: shortId("m_", 12), conversationId: convId, senderId: freshSender.id,
    recipientId, text, imageData, createdAt: Date.now(), readBy: [freshSender.id], deleted: false
  };
  await store.addMessage(msg);
  broadcastUsers(audience, { type: "new_message", message: msg, senderUser: toPublicUser(freshSender, false), clientTempId });
  return { message: msg };
}

async function processDeleteMessage(user, messageId) {
  const deleted = await store.deleteMessage(messageId, user);
  if (!deleted) return false;
  const access = await canAccessConversation(deleted.senderId, deleted.conversationId);
  const audience = access.group ? access.group.memberIds : [deleted.senderId, access.otherUserId];
  broadcastUsers(audience, { type: "message_deleted", messageId: deleted.id, conversationId: deleted.conversationId });
  return true;
}

async function processMarkRead(user, convId) {
  const access = await canAccessConversation(user.id, convId);
  if (!access.allowed) return;
  const updatedIds = await store.markConversationRead(convId, user.id);
  if (updatedIds.length === 0) return;
  const audience = access.group ? access.group.memberIds : [user.id, access.otherUserId];
  broadcastUsers(audience, { type: "messages_read", conversationId: convId, readByUserId: user.id, messageIds: updatedIds });
}

async function removeUserFromGroupCall(userId, groupId) {
  const room = groupCalls.get(groupId);
  if (!room || !room.participantIds.has(userId)) return;
  room.participantIds.delete(userId);
  const grp = await store.findGroupById(groupId);
  const members = grp ? grp.memberIds : Array.from(room.participantIds);
  if (room.participantIds.size === 0) {
    groupCalls.delete(groupId);
    broadcastUsers(members, { type: "group_call_ended", groupId, callId: room.callId });
  } else {
    broadcastUsers(members, {
      type: "group_call_peer_left", groupId, callId: room.callId,
      userId, participantIds: Array.from(room.participantIds)
    });
  }
}

// ================= HTTP SERVER =================
const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = urlObj.pathname;
  const method = (req.method || "GET").toUpperCase();
  const clientIp = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").toString().split(",")[0].trim();

  try {
    if (method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS"
      });
      res.end();
      return;
    }

    if (pathname === "/health") return sendJson(res, 200, { status: "ok", storage: store.mode });
    if (!pathname.startsWith("/api/")) return serveStatic(res, pathname);

    // Register
    if (pathname === "/api/auth/register" && method === "POST") {
      if (isRateLimited(clientIp)) return sendJson(res, 429, { error: "Çok fazla deneme yaptınız." });
      const body = await readJsonBody(req);
      const username = String(body.username || "").trim().toLowerCase();
      const displayName = String(body.displayName || "").trim();
      const password = String(body.password || "");
      let avatarColor = String(body.avatarColor || "").trim();

      if (!USERNAME_RE.test(username)) return sendJson(res, 400, { error: "Kullanıcı adı 3-20 karakter olmalı; küçük harf, rakam, '.', '_' veya '-' içerebilir." });
      if (!displayName || displayName.length > 40) return sendJson(res, 400, { error: "Görünen ad 1-40 karakter olmalıdır." });
      if (password.length < 4) return sendJson(res, 400, { error: "Şifre en az 4 karakter olmalıdır." });
      if (!HEX_COLOR_RE.test(avatarColor)) avatarColor = DEFAULT_COLORS[username.charCodeAt(0) % DEFAULT_COLORS.length];
      if (await store.findUserByUsername(username)) return sendJson(res, 409, { error: "Bu kullanıcı adı zaten alınmış." });

      const isOwner = ADMIN_USERNAME ? username === ADMIN_USERNAME : (await store.countUsers()) === 0;
      const { hash, salt } = await hashPassword(password);
      const now = Date.now();
      const user = {
        id: shortId("u_", 10), username, displayName, passwordHash: hash, passwordSalt: salt,
        avatarColor, bio: "Merhaba! Sohbet uygulamasına katıldım.",
        role: isOwner ? "admin" : "user", banned: false, blockedUserIds: [], contactIds: [],
        createdAt: now, lastSeen: now
      };
      await store.createUser(user);
      const token = randomToken(32);
      await store.createSession({ id: shortId("s_", 8), token, userId: user.id, userAgent: summarizeUserAgent(req.headers["user-agent"]), createdAt: now });
      broadcastUsers(await getAdminUserIds(), { type: "user_registered", user: toPublicUser(user, false) });
      return sendJson(res, 201, { token, user: toPublicUser(user, true) });
    }

    // Login & Admin Login
    if ((pathname === "/api/auth/login" || pathname === "/api/auth/admin-login") && method === "POST") {
      if (isRateLimited(clientIp)) return sendJson(res, 429, { error: "Çok fazla deneme yaptınız." });
      const isAdminEndpoint = pathname === "/api/auth/admin-login";
      const body = await readJsonBody(req);
      const username = String(body.username || "").trim().toLowerCase().replace(/^@+/, "");
      const password = String(body.password || "");
      const user = await store.findUserByUsername(username);
      if (!user || !(await verifyPassword(password, user.passwordHash, user.passwordSalt))) return sendJson(res, 401, { error: "Kullanıcı adı veya şifre hatalı." });
      if (isAdminEndpoint && user.role !== "admin") return sendJson(res, 403, { error: "Bu hesap yönetici (Admin) yetkisine sahip değil." });
      if (user.banned) return sendJson(res, 403, { error: "Hesabınız yönetici tarafından askıya alınmıştır." });
      const now = Date.now();
      await store.updateUser(user.id, { lastSeen: now });
      const token = randomToken(32);
      await store.createSession({ id: shortId("s_", 8), token, userId: user.id, userAgent: summarizeUserAgent(req.headers["user-agent"]), createdAt: now });
      return sendJson(res, 200, { token, user: toPublicUser({ ...user, lastSeen: now }, true) });
    }

    // Auth guard
    const token = extractToken(req, urlObj);
    const currentUser = await authenticate(token);
    if (!currentUser) return sendJson(res, 401, { error: "Oturum geçersiz veya süresi dolmuş." });

    if (pathname === "/api/auth/logout" && method === "POST") { await store.deleteSession(token); return sendJson(res, 200, { ok: true }); }
    if (pathname === "/api/me" && method === "GET") return sendJson(res, 200, { user: toPublicUser(currentUser, true) });
    if (pathname === "/api/me" && method === "PUT") {
      const body = await readJsonBody(req);
      const displayName = String(body.displayName || "").trim();
      const bio = String(body.bio || "").trim().slice(0, 120);
      const avatarColor = String(body.avatarColor || "").trim();
      if (!displayName || displayName.length > 40) return sendJson(res, 400, { error: "Görünen ad 1-40 karakter olmalıdır." });
      const patch = { displayName, bio };
      if (HEX_COLOR_RE.test(avatarColor)) patch.avatarColor = avatarColor;
      const updated = await store.updateUser(currentUser.id, patch);
      broadcastUsers(await getRelatedAudience(currentUser.id), { type: "user_updated", user: toPublicUser(updated, false) });
      return sendJson(res, 200, { user: toPublicUser(updated, true) });
    }

    // Contacts
    if (pathname === "/api/contacts" && method === "POST") {
      const body = await readJsonBody(req);
      const targetUsername = String(body.username || "").trim().toLowerCase().replace(/^@+/, "");
      if (!targetUsername) return sendJson(res, 400, { error: "Lütfen bir kullanıcı adı girin." });
      const target = await store.findUserByUsername(targetUsername);
      if (!target || target.banned) return sendJson(res, 404, { error: "Bu kullanıcı adına sahip bir hesap bulunamadı." });
      if (target.id === currentUser.id) return sendJson(res, 400, { error: "Kendinizi kişi olarak ekleyemezsiniz." });
      const nextContacts = Array.from(new Set([...(currentUser.contactIds || []), target.id]));
      await store.updateUser(currentUser.id, { contactIds: nextContacts });
      return sendJson(res, 200, { user: toPublicUser(target, false), contactIds: nextContacts });
    }
    if (pathname.startsWith("/api/contacts/") && method === "DELETE") {
      const targetId = decodeURIComponent(pathname.slice("/api/contacts/".length));
      const nextContacts = (currentUser.contactIds || []).filter((id) => id !== targetId);
      await store.updateUser(currentUser.id, { contactIds: nextContacts });
      return sendJson(res, 200, { ok: true, contactIds: nextContacts });
    }

    // ================= GROUPS =================
    if (pathname === "/api/groups" && method === "GET") {
      const groups = (await store.listGroupsForUser(currentUser.id)).map(toPublicGroup);
      return sendJson(res, 200, { groups });
    }

    if (pathname === "/api/groups" && method === "POST") {
      const body = await readJsonBody(req);
      const name = String(body.name || "").trim();
      const description = String(body.description || "").trim().slice(0, 150);
      let avatarColor = String(body.avatarColor || "").trim();
      const reqMembers = Array.isArray(body.memberIds) ? body.memberIds.map(String) : [];
      if (!name || name.length > 50) return sendJson(res, 400, { error: "Grup adı 1-50 karakter olmalıdır." });
      if (!HEX_COLOR_RE.test(avatarColor)) avatarColor = DEFAULT_COLORS[name.charCodeAt(0) % DEFAULT_COLORS.length];

      const allUsers = await store.listUsers();
      const validIds = new Set(allUsers.filter((u) => !u.banned).map((u) => u.id));
      const memberSet = new Set([currentUser.id]);
      reqMembers.forEach((id) => { if (validIds.has(id)) memberSet.add(id); });
      const memberIds = Array.from(memberSet);

      const grp = { id: shortId("g_", 10), name, description, avatarColor, createdBy: currentUser.id, memberIds, createdAt: Date.now() };
      await store.createGroup(grp);
      const pubGroup = toPublicGroup(grp);
      const memberProfiles = allUsers.filter((u) => memberSet.has(u.id)).map((u) => toPublicUser(u, false));
      broadcastUsers(memberIds, { type: "group_created", group: pubGroup, members: memberProfiles });
      return sendJson(res, 201, { group: pubGroup, members: memberProfiles });
    }

    if (pathname.startsWith("/api/groups/") && pathname.endsWith("/members") && method === "POST") {
      const gid = decodeURIComponent(pathname.slice("/api/groups/".length, -"/members".length));
      const grp = await store.findGroupById(gid);
      if (!grp || !(grp.memberIds || []).includes(currentUser.id)) return sendJson(res, 403, { error: "Grup bulunamadı veya yetkiniz yok." });
      const body = await readJsonBody(req);
      const uname = String(body.username || "").trim().toLowerCase().replace(/^@+/, "");
      const uid = String(body.userId || "").trim();
      const target = uid ? await store.findUserById(uid) : await store.findUserByUsername(uname);
      if (!target || target.banned) return sendJson(res, 404, { error: "Eklenecek kullanıcı bulunamadı." });

      const nextMembers = Array.from(new Set([...grp.memberIds, target.id]));
      const updated = await store.updateGroup(gid, { memberIds: nextMembers });
      const allUsers = await store.listUsers();
      const pubGroup = toPublicGroup(updated);
      const memberProfiles = allUsers.filter((u) => nextMembers.includes(u.id)).map((u) => toPublicUser(u, false));
      broadcastUsers(nextMembers, { type: "group_updated", group: pubGroup, members: memberProfiles });
      return sendJson(res, 200, { group: pubGroup, members: memberProfiles });
    }

    if (pathname.startsWith("/api/groups/") && pathname.includes("/members/") && method === "DELETE") {
      const rest = pathname.slice("/api/groups/".length);
      const idx = rest.indexOf("/members/");
      const gid = decodeURIComponent(rest.slice(0, idx));
      const targetUid = decodeURIComponent(rest.slice(idx + "/members/".length));
      const grp = await store.findGroupById(gid);
      if (!grp || !(grp.memberIds || []).includes(currentUser.id)) return sendJson(res, 404, { error: "Grup bulunamadı." });
      if (targetUid !== currentUser.id && grp.createdBy !== currentUser.id && currentUser.role !== "admin") {
        return sendJson(res, 403, { error: "Yalnızca grup kurucusu üye çıkarabilir." });
      }
      const nextMembers = grp.memberIds.filter((id) => id !== targetUid);
      let pubGroup = null;
      if (nextMembers.length === 0) {
        await store.deleteGroup(gid);
        groupCalls.delete(gid);
      } else {
        const nextCreator = grp.createdBy === targetUid ? nextMembers[0] : grp.createdBy;
        pubGroup = toPublicGroup(await store.updateGroup(gid, { memberIds: nextMembers, createdBy: nextCreator }));
      }
      broadcastUsers([targetUid], { type: "group_removed", groupId: gid });
      if (pubGroup) broadcastUsers(nextMembers, { type: "group_updated", group: pubGroup });
      return sendJson(res, 200, { ok: true, group: pubGroup });
    }

    if (pathname.startsWith("/api/groups/") && method === "DELETE") {
      const gid = decodeURIComponent(pathname.slice("/api/groups/".length));
      const grp = await store.findGroupById(gid);
      if (!grp) return sendJson(res, 404, { error: "Grup bulunamadı." });
      if (grp.createdBy !== currentUser.id && currentUser.role !== "admin") return sendJson(res, 403, { error: "Grubu yalnızca kurucusu silebilir." });
      const oldMembers = [...grp.memberIds];
      await store.deleteGroup(gid);
      groupCalls.delete(gid);
      broadcastUsers(oldMembers, { type: "group_removed", groupId: gid });
      return sendJson(res, 200, { ok: true });
    }

    // Account Panel (each authenticated user manages their own account)
    if (pathname === "/api/account/overview" && method === "GET") {
      const [stats, sessions, allUsers] = await Promise.all([store.getUserStats(currentUser.id), store.listUserSessions(currentUser.id), store.listUsers()]);
      const blockedSet = new Set(currentUser.blockedUserIds || []);
      return sendJson(res, 200, {
        user: toPublicUser(currentUser, true),
        stats: { ...stats, activeSessionsCount: sessions.length, joinedAt: currentUser.createdAt },
        sessions: sessions.map((s) => ({ id: s.id, userAgent: s.userAgent, createdAt: s.createdAt, isCurrent: s.token === token })),
        blockedUsers: allUsers.filter((u) => blockedSet.has(u.id)).map((u) => toPublicUser(u, false))
      });
    }
    if (pathname === "/api/account/password" && method === "PUT") {
      const body = await readJsonBody(req);
      if (!(await verifyPassword(String(body.currentPassword || ""), currentUser.passwordHash, currentUser.passwordSalt))) return sendJson(res, 400, { error: "Mevcut şifreniz hatalı." });
      if (String(body.newPassword || "").length < 4) return sendJson(res, 400, { error: "Yeni şifre en az 4 karakter olmalıdır." });
      const { hash, salt } = await hashPassword(String(body.newPassword));
      await store.updateUser(currentUser.id, { passwordHash: hash, passwordSalt: salt });
      return sendJson(res, 200, { ok: true });
    }
    if (pathname === "/api/account/sessions/revoke-others" && method === "POST") {
      return sendJson(res, 200, { ok: true, removedCount: await store.revokeOtherSessions(currentUser.id, token) });
    }
    if (pathname.startsWith("/api/account/sessions/") && method === "DELETE") {
      const ok = await store.deleteSessionById(currentUser.id, decodeURIComponent(pathname.slice("/api/account/sessions/".length)), token);
      return ok ? sendJson(res, 200, { ok: true }) : sendJson(res, 400, { error: "Oturum kapatılamadı." });
    }
    if (pathname.startsWith("/api/account/block/") && (method === "POST" || method === "DELETE")) {
      const targetId = decodeURIComponent(pathname.slice("/api/account/block/".length));
      if (targetId === currentUser.id) return sendJson(res, 400, { error: "Kendinizi engelleyemezsiniz." });
      const set = new Set(currentUser.blockedUserIds || []);
      if (method === "POST") set.add(targetId); else set.delete(targetId);
      const next = Array.from(set);
      await store.updateUser(currentUser.id, { blockedUserIds: next });
      return sendJson(res, 200, { ok: true, blockedUserIds: next });
    }

    // Admin Panel (owner only)
    if (pathname.startsWith("/api/admin/")) {
      if (currentUser.role !== "admin") return sendJson(res, 403, { error: "Yönetici yetkisi gereklidir." });
      if (pathname === "/api/admin/overview" && method === "GET") {
        const [users, activeMsgs, allGroups] = await Promise.all([store.listUsers(), store.getAllActiveMessages(), store.listAllGroups()]);
        const countMap = new Map();
        const userMap = new Map(users.map((u) => [u.id, u]));
        const grpMap = new Map(allGroups.map((g) => [g.id, g]));
        activeMsgs.forEach((m) => countMap.set(m.senderId, (countMap.get(m.senderId) || 0) + 1));

        const groups = allGroups.sort((a, b) => b.createdAt - a.createdAt).map((g) => ({
          ...toPublicGroup(g),
          messageCount: activeMsgs.filter((m) => m.conversationId === `grp:${g.id}`).length
        }));

        const recentMessages = [...activeMsgs]
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, 80)
          .map((m) => {
            const su = userMap.get(m.senderId);
            const ru = m.recipientId ? userMap.get(m.recipientId) : null;
            const gr = m.conversationId.startsWith("grp:") ? grpMap.get(m.conversationId.slice(4)) : null;
            return {
              id: m.id,
              conversationId: m.conversationId,
              senderId: m.senderId,
              senderName: su ? `${su.displayName} (@${su.username})` : m.senderId,
              targetName: gr ? `Grup: ${gr.name}` : (ru ? `${ru.displayName} (@${ru.username})` : ""),
              text: m.text || "",
              hasImage: !!m.imageData,
              createdAt: m.createdAt
            };
          });

        return sendJson(res, 200, {
          stats: {
            totalUsers: users.length,
            onlineUsers: getOnlineUserIds().length,
            bannedUsers: users.filter((u) => u.banned).length,
            totalMessages: activeMsgs.length,
            totalGroups: allGroups.length,
            activeGroupCalls: Array.from(groupCalls.values()).filter((r) => r.participantIds.size > 0).length
          },
          users: users.map((u) => ({ ...toPublicUser(u, false), messageCount: countMap.get(u.id) || 0 })),
          groups,
          recentMessages
        });
      }
      if (pathname.startsWith("/api/admin/users/") && pathname.endsWith("/password") && method === "PUT") {
        const targetId = decodeURIComponent(pathname.slice("/api/admin/users/".length, -"/password".length));
        const body = await readJsonBody(req);
        const newPwd = String(body.newPassword || "");
        if (newPwd.length < 4) return sendJson(res, 400, { error: "Yeni şifre en az 4 karakter olmalıdır." });
        const { hash, salt } = await hashPassword(newPwd);
        const updated = await store.updateUser(targetId, { passwordHash: hash, passwordSalt: salt });
        if (!updated) return sendJson(res, 404, { error: "Kullanıcı bulunamadı." });
        return sendJson(res, 200, { ok: true });
      }
      if (pathname.startsWith("/api/admin/users/") && pathname.endsWith("/kick") && method === "POST") {
        const targetId = decodeURIComponent(pathname.slice("/api/admin/users/".length, -"/kick".length));
        if (targetId === currentUser.id) return sendJson(res, 400, { error: "Kendi oturumunuzu atamazsınız." });
        await store.deleteAllUserSessions(targetId);
        kickUserConnections(targetId, "account_banned", "Oturumunuz yönetici tarafından sonlandırıldı.");
        return sendJson(res, 200, { ok: true });
      }
      if (pathname.startsWith("/api/admin/groups/") && pathname.endsWith("/join") && method === "POST") {
        const gid = decodeURIComponent(pathname.slice("/api/admin/groups/".length, -"/join".length));
        const g = await store.findGroupById(gid);
        if (!g) return sendJson(res, 404, { error: "Grup bulunamadı." });
        const nextMembers = Array.from(new Set([...(g.memberIds || []), currentUser.id]));
        const updated = await store.updateGroup(gid, { memberIds: nextMembers });
        const allUsers = await store.listUsers();
        return sendJson(res, 200, { group: toPublicGroup(updated), members: allUsers.filter((u) => nextMembers.includes(u.id)).map((u) => toPublicUser(u, false)) });
      }
      if (pathname === "/api/admin/broadcast" && method === "POST") {
        const body = await readJsonBody(req);
        const text = String(body.text || "").trim().slice(0, 2000);
        if (!text) return sendJson(res, 400, { error: "Duyuru metni boş olamaz." });
        const targets = (await store.listUsers()).filter((u) => u.id !== currentUser.id && !u.banned);
        let sentCount = 0;
        for (const t of targets) {
          const r = await processSendMessage(currentUser, { recipientId: t.id, text: "📢 Yönetici Duyurusu:\n" + text });
          if (!r.error) sentCount++;
        }
        return sendJson(res, 200, { ok: true, sentCount });
      }
      if (pathname === "/api/admin/users" && method === "POST") {
        const body = await readJsonBody(req);
        const username = String(body.username || "").trim().toLowerCase();
        const displayName = String(body.displayName || "").trim();
        const password = String(body.password || "");
        let avatarColor = String(body.avatarColor || "").trim();
        if (!USERNAME_RE.test(username) || !displayName || password.length < 4) return sendJson(res, 400, { error: "Geçersiz kullanıcı bilgileri." });
        if (!HEX_COLOR_RE.test(avatarColor)) avatarColor = DEFAULT_COLORS[username.charCodeAt(0) % DEFAULT_COLORS.length];
        if (await store.findUserByUsername(username)) return sendJson(res, 409, { error: "Bu kullanıcı adı zaten mevcut." });
        const { hash, salt } = await hashPassword(password);
        const now = Date.now();
        const created = { id: shortId("u_", 10), username, displayName, passwordHash: hash, passwordSalt: salt, avatarColor, bio: "Yönetici tarafından eklendi.", role: "user", banned: false, blockedUserIds: [], contactIds: [], createdAt: now, lastSeen: now };
        await store.createUser(created);
        const pub = toPublicUser(created, false);
        broadcastUsers(await getAdminUserIds(), { type: "user_registered", user: pub });
        return sendJson(res, 201, { user: pub });
      }
      if (pathname.startsWith("/api/admin/users/") && pathname.endsWith("/role") && method === "PUT") return sendJson(res, 403, { error: "Panel erişimi yalnızca tek sahip hesabına özeldir." });
      if (pathname.startsWith("/api/admin/users/") && pathname.endsWith("/ban") && method === "PUT") {
        const targetId = decodeURIComponent(pathname.slice("/api/admin/users/".length, -"/ban".length));
        if (targetId === currentUser.id) return sendJson(res, 400, { error: "Kendinizi yasaklayamazsınız." });
        const body = await readJsonBody(req);
        const banned = !!body.banned;
        const updated = await store.updateUser(targetId, { banned });
        if (!updated) return sendJson(res, 404, { error: "Kullanıcı bulunamadı." });
        if (banned) { await store.deleteAllUserSessions(targetId); kickUserConnections(targetId, "account_banned", "Hesabınız askıya alındı."); }
        broadcastUsers(await getRelatedAudience(targetId), { type: "user_updated", user: toPublicUser(updated, false) });
        return sendJson(res, 200, { user: toPublicUser(updated, false) });
      }
      if (pathname.startsWith("/api/admin/users/") && method === "DELETE") {
        const targetId = decodeURIComponent(pathname.slice("/api/admin/users/".length));
        if (targetId === currentUser.id) return sendJson(res, 400, { error: "Kendinizi silemezsiniz." });
        const aud = await getRelatedAudience(targetId);
        if (!(await store.deleteUser(targetId))) return sendJson(res, 404, { error: "Kullanıcı bulunamadı." });
        kickUserConnections(targetId, "account_deleted", "Hesabınız silindi.");
        broadcastUsers(aud, { type: "user_deleted", userId: targetId });
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 404, { error: "Uç nokta bulunamadı." });
    }

    if (pathname === "/api/users" && method === "GET") {
      const [allUsers, visibleIds] = await Promise.all([store.listUsers(), getVisibleUserIds(currentUser)]);
      return sendJson(res, 200, {
        users: allUsers.filter((u) => visibleIds.has(u.id)).map((u) => toPublicUser(u, u.id === currentUser.id)),
        onlineUserIds: getOnlineUserIds().filter((id) => visibleIds.has(id))
      });
    }
    if (pathname === "/api/conversations" && method === "GET") return sendJson(res, 200, { conversations: await store.getConversationsForUser(currentUser.id) });
    if (pathname === "/api/messages" && method === "GET") {
      const convId = urlObj.searchParams.get("conversationId") || "";
      if (!(await canAccessConversation(currentUser.id, convId)).allowed) return sendJson(res, 403, { error: "Bu sohbete erişim yetkiniz yok." });
      return sendJson(res, 200, { conversationId: convId, messages: await store.getMessages(convId, 500) });
    }
    if (pathname === "/api/messages" && method === "POST") {
      const result = await processSendMessage(currentUser, await readJsonBody(req));
      return result.error ? sendJson(res, 400, { error: result.error }) : sendJson(res, 201, { message: result.message });
    }
    if (pathname.startsWith("/api/messages/") && method === "DELETE") {
      const ok = await processDeleteMessage(currentUser, decodeURIComponent(pathname.slice("/api/messages/".length)));
      return ok ? sendJson(res, 200, { ok: true }) : sendJson(res, 404, { error: "Mesaj silinemedi." });
    }

    return sendJson(res, 404, { error: "Uç nokta bulunamadı." });
  } catch (err) {
    console.error("HTTP Hatasi:", err);
    if (!res.headersSent) sendJson(res, 500, { error: "Sunucu hatası oluştu." });
  }
});

// ================= WEBSOCKET SERVER =================
const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

server.on("upgrade", async (req, socket, head) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (urlObj.pathname !== "/ws") { socket.write("HTTP/1.1 404 Not Found\r\n\r\n"); socket.destroy(); return; }
    const user = await authenticate(extractToken(req, urlObj));
    if (!user) { socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n"); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, user));
  } catch (_) { socket.destroy(); }
});

wss.on("connection", async (ws, user) => {
  const wasOnline = isUserOnline(user.id);
  const conn = { ws, userId: user.id };
  connections.add(conn);
  const now = Date.now();
  try { await store.updateUser(user.id, { lastSeen: now }); } catch (_) {}

  if (ws.readyState === WebSocket.OPEN) {
    const vis = await getVisibleUserIds(user);
    ws.send(JSON.stringify({ type: "connected", userId: user.id, onlineUserIds: getOnlineUserIds().filter((id) => vis.has(id)) }));
  }
  if (!wasOnline) {
    try { broadcastUsers(await getRelatedAudience(user.id), { type: "presence", userId: user.id, online: true, lastSeen: now }); } catch (_) {}
  }

  ws.on("message", async (raw) => {
    try {
      let payload;
      try { payload = JSON.parse(raw.toString("utf8")); } catch (_) { return; }
      const type = payload.type;

      if (type === "ping") { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "pong" })); return; }
      if (type === "send_message") {
        const res = await processSendMessage(user, payload);
        if (res.error && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "error", message: res.error }));
        return;
      }
      if (type === "mark_read") { await processMarkRead(user, String(payload.conversationId || "")); return; }
      if (type === "delete_message") { await processDeleteMessage(user, String(payload.messageId || "")); return; }
      if (type === "typing") {
        const convId = String(payload.conversationId || "");
        const access = await canAccessConversation(user.id, convId);
        if (!access.allowed) return;
        const targets = access.group ? access.group.memberIds.filter((id) => id !== user.id) : [access.otherUserId];
        broadcastUsers(targets, { type: "typing", conversationId: convId, userId: user.id, isTyping: !!payload.isTyping });
        return;
      }

      // 1-to-1 WebRTC signaling
      if (type === "call_invite" || type === "call_accept" || type === "call_reject" || type === "call_end" ||
          type === "webrtc_offer" || type === "webrtc_answer" || type === "webrtc_ice") {
        const targetUserId = String(payload.targetUserId || "").trim();
        const callId = String(payload.callId || "").trim();
        if (!targetUserId || targetUserId === user.id) return;
        const [freshMe, target] = await Promise.all([store.findUserById(user.id), store.findUserById(targetUserId)]);
        if (!target || target.banned) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "call_error", callId, message: "Kullanıcı bulunamadı." })); return; }
        if (freshMe && (freshMe.blockedUserIds || []).includes(targetUserId)) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "call_error", callId, message: "Bu kullanıcıyı engellediniz." })); return; }
        if ((target.blockedUserIds || []).includes(user.id)) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "call_error", callId, message: "Bu kullanıcıya arama yapılamıyor." })); return; }
        if (type === "call_invite" && !isUserOnline(targetUserId)) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "call_error", callId, message: "Kullanıcı şu an çevrimdışı." })); return; }
        broadcastUsers([targetUserId], Object.assign({}, payload, { fromUserId: user.id }));
        return;
      }

      // Group WebRTC signaling (mesh)
      if (type === "group_call_start" || type === "group_call_join") {
        const groupId = String(payload.groupId || "").trim();
        const callType = payload.callType === "video" ? "video" : "audio";
        const grp = await store.findGroupById(groupId);
        if (!grp || !(grp.memberIds || []).includes(user.id)) return;

        let room = groupCalls.get(groupId);
        let isNewRoom = false;
        if (!room) {
          isNewRoom = true;
          room = { groupId, callId: shortId("gc_", 10), callType, startedBy: user.id, startedAt: Date.now(), participantIds: new Set() };
          groupCalls.set(groupId, room);
        }
        const existingPeers = Array.from(room.participantIds).filter((id) => id !== user.id);
        room.participantIds.add(user.id);
        const allParticipants = Array.from(room.participantIds);

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: "group_call_joined", groupId, callId: room.callId, callType: room.callType,
            existingPeerIds: existingPeers, participantIds: allParticipants
          }));
        }
        if (existingPeers.length > 0) {
          broadcastUsers(existingPeers, {
            type: "group_call_peer_joined", groupId, callId: room.callId,
            userId: user.id, user: toPublicUser(user, false), participantIds: allParticipants
          });
        }
        const nonJoined = grp.memberIds.filter((id) => id !== user.id && !existingPeers.includes(id));
        if (nonJoined.length > 0) {
          broadcastUsers(nonJoined, {
            type: isNewRoom ? "group_call_ring" : "group_call_update",
            groupId, groupName: grp.name, callId: room.callId, callType: room.callType,
            fromUserId: user.id, participantIds: allParticipants
          });
        }
        return;
      }

      if (type === "group_call_leave") {
        await removeUserFromGroupCall(user.id, String(payload.groupId || "").trim());
        return;
      }

      if (type === "group_webrtc_offer" || type === "group_webrtc_answer" || type === "group_webrtc_ice") {
        const groupId = String(payload.groupId || "").trim();
        const targetUserId = String(payload.targetUserId || "").trim();
        if (!targetUserId || targetUserId === user.id) return;
        const grp = await store.findGroupById(groupId);
        if (!grp || !grp.memberIds.includes(user.id) || !grp.memberIds.includes(targetUserId)) return;
        broadcastUsers([targetUserId], Object.assign({}, payload, { fromUserId: user.id }));
      }
    } catch (err) {
      console.error("WS mesaj hatasi:", err);
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "error", message: "Sunucu hatası oluştu." }));
    }
  });

  ws.on("close", async () => {
    connections.delete(conn);
    if (!isUserOnline(user.id)) {
      const lastSeen = Date.now();
      try {
        for (const [gid, room] of Array.from(groupCalls.entries())) {
          if (room.participantIds.has(user.id)) await removeUserFromGroupCall(user.id, gid);
        }
        await store.updateUser(user.id, { lastSeen });
        broadcastUsers(await getRelatedAudience(user.id), { type: "presence", userId: user.id, online: false, lastSeen });
      } catch (_) {}
    }
  });
});

async function ensureDefaultAdmin() {
  const existing = await store.findUserByUsername(ADMIN_USERNAME);
  if (!existing) {
    const { hash, salt } = await hashPassword(ADMIN_PASSWORD);
    const now = Date.now();
    await store.createUser({
      id: shortId("u_admin_", 6),
      username: ADMIN_USERNAME,
      displayName: "Yönetici",
      passwordHash: hash,
      passwordSalt: salt,
      avatarColor: "#f59e0b",
      bio: "Sistem Yöneticisi",
      role: "admin",
      banned: false,
      blockedUserIds: [],
      contactIds: [],
      createdAt: now,
      lastSeen: now
    });
    console.log("Varsayilan Admin hesabi olusturuldu:", ADMIN_USERNAME);
  } else if (existing.role !== "admin" || existing.banned) {
    await store.updateUser(existing.id, { role: "admin", banned: false });
  }
}

async function start() {
  store = DATABASE_URL ? createPostgresStore(DATABASE_URL) : createJsonStore();
  await store.init();
  await ensureDefaultAdmin();
  server.listen(PORT, HOST, () => {
    console.log("==========================================");
    console.log("  Sohbet Uygulamasi Sunucusu Calisiyor!");
    console.log(`  Port: ${PORT} | Depolama: ${store.mode.toUpperCase()}`);
    console.log("==========================================");
  });
}

start().catch((err) => { console.error("Baslatma hatasi:", err); process.exit(1); });
