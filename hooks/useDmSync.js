"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getMatrixChat } from "@/lib/dm/matrix.js";

const POLL_INTERVAL_MS = 4000;

/**
 * Hook chat berbasis Matrix (lihat lib/dm/matrix.js). Bentuk return
 * dipertahankan dari versi relay lama; ditambah `requests`, `acceptRequest`,
 * `declineRequest` untuk permintaan persetujuan pesan.
 */
export function useDmSync(userId, { peerId = null, active = true } = {}) {
  const [conversations, setConversations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [messages, setMessages] = useState([]);
  const [conversation, setConversation] = useState(null);
  const [busy, setBusy] = useState(true);
  const [syncError, setSyncError] = useState(null);
  const aliveRef = useRef(true);

  const refreshLocal = useCallback(() => {
    if (!userId) return;
    const chat = getMatrixChat(userId);
    setConversations(chat.getConversations());
    setRequests(chat.getRequests());
    if (peerId) {
      setConversation(chat.getConversation(peerId));
      setMessages(chat.getMessages(peerId));
      chat.markRead(peerId);
    }
  }, [userId, peerId]);

  const sync = useCallback(async () => {
    if (!userId || !active) return;
    try {
      await getMatrixChat(userId).sync();
      if (aliveRef.current) {
        setSyncError(null);
        refreshLocal();
      }
    } catch (err) {
      if (aliveRef.current) setSyncError(err);
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }, [userId, active, refreshLocal]);

  useEffect(() => {
    aliveRef.current = true;
    setBusy(true);
    refreshLocal();
    if (!active || !userId) {
      setBusy(false);
      return () => {
        aliveRef.current = false;
      };
    }
    const unsub = getMatrixChat(userId).onChange(() => {
      if (aliveRef.current) refreshLocal();
    });
    sync();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") sync();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      aliveRef.current = false;
      unsub();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, userId, sync, refreshLocal]);

  const send = useCallback(
    async (peer, content) => {
      if (!userId) throw new Error("Sesi pengguna belum siap.");
      await getMatrixChat(userId).sendMessage(peer, content);
      refreshLocal();
    },
    [userId, refreshLocal]
  );

  const acceptRequest = useCallback(
    async (roomId) => {
      await getMatrixChat(userId).acceptRequest(roomId);
      refreshLocal();
    },
    [userId, refreshLocal]
  );

  const declineRequest = useCallback(
    async (roomId) => {
      await getMatrixChat(userId).declineRequest(roomId);
      refreshLocal();
    },
    [userId, refreshLocal]
  );

  const retry = useCallback(async () => {
    setSyncError(null);
    await sync();
  }, [sync]);

  return {
    conversations,
    requests,
    messages,
    conversation,
    busy,
    syncError,
    storageWarning: null,
    refreshLocal,
    send,
    retry,
    acceptRequest,
    declineRequest,
  };
}
