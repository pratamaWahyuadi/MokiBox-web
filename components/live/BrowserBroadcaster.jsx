"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Play,
  Square,
  Camera,
} from "lucide-react";
import { deriveWhipCandidates, publishWhip } from "@/lib/whip.js";

/**
 * BrowserBroadcaster — siarkan kamera + mikrofon perangkat ini LANGSUNG dari
 * browser (WHIP/WebRTC -> MediaMTX), tanpa OBS/Streamlabs. Pola go-live
 * TikTok: nyalakan kamera -> pratinjau -> Mulai Siaran.
 *
 * Alur state: idle (kamera mati) -> ready (pratinjau jalan) -> connecting ->
 * live -> (stop) -> ready.
 *
 * Catatan teknis:
 * - Pratinjau selalu muted (mencegah feedback/echo) + playsInline (iOS).
 * - getUserMedia butuh HTTPS (atau localhost) + gerakan user (tombol).
 * - Ganti kamera saat live pakai replaceTrack (tanpa renegosiasi SDP).
 * - Mute mic/video saat live cuma track.enabled (murah, tanpa renegosiasi).
 *
 * Props:
 * - rtmpUrl / publishToken: dari createLiveStream — dipakai menyimpulkan
 *   endpoint WHIP (path MediaMTX yang sama dengan RTMP).
 * - onStateChange(state): "live" | "failed" | "stopped" — opsional, untuk
 *   chip status di halaman induk.
 */
export default function BrowserBroadcaster({ streamPath, rtmpUrl, publishToken, onStateChange }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const handleRef = useRef(null);

  const [camOn, setCamOn] = useState(false);
  const [facing, setFacing] = useState("user"); // user | environment
  const [micOn, setMicOn] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [pubState, setPubState] = useState("idle"); // idle | connecting | live | error
  const [error, setError] = useState(null);
  const [secureOk, setSecureOk] = useState(true);

  const notify = useCallback(
    (s) => {
      try {
        if (onStateChange) onStateChange(s);
      } catch {
        // callback induk tidak boleh merusak broadcaster
      }
    },
    [onStateChange]
  );

  // HTTPS wajib untuk getUserMedia (kecuali localhost).
  useEffect(() => {
    setSecureOk(
      typeof window === "undefined" ||
        window.isSecureContext ||
        ["localhost", "127.0.0.1"].includes(window.location.hostname)
    );
  }, []);

  // Bersih-bersih saat unmount: tutup sesi publish + matikan kamera.
  useEffect(() => {
    return () => {
      try {
        handleRef.current?.stop();
      } catch {
        // ignore
      }
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
    };
  }, []);

  /** Nyalakan kamera + mikrofon, tampilkan pratinjau. */
  const startCamera = useCallback(async () => {
    setError(null);
    if (!secureOk) {
      setError("Live dari browser butuh HTTPS. Buka lewat https://mokibox.my.id atau localhost.");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
      });
      streamRef.current = s;
      const el = videoRef.current;
      if (el) {
        el.srcObject = s;
        el.muted = true; // pastikan property-nya, bukan cuma atribut
      }
      setCamOn(true);
    } catch (err) {
      const name = err?.name || "";
      let msg = "Tidak bisa mengakses kamera/mikrofon.";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        msg = "Izin kamera/mikrofon ditolak. Izinkan akses di pengaturan browser, lalu coba lagi.";
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        msg = "Kamera tidak ditemukan di perangkat ini.";
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        msg = "Kamera sedang dipakai aplikasi lain. Tutup aplikasinya lalu coba lagi.";
      }
      setError(msg);
    }
  }, [facing, secureOk]);

  /** Matikan kamera (sekaligus hentikan publish bila sedang live). */
  const stopCamera = useCallback(() => {
    try {
      handleRef.current?.stop();
    } catch {
      // ignore
    }
    handleRef.current = null;
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    streamRef.current = null;
    setCamOn(false);
    setMicOn(true);
    setCamEnabled(true);
    if (pubState !== "idle") {
      setPubState("idle");
      notify("stopped");
    }
  }, [pubState, notify]);

  /** Toggle mikrofon (jalan juga saat live — track.enabled saja). */
  const toggleMic = useCallback(() => {
    const next = !micOn;
    setMicOn(next);
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = next));
  }, [micOn]);

  /** Toggle kamera (matikan/nyalakan gambar, track tetap hidup). */
  const toggleCam = useCallback(() => {
    const next = !camEnabled;
    setCamEnabled(next);
    streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = next));
  }, [camEnabled]);

  /** Ganti kamera depan/belakang; saat live pakai replaceTrack (tanpa reconnect). */
  const flipCamera = useCallback(async () => {
    if (!streamRef.current) return;
    const next = facing === "user" ? "environment" : "user";
    setFacing(next);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: next }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const newTrack = s.getVideoTracks()[0];
      const cur = streamRef.current;
      // Stop track video lama, pasang yang baru di MediaStream yang sama —
      // track audio tidak disentuh supaya sender audio di pc tetap valid.
      cur.getVideoTracks().forEach((t) => {
        cur.removeTrack(t);
        t.stop();
      });
      cur.addTrack(newTrack);
      const el = videoRef.current;
      if (el) el.srcObject = cur;
      // Ganti track di publisher tanpa renegosiasi.
      const pc = handleRef.current?.pc;
      if (pc) {
        const sender = pc.getSenders().find((sn) => sn.track && sn.track.kind === "video");
        if (sender && sender.replaceTrack) await sender.replaceTrack(newTrack);
      }
    } catch {
      // Kamera kedua tidak ada / gagal — kembalikan facing, pratinjau tetap jalan.
      setFacing(facing);
    }
  }, [facing]);

  /** Mulai siarkan: RTCPeerConnection -> WHIP -> MediaMTX. */
  const startPublish = useCallback(async () => {
    if (pubState === "connecting" || pubState === "live") return;
    setError(null);
    if (!streamRef.current) {
      setError("Nyalakan kamera dulu.");
      return;
    }
    const candidates = deriveWhipCandidates(streamPath, publishToken, rtmpUrl);
    if (!candidates.length) {
      setPubState("error");
      setError("Data live belum lengkap. Kembali dan buat live baru.");
      return;
    }
    setPubState("connecting");
    try {
      const h = await publishWhip({
        stream: streamRef.current,
        candidates,
        onState: (s) => {
          if (s === "live") {
            setPubState("live");
            notify("live");
          } else if (s === "failed") {
            setPubState("error");
            setError("Koneksi ke server media terputus.");
            notify("failed");
          }
          // "disconnected" sengaja diabaikan — ICE bisa pulih sendiri.
        },
      });
      handleRef.current = h;
      setPubState("live");
      notify("live");
    } catch (err) {
      // Detail semua percobaan dicetak ke console untuk diagnosa server.
      console.error("[whip] detail percobaan:\n" + (err?.detail || []).join("\n"));
      setPubState("error");
      setError(err?.message || "Gagal tersambung ke server siaran.");
      notify("failed");
    }
  }, [pubState, streamPath, rtmpUrl, publishToken, notify]);

  /** Hentikan siaran (kamera tetap menyala untuk pratinjau). */
  const stopPublish = useCallback(() => {
    try {
      handleRef.current?.stop();
    } catch {
      // ignore
    }
    handleRef.current = null;
    setPubState("ready");
    notify("stopped");
  }, [notify]);

  const busy = pubState === "connecting";

  return (
    <div>
      {/* Pratinjau kamera */}
      <div className="relative w-full max-w-xs mx-auto aspect-[9/16] bg-black rounded-xl overflow-hidden border border-moki-line">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 w-full h-full object-cover ${camOn && camEnabled ? "" : "opacity-0"}`}
        />

        {/* Placeholder sebelum kamera nyala */}
        {!camOn ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <Camera className="w-10 h-10 text-white/50 mb-3" aria-hidden="true" />
            <p className="text-xs text-white/70">
              Nyalakan kamera untuk pratinjau, lalu tekan Mulai Siaran.
            </p>
            <button
              type="button"
              onClick={startCamera}
              disabled={!secureOk || busy}
              className="mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-full bg-moki-accent text-moki-bg text-sm font-semibold hover:brightness-110 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Video className="w-4 h-4" /> Nyalakan Kamera
            </button>
          </div>
        ) : null}

        {/* Kamera dimatikan sementara (track disabled) */}
        {camOn && !camEnabled ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/70">
            <VideoOff className="w-8 h-8 text-white/70" aria-hidden="true" />
          </div>
        ) : null}

        {/* Badge LIVE */}
        {pubState === "live" ? (
          <span className="absolute top-3 left-3 flex items-center gap-1.5 bg-red-600 text-white text-[11px] font-bold px-2 py-1 rounded-full">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
            LIVE
          </span>
        ) : null}

        {/* Kontrol overlay saat kamera nyala */}
        {camOn ? (
          <div className="absolute bottom-3 left-0 right-0 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={toggleCam}
              className="w-10 h-10 rounded-full bg-moki-bg/60 backdrop-blur-sm flex items-center justify-center text-white hover:bg-moki-bg/80 transition"
              aria-label={camEnabled ? "Matikan kamera" : "Nyalakan kamera"}
            >
              {camEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={flipCamera}
              disabled={busy}
              className="w-10 h-10 rounded-full bg-moki-bg/60 backdrop-blur-sm flex items-center justify-center text-white hover:bg-moki-bg/80 transition disabled:opacity-50"
              aria-label="Ganti kamera depan/belakang"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleMic}
              className="w-10 h-10 rounded-full bg-moki-bg/60 backdrop-blur-sm flex items-center justify-center text-white hover:bg-moki-bg/80 transition"
              aria-label={micOn ? "Mute mikrofon" : "Unmute mikrofon"}
            >
              {micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </button>
          </div>
        ) : null}
      </div>

      {/* Aksi siaran */}
      {camOn ? (
        <div className="mt-4 flex flex-col items-center gap-2">
          {pubState !== "live" ? (
            <button
              type="button"
              onClick={startPublish}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Menyambungkan…
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" /> Mulai Siaran
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopPublish}
              className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-moki-surface border border-moki-line text-moki-text text-sm font-semibold hover:bg-moki-bg transition"
            >
              <Square className="w-4 h-4" /> Hentikan Siaran
            </button>
          )}
          <p className="text-[11px] text-moki-mute">
            {pubState === "live"
              ? "Kamu sedang live — penonton masuk lewat halaman Live."
              : pubState === "connecting"
                ? "Menyambungkan ke server media…"
                : "Video & suara perangkat ini disiarkan langsung, tanpa aplikasi tambahan."}
          </p>
        </div>
      ) : null}

      {/* Error */}
      {error ? (
        <div className="mt-3 flex items-start gap-2 bg-moki-surface border border-moki-line rounded-lg px-3 py-2">
          <AlertTriangle className="w-4 h-4 text-moki-accent shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs text-moki-text leading-relaxed flex-1">{error}</p>
          {pubState === "error" && camOn ? (
            <button
              type="button"
              onClick={startPublish}
              className="text-xs font-semibold text-moki-accent shrink-0"
            >
              Coba lagi
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
