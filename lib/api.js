// Adapter API untuk MokiBox — VERSI NYATA (Fase 4).
// Semua endpoint yang ada di backend (routes.go api-gateway) memakai fetch
// melalui proxy same-origin /api-proxy (Next rewrite) supaya bebas CORS.
// Endpoint yang TIDAK ada di backend (chat/DM, liked-videos) mengembalikan
// empty state jujur — tanpa data mock. Signature & return shape tetap
// 100% mengikuti kontrak API
// (snake_case, { data, pagination: { next_cursor } }) — komponen tidak berubah.

import {
  ApiError,
  notFound,
  selfFollow,
  unauthorized,
  validation,
  videoStatusConflict,
} from "./apiError.js";
import { PAGINATION } from "./constants.js";
import { loadTokens, hasValidAccessToken, refreshTokens, clearTokens } from "./zitadel.js";
import { API_BASE } from "./oidcConfig.js";

/* ------------------------------------------------------------------ *
 * HTTP CORE
 * ------------------------------------------------------------------ */

/**
 * Bangun URL absolut. Browser memakai /api-proxy (same-origin, rewrite
 * Next -> backend) supaya bebas CORS. Di environment tanpa window (SSR)
 * pakai API_BASE langsung.
 */
function buildUrl(path) {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (typeof window === "undefined") {
    return `${API_BASE}${clean}`;
  }
  return `/api-proxy${clean}`;
}

/** Single-flight refresh token. */
let refreshing = null;
async function ensureFreshToken() {
  if (hasValidAccessToken()) return loadTokens().access_token;
  if (!refreshing) {
    refreshing = refreshTokens().finally(() => {
      refreshing = null;
    });
  }
  const t = await refreshing;
  if (!t) {
    clearTokens();
    throw unauthorized();
  }
  return t.access_token;
}

/**
 * Fetch wrapper: attach Bearer, parse envelope { data, pagination } /
 * { error }, mapping ke ApiError, auto-refresh sekali saat 401.
 * @param {string} method
 * @param {string} path  path mulai /api/...
 * @param {Object} [body] JSON body
 */
export async function request(method, path, body) {
  const token = await ensureFreshToken();
  const doFetch = async (accessToken) =>
    fetch(buildUrl(path), {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

  let res = await doFetch(token);
  if (res.status === 401) {
    const t = await refreshTokens();
    if (t) {
      res = await doFetch(t.access_token);
    } else {
      clearTokens();
      throw unauthorized();
    }
  }

  if (res.status === 204) return { status: 204 };

  let payload = null;
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("json")) {
    payload = await res.json().catch(() => null);
  } else {
    const text = await res.text().catch(() => "");
    if (text) payload = text;
  }

  if (!res.ok) {
    const err = payload?.error;
    throw new ApiError(
      err?.code || "HTTP_ERROR",
      err?.message || `Request gagal (${res.status})`,
      res.status,
      err?.details
    );
  }
  return payload ?? { data: null };
}

/** Normalisasi param query pagination (limit/cursor). */
function pageQuery({ cursor, limit } = {}) {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (limit) params.set("limit", String(limit));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** Bangun query string dari objek param — skip null/undefined/string kosong. */
function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

/**
 * Ubah URL media absolut dari backend menjadi URL yang aman dipakai browser.
 * - Host API (playlist VOD, dst) -> path same-origin /api-proxy (bebas CORS,
 *   path & query utuh — ?token= & ?variant= wajib dipertahankan).
 * - Host media live (NEXT_PUBLIC_LIVE_MEDIA_HOST, default live.mokibox.my.id)
 *   SENGAJA dilewatkan apa adanya (URL absolut): CORS di host media terbuka
 *   (`access-control-allow-origin: *`), jadi browser fetch HLS/WHEP langsung —
 *   traffic video penonton tidak lewat server aplikasi. Memetakan host ini ke
 *   /api-proxy justru salah sasaran (proxy menunjuk ke API, bukan media) dan
 *   itulah sebabnya penonton tidak bisa memutar live sebelum fix ini.
 * URL relatif lolos apa adanya.
 * @param {string|null} url
 * @returns {string|null}
 */
export function sameOriginMediaUrl(url) {
  if (!url || typeof url !== "string") return null;
  try {
    const u = new URL(url);
    const liveHost =
      process.env.NEXT_PUBLIC_LIVE_MEDIA_HOST || "live.mokibox.my.id";
    if (u.host === liveHost) return url;
    return `/api-proxy${u.pathname}${u.search}`;
  } catch {
    return url;
  }
}

/* ------------------------------------------------------------------ *
 * AUTH & USER
 * ------------------------------------------------------------------ */

/** GET /api/users/me */
export async function getMe() {
  return request("GET", "/api/users/me");
}

/** PUT /api/users/me */
export async function updateMe({ display_name, bio, avatar_url, is_private } = {}) {
  return request("PUT", "/api/users/me", {
    ...(display_name !== undefined ? { display_name } : {}),
    ...(bio !== undefined ? { bio } : {}),
    ...(avatar_url !== undefined ? { avatar_url } : {}),
    ...(is_private !== undefined ? { is_private } : {}),
  });
}

/** PUT /api/users/me/username — cooldown 7 hari; 409 kalau USERNAME_TAKEN. */
export async function updateUsername(username) {
  return request("PUT", "/api/users/me/username", { username });
}

/** DELETE /api/users/me */
export async function deleteMe() {
  return request("DELETE", "/api/users/me");
}

/** GET /api/users/:id (id atau username) */
export async function getUserByIdOrUsername(idOrUsername) {
  return request("GET", `/api/users/${encodeURIComponent(idOrUsername)}`);
}

/** GET /api/users/:id/videos */
export async function getUserVideos(id, opts = {}) {
  return request("GET", `/api/users/${encodeURIComponent(id)}/videos${pageQuery(opts)}`);
}

/** GET /api/users/:id/followers */
export async function getFollowers(id, opts = {}) {
  return request("GET", `/api/users/${encodeURIComponent(id)}/followers${pageQuery(opts)}`);
}

/** GET /api/users/:id/following */
export async function getFollowing(id, opts = {}) {
  return request("GET", `/api/users/${encodeURIComponent(id)}/following${pageQuery(opts)}`);
}

/* ------------------------------------------------------------------ *
 * FOLLOW
 * ------------------------------------------------------------------ */

/** POST /api/users/:id/follow */
export async function followUser(id) {
  try {
    return await request("POST", `/api/users/${encodeURIComponent(id)}/follow`);
  } catch (err) {
    if (err instanceof ApiError && err.code === "SELF_FOLLOW_NOT_ALLOWED") throw selfFollow();
    throw err;
  }
}

/** DELETE /api/users/:id/follow */
export async function unfollowUser(id) {
  return request("DELETE", `/api/users/${encodeURIComponent(id)}/follow`);
}

/* ------------------------------------------------------------------ *
 * FEED
 * ------------------------------------------------------------------ */

/** GET /api/feed/home */
export async function getHomeFeed(opts = {}) {
  return request("GET", `/api/feed/home${pageQuery(opts)}`);
}

/* ------------------------------------------------------------------ *
 * VIDEO
 * ------------------------------------------------------------------ */

/** GET /api/videos/:id */
export async function getVideoById(id) {
  return request("GET", `/api/videos/${encodeURIComponent(id)}`);
}

/** GET /api/videos/:id/status */
export async function getVideoStatus(id) {
  return request("GET", `/api/videos/${encodeURIComponent(id)}/status`);
}

/**
 * Playlist auth two-tier: URL diambil dari video detail (hls_playlist_url)
 * yang sudah menyematkan ?token= media-token. Adapter lama mengembalikan
 * { data: { url } } — dipertahankan untuk kompatibilitas komponen.
 */
export async function getVideoPlaylist(id) {
  const v = await getVideoById(id);
  return { data: { url: v?.data?.hls_playlist_url || null } };
}

/** DELETE /api/videos/:id */
export async function deleteVideo(id) {
  return request("DELETE", `/api/videos/${encodeURIComponent(id)}`);
}

/* ------------------------------------------------------------------ *
 * UPLOAD (3 langkah real flow per kontrak)
 * ------------------------------------------------------------------ */

/** POST /api/videos/upload-intent */
export async function uploadIntent({ title, description } = {}) {
  return request("POST", "/api/videos/upload-intent", {
    ...(title !== undefined ? { title } : {}),
    ...(description !== undefined ? { description } : {}),
  });
}

/** POST /api/videos/confirm */
export async function confirmUpload({ video_id, r2_key } = {}) {
  if (!video_id || !r2_key) {
    throw validation([{ field: "video_id", message: "required" }]);
  }
  try {
    return await request("POST", "/api/videos/confirm", { video_id, r2_key });
  } catch (err) {
    if (err.code === "VIDEO_STATUS_CONFLICT") throw videoStatusConflict();
    throw err;
  }
}

/**
 * PUT presigned URL R2 — upload file langsung dari browser.
 * JANGAN kirim header Authorization (SigV4 mismatch — lesson PR #51 backend).
 * @param {string} uploadUrl
 * @param {Blob|File} file
 * @returns {Promise<{ok:boolean,status:number}>}
 */
export async function putPresigned(uploadUrl, file) {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: file,
  });
  return { ok: res.ok, status: res.status };
}

/**
 * PUT presigned URL dengan header eksplisit dari upload-intent (SigV4 butuh
 * Content-Type persis). Untuk intent yang membawa upload_headers.
 * @param {string} uploadUrl
 * @param {Blob|File} file
 * @param {Object} [headers] upload_headers dari intent (mis. Content-Type)
 * @returns {Promise<{ok:boolean,status:number}>}
 */
export async function putPresignedWithHeaders(uploadUrl, file, headers) {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream", ...(headers || {}) },
    body: file,
  });
  return { ok: res.ok, status: res.status };
}

/* ------------------------------------------------------------------ *
 * AVATAR (presigned R2)
 * ------------------------------------------------------------------ */

/** POST /api/users/me/avatar/upload-intent — image/jpeg|png|webp, ≤5 MiB. */
export async function avatarUploadIntent(contentType) {
  return request("POST", "/api/users/me/avatar/upload-intent", {
    content_type: contentType,
  });
}

/** POST /api/users/me/avatar/confirm — aktifkan avatar setelah PUT. */
export async function avatarConfirm(avatarKey) {
  return request("POST", "/api/users/me/avatar/confirm", { avatar_key: avatarKey });
}

/**
 * Alur lengkap avatar: upload-intent → PUT presigned (pakai upload_headers
 * dari intent) → confirm. data berisi hasil confirm { avatar_url }.
 * @param {string} contentType
 * @param {Blob|File} file
 * @returns {Promise<{ok:boolean,status:number,data:Object|null}>}
 */
export async function avatarUpload(contentType, file) {
  const intent = await avatarUploadIntent(contentType);
  const d = intent?.data ?? intent ?? {};
  const put = await putPresignedWithHeaders(d.upload_url, file, d.upload_headers);
  if (!put.ok) return { ok: false, status: put.status, data: null };
  const confirm = await avatarConfirm(d.avatar_key);
  return { ok: true, status: put.status, data: confirm };
}

/* ------------------------------------------------------------------ *
 * LIKE / VIEW
 * ------------------------------------------------------------------ */

/** POST /api/videos/:id/like */
export async function likeVideo(id) {
  return request("POST", `/api/videos/${encodeURIComponent(id)}/like`);
}

/** DELETE /api/videos/:id/like */
export async function unlikeVideo(id) {
  return request("DELETE", `/api/videos/${encodeURIComponent(id)}/like`);
}

/** POST /api/videos/:id/view */
export async function trackView(videoId) {
  return request("POST", `/api/videos/${encodeURIComponent(videoId)}/view`);
}

/* ------------------------------------------------------------------ *
 * COMMENT
 * ------------------------------------------------------------------ */

/** GET /api/videos/:id/comments */
export async function getComments(videoId, opts = {}) {
  return request("GET", `/api/videos/${encodeURIComponent(videoId)}/comments${pageQuery(opts)}`);
}

/** POST /api/videos/:id/comments */
export async function createComment(videoId, content) {
  if (typeof content !== "string" || content.length < 1 || content.length > 1000) {
    throw validation([{ field: "content", message: "must be between 1 and 1000 characters" }]);
  }
  return request("POST", `/api/videos/${encodeURIComponent(videoId)}/comments`, { content });
}

/** POST /api/comments/:id/reply */
export async function replyComment(commentId, content) {
  if (typeof content !== "string" || content.length < 1 || content.length > 1000) {
    throw validation([{ field: "content", message: "must be between 1 and 1000 characters" }]);
  }
  return request("POST", `/api/comments/${encodeURIComponent(commentId)}/reply`, { content });
}

/** DELETE /api/comments/:id */
export async function deleteComment(commentId) {
  return request("DELETE", `/api/comments/${encodeURIComponent(commentId)}`);
}

/* ------------------------------------------------------------------ *
 * NOTIFICATIONS
 * ------------------------------------------------------------------ */

/** GET /api/notifications */
export async function getNotifications(opts = {}) {
  return request("GET", `/api/notifications${pageQuery(opts)}`);
}

/** PUT /api/notifications/read-all */
export async function markAllNotificationsRead() {
  return request("PUT", "/api/notifications/read-all");
}

/* ------------------------------------------------------------------ *
 * SEARCH — GET /api/search?q=&type=
 * ------------------------------------------------------------------ */

async function search(q, type, opts = {}) {
  const params = new URLSearchParams();
  params.set("q", q);
  params.set("type", type);
  if (opts.limit) params.set("limit", String(opts.limit));
  if (opts.cursor) params.set("cursor", opts.cursor);
  return request("GET", `/api/search?${params.toString()}`);
}

export async function searchUsers(q) {
  const res = await search(q, "users", { limit: PAGINATION.MAX_LIMIT });
  // Backend GET /api/search membalas { data: { users: [...], videos: [...] } }.
  // Normalisasi ke array supaya komponen tidak perlu tahu bentuk mentahnya.
  const d = res?.data;
  const list = Array.isArray(d) ? d : Array.isArray(d?.users) ? d.users : [];
  return { data: list };
}

export async function searchVideos(q) {
  const res = await search(q, "videos", { limit: PAGINATION.MAX_LIMIT });
  const d = res?.data;
  const list = Array.isArray(d) ? d : Array.isArray(d?.videos) ? d.videos : [];
  return { data: list, pagination: res?.pagination };
}

/* ------------------------------------------------------------------ *
 * MARKETPLACE
 * ------------------------------------------------------------------ */

/** GET /api/marketplace/categories */
export async function marketplaceCategories() {
  return request("GET", "/api/marketplace/categories");
}

/** POST /api/marketplace/listings — buat iklan (category, title, price_idr, dst). */
export async function createMarketplaceListing(payload) {
  return request("POST", "/api/marketplace/listings", payload);
}

/** GET /api/marketplace/listings — filter q/category/city/harga/lokasi/radius. */
export async function listMarketplaceListings(filters = {}) {
  return request("GET", `/api/marketplace/listings${buildQuery(filters)}`);
}

/** GET /api/marketplace/listings/:id */
export async function getMarketplaceListing(id) {
  return request("GET", `/api/marketplace/listings/${encodeURIComponent(id)}`);
}

/** PUT /api/marketplace/listings/:id — body sama dengan create. */
export async function updateMarketplaceListing(id, payload) {
  return request("PUT", `/api/marketplace/listings/${encodeURIComponent(id)}`, payload);
}

/** PATCH /api/marketplace/listings/:id/status — active|sold|archived. */
export async function updateMarketplaceListingStatus(id, status) {
  return request("PATCH", `/api/marketplace/listings/${encodeURIComponent(id)}/status`, {
    status,
  });
}

/** DELETE /api/marketplace/listings/:id — 204. */
export async function deleteMarketplaceListing(id) {
  return request("DELETE", `/api/marketplace/listings/${encodeURIComponent(id)}`);
}

/** GET /api/marketplace/me/listings — filter status opsional. */
export async function getMyMarketplaceListings(opts = {}) {
  return request("GET", `/api/marketplace/me/listings${buildQuery(opts)}`);
}

/** GET /api/marketplace/users/:seller_user_id/listings */
export async function getUserMarketplaceListings(sellerUserId, opts = {}) {
  return request(
    "GET",
    `/api/marketplace/users/${encodeURIComponent(sellerUserId)}/listings${buildQuery(opts)}`
  );
}

/** POST /api/marketplace/listings/:id/images/upload-intent — ≤10 MiB JPEG/PNG/WebP. */
export async function marketplaceImageUploadIntent(listingId, contentType, sizeBytes) {
  return request(
    "POST",
    `/api/marketplace/listings/${encodeURIComponent(listingId)}/images/upload-intent`,
    { content_type: contentType, size_bytes: sizeBytes }
  );
}

/** POST /api/marketplace/listings/:id/images/:image_id/confirm */
export async function marketplaceImageConfirm(listingId, imageId) {
  return request(
    "POST",
    `/api/marketplace/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(
      imageId
    )}/confirm`
  );
}

/** DELETE /api/marketplace/listings/:id/images/:image_id — 204. */
export async function deleteMarketplaceImage(listingId, imageId) {
  return request(
    "DELETE",
    `/api/marketplace/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(
      imageId
    )}`
  );
}

/** POST /api/marketplace/listings/:id/images/:image_id/cover — jadikan cover. */
export async function setMarketplaceImageCover(listingId, imageId) {
  return request(
    "POST",
    `/api/marketplace/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(
      imageId
    )}/cover`
  );
}

/** POST /api/marketplace/listings/:id/favorite */
export async function favoriteMarketplaceListing(id) {
  return request("POST", `/api/marketplace/listings/${encodeURIComponent(id)}/favorite`);
}

/** DELETE /api/marketplace/listings/:id/favorite — 204. */
export async function unfavoriteMarketplaceListing(id) {
  return request("DELETE", `/api/marketplace/listings/${encodeURIComponent(id)}/favorite`);
}

/** GET /api/marketplace/me/favorites */
export async function getMyMarketplaceFavorites(opts = {}) {
  return request("GET", `/api/marketplace/me/favorites${buildQuery(opts)}`);
}

/** POST /api/marketplace/listings/:id/report — scam|prohibited|misleading|other. */
export async function reportMarketplaceListing(id, reason, details) {
  return request("POST", `/api/marketplace/listings/${encodeURIComponent(id)}/report`, {
    reason,
    ...(details !== undefined ? { details } : {}),
  });
}

/** POST /api/marketplace/listings/:id/contact — minta kontak penjual. */
export async function requestMarketplaceContact(id) {
  return request("POST", `/api/marketplace/listings/${encodeURIComponent(id)}/contact`);
}

/** DELETE /api/marketplace/listings/:id/contact — cabut kontak (opsional per buyer). */
export async function revokeMarketplaceContact(id, buyerId) {
  return request(
    "DELETE",
    `/api/marketplace/listings/${encodeURIComponent(id)}/contact${buildQuery({
      buyer_id: buyerId,
    })}`
  );
}

/** GET /api/marketplace/moderation/reports — khusus moderator. */
export async function listMarketplaceReports(opts = {}) {
  return request("GET", `/api/marketplace/moderation/reports${buildQuery(opts)}`);
}

/** POST /api/marketplace/moderation/reports/:id/review — dismissed|resolved. */
export async function reviewMarketplaceReport(id, resolution, note) {
  return request(
    "POST",
    `/api/marketplace/moderation/reports/${encodeURIComponent(id)}/review`,
    {
      resolution,
      ...(note !== undefined ? { note } : {}),
    }
  );
}

/* ------------------------------------------------------------------ *
 * DM (E2EE RELAY) — relay pesan terenkripsi ujung-ke-ujung (legacy).
 * Bukan sistem chat Tuwunel; lihat bagian FITUR BELUM TERSEDIA di bawah.
 * ------------------------------------------------------------------ */

/** POST /api/dm/device — daftarkan device + identity key. */
export async function registerDmDevice(payload) {
  return request("POST", "/api/dm/device", payload);
}

/** POST /api/dm/device/one-time-keys */
export async function uploadDmOneTimeKeys(payload) {
  return request("POST", "/api/dm/device/one-time-keys", payload);
}

/** GET /api/dm/users/:id/key-bundle — device_id wajib. */
export async function getDmKeyBundle(userId, deviceId, includeOneTimeKey) {
  return request(
    "GET",
    `/api/dm/users/${encodeURIComponent(userId)}/key-bundle${buildQuery({
      device_id: deviceId,
      include_one_time_key: includeOneTimeKey,
    })}`
  );
}

/** POST /api/dm/messages — kirim ciphertext Olm. */
export async function sendDmMessage(payload) {
  return request("POST", "/api/dm/messages", payload);
}

/**
 * GET /api/dm/inbox — device_id & after wajib (0 = mulai). Backend membalas
 * { data: { messages, next_after, has_more } }; pemanggil membuka `data`.
 */
export async function getDmInbox(deviceId, after, limit) {
  return request(
    "GET",
    `/api/dm/inbox${buildQuery({ device_id: deviceId, after, limit })}`
  );
}

/** POST /api/dm/inbox/:message_id/ack — 204. */
export async function ackDmMessage(messageId, deviceId) {
  return request(
    "POST",
    `/api/dm/inbox/${encodeURIComponent(messageId)}/ack`,
    { device_id: deviceId }
  );
}

/** POST /api/dm/blocks/:id */
export async function blockDmUser(id) {
  return request("POST", `/api/dm/blocks/${encodeURIComponent(id)}`);
}

/** DELETE /api/dm/blocks/:id */
export async function unblockDmUser(id) {
  return request("DELETE", `/api/dm/blocks/${encodeURIComponent(id)}`);
}

/* ------------------------------------------------------------------ *
 * LIVE (MediaMTX)
 * ------------------------------------------------------------------ */

/** POST /api/live/streams — buat stream; dapat rtmp_url + publish token. */
export async function createLiveStream(title) {
  return request("POST", "/api/live/streams", {
    ...(title !== undefined ? { title } : {}),
  });
}

/** GET /api/live/streams — publik; balasan { streams } tanpa bungkus {data}. */
export async function listLiveStreams(opts = {}) {
  return request(
    "GET",
    `/api/live/streams${buildQuery({ limit: opts.limit, include_ended: opts.include_ended })}`
  );
}

/** GET /api/live/streams/:id */
export async function getLiveStream(id) {
  return request("GET", `/api/live/streams/${encodeURIComponent(id)}`);
}

/** POST /api/live/streams/:id/stop — akhiri stream. */
export async function stopLiveStream(id) {
  return request("POST", `/api/live/streams/${encodeURIComponent(id)}/stop`);
}

/* ------------------------------------------------------------------ *
 * FITUR DENGAN KETERBATASAN KONTRAK BACKEND
 * ------------------------------------------------------------------ */

/**
 * Liked videos milik user — kosong sampai backend punya endpoint.
 * @param {string} _id
 * @param {Object} [_opts]
 */
export async function getUserLikedVideos(_id, _opts = {}) {
  return { data: [], pagination: { next_cursor: null } };
}

// Riwayat dan daftar percakapan berasal dari localStorage via lib/dm/store.js;
// relay resmi hanya mendukung device registration, key bundle, send dan inbox.

/* ------------------------------------------------------------------ *
 * HASHTAG
 * ------------------------------------------------------------------ */

/** GET /api/hashtags/:name -> { data: { name, videos_count } } (404 bila tidak ada). */
export async function getHashtag(name) {
  return request("GET", `/api/hashtags/${encodeURIComponent(name)}`);
}

/** GET /api/hashtags/:name/videos (cursor pagination). */
export async function getHashtagVideos(name, opts = {}) {
  return request("GET", `/api/hashtags/${encodeURIComponent(name)}/videos${pageQuery(opts)}`);
}

/** GET /api/hashtags/search?q= (autocomplete prefix). */
export async function searchHashtags(q, opts = {}) {
  const params = new URLSearchParams({ q: String(q ?? "") });
  if (opts.limit) params.set("limit", String(opts.limit));
  return request("GET", `/api/hashtags/search?${params.toString()}`);
}

/** GET /api/hashtags/trending */
export async function getTrendingHashtags(opts = {}) {
  return request("GET", `/api/hashtags/trending${pageQuery({ limit: opts.limit })}`);
}

/* ------------------------------------------------------------------ *
 * Default export: group semua API untuk akses `api.foo()`.
 * ------------------------------------------------------------------ */

const api = {
  getMe,
  updateMe,
  updateUsername,
  deleteMe,
  getUserByIdOrUsername,
  getUserVideos,
  getUserLikedVideos,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
  getHomeFeed,
  getVideoById,
  getVideoStatus,
  getVideoPlaylist,
  deleteVideo,
  uploadIntent,
  confirmUpload,
  putPresigned,
  putPresignedWithHeaders,
  avatarUploadIntent,
  avatarConfirm,
  avatarUpload,
  likeVideo,
  unlikeVideo,
  getComments,
  createComment,
  replyComment,
  deleteComment,
  trackView,
  getNotifications,
  markAllNotificationsRead,
  searchUsers,
  searchVideos,
  marketplaceCategories,
  createMarketplaceListing,
  listMarketplaceListings,
  getMarketplaceListing,
  updateMarketplaceListing,
  updateMarketplaceListingStatus,
  deleteMarketplaceListing,
  getMyMarketplaceListings,
  getUserMarketplaceListings,
  marketplaceImageUploadIntent,
  marketplaceImageConfirm,
  deleteMarketplaceImage,
  setMarketplaceImageCover,
  favoriteMarketplaceListing,
  unfavoriteMarketplaceListing,
  getMyMarketplaceFavorites,
  reportMarketplaceListing,
  requestMarketplaceContact,
  revokeMarketplaceContact,
  listMarketplaceReports,
  reviewMarketplaceReport,
  registerDmDevice,
  uploadDmOneTimeKeys,
  getDmKeyBundle,
  sendDmMessage,
  getDmInbox,
  ackDmMessage,
  blockDmUser,
  unblockDmUser,
  createLiveStream,
  listLiveStreams,
  getLiveStream,
  stopLiveStream,
  getHashtag,
  getHashtagVideos,
  searchHashtags,
  getTrendingHashtags,
};

export default api;
