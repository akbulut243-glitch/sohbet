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
    users: new Map(),           // userId -> user
    groups: new Map(),          // groupId -> group (with activeCall)
    onlineIds: new Set(),
    conversations: new Map(),   // convId -> { lastMessage, unreadCount }
    messages: new Map(),        // convId -> Message[]
    typing: new Map(),          // convId -> Set<userId>
    activeTab: "chats",
    activeConvId: null,
    searchQuery: "",
    soundEnabled: localStorage.getItem("sohbet_sound") !== "off",
    theme: localStorage.getItem("sohbet_theme") || "dark",
    selectedRegColor: AVATAR_COLORS[0],
    selectedAccColor: AVATAR_COLORS[0],
    selectedAdmColor: AVATAR_COLORS[1],
    selectedGrpColor: AVATAR_COLORS[0],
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
    tabAdminLogin: $("tab-admin-login"),
    authError: $("auth-error"),
    loginForm: $("login-form"),
    loginUsername: $("login-username"),
    loginPassword: $("login-password"),
    loginRemember: $("login-remember"),
    adminLoginForm: $("admin-login-form"),
    adminLoginUsername: $("admin-login-username"),
    adminLoginPassword: $("admin-login-password"),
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
    btnOpenCreateGroup: $("btn-open-create-group"),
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
    quickActionBar: $("quick-action-bar"),
    btnBarAddContact: $("btn-bar-add-contact"),
    btnBarCreateGroup: $("btn-bar-create-group"),

    chatsList: $("chats-list"),
    contactsList: $("contacts-list"),
    callsList: $("calls-list"),
    fabAddContact: $("fab-add-contact"),
    badgeTotalUnread: $("badge-total-unread"),
    bnavAccount: $("bnav-account"),
    panelModeBar: $("panel-mode-bar"),
    panelAdminSection: $("panel-admin-section"),
    panelPersonalSection: $("panel-personal-section"),

    btnChatBack: $("btn-chat-back"),
    btnChatInfo: $("btn-chat-info"),
    btnInfoBack: $("btn-info-back"),
    chatAvatar: $("chat-avatar"),
    chatTitle: $("chat-title"),
    chatSubtitle: $("chat-subtitle"),
    btnVideoCall: $("btn-video-call"),
    btnVoiceCall: $("btn-voice-call"),
    groupCallBanner: $("group-call-banner"),
    groupCallBannerText: $("group-call-banner-text"),
    btnJoinGroupCall: $("btn-join-group-call"),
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
    admStatGroups: $("adm-stat-groups"),
    admStatBannedSub: $("adm-stat-banned-sub"),
    admStatMessages: $("adm-stat-messages"),
    btnAdminAddUser: $("btn-admin-add-user"),
    btnAdminRefresh: $("btn-admin-refresh"),
    adminUserSearch: $("admin-user-search"),
    adminUsersList: $("admin-users-list"),
    adminGroupsList: $("admin-groups-list"),
    adminMsgSearch: $("admin-msg-search"),
    adminMessagesList: $("admin-messages-list"),
    adminBroadcastForm: $("admin-broadcast-form"),
    adminBroadcastText: $("admin-broadcast-text"),

    // Modals
    createGroupModal: $("create-group-modal"),
    btnCloseCreateGroup: $("btn-close-create-group"),
    createGroupForm: $("create-group-form"),
    grpName: $("grp-name"),
    grpDesc: $("grp-desc"),
    grpColors: $("grp-colors"),
    grpMemberPicker: $("grp-member-picker"),
    createGroupError: $("create-group-error"),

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
    remoteAudioPool: $("remote-audio-pool"),
    groupCallGrid: $("group-call-grid"),
    localVideo: $("local-video"),
    callVoiceStage: $("call-voice-stage"),
    callStageAvatar: $("call-stage-avatar"),
    callStageName: $("call-stage-name"),
    callStageSub: $("call-stage-sub"),
    callMicPill: $("call-mic-pill"),
    btnCallMute: $("btn-call-mute"),
    iconMicOn: $("icon-mic-on"),
    iconMicOff: $("icon-mic-off"),
    btnCallCam: $("btn-call-cam"),
    iconCamOn: $("icon-cam-on"),
    iconCamOff: $("icon-cam-off"),
    btnCallAudioFix: $("btn-call-audio-fix"),
    btnCallHangup: $("btn-call-hangup"),

    lightboxModal: $("lightbox-modal"),
    lightboxImg: $("lightbox-img"),
    btnCloseLightbox: $("btn-close-lightbox"),
    toastContainer: $("toast-container")
  };

  // ================= BASE URL & STORAGE =================
  function getApiUrl(path) { return (state.serverUrl || "") + path; }
  function getWsUrl(token) {
    if (state.serverUrl) {
      const u = new URL(state.serverUrl);
      return `${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}/ws?token=${encodeURIComponent(token)}`;
    }
    return `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws?token=${encodeURIComponent(token)}`;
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
  function isGroupConv(convId) { return !!(convId && convId.startsWith("grp:")); }
  function getGroupIdFromConv(convId) { return isGroupConv(convId) ? convId.slice(4) : null; }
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
    if (!state.soundEnabled || call.status !== "idle") return; // NEVER open AudioContext during an active call (iOS fix!)
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC(), osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.07, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.22);
      setTimeout(() => { try { ctx.close(); } catch (_) { } }, 350);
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
    if (!res.ok) { const err = new Error(data.error || "Bir hata oluştu."); err.status = res.status; throw err; }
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

  // ================= NAVIGATION =================
  const TAB_TITLES = { chats: "Sohbet", contacts: "Kişilerim", calls: "Aramalar", account: "Kullanıcı Paneli" };

  function setPanelMode(mode) {
    const isAdmin = !!(state.me && state.me.role === "admin");
    const effective = isAdmin && mode === "admin" ? "admin" : "personal";
    state.panelMode = effective;
    els.panelModeBar.classList.toggle("hidden", !isAdmin);
    els.panelAdminSection.classList.toggle("hidden", effective !== "admin");
    els.panelPersonalSection.classList.toggle("hidden", effective !== "personal");
    document.querySelectorAll("[data-pmode]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-pmode") === effective));
    if (effective === "admin") loadAdminPanel();
    else loadAccountPanel();
  }

  function switchTab(tab) {
    if (tab === "admin") tab = "account";
    state.activeTab = tab;
    els.topbarTitle.textContent = TAB_TITLES[tab] || "Sohbet";
    document.querySelectorAll("[data-mtab]").forEach((btn) => btn.classList.toggle("active", btn.getAttribute("data-mtab") === tab));
    ["chats", "contacts", "calls", "account"].forEach((t) => $("tabview-" + t).classList.toggle("hidden", t !== tab));
    els.fabAddContact.classList.toggle("hidden", tab !== "chats" && tab !== "contacts");
    els.quickActionBar.classList.toggle("hidden", tab !== "chats" && tab !== "contacts");
    if (tab === "chats") renderChatsList();
    else if (tab === "contacts") renderContactsList();
    else if (tab === "calls") renderCallsList();
    else if (tab === "account") {
      const isAdmin = !!(state.me && state.me.role === "admin");
      setPanelMode(isAdmin ? (state.panelMode || "admin") : "personal");
    }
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
  function showAuthError(msg) { els.authError.textContent = msg || ""; els.authError.classList.toggle("hidden", !msg); }
  function showAuthView() {
    if (call.status !== "idle") endCall(true);
    disconnectWebSocket();
    state.me = null; state.activeConvId = null;
    els.chatScreen.classList.add("hidden"); els.infoSheet.classList.add("hidden");
    els.appView.classList.add("hidden"); els.authView.classList.remove("hidden");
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
    const [usersRes, groupsRes, convsRes] = await Promise.all([
      api("/api/users"),
      api("/api/groups"),
      api("/api/conversations")
    ]);
    state.users.clear();
    (usersRes.users || []).forEach((u) => {
      state.users.set(u.id, u);
      if (state.me && u.id === state.me.id) state.me = Object.assign({}, state.me, u);
    });
    state.onlineIds = new Set(usersRes.onlineUserIds || []);

    state.groups.clear();
    (groupsRes.groups || []).forEach((g) => state.groups.set(g.id, g));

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
        state.wsReconnectTimer = setTimeout(() => { state.wsReconnectDelay = Math.min(state.wsReconnectDelay * 1.5, 10000); connectWebSocket(); }, state.wsReconnectDelay);
      }
    };
    ws.onerror = () => { try { ws.close(); } catch (_) { } };
  }

  function wsSend(obj) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) { state.ws.send(JSON.stringify(obj)); return true; }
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
        if (evt.online) state.onlineIds.add(evt.userId); else state.onlineIds.delete(evt.userId);
        if (state.users.has(evt.userId)) {
          const u = state.users.get(evt.userId); u.online = !!evt.online; if (evt.lastSeen) u.lastSeen = evt.lastSeen;
        }
        renderChatsList(); renderContactsList(); renderChatHeader();
        break;
      case "user_registered":
        if (state.activeTab === "account" && state.panelMode === "admin") loadAdminPanel();
        break;
      case "user_updated":
        if (evt.user) {
          if (state.users.has(evt.user.id)) state.users.set(evt.user.id, Object.assign({}, state.users.get(evt.user.id), evt.user));
          if (state.me && evt.user.id === state.me.id) {
            state.me = Object.assign({}, state.me, evt.user, { blockedUserIds: state.me.blockedUserIds || [], contactIds: state.me.contactIds || [] });
            renderMeHeader();
          }
          renderChatsList(); renderContactsList(); renderChatHeader();
        }
        break;
      case "user_deleted":
        if (evt.userId) {
          state.users.delete(evt.userId); state.onlineIds.delete(evt.userId);
          if (state.activeConvId && getOtherUserId(state.activeConvId) === evt.userId) closeChatScreen();
          renderChatsList(); renderContactsList();
          if (state.activeTab === "account" && state.panelMode === "admin") loadAdminPanel();
        }
        break;
      case "group_created":
      case "group_updated":
        if (Array.isArray(evt.members)) {
          evt.members.forEach((u) => {
            state.users.set(u.id, Object.assign({}, state.users.get(u.id) || {}, u));
            if (u.online) state.onlineIds.add(u.id);
          });
        }
        if (evt.group) {
          state.groups.set(evt.group.id, evt.group);
          renderChatsList(); renderChatHeader();
          if (!els.infoSheet.classList.contains("hidden") && getGroupIdFromConv(state.activeConvId) === evt.group.id) openInfoSheet();
        }
        break;
      case "group_removed":
        if (evt.groupId) {
          state.groups.delete(evt.groupId);
          if (getGroupIdFromConv(state.activeConvId) === evt.groupId) closeChatScreen();
          renderChatsList();
        }
        break;
      case "account_banned":
      case "account_deleted":
        clearStoredToken(); state.token = null; showAuthView(); showAuthError(evt.message || "Oturumunuz sonlandırıldı.");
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
          renderMessages(true); renderTypingBar();
          if (!isMine && !document.hidden) wsSend({ type: "mark_read", conversationId: convId });
        }
        renderChatsList();
        if (state.activeTab === "calls") renderCallsList();
        updateUnreadBadge();
        break;
      }
      case "message_deleted": {
        const list = state.messages.get(evt.conversationId);
        if (list) { const m = list.find((x) => x.id === evt.messageId); if (m) { m.deleted = true; m.text = ""; m.imageData = ""; } }
        const sum = state.conversations.get(evt.conversationId);
        if (sum && sum.lastMessage && sum.lastMessage.id === evt.messageId) { sum.lastMessage.deleted = true; sum.lastMessage.text = ""; sum.lastMessage.imageData = ""; }
        if (state.activeConvId === evt.conversationId) renderMessages(false);
        renderChatsList();
        break;
      }
      case "messages_read": {
        const ids = new Set(evt.messageIds || []);
        const list = state.messages.get(evt.conversationId);
        if (list) list.forEach((m) => { if (ids.has(m.id)) { if (!Array.isArray(m.readBy)) m.readBy = []; if (!m.readBy.includes(evt.readByUserId)) m.readBy.push(evt.readByUserId); } });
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
      case "group_call_ring":
      case "group_call_update":
      case "group_call_joined":
      case "group_call_peer_joined":
      case "group_call_peer_left":
      case "group_call_ended":
      case "group_webrtc_offer":
      case "group_webrtc_answer":
      case "group_webrtc_ice":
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
    els.bnavAccount.classList.remove("hidden");
    els.panelModeBar.classList.toggle("hidden", !isAdmin);
    if (!isAdmin) {
      els.panelAdminSection.classList.add("hidden");
      els.panelPersonalSection.classList.remove("hidden");
    }
  }

  function updateUnreadBadge() {
    let total = 0;
    state.conversations.forEach((c) => { total += (c.unreadCount || 0); });
    els.badgeTotalUnread.textContent = total > 99 ? "99+" : String(total);
    els.badgeTotalUnread.classList.toggle("hidden", total === 0);
    document.title = total > 0 ? `(${total}) Sohbet` : "Sohbet Mobil";
  }

  function previewMsg(m, isGroup) {
    if (!m) return isGroup ? "Grup oluşturuldu" : "Mesajlaşmaya başla";
    if (m.deleted) return "🚫 Mesaj silindi";
    let p = "";
    if (state.me && m.senderId === state.me.id) p = "Sen: ";
    else if (isGroup) {
      const s = state.users.get(m.senderId);
      if (s) p = s.displayName.split(" ")[0] + ": ";
    }
    if (m.imageData && !m.text) return p + "📷 Fotoğraf";
    if (m.imageData) return p + "📷 " + m.text;
    return p + m.text;
  }

  function renderChatsList() {
    const q = state.searchQuery.trim().toLowerCase();
    const entries = [];

    // 1) Groups
    state.groups.forEach((g) => {
      const convId = "grp:" + g.id;
      const sum = state.conversations.get(convId) || { lastMessage: null, unreadCount: 0 };
      if (!q || g.name.toLowerCase().includes(q)) {
        entries.push({ kind: "group", group: g, convId, sum, sortAt: sum.lastMessage ? sum.lastMessage.createdAt : g.createdAt });
      }
    });

    // 2) DM Contacts & active DMs
    Array.from(state.users.values())
      .filter((u) => (!state.me || u.id !== state.me.id) && !u.banned)
      .forEach((u) => {
        const convId = makeDmId(state.me.id, u.id);
        const sum = state.conversations.get(convId) || { lastMessage: null, unreadCount: 0 };
        if (!isContact(u.id) && !sum.lastMessage) return;
        if (!q || u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)) {
          entries.push({ kind: "dm", user: u, convId, sum, sortAt: sum.lastMessage ? sum.lastMessage.createdAt : 0 });
        }
      });

    entries.sort((a, b) => b.sortAt - a.sortAt);
    els.chatsList.innerHTML = "";

    if (entries.length === 0) {
      els.chatsList.innerHTML = `<div class="list-empty">
        <div>Henüz sohbetin veya grubun yok.<br/>Kişi ekle veya yeni bir grup kurarak hemen başla!</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
          <button id="btn-empty-add-inline" class="btn-primary" type="button">+ Kişi Ekle</button>
          <button id="btn-empty-grp-inline" class="btn-secondary" type="button">+ Grup Kur</button>
        </div>
      </div>`;
      const b1 = $("btn-empty-add-inline"); if (b1) b1.addEventListener("click", openAddContactModal);
      const b2 = $("btn-empty-grp-inline"); if (b2) b2.addEventListener("click", openCreateGroupModal);
      return;
    }

    entries.forEach((entry) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "conv-item";
      const tSet = state.typing.get(entry.convId);
      const isTyping = tSet && Array.from(tSet).some((id) => !state.me || id !== state.me.id);

      if (entry.kind === "group") {
        const g = entry.group;
        const hasCall = g.activeCall && g.activeCall.participantIds && g.activeCall.participantIds.length > 0;
        btn.innerHTML = `
          <div class="avatar" style="background:${escapeHtml(g.avatarColor || "#00a884")}">
            ${escapeHtml(getInitials(g.name))}
          </div>
          <div class="conv-body">
            <div class="conv-top">
              <span class="conv-name">${escapeHtml(g.name)}<span class="group-badge">Grup (${g.memberIds.length})</span></span>
              <span class="conv-time">${entry.sum.lastMessage ? formatRelativeTime(entry.sum.lastMessage.createdAt) : ""}</span>
            </div>
            <div class="conv-bottom">
              <span class="conv-preview ${hasCall || isTyping ? "typing" : ""}">
                ${hasCall ? `📹 Toplu arama sürüyor (${g.activeCall.participantIds.length} kişi)` : (isTyping ? "birisi yazıyor..." : escapeHtml(previewMsg(entry.sum.lastMessage, true)))}
              </span>
              ${entry.sum.unreadCount > 0 ? `<span class="pill-badge">${entry.sum.unreadCount}</span>` : ""}
            </div>
          </div>
        `;
      } else {
        const u = entry.user;
        const online = state.onlineIds.has(u.id);
        btn.innerHTML = `
          <div class="avatar" style="background:${escapeHtml(u.avatarColor || "#00a884")}">
            ${escapeHtml(getInitials(u.displayName))}
            <span class="status-dot ${online ? "online" : ""}"></span>
          </div>
          <div class="conv-body">
            <div class="conv-top">
              <span class="conv-name">${escapeHtml(u.displayName)}</span>
              <span class="conv-time">${entry.sum.lastMessage ? formatRelativeTime(entry.sum.lastMessage.createdAt) : ""}</span>
            </div>
            <div class="conv-bottom">
              <span class="conv-preview ${isTyping ? "typing" : ""}">
                ${isTyping ? "yazıyor..." : escapeHtml(previewMsg(entry.sum.lastMessage, false))}
              </span>
              ${entry.sum.unreadCount > 0 ? `<span class="pill-badge">${entry.sum.unreadCount}</span>` : ""}
            </div>
          </div>
        `;
      }
      btn.addEventListener("click", () => openConversation(entry.convId));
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

    // Quick "Yeni Grup Kur" row at top of contacts
    const grpAction = document.createElement("button");
    grpAction.type = "button";
    grpAction.className = "conv-item";
    grpAction.innerHTML = `
      <div class="avatar sm" style="background:var(--accent)">+</div>
      <div class="conv-body">
        <div class="conv-name" style="color:var(--accent)">Yeni Grup Kur</div>
        <div class="conv-preview">Kişilerinle toplu sohbet &amp; görüntülü arama grubu aç</div>
      </div>
    `;
    grpAction.addEventListener("click", openCreateGroupModal);
    els.contactsList.appendChild(grpAction);

    if (saved.length === 0) {
      const emp = document.createElement("div");
      emp.className = "list-empty";
      emp.innerHTML = `Kişi listen boş. Sağ alttaki yeşil <strong>+</strong> butonuyla arkadaş ekle.`;
      els.contactsList.appendChild(emp);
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
      row.querySelector("[data-call-a]").addEventListener("click", () => startDmCall(u.id, "audio"));
      row.querySelector("[data-call-v]").addEventListener("click", () => startDmCall(u.id, "video"));
      els.contactsList.appendChild(row);
    });
  }

  function renderCallsList() {
    const logs = [];
    state.conversations.forEach((sum, convId) => {
      const msgs = state.messages.get(convId) || (sum.lastMessage ? [sum.lastMessage] : []);
      msgs.forEach((m) => {
        if (!m.deleted && m.text && (m.text.startsWith("📞") || m.text.startsWith("📹"))) {
          if (isGroupConv(convId)) {
            const g = state.groups.get(getGroupIdFromConv(convId));
            if (g) logs.push({ msg: m, group: g });
          } else {
            const u = state.users.get(getOtherUserId(convId));
            if (u) logs.push({ msg: m, user: u });
          }
        }
      });
    });
    logs.sort((a, b) => b.msg.createdAt - a.msg.createdAt);

    els.callsList.innerHTML = "";
    if (logs.length === 0) {
      els.callsList.innerHTML = `<div class="list-empty">Henüz arama geçmişi yok.<br/>Kişilerimden veya gruplarından sesli/görüntülü arama başlatabilirsin.</div>`;
      return;
    }

    logs.slice(0, 30).forEach((item) => {
      const isVideo = item.msg.text.startsWith("📹");
      const name = item.group ? item.group.name : item.user.displayName;
      const color = item.group ? item.group.avatarColor : item.user.avatarColor;
      const row = document.createElement("div");
      row.className = "call-log-row";
      row.innerHTML = `
        <div class="avatar sm" style="background:${escapeHtml(color || "#00a884")}">${escapeHtml(getInitials(name))}</div>
        <div class="call-log-meta">
          <div class="call-log-name">${escapeHtml(name)}</div>
          <div class="call-log-sub">${escapeHtml(item.msg.text)} • ${formatDateTime(item.msg.createdAt)}</div>
        </div>
        <button class="icon-btn sm accent-icon" type="button" title="Ara">
          ${isVideo
            ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>`
            : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>`}
        </button>
      `;
      row.querySelector("button").addEventListener("click", () => {
        if (item.group) startOrJoinGroupCall(item.group.id, isVideo ? "video" : "audio");
        else startDmCall(item.user.id, isVideo ? "video" : "audio");
      });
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
    } catch (err) { showToast(err.message, "error"); }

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

    if (isGroupConv(state.activeConvId)) {
      const g = state.groups.get(getGroupIdFromConv(state.activeConvId));
      if (!g) return;
      els.chatAvatar.style.background = g.avatarColor || "#00a884";
      els.chatAvatar.textContent = getInitials(g.name);
      els.chatTitle.textContent = g.name;
      const onlineCnt = g.memberIds.filter((id) => state.onlineIds.has(id)).length;
      els.chatSubtitle.textContent = `${g.memberIds.length} üye • ${onlineCnt} çevrimiçi`;
      els.chatSubtitle.classList.toggle("online", onlineCnt > 1);

      const hasCall = g.activeCall && g.activeCall.participantIds && g.activeCall.participantIds.length > 0 && !(call.mode === "group" && call.groupId === g.id);
      els.groupCallBanner.classList.toggle("hidden", !hasCall);
      if (hasCall) {
        const icon = g.activeCall.callType === "video" ? "📹" : "📞";
        els.groupCallBannerText.textContent = `${icon} Toplu arama sürüyor (${g.activeCall.participantIds.length} kişi)`;
      }
      return;
    }

    els.groupCallBanner.classList.add("hidden");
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
    const others = set ? Array.from(set).filter((id) => !state.me || id !== state.me.id) : [];
    if (others.length === 0) { els.typingBar.classList.add("hidden"); return; }
    const names = others.map((id) => (state.users.get(id) || { displayName: "Birisi" }).displayName);
    els.typingText.textContent = isGroupConv(state.activeConvId) ? `${names[0]} yazıyor...` : "Yazıyor...";
    els.typingBar.classList.remove("hidden");
  }

  function renderMessages(scrollBottom) {
    const convId = state.activeConvId;
    if (!convId) return;
    const msgs = state.messages.get(convId) || [];
    const isGrp = isGroupConv(convId);
    const otherId = getOtherUserId(convId);
    els.messagesList.innerHTML = "";

    if (msgs.length === 0) {
      els.messagesList.innerHTML = `<div class="list-empty">${isGrp ? "Gruba hoş geldiniz! İlk mesajı gönderin veya üstten toplu görüntülü arama başlatın." : "Henüz mesaj yok. İlk mesajı gönder!"}</div>`;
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

      if (!isMine && isGrp && !m.deleted) {
        const sender = state.users.get(m.senderId);
        if (sender) {
          const tag = document.createElement("span");
          tag.className = "msg-sender-tag";
          tag.style.color = sender.avatarColor || "#25d366";
          tag.textContent = sender.displayName;
          bubble.appendChild(tag);
        }
      }

      if (m.deleted) {
        bubble.textContent = "🚫 Bu mesaj silindi";
      } else {
        if (m.imageData && /^data:image\/(png|jpeg|jpg|gif|webp);base64,/.test(m.imageData)) {
          const img = document.createElement("img");
          img.src = m.imageData; img.className = "msg-image";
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
        const read = isGrp
          ? (Array.isArray(m.readBy) && m.readBy.some((id) => id !== state.me.id))
          : (Array.isArray(m.readBy) && otherId && m.readBy.includes(otherId));
        tick = `<span class="msg-tick ${read ? "read" : ""}">${read ? "✓✓" : "✓"}</span>`;
      }
      meta.innerHTML = `${escapeHtml(formatTime(m.createdAt))}${tick}`;
      bubble.appendChild(meta);
      row.appendChild(bubble);

      if (canDel) {
        const del = document.createElement("button");
        del.type = "button"; del.className = "msg-del-btn"; del.title = "Sil";
        del.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path></svg>`;
        del.addEventListener("click", () => wsSend({ type: "delete_message", messageId: m.id }));
        row.appendChild(del);
      }

      els.messagesList.appendChild(row);
    });

    if (scrollBottom) els.messagesContainer.scrollTop = els.messagesContainer.scrollHeight;
  }

  // ================= INFO SHEET (DM OR GROUP) =================
  function openInfoSheet() {
    if (!state.activeConvId) return;

    if (isGroupConv(state.activeConvId)) {
      const g = state.groups.get(getGroupIdFromConv(state.activeConvId));
      if (!g) return;
      const isCreator = g.createdBy === state.me.id || state.me.role === "admin";

      els.infoSheetBody.innerHTML = `
        <div class="info-hero">
          <div class="avatar xl" style="background:${escapeHtml(g.avatarColor || "#00a884")}">${escapeHtml(getInitials(g.name))}</div>
          <strong style="font-size:20px">${escapeHtml(g.name)}</strong>
          <span style="color:var(--text-muted);font-size:13px">${g.memberIds.length} Üye</span>
          ${g.description ? `<p style="font-size:13px;color:var(--text-muted);margin-top:4px">${escapeHtml(g.description)}</p>` : ""}
        </div>
        <div class="info-call-grid">
          <button id="gsheet-call-audio" class="info-call-btn" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
            <span>Toplu Sesli Ara</span>
          </button>
          <button id="gsheet-call-video" class="info-call-btn" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>
            <span>Toplu Görüntülü</span>
          </button>
        </div>
        <div class="m-card">
          <h3>Gruba Üye Ekle</h3>
          <form id="gsheet-add-member-form" class="m-form">
            <div class="input-prefix"><span>@</span><input id="gsheet-add-uname" type="text" placeholder="kullanici_adi" required autocapitalize="none" /></div>
            <button class="btn-primary full" type="submit">+ Üye Ekle</button>
          </form>
        </div>
        <div class="m-card">
          <h3>Üyeler (${g.memberIds.length})</h3>
          <div id="gsheet-members" class="m-sublist"></div>
        </div>
        <button id="gsheet-leave" class="btn-danger-outline full" type="button">Gruptan Ayrıl</button>
        ${isCreator ? `<button id="gsheet-delete" class="btn-danger-solid full" type="button">Grubu Sil</button>` : ""}
      `;

      $("gsheet-call-audio").addEventListener("click", () => { els.infoSheet.classList.add("hidden"); startOrJoinGroupCall(g.id, "audio"); });
      $("gsheet-call-video").addEventListener("click", () => { els.infoSheet.classList.add("hidden"); startOrJoinGroupCall(g.id, "video"); });

      $("gsheet-add-member-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const uname = $("gsheet-add-uname").value.trim().replace(/^@+/, "");
        if (!uname) return;
        try {
          const res = await api(`/api/groups/${encodeURIComponent(g.id)}/members`, { method: "POST", body: { username: uname } });
          if (Array.isArray(res.members)) res.members.forEach((u) => state.users.set(u.id, u));
          state.groups.set(g.id, res.group);
          showToast("Üye gruba eklendi!", "success");
          openInfoSheet();
        } catch (err) { showToast(err.message, "error"); }
      });

      const mList = $("gsheet-members");
      g.memberIds.forEach((uid) => {
        const u = state.users.get(uid) || { id: uid, displayName: "Üye", username: "...", avatarColor: "#00a884" };
        const online = state.onlineIds.has(uid);
        const card = document.createElement("div");
        card.className = "m-row-card";
        card.innerHTML = `
          <div class="m-row-left">
            <div class="avatar sm" style="background:${escapeHtml(u.avatarColor || "#00a884")}">
              ${escapeHtml(getInitials(u.displayName))}
              <span class="status-dot ${online ? "online" : ""}"></span>
            </div>
            <div>
              <div class="m-row-title">${escapeHtml(u.displayName)} ${uid === state.me.id ? "(Sen)" : ""} ${uid === g.createdBy ? `<span class="group-badge">Kurucu</span>` : ""}</div>
              <div class="m-row-sub">@${escapeHtml(u.username)} • ${online ? "Çevrimiçi" : "Çevrimdışı"}</div>
            </div>
          </div>
        `;
        if (isCreator && uid !== state.me.id) {
          const rem = document.createElement("button");
          rem.type = "button"; rem.className = "btn-danger-outline btn-xs"; rem.textContent = "Çıkar";
          rem.addEventListener("click", async () => {
            try {
              const res = await api(`/api/groups/${encodeURIComponent(g.id)}/members/${encodeURIComponent(uid)}`, { method: "DELETE" });
              if (res.group) state.groups.set(g.id, res.group);
              showToast("Üye çıkarıldı."); openInfoSheet();
            } catch (err) { showToast(err.message, "error"); }
          });
          card.appendChild(rem);
        }
        mList.appendChild(card);
      });

      $("gsheet-leave").addEventListener("click", async () => {
        if (!confirm("Bu gruptan ayrılmak istiyor musun?")) return;
        try {
          await api(`/api/groups/${encodeURIComponent(g.id)}/members/${encodeURIComponent(state.me.id)}`, { method: "DELETE" });
          state.groups.delete(g.id); closeChatScreen(); showToast("Gruptan ayrıldın.");
        } catch (err) { showToast(err.message, "error"); }
      });

      const delBtn = $("gsheet-delete");
      if (delBtn) {
        delBtn.addEventListener("click", async () => {
          if (!confirm(`"${g.name}" grubu ve mesajları kalıcı olarak silinsin mi?`)) return;
          try {
            await api(`/api/groups/${encodeURIComponent(g.id)}`, { method: "DELETE" });
            state.groups.delete(g.id); closeChatScreen(); showToast("Grup silindi.");
          } catch (err) { showToast(err.message, "error"); }
        });
      }

      els.infoSheet.classList.remove("hidden");
      return;
    }

    // DM Contact Info Sheet
    const other = state.users.get(getOtherUserId(state.activeConvId));
    if (!other) return;
    const online = state.onlineIds.has(other.id);
    const saved = isContact(other.id);
    const blocked = isBlocked(other.id);
    const imgs = (state.messages.get(state.activeConvId) || []).filter((m) => !m.deleted && m.imageData && /^data:image\//.test(m.imageData)).slice(-6).reverse();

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

    $("isheet-call-audio").addEventListener("click", () => { els.infoSheet.classList.add("hidden"); startDmCall(other.id, "audio"); });
    $("isheet-call-video").addEventListener("click", () => { els.infoSheet.classList.add("hidden"); startDmCall(other.id, "video"); });
    $("isheet-toggle-contact").addEventListener("click", async () => {
      try {
        if (saved) {
          const r = await api(`/api/contacts/${encodeURIComponent(other.id)}`, { method: "DELETE" });
          state.me.contactIds = r.contactIds || []; showToast("Kişilerinden çıkarıldı.");
        } else {
          const r = await api("/api/contacts", { method: "POST", body: { username: other.username } });
          state.me.contactIds = r.contactIds || []; showToast("Kişilerine eklendi!", "success");
        }
        renderChatsList(); renderContactsList(); openInfoSheet();
      } catch (err) { showToast(err.message, "error"); }
    });
    const blkBtn = $("isheet-toggle-block");
    if (blkBtn) {
      blkBtn.addEventListener("click", async () => {
        try {
          const r = await api(`/api/account/block/${encodeURIComponent(other.id)}`, { method: blocked ? "DELETE" : "POST" });
          state.me.blockedUserIds = r.blockedUserIds || []; showToast(blocked ? "Engel kaldırıldı." : "Kullanıcı engellendi.", "success"); openInfoSheet();
        } catch (err) { showToast(err.message, "error"); }
      });
    }
    const mg = $("isheet-media");
    if (mg) imgs.forEach((m) => { const im = document.createElement("img"); im.src = m.imageData; im.className = "media-thumb"; im.addEventListener("click", () => { els.lightboxImg.src = m.imageData; els.lightboxModal.classList.remove("hidden"); }); mg.appendChild(im); });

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
        const div = document.createElement("div"); div.className = "m-row-card";
        div.innerHTML = `<div class="m-row-left"><div><div class="m-row-title">${escapeHtml(s.userAgent)} ${s.isCurrent ? "• Bu Cihaz" : ""}</div><div class="m-row-sub">${formatDateTime(s.createdAt)}</div></div></div>`;
        if (!s.isCurrent) {
          const b = document.createElement("button"); b.className = "btn-danger-outline btn-xs"; b.textContent = "Kapat";
          b.addEventListener("click", async () => { await api(`/api/account/sessions/${encodeURIComponent(s.id)}`, { method: "DELETE" }); loadAccountPanel(); });
          div.appendChild(b);
        }
        els.sessionsList.appendChild(div);
      });

      els.blockedList.innerHTML = "";
      const bl = data.blockedUsers || [];
      if (bl.length === 0) els.blockedList.innerHTML = `<div class="m-row-sub">Engellenen kimse yok.</div>`;
      bl.forEach((u) => {
        const div = document.createElement("div"); div.className = "m-row-card";
        div.innerHTML = `<div class="m-row-left"><div><div class="m-row-title">${escapeHtml(u.displayName)}</div><div class="m-row-sub">@${escapeHtml(u.username)}</div></div></div>`;
        const b = document.createElement("button"); b.className = "btn-secondary btn-xs"; b.textContent = "Kaldır";
        b.addEventListener("click", async () => { await api(`/api/account/block/${encodeURIComponent(u.id)}`, { method: "DELETE" }); loadAccountPanel(); });
        div.appendChild(b); els.blockedList.appendChild(div);
      });
    } catch (err) { showToast(err.message, "error"); }
  }

  const adminCache = { users: [], groups: [], messages: [] };

  async function loadAdminPanel() {
    try {
      const data = await api("/api/admin/overview");
      const st = data.stats || {};
      els.admStatUsers.textContent = String(st.totalUsers || 0);
      els.admStatOnline.textContent = String(st.onlineUsers || 0);
      els.admStatGroups.textContent = String(st.totalGroups || 0);
      els.admStatMessages.textContent = String(st.totalMessages || 0);
      els.admStatBannedSub.textContent = `${st.bannedUsers || 0} yasaklı`;

      adminCache.users = data.users || [];
      adminCache.groups = data.groups || [];
      adminCache.messages = data.recentMessages || [];

      renderAdminUsers();
      renderAdminGroups();
      renderAdminMessages();
    } catch (err) { showToast(err.message, "error"); }
  }

  function renderAdminUsers() {
    const q = (els.adminUserSearch.value || "").trim().toLowerCase();
    const list = adminCache.users.filter((u) => !q || u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q));
    els.adminUsersList.innerHTML = "";
    if (list.length === 0) {
      els.adminUsersList.innerHTML = `<div class="list-empty">Kullanıcı bulunamadı.</div>`;
      return;
    }
    list.forEach((u) => {
      const isMe = state.me && u.id === state.me.id;
      const card = document.createElement("div"); card.className = "m-row-card";
      card.innerHTML = `
        <div class="m-row-left">
          <div class="avatar sm" style="background:${escapeHtml(u.avatarColor || "#00a884")}">
            ${escapeHtml(getInitials(u.displayName))}
            <span class="status-dot ${u.online ? "online" : ""}"></span>
          </div>
          <div>
            <div class="m-row-title">${escapeHtml(u.displayName)} ${isMe ? "(Admin - Sen)" : ""}</div>
            <div class="m-row-sub">@${escapeHtml(u.username)} • ${u.banned ? "Yasaklı" : (u.online ? "Çevrimiçi" : "Çevrimdışı")} • ${u.messageCount || 0} mesaj</div>
          </div>
        </div>
        <div class="m-row-actions"></div>
      `;
      const act = card.querySelector(".m-row-actions");
      if (!isMe) {
        const dm = document.createElement("button"); dm.className = "btn-secondary btn-xs"; dm.textContent = "Mesaj";
        dm.addEventListener("click", () => { state.users.set(u.id, u); openConversation(makeDmId(state.me.id, u.id)); });
        act.appendChild(dm);

        const pwd = document.createElement("button"); pwd.className = "btn-secondary btn-xs"; pwd.textContent = "Şifre";
        pwd.addEventListener("click", async () => {
          const np = prompt(`@${u.username} için yeni şifre girin (en az 4 karakter):`);
          if (!np) return;
          try {
            await api(`/api/admin/users/${encodeURIComponent(u.id)}/password`, { method: "PUT", body: { newPassword: np } });
            showToast(`@${u.username} şifresi güncellendi.`, "success");
          } catch (err) { showToast(err.message, "error"); }
        });
        act.appendChild(pwd);

        const kick = document.createElement("button"); kick.className = "btn-secondary btn-xs"; kick.textContent = "At";
        kick.addEventListener("click", async () => {
          try {
            await api(`/api/admin/users/${encodeURIComponent(u.id)}/kick`, { method: "POST" });
            showToast(`@${u.username} oturumu kapatıldı.`);
            loadAdminPanel();
          } catch (err) { showToast(err.message, "error"); }
        });
        act.appendChild(kick);

        const ban = document.createElement("button"); ban.className = u.banned ? "btn-secondary btn-xs" : "btn-danger-outline btn-xs"; ban.textContent = u.banned ? "Aç" : "Yasakla";
        ban.addEventListener("click", async () => { await api(`/api/admin/users/${encodeURIComponent(u.id)}/ban`, { method: "PUT", body: { banned: !u.banned } }); loadAdminPanel(); });
        act.appendChild(ban);

        const del = document.createElement("button"); del.className = "btn-danger-outline btn-xs"; del.textContent = "Sil";
        del.addEventListener("click", async () => { if (!confirm(`@${u.username} kalıcı olarak silinsin mi?`)) return; await api(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: "DELETE" }); loadAdminPanel(); });
        act.appendChild(del);
      }
      els.adminUsersList.appendChild(card);
    });
  }

  function renderAdminGroups() {
    els.adminGroupsList.innerHTML = "";
    if (adminCache.groups.length === 0) {
      els.adminGroupsList.innerHTML = `<div class="list-empty">Henüz kurulmuş grup yok.</div>`;
      return;
    }
    adminCache.groups.forEach((g) => {
      const card = document.createElement("div"); card.className = "m-row-card";
      card.innerHTML = `
        <div class="m-row-left">
          <div class="avatar sm" style="background:${escapeHtml(g.avatarColor || "#00a884")}">${escapeHtml(getInitials(g.name))}</div>
          <div>
            <div class="m-row-title">${escapeHtml(g.name)}</div>
            <div class="m-row-sub">${(g.memberIds || []).length} üye • ${g.messageCount || 0} mesaj</div>
          </div>
        </div>
        <div class="m-row-actions"></div>
      `;
      const act = card.querySelector(".m-row-actions");
      const openBtn = document.createElement("button"); openBtn.className = "btn-secondary btn-xs"; openBtn.textContent = "Gruba Gir";
      openBtn.addEventListener("click", async () => {
        try {
          const r = await api(`/api/admin/groups/${encodeURIComponent(g.id)}/join`, { method: "POST" });
          if (Array.isArray(r.members)) r.members.forEach((u) => state.users.set(u.id, u));
          state.groups.set(g.id, r.group);
          openConversation("grp:" + g.id);
        } catch (err) { showToast(err.message, "error"); }
      });
      act.appendChild(openBtn);

      const delBtn = document.createElement("button"); delBtn.className = "btn-danger-outline btn-xs"; delBtn.textContent = "Sil";
      delBtn.addEventListener("click", async () => {
        if (!confirm(`"${g.name}" grubu silinsin mi?`)) return;
        try { await api(`/api/groups/${encodeURIComponent(g.id)}`, { method: "DELETE" }); showToast("Grup silindi."); loadAdminPanel(); }
        catch (err) { showToast(err.message, "error"); }
      });
      act.appendChild(delBtn);
      els.adminGroupsList.appendChild(card);
    });
  }

  function renderAdminMessages() {
    const q = (els.adminMsgSearch.value || "").trim().toLowerCase();
    const list = adminCache.messages.filter((m) => !q || (m.text || "").toLowerCase().includes(q) || (m.senderName || "").toLowerCase().includes(q) || (m.targetName || "").toLowerCase().includes(q));
    els.adminMessagesList.innerHTML = "";
    if (list.length === 0) {
      els.adminMessagesList.innerHTML = `<div class="list-empty">Mesaj bulunamadı.</div>`;
      return;
    }
    list.forEach((m) => {
      const card = document.createElement("div"); card.className = "audit-msg-card";
      card.innerHTML = `
        <div class="audit-msg-head">
          <span><strong>${escapeHtml(m.senderName)}</strong> → ${escapeHtml(m.targetName)}</span>
          <span>${formatDateTime(m.createdAt)}</span>
        </div>
        <div class="audit-msg-body">${m.hasImage ? "📷 " : ""}${escapeHtml(m.text || "(Fotoğraf)")}</div>
        <div style="display:flex;justify-content:flex-end">
          <button class="btn-danger-outline btn-xs" type="button">Mesajı Sil</button>
        </div>
      `;
      card.querySelector("button").addEventListener("click", async () => {
        try { await api(`/api/messages/${encodeURIComponent(m.id)}`, { method: "DELETE" }); showToast("Mesaj silindi."); loadAdminPanel(); }
        catch (err) { showToast(err.message, "error"); }
      });
      els.adminMessagesList.appendChild(card);
    });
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
      recipientId: isGroupConv(state.activeConvId) ? "" : (getOtherUserId(state.activeConvId) || ""),
      text,
      imageData
    };
    els.messageInput.value = ""; els.messageInput.style.height = "auto";
    state.pendingImageData = ""; els.fileInput.value = ""; els.imagePreviewBar.classList.add("hidden");
    sendTyping(false);

    if (!wsSend(payload)) {
      try { await api("/api/messages", { method: "POST", body: payload }); }
      catch (err) { showToast(err.message, "error"); }
    }
  }

  // ================= WEBRTC CALLING ENGINE (1-TO-1 + GROUP MESH + 5-LAYER IPHONE AUDIO FIX!) =================
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const RTC_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun2.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" }
    ]
  };

  const call = {
    status: "idle",        // idle | outgoing | incoming | connecting | active
    mode: "dm",            // dm | group
    callId: null,
    peerUserId: null,      // for DM
    groupId: null,         // for Group
    callType: "audio",
    isInitiator: false,
    facingMode: "user",
    localStream: null,
    // 1-to-1 peer state
    pc: null,
    remoteAudioTracks: new Map(), // trackId -> MediaStreamTrack
    remoteVideoTracks: new Map(), // trackId -> MediaStreamTrack
    pendingIce: [],
    // Group mesh peer state: peerId -> { pc, audioTracks: Map, videoTracks: Map, audioEl, pendingIce }
    groupPeers: new Map(),
    focusedPeerKey: null,
    micMuted: false,
    camOff: false,
    connectedAt: 0,
    timerInterval: null,
    statsInterval: null,
    lastAudioBytesSent: 0,
    ringTimeout: null,
    ringtoneInterval: null,
    ringtoneCtx: null
  };

  function formatDuration(s) {
    const n = Math.max(0, Math.floor(s));
    return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  }

  async function stopCallTones() {
    if (call.ringtoneInterval) { clearInterval(call.ringtoneInterval); call.ringtoneInterval = null; }
    if (call.ringtoneCtx) {
      const ctx = call.ringtoneCtx;
      call.ringtoneCtx = null;
      try { await ctx.close(); } catch (_) { }
    }
  }

  // On iOS, NEVER create an AudioContext before/during calls (prevents iOS AVAudioSession from locking out the mic!)
  function playIncomingRingtone() {
    stopCallTones();
    if (!state.soundEnabled || call.localStream || isIOS) return;
    const playChime = () => {
      if (call.localStream || call.status !== "incoming") { stopCallTones(); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!call.ringtoneCtx || call.ringtoneCtx.state === "closed") call.ringtoneCtx = new AC();
        const ctx = call.ringtoneCtx;
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.setValueAtTime(f, now + i * 0.14);
          g.gain.setValueAtTime(0.08, now + i * 0.14);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.18);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.14); o.stop(now + i * 0.14 + 0.19);
        });
      } catch (_) { }
    };
    playChime();
    call.ringtoneInterval = setInterval(playChime, 2100);
  }

  // Unlock audio playback elements synchronously inside a user tap
  function primeRemoteAudioElements() {
    try {
      els.remoteAudio.muted = false;
      els.remoteAudio.volume = 1.0;
      if (els.remoteAudio.srcObject) els.remoteAudio.play().catch(() => {});
    } catch (_) { }
    call.groupPeers.forEach((p) => {
      try {
        p.audioEl.muted = false;
        p.audioEl.volume = 1.0;
        if (p.audioEl.srcObject) p.audioEl.play().catch(() => {});
      } catch (_) { }
    });
  }

  // iOS Safari / WKWebView safe media capture:
  // Uses plain `audio: true` fallback if constrained audio fails on older iOS versions!
  async function acquireMedia(wantVideo) {
    await stopCallTones();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("Kamera/mikrofon için HTTPS bağlantısı gerekir.", "error");
      return null;
    }
    const audioOpts = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    let stream = null;

    if (wantVideo) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: audioOpts,
          video: { facingMode: call.facingMode, width: { ideal: 640 }, height: { ideal: 480 } }
        });
      } catch (_) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        } catch (__) {
          showToast("Kameraya erişilemedi; sesli olarak devam ediliyor.", "error");
        }
      }
    }
    if (!stream) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioOpts, video: false });
      } catch (_) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } catch (__) {
          showToast("Mikrofon izni verilmedi — Ayarlardan mikrofon izni verin.", "error");
          return null;
        }
      }
    }

    stream.getAudioTracks().forEach((t) => {
      t.enabled = true;
      t.onended = () => {
        if (call.status === "active" || call.status === "connecting") {
          refreshCallAudioAndMic(true);
        }
      };
    });
    return stream;
  }

  // Re-acquires microphone and replaces track on all active PeerConnections + resumes all remote <audio>
  async function refreshCallAudioAndMic(silent) {
    primeRemoteAudioElements();
    if (call.status === "idle") return;
    try {
      const fresh = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      });
      const newAudioTrack = fresh.getAudioTracks()[0];
      if (!newAudioTrack) return;
      newAudioTrack.enabled = !call.micMuted;

      if (!call.localStream) call.localStream = new MediaStream();
      call.localStream.getAudioTracks().forEach((old) => {
        try { old.stop(); } catch (_) { }
        call.localStream.removeTrack(old);
      });
      call.localStream.addTrack(newAudioTrack);

      const pcs = call.mode === "group"
        ? Array.from(call.groupPeers.values()).map((p) => p.pc)
        : (call.pc ? [call.pc] : []);

      for (const pc of pcs) {
        const sender = pc.getSenders().find((s) => (s.track && s.track.kind === "audio") ||
          (pc.getTransceivers && pc.getTransceivers().some((tr) => tr.sender === s && tr.receiver && tr.receiver.track && tr.receiver.track.kind === "audio")));
        if (sender) {
          await sender.replaceTrack(newAudioTrack);
        } else {
          pc.addTrack(newAudioTrack, call.localStream);
        }
      }
      if (!silent) showToast("Mikrofon ve ses bağlantısı yenilendi!", "success");
      updateMicIndicator("🎤 Mikrofon Yenilendi", false);
    } catch (_) {
      if (!silent) showToast("Mikrofon erişimi alınamadı (iPhone Ayarlar > Mikrofon iznini kontrol edin).", "error");
    }
  }

  function updateMicIndicator(text, isWarn) {
    if (!els.callMicPill) return;
    if (!text) { els.callMicPill.classList.add("hidden"); return; }
    els.callMicPill.textContent = text;
    els.callMicPill.classList.toggle("warn", !!isWarn);
    els.callMicPill.classList.remove("hidden");
  }

  function startAudioStatsMonitor() {
    if (call.statsInterval) clearInterval(call.statsInterval);
    call.lastAudioBytesSent = 0;
    call.statsInterval = setInterval(async () => {
      if (call.status !== "active") return;
      if (call.micMuted) {
        updateMicIndicator("🔇 Mikrofon Kapalı", true);
        return;
      }
      const hasAudioTrack = !!(call.localStream && call.localStream.getAudioTracks().some((t) => t.readyState === "live" && t.enabled));
      if (!hasAudioTrack) {
        updateMicIndicator("⚠️ Mikrofon yok — Hoparlör simgesine dokun", true);
        return;
      }
      const pcs = call.mode === "group"
        ? Array.from(call.groupPeers.values()).map((p) => p.pc)
        : (call.pc ? [call.pc] : []);
      if (pcs.length === 0) {
        updateMicIndicator("🎤 Mikrofon Hazır (Katılımcı bekleniyor)", false);
        return;
      }
      try {
        let totalSent = 0;
        for (const pc of pcs) {
          const stats = await pc.getStats();
          stats.forEach((r) => {
            if (r.type === "outbound-rtp" && (r.kind === "audio" || r.mediaType === "audio")) {
              totalSent += (r.bytesSent || 0);
            }
          });
        }
        if (totalSent > call.lastAudioBytesSent) {
          call.lastAudioBytesSent = totalSent;
          updateMicIndicator("🎤 Ses İletiliyor", false);
        } else {
          updateMicIndicator("🎤 Mikrofon Aktif (Bağlanıyor...)", false);
        }
      } catch (_) { }
    }, 2000);
  }

  // Helper: attach ONLY video tracks to a muted <video> element (prevents iOS WebKit mic silencing!)
  function attachVideoOnly(videoEl, stream) {
    if (!videoEl) return;
    const vTracks = stream ? stream.getVideoTracks().filter((t) => t.readyState === "live" && t.enabled) : [];
    if (vTracks.length > 0) {
      const currentTrackId = videoEl.dataset.trackId || "";
      if (currentTrackId !== vTracks[0].id || !videoEl.srcObject) {
        videoEl.srcObject = new MediaStream([vTracks[0]]);
        videoEl.dataset.trackId = vTracks[0].id;
      }
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.play().catch(() => {});
      videoEl.classList.remove("hidden");
    } else {
      videoEl.srcObject = null;
      videoEl.dataset.trackId = "";
      videoEl.classList.add("hidden");
    }
  }

  // Always attach local audio/video tracks cleanly with explicit sendrecv direction (iOS fix!)
  function attachLocalTracksToPc(pc) {
    const audioTracks = call.localStream ? call.localStream.getAudioTracks().filter((t) => t.readyState === "live") : [];
    const videoTracks = call.localStream ? call.localStream.getVideoTracks().filter((t) => t.readyState === "live") : [];

    if (audioTracks.length > 0) {
      audioTracks.forEach((t) => {
        t.enabled = !call.micMuted;
        pc.addTrack(t, call.localStream);
      });
    } else {
      try { pc.addTransceiver("audio", { direction: "recvonly" }); } catch (_) { }
    }

    if (videoTracks.length > 0) {
      videoTracks.forEach((t) => {
        t.enabled = !call.camOff;
        pc.addTrack(t, call.localStream);
      });
    } else if (call.callType === "video") {
      try { pc.addTransceiver("video", { direction: "recvonly" }); } catch (_) { }
    }
  }

  function applyFreshAudioStream(audioEl, tracksMap) {
    const live = Array.from(tracksMap.values()).filter((t) => t.readyState === "live");
    if (live.length === 0) return;
    // CRITICAL FIX: Always create a BRAND NEW MediaStream instance so Chrome/Android/iOS Safari ALWAYS trigger playback!
    audioEl.srcObject = new MediaStream(live);
    audioEl.muted = false;
    audioEl.volume = 1.0;
    audioEl.play().catch(() => {});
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

    if (call.mode === "group") {
      els.localVideo.classList.add("hidden");
      els.remoteVideo.classList.add("hidden");
      els.callVoiceStage.classList.add("hidden");
      els.groupCallGrid.classList.remove("hidden");
      syncGroupCallGrid();
    } else {
      els.groupCallGrid.classList.add("hidden");
      els.localVideo.classList.toggle("rear-cam", call.facingMode === "environment");
      attachVideoOnly(els.localVideo, hasVid ? call.localStream : null);
      updateRemoteDmVideoUI();
    }
  }

  function updateRemoteDmVideoUI() {
    if (call.mode !== "dm") return;
    const liveVid = Array.from(call.remoteVideoTracks.values()).filter((t) => t.readyState === "live" && !t.muted);
    if (liveVid.length > 0) {
      const tid = liveVid[0].id;
      if (els.remoteVideo.dataset.trackId !== tid || !els.remoteVideo.srcObject) {
        els.remoteVideo.srcObject = new MediaStream([liveVid[0]]);
        els.remoteVideo.dataset.trackId = tid;
      }
      els.remoteVideo.muted = true; // Audio plays via #remote-audio (unmuted)!
      els.remoteVideo.play().catch(() => {});
    }
    els.remoteVideo.classList.toggle("hidden", liveVid.length === 0);
    els.callVoiceStage.classList.toggle("hidden", liveVid.length > 0);
  }

  function setCallStatus(txt) {
    els.callTopStatus.textContent = txt;
    els.callStageSub.textContent = txt;
    els.callMiniTimer.textContent = txt;
  }

  function openCallOverlay(title, avatarName, avatarColor, statusText) {
    els.callTopName.textContent = title;
    els.callStageName.textContent = title;
    els.callMiniTitle.textContent = title;
    els.callStageAvatar.style.background = avatarColor || "#00a884";
    els.callStageAvatar.textContent = getInitials(avatarName);
    setCallStatus(statusText);
    els.incomingCallModal.classList.add("hidden");
    els.callMiniBar.classList.add("hidden");
    els.callOverlay.classList.remove("hidden");
    updateMicIndicator("🎤 Mikrofon Hazırlanıyor...", false);
    updateCallUI();
  }

  function startCallTimer() {
    if (call.timerInterval) return;
    call.connectedAt = Date.now();
    const tick = () => {
      const dur = formatDuration((Date.now() - call.connectedAt) / 1000);
      if (call.mode === "group") {
        setCallStatus(`${dur} • ${1 + call.groupPeers.size} kişi`);
      } else {
        setCallStatus(dur);
      }
    };
    tick();
    call.timerInterval = setInterval(tick, 1000);
    startAudioStatsMonitor();
  }

  // ---- 1-TO-1 DM CALL ----
  function createDmPeerConnection() {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    call.pc = pc;
    call.remoteAudioTracks = new Map();
    call.remoteVideoTracks = new Map();

    attachLocalTracksToPc(pc);

    pc.onicecandidate = (e) => {
      if (e.candidate && call.peerUserId && call.callId) {
        wsSend({ type: "webrtc_ice", targetUserId: call.peerUserId, callId: call.callId, candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate });
      }
    };

    pc.ontrack = (e) => {
      const track = e.track;
      if (!track) return;
      if (track.kind === "audio") {
        call.remoteAudioTracks.set(track.id, track);
        applyFreshAudioStream(els.remoteAudio, call.remoteAudioTracks);
        track.onunmute = () => applyFreshAudioStream(els.remoteAudio, call.remoteAudioTracks);
      } else if (track.kind === "video") {
        call.remoteVideoTracks.set(track.id, track);
        track.onmute = updateRemoteDmVideoUI;
        track.onunmute = updateRemoteDmVideoUI;
        track.onended = () => { call.remoteVideoTracks.delete(track.id); updateRemoteDmVideoUI(); };
        updateRemoteDmVideoUI();
      }
    };

    const onConn = () => {
      if (pc.connectionState === "connected" || pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
        call.status = "active";
        if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
        applyFreshAudioStream(els.remoteAudio, call.remoteAudioTracks);
        startCallTimer();
      } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        if (call.status === "active" || call.status === "connecting") endCall(true);
      }
    };
    pc.onconnectionstatechange = onConn;
    pc.oniceconnectionstatechange = onConn;
    return pc;
  }

  async function flushDmIce() {
    if (!call.pc || !call.pc.remoteDescription) return;
    while (call.pendingIce.length > 0) {
      try { await call.pc.addIceCandidate(new RTCIceCandidate(call.pendingIce.shift())); } catch (_) { }
    }
  }

  async function startDmCall(targetId, callType) {
    if (!state.me || !targetId || call.status !== "idle") return;
    if (!state.onlineIds.has(targetId)) { showToast("Kullanıcı şu an çevrimdışı.", "error"); return; }

    primeRemoteAudioElements();

    call.status = "outgoing";
    call.mode = "dm";
    call.callId = "c_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
    call.peerUserId = targetId;
    call.groupId = null;
    call.callType = callType === "video" ? "video" : "audio";
    call.isInitiator = true;
    call.facingMode = "user";
    call.micMuted = false;
    call.camOff = call.callType !== "video";
    call.pendingIce = [];
    call.connectedAt = 0;

    const peer = state.users.get(targetId) || { displayName: "Kullanıcı", avatarColor: "#00a884" };
    openCallOverlay(peer.displayName, peer.displayName, peer.avatarColor, call.callType === "video" ? "Görüntülü aranıyor..." : "Sesli aranıyor...");

    call.localStream = await acquireMedia(call.callType === "video");
    if (call.status !== "outgoing") { cleanupCall(); return; }
    if (!call.localStream || call.localStream.getVideoTracks().length === 0) call.camOff = true;
    updateCallUI();

    wsSend({ type: "call_invite", targetUserId: targetId, callId: call.callId, callType: call.callType });

    call.ringTimeout = setTimeout(() => {
      if (call.status === "outgoing" && call.mode === "dm") {
        wsSend({ type: "send_message", conversationId: makeDmId(state.me.id, targetId), recipientId: targetId, text: call.callType === "video" ? "📹 Cevapsız görüntülü arama" : "📞 Cevapsız sesli arama" });
        showToast("Arama yanıtlanmadı.");
        endCall(true);
      }
    }, 45000);
  }

  // ---- STABLE GROUP MULTI-PARTY VIDEO GRID (LARGER TILES + TAP TO ENLARGE & RESTORE) ----
  function toggleGroupSpotlight(peerKey) {
    call.focusedPeerKey = (call.focusedPeerKey === peerKey) ? null : peerKey;
    syncGroupCallGrid();
  }

  function upsertGroupTile(peerKey, displayName, avatarColor, videoTrack, mirror, isMuted) {
    let tile = els.groupCallGrid.querySelector(`[data-peer-id="${peerKey}"]`);
    if (!tile) {
      tile = document.createElement("div");
      tile.className = "gc-tile";
      tile.setAttribute("data-peer-id", peerKey);
      tile.innerHTML = `
        <video class="hidden" autoplay playsinline webkit-playsinline muted></video>
        <div class="gc-tile-avatar"><div class="avatar lg"></div></div>
        <span class="gc-tile-label"></span>
        <button class="gc-zoom-badge" type="button" title="Büyüt / Küçült">⤢</button>
      `;
      tile.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleGroupSpotlight(peerKey);
      });
      els.groupCallGrid.appendChild(tile);
    }

    const vid = tile.querySelector("video");
    const avWrap = tile.querySelector(".gc-tile-avatar");
    const av = avWrap.querySelector(".avatar");
    const lbl = tile.querySelector(".gc-tile-label");
    const zoomBtn = tile.querySelector(".gc-zoom-badge");

    const isFocused = call.focusedPeerKey === peerKey;
    tile.classList.toggle("focused", isFocused);
    if (zoomBtn) zoomBtn.textContent = isFocused ? "⤡ Küçült" : "⤢";

    av.style.background = avatarColor || "#00a884";
    av.textContent = getInitials(displayName);
    lbl.textContent = displayName + (isMuted ? " 🔇" : "");
    vid.classList.toggle("mirror", !!mirror);

    if (videoTrack && videoTrack.readyState === "live" && videoTrack.enabled && !videoTrack.muted) {
      if (vid.dataset.trackId !== videoTrack.id || !vid.srcObject) {
        vid.srcObject = new MediaStream([videoTrack]);
        vid.dataset.trackId = videoTrack.id;
      }
      vid.muted = true;
      vid.play().catch(() => {});
      vid.classList.remove("hidden");
      avWrap.classList.add("hidden");
    } else {
      if (vid.srcObject) { vid.srcObject = null; vid.dataset.trackId = ""; }
      vid.classList.add("hidden");
      avWrap.classList.remove("hidden");
    }
  }

  function syncGroupCallGrid() {
    if (call.mode !== "group") return;
    const activeKeys = new Set(["self"]);
    call.groupPeers.forEach((_, peerId) => activeKeys.add(peerId));

    if (call.focusedPeerKey && !activeKeys.has(call.focusedPeerKey)) {
      call.focusedPeerKey = null;
    }

    // Remove stale tiles only
    Array.from(els.groupCallGrid.querySelectorAll(".gc-tile")).forEach((el) => {
      if (!activeKeys.has(el.getAttribute("data-peer-id"))) el.remove();
    });

    const total = activeKeys.size;
    const countClass = total === 1 ? " count-1" : (total === 2 ? " count-2" : (total === 3 ? " count-3" : (total === 4 ? " count-4" : "")));
    const spotlightClass = call.focusedPeerKey ? " spotlight-mode" : "";
    els.groupCallGrid.className = "group-call-grid" + countClass + spotlightClass;

    // Update self tile
    const selfVidTrack = (!call.camOff && call.localStream)
      ? call.localStream.getVideoTracks().find((t) => t.readyState === "live" && t.enabled)
      : null;
    upsertGroupTile("self", `${state.me.displayName} (Sen)`, state.me.avatarColor, selfVidTrack, call.facingMode !== "environment", call.micMuted);

    // Update every remote participant tile in the group simultaneously!
    call.groupPeers.forEach((peerObj, peerId) => {
      const u = state.users.get(peerId) || { displayName: "Katılımcı", avatarColor: "#6366f1" };
      const vTrack = Array.from(peerObj.videoTracks.values()).find((t) => t.readyState === "live" && !t.muted) || null;
      upsertGroupTile(peerId, u.displayName, u.avatarColor, vTrack, false, false);
    });
  }

  function createGroupPeer(peerId) {
    if (call.groupPeers.has(peerId)) return call.groupPeers.get(peerId);
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioTracks = new Map();
    const videoTracks = new Map();
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.muted = false;
    audioEl.volume = 1.0;
    audioEl.setAttribute("webkit-playsinline", "");
    els.remoteAudioPool.appendChild(audioEl);

    const peerObj = { pc, audioTracks, videoTracks, audioEl, pendingIce: [] };
    call.groupPeers.set(peerId, peerObj);

    attachLocalTracksToPc(pc);

    pc.onicecandidate = (e) => {
      if (e.candidate && call.groupId) {
        wsSend({
          type: "group_webrtc_ice",
          groupId: call.groupId,
          targetUserId: peerId,
          candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate
        });
      }
    };

    pc.ontrack = (e) => {
      const t = e.track;
      if (!t) return;
      if (t.kind === "audio") {
        audioTracks.set(t.id, t);
        applyFreshAudioStream(audioEl, audioTracks);
        t.onunmute = () => applyFreshAudioStream(audioEl, audioTracks);
      } else if (t.kind === "video") {
        videoTracks.set(t.id, t);
        t.onmute = syncGroupCallGrid;
        t.onunmute = syncGroupCallGrid;
        t.onended = () => { videoTracks.delete(t.id); syncGroupCallGrid(); };
        syncGroupCallGrid();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        applyFreshAudioStream(audioEl, audioTracks);
        syncGroupCallGrid();
      }
    };

    syncGroupCallGrid();
    return peerObj;
  }

  function removeGroupPeer(peerId) {
    const p = call.groupPeers.get(peerId);
    if (!p) return;
    try { p.pc.close(); } catch (_) { }
    try { p.audioEl.remove(); } catch (_) { }
    call.groupPeers.delete(peerId);
    if (call.focusedPeerKey === peerId) call.focusedPeerKey = null;
    syncGroupCallGrid();
  }

  async function startOrJoinGroupCall(groupId, callType) {
    if (!state.me || !groupId || call.status !== "idle") return;
    const g = state.groups.get(groupId);
    if (!g) return;

    primeRemoteAudioElements();

    call.status = "active";
    call.mode = "group";
    call.groupId = groupId;
    call.peerUserId = null;
    call.callType = callType === "video" ? "video" : "audio";
    call.isInitiator = !(g.activeCall && g.activeCall.participantIds && g.activeCall.participantIds.length > 0);
    call.facingMode = "user";
    call.micMuted = false;
    call.camOff = call.callType !== "video";
    call.connectedAt = 0;

    openCallOverlay(g.name, g.name, g.avatarColor, "Gruba bağlanılıyor...");

    call.localStream = await acquireMedia(call.callType === "video");
    if (call.status !== "active" || call.mode !== "group") { cleanupCall(); return; }
    if (!call.localStream || call.localStream.getVideoTracks().length === 0) call.camOff = true;
    updateCallUI();
    startCallTimer();

    wsSend({
      type: call.isInitiator ? "group_call_start" : "group_call_join",
      groupId: groupId,
      callType: call.callType
    });
  }

  async function acceptIncomingCall() {
    if (call.status !== "incoming") return;
    primeRemoteAudioElements();

    if (call.mode === "group") {
      const gid = call.groupId;
      const ctype = call.callType;
      await stopCallTones();
      call.status = "idle";
      els.incomingCallModal.classList.add("hidden");
      await startOrJoinGroupCall(gid, ctype);
      return;
    }

    await stopCallTones();
    call.status = "connecting";
    call.micMuted = false;
    call.facingMode = "user";
    call.camOff = call.callType !== "video";
    const peer = state.users.get(call.peerUserId) || { displayName: "Kullanıcı", avatarColor: "#00a884" };
    openCallOverlay(peer.displayName, peer.displayName, peer.avatarColor, "Bağlanıyor...");

    call.localStream = await acquireMedia(call.callType === "video");
    if (call.status !== "connecting") { cleanupCall(); return; }
    if (!call.localStream || call.localStream.getVideoTracks().length === 0) call.camOff = true;
    updateCallUI();
    createDmPeerConnection();
    wsSend({ type: "call_accept", targetUserId: call.peerUserId, callId: call.callId });
  }

  function endCall(notify) {
    const mode = call.mode, peerId = call.peerUserId, gid = call.groupId, cid = call.callId, init = call.isInitiator;
    const dur = call.connectedAt ? Math.floor((Date.now() - call.connectedAt) / 1000) : 0;
    const label = call.callType === "video" ? "📹 Görüntülü arama" : "📞 Sesli arama";

    if (notify) {
      if (mode === "group" && gid) {
        wsSend({ type: "group_call_leave", groupId: gid });
        if (init && call.connectedAt) {
          wsSend({ type: "send_message", conversationId: "grp:" + gid, text: `${label} (Grup) • ${formatDuration(dur)}` });
        }
      } else if (peerId && cid) {
        wsSend({ type: "call_end", targetUserId: peerId, callId: cid });
        if (init && call.connectedAt) {
          wsSend({ type: "send_message", conversationId: makeDmId(state.me.id, peerId), recipientId: peerId, text: `${label} • ${formatDuration(dur)}` });
        }
      }
    }
    cleanupCall();
  }

  function cleanupCall() {
    stopCallTones();
    if (call.timerInterval) { clearInterval(call.timerInterval); call.timerInterval = null; }
    if (call.statsInterval) { clearInterval(call.statsInterval); call.statsInterval = null; }
    if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
    if (call.pc) { try { call.pc.close(); } catch (_) { } call.pc = null; }
    call.groupPeers.forEach((p) => { try { p.pc.close(); } catch (_) { } try { p.audioEl.remove(); } catch (_) { } });
    call.groupPeers.clear();
    call.focusedPeerKey = null;
    if (call.localStream) { call.localStream.getTracks().forEach((t) => t.stop()); call.localStream = null; }
    call.remoteAudioTracks = new Map(); call.remoteVideoTracks = new Map(); call.pendingIce = [];
    call.status = "idle"; call.mode = "dm"; call.callId = null; call.peerUserId = null; call.groupId = null; call.connectedAt = 0;

    els.remoteVideo.srcObject = null; els.remoteVideo.dataset.trackId = "";
    els.remoteAudio.srcObject = null;
    els.localVideo.srcObject = null; els.localVideo.dataset.trackId = "";
    els.groupCallGrid.innerHTML = ""; els.groupCallGrid.classList.add("hidden");
    els.incomingCallModal.classList.add("hidden"); els.callOverlay.classList.add("hidden"); els.callMiniBar.classList.add("hidden");
    updateMicIndicator("", false);
    renderChatHeader();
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
      const pcs = call.mode === "group" ? Array.from(call.groupPeers.values()).map((p) => p.pc) : (call.pc ? [call.pc] : []);
      for (const pc of pcs) {
        const sender = pc.getSenders().find((x) => x.track && x.track.kind === "video");
        if (sender) await sender.replaceTrack(newTrack);
      }
      updateCallUI();
    } catch (_) { showToast("Diğer kamera bulunamadı.", "error"); }
  }

  async function handleCallSignal(evt) {
    switch (evt.type) {
      // ---- DM CALL SIGNALS ----
      case "call_invite": {
        if (call.status !== "idle") {
          wsSend({ type: "call_reject", targetUserId: evt.fromUserId, callId: evt.callId, reason: "busy" });
          return;
        }
        call.status = "incoming"; call.mode = "dm"; call.callId = evt.callId; call.peerUserId = evt.fromUserId;
        call.groupId = null; call.callType = evt.callType === "video" ? "video" : "audio"; call.isInitiator = false; call.pendingIce = []; call.connectedAt = 0;
        const c = state.users.get(evt.fromUserId) || { displayName: "Bir kullanıcı", avatarColor: "#00a884" };
        els.incomingCallAvatar.style.background = c.avatarColor || "#00a884";
        els.incomingCallAvatar.textContent = getInitials(c.displayName);
        els.incomingCallName.textContent = c.displayName;
        els.incomingCallType.textContent = call.callType === "video" ? "Gelen Görüntülü Arama..." : "Gelen Sesli Arama...";
        els.incomingCallModal.classList.remove("hidden");
        playIncomingRingtone();
        break;
      }
      case "call_accept": {
        if (call.status !== "outgoing" || call.mode !== "dm" || evt.callId !== call.callId) return;
        if (call.ringTimeout) { clearTimeout(call.ringTimeout); call.ringTimeout = null; }
        call.status = "connecting"; setCallStatus("Bağlanıyor...");
        const pc = createDmPeerConnection();
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        wsSend({ type: "webrtc_offer", targetUserId: call.peerUserId, callId: call.callId, sdp: offer });
        break;
      }
      case "call_reject": {
        if (evt.callId !== call.callId) return;
        const msg = evt.reason === "busy" ? "Kullanıcı meşgul." : "Arama reddedildi.";
        if (call.isInitiator && call.peerUserId) {
          wsSend({ type: "send_message", conversationId: makeDmId(state.me.id, call.peerUserId), recipientId: call.peerUserId, text: (call.callType === "video" ? "📹 " : "📞 ") + msg });
        }
        showToast(msg, "error"); cleanupCall();
        break;
      }
      case "call_end":
        if (call.mode === "dm" && call.status !== "idle") { showToast("Görüşme sonlandırıldı."); cleanupCall(); }
        break;
      case "call_error":
        showToast(evt.message || "Arama yapılamadı.", "error");
        if (call.status === "outgoing") cleanupCall();
        break;
      case "webrtc_offer": {
        if (call.mode !== "dm" || evt.callId !== call.callId || !evt.sdp) return;
        if (!call.pc) createDmPeerConnection();
        await call.pc.setRemoteDescription(new RTCSessionDescription(evt.sdp));
        await flushDmIce();
        const ans = await call.pc.createAnswer();
        await call.pc.setLocalDescription(ans);
        wsSend({ type: "webrtc_answer", targetUserId: call.peerUserId, callId: call.callId, sdp: ans });
        break;
      }
      case "webrtc_answer":
        if (call.mode === "dm" && evt.callId === call.callId && evt.sdp && call.pc) {
          await call.pc.setRemoteDescription(new RTCSessionDescription(evt.sdp));
          await flushDmIce();
        }
        break;
      case "webrtc_ice":
        if (call.mode === "dm" && evt.callId === call.callId && evt.candidate) {
          if (call.pc && call.pc.remoteDescription) { try { await call.pc.addIceCandidate(new RTCIceCandidate(evt.candidate)); } catch (_) { } }
          else call.pendingIce.push(evt.candidate);
        }
        break;

      // ---- GROUP MESH CALL SIGNALS ----
      case "group_call_ring":
      case "group_call_update": {
        const g = state.groups.get(evt.groupId);
        if (g) {
          g.activeCall = { callId: evt.callId, callType: evt.callType, startedBy: evt.fromUserId, participantIds: evt.participantIds || [] };
          renderChatsList(); renderChatHeader();
        }
        if (evt.type === "group_call_ring" && call.status === "idle") {
          call.status = "incoming"; call.mode = "group"; call.groupId = evt.groupId; call.callId = evt.callId;
          call.callType = evt.callType === "video" ? "video" : "audio"; call.isInitiator = false;
          const gName = evt.groupName || (g ? g.name : "Grup");
          const gColor = g ? g.avatarColor : "#00a884";
          els.incomingCallAvatar.style.background = gColor;
          els.incomingCallAvatar.textContent = getInitials(gName);
          els.incomingCallName.textContent = gName;
          els.incomingCallType.textContent = call.callType === "video" ? "Grup Görüntülü Araması..." : "Grup Sesli Araması...";
          els.incomingCallModal.classList.remove("hidden");
          playIncomingRingtone();
        }
        break;
      }
      case "group_call_joined": {
        if (call.mode !== "group" || call.groupId !== evt.groupId) return;
        call.callId = evt.callId;
        const g = state.groups.get(evt.groupId);
        if (g) g.activeCall = { callId: evt.callId, callType: evt.callType, participantIds: evt.participantIds || [] };
        renderChatsList(); renderChatHeader();

        // Create WebRTC offers to all peers already in the group room
        const peers = evt.existingPeerIds || [];
        for (const peerId of peers) {
          const p = createGroupPeer(peerId);
          try {
            const offer = await p.pc.createOffer();
            await p.pc.setLocalDescription(offer);
            wsSend({ type: "group_webrtc_offer", groupId: evt.groupId, targetUserId: peerId, sdp: offer });
          } catch (_) { }
        }
        syncGroupCallGrid();
        break;
      }
      case "group_call_peer_joined": {
        if (evt.user && evt.user.id) state.users.set(evt.user.id, Object.assign({}, state.users.get(evt.user.id) || {}, evt.user));
        const g = state.groups.get(evt.groupId);
        if (g) g.activeCall = Object.assign({}, g.activeCall || {}, { participantIds: evt.participantIds || [] });
        renderChatsList(); renderChatHeader();
        if (call.mode === "group" && call.groupId === evt.groupId && evt.userId) {
          createGroupPeer(evt.userId);
          showToast(`${(evt.user && evt.user.displayName) || "Bir üye"} aramaya katıldı.`);
        }
        break;
      }
      case "group_call_peer_left": {
        const g = state.groups.get(evt.groupId);
        if (g && g.activeCall) g.activeCall.participantIds = evt.participantIds || [];
        renderChatsList(); renderChatHeader();
        if (call.mode === "group" && call.groupId === evt.groupId && evt.userId) {
          removeGroupPeer(evt.userId);
        }
        break;
      }
      case "group_call_ended": {
        const g = state.groups.get(evt.groupId);
        if (g) g.activeCall = null;
        renderChatsList(); renderChatHeader();
        if (call.mode === "group" && call.groupId === evt.groupId && call.status === "incoming") {
          cleanupCall();
        }
        break;
      }
      case "group_webrtc_offer": {
        if (call.mode !== "group" || call.groupId !== evt.groupId || !evt.fromUserId || !evt.sdp) return;
        const p = createGroupPeer(evt.fromUserId);
        try {
          await p.pc.setRemoteDescription(new RTCSessionDescription(evt.sdp));
          while (p.pendingIce.length > 0) { try { await p.pc.addIceCandidate(new RTCIceCandidate(p.pendingIce.shift())); } catch (_) { } }
          const ans = await p.pc.createAnswer();
          await p.pc.setLocalDescription(ans);
          wsSend({ type: "group_webrtc_answer", groupId: evt.groupId, targetUserId: evt.fromUserId, sdp: ans });
        } catch (_) { }
        break;
      }
      case "group_webrtc_answer": {
        if (call.mode !== "group" || call.groupId !== evt.groupId || !evt.fromUserId || !evt.sdp) return;
        const p = call.groupPeers.get(evt.fromUserId);
        if (!p) return;
        try {
          await p.pc.setRemoteDescription(new RTCSessionDescription(evt.sdp));
          while (p.pendingIce.length > 0) { try { await p.pc.addIceCandidate(new RTCIceCandidate(p.pendingIce.shift())); } catch (_) { } }
        } catch (_) { }
        break;
      }
      case "group_webrtc_ice": {
        if (call.mode !== "group" || call.groupId !== evt.groupId || !evt.fromUserId || !evt.candidate) return;
        const p = call.groupPeers.get(evt.fromUserId);
        if (!p) return;
        if (p.pc.remoteDescription) { try { await p.pc.addIceCandidate(new RTCIceCandidate(evt.candidate)); } catch (_) { } }
        else p.pendingIce.push(evt.candidate);
        break;
      }
    }
  }

  // ================= MODALS & EVENTS =================
  function openAddContactModal() {
    els.addContactUsername.value = ""; els.addContactError.classList.add("hidden");
    els.addContactModal.classList.remove("hidden");
    setTimeout(() => els.addContactUsername.focus(), 60);
  }

  function openCreateGroupModal() {
    els.grpName.value = ""; els.grpDesc.value = "";
    els.createGroupError.classList.add("hidden");
    renderColorSwatches(els.grpColors, state.selectedGrpColor, (c) => { state.selectedGrpColor = c; });

    // Include ALL visible users (saved contacts + DM partners + existing group mates) so nobody is missed!
    const candidates = Array.from(state.users.values()).filter((u) => u.id !== state.me.id && !u.banned);
    els.grpMemberPicker.innerHTML = "";
    if (candidates.length === 0) {
      els.grpMemberPicker.innerHTML = `<div class="m-row-sub">Henüz kişi eklemedin; grubu şimdi kurup sonradan da üye ekleyebilirsin.</div>`;
    } else {
      candidates.forEach((u) => {
        const lbl = document.createElement("label");
        lbl.className = "picker-row";
        lbl.innerHTML = `<input type="checkbox" value="${escapeHtml(u.id)}" /><span><strong>${escapeHtml(u.displayName)}</strong> (@${escapeHtml(u.username)})</span>`;
        els.grpMemberPicker.appendChild(lbl);
      });
    }
    els.createGroupModal.classList.remove("hidden");
    setTimeout(() => els.grpName.focus(), 60);
  }

  function bindEvents() {
    const switchAuth = (mode) => {
      showAuthError("");
      els.tabLogin.classList.toggle("active", mode === "login");
      els.tabRegister.classList.toggle("active", mode === "register");
      els.tabAdminLogin.classList.toggle("active", mode === "admin");
      els.loginForm.classList.toggle("hidden", mode !== "login");
      els.registerForm.classList.toggle("hidden", mode !== "register");
      els.adminLoginForm.classList.toggle("hidden", mode !== "admin");
    };
    els.tabLogin.addEventListener("click", () => switchAuth("login"));
    els.tabRegister.addEventListener("click", () => switchAuth("register"));
    els.tabAdminLogin.addEventListener("click", () => switchAuth("admin"));

    els.adminLoginForm.addEventListener("submit", async (e) => {
      e.preventDefault(); showAuthError("");
      try {
        const res = await api("/api/auth/admin-login", {
          method: "POST",
          body: { username: els.adminLoginUsername.value.trim(), password: els.adminLoginPassword.value }
        });
        state.token = res.token; state.me = res.user;
        saveStoredToken(res.token, true);
        els.adminLoginPassword.value = "";
        await enterApp();
        state.panelMode = "admin";
        switchTab("account");
        showToast("Admin paneline hoş geldin!", "success");
      } catch (err) { showAuthError(err.message); }
    });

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
        saveStoredToken(res.token, els.loginRemember.checked); els.loginPassword.value = "";
        await enterApp();
      } catch (err) { showAuthError(err.message); }
    });

    els.registerForm.addEventListener("submit", async (e) => {
      e.preventDefault(); showAuthError("");
      try {
        const res = await api("/api/auth/register", { method: "POST", body: { displayName: els.regDisplayName.value.trim(), username: els.regUsername.value.trim(), password: els.regPassword.value, avatarColor: state.selectedRegColor } });
        state.token = res.token; state.me = res.user;
        saveStoredToken(res.token, true); els.regPassword.value = "";
        showToast("Hesabın oluşturuldu!", "success"); await enterApp();
      } catch (err) { showAuthError(err.message); }
    });

    els.btnLogout.addEventListener("click", async () => {
      try { await api("/api/auth/logout", { method: "POST" }); } catch (_) { }
      clearStoredToken(); state.token = null; showAuthView();
    });

    document.querySelectorAll("[data-mtab]").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.getAttribute("data-mtab"))));
    document.querySelectorAll("[data-pmode]").forEach((btn) => btn.addEventListener("click", () => setPanelMode(btn.getAttribute("data-pmode"))));

    els.btnOpenCreateGroup.addEventListener("click", openCreateGroupModal);
    els.btnBarCreateGroup.addEventListener("click", openCreateGroupModal);
    els.btnBarAddContact.addEventListener("click", openAddContactModal);
    els.btnCloseCreateGroup.addEventListener("click", () => els.createGroupModal.classList.add("hidden"));
    els.createGroupModal.addEventListener("click", (e) => { if (e.target === els.createGroupModal) els.createGroupModal.classList.add("hidden"); });

    els.createGroupForm.addEventListener("submit", async (e) => {
      e.preventDefault(); els.createGroupError.classList.add("hidden");
      const memberIds = Array.from(els.grpMemberPicker.querySelectorAll("input:checked")).map((i) => i.value);
      try {
        const res = await api("/api/groups", {
          method: "POST",
          body: { name: els.grpName.value.trim(), description: els.grpDesc.value.trim(), avatarColor: state.selectedGrpColor, memberIds }
        });
        if (Array.isArray(res.members)) res.members.forEach((u) => state.users.set(u.id, u));
        state.groups.set(res.group.id, res.group);
        els.createGroupModal.classList.add("hidden");
        showToast(`"${res.group.name}" grubu oluşturuldu!`, "success");
        renderChatsList();
        openConversation("grp:" + res.group.id);
      } catch (err) {
        els.createGroupError.textContent = err.message;
        els.createGroupError.classList.remove("hidden");
      }
    });

    els.btnToggleSearch.addEventListener("click", () => {
      els.topbarSearchWrap.classList.toggle("hidden");
      if (!els.topbarSearchWrap.classList.contains("hidden")) els.sidebarSearch.focus();
      else { state.searchQuery = ""; els.sidebarSearch.value = ""; renderChatsList(); renderContactsList(); }
    });
    els.btnCloseSearch.addEventListener("click", () => { els.topbarSearchWrap.classList.add("hidden"); state.searchQuery = ""; els.sidebarSearch.value = ""; renderChatsList(); renderContactsList(); });
    els.sidebarSearch.addEventListener("input", () => { state.searchQuery = els.sidebarSearch.value; renderChatsList(); renderContactsList(); });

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
      } catch (err) { els.addContactError.textContent = err.message; els.addContactError.classList.remove("hidden"); }
    });

    els.btnChatBack.addEventListener("click", closeChatScreen);
    els.btnChatInfo.addEventListener("click", openInfoSheet);
    els.btnInfoBack.addEventListener("click", () => els.infoSheet.classList.add("hidden"));
    els.btnJoinGroupCall.addEventListener("click", () => {
      const gid = getGroupIdFromConv(state.activeConvId);
      const g = gid && state.groups.get(gid);
      if (g && g.activeCall) startOrJoinGroupCall(gid, g.activeCall.callType);
    });

    window.addEventListener("popstate", () => {
      if (!els.infoSheet.classList.contains("hidden")) { els.infoSheet.classList.add("hidden"); return; }
      if (!els.chatScreen.classList.contains("hidden")) closeChatScreen();
    });

    els.composerForm.addEventListener("submit", (e) => { e.preventDefault(); sendMessage(); });
    els.messageInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
    els.messageInput.addEventListener("input", () => {
      els.messageInput.style.height = "auto";
      els.messageInput.style.height = Math.min(els.messageInput.scrollHeight, 110) + "px";
      if (els.messageInput.value.trim()) { sendTyping(true); clearTimeout(state.typingTimeout); state.typingTimeout = setTimeout(() => sendTyping(false), 2000); }
      else sendTyping(false);
    });

    els.btnAttach.addEventListener("click", () => els.fileInput.click());
    els.fileInput.addEventListener("change", () => {
      const f = els.fileInput.files && els.fileInput.files[0];
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) { showToast("En fazla 2 MB fotoğraf seçebilirsin.", "error"); return; }
      const r = new FileReader();
      r.onload = () => { state.pendingImageData = r.result; els.imagePreviewThumb.src = r.result; els.imagePreviewName.textContent = f.name || "Fotoğraf"; els.imagePreviewBar.classList.remove("hidden"); };
      r.readAsDataURL(f);
    });
    els.btnRemoveImage.addEventListener("click", () => { state.pendingImageData = ""; els.fileInput.value = ""; els.imagePreviewBar.classList.add("hidden"); });

    EMOJIS.forEach((em) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "emoji-btn"; b.textContent = em;
      b.addEventListener("click", () => { els.messageInput.value += em; els.messageInput.focus(); });
      els.emojiPopover.appendChild(b);
    });
    els.btnEmoji.addEventListener("click", () => els.emojiPopover.classList.toggle("hidden"));

    // Owner Panels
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
        els.pwdCurrent.value = els.pwdNew.value = els.pwdConfirm.value = ""; showToast("Şifre güncellendi.", "success");
      } catch (err) { showToast(err.message, "error"); }
    });
    els.btnRevokeOtherSessions.addEventListener("click", async () => { await api("/api/account/sessions/revoke-others", { method: "POST" }); showToast("Diğer oturumlar kapatıldı.", "success"); loadAccountPanel(); });
    els.accBtnSound.addEventListener("click", () => { state.soundEnabled = !state.soundEnabled; localStorage.setItem("sohbet_sound", state.soundEnabled ? "on" : "off"); els.accBtnSound.textContent = state.soundEnabled ? "Açık" : "Kapalı"; });

    els.btnAdminRefresh.addEventListener("click", loadAdminPanel);
    els.adminUserSearch.addEventListener("input", renderAdminUsers);
    els.adminMsgSearch.addEventListener("input", renderAdminMessages);
    document.querySelectorAll("[data-asub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sub = btn.getAttribute("data-asub");
        document.querySelectorAll("[data-asub]").forEach((b) => b.classList.toggle("active", b === btn));
        ["users", "groups", "messages", "broadcast"].forEach((name) => $("asub-" + name).classList.toggle("hidden", name !== sub));
      });
    });
    els.adminBroadcastForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const txt = els.adminBroadcastText.value.trim();
      if (!txt) return;
      try {
        const r = await api("/api/admin/broadcast", { method: "POST", body: { text: txt } });
        els.adminBroadcastText.value = "";
        showToast(`Duyuru ${r.sentCount || 0} kullanıcıya gönderildi!`, "success");
      } catch (err) { showToast(err.message, "error"); }
    });
    els.btnAdminAddUser.addEventListener("click", () => {
      els.admNewDisplayName.value = els.admNewUsername.value = els.admNewPassword.value = "";
      renderColorSwatches(els.admNewColors, state.selectedAdmColor, (c) => { state.selectedAdmColor = c; });
      els.adminAddModal.classList.remove("hidden");
    });
    els.btnCloseAdminAdd.addEventListener("click", () => els.adminAddModal.classList.add("hidden"));
    els.adminAddForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await api("/api/admin/users", { method: "POST", body: { displayName: els.admNewDisplayName.value.trim(), username: els.admNewUsername.value.trim(), password: els.admNewPassword.value, role: "user", avatarColor: state.selectedAdmColor } });
        els.adminAddModal.classList.add("hidden"); showToast("Kullanıcı eklendi.", "success"); loadAdminPanel();
      } catch (err) { showToast(err.message, "error"); }
    });

    // Call Controls (works for BOTH 1-to-1 DM and Group Calls!)
    els.btnVoiceCall.addEventListener("click", () => {
      if (isGroupConv(state.activeConvId)) startOrJoinGroupCall(getGroupIdFromConv(state.activeConvId), "audio");
      else { const id = getOtherUserId(state.activeConvId); if (id) startDmCall(id, "audio"); }
    });
    els.btnVideoCall.addEventListener("click", () => {
      if (isGroupConv(state.activeConvId)) startOrJoinGroupCall(getGroupIdFromConv(state.activeConvId), "video");
      else { const id = getOtherUserId(state.activeConvId); if (id) startDmCall(id, "video"); }
    });
    els.btnAcceptCall.addEventListener("click", acceptIncomingCall);
    els.btnRejectCall.addEventListener("click", () => {
      if (call.status === "incoming" && call.mode === "dm") wsSend({ type: "call_reject", targetUserId: call.peerUserId, callId: call.callId, reason: "declined" });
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
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: call.facingMode, width: { ideal: 640 }, height: { ideal: 480 } } });
        const track = s.getVideoTracks()[0];
        if (!call.localStream) call.localStream = new MediaStream();
        call.localStream.addTrack(track);
        call.camOff = false;
        if (call.mode === "group") {
          for (const [peerId, p] of call.groupPeers.entries()) {
            const sender = p.pc.getSenders().find((x) => x.track && x.track.kind === "video");
            if (sender) await sender.replaceTrack(track);
            else {
              p.pc.addTrack(track, call.localStream);
              const off = await p.pc.createOffer();
              await p.pc.setLocalDescription(off);
              wsSend({ type: "group_webrtc_offer", groupId: call.groupId, targetUserId: peerId, sdp: off });
            }
          }
        } else if (call.pc) {
          const sender = call.pc.getSenders().find((x) => x.track && x.track.kind === "video");
          if (sender) await sender.replaceTrack(track);
          else {
            call.pc.addTrack(track, call.localStream);
            const off = await call.pc.createOffer();
            await call.pc.setLocalDescription(off);
            wsSend({ type: "webrtc_offer", targetUserId: call.peerUserId, callId: call.callId, sdp: off });
          }
        }
        updateCallUI();
      } catch (_) { showToast("Kamera açılamadı.", "error"); }
    });
    els.btnCallFlip.addEventListener("click", flipCamera);
    els.btnCallAudioFix.addEventListener("click", () => refreshCallAudioAndMic(false));
    els.btnCallMinimize.addEventListener("click", () => { els.callOverlay.classList.add("hidden"); els.callMiniBar.classList.remove("hidden"); });
    els.btnCallExpand.addEventListener("click", () => { els.callMiniBar.classList.add("hidden"); els.callOverlay.classList.remove("hidden"); });

    els.btnCloseLightbox.addEventListener("click", () => els.lightboxModal.classList.add("hidden"));
    els.lightboxModal.addEventListener("click", (e) => { if (e.target === els.lightboxModal) els.lightboxModal.classList.add("hidden"); });

    window.addEventListener("beforeunload", () => {
      if (call.status !== "idle") endCall(true);
    });

    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); state.deferredInstallPrompt = e; els.installBanner.classList.remove("hidden"); });
    els.btnPwaInstall.addEventListener("click", async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt(); await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null; els.installBanner.classList.add("hidden");
    });
    els.btnPwaDismiss.addEventListener("click", () => els.installBanner.classList.add("hidden"));
  }

  async function init() {
    applyTheme(state.theme);
    renderColorSwatches(els.regColors, state.selectedRegColor, (c) => { state.selectedRegColor = c; });
    if (isMultiTab) { els.multiTabBadge.classList.remove("hidden"); els.loginRemember.checked = false; }
    bindEvents();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

    const stored = loadStoredToken();
    if (stored) {
      state.token = stored;
      try {
        const res = await api("/api/me");
        state.me = res.user;
        await enterApp();
        return;
      } catch (_) { clearStoredToken(); state.token = null; }
    }
    showAuthView();
  }

  init();
})();
