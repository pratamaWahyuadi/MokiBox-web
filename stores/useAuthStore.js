"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  loadTokens,
  clearTokens,
  hasValidAccessToken,
  refreshTokens,
  endSessionUrl,
} from "@/lib/zitadel.js";
import { getMe } from "@/lib/api.js";
import { clearReturnTo } from "@/lib/returnTo.js";

/**
 * Auth store — Zitadel OIDC (PKCE S256) via lib/zitadel.js.
 * - `currentUserId` dipertahankan sebagai interface untuk komponen lama
 *   (null artinya belum login -> redirect /login), isinya user ID asli
 *   dari GET /api/users/me setelah token didapat.
 * - `me` = profil user yang login (UserProfile per kontrak).
 * - `hasHydrated` menandai persist rehydrate selesai (hindari race redirect).
 * - Token sendiri disimpan lib/zitadel.js (localStorage mokibox.token),
 *   store hanya menyalin user info.
 */
export const useAuthStore = create(
  persist(
    (set) => ({
      currentUserId: null,
      me: null,
      hasHydrated: false,
      authError: null,

      setHasHydrated: (v) => set({ hasHydrated: Boolean(v) }),

      /**
       * Dipanggil setelah token tersimpan (callback OIDC atau rehydrate).
       * Fetch profil via API nyata; kalau gagal 401 -> auto-refresh sekali.
       * @returns {Promise<boolean>} true kalau session valid.
       */
      loadSession: async () => {
        if (!loadTokens()?.access_token) {
          set({ currentUserId: null, me: null });
          return false;
        }
        if (!hasValidAccessToken()) {
          const refreshed = await refreshTokens();
          if (!refreshed) {
            clearTokens();
            set({ currentUserId: null, me: null });
            return false;
          }
        }
        try {
          const res = await getMe();
          const me = res?.data || null;
          set({ currentUserId: me?.id || null, me, authError: null });
          return Boolean(me?.id);
        } catch (err) {
          if (err?.status === 401) {
            const refreshed = await refreshTokens();
            if (refreshed) {
              try {
                const res = await getMe();
                const me = res?.data || null;
                set({ currentUserId: me?.id || null, me, authError: null });
                return Boolean(me?.id);
              } catch {
                /* fallthrough ke clear */
              }
            }
          }
          clearTokens();
          set({ currentUserId: null, me: null, authError: err?.message || "Session invalid" });
          return false;
        }
      },

      /**
       * Logout: akhiri session Zitadel (end-session) lalu bersihkan state.
       * PENTING: URL end-session dibangun SEBELUM clearTokens() — id_token_hint
       * dibaca dari storage di endSessionUrl(); kalau token sudah dihapus dulu,
       * hint hilang dan Zitadel bisa menampilkan layar konfirmasi logout.
       */
      logout: () => {
        if (typeof window === "undefined") return;
        let url = "/login";
        try {
          url = endSessionUrl();
        } catch {
          // fallback ke /login kalau URL end-session gagal dibangun
        }
        clearTokens();
        clearReturnTo();
        try {
          sessionStorage.removeItem("mokibox.pkce");
        } catch {
          // ignore — storage bisa diblokir browser
        }
        set({ currentUserId: null, me: null, authError: null });
        window.location.assign(url);
      },
    }),
    {
      name: "mokibox.auth",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? localStorage : undefined
      ),
      partialize: (s) => ({ currentUserId: s.currentUserId, me: s.me }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated?.(true);
      },
    }
  )
);
