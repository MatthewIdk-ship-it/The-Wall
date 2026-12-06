import * as sdk from "matrix-js-sdk";
import { decodeRecoveryKey } from "matrix-js-sdk/lib/crypto-api/recovery-key";

const homeserver = "https://matrix.org";
let client = null;
let activeRecoveryKey = null;
let recoveryKeyPrompt = null;
let newRecoveryKeyPrompt = null;
let callHandler = null;
let accessToken = null;

function sessionStorageKey(userId) {
  return `the-wall-matrix-session:${userId}`;
}

function stopSync() {
  if (client) {
    client.removeAllListeners();
    client.stopClient();
    client = null;
  }
  activeRecoveryKey = null;
  accessToken = null;
}

async function waitForRoom(roomId, recipientUserId) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const room = client?.getRoom(roomId);
    if (room && await client.getCrypto()?.isEncryptionEnabledInRoom(roomId)) {
      const participants = room.getMembers()
        .filter((member) => member.membership === "join" || member.membership === "invite")
        .map((member) => member.userId);
      if (participants.length > 2) throw new Error("Camera Matrix conține participanți suplimentari; mesajul nu a fost deschis.");
      if (participants.includes(client.getUserId()) && participants.includes(recipientUserId)) return room;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 200));
  }
  throw new Error("Matrix camera criptată nu a devenit disponibilă.");
}

async function verifyDirectRoom(roomId, recipientUserId) {
  return waitForRoom(roomId, recipientUserId);
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function countRoomParticipants(room) {
  return room.getMembers().filter((member) => member.membership === "join" || member.membership === "invite").length;
}

async function encryptAndSendMedia(roomId, file, body, type) {
  if (!client) throw new Error("Conectează-te la Matrix mai întâi.");
  if (!await client.getCrypto()?.isEncryptionEnabledInRoom(roomId)) throw new Error("Camera Matrix nu este criptată.");
  if (!(file instanceof File) || file.size <= 0 || file.size > 50 * 1024 * 1024) {
    throw new Error("Alege un fișier media de cel mult 50 MB.");
  }
  const mimeType = String(file.type || "").split(";")[0].toLowerCase();
  const mediaType = mimeType.startsWith("video/") ? "video" : mimeType.startsWith("audio/") ? "audio" : null;
  const supportedTypes = new Set([
    "video/mp4", "video/webm", "video/quicktime",
    "audio/webm", "audio/ogg", "audio/wav", "audio/mpeg", "audio/mp4", "audio/aac"
  ]);
  if (!mediaType || mediaType !== type || !supportedTypes.has(mimeType)) {
    throw new Error("Alege un MP4, WebM sau MOV video, ori un fișier audio acceptat.");
  }

  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-CTR" }, false, ["encrypt"]);
  const plaintext = await file.arrayBuffer();
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({
    name: "AES-CTR",
    counter: iv,
    length: 64
  }, key, plaintext));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", ciphertext));
  const uploaded = await client.uploadContent(new Blob([ciphertext], { type: "application/octet-stream" }), {
    type: "application/octet-stream",
    includeFilename: false
  });
  if (!uploaded.content_uri) throw new Error("Matrix nu a returnat adresa fișierului încărcat.");

  const filename = String(file.name || `${type}.${mimeType.split("/")[1]}`);
  const content = {
    msgtype: type === "video" ? "m.video" : "m.audio",
    body: String(body || "").trim() || filename,
    file: {
      url: uploaded.content_uri,
      key: {
        kty: "oct",
        key_ops: ["encrypt", "decrypt"],
        alg: "A256CTR",
        k: bytesToBase64Url(keyBytes),
        ext: true
      },
      iv: bytesToBase64Url(iv),
      hashes: { sha256: bytesToBase64Url(hash) },
      v: "v2"
    },
    info: { mimetype: mimeType, size: file.size }
  };
  return client.sendMessage(roomId, content);
}

async function downloadEncryptedMedia(message) {
  if (!client || !message.file?.url || !message.file?.key?.k) {
    throw new Error("Fișierul Matrix criptat nu este complet.");
  }
  const url = client.mxcUrlToHttp(message.file.url, undefined, undefined, undefined, false, true, true);
  if (!url) throw new Error("Adresa media Matrix nu este validă.");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) throw new Error(`Descărcarea media Matrix a eșuat (${response.status}).`);
  const ciphertext = new Uint8Array(await response.arrayBuffer());
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", ciphertext));
  if (bytesToBase64Url(hash) !== message.file.hashes?.sha256) {
    throw new Error("Verificarea integrității fișierului Matrix a eșuat.");
  }
  const key = await crypto.subtle.importKey("jwk", message.file.key, { name: "AES-CTR" }, false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt({
    name: "AES-CTR",
    counter: base64UrlToBytes(message.file.iv),
    length: 64
  }, key, ciphertext);
  return new Blob([plaintext], { type: message.mimeType || "application/octet-stream" });
}

async function startSession(session, ownerId) {
  stopSync();
  accessToken = session.accessToken;
  client = sdk.createClient({
    baseUrl: homeserver,
    userId: session.userId,
    accessToken: session.accessToken,
    deviceId: session.deviceId,
    cryptoCallbacks: {
      getSecretStorageKey: async ({ keys }) => {
        const keyId = await client?.secretStorage.getDefaultKeyId();
        if (!keyId || !Object.hasOwn(keys, keyId)) return null;
        if (activeRecoveryKey) {
          return [keyId, activeRecoveryKey.privateKey];
        }
        if (!recoveryKeyPrompt) return null;
        const encodedKey = await recoveryKeyPrompt();
        if (!encodedKey) return null;
        activeRecoveryKey = { privateKey: decodeRecoveryKey(encodedKey) };
        return [keyId, activeRecoveryKey.privateKey];
      }
    }
  });

  await client.initRustCrypto({
    cryptoDatabasePrefix: `the-wall-${ownerId}-${encodeURIComponent(session.userId)}`
  });
  const crypto = client.getCrypto();
  if (!crypto) throw new Error("Criptarea Matrix nu a putut fi inițializată.");

  await crypto.bootstrapSecretStorage({
    createSecretStorageKey: async () => {
      const generated = await crypto.createRecoveryKeyFromPassphrase();
      if (!generated.encodedPrivateKey) throw new Error("Matrix nu a generat o cheie de recuperare validă.");
      activeRecoveryKey = generated;
      const confirmed = await newRecoveryKeyPrompt?.(generated.encodedPrivateKey);
      if (!confirmed) throw new Error("Salvează cheia de recuperare pentru a continua.");
      return generated;
    }
  });

  const backup = await crypto.checkKeyBackupAndEnable();
  if (!backup) await crypto.resetKeyBackup();

  client.on("Room.timeline", (event, room, toStartOfTimeline) => {
    if (!toStartOfTimeline && event.getType() === "m.room.message") {
      window.dispatchEvent(new CustomEvent("thewall-matrix-message", { detail: { roomId: room.roomId } }));
    }
  });
  client.on("Call.incoming", async (call) => {
    const room = call.roomId ? client?.getRoom(call.roomId) : null;
    if (!room || countRoomParticipants(room) !== 2 || !await client?.getCrypto()?.isEncryptionEnabledInRoom(call.roomId)) {
      call.reject();
      return;
    }
    wireCall(call);
    callHandler?.(call, "incoming");
  });

  await new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("Matrix nu a terminat sincronizarea la timp.")), 30000);
    client.once("sync", (state) => {
      if (state === "PREPARED") {
        window.clearTimeout(timer);
        resolve();
      } else if (state === "ERROR") {
        window.clearTimeout(timer);
        reject(new Error("Nu s-a putut sincroniza cu Matrix."));
      }
    });
    client.startClient({ initialSyncLimit: 30 }).catch((error) => {
      window.clearTimeout(timer);
      reject(error);
    });
  });

  return client.getUserId();
}

function wireCall(call) {
  call.on(sdk.CallEvent.State, (callState) => callHandler?.(call, "state", callState));
  call.on(sdk.CallEvent.FeedsChanged, () => callHandler?.(call, "feeds"));
  call.on(sdk.CallEvent.Hangup, () => callHandler?.(call, "ended"));
  call.on(sdk.CallEvent.Error, (error) => callHandler?.(call, "error", error));
}

async function restoreSession(ownerId) {
  const rawSession = sessionStorage.getItem(sessionStorageKey(ownerId));
  if (!rawSession) return null;
  let session;
  try {
    session = JSON.parse(rawSession);
  } catch {
    sessionStorage.removeItem(sessionStorageKey(ownerId));
    throw new Error("Sesiunea Matrix salvată nu este validă. Conectează-te din nou.");
  }
  if (!session.userId || !session.accessToken || !session.deviceId) {
    sessionStorage.removeItem(sessionStorageKey(ownerId));
    throw new Error("Sesiunea Matrix salvată este incompletă. Conectează-te din nou.");
  }
  try {
    return await startSession(session, ownerId);
  } catch (error) {
    stopSync();
    throw error;
  }
}

window.wallMatrix = {
  setRecoveryKeyPrompts({ ask, showNew }) {
    recoveryKeyPrompt = ask;
    newRecoveryKeyPrompt = showNew;
  },
  async connect({ user, password, ownerId }) {
    const matrixUserId = user.trim();
    if (!/^@[^:\s]+:matrix\.org$/i.test(matrixUserId)) {
      throw new Error("Folosește un ID de cont matrix.org, de exemplu @nume:matrix.org.");
    }
    const loginClient = sdk.createClient({ baseUrl: homeserver });
    const response = await loginClient.loginRequest({
      type: "m.login.password",
      identifier: { type: "m.id.user", user: matrixUserId },
      password,
      initial_device_display_name: "The Wall"
    });
    if (!response.user_id || !response.access_token || !response.device_id) {
      throw new Error("Matrix nu a returnat o sesiune completă.");
    }
    const session = {
      userId: response.user_id,
      accessToken: response.access_token,
      deviceId: response.device_id
    };
    sessionStorage.setItem(sessionStorageKey(ownerId), JSON.stringify(session));
    try {
      return await startSession(session, ownerId);
    } catch (error) {
      const failedClient = client;
      stopSync();
      sessionStorage.removeItem(sessionStorageKey(ownerId));
      try {
        await failedClient?.logout();
      } catch (logoutError) {
        console.error("Could not revoke the incomplete Matrix session.", logoutError);
      }
      throw error;
    }
  },
  async restore(ownerId) {
    return restoreSession(ownerId);
  },
  getUserId() {
    return client?.getUserId() || null;
  },
  getMessages(roomId) {
    const room = client?.getRoom(roomId);
    if (!room) return [];
    return room.timeline
      .filter((event) => event.getType() === "m.room.message")
      .slice(-100)
      .map((event) => ({
        id: event.getId(),
        senderId: event.getSender(),
        body: event.getContent().body || "",
        msgtype: event.getContent().msgtype || "m.text",
        file: event.getContent().file || null,
        mimeType: event.getContent().info?.mimetype || "",
        mediaType: event.getContent().msgtype === "m.video" ? "video" : event.getContent().msgtype === "m.audio" ? "audio" : null,
        timestamp: event.getTs()
      }));
  },
  async getGroupRooms() {
    if (!client) return [];
    const rooms = [];
    for (const room of client.getRooms()) {
      if (!["join", "invite"].includes(room.getMyMembership()) || countRoomParticipants(room) < 3) continue;
      if (!await client.getCrypto()?.isEncryptionEnabledInRoom(room.roomId)) continue;
      rooms.push({
        id: room.roomId,
        name: room.name || room.getDefaultRoomName(),
        memberCount: countRoomParticipants(room)
      });
    }
    return rooms.sort((left, right) => left.name.localeCompare(right.name));
  },
  async createGroupRoom({ name, matrixUserIds }) {
    if (!client) throw new Error("Conectează-te la Matrix mai întâi.");
    const roomName = String(name || "").trim();
    const members = [...new Set(matrixUserIds || [])].filter((userId) => userId && userId !== client.getUserId());
    if (!roomName || roomName.length > 64) throw new Error("Numele grupului trebuie să aibă între 1 și 64 de caractere.");
    if (members.length < 2 || members.length > 19) throw new Error("Alege între 2 și 19 persoane cu Matrix conectat.");
    const result = await client.createRoom({
      name: roomName,
      invite: members,
      is_direct: false,
      preset: "private_chat",
      initial_state: [{
        type: "m.room.encryption",
        state_key: "",
        content: { algorithm: "m.megolm.v1.aes-sha2" }
      }]
    });
    if (!result.room_id) throw new Error("Matrix nu a creat grupul criptat.");
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const room = client.getRoom(result.room_id);
      if (room && await client.getCrypto()?.isEncryptionEnabledInRoom(result.room_id)
        && members.every((userId) => room.getMember(userId)?.membership === "invite" || room.getMember(userId)?.membership === "join")) {
        return result.room_id;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 200));
    }
    throw new Error("Grupul Matrix a fost creat, dar invitațiile criptate nu au devenit disponibile.");
  },
  async openGroupRoom(roomId) {
    if (!client) throw new Error("Conectează-te la Matrix mai întâi.");
    let room = client.getRoom(roomId);
    if (!room || room.getMyMembership() !== "join") {
      await client.joinRoom(roomId);
    }
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      room = client.getRoom(roomId);
      if (room?.getMyMembership() === "join"
        && await client.getCrypto()?.isEncryptionEnabledInRoom(roomId)
        && countRoomParticipants(room) >= 3) return roomId;
      await new Promise((resolve) => window.setTimeout(resolve, 200));
    }
    throw new Error("Grupul Matrix nu este criptat sau nu mai este disponibil.");
  },
  async openDirectRoom({ matrixUserId, roomId }) {
    if (!client) throw new Error("Conectează-te la Matrix mai întâi.");
    if (roomId) {
      let room = client.getRoom(roomId);
      if (!room || room.getMyMembership() !== "join") {
        await client.joinRoom(roomId);
      }
      await verifyDirectRoom(roomId, matrixUserId);
      return roomId;
    }
    if (!matrixUserId) throw new Error("Persoana nu și-a conectat un cont Matrix.");
    const result = await client.createRoom({
      invite: [matrixUserId],
      is_direct: true,
      preset: "trusted_private_chat",
      initial_state: [{
        type: "m.room.encryption",
        state_key: "",
        content: { algorithm: "m.megolm.v1.aes-sha2" }
      }]
    });
    if (!result.room_id) throw new Error("Matrix nu a creat camera criptată.");
    await verifyDirectRoom(result.room_id, matrixUserId);
    return result.room_id;
  },
  async sendText(roomId, body, recipientUserId) {
    if (!client) throw new Error("Conectează-te la Matrix mai întâi.");
    await verifyDirectRoom(roomId, recipientUserId);
    return client.sendTextMessage(roomId, body);
  },
  async sendGroupText(roomId, body) {
    if (!client) throw new Error("Conectează-te la Matrix mai întâi.");
    await this.openGroupRoom(roomId);
    const message = String(body || "").trim();
    if (!message || message.length > 4000) throw new Error("Mesajele trebuie să aibă între 1 și 4000 de caractere.");
    return client.sendTextMessage(roomId, message);
  },
  async sendMedia(roomId, file, body, recipientUserId) {
    if (!client) throw new Error("Conectează-te la Matrix mai întâi.");
    await verifyDirectRoom(roomId, recipientUserId);
    const type = String(file?.type || "").startsWith("video/") ? "video" : "audio";
    return encryptAndSendMedia(roomId, file, body, type);
  },
  async sendGroupMedia(roomId, file, body) {
    await this.openGroupRoom(roomId);
    const type = String(file?.type || "").startsWith("video/") ? "video" : "audio";
    return encryptAndSendMedia(roomId, file, body, type);
  },
  downloadMedia: downloadEncryptedMedia,
  setCallHandler(handler) {
    callHandler = handler;
  },
  startVoiceCall(roomId) {
    if (!client) throw new Error("Conectează-te la Matrix mai întâi.");
    const room = client.getRoom(roomId);
    if (!room || countRoomParticipants(room) !== 2 || !client.getCrypto()?.isEncryptionEnabledInRoom(roomId)) {
      throw new Error("Apelurile Matrix sunt disponibile doar în conversații directe criptate.");
    }
    const call = client.createCall(roomId);
    if (!call) throw new Error("Acest browser nu acceptă apeluri Matrix.");
    wireCall(call);
    callHandler?.(call, "outgoing");
    void call.placeVoiceCall().catch((error) => callHandler?.(call, "error", error));
    return call;
  },
  async answerVoiceCall(call) {
    await call.answer(true, false);
  },
  hangupVoiceCall(call) {
    call?.hangup("user_hangup", false);
  },
  async disconnect(ownerId) {
    const currentClient = client;
    stopSync();
    sessionStorage.removeItem(sessionStorageKey(ownerId));
    if (currentClient) await currentClient.logout();
  }
};
