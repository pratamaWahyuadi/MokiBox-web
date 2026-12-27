"use client";

import { useState } from "react";
import { Home, Compass, Plus, MessageCircle, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import { profileHref } from "@/lib/paths.js";
import { saveReturnTo } from "@/lib/returnTo.js";
import ThemeToggle from "@/components/common/ThemeToggle.jsx";
import CreateMenu from "@/components/nav/CreateMenu.jsx";

/**
 * Bottom navigation untuk mobile (<md).
 * Tombol "+" membuka CreateMenu (upload / mulai live / tonton live) —
 * di desktop Sidebar tetap punya menu Live sendiri.
 * Item tanpa halaman tampilkan toast "coming soon".
 */
const ITEMS = [
  { key: "home", label: "Beranda", icon: Home, href: "/home", enabled: true },
  { key: "discover", label: "Temukan", icon: Compass, href: "/discover", enabled: true },
  { key: "create", label: "", icon: Plus, enabled: true, primary: true },
  { key: "chat", label: "Chat", icon: MessageCircle, href: "/chat", enabled: true },
  { key: "profile", label: "Profil", icon: User, href: "/profile", enabled: true },
];

export default function BottomNav({ onDisabledClick }) {
  const pathname = usePathname() || "";
  const me = useAuthStore((s) => s.me);
  const profilePath = me ? profileHref(me) : "/login";
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <>
      {/* Pindah ke kanan-BAWAH (di atas BottomNav): sebelumnya top-3 right-3
          menabrak tombol mute/unmute player yang juga di pojok kanan-atas
          (overlap 32x32). z-40 supaya tetap di bawah drawer (z-50).
          Halaman Pengaturan punya kontrol tema sendiri, jadi tombol
          mengambang disembunyikan di sana agar tidak menutupi baris. */}
      {pathname.startsWith("/settings") ? null : (
        <ThemeToggle className="fixed bottom-20 right-3 z-40 md:hidden" />
      )}
      <nav
      aria-label="Bottom navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-moki-bg/95 backdrop-blur border-t border-moki-line md:hidden"
    >
      <ul className="flex items-stretch justify-around h-14">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isProfile = item.key === "profile";
          const enabled = isProfile ? Boolean(profilePath) : item.enabled;
          const href = isProfile ? profilePath || "/home" : item.href;
          const active = enabled && (isProfile ? pathname.startsWith("/@") : pathname.startsWith(href || ""));
          const handle = (e) => {
            if (!enabled) {
              e.preventDefault();
              if (typeof onDisabledClick === "function") onDisabledClick(item.label || "Segera hadir");
              return;
            }
            if (isProfile && !me) saveReturnTo(`${pathname}${window.location.search}`);
          };
          if (item.primary) {
            return (
              <li key={item.key} className="flex-1 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  aria-label="Buat konten"
                  aria-haspopup="dialog"
                  aria-expanded={createOpen}
                  className="w-10 h-10 rounded-full bg-moki-accent text-white flex items-center justify-center hover:brightness-110"
                >
                  <Icon className="w-5 h-5" />
                </button>
              </li>
            );
          }
          return (
            <li key={item.key} className="flex-1">
              <Link
                href={href}
                onClick={handle}
                aria-current={active ? "page" : undefined}
                className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] ${
                  active ? "text-moki-text" : "text-moki-mute hover:text-moki-text"
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? "text-moki-accent" : ""}`} />
                <span>{isProfile && !me ? "Masuk" : item.label}</span>
              </Link>
            </li>
          );
        })}
        </ul>
      </nav>

      <CreateMenu open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}
