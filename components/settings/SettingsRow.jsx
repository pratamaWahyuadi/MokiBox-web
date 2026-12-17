"use client";

import Link from "next/link";
import { Check, ChevronRight, ExternalLink } from "lucide-react";

/**
 * Satu baris pengaturan. Otomatis menjadi <a>, <button>, atau <div>.
 *
 * Props:
 * - icon: komponen lucide untuk sisi kiri (opsional)
 * - leading: node kustom sisi kiri (mis. Avatar) — menimpa icon
 * - title / description
 * - value: teks nilai di kanan (untuk baris yang membuka detail)
 * - onClick / href: membuat baris interaktif
 * - external: href dibuka tab baru + ikon tautan luar
 * - trailing: node kanan kustom (mis. Switch)
 * - selected: bila diisi, baris jadi pilihan (aria-pressed + centang)
 * - danger: gaya merah untuk aksi destruktif
 */
export default function SettingsRow({
  icon: Icon,
  leading = null,
  title,
  description,
  value,
  onClick,
  href,
  external = false,
  trailing = undefined,
  selected,
  danger = false,
  disabled = false,
  className = "",
}) {
  const leadingNode =
    leading ||
    (Icon ? (
      <Icon
        className={`w-5 h-5 shrink-0 ${danger ? "text-red-500" : "text-moki-mute"}`}
        aria-hidden="true"
      />
    ) : null);

  const interactive = Boolean(onClick || href);

  const trailingNode =
    trailing !== undefined ? (
      trailing
    ) : selected !== undefined ? (
      selected ? (
        <span className="w-6 h-6 rounded-full bg-moki-accent text-moki-bg flex items-center justify-center shrink-0">
          <Check className="w-4 h-4" aria-hidden="true" />
        </span>
      ) : (
        <span className="w-6 h-6 shrink-0" aria-hidden="true" />
      )
    ) : value !== undefined ? (
      <span className="flex items-center gap-1 text-xs text-moki-mute shrink-0">
        <span className="max-w-[10rem] truncate">{value}</span>
        {interactive ? (
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        ) : null}
      </span>
    ) : href && external ? (
      <ExternalLink className="w-4 h-4 text-moki-mute shrink-0" aria-hidden="true" />
    ) : onClick || href ? (
      <ChevronRight className="w-4 h-4 text-moki-mute shrink-0" aria-hidden="true" />
    ) : null;

  const base = `flex w-full items-center gap-3 px-4 py-3.5 text-left transition ${
    interactive && !disabled
      ? danger
        ? "hover:bg-red-500/10"
        : "hover:bg-moki-bg/60"
      : ""
  } ${disabled ? "opacity-60" : ""} ${className}`;

  const inner = (
    <>
      {leadingNode}
      <span className="flex-1 min-w-0">
        <span
          className={`block text-sm ${
            danger ? "text-red-500 font-medium" : "text-moki-text"
          }`}
        >
          {title}
        </span>
        {description ? (
          <span className="block text-xs text-moki-mute mt-0.5 leading-snug">
            {description}
          </span>
        ) : null}
      </span>
      {trailingNode}
    </>
  );

  if (href) {
    if (external) {
      return (
        <a href={href} target="_blank" rel="noreferrer" className={base}>
          {inner}
        </a>
      );
    }
    return (
      <Link href={href} className={base}>
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={selected !== undefined ? Boolean(selected) : undefined}
        className={base}
      >
        {inner}
      </button>
    );
  }

  return <div className={base}>{inner}</div>;
}
