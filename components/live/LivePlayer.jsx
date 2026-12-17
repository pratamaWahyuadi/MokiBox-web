"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Loader2, Radio, AlertTriangle, RotateCw } from "lucide-react";
import { sameOriginMediaUrl } from "@/lib/api.js";
import { playWhep } from "@/lib/whep.js";

/**
 * LivePlayer — player live streaming (viewer).
 *
 * Jalur utama: WebRTC/WHEP (`whepSrc`) — membawa video + audio asli dari
 * penyiar (VP8/VP9/H264 + Opus) dengan latensi rendah. Kalau WebRTC gagal
 * (UDP diblokir, browser lama, dsb), otomatis fallback ke HLS (`src`).
 *
 * Catatan HLS:
 * - Selalu mulai muted (autoplay policy) — TikTok style, user unmute manual.
 * - Mulai di live edge (default hls.js) + liveDurationInfinity supaya
 *   buffer tidak tumbuh tanpa batas.
 * - TIDAK loop, TIDAK reset currentTime saat non-aktif — cukup pause/play
 *   berdasarkan isActive (posisi live jangan di-rewind).
 * - PENTING: keputusan jalur pakai Hls.isSupported() (MSE) dulu, BUKAN
 *   canPlayType — Chromium desktop balas "maybe" untuk application/vnd.
 *   apple.mpegurl padahal tidak bisa memutar HLS mentah.
 *
 * Props:
 * - src: URL playlist HLS (live atau replay) — fallback / replay.
 * - whepSrc: URL WHEP (https://.../<path>/whep) — jalur utama untuk live.
 * - poster: URL poster opsional
 * - isActive: boolean (false -> pause, tidak melepas player)
 */
export default function LivePlayer({ src, whepSrc, poster, isActive }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [error, setError] = useState(null);
  // reloadKey menaikkan ulang player saat user klik "Coba lagi".
  const [reloadKey, setReloadKey] = useState(0);
  // Transport aktif: WebRTC dulu kalau tersedia, HLS sebagai fallback/replay.
  const [transport, setTransport] = useState(whepSrc ? "whep" : "hls");

  const url = sameOriginMediaUrl(src);

  // Kalau URL WHEP baru tersedia (mis. data stream di-refresh), coba WebRTC.
  useEffect(() => {
    if (whepSrc) setTransport("whep");
  }, [whepSrc]);

  // WHEP/WebRTC — jalur utama live: video + audio native, latensi rendah.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (transport !== "whep" || !whepSrc) return undefined;
    const el = videoRef.current;
    if (!el) return undefined;

    let cancelled = false;
    let handle = null;
    setError(null);
    setIsLoading(true);

    const fallbackHls = (reason) => {
      if (cancelled) return;
      console.info("[whep] fallback ke HLS:", reason);
      if (!url) {
        setError("Gagal memutar live. Coba lagi beberapa saat.");
        setIsLoading(false);
        return;
      }
      setTransport("hls");
    };

    // Media belum tampil dalam 10 dtk (mis. UDP diblokir) -> pakai HLS.
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (!(el.videoWidth > 0 && el.readyState >= 2)) {
        fallbackHls("timeout menunggu media WebRTC");
      }
    }, 10000);

    playWhep({
      url: whepSrc,
      onStream: (stream) => {
        if (cancelled) return;
        el.srcObject = stream;
        const p = el.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      },
      onState: (s) => {
        if (cancelled) return;
        if (s === "failed") fallbackHls("koneksi WebRTC gagal");
        // "disconnected" bisa pulih sendiri (jitter jaringan).
      },
    })
      .then((h) => {
        if (cancelled) {
          h.stop();
          return;
        }
        handle = h;
      })
      .catch((err) => fallbackHls(err?.message || err));

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (handle) {
        try {
          handle.stop();
        } catch {
          // ignore
        }
      }
      try {
        el.pause();
        el.srcObject = null;
      } catch {
        // ignore
      }
    };
  }, [transport, whepSrc, url, reloadKey]);

  // HLS — fallback live dan sumber replay.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (transport !== "hls") return undefined;
    const el = videoRef.current;
    if (!el || !url) return undefined;

    // `cancelled` mencegah import("hls.js") async yang basi (mis. effect
    // pertama di React StrictMode dev, yang dijalankan 2x) membuat instance
    // Hls kedua pada <video> yang sama.
    let cancelled = false;
    let hls;
    // Retry manifest/network saat live baru mulai — muxer HLS MediaMTX baru
    // menghasilkan playlist beberapa detik setelah penyiar terhubung, jadi
    // 404 di detik-detik awal itu NORMAL (jangan langsung gagal — UX TikTok:
    // spinner "menunggu", bukan error).
    let netRetries = 0;
    const NET_MAX_RETRIES = 12; // ~12 x 2.5s = 30s sabar
    setError(null);
    setIsLoading(true);
    import("hls.js").then(({ default: Hls }) => {
      if (cancelled) return;
      if (Hls.isSupported()) {
        hls = new Hls({ enableWorker: true, liveDurationInfinity: true });
        hls.loadSource(url);
        hls.attachMedia(el);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          const p = el.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        });
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          // Log detail asli supaya mudah debug (status code, URL yang gagal).
          console.warn("[hls-live]", data?.type, data?.details, data?.response?.code, data?.url);
          if (!data?.fatal) return;
          // Error media (decode) -> recovery bawaan hls.js.
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            try {
              hls.recoverMediaError();
              return;
            } catch {
              // jatuh ke error UI di bawah
            }
          }
          // Error network (manifest/segment 404 dsb) -> retry berkala selama
          // masa tunggu; sukses = lanjut tanpa user sadar perlu menunggu.
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && netRetries < NET_MAX_RETRIES) {
            netRetries += 1;
            setTimeout(() => {
              if (cancelled) return;
              try {
                hls.startLoad();
              } catch {
                // ignore — instance mungkin sudah di-destroy
              }
            }, 2500);
            return;
          }
          setError("Gagal memuat live stream.");
          setIsLoading(false);
        });
        hlsRef.current = hls;
      } else {
        // Fallback benar-benar native (iOS Safari lama, dst).
        el.src = url;
      }
    });

    return () => {
      cancelled = true;
      if (hls) {
        try {
          hls.destroy();
        } catch (e) {
          // ignore
        }
      }
      // Bersihkan sisa media element — mencegah audio "double" saat unmount
      // / ganti sumber (pola sama dengan VideoPlayer). srcObject juga
      // dilepas supaya sisa stream WHEP tidak menempel saat pindah HLS.
      try {
        el.pause();
        el.srcObject = null;
        el.removeAttribute("src");
        el.load();
      } catch (e) {
        // ignore
      }
      hlsRef.current = null;
    };
  }, [transport, url, reloadKey]);

  // sync muted state
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
  }, [isMuted]);

  // play/pause based on isActive — live TIDAK di-rewind ke 0.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (isActive) {
      const p = el.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [isActive]);

  const onWaiting = () => setIsLoading(true);
  const onPlaying = () => {
    setIsLoading(false);
    setIsPlaying(true);
  };
  const onPause = () => setIsPlaying(false);

  const toggleMute = useCallback((e) => {
    e.stopPropagation();
    setIsMuted((m) => !m);
  }, []);

  const retry = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  if (!url && !whepSrc) {
    return (
      <div className="relative w-full h-full bg-black flex items-center justify-center">
        <div className="flex flex-col items-center text-center px-6">
          <Radio className="w-10 h-10 text-white/50 mb-3" aria-hidden="true" />
          <p className="text-sm text-white/80">Live belum tersedia.</p>
          <p className="text-xs text-white/50 mt-1">Tunggu penyiar mulai menyiarkan.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-black select-none">
      <video
        ref={videoRef}
        poster={poster || undefined}
        playsInline
        muted={isMuted}
        preload="auto"
        className="absolute inset-0 w-full h-full object-cover"
        onWaiting={onWaiting}
        onPlaying={onPlaying}
        onPause={onPause}
      />

      {/* Badge LIVE — hanya saat benar-benar playing. Posisi kanan (sebelah
          kiri tombol mute) supaya tidak menabrak overlay back + judul halaman
          watch yang juga di pojok kiri-atas. */}
      {isPlaying && !error ? (
        <span className="absolute top-3 right-16 z-10 flex items-center gap-1.5 bg-black/50 backdrop-blur-sm text-white text-[11px] font-bold px-2 py-1 rounded-full pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" aria-hidden="true" />
          LIVE
        </span>
      ) : null}

      {isLoading && !error ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-12 h-12 rounded-full bg-moki-bg/60 backdrop-blur-sm flex items-center justify-center">
            <Loader2 className="w-6 h-6 text-white animate-spin" />
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <AlertTriangle className="w-8 h-8 text-white/80 mb-2" aria-hidden="true" />
          <p className="text-sm text-white/80 bg-moki-bg/60 px-3 py-2 rounded-lg mb-3">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/90 text-black px-3 py-2 rounded-full hover:bg-white transition"
            aria-label="Coba lagi memutar live"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Coba lagi
          </button>
        </div>
      ) : null}

      <button
        type="button"
        onClick={toggleMute}
        className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-moki-bg/50 backdrop-blur-sm flex items-center justify-center text-white hover:bg-moki-bg/70 transition"
        aria-label={isMuted ? "Unmute" : "Mute"}
      >
        {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
      </button>
    </div>
  );
}
