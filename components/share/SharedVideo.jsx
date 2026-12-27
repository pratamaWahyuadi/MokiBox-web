"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/common/Avatar.jsx";
import Button from "@/components/common/Button.jsx";
import Logo from "@/components/common/Logo.jsx";
import Spinner from "@/components/common/Spinner.jsx";
import VideoPlayer from "@/components/feed/VideoPlayer.jsx";
import { videoHref } from "@/lib/paths.js";
import { saveReturnTo } from "@/lib/returnTo.js";
import { loadTokens } from "@/lib/zitadel.js";
import { useAuthStore } from "@/stores/useAuthStore";
import { usePlayerStore } from "@/stores/usePlayerStore";

/**
 * Penonton publik untuk link share. User yang sudah login diteruskan ke
 * halaman detail lengkap (like, komentar); tamu menonton di sini.
 *
 * Props:
 * - video: VideoObject anonim, atau null kalau backend sedang terganggu.
 */
export default function SharedVideo({ video }) {
  const router = useRouter();
  const hasHydrated = useAuthStore((s) => s.hasHydrated);
  const loadSession = useAuthStore((s) => s.loadSession);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const [isGuest, setIsGuest] = useState(false);

  const detailPath = video ? videoHref(video.user, video.id) : null;

  useEffect(() => {
    if (!hasHydrated || !detailPath) return undefined;
    if (!loadTokens()?.access_token) {
      setIsGuest(true);
      return undefined;
    }
    let alive = true;
    loadSession().catch(() => false).then((ok) => {
      if (!alive) return;
      if (ok) router.replace(detailPath);
      else setIsGuest(true);
    });
    return () => {
      alive = false;
    };
  }, [hasHydrated, loadSession, detailPath, router]);

  if (!video) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <Logo size={56} />
        <p className="text-sm text-moki-mute">Video belum bisa dimuat. Coba lagi sebentar.</p>
        <Button onClick={() => window.location.reload()}>Coba lagi</Button>
      </main>
    );
  }

  if (!isGuest) {
    return (
      <main className="h-dvh flex items-center justify-center">
        <Spinner size={32} />
      </main>
    );
  }

  const goLogin = () => {
    saveReturnTo(detailPath);
    router.push("/login");
  };

  return (
    <main className="h-dvh flex flex-col items-center bg-moki-bg">
      <div className="relative flex-1 min-h-0 w-full md:w-auto md:aspect-[9/16] md:my-4 md:rounded-xl overflow-hidden">
        <VideoPlayer video={video} isActive isMuted={isMuted} onToggleMute={toggleMute} />
      </div>

      <section className="w-full max-w-md px-4 py-3 flex items-center gap-3">
        <Avatar src={video.user.avatar_url} alt={video.user.display_name} size={40} />
        <div className="flex-1 min-w-0">
          <h1 className="text-sm font-semibold text-moki-text truncate">
            {video.title || `Video @${video.user.username}`}
          </h1>
          <p className="text-xs text-moki-mute truncate">@{video.user.username}</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => router.push("/home")}>
          Video lain
        </Button>
        <Button size="sm" onClick={goLogin}>
          Masuk
        </Button>
      </section>
    </main>
  );
}
