/**
 * Helper URL untuk route profile & video.
 * Path profile pakai prefix "@" — pengenal yang diterima backend
 * `GET /api/users/:id` adalah UUID, jadi `id` diputuskan dulu kalau
 * ada; username hanya fallback kalau data tidak punya id.
 */

/**
 * ID/username untuk path profil: pakai `id` lebih dulu, username
 * fallback. String yang dimasukkan juga tetap diputus "@".
 * @param {Object|string} user — user object (id/username), atau
 *   string username/id langsung tanpa "@".
 * @returns {string}
 */
function idOrUsername(user) {
  if (user == null) return "";
  if (typeof user === "string") return user.replace(/^@+/, "");
  return String(user.id || user.username || "").replace(/^@+/, "");
}

/** @param {Object|string} user @returns {string} */
export function profileHref(user) {
  return `/@${idOrUsername(user)}`;
}

/** @param {Object|string} user @param {string} videoId @returns {string} */
export function videoHref(user, videoId) {
  return `${profileHref(user)}/video/${videoId}`;
}

/** Strip prefix "@" dari route param handle. @param {string} handle */
export function parseHandle(handle) {
  let s = String(handle || "");
  // Next App Router bisa mengirim param path masih ter-encode (mis. "%40user"
  // untuk "@user"). Decode dulu sebelum strip "@" — kalau tidak, "@"
  // ter-encode dua kali saat dibungkus encodeURIComponent dan backend
  // tidak mengenali user-nya (400 -> "User tidak ditemukan").
  try {
    if (s.includes("%")) s = decodeURIComponent(s);
  } catch {
    // malformed sequence — pakai apa adanya
  }
  return s.replace(/^@+/, "");
}
