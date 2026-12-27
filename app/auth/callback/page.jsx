"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import { exchangeCode, verifyState } from "@/lib/zitadel.js";
import { takeReturnTo } from "@/lib/returnTo.js";
import Logo from "@/components/common/Logo.jsx";

/**
 * Callback OIDC: Zitadel redirect ke sini dengan ?code=&state=.
 * Tukar code -> token (PKCE), lalu load session (GET /users/me) -> halaman
 * yang tadinya dituju (default /home).
 * Kalau error, tampilkan pesan + tombol balik ke /login.
 */
export default function AuthCallbackPage() {
  const router = useRouter();
  const loadSession = useAuthStore((s) => s.loadSession);
  const [error, setError] = useState(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const q = new URLSearchParams(window.location.search);
    const code = q.get("code");
    const state = q.get("state");
    const errParam = q.get("error");

    window.history.replaceState({}, "", window.location.pathname);

    (async () => {
      try {
        if (errParam) {
          throw new Error(`${errParam}: ${q.get("error_description") || ""}`);
        }
        if (!code) throw new Error("Tidak ada authorization code di URL callback");
        if (!verifyState(state)) throw new Error("State tidak cocok — ulangi login");
        await exchangeCode(code);
        const ok = await loadSession();
        if (!ok) throw new Error("Session tidak valid setelah login");
        router.replace(takeReturnTo("/home"));
      } catch (err) {
        setError(err?.message || "Login gagal, coba lagi.");
      }
    })();
  }, [loadSession, router]);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
      <Logo size={56} />
      {error ? (
        <>
          <p
            role="alert"
            className="max-w-sm text-sm text-moki-accent border border-moki-accent/40 bg-moki-accent/10 rounded-xl px-3 py-2"
          >
            {error}
          </p>
          <button
            type="button"
            onClick={() => router.replace("/login")}
            className="rounded-xl bg-moki-surface border border-moki-line px-4 py-2 text-sm text-moki-text hover:bg-moki-bg"
          >
            Kembali ke login
          </button>
        </>
      ) : (
        <div className="animate-pulse text-sm text-moki-mute">Menyelesaikan login…</div>
      )}
    </main>
  );
}
