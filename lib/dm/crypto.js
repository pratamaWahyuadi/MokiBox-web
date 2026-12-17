// lib/dm/crypto.js
// Utilitas Olm + Base64 untuk DM E2EE relay (/api/dm/*).
//
// Catatan keamanan:
// - Private key Olm HANYA hidup di localStorage perangkat ini (di-pickle).
// - Server relay hanya menerima public key + ciphertext opaque.
// - Semua pesan ditandatangani/dienkripsi oleh Olm; envelope kecil di luar
//   ciphertext hanya membawa identity curve25519 pengirim agar penerima bisa
//   membuat inbound session tanpa perlu fetch key-bundle lagi.

let olmPromise = null;

/** Muat & inisialisasi WASM Olm sekali per sesi browser. */
export function loadOlm() {
  if (olmPromise) return olmPromise;
  olmPromise = import("@matrix-org/olm")
    .then(async (mod) => {
      const Olm = mod?.default || mod;
      await Olm.init({ locateFile: () => "/olm.wasm" });
      return Olm;
    })
    .catch((err) => {
      olmPromise = null;
      throw err;
    });
  return olmPromise;
}

/** UUID v4 (fallback untuk browser lama). */
export function randomId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Kunci pickle Olm acak (string 32 byte base64). */
export function randomPickleKey() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Base64 standar -> normalisasi padding (atob butuh panjang kelipatan 4). */
export function normalizeBase64(value) {
  const s = String(value || "").replace(/\s+/g, "");
  const rem = s.length % 4;
  return rem ? s + "=".repeat(4 - rem) : s;
}

/** String UTF-8 -> Base64. */
export function toBase64Utf8(value) {
  const bytes = new TextEncoder().encode(String(value ?? ""));
  let bin = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin);
}

/** Base64 (padding opsional) -> string UTF-8. */
export function fromBase64Utf8(value) {
  const bin = atob(normalizeBase64(value));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
