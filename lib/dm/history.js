// lib/dm/history.js
// Penyimpanan riwayat pesan DM di IndexedDB.
//
// Kenapa IndexedDB? localStorage hanya ±5 MB dan dulu memaksa pemotongan
// riwayat (maks. 400 pesan/percakapan). IndexedDB menyimpan per pesan dengan
// kuota jauh lebih besar dan tanpa batas jumlah dari kode aplikasi.
//
// Bentuk record:
//   { key: "<userId>|<peerId>|<id lokal>", userId, peerId, message }
//
// Satu record per pesan supaya tiap kirim/terima hanya menulis satu baris,
// bukan menulis ulang seluruh riwayat percakapan.

const DB_NAME = "mokibox.dm";
const DB_VERSION = 1;
const STORE = "messages";
const USER_INDEX = "by_user";
const PEER_INDEX = "by_user_peer";
const BULK_CHUNK = 400;

let dbPromise = null;
let idbBroken = false;

function canUseIdb() {
  return !idbBroken && typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

/** True selama IndexedDB belum terbukti gagal dibuka. */
export function isHistoryStorageSupported() {
  return canUseIdb();
}

function openDb() {
  if (!canUseIdb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "key" });
        store.createIndex(USER_INDEX, "userId", { unique: false });
        store.createIndex(PEER_INDEX, ["userId", "peerId"], { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB gagal dibuka."));
    request.onblocked = () => reject(new Error("IndexedDB diblokir tab lain."));
  }).catch(() => {
    idbBroken = true;
    return null;
  });
  return dbPromise;
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error("Transaksi IndexedDB gagal."));
    tx.onabort = () => reject(tx.error || new Error("Transaksi IndexedDB dibatalkan."));
  });
}

/** ID lokal yang stabil: client_message_id tidak berubah walau id server masuk. */
export function historyMessageKey(userId, peerId, message) {
  const localId = message?.client_message_id || message?.id;
  return `${userId}|${peerId}|${localId}`;
}

function sortByTime(list) {
  return list.sort((a, b) => {
    const ta = Date.parse(a?.created_at || 0) || 0;
    const tb = Date.parse(b?.created_at || 0) || 0;
    if (ta !== tb) return ta - tb;
    const ka = String(a?.client_message_id || a?.id || "");
    const kb = String(b?.client_message_id || b?.id || "");
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

/** Simpan satu pesan (dipakai untuk kirim/terima/update status). */
export async function putHistoryMessage(userId, peerId, message) {
  if (!userId || !peerId || !message) return false;
  const db = await openDb();
  if (!db) return false;
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put({
    key: historyMessageKey(userId, peerId, message),
    userId,
    peerId,
    message,
  });
  await transactionDone(tx);
  return true;
}

/** Salin banyak pesan sekaligus (migrasi dari localStorage). Idempoten. */
export async function putHistoryMessages(userId, messagesByPeer) {
  if (!userId) return false;
  const entries = [];
  for (const [peerId, list] of Object.entries(messagesByPeer || {})) {
    if (!Array.isArray(list)) continue;
    for (const message of list) {
      if (!message) continue;
      entries.push({
        key: historyMessageKey(userId, peerId, message),
        userId,
        peerId,
        message,
      });
    }
  }
  if (!entries.length) return true;
  const db = await openDb();
  if (!db) return false;
  for (let i = 0; i < entries.length; i += BULK_CHUNK) {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const entry of entries.slice(i, i + BULK_CHUNK)) store.put(entry);
    await transactionDone(tx);
  }
  return true;
}

/** Muat seluruh riwayat user, dikelompokkan per peer. null = IDB tidak tersedia. */
export async function loadHistoryMessages(userId) {
  if (!userId) return {};
  const db = await openDb();
  if (!db) return null;
  const tx = db.transaction(STORE, "readonly");
  const index = tx.objectStore(STORE).index(USER_INDEX);
  const request = index.getAll(userId);
  const rows = await new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("Gagal membaca riwayat IndexedDB."));
  });
  const grouped = {};
  for (const row of rows) {
    if (!row?.peerId || !row?.message) continue;
    if (!grouped[row.peerId]) grouped[row.peerId] = [];
    grouped[row.peerId].push(row.message);
  }
  for (const peerId of Object.keys(grouped)) sortByTime(grouped[peerId]);
  return grouped;
}
