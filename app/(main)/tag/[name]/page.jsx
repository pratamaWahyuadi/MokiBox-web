"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Play, Video, Hash } from "lucide-react";
import api from "@/lib/api";
import { ApiError } from "@/lib/apiError.js";
import { videoHref } from "@/lib/paths.js";
import { useT } from "@/hooks/useT";
import Spinner from "@/components/common/Spinner.jsx";
import ErrorState from "@/components/common/ErrorState.jsx";

const PAGE_SIZE = 24;

function decodeName(raw) {
  let s = String(raw || "");
  try {
    s = decodeURIComponent(s);
  } catch {
    // pakai apa adanya
  }
  return s.replace(/^#+/, "").toLowerCase();
}

/** Halaman hashtag: header #nama + jumlah video, grid video, load more via cursor. */
export default function HashtagPage() {
  const t = useT();
  const router = useRouter();
  const params = useParams();
  const name = decodeName(params?.name);

  const [meta, setMeta] = useState(null);
  const [videos, setVideos] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const sentinelRef = useRef(null);
  const busyRef = useRef(false);

  const loadFirst = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    setVideos([]);
    setMeta(null);
    busyRef.current = true;
    try {
      const [m, v] = await Promise.all([
        api.getHashtag(name),
        api.getHashtagVideos(name, { limit: PAGE_SIZE }),
      ]);
      setMeta(m?.data || { name, videos_count: 0 });
      setVideos(v?.data || []);
      const next = v?.pagination?.next_cursor ?? null;
      setCursor(next);
      setHasMore(Boolean(next));
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.code === "NOT_FOUND")) {
        setNotFound(true);
      } else {
        setError(err);
      }
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }, [name]);

  useEffect(() => {
    loadFirst();
  }, [loadFirst]);

  const loadMore = useCallback(async () => {
    if (busyRef.current || !hasMore || !cursor) return;
    busyRef.current = true;
    setLoadingMore(true);
    try {
      const v = await api.getHashtagVideos(name, { limit: PAGE_SIZE, cursor });
      const list = v?.data || [];
      setVideos((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...list.filter((x) => !seen.has(x.id))];
      });
      const next = v?.pagination?.next_cursor ?? null;
      setCursor(next);
      setHasMore(Boolean(next));
    } catch (err) {
      setError(err);
    } finally {
      busyRef.current = false;
      setLoadingMore(false);
    }
  }, [name, cursor, hasMore]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return undefined;
    const obs = new IntersectionObserver((e) => e[0]?.isIntersecting && loadMore(), {
      rootMargin: "300px",
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loadMore]);

  return (
    <div className="h-full overflow-y-auto bg-moki-bg text-moki-text">
      <div className="max-w-2xl mx-auto px-4 py-4 pb-24">
        <header className="flex items-center gap-3 mb-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface"
            aria-label={t("hashtag.back")}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-bold truncate">#{meta?.name || name}</h1>
            {meta ? (
              <p className="text-xs text-moki-mute">
                {t("hashtag.videosCount", { count: meta.videos_count ?? videos.length })}
              </p>
            ) : null}
          </div>
        </header>

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size={24} />
          </div>
        ) : notFound ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-moki-mute">
            <Hash className="w-10 h-10 mb-3 opacity-60" />
            <p className="text-sm">{t("hashtag.notFound", { name })}</p>
          </div>
        ) : error && videos.length === 0 ? (
          <ErrorState error={error} onRetry={loadFirst} title={t("hashtag.loadFailed")} />
        ) : videos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-moki-mute">
            <Video className="w-10 h-10 mb-3 opacity-60" />
            <p className="text-sm">{t("hashtag.empty")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-1">
            {videos.map((v) => {
              const notReady = v.status && v.status !== "READY";
              const inner = (
                <>
                  {v.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={v.thumbnail_url}
                      alt={v.title || "thumbnail"}
                      className={`w-full h-full object-cover group-hover:scale-105 transition-transform ${notReady ? "opacity-40" : ""}`}
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-moki-mute">
                      <Video className="w-6 h-6" />
                    </div>
                  )}
                  {notReady ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[10px] text-white font-semibold text-center px-1">
                      {t("hashtag.processing")}
                    </span>
                  ) : (
                    <span className="absolute bottom-1 left-1 flex items-center gap-1 text-[11px] text-white font-semibold drop-shadow">
                      <Play className="w-3 h-3 fill-white" />
                      {formatCount(v.views_count || 0)}
                    </span>
                  )}
                </>
              );
              const cls = "relative block aspect-[3/4] bg-moki-surface overflow-hidden group";
              return notReady || !v.user ? (
                <div key={v.id} className={cls}>
                  {inner}
                </div>
              ) : (
                <Link
                  key={v.id}
                  href={videoHref(v.user, v.id)}
                  className={cls}
                  aria-label={v.title || `Video ${v.id}`}
                >
                  {inner}
                </Link>
              );
            })}
          </div>
        )}

        {loadingMore ? (
          <div className="flex justify-center py-6 text-moki-mute">
            <Spinner size={20} />
          </div>
        ) : hasMore && videos.length > 0 ? (
          <div ref={sentinelRef} className="flex justify-center py-6">
            <button
              type="button"
              onClick={loadMore}
              className="px-4 py-2 rounded-full border border-moki-line text-sm hover:bg-moki-surface"
            >
              {t("hashtag.loadMore")}
            </button>
          </div>
        ) : null}
        {error && videos.length > 0 ? (
          <p className="text-center text-xs text-moki-accent">{error.message}</p>
        ) : null}
      </div>
    </div>
  );
}

function formatCount(n) {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}
