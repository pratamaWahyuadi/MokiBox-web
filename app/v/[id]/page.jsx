import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { clientIpHeaders } from "@/lib/clientIp.js";
import { fetchPublicVideo } from "@/lib/publicVideo.js";
import SharedVideo from "@/components/share/SharedVideo.jsx";

/**
 * Halaman share publik — /v/:id. Dirender di server supaya crawler
 * (WhatsApp/Telegram/X) membaca metadata Open Graph tanpa JavaScript.
 */
export const dynamic = "force-dynamic";

// generateMetadata dan page memakai satu fetch yang sama per request.
const loadVideo = cache((id) => fetchPublicVideo(id, clientIpHeaders(headers())));

export async function generateMetadata({ params }) {
  const { status, video } = await loadVideo(params.id);
  if (status === "missing") notFound();
  if (!video) return {};

  const title = video.title?.trim() || "Video di MokiBox";
  const description =
    video.description?.trim() || `Tonton video @${video.user?.username} di MokiBox.`;
  const url = `/v/${video.id}`;
  const images = video.thumbnail_url ? [{ url: `${url}/thumbnail`, alt: title }] : [];

  return {
    title: `${title} · MokiBox`,
    description,
    alternates: { canonical: url },
    openGraph: { type: "video.other", siteName: "MokiBox", title, description, url, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function SharePage({ params }) {
  const { status, video } = await loadVideo(params.id);
  if (status === "missing") notFound();
  return <SharedVideo video={video} />;
}
