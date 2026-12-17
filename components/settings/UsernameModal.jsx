"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useT } from "@/hooks/useT";
import Button from "@/components/common/Button.jsx";
import { ApiError } from "@/lib/apiError.js";

/**
 * Modal ganti username.
 * - Validasi lokal: 3–30 karakter, huruf kecil/angka/titik/underscore.
 * - Cooldown & username terpakai diserahkan ke API (error ditampilkan apa adanya).
 * - Sukses: `useAuthStore.me.username` ikut diperbarui.
 */
export default function UsernameModal({ user, onClose }) {
  const t = useT();
  const [username, setUsername] = useState(user?.username || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    const next = username.trim().toLowerCase();
    setError(null);
    if (next === (user?.username || "").toLowerCase()) {
      setError(t("username.unchanged"));
      return;
    }
    if (!/^[a-z0-9._]{3,30}$/.test(next)) {
      setError(t("username.invalid"));
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateUsername(next);
      const saved = res?.data || {};
      const savedUsername = saved.username || next;
      useAuthStore.setState((state) => ({
        me: { ...(state.me || {}), username: savedUsername },
      }));
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? `[${err.code}] ${err.message}`
          : t("username.failed")
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      onClick={() => {
        if (!saving) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t("username.title")}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-moki-surface border border-moki-line rounded-2xl p-5 shadow-xl"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-moki-text">{t("username.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t("modal.close")}
            className="w-8 h-8 rounded-full hover:bg-moki-bg/60 flex items-center justify-center text-moki-mute disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <label htmlFor="settings-username" className="block text-xs text-moki-mute mb-1">
          Username
        </label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-moki-mute">@</span>
          <input
            id="settings-username"
            type="text"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setError(null);
            }}
            maxLength={30}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="flex-1 min-w-0 bg-moki-bg border border-moki-line rounded-lg px-3 py-2 text-sm text-moki-text focus:outline-none focus:border-moki-accent"
          />
        </div>
        <p className="mt-1 text-[11px] text-moki-mute leading-relaxed">
          {t("username.hint")}
        </p>

        {error ? <p className="mt-2 text-xs text-moki-accent">{error}</p> : null}

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={onClose} disabled={saving}>
            {t("modal.cancel")}
          </Button>
          <Button type="submit" loading={saving}>
            {t("username.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
