(() => {
  const copy = {
    ro: {
      messagesTitle: "Mesaje",
      wallNote: "Chatul și fișierele The Wall sunt stocate în Supabase fără E2EE; semnalizarea apelurilor trece prin Supabase.",
      matrixNote: "Matrix folosește criptare end-to-end. Contul Matrix este separat de The Wall.",
      conversations: "Conversații",
      chooseContact: "Alege o persoană pe care o urmărești pentru a începe.",
      signInWall: "Conectează-te la The Wall pentru a folosi mesajele.",
      signInButton: "Conectare",
      connectMatrix: "Conectează Matrix",
      matrixCopy: "Folosește contul tău separat de pe matrix.org. The Wall nu salvează parola; aceasta este trimisă direct către Matrix.org.",
      matrixUser: "ID Matrix",
      matrixPassword: "Parolă Matrix",
      connect: "Conectează-te la Matrix",
      createAccount: "Creează-ți mai întâi contul Matrix pe matrix.org.",
      disconnect: "Deconectează Matrix",
      notLinked: "Cont Matrix neconectat",
      linked: "Matrix conectat",
      noMatrixIdentity: "Această persoană nu și-a conectat încă un cont Matrix.",
      followToStart: "Urmărește această persoană înainte de a începe o conversație Matrix nouă.",
      followToReply: "Urmărește această persoană pentru a-i putea trimite mesaje noi.",
      selectContact: "Selectează o persoană pentru a începe conversația.",
      writeMessage: "Scrie un mesaj...",
      send: "Trimite",
      copyKey: "Copiază",
      modeSelect: "Modul de mesagerie",
      emptyMessages: "Niciun mesaj încă. Spune salut!",
      matrixRecoveryTitle: "Salvează cheia de recuperare",
      matrixRecoveryCopy: "Păstrează această cheie separat și într-un loc sigur. Fără ea, istoricul criptat poate fi imposibil de recuperat.",
      savedKey: "Am salvat cheia",
      enterRecoveryTitle: "Introdu cheia de recuperare",
      enterRecoveryCopy: "Matrix are nevoie de cheia de recuperare pentru a accesa istoricul criptat. Cheia nu va fi salvată de The Wall.",
      continue: "Continuă",
      cancel: "Anulează",
      setupFailed: "Configurarea Matrix a eșuat.",
      loading: "Se încarcă...",
      unavailable: "Mesajele nu sunt configurate. Aplică migrările Supabase pentru mesaje și grupuri.",
      newGroup: "Grup nou",
      groupName: "Numele grupului",
      groupMembers: "Alege cel puțin două persoane pe care le urmărești.",
      createGroup: "Creează grupul",
      attachVideo: "Atașează videoclip",
      recordVoice: "Înregistrează mesaj vocal",
      stopRecording: "Oprește înregistrarea",
      recording: "Înregistrare…",
      startCall: "Apel audio",
      answerCall: "Răspunde",
      endCall: "Închide",
      incomingCall: "Apel audio de la",
      calling: "Se apelează…",
      callConnected: "Apel conectat",
      callConnecting: "Se conectează apelul…",
      callNetwork: "Conexiunea directă nu a reușit. Rețeaua poate necesita un server TURN.",
      callUnavailable: "Apelul nu este disponibil în acest browser.",
      callGroupUnavailable: "Apelurile audio sunt disponibile doar în conversațiile 1 la 1.",
      groupEmpty: "Nu există conversații de grup încă.",
      groupMode: "Grup",
      members: "membri",
      mediaLoad: "Încarcă media criptată",
      mediaError: "Nu s-a putut încărca fișierul media."
    },
    en: {
      messagesTitle: "Messages",
      wallNote: "The Wall chat and files are stored in Supabase without E2EE; call signaling passes through Supabase.",
      matrixNote: "Matrix uses end-to-end encryption. Your Matrix account is separate from The Wall.",
      conversations: "Conversations",
      chooseContact: "Choose someone you follow to start a conversation.",
      signInWall: "Sign in to The Wall to use messages.",
      signInButton: "Sign in",
      connectMatrix: "Connect Matrix",
      matrixCopy: "Use your separate matrix.org account. The Wall does not store your password; it is sent directly to Matrix.org.",
      matrixUser: "Matrix ID",
      matrixPassword: "Matrix password",
      connect: "Sign in to Matrix",
      createAccount: "Create your Matrix account on matrix.org first.",
      disconnect: "Disconnect Matrix",
      notLinked: "Matrix account not connected",
      linked: "Matrix connected",
      noMatrixIdentity: "This person has not connected a Matrix account yet.",
      followToStart: "Follow this person before starting a new Matrix conversation.",
      followToReply: "Follow this person to send new messages.",
      selectContact: "Select someone to start a conversation.",
      writeMessage: "Write a message...",
      send: "Send",
      copyKey: "Copy",
      modeSelect: "Messaging mode",
      emptyMessages: "No messages yet. Say hello!",
      matrixRecoveryTitle: "Save your recovery key",
      matrixRecoveryCopy: "Keep this key separately in a safe place. Without it, encrypted history may be impossible to recover.",
      savedKey: "I saved the key",
      enterRecoveryTitle: "Enter your recovery key",
      enterRecoveryCopy: "Matrix needs your recovery key to access encrypted history. The Wall will not save it.",
      continue: "Continue",
      cancel: "Cancel",
      setupFailed: "Matrix setup failed.",
      loading: "Loading...",
      unavailable: "Messages are not configured. Apply the Supabase messaging and groups migrations.",
      newGroup: "New group",
      groupName: "Group name",
      groupMembers: "Choose at least two people you follow.",
      createGroup: "Create group",
      attachVideo: "Attach video",
      recordVoice: "Record voice message",
      stopRecording: "Stop recording",
      recording: "Recording…",
      startCall: "Audio call",
      answerCall: "Answer",
      endCall: "Hang up",
      incomingCall: "Audio call from",
      calling: "Calling…",
      callConnected: "Call connected",
      callConnecting: "Connecting call…",
      callNetwork: "The direct connection failed. This network may require a TURN server.",
      callUnavailable: "Calling is unavailable in this browser.",
      callGroupUnavailable: "Audio calls are available only in one-to-one conversations.",
      groupEmpty: "No group conversations yet.",
      groupMode: "Group",
      members: "members",
      mediaLoad: "Load encrypted media",
      mediaError: "Could not load this media file."
    }
  };

  const $ = (selector) => document.querySelector(selector);
  const html = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
  const lang = () => document.documentElement.lang?.toLowerCase().startsWith("ro") ? "ro" : "en";
  const text = (key) => copy[lang()][key] || copy.en[key] || key;
  const state = {
    mode: "wall",
    messagesOpen: false,
    wallUserId: null,
    contacts: [],
    groups: [],
    selectedContactId: null,
    selectedGroupId: null,
    conversationId: null,
    matrixRoomId: null,
    matrixConnectedId: null,
    messageSubscription: null,
    conversationSubscription: null,
    groupSubscription: null,
    callSignalSubscription: null,
    activeCall: null,
    recorder: null,
    recordingStream: null,
    recordingChunks: [],
    recordingTooLarge: false,
    callTimer: null,
    objectUrls: new Set()
  };

  const placeholder = $("#messages-placeholder");
  const loginPanel = $("#matrix-login-panel");
  const connectedPanel = $("#matrix-connected-panel");
  const conversationPanel = $("#messages-conversation");
  const loginForm = $("#matrix-login-form");
  const loginError = $("#matrix-login-error");
  const messageError = $("#message-form-error");
  const loadError = $("#messages-load-error");

  function showError(element, error) {
    element.textContent = error instanceof Error ? error.message : String(error);
    element.classList.remove("hidden");
  }

  function hideError(element) {
    element.textContent = "";
    element.classList.add("hidden");
  }

  function recoveryDialog() {
    let dialog = $("#matrix-recovery-dialog");
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.className = "recovery-dialog";
    dialog.id = "matrix-recovery-dialog";
    document.body.append(dialog);
    return dialog;
  }

  function requestRecoveryKey() {
    return new Promise((resolve) => {
      const dialog = recoveryDialog();
      dialog.innerHTML = `<form method="dialog" id="matrix-recovery-form">
        <h2>${html(text("enterRecoveryTitle"))}</h2>
        <p>${html(text("enterRecoveryCopy"))}</p>
        <label class="form-field">${html(text("matrixRecoveryTitle"))}<input name="recoveryKey" autocomplete="off" required/></label>
        <div class="dialog-actions"><button type="button" data-recovery-cancel>${html(text("cancel"))}</button><button class="button button-dark" type="submit">${html(text("continue"))}</button></div>
      </form>`;
      const form = dialog.querySelector("#matrix-recovery-form");
      const finish = (value) => {
        dialog.close();
        resolve(value);
      };
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        finish(String(new FormData(form).get("recoveryKey") || "").trim());
      }, { once: true });
      form.querySelector("[data-recovery-cancel]").addEventListener("click", () => finish(null), { once: true });
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        finish(null);
      }, { once: true });
      dialog.showModal();
      form.elements.recoveryKey.focus();
    });
  }

  function confirmNewRecoveryKey(key) {
    return new Promise((resolve) => {
      const dialog = recoveryDialog();
      dialog.innerHTML = `<form method="dialog" id="matrix-recovery-form">
        <h2>${html(text("matrixRecoveryTitle"))}</h2>
        <p>${html(text("matrixRecoveryCopy"))}</p>
        <textarea readonly aria-label="${html(text("matrixRecoveryTitle"))}"></textarea>
        <p class="form-error hidden" id="recovery-copy-error" role="alert"></p>
        <div class="dialog-actions"><button type="button" data-copy-recovery>${html(text("copyKey"))}</button><button class="button button-dark" type="submit">${html(text("savedKey"))}</button></div>
      </form>`;
      const form = dialog.querySelector("#matrix-recovery-form");
      const keyField = form.querySelector("textarea");
      keyField.value = key;
      const finish = (saved) => {
        dialog.close();
        resolve(saved);
      };
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        finish(true);
      }, { once: true });
      form.querySelector("[data-copy-recovery]").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(key);
        } catch (error) {
          showError(dialog.querySelector("#recovery-copy-error"), error instanceof Error ? error : new Error("Unable to copy the recovery key."));
        }
      });
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        finish(false);
      }, { once: true });
      dialog.showModal();
      keyField.focus();
      keyField.select();
    });
  }

  function configureRecoveryPrompts() {
    if (!window.wallMatrix) return false;
    window.wallMatrix.setRecoveryKeyPrompts({ ask: requestRecoveryKey, showNew: confirmNewRecoveryKey });
    window.wallMatrix.setCallHandler((call, event, detail) => {
      void handleMatrixCall(call, event, detail).catch(showCallError);
    });
    return true;
  }

  function selectedContact() {
    return state.contacts.find((contact) => contact.id === state.selectedContactId) || null;
  }

  function selectedGroup() {
    return state.groups.find((group) => group.id === state.selectedGroupId) || null;
  }

  function activeConversation() {
    const group = selectedGroup();
    return group ? { ...group, isGroup: true } : selectedContact();
  }

  function updateModeUI() {
    document.querySelectorAll("[data-chat-copy]").forEach((element) => {
      const value = text(element.dataset.chatCopy);
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        element.placeholder = value;
        element.setAttribute("aria-label", value);
      } else {
        element.textContent = value;
      }
    });
    $("#messages-view").setAttribute("aria-label", text("messagesTitle"));
    $(".messages-mode-switch").setAttribute("aria-label", text("modeSelect"));
    document.querySelectorAll("[data-chat-mode]").forEach((button) => {
      const selected = button.dataset.chatMode === state.mode;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    $("#messages-security-note").textContent = text(state.mode === "matrix" ? "matrixNote" : "wallNote");
    $("#messages-contact-list").dataset.mode = state.mode;
  }

  function renderContacts() {
    const list = $("#messages-contact-list");
    if (!state.contacts.length && !state.groups.length) {
      list.innerHTML = `<p class="messages-empty">${html(text("chooseContact"))}</p>`;
      return;
    }
    const groups = state.groups.map((group) => `<button type="button" class="messages-contact ${group.id === state.selectedGroupId ? "is-active" : ""}" data-message-group="${html(group.id)}">
      <span class="avatar">#</span>
      <span class="messages-contact-copy"><strong>${html(group.name)}</strong>
        <small>${html(text("groupMode"))} · ${Number(group.memberCount || group.members?.length || 0)} ${html(text("members"))}</small>
      </span>
    </button>`).join("");
    const contacts = state.contacts.map((contact) => {
      const linked = Boolean(contact.matrixUserId);
      return `<button type="button" class="messages-contact ${contact.id === state.selectedContactId ? "is-active" : ""}" data-message-contact="${html(contact.id)}">
        <span class="avatar">${html((contact.display_name || contact.handle || "?").slice(0, 1).toUpperCase())}</span>
        <span class="messages-contact-copy"><strong>${html(contact.display_name || contact.handle)}</strong>
          <small>${state.mode === "matrix" && !linked ? html(text("notLinked")) : `@${html(contact.handle)}`}</small>
        </span>
      </button>`;
    }).join("");
    list.innerHTML = groups + contacts;
  }

  function renderState() {
    const loggedIn = Boolean(state.wallUserId);
    const isMatrix = state.mode === "matrix";
    const connected = Boolean(state.matrixConnectedId);
    const active = activeConversation();
    const hasConversation = Boolean(active);

    placeholder.classList.toggle("hidden", !loggedIn || (isMatrix && !connected) || hasConversation);
    loginPanel.classList.toggle("hidden", !loggedIn || !isMatrix || connected);
    connectedPanel.classList.toggle("hidden", !loggedIn || !isMatrix || !connected);
    conversationPanel.classList.toggle("hidden", !loggedIn || !hasConversation || (isMatrix && !connected));
    $("#messages-new-group").classList.toggle("hidden", !loggedIn || (isMatrix && !connected));
    if (!loggedIn) {
      placeholder.classList.remove("hidden");
      placeholder.innerHTML = `${html(text("signInWall"))}<br/><button class="button button-dark button-small" id="messages-sign-in" type="button">${html(text("signInButton"))}</button>`;
    } else if (isMatrix && !connected) {
      placeholder.classList.add("hidden");
    } else if (!hasConversation) {
      placeholder.textContent = text("selectContact");
    }
    if (connected) {
      $("#matrix-connected-id").textContent = `${text("linked")}: ${state.matrixConnectedId}`;
    }
    const canSend = Boolean(active && (
      active.isGroup
        ? (state.mode === "matrix" ? state.matrixRoomId : state.selectedGroupId)
        : selectedContact()?.isFollowing && state.conversationId && (state.mode !== "matrix" || state.matrixRoomId)
    ));
    const compose = $("#message-compose-form");
    compose.elements.body.disabled = !canSend;
    compose.querySelector('[type="submit"]').disabled = !canSend;
    $("#message-video-input").disabled = !canSend;
    $("#message-record-audio").disabled = !canSend || Boolean(state.activeCall);
    $("#messages-call-start").classList.toggle("hidden", !active || active.isGroup || !selectedContact()?.isFollowing);
    $("#messages-call-start").disabled = !canSend || Boolean(state.activeCall);
    const contact = selectedContact();
    $("#message-policy-note").classList.toggle("hidden", !contact || contact.isFollowing);
  }

  function renderMessages(messages) {
    const list = $("#messages-list");
    for (const url of state.objectUrls) URL.revokeObjectURL(url);
    state.objectUrls.clear();
    if (!messages.length) {
      list.innerHTML = `<p class="messages-empty">${html(text("emptyMessages"))}</p>`;
      return;
    }
    list.replaceChildren(...messages.map((message, index) => {
      const bubble = document.createElement("article");
      bubble.className = `message-bubble ${message.sender_id === state.wallUserId || message.senderId === state.matrixConnectedId ? "is-mine" : ""}`;
      if (message.body) {
        const body = document.createElement("div");
        body.textContent = message.body;
        bubble.append(body);
      }
      const mediaType = message.media_type || message.mediaType;
      if (mediaType) {
        const attachPlayer = (url) => {
          const player = document.createElement(mediaType === "video" ? "video" : "audio");
          player.controls = true;
          player.preload = "metadata";
          player.src = url;
          if (mediaType === "video") player.playsInline = true;
          bubble.insertBefore(player, bubble.querySelector("time"));
        };
        if (message.media_url) {
          attachPlayer(message.media_url);
        } else {
          const loadButton = document.createElement("button");
          loadButton.type = "button";
          loadButton.className = "message-media-load";
          loadButton.textContent = text("mediaLoad");
          loadButton.addEventListener("click", async () => {
            loadButton.disabled = true;
            try {
              const blob = await window.wallMatrix.downloadMedia(message);
              const url = URL.createObjectURL(blob);
              state.objectUrls.add(url);
              attachPlayer(url);
              loadButton.remove();
            } catch (error) {
              loadButton.disabled = false;
              showError(messageError, error instanceof Error ? error : new Error(text("mediaError")));
            }
          }, { once: true });
          bubble.append(loadButton);
        }
      }
      const time = document.createElement("time");
      const timestamp = message.created_at ? new Date(message.created_at) : new Date(message.timestamp);
      time.dateTime = timestamp.toISOString();
      time.textContent = new Intl.DateTimeFormat(lang(), { hour: "numeric", minute: "2-digit" }).format(timestamp);
      bubble.append(time);
      return bubble;
    }));
    list.scrollTop = list.scrollHeight;
  }

  async function loadMessages() {
    const group = selectedGroup();
    if (group) {
      if (state.messageSubscription) state.messageSubscription();
      state.messageSubscription = null;
      $("#messages-conversation-header").textContent = group.name;
      hideError(messageError);
      if (state.mode === "wall") {
        const messages = await window.wallBackend.getGroupMessages(group.id);
        renderMessages(messages);
        state.messageSubscription = window.wallBackend.subscribeGroupMessages(group.id, () => {
          void loadMessages().catch((error) => showError(messageError, error));
        });
        return;
      }
      await window.wallMatrix.openGroupRoom(group.id);
      renderMessages(window.wallMatrix.getMessages(group.id));
      return;
    }
    const contact = selectedContact();
    if (!contact || !state.conversationId) return;
    if (state.messageSubscription) state.messageSubscription();
    state.messageSubscription = null;
    $("#messages-conversation-header").textContent = contact.display_name || contact.handle;
    hideError(messageError);
    if (state.mode === "wall") {
      const messages = await window.wallBackend.getDirectMessages(state.conversationId);
      renderMessages(messages);
      state.messageSubscription = window.wallBackend.subscribeDirectMessages(state.conversationId, () => {
        void loadMessages().catch((error) => showError(messageError, error));
      });
      return;
    }
    let roomId = state.matrixRoomId;
    if (!roomId) {
      roomId = await window.wallMatrix.openDirectRoom({
        matrixUserId: contact.matrixUserId,
        roomId: null
      });
      await window.wallBackend.setDirectConversationMatrixRoom(state.conversationId, roomId);
      state.matrixRoomId = roomId;
    } else {
      await window.wallMatrix.openDirectRoom({ matrixUserId: contact.matrixUserId, roomId });
    }
    renderMessages(window.wallMatrix.getMessages(roomId));
  }

  async function handleConversationChange(payload) {
    try {
      await refreshContacts();
      const contact = selectedContact();
      if (!contact || contact.conversationId !== payload.new?.id
        || state.conversationId !== contact.conversationId) return;
      if (state.mode === "wall" || (state.matrixConnectedId && payload.new.matrix_room_id)) {
        await loadMessages();
        renderState();
      }
    } catch (error) {
      showError(loadError, error);
    }
  }

  async function selectContact(contactId) {
    const contact = state.contacts.find((entry) => entry.id === contactId);
    if (!contact) return;
    if (state.messageSubscription) state.messageSubscription();
    state.messageSubscription = null;
    state.selectedGroupId = null;
    state.selectedContactId = contact.id;
    state.conversationId = contact.conversationId || null;
    state.matrixRoomId = contact.matrixRoomId || null;
    renderContacts();
    renderState();
    if (state.mode === "matrix" && !contact.matrixUserId) {
      $("#messages-conversation").classList.add("hidden");
      placeholder.textContent = text("noMatrixIdentity");
      placeholder.classList.remove("hidden");
      return;
    }
    if (state.mode === "matrix" && !contact.matrixRoomId && !contact.isFollowing) {
      $("#messages-conversation").classList.add("hidden");
      placeholder.textContent = text("followToStart");
      placeholder.classList.remove("hidden");
      return;
    }
    try {
      if (!state.conversationId) {
        state.conversationId = await window.wallBackend.getOrCreateDirectConversation(contact.id);
      }
      if (!state.matrixRoomId) {
        const conversations = await window.wallBackend.getDirectConversations();
        const row = conversations.find((entry) => entry.id === state.conversationId);
        state.matrixRoomId = row?.matrix_room_id || null;
      }
      renderState();
      await loadMessages();
      renderState();
    } catch (error) {
      showError(messageError, error);
    }
  }

  async function selectGroup(groupId) {
    const group = state.groups.find((entry) => entry.id === groupId);
    if (!group) return;
    if (state.messageSubscription) state.messageSubscription();
    state.messageSubscription = null;
    state.selectedContactId = null;
    state.selectedGroupId = group.id;
    state.conversationId = null;
    state.matrixRoomId = state.mode === "matrix" ? group.id : null;
    renderContacts();
    renderState();
    try {
      await loadMessages();
      renderState();
    } catch (error) {
      showError(messageError, error);
    }
  }

  async function refreshContacts() {
    hideError(loadError);
    try {
      if (!state.wallUserId) {
        state.contacts = [];
        state.groups = [];
      } else if (state.mode === "matrix") {
        state.contacts = await window.wallBackend.getChatContacts({ matrixMode: true });
        state.groups = state.matrixConnectedId ? await window.wallMatrix.getGroupRooms() : [];
      } else {
        state.contacts = await window.wallBackend.getChatContacts();
        state.groups = await window.wallBackend.getGroupConversations();
      }
    } catch (error) {
      state.contacts = [];
      state.groups = [];
      renderContacts();
      renderState();
      showError(loadError, error);
      throw error;
    }
    if (state.selectedGroupId && !state.groups.some((group) => group.id === state.selectedGroupId)) {
      state.selectedGroupId = null;
      state.matrixRoomId = null;
    }
    if (state.selectedContactId && !state.contacts.some((contact) => contact.id === state.selectedContactId)) {
      state.selectedContactId = null;
      state.conversationId = null;
      state.matrixRoomId = null;
    } else if (selectedContact()) {
      const contact = selectedContact();
      state.conversationId = contact.conversationId || null;
      state.matrixRoomId = contact.matrixRoomId || null;
    }
    renderContacts();
    renderState();
  }

  function requestGroupDetails(contacts) {
    let dialog = $("#message-group-dialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.className = "recovery-dialog message-group-dialog";
      dialog.id = "message-group-dialog";
      document.body.append(dialog);
    }
    dialog.innerHTML = `<form id="message-group-form">
      <h2>${html(text("newGroup"))}</h2>
      <label class="form-field">${html(text("groupName"))}<input name="name" maxlength="64" required/></label>
      <p>${html(text("groupMembers"))}</p>
      <div class="message-group-options">${contacts.map((contact) => `<label><input type="checkbox" name="members" value="${html(contact.id)}"/> <span>${html(contact.display_name || contact.handle)} <small>@${html(contact.handle)}</small></span></label>`).join("")}</div>
      <p class="form-error hidden" id="message-group-error" role="alert"></p>
      <div class="dialog-actions"><button type="button" data-group-cancel>${html(text("cancel"))}</button><button class="button button-dark" type="submit">${html(text("createGroup"))}</button></div>
    </form>`;
    return new Promise((resolve) => {
      const form = dialog.querySelector("#message-group-form");
      const finish = (details) => {
        dialog.close();
        resolve(details);
      };
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const memberIds = [...form.querySelectorAll('input[name="members"]:checked')].map((input) => input.value);
        if (memberIds.length < 2) {
          showError(form.querySelector("#message-group-error"), text("groupMembers"));
          return;
        }
        finish({ name: String(new FormData(form).get("name") || "").trim(), memberIds });
      });
      form.querySelector("[data-group-cancel]").addEventListener("click", () => finish(null), { once: true });
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        finish(null);
      }, { once: true });
      dialog.showModal();
      form.elements.name.focus();
    });
  }

  async function createGroup() {
    const availableContacts = state.contacts.filter((contact) => contact.isFollowing
      && (state.mode !== "matrix" || contact.matrixUserId));
    if (availableContacts.length < 2) {
      throw new Error(state.mode === "matrix"
        ? "Conectează Matrix la cel puțin două persoane pe care le urmărești."
        : "Urmărește cel puțin două persoane înainte de a crea un grup.");
    }
    const details = await requestGroupDetails(availableContacts);
    if (!details) return;
    let groupId;
    if (state.mode === "matrix") {
      const selected = availableContacts.filter((contact) => details.memberIds.includes(contact.id));
      groupId = await window.wallMatrix.createGroupRoom({
        name: details.name,
        matrixUserIds: selected.map((contact) => contact.matrixUserId)
      });
    } else {
      groupId = await window.wallBackend.createGroupConversation(details.name, details.memberIds);
    }
    await refreshContacts();
    await selectGroup(groupId);
  }

  function showCallPanel(status, incoming = false) {
    $("#messages-call-panel").classList.remove("hidden");
    $("#messages-call-status").textContent = status;
    $("#messages-call-answer").classList.toggle("hidden", !incoming);
    $("#messages-call-start").classList.toggle("hidden", Boolean(incoming) || !selectedContact() || !selectedContact()?.isFollowing);
  }

  function clearCallPanel() {
    if (state.callTimer) window.clearTimeout(state.callTimer);
    state.callTimer = null;
    $("#messages-call-panel").classList.add("hidden");
    $("#messages-call-answer").classList.add("hidden");
    $("#messages-remote-audio").srcObject = null;
    renderState();
  }

  function showCallError(error) {
    showError(messageError, error instanceof Error ? error : new Error(String(error)));
  }

  function attachCallAudio(stream) {
    const audio = $("#messages-remote-audio");
    audio.srcObject = stream || null;
    if (stream) void audio.play().catch((error) => showCallError(error));
  }

  async function handleMatrixCall(call, event, detail) {
    if (event === "incoming" || event === "outgoing") {
      if (event === "incoming") {
        if (!state.messagesOpen || state.mode !== "matrix") {
          window.wallMatrix.hangupVoiceCall(call);
          return;
        }
        await refreshContacts();
        const matrixUserId = call.getOpponentMember()?.userId;
        const contact = state.contacts.find((entry) => entry.matrixUserId === matrixUserId);
        if (!contact) {
          window.wallMatrix.hangupVoiceCall(call);
          return;
        }
        if (selectedContact()?.id !== contact.id) await selectContact(contact.id);
      }
      if (state.activeCall && state.activeCall.call !== call) {
        window.wallMatrix.hangupVoiceCall(call);
        return;
      }
      const incoming = event === "incoming";
      state.activeCall = { kind: "matrix", call, incoming, accepted: !incoming };
      showCallPanel(incoming ? `${text("incomingCall")} ${call.getOpponentMember()?.name || ""}` : text("calling"), incoming);
      renderState();
      return;
    }
    if (!state.activeCall || state.activeCall.call !== call) return;
    if (event === "feeds") {
      const stream = call.getRemoteFeeds().find((feed) => feed.stream)?.stream || null;
      attachCallAudio(stream);
    } else if (event === "state") {
      showCallPanel(detail === "connected" ? text("callConnected") : text("callConnecting"), state.activeCall.incoming);
      if (detail === "connected" && state.callTimer) {
        window.clearTimeout(state.callTimer);
        state.callTimer = null;
      }
    } else if (event === "ended") {
      state.activeCall = null;
      clearCallPanel();
    } else if (event === "error") {
      state.activeCall = null;
      clearCallPanel();
      showCallError(detail);
    }
  }

  function createWallPeerConnection(call) {
    const peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    call.peer = peer;
    peer.ontrack = (event) => attachCallAudio(event.streams[0] || new MediaStream([event.track]));
    peer.onconnectionstatechange = () => {
      if (state.activeCall !== call) return;
      if (peer.connectionState === "connected") {
        showCallPanel(text("callConnected"));
        if (state.callTimer) window.clearTimeout(state.callTimer);
        state.callTimer = null;
      } else if (peer.connectionState === "failed") {
        void endActiveCall({ sendSignal: true }).then(() => showCallError(text("callNetwork")));
      }
    };
    for (const track of call.localStream?.getTracks() || []) peer.addTrack(track, call.localStream);
    return peer;
  }

  function waitForIceGathering(peer) {
    if (peer.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve, reject) => {
      const finish = () => {
        window.clearTimeout(timer);
        peer.removeEventListener("icegatheringstatechange", onStateChange);
        resolve();
      };
      const onStateChange = () => {
        if (peer.iceGatheringState === "complete") finish();
      };
      const timer = window.setTimeout(() => {
        window.clearTimeout(timer);
        peer.removeEventListener("icegatheringstatechange", onStateChange);
        reject(new Error(text("callNetwork")));
      }, 10000);
      peer.addEventListener("icegatheringstatechange", onStateChange);
    });
  }

  function sendWallSignal(call, type, payload = {}) {
    return window.wallBackend.sendCallSignal({
      conversationId: call.conversationId,
      recipientId: call.remoteId,
      callId: call.id,
      type,
      payload
    });
  }

  async function startWallCall() {
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      throw new Error(text("callUnavailable"));
    }
    const contact = selectedContact();
    if (!contact?.isFollowing || !state.conversationId) throw new Error(text("followToReply"));
    const localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const call = {
      kind: "wall",
      id: window.crypto.randomUUID(),
      role: "caller",
      accepted: true,
      conversationId: state.conversationId,
      remoteId: contact.id,
      remoteName: contact.display_name || contact.handle,
      localStream
    };
    state.activeCall = call;
    showCallPanel(text("calling"));
    renderState();
    try {
      const peer = createWallPeerConnection(call);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await waitForIceGathering(peer);
      await sendWallSignal(call, "offer", { description: peer.localDescription });
      state.callTimer = window.setTimeout(() => {
        if (state.activeCall === call && call.peer?.connectionState !== "connected") {
          void endActiveCall({ sendSignal: true }).then(() => showCallError("No answer received."));
        }
      }, 45000);
    } catch (error) {
      await endActiveCall({ sendSignal: true }).catch((cleanupError) => {
        console.error("Could not signal the failed call cleanup.", cleanupError);
      });
      throw error;
    }
  }

  async function acceptWallCall() {
    const call = state.activeCall;
    if (!call || call.kind !== "wall" || call.role !== "callee" || !call.offer) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error(text("callUnavailable"));
    call.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    call.accepted = true;
    const peer = createWallPeerConnection(call);
    await peer.setRemoteDescription(call.offer);
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    await waitForIceGathering(peer);
    await sendWallSignal(call, "answer", { description: peer.localDescription });
    showCallPanel(text("callConnecting"));
  }

  async function handleWallCallSignal(payload) {
    const signal = payload.new;
    if (!signal || state.mode !== "wall" || (signal.expires_at && new Date(signal.expires_at) <= new Date())) {
      if (signal?.id) await window.wallBackend.consumeCallSignal(signal.id);
      return;
    }
    try {
      let call = state.activeCall;
      if (signal.signal_type === "offer") {
        if (call) {
          await window.wallBackend.sendCallSignal({
            conversationId: signal.conversation_id,
            recipientId: signal.sender_id,
            callId: signal.call_id,
            type: "reject"
          });
          return;
        }
        await refreshContacts();
        const contact = state.contacts.find((entry) => entry.id === signal.sender_id && entry.conversationId === signal.conversation_id);
        if (!contact) return;
        await selectContact(contact.id);
        call = {
          kind: "wall",
          id: signal.call_id,
          role: "callee",
          incoming: true,
          accepted: false,
          offer: signal.payload.description,
          conversationId: signal.conversation_id,
          remoteId: signal.sender_id,
          remoteName: contact.display_name || contact.handle
        };
        state.activeCall = call;
        showCallPanel(`${text("incomingCall")} ${call.remoteName}`, true);
        renderState();
        return;
      }
      if (!call || call.kind !== "wall" || call.id !== signal.call_id) return;
      if (signal.signal_type === "answer" && call.role === "caller" && call.peer) {
        await call.peer.setRemoteDescription(signal.payload.description);
        showCallPanel(text("callConnecting"));
      } else if (signal.signal_type === "reject" || signal.signal_type === "hangup") {
        await endActiveCall();
      }
    } finally {
      await window.wallBackend.consumeCallSignal(signal.id);
    }
  }

  async function startVoiceCall() {
    const contact = selectedContact();
    if (!contact || !contact.isFollowing) throw new Error(text("callGroupUnavailable"));
    if (state.mode === "matrix") {
      if (!state.matrixRoomId) throw new Error("Matrix room is not ready.");
      window.wallMatrix.startVoiceCall(state.matrixRoomId);
    } else {
      await startWallCall();
    }
  }

  async function answerVoiceCall() {
    const call = state.activeCall;
    if (!call) return;
    try {
      if (call.kind === "matrix") {
        await window.wallMatrix.answerVoiceCall(call.call);
        call.incoming = false;
        call.accepted = true;
        showCallPanel(text("callConnecting"));
      } else {
        await acceptWallCall();
      }
    } catch (error) {
      await endActiveCall({ sendSignal: true }).catch((cleanupError) => {
        console.error("Could not signal the failed call acceptance cleanup.", cleanupError);
      });
      throw error;
    }
  }

  async function endActiveCall({ sendSignal = false } = {}) {
    const call = state.activeCall;
    if (!call) return;
    state.activeCall = null;
    let signalingError = null;
    try {
      if (call.kind === "matrix") {
        window.wallMatrix.hangupVoiceCall(call.call);
      } else {
        if (sendSignal) await sendWallSignal(call, call.incoming && !call.accepted ? "reject" : "hangup");
        call.peer?.close();
        for (const track of call.localStream?.getTracks() || []) track.stop();
      }
    } catch (error) {
      signalingError = error;
    } finally {
      clearCallPanel();
    }
    if (signalingError) throw signalingError;
  }

  async function connectMatrix(user, password) {
    if (!window.wallMatrix) throw new Error(text("loading"));
    configureRecoveryPrompts();
    const matrixUserId = await window.wallMatrix.connect({
      user,
      password,
      ownerId: state.wallUserId
    });
    try {
      await window.wallBackend.saveMatrixIdentity(matrixUserId);
    } catch (error) {
      try {
        await window.wallMatrix.disconnect(state.wallUserId);
      } catch (cleanupError) {
        console.error("Could not clean up the Matrix session after linking failed.", cleanupError);
      }
      throw error;
    }
    state.matrixConnectedId = matrixUserId;
    loginForm.reset();
    hideError(loginError);
    renderState();
    await refreshContacts();
  }

  function updateRealtimeSubscriptions() {
    if (state.mode === "wall" && state.wallUserId) {
      if (!state.groupSubscription) {
        state.groupSubscription = window.wallBackend.subscribeGroupMembership(state.wallUserId, () => {
          void refreshContacts().then(() => selectedGroup() && loadMessages()).catch((error) => showError(loadError, error));
        });
      }
      if (!state.callSignalSubscription) {
        state.callSignalSubscription = window.wallBackend.subscribeCallSignals(state.wallUserId, (payload) => {
          void handleWallCallSignal(payload).catch((error) => showCallError(error));
        });
      }
      return;
    }
    if (state.groupSubscription) state.groupSubscription();
    state.groupSubscription = null;
    if (state.callSignalSubscription) state.callSignalSubscription();
    state.callSignalSubscription = null;
  }

  async function open() {
    state.messagesOpen = true;
    hideError(loadError);
    if (!window.wallBackend?.configured) {
      placeholder.textContent = text("unavailable");
      placeholder.classList.remove("hidden");
      loginPanel.classList.add("hidden");
      conversationPanel.classList.add("hidden");
      return;
    }
    let session;
    try {
      session = await window.wallBackend.getSession();
    } catch (error) {
      showError(loadError, error);
      return;
    }
    const nextUserId = session?.user?.id || null;
    if (state.wallUserId && state.wallUserId !== nextUserId && window.wallMatrix?.getUserId()) {
      await endActiveCall({ sendSignal: true }).catch((error) => showCallError(error));
      try {
        await window.wallMatrix.disconnect(state.wallUserId);
      } catch (error) {
        console.error("Could not sign out of Matrix after switching The Wall accounts.", error);
      }
      state.matrixConnectedId = null;
    }
    if (state.wallUserId !== nextUserId) {
      if (state.conversationSubscription) state.conversationSubscription();
      state.conversationSubscription = null;
      if (state.groupSubscription) state.groupSubscription();
      state.groupSubscription = null;
      if (state.callSignalSubscription) state.callSignalSubscription();
      state.callSignalSubscription = null;
      state.wallUserId = nextUserId;
      state.mode = nextUserId
        ? localStorage.getItem(`the-wall-chat-mode:${nextUserId}`) || "wall"
        : "wall";
      state.selectedContactId = null;
      state.selectedGroupId = null;
      state.conversationId = null;
      state.matrixRoomId = null;
      state.contacts = [];
      state.groups = [];
      renderContacts();
    }
    updateModeUI();
    if (!state.wallUserId) {
      if (state.conversationSubscription) state.conversationSubscription();
      state.conversationSubscription = null;
      state.contacts = [];
      state.groups = [];
      state.selectedContactId = null;
      state.selectedGroupId = null;
      renderContacts();
      renderState();
      return;
    }
    if (!state.conversationSubscription) {
      state.conversationSubscription = window.wallBackend.subscribeDirectConversations(
        state.wallUserId,
        (payload) => void handleConversationChange(payload)
      );
    }
    updateRealtimeSubscriptions();
    if (state.mode === "matrix" && !state.matrixConnectedId && window.wallMatrix) {
      configureRecoveryPrompts();
      try {
        const restoredId = await window.wallMatrix.restore(state.wallUserId);
        if (restoredId) await window.wallBackend.saveMatrixIdentity(restoredId);
        state.matrixConnectedId = restoredId;
      } catch (error) {
        showError(loginError, error);
      }
    }
    if (state.mode === "matrix" && !state.matrixConnectedId) {
      try {
        loginForm.elements.matrixUserId.value = await window.wallBackend.getOwnMatrixIdentity() || "";
      } catch (error) {
        showError(loginError, error);
      }
    }
    try {
      await refreshContacts();
      if ((selectedContact() && state.conversationId) || selectedGroup()) await loadMessages();
    } catch (error) {
      showError(loadError, error);
    }
  }

  async function disconnectMatrix(removeIdentity = true) {
    const ownerId = state.wallUserId;
    if (!ownerId) return;
    await endActiveCall({ sendSignal: true }).catch((error) => showCallError(error));
    let disconnectError = null;
    try {
      if (window.wallMatrix?.getUserId()) await window.wallMatrix.disconnect(ownerId);
    } catch (error) {
      disconnectError = error;
    }
    state.matrixConnectedId = null;
    state.selectedContactId = null;
    state.conversationId = null;
    state.matrixRoomId = null;
    hideError(loadError);
    try {
      if (removeIdentity) await window.wallBackend.removeMatrixIdentity();
      await refreshContacts();
    } catch (error) {
      showError(loginError, error);
      return;
    }
    if (disconnectError) showError(loginError, disconnectError);
  }

  async function sendChatContent(body, file) {
    const active = activeConversation();
    if (!active) return;
    const submit = $("#message-compose-form").querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      if (state.mode === "matrix") {
        if (!state.matrixRoomId) throw new Error("Matrix room is not ready.");
        if (file) {
          if (active.isGroup) await window.wallMatrix.sendGroupMedia(state.matrixRoomId, file, body);
          else await window.wallMatrix.sendMedia(state.matrixRoomId, file, body, selectedContact().matrixUserId);
        } else if (active.isGroup) {
          await window.wallMatrix.sendGroupText(state.matrixRoomId, body);
        } else {
          await window.wallMatrix.sendText(state.matrixRoomId, body, selectedContact().matrixUserId);
        }
      } else if (active.isGroup) {
        if (file) await window.wallBackend.sendGroupMedia(active.id, body, file);
        else await window.wallBackend.sendGroupMessage(active.id, body);
      } else if (file) {
        await window.wallBackend.sendDirectMedia(state.conversationId, body, file);
      } else {
        await window.wallBackend.sendDirectMessage(state.conversationId, body);
      }
      $("#message-compose-form").elements.body.value = "";
      $("#message-video-input").value = "";
      await loadMessages();
    } finally {
      submit.disabled = false;
      renderState();
    }
  }

  async function toggleVoiceRecording() {
    if (state.recorder) {
      state.recorder.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      throw new Error(text("callUnavailable"));
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"]
      .find((candidate) => MediaRecorder.isTypeSupported(candidate));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    state.recordingStream = stream;
    state.recordingChunks = [];
    state.recordingTooLarge = false;
    state.recorder = recorder;
    recorder.addEventListener("dataavailable", (event) => {
      if (!event.data.size) return;
      state.recordingChunks.push(event.data);
      if (state.recordingChunks.reduce((total, chunk) => total + chunk.size, 0) > 50 * 1024 * 1024) {
        state.recordingTooLarge = true;
        recorder.stop();
      }
    });
    recorder.addEventListener("stop", async () => {
      const chunks = state.recordingChunks;
      const wasTooLarge = state.recordingTooLarge;
      const type = recorder.mimeType || chunks[0]?.type || "audio/webm";
      for (const track of state.recordingStream?.getTracks() || []) track.stop();
      state.recordingStream = null;
      state.recordingChunks = [];
      state.recordingTooLarge = false;
      state.recorder = null;
      $("#messages-recording-status").classList.add("hidden");
      $("#message-record-audio").textContent = text("recordVoice");
      renderState();
      if (wasTooLarge) {
        showError(messageError, new Error("Audio recordings must be 50 MB or smaller."));
        return;
      }
      const blob = new Blob(chunks, { type });
      if (!blob.size) return;
      const extension = type.split(";")[0].split("/")[1] || "webm";
      const file = new File([blob], `voice-message.${extension}`, { type });
      try {
        await sendChatContent("", file);
      } catch (error) {
        showError(messageError, error);
      }
    }, { once: true });
    recorder.start(1000);
    $("#messages-recording-status").textContent = text("recording");
    $("#messages-recording-status").classList.remove("hidden");
    $("#message-record-audio").textContent = text("stopRecording");
    renderState();
  }

  document.querySelectorAll("[data-chat-mode]").forEach((button) => button.addEventListener("click", async () => {
    if (state.messageSubscription) state.messageSubscription();
    state.messageSubscription = null;
    await endActiveCall({ sendSignal: true }).catch((error) => showCallError(error));
    state.mode = button.dataset.chatMode;
    if (state.wallUserId) localStorage.setItem(`the-wall-chat-mode:${state.wallUserId}`, state.mode);
    state.selectedContactId = null;
    state.selectedGroupId = null;
    state.conversationId = null;
    state.matrixRoomId = null;
    updateModeUI();
    await open();
  }));
  $("#messages-contact-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-message-contact]");
    if (button) {
      void selectContact(button.dataset.messageContact);
      return;
    }
    const groupButton = event.target.closest("[data-message-group]");
    if (groupButton) void selectGroup(groupButton.dataset.messageGroup);
  });
  $("#messages-new-group").addEventListener("click", () => {
    void createGroup().catch((error) => showError(loadError, error));
  });
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError(loginError);
    const formData = new FormData(loginForm);
    const submit = loginForm.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      await connectMatrix(String(formData.get("matrixUserId") || ""), String(formData.get("matrixPassword") || ""));
    } catch (error) {
      showError(state.matrixConnectedId ? loadError : loginError, error);
    } finally {
      submit.disabled = false;
    }
  });
  $("#matrix-disconnect").addEventListener("click", () => void disconnectMatrix());
  $("#messages-call-start").addEventListener("click", () => {
    void startVoiceCall().catch(showCallError);
  });
  $("#messages-call-answer").addEventListener("click", () => {
    void answerVoiceCall().catch((error) => showCallError(error));
  });
  $("#messages-call-end").addEventListener("click", () => {
    void endActiveCall({ sendSignal: true }).catch(showCallError);
  });
  $("#message-compose-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError(messageError);
    const form = event.currentTarget;
    const bodyField = form.elements.body;
    const body = bodyField.value.trim();
    const file = $("#message-video-input").files?.[0] || null;
    if ((!body && !file) || !activeConversation()) return;
    try {
      await sendChatContent(body, file);
    } catch (error) {
      showError(messageError, error);
    }
  });
  $("#message-record-audio").addEventListener("click", () => {
    void toggleVoiceRecording().catch((error) => showError(messageError, error));
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("#messages-sign-in")) document.getElementById("open-login").click();
  });
  window.wallMessaging = {
    open,
    close() {
      state.messagesOpen = false;
      if (state.messageSubscription) state.messageSubscription();
      state.messageSubscription = null;
      if (state.conversationSubscription) state.conversationSubscription();
      state.conversationSubscription = null;
      if (state.groupSubscription) state.groupSubscription();
      state.groupSubscription = null;
      if (state.callSignalSubscription) state.callSignalSubscription();
      state.callSignalSubscription = null;
      void endActiveCall({ sendSignal: true }).catch(showCallError);
    },
    async onWallSignOut() {
      await endActiveCall({ sendSignal: true }).catch((error) => showCallError(error));
      if (state.messageSubscription) state.messageSubscription();
      state.messageSubscription = null;
      if (state.conversationSubscription) state.conversationSubscription();
      state.conversationSubscription = null;
      if (state.groupSubscription) state.groupSubscription();
      state.groupSubscription = null;
      if (state.callSignalSubscription) state.callSignalSubscription();
      state.callSignalSubscription = null;
      if (state.wallUserId && window.wallMatrix?.getUserId()) {
        try {
          await window.wallMatrix.disconnect(state.wallUserId);
        } catch (error) {
          console.error("Could not sign out of Matrix when signing out of The Wall.", error);
          window.showToast?.(error instanceof Error ? error.message : text("setupFailed"));
        }
      }
      state.wallUserId = null;
      state.matrixConnectedId = null;
      state.contacts = [];
      state.groups = [];
      state.selectedContactId = null;
      state.selectedGroupId = null;
      state.conversationId = null;
      state.matrixRoomId = null;
      hideError(loadError);
      if (state.messageSubscription) state.messageSubscription();
      state.messageSubscription = null;
      renderContacts();
      renderState();
    }
  };
  window.addEventListener("thewall-matrix-message", (event) => {
    if (state.mode === "matrix" && event.detail.roomId === state.matrixRoomId) {
      renderMessages(window.wallMatrix.getMessages(state.matrixRoomId));
    }
  });
  window.addEventListener("thewall-languagechange", updateModeUI);
})();
