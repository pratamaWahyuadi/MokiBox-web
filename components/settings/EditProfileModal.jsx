"use client";

import { useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useT } from "@/hooks/useT";
import Avatar from "@/components/common/Avatar.jsx";
import Button from "@/components/common/Button.jsx";
import { ApiError } from "@/lib/apiError.js";

/**
 * Modal edit profil: nama tampilan, bio, akun privat, dan avatar.
 * Avatar memakai alur upload-intent -> PUT presigned -> confirm.
 * Setelah simpan/upload, `useAuthStore.me` ikut disinkronkan supaya
 * Sidebar, header, dan halaman lain langsung memakai data terbaru.
 */
export default function EditProfileModal({ user, onClose, onSaved }) {
  const t = useT();
  const [displayName, setDisplayName] = useState(user?.display_name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [isPrivate, setIsPrivate] = useState(Boolean(user?.is_private));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleAvatarPick = async (e) => {
    const file = e.target.files?.[0];
    // Reset input supaya file yang sama bisa dipilih ulang setelah error.
    e.target.value = "";
    if (!file || avatarUploading) return;
    setAvatarError(null);
    if (!file.type?.startsWith("image/")) {
      setAvatarError(t("editProfile.imageOnly"));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError(t("editProfile.maxSize"));
      return;
    }
    setAvatarUploading(true);
    try {
      const up = await api.avatarUpload(file.type, file);
      if (!up?.ok) {
        throw new Error(
          t("editProfile.uploadFailed", { status: up?.status ?? "?" })
        );
      }
      // Avatar aktif di backend — ambil profil terbaru sekali, lalu sinkronkan
      // ke store (avatar di Sidebar ikut berubah) dan state modal.
      const fresh = await api.getMe();
      const nextUser = fresh?.data || null;
      if (!nextUser) {
        throw new Error(t("editProfile.profileLoadFailed"));
      }
      useAuthStore.setState({
        me: nextUser,
        currentUserId: nextUser.id || undefined,
      });
      setAvatarUrl(nextUser.avatar_url || avatarUrl);
      onSaved?.({ avatar_url: nextUser.avatar_url });
    } catch (err) {
      setAvatarError(
        err instanceof ApiError
          ? `[${err.code}] ${err.message}`
          : err?.message || t("editProfile.photoFailed")
      );
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    const payload = {
      display_name: displayName.trim(),
      bio: bio.trim(),
      is_private: isPrivate,
    };
    try {
      const res = await api.updateMe(payload);
      const next = res?.data || payload;
      // Sinkronkan store supaya nama/avatar di Sidebar & komponen lain ikut.
      useAuthStore.setState((state) => ({
        me: { ...(state.me || {}), ...next },
      }));
      onSaved?.(next);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? `[${err.code}] ${err.message}`
          : t("editProfile.saveFailed")
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t("editProfile.title")}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-moki-surface border border-moki-line rounded-2xl p-5 shadow-xl"
      >
        <h2 className="text-base font-bold mb-4">{t("editProfile.title")}</h2>

        <div className="flex flex-col items-center mb-4">
          <Avatar src={avatarUrl} alt={user?.display_name || "User"} size={72} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={avatarUploading}
            className="mt-2 text-xs font-semibold text-moki-accent hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {avatarUploading
              ? t("editProfile.uploading")
              : t("editProfile.changePhoto")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarPick}
            className="hidden"
          />
          {avatarError ? (
            <p className="mt-1 text-[11px] text-moki-accent text-center">
              {avatarError}
            </p>
          ) : null}
        </div>

        <label htmlFor="settings-display-name" className="block text-xs text-moki-mute mb-1">
          {t("editProfile.displayName")}
        </label>
        <input
          id="settings-display-name"
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={50}
          className="w-full bg-moki-bg border border-moki-line rounded-lg px-3 py-2 text-sm text-moki-text focus:outline-none focus:border-moki-accent"
        />

        <label htmlFor="settings-bio" className="block text-xs text-moki-mute mt-3 mb-1">
          {t("editProfile.bio")}
        </label>
        <textarea
          id="settings-bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={500}
          rows={3}
          className="w-full bg-moki-bg border border-moki-line rounded-lg px-3 py-2 text-sm text-moki-text focus:outline-none focus:border-moki-accent resize-none"
        />

        <label className="mt-3 flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="accent-moki-accent"
          />
          {t("editProfile.private")}
        </label>

        {error ? <p className="mt-3 text-xs text-moki-accent">{error}</p> : null}

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={onClose}>
            {t("modal.cancel")}
          </Button>
          <Button type="submit" loading={saving}>
            {t("modal.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
