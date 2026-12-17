// lib/dm/store.js
// State DM E2EE lokal: metadata ringan di localStorage + riwayat pesan di
// IndexedDB (lib/dm/history.js).
//
// Pembagian tugas:
// - localStorage: device & kunci Olm ter-pickle, cursor inbox, metadata
//   percakapan, unread count. Ukurannya kecil sehingga tetap aman.
// - IndexedDB: seluruh riwayat pesan, satu record per pesan. Tidak ada lagi
//   pemotongan 400 pesan/percakapan seperti versi localStorage sebelumnya.
//
// Kompatibilitas: state lama (v1) yang masih menyimpan `messages` di
// localStorage dimigrasikan sekali saat hydrateDmState dipanggil. Bila
// IndexedDB tidak tersedia/gagal dibuka, aplikasi jatuh ke mode legacy
// (riwayat di localStorage dengan batas pengaman) agar Chat tetap berfungsi.

import {
  historyMessageKey,
  isHistoryStorageSupported,
  loadHistoryMessages,
  putHistoryMessage,
  putHistoryMessages,
} from "@/lib/dm/history.js";

const PREFIX = "mokibox.dm.v1";
const STATE_VERSION = 2;
const MAX_SESSIONS_PER_DEVICE = 5;
// Hanya untuk mode legacy (browser tanpa IndexedDB). Mode normal tidak
// memotong riwayat sama sekali.
const LEGACY_MAX_MESSAGES_PER_PEER = 2000;
const LEGACY_RETRY_MESSAGES_PER_PEER = 300;

export function emptyDmState() {
  return {
    version: STATE_VERSION,
    userId: null,
    device: null, // { id, createdAt }
    pickleKey: null,
    accountPickle: null,
    registered: false,
    keysUploaded: false,
    lastKeyUploadAt: 0,
    inboxCursor: 0,
    conversations: {}, // peerUserId -> conversation (metadata saja)
    messages: {}, // peerUserId -> message[] (di memori; sumber permanen: IndexedDB)
    sessions: {}, // peerDeviceId -> [{ id, pickle, peerUserId, updatedAt }]
    storageMode: "unknown", // "idb" | "legacy"
    historyMigrated: false,
    storageError: null,
  };
}

function storageKey(userId) {
  return `${PREFIX}.${userId}`;
}

function hasWindow() {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function normalizeState(raw) {
  const base = emptyDmState();
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    ...raw,
    version: STATE_VERSION,
    userId: raw.userId || null,
    device: raw.device && raw.device.id ? raw.device : null,
    conversations: asObject(raw.conversations),
    messages: asObject(raw.messages),
    sessions: asObject(raw.sessions),
    inboxCursor: Number.isFinite(Number(raw.inboxCursor)) ? Number(raw.inboxCursor) : 0,
    lastKeyUploadAt: Number(raw.lastKeyUploadAt) || 0,
    storageMode: raw.storageMode === "legacy" ? "legacy" : raw.storageMode === "idb" ? "idb" : "unknown",
    historyMigrated: Boolean(raw.historyMigrated),
    storageError: null,
  };
}

function readRawState(userId) {
  if (!userId || !hasWindow()) return null;
  try {
    const raw = localStorage.getItem(storageKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Baca metadata state user; pesan akan diisi oleh hydrateDmState(). */
export function loadDmState(userId) {
  if (!userId || !hasWindow()) return emptyDmState();
  const state = normalizeState(readRawState(userId));
  state.userId = userId;
  return state;
}

function trimLegacyMessages(messagesByPeer, maxPerPeer) {
  const next = {};
  for (const [peerId, list] of Object.entries(asObject(messagesByPeer))) {
    if (!Array.isArray(list)) continue;
    next[peerId] = list.length > maxPerPeer ? list.slice(list.length - maxPerPeer) : list;
  }
  return next;
}

/** Payload yang ditulis ke localStorage. Riwayat tidak ikut di mode IndexedDB. */
function buildStoredPayload(state) {
  const payload = { ...state };
  delete payload.storageError;
  delete payload.storageMode;
  if (state.storageMode === "legacy") {
    payload.messages = trimLegacyMessages(state.messages, LEGACY_MAX_MESSAGES_PER_PEER);
  } else {
    delete payload.messages;
  }
  payload.version = STATE_VERSION;
  payload.historyMigrated = Boolean(state.historyMigrated);
  return payload;
}

/**
 * Muat riwayat dari IndexedDB dan migrasikan state v1 (pesan di localStorage)
 * sekali jalan. Selalu aman dipanggil berulang; migrasi bersifat idempoten.
 */
export async function hydrateDmState(userId, state) {
  const target = state || loadDmState(userId);
  target.userId = userId;
  const raw = readRawState(userId);
  const legacyMessages = asObject(raw?.messages);
  const hasLegacyMessages = Object.keys(legacyMessages).length > 0;
  const alreadyMigrated = Boolean(raw?.historyMigrated);

  if (!isHistoryStorageSupported()) {
    if (!Object.keys(asObject(target.messages)).length && hasLegacyMessages) {
      target.messages = { ...legacyMessages };
    }
    target.storageMode = "legacy";
    target.historyMigrated = false;
    target.storageError =
      "Browser ini tidak mendukung IndexedDB; riwayat memakai penyimpanan lokal yang terbatas.";
    return target;
  }

  if (!alreadyMigrated && hasLegacyMessages) {
    try {
      await putHistoryMessages(userId, legacyMessages);
    } catch {
      // Jangan kehilangan riwayat lama: tetap pakai localStorage.
      target.messages = { ...legacyMessages };
      target.storageMode = "legacy";
      target.storageError =
        "Migrasi riwayat ke IndexedDB gagal; riwayat memakai penyimpanan lokal yang terbatas.";
      return target;
    }
  }

  if (!alreadyMigrated) {
    // Tandai migrasi selesai dan buang `messages` dari localStorage supaya
    // kuota tidak terpakai data ganda.
    try {
      const next = { ...(raw || {}) };
      delete next.messages;
      next.version = STATE_VERSION;
      next.historyMigrated = true;
      localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
      // Gagal menulis flag bukan masalah: saveDmState berikutnya akan
      // menulis metadata tanpa messages dan menandai migrasi.
    }
  }

  const loaded = await loadHistoryMessages(userId).catch(() => null);
  if (loaded === null) {
    if (!Object.keys(asObject(target.messages)).length && hasLegacyMessages) {
      target.messages = { ...legacyMessages };
    }
    target.storageMode = "legacy";
    target.storageError = target.storageError || "IndexedDB tidak tersedia; riwayat memakai penyimpanan lokal terbatas.";
    return target;
  }

  target.messages = loaded;
  target.storageMode = "idb";
  target.historyMigrated = true;
  return target;
}

/** Simpan metadata state. Riwayat ditulis terpisah oleh flushDmMessages(). */
export function saveDmState(userId, state) {
  if (!userId || !hasWindow() || !state) return false;
  const payload = buildStoredPayload(normalizeState(state));
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(payload));
    return true;
  } catch {
    if (state.storageMode === "legacy") {
      // Kuota penuh: simpan versi yang lebih kecil agar Chat tetap jalan.
      try {
        payload.messages = trimLegacyMessages(state.messages, LEGACY_RETRY_MESSAGES_PER_PEER);
        localStorage.setItem(storageKey(userId), JSON.stringify(payload));
        state.storageError =
          "Penyimpanan lokal penuh; sebagian riwayat lama tidak dapat disimpan lagi.";
        return true;
      } catch {
        state.storageError = "Penyimpanan lokal penuh; state Chat gagal disimpan.";
        return false;
      }
    }
    state.storageError = "Penyimpanan lokal penuh; metadata Chat gagal disimpan.";
    return false;
  }
}

export function clearDmState(userId) {
  if (!userId || !hasWindow()) return;
  try {
    localStorage.removeItem(storageKey(userId));
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ *
 * Antrean tulis riwayat
 * ------------------------------------------------------------------ */

const pendingWrites = new WeakMap();

function queueMessageWrite(state, peerId, message) {
  if (!state || !peerId || !message) return;
  if (state.storageMode !== "idb") return;
  let map = pendingWrites.get(state);
  if (!map) {
    map = new Map();
    pendingWrites.set(state, map);
  }
  map.set(historyMessageKey(state.userId, peerId, message), { peerId, message });
}

/**
 * Tulis semua pesan yang menunggu ke IndexedDB. Dipanggil (dan di-await)
 * sebelum ack pesan masuk supaya plaintext benar-benar tersimpan permanen.
 * Bila penyimpanan penuh, promise reject dengan code DM_STORAGE_FULL dan
 * antrean dipertahankan untuk dicoba lagi di poll berikutnya.
 */
export async function flushDmMessages(state) {
  if (!state) return;
  const map = pendingWrites.get(state);
  if (!map || map.size === 0) return;
  let failed = null;
  for (const [key, entry] of Array.from(map.entries())) {
    try {
      await putHistoryMessage(state.userId, entry.peerId, entry.message);
      map.delete(key);
    } catch (err) {
      failed = err;
    }
  }
  if (failed) {
    state.storageError =
      "Penyimpanan perangkat penuh — pesan belum bisa disimpan permanen. Pesan ditahan di relay sampai ada ruang.";
    const error = new Error(state.storageError);
    error.code = "DM_STORAGE_FULL";
    throw error;
  }
  if (map.size === 0) pendingWrites.delete(state);
  if (state.storageMode === "idb") state.storageError = null;
}

/** Normalisasi profil user agar bentuknya stabil dipakai UI. */
export function normalizeUser(user) {
  const u = user || {};
  return {
    id: u.id,
    username: u.username || `user_${String(u.id || "").slice(0, 8)}`,
    display_name: u.display_name || u.username || "Pengguna",
    avatar_url: u.avatar_url || null,
    is_private: Boolean(u.is_private),
  };
}

/**
 * Pastikan percakapan untuk peer ada. Profil yang lebih lengkap menimpa
 * placeholder lama, tetapi id tetap.
 */
export function ensureConversation(state, user) {
  if (!state || !user?.id) return null;
  const id = user.id;
  const now = new Date().toISOString();
  const existing = state.conversations[id];
  if (existing) {
    existing.user = { ...existing.user, ...normalizeUser(user) };
    return existing;
  }
  const conv = {
    id,
    user: normalizeUser(user),
    last_message: null,
    unread_count: 0,
    updated_at: now,
  };
  state.conversations[id] = conv;
  return conv;
}

function sameMessage(a, b) {
  if (!a || !b) return false;
  if (a.id && b.id && a.id === b.id) return true;
  if (a.server_message_id && b.server_message_id && a.server_message_id === b.server_message_id) return true;
  if (a.client_message_id && b.client_message_id && a.client_message_id === b.client_message_id) return true;
  return false;
}

/** Tambah pesan (idempoten berdasarkan id/server_message_id). */
export function appendMessage(state, peerId, message, { unread = false } = {}) {
  if (!state || !peerId || !message) return null;
  const list = Array.isArray(state.messages[peerId]) ? state.messages[peerId] : [];
  const existing = list.find((m) => sameMessage(m, message));
  if (existing) return existing;

  list.push(message);
  state.messages[peerId] = list;
  queueMessageWrite(state, peerId, message);

  const conv = state.conversations[peerId];
  if (conv) {
    conv.last_message = {
      id: message.id,
      sender_id: message.sender_id,
      content: message.content,
      created_at: message.created_at,
    };
    conv.updated_at = message.created_at || new Date().toISOString();
    if (unread) conv.unread_count = (Number(conv.unread_count) || 0) + 1;
  }
  return message;
}

/** Update pesan lokal (mis. pending -> sent / failed). */
export function updateMessage(state, peerId, messageId, patch) {
  if (!state || !peerId || !messageId) return null;
  const list = Array.isArray(state.messages[peerId]) ? state.messages[peerId] : [];
  const idx = list.findIndex(
    (m) => m.id === messageId || m.client_message_id === messageId || m.server_message_id === messageId
  );
  if (idx < 0) return null;
  list[idx] = { ...list[idx], ...patch };
  queueMessageWrite(state, peerId, list[idx]);
  const conv = state.conversations[peerId];
  if (conv && conv.last_message && conv.last_message.id === list[idx].id) {
    conv.last_message = {
      ...conv.last_message,
      content: list[idx].content,
      created_at: list[idx].created_at,
    };
  }
  return list[idx];
}

export function findMessage(state, peerId, messageId) {
  const list = Array.isArray(state?.messages?.[peerId]) ? state.messages[peerId] : [];
  return (
    list.find(
      (m) => m.id === messageId || m.client_message_id === messageId || m.server_message_id === messageId
    ) || null
  );
}

/** Tandai percakapan sudah dibaca; return true bila ada perubahan. */
export function markRead(state, peerId) {
  const conv = state?.conversations?.[peerId];
  if (!conv || !conv.unread_count) return false;
  conv.unread_count = 0;
  return true;
}

export function listConversationSummaries(state) {
  return Object.values(state?.conversations || {})
    .filter((c) => c?.id && c?.user?.id)
    .sort((a, b) => Date.parse(b.updated_at || 0) - Date.parse(a.updated_at || 0))
    .map((c) => ({
      id: c.id,
      user: c.user,
      last_message: c.last_message || null,
      unread_count: Number(c.unread_count) || 0,
      updated_at: c.updated_at || c.user?.created_at || new Date(0).toISOString(),
    }));
}

export function getTotalUnread(userId) {
  const state = loadDmState(userId);
  return Object.values(state.conversations).reduce(
    (sum, c) => sum + (Number(c?.unread_count) || 0),
    0
  );
}

export function getConversation(state, peerId) {
  const conv = state?.conversations?.[peerId];
  if (!conv) return null;
  return {
    id: conv.id,
    user: conv.user,
    unread_count: Number(conv.unread_count) || 0,
    updated_at: conv.updated_at,
  };
}

export function getConversationMessages(state, peerId) {
  return Array.isArray(state?.messages?.[peerId]) ? state.messages[peerId] : [];
}

export function getSessionEntries(state, peerDeviceId) {
  return Array.isArray(state?.sessions?.[peerDeviceId]) ? state.sessions[peerDeviceId] : [];
}

export function putSessionEntry(state, peerDeviceId, entry) {
  if (!state || !peerDeviceId || !entry?.id) return;
  const list = Array.isArray(state.sessions[peerDeviceId]) ? state.sessions[peerDeviceId] : [];
  const idx = list.findIndex((s) => s.id === entry.id);
  if (idx >= 0) list[idx] = { ...list[idx], ...entry };
  else list.push(entry);
  state.sessions[peerDeviceId] = list
    .sort((a, b) => Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0))
    .slice(0, MAX_SESSIONS_PER_DEVICE);
}

export function removeSessionEntry(state, peerDeviceId, sessionId) {
  const list = Array.isArray(state?.sessions?.[peerDeviceId]) ? state.sessions[peerDeviceId] : [];
  state.sessions[peerDeviceId] = list.filter((s) => s.id !== sessionId);
  if (!state.sessions[peerDeviceId].length) delete state.sessions[peerDeviceId];
}
