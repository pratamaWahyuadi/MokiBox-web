"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, PlayCircle, Radio } from "lucide-react";
import api from "@/lib/api";
import { profileHref } from "@/lib/paths.js";
import { ApiError } from "@/lib/apiError.js";
import LivePlayer from "@/components/live/LivePlayer.jsx";
import { deriveWhepUrl } from "@/lib/whep.js";
import Avatar from "@/components/common/Avatar.jsx";
import ErrorState from "@/components/common/ErrorState.jsx";
import Spinner from "@/components/common/Spinner.jsx";

/**
 * Halaman nonton live — /live/:id.
 * - Player live: WebRTC/WHEP (`webrtc_url` + /whep) sebagai jalur utama,
 *   fallback HLS (`hls_url`) bila WebRTC gagal. Replay tetap HLS.
 * - Overlay: back, judul, baris host + "Lihat profil".
 * - Stream ended -> overlay "Live telah berakhir" + tombol replay (replay_url
 *   diputar oleh player yang sama).
 * - Poll getLiveStream tiap 15 detik untuk update is_live/status; berhenti
 *   saat stream sudah ended.
 */
export default function LiveWatchPage({ params }) {
  const router = useRouter();
  const streamId = params?.id;

  const [stream, setStream] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [replaying, setReplaying] = useState(false);
  const mountedRef = useRef(true);

  const fetchStream = useCallback(async () => {
    if (!streamId) return;
    try {
      const res = await api.getLiveStream(streamId);
      if (!mountedRef.current) return;
      setStream(res?.data?.stream || res?.stream || res?.data || null);
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err);
      setStream(null);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [streamId]);

  useEffect(() => {
    mountedRef.current = true;
    fetchStream();
    return () => {
      mountedRef.current = false;
    };
  }, [fetchStream]);

  const ended = Boolean(stream && stream.status === "ended");

  // Poll tiap 15 detik — update is_live/status; berhenti kalau stream ended.
  useEffect(() => {
    if (!streamId || ended || error) return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await api.getLiveStream(streamId);
        if (!mountedRef.current) return;
        const next = res?.data?.stream || res?.stream || res?.data || null;
        if (next) setStream(next);
      } catch {
        // diam — poll berikutnya coba lagi
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [streamId, ended, error]);

  if (loading) {
    return (
      <div className="h-full w-full bg-moki-bg flex items-center justify-center">
        <Spinner size={32} />
      </div>
    );
  }

  if (error || !stream) {
    return (
      <div className="h-full w-full bg-moki-bg flex flex-col items-center justify-center px-6 text-center">
        <ErrorState
          error={error}
          onRetry={fetchStream}
          title={
            error instanceof ApiError && error.code === "NOT_FOUND"
              ? "Live tidak ditemukan"
              : "Gagal memuat live"
          }
        />
        <button
          type="button"
          onClick={() => router.push("/live")}
          className="text-sm text-moki-mute hover:text-moki-text underline mt-1"
        >
          Kembali ke Live
        </button>
      </div>
    );
  }

  const hostLabel = stream.display_name || stream.username || "Host";
  const hostPath = profileHref({ username: stream.username || stream.host_user_id });
  const goProfile = () => router.push(hostPath);
  const playSrc = replaying ? stream.replay_url : stream.hls_url;
  // WHEP = jalur WebRTC untuk live: video + audio native, latensi rendah.
  // Replay tetap HLS (MediaMTX WHEP hanya untuk stream yang sedang live).
  const whepSrc =
    !replaying && stream.webrtc_url ? deriveWhepUrl(stream.webrtc_url) : null;

  return (
    <div className="relative h-full w-full bg-black">
      {/* Player: live edge saat is_live; replay hanya saat user memilih replay
          (stream ended JANGAN mount player — manifest mati cuma menghasilkan
          spinner/error di balik overlay). Tanpa hls_url -> pesan ramah. */}
      {!ended || replaying ? (
        playSrc || whepSrc ? (
          <LivePlayer
            key={replaying ? "replay" : "live"}
            src={playSrc}
            whepSrc={whepSrc}
            isActive
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center text-center px-6 bg-black">
            <Radio className="w-10 h-10 text-white/50 mb-3" aria-hidden="true" />
            <p className="text-sm text-white/80">Live belum tersedia.</p>
            <p className="text-xs text-white/50 mt-1">Tunggu penyiar mulai menyiarkan.</p>
          </div>
        )
      ) : (
        <div className="h-full w-full bg-black" />
      )}

      {/* Overlay atas: back + judul */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center gap-2 p-3 bg-gradient-to-b from-black/60 to-transparent pointer-events-none">
        <button
          type="button"
          onClick={() => router.back()}
          className="pointer-events-auto w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 transition"
          aria-label="Kembali"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <span className="pointer-events-auto flex-1 min-w-0 text-sm font-semibold text-white truncate px-1">
          {stream.title || "Live tanpa judul"}
        </span>
      </div>

      {/* Overlay bawah: baris host. pr-14 menyisakan pojok kanan untuk
          ThemeToggle mobile (fixed bottom-20 right-3, z-40) — pola yang sama
          dengan VideoActions (left-3 right-20). */}
      <div className="absolute bottom-0 left-0 right-0 z-20 pt-3 pb-3 pl-3 pr-14 bg-gradient-to-t from-black/60 to-transparent pointer-events-none">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={goProfile}
            className="pointer-events-auto shrink-0"
            aria-label={`Profil @${stream.username || hostLabel}`}
          >
            <Avatar src={null} alt={hostLabel} size={36} />
          </button>
          <div className="pointer-events-auto flex-1 min-w-0">
            <div className="text-sm font-semibold text-white truncate">{hostLabel}</div>
            <div className="text-xs text-white/70 truncate">
              @{stream.username || stream.host_user_id}
            </div>
          </div>
          <button
            type="button"
            onClick={goProfile}
            className="pointer-events-auto shrink-0 text-xs font-semibold bg-white/90 text-black px-3 py-1.5 rounded-full hover:bg-white transition"
          >
            Lihat profil
          </button>
        </div>
      </div>

      {/* Overlay ended — hilang saat replay diputar */}
      {ended && !replaying ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center px-6 bg-black/60">
          <p className="text-base font-bold text-white mb-1">Live telah berakhir</p>
          <p className="text-xs text-white/70 mb-4">
            {relativeTime(stream.ended_at) ? `Berakhir ${relativeTime(stream.ended_at)}.` : "Terima kasih sudah menonton."}
          </p>
          {stream.replay_url ? (
            <button
              type="button"
              onClick={() => setReplaying(true)}
              className="inline-flex items-center gap-2 bg-moki-accent text-moki-bg text-sm font-semibold px-4 py-2 rounded-full hover:brightness-110 transition"
            >
              <PlayCircle className="w-4 h-4" />
              Tonton Replay
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Waktu relatif singkat, mis. "5 menit lalu" (dipakai untuk ended_at). */
function relativeTime(iso) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const diff = Math.max(0, Date.now() - t);
  const m = Math.floor(diff / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.floor(h / 24)} hari lalu`;
}
