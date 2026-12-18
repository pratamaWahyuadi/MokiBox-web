"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, Radio, Camera, ChevronDown } from "lucide-react";
import api from "@/lib/api";
import Button from "@/components/common/Button.jsx";
import BrowserBroadcaster from "@/components/live/BrowserBroadcaster.jsx";
import { ApiError } from "@/lib/apiError.js";

/**
 * Halaman Go Live (host) — /live/go.
 * Step 1: form judul (opsional) -> createLiveStream.
 * Step 2: panel broadcast — status chip (poll getLiveStream tiap 5 detik),
 * BROADcaster dari browser (kamera+mikrofon perangkat -> WHIP/WebRTC ->
 * MediaMTX, tanpa OBS — pola TikTok), dan box RTMP terlipat untuk penyiar
 * yang mau pakai aplikasi siaran lain. Tombol "Akhiri Live" konfirmasi dua-klik.
 */
export default function GoLivePage() {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);

  const [sessionId, setSessionId] = useState(null);
  const [streamPath, setStreamPath] = useState("");
  const [rtmpUrl, setRtmpUrl] = useState("");
  const [publishToken, setPublishToken] = useState("");
  const [isLive, setIsLive] = useState(false);
  const [ended, setEnded] = useState(false);
  // Feedback instan dari broadcaster browser (menunggu poll 5 detik terlalu lama).
  const [broadcasterLive, setBroadcasterLive] = useState(false);

  const [copied, setCopied] = useState(null); // "url" | "token"
  const [copyToast, setCopyToast] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState(null);
  const confirmTimerRef = useRef(null);

  // Poll status stream: penyiar terhubung atau belum. Berhenti saat ended.
  useEffect(() => {
    if (step !== 2 || !sessionId || ended) return undefined;
    let alive = true;
    const timer = setInterval(async () => {
      try {
        const res = await api.getLiveStream(sessionId);
        if (!alive) return;
        const s = res?.data?.stream || res?.stream || res?.data || null;
        if (!s) return;
        setIsLive(Boolean(s.is_live));
        if (s.status === "ended") setEnded(true);
      } catch {
        // diam — poll berikutnya coba lagi
      }
    }, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [step, sessionId, ended]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const submitCreate = async (e) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const res = await api.createLiveStream(title.trim() || undefined);
      const d = res?.data || res || {};
      setSessionId(d?.stream?.id || d?.stream?.stream_id || null);
      setStreamPath(d?.stream?.path || "");
      setRtmpUrl(d?.rtmp_url || "");
      setPublishToken(d?.publish_token || "");
      setStep(2);
    } catch (err) {
      setCreateError(
        err instanceof ApiError ? `[${err.code}] ${err.message}` : "Gagal membuat live."
      );
    } finally {
      setCreating(false);
    }
  };

  const copyField = useCallback(async (value, key) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        // clipboard bisa ditolak browser — abaikan
      }
    }
    setCopied(key);
    // Toast konfirmasi — pola sama dengan toast share profil (@handle).
    setCopyToast(true);
    setTimeout(() => {
      setCopied(null);
      setCopyToast(false);
    }, 1600);
  }, []);

  const handleStop = async () => {
    if (stopping) return;
    if (!confirmStop) {
      setConfirmStop(true);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setConfirmStop(false), 3000);
      return;
    }
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    setStopping(true);
    setStopError(null);
    try {
      await api.stopLiveStream(sessionId);
      router.replace("/live");
    } catch (err) {
      setStopError(
        err instanceof ApiError ? `[${err.code}] ${err.message}` : "Gagal mengakhiri live."
      );
      setConfirmStop(false);
      setStopping(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-moki-bg text-moki-text">
      <div className="max-w-xl mx-auto px-4 py-6 pb-24">
        <header className="flex items-center gap-3 mb-6">
          <button
            type="button"
            onClick={() => (step === 2 ? router.replace("/live") : router.back())}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold">Mulai Live</h1>
        </header>

        {step === 1 ? (
          <form onSubmit={submitCreate}>
            <label className="block text-xs text-moki-mute mb-1">Judul (opsional)</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              placeholder="Judul live (opsional)"
              className="w-full bg-moki-surface border border-moki-line rounded-lg px-3 py-2 text-sm text-moki-text focus:outline-none focus:border-moki-accent"
            />
            <p className="mt-1 text-[11px] text-moki-mute">{title.length}/140</p>

            <p className="mt-4 text-xs text-moki-mute">
              Setelah live dibuat, kamu bisa langsung siaran dari kamera perangkat
              ini — atau pakai alamat RTMP dengan aplikasi siaran lain.
            </p>

            {createError ? <p className="mt-3 text-xs text-moki-accent">{createError}</p> : null}

            <div className="mt-6 flex justify-end">
              <Button type="submit" loading={creating}>
                Mulai Live
              </Button>
            </div>
          </form>
        ) : null}

        {step === 2 ? (
          <section>
            {/* Status chip */}
            <div
              className={`flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-full border w-fit bg-moki-surface border-moki-line ${
                ended ? "text-moki-mute" : isLive ? "text-green-600" : "text-amber-600"
              }`}
              role="status"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  ended ? "bg-moki-mute" : isLive || broadcasterLive ? "bg-green-500 animate-pulse" : "bg-amber-500"
                }`}
                aria-hidden="true"
              />
              {ended
                ? "Live telah berakhir"
                : isLive || broadcasterLive
                  ? "Live — penyiar terhubung"
                  : "Menunggu koneksi penyiar…"}
            </div>

            {/* Siaran langsung dari browser (kamera + mikrofon perangkat) */}
            <div className="mt-4 bg-moki-surface border border-moki-line rounded-xl p-4">
              <h2 className="text-sm font-semibold flex items-center gap-2 mb-1">
                <Camera className="w-4 h-4" /> Siaran dari perangkat ini
              </h2>
              <p className="text-xs text-moki-mute mb-3">
                Live langsung dari kamera HP/laptop — tanpa aplikasi tambahan.
              </p>
              <BrowserBroadcaster
                streamPath={streamPath}
                rtmpUrl={rtmpUrl}
                publishToken={publishToken}
                onStateChange={(s) =>
                  setBroadcasterLive(s === "live")
                }
              />
            </div>

            {/* Opsi RTMP — terlipat, untuk penyiar dengan aplikasi siaran */}
            <details className="mt-4 bg-moki-surface border border-moki-line rounded-xl group">
              <summary className="px-4 py-3 text-sm font-semibold flex items-center gap-2 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
                <Radio className="w-4 h-4" />
                <span className="flex-1">Siaran via aplikasi lain (OBS/Streamlabs)</span>
                <ChevronDown className="w-4 h-4 text-moki-mute transition group-open:rotate-180" />
              </summary>
              <div className="px-4 pb-4">
              <label className="block text-xs text-moki-mute mt-3 mb-1">Server URL</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={rtmpUrl}
                  className="flex-1 min-w-0 bg-moki-bg border border-moki-line rounded-lg px-3 py-2 text-xs text-moki-text font-mono focus:outline-none"
                />
                <CopyButton
                  onClick={() => copyField(rtmpUrl, "url")}
                  copied={copied === "url"}
                  label="Salin RTMP URL"
                />
              </div>

              <label className="block text-xs text-moki-mute mt-3 mb-1">Stream Key</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={publishToken}
                  className="flex-1 min-w-0 bg-moki-bg border border-moki-line rounded-lg px-3 py-2 text-xs text-moki-text font-mono focus:outline-none"
                />
                <CopyButton
                  onClick={() => copyField(publishToken, "token")}
                  copied={copied === "token"}
                  label="Salin stream key"
                />
              </div>

              <p className="mt-3 text-xs text-moki-mute leading-relaxed">
                Buka OBS/Streamlabs → Settings → Stream → Custom RTMP, tempel URL
                dan key di atas, lalu Start Streaming. Video pembuat anda akan
                tampil di halaman ini setelah terhubung.
              </p>
              </div>
            </details>

            {stopError ? <p className="mt-3 text-xs text-moki-accent">{stopError}</p> : null}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={handleStop}
                disabled={stopping || ended}
                className={`inline-flex items-center justify-center gap-2 h-10 px-4 rounded-full text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed ${
                  confirmStop ? "bg-red-600 text-white hover:bg-red-700" : "bg-red-500 text-white hover:bg-red-600"
                }`}
              >
                {confirmStop ? "Tekan lagi untuk konfirmasi" : "Akhiri Live"}
              </button>
            </div>
          </section>
        ) : null}
      </div>

      {/* Toast copy — pola & posisi sama dengan toast share profil. */}
      {copyToast ? (
        <div
          className="fixed top-6 left-1/2 -translate-x-1/2 bg-moki-surface border border-moki-line text-moki-text text-xs px-3 py-2 rounded-lg shadow-lg z-50"
          role="status"
        >
          Disalin ke clipboard
        </div>
      ) : null}
    </div>
  );
}

/** Tombol copy kecil dengan feedback centang (pola share profil). */
function CopyButton({ onClick, copied, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-10 h-10 shrink-0 rounded-lg border border-moki-line flex items-center justify-center text-moki-mute hover:text-moki-text hover:bg-moki-bg transition"
      aria-label={label}
    >
      {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
    </button>
  );
}
