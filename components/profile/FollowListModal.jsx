"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Users, X } from "lucide-react";
import api from "@/lib/api";
import Avatar from "@/components/common/Avatar.jsx";
import Spinner from "@/components/common/Spinner.jsx";
import { ApiError } from "@/lib/apiError.js";

/**
 * FollowListModal — daftar Followers/Following (modal, cursor pagination).
 * Dipakai dari halaman profil saat angka Following/Followers diketuk.
 *
 * Props:
 * - userId: id user pemilik daftar
 * - initialTab: "followers" | "following"
 * - onClose: () => void
 * - onOpenProfile: (user) => void
 */
export default function FollowListModal({ userId, initialTab = "followers", onClose, onOpenProfile }) {
  const [tab, setTab] = useState(initialTab);
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // reqRef mencegah hasil fetch tab lama menimpa tab baru (race).
  const reqRef = useRef(0);

  const load = useCallback(
    async ({ reset = false } = {}) => {
      if (!userId) return;
      if (!reset && (!hasMore || loading)) return;
      const reqId = ++reqRef.current;
      setLoading(true);
      setError(null);
      try {
        const fn = tab === "followers" ? api.getFollowers : api.getFollowing;
        const res = await fn(userId, { cursor: reset ? null : cursor, limit: 30 });
        if (reqRef.current !== reqId) return;
        // Backend mengembalikan [{ user: UserSummary, created_at }]; ratakan ke user.
        const next = (res?.data || []).map((it) => it?.user || it).filter((u) => u && u.id);
        setItems((prev) => (reset ? next : [...prev, ...next]));
        const nextCursor = res?.pagination?.next_cursor ?? null;
        setCursor(nextCursor);
        setHasMore(Boolean(nextCursor));
      } catch (err) {
        if (reqRef.current === reqId) setError(err);
      } finally {
        if (reqRef.current === reqId) setLoading(false);
      }
    },
    [userId, tab, cursor, hasMore, loading]
  );

  // Reset + muat ulang saat tab berganti.
  useEffect(() => {
    load({ reset: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, tab]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const switchTab = (next) => {
    if (next === tab) return;
    setTab(next);
    setItems([]);
    setCursor(null);
    setHasMore(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={tab === "followers" ? "Followers" : "Following"}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[75vh] bg-moki-surface border border-moki-line rounded-2xl shadow-xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-moki-line">
          <h2 className="text-sm font-semibold text-moki-text">
            {tab === "followers" ? "Followers" : "Following"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-8 h-8 rounded-full hover:bg-moki-bg/60 flex items-center justify-center text-moki-mute"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-moki-line">
          <TabButton
            active={tab === "followers"}
            onClick={() => switchTab("followers")}
            label="Followers"
          />
          <TabButton
            active={tab === "following"}
            onClick={() => switchTab("following")}
            label="Following"
          />
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-2">
          {loading && items.length === 0 ? (
            <div className="flex justify-center py-10">
              <Spinner size={20} />
            </div>
          ) : error && items.length === 0 ? (
            <div className="text-center text-xs text-moki-accent py-8">
              <p>
                {error instanceof ApiError
                  ? `[${error.code}] ${error.message}`
                  : "Gagal memuat daftar."}
              </p>
              <button type="button" onClick={() => load({ reset: true })} className="mt-2 underline">
                Coba lagi
              </button>
            </div>
          ) : !loading && items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-moki-mute">
              <Users className="w-8 h-8 mb-2 opacity-60" aria-hidden="true" />
              <p className="text-sm">
                {tab === "followers" ? "Belum ada followers." : "Belum mem-follow siapa pun."}
              </p>
            </div>
          ) : (
            <ul>
              {items.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof onOpenProfile === "function") onOpenProfile(u);
                    }}
                    className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-moki-bg/60 transition text-left"
                  >
                    <Avatar src={u.avatar_url} alt={u.display_name || u.username} size={40} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-moki-text truncate">
                        {u.display_name || u.username}
                      </span>
                      <span className="block text-xs text-moki-mute truncate">
                        @{u.username}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {loading && items.length > 0 ? (
            <div className="flex justify-center py-4">
              <Spinner size={18} />
            </div>
          ) : hasMore && items.length > 0 ? (
            <div className="flex justify-center py-3">
              <button
                type="button"
                onClick={() => load()}
                className="text-sm text-moki-mute hover:text-moki-text underline"
              >
                Muat lebih
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function TabButton({ active, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 py-2.5 text-sm font-semibold border-b-2 transition ${
        active
          ? "text-moki-text border-moki-accent"
          : "text-moki-mute border-transparent hover:text-moki-text"
      }`}
    >
      {label}
    </button>
  );
}
