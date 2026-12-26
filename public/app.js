(function () {
  "use strict";

  const AVATAR_COLORS = [
    "#6366f1", "#ec4899", "#10b981", "#f59e0b",
    "#3b82f6", "#8b5cf6", "#14b8a6", "#ef4444"
  ];

  const EMOJIS = [
    "😀", "😂", "🥰", "😎", "🤔", "😢", "😡", "🥳",
    "👍", "👎", "👏", "🙌", "🔥", "❤️", "✨", "🎉",
    "💯", "🤝", "🙏", "💪", "👀", "☕", "🚀", "💻",
    "🎵", "📸", "🌟", "🌈", "⚡", "🍀", "🍕", "🏆",
    "😅", "😍", "🤗", "😴", "🤯", "🤩", "😇", "🫡"
  ];

  const isMultiTab = new URLSearchParams(window.location.search).get("multi") === "1";

  const state = {
    token: null,
    me: null,
    users: new Map(),           // userId -> user object
    onlineIds: new Set(),       // online userIds
    conversations: new Map(),   // convId -> { lastMessage, unreadCount }
    messages: new Map(),        // convId -> Message[]
    typing: new Map(),          // convId -> Set<userId>
    activeConvId: null,
    sidebarTab: "chats",        // "chats" | "people"
    sidebarQuery: "",
    msgSearchQuery: "",
    soundEnabled: localStorage.getItem("sohbet_sound") !== "off",
    theme: localStorage.getItem("sohbet_theme") || "dark",
    selectedRegColor: AVATAR_COLORS[0],
    selectedProfColor: AVATAR_COLORS[0],
    pendingImageData: "",
    ws: null,
    wsReconnectDelay: 1000,
    wsReconnectTimer: null,
    wsPingTimer: null,
    typingTimeout: null,
    isCurrentlyTyping: false
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const els = {
    authView: $("auth-view"),
    appView: $("app-view"),
    multiTabBadge: $("multi-tab-badge"),
    tabLogin: $("tab-login"),
    tabRegister: $("tab-register"),
    authError: $("auth-error"),
    loginForm: $("login-form"),
    loginUsername: $("login-username"),
    loginPassword: $("login-password"),
    loginRemember: $("login-remember"),
    registerForm: $("register-form"),
    regDisplayName: $("reg-displayname"),
    regUsername: $("reg-username"),
    regPassword: $("reg-password"),
    regColors: $("reg-colors"),

    meAvatar: $("me-avatar"),
    meName: $("me-name"),
    meHandle: $("me-handle"),
    btnOpenProfile: $("btn-open-profile"),
    btnSecondAccount: $("btn-second-account"),
    btnSound: $("btn-sound"),
    iconSoundOn: $("icon-sound-on"),
    iconSoundOff: $("icon-sound-off"),
    btnTheme: $("btn-theme"),
    iconSun: $("icon-sun"),
    iconMoon: $("icon-moon"),
    btnLogout: $("btn-logout"),
    connBanner: $("conn-banner"),
    sidebarSearch: $("sidebar-search-input"),
    stabChats: $("stab-chats"),
    stabPeople: $("stab-people"),
    badgeTotalUnread: $("badge-total-unread"),
    badgeOnlineCount: $("badge-online-count"),
    sidebarList: $("sidebar-list"),

    chatEmpty: $("chat-empty"),
    chatActive: $("chat-active"),
    btnStartGeneral: $("btn-start-general"),
    btnEmptyPeople: $("btn-empty-people"),
    btnMobileBack: $("btn-mobile-back"),
    chatAvatar: $("chat-avatar"),
    chatTitle: $("chat-title"),
    chatSubtitle: $("chat-subtitle"),
    btnMsgSearch: $("btn-msg-search"),
    msgSearchWrap: $("msg-search-wrap"),
    msgSearchInput: $("msg-search-input"),
    btnMsgSearchClose: $("btn-msg-search-close"),
    messagesContainer: $("messages-container"),
    messagesList: $("messages-list"),
    typingBar: $("typing-bar"),
    typingText: $("typing-text"),

    imagePreviewBar: $("image-preview-bar"),
    imagePreviewThumb: $("image-preview-thumb"),
    imagePreviewName: $("image-preview-name"),
    btnRemoveImage: $("btn-remove-image"),
    emojiPopover: $("emoji-popover"),
    composerForm: $("composer-form"),
    fileInput: $("file-input"),
    btnAttach: $("btn-attach"),
    btnEmoji: $("btn-emoji"),
    messageInput: $("message-input"),

    profileModal: $("profile-modal"),
    btnCloseProfile: $("btn-close-profile"),
    btnCancelProfile: $("btn-cancel-profile"),
    profileForm: $("profile-form"),
    profDisplayName: $("prof-displayname"),
    profBio: $("prof-bio"),
    profColors: $("prof-colors"),

    lightboxModal: $("lightbox-modal"),
    lightboxImg: $("lightbox-img"),
    btnCloseLightbox: $("btn-close-lightbox"),
    toastContainer: $("toast-container")
  };

  // ================= STORAGE HELPERS =================
  function loadStoredToken() {
    if (isMultiTab) {
      return sessionStorage.getItem("sohbet_token");
    }
    return sessionStorage.getItem("sohbet_token") || localStorage.getItem("sohbet_token");
  }

  function saveStoredToken(token, remember) {
    if (isMultiTab || !remember) {
      sessionStorage.setItem("sohbet_token", token);
    } else {
      localStorage.setItem("sohbet_token", token);
      sessionStorage.removeItem("sohbet_token");
    }
  }

  function clearStoredToken() {
    sessionStorage.removeItem("sohbet_token");
    if (!isMultiTab) {
      localStorage.removeItem("sohbet_token");
    }
  }

  // ================= UTILITIES =================
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatMessageText(text) {
    const safe = escapeHtml(text);
    return safe.replace(/(https?:\/\/[^\s<]+)/g, (url) => {
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });
  }

  function getInitials(name) {
    const clean = (name || "?").trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function makeDmId(u1, u2) {
    return u1 <= u2 ? `dm:${u1}:${u2}` : `dm:${u2}:${u1}`;
  }

  function getOtherUserId(convId) {
    if (!convId || !convId.startsWith("dm:") || !state.me) return null;
    const parts = convId.split(":");
    if (parts.length !== 3) return null;
    return parts[1] === state.me.id ? parts[2] : parts[1];
  }

  function formatTime(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    return d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  }

  function formatRelativeListTime(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    if (sameDay) return formatTime(ms);
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return "Dün";
    return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit" });
  }

  function formatDateHeader(ms) {
    const d = new Date(ms);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return "Bugün";
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return "Dün";
    return d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  }

  function formatLastSeen(ms) {
    if (!ms) return "Çevrimdışı";
    const diff = Date.now() - ms;
    if (diff < 60000) return "Az önce görüldü";
    const d = new Date(ms);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return `Son görülme: bugün ${formatTime(ms)}`;
    }
    return `Son görülme: ${d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" })} ${formatTime(ms)}`;
  }

  function showToast(message, type) {
    const div = document.createElement("div");
    div.className = "toast" + (type ? " " + type : "");
    div.textContent = message;
    els.toastContainer.appendChild(div);
    setTimeout(() => {
      div.style.opacity = "0";
      div.style.transition = "opacity 0.25s";
      setTimeout(() => div.remove(), 260);
    }, 3200);
  }

  function playNotificationSound() {
    if (!state.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09); // A5
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
    } catch (_) { }
  }

  // ================= API CLIENT =================
  async function api(path, options) {
    const opts = Object.assign({ method: "GET", headers: {} }, options || {});
    if (state.token) {
      opts.headers["Authorization"] = "Bearer " + state.token;
    }
    if (opts.body && typeof opts.body === "object") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, opts);
    let data = {};
    try {
      data = await res.json();
    } catch (_) { }
    if (!res.ok) {
      const err = new Error(data.error || "Bir hata oluştu.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // ================= THEME & SOUND =================
  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("sohbet_theme", theme);
    els.iconSun.classList.toggle("hidden", theme === "light");
    els.iconMoon.classList.toggle("hidden", theme === "dark");
  }

  function applySoundUI() {
    els.iconSoundOn.classList.toggle("hidden", !state.soundEnabled);
    els.iconSoundOff.classList.toggle("hidden", state.soundEnabled);
  }

  function renderColorSwatches(container, selectedColor, onSelect) {
    container.innerHTML = "";
    AVATAR_COLORS.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch" + (c.toLowerCase() === selectedColor.toLowerCase() ? " selected" : "");
      btn.style.background = c;
      btn.title = c;
      btn.addEventListener("click", () => {
        onSelect(c);
        renderColorSwatches(container, c, onSelect);
      });
      container.appendChild(btn);
    });
  }

  // ================= AUTH FLOW =================
  function showAuthError(msg) {
    if (!msg) {
      els.authError.classList.add("hidden");
      els.authError.textContent = "";
      return;
    }
    els.authError.textContent = msg;
    els.authError.classList.remove("hidden");
  }

  function switchAuthTab(mode) {
    showAuthError("");
    const isLogin = mode === "login";
    els.tabLogin.classList.toggle("active", isLogin);
    els.tabRegister.classList.toggle("active", !isLogin);
    els.loginForm.classList.toggle("hidden", !isLogin);
    els.registerForm.classList.toggle("hidden", isLogin);
  }

  function showAuthView() {
    disconnectWebSocket();
    state.me = null;
    state.activeConvId = null;
    els.appView.classList.add("hidden");
    els.authView.classList.remove("hidden");
    document.title = "Sohbet — Giriş";
  }

  async function enterApp() {
    els.authView.classList.add("hidden");
    els.appView.classList.remove("hidden");
    renderMeHeader();
    await loadInitialData();
    connectWebSocket();
  }

  async function loadInitialData() {
    const [usersRes, convsRes] = await Promise.all([
      api("/api/users"),
      api("/api/conversations")
    ]);

    state.users.clear();
    (usersRes.users || []).forEach((u) => state.users.set(u.id, u));
    state.onlineIds = new Set(usersRes.onlineUserIds || []);

    state.conversations.clear();
    (convsRes.conversations || []).forEach((c) => {
      state.conversations.set(c.conversationId, {
        lastMessage: c.lastMessage,
        unreadCount: c.unreadCount || 0
      });
    });

    renderSidebar();
    updateDocumentTitle();
  }

  // ================= WEBSOCKET =================
  function disconnectWebSocket() {
    if (state.wsReconnectTimer) {
      clearTimeout(state.wsReconnectTimer);
      state.wsReconnectTimer = null;
    }
    if (state.wsPingTimer) {
      clearInterval(state.wsPingTimer);
      state.wsPingTimer = null;
    }
    if (state.ws) {
      try { state.ws.close(); } catch (_) { }
      state.ws = null;
    }
  }

  function connectWebSocket() {
    if (!state.token) return;
    disconnectWebSocket();

    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${proto}//${location.host}/ws?token=${encodeURIComponent(state.token)}`;
    const ws = new WebSocket(url);
    state.ws = ws;

    ws.onopen = () => {
      state.wsReconnectDelay = 1000;
      els.connBanner.classList.add("hidden");
      state.wsPingTimer = setInterval(() => {
        wsSend({ type: "ping" });
      }, 25000);
      if (state.activeConvId) {
        wsSend({ type: "mark_read", conversationId: state.activeConvId });
      }
    };

    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        handleWsEvent(data);
      } catch (_) { }
    };

    ws.onclose = () => {
      if (state.wsPingTimer) {
        clearInterval(state.wsPingTimer);
        state.wsPingTimer = null;
      }
      if (state.me && state.token) {
        els.connBanner.classList.remove("hidden");
        state.wsReconnectTimer = setTimeout(() => {
          state.wsReconnectDelay = Math.min(state.wsReconnectDelay * 1.5, 10000);
          connectWebSocket();
        }, state.wsReconnectDelay);
      }
    };

    ws.onerror = () => {
      try { ws.close(); } catch (_) { }
    };
  }

  function wsSend(obj) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  function handleWsEvent(evt) {
    switch (evt.type) {
      case "connected": {
        state.onlineIds = new Set(evt.onlineUserIds || []);
        state.users.forEach((u) => { u.online = state.onlineIds.has(u.id); });
        renderSidebar();
        renderActiveChatHeader();
        break;
      }
      case "presence": {
        if (evt.online) state.onlineIds.add(evt.userId);
        else state.onlineIds.delete(evt.userId);
        const u = state.users.get(evt.userId);
        if (u) {
          u.online = !!evt.online;
          if (evt.lastSeen) u.lastSeen = evt.lastSeen;
        }
        renderSidebar();
        renderActiveChatHeader();
        break;
      }
      case "user_registered":
      case "user_updated": {
        if (evt.user) {
          state.users.set(evt.user.id, evt.user);
          if (state.me && evt.user.id === state.me.id) {
            state.me = evt.user;
            renderMeHeader();
          }
          renderSidebar();
          renderActiveChatHeader();
        }
        break;
      }
      case "new_message": {
        const msg = evt.message;
        if (!msg) return;
        const convId = msg.conversationId;

        // Append to loaded messages if we have this conv cached
        if (state.messages.has(convId)) {
          const list = state.messages.get(convId);
          if (!list.some((m) => m.id === msg.id)) {
            list.push(msg);
          }
        }

        // Clear sender's typing indicator
        const tSet = state.typing.get(convId);
        if (tSet) {
          tSet.delete(msg.senderId);
        }

        const isActive = state.activeConvId === convId;
        const isMine = state.me && msg.senderId === state.me.id;

        const existing = state.conversations.get(convId) || { lastMessage: null, unreadCount: 0 };
        existing.lastMessage = msg;
        if (!isMine && (!isActive || document.hidden)) {
          existing.unreadCount = (existing.unreadCount || 0) + 1;
        }
        state.conversations.set(convId, existing);

        if (!isMine) {
          playNotificationSound();
        }

        if (isActive) {
          renderMessages(true);
          renderTypingBar();
          if (!isMine && !document.hidden) {
            wsSend({ type: "mark_read", conversationId: convId });
          }
        }

        renderSidebar();
        updateDocumentTitle();
        break;
      }
      case "message_deleted": {
        const list = state.messages.get(evt.conversationId);
        if (list) {
          const target = list.find((m) => m.id === evt.messageId);
          if (target) {
            target.deleted = true;
            target.text = "";
            target.imageData = "";
          }
        }
        const summary = state.conversations.get(evt.conversationId);
        if (summary && summary.lastMessage && summary.lastMessage.id === evt.messageId) {
          summary.lastMessage.deleted = true;
          summary.lastMessage.text = "";
          summary.lastMessage.imageData = "";
        }
        if (state.activeConvId === evt.conversationId) {
          renderMessages(false);
        }
        renderSidebar();
        break;
      }
      case "messages_read": {
        const ids = new Set(evt.messageIds || []);
        const list = state.messages.get(evt.conversationId);
        if (list) {
          list.forEach((m) => {
            if (ids.has(m.id)) {
              if (!Array.isArray(m.readBy)) m.readBy = [];
              if (!m.readBy.includes(evt.readByUserId)) {
                m.readBy.push(evt.readByUserId);
              }
            }
          });
        }
        if (state.me && evt.readByUserId === state.me.id) {
          const summary = state.conversations.get(evt.conversationId);
          if (summary) summary.unreadCount = 0;
          renderSidebar();
          updateDocumentTitle();
        }
        if (state.activeConvId === evt.conversationId) {
          renderMessages(false);
        }
        break;
      }
      case "typing": {
        if (!evt.conversationId || !evt.userId) return;
        let set = state.typing.get(evt.conversationId);
        if (!set) {
          set = new Set();
          state.typing.set(evt.conversationId, set);
        }
        if (evt.isTyping) set.add(evt.userId);
        else set.delete(evt.userId);

        if (state.activeConvId === evt.conversationId) {
          renderTypingBar();
        }
        renderSidebar();
        break;
      }
      case "error": {
        if (evt.message) showToast(evt.message, "error");
        break;
      }
    }
  }

  // ================= RENDERING =================
  function renderMeHeader() {
    if (!state.me) return;
    els.meAvatar.style.background = state.me.avatarColor || "#6366f1";
    els.meAvatar.innerHTML = `${escapeHtml(getInitials(state.me.displayName))}<span class="status-dot online"></span>`;
    els.meName.textContent = state.me.displayName;
    els.meHandle.textContent = "@" + state.me.username;
  }

  function updateDocumentTitle() {
    let total = 0;
    state.conversations.forEach((c) => { total += (c.unreadCount || 0); });
    if (total > 0) {
      els.badgeTotalUnread.textContent = total > 99 ? "99+" : String(total);
      els.badgeTotalUnread.classList.remove("hidden");
      document.title = `(${total}) Sohbet`;
    } else {
      els.badgeTotalUnread.classList.add("hidden");
      document.title = state.me ? `Sohbet — ${state.me.displayName}` : "Sohbet";
    }
  }

  function getMessagePreviewText(msg) {
    if (!msg) return "Henüz mesaj yok";
    if (msg.deleted) return "🚫 Mesaj silindi";
    const prefix = state.me && msg.senderId === state.me.id ? "Sen: " : "";
    if (msg.imageData && !msg.text) return prefix + "📷 Görsel";
    if (msg.imageData && msg.text) return prefix + "📷 " + msg.text;
    return prefix + msg.text;
  }

  function renderSidebar() {
    const query = state.sidebarQuery.trim().toLowerCase();
    const otherUsers = Array.from(state.users.values()).filter((u) => !state.me || u.id !== state.me.id);
    const onlineOthersCount = otherUsers.filter((u) => state.onlineIds.has(u.id)).length;
    els.badgeOnlineCount.textContent = String(onlineOthersCount);

    els.sidebarList.innerHTML = "";

    if (state.sidebarTab === "people") {
      const filtered = otherUsers
        .filter((u) => !query || u.displayName.toLowerCase().includes(query) || u.username.toLowerCase().includes(query))
        .sort((a, b) => {
          const ao = state.onlineIds.has(a.id) ? 1 : 0;
          const bo = state.onlineIds.has(b.id) ? 1 : 0;
          if (ao !== bo) return bo - ao;
          return a.displayName.localeCompare(b.displayName, "tr");
        });

      if (filtered.length === 0) {
        els.sidebarList.innerHTML = `<div class="list-empty">${
          query
            ? "Aramanızla eşleşen kişi bulunamadı."
            : "Henüz başka kayıtlı kullanıcı yok. Sağ üstteki kişi+ simgesiyle yeni sekmede ikinci bir hesap açıp DM deneyebilirsiniz!"
        }</div>`;
        return;
      }

      filtered.forEach((u) => {
        const convId = makeDmId(state.me.id, u.id);
        const online = state.onlineIds.has(u.id);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "conv-item" + (state.activeConvId === convId ? " active" : "");
        btn.innerHTML = `
          <div class="avatar" style="background:${escapeHtml(u.avatarColor || "#6366f1")}">
            ${escapeHtml(getInitials(u.displayName))}
            <span class="status-dot ${online ? "online" : ""}"></span>
          </div>
          <div class="conv-body">
            <div class="conv-top">
              <span class="conv-name">${escapeHtml(u.displayName)}</span>
              <span class="conv-time">${online ? "Çevrimiçi" : "@" + escapeHtml(u.username)}</span>
            </div>
            <div class="conv-bottom">
              <span class="conv-preview">${escapeHtml(u.bio || ("@" + u.username))}</span>
            </div>
          </div>
        `;
        btn.addEventListener("click", () => openConversation(convId));
        els.sidebarList.appendChild(btn);
      });
      return;
    }

    // "chats" tab
    // 1) Pinned General Channel
    const genSummary = state.conversations.get("general") || { lastMessage: null, unreadCount: 0 };
    const genTyping = state.typing.get("general");
    const genMatches = !query || "genel sohbet".includes(query);

    if (genMatches) {
      const label = document.createElement("div");
      label.className = "list-section-label";
      label.textContent = "Kanallar";
      els.sidebarList.appendChild(label);

      const genBtn = document.createElement("button");
      genBtn.type = "button";
      genBtn.className = "conv-item" + (state.activeConvId === "general" ? " active" : "");
      const isTypingGen = genTyping && genTyping.size > 0;
      genBtn.innerHTML = `
        <div class="avatar" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)">#</div>
        <div class="conv-body">
          <div class="conv-top">
            <span class="conv-name">Genel Sohbet</span>
            <span class="conv-time">${genSummary.lastMessage ? formatRelativeListTime(genSummary.lastMessage.createdAt) : ""}</span>
          </div>
          <div class="conv-bottom">
            <span class="conv-preview ${isTypingGen ? "typing" : ""}">
              ${isTypingGen ? "Birisi yazıyor..." : escapeHtml(getMessagePreviewText(genSummary.lastMessage))}
            </span>
            ${genSummary.unreadCount > 0 ? `<span class="pill-badge">${genSummary.unreadCount}</span>` : ""}
          </div>
        </div>
      `;
      genBtn.addEventListener("click", () => openConversation("general"));
      els.sidebarList.appendChild(genBtn);
    }

    // 2) Direct Messages (include all other users that either have a DM history OR show all registered users under DM for easy discovery!)
    const dmLabel = document.createElement("div");
    dmLabel.className = "list-section-label";
    dmLabel.textContent = "Özel Mesajlar (DM)";
    els.sidebarList.appendChild(dmLabel);

    const dmEntries = otherUsers
      .map((u) => {
        const convId = makeDmId(state.me.id, u.id);
        const summary = state.conversations.get(convId) || { lastMessage: null, unreadCount: 0 };
        return { user: u, convId, summary };
      })
      .filter((entry) => {
        if (!query) return true;
        return entry.user.displayName.toLowerCase().includes(query) ||
               entry.user.username.toLowerCase().includes(query);
      })
      .sort((a, b) => {
        const at = a.summary.lastMessage ? a.summary.lastMessage.createdAt : 0;
        const bt = b.summary.lastMessage ? b.summary.lastMessage.createdAt : 0;
        if (at !== bt) return bt - at;
        const ao = state.onlineIds.has(a.user.id) ? 1 : 0;
        const bo = state.onlineIds.has(b.user.id) ? 1 : 0;
        if (ao !== bo) return bo - ao;
        return a.user.displayName.localeCompare(b.user.displayName, "tr");
      });

    if (dmEntries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "list-empty";
      empty.textContent = query
        ? "Eşleşen kişi bulunamadı."
        : "Henüz başka kullanıcı yok. Üstteki kişi+ butonuna tıklayıp yeni sekmede ikinci bir hesap açarak özel mesajlaşmayı test edebilirsin.";
      els.sidebarList.appendChild(empty);
      return;
    }

    dmEntries.forEach(({ user: u, convId, summary }) => {
      const online = state.onlineIds.has(u.id);
      const tSet = state.typing.get(convId);
      const isTyping = tSet && tSet.has(u.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "conv-item" + (state.activeConvId === convId ? " active" : "");
      btn.innerHTML = `
        <div class="avatar" style="background:${escapeHtml(u.avatarColor || "#6366f1")}">
          ${escapeHtml(getInitials(u.displayName))}
          <span class="status-dot ${online ? "online" : ""}"></span>
        </div>
        <div class="conv-body">
          <div class="conv-top">
            <span class="conv-name">${escapeHtml(u.displayName)}</span>
            <span class="conv-time">${summary.lastMessage ? formatRelativeListTime(summary.lastMessage.createdAt) : ""}</span>
          </div>
          <div class="conv-bottom">
            <span class="conv-preview ${isTyping ? "typing" : ""}">
              ${isTyping ? "Yazıyor..." : escapeHtml(summary.lastMessage ? getMessagePreviewText(summary.lastMessage) : "@" + u.username + " ile sohbet başlat")}
            </span>
            ${summary.unreadCount > 0 ? `<span class="pill-badge">${summary.unreadCount}</span>` : ""}
          </div>
        </div>
      `;
      btn.addEventListener("click", () => openConversation(convId));
      els.sidebarList.appendChild(btn);
    });
  }

  async function openConversation(convId) {
    if (state.isCurrentlyTyping && state.activeConvId && state.activeConvId !== convId) {
      sendTyping(false);
    }

    state.activeConvId = convId;
    state.msgSearchQuery = "";
    els.msgSearchInput.value = "";
    els.msgSearchWrap.classList.add("hidden");

    els.chatEmpty.classList.add("hidden");
    els.chatActive.classList.remove("hidden");
    els.appView.classList.add("mobile-chat-open");

    renderActiveChatHeader();
    renderSidebar();
    renderTypingBar();

    // Load messages from server if not yet cached (or refresh)
    try {
      const res = await api(`/api/messages?conversationId=${encodeURIComponent(convId)}`);
      state.messages.set(convId, res.messages || []);
    } catch (err) {
      showToast(err.message, "error");
    }

    if (state.activeConvId === convId) {
      renderMessages(true);
      const summary = state.conversations.get(convId);
      if (summary) summary.unreadCount = 0;
      wsSend({ type: "mark_read", conversationId: convId });
      renderSidebar();
      updateDocumentTitle();
      els.messageInput.focus();
    }
  }

  function renderActiveChatHeader() {
    const convId = state.activeConvId;
    if (!convId) return;

    if (convId === "general") {
      els.chatAvatar.style.background = "linear-gradient(135deg,#6366f1,#8b5cf6)";
      els.chatAvatar.innerHTML = "#";
      els.chatTitle.textContent = "Genel Sohbet";
      const totalUsers = state.users.size;
      const onlineCount = state.onlineIds.size;
      els.chatSubtitle.textContent = `${totalUsers} üye • ${onlineCount} çevrimiçi`;
      els.chatSubtitle.classList.remove("online");
      return;
    }

    const otherId = getOtherUserId(convId);
    const other = state.users.get(otherId);
    if (!other) return;

    const online = state.onlineIds.has(other.id);
    els.chatAvatar.style.background = other.avatarColor || "#6366f1";
    els.chatAvatar.innerHTML = `${escapeHtml(getInitials(other.displayName))}<span class="status-dot ${online ? "online" : ""}"></span>`;
    els.chatTitle.textContent = other.displayName;
    els.chatSubtitle.textContent = online
      ? "Çevrimiçi" + (other.bio ? " • " + other.bio : "")
      : formatLastSeen(other.lastSeen);
    els.chatSubtitle.classList.toggle("online", online);
  }

  function renderTypingBar() {
    const convId = state.activeConvId;
    if (!convId) {
      els.typingBar.classList.add("hidden");
      return;
    }
    const set = state.typing.get(convId);
    if (!set || set.size === 0) {
      els.typingBar.classList.add("hidden");
      return;
    }
    const names = Array.from(set)
      .filter((id) => !state.me || id !== state.me.id)
      .map((id) => {
        const u = state.users.get(id);
        return u ? u.displayName : "Birisi";
      });
    if (names.length === 0) {
      els.typingBar.classList.add("hidden");
      return;
    }
    els.typingText.textContent = names.length === 1
      ? `${names[0]} yazıyor...`
      : `${names.slice(0, 2).join(", ")} yazıyor...`;
    els.typingBar.classList.remove("hidden");
  }

  function renderMessages(scrollToBottom) {
    const convId = state.activeConvId;
    if (!convId) return;

    const allMsgs = state.messages.get(convId) || [];
    const filter = state.msgSearchQuery.trim().toLowerCase();
    const msgs = filter
      ? allMsgs.filter((m) => !m.deleted && (m.text || "").toLowerCase().includes(filter))
      : allMsgs;

    els.messagesList.innerHTML = "";

    if (msgs.length === 0) {
      const empty = document.createElement("div");
      empty.className = "list-empty";
      empty.textContent = filter
        ? "Bu aramayla eşleşen mesaj bulunamadı."
        : "Henüz mesaj yok. İlk mesajı göndererek sohbeti başlat!";
      els.messagesList.appendChild(empty);
      return;
    }

    let lastDateStr = "";
    const otherId = getOtherUserId(convId);
    const isGeneral = convId === "general";

    msgs.forEach((m) => {
      const dateStr = formatDateHeader(m.createdAt);
      if (dateStr !== lastDateStr) {
        lastDateStr = dateStr;
        const divider = document.createElement("div");
        divider.className = "date-divider";
        divider.innerHTML = `<span>${escapeHtml(dateStr)}</span>`;
        els.messagesList.appendChild(divider);
      }

      const isMine = state.me && m.senderId === state.me.id;
      const sender = state.users.get(m.senderId);

      const row = document.createElement("div");
      row.className = "msg-row " + (isMine ? "me" : "other");

      if (!isMine && isGeneral) {
        const av = document.createElement("div");
        av.className = "avatar small";
        av.style.background = sender ? (sender.avatarColor || "#6366f1") : "#64748b";
        av.textContent = getInitials(sender ? sender.displayName : "?");
        row.appendChild(av);
      }

      const wrap = document.createElement("div");
      wrap.className = "msg-bubble-wrap";

      if (!isMine && isGeneral && sender) {
        const sName = document.createElement("div");
        sName.className = "msg-sender-name";
        sName.style.color = sender.avatarColor || "#818cf8";
        sName.textContent = sender.displayName;
        wrap.appendChild(sName);
      }

      const bubble = document.createElement("div");
      bubble.className = "msg-bubble" + (m.deleted ? " deleted" : "");

      if (m.deleted) {
        bubble.textContent = "🚫 Bu mesaj silindi";
      } else {
        if (m.imageData && /^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(m.imageData)) {
          const img = document.createElement("img");
          img.src = m.imageData;
          img.alt = "Paylaşılan görsel";
          img.className = "msg-image" + (!m.text ? " only-img" : "");
          img.addEventListener("click", () => openLightbox(m.imageData));
          bubble.appendChild(img);
        }
        if (m.text) {
          const textSpan = document.createElement("span");
          textSpan.innerHTML = formatMessageText(m.text);
          bubble.appendChild(textSpan);
        }
      }

      // Meta (time + read receipt)
      const meta = document.createElement("span");
      meta.className = "msg-meta";
      let tickHtml = "";
      if (isMine && !m.deleted) {
        const readBy = Array.isArray(m.readBy) ? m.readBy : [];
        const isRead = isGeneral
          ? readBy.some((id) => id !== state.me.id)
          : (otherId && readBy.includes(otherId));
        tickHtml = `<span class="msg-tick ${isRead ? "read" : ""}" title="${isRead ? "Okundu" : "Gönderildi"}">${isRead ? "✓✓" : "✓"}</span>`;
      }
      meta.innerHTML = `${escapeHtml(formatTime(m.createdAt))}${tickHtml}`;
      bubble.appendChild(meta);

      wrap.appendChild(bubble);
      row.appendChild(wrap);

      if (isMine && !m.deleted) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "msg-delete-btn";
        delBtn.title = "Mesajı sil";
        delBtn.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
            <path d="M10 11v6"></path>
            <path d="M14 11v6"></path>
          </svg>
        `;
        delBtn.addEventListener("click", () => deleteMessage(m.id));
        row.appendChild(delBtn);
      }

      els.messagesList.appendChild(row);
    });

    if (scrollToBottom) {
      els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
    }
  }

  // ================= ACTIONS =================
  function sendTyping(isTyping) {
    if (!state.activeConvId) return;
    if (state.isCurrentlyTyping === isTyping) return;
    state.isCurrentlyTyping = isTyping;
    wsSend({
      type: "typing",
      conversationId: state.activeConvId,
      isTyping: isTyping
    });
  }

  async function sendMessage() {
    if (!state.activeConvId) return;
    const text = els.messageInput.value.trim();
    const imageData = state.pendingImageData;
    if (!text && !imageData) return;

    const payload = {
      type: "send_message",
      conversationId: state.activeConvId,
      recipientId: getOtherUserId(state.activeConvId) || "",
      text: text,
      imageData: imageData
    };

    els.messageInput.value = "";
    autoResizeTextarea();
    clearPendingImage();
    sendTyping(false);

    if (!wsSend(payload)) {
      // Fallback to HTTP POST if WS temporarily disconnected
      try {
        await api("/api/messages", { method: "POST", body: payload });
      } catch (err) {
        showToast(err.message, "error");
      }
    }
  }

  async function deleteMessage(messageId) {
    if (!wsSend({ type: "delete_message", messageId })) {
      try {
        await api(`/api/messages/${encodeURIComponent(messageId)}`, { method: "DELETE" });
      } catch (err) {
        showToast(err.message, "error");
      }
    }
  }

  function handleImageFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|gif|webp)$/.test(file.type)) {
      showToast("Yalnızca PNG, JPG, GIF veya WEBP görselleri desteklenir.", "error");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast("Görsel en fazla 2 MB olabilir.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.pendingImageData = reader.result;
      els.imagePreviewThumb.src = reader.result;
      els.imagePreviewName.textContent = file.name || "Yapıştırılan görsel";
      els.imagePreviewBar.classList.remove("hidden");
      els.messageInput.focus();
    };
    reader.readAsDataURL(file);
  }

  function clearPendingImage() {
    state.pendingImageData = "";
    els.fileInput.value = "";
    els.imagePreviewBar.classList.add("hidden");
  }

  function autoResizeTextarea() {
    els.messageInput.style.height = "auto";
    els.messageInput.style.height = Math.min(els.messageInput.scrollHeight, 130) + "px";
  }

  function openLightbox(src) {
    els.lightboxImg.src = src;
    els.lightboxModal.classList.remove("hidden");
  }

  function closeLightbox() {
    els.lightboxModal.classList.add("hidden");
    els.lightboxImg.src = "";
  }

  // ================= EVENT LISTENERS =================
  function bindEvents() {
    els.tabLogin.addEventListener("click", () => switchAuthTab("login"));
    els.tabRegister.addEventListener("click", () => switchAuthTab("register"));

    els.loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      showAuthError("");
      const btn = $("login-submit");
      btn.disabled = true;
      try {
        const res = await api("/api/auth/login", {
          method: "POST",
          body: {
            username: els.loginUsername.value.trim(),
            password: els.loginPassword.value
          }
        });
        state.token = res.token;
        state.me = res.user;
        saveStoredToken(res.token, els.loginRemember.checked);
        els.loginPassword.value = "";
        await enterApp();
      } catch (err) {
        showAuthError(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    els.registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      showAuthError("");
      const btn = $("reg-submit");
      btn.disabled = true;
      try {
        const res = await api("/api/auth/register", {
          method: "POST",
          body: {
            displayName: els.regDisplayName.value.trim(),
            username: els.regUsername.value.trim(),
            password: els.regPassword.value,
            avatarColor: state.selectedRegColor
          }
        });
        state.token = res.token;
        state.me = res.user;
        saveStoredToken(res.token, true);
        els.regPassword.value = "";
        showToast("Hesabınız oluşturuldu! Hoş geldiniz.", "success");
        await enterApp();
      } catch (err) {
        showAuthError(err.message);
      } finally {
        btn.disabled = false;
      }
    });

    els.btnLogout.addEventListener("click", async () => {
      try { await api("/api/auth/logout", { method: "POST" }); } catch (_) { }
      clearStoredToken();
      state.token = null;
      showAuthView();
      showToast("Çıkış yapıldı.");
    });

    els.btnTheme.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    els.btnSound.addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      localStorage.setItem("sohbet_sound", state.soundEnabled ? "on" : "off");
      applySoundUI();
      showToast(state.soundEnabled ? "Bildirim sesi açıldı." : "Bildirim sesi kapatıldı.");
    });

    els.btnSecondAccount.addEventListener("click", () => {
      window.open("/?multi=1", "_blank");
    });

    els.sidebarSearch.addEventListener("input", () => {
      state.sidebarQuery = els.sidebarSearch.value;
      renderSidebar();
    });

    els.stabChats.addEventListener("click", () => {
      state.sidebarTab = "chats";
      els.stabChats.classList.add("active");
      els.stabPeople.classList.remove("active");
      renderSidebar();
    });

    els.stabPeople.addEventListener("click", () => {
      state.sidebarTab = "people";
      els.stabPeople.classList.add("active");
      els.stabChats.classList.remove("active");
      renderSidebar();
    });

    els.btnStartGeneral.addEventListener("click", () => openConversation("general"));
    els.btnEmptyPeople.addEventListener("click", () => {
      els.stabPeople.click();
    });

    els.btnMobileBack.addEventListener("click", () => {
      els.appView.classList.remove("mobile-chat-open");
    });

    // In-chat search
    els.btnMsgSearch.addEventListener("click", () => {
      els.msgSearchWrap.classList.toggle("hidden");
      if (!els.msgSearchWrap.classList.contains("hidden")) {
        els.msgSearchInput.focus();
      } else {
        state.msgSearchQuery = "";
        els.msgSearchInput.value = "";
        renderMessages(false);
      }
    });
    els.btnMsgSearchClose.addEventListener("click", () => {
      els.msgSearchWrap.classList.add("hidden");
      state.msgSearchQuery = "";
      els.msgSearchInput.value = "";
      renderMessages(false);
    });
    els.msgSearchInput.addEventListener("input", () => {
      state.msgSearchQuery = els.msgSearchInput.value;
      renderMessages(false);
    });

    // Composer
    els.composerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      sendMessage();
    });

    els.messageInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    els.messageInput.addEventListener("input", () => {
      autoResizeTextarea();
      if (els.messageInput.value.trim().length > 0) {
        sendTyping(true);
        clearTimeout(state.typingTimeout);
        state.typingTimeout = setTimeout(() => sendTyping(false), 2200);
      } else {
        sendTyping(false);
      }
    });

    els.messageInput.addEventListener("paste", (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.startsWith("image/")) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            handleImageFile(file);
            break;
          }
        }
      }
    });

    els.btnAttach.addEventListener("click", () => els.fileInput.click());
    els.fileInput.addEventListener("change", () => {
      if (els.fileInput.files && els.fileInput.files[0]) {
        handleImageFile(els.fileInput.files[0]);
      }
    });
    els.btnRemoveImage.addEventListener("click", clearPendingImage);

    // Emoji picker
    EMOJIS.forEach((em) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "emoji-btn";
      b.textContent = em;
      b.addEventListener("click", () => {
        const start = els.messageInput.selectionStart || els.messageInput.value.length;
        const end = els.messageInput.selectionEnd || els.messageInput.value.length;
        const val = els.messageInput.value;
        els.messageInput.value = val.slice(0, start) + em + val.slice(end);
        els.messageInput.selectionStart = els.messageInput.selectionEnd = start + em.length;
        els.messageInput.focus();
        autoResizeTextarea();
      });
      els.emojiPopover.appendChild(b);
    });

    els.btnEmoji.addEventListener("click", (e) => {
      e.stopPropagation();
      els.emojiPopover.classList.toggle("hidden");
    });
    document.addEventListener("click", (e) => {
      if (!els.emojiPopover.contains(e.target) && e.target !== els.btnEmoji) {
        els.emojiPopover.classList.add("hidden");
      }
    });

    // Profile modal
    els.btnOpenProfile.addEventListener("click", () => {
      if (!state.me) return;
      els.profDisplayName.value = state.me.displayName || "";
      els.profBio.value = state.me.bio || "";
      state.selectedProfColor = state.me.avatarColor || AVATAR_COLORS[0];
      renderColorSwatches(els.profColors, state.selectedProfColor, (c) => { state.selectedProfColor = c; });
      els.profileModal.classList.remove("hidden");
    });

    const closeProfile = () => els.profileModal.classList.add("hidden");
    els.btnCloseProfile.addEventListener("click", closeProfile);
    els.btnCancelProfile.addEventListener("click", closeProfile);
    els.profileModal.addEventListener("click", (e) => {
      if (e.target === els.profileModal) closeProfile();
    });

    els.profileForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/me", {
          method: "PUT",
          body: {
            displayName: els.profDisplayName.value.trim(),
            bio: els.profBio.value.trim(),
            avatarColor: state.selectedProfColor
          }
        });
        state.me = res.user;
        state.users.set(res.user.id, res.user);
        renderMeHeader();
        closeProfile();
        showToast("Profil güncellendi.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    // Lightbox
    els.btnCloseLightbox.addEventListener("click", closeLightbox);
    els.lightboxModal.addEventListener("click", (e) => {
      if (e.target === els.lightboxModal) closeLightbox();
    });

    // Mark active chat read when tab regains focus
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && state.activeConvId) {
        const summary = state.conversations.get(state.activeConvId);
        if (summary && summary.unreadCount > 0) {
          summary.unreadCount = 0;
          wsSend({ type: "mark_read", conversationId: state.activeConvId });
          renderSidebar();
          updateDocumentTitle();
        }
      }
    });
  }

  // ================= BOOTSTRAP =================
  async function init() {
    applyTheme(state.theme);
    applySoundUI();
    renderColorSwatches(els.regColors, state.selectedRegColor, (c) => { state.selectedRegColor = c; });

    if (isMultiTab) {
      els.multiTabBadge.classList.remove("hidden");
      els.loginRemember.checked = false;
    }

    bindEvents();

    const stored = loadStoredToken();
    if (stored) {
      state.token = stored;
      try {
        const res = await api("/api/me");
        state.me = res.user;
        await enterApp();
        return;
      } catch (_) {
        clearStoredToken();
        state.token = null;
      }
    }
    showAuthView();
  }

  init();
})();
