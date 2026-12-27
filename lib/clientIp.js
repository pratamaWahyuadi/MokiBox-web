/**
 * Server-only: teruskan IP asli pengunjung ke backend. Tanpa ini semua
 * request lewat web terlihat berasal dari satu IP server, sehingga tamu
 * saling menghabiskan jatah rate limit.
 *
 * nginx mokibox.my.id mengisi x-real-ip; nginx api.mokibox.my.id hanya
 * mempercayai x-moki-client-ip bila pengirimnya server web ini.
 * @param {Headers} headers — header request masuk
 */
export function clientIpHeaders(headers) {
  const ip = headers.get("x-real-ip");
  return ip ? { "x-moki-client-ip": ip } : {};
}
