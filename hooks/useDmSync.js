"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getDmClient } from "@/lib/dm/client.js";
import {
  getConversationMessages,
  getConversation,
  listConversationSummaries,
  markRead,
  saveDmState,
} from "@/lib/dm/store.js";

const POLL_INTERVAL_MS = 5000;

export function useDmSync(userId, { peerId = null, active = true } = {}) {
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [conversation, setConversation] = useState(null);
  const [busy, setBusy] = useState(true);
  const [syncError, setSyncError] = useState(null);
  const [storageWarning, setStorageWarning] = useState(null);
  const clientRef = useRef(null);
  const aliveRef = useRef(true);
  const busyRef = useRef(false);

  const refreshLocal = useCallback(() => {
    if (!userId) return;
    const client = clientRef.current || getDmClient(userId);
    clientRef.current = client;
    // State klien sudah ter-hidrasi dari IndexedDB saat initialize().
    const state = client.getState?.();
    if (!state) return;
    if (peerId) {
      if (markRead(state, peerId)) saveDmState(userId, state);
      setConversation(getConversation(state, peerId));
      setMessages([...getConversationMessages(state, peerId)]);
    }
    setConversations(listConversationSummaries(state));
    const warning = client.getStorageError?.();
    setStorageWarning(warning || null);
  }, [userId, peerId]);

  const sync = useCallback(async () => {
    if (!userId || !active) return;
    if (busyRef.current) return;
    busyRef.current = true;
    setSyncError(null);
    try {
      const client = getDmClient(userId);
      clientRef.current = client;
      await client.initialize();
      await client.syncInbox();
      if (!aliveRef.current) return;
      refreshLocal();
    } catch (err) {
      if (!aliveRef.current) return;
      if (err?.code === "DM_STORAGE_FULL") {
        setStorageWarning(err.message || "Penyimpanan perangkat penuh.");
      } else {
        setSyncError(err);
      }
    } finally {
      busyRef.current = false;
      if (aliveRef.current) setBusy(false);
    }
  }, [userId, active, refreshLocal]);

  useEffect(() => {
    aliveRef.current = true;
    setBusy(true);
    busyRef.current = false;
    refreshLocal();
    if (!active || !userId) {
      setBusy(false);
      return () => {
        aliveRef.current = false;
      };
    }

    sync();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") sync();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(`mokibox-dm-${userId}`) : null;
    const onBroadcast = () => {
      const client = getDmClient(userId);
      const run = async () => {
        // Tab lain menulis riwayat ke IndexedDB; muat ulang agar UI ikut.
        if (client.getState?.()) await client.reloadPersisted();
        if (aliveRef.current) refreshLocal();
      };
      run().catch(() => {});
    };
    channel?.addEventListener("message", onBroadcast);

    return () => {
      aliveRef.current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      channel?.removeEventListener("message", onBroadcast);
      channel?.close();
    };
  }, [active, userId, sync, refreshLocal]);

  const send = useCallback(async (peer, content) => {
    if (!userId) throw new Error("Sesi pengguna belum siap.");
    const client = clientRef.current || getDmClient(userId);
    clientRef.current = client;
    await client.sendMessage(peer, content);
    refreshLocal();
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(`mokibox-dm-${userId}`);
      channel.postMessage({ type: "updated" });
      channel.close();
    }
  }, [userId, refreshLocal]);

  const retry = useCallback(async () => {
    if (!userId) return;
    const client = getDmClient(userId);
    if (client.isStale()) {
      try {
        await client.reconnect();
      } catch (err) {
        if (aliveRef.current) setSyncError(err);
        return;
      }
    }
    await sync();
  }, [userId, sync]);

  return { conversations, messages, conversation, busy, syncError, storageWarning, refreshLocal, send, retry };
}
