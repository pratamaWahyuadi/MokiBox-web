// Server-only: ambil detail video publik secara anonim untuk halaman /v/<id>.

const API_HOST = process.env.API_BACKEND_HOST || "api.mokibox.my.id";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isVideoId(id) {
  return UUID_RE.test(String(id || ""));
}

export function publicApiUrl(path) {
  return `https://${API_HOST}${path}`;
}

/**
 * Backend membalas 404 yang sama untuk video privat, terhapus, belum siap,
 * dan tidak ada. Gangguan lain (429/5xx/jaringan) dibedakan supaya link yang
 * valid tidak tampil sebagai "tidak ditemukan".
 * @param {string} id
 * @param {Object} [headers] header tambahan (IP pengunjung)
 * @returns {Promise<{status: "ok"|"missing"|"unavailable", video: Object|null}>}
 */
export async function fetchPublicVideo(id, headers = {}) {
  if (!isVideoId(id)) return { status: "missing", video: null };
  try {
    // no-store: respons memuat token media & URL presigned yang kedaluwarsa.
    const res = await fetch(publicApiUrl(`/api/videos/${id}`), {
      cache: "no-store",
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return { status: "missing", video: null };
    if (!res.ok) return { status: "unavailable", video: null };
    const body = await res.json();
    const video = body?.data ?? body;
    if (!video?.id) return { status: "unavailable", video: null };
    return { status: "ok", video };
  } catch {
    return { status: "unavailable", video: null };
  }
}
