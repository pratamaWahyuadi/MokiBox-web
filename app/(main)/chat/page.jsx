"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, MessageCircle, Plus, Search, ShieldCheck } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";
import { useDmSync } from "@/hooks/useDmSync.js";
import Avatar from "@/components/common/Avatar.jsx";
import Spinner from "@/components/common/Spinner.jsx";
import ErrorState from "@/components/common/ErrorState.jsx";
import NotificationDrawer from "@/components/notif/NotificationDrawer.jsx";

export default function ChatPage() {
  const router = useRouter();
  const me = useAuthStore((s) => s.me);
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const unread = useUnreadNotifications();
  const { conversations, requests, busy, syncError, storageWarning, retry, acceptRequest, declineRequest } = useDmSync(currentUserId);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  useEffect(() => {
    if (!searchOpen) {
      setQuery("");
      setResults([]);
      setSearchError(null);
      return undefined;
    }
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError(null);
      return undefined;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await api.searchUsers(term);
        if (alive) setResults((res?.data || []).filter((u) => u.id !== currentUserId));
      } catch (err) {
        if (alive) setSearchError(err);
      } finally {
        if (alive) setSearching(false);
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, searchOpen, currentUserId]);

  const items = useMemo(() => conversations, [conversations]);
  const startConversation = (user) => router.push(`/chat/${encodeURIComponent(user.id)}`);

  return (
    <div className="h-full overflow-y-auto bg-moki-bg text-moki-text">
      <header className="sticky top-0 z-10 bg-moki-bg/95 backdrop-blur border-b border-moki-line px-4 py-3 flex items-center justify-between">
        <h1 className="text-base font-bold flex items-center gap-2">
          <MessageCircle className="w-5 h-5" /> Chat
          
        </h1>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setSearchOpen((v) => !v)} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface" aria-label="Cari pengguna untuk chat">
            {searchOpen ? <Plus className="w-5 h-5 rotate-45" /> : <Search className="w-5 h-5" />}
          </button>
          <button type="button" onClick={() => setNotifOpen(true)} className="relative w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface" aria-label={`Notifikasi${unread ? ` (${unread} belum dibaca)` : ""}`}>
            <Bell className="w-5 h-5" />
            {unread > 0 ? <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-moki-accent border-2 border-moki-bg" /> : null}
          </button>
        </div>
      </header>

      {searchOpen ? (
        <section className="sticky top-[57px] z-[9] bg-moki-bg border-b border-moki-line px-4 py-3">
          <label className="sr-only" htmlFor="chat-search">Cari nama pengguna</label>
          <input id="chat-search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari orang untuk mulai chat…" className="w-full bg-moki-surface border border-moki-line rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-moki-accent" />
          {query.trim().length >= 2 ? (
            <div className="mt-2 max-h-64 overflow-y-auto">
              {searching ? <div className="flex justify-center py-4"><Spinner size={20} /></div> : searchError ? <p className="text-xs text-moki-accent py-2">{searchError.message || "Pencarian gagal."}</p> : results.length ? (
                <ul>{results.map((user) => <li key={user.id}><button type="button" onClick={() => startConversation(user)} className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-moki-surface text-left"><Avatar src={user.avatar_url} alt={user.display_name || user.username} size={38} /><span className="min-w-0"><span className="block text-sm font-semibold truncate">{user.display_name || user.username}</span><span className="block text-xs text-moki-mute truncate">@{user.username}</span></span></button></li>)}</ul>
              ) : <p className="text-xs text-moki-mute py-2">Tidak ada pengguna ditemukan.</p>}
            </div>
          ) : <p className="text-[11px] text-moki-mute mt-2">Masukkan minimal 2 karakter.</p>}
        </section>
      ) : null}

      <div className="max-w-2xl mx-auto">
        {requests.length > 0 ? (
          <section aria-label="Permintaan pesan" className="border-b border-moki-line">
            <h2 className="px-4 pt-3 pb-1 text-xs font-semibold text-moki-mute">Permintaan pesan ({requests.length})</h2>
            <ul>
              {requests.map((r) => (
                <li key={r.room_id} className="flex items-center gap-3 px-4 py-2">
                  <Avatar src={r.user.avatar_url} alt={r.user.display_name} size={40} />
                  <span className="flex-1 min-w-0"><span className="block text-sm font-semibold truncate">{r.user.display_name}</span><span className="block text-xs text-moki-mute truncate">@{r.user.username} ingin mengirim pesan</span></span>
                  <button type="button" onClick={() => acceptRequest(r.room_id).catch(() => {})} className="rounded-full bg-moki-accent text-moki-bg px-3 py-1 text-xs font-semibold">Terima</button>
                  <button type="button" onClick={() => declineRequest(r.room_id).catch(() => {})} className="rounded-full border border-moki-line px-3 py-1 text-xs">Tolak</button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {busy && items.length === 0 && !syncError ? <div className="flex justify-center py-16"><Spinner size={24} /></div> : syncError && items.length === 0 ? (
          <div className="px-4 py-8"><ErrorState error={syncError} onRetry={retry} title="Gagal menyiapkan Chat" /></div>
        ) : items.length === 0 && requests.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-moki-mute text-center">
            <MessageCircle className="w-10 h-10 mb-3 opacity-60" />
            <p className="text-sm font-semibold text-moki-text">Belum ada percakapan</p>
            <p className="text-xs mt-1">Cari pengguna mana pun untuk memulai chat. Penerima akan diminta menyetujui pesanmu.</p>
            <button type="button" onClick={() => setSearchOpen(true)} className="mt-4 inline-flex items-center gap-2 rounded-full bg-moki-accent text-moki-bg px-4 py-2 text-sm font-semibold"><Plus className="w-4 h-4" /> Chat baru</button>
          </div>
        ) : (
          <ul>
            {items.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => router.push(`/chat/${encodeURIComponent(c.id)}`)} className="w-full flex items-center gap-3 px-4 py-3 border-b border-moki-line/60 hover:bg-moki-surface text-left">
                  <Avatar src={c.user.avatar_url} alt={c.user.display_name} size={44} />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-2"><span className="text-sm font-semibold truncate">{c.user.display_name}</span><span className="text-[11px] text-moki-mute ml-auto shrink-0">{formatRelative(c.updated_at)}</span></span>
                    <span className="block text-xs text-moki-mute truncate">{c.last_message ? `${c.last_message.sender_id === currentUserId ? "Kamu: " : ""}${c.last_message.content}` : `@${c.user.username}`}</span>
                  </span>
                  {c.unread_count > 0 ? <span className="min-w-5 h-5 px-1 rounded-full bg-moki-accent text-moki-bg text-[10px] font-bold flex items-center justify-center">{c.unread_count}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {storageWarning ? <div role="status" className="mx-4 mb-2 rounded-lg border border-moki-line bg-moki-surface/70 px-3 py-2 text-[11px] text-amber-600">{storageWarning}</div> : null}
      {syncError && items.length > 0 ? <div className="px-4 py-2 text-center"><button type="button" onClick={retry} className="text-xs text-moki-accent underline">Sinkronisasi bermasalah — coba lagi</button></div> : null}
      {me ? <p className="text-center text-[10px] text-moki-mute py-3">Chat MokiBox (teks saja).</p> : null}
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} onChanged={retry} />
    </div>
  );
}

function formatRelative(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "baru";
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}j`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}h`;
  return `${Math.floor(day / 7)}mgu`;
}
