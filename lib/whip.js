// lib/whip.js
// WHIP (WebRTC-HTTP Ingestion Protocol) — publish kamera + mikrofon dari
// browser langsung ke media server, tanpa OBS/Streamlabs (pola go-live TikTok).
//
// ALUR: getUserMedia -> RTCPeerConnection -> kumpulkan kandidat ICE
// (non-trickle) -> POST SDP offer ke endpoint WHIP -> 201 + SDP answer ->
// setRemoteDescription -> media mengalir via UDP (ICE) langsung ke server.
//
// ARSITEKTUR TERVERIFIKASI (probe 2026-12-04):
// - Media server: live.mokibox.my.id (gateway live, CORS `*` — bebas origin,
//   jadi browser bisa POST langsung tanpa proxy).
// - Endpoint publish: https://live.mokibox.my.id/<publish_token>/whip
//   (auth berbasis token di PATH, tanpa header Authorization).
// - Token yang sudah berakhir/invalid -> 400/403 "authentication failed"
//   dari gateway: artinya BUAT LIVE BARU (kunci baru), bukan masalah jaringan.
// - Host API (api.mokibox.my.id) TIDAK me-route WHIP -> jangan pakai /api-proxy
//   untuk sinyal; set NEXT_PUBLIC_WHIP_BASE=https://live.mokibox.my.id.
//
// Perhatian: sinyal WHIP lewat HTTPS di host media, tapi MEDIA (ICE/SRTP)
// lewat UDP terpisah (default MediaMTX :8189). Kalau signaling 201 tapi
// koneksi gagal -> firewall/UDP mux di server yang perlu dicek.

const WHIP_BASE = process.env.NEXT_PUBLIC_WHIP_BASE || "/api-proxy";

// Nama app generik — kalau segmen terakhir rtmp_url begini, nama path yang
// unik hampir pasti publish_token (stream key).
const GENERIC_APP_NAMES = new Set(["live", "stream", "app", "rtmp", "show"]);

/** Nama path MediaMTX dari rtmp_url (segmen terakhir) atau publish_token. */
export function deriveStreamName(rtmpUrl, publishToken) {
  if (rtmpUrl) {
    try {
      // rtmp:// bukan scheme yang dikenal URL() — ganti sementara ke http:.
      const u = new URL(rtmpUrl.replace(/^rtmp:/i, "http:"));
      const segs = u.pathname.split("/").filter(Boolean);
      const last = segs[segs.length - 1];
      if (last && !GENERIC_APP_NAMES.has(last.toLowerCase())) return last;
    } catch {
      // URL tidak valid — jatuh ke token
    }
  }
  return publishToken || "";
}

/**
 * Kombinasi endpoint x kredensial untuk dicoba berurutan.
 * Balikkan array [{ url, label, headers }]; kosong kalau data tidak cukup.
 */
export function deriveWhipCandidates(rtmpUrl, publishToken) {
  const name = deriveStreamName(rtmpUrl, publishToken);
  if (!name) return [];
  const urls = [
    `${WHIP_BASE}/${encodeURIComponent(name)}/whip`,
    // Varian alternatif (deploy dengan konvensi path berbeda):
    `${WHIP_BASE}/whip/${encodeURIComponent(name)}`,
  ];

  const token = publishToken || "";
  const b64 = (s) =>
    typeof btoa !== "undefined"
      ? btoa(s)
      : Buffer.from(s, "utf8").toString("base64");

  const auths = [
    { label: "none", headers: {} },
    token ? { label: "basic-token", headers: { authorization: `Basic ${b64(`${token}:`)}` } } : null,
    token ? { label: "basic-publish", headers: { authorization: `Basic ${b64(`publish:${token}`)}` } } : null,
    token ? { label: "bearer", headers: { authorization: `Bearer ${token}` } } : null,
  ].filter(Boolean);

  const out = [];
  for (const url of urls) {
    for (const a of auths) out.push({ url, ...a });
  }
  return out;
}

/** Tunggu ICE gathering selesai (WHIP non-trickle), dengan batas waktu. */
function waitIceGathering(pc, timeoutMs = 2000) {  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const onChange = () => {
      if (pc.iceGatheringState === "complete") {
        cleanup();
        resolve();
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, timeoutMs);
    function cleanup() {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", onChange);
    }
    pc.addEventListener("icegatheringstatechange", onChange);
  });
}

/**
 * Publish MediaStream lokal ke MediaMTX via WHIP.
 *
 * - stream: MediaStream dari getUserMedia (audio + video).
 * - candidates: hasil deriveWhipCandidates().
 * - onState: callback ("connecting" | "live" | "failed" | "disconnected").
 *   "disconnected" bisa pulih sendiri (jitter jaringan) — jangan dianggap mati.
 *
 * Balikkan handle { pc, stop() }; stop() mengirim DELETE sesi WHIP (spesifikasi)
 * lalu menutup PeerConnection. Throw Error dengan .detail (daftar percobaan)
 * kalau semua kombinasi gagal.
 */
export async function publishWhip({ stream, candidates, onState, pcConfig }) {
  if (typeof RTCPeerConnection === "undefined") {
    throw new Error("Browser ini tidak mendukung WebRTC.");
  }
  const notify = (s) => {
    try {
      if (onState) onState(s);
    } catch {
      // callback error tidak boleh menggagalkan publish
    }
  };
  notify("connecting");

  const attempts = [];
  for (const c of candidates) {
    const pc = new RTCPeerConnection(
      pcConfig || { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }
    );
    try {
      for (const track of stream.getTracks()) {
        pc.addTransceiver(track, { direction: "sendonly", streams: [stream] });
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitIceGathering(pc);
      const sdp = (pc.localDescription || offer).sdp;

      let res;
      try {
        res = await fetch(c.url, {
          method: "POST",
          headers: { "content-type": "application/sdp", ...c.headers },
          body: sdp,
        });
      } catch (e) {
        attempts.push(`${c.url} [${c.label}] -> network error: ${e?.message || e}`);
        console.info("[whip] fetch gagal", c.url, c.label, e?.message);
        try { pc.close(); } catch { /* ignore */ }
        continue;
      }

      console.info("[whip] POST", c.url, `[${c.label}]`, "->", res.status);

      // 404/401/403: kombinasi path/auth salah — coba kombinasi berikutnya.
      // (MediaMTX sengaja membalas 404 alih-alih 401 supaya path tidak bisa
      // di-enumerasi, jadi 404 juga bisa berarti "auth salah".)
      if (res.status === 404 || res.status === 401 || res.status === 403) {
        attempts.push(`${c.url} [${c.label}] -> ${res.status}`);
        try { pc.close(); } catch { /* ignore */ }
        continue;
      }
      if (res.status !== 201) {
        const t = (await res.text().catch(() => "")).slice(0, 160);
        attempts.push(`${c.url} [${c.label}] -> ${res.status} ${t}`);
        try { pc.close(); } catch { /* ignore */ }
        continue;
      }

      const answer = await res.text();
      const loc = res.headers.get("location") || "";
      const sessionUrl = loc
        ? new URL(loc, typeof window !== "undefined" ? window.location.origin : c.url).toString()
        : null;

      await pc.setRemoteDescription({ type: "answer", sdp: answer });

      pc.addEventListener("connectionstatechange", () => {
        if (pc.connectionState === "connected") notify("live");
        else if (pc.connectionState === "failed") notify("failed");
        else if (pc.connectionState === "disconnected") notify("disconnected");
      });

      const headers = c.headers;
      return {
        pc,
        stop: async () => {
          try {
            if (sessionUrl) {
              await fetch(sessionUrl, { method: "DELETE", headers });
            }
          } catch {
            // best effort — sesi tetap berakhir saat pc ditutup / track stop
          }
          try { pc.close(); } catch { /* ignore */ }
        },
      };
    } catch (err) {
      attempts.push(`${c.url} [${c.label}] -> ${err?.message || err}`);
      try { pc.close(); } catch { /* ignore */ }
    }
  }

  const err = new Error();
  // Klasifikasi biar pesannya actionable (pola dari probe 2026-12-04):
  // - semua 404            -> endpoint/routing di server media tidak ada.
  // - ada 400/401/403      -> token tidak valid (live sudah berakhir) —
  //                           gateway balas "authentication failed".
  const codes = attempts
    .map((a) => (a.match(/-> (\d{3})/) || [])[1])
    .filter(Boolean);
  if (codes.length && codes.every((c) => c === "404")) {
    err.message =
      "Endpoint siaran tidak ditemukan di server media. Coba lagi beberapa saat, atau laporkan log [whip] di console.";
  } else if (codes.some((c) => c === "400" || c === "401" || c === "403")) {
    err.message =
      "Kunci siaran sudah tidak berlaku (live mungkin sudah berakhir). Buat live baru, lalu coba lagi.";
  } else {
    err.message =
      "Tidak bisa tersambung ke server siaran. Periksa jaringan, lalu coba lagi.";
  }
  err.detail = attempts;
  throw err;
}
