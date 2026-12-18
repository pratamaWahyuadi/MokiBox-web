/**
 * Util hashtag. Aturan mengikuti backend: huruf/angka/underscore (unicode),
 * 1-100 karakter, canonical lowercase tanpa '#'.
 */

// '#' harus di awal teks atau didahului karakter non-kata (bukan huruf/angka/_).
const HASHTAG_RE = /(^|[^\p{L}\p{N}_&])#([\p{L}\p{N}_]{1,100})/gu;

/**
 * Pecah teks jadi segmen { type: "text"|"hashtag", value, name? }.
 * `value` untuk hashtag memuat '#' sesuai ketikan; `name` = canonical lowercase.
 * @param {string|null|undefined} text
 */
export function splitHashtags(text) {
  const src = typeof text === "string" ? text : "";
  const out = [];
  let last = 0;
  for (const m of src.matchAll(HASHTAG_RE)) {
    const start = m.index + m[1].length;
    if (start > last) out.push({ type: "text", value: src.slice(last, start) });
    out.push({ type: "hashtag", value: `#${m[2]}`, name: m[2].toLowerCase() });
    last = start + 1 + m[2].length;
  }
  if (last < src.length) out.push({ type: "text", value: src.slice(last) });
  return out;
}

/** Path halaman hashtag: /tag/<nama> (tanpa '#', URL-encoded). */
export function hashtagHref(name) {
  return `/tag/${encodeURIComponent(String(name || "").replace(/^#+/, "").toLowerCase())}`;
}
