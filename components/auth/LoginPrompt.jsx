"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Button from "@/components/common/Button.jsx";
import Logo from "@/components/common/Logo.jsx";
import { saveReturnTo } from "@/lib/returnTo.js";
import { useLoginPrompt } from "@/stores/useLoginPrompt";

/** Dialog "Masuk" yang muncul saat tamu memakai fitur yang butuh akun. */
export default function LoginPrompt() {
  const router = useRouter();
  const pathname = usePathname();
  const prompt = useLoginPrompt((s) => s.prompt);
  const close = useLoginPrompt((s) => s.close);

  // Pindah halaman (mis. tombol back) menutup dialog.
  useEffect(() => close, [pathname, close]);

  useEffect(() => {
    if (!prompt) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prompt, close]);

  if (!prompt) return null;

  const goLogin = () => {
    saveReturnTo(prompt.returnTo || `${window.location.pathname}${window.location.search}`);
    close();
    router.push("/login");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Masuk ke MokiBox"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs bg-moki-surface border border-moki-line rounded-2xl p-6 shadow-xl flex flex-col items-center text-center"
      >
        <Logo size={48} />
        <h2 className="mt-3 text-base font-bold text-moki-text">Masuk ke MokiBox</h2>
        <p className="mt-1 text-sm text-moki-mute">{prompt.message}</p>
        <Button className="mt-5 w-full" onClick={goLogin} autoFocus>
          Masuk
        </Button>
        <Button className="mt-2 w-full" variant="ghost" onClick={close}>
          Nanti saja
        </Button>
      </div>
    </div>
  );
}
