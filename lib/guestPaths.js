// Halaman yang boleh dibuka tanpa login. Semua datanya memakai endpoint
// backend yang autentikasinya opsional (feed, search, hashtag, live).
const GUEST_PATHS = [/^\/home$/, /^\/discover$/, /^\/tag\/[^/]+$/, /^\/live$/, /^\/live\/(?!go$)[^/]+$/];

/** @param {string} pathname */
export function isGuestPath(pathname) {
  const path = pathname.replace(/(.)\/$/, "$1");
  return GUEST_PATHS.some((re) => re.test(path));
}
