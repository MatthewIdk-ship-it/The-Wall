import * as sdk from "matrix-js-sdk";
import { decodeRecoveryKey } from "matrix-js-sdk/lib/crypto-api/recovery-key";

const homeserver = "https://matrix.org";
let client = null;
let activeRecoveryKey = null;
let recoveryKeyPrompt = null;
let newRecoveryKeyPrompt = null;

function sessionStorageKey(userId) {
  return `the-wall-matrix-session:${userId}`;
}

function stopSync() {
  if (!client) return;
  client.removeAllListeners();
  client.stopClient();
  client = null;
  activeRecoveryKey = null;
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

async function startSession(session, ownerId) {
  stopSync();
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

  client.on("Room.timeline", (event, room, toStartOfTimeline) => {
    if (!toStartOfTimeline && event.getType() === "m.room.message") {
      window.dispatchEvent(new CustomEvent("thewall-matrix-message", { detail: { roomId: room.roomId } }));
    }
  });
  return client.getUserId();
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
        timestamp: event.getTs()
      }));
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
  async disconnect(ownerId) {
    const currentClient = client;
    stopSync();
    sessionStorage.removeItem(sessionStorageKey(ownerId));
    if (currentClient) await currentClient.logout();
  }
};
