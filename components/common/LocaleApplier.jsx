"use client";

import { useEffect } from "react";
import { useLocaleStore } from "@/stores/useLocaleStore";

/**
 * Rehydrate locale dari localStorage setelah mount (skipHydration) dan
 * sinkronkan atribut lang pada <html>. Return null — efek samping murni.
 */
export default function LocaleApplier() {
  const locale = useLocaleStore((s) => s.locale);

  useEffect(() => {
    useLocaleStore.persist?.rehydrate?.();
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = locale === "en" ? "en" : "id";
  }, [locale]);

  return null;
}
