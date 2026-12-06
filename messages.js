(() => {
  const copy = {
    ro: {
      messagesTitle: "Mesaje",
      wallNote: "Chatul The Wall este stocat în Supabase și nu este criptat end-to-end.",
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
      unavailable: "Mesajele nu sunt configurate. Aplică migrarea Supabase pentru mesaje private."
    },
    en: {
      messagesTitle: "Messages",
      wallNote: "The Wall chat is stored in Supabase and is not end-to-end encrypted.",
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
      unavailable: "Messages are not configured. Apply the Supabase private-messages migration."
    }
  };

  const $ = (selector) => document.querySelector(selector);
  const html = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
  const lang = () => document.documentElement.lang?.toLowerCase().startsWith("ro") ? "ro" : "en";
  const text = (key) => copy[lang()][key] || copy.en[key] || key;
  const state = {
    mode: "matrix",
    wallUserId: null,
    contacts: [],
    selectedContactId: null,
    conversationId: null,
    matrixRoomId: null,
    matrixConnectedId: null,
    messageSubscription: null,
    conversationSubscription: null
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
    return true;
  }

  function selectedContact() {
    return state.contacts.find((contact) => contact.id === state.selectedContactId) || null;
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
    if (!state.contacts.length) {
      list.innerHTML = `<p class="messages-empty">${html(text("chooseContact"))}</p>`;
      return;
    }
    list.innerHTML = state.contacts.map((contact) => {
      const linked = Boolean(contact.matrixUserId);
      return `<button type="button" class="messages-contact ${contact.id === state.selectedContactId ? "is-active" : ""}" data-message-contact="${html(contact.id)}">
        <span class="avatar">${html((contact.display_name || contact.handle || "?").slice(0, 1).toUpperCase())}</span>
        <span class="messages-contact-copy"><strong>${html(contact.display_name || contact.handle)}</strong>
          <small>${state.mode === "matrix" && !linked ? html(text("notLinked")) : `@${html(contact.handle)}`}</small>
        </span>
      </button>`;
    }).join("");
  }

  function renderState() {
    const loggedIn = Boolean(state.wallUserId);
    const isMatrix = state.mode === "matrix";
    const connected = Boolean(state.matrixConnectedId);
    const hasContact = Boolean(selectedContact());

    placeholder.classList.toggle("hidden", !loggedIn || (isMatrix && !connected) || hasContact);
    loginPanel.classList.toggle("hidden", !loggedIn || !isMatrix || connected);
    connectedPanel.classList.toggle("hidden", !loggedIn || !isMatrix || !connected);
    conversationPanel.classList.toggle("hidden", !loggedIn || !hasContact || (isMatrix && !connected));
    if (!loggedIn) {
      placeholder.classList.remove("hidden");
      placeholder.innerHTML = `${html(text("signInWall"))}<br/><button class="button button-dark button-small" id="messages-sign-in" type="button">${html(text("signInButton"))}</button>`;
    } else if (isMatrix && !connected) {
      placeholder.classList.add("hidden");
    } else if (!hasContact) {
      placeholder.textContent = text("selectContact");
    }
    if (connected) {
      $("#matrix-connected-id").textContent = `${text("linked")}: ${state.matrixConnectedId}`;
    }
    const canSend = Boolean(selectedContact()?.isFollowing
      && state.conversationId
      && (state.mode !== "matrix" || state.matrixRoomId));
    const compose = $("#message-compose-form");
    compose.elements.body.disabled = !canSend;
    compose.querySelector('[type="submit"]').disabled = !canSend;
    $("#message-policy-note").classList.toggle("hidden", !hasContact || canSend);
  }

  function renderMessages(messages) {
    const list = $("#messages-list");
    if (!messages.length) {
      list.innerHTML = `<p class="messages-empty">${html(text("emptyMessages"))}</p>`;
      return;
    }
    list.replaceChildren(...messages.map((message) => {
      const bubble = document.createElement("article");
      bubble.className = `message-bubble ${message.sender_id === state.wallUserId || message.senderId === state.matrixConnectedId ? "is-mine" : ""}`;
      const body = document.createElement("div");
      body.textContent = message.body;
      const time = document.createElement("time");
      const timestamp = message.created_at ? new Date(message.created_at) : new Date(message.timestamp);
      time.dateTime = timestamp.toISOString();
      time.textContent = new Intl.DateTimeFormat(lang(), { hour: "numeric", minute: "2-digit" }).format(timestamp);
      bubble.append(body, time);
      return bubble;
    }));
    list.scrollTop = list.scrollHeight;
  }

  async function loadMessages() {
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

  async function refreshContacts() {
    hideError(loadError);
    try {
      if (!state.wallUserId) {
        state.contacts = [];
      } else if (state.mode === "matrix") {
        state.contacts = await window.wallBackend.getChatContacts({ matrixMode: true });
      } else {
        state.contacts = await window.wallBackend.getChatContacts();
      }
    } catch (error) {
      state.contacts = [];
      renderContacts();
      renderState();
      showError(loadError, error);
      throw error;
    }
    if (!state.contacts.some((contact) => contact.id === state.selectedContactId)) {
      state.selectedContactId = null;
      state.conversationId = null;
      state.matrixRoomId = null;
    } else {
      const contact = selectedContact();
      state.conversationId = contact.conversationId || null;
      state.matrixRoomId = contact.matrixRoomId || null;
    }
    renderContacts();
    renderState();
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

  async function open() {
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
      state.wallUserId = nextUserId;
      state.mode = nextUserId
        ? localStorage.getItem(`the-wall-chat-mode:${nextUserId}`) || "matrix"
        : "matrix";
      state.selectedContactId = null;
      state.conversationId = null;
      state.matrixRoomId = null;
      state.contacts = [];
      renderContacts();
    }
    updateModeUI();
    if (!state.wallUserId) {
      if (state.conversationSubscription) state.conversationSubscription();
      state.conversationSubscription = null;
      state.contacts = [];
      state.selectedContactId = null;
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
      if (selectedContact() && state.conversationId) await loadMessages();
    } catch (error) {
      showError(loadError, error);
    }
  }

  async function disconnectMatrix(removeIdentity = true) {
    const ownerId = state.wallUserId;
    if (!ownerId) return;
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

  document.querySelectorAll("[data-chat-mode]").forEach((button) => button.addEventListener("click", async () => {
    if (state.messageSubscription) state.messageSubscription();
    state.messageSubscription = null;
    state.mode = button.dataset.chatMode;
    if (state.wallUserId) localStorage.setItem(`the-wall-chat-mode:${state.wallUserId}`, state.mode);
    state.selectedContactId = null;
    state.conversationId = null;
    state.matrixRoomId = null;
    updateModeUI();
    await refreshContacts().catch((error) => showError(loadError, error));
  }));
  $("#messages-contact-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-message-contact]");
    if (button) void selectContact(button.dataset.messageContact);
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
  $("#message-compose-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError(messageError);
    const form = event.currentTarget;
    const bodyField = form.elements.body;
    const body = bodyField.value.trim();
    if (!body || !state.conversationId) return;
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      if (state.mode === "matrix") {
        if (!state.matrixRoomId) throw new Error("Matrix room is not ready.");
        await window.wallMatrix.sendText(state.matrixRoomId, body, selectedContact().matrixUserId);
      } else {
        await window.wallBackend.sendDirectMessage(state.conversationId, body);
      }
      bodyField.value = "";
      await loadMessages();
    } catch (error) {
      showError(messageError, error);
    } finally {
      submit.disabled = false;
    }
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("#messages-sign-in")) document.getElementById("open-login").click();
  });
  window.wallMessaging = {
    open,
    close() {
      if (state.messageSubscription) state.messageSubscription();
      state.messageSubscription = null;
      if (state.conversationSubscription) state.conversationSubscription();
      state.conversationSubscription = null;
    },
    async onWallSignOut() {
      if (state.messageSubscription) state.messageSubscription();
      state.messageSubscription = null;
      if (state.conversationSubscription) state.conversationSubscription();
      state.conversationSubscription = null;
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
      state.selectedContactId = null;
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
