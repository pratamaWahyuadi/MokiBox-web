"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Radio, RefreshCw, ArrowLeft, PlayCircle } from "lucide-react";
import api from "@/lib/api";
import Avatar from "@/components/common/Avatar.jsx";
import ErrorState from "@/components/common/ErrorState.jsx";
import Button from "@/components/common/Button.jsx";

/**
 * Halaman Live — daftar live stream (hub viewer).
 * - Mobile: list vertikal kartu.
 * - Desktop: grid 2 kolom.
 * - Stream ended tampil redup + badge replay kalau ada replay_url.
 */
export default function LivePage() {
  const router = useRouter();
  const [streams, setStreams] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStreams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listLiveStreams({ include_ended: true, limit: 50 });
      setStreams(extractStreams(res));
    } catch (err) {
      setError(err);
      setStreams(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStreams();
  }, [fetchStreams]);

  return (
    <div className="h-full overflow-y-auto bg-moki-bg text-moki-text">
      <header className="sticky top-0 z-10 bg-moki-bg/95 backdrop-blur border-b border-moki-line">
        <div className="max-w-3xl mx-auto flex items-center gap-3 px-4 h-12">
          <button
            type="button"
            onClick={() => router.push("/home")}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="flex-1 text-sm font-semibold flex items-center gap-2">
            <Radio className="w-4 h-4" /> Live
          </h1>
          <button
            type="button"
            onClick={fetchStreams}
            disabled={loading}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface disabled:opacity-50"
            aria-label="Muat ulang daftar live"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <Button size="sm" onClick={() => router.push("/live/go")}>
            Mulai Live
          </Button>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 pt-4 pb-24">
        {loading && streams === null ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-20 rounded-xl bg-moki-surface border border-moki-line animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <ErrorState error={error} onRetry={fetchStreams} title="Gagal memuat live" />
        ) : !streams || streams.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center text-moki-mute">
            <Radio className="w-10 h-10 mb-3 opacity-60" aria-hidden="true" />
            <p className="text-sm">Belum ada yang live.</p>
            <p className="text-xs mt-1">Coba muat ulang, atau mulai live sendiri.</p>
          </div>
        ) : (
          <ul className={loading ? "opacity-60" : ""}>
            {streams.map((s) => (
              <li key={s.id}>
                <StreamCard stream={s} onOpen={() => router.push(`/live/${s.id}`)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function StreamCard({ stream, onOpen }) {
  const ended = stream.status === "ended";
  const live = Boolean(stream.is_live) && !ended;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full flex items-center gap-3 py-3 border-b border-moki-line/60 text-left hover:bg-moki-surface/50 px-1 rounded transition ${
        ended ? "opacity-50" : ""
      }`}
    >
      <span className="relative shrink-0">
        <Avatar
          src={null}
          alt={stream.display_name || stream.username || "Host"}
          size={44}
        />
        {live ? (
          <span
            className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-moki-bg"
            aria-hidden="true"
          />
        ) : null}
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-2">
          {live ? (
            <span className="shrink-0 inline-flex items-center gap-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
              LIVE
            </span>
          ) : null}
          {ended && stream.replay_url ? (
            <span className="shrink-0 inline-flex items-center gap-1 bg-moki-surface border border-moki-line text-moki-text text-[10px] font-semibold px-1.5 py-0.5 rounded">
              <PlayCircle className="w-3 h-3" aria-hidden="true" />
              Replay
            </span>
          ) : null}
          <span className="text-sm font-semibold truncate">
            {stream.title || "Live tanpa judul"}
          </span>
        </span>
        <span className="block text-xs text-moki-mute mt-1 truncate">
          @{stream.username || stream.host_user_id}
          {stream.display_name ? ` · ${stream.display_name}` : ""}
        </span>
        <span className="block text-xs text-moki-mute mt-0.5">
          {relativeTime(stream.created_at)} · {ended ? "Berakhir" : "Sedang live"}
        </span>
      </span>
    </button>
  );
}

/** Normalisasi balasan list stream — bisa {data:{streams:[...]}} atau {streams:[...]}. */
function extractStreams(res) {
  const d = res?.data ?? res ?? {};
  return Array.isArray(d?.streams) ? d.streams : Array.isArray(d) ? d : [];
}

/** Waktu relatif singkat, mis. "5 menit lalu". */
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
