"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Upload, Radio, Tv, X } from "lucide-react";

/**
 * CreateMenu — bottom sheet dari tombol "+" di BottomNav (mobile saja).
 * Berisi aksi "buat": Upload video, Mulai Live, dan pintasan Tonton Live.
 * Pola overlay/panel sama dengan CommentDrawer (fixed + z-50, tanpa portal).
 *
 * Props:
 * - open: boolean
 * - onClose: () => void
 */
export default function CreateMenu({ open, onClose }) {
  const router = useRouter();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const go = (href) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buat"
        className="absolute left-0 right-0 bottom-0 bg-moki-surface border-t border-moki-line rounded-t-2xl shadow-xl p-4 pb-6"
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-moki-text">Buat</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-8 h-8 rounded-full hover:bg-moki-bg/60 flex items-center justify-center text-moki-mute"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <ul className="flex flex-col gap-2">
          <li>
            <button
              type="button"
              onClick={() => go("/upload")}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-moki-line bg-moki-bg hover:bg-moki-surface/70 transition text-left"
            >
              <span className="w-10 h-10 rounded-full bg-moki-surface border border-moki-line flex items-center justify-center text-moki-accent shrink-0">
                <Upload className="w-5 h-5" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-moki-text">Upload video</span>
                <span className="block text-xs text-moki-mute">Bagikan video pendek</span>
              </span>
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => go("/live/go")}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-moki-line bg-moki-bg hover:bg-moki-surface/70 transition text-left"
            >
              <span className="w-10 h-10 rounded-full bg-moki-surface border border-moki-line flex items-center justify-center text-moki-accent shrink-0">
                <Radio className="w-5 h-5" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-moki-text">Mulai Live</span>
                <span className="block text-xs text-moki-mute">Siaran langsung dari kamera</span>
              </span>
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => go("/live")}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-moki-line bg-moki-bg hover:bg-moki-surface/70 transition text-left"
            >
              <span className="w-10 h-10 rounded-full bg-moki-surface border border-moki-line flex items-center justify-center text-moki-accent shrink-0">
                <Tv className="w-5 h-5" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-moki-text">Tonton Live</span>
                <span className="block text-xs text-moki-mute">Lihat yang sedang live sekarang</span>
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
