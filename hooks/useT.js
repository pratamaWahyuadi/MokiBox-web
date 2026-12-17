"use client";

import { useCallback } from "react";
import { useLocaleStore } from "@/stores/useLocaleStore";
import { translate } from "@/lib/i18n.js";

/**
 * Hook terjemahan. Mengikuti locale aktif dan otomatis re-render saat
 * bahasa diganti. Pemakaian: const t = useT(); t("settings.title").
 */
export function useT() {
  const locale = useLocaleStore((s) => s.locale);
  return useCallback(
    (key, vars) => translate(locale, key, vars),
    [locale]
  );
}
