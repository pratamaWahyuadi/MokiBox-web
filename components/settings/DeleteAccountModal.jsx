"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useT } from "@/hooks/useT";
import Button from "@/components/common/Button.jsx";
import { ApiError } from "@/lib/apiError.js";

/**
 * Modal hapus akun permanen (DELETE /api/users/me).
 * Konfirmasi wajib mengetik kata konfirmasi locale (HAPUS/DELETE).
 * Sukses -> logout() (end-session Zitadel).
 */
export default function DeleteAccountModal({ onClose }) {
  const t = useT();
  const logout = useAuthStore((s) => s.logout);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const confirmWord = t("deleteAccount.confirmWord");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !deleting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, deleting]);

  const handleDelete = async () => {
    if (deleting || confirmText !== confirmWord) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteMe();
      // Akun terhapus — akhiri sesi lokal + redirect login/end-session.
      logout();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? `[${err.code}] ${err.message}`
          : t("deleteAccount.failed")
      );
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      onClick={() => {
        if (!deleting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t("deleteAccount.title")}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-moki-surface border border-moki-line rounded-2xl p-5 shadow-xl"
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-moki-text flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-500" aria-hidden="true" />
            {t("deleteAccount.title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label={t("modal.close")}
            className="w-8 h-8 rounded-full hover:bg-moki-bg/60 flex items-center justify-center text-moki-mute disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-moki-mute leading-relaxed">
          {t("deleteAccount.body")}
        </p>
        <p className="mt-2 text-[11px] text-moki-mute leading-relaxed">
          {t("deleteAccount.zitadelNote")}
        </p>

        <label htmlFor="settings-delete-confirm" className="block text-xs text-moki-mute mt-4 mb-1">
          {t("deleteAccount.confirmLabel", { word: confirmWord })}
        </label>
        <input
          id="settings-delete-confirm"
          type="text"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder={confirmWord}
          autoFocus
          disabled={deleting}
          className="w-full bg-moki-bg border border-moki-line rounded-lg px-3 py-2 text-sm text-moki-text focus:outline-none focus:border-moki-accent disabled:opacity-60"
        />

        {error ? <p className="mt-2 text-xs text-red-500">{error}</p> : null}

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={handleDelete}
            disabled={confirmText !== confirmWord || deleting}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            {deleting
              ? t("deleteAccount.deleting")
              : t("deleteAccount.deleteButton")}
          </button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={onClose}
            disabled={deleting}
          >
            {t("modal.cancel")}
          </Button>
        </div>
      </div>
    </div>
  );
}
