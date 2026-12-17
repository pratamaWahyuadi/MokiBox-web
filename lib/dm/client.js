// lib/dm/client.js
// Klien E2EE Olm untuk kontrak relay DM resmi MokiBox (/api/dm/*).
//
// Alur:
// 1. Daftarkan satu perangkat per user + unggah one-time key.
// 2. Untuk mengirim: ambil key-bundle penerima (tanpa mengonsumsi OTK),
//    pakai ulang sesi Olm bila perangkat & identity penerima masih sama.
//    Bila belum ada sesi, ambil bundle + OTK, verifikasi tanda tangan,
//    lalu buat sesi outbound baru.
// 3. Untuk menerima: poll /api/dm/inbox, dekripsi, simpan plaintext lokal,
//    lalu ack per pesan. Server hanya menahan ciphertext sementara.
//
// Catatan kontrak:
// - Satu user hanya boleh punya satu perangkat DM aktif. Mendaftarkan
//   perangkat baru otomatis mengganti perangkat lama.
// - Server tidak menyimpan riwayat/daftar percakapan. Plaintext disimpan
//   di IndexedDB oleh lib/dm/store.js + lib/dm/history.js.

import api from "@/lib/api.js";
import {
  appendMessage,
  emptyDmState,
  ensureConversation,
  findMessage,
  flushDmMessages,
  getSessionEntries,
  hydrateDmState,
  loadDmState,
  putSessionEntry,
  removeSessionEntry,
  saveDmState,
  updateMessage,
} from "@/lib/dm/store.js";
import {
  fromBase64Utf8,
  loadOlm,
  randomId,
  randomPickleKey,
  toBase64Utf8,
} from "@/lib/dm/crypto.js";

const KEY_REFRESH_MS = 12 * 60 * 60 * 1000;
const MIN_UPLOAD_KEYS = 20;
const POLL_LIMIT = 100;
const MAX_POLL_MESSAGES = 300;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_SEND_ATTEMPTS = 2;

function unwrap(res) {
  return res?.data ?? res;
}

function signableOneTimeKey(keyId, publicKey) {
  return `signed_curve25519:${keyId}\n${publicKey}`;
}

function getPeerIdentity(envelope) {
  if (!envelope || envelope.v !== 1 || !envelope.curve25519 || typeof envelope.content !== "string") {
    throw new Error("Format pesan terenkripsi tidak dikenali.");
  }
  return envelope.curve25519;
}

function safeDispose(value) {
  try {
    value?.free?.();
  } catch {
    // ignore
  }
}

function staleDeviceError() {
  const err = new Error(
    "Chat ini aktif di perangkat atau browser lain. Muat ulang halaman, atau tekan Coba lagi untuk memakai perangkat ini."
  );
  err.code = "DM_DEVICE_STALE";
  return err;
}

function isRecipientChanged(err) {
  return err?.code === "DM_DEVICE_STALE" && /recipient/i.test(String(err?.message || ""));
}

function mapBundleError(err) {
  if (err?.code === "DM_DEVICE_STALE") return err;
  if (err?.code === "NOT_FOUND") {
    return new Error("Chat hanya tersedia untuk pengguna yang saling mengikuti.");
  }
  if (err?.code === "DM_KEY_UNAVAILABLE") {
    return new Error("Pengguna ini belum membuka Chat. Minta mereka membuka halaman Chat sekali.");
  }
  return err;
}

export class DmClient {
  constructor(userId) {
    this.userId = userId;
    this.state = null;
    this.account = null;
    this.Olm = null;
    this.ready = false;
    this.stale = false;
    this.syncing = null;
    this.initializing = null;
  }

  async initialize() {
    if (this.ready || this.stale) return this;
    if (this.initializing) return this.initializing;
    this.initializing = this._initialize().finally(() => {
      this.initializing = null;
    });
    return this.initializing;
  }

  async _initialize() {
    if (!this.userId) throw new Error("Akun pengguna belum siap untuk Chat.");
    this.Olm = await loadOlm();
    if (!this.state) this.state = loadDmState(this.userId);
    let flushed = true;
    try {
      await flushDmMessages(this.state);
    } catch {
      // Penyimpanan penuh: jangan ganti state memori dengan data lama.
      flushed = false;
    }
    if (flushed) await hydrateDmState(this.userId, this.state);

    let needFreshAccount = false;
    if (!this.state.device?.id || !this.state.pickleKey || !this.state.accountPickle) {
      this.resetLocalDevice();
      needFreshAccount = true;
    }

    if (!this.account && !needFreshAccount) {
      const account = new this.Olm.Account();
      try {
        account.unpickle(this.state.pickleKey, this.state.accountPickle);
        this.account = account;
      } catch {
        safeDispose(account);
        this.resetLocalDevice();
      }
    }
    if (!this.account) {
      this.account = new this.Olm.Account();
      this.account.create();
    }
    this.persistAccount();

    if (!this.state.registered) {
      await this.registerDevice();
    }
    try {
      await this.ensureOneTimeKeys();
    } catch (err) {
      if (err?.code === "DM_DEVICE_STALE") {
        this.markStale();
        throw staleDeviceError();
      }
      throw err;
    }

    this.ready = true;
    this.stale = false;
    return this;
  }

  /**
   * Buat identitas perangkat baru TANPA membuang riwayat plaintext lokal.
   * Dipakai hanya saat belum ada key sama sekali / key lama tak bisa dibuka.
   */
  resetLocalDevice() {
    const previous = this.state || {};
    safeDispose(this.account);
    this.account = null;
    this.ready = false;
    this.stale = false;

    const next = emptyDmState();
    next.userId = this.userId;
    next.conversations = previous.conversations || {};
    next.messages = previous.messages || {};
    next.storageMode = previous.storageMode || "unknown";
    next.historyMigrated = Boolean(previous.historyMigrated);
    next.device = { id: randomId(), createdAt: new Date().toISOString() };
    next.pickleKey = randomPickleKey();
    next.registered = false;
    next.keysUploaded = false;
    next.inboxCursor = 0;
    this.state = next;
    saveDmState(this.userId, this.state);
  }

  persistAccount() {
    if (!this.account || !this.state) return;
    this.state.accountPickle = this.account.pickle(this.state.pickleKey);
    saveDmState(this.userId, this.state);
  }

  /**
   * Simpan metadata ke localStorage lalu tulis antrean riwayat ke IndexedDB.
   * Reject dengan code DM_STORAGE_FULL bila penyimpanan penuh.
   */
  async persist() {
    if (this.account) this.persistAccount();
    else if (this.state) saveDmState(this.userId, this.state);
    await flushDmMessages(this.state);
  }

  /** Tandai perangkat lokal tidak aktif; registrasi ulang terjadi saat reload/reconnect. */
  markStale() {
    this.stale = true;
    this.ready = false;
    if (!this.state) return;
    this.state.registered = false;
    this.state.keysUploaded = false;
    this.state.lastKeyUploadAt = 0;
    this.persist().catch(() => {});
  }

  isStale() {
    return this.stale;
  }

  getState() {
    return this.state;
  }

  getStorageError() {
    return this.state?.storageError || null;
  }

  /** Muat ulang metadata + riwayat dari penyimpanan (sinkron antar-tab). */
  async reloadPersisted() {
    if (!this.state) return;
    try {
      await flushDmMessages(this.state);
    } catch {
      // Jangan timpa state memori dengan data yang belum tersimpan.
      return;
    }
    const fresh = loadDmState(this.userId);
    await hydrateDmState(this.userId, fresh);
    this.state.conversations = fresh.conversations || {};
    this.state.messages = fresh.messages || {};
    this.state.inboxCursor = Math.max(
      Number(this.state.inboxCursor) || 0,
      Number(fresh.inboxCursor) || 0
    );
    this.state.storageMode = fresh.storageMode;
    if (fresh.storageError) this.state.storageError = fresh.storageError;
    else if (fresh.storageMode === "idb") this.state.storageError = null;
  }

  /** Daftarkan ulang perangkat ini (dipanggil eksplisit dari tombol Coba lagi). */
  async reconnect() {
    this.stale = false;
    this.ready = false;
    if (this.state) {
      this.state.registered = false;
      this.state.keysUploaded = false;
      this.state.lastKeyUploadAt = 0;
      this.state.inboxCursor = 0;
    }
    this.persist().catch(() => {});
    return this.initialize();
  }

  async registerDevice() {
    const identity = JSON.parse(this.account.identity_keys());
    const res = await api.registerDmDevice({
      device_id: this.state.device.id,
      identity_curve25519: identity.curve25519,
      identity_ed25519: identity.ed25519,
    });
    const data = unwrap(res);
    this.state.registered = true;
    // Perangkat baru di server selalu mulai dari sequence 0. Duplikat lokal
    // tetap aman karena appendMessage bersifat idempoten.
    if (data?.replaced_device) this.state.inboxCursor = 0;
    this.persistAccount();
  }

  async ensureOneTimeKeys(force = false) {
    const now = Date.now();
    if (!force && this.state.keysUploaded && now - this.state.lastKeyUploadAt < KEY_REFRESH_MS) {
      return;
    }

    const maxKeys = Number(this.account.max_number_of_one_time_keys()) || 100;
    const current = JSON.parse(this.account.one_time_keys())?.curve25519 || {};
    const available = Object.keys(current).length;
    const generate = Math.max(0, Math.min(maxKeys, MIN_UPLOAD_KEYS) - available);
    if (generate > 0) this.account.generate_one_time_keys(generate);

    const keysObject = JSON.parse(this.account.one_time_keys())?.curve25519 || {};
    const keys = Object.entries(keysObject).map(([key_id, public_key]) => ({
      key_id,
      public_key,
      signature: this.account.sign(signableOneTimeKey(key_id, public_key)),
    }));

    let fallbackKeys = JSON.parse(this.account.fallback_key())?.curve25519 || {};
    if (!Object.keys(fallbackKeys).length) {
      this.account.generate_fallback_key();
      fallbackKeys = JSON.parse(this.account.fallback_key())?.curve25519 || {};
    }
    let fallback_key;
    const fallbackEntry = Object.entries(fallbackKeys)[0];
    if (fallbackEntry) {
      const [key_id, public_key] = fallbackEntry;
      fallback_key = {
        key_id,
        public_key,
        signature: this.account.sign(signableOneTimeKey(key_id, public_key)),
      };
    }

    if (keys.length > 0) {
      await api.uploadDmOneTimeKeys({
        device_id: this.state.device.id,
        keys,
        ...(fallback_key ? { fallback_key } : {}),
      });
      this.account.mark_keys_as_published();
      this.state.keysUploaded = true;
      this.state.lastKeyUploadAt = now;
      this.persistAccount();
    }
  }

  async _fetchBundle(peer, includeOneTimeKey) {
    try {
      const res = await api.getDmKeyBundle(peer.id, this.state.device.id, includeOneTimeKey);
      const bundle = unwrap(res);
      if (!bundle?.device_id || !bundle.identity_curve25519 || !bundle.identity_ed25519) {
        throw new Error("Perangkat Chat pengguna ini belum tersedia.");
      }
      if (bundle.user_id !== peer.id) {
        throw new Error("Identitas perangkat tujuan tidak cocok.");
      }
      return bundle;
    } catch (err) {
      throw mapBundleError(err);
    }
  }

  _verifyClaimedKey(bundle, claimedKey) {
    const utility = new this.Olm.Utility();
    try {
      utility.ed25519_verify(
        bundle.identity_ed25519,
        signableOneTimeKey(claimedKey.key_id, claimedKey.public_key),
        claimedKey.signature
      );
    } catch {
      throw new Error("Verifikasi kunci pengguna gagal; pesan tidak dikirim.");
    } finally {
      safeDispose(utility);
    }
  }

  _findOutboundSession(peerId, deviceId, identity) {
    const entries = getSessionEntries(this.state, deviceId);
    for (const entry of entries) {
      if (entry.peerUserId && entry.peerUserId !== peerId) continue;
      if (entry.peerIdentity && entry.peerIdentity !== identity) {
        removeSessionEntry(this.state, deviceId, entry.id);
        continue;
      }
      const session = new this.Olm.Session();
      try {
        session.unpickle(this.state.pickleKey, entry.pickle);
        return { session, entry };
      } catch {
        safeDispose(session);
        removeSessionEntry(this.state, deviceId, entry.id);
      }
    }
    return null;
  }

  /** Hapus sesi lama milik peer yang terikat ke perangkat lain. */
  _dropStalePeerSessions(peerId, keepDeviceId) {
    for (const [deviceId, entries] of Object.entries(this.state.sessions || {})) {
      if (deviceId === keepDeviceId) continue;
      if (!Array.isArray(entries)) continue;
      if (!entries.some((entry) => entry?.peerUserId === peerId)) continue;
      const remaining = entries.filter((entry) => entry?.peerUserId !== peerId);
      if (remaining.length) this.state.sessions[deviceId] = remaining;
      else delete this.state.sessions[deviceId];
    }
  }

  async _sendAttempt(peer, content, clientMessageId) {
    let bundle = await this._fetchBundle(peer, false);
    let found = this._findOutboundSession(peer.id, bundle.device_id, bundle.identity_curve25519);
    let session = found?.session || null;
    let isNew = false;

    if (!session) {
      bundle = await this._fetchBundle(peer, true);
      const claimedKey = bundle.one_time_key || bundle.fallback_key;
      if (!claimedKey?.public_key) {
        throw new Error("Kunci aman pengguna ini belum tersedia. Minta mereka membuka Chat.");
      }
      this._verifyClaimedKey(bundle, claimedKey);
      session = new this.Olm.Session();
      try {
        session.create_outbound(this.account, bundle.identity_curve25519, claimedKey.public_key);
      } catch (err) {
        safeDispose(session);
        throw err;
      }
      isNew = true;
    }

    let ciphertext;
    let messageType;
    try {
      const identity = JSON.parse(this.account.identity_keys());
      const encrypted = session.encrypt(toBase64Utf8(content));
      messageType = encrypted.type;
      const envelope = JSON.stringify({
        v: 1,
        curve25519: identity.curve25519,
        content: encrypted.body,
      });
      if (new TextEncoder().encode(envelope).length > MAX_BODY_BYTES) {
        throw new Error("Pesan terenkripsi melewati batas ukuran relay.");
      }
      ciphertext = toBase64Utf8(envelope);

      const res = await api.sendDmMessage({
        device_id: this.state.device.id,
        recipient_user_id: peer.id,
        recipient_device_id: bundle.device_id,
        client_message_id: clientMessageId,
        protocol: "olm",
        protocol_version: 1,
        message_type: messageType,
        ciphertext,
      });
      const sent = unwrap(res);

      putSessionEntry(this.state, bundle.device_id, {
        id: session.session_id(),
        pickle: session.pickle(this.state.pickleKey),
        peerUserId: peer.id,
        peerIdentity: bundle.identity_curve25519,
        updatedAt: new Date().toISOString(),
      });
      if (isNew) this._dropStalePeerSessions(peer.id, bundle.device_id);

      updateMessage(this.state, peer.id, clientMessageId, {
        id: sent?.message_id || clientMessageId,
        server_message_id: sent?.message_id,
        status: "sent",
        sequence: sent?.sequence,
        expires_at: sent?.expires_at,
      });
      try {
        await this.persist();
      } catch {
        // Pesan sudah terkirim; tulis riwayat akan dicoba lagi di poll berikut.
      }
      return findMessage(this.state, peer.id, sent?.message_id || clientMessageId);
    } finally {
      safeDispose(session);
    }
  }

  async _sendWithBundle(peer, content, clientMessageId) {
    let lastError = null;
    for (let attempt = 0; attempt < MAX_SEND_ATTEMPTS; attempt += 1) {
      try {
        return await this._sendAttempt(peer, content, clientMessageId);
      } catch (err) {
        lastError = err;
        if (err?.code !== "DM_DEVICE_STALE") throw err;
        if (!isRecipientChanged(err)) {
          // Perangkat pengirim sendiri yang sudah tidak aktif.
          this.markStale();
          throw staleDeviceError();
        }
        // Penerima berpindah perangkat: buang sesi lama lalu coba sekali lagi
        // dengan bundle baru (idempotency record ikut ter-rollback server).
        this._dropStalePeerSessions(peer.id, null);
        try {
          await this.persist();
        } catch {
          // Abaikan; kegagalan penyimpanan ditampilkan lewat storage warning.
        }
      }
    }
    throw lastError;
  }

  async sendMessage(peer, content) {
    await this.initialize();
    if (this.stale) throw staleDeviceError();
    const text = String(content || "").trim();
    if (!text) throw new Error("Tulis pesan terlebih dahulu.");
    if (new TextEncoder().encode(text).length > 4000) {
      throw new Error("Pesan terlalu panjang (maksimal 4.000 byte).");
    }
    if (!peer?.id || peer.id === this.userId) throw new Error("Pengguna tujuan tidak valid.");
    if (!ensureConversation(this.state, peer)) throw new Error("Pengguna tujuan tidak valid.");

    const clientMessageId = randomId();
    appendMessage(this.state, peer.id, {
      id: clientMessageId,
      client_message_id: clientMessageId,
      sender_id: this.userId,
      content: text,
      created_at: new Date().toISOString(),
      status: "sending",
    });
    try {
      await this.persist();
    } catch {
      // Penyimpanan penuh bukan alasan menahan pengiriman; peringatan
      // ditampilkan lewat getStorageError().
    }

    try {
      return await this._sendWithBundle(peer, text, clientMessageId);
    } catch (err) {
      updateMessage(this.state, peer.id, clientMessageId, {
        status: "failed",
        error: err?.message || "Pesan gagal dikirim.",
      });
      try {
        await this.persist();
      } catch {
        // Abaikan; status gagal tetap ada di memori dan ditampilkan di UI.
      }
      throw err;
    }
  }

  async syncInbox() {
    await this.initialize();
    if (this.stale) throw staleDeviceError();
    if (this.syncing) return this.syncing;
    this.syncing = this._syncInbox()
      .catch((err) => {
        if (err?.code === "DM_DEVICE_STALE") {
          this.markStale();
          throw staleDeviceError();
        }
        throw err;
      })
      .finally(() => {
        this.syncing = null;
      });
    return this.syncing;
  }

  async _ack(incoming) {
    try {
      await api.ackDmMessage(incoming.message_id, this.state.device.id);
      return true;
    } catch (err) {
      console.warn("DM: ack gagal", incoming?.message_id, err);
      return false;
    }
  }

  async _syncInbox() {
    // Refresh one-time key sesuai interval walau halaman terbuka lama.
    try {
      await this.ensureOneTimeKeys();
    } catch (err) {
      if (err?.code === "DM_DEVICE_STALE") throw err;
      console.warn("DM: refresh one-time key gagal", err);
    }

    let cursor = Number(this.state.inboxCursor) || 0;
    let processed = 0;
    let hasMore = true;

    while (hasMore && processed < MAX_POLL_MESSAGES) {
      const response = await api.getDmInbox(this.state.device.id, cursor, POLL_LIMIT);
      const page = unwrap(response) || {};
      const messages = Array.isArray(page.messages) ? page.messages : [];
      hasMore = Boolean(page.has_more);
      const nextAfter = Number(page.next_after);
      if (!Number.isFinite(nextAfter) || nextAfter < cursor) {
        throw new Error("Cursor inbox tidak valid dari server.");
      }

      let ackFailed = false;
      let storageBlocked = false;
      for (const incoming of messages) {
        const senderId = incoming.sender_user_id;

        // Pesan yang sudah pernah tersimpan tidak perlu didekripsi ulang
        // (Olm menolak replay); cukup ack bila sebelumnya ack gagal.
        if (findMessage(this.state, senderId, incoming.message_id)) {
          try {
            await this.persist();
          } catch {
            storageBlocked = true;
            break;
          }
          if (!(await this._ack(incoming))) {
            ackFailed = true;
            break;
          }
          cursor = Number(incoming.sequence) || nextAfter;
          this.state.inboxCursor = cursor;
          await this.persist();
          processed += 1;
          continue;
        }

        let plaintext = null;
        try {
          // Isi Olm adalah base64 dari teks UTF-8 (protokol internal kita).
          plaintext = fromBase64Utf8(this._decryptIncoming(incoming));
        } catch (err) {
          // Tidak bisa dibuka lagi (mis. kunci perangkat lama sudah hilang).
          // Ack agar inbox tidak penuh dan pesan lain tetap bisa lewat.
          console.warn("DM: gagal membuka pesan inbox", incoming?.message_id, err);
        }

        if (plaintext !== null) {
          let sender = this.state.conversations?.[senderId]?.user || null;
          if (!sender) {
            try {
              sender = unwrap(await api.getUserByIdOrUsername(senderId));
            } catch {
              sender = null;
            }
          }
          if (!sender?.id) {
            sender = {
              id: senderId,
              username: `user_${String(senderId).slice(0, 8)}`,
              display_name: "Pengguna",
              avatar_url: null,
            };
          }
          ensureConversation(this.state, sender);
          appendMessage(
            this.state,
            senderId,
            {
              id: incoming.message_id,
              server_message_id: incoming.message_id,
              sender_id: senderId,
              content: plaintext,
              created_at: incoming.created_at,
              status: "received",
            },
            { unread: true }
          );
          // Simpan plaintext + state sesi sebelum ack. Kalau ack gagal, poll
          // berikutnya mengenali duplikat lokal lalu meng-ack ulang; pesan
          // tidak hilang saat halaman di-reload.
          try {
            await this.persist();
          } catch {
            // Jangan ack bila plaintext belum tersimpan permanen; relay
            // masih menahan pesan (TTL) sampai penyimpanan pulih.
            storageBlocked = true;
            break;
          }
        }

        if (!(await this._ack(incoming))) {
          // Jangan majukan cursor melewati pesan yang belum di-ack; poll
          // berikutnya akan mengenali duplikat lokal lalu ack lagi.
          ackFailed = true;
          break;
        }

        cursor = Number(incoming.sequence) || nextAfter;
        this.state.inboxCursor = cursor;
        await this.persist();
        processed += 1;
      }

      if (ackFailed || storageBlocked) break;
      cursor = nextAfter;
      this.state.inboxCursor = cursor;
      await this.persist();
      if (!messages.length) break;
    }

    return { processed, cursor };
  }

  _decryptIncoming(message) {
    const envelope = JSON.parse(fromBase64Utf8(message.ciphertext));
    const peerIdentity = getPeerIdentity(envelope);
    const peerDeviceId = message.sender_device_id;
    const entries = getSessionEntries(this.state, peerDeviceId);

    for (const entry of entries) {
      if (entry.peerIdentity && entry.peerIdentity !== peerIdentity) continue;
      const session = new this.Olm.Session();
      try {
        session.unpickle(this.state.pickleKey, entry.pickle);
        const plaintext = session.decrypt(message.message_type, envelope.content);
        putSessionEntry(this.state, peerDeviceId, {
          ...entry,
          peerUserId: message.sender_user_id,
          peerIdentity,
          pickle: session.pickle(this.state.pickleKey),
          updatedAt: new Date().toISOString(),
        });
        safeDispose(session);
        return plaintext;
      } catch {
        safeDispose(session);
      }
    }

    if (message.message_type !== 0) {
      throw new Error("Pesan sesi lama tidak bisa dibuka di perangkat ini.");
    }

    const session = new this.Olm.Session();
    try {
      session.create_inbound_from(this.account, peerIdentity, envelope.content);
      const plaintext = session.decrypt(message.message_type, envelope.content);
      this.account.remove_one_time_keys(session);
      putSessionEntry(this.state, peerDeviceId, {
        id: session.session_id(),
        pickle: session.pickle(this.state.pickleKey),
        peerUserId: message.sender_user_id,
        peerIdentity,
        updatedAt: new Date().toISOString(),
      });
      safeDispose(session);
      return plaintext;
    } catch (err) {
      safeDispose(session);
      throw err;
    }
  }

  dispose() {
    safeDispose(this.account);
    this.account = null;
    this.ready = false;
    this.stale = false;
  }
}

const clients = new Map();

export function getDmClient(userId) {
  if (!clients.has(userId)) clients.set(userId, new DmClient(userId));
  return clients.get(userId);
}

export function clearDmClient(userId) {
  const client = clients.get(userId);
  if (client) client.dispose();
  clients.delete(userId);
}
