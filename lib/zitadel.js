// Klien OIDC Zitadel untuk MokiBox frontend (SPA PKCE S256, public client).
// Mengikuti pola yang sudah live-verified backend di deploy/demo/index.html
// dan scripts/integration_test.sh step 1b: authorize -> code -> token tanpa secret.

import { OIDC, getRedirectUri } from "./oidcConfig.js";

const PKCE_KEY = "mokibox.pkce";
const TOKEN_KEY = "mokibox.token";

/**
 * @typedef {Object} TokenSet
 * @property {string} access_token
 * @property {string} [refresh_token]
 * @property {number} expires_at  // epoch ms
 * @property {string} [id_token]
 */

/** base64url tanpa padding */
function b64url(bytes) {
  let s = btoa(String.fromCharCode(...new Uint8Array(bytes)));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Random code_verifier 64 char (43-128 per RFC 7636) */
async function makeVerifier() {
  const buf = crypto.getRandomValues(new Uint8Array(48));
  return b64url(buf).slice(0, 64);
}

/** S256 code_challenge */
async function makeChallenge(verifier) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return b64url(h);
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Simpan token set. */
export function saveTokens(tokens) {
  try {
    localStorage.setItem(
      TOKEN_KEY,
      JSON.stringify({
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token || null,
        id_token: tokens.id_token || null,
        expires_at: Date.now() + (Number(tokens.expires_in) || 3600) * 1000 - 30_000,
      })
    );
  } catch {
    /* ignore */
  }
}

/** @returns {TokenSet|null} */
export function loadTokens() {
  if (typeof window === "undefined") return null;
  return readJson(TOKEN_KEY);
}

export function clearTokens() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/** True kalau access token masih hidup >30s. */
export function hasValidAccessToken() {
  const t = loadTokens();
  return Boolean(t?.access_token && t.expires_at > Date.now() + 30_000);
}

/**
 * Redirect browser ke authorize endpoint Zitadel (PKCE S256).
 * Wajib dipanggil dari event handler user (bukan saat render).
 */
export async function loginRedirect() {
  const verifier = await makeVerifier();
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const challenge = await makeChallenge(verifier);
  try {
    sessionStorage.setItem(PKCE_KEY, JSON.stringify({ v: verifier, state }));
  } catch {
    /* ignore */
  }
  const params = new URLSearchParams({
    client_id: OIDC.clientId,
    response_type: "code",
    scope: OIDC.scope,
    redirect_uri: getRedirectUri(),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  window.location.assign(`${OIDC.issuer}/oauth/v2/authorize?${params.toString()}`);
}

/**
 * Tukar authorization code -> token. Dipanggil di /auth/callback.
 * @returns {Promise<TokenSet>}
 */
export async function exchangeCode(code) {
  let verifier = "";
  let state = "";
  try {
    const st = JSON.parse(sessionStorage.getItem(PKCE_KEY) || "null");
    verifier = st?.v || "";
    state = st?.state || "";
  } catch {
    /* ignore */
  }
  if (!verifier) throw new Error("PKCE verifier hilang — ulangi login dari awal");
  sessionStorage.removeItem(PKCE_KEY);

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: OIDC.clientId,
    redirect_uri: getRedirectUri(),
    code_verifier: verifier,
  });
  const r = await fetch(`${OIDC.issuer}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `token exchange gagal (${r.status})`);
  }
  saveTokens(data);
  return loadTokens();
}

/** Verifikasi state callback melawan state yang dikirim (best-effort). */
export function verifyState(incoming) {
  try {
    const st = JSON.parse(sessionStorage.getItem(PKCE_KEY) || "null");
    return !st?.state || !incoming || st.state === incoming;
  } catch {
    return true;
  }
}

/**
 * Refresh access token pakai refresh_token (offline_access).
 * @returns {Promise<TokenSet|null>} null kalau tidak bisa refresh.
 */
export async function refreshTokens() {
  const t = loadTokens();
  if (!t?.refresh_token) return null;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: t.refresh_token,
    client_id: OIDC.clientId,
  });
  const r = await fetch(`${OIDC.issuer}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.access_token) return null;
  saveTokens({ ...data, refresh_token: data.refresh_token || t.refresh_token });
  return loadTokens();
}

/** URL end-session Zitadel (logout OIDC). */
export function endSessionUrl() {
  const t = loadTokens();
  const params = new URLSearchParams({
    client_id: OIDC.clientId,
    post_logout_redirect_uri: `${window.location.origin}/login`,
  });
  if (t?.id_token) params.set("id_token_hint", t.id_token);
  return `${OIDC.issuer}/oidc/v1/end_session?${params.toString()}`;
}
