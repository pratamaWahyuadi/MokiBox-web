"use client";

import { useCallback } from "react";
import { useAuthStore } from "@/stores/useAuthStore";
import { useLoginPrompt } from "@/stores/useLoginPrompt";

/**
 * Penjaga aksi yang butuh akun: `if (!requireLogin("Masuk untuk …")) return;`
 * Tamu melihat dialog login; `returnTo` = halaman setelah login (default
 * halaman saat ini).
 * @returns {(message: string, returnTo?: string) => boolean} true kalau login.
 */
export function useRequireLogin() {
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const ask = useLoginPrompt((s) => s.ask);

  return useCallback(
    (message, returnTo) => {
      if (currentUserId) return true;
      ask({ message, returnTo });
      return false;
    },
    [currentUserId, ask]
  );
}
