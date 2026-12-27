// Halaman tujuan setelah login. Disimpan per-tab (sessionStorage) karena alur
// OIDC meninggalkan situs ini lalu kembali lewat /auth/callback.

const KEY = "mokibox.returnTo";

export function saveReturnTo(path) {
  try {
    sessionStorage.setItem(KEY, path);
  } catch {
    /* storage diblokir -> setelah login jatuh ke /home */
  }
}

export function clearReturnTo() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Ambil lalu hapus tujuan. Hanya path di origin ini yang diterima. */
export function takeReturnTo(fallback = "/home") {
  let raw = null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    return fallback;
  }
  clearReturnTo();
  if (!raw || !raw.startsWith("/")) return fallback;
  try {
    const u = new URL(raw, window.location.origin);
    if (u.origin !== window.location.origin) return fallback;
    return `${u.pathname}${u.search}`;
  } catch {
    return fallback;
  }
}
