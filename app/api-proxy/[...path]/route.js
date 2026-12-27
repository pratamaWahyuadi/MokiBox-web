// Route handler proxy: /api-proxy/* -> backend MokiBox (api.mokibox.my.id).
// Kenapa bukan Next rewrites: fetch/undici resolve DNS lewat dns.lookup yang
// di beberapa jaringan tidak bisa resolve zone binery.my.id (lame delegation),
// dan namespace dns ESM tidak bisa di-override dari next.config.mjs.
// https.request + servername mengizinkan koneksi ke IP langsung dengan SNI
// + Host header yang benar (cert wildcard *.binery.my.id tetap tervalidasi).
//
// DEV: DEV_API_IP (default IP VPS) dipakai sebagai alamat tujuan koneksi.
// PROD: DEV_API_IP kosong -> resolve normal (DNS prod sehat) atau set
// API_BACKEND_HOST bila domain API berubah.

import https from "node:https";
import { NextResponse } from "next/server";
import { clientIpHeaders } from "@/lib/clientIp.js";

export const dynamic = "force-dynamic";

const API_HOST = process.env.API_BACKEND_HOST || "api.mokibox.my.id";
const DEV_API_IP = process.env.DEV_API_IP || "";

// Playlist HLS dari backend memuat URL variant ABSOLUT ke API host
// (master.m3u8: ".../playlist.m3u8?variant=480p&token=..."). Rewrite ke
// path same-origin /api-proxy supaya hls.js tidak kena CORS. Segment
// .ts tetap URL presigned R2 (butuh CORS di bucket R2).
// Host yang di-rewrite: API_HOST + host dari NEXT_PUBLIC_API_BASE_URL (backend
// menulis URL playlist dari API_BASE_URL-nya, yang bisa beda dari API_HOST,
// mis. api.mokibox.my.id vs mokiboxapi.binery.my.id).
const REWRITE_HOSTS = new Set([API_HOST]);
try {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    REWRITE_HOSTS.add(new URL(process.env.NEXT_PUBLIC_API_BASE_URL).host);
  }
} catch {
  // abaikan URL tidak valid
}
const HLS_ORIGIN_RE = new RegExp(
  `https?://(?:${[...REWRITE_HOSTS]
    .map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|")})`,
  "g"
);

// URL segmen presigned R2 di dalam variant playlist -> rewrite ke path
// same-origin /api-proxy/r2/<host>/<path>?<query> supaya:
//  1. hls.js tidak kena CORS (same-origin),
//  2. proxy bisa men-cache byte segmen di memori server (lihat SEG_CACHE)
//     karena URL presigned berubah tiap fetch playlist (X-Amz-Date baru)
//     padahal file-nya sama — cache browser saja tidak akan pernah hit.
const R2_ORIGIN_RE = /https?:\/\/([a-z0-9.-]+\.r2\.cloudflarestorage\.com)/gi;

/* ------------------------------------------------------------------ *
 * SEG CACHE — cache byte segmen .ts di memori server, TTL 10 menit.
 * Key = path upstream TANPA query (signature presigned berubah tiap
 * playlist fetch, file tetap sama). Cap ukuran total biar memory aman.
 * ------------------------------------------------------------------ */
const SEG_TTL_MS = 10 * 60 * 1000; // 10 menit
const SEG_MAX_BYTES = 200 * 1024 * 1024; // 200 MB total
const segCache = new Map(); // key -> { buf, expiresAt, bytes }

function segCacheGet(key) {
  const hit = segCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    segCache.delete(key);
    return null;
  }
  // LRU sederhana: pindah ke akhir insertion order
  segCache.delete(key);
  segCache.set(key, hit);
  return hit.buf;
}

function segCachePut(key, buf) {
  if (buf.length > SEG_MAX_BYTES) return;
  // buang entri lama sampai muat
  let total = 0;
  for (const v of segCache.values()) total += v.bytes;
  while (total + buf.length > SEG_MAX_BYTES && segCache.size > 0) {
    const oldest = segCache.keys().next().value;
    const evicted = segCache.get(oldest);
    total -= evicted ? evicted.bytes : 0;
    segCache.delete(oldest);
  }
  segCache.set(key, { buf, expiresAt: Date.now() + SEG_TTL_MS, bytes: buf.length });
}

/* ------------------------------------------------------------------ *
 * PROXY
 * ------------------------------------------------------------------ */

function proxy(req, path, bodyBuf) {
  return new Promise((resolve, reject) => {
    // Path special-case /r2/<host>/<rest> -> segmen R2 yang sudah di-rewrite
    // dari variant playlist. Host R2 = segmen pertama, sisanya path asli.
    let upstreamPath = `/${path}`;
    let dest = DEV_API_IP || API_HOST;
    let servername = API_HOST;
    let isSegment = false;

    const r2Match = upstreamPath.match(/^\/r2\/([^/]+)(\/.*)$/);
    if (r2Match) {
      const r2Host = r2Match[1];
      upstreamPath = r2Match[2];
      dest = r2Host;
      servername = r2Host;
      isSegment = /\.(ts|m4s|mp4)$/i.test(upstreamPath.split("?")[0]);
    }

    // Cache hit? Langsung balas tanpa fetch upstream.
    if (isSegment && req.method === "GET") {
      const key = upstreamPath.split("?")[0];
      const cached = segCacheGet(key);
      if (cached) {
        const ct = "video/mp2t";
        return resolve(
          new NextResponse(cached, {
            status: 200,
            headers: {
              "content-type": ct,
              "cache-control": "public, max-age=600",
              "x-moki-cache": "HIT",
            },
          })
        );
      }
    }

    // path sudah termasuk prefix /api (adapter kirim /api-proxy/api/...),
    // jadi diteruskan apa adanya — jangan tambah /api lagi (dobel prefix = 404).
    const headers = {};
    const copy = ["authorization", "content-type", "user-agent", "accept"];
    copy.forEach((h) => {
      const v = req.headers.get(h);
      if (v) headers[h] = v;
    });
    headers.host = servername;
    if (r2Match) {
      // R2 presigned: jangan kirim Bearer (SigV4 mismatch — lesson PR #51).
      delete headers.authorization;
    } else {
      Object.assign(headers, clientIpHeaders(req.headers));
    }
    if (bodyBuf) headers["content-length"] = String(bodyBuf.length);

    const upstreamReq = https.request(
      {
        host: dest,
        port: 443,
        path: upstreamPath,
        method: req.method,
        headers,
        servername,
      },
      (upstreamRes) => {
        const chunks = [];
        upstreamRes.on("data", (c) => chunks.push(c));
        upstreamRes.on("end", () => {
          let body = Buffer.concat(chunks);
          const ct = (upstreamRes.headers["content-type"] || "").toLowerCase();

          // Playlist HLS (master + variant) -> rewrite URL absolut API host
          // menjadi path same-origin /api-proxy, DAN URL segmen R2 menjadi
          // /api-proxy/r2/<host>/<path>?<query> (cacheable via SEG_CACHE).
          if (ct.includes("mpegurl") || upstreamPath.includes(".m3u8")) {
            body = Buffer.from(
              body
                .toString("utf8")
                .replace(R2_ORIGIN_RE, "/api-proxy/r2/$1")
                .replace(HLS_ORIGIN_RE, "/api-proxy"),
              "utf8"
            );
          }

          // Simpan segmen sukses ke cache server-side.
          if (isSegment && upstreamRes.statusCode === 200 && body.length) {
            segCachePut(upstreamPath.split("?")[0], body);
          }

          const respHeaders = {};
          ["content-type", "retry-after", "x-request-id"].forEach((h) => {
            const v = upstreamRes.headers[h];
            if (v) respHeaders[h] = v;
          });
          if (isSegment && upstreamRes.statusCode === 200) {
            respHeaders["cache-control"] = "public, max-age=600";
            respHeaders["x-moki-cache"] = "MISS";
          }
          resolve(
            new NextResponse(body.length ? body : null, {
              status: upstreamRes.statusCode,
              headers: respHeaders,
            })
          );
        });
      }
    );
    upstreamReq.on("error", reject);
    if (bodyBuf) upstreamReq.write(bodyBuf);
    upstreamReq.end();
  });
}

async function handle(req, ctx) {
  const { path } = await ctx.params;
  // Query string wajib diteruskan (?token= & ?variant= untuk playlist HLS).
  const search = new URL(req.url).search;
  let bodyBuf = null;
  if (!["GET", "HEAD", "DELETE"].includes(req.method)) {
    bodyBuf = Buffer.from(await req.arrayBuffer());
  }
  return proxy(req, (path || []).join("/") + search, bodyBuf);
}

export async function GET(req, ctx) {
  return handle(req, ctx);
}
export async function POST(req, ctx) {
  return handle(req, ctx);
}
export async function PUT(req, ctx) {
  return handle(req, ctx);
}
export async function PATCH(req, ctx) {
  return handle(req, ctx);
}
export async function DELETE(req, ctx) {
  return handle(req, ctx);
}
