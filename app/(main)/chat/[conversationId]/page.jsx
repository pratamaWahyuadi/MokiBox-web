"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, MessageCircle, RefreshCw, Send, ShieldCheck } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useDmSync } from "@/hooks/useDmSync.js";
import Avatar from "@/components/common/Avatar.jsx";
import Spinner from "@/components/common/Spinner.jsx";
import ErrorState from "@/components/common/ErrorState.jsx";
import { profileHref } from "@/lib/paths.js";

export default function ConversationPage({ params }) {
  const router = useRouter();
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const conversationId = params?.conversationId || "";
  const { conversation, requests, messages, busy, syncError, storageWarning, refreshLocal, send, retry, acceptRequest, declineRequest } = useDmSync(currentUserId, { peerId: conversationId });
  const [peer, setPeer] = useState(null);
  const [peerLoading, setPeerLoading] = useState(true);
  const [peerError, setPeerError] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const inputRef = useRef(null);
  const bottomRef = useRef(null);
  const wasFocusedRef = useRef(false);
  // Simpan profil dari state lokal di ref agar loadPeer tidak berubah
  // identitas setiap poll 5 detik (state lokal selalu objek baru).
  const cachedPeerRef = useRef(null);
  if (conversation?.user) cachedPeerRef.current = conversation.user;

  const loadPeer = useCallback(async () => {
    if (!conversationId) return;
    setPeerLoading(true);
    setPeerError(null);
    const cached = cachedPeerRef.current;
    if (cached) setPeer(cached);
    try {
      const res = await api.getUserByIdOrUsername(conversationId);
      setPeer(res?.data || cached || null);
    } catch (err) {
      if (!cached) setPeerError(err);
      setPeer(cached || null);
    } finally {
      setPeerLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    loadPeer();
  }, [loadPeer]);

  useEffect(() => {
    refreshLocal();
  }, [refreshLocal]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length]);

  const pendingRequest = requests.find((r) => r.user?.id === conversationId) || null;

  const orderedMessages = useMemo(() => [...messages].sort((a, b) => Date.parse(a.created_at || 0) - Date.parse(b.created_at || 0)), [messages]);

  const handleSend = async (e) => {
    e?.preventDefault?.();
    const content = input.trim();
    if (!content || sending || !peer) return;
    wasFocusedRef.current = document.activeElement === inputRef.current;
    setSending(true);
    setSendError(null);
    setInput("");
    try {
      await send(peer, content);
      refreshLocal();
      if (wasFocusedRef.current) inputRef.current?.focus();
    } catch (err) {
      setSendError(err?.message || "Pesan gagal dikirim.");
      setInput(content);
      refreshLocal();
    } finally {
      setSending(false);
    }
  };

  if (peerLoading && !peer) {
    return <div className="h-full flex items-center justify-center bg-moki-bg"><Spinner size={24} /></div>;
  }
  if (peerError && !peer) {
    return <div className="h-full flex flex-col bg-moki-bg"><div className="p-3"><button type="button" onClick={() => router.push("/chat")} className="inline-flex items-center gap-2 text-sm"><ArrowLeft className="w-4 h-4" /> Chat</button></div><div className="px-4"><ErrorState error={peerError} onRetry={loadPeer} title="Pengguna tidak ditemukan" /></div></div>;
  }

  return (
    <div className="h-full flex flex-col bg-moki-bg text-moki-text">
      <header className="sticky top-0 z-10 bg-moki-bg/95 backdrop-blur border-b border-moki-line px-3 py-2 flex items-center gap-2">
        <button type="button" onClick={() => router.push("/chat")} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface" aria-label="Kembali ke daftar chat"><ArrowLeft className="w-5 h-5" /></button>
        {peer ? <button type="button" onClick={() => router.push(profileHref(peer))} className="flex items-center gap-2 min-w-0 text-left"><Avatar src={peer.avatar_url} alt={peer.display_name} size={34} /><span className="min-w-0"><span className="block text-sm font-semibold truncate">{peer.display_name || peer.username}</span><span className="block text-[11px] text-moki-mute truncate">@{peer.username}</span></span></button> : <span className="text-sm font-semibold">Percakapan</span>}
        <button type="button" onClick={() => setShowDetails((v) => !v)} className="ml-auto inline-flex items-center gap-1 text-[10px] text-moki-mute rounded-full px-2 py-1 hover:bg-moki-surface" aria-expanded={showDetails}><ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Info</button>
      </header>

      {showDetails ? <div className="px-4 py-2 text-[11px] text-moki-mute border-b border-moki-line bg-moki-surface/40">Chat teks lewat server MokiBox. Pesan pertama ke seseorang menjadi permintaan yang harus disetujui penerima sebelum percakapan berlanjut.</div> : null}

      {pendingRequest ? (
        <div className="px-4 py-2 border-b border-moki-line bg-moki-surface/60 flex items-center gap-2 text-xs">
          <span className="flex-1">Orang ini ingin mengirim pesan kepadamu.</span>
          <button type="button" onClick={() => acceptRequest(pendingRequest.room_id).catch((e) => setSendError(e?.message || "Gagal menerima."))} className="rounded-full bg-moki-accent text-moki-bg px-3 py-1 font-semibold">Terima</button>
          <button type="button" onClick={() => declineRequest(pendingRequest.room_id).then(() => router.push("/chat")).catch(() => {})} className="rounded-full border border-moki-line px-3 py-1">Tolak</button>
        </div>
      ) : null}

      <div className="flex-1 overflow-y-auto px-3 py-3">
        {busy && orderedMessages.length === 0 && !syncError ? <div className="flex justify-center py-16"><Spinner size={24} /></div> : syncError && orderedMessages.length === 0 ? <ErrorState error={syncError} onRetry={retry} title="Gagal menyinkronkan pesan" /> : orderedMessages.length ? (
          <ul className="flex flex-col gap-2">
            {orderedMessages.map((message) => {
              const mine = message.sender_id === currentUserId;
              return <li key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}><div className={`max-w-[82%] px-3 py-2 rounded-2xl text-sm ${mine ? "bg-moki-accent text-moki-bg rounded-br-sm" : "bg-moki-surface text-moki-text rounded-bl-sm"}`}><p className="break-words whitespace-pre-wrap">{message.content}</p><span className={`flex items-center justify-end gap-1 text-[10px] mt-0.5 ${mine ? "text-moki-bg/70" : "text-moki-mute"}`}>{message.status === "sending" ? "Mengirim…" : message.status === "failed" ? <button type="button" title={message.error || "Kirim gagal"} onClick={() => { setInput(message.content); inputRef.current?.focus(); }} className="underline">Gagal — coba lagi</button> : formatTime(message.created_at)}</span></div></li>;
            })}
          </ul>
        ) : <div className="h-full flex flex-col items-center justify-center text-moki-mute text-center px-6"><MessageCircle className="w-9 h-9 mb-3 opacity-60" /><p className="text-sm font-medium text-moki-text">Mulai percakapan</p><p className="text-xs mt-1">Pesan pertamamu akan menjadi permintaan yang perlu disetujui penerima.</p></div>}
        <div ref={bottomRef} />
      </div>

      {sendError ? <div role="status" className="px-4 py-2 text-xs text-moki-accent border-t border-moki-line">{sendError}</div> : null}
      {storageWarning ? <div role="status" className="px-4 py-2 text-[11px] text-amber-600 border-t border-moki-line bg-moki-surface/60">{storageWarning}</div> : null}
      {/* pr-14 di mobile memberi ruang untuk ThemeToggle mengambang
          (fixed bottom-20 right-3) agar tidak menutupi tombol kirim. */}
      <form onSubmit={handleSend} className="border-t border-moki-line pl-3 pr-14 py-2 flex items-end gap-2 bg-moki-bg md:px-3">
        <textarea ref={inputRef} value={input} onChange={(e) => { setInput(e.target.value); setSendError(null); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(e); } }} maxLength={4000} rows={1} disabled={!peer || sending} placeholder="Tulis pesan…" className="flex-1 max-h-32 resize-y bg-moki-surface border border-moki-line rounded-2xl px-3 py-2.5 text-sm text-moki-text placeholder:text-moki-mute focus:outline-none focus:border-moki-accent disabled:opacity-60" />
        <button type="submit" disabled={sending || !input.trim() || !peer} className="w-10 h-10 shrink-0 rounded-full bg-moki-accent text-moki-bg flex items-center justify-center disabled:opacity-50 hover:brightness-110" aria-label="Kirim pesan">{sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}</button>
      </form>
      {syncError && orderedMessages.length > 0 ? <button type="button" onClick={retry} className="absolute bottom-16 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1 rounded-full bg-moki-surface border border-moki-line px-3 py-1.5 text-xs shadow"><RefreshCw className="w-3 h-3" /> Sinkronisasi terganggu</button> : null}
    </div>
  );
}

function formatTime(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}
