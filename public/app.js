(function () {
  "use strict";

  const AVATAR_COLORS = [
    "#00a884", "#6366f1", "#ec4899", "#f59e0b",
    "#3b82f6", "#8b5cf6", "#14b8a6", "#ef4444"
  ];

  const EMOJIS = [
    "😀", "😂", "🥰", "😎", "🤔", "😢", "🥳", "❤️",
    "👍", "👏", "🙌", "🔥", "✨", "🎉", "💯", "🙏",
    "💪", "👀", "☕", "🚀", "📸", "🌟", "🍕", "🏆"
  ];

  const isMultiTab = new URLSearchParams(window.location.search).get("multi") === "1";

  const defaultServerUrl = (window.SOHBET_DEFAULT_SERVER_URL || "").trim().replace(/\/+$/, "");

  const state = {
    serverUrl: (localStorage.getItem("sohbet_server_url") || defaultServerUrl).replace(/\/+$/, ""),
    token: null,
    me: null,
    users: new Map(),
    onlineIds: new Set(),
    conversations: new Map(),
    messages: new Map(),
    typing: new Map(),
    activeTab: "chats",       // chats | contacts | calls | account | admin
    activeConvId: null,
    searchQuery: "",
    soundEnabled: localStorage.getItem("sohbet_sound") !== "off",
    theme: localStorage.getItem("sohbet_theme") || "dark",
    selectedRegColor: AVATAR_COLORS[0],
    selectedAccColor: AVATAR_COLORS[0],
    selectedAdmColor: AVATAR_COLORS[1],
    pendingImageData: "",
    deferredInstallPrompt: null,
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
    chatScreen: $("chat-screen"),
    infoSheet: $("info-sheet"),
    infoSheetBody: $("info-sheet-body"),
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
    serverUrlInput: $("server-url-input"),
    btnSaveServerUrl: $("btn-save-server-url"),

    installBanner: $("install-banner"),
    btnPwaInstall: $("btn-pwa-install"),
    btnPwaDismiss: $("btn-pwa-dismiss"),
    connBanner: $("conn-banner"),
    topbarTitle: $("topbar-title"),
    meRoleBadge: $("me-role-badge"),
    btnToggleSearch: $("btn-toggle-search"),
    topbarSearchWrap: $("topbar-search-wrap"),
    sidebarSearch: $("sidebar-search-input"),
    btnCloseSearch: $("btn-close-search"),
    btnSecondAccount: $("btn-second-account"),
    btnTheme: $("btn-theme"),
    iconSun: $("icon-sun"),
    iconMoon: $("icon-moon"),
    btnLogout: $("btn-logout"),

    meAvatar: $("me-avatar"),
    meName: $("me-name"),
    meHandle: $("me-handle"),
    btnCopyMyHandle: $("btn-copy-my-handle"),

    chatsList: $("chats-list"),
    contactsList: $("contacts-list"),
    callsList: $("calls-list"),
    fabAddContact: $("fab-add-contact"),
    badgeTotalUnread: $("badge-total-unread"),
    bnavAccount: $("bnav-account"),
    bnavAdmin: $("bnav-admin"),

    btnChatBack: $("btn-chat-back"),
    btnChatInfo: $("btn-chat-info"),
    btnInfoBack: $("btn-info-back"),
    chatAvatar: $("chat-avatar"),
    chatTitle: $("chat-title"),
    chatSubtitle: $("chat-subtitle"),
    btnVideoCall: $("btn-video-call"),
    btnVoiceCall: $("btn-voice-call"),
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

    // Account Tab
    accStatSent: $("acc-stat-sent"),
    accStatRecv: $("acc-stat-recv"),
    accStatDms: $("acc-stat-dms"),
    accStatSessions: $("acc-stat-sessions"),
    accountProfileForm: $("account-profile-form"),
    accDisplayName: $("acc-displayname"),
    accBio: $("acc-bio"),
    accColors: $("acc-colors"),
    accountPasswordForm: $("account-password-form"),
    pwdCurrent: $("pwd-current"),
    pwdNew: $("pwd-new"),
    pwdConfirm: $("pwd-confirm"),
    btnRevokeOtherSessions: $("btn-revoke-other-sessions"),
    sessionsList: $("sessions-list"),
    blockedList: $("blocked-list"),
    accBtnSound: $("acc-btn-sound"),

    // Admin Tab
    admStatUsers: $("adm-stat-users"),
    admStatOnline: $("adm-stat-online"),
    admStatBanned: $("adm-stat-banned"),
    admStatMessages: $("adm-stat-messages"),
    btnAdminAddUser: $("btn-admin-add-user"),
    btnAdminRefresh: $("btn-admin-refresh"),
    adminUsersList: $("admin-users-list"),

    // Modals
    addContactModal: $("add-contact-modal"),
    btnCloseAddContact: $("btn-close-add-contact"),
    addContactForm: $("add-contact-form"),
    addContactUsername: $("add-contact-username"),
    addContactError: $("add-contact-error"),
    modalMyHandle: $("modal-my-handle"),
    btnModalCopyHandle: $("btn-modal-copy-handle"),

    adminAddModal: $("admin-add-modal"),
    btnCloseAdminAdd: $("btn-close-admin-add"),
    adminAddForm: $("admin-add-form"),
    admNewDisplayName: $("adm-new-displayname"),
    admNewUsername: $("adm-new-username"),
    admNewPassword: $("adm-new-password"),
    admNewColors: $("adm-new-colors"),

    // Call UI
    callMiniBar: $("call-mini-bar"),
    btnCallExpand: $("btn-call-expand"),
    callMiniTitle: $("call-mini-title"),
    callMiniTimer: $("call-mini-timer"),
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
    btnCallFlip: $("btn-call-flip"),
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
    btnCallHangup: $("btn-call-hangup"),

    lightboxModal: $("lightbox-modal"),
    lightboxImg: $("lightbox-img"),
    btnCloseLightbox: $("btn-close-lightbox"),
    toastContainer: $("toast-container")
  };

  // ================= BASE URL & STORAGE =================
  function getApiUrl(path) {
    return (state.serverUrl || "") + path;
  }

  function getWsUrl(token) {
    if (state.serverUrl) {
      const u = new URL(state.serverUrl);
      const proto = u.protocol === "https:" ? "wss:" : "ws:";
      return `${proto}//${u.host}/ws?token=${encodeURIComponent(token)}`;
    }
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${location.host}/ws?token=${encodeURIComponent(token)}`;
  }

  function loadStoredToken() {
    if (isMultiTab) return sessionStorage.getItem("sohbet_mobil_token");
    return sessionStorage.getItem("sohbet_mobil_token") || localStorage.getItem("sohbet_mobil_token");
  }
  function saveStoredToken(token, remember) {
    if (isMultiTab || !remember) sessionStorage.setItem("sohbet_mobil_token", token);
    else { localStorage.setItem("sohbet_mobil_token", token); sessionStorage.removeItem("sohbet_mobil_token"); }
  }
  function clearStoredToken() {
    sessionStorage.removeItem("sohbet_mobil_token");
    if (!isMultiTab) localStorage.removeItem("sohbet_mobil_token");
  }

  // ================= UTILITIES =================
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function formatMessageText(text) {
    return escapeHtml(text).replace(/(https?:\/\/[^\s<]+)/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  }

  function getInitials(name) {
    const clean = (name || "?").trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : clean.slice(0, 2).toUpperCase();
  }

  function makeDmId(u1, u2) { return u1 <= u2 ? `dm:${u1}:${u2}` : `dm:${u2}:${u1}`; }
  function getOtherUserId(convId) {
    if (!convId || !convId.startsWith("dm:") || !state.me) return null;
    const p = convId.split(":");
    return p.length === 3 ? (p[1] === state.me.id ? p[2] : p[1]) : null;
  }

  function isContact(id) { return !!(state.me && Array.isArray(state.me.contactIds) && state.me.contactIds.includes(id)); }
  function isBlocked(id) { return !!(state.me && Array.isArray(state.me.blockedUserIds) && state.me.blockedUserIds.includes(id)); }

  function formatTime(ms) { return ms ? new Date(ms).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : ""; }
  function formatDateTime(ms) { return ms ? new Date(ms).toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"; }
  function formatRelativeTime(ms) {
    if (!ms) return "";
    const d = new Date(ms), now = new Date();
    if (d.toDateString() === now.toDateString()) return formatTime(ms);
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Dün";
    return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit" });
  }
  function formatDateHeader(ms) {
    const d = new Date(ms), now = new Date();
    if (d.toDateString() === now.toDateString()) return "Bugün";
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Dün";
    return d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  }
  function formatLastSeen(ms) {
    if (!ms) return "Çevrimdışı";
    if (Date.now() - ms < 60000) return "az önce görüldü";
    const d = new Date(ms), now = new Date();
    if (d.toDateString() === now.toDateString()) return `son görülme ${formatTime(ms)}`;
    return `son görülme ${d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}`;
  }

  function showToast(message, type) {
    const div = document.createElement("div");
    div.className = "toast" + (type ? " " + type : "");
    div.textContent = message;
    els.toastContainer.appendChild(div);
    setTimeout(() => { div.style.opacity = "0"; div.style.transition = "opacity 0.25s"; setTimeout(() => div.remove(), 260); }, 3000);
  }

  function playNotificationSound() {
    if (!state.soundEnabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC(), osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.23);
    } catch (_) { }
  }

  function copyMyHandle() {
    if (!state.me) return;
    const h = "@" + state.me.username;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(h).then(() => showToast("Kopyalandı: " + h, "success")).catch(() => showToast(h));
    } else showToast(h);
  }

  async function api(path, options) {
    const opts = Object.assign({ method: "GET", headers: {} }, options || {});
    if (state.token) opts.headers["Authorization"] = "Bearer " + state.token;
    if (opts.body && typeof opts.body === "object") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(getApiUrl(path), opts);
    let data = {};
    try { data = await res.json(); } catch (_) { }
    if (!res.ok) {
      const err = new Error(data.error || "Bir hata oluştu.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("sohbet_theme", theme);
    els.iconSun.classList.toggle("hidden", theme === "light");
    els.iconMoon.classList.toggle("hidden", theme === "dark");
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", theme === "dark" ? "#111b21" : "#ffffff");
  }

  function renderColorSwatches(container, selected, onSelect) {
    container.innerHTML = "";
    AVATAR_COLORS.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch" + (c.toLowerCase() === (selected || "").toLowerCase() ? " selected" : "");
      b.style.background = c;
      b.addEventListener("click", () => { onSelect(c); renderColorSwatches(container, c, onSelect); });
      container.appendChild(b);
    });
  }

  // ================= NAVIGATION (MOBILE TABS & SCREENS) =================
  const TAB_TITLES = {
    chats: "Sohbet",
    contacts: "Kişilerim",
    calls: "Aramalar",
    account: "Kullanıcı Paneli",
    admin: "Yönetim Paneli"
  };

  function switchTab(tab) {
    const isAdmin = !!(state.me && state.me.role === "admin");
    if ((tab === "account" || tab === "admin") && !isAdmin) return;
    state.activeTab = tab;
    els.topbarTitle.textContent = TAB_TITLES[tab] || "Sohbet";

    document.querySelectorAll("[data-mtab]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-mtab") === tab);
    });
    ["chats", "contacts", "calls", "account", "admin"].forEach((t) => {
      $("tabview-" + t).classList.toggle("hidden", t !== tab);
    });

    els.fabAddContact.classList.toggle("hidden", tab !== "chats" && tab !== "contacts");

    if (tab === "chats") renderChatsList();
    else if (tab === "contacts") renderContactsList();
    else if (tab === "calls") renderCallsList();
    else if (tab === "account") loadAccountPanel();
    else if (tab === "admin") loadAdminPanel();
  }

  function closeChatScreen() {
    if (state.isCurrentlyTyping && state.activeConvId) sendTyping(false);
    state.activeConvId = null;
    els.infoSheet.classList.add("hidden");
    els.chatScreen.classList.add("hidden");
    els.emojiPopover.classList.add("hidden");
    renderChatsList();
  }

  // ================= AUTH =================
  function showAuthError(msg) {
    els.authError.textContent = msg || "";
    els.authError.classList.toggle("hidden", !msg);
  }

  function showAuthView() {
    if (call.status !== "idle") endCall(true);
    disconnectWebSocket();
    state.me = null;
    state.activeConvId = null;
    els.chatScreen.classList.add("hidden");
    els.infoSheet.classList.add("hidden");
    els.appView.classList.add("hidden");
    els.authView.classList.remove("hidden");
  }

  async function enterApp() {
    els.authView.classList.add("hidden");
    els.appView.classList.remove("hidden");
    renderMeHeader();
    await loadInitialData();
    switchTab("chats");
    connectWebSocket();
  }

  async function loadInitialData() {
    const [usersRes, convsRes] = await Promise.all([api("/api/users"), api("/api/conversations")]);
    state.users.clear();
    (usersRes.users || []).forEach((u) => {
      state.users.set(u.id, u);
      if (state.me && u.id === state.me.id) state.me = Object.assign({}, state.me, u);
    });
    state.onlineIds = new Set(usersRes.onlineUserIds || []);
    state.conversations.clear();
    (convsRes.conversations || []).forEach((c) => {
      state.conversations.set(c.conversationId, { lastMessage: c.lastMessage, unreadCount: c.unreadCount || 0 });
    });
    renderMeHeader();
    renderChatsList();
    renderContactsList();
    updateUnreadBadge();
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
    const ws = new WebSocket(getWsUrl(state.token));
    state.ws = ws;

    ws.onopen = () => {
      state.wsReconnectDelay = 1000;
      els.connBanner.classList.add("hidden");
      state.wsPingTimer = setInterval(() => wsSend({ type: "ping" }), 25000);
      if (state.activeConvId) wsSend({ type: "mark_read", conversationId: state.activeConvId });
    };

    ws.onmessage = (ev) => { try { handleWsEvent(JSON.parse(ev.data)); } catch (_) { } };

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
      case "connected":
        state.onlineIds = new Set(evt.onlineUserIds || []);
        state.users.forEach((u) => { u.online = state.onlineIds.has(u.id); });
        renderChatsList(); renderContactsList(); renderChatHeader();
        break;
      case "presence":
        if (evt.online) state.onlineIds.add(evt.userId);
        else state.onlineIds.delete(evt.userId);
        if (state.users.has(evt.userId)) {
          const u = state.users.get(evt.userId);
          u.online = !!evt.online;
          if (evt.lastSeen) u.lastSeen = evt.lastSeen;
        }
        renderChatsList(); renderContactsList(); renderChatHeader();
        break;
      case "user_registered":
        if (state.activeTab === "admin") loadAdminPanel();
        break;
      case "user_updated":
        if (evt.user) {
          if (state.users.has(evt.user.id)) state.users.set(evt.user.id, Object.assign({}, state.users.get(evt.user.id), evt.user));
          if (state.me && evt.user.id === state.me.id) {
            state.me = Object.assign({}, state.me, evt.user, {
              blockedUserIds: state.me.blockedUserIds || [],
              contactIds: state.me.contactIds || []
            });
            renderMeHeader();
          }
          renderChatsList(); renderContactsList(); renderChatHeader();
        }
        break;
      case "user_deleted":
        if (evt.userId) {
          state.users.delete(evt.userId);
          state.onlineIds.delete(evt.userId);
          if (state.activeConvId && getOtherUserId(state.activeConvId) === evt.userId) closeChatScreen();
          renderChatsList(); renderContactsList();
          if (state.activeTab === "admin") loadAdminPanel();
        }
        break;
      case "account_banned":
      case "account_deleted":
        clearStoredToken(); state.token = null; showAuthView();
        showAuthError(evt.message || "Oturumunuz sonlandırıldı.");
        break;
      case "new_message": {
        const msg = evt.message;
        if (!msg) return;
        if (evt.senderUser && evt.senderUser.id) {
          state.users.set(evt.senderUser.id, Object.assign({}, state.users.get(evt.senderUser.id) || {}, evt.senderUser));
          if (evt.senderUser.online) state.onlineIds.add(evt.senderUser.id);
        }
        const convId = msg.conversationId;
        if (state.messages.has(convId)) {
          const list = state.messages.get(convId);
          if (!list.some((m) => m.id === msg.id)) list.push(msg);
        }
        const tSet = state.typing.get(convId);
        if (tSet) tSet.delete(msg.senderId);

        const isMine = state.me && msg.senderId === state.me.id;
        const isOpen = state.activeConvId === convId && !els.chatScreen.classList.contains("hidden");
        const sum = state.conversations.get(convId) || { lastMessage: null, unreadCount: 0 };
        sum.lastMessage = msg;
        if (!isMine && (!isOpen || document.hidden)) sum.unreadCount = (sum.unreadCount || 0) + 1;
        state.conversations.set(convId, sum);

        if (!isMine) playNotificationSound();
        if (isOpen) {
          renderMessages(true);
          renderTypingBar();
          if (!isMine && !document.hidden) wsSend({ type: "mark_read", conversationId: convId });
        }
        renderChatsList();
        if (state.activeTab === "calls") renderCallsList();
        updateUnreadBadge();
        break;
      }
      case "message_deleted": {
        const list = state.messages.get(evt.conversationId);
        if (list) {
          const m = list.find((x) => x.id === evt.messageId);
          if (m) { m.deleted = true; m.text = ""; m.imageData = ""; }
        }
        const sum = state.conversations.get(evt.conversationId);
        if (sum && sum.lastMessage && sum.lastMessage.id === evt.messageId) {
          sum.lastMessage.deleted = true; sum.lastMessage.text = ""; sum.lastMessage.imageData = "";
        }
        if (state.activeConvId === evt.conversationId) renderMessages(false);
        renderChatsList();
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
          const sum = state.conversations.get(evt.conversationId);
          if (sum) sum.unreadCount = 0;
          renderChatsList(); updateUnreadBadge();
        }
        if (state.activeConvId === evt.conversationId) renderMessages(false);
        break;
      }
      case "typing": {
        if (!evt.conversationId || !evt.userId) return;
        let set = state.typing.get(evt.conversationId);
        if (!set) { set = new Set(); state.typing.set(evt.conversationId, set); }
        if (evt.isTyping) set.add(evt.userId); else set.delete(evt.userId);
        if (state.activeConvId === evt.conversationId) renderTypingBar();
        renderChatsList();
        break;
      }
      case "error":
        if (evt.message) showToast(evt.message, "error");
        break;
      case "call_invite":
      case "call_accept":
      case "call_reject":
      case "call_end":
      case "call_error":
      case "webrtc_offer":
      case "webrtc_answer":
      case "webrtc_ice":
        handleCallSignal(evt);
        break;
    }
  }

  // ================= RENDERING =================
  function renderMeHeader() {
    if (!state.me) return;
    els.meAvatar.style.background = state.me.avatarColor || "#00a884";
    els.meAvatar.textContent = getInitials(state.me.displayName);
    els.meName.textContent = state.me.displayName;
    els.meHandle.textContent = "@" + state.me.username;
    els.modalMyHandle.textContent = "@" + state.me.username;
    const isAdmin = state.me.role === "admin";
    els.meRoleBadge.classList.toggle("hidden", !isAdmin);
    els.bnavAccount.classList.toggle("hidden", !isAdmin);
    els.bnavAdmin.classList.toggle("hidden", !isAdmin);
  }

  function updateUnreadBadge() {
    let total = 0;
    state.conversations.forEach((c) => { total += (c.unreadCount || 0); });
    els.badgeTotalUnread.textContent = total > 99 ? "99+" : String(total);
    els.badgeTotalUnread.classList.toggle("hidden", total === 0);
    document.title = total > 0 ? `(${total}) Sohbet` : "Sohbet Mobil";
  }

  function previewMsg(m) {
    if (!m) return "Mesajlaşmaya başla";
    if (m.deleted) return "🚫 Mesaj silindi";
    const p = state.me && m.senderId === state.me.id ? "Sen: " : "";
    if (m.imageData && !m.text) return p + "📷 Fotoğraf";
    if (m.imageData) return p + "📷 " + m.text;
    return p + m.text;
  }

  function renderChatsList() {
    const q = state.searchQuery.trim().toLowerCase();
    const others = Array.from(state.users.values()).filter((u) => (!state.me || u.id !== state.me.id) && !u.banned);
    const items = others
      .map((u) => {
        const convId = makeDmId(state.me.id, u.id);
        const sum = state.conversations.get(convId) || { lastMessage: null, unreadCount: 0 };
        return { u, convId, sum };
      })
      .filter((x) => isContact(x.u.id) || !!x.sum.lastMessage)
      .filter((x) => !q || x.u.displayName.toLowerCase().includes(q) || x.u.username.toLowerCase().includes(q))
      .sort((a, b) => (b.sum.lastMessage ? b.sum.lastMessage.createdAt : 0) - (a.sum.lastMessage ? a.sum.lastMessage.createdAt : 0));

    els.chatsList.innerHTML = "";
    if (items.length === 0) {
      els.chatsList.innerHTML = `<div class="list-empty">
        <div>Henüz sohbetin yok.<br/>Sağ alttaki yeşil <strong>+</strong> butonundan arkadaşının <strong>@kullanıcıadını</strong> ekleyerek başla!</div>
        <button id="btn-empty-add-inline" class="btn-primary" type="button">+ Kişi Ekle</button>
      </div>`;
      const btn = $("btn-empty-add-inline");
      if (btn) btn.addEventListener("click", openAddContactModal);
      return;
    }

    items.forEach(({ u, convId, sum }) => {
      const online = state.onlineIds.has(u.id);
      const tSet = state.typing.get(convId);
      const isTyping = tSet && tSet.has(u.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "conv-item";
      btn.innerHTML = `
        <div class="avatar" style="background:${escapeHtml(u.avatarColor || "#00a884")}">
          ${escapeHtml(getInitials(u.displayName))}
          <span class="status-dot ${online ? "online" : ""}"></span>
        </div>
        <div class="conv-body">
          <div class="conv-top">
            <span class="conv-name">${escapeHtml(u.displayName)}</span>
            <span class="conv-time">${sum.lastMessage ? formatRelativeTime(sum.lastMessage.createdAt) : ""}</span>
          </div>
          <div class="conv-bottom">
            <span class="conv-preview ${isTyping ? "typing" : ""}">
              ${isTyping ? "yazıyor..." : escapeHtml(previewMsg(sum.lastMessage))}
            </span>
            ${sum.unreadCount > 0 ? `<span class="pill-badge">${sum.unreadCount}</span>` : ""}
          </div>
        </div>
      `;
      btn.addEventListener("click", () => openConversation(convId));
      els.chatsList.appendChild(btn);
    });
  }

  function renderContactsList() {
    const q = state.searchQuery.trim().toLowerCase();
    const saved = Array.from(state.users.values())
      .filter((u) => (!state.me || u.id !== state.me.id) && !u.banned && isContact(u.id))
      .filter((u) => !q || u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
      .sort((a, b) => (state.onlineIds.has(b.id) ? 1 : 0) - (state.onlineIds.has(a.id) ? 1 : 0) || a.displayName.localeCompare(b.displayName, "tr"));

    els.contactsList.innerHTML = "";
    if (saved.length === 0) {
      els.contactsList.innerHTML = `<div class="list-empty">Kişi listen boş. Sağ alttaki yeşil <strong>+</strong> butonuyla arkadaş ekle.</div>`;
      return;
    }

    saved.forEach((u) => {
      const online = state.onlineIds.has(u.id);
      const row = document.createElement("div");
      row.className = "call-log-row";
      row.innerHTML = `
        <div class="avatar sm" style="background:${escapeHtml(u.avatarColor || "#00a884")};cursor:pointer">
          ${escapeHtml(getInitials(u.displayName))}
          <span class="status-dot ${online ? "online" : ""}"></span>
        </div>
        <div class="call-log-meta" style="cursor:pointer">
          <div class="call-log-name">${escapeHtml(u.displayName)}</div>
          <div class="call-log-sub">${online ? "Çevrimiçi" : "@" + escapeHtml(u.username)}</div>
        </div>
        <div class="call-log-btns">
          <button class="icon-btn sm accent-icon" data-call-a type="button" title="Sesli Ara">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
          </button>
          <button class="icon-btn sm accent-icon" data-call-v type="button" title="Görüntülü Ara">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
          </button>
        </div>
      `;
      row.children[0].addEventListener("click", () => openConversation(makeDmId(state.me.id, u.id)));
      row.children[1].addEventListener("click", () => openConversation(makeDmId(state.me.id, u.id)));
      row.querySelector("[data-call-a]").addEventListener("click", () => startCall(u.id, "audio"));
      row.querySelector("[data-call-v]").addEventListener("click", () => startCall(u.id, "video"));
      els.contactsList.appendChild(row);
    });
  }

  function renderCallsList() {
    const logs = [];
    state.conversations.forEach((sum, convId) => {
      const msgs = state.messages.get(convId) || (sum.lastMessage ? [sum.lastMessage] : []);
      msgs.forEach((m) => {
        if (!m.deleted && m.text && (m.text.startsWith("📞") || m.text.startsWith("📹"))) {
          const otherId = getOtherUserId(convId);
          const other = state.users.get(otherId);
          if (other) logs.push({ msg: m, user: other });
        }
      });
    });
    logs.sort((a, b) => b.msg.createdAt - a.msg.createdAt);

    els.callsList.innerHTML = "";
    if (logs.length === 0) {
      els.callsList.innerHTML = `<div class="list-empty">Henüz arama geçmişi yok.<br/>Kişilerim sekmesinden veya bir sohbet içinden sesli ya da görüntülü arama başlatabilirsin.</div>`;
      return;
    }

    logs.slice(0, 30).forEach(({ msg, user }) => {
      const isVideo = msg.text.startsWith("📹");
      const row = document.createElement("div");
      row.className = "call-log-row";
      row.innerHTML = `
        <div class="avatar sm" style="background:${escapeHtml(user.avatarColor || "#00a884")}">${escapeHtml(getInitials(user.displayName))}</div>
        <div class="call-log-meta">
          <div class="call-log-name">${escapeHtml(user.displayName)}</div>
          <div class="call-log-sub">${escapeHtml(msg.text)} • ${formatDateTime(msg.createdAt)}</div>
        </div>
        <button class="icon-btn sm accent-icon" type="button" title="Tekrar Ara">
          ${isVideo
            ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>`
            : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>`}
        </button>
      `;
      row.querySelector("button").addEventListener("click", () => startCall(user.id, isVideo ? "video" : "audio"));
      els.callsList.appendChild(row);
    });
  }

  // ================= CHAT SCREEN =================
  async function openConversation(convId) {
    state.activeConvId = convId;
    els.infoSheet.classList.add("hidden");
    els.chatScreen.classList.remove("hidden");
    try { history.pushState({ view: "chat" }, ""); } catch (_) { }

    renderChatHeader();
    renderTypingBar();

    try {
      const res = await api(`/api/messages?conversationId=${encodeURIComponent(convId)}`);
      state.messages.set(convId, res.messages || []);
    } catch (err) {
      showToast(err.message, "error");
    }

    if (state.activeConvId === convId) {
      renderMessages(true);
      const sum = state.conversations.get(convId);
      if (sum) sum.unreadCount = 0;
      wsSend({ type: "mark_read", conversationId: convId });
      renderChatsList();
      updateUnreadBadge();
    }
  }

  function renderChatHeader() {
    if (!state.activeConvId) return;
    const other = state.users.get(getOtherUserId(state.activeConvId));
    if (!other) return;
    const online = state.onlineIds.has(other.id);
    els.chatAvatar.style.background = other.avatarColor || "#00a884";
    els.chatAvatar.innerHTML = `${escapeHtml(getInitials(other.displayName))}<span class="status-dot ${online ? "online" : ""}"></span>`;
    els.chatTitle.textContent = other.displayName;
    els.chatSubtitle.textContent = online ? "çevrimiçi" : formatLastSeen(other.lastSeen);
    els.chatSubtitle.classList.toggle("online", online);
  }

  function renderTypingBar() {
    if (!state.activeConvId) { els.typingBar.classList.add("hidden"); return; }
    const set = state.typing.get(state.activeConvId);
    const hasOther = set && Array.from(set).some((id) => !state.me || id !== state.me.id);
    els.typingBar.classList.toggle("hidden", !hasOther);
  }

  function renderMessages(scrollBottom) {
    const convId = state.activeConvId;
    if (!convId) return;
    const msgs = state.messages.get(convId) || [];
    const otherId = getOtherUserId(convId);
    els.messagesList.innerHTML = "";

    if (msgs.length === 0) {
      els.messagesList.innerHTML = `<div class="list-empty">Henüz mesaj yok. İlk mesajı gönder!</div>`;
      return;
    }

    let lastDate = "";
    msgs.forEach((m) => {
      const ds = formatDateHeader(m.createdAt);
      if (ds !== lastDate) {
        lastDate = ds;
        const div = document.createElement("div");
        div.className = "date-divider";
        div.innerHTML = `<span>${escapeHtml(ds)}</span>`;
        els.messagesList.appendChild(div);
      }

      const isMine = state.me && m.senderId === state.me.id;
      const canDel = !m.deleted && (isMine || (state.me && state.me.role === "admin"));
      const row = document.createElement("div");
      row.className = "msg-row " + (isMine ? "me" : "other");

      const bubble = document.createElement("div");
      bubble.className = "msg-bubble" + (m.deleted ? " deleted" : "");

      if (m.deleted) {
        bubble.textContent = "🚫 Bu mesaj silindi";
      } else {
        if (m.imageData && /^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(m.imageData)) {
          const img = document.createElement("img");
          img.src = m.imageData;
          img.className = "msg-image";
          img.addEventListener("click", () => { els.lightboxImg.src = m.imageData; els.lightboxModal.classList.remove("hidden"); });
          bubble.appendChild(img);
        }
        if (m.text) {
          const sp = document.createElement("span");
          sp.innerHTML = formatMessageText(m.text);
          bubble.appendChild(sp);
        }
      }

      const meta = document.createElement("span");
      meta.className = "msg-meta";
      let tick = "";
      if (isMine && !m.deleted) {
        const read = Array.isArray(m.readBy) && otherId && m.readBy.includes(otherId);
        tick = `<span class="msg-tick ${read ? "read" : ""}">${read ? "✓✓" : "✓"}</span>`;
      }
      meta.innerHTML = `${escapeHtml(formatTime(m.createdAt))}${tick}`;
      bubble.appendChild(meta);
      row.appendChild(bubble);

      if (canDel) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "msg-del-btn";
        del.title = "Sil";
        del.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path></svg>`;
        del.addEventListener("click", () => wsSend({ type: "delete_message", messageId: m.id }));
        row.appendChild(del);
      }

      els.messagesList.appendChild(row);
    });

    if (scrollBottom) els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
  }

  function openInfoSheet() {
    if (!state.activeConvId) return;
    const other = state.users.get(getOtherUserId(state.activeConvId));
    if (!other) return;
    const online = state.onlineIds.has(other.id);
    const saved = isContact(other.id);
    const blocked = isBlocked(other.id);
    const imgs = (state.messages.get(state.activeConvId) || [])
      .filter((m) => !m.deleted && m.imageData && /^data:image\//.test(m.imageData))
      .slice(-6).reverse();

    els.infoSheetBody.innerHTML = `
      <div class="info-hero">
        <div class="avatar xl" style="background:${escapeHtml(other.avatarColor || "#00a884")}">
          ${escapeHtml(getInitials(other.displayName))}
          <span class="status-dot ${online ? "online" : ""}"></span>
        </div>
        <strong style="font-size:20px">${escapeHtml(other.displayName)}</strong>
        <span style="color:var(--text-muted);font-size:13.5px">@${escapeHtml(other.username)}</span>
        <span style="color:${online ? "var(--online)" : "var(--text-muted)"};font-size:13px">${online ? "Çevrimiçi" : formatLastSeen(other.lastSeen)}</span>
        ${other.bio ? `<p style="font-size:13px;color:var(--text-muted);margin-top:4px">${escapeHtml(other.bio)}</p>` : ""}
      </div>
      <div class="info-call-grid">
        <button id="isheet-call-audio" class="info-call-btn" type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
          <span>Sesli Ara</span>
        </button>
        <button id="isheet-call-video" class="info-call-btn" type="button">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
          <span>Görüntülü Ara</span>
        </button>
      </div>
      <button id="isheet-toggle-contact" class="${saved ? "btn-secondary" : "btn-primary"} full" type="button">
        ${saved ? "Kişilerimden Çıkar" : "+ Kişilerime Ekle"}
      </button>
      ${state.me.role === "admin" ? `<button id="isheet-toggle-block" class="${blocked ? "btn-secondary" : "btn-danger-outline"} full" type="button">${blocked ? "Engeli Kaldır" : "Kullanıcıyı Engelle"}</button>` : ""}
      ${imgs.length > 0 ? `<div class="m-card"><h3>Paylaşılan Fotoğraflar (${imgs.length})</h3><div id="isheet-media" class="media-grid"></div></div>` : ""}
    `;

    $("isheet-call-audio").addEventListener("click", () => { els.infoSheet.classList.add("hidden"); startCall(other.id, "audio"); });
    $("isheet-call-video").addEventListener("click", () => { els.infoSheet.classList.add("hidden"); startCall(other.id, "video"); });
    $("isheet-toggle-contact").addEventListener("click", async () => {
      try {
        if (saved) {
          const r = await api(`/api/contacts/${encodeURIComponent(other.id)}`, { method: "DELETE" });
          state.me.contactIds = r.contactIds || [];
          showToast("Kişilerinden çıkarıldı.");
        } else {
          const r = await api("/api/contacts", { method: "POST", body: { username: other.username } });
          state.me.contactIds = r.contactIds || [];
          showToast("Kişilerine eklendi!", "success");
        }
        renderChatsList(); renderContactsList(); openInfoSheet();
      } catch (err) { showToast(err.message, "error"); }
    });
    const blkBtn = $("isheet-toggle-block");
    if (blkBtn) {
      blkBtn.addEventListener("click", async () => {
        try {
          const r = await api(`/api/account/block/${encodeURIComponent(other.id)}`, { method: blocked ? "DELETE" : "POST" });
          state.me.blockedUserIds = r.blockedUserIds || [];
          showToast(blocked ? "Engel kaldırıldı." : "Kullanıcı engellendi.", "success");
          openInfoSheet();
        } catch (err) { showToast(err.message, "error"); }
      });
    }
    const mg = $("isheet-media");
    if (mg) {
      imgs.forEach((m) => {
        const im = document.createElement("img");
        im.src = m.imageData; im.className = "media-thumb";
        im.addEventListener("click", () => { els.lightboxImg.src = m.imageData; els.lightboxModal.classList.remove("hidden"); });
        mg.appendChild(im);
      });
    }

    els.infoSheet.classList.remove("hidden");
  }

  // ================= OWNER PANELS =================
  async function loadAccountPanel() {
    try {
      const data = await api("/api/account/overview");
      const st = data.stats || {};
      els.accStatSent.textContent = String(st.totalMessagesSent || 0);
      els.accStatRecv.textContent = String(st.totalMessagesReceived || 0);
      els.accStatDms.textContent = String(st.dmConversationsCount || 0);
      els.accStatSessions.textContent = String(st.activeSessionsCount || 1);
      els.accDisplayName.value = state.me.displayName || "";
      els.accBio.value = state.me.bio || "";
      state.selectedAccColor = state.me.avatarColor || AVATAR_COLORS[0];
      renderColorSwatches(els.accColors, state.selectedAccColor, (c) => { state.selectedAccColor = c; });
      els.accBtnSound.textContent = state.soundEnabled ? "Açık" : "Kapalı";

      els.sessionsList.innerHTML = "";
      (data.sessions || []).forEach((s) => {
        const div = document.createElement("div");
        div.className = "m-row-card";
        div.innerHTML = `<div class="m-row-left"><div><div class="m-row-title">${escapeHtml(s.userAgent)} ${s.isCurrent ? "• Bu Cihaz" : ""}</div><div class="m-row-sub">${formatDateTime(s.createdAt)}</div></div></div>`;
        if (!s.isCurrent) {
          const b = document.createElement("button");
          b.className = "btn-danger-outline btn-xs"; b.textContent = "Kapat";
          b.addEventListener("click", async () => { await api(`/api/account/sessions/${encodeURIComponent(s.id)}`, { method: "DELETE" }); loadAccountPanel(); });
          div.appendChild(b);
        }
        els.sessionsList.appendChild(div);
      });

      els.blockedList.innerHTML = "";
      const bl = data.blockedUsers || [];
      if (bl.length === 0) els.blockedList.innerHTML = `<div class="m-row-sub">Engellenen kimse yok.</div>`;
      bl.forEach((u) => {
        const div = document.createElement("div");
        div.className = "m-row-card";
        div.innerHTML = `<div class="m-row-left"><div><div class="m-row-title">${escapeHtml(u.displayName)}</div><div class="m-row-sub">@${escapeHtml(u.username)}</div></div></div>`;
        const b = document.createElement("button");
        b.className = "btn-secondary btn-xs"; b.textContent = "Kaldır";
        b.addEventListener("click", async () => { await api(`/api/account/block/${encodeURIComponent(u.id)}`, { method: "DELETE" }); loadAccountPanel(); });
        div.appendChild(b);
        els.blockedList.appendChild(div);
      });
    } catch (err) { showToast(err.message, "error"); }
  }

  async function loadAdminPanel() {
    try {
      const data = await api("/api/admin/overview");
      const st = data.stats || {};
      els.admStatUsers.textContent = String(st.totalUsers || 0);
      els.admStatOnline.textContent = String(st.onlineUsers || 0);
      els.admStatBanned.textContent = String(st.bannedUsers || 0);
      els.admStatMessages.textContent = String(st.totalMessages || 0);

      els.adminUsersList.innerHTML = "";
      (data.users || []).forEach((u) => {
        const isMe = state.me && u.id === state.me.id;
        const card = document.createElement("div");
        card.className = "m-row-card";
        card.innerHTML = `
          <div class="m-row-left">
            <div class="avatar sm" style="background:${escapeHtml(u.avatarColor || "#00a884")}">${escapeHtml(getInitials(u.displayName))}</div>
            <div>
              <div class="m-row-title">${escapeHtml(u.displayName)} ${isMe ? "(Sen)" : ""}</div>
              <div class="m-row-sub">@${escapeHtml(u.username)} • ${u.banned ? "Yasaklı" : (u.online ? "Çevrimiçi" : "Çevrimdışı")} • ${u.messageCount || 0} mesaj</div>
            </div>
          </div>
          <div class="m-row-actions"></div>
        `;
        const act = card.querySelector(".m-row-actions");
        if (!isMe) {
          const dm = document.createElement("button");
          dm.className = "btn-secondary btn-xs"; dm.textContent = "Mesaj";
          dm.addEventListener("click", () => { state.users.set(u.id, u); openConversation(makeDmId(state.me.id, u.id)); });
          act.appendChild(dm);

          const ban = document.createElement("button");
          ban.className = u.banned ? "btn-secondary btn-xs" : "btn-danger-outline btn-xs";
          ban.textContent = u.banned ? "Aç" : "Yasakla";
          ban.addEventListener("click", async () => {
            await api(`/api/admin/users/${encodeURIComponent(u.id)}/ban`, { method: "PUT", body: { banned: !u.banned } });
            loadAdminPanel();
          });
          act.appendChild(ban);

          const del = document.createElement("button");
          del.className = "btn-danger-outline btn-xs"; del.textContent = "Sil";
          del.addEventListener("click", async () => {
            if (!confirm(`@${u.username} silinsin mi?`)) return;
            await api(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: "DELETE" });
            loadAdminPanel();
          });
          act.appendChild(del);
        }
        els.adminUsersList.appendChild(card);
      });
    } catch (err) { showToast(err.message, "error"); }
  }

  // ================= COMPOSER =================
  function sendTyping(flag) {
    if (!state.activeConvId || state.isCurrentlyTyping === flag) return;
    state.isCurrentlyTyping = flag;
    wsSend({ type: "typing", conversationId: state.activeConvId, isTyping: flag });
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
    els.messageInput.style.height = "auto";
    state.pendingImageData = "";
    els.fileInput.value = "";
    els.imagePreviewBar.classList.add("hidden");
    sendTyping(false);

    if (!wsSend(payload)) {
      try { await api("/api/messages", { method: "POST", body: payload }); }
      catch (err) { showToast(err.message, "error"); }
    }
  }

  // ================= WEBRTC MOBILE CALLING (WITH FRONT/REAR FLIP) =================
  const RTC_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" }
    ]
  };

  const call = {
    status: "idle",
    callId: null,
    peerUserId: null,
    callType: "audio",
    isInitiator: false,
    facingMode: "user",
    pc: null,
    localStream: null,
    remoteStream: null,
    pendingIce: [],
    micMuted: false,
    camOff: false,
    connectedAt: 0,
    timerInterval: null,
    ringTimeout: null,
    ringtoneInterval: null
  };

  function formatDuration(s) {
    const n = Math.max(0, Math.floor(s));
    return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  }

  function stopCallTones() {
    if (call.ringtoneInterval) { clearInterval(call.ringtoneInterval); call.ringtoneInterval = null; }
  }

  function playTonePattern(kind) {
    stopCallTones();
    if (!state.soundEnabled) return;
    const once = () => {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC(), now = ctx.currentTime;
        if (kind === "incoming") {
          [523.25, 659.25, 783.99].forEach((f, i) => {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.frequency.setValueAtTime(f, now + i * 0.14);
            g.gain.setValueAtTime(0.08, now + i * 0.14);
            g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.18);
            o.connect(g); g.connect(ctx.destination);
            o.start(now + i * 0.14); o.stop(now + i * 0.14 + 0.19);
          });
        } else {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.setValueAtTime(425, now);
          g.gain.setValueAtTime(0.045, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
          o.connect(g); g.connect(ctx.destination);
          o.start(now); o.stop(now + 0.68);
        }
      } catch (_) { }
    };
    once();
    call.ringtoneInterval = setInterval(once, kind === "incoming" ? 2100 : 2600);
  }

  async function acquireMedia(wantVideo) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Kamera/mikrofon için HTTPS bağlantısı gerekir.", "error");
      return null;
    }
    if (wantVideo) {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: call.facingMode } });
      } catch (_) {
        showToast("Kameraya erişilemedi; sesli arama devam ediyor.", "error");
      }
    }
    try { return await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); }
    catch (_) { showToast("Mikrofon bulunamadı — dinleme modundasınız.", "error"); return null; }
  }

  function updateCallUI() {
    els.btnCallMute.classList.toggle("active-off", call.micMuted);
    els.iconMicOn.classList.toggle("hidden", call.micMuted);
    els.iconMicOff.classList.toggle("hidden", !call.micMuted);

    const hasVid = !!(call.localStream && call.localStream.getVideoTracks().length > 0 && !call.camOff);
    els.btnCallCam.classList.toggle("active-off", !hasVid);
    els.iconCamOn.classList.toggle("hidden", !hasVid);
    els.iconCamOff.classList.toggle("hidden", hasVid);
    els.btnCallFlip.classList.toggle("hidden", !hasVid);

    if (hasVid) {
      els.localVideo.srcObject = call.localStream;
      els.localVideo.classList.toggle("rear-cam", call.facingMode === "environment");
      els.localVideo.classList.remove("hidden");
    } else {
      els.localVideo.classList.add("hidden");
      els.localVideo.srcObject = null;
    }
  }

  function updateRemoteVideoUI() {
    const has = !!(call.remoteStream && call.remoteStream.getVideoTracks().some((t) => t.readyState === "live" && !t.muted));
    els.remoteVideo.classList.toggle("hidden", !has);
    els.callVoiceStage.classList.toggle("hidden", has);
  }

  function setCallStatus(txt) {
    els.callTopStatus.textContent = txt;
    els.callStageSub.textContent = txt;
    els.callMiniTimer.textContent = txt;
  }

  function openCallOverlay(peerId, txt) {
    const peer = state.users.get(peerId) || { displayName: "Kullanıcı", avatarColor: "#00a884" };
    els.callTopName.textContent = peer.displayName;
    els.callStageName.textContent = peer.displayName;
    els.callMiniTitle.textContent = peer.displayName;
    els.callStageAvatar.style.background = peer.avatarColor || "#00a884";
    els.callStageAvatar.textContent = getInitials(peer.displayName);
    setCallStatus(txt);
    els.incomingCallModal.classList.add("hidden");
    els.callMiniBar.classList.add("hidden");
    els.callOverlay.classList.remove("hidden");
    updateCallUI();
    updateRemoteVideoUI();
  }

  function startCallTimer() {
    if (call.timerInterval) return;
    call.connectedAt = Date.now();
    const tick = () => setCallStatus(formatDuration((Date.now() - call.connectedAt) / 1000));
    tick();
    call.timerInterval = setInterval(tick, 1000);
  }

  function createPeerConnection() {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    call.pc = pc;
    call.remoteStream = new MediaStream();
    els.remoteAudio.srcObject = call.remoteStream;
    els.remoteVideo.srcObject = call.remoteStream;
    if (call.localStream) call.localStream.getTracks().forEach((t) => pc.addTrack(t, call.localStream));

    pc.onicecandidate = (e) => {
      if (e.candidate && call.peerUserId && call.callId) {
        wsSend({ type: "webrtc_ice", targetUserId: call.peerUserId, callId: call.callId, candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate });
      }
    };
    pc.ontrack = (e) => {
      const s = e.streams && e.streams[0];
      if (s) s.getTracks().forEach((t) => { if (!call.remoteStream.getTracks().some((x) => x.id === t.id)) call.remoteStream.addTrack(t); });
      else if (e.track) call.remoteStream.addTrack(e.track);
      if (e.track && e.track.kind === "video") {
        e.track.onmute = updateRemoteVideoUI; e.track.onunmute = updateRemoteVideoUI; e.track.onended = updateRemoteVideoUI;
      }
      els.remoteAudio.play().catch(() => {});
      els.remoteVideo.play().catch(() => {});
      updateRemoteVideoUI();
    };
    const onConn = () => {
      if (pc.connectionState === "connected" || pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
        call.status = "active"; stopCallTones();
        if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
        startCallTimer();
      } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        if (call.status === "active" || call.status === "connecting") endCall(true);
      }
    };
    pc.onconnectionstatechange = onConn;
    pc.oniceconnectionstatechange = onConn;
    return pc;
  }

  async function flushIce() {
    if (!call.pc || !call.pc.remoteDescription) return;
    while (call.pendingIce.length > 0) {
      try { await call.pc.addIceCandidate(new RTCIceCandidate(call.pendingIce.shift())); } catch (_) { }
    }
  }

  function logCallMsg(peerId, txt) {
    if (state.me && peerId) wsSend({ type: "send_message", conversationId: makeDmId(state.me.id, peerId), recipientId: peerId, text: txt });
  }

  async function startCall(targetId, callType) {
    if (!state.me || !targetId || call.status !== "idle") return;
    if (!state.onlineIds.has(targetId)) { showToast("Kullanıcı şu an çevrimdışı.", "error"); return; }

    call.status = "outgoing";
    call.callId = "c_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
    call.peerUserId = targetId;
    call.callType = callType === "video" ? "video" : "audio";
    call.isInitiator = true;
    call.facingMode = "user";
    call.micMuted = false;
    call.camOff = call.callType !== "video";
    call.pendingIce = [];
    call.connectedAt = 0;

    openCallOverlay(targetId, call.callType === "video" ? "Görüntülü aranıyor..." : "Sesli aranıyor...");
    call.localStream = await acquireMedia(call.callType === "video");
    if (call.status !== "outgoing") { cleanupCall(); return; }
    if (!call.localStream || call.localStream.getVideoTracks().length === 0) call.camOff = true;
    updateCallUI();

    wsSend({ type: "call_invite", targetUserId: targetId, callId: call.callId, callType: call.callType });
    playTonePattern("outgoing");
    call.ringTimeout = setTimeout(() => {
      if (call.status === "outgoing") {
        logCallMsg(call.peerUserId, call.callType === "video" ? "📹 Cevapsız görüntülü arama" : "📞 Cevapsız sesli arama");
        showToast("Arama yanıtlanmadı.");
        endCall(true);
      }
    }, 45000);
  }

  async function acceptIncomingCall() {
    if (call.status !== "incoming") return;
    stopCallTones();
    call.status = "connecting";
    call.micMuted = false;
    call.facingMode = "user";
    call.camOff = call.callType !== "video";
    openCallOverlay(call.peerUserId, "Bağlanıyor...");
    call.localStream = await acquireMedia(call.callType === "video");
    if (call.status !== "connecting") { cleanupCall(); return; }
    if (!call.localStream || call.localStream.getVideoTracks().length === 0) call.camOff = true;
    updateCallUI();
    createPeerConnection();
    wsSend({ type: "call_accept", targetUserId: call.peerUserId, callId: call.callId });
  }

  function endCall(notify) {
    const peerId = call.peerUserId, cid = call.callId, init = call.isInitiator;
    const dur = call.connectedAt ? Math.floor((Date.now() - call.connectedAt) / 1000) : 0;
    const label = call.callType === "video" ? "📹 Görüntülü arama" : "📞 Sesli arama";
    if (notify && peerId && cid) wsSend({ type: "call_end", targetUserId: peerId, callId: cid });
    if (init && call.connectedAt && peerId) logCallMsg(peerId, `${label} • ${formatDuration(dur)}`);
    cleanupCall();
  }

  function cleanupCall() {
    stopCallTones();
    if (call.timerInterval) { clearInterval(call.timerInterval); call.timerInterval = null; }
    if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
    if (call.pc) { try { call.pc.close(); } catch (_) { } call.pc = null; }
    if (call.localStream) { call.localStream.getTracks().forEach((t) => t.stop()); call.localStream = null; }
    call.remoteStream = null; call.pendingIce = []; call.status = "idle"; call.callId = null; call.peerUserId = null; call.connectedAt = 0;
    els.remoteVideo.srcObject = null; els.remoteAudio.srcObject = null; els.localVideo.srcObject = null;
    els.incomingCallModal.classList.add("hidden"); els.callOverlay.classList.add("hidden"); els.callMiniBar.classList.add("hidden");
  }

  async function flipCamera() {
    if (!call.localStream) return;
    const nextFacing = call.facingMode === "user" ? "environment" : "user";
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextFacing } });
      const newTrack = s.getVideoTracks()[0];
      call.localStream.getVideoTracks().forEach((t) => { t.stop(); call.localStream.removeTrack(t); });
      call.localStream.addTrack(newTrack);
      call.facingMode = nextFacing;
      if (call.pc) {
        const sender = call.pc.getSenders().find((x) => x.track && x.track.kind === "video");
        if (sender) await sender.replaceTrack(newTrack);
      }
      updateCallUI();
    } catch (_) {
      showToast("Diğer kamera bulunamadı.", "error");
    }
  }

  async function handleCallSignal(evt) {
    switch (evt.type) {
      case "call_invite": {
        if (call.status !== "idle") {
          wsSend({ type: "call_reject", targetUserId: evt.fromUserId, callId: evt.callId, reason: "busy" });
          return;
        }
        call.status = "incoming"; call.callId = evt.callId; call.peerUserId = evt.fromUserId;
        call.callType = evt.callType === "video" ? "video" : "audio"; call.isInitiator = false; call.pendingIce = []; call.connectedAt = 0;
        const c = state.users.get(evt.fromUserId) || { displayName: "Bir kullanıcı", avatarColor: "#00a884" };
        els.incomingCallAvatar.style.background = c.avatarColor || "#00a884";
        els.incomingCallAvatar.textContent = getInitials(c.displayName);
        els.incomingCallName.textContent = c.displayName;
        els.incomingCallType.textContent = call.callType === "video" ? "Gelen Görüntülü Arama..." : "Gelen Sesli Arama...";
        els.incomingCallModal.classList.remove("hidden");
        playTonePattern("incoming");
        break;
      }
      case "call_accept": {
        if (call.status !== "outgoing" || evt.callId !== call.callId) return;
        stopCallTones();
        if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
        call.status = "connecting"; setCallStatus("Bağlanıyor...");
        const pc = createPeerConnection();
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await pc.setLocalDescription(offer);
        wsSend({ type: "webrtc_offer", targetUserId: call.peerUserId, callId: call.callId, sdp: offer });
        break;
      }
      case "call_reject": {
        if (evt.callId !== call.callId) return;
        const msg = evt.reason === "busy" ? "Kullanıcı meşgul." : "Arama reddedildi.";
        if (call.isInitiator && call.peerUserId) logCallMsg(call.peerUserId, (call.callType === "video" ? "📹 " : "📞 ") + msg);
        showToast(msg, "error"); cleanupCall();
        break;
      }
      case "call_end":
        if (call.status !== "idle") { showToast("Görüşme sonlandırıldı."); cleanupCall(); }
        break;
      case "call_error":
        showToast(evt.message || "Arama yapılamadı.", "error");
        if (call.status === "outgoing") cleanupCall();
        break;
      case "webrtc_offer": {
        if (evt.callId !== call.callId || !evt.sdp) return;
        if (!call.pc) createPeerConnection();
        await call.pc.setRemoteDescription(new RTCSessionDescription(evt.sdp));
        await flushIce();
        const ans = await call.pc.createAnswer();
        await call.pc.setLocalDescription(ans);
        wsSend({ type: "webrtc_answer", targetUserId: call.peerUserId, callId: call.callId, sdp: ans });
        break;
      }
      case "webrtc_answer":
        if (evt.callId === call.callId && evt.sdp && call.pc) {
          await call.pc.setRemoteDescription(new RTCSessionDescription(evt.sdp));
          await flushIce();
        }
        break;
      case "webrtc_ice":
        if (evt.callId === call.callId && evt.candidate) {
          if (call.pc && call.pc.remoteDescription) { try { await call.pc.addIceCandidate(new RTCIceCandidate(evt.candidate)); } catch (_) { } }
          else call.pendingIce.push(evt.candidate);
        }
        break;
    }
  }

  // ================= MODALS & EVENTS =================
  function openAddContactModal() {
    els.addContactUsername.value = "";
    els.addContactError.classList.add("hidden");
    els.addContactModal.classList.remove("hidden");
    setTimeout(() => els.addContactUsername.focus(), 60);
  }

  function bindEvents() {
    els.tabLogin.addEventListener("click", () => { showAuthError(""); els.tabLogin.classList.add("active"); els.tabRegister.classList.remove("active"); els.loginForm.classList.remove("hidden"); els.registerForm.classList.add("hidden"); });
    els.tabRegister.addEventListener("click", () => { showAuthError(""); els.tabRegister.classList.add("active"); els.tabLogin.classList.remove("active"); els.registerForm.classList.remove("hidden"); els.loginForm.classList.add("hidden"); });

    els.serverUrlInput.value = state.serverUrl;
    els.btnSaveServerUrl.addEventListener("click", () => {
      state.serverUrl = els.serverUrlInput.value.trim().replace(/\/+$/, "");
      localStorage.setItem("sohbet_server_url", state.serverUrl);
      showToast(state.serverUrl ? "Sunucu kaydedildi: " + state.serverUrl : "Varsayılan sunucuya dönüldü.", "success");
    });

    els.loginForm.addEventListener("submit", async (e) => {
      e.preventDefault(); showAuthError("");
      try {
        const res = await api("/api/auth/login", { method: "POST", body: { username: els.loginUsername.value.trim(), password: els.loginPassword.value } });
        state.token = res.token; state.me = res.user;
        saveStoredToken(res.token, els.loginRemember.checked);
        els.loginPassword.value = "";
        await enterApp();
      } catch (err) { showAuthError(err.message); }
    });

    els.registerForm.addEventListener("submit", async (e) => {
      e.preventDefault(); showAuthError("");
      try {
        const res = await api("/api/auth/register", {
          method: "POST",
          body: { displayName: els.regDisplayName.value.trim(), username: els.regUsername.value.trim(), password: els.regPassword.value, avatarColor: state.selectedRegColor }
        });
        state.token = res.token; state.me = res.user;
        saveStoredToken(res.token, true);
        els.regPassword.value = "";
        showToast("Hesabın oluşturuldu!", "success");
        await enterApp();
      } catch (err) { showAuthError(err.message); }
    });

    els.btnLogout.addEventListener("click", async () => {
      try { await api("/api/auth/logout", { method: "POST" }); } catch (_) { }
      clearStoredToken(); state.token = null; showAuthView();
    });

    document.querySelectorAll("[data-mtab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-mtab")));
    });

    els.btnToggleSearch.addEventListener("click", () => {
      els.topbarSearchWrap.classList.toggle("hidden");
      if (!els.topbarSearchWrap.classList.contains("hidden")) els.sidebarSearch.focus();
      else { state.searchQuery = ""; els.sidebarSearch.value = ""; renderChatsList(); renderContactsList(); }
    });
    els.btnCloseSearch.addEventListener("click", () => {
      els.topbarSearchWrap.classList.add("hidden");
      state.searchQuery = ""; els.sidebarSearch.value = ""; renderChatsList(); renderContactsList();
    });
    els.sidebarSearch.addEventListener("input", () => {
      state.searchQuery = els.sidebarSearch.value;
      renderChatsList(); renderContactsList();
    });

    els.btnTheme.addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));
    els.btnSecondAccount.addEventListener("click", () => window.open("/?multi=1", "_blank"));
    els.btnCopyMyHandle.addEventListener("click", copyMyHandle);
    els.btnModalCopyHandle.addEventListener("click", copyMyHandle);

    els.fabAddContact.addEventListener("click", openAddContactModal);
    els.btnCloseAddContact.addEventListener("click", () => els.addContactModal.classList.add("hidden"));
    els.addContactModal.addEventListener("click", (e) => { if (e.target === els.addContactModal) els.addContactModal.classList.add("hidden"); });

    els.addContactForm.addEventListener("submit", async (e) => {
      e.preventDefault(); els.addContactError.classList.add("hidden");
      const raw = els.addContactUsername.value.trim().replace(/^@+/, "");
      if (!raw) return;
      try {
        const res = await api("/api/contacts", { method: "POST", body: { username: raw } });
        if (res.user) { state.users.set(res.user.id, res.user); if (res.user.online) state.onlineIds.add(res.user.id); }
        state.me.contactIds = res.contactIds || [];
        els.addContactModal.classList.add("hidden");
        showToast(`${res.user.displayName} eklendi!`, "success");
        renderChatsList(); renderContactsList();
        openConversation(makeDmId(state.me.id, res.user.id));
      } catch (err) {
        els.addContactError.textContent = err.message;
        els.addContactError.classList.remove("hidden");
      }
    });

    els.btnChatBack.addEventListener("click", closeChatScreen);
    els.btnChatInfo.addEventListener("click", openInfoSheet);
    els.btnInfoBack.addEventListener("click", () => els.infoSheet.classList.add("hidden"));

    // Android physical back button support
    window.addEventListener("popstate", () => {
      if (!els.infoSheet.classList.contains("hidden")) { els.infoSheet.classList.add("hidden"); return; }
      if (!els.chatScreen.classList.contains("hidden")) closeChatScreen();
    });

    // Composer
    els.composerForm.addEventListener("submit", (e) => { e.preventDefault(); sendMessage(); });
    els.messageInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
    els.messageInput.addEventListener("input", () => {
      els.messageInput.style.height = "auto";
      els.messageInput.style.height = Math.min(els.messageInput.scrollHeight, 110) + "px";
      if (els.messageInput.value.trim()) {
        sendTyping(true);
        clearTimeout(state.typingTimeout);
        state.typingTimeout = setTimeout(() => sendTyping(false), 2000);
      } else sendTyping(false);
    });

    els.btnAttach.addEventListener("click", () => els.fileInput.click());
    els.fileInput.addEventListener("change", () => {
      const f = els.fileInput.files && els.fileInput.files[0];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) { showToast("En fazla 2 MB fotoğraf seçebilirsin.", "error"); return; }
      const r = new FileReader();
      r.onload = () => {
        state.pendingImageData = r.result;
        els.imagePreviewThumb.src = r.result;
        els.imagePreviewName.textContent = f.name || "Fotoğraf";
        els.imagePreviewBar.classList.remove("hidden");
      };
      r.readAsDataURL(f);
    });
    els.btnRemoveImage.addEventListener("click", () => { state.pendingImageData = ""; els.fileInput.value = ""; els.imagePreviewBar.classList.add("hidden"); });

    EMOJIS.forEach((em) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "emoji-btn"; b.textContent = em;
      b.addEventListener("click", () => { els.messageInput.value += em; els.messageInput.focus(); });
      els.emojiPopover.appendChild(b);
    });
    els.btnEmoji.addEventListener("click", () => els.emojiPopover.classList.toggle("hidden"));

    // Account & Admin Forms
    els.accountProfileForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/me", { method: "PUT", body: { displayName: els.accDisplayName.value.trim(), bio: els.accBio.value.trim(), avatarColor: state.selectedAccColor } });
        state.me = res.user; renderMeHeader(); showToast("Profil güncellendi.", "success");
      } catch (err) { showToast(err.message, "error"); }
    });
    els.accountPasswordForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (els.pwdNew.value !== els.pwdConfirm.value) { showToast("Şifreler eşleşmiyor.", "error"); return; }
      try {
        await api("/api/account/password", { method: "PUT", body: { currentPassword: els.pwdCurrent.value, newPassword: els.pwdNew.value } });
        els.pwdCurrent.value = els.pwdNew.value = els.pwdConfirm.value = "";
        showToast("Şifre güncellendi.", "success");
      } catch (err) { showToast(err.message, "error"); }
    });
    els.btnRevokeOtherSessions.addEventListener("click", async () => {
      await api("/api/account/sessions/revoke-others", { method: "POST" });
      showToast("Diğer oturumlar kapatıldı.", "success"); loadAccountPanel();
    });
    els.accBtnSound.addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      localStorage.setItem("sohbet_sound", state.soundEnabled ? "on" : "off");
      els.accBtnSound.textContent = state.soundEnabled ? "Açık" : "Kapalı";
    });

    els.btnAdminRefresh.addEventListener("click", loadAdminPanel);
    els.btnAdminAddUser.addEventListener("click", () => {
      els.admNewDisplayName.value = els.admNewUsername.value = els.admNewPassword.value = "";
      renderColorSwatches(els.admNewColors, state.selectedAdmColor, (c) => { state.selectedAdmColor = c; });
      els.adminAddModal.classList.remove("hidden");
    });
    els.btnCloseAdminAdd.addEventListener("click", () => els.adminAddModal.classList.add("hidden"));
    els.adminAddForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api("/api/admin/users", {
          method: "POST",
          body: { displayName: els.admNewDisplayName.value.trim(), username: els.admNewUsername.value.trim(), password: els.admNewPassword.value, role: "user", avatarColor: state.selectedAdmColor }
        });
        els.adminAddModal.classList.add("hidden");
        showToast("Kullanıcı eklendi.", "success"); loadAdminPanel();
      } catch (err) { showToast(err.message, "error"); }
    });

    // Call Controls
    els.btnVoiceCall.addEventListener("click", () => { const id = getOtherUserId(state.activeConvId); if (id) startCall(id, "audio"); });
    els.btnVideoCall.addEventListener("click", () => { const id = getOtherUserId(state.activeConvId); if (id) startCall(id, "video"); });
    els.btnAcceptCall.addEventListener("click", acceptIncomingCall);
    els.btnRejectCall.addEventListener("click", () => {
      if (call.status === "incoming") wsSend({ type: "call_reject", targetUserId: call.peerUserId, callId: call.callId, reason: "declined" });
      cleanupCall();
    });
    els.btnCallHangup.addEventListener("click", () => endCall(true));
    els.btnCallMiniHangup.addEventListener("click", () => endCall(true));
    els.btnCallMute.addEventListener("click", () => {
      if (!call.localStream) return;
      call.micMuted = !call.micMuted;
      call.localStream.getAudioTracks().forEach((t) => { t.enabled = !call.micMuted; });
      updateCallUI();
    });
    els.btnCallCam.addEventListener("click", async () => {
      const vt = call.localStream ? call.localStream.getVideoTracks() : [];
      if (vt.length > 0) {
        call.camOff = !call.camOff;
        vt.forEach((t) => { t.enabled = !call.camOff; });
        updateCallUI();
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: call.facingMode } });
        const track = s.getVideoTracks()[0];
        if (!call.localStream) call.localStream = new MediaStream();
        call.localStream.addTrack(track);
        call.camOff = false;
        if (call.pc) {
          call.pc.addTrack(track, call.localStream);
          const off = await call.pc.createOffer();
          await call.pc.setLocalDescription(off);
          wsSend({ type: "webrtc_offer", targetUserId: call.peerUserId, callId: call.callId, sdp: off });
        }
        updateCallUI();
      } catch (_) { showToast("Kamera açılamadı.", "error"); }
    });
    els.btnCallFlip.addEventListener("click", flipCamera);
    els.btnCallMinimize.addEventListener("click", () => { els.callOverlay.classList.add("hidden"); els.callMiniBar.classList.remove("hidden"); });
    els.btnCallExpand.addEventListener("click", () => { els.callMiniBar.classList.add("hidden"); els.callOverlay.classList.remove("hidden"); });

    els.btnCloseLightbox.addEventListener("click", () => els.lightboxModal.classList.add("hidden"));
    els.lightboxModal.addEventListener("click", (e) => { if (e.target === els.lightboxModal) els.lightboxModal.classList.add("hidden"); });

    // PWA Install Banner
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      els.installBanner.classList.remove("hidden");
    });
    els.btnPwaInstall.addEventListener("click", async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      els.installBanner.classList.add("hidden");
    });
    els.btnPwaDismiss.addEventListener("click", () => els.installBanner.classList.add("hidden"));
  }

  // ================= BOOTSTRAP =================
  async function init() {
    applyTheme(state.theme);
    renderColorSwatches(els.regColors, state.selectedRegColor, (c) => { state.selectedRegColor = c; });
    if (isMultiTab) { els.multiTabBadge.classList.remove("hidden"); els.loginRemember.checked = false; }
    bindEvents();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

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
