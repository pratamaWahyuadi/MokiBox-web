"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import pkg from "@/package.json";
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  Bell,
  CheckCheck,
  Database,
  FileText,
  Flag,
  Info,
  Languages,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Scale,
  ShieldCheck,
  Sun,
  Trash2,
  UserRound,
} from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useThemeStore } from "@/stores/useThemeStore";
import { useLocaleStore } from "@/stores/useLocaleStore";
import { useT } from "@/hooks/useT";
import { profileHref } from "@/lib/paths.js";
import { ApiError } from "@/lib/apiError.js";
import { LEGAL_PATHS, SUPPORT_ISSUES_URL } from "@/lib/constants.js";
import Avatar from "@/components/common/Avatar.jsx";
import Switch from "@/components/common/Switch.jsx";
import SettingsRow from "@/components/settings/SettingsRow.jsx";
import EditProfileModal from "@/components/settings/EditProfileModal.jsx";
import UsernameModal from "@/components/settings/UsernameModal.jsx";
import DeleteAccountModal from "@/components/settings/DeleteAccountModal.jsx";

const APP_VERSION = pkg.version;
const THEME_CHOSEN_KEY = "mokibox.theme.chosen";

const THEME_OPTIONS = [
  {
    value: "warm",
    labelKey: "theme.warm",
    descriptionKey: "theme.warmDesc",
    Icon: Sun,
  },
  {
    value: "mellow",
    labelKey: "theme.mellow",
    descriptionKey: "theme.mellowDesc",
    Icon: Moon,
  },
  {
    value: "system",
    labelKey: "theme.system",
    descriptionKey: "theme.systemDesc",
    Icon: Monitor,
  },
];

const SECTION_TITLE_KEYS = {
  account: "settings.section.account",
  privacy: "settings.section.privacy",
  notifications: "settings.section.notifications",
  appearance: "settings.section.appearance",
  language: "settings.section.language",
  support: "settings.section.support",
  about: "settings.section.about",
};

const DESKTOP_SECTIONS = [
  {
    key: "account",
    titleKey: "settings.desktop.account",
    descriptionKey: "settings.desktop.accountDesc",
  },
  {
    key: "privacy",
    titleKey: "settings.desktop.privacy",
    descriptionKey: "settings.desktop.privacyDesc",
  },
  {
    key: "notifications",
    titleKey: "settings.desktop.notifications",
    descriptionKey: "settings.desktop.notificationsDesc",
  },
  {
    key: "appearance",
    titleKey: "settings.desktop.appearance",
    descriptionKey: "settings.desktop.appearanceDesc",
  },
  {
    key: "language",
    titleKey: "settings.desktop.language",
    descriptionKey: "settings.desktop.languageDesc",
  },
  {
    key: "support",
    titleKey: "settings.desktop.support",
    descriptionKey: "settings.desktop.supportDesc",
  },
  {
    key: "about",
    titleKey: "settings.desktop.about",
    descriptionKey: "settings.desktop.aboutDesc",
  },
];

function errorText(error, fallback) {
  if (error instanceof ApiError) return `[${error.code}] ${error.message}`;
  return error?.message || fallback;
}

/**
 * Halaman Privasi dan Pengaturan.
 * - Mobile (<md): indeks berkelompok ala TikTok; baris membuka detail section.
 * - Desktop (>=md): semua section tampil sekaligus dalam satu halaman.
 *
 * Hanya pengaturan yang benar-benar didukung backend yang ditampilkan:
 * profil (PUT /api/users/me), username (PUT /api/users/me/username),
 * akun privat (is_private), notifikasi (GET + read-all), tema lokal,
 * bahasa lokal, dokumen legal statis, hapus akun (DELETE /api/users/me),
 * dan logout Zitadel.
 */
export default function SettingsPage() {
  const router = useRouter();
  const scrollRef = useRef(null);
  const t = useT();
  const locale = useLocaleStore((s) => s.locale);
  const me = useAuthStore((s) => s.me);
  const logout = useAuthStore((s) => s.logout);
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);

  const [activeSection, setActiveSection] = useState(null);
  const [modal, setModal] = useState(null); // "edit" | "username" | "delete"

  const [privateSaving, setPrivateSaving] = useState(false);
  const [privateError, setPrivateError] = useState(null);

  const [notifItems, setNotifItems] = useState(null);
  const [notifLoading, setNotifLoading] = useState(true);
  const [notifError, setNotifError] = useState(null);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState(null);
  const [markOk, setMarkOk] = useState(false);

  const unreadCount = (notifItems || []).filter((n) => !n.is_read).length;

  const loadNotifications = useCallback(async () => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const res = await api.getNotifications({ limit: 50 });
      setNotifItems(res?.data || []);
    } catch (err) {
      setNotifError(err);
      setNotifItems([]);
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Kembali ke atas saat pindah indeks <-> detail (mobile).
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 });
  }, [activeSection]);

  const goToProfile = () => {
    router.push(me ? profileHref(me) : "/home");
  };

  const handlePrivateChange = async (next) => {
    if (privateSaving) return;
    const previous = Boolean(useAuthStore.getState().me?.is_private);
    setPrivateError(null);
    setPrivateSaving(true);
    // Optimistis: switch langsung mengikuti tap, rollback bila API gagal.
    useAuthStore.setState((state) => ({
      me: { ...(state.me || {}), is_private: next },
    }));
    try {
      const res = await api.updateMe({ is_private: next });
      const saved = res?.data || {};
      const effective =
        typeof saved.is_private === "boolean" ? saved.is_private : next;
      useAuthStore.setState((state) => ({
        me: { ...(state.me || {}), ...saved, is_private: effective },
      }));
    } catch (err) {
      useAuthStore.setState((state) => ({
        me: { ...(state.me || {}), is_private: previous },
      }));
      setPrivateError(errorText(err, t("settings.privacy.error")));
    } finally {
      setPrivateSaving(false);
    }
  };

  const chooseTheme = (value) => {
    setTheme(value);
    try {
      window.localStorage.setItem(THEME_CHOSEN_KEY, "1");
    } catch {
      // localStorage bisa diblokir; tema tetap berlaku di sesi ini.
    }
  };

  const markAllRead = async () => {
    if (marking || !unreadCount) return;
    const previous = notifItems || [];
    setMarking(true);
    setMarkError(null);
    setMarkOk(false);
    setNotifItems(previous.map((n) => ({ ...n, is_read: true })));
    try {
      await api.markAllNotificationsRead();
      setMarkOk(true);
    } catch (err) {
      setNotifItems(previous);
      setMarkError(err);
    } finally {
      setMarking(false);
    }
  };

  const renderSection = (key) => {
    switch (key) {
      case "account":
        return (
          <AccountRows
            me={me}
            onEdit={() => setModal("edit")}
            onUsername={() => setModal("username")}
            onDelete={() => setModal("delete")}
          />
        );
      case "privacy":
        return (
          <PrivacyRows
            isPrivate={Boolean(me?.is_private)}
            saving={privateSaving}
            error={privateError}
            onChange={handlePrivateChange}
          />
        );
      case "notifications":
        return (
          <NotificationRows
            items={notifItems}
            loading={notifLoading}
            error={notifError}
            unread={unreadCount}
            marking={marking}
            markError={markError}
            markOk={markOk}
            onRetry={loadNotifications}
            onMarkAll={markAllRead}
          />
        );
      case "appearance":
        return <ThemeRows theme={theme} onChoose={chooseTheme} />;
      case "language":
        return <LanguageRows />;
      case "support":
        return <SupportRows />;
      case "about":
        return <AboutRows />;
      default:
        return null;
    }
  };

  const notificationSummary = notifLoading
    ? t("settings.notif.loading")
    : unreadCount > 0
      ? t("settings.notif.unreadCount", { count: unreadCount })
      : t("settings.notif.allRead");

  const themeLabel = t(
    (THEME_OPTIONS.find((option) => option.value === theme) ||
      THEME_OPTIONS[2]).labelKey
  );
  const languageLabel =
    locale === "en"
      ? t("settings.language.english")
      : t("settings.language.indonesian");

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-y-auto bg-moki-bg text-moki-text"
    >
      {/* ---------------- Mobile: indeks + detail ---------------- */}
      <div className="md:hidden">
        <header className="sticky top-0 z-20 bg-moki-bg/95 backdrop-blur border-b border-moki-line">
          <div className="relative flex items-center h-12 px-2">
            <button
              type="button"
              onClick={() =>
                activeSection ? setActiveSection(null) : goToProfile()
              }
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface"
              aria-label={
                activeSection
                  ? t("settings.backToSettings")
                  : t("settings.backToProfile")
              }
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="absolute left-1/2 -translate-x-1/2 max-w-[70%] truncate text-[15px] font-bold">
              {activeSection
                ? t(SECTION_TITLE_KEYS[activeSection])
                : t("settings.title")}
            </h1>
          </div>
        </header>

        {activeSection ? (
          <div className="px-4 py-4 pb-28">
            <div className="rounded-2xl border border-moki-line bg-moki-surface overflow-hidden divide-y divide-moki-line">
              {renderSection(activeSection)}
            </div>
          </div>
        ) : (
          <div className="px-4 pb-28">
            <IndexGroup label={t("settings.group.account")}>
              <SettingsRow
                icon={UserRound}
                title={t("settings.row.account")}
                description={`@${me?.username || "-"}`}
                onClick={() => setActiveSection("account")}
              />
              <SettingsRow
                icon={Lock}
                title={t("settings.row.privacy")}
                description={
                  me?.is_private
                    ? t("settings.privacy.private")
                    : t("settings.privacy.public")
                }
                onClick={() => setActiveSection("privacy")}
              />
            </IndexGroup>

            <IndexGroup label={t("settings.group.general")}>
              <SettingsRow
                icon={Languages}
                title={t("settings.row.language")}
                description={languageLabel}
                onClick={() => setActiveSection("language")}
              />
              <SettingsRow
                icon={Palette}
                title={t("settings.row.appearance")}
                description={themeLabel}
                onClick={() => setActiveSection("appearance")}
              />
              <SettingsRow
                icon={Bell}
                title={t("settings.row.notifications")}
                description={notificationSummary}
                onClick={() => setActiveSection("notifications")}
              />
            </IndexGroup>

            <IndexGroup label={t("settings.group.support")}>
              <SettingsRow
                icon={Flag}
                title={t("settings.row.report")}
                description={t("settings.row.reportDesc")}
                href={SUPPORT_ISSUES_URL}
                external
              />
            </IndexGroup>

            <IndexGroup label={t("settings.group.about")}>
              <SettingsRow
                icon={Info}
                title={t("settings.row.about")}
                description={t("settings.row.aboutDesc", {
                  version: APP_VERSION,
                })}
                onClick={() => setActiveSection("about")}
              />
              <SettingsRow
                icon={FileText}
                title={t("settings.about.privacy")}
                href={LEGAL_PATHS.privacy}
              />
              <SettingsRow
                icon={Scale}
                title={t("settings.about.terms")}
                href={LEGAL_PATHS.terms}
              />
            </IndexGroup>

            <section className="mt-6">
              <div className="rounded-2xl border border-moki-line bg-moki-surface overflow-hidden">
                <SettingsRow
                  icon={LogOut}
                  title={t("settings.row.logout")}
                  description={t("settings.row.logoutDesc")}
                  onClick={logout}
                />
              </div>
            </section>
          </div>
        )}
      </div>

      {/* ---------------- Desktop: semua section ---------------- */}
      <div className="hidden md:block">
        <header className="sticky top-0 z-20 bg-moki-bg/95 backdrop-blur border-b border-moki-line">
          <div className="max-w-3xl mx-auto flex items-center gap-3 h-14 px-6">
            <button
              type="button"
              onClick={goToProfile}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface"
              aria-label={t("settings.backToProfile")}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-base font-bold">{t("settings.title")}</h1>
            <span className="ml-auto hidden lg:inline-flex items-center gap-1.5 text-[11px] text-moki-mute">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              @{me?.username || t("settings.accountFallback")}
            </span>
          </div>
        </header>

        <div className="max-w-3xl mx-auto px-6 py-8 pb-24">
          <div className="space-y-9">
            {DESKTOP_SECTIONS.map(({ key, titleKey, descriptionKey }) => (
              <DesktopSection
                key={key}
                title={t(titleKey)}
                description={t(descriptionKey)}
              >
                {renderSection(key)}
              </DesktopSection>
            ))}
          </div>

          <div className="mt-9 rounded-2xl border border-moki-line bg-moki-surface overflow-hidden">
            <SettingsRow
              icon={LogOut}
              title={t("settings.row.logout")}
              description={t("settings.row.logoutDesc")}
              onClick={logout}
            />
          </div>
        </div>
      </div>

      {modal === "edit" && me ? (
        <EditProfileModal user={me} onClose={() => setModal(null)} />
      ) : null}
      {modal === "username" && me ? (
        <UsernameModal user={me} onClose={() => setModal(null)} />
      ) : null}
      {modal === "delete" ? (
        <DeleteAccountModal onClose={() => setModal(null)} />
      ) : null}
    </div>
  );
}

function IndexGroup({ label, children }) {
  return (
    <section className="mt-5 first:mt-2">
      <h2 className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-moki-mute">
        {label}
      </h2>
      <div className="rounded-2xl border border-moki-line bg-moki-surface overflow-hidden divide-y divide-moki-line">
        {children}
      </div>
    </section>
  );
}

function DesktopSection({ title, description, children }) {
  const headingId = `settings-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="text-lg font-bold">
        {title}
      </h2>
      {description ? (
        <p className="mt-1 text-xs text-moki-mute">{description}</p>
      ) : null}
      <div className="mt-3 rounded-2xl border border-moki-line bg-moki-surface overflow-hidden divide-y divide-moki-line">
        {children}
      </div>
    </section>
  );
}

function AccountRows({ me, onEdit, onUsername, onDelete }) {
  const t = useT();
  const description = [me?.display_name, me?.username ? `@${me.username}` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <SettingsRow
        leading={
          <Avatar
            src={me?.avatar_url}
            alt={me?.display_name || me?.username || "User"}
            size={40}
          />
        }
        title={t("settings.account.edit")}
        description={description || t("settings.account.editDesc")}
        onClick={onEdit}
      />
      <SettingsRow
        icon={AtSign}
        title={t("settings.account.username")}
        description={t("settings.account.usernameDesc", {
          username: me?.username || "-",
        })}
        onClick={onUsername}
      />
      <SettingsRow
        icon={Trash2}
        title={t("settings.account.delete")}
        description={t("settings.account.deleteDesc")}
        danger
        onClick={onDelete}
      />
    </>
  );
}

function PrivacyRows({ isPrivate, saving, error, onChange }) {
  const t = useT();
  return (
    <>
      <SettingsRow
        icon={Lock}
        title={t("settings.privacy.title")}
        description={t("settings.privacy.desc")}
        trailing={
          <Switch
            checked={isPrivate}
            onChange={onChange}
            disabled={saving}
            label={t("settings.privacy.title")}
          />
        }
      />
      {error ? (
        <div
          role="alert"
          className="px-4 py-3 text-xs text-red-500 leading-relaxed"
        >
          {error}
        </div>
      ) : null}
    </>
  );
}

function NotificationRows({
  items,
  loading,
  error,
  unread,
  marking,
  markError,
  markOk,
  onRetry,
  onMarkAll,
}) {
  const t = useT();

  if (loading) {
    return (
      <SettingsRow
        icon={Bell}
        title={t("settings.notifications.title")}
        description={t("settings.notifications.loading")}
        trailing={
          <Loader2
            className="w-4 h-4 animate-spin text-moki-mute"
            aria-hidden="true"
          />
        }
      />
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-3 px-4 py-3.5">
        <AlertCircle
          className="w-5 h-5 text-red-500 shrink-0"
          aria-hidden="true"
        />
        <span className="flex-1 min-w-0">
          <span className="block text-sm text-moki-text">
            {t("settings.notifications.failed")}
          </span>
          <span className="block text-xs text-moki-mute mt-0.5 leading-snug">
            {errorText(error, t("settings.notifications.errorFallback"))}
          </span>
        </span>
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 text-xs font-semibold text-moki-accent hover:underline"
        >
          {t("settings.notifications.retry")}
        </button>
      </div>
    );
  }

  const list = items || [];
  const summary =
    list.length === 0
      ? t("settings.notifications.empty")
      : unread > 0
        ? t("settings.notifications.summaryUnread", {
            unread,
            total: list.length,
          })
        : t("settings.notifications.summaryRead", { total: list.length });

  return (
    <>
      <SettingsRow
        icon={Bell}
        title={t("settings.notifications.title")}
        description={summary}
      />
      <SettingsRow
        icon={CheckCheck}
        title={t("settings.notifications.markAll")}
        description={
          unread > 0
            ? t("settings.notifications.markAllDescUnread")
            : t("settings.notifications.markAllDescNone")
        }
        onClick={unread > 0 && !marking ? onMarkAll : undefined}
        trailing={
          marking ? (
            <Loader2
              className="w-4 h-4 animate-spin text-moki-mute"
              aria-hidden="true"
            />
          ) : unread > 0 ? (
            <span className="text-xs font-semibold text-moki-accent">
              {t("settings.notifications.mark")}
            </span>
          ) : null
        }
      />
      {markOk ? (
        <div role="status" className="px-4 py-3 text-xs text-green-600">
          {t("settings.notifications.markedOk")}
        </div>
      ) : null}
      {markError ? (
        <div role="alert" className="px-4 py-3 text-xs text-red-500">
          {errorText(markError, t("settings.notifications.markError"))}
        </div>
      ) : null}
      <div className="px-4 py-3 text-[11px] text-moki-mute leading-relaxed">
        {t("settings.notifications.note")}
      </div>
    </>
  );
}

function ThemeRows({ theme, onChoose }) {
  const t = useT();
  return (
    <>
      {THEME_OPTIONS.map(({ value, labelKey, descriptionKey, Icon }) => (
        <SettingsRow
          key={value}
          icon={Icon}
          title={t(labelKey)}
          description={t(descriptionKey)}
          selected={theme === value}
          onClick={() => onChoose(value)}
        />
      ))}
      <div className="px-4 py-3 text-[11px] text-moki-mute leading-relaxed">
        {t("settings.theme.note")}
      </div>
    </>
  );
}

function LanguageRows() {
  const t = useT();
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);
  return (
    <>
      <SettingsRow
        icon={Languages}
        title={t("settings.language.indonesian")}
        description={t("settings.language.codeId")}
        selected={locale === "id"}
        onClick={() => setLocale("id")}
      />
      <SettingsRow
        icon={Languages}
        title={t("settings.language.english")}
        description={t("settings.language.codeEn")}
        selected={locale === "en"}
        onClick={() => setLocale("en")}
      />
      <div className="px-4 py-3 text-[11px] text-moki-mute leading-relaxed">
        {t("settings.language.note")}
      </div>
    </>
  );
}

function SupportRows() {
  const t = useT();
  return (
    <>
      <SettingsRow
        icon={Flag}
        title={t("settings.row.report")}
        description={t("settings.support.reportDesc")}
        href={SUPPORT_ISSUES_URL}
        external
      />
      <div className="px-4 py-3 text-[11px] text-moki-mute leading-relaxed">
        {t("settings.support.note")}
      </div>
    </>
  );
}

function AboutRows() {
  const t = useT();
  return (
    <>
      <SettingsRow
        icon={Info}
        title={t("settings.about.version")}
        value={APP_VERSION}
      />
      <SettingsRow
        icon={ShieldCheck}
        title={t("settings.about.encryptedChat")}
        value="Olm E2EE"
        description={t("settings.about.encryptedChatDesc")}
      />
      <SettingsRow
        icon={Database}
        title={t("settings.about.history")}
        value="IndexedDB"
        description={t("settings.about.historyDesc")}
      />
      <SettingsRow
        icon={FileText}
        title={t("settings.about.privacy")}
        description={t("settings.about.privacyDesc")}
        href={LEGAL_PATHS.privacy}
      />
      <SettingsRow
        icon={Scale}
        title={t("settings.about.terms")}
        description={t("settings.about.termsDesc")}
        href={LEGAL_PATHS.terms}
      />
      <div className="px-4 py-3 text-[11px] text-moki-mute leading-relaxed">
        {t("settings.about.footer")}
      </div>
    </>
  );
}
