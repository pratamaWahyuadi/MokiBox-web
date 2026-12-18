"use client";

import Link from "next/link";
import { splitHashtags, hashtagHref } from "@/lib/hashtags.js";

/**
 * Render teks dengan #hashtag menjadi link ke /tag/<nama>.
 * Klik link tidak memicu aksi bawaan kartu/player (stopPropagation).
 */
export default function HashtagText({ text, linkClassName = "font-semibold hover:underline" }) {
  if (!text) return null;
  return (
    <>
      {splitHashtags(text).map((seg, i) =>
        seg.type === "hashtag" ? (
          <Link
            key={i}
            href={hashtagHref(seg.name)}
            onClick={(e) => e.stopPropagation()}
            className={linkClassName}
          >
            {seg.value}
          </Link>
        ) : (
          <span key={i}>{seg.value}</span>
        )
      )}
    </>
  );
}
