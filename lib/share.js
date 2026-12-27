import { videoHref } from "./paths.js";

/**
 * URL share kanonik sebuah video: https://<web>/v/<id> — halaman publik
 * dengan preview Open Graph, bisa ditonton tanpa login.
 *
 * `video.share_url` dari backend hanya dipakai sebagai penanda "boleh
 * dibagikan" (null untuk akun privat / belum READY). Host-nya sengaja tidak
 * dipakai, supaya link dari web selalu mengarah ke web ini.
 * @param {Object} video — VideoObject
 * @returns {string}
 */
export function videoShareUrl(video) {
  if (typeof window === "undefined" || !video?.id) return "";
  const path = video.share_url ? `/v/${video.id}` : videoHref(video.user, video.id);
  return `${window.location.origin}${path}`;
}

/**
 * Buka share sheet bawaan perangkat, atau salin link kalau tidak ada.
 * @returns {Promise<"shared"|"cancelled"|"copied"|"failed">}
 */
export async function shareLink({ title, url }) {
  if (typeof navigator === "undefined" || !url) return "failed";
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch (err) {
      if (err?.name === "AbortError") return "cancelled";
      // share sheet gagal -> coba salin link
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}

/** Teks toast untuk hasil shareLink; null = tidak perlu toast. */
export function shareToastText(result) {
  if (result === "copied") return "Link disalin";
  if (result === "failed") return "Gagal menyalin link";
  return null;
}
