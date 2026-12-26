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
    users: new Map(),
    onlineIds: new Set(),
    conversations: new Map(),
    messages: new Map(),
    typing: new Map(),
    activeView: "chat",         // "chat" | "account" | "admin"
    activeConvId: null,
    infoPanelOpen: window.innerWidth >= 1120,
    sidebarTab: "chats",
    sidebarQuery: "",
    msgSearchQuery: "",
    accountTab: "profile",
    adminFilter: "all",
    adminSearch: "",
    adminUsers: [],
    soundEnabled: localStorage.getItem("sohbet_sound") !== "off",
    theme: localStorage.getItem("sohbet_theme") || "dark",
    selectedRegColor: AVATAR_COLORS[0],
    selectedAccColor: AVATAR_COLORS[0],
    selectedAdmColor: AVATAR_COLORS[2],
    pendingImageData: "",
    ws: null,
    wsReconnectDelay: 1000,
    wsReconnectTimer: null,
    wsPingTimer: null,
    typingTimeout: null,
    isCurrentlyTyping: false
  };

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
    meRoleBadge: $("me-role-badge"),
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
    navChat: $("nav-chat"),
    navAccount: $("nav-account"),
    navAdmin: $("nav-admin"),
    connBanner: $("conn-banner"),
    sidebarSearch: $("sidebar-search-input"),
    stabChats: $("stab-chats"),
    stabPeople: $("stab-people"),
    badgeTotalUnread: $("badge-total-unread"),
    badgeOnlineCount: $("badge-online-count"),
    sidebarList: $("sidebar-list"),

    chatEmpty: $("chat-empty"),
    chatStage: $("chat-stage"),
    chatActive: $("chat-active"),
    btnStartGeneral: $("btn-start-general"),
    btnEmptyAccount: $("btn-empty-account"),
    btnEmptyPeople: $("btn-empty-people"),
    btnMobileBack: $("btn-mobile-back"),
    chatAvatar: $("chat-avatar"),
    chatTitle: $("chat-title"),
    chatSubtitle: $("chat-subtitle"),
    btnMsgSearch: $("btn-msg-search"),
    msgSearchWrap: $("msg-search-wrap"),
    msgSearchInput: $("msg-search-input"),
    btnMsgSearchClose: $("btn-msg-search-close"),
    btnToggleInfo: $("btn-toggle-info"),
    infoPanel: $("info-panel"),
    infoPanelTitle: $("info-panel-title"),
    infoPanelBody: $("info-panel-body"),
    btnCloseInfo: $("btn-close-info"),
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

    // Account Panel
    accountPanel: $("account-panel"),
    btnAccountMobileBack: $("btn-account-mobile-back"),
    btnAccountBackChat: $("btn-account-back-chat"),
    accStatSent: $("acc-stat-sent"),
    accStatRecv: $("acc-stat-recv"),
    accStatDms: $("acc-stat-dms"),
    accStatSessions: $("acc-stat-sessions"),
    accPreviewAvatar: $("acc-preview-avatar"),
    accPreviewName: $("acc-preview-name"),
    accPreviewMeta: $("acc-preview-meta"),
    accountProfileForm: $("account-profile-form"),
    accDisplayName: $("acc-displayname"),
    accBio: $("acc-bio"),
    accColors: $("acc-colors"),
    accBtnTheme: $("acc-btn-theme"),
    accBtnSound: $("acc-btn-sound"),
    accBtnSecond: $("acc-btn-second"),
    accJoinedText: $("acc-joined-text"),
    accRolePill: $("acc-role-pill"),
    accountPasswordForm: $("account-password-form"),
    pwdCurrent: $("pwd-current"),
    pwdNew: $("pwd-new"),
    pwdConfirm: $("pwd-confirm"),
    btnRevokeOtherSessions: $("btn-revoke-other-sessions"),
    sessionsList: $("sessions-list"),
    blockedList: $("blocked-list"),

    // Admin Panel
    adminPanel: $("admin-panel"),
    btnAdminMobileBack: $("btn-admin-mobile-back"),
    btnAdminAddUser: $("btn-admin-add-user"),
    btnAdminRefresh: $("btn-admin-refresh"),
    btnAdminBackChat: $("btn-admin-back-chat"),
    admStatUsers: $("adm-stat-users"),
    admStatOnline: $("adm-stat-online"),
    admStatBanned: $("adm-stat-banned"),
    admStatMessages: $("adm-stat-messages"),
    admStatMsgSub: $("adm-stat-msg-sub"),
    adminSearchInput: $("admin-search-input"),
    adminUsersTbody: $("admin-users-tbody"),

    // Admin Add User Modal
    adminAddModal: $("admin-add-modal"),
    btnCloseAdminAdd: $("btn-close-admin-add"),
    btnCancelAdminAdd: $("btn-cancel-admin-add"),
    adminAddForm: $("admin-add-form"),
    admNewDisplayName: $("adm-new-displayname"),
    admNewUsername: $("adm-new-username"),
    admNewPassword: $("adm-new-password"),
    admNewRole: $("adm-new-role"),
    admNewColors: $("adm-new-colors"),

    lightboxModal: $("lightbox-modal"),
    lightboxImg: $("lightbox-img"),
    btnCloseLightbox: $("btn-close-lightbox"),
    toastContainer: $("toast-container")
  };

  // ================= STORAGE HELPERS =================
  function loadStoredToken() {
    if (isMultiTab) return sessionStorage.getItem("sohbet_token");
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
    if (!isMultiTab) localStorage.removeItem("sohbet_token");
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
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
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
    return new Date(ms).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  }

  function formatDateTime(ms) {
    if (!ms) return "—";
    return new Date(ms).toLocaleString("tr-TR", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
  }

  function formatDateShort(ms) {
    if (!ms) return "—";
    return new Date(ms).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
  }

  function formatRelativeListTime(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return formatTime(ms);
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
    if (Date.now() - ms < 60000) return "Az önce görüldü";
    const d = new Date(ms);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return `Son görülme: bugün ${formatTime(ms)}`;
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
    }, 3400);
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
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
    } catch (_) { }
  }

  function isBlocked(userId) {
    return !!(state.me && Array.isArray(state.me.blockedUserIds) && state.me.blockedUserIds.includes(userId));
  }

  // ================= API CLIENT =================
  async function api(path, options) {
    const opts = Object.assign({ method: "GET", headers: {} }, options || {});
    if (state.token) opts.headers["Authorization"] = "Bearer " + state.token;
    if (opts.body && typeof opts.body === "object") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, opts);
    let data = {};
    try { data = await res.json(); } catch (_) { }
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
    if (els.accBtnTheme) {
      els.accBtnTheme.textContent = theme === "dark" ? "Açık Temaya Geç" : "Koyu Temaya Geç";
    }
  }

  function applySoundUI() {
    els.iconSoundOn.classList.toggle("hidden", !state.soundEnabled);
    els.iconSoundOff.classList.toggle("hidden", state.soundEnabled);
    if (els.accBtnSound) {
      els.accBtnSound.textContent = state.soundEnabled ? "Açık (Kapat)" : "Kapalı (Aç)";
    }
  }

  function renderColorSwatches(container, selectedColor, onSelect) {
    container.innerHTML = "";
    AVATAR_COLORS.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch" + (c.toLowerCase() === (selectedColor || "").toLowerCase() ? " selected" : "");
      btn.style.background = c;
      btn.title = c;
      btn.addEventListener("click", () => {
        onSelect(c);
        renderColorSwatches(container, c, onSelect);
      });
      container.appendChild(btn);
    });
  }

  // ================= VIEW SWITCHING (CHAT / ACCOUNT / ADMIN) =================
  function switchMainView(view) {
    if (view === "admin" && (!state.me || state.me.role !== "admin")) {
      showToast("Yönetim paneli yalnızca yöneticilere açıktır.", "error");
      return;
    }
    state.activeView = view;

    els.navChat.classList.toggle("active", view === "chat");
    els.navAccount.classList.toggle("active", view === "account");
    els.navAdmin.classList.toggle("active", view === "admin");

    els.chatEmpty.classList.add("hidden");
    els.chatStage.classList.add("hidden");
    els.accountPanel.classList.add("hidden");
    els.adminPanel.classList.add("hidden");

    if (view === "chat") {
      if (state.activeConvId) {
        els.chatStage.classList.remove("hidden");
        els.appView.classList.add("mobile-main-open");
      } else {
        els.chatEmpty.classList.remove("hidden");
        els.appView.classList.remove("mobile-main-open");
      }
    } else if (view === "account") {
      els.accountPanel.classList.remove("hidden");
      els.appView.classList.add("mobile-main-open");
      loadAccountPanel();
    } else if (view === "admin") {
      els.adminPanel.classList.remove("hidden");
      els.appView.classList.add("mobile-main-open");
      loadAdminPanel();
    }
  }

  function applyInfoPanelVisibility() {
    els.infoPanel.classList.toggle("hidden", !state.infoPanelOpen);
    els.btnToggleInfo.classList.toggle("active-toggle", state.infoPanelOpen);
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
    state.activeView = "chat";
    els.appView.classList.add("hidden");
    els.authView.classList.remove("hidden");
    document.title = "Sohbet — Giriş";
  }

  async function enterApp() {
    els.authView.classList.add("hidden");
    els.appView.classList.remove("hidden");
    renderMeHeader();
    applyInfoPanelVisibility();
    switchMainView("chat");
    await loadInitialData();
    connectWebSocket();
  }

  async function loadInitialData() {
    const [usersRes, convsRes] = await Promise.all([
      api("/api/users"),
      api("/api/conversations")
    ]);

    state.users.clear();
    (usersRes.users || []).forEach((u) => {
      state.users.set(u.id, u);
      if (state.me && u.id === state.me.id) {
        state.me = Object.assign({}, state.me, u);
      }
    });
    state.onlineIds = new Set(usersRes.onlineUserIds || []);

    state.conversations.clear();
    (convsRes.conversations || []).forEach((c) => {
      state.conversations.set(c.conversationId, {
        lastMessage: c.lastMessage,
        unreadCount: c.unreadCount || 0
      });
    });

    renderMeHeader();
    renderSidebar();
    updateDocumentTitle();
  }

  // ================= WEBSOCKET =================
  function disconnectWebSocket() {
    if (state.wsReconnectTimer) { clearTimeout(state.wsReconnectTimer); state.wsReconnectTimer = null; }
    if (state.wsPingTimer) { clearInterval(state.wsPingTimer); state.wsPingTimer = null; }
    if (state.ws) { try { state.ws.close(); } catch (_) { } state.ws = null; }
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
      state.wsPingTimer = setInterval(() => wsSend({ type: "ping" }), 25000);
      if (state.activeConvId) wsSend({ type: "mark_read", conversationId: state.activeConvId });
    };

    ws.onmessage = (ev) => {
      try { handleWsEvent(JSON.parse(ev.data)); } catch (_) { }
    };

    ws.onclose = () => {
      if (state.wsPingTimer) { clearInterval(state.wsPingTimer); state.wsPingTimer = null; }
      if (state.me && state.token) {
        els.connBanner.classList.remove("hidden");
        state.wsReconnectTimer = setTimeout(() => {
          state.wsReconnectDelay = Math.min(state.wsReconnectDelay * 1.5, 10000);
          connectWebSocket();
        }, state.wsReconnectDelay);
      }
    };

    ws.onerror = () => { try { ws.close(); } catch (_) { } };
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
        renderInfoPanel();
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
        renderInfoPanel();
        if (state.activeView === "admin") loadAdminPanel();
        break;
      }
      case "user_registered":
      case "user_updated": {
        if (evt.user) {
          const prev = state.users.get(evt.user.id);
          const merged = Object.assign({}, prev || {}, evt.user);
          state.users.set(evt.user.id, merged);
          if (state.me && evt.user.id === state.me.id) {
            const keepBlocked = state.me.blockedUserIds || [];
            state.me = Object.assign({}, state.me, evt.user, { blockedUserIds: keepBlocked });
            renderMeHeader();
          }
          renderSidebar();
          renderActiveChatHeader();
          renderInfoPanel();
          if (state.activeView === "admin") loadAdminPanel();
        }
        break;
      }
      case "user_deleted": {
        if (evt.userId) {
          state.users.delete(evt.userId);
          state.onlineIds.delete(evt.userId);
          if (state.activeConvId && getOtherUserId(state.activeConvId) === evt.userId) {
            state.activeConvId = null;
            if (state.activeView === "chat") switchMainView("chat");
          }
          renderSidebar();
          renderInfoPanel();
          if (state.activeView === "admin") loadAdminPanel();
        }
        break;
      }
      case "account_banned":
      case "account_deleted": {
        clearStoredToken();
        state.token = null;
        showAuthView();
        showAuthError(evt.message || "Oturumunuz sonlandırıldı.");
        break;
      }
      case "new_message": {
        const msg = evt.message;
        if (!msg) return;
        const convId = msg.conversationId;

        if (state.messages.has(convId)) {
          const list = state.messages.get(convId);
          if (!list.some((m) => m.id === msg.id)) list.push(msg);
        }

        const tSet = state.typing.get(convId);
        if (tSet) tSet.delete(msg.senderId);

        const isActive = state.activeView === "chat" && state.activeConvId === convId;
        const isMine = state.me && msg.senderId === state.me.id;

        const existing = state.conversations.get(convId) || { lastMessage: null, unreadCount: 0 };
        existing.lastMessage = msg;
        if (!isMine && (!isActive || document.hidden)) {
          existing.unreadCount = (existing.unreadCount || 0) + 1;
        }
        state.conversations.set(convId, existing);

        if (!isMine) playNotificationSound();

        if (state.activeConvId === convId) {
          renderMessages(true);
          renderTypingBar();
          renderInfoPanel();
          if (isActive && !isMine && !document.hidden) {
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
          if (target) { target.deleted = true; target.text = ""; target.imageData = ""; }
        }
        const summary = state.conversations.get(evt.conversationId);
        if (summary && summary.lastMessage && summary.lastMessage.id === evt.messageId) {
          summary.lastMessage.deleted = true;
          summary.lastMessage.text = "";
          summary.lastMessage.imageData = "";
        }
        if (state.activeConvId === evt.conversationId) {
          renderMessages(false);
          renderInfoPanel();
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
              if (!m.readBy.includes(evt.readByUserId)) m.readBy.push(evt.readByUserId);
            }
          });
        }
        if (state.me && evt.readByUserId === state.me.id) {
          const summary = state.conversations.get(evt.conversationId);
          if (summary) summary.unreadCount = 0;
          renderSidebar();
          updateDocumentTitle();
        }
        if (state.activeConvId === evt.conversationId) renderMessages(false);
        break;
      }
      case "typing": {
        if (!evt.conversationId || !evt.userId) return;
        let set = state.typing.get(evt.conversationId);
        if (!set) { set = new Set(); state.typing.set(evt.conversationId, set); }
        if (evt.isTyping) set.add(evt.userId);
        else set.delete(evt.userId);
        if (state.activeConvId === evt.conversationId) renderTypingBar();
        renderSidebar();
        break;
      }
      case "error": {
        if (evt.message) showToast(evt.message, "error");
        break;
      }
    }
  }

  // ================= SIDEBAR & CHAT RENDERING =================
  function renderMeHeader() {
    if (!state.me) return;
    els.meAvatar.style.background = state.me.avatarColor || "#6366f1";
    els.meAvatar.innerHTML = `${escapeHtml(getInitials(state.me.displayName))}<span class="status-dot online"></span>`;
    els.meName.textContent = state.me.displayName;
    els.meHandle.textContent = "@" + state.me.username;
    const isAdmin = state.me.role === "admin";
    els.meRoleBadge.classList.toggle("hidden", !isAdmin);
    els.navAdmin.classList.toggle("hidden", !isAdmin);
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
    const otherUsers = Array.from(state.users.values()).filter((u) => (!state.me || u.id !== state.me.id) && !u.banned);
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
            : "Henüz başka kayıtlı kullanıcı yok. Üstteki kişi+ simgesiyle yeni sekmede ikinci bir hesap açabilirsiniz!"
        }</div>`;
        return;
      }

      filtered.forEach((u) => {
        const convId = makeDmId(state.me.id, u.id);
        const online = state.onlineIds.has(u.id);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "conv-item" + (state.activeView === "chat" && state.activeConvId === convId ? " active" : "");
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
              ${u.role === "admin" ? `<span class="role-badge admin">Admin</span>` : ""}
            </div>
          </div>
        `;
        btn.addEventListener("click", () => openConversation(convId));
        els.sidebarList.appendChild(btn);
      });
      return;
    }

    // "chats" tab
    const genSummary = state.conversations.get("general") || { lastMessage: null, unreadCount: 0 };
    const genTyping = state.typing.get("general");
    if (!query || "genel sohbet".includes(query)) {
      const label = document.createElement("div");
      label.className = "list-section-label";
      label.textContent = "Kanallar";
      els.sidebarList.appendChild(label);

      const genBtn = document.createElement("button");
      genBtn.type = "button";
      genBtn.className = "conv-item" + (state.activeView === "chat" && state.activeConvId === "general" ? " active" : "");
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
      .filter((e) => !query || e.user.displayName.toLowerCase().includes(query) || e.user.username.toLowerCase().includes(query))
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
        : "Henüz başka kullanıcı yok. Üstteki kişi+ butonundan yeni sekmede ikinci bir hesap açıp DM test edebilirsin.";
      els.sidebarList.appendChild(empty);
      return;
    }

    dmEntries.forEach(({ user: u, convId, summary }) => {
      const online = state.onlineIds.has(u.id);
      const tSet = state.typing.get(convId);
      const isTyping = tSet && tSet.has(u.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "conv-item" + (state.activeView === "chat" && state.activeConvId === convId ? " active" : "");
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

    switchMainView("chat");
    renderActiveChatHeader();
    renderSidebar();
    renderTypingBar();
    renderInfoPanel();

    try {
      const res = await api(`/api/messages?conversationId=${encodeURIComponent(convId)}`);
      state.messages.set(convId, res.messages || []);
    } catch (err) {
      showToast(err.message, "error");
    }

    if (state.activeConvId === convId) {
      renderMessages(true);
      renderInfoPanel();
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
      els.chatSubtitle.textContent = `${state.users.size} üye • ${state.onlineIds.size} çevrimiçi`;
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
    if (!convId) { els.typingBar.classList.add("hidden"); return; }
    const set = state.typing.get(convId);
    if (!set || set.size === 0) { els.typingBar.classList.add("hidden"); return; }
    const names = Array.from(set)
      .filter((id) => !state.me || id !== state.me.id)
      .map((id) => { const u = state.users.get(id); return u ? u.displayName : "Birisi"; });
    if (names.length === 0) { els.typingBar.classList.add("hidden"); return; }
    els.typingText.textContent = names.length === 1 ? `${names[0]} yazıyor...` : `${names.slice(0, 2).join(", ")} yazıyor...`;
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
      const canDelete = !m.deleted && (isMine || (state.me && state.me.role === "admin"));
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

      const meta = document.createElement("span");
      meta.className = "msg-meta";
      let tickHtml = "";
      if (isMine && !m.deleted) {
        const readBy = Array.isArray(m.readBy) ? m.readBy : [];
        const isRead = isGeneral ? readBy.some((id) => id !== state.me.id) : (otherId && readBy.includes(otherId));
        tickHtml = `<span class="msg-tick ${isRead ? "read" : ""}" title="${isRead ? "Okundu" : "Gönderildi"}">${isRead ? "✓✓" : "✓"}</span>`;
      }
      meta.innerHTML = `${escapeHtml(formatTime(m.createdAt))}${tickHtml}`;
      bubble.appendChild(meta);

      wrap.appendChild(bubble);
      row.appendChild(wrap);

      if (canDelete) {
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

  // ================= RIGHT INFO PANEL =================
  function renderInfoPanel() {
    const convId = state.activeConvId;
    if (!convId || !state.me) {
      els.infoPanelBody.innerHTML = "";
      return;
    }

    const msgs = (state.messages.get(convId) || []).filter((m) => !m.deleted);
    const images = msgs.filter((m) => m.imageData && /^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(m.imageData)).slice(-6).reverse();

    els.infoPanelBody.innerHTML = "";

    if (convId === "general") {
      els.infoPanelTitle.textContent = "Oda Bilgisi & Üyeler";

      const head = document.createElement("div");
      head.className = "info-profile-card";
      head.innerHTML = `
        <div class="avatar xl" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)">#</div>
        <div class="info-profile-name">Genel Sohbet</div>
        <div class="info-profile-handle">Tüm kayıtlı üyelerin ortak sohbet odası</div>
      `;
      els.infoPanelBody.appendChild(head);

      const kv = document.createElement("div");
      kv.className = "info-kv-list";
      kv.innerHTML = `
        <div class="info-kv"><span>Toplam Üye</span><strong>${state.users.size}</strong></div>
        <div class="info-kv"><span>Çevrimiçi</span><strong class="online-text">${state.onlineIds.size}</strong></div>
        <div class="info-kv"><span>Mesaj Sayısı</span><strong>${msgs.length}</strong></div>
      `;
      els.infoPanelBody.appendChild(kv);

      // Members list (online first)
      const membersSec = document.createElement("div");
      const allUsers = Array.from(state.users.values())
        .filter((u) => !u.banned)
        .sort((a, b) => {
          const ao = state.onlineIds.has(a.id) ? 1 : 0;
          const bo = state.onlineIds.has(b.id) ? 1 : 0;
          if (ao !== bo) return bo - ao;
          return a.displayName.localeCompare(b.displayName, "tr");
        });

      membersSec.innerHTML = `<div class="info-section-title">Üyeler (${allUsers.length})</div>`;
      const mList = document.createElement("div");
      mList.className = "member-mini-list";

      allUsers.forEach((u) => {
        const online = state.onlineIds.has(u.id);
        const isMe = u.id === state.me.id;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "member-mini";
        btn.title = isMe ? "Kullanıcı Panelini aç" : `${u.displayName} ile DM başlat`;
        btn.innerHTML = `
          <div class="avatar small" style="background:${escapeHtml(u.avatarColor || "#6366f1")}">
            ${escapeHtml(getInitials(u.displayName))}
            <span class="status-dot ${online ? "online" : ""}"></span>
          </div>
          <div class="member-mini-meta">
            <div class="member-mini-name">${escapeHtml(u.displayName)} ${isMe ? "(Sen)" : ""}</div>
            <div class="member-mini-sub">${online ? "Çevrimiçi" : "Çevrimdışı"}</div>
          </div>
          ${u.role === "admin" ? `<span class="role-badge admin">Admin</span>` : ""}
        `;
        btn.addEventListener("click", () => {
          if (isMe) switchMainView("account");
          else openConversation(makeDmId(state.me.id, u.id));
        });
        mList.appendChild(btn);
      });
      membersSec.appendChild(mList);
      els.infoPanelBody.appendChild(membersSec);
    } else {
      els.infoPanelTitle.textContent = "Kişi Bilgisi";
      const otherId = getOtherUserId(convId);
      const other = state.users.get(otherId);
      if (!other) return;
      const online = state.onlineIds.has(other.id);
      const blocked = isBlocked(other.id);

      const head = document.createElement("div");
      head.className = "info-profile-card";
      head.innerHTML = `
        <div class="avatar xl" style="background:${escapeHtml(other.avatarColor || "#6366f1")}">
          ${escapeHtml(getInitials(other.displayName))}
          <span class="status-dot ${online ? "online" : ""}"></span>
        </div>
        <div class="info-profile-name">
          ${escapeHtml(other.displayName)}
          ${other.role === "admin" ? `<span class="role-badge admin">Admin</span>` : ""}
        </div>
        <div class="info-profile-handle">@${escapeHtml(other.username)}</div>
        ${other.bio ? `<div class="info-profile-bio">${escapeHtml(other.bio)}</div>` : ""}
      `;
      els.infoPanelBody.appendChild(head);

      const kv = document.createElement("div");
      kv.className = "info-kv-list";
      kv.innerHTML = `
        <div class="info-kv"><span>Durum</span><strong class="${online ? "online-text" : ""}">${online ? "Çevrimiçi" : formatLastSeen(other.lastSeen)}</strong></div>
        <div class="info-kv"><span>Katılma Tarihi</span><strong>${formatDateShort(other.createdAt)}</strong></div>
        <div class="info-kv"><span>Bu Sohbette Mesaj</span><strong>${msgs.length}</strong></div>
      `;
      els.infoPanelBody.appendChild(kv);

      const actions = document.createElement("div");
      actions.className = "info-actions";
      const searchBtn = document.createElement("button");
      searchBtn.type = "button";
      searchBtn.className = "btn-secondary";
      searchBtn.textContent = "Mesajlarda Ara";
      searchBtn.addEventListener("click", () => {
        els.msgSearchWrap.classList.remove("hidden");
        els.msgSearchInput.focus();
      });

      const blockBtn = document.createElement("button");
      blockBtn.type = "button";
      blockBtn.className = blocked ? "btn-secondary" : "btn-danger-outline";
      blockBtn.textContent = blocked ? "Engeli Kaldır" : "Kullanıcıyı Engelle";
      blockBtn.addEventListener("click", () => toggleBlockUser(other.id, !blocked));

      actions.appendChild(searchBtn);
      actions.appendChild(blockBtn);
      els.infoPanelBody.appendChild(actions);
    }

    if (images.length > 0) {
      const mediaSec = document.createElement("div");
      mediaSec.innerHTML = `<div class="info-section-title">Paylaşılan Görseller (${images.length})</div>`;
      const grid = document.createElement("div");
      grid.className = "media-grid";
      images.forEach((m) => {
        const img = document.createElement("img");
        img.src = m.imageData;
        img.alt = "Paylaşılan görsel";
        img.className = "media-thumb";
        img.addEventListener("click", () => openLightbox(m.imageData));
        grid.appendChild(img);
      });
      mediaSec.appendChild(grid);
      els.infoPanelBody.appendChild(mediaSec);
    }
  }

  // ================= KULLANICI PANELI (ACCOUNT PANEL) =================
  async function loadAccountPanel() {
    try {
      const data = await api("/api/account/overview");
      if (data.user) {
        state.me = data.user;
        state.users.set(data.user.id, data.user);
        renderMeHeader();
      }
      const st = data.stats || {};
      els.accStatSent.textContent = String(st.totalMessagesSent || 0);
      els.accStatRecv.textContent = String(st.totalMessagesReceived || 0);
      els.accStatDms.textContent = String(st.dmConversationsCount || 0);
      els.accStatSessions.textContent = String(st.activeSessionsCount || 1);

      // Fill profile form
      els.accDisplayName.value = state.me.displayName || "";
      els.accBio.value = state.me.bio || "";
      state.selectedAccColor = state.me.avatarColor || AVATAR_COLORS[0];
      updateAccountPreview();
      renderColorSwatches(els.accColors, state.selectedAccColor, (c) => {
        state.selectedAccColor = c;
        updateAccountPreview();
      });

      els.accJoinedText.textContent = "Katılma tarihi: " + formatDateTime(st.joinedAt || state.me.createdAt);
      const isAdmin = state.me.role === "admin";
      els.accRolePill.textContent = isAdmin ? "Yönetici (Admin)" : "Üye";
      els.accRolePill.className = "role-badge" + (isAdmin ? " admin" : "");
      applyTheme(state.theme);
      applySoundUI();

      // Render sessions
      els.sessionsList.innerHTML = "";
      const sessions = data.sessions || [];
      if (sessions.length === 0) {
        els.sessionsList.innerHTML = `<div class="list-empty">Aktif oturum bulunamadı.</div>`;
      } else {
        sessions.forEach((s) => {
          const row = document.createElement("div");
          row.className = "list-row";
          row.innerHTML = `
            <div class="list-row-left">
              <div>
                <div class="list-row-title">
                  ${escapeHtml(s.userAgent || "Tarayıcı")}
                  ${s.isCurrent ? `<span class="status-badge active">Mevcut Oturum</span>` : ""}
                </div>
                <div class="list-row-sub">Giriş: ${formatDateTime(s.createdAt)}</div>
              </div>
            </div>
          `;
          if (!s.isCurrent) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-danger-outline btn-sm";
            btn.textContent = "Oturumu Kapat";
            btn.addEventListener("click", async () => {
              try {
                await api(`/api/account/sessions/${encodeURIComponent(s.id)}`, { method: "DELETE" });
                showToast("Oturum kapatıldı.", "success");
                loadAccountPanel();
              } catch (err) {
                showToast(err.message, "error");
              }
            });
            row.appendChild(btn);
          }
          els.sessionsList.appendChild(row);
        });
      }

      // Render blocked users
      els.blockedList.innerHTML = "";
      const blocked = data.blockedUsers || [];
      if (blocked.length === 0) {
        els.blockedList.innerHTML = `<div class="list-empty">Engellediğin herhangi bir kullanıcı yok.</div>`;
      } else {
        blocked.forEach((u) => {
          const row = document.createElement("div");
          row.className = "list-row";
          row.innerHTML = `
            <div class="list-row-left">
              <div class="avatar small" style="background:${escapeHtml(u.avatarColor || "#6366f1")}">${escapeHtml(getInitials(u.displayName))}</div>
              <div>
                <div class="list-row-title">${escapeHtml(u.displayName)}</div>
                <div class="list-row-sub">@${escapeHtml(u.username)}</div>
              </div>
            </div>
          `;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "btn-secondary btn-sm";
          btn.textContent = "Engeli Kaldır";
          btn.addEventListener("click", () => toggleBlockUser(u.id, false));
          row.appendChild(btn);
          els.blockedList.appendChild(row);
        });
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function updateAccountPreview() {
    if (!state.me) return;
    const name = els.accDisplayName.value.trim() || state.me.displayName;
    els.accPreviewAvatar.style.background = state.selectedAccColor;
    els.accPreviewAvatar.textContent = getInitials(name);
    els.accPreviewName.textContent = name;
    els.accPreviewMeta.textContent = "@" + state.me.username + (els.accBio.value.trim() ? " • " + els.accBio.value.trim() : "");
  }

  async function toggleBlockUser(userId, shouldBlock) {
    try {
      const res = await api(`/api/account/block/${encodeURIComponent(userId)}`, {
        method: shouldBlock ? "POST" : "DELETE"
      });
      if (state.me) state.me.blockedUserIds = res.blockedUserIds || [];
      showToast(shouldBlock ? "Kullanıcı engellendi." : "Kullanıcının engeli kaldırıldı.", "success");
      renderInfoPanel();
      if (state.activeView === "account") loadAccountPanel();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // ================= YÖNETİM PANELİ (ADMIN PANEL) =================
  async function loadAdminPanel() {
    if (!state.me || state.me.role !== "admin") return;
    try {
      const data = await api("/api/admin/overview");
      const st = data.stats || {};
      els.admStatUsers.textContent = String(st.totalUsers || 0);
      els.admStatOnline.textContent = String(st.onlineUsers || 0);
      els.admStatBanned.textContent = String(st.bannedUsers || 0);
      els.admStatMessages.textContent = String(st.totalMessages || 0);
      els.admStatMsgSub.textContent = `${st.dmMessages || 0} DM • ${st.generalMessages || 0} Genel`;
      state.adminUsers = data.users || [];
      renderAdminTable();
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function renderAdminTable() {
    const q = state.adminSearch.trim().toLowerCase();
    const filtered = state.adminUsers.filter((u) => {
      if (q && !u.displayName.toLowerCase().includes(q) && !u.username.toLowerCase().includes(q)) return false;
      if (state.adminFilter === "online" && !u.online) return false;
      if (state.adminFilter === "admin" && u.role !== "admin") return false;
      if (state.adminFilter === "banned" && !u.banned) return false;
      return true;
    });

    els.adminUsersTbody.innerHTML = "";
    if (filtered.length === 0) {
      els.adminUsersTbody.innerHTML = `<tr><td colspan="6" class="list-empty">Kriterlere uyan kullanıcı bulunamadı.</td></tr>`;
      return;
    }

    filtered.forEach((u) => {
      const isMe = state.me && u.id === state.me.id;
      const tr = document.createElement("tr");

      let statusHtml = `<span class="status-badge offline">Çevrimdışı</span>`;
      if (u.banned) statusHtml = `<span class="status-badge banned">Yasaklı</span>`;
      else if (u.online) statusHtml = `<span class="status-badge active">Çevrimiçi</span>`;

      tr.innerHTML = `
        <td>
          <div class="table-user-cell">
            <div class="avatar small" style="background:${escapeHtml(u.avatarColor || "#6366f1")}">
              ${escapeHtml(getInitials(u.displayName))}
              <span class="status-dot ${u.online ? "online" : ""}"></span>
            </div>
            <div>
              <div class="table-user-name">${escapeHtml(u.displayName)} ${isMe ? "(Sen)" : ""}</div>
              <div class="table-user-handle">@${escapeHtml(u.username)}</div>
            </div>
          </div>
        </td>
        <td><span class="role-badge ${u.role === "admin" ? "admin" : ""}">${u.role === "admin" ? "Admin" : "Üye"}</span></td>
        <td>${statusHtml}</td>
        <td>${u.messageCount || 0}</td>
        <td>${formatDateShort(u.createdAt)}</td>
        <td class="text-right"></td>
      `;

      const actionCell = tr.lastElementChild;
      const actionsWrap = document.createElement("div");
      actionsWrap.className = "table-actions";

      if (!isMe) {
        if (!u.banned) {
          const dmBtn = document.createElement("button");
          dmBtn.type = "button";
          dmBtn.className = "btn-secondary btn-sm";
          dmBtn.textContent = "DM";
          dmBtn.addEventListener("click", () => openConversation(makeDmId(state.me.id, u.id)));
          actionsWrap.appendChild(dmBtn);
        }

        const roleBtn = document.createElement("button");
        roleBtn.type = "button";
        roleBtn.className = "btn-secondary btn-sm";
        roleBtn.textContent = u.role === "admin" ? "Üye Yap" : "Admin Yap";
        roleBtn.addEventListener("click", async () => {
          try {
            const nextRole = u.role === "admin" ? "user" : "admin";
            await api(`/api/admin/users/${encodeURIComponent(u.id)}/role`, {
              method: "PUT",
              body: { role: nextRole }
            });
            showToast(`${u.displayName} rolü güncellendi.`, "success");
            loadAdminPanel();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
        actionsWrap.appendChild(roleBtn);

        const banBtn = document.createElement("button");
        banBtn.type = "button";
        banBtn.className = u.banned ? "btn-secondary btn-sm" : "btn-danger-outline btn-sm";
        banBtn.textContent = u.banned ? "Yasağı Kaldır" : "Yasakla";
        banBtn.addEventListener("click", async () => {
          try {
            await api(`/api/admin/users/${encodeURIComponent(u.id)}/ban`, {
              method: "PUT",
              body: { banned: !u.banned }
            });
            showToast(u.banned ? `${u.displayName} yasağı kaldırıldı.` : `${u.displayName} yasaklandı.`, "success");
            loadAdminPanel();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
        actionsWrap.appendChild(banBtn);

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn-danger-outline btn-sm";
        delBtn.textContent = "Sil";
        delBtn.addEventListener("click", async () => {
          if (!confirm(`"${u.displayName}" (@${u.username}) kullanıcısını ve mesajlarını kalıcı olarak silmek istiyor musun?`)) return;
          try {
            await api(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: "DELETE" });
            showToast(`${u.displayName} silindi.`, "success");
            loadAdminPanel();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
        actionsWrap.appendChild(delBtn);
      } else {
        actionsWrap.innerHTML = `<span class="table-user-handle">Aktif Yönetici</span>`;
      }

      actionCell.appendChild(actionsWrap);
      els.adminUsersTbody.appendChild(tr);
    });
  }

  // ================= CHAT ACTIONS =================
  function sendTyping(isTyping) {
    if (!state.activeConvId) return;
    if (state.isCurrentlyTyping === isTyping) return;
    state.isCurrentlyTyping = isTyping;
    wsSend({ type: "typing", conversationId: state.activeConvId, isTyping });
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
      text,
      imageData
    };

    els.messageInput.value = "";
    autoResizeTextarea();
    clearPendingImage();
    sendTyping(false);

    if (!wsSend(payload)) {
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
          body: { username: els.loginUsername.value.trim(), password: els.loginPassword.value }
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
        showToast(
          res.user.role === "admin"
            ? "İlk kullanıcı olarak Yönetici (Admin) yetkisiyle hesabınız oluşturuldu!"
            : "Hesabınız oluşturuldu! Hoş geldiniz.",
          "success"
        );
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

    // Main Navigation
    els.navChat.addEventListener("click", () => switchMainView("chat"));
    els.navAccount.addEventListener("click", () => switchMainView("account"));
    els.navAdmin.addEventListener("click", () => switchMainView("admin"));
    els.btnOpenProfile.addEventListener("click", () => switchMainView("account"));
    els.btnEmptyAccount.addEventListener("click", () => switchMainView("account"));
    els.btnAccountBackChat.addEventListener("click", () => switchMainView("chat"));
    els.btnAdminBackChat.addEventListener("click", () => switchMainView("chat"));
    els.btnAccountMobileBack.addEventListener("click", () => els.appView.classList.remove("mobile-main-open"));
    els.btnAdminMobileBack.addEventListener("click", () => els.appView.classList.remove("mobile-main-open"));

    els.btnTheme.addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));
    els.accBtnTheme.addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));

    const toggleSound = () => {
      state.soundEnabled = !state.soundEnabled;
      localStorage.setItem("sohbet_sound", state.soundEnabled ? "on" : "off");
      applySoundUI();
      showToast(state.soundEnabled ? "Bildirim sesi açıldı." : "Bildirim sesi kapatıldı.");
    };
    els.btnSound.addEventListener("click", toggleSound);
    els.accBtnSound.addEventListener("click", toggleSound);

    els.btnSecondAccount.addEventListener("click", () => window.open("/?multi=1", "_blank"));
    els.accBtnSecond.addEventListener("click", () => window.open("/?multi=1", "_blank"));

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
    els.btnEmptyPeople.addEventListener("click", () => els.stabPeople.click());
    els.btnMobileBack.addEventListener("click", () => els.appView.classList.remove("mobile-main-open"));

    // Right Info Panel Toggle
    els.btnToggleInfo.addEventListener("click", () => {
      state.infoPanelOpen = !state.infoPanelOpen;
      applyInfoPanelVisibility();
      if (state.infoPanelOpen) renderInfoPanel();
    });
    els.btnCloseInfo.addEventListener("click", () => {
      state.infoPanelOpen = false;
      applyInfoPanelVisibility();
    });

    // Account Panel Sub-Tabs
    document.querySelectorAll("[data-acctab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-acctab");
        state.accountTab = tab;
        document.querySelectorAll("[data-acctab]").forEach((b) => b.classList.toggle("active", b === btn));
        ["profile", "security", "sessions", "blocked"].forEach((name) => {
          $("acctab-" + name).classList.toggle("hidden", name !== tab);
        });
      });
    });

    els.accDisplayName.addEventListener("input", updateAccountPreview);
    els.accBio.addEventListener("input", updateAccountPreview);

    els.accountProfileForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/me", {
          method: "PUT",
          body: {
            displayName: els.accDisplayName.value.trim(),
            bio: els.accBio.value.trim(),
            avatarColor: state.selectedAccColor
          }
        });
        state.me = res.user;
        state.users.set(res.user.id, res.user);
        renderMeHeader();
        updateAccountPreview();
        showToast("Profiliniz güncellendi.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    els.accountPasswordForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (els.pwdNew.value !== els.pwdConfirm.value) {
        showToast("Yeni şifreler eşleşmiyor.", "error");
        return;
      }
      try {
        await api("/api/account/password", {
          method: "PUT",
          body: { currentPassword: els.pwdCurrent.value, newPassword: els.pwdNew.value }
        });
        els.pwdCurrent.value = "";
        els.pwdNew.value = "";
        els.pwdConfirm.value = "";
        showToast("Şifreniz başarıyla güncellendi.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    els.btnRevokeOtherSessions.addEventListener("click", async () => {
      try {
        const res = await api("/api/account/sessions/revoke-others", { method: "POST" });
        showToast(res.removedCount > 0 ? `${res.removedCount} diğer oturum kapatıldı.` : "Kapatılacak başka oturum yok.", "success");
        loadAccountPanel();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    // Admin Panel controls
    els.btnAdminRefresh.addEventListener("click", loadAdminPanel);
    els.adminSearchInput.addEventListener("input", () => {
      state.adminSearch = els.adminSearchInput.value;
      renderAdminTable();
    });
    document.querySelectorAll("[data-admfilter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.adminFilter = btn.getAttribute("data-admfilter");
        document.querySelectorAll("[data-admfilter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderAdminTable();
      });
    });

    // Admin Add User Modal
    const closeAdminAdd = () => els.adminAddModal.classList.add("hidden");
    els.btnAdminAddUser.addEventListener("click", () => {
      els.admNewDisplayName.value = "";
      els.admNewUsername.value = "";
      els.admNewPassword.value = "";
      els.admNewRole.value = "user";
      renderColorSwatches(els.admNewColors, state.selectedAdmColor, (c) => { state.selectedAdmColor = c; });
      els.adminAddModal.classList.remove("hidden");
    });
    els.btnCloseAdminAdd.addEventListener("click", closeAdminAdd);
    els.btnCancelAdminAdd.addEventListener("click", closeAdminAdd);
    els.adminAddModal.addEventListener("click", (e) => { if (e.target === els.adminAddModal) closeAdminAdd(); });

    els.adminAddForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api("/api/admin/users", {
          method: "POST",
          body: {
            displayName: els.admNewDisplayName.value.trim(),
            username: els.admNewUsername.value.trim(),
            password: els.admNewPassword.value,
            role: els.admNewRole.value,
            avatarColor: state.selectedAdmColor
          }
        });
        closeAdminAdd();
        showToast("Yeni kullanıcı oluşturuldu.", "success");
        loadAdminPanel();
      } catch (err) {
        showToast(err.message, "error");
      }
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
    els.composerForm.addEventListener("submit", (e) => { e.preventDefault(); sendMessage(); });
    els.messageInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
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
          if (file) { e.preventDefault(); handleImageFile(file); break; }
        }
      }
    });

    els.btnAttach.addEventListener("click", () => els.fileInput.click());
    els.fileInput.addEventListener("change", () => {
      if (els.fileInput.files && els.fileInput.files[0]) handleImageFile(els.fileInput.files[0]);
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

    // Lightbox
    els.btnCloseLightbox.addEventListener("click", closeLightbox);
    els.lightboxModal.addEventListener("click", (e) => { if (e.target === els.lightboxModal) closeLightbox(); });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && state.activeView === "chat" && state.activeConvId) {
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
