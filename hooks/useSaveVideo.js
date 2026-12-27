"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { ApiError } from "@/lib/apiError.js";

/** Status bookmark satu video, dengan update optimistik. */
export function useSaveVideo(video) {
  const [saved, setSaved] = useState(Boolean(video.saved_by_me));

  useEffect(() => {
    setSaved(Boolean(video.saved_by_me));
  }, [video.id, video.saved_by_me]);

  const toggleSave = async () => {
    const was = saved;
    setSaved(!was);
    try {
      if (was) await api.unsaveVideo(video.id);
      else await api.saveVideo(video.id);
    } catch (err) {
      setSaved(was);
      if (!(err instanceof ApiError)) throw err;
    }
  };

  return { saved, toggleSave };
}
