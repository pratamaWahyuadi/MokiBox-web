// Konfigurasi OIDC Zitadel untuk MokiBox frontend.
// Nilai prod live-verified 2026-10-19: issuer https://auth.mokibox.my.id,
// SPA client 392147271476703235 (PKCE S256 public, tanpa secret).
// Override via .env.local untuk dev lain: NEXT_PUBLIC_OIDC_ISSUER, NEXT_PUBLIC_OIDC_CLIENT_ID,
// NEXT_PUBLIC_OIDC_REDIRECT_URI, NEXT_PUBLIC_API_BASE_URL, NEXT_PUBLIC_DEV_API_IP.

export const OIDC = {
  issuer: process.env.NEXT_PUBLIC_OIDC_ISSUER || "https://auth.mokibox.my.id",
  clientId: process.env.NEXT_PUBLIC_OIDC_CLIENT_ID || "392147271476703235",
  scope: "openid profile offline_access",
};

/**
 * Redirect URI wajib exact-match dengan yang terdaftar di app mokibox_spa
 * (Zitadel Console -> MokiBox -> mokibox_spa). Default: origin + /auth/callback.
 */
export function getRedirectUri() {
  if (process.env.NEXT_PUBLIC_OIDC_REDIRECT_URI) return process.env.NEXT_PUBLIC_OIDC_REDIRECT_URI;
  if (typeof window !== "undefined") return `${window.location.origin}/auth/callback`;
  return "";
}

/**
 * Base URL API backend. Browser selalu lewat proxy same-origin /api-proxy
 * (Next rewrite) supaya bebas CORS; NEXT_PUBLIC_API_BASE_URL hanya dipakai
 * server-side. Untuk prod nanti bisa langsung domain public API.
 */
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "";

/** Dev-only: IP langsung VPS saat DNS binery.my.id belum resolve dari mesin dev. */
export const DEV_API_IP = process.env.NEXT_PUBLIC_DEV_API_IP || "";
