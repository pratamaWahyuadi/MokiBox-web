"use client";

import { create } from "zustand";

/**
 * Dialog ajakan login untuk tamu (lihat components/auth/LoginPrompt.jsx).
 * `prompt` = { message, returnTo } atau null kalau tertutup.
 */
export const useLoginPrompt = create((set) => ({
  prompt: null,
  ask: (prompt) => set({ prompt }),
  close: () => set({ prompt: null }),
}));
