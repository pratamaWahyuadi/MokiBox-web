"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Home, Compass, Plus, MessageCircle, User, LogIn, LogOut, Radio, Settings } from "lucide-react";
import { useAuthStore } from "@/stores/useAuthStore";
import { profileHref } from "@/lib/paths.js";
import { saveReturnTo } from "@/lib/returnTo.js";
import Logo from "@/components/common/Logo.jsx";
import Avatar from "@/components/common/Avatar.jsx";
import Button from "@/components/common/Button.jsx";
import ThemeToggle from "@/components/common/ThemeToggle.jsx";

/**
 * Sidebar desktop (>=md). Lebar ~240px, item vertikal.
 * Avatar user + tombol logout di bawah.
 */
const ITEMS = [
  { key: "home", label: "Beranda", icon: Home, href: "/home", enabled: true },
  { key: "discover", label: "Temukan", icon: Compass, href: "/discover", enabled: true },
  // Live hanya di sidebar desktop — BottomNav mobile tetap 5 item (aturan maks).
  { key: "live", label: "Live", icon: Radio, href: "/live", enabled: true },
  { key: "upload", label: "Upload", icon: Plus, href: "/upload", enabled: true },
  { key: "chat", label: "Chat", icon: MessageCircle, href: "/chat", enabled: true },
  { key: "profile", label: "Profil", icon: User, href: "/profile", enabled: true },
  { key: "settings", label: "Pengaturan", icon: Settings, href: "/settings", enabled: true },
];

export default function Sidebar({ onDisabledClick }) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const me = useAuthStore((s) => s.me);
  const currentUserId = useAuthStore((s) => s.currentUserId);
  const logout = useAuthStore((s) => s.logout);
  const profilePath = me ? profileHref(me) : null;

  const handleLogout = () => {
    logout();
  };

  return (
    <aside
      aria-label="Sidebar navigation"
      className="hidden md:flex md:flex-col w-60 h-full border-r border-moki-line bg-moki-bg p-3"
    >
      <div className="px-2 pt-2 pb-4 flex items-center justify-between gap-2">
        <Logo size={36} showWordmark />
        <ThemeToggle />
      </div>

      <nav className="flex-1">
        <ul className="flex flex-col gap-1">
          {ITEMS.filter((item) => currentUserId || item.key !== "profile").map((item) => {
            const Icon = item.icon;
            const isProfile = item.key === "profile";
            const enabled = isProfile ? Boolean(profilePath) : item.enabled;
            const href = isProfile ? profilePath || "/home" : item.href;
            const active = enabled && (isProfile ? pathname.startsWith("/@") : pathname.startsWith(href));
            const handle = (e) => {
              if (!enabled) {
                e.preventDefault();
                if (typeof onDisabledClick === "function") onDisabledClick(item.label);
              }
            };
            return (
              <li key={item.key}>
                <Link
                  href={href}
                  onClick={handle}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${
                    active
                      ? "bg-moki-surface text-moki-text font-semibold"
                      : "text-moki-text/90 hover:bg-moki-surface"
                  } ${!enabled ? "opacity-60" : ""}`}
                >
                  <Icon className={`w-5 h-5 ${active ? "text-moki-accent" : "text-moki-text"}`} />
                  <span>{item.label}</span>
                  {!enabled ? (
                    <span className="ml-auto text-[10px] uppercase tracking-wider text-moki-mute">
                      soon
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto border-t border-moki-line pt-3">
        {currentUserId ? (
          <div className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-moki-surface">
            <Avatar size={36} src={me?.avatar_url} alt={me?.display_name || "User"} />
            <div className="min-w-0 flex-1">
              <div className="text-xs text-moki-mute">Signed in sebagai</div>
              <div className="text-sm font-semibold truncate">
                {me?.display_name || me?.username || currentUserId}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-8 h-8 rounded-full flex items-center justify-center text-moki-mute hover:text-moki-text hover:bg-moki-bg"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Button
            className="w-full"
            onClick={() => {
              saveReturnTo(`${pathname}${window.location.search}`);
              router.push("/login");
            }}
          >
            <LogIn className="w-4 h-4" />
            Masuk
          </Button>
        )}
      </div>
    </aside>
  );
}