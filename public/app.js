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
    panelNav: $("panel-nav"),
    navChat: $("nav-chat"),
    navAccount: $("nav-account"),
    navAdmin: $("nav-admin"),
    connBanner: $("conn-banner"),
    sidebarSearch: $("sidebar-search-input"),
    btnOpenAddContact: $("btn-open-add-contact"),
    stabChats: $("stab-chats"),
    stabPeople: $("stab-people"),
    badgeTotalUnread: $("badge-total-unread"),
    badgeOnlineCount: $("badge-online-count"),
    sidebarList: $("sidebar-list"),

    chatEmpty: $("chat-empty"),
    chatStage: $("chat-stage"),
    chatActive: $("chat-active"),
    emptyMyHandle: $("empty-my-handle"),
    btnCopyMyHandle: $("btn-copy-my-handle"),
    btnEmptyAddContact: $("btn-empty-add-contact"),
    btnEmptyAccount: $("btn-empty-account"),
    btnEmptyPeople: $("btn-empty-people"),

    addContactModal: $("add-contact-modal"),
    btnCloseAddContact: $("btn-close-add-contact"),
    btnCancelAddContact: $("btn-cancel-add-contact"),
    addContactForm: $("add-contact-form"),
    addContactUsername: $("add-contact-username"),
    addContactError: $("add-contact-error"),
    modalMyHandle: $("modal-my-handle"),
    btnModalCopyHandle: $("btn-modal-copy-handle"),
    btnMobileBack: $("btn-mobile-back"),
    chatAvatar: $("chat-avatar"),
    chatTitle: $("chat-title"),
    chatSubtitle: $("chat-subtitle"),
    dmCallActions: $("dm-call-actions"),
    btnVideoCall: $("btn-video-call"),
    btnVoiceCall: $("btn-voice-call"),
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

    // Call UI
    callMiniBar: $("call-mini-bar"),
    callMiniTitle: $("call-mini-title"),
    callMiniTimer: $("call-mini-timer"),
    btnCallExpand: $("btn-call-expand"),
    btnCallMiniExpand: $("btn-call-mini-expand"),
    btnCallMiniHangup: $("btn-call-mini-hangup"),
    incomingCallModal: $("incoming-call-modal"),
    incomingCallAvatar: $("incoming-call-avatar"),
    incomingCallName: $("incoming-call-name"),
    incomingCallType: $("incoming-call-type"),
    btnRejectCall: $("btn-reject-call"),
    btnAcceptCall: $("btn-accept-call"),
    callOverlay: $("call-overlay"),
    callTopName: $("call-top-name"),
    callTopStatus: $("call-top-status"),
    btnCallMinimize: $("btn-call-minimize"),
    remoteVideo: $("remote-video"),
    remoteAudio: $("remote-audio"),
    localVideo: $("local-video"),
    callVoiceStage: $("call-voice-stage"),
    callStageAvatar: $("call-stage-avatar"),
    callStageName: $("call-stage-name"),
    callStageSub: $("call-stage-sub"),
    btnCallMute: $("btn-call-mute"),
    iconMicOn: $("icon-mic-on"),
    iconMicOff: $("icon-mic-off"),
    btnCallCam: $("btn-call-cam"),
    iconCamOn: $("icon-cam-on"),
    iconCamOff: $("icon-cam-off"),
    btnCallScreen: $("btn-call-screen"),
    btnCallHangup: $("btn-call-hangup"),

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

  function isContact(userId) {
    return !!(state.me && Array.isArray(state.me.contactIds) && state.me.contactIds.includes(userId));
  }

  function copyMyHandle() {
    if (!state.me) return;
    const handle = "@" + state.me.username;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(handle).then(() => showToast("Kullanıcı adın kopyalandı: " + handle, "success")).catch(() => showToast(handle));
    } else {
      showToast("Kullanıcı adın: " + handle);
    }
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
    const isAdmin = !!(state.me && state.me.role === "admin");
    if ((view === "admin" || view === "account") && !isAdmin) {
      showToast("Bu panele yalnızca hesap sahibi (yönetici) erişebilir.", "error");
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
    if (typeof call !== "undefined" && call.status !== "idle") {
      endCall(true);
    }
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
      case "user_registered": {
        if (state.activeView === "admin") loadAdminPanel();
        break;
      }
      case "user_updated": {
        if (evt.user) {
          if (state.users.has(evt.user.id)) {
            const prev = state.users.get(evt.user.id);
            state.users.set(evt.user.id, Object.assign({}, prev, evt.user));
          }
          if (state.me && evt.user.id === state.me.id) {
            const keepBlocked = state.me.blockedUserIds || [];
            const keepContacts = state.me.contactIds || [];
            state.me = Object.assign({}, state.me, evt.user, { blockedUserIds: keepBlocked, contactIds: keepContacts });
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

        if (evt.senderUser && evt.senderUser.id) {
          const prev = state.users.get(evt.senderUser.id) || {};
          state.users.set(evt.senderUser.id, Object.assign({}, prev, evt.senderUser));
          if (evt.senderUser.online) state.onlineIds.add(evt.senderUser.id);
        }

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
      case "call_invite":
      case "call_accept":
      case "call_reject":
      case "call_end":
      case "call_error":
      case "webrtc_offer":
      case "webrtc_answer":
      case "webrtc_ice": {
        handleCallSignal(evt);
        break;
      }
    }
  }

  // ================= SIDEBAR & CHAT RENDERING =================
  function renderMeHeader() {
    if (!state.me) return;
    els.meAvatar.style.background = state.me.avatarColor || "#00a884";
    els.meAvatar.innerHTML = `${escapeHtml(getInitials(state.me.displayName))}<span class="status-dot online"></span>`;
    els.meName.textContent = state.me.displayName;
    els.meHandle.textContent = "@" + state.me.username;
    els.emptyMyHandle.textContent = "@" + state.me.username;
    els.modalMyHandle.textContent = "@" + state.me.username;
    const isAdmin = state.me.role === "admin";
    els.meRoleBadge.classList.toggle("hidden", !isAdmin);
    els.panelNav.classList.toggle("hidden", !isAdmin);
    els.navAccount.classList.toggle("hidden", !isAdmin);
    els.navAdmin.classList.toggle("hidden", !isAdmin);
    els.btnEmptyAccount.classList.toggle("hidden", !isAdmin);
    els.btnOpenProfile.title = isAdmin ? "Kullanıcı Panelini aç" : state.me.displayName;
    els.btnOpenProfile.style.cursor = isAdmin ? "pointer" : "default";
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
    const visibleOthers = Array.from(state.users.values()).filter((u) => (!state.me || u.id !== state.me.id) && !u.banned);
    const savedContacts = visibleOthers.filter((u) => isContact(u.id));
    const onlineContactsCount = savedContacts.filter((u) => state.onlineIds.has(u.id)).length;
    els.badgeOnlineCount.textContent = String(onlineContactsCount);

    els.sidebarList.innerHTML = "";

    if (state.sidebarTab === "people") {
      const filtered = savedContacts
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
            : "Henüz kişi eklemedin. Arama kutusunun yanındaki yeşil <strong>+</strong> butonundan arkadaşının @kullanıcıadını ekleyerek sohbete başla!"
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
          <div class="avatar" style="background:${escapeHtml(u.avatarColor || "#00a884")}">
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

    // "chats" tab — ONLY user's own added contacts and private DM conversations
    const dmEntries = visibleOthers
      .map((u) => {
        const convId = makeDmId(state.me.id, u.id);
        const summary = state.conversations.get(convId) || { lastMessage: null, unreadCount: 0 };
        return { user: u, convId, summary };
      })
      .filter((e) => isContact(e.user.id) || !!e.summary.lastMessage)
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
      empty.innerHTML = query
        ? "Eşleşen sohbet bulunamadı."
        : "Henüz sohbetin yok.<br/>Yukarıdaki yeşil <strong>+ kişi ekle</strong> düğmesine tıklayıp arkadaşının <strong>@kullanıcıadını</strong> ekle!";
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
        <div class="avatar" style="background:${escapeHtml(u.avatarColor || "#00a884")}">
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

    const otherId = getOtherUserId(convId);
    const other = state.users.get(otherId);
    if (!other) return;

    els.dmCallActions.classList.remove("hidden");
    const online = state.onlineIds.has(other.id);
    els.chatAvatar.style.background = other.avatarColor || "#00a884";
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
          if (isMe) {
            if (state.me && state.me.role === "admin") switchMainView("account");
          } else {
            openConversation(makeDmId(state.me.id, u.id));
          }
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
        <div class="avatar xl" style="background:${escapeHtml(other.avatarColor || "#00a884")}">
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

      const callGrid = document.createElement("div");
      callGrid.className = "info-call-grid";
      callGrid.innerHTML = `
        <button type="button" class="info-call-btn" data-infocall="audio">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
          </svg>
          <span>Sesli Ara</span>
        </button>
        <button type="button" class="info-call-btn" data-infocall="video">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="23 7 16 12 23 17 23 7"></polygon>
            <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
          </svg>
          <span>Görüntülü</span>
        </button>
      `;
      callGrid.querySelector('[data-infocall="audio"]').addEventListener("click", () => startCall(other.id, "audio"));
      callGrid.querySelector('[data-infocall="video"]').addEventListener("click", () => startCall(other.id, "video"));
      els.infoPanelBody.appendChild(callGrid);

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

      actions.appendChild(searchBtn);

      const saved = isContact(other.id);
      const contactBtn = document.createElement("button");
      contactBtn.type = "button";
      contactBtn.className = saved ? "btn-secondary" : "btn-primary";
      contactBtn.textContent = saved ? "Kişilerimden Çıkar" : "+ Kişilerime Ekle";
      contactBtn.addEventListener("click", async () => {
        try {
          if (saved) {
            const res = await api(`/api/contacts/${encodeURIComponent(other.id)}`, { method: "DELETE" });
            state.me.contactIds = res.contactIds || [];
            showToast(`${other.displayName} kişilerinden çıkarıldı.`);
          } else {
            const res = await api("/api/contacts", { method: "POST", body: { username: other.username } });
            state.me.contactIds = res.contactIds || [];
            showToast(`${other.displayName} kişilerine eklendi!`, "success");
          }
          renderSidebar();
          renderInfoPanel();
        } catch (err) {
          showToast(err.message, "error");
        }
      });
      actions.appendChild(contactBtn);

      if (state.me && state.me.role === "admin") {
        const blockBtn = document.createElement("button");
        blockBtn.type = "button";
        blockBtn.className = blocked ? "btn-secondary" : "btn-danger-outline";
        blockBtn.textContent = blocked ? "Engeli Kaldır" : "Kullanıcıyı Engelle";
        blockBtn.addEventListener("click", () => toggleBlockUser(other.id, !blocked));
        actions.appendChild(blockBtn);
      }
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
      els.admStatMsgSub.textContent = "Özel sohbet mesajları";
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
          dmBtn.addEventListener("click", () => {
            state.users.set(u.id, u);
            if (u.online) state.onlineIds.add(u.id);
            openConversation(makeDmId(state.me.id, u.id));
          });
          actionsWrap.appendChild(dmBtn);
        }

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

  // ================= WEBRTC VOICE & VIDEO CALLING =================
  const RTC_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" }
    ]
  };

  const call = {
    status: "idle", // idle | outgoing | incoming | connecting | active
    callId: null,
    peerUserId: null,
    callType: "audio",
    isInitiator: false,
    pc: null,
    localStream: null,
    screenStream: null,
    remoteStream: null,
    pendingIce: [],
    micMuted: false,
    camOff: false,
    minimized: false,
    connectedAt: 0,
    timerInterval: null,
    ringTimeout: null,
    ringtoneInterval: null
  };

  function formatDuration(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function stopCallTones() {
    if (call.ringtoneInterval) {
      clearInterval(call.ringtoneInterval);
      call.ringtoneInterval = null;
    }
  }

  function playTonePattern(kind) {
    stopCallTones();
    if (!state.soundEnabled) return;
    const playOnce = () => {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        if (kind === "incoming") {
          [523.25, 659.25, 783.99].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, now + idx * 0.14);
            gain.gain.setValueAtTime(0.08, now + idx * 0.14);
            gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.18);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + idx * 0.14);
            osc.stop(now + idx * 0.14 + 0.19);
          });
        } else {
          // Outgoing soft dial tone
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(425, now);
          gain.gain.setValueAtTime(0.045, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.68);
        }
      } catch (_) { }
    };
    playOnce();
    call.ringtoneInterval = setInterval(playOnce, kind === "incoming" ? 2100 : 2600);
  }

  async function acquireLocalMedia(wantVideo) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Tarayıcı kamera/mikrofon erişimini desteklemiyor (HTTPS veya localhost gerekir).", "error");
      return null;
    }
    if (wantVideo) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }
        });
      } catch (_) {
        showToast("Kameraya erişilemedi; sesli arama olarak devam ediliyor.", "error");
      }
    }
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (_) {
      showToast("Mikrofon bulunamadı veya izin verilmedi — dinleme/izleme modundasınız.", "error");
      return null;
    }
  }

  function updateCallControlsUI() {
    els.btnCallMute.classList.toggle("active-off", call.micMuted);
    els.iconMicOn.classList.toggle("hidden", call.micMuted);
    els.iconMicOff.classList.toggle("hidden", !call.micMuted);

    const hasVideo = !!(call.localStream && call.localStream.getVideoTracks().length > 0 && !call.camOff) || !!call.screenStream;
    els.btnCallCam.classList.toggle("active-off", !hasVideo);
    els.iconCamOn.classList.toggle("hidden", !hasVideo);
    els.iconCamOff.classList.toggle("hidden", hasVideo);
    els.btnCallScreen.classList.toggle("active-on", !!call.screenStream);

    if (call.screenStream) {
      els.localVideo.srcObject = call.screenStream;
      els.localVideo.classList.add("screen-mode");
      els.localVideo.classList.remove("hidden");
    } else if (hasVideo && call.localStream) {
      els.localVideo.srcObject = call.localStream;
      els.localVideo.classList.remove("screen-mode");
      els.localVideo.classList.remove("hidden");
    } else {
      els.localVideo.classList.add("hidden");
      els.localVideo.srcObject = null;
    }
  }

  function updateRemoteVideoVisibility() {
    const hasRemoteVideo = !!(
      call.remoteStream &&
      call.remoteStream.getVideoTracks().some((t) => t.readyState === "live" && !t.muted)
    );
    els.remoteVideo.classList.toggle("hidden", !hasRemoteVideo);
    els.callVoiceStage.classList.toggle("hidden", hasRemoteVideo);
  }

  function setCallStatusText(text) {
    els.callTopStatus.textContent = text;
    els.callStageSub.textContent = text;
    els.callMiniTimer.textContent = text;
  }

  function showCallOverlayForPeer(peerId, statusText) {
    const peer = state.users.get(peerId) || { displayName: "Kullanıcı", avatarColor: "#00a884" };
    els.callTopName.textContent = peer.displayName;
    els.callStageName.textContent = peer.displayName;
    els.callMiniTitle.textContent = peer.displayName;
    els.callStageAvatar.style.background = peer.avatarColor || "#00a884";
    els.callStageAvatar.textContent = getInitials(peer.displayName);
    setCallStatusText(statusText);

    call.minimized = false;
    els.incomingCallModal.classList.add("hidden");
    els.callMiniBar.classList.add("hidden");
    els.callOverlay.classList.remove("hidden");
    updateCallControlsUI();
    updateRemoteVideoVisibility();
  }

  function startCallTimer() {
    if (call.timerInterval) return;
    call.connectedAt = Date.now();
    const tick = () => {
      const elapsed = Math.floor((Date.now() - call.connectedAt) / 1000);
      setCallStatusText(formatDuration(elapsed));
    };
    tick();
    call.timerInterval = setInterval(tick, 1000);
  }

  function createPeerConnection() {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    call.pc = pc;
    call.remoteStream = new MediaStream();
    els.remoteAudio.srcObject = call.remoteStream;
    els.remoteVideo.srcObject = call.remoteStream;

    if (call.localStream) {
      call.localStream.getTracks().forEach((track) => pc.addTrack(track, call.localStream));
    }

    pc.onicecandidate = (e) => {
      if (e.candidate && call.peerUserId && call.callId) {
        wsSend({
          type: "webrtc_ice",
          targetUserId: call.peerUserId,
          callId: call.callId,
          candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate
        });
      }
    };

    pc.ontrack = (e) => {
      const streams = e.streams;
      if (streams && streams[0]) {
        streams[0].getTracks().forEach((t) => {
          if (!call.remoteStream.getTracks().some((x) => x.id === t.id)) {
            call.remoteStream.addTrack(t);
          }
        });
      } else if (e.track) {
        call.remoteStream.addTrack(e.track);
      }
      if (e.track && e.track.kind === "video") {
        e.track.onmute = updateRemoteVideoVisibility;
        e.track.onunmute = updateRemoteVideoVisibility;
        e.track.onended = updateRemoteVideoVisibility;
      }
      els.remoteAudio.play().catch(() => {});
      els.remoteVideo.play().catch(() => {});
      updateRemoteVideoVisibility();
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "connected") {
        call.status = "active";
        stopCallTones();
        if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
        startCallTimer();
      } else if (st === "failed" || st === "disconnected") {
        if (call.status === "active" || call.status === "connecting") {
          showToast("Görüşme bağlantısı kesildi.", "error");
          endCall(true);
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      if ((pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") && call.status !== "active") {
        call.status = "active";
        stopCallTones();
        if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
        startCallTimer();
      }
    };

    return pc;
  }

  async function flushPendingIce() {
    if (!call.pc || !call.pc.remoteDescription) return;
    while (call.pendingIce.length > 0) {
      const cand = call.pendingIce.shift();
      try { await call.pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (_) { }
    }
  }

  function logCallSummaryMessage(peerId, summaryText) {
    if (!state.me || !peerId || !summaryText) return;
    wsSend({
      type: "send_message",
      conversationId: makeDmId(state.me.id, peerId),
      recipientId: peerId,
      text: summaryText
    });
  }

  async function startCall(targetUserId, callType) {
    if (!state.me || !targetUserId || targetUserId === state.me.id) return;
    if (call.status !== "idle") {
      showToast("Zaten aktif bir görüşmedesiniz.", "error");
      return;
    }
    if (!state.onlineIds.has(targetUserId)) {
      showToast("Kullanıcı şu an çevrimdışı.", "error");
      return;
    }

    call.status = "outgoing";
    call.callId = "c_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
    call.peerUserId = targetUserId;
    call.callType = callType === "video" ? "video" : "audio";
    call.isInitiator = true;
    call.micMuted = false;
    call.camOff = call.callType !== "video";
    call.pendingIce = [];
    call.connectedAt = 0;

    showCallOverlayForPeer(targetUserId, call.callType === "video" ? "Görüntülü aranıyor..." : "Sesli aranıyor...");
    call.localStream = await acquireLocalMedia(call.callType === "video");
    if (call.status !== "outgoing") {
      cleanupCallResources();
      return;
    }
    if (!call.localStream || call.localStream.getVideoTracks().length === 0) {
      call.camOff = true;
    }
    updateCallControlsUI();

    wsSend({
      type: "call_invite",
      targetUserId: targetUserId,
      callId: call.callId,
      callType: call.callType
    });

    playTonePattern("outgoing");

    call.ringTimeout = setTimeout(() => {
      if (call.status === "outgoing") {
        const icon = call.callType === "video" ? "📹" : "📞";
        const label = call.callType === "video" ? "Cevapsız görüntülü arama" : "Cevapsız sesli arama";
        logCallSummaryMessage(call.peerUserId, `${icon} ${label}`);
        showToast("Arama yanıtlanmadı.");
        endCall(true);
      }
    }, 45000);
  }

  async function acceptIncomingCall() {
    if (call.status !== "incoming") return;
    stopCallTones();
    if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }

    call.status = "connecting";
    call.micMuted = false;
    call.camOff = call.callType !== "video";
    showCallOverlayForPeer(call.peerUserId, "Bağlanıyor...");

    call.localStream = await acquireLocalMedia(call.callType === "video");
    if (call.status !== "connecting") {
      cleanupCallResources();
      return;
    }
    if (!call.localStream || call.localStream.getVideoTracks().length === 0) {
      call.camOff = true;
    }
    updateCallControlsUI();
    createPeerConnection();

    wsSend({
      type: "call_accept",
      targetUserId: call.peerUserId,
      callId: call.callId
    });
  }

  function rejectIncomingCall(reason) {
    if (call.status !== "incoming") return;
    wsSend({
      type: "call_reject",
      targetUserId: call.peerUserId,
      callId: call.callId,
      reason: reason || "declined"
    });
    cleanupCallResources();
  }

  function endCall(notifyPeer) {
    const peerId = call.peerUserId;
    const callId = call.callId;
    const wasInitiator = call.isInitiator;
    const wasConnected = call.connectedAt > 0;
    const durationSec = wasConnected ? Math.floor((Date.now() - call.connectedAt) / 1000) : 0;
    const typeLabel = call.callType === "video" ? "📹 Görüntülü arama" : "📞 Sesli arama";

    if (notifyPeer && peerId && callId) {
      wsSend({ type: "call_end", targetUserId: peerId, callId: callId });
    }
    if (wasInitiator && wasConnected && peerId) {
      logCallSummaryMessage(peerId, `${typeLabel} • ${formatDuration(durationSec)}`);
    }

    cleanupCallResources();
  }

  function cleanupCallResources() {
    stopCallTones();
    if (call.timerInterval) { clearInterval(call.timerInterval); call.timerInterval = null; }
    if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }

    if (call.pc) {
      try { call.pc.close(); } catch (_) { }
      call.pc = null;
    }
    if (call.localStream) {
      call.localStream.getTracks().forEach((t) => t.stop());
      call.localStream = null;
    }
    if (call.screenStream) {
      call.screenStream.getTracks().forEach((t) => t.stop());
      call.screenStream = null;
    }
    call.remoteStream = null;
    call.pendingIce = [];
    call.status = "idle";
    call.callId = null;
    call.peerUserId = null;
    call.connectedAt = 0;
    call.minimized = false;

    els.remoteVideo.srcObject = null;
    els.remoteAudio.srcObject = null;
    els.localVideo.srcObject = null;
    els.incomingCallModal.classList.add("hidden");
    els.callOverlay.classList.add("hidden");
    els.callMiniBar.classList.add("hidden");
  }

  async function toggleCallMute() {
    if (!call.localStream) return;
    const audioTracks = call.localStream.getAudioTracks();
    if (audioTracks.length === 0) {
      showToast("Mikrofon bulunamadı.", "error");
      return;
    }
    call.micMuted = !call.micMuted;
    audioTracks.forEach((t) => { t.enabled = !call.micMuted; });
    updateCallControlsUI();
  }

  async function toggleCallCamera() {
    if (call.screenStream) {
      stopScreenShare();
      return;
    }
    const videoTracks = call.localStream ? call.localStream.getVideoTracks() : [];
    if (videoTracks.length > 0) {
      call.camOff = !call.camOff;
      videoTracks.forEach((t) => { t.enabled = !call.camOff; });
      updateCallControlsUI();
      return;
    }

    // Started as audio-only; try enabling camera mid-call
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      const camTrack = camStream.getVideoTracks()[0];
      if (!call.localStream) call.localStream = new MediaStream();
      call.localStream.addTrack(camTrack);
      call.camOff = false;
      if (call.pc) {
        const sender = call.pc.getSenders().find((s) => s.track && s.track.kind === "video");
        if (sender) {
          await sender.replaceTrack(camTrack);
        } else {
          call.pc.addTrack(camTrack, call.localStream);
          const offer = await call.pc.createOffer();
          await call.pc.setLocalDescription(offer);
          wsSend({ type: "webrtc_offer", targetUserId: call.peerUserId, callId: call.callId, sdp: offer });
        }
      }
      updateCallControlsUI();
    } catch (_) {
      showToast("Kamera açılamadı.", "error");
    }
  }

  async function toggleScreenShare() {
    if (call.screenStream) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      showToast("Tarayıcınız ekran paylaşımını desteklemiyor.", "error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = stream.getVideoTracks()[0];
      call.screenStream = stream;
      screenTrack.onended = () => stopScreenShare();

      if (call.pc) {
        const sender = call.pc.getSenders().find((s) => s.track && s.track.kind === "video");
        if (sender) {
          await sender.replaceTrack(screenTrack);
        } else {
          call.pc.addTrack(screenTrack, stream);
          const offer = await call.pc.createOffer();
          await call.pc.setLocalDescription(offer);
          wsSend({ type: "webrtc_offer", targetUserId: call.peerUserId, callId: call.callId, sdp: offer });
        }
      }
      updateCallControlsUI();
    } catch (_) { }
  }

  async function stopScreenShare() {
    if (!call.screenStream) return;
    call.screenStream.getTracks().forEach((t) => t.stop());
    call.screenStream = null;
    if (call.pc) {
      const camTrack = call.localStream && call.localStream.getVideoTracks()[0];
      const sender = call.pc.getSenders().find((s) => s.track && s.track.kind === "video");
      if (sender) {
        try { await sender.replaceTrack(camTrack || null); } catch (_) { }
      }
    }
    updateCallControlsUI();
  }

  async function handleCallSignal(evt) {
    switch (evt.type) {
      case "call_invite": {
        if (call.status !== "idle") {
          wsSend({ type: "call_reject", targetUserId: evt.fromUserId, callId: evt.callId, reason: "busy" });
          return;
        }
        call.status = "incoming";
        call.callId = evt.callId;
        call.peerUserId = evt.fromUserId;
        call.callType = evt.callType === "video" ? "video" : "audio";
        call.isInitiator = false;
        call.pendingIce = [];
        call.connectedAt = 0;

        const caller = state.users.get(evt.fromUserId) || { displayName: "Bir kullanıcı", avatarColor: "#00a884" };
        els.incomingCallAvatar.style.background = caller.avatarColor || "#00a884";
        els.incomingCallAvatar.textContent = getInitials(caller.displayName);
        els.incomingCallName.textContent = caller.displayName;
        els.incomingCallType.textContent = call.callType === "video" ? "Gelen Görüntülü Arama..." : "Gelen Sesli Arama...";
        els.incomingCallModal.classList.remove("hidden");
        playTonePattern("incoming");
        break;
      }

      case "call_accept": {
        if (call.status !== "outgoing" || evt.callId !== call.callId) return;
        stopCallTones();
        if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
        call.status = "connecting";
        setCallStatusText("Bağlanıyor...");
        const pc = createPeerConnection();
        try {
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true
          });
          await pc.setLocalDescription(offer);
          wsSend({
            type: "webrtc_offer",
            targetUserId: call.peerUserId,
            callId: call.callId,
            sdp: offer
          });
        } catch (err) {
          showToast("Bağlantı başlatılamadı.", "error");
          endCall(true);
        }
        break;
      }

      case "call_reject": {
        if (evt.callId !== call.callId) return;
        const msg = evt.reason === "busy" ? "Kullanıcı başka bir görüşmede." : "Arama reddedildi.";
        if (call.isInitiator && call.peerUserId) {
          const icon = call.callType === "video" ? "📹" : "📞";
          logCallSummaryMessage(call.peerUserId, `${icon} ${msg}`);
        }
        showToast(msg, "error");
        cleanupCallResources();
        break;
      }

      case "call_end": {
        if (evt.callId && call.callId && evt.callId !== call.callId) return;
        if (call.status !== "idle") {
          showToast("Görüşme sonlandırıldı.");
          cleanupCallResources();
        }
        break;
      }

      case "call_error": {
        showToast(evt.message || "Arama yapılamadı.", "error");
        if (call.status === "outgoing") cleanupCallResources();
        break;
      }

      case "webrtc_offer": {
        if (evt.callId !== call.callId || !evt.sdp) return;
        if (!call.pc) createPeerConnection();
        try {
          await call.pc.setRemoteDescription(new RTCSessionDescription(evt.sdp));
          await flushPendingIce();
          const answer = await call.pc.createAnswer();
          await call.pc.setLocalDescription(answer);
          wsSend({
            type: "webrtc_answer",
            targetUserId: call.peerUserId,
            callId: call.callId,
            sdp: answer
          });
        } catch (_) {
          showToast("Görüşme bağlantısı kurulamadı.", "error");
          endCall(true);
        }
        break;
      }

      case "webrtc_answer": {
        if (evt.callId !== call.callId || !evt.sdp || !call.pc) return;
        try {
          await call.pc.setRemoteDescription(new RTCSessionDescription(evt.sdp));
          await flushPendingIce();
        } catch (_) { }
        break;
      }

      case "webrtc_ice": {
        if (evt.callId !== call.callId || !evt.candidate) return;
        if (call.pc && call.pc.remoteDescription) {
          try { await call.pc.addIceCandidate(new RTCIceCandidate(evt.candidate)); } catch (_) { }
        } else {
          call.pendingIce.push(evt.candidate);
        }
        break;
      }
    }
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
    els.btnOpenProfile.addEventListener("click", () => {
      if (state.me && state.me.role === "admin") switchMainView("account");
    });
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

    const openAddContactModal = () => {
      els.addContactUsername.value = "";
      els.addContactError.classList.add("hidden");
      els.addContactError.textContent = "";
      els.addContactModal.classList.remove("hidden");
      setTimeout(() => els.addContactUsername.focus(), 50);
    };
    const closeAddContactModal = () => els.addContactModal.classList.add("hidden");

    els.btnOpenAddContact.addEventListener("click", openAddContactModal);
    els.btnEmptyAddContact.addEventListener("click", openAddContactModal);
    els.btnCloseAddContact.addEventListener("click", closeAddContactModal);
    els.btnCancelAddContact.addEventListener("click", closeAddContactModal);
    els.addContactModal.addEventListener("click", (e) => { if (e.target === els.addContactModal) closeAddContactModal(); });
    els.btnCopyMyHandle.addEventListener("click", copyMyHandle);
    els.btnModalCopyHandle.addEventListener("click", copyMyHandle);

    els.addContactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      els.addContactError.classList.add("hidden");
      const raw = els.addContactUsername.value.trim().replace(/^@+/, "");
      if (!raw) return;
      try {
        const res = await api("/api/contacts", {
          method: "POST",
          body: { username: raw }
        });
        if (res.user) {
          state.users.set(res.user.id, res.user);
          if (res.user.online) state.onlineIds.add(res.user.id);
        }
        if (state.me) state.me.contactIds = res.contactIds || [];
        closeAddContactModal();
        showToast(`${res.user.displayName} kişilerine eklendi!`, "success");
        renderSidebar();
        openConversation(makeDmId(state.me.id, res.user.id));
      } catch (err) {
        els.addContactError.textContent = err.message;
        els.addContactError.classList.remove("hidden");
      }
    });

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
            role: "user",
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

    // Call buttons
    els.btnVoiceCall.addEventListener("click", () => {
      const otherId = getOtherUserId(state.activeConvId);
      if (otherId) startCall(otherId, "audio");
    });
    els.btnVideoCall.addEventListener("click", () => {
      const otherId = getOtherUserId(state.activeConvId);
      if (otherId) startCall(otherId, "video");
    });
    els.btnAcceptCall.addEventListener("click", acceptIncomingCall);
    els.btnRejectCall.addEventListener("click", () => rejectIncomingCall("declined"));
    els.btnCallHangup.addEventListener("click", () => endCall(true));
    els.btnCallMiniHangup.addEventListener("click", () => endCall(true));
    els.btnCallMute.addEventListener("click", toggleCallMute);
    els.btnCallCam.addEventListener("click", toggleCallCamera);
    els.btnCallScreen.addEventListener("click", toggleScreenShare);

    const minimizeCall = () => {
      call.minimized = true;
      els.callOverlay.classList.add("hidden");
      els.callMiniBar.classList.remove("hidden");
    };
    const expandCall = () => {
      call.minimized = false;
      els.callMiniBar.classList.add("hidden");
      els.callOverlay.classList.remove("hidden");
    };
    els.btnCallMinimize.addEventListener("click", minimizeCall);
    els.btnCallExpand.addEventListener("click", expandCall);
    els.btnCallMiniExpand.addEventListener("click", expandCall);

    window.addEventListener("beforeunload", () => {
      if (call.status !== "idle" && call.peerUserId && call.callId) {
        wsSend({ type: "call_end", targetUserId: call.peerUserId, callId: call.callId });
      }
    });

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
