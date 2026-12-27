import { clientIpHeaders } from "@/lib/clientIp.js";
import { isVideoId, publicApiUrl } from "@/lib/publicVideo.js";

/**
 * Thumbnail stabil untuk og:image. URL presigned R2 kedaluwarsa, jadi
 * diteruskan dari /v/:id/thumbnail milik backend (yang juga memeriksa
 * bahwa video masih publik).
 */
export const dynamic = "force-dynamic";

const PASS_HEADERS = ["content-type", "cache-control", "etag", "retry-after"];

export async function GET(req, { params }) {
  if (!isVideoId(params.id)) return new Response("Not Found", { status: 404 });

  const etag = req.headers.get("if-none-match");
  let upstream;
  try {
    upstream = await fetch(publicApiUrl(`/v/${params.id}/thumbnail`), {
      cache: "no-store",
      headers: { ...clientIpHeaders(req.headers), ...(etag ? { "if-none-match": etag } : {}) },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return new Response("Bad Gateway", { status: 502, headers: { "cache-control": "no-store" } });
  }

  const headers = new Headers({ "x-content-type-options": "nosniff" });
  for (const h of PASS_HEADERS) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(upstream.status === 304 ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}
