"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";

/**
 * /entry redirector:
 * - kalau ada token Zitadel valid -> validasi session ke API -> /home
 * - kalau tidak -> /login
 */
export default function HomeEntry() {
  const router = useRouter();
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const loadSession = useAuthStore((s) => s.loadSession);

  useEffect(() => {
    if (!hasHydrated) return undefined;
    let alive = true;
    loadSession()
      .catch(() => true) // server terganggu: /home menampilkan tombol coba lagi
      .then((ok) => {
        if (alive) router.replace(ok ? "/home" : "/login");
      });
    return () => {
      alive = false;
    };
  }, [hasHydrated, loadSession, router]);

  return (
    <div className="min-h-screen flex items-center justify-center text-moki-mute">
      <div className="animate-pulse text-sm">MokiBox…</div>
    </div>
  );
}
