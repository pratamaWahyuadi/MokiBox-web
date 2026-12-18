// Klien chat Matrix (Tuwunel) untuk web — alur sama dengan aplikasi mobile:
//   POST /api/chat/token  -> JWT login Matrix (org.matrix.login.jwt)
//   POST /api/chat/dm     -> buat/buka room DM (server mengundang peer;
//                            peer harus menerima = permintaan persetujuan)
//   POST /api/chat/resolve-> Matrix ID -> profil MokiBox
// Pesan teks biasa (room tidak E2EE). Tidak ada syarat mutual follow.

import { request } from "../api.js";

export const MATRIX_HOMESERVER =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_MATRIX_HOMESERVER) ||
  "https://chat.mokibox.my.id";

const SESSION_KEY = (uid) => `mokibox.matrix.session.${uid}`;
const SYNC_FILTER = JSON.stringify({
  presence: { not_types: ["*"] },
  room: { ephemeral: { not_types: ["m.typing"] }, timeline: { limit: 50 } },
});

class MatrixError extends Error {
  constructor(status, errcode, message) {
    super(message);
    this.status = status;
    this.errcode = errcode;
    this.code = errcode;
  }
}

async function mx(method, path, { token, body, query } = {}) {
  const qs = query ? `?${new URLSearchParams(query).toString()}` : "";
  const res = await fetch(`${MATRIX_HOMESERVER}${path}${qs}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new MatrixError(res.status, data?.errcode || "M_UNKNOWN", data?.error || `Chat server error (${res.status})`);
  }
  return data;
}

function readSession(uid) {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY(uid)) || "null");
  } catch {
    return null;
  }
}

function toPeer(u) {
  return {
    id: u.user_id,
    username: u.username,
    display_name: u.display_name || u.username,
    avatar_url: u.avatar_url || null,
    matrix_user_id: u.matrix_user_id,
  };
}

export class MatrixChat {
  constructor(userId) {
    this.userId = userId;
    this.session = null;
    this.since = null;
    this.rooms = {}; // roomId -> { members:{mxid:membership}, events:[], unread, joined }
    this.invites = {}; // roomId -> inviter mxid
    this.pendingBackfill = new Set(); // room yang baru diterima: ambil riwayat sebelum join
    this.direct = {}; // peer mxid(lower) -> [roomId]
    this.peers = {}; // mxid(lower) -> peer profile
    this.listeners = new Set();
    this.syncing = null;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  _emit() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
  }

  async _login() {
    const stored = readSession(this.userId);
    const tok = await request("POST", "/api/chat/token");
    const jwt = tok?.data?.token;
    if (!jwt) throw new Error("Server tidak mengembalikan token chat.");
    const data = await mx("POST", "/_matrix/client/v3/login", {
      body: {
        type: "org.matrix.login.jwt",
        token: jwt,
        ...(stored?.device_id ? { device_id: stored.device_id } : {}),
        initial_device_display_name: "MokiBox Web",
      },
    });
    this.session = { access_token: data.access_token, device_id: data.device_id, user_id: data.user_id };
    try {
      localStorage.setItem(SESSION_KEY(this.userId), JSON.stringify(this.session));
    } catch {
      // ignore
    }
  }

  async ensureSession() {
    if (this.session) return;
    const stored = readSession(this.userId);
    if (stored?.access_token) {
      this.session = stored;
      return;
    }
    await this._login();
  }

  /** Panggil Matrix; bila token kedaluwarsa, login ulang sekali. */
  async _call(method, path, opts = {}) {
    await this.ensureSession();
    try {
      return await mx(method, path, { ...opts, token: this.session.access_token });
    } catch (err) {
      if (err instanceof MatrixError && err.errcode === "M_UNKNOWN_TOKEN") {
        this.session = null;
        this.since = null;
        await this._login();
        return mx(method, path, { ...opts, token: this.session.access_token });
      }
      throw err;
    }
  }

  get myMxid() {
    return (this.session?.user_id || "").toLowerCase();
  }

  async sync() {
    if (this.syncing) return this.syncing;
    this.syncing = this._sync().finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  async _sync() {
    const query = { timeout: "0", filter: SYNC_FILTER, ...(this.since ? { since: this.since } : {}) };
    const data = await this._call("GET", "/_matrix/client/v3/sync", { query });
    this.since = data.next_batch || this.since;

    for (const ev of data.account_data?.events || []) {
      if (ev.type === "m.direct" && ev.content) {
        const map = {};
        for (const [mxid, ids] of Object.entries(ev.content)) map[mxid.toLowerCase()] = ids;
        this.direct = map;
      }
    }

    const join = data.rooms?.join || {};
    for (const [roomId, r] of Object.entries(join)) {
      const room = (this.rooms[roomId] ||= { members: {}, events: [], unread: 0 });
      delete this.invites[roomId];
      for (const ev of [...(r.state?.events || []), ...(r.timeline?.events || [])]) {
        if (ev.type === "m.room.member" && ev.state_key) {
          room.members[ev.state_key.toLowerCase()] = ev.content?.membership;
        }
      }
      for (const ev of r.timeline?.events || []) {
        if (ev.type === "m.room.message" && ev.content?.body !== undefined && !room.events.some((e) => e.event_id === ev.event_id)) {
          room.events.push(ev);
        }
      }
      room.unread = r.unread_notifications?.notification_count || 0;
    }
    for (const [roomId, r] of Object.entries(data.rooms?.invite || {})) {
      const evs = r.invite_state?.events || [];
      const inv = evs.find((e) => e.type === "m.room.member" && e.state_key?.toLowerCase() === this.myMxid);
      if (inv?.sender) this.invites[roomId] = inv.sender.toLowerCase();
    }
    for (const roomId of Object.keys(data.rooms?.leave || {})) {
      delete this.rooms[roomId];
      delete this.invites[roomId];
    }

    await this._backfillPending();
    await this._resolveUnknown();
    this._emit();
  }

  /**
   * Sync setelah join sering memuat room tanpa pesan yang dikirim sebelum
   * persetujuan. Ambil riwayat lewat /messages (pola sama dengan app Flutter);
   * pesan ganda disaring lewat event_id. Gagal -> coba lagi pada sync berikutnya.
   */
  async _backfillPending() {
    for (const roomId of [...this.pendingBackfill]) {
      const room = this.rooms[roomId];
      if (!room) continue; // belum muncul di join; tunggu sync berikutnya
      try {
        const data = await this._call("GET", `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/messages`, {
          query: { dir: "b", limit: "50" },
        });
        for (const ev of data.chunk || []) {
          if (ev.type === "m.room.member" && ev.state_key) {
            room.members[ev.state_key.toLowerCase()] ||= ev.content?.membership;
          }
          if (ev.type === "m.room.message" && ev.content?.body !== undefined && !room.events.some((e) => e.event_id === ev.event_id)) {
            room.events.push(ev);
          }
        }
        room.events.sort((a, b) => (a.origin_server_ts || 0) - (b.origin_server_ts || 0));
        this.pendingBackfill.delete(roomId);
      } catch {
        // coba lagi pada sync berikutnya
      }
    }
  }

  _peerOfRoom(roomId) {
    const me = this.myMxid;
    for (const [mxid, ids] of Object.entries(this.direct)) {
      if (mxid !== me && ids?.includes(roomId)) return mxid;
    }
    const room = this.rooms[roomId];
    if (!room) return null;
    const others = Object.entries(room.members).filter(([m, s]) => m !== me && (s === "join" || s === "invite"));
    return others.length === 1 ? others[0][0] : null;
  }

  async _resolveUnknown() {
    const need = new Set();
    for (const roomId of Object.keys(this.rooms)) {
      const p = this._peerOfRoom(roomId);
      if (p && !this.peers[p]) need.add(p);
    }
    for (const inviter of Object.values(this.invites)) if (!this.peers[inviter]) need.add(inviter);
    const ids = [...need];
    for (let i = 0; i < ids.length; i += 50) {
      try {
        const res = await request("POST", "/api/chat/resolve", { matrix_user_ids: ids.slice(i, i + 50) });
        for (const u of res?.data?.users || []) this.peers[u.matrix_user_id.toLowerCase()] = toPeer(u);
      } catch {
        // profil akan dicoba lagi pada sync berikutnya
      }
    }
  }

  _mapMessage(ev, peerId) {
    const mine = ev.sender?.toLowerCase() === this.myMxid;
    return {
      id: ev.event_id,
      sender_id: mine ? this.userId : peerId,
      content: String(ev.content?.body ?? ""),
      created_at: new Date(ev.origin_server_ts || Date.now()).toISOString(),
      status: ev._local ? (ev._failed ? "failed" : "sending") : "sent",
      error: ev._error,
    };
  }

  /** Daftar percakapan (room yang sudah diterima) + permintaan (undangan masuk). */
  getConversations() {
    const list = [];
    for (const [roomId, room] of Object.entries(this.rooms)) {
      const mxid = this._peerOfRoom(roomId);
      const peer = mxid && this.peers[mxid];
      if (!peer) continue;
      const last = room.events[room.events.length - 1];
      list.push({
        id: peer.id,
        room_id: roomId,
        user: peer,
        last_message: last ? this._mapMessage(last, peer.id) : null,
        unread_count: room.unread,
        updated_at: last ? new Date(last.origin_server_ts || Date.now()).toISOString() : new Date(0).toISOString(),
      });
    }
    const byPeer = new Map();
    for (const c of list) {
      const prev = byPeer.get(c.id);
      if (!prev || Date.parse(c.updated_at) > Date.parse(prev.updated_at)) byPeer.set(c.id, c);
    }
    return [...byPeer.values()].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  }

  getRequests() {
    return Object.entries(this.invites)
      .map(([roomId, inviter]) => ({ room_id: roomId, user: this.peers[inviter] || null }))
      .filter((r) => r.user);
  }

  getConversation(peerId) {
    return this.getConversations().find((c) => c.id === peerId) || null;
  }

  getMessages(peerId) {
    const conv = this.getConversation(peerId);
    if (!conv) return [];
    return this.rooms[conv.room_id].events.map((e) => this._mapMessage(e, peerId));
  }

  async acceptRequest(roomId) {
    await this._call("POST", `/_matrix/client/v3/join/${encodeURIComponent(roomId)}`, { body: {} });
    delete this.invites[roomId];
    this.pendingBackfill.add(roomId);
    await this.sync();
  }

  async declineRequest(roomId) {
    await this._call("POST", `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/leave`, { body: {} });
    delete this.invites[roomId];
    this._emit();
  }

  async markRead(peerId) {
    const conv = this.getConversation(peerId);
    if (!conv) return;
    const room = this.rooms[conv.room_id];
    const last = [...room.events].reverse().find((e) => !e._local);
    if (!last || !room.unread) return;
    room.unread = 0;
    try {
      await this._call("POST", `/_matrix/client/v3/rooms/${encodeURIComponent(conv.room_id)}/receipt/m.read/${encodeURIComponent(last.event_id)}`, { body: {} });
    } catch {
      // best-effort
    }
  }

  /** Kirim pesan ke peer (profil MokiBox). Membuat room via /api/chat/dm bila perlu. */
  async sendMessage(peer, text) {
    let conv = this.getConversation(peer.id);
    let roomId = conv?.room_id;
    if (!roomId) {
      let res;
      for (let attempt = 0; ; attempt++) {
        try {
          res = await request("POST", "/api/chat/dm", { user_id: peer.id });
          break;
        } catch (err) {
          if (err?.status === 503 && attempt < 2) {
            await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
            continue;
          }
          if (err?.status === 404) throw new Error("Pengguna tidak dapat dihubungi (tidak ditemukan atau diblokir).");
          throw err;
        }
      }
      roomId = res?.data?.room_id;
      if (!roomId) throw new Error("Respons chat dari server tidak lengkap.");
      const p = res.data.peer;
      if (p) this.peers[p.matrix_user_id.toLowerCase()] = toPeer(p);
      const room = (this.rooms[roomId] ||= { members: {}, events: [], unread: 0 });
      if (p) {
        room.members[p.matrix_user_id.toLowerCase()] = "invite";
        room.members[this.myMxid] = "join";
        this.direct[p.matrix_user_id.toLowerCase()] = [...(this.direct[p.matrix_user_id.toLowerCase()] || []), roomId];
      }
    }
    const txnId = `moki-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const room = this.rooms[roomId];
    const local = {
      event_id: txnId,
      _local: true,
      sender: this.session?.user_id || this.myMxid,
      origin_server_ts: Date.now(),
      content: { msgtype: "m.text", body: text },
    };
    room.events.push(local);
    this._emit();
    try {
      const res = await this._call(
        "PUT",
        `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${encodeURIComponent(txnId)}`,
        { body: { msgtype: "m.text", body: text } }
      );
      local.event_id = res.event_id || txnId;
      local._local = false;
    } catch (err) {
      local._failed = true;
      local._error = err?.message;
      room.events = room.events.filter((e) => e !== local);
      this._emit();
      throw err;
    }
    this._emit();
  }
}

const instances = new Map();
export function getMatrixChat(userId) {
  if (!instances.has(userId)) instances.set(userId, new MatrixChat(userId));
  return instances.get(userId);
}
