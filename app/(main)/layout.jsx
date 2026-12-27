"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import { SESSION_ENDED_EVENT } from "@/lib/api.js";
import { isGuestPath } from "@/lib/guestPaths.js";
import { saveReturnTo } from "@/lib/returnTo.js";
import LoginPrompt from "@/components/auth/LoginPrompt.jsx";
import Sidebar from "@/components/nav/Sidebar.jsx";
import BottomNav from "@/components/nav/BottomNav.jsx";
import ErrorState from "@/components/common/ErrorState.jsx";
import ThemePicker from "@/components/common/ThemePicker.jsx";

/**
 * Layout untuk halaman "main".
 * - Auth gate: tamu boleh membuka halaman di lib/guestPaths.js; halaman lain
 *   -> /login, lalu kembali ke halaman ini setelah login. Tamu di halaman
 *   detail video diarahkan ke halaman publik /v/:id.
 * - Desktop: render Sidebar + children.
 * - Mobile: render children fullscreen + BottomNav floating.
 * - Item nav yang belum ada halamannya tampilkan toast "coming soon".
 */
export default function MainLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const loadSession = useAuthStore((s) => s.loadSession);
  const loggingOut = useAuthStore((s) => s.loggingOut);
  const [toast, setToast] = useState(null);
  const [checked, setChecked] = useState(false);
  const [sessionError, setSessionError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!hasHydrated) return undefined;
    let alive = true;
    setSessionError(null);
    loadSession()
      .then(() => alive && setChecked(true))
      .catch((err) => alive && setSessionError(err));
    return () => {
      alive = false;
    };
  }, [hasHydrated, loadSession, attempt]);

  // Sesi ditolak server di tengah jalan -> lanjut sebagai tamu.
  useEffect(() => {
    const onEnded = () => useAuthStore.setState({ currentUserId: null, me: null });
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, []);

  const allowed = checked && !loggingOut && (Boolean(currentUserId) || isGuestPath(pathname));

  useEffect(() => {
    if (!checked || loggingOut || allowed) return;
    const sharedId = pathname.match(/^\/[^/]+\/video\/([^/]+)\/?$/)?.[1];
    if (sharedId) {
      router.replace(`/v/${sharedId}`);
      return;
    }
    saveReturnTo(`${pathname}${window.location.search}`);
    router.replace("/login");
  }, [checked, loggingOut, allowed, pathname, router]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  if (sessionError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-moki-bg">
        <ErrorState
          error={sessionError}
          title="Server sedang bermasalah"
          onRetry={() => setAttempt((n) => n + 1)}
        />
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="min-h-screen flex items-center justify-center text-moki-mute">
        <div className="animate-pulse text-sm">Memuat…</div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-moki-bg flex">
      <Sidebar onDisabledClick={(label) => setToast(`${label} — segera hadir`)} />

      <main className="relative flex-1 min-w-0 h-full overflow-hidden pb-[57px] md:pb-0">
        {/* pb-[57px] = tinggi BottomNav (h-14 + border 1px). Sebelumnya pb-14
            (56px) bikin progress bar video tumpuk 1px dengan border nav. */}
        {children}
      </main>

      <BottomNav onDisabledClick={(label) => setToast(`${label || "Fitur"} — segera hadir`)} />

      {toast ? (
        <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 bg-moki-surface text-moki-text text-xs px-3 py-2 rounded-full border border-moki-line shadow-lg z-50">
          {toast}
        </div>
      ) : null}

      <LoginPrompt />
      {currentUserId ? <ThemePicker /> : null}
    </div>
  );
}
