"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn, ShieldCheck } from "lucide-react";
import { useAuthStore } from "@/stores/useAuthStore";
import { loginRedirect } from "@/lib/zitadel.js";
import Logo from "@/components/common/Logo.jsx";

/**
 * Halaman login — OIDC Zitadel (PKCE S256, redirect penuh ke hosted Login v2).
 * Tidak ada form credential di frontend; semua autentikasi di sisi Zitadel.
 */
export default function LoginPage() {
  const router = useRouter();
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const authError = useAuthStore((s) => s.authError);

  useEffect(() => {
    if (hasHydrated && currentUserId) router.replace("/home");
  }, [hasHydrated, currentUserId, router]);

  const handleLogin = () => {
    loginRedirect();
  };

  return (
    <main className="min-h-screen px-5 py-10 sm:py-16 max-w-md mx-auto flex flex-col">
      <header className="mb-10 flex flex-col items-center text-center">
        <Logo size={72} showWordmark className="mb-4" />
        <h1 className="sr-only">MokiBox</h1>
        <p className="text-moki-mute mt-2 text-sm sm:text-base">
          Masuk untuk like, komentar, upload, dan chat.
        </p>
      </header>

      <button
        type="button"
        onClick={handleLogin}
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-moki-accent text-white font-semibold px-4 py-3 hover:brightness-110 transition"
      >
        <LogIn className="w-5 h-5" />
        Login dengan Zitadel
      </button>

      <Link
        href="/home"
        className="mt-3 w-full rounded-2xl border border-moki-line px-4 py-3 text-center text-sm font-semibold text-moki-text hover:bg-moki-surface transition"
      >
        Nonton tanpa login
      </Link>

      {authError ? (
        <p
          role="alert"
          className="mt-6 text-sm text-moki-accent border border-moki-accent/40 bg-moki-accent/10 rounded-xl px-3 py-2"
        >
          {authError}
        </p>
      ) : null}

      <div className="mt-auto pt-12 flex items-center justify-center gap-1.5 text-xs text-moki-mute">
        <ShieldCheck className="w-3.5 h-3.5" />
        Autentikasi ditangani Zitadel — MokiBox tidak menyimpan password kamu.
      </div>
    </main>
  );
}
