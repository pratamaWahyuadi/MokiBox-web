"use client";

import { useState } from "react";
import { shareLink, shareToastText, videoShareUrl } from "@/lib/share.js";

/** Aksi share satu video + teks toast hasilnya (null = tanpa toast). */
export function useShareVideo(video) {
  const [shareToast, setShareToast] = useState(null);

  const share = async () => {
    const result = await shareLink({
      title: video.title || "MokiBox video",
      url: videoShareUrl(video),
    });
    setShareToast(shareToastText(result));
    setTimeout(() => setShareToast(null), 1600);
  };

  return { share, shareToast };
}
