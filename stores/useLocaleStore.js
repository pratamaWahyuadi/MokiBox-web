"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { normalizeLocale } from "@/lib/i18n.js";

/**
 * Locale store — "id" | "en" (default "id").
 * - Disimpan ke localStorage "mokibox.locale".
 * - skipHydration: server & render pertama selalu "id" agar tidak ada
 *   hydration mismatch; LocaleApplier memanggil rehydrate() setelah mount.
 */
export const useLocaleStore = create(
  persist(
    (set) => ({
      locale: "id",
      setLocale: (locale) => set({ locale: normalizeLocale(locale) }),
    }),
    {
      name: "mokibox.locale",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? localStorage : undefined
      ),
      partialize: (state) => ({ locale: state.locale }),
      skipHydration: true,
    }
  )
);
