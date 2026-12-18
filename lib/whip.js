// lib/whip.js
// WHIP (WebRTC-HTTP Ingestion Protocol) — publish kamera + mikrofon dari
// browser langsung ke media server, tanpa OBS/Streamlabs (pola go-live TikTok).
//
// ALUR: getUserMedia -> RTCPeerConnection -> kumpulkan kandidat ICE
// (non-trickle) -> POST SDP offer ke endpoint WHIP -> 201 + SDP answer ->
// setRemoteDescription -> media mengalir via UDP (ICE) langsung ke server.
//
// ARSITEKTUR (sesuai demo resmi backend):
// - Media server: live.mokibox.my.id (CORS `*` — browser POST langsung, tanpa proxy).
// - Endpoint publish: https://live.mokibox.my.id/<stream.path>/whip?token=<publish_token>
//   <stream.path> berasal dari respons POST /api/live/streams (data.stream.path);
//   token dikirim sebagai query ?token=, BUKAN di path dan BUKAN header Authorization.
// - Token invalid/berakhir -> 400/401/403: BUAT LIVE BARU.
// - Host API (api.mokibox.my.id) TIDAK me-route WHIP.
//
// Perhatian: sinyal WHIP lewat HTTPS di host media, tapi MEDIA (ICE/SRTP)
// lewat UDP terpisah (default MediaMTX :8189). Kalau signaling 201 tapi
// koneksi gagal -> firewall/UDP mux di server yang perlu dicek.

const WHIP_BASE = process.env.NEXT_PUBLIC_WHIP_BASE || "https://live.mokibox.my.id";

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
 * Endpoint WHIP untuk stream. Balikkan array [{ url, label, headers }]
 * (satu elemen; bentuk array dipertahankan untuk publishWhip); kosong kalau
 * data tidak cukup.
 * @param {string} streamPath  data.stream.path dari createLiveStream
 * @param {string} publishToken
 * @param {string} [rtmpUrl]   fallback menurunkan path bila streamPath kosong
 */
export function deriveWhipCandidates(streamPath, publishToken, rtmpUrl) {
  const name = streamPath || deriveStreamName(rtmpUrl, "");
  if (!name || !publishToken) return [];
  return [
    {
      url: `${WHIP_BASE}/${encodeURIComponent(name)}/whip?token=${encodeURIComponent(publishToken)}`,
      label: "query-token",
      headers: {},
    },
  ];
}

/**
 * MediaMTX HLS hanya mendukung H264/H265/AV1/VP9, sedangkan browser sering
 * menawarkan VP8 dulu. Sisakan hanya H264 (+ RTX-nya) di m=video.
 * Kalau browser tak punya H264, SDP dibiarkan apa adanya (penonton pakai WHEP).
 */
export function preferH264(sdp) {
  const lines = sdp.split(/\r?\n/);
  const h264 = new Set();
  const rtx = new Set();
  for (const l of lines) {
    const m = l.match(/^a=rtpmap:(\d+) H264\/90000/);
    if (m) h264.add(m[1]);
  }
  for (const l of lines) {
    const m = l.match(/^a=fmtp:(\d+) .*apt=(\d+)/);
    if (m && h264.has(m[2])) rtx.add(m[1]);
  }
  if (!h264.size) return { sdp, ok: false };
  const keep = new Set([...h264, ...rtx]);
  const out = lines.map((l) => {
    if (!l.startsWith("m=video ")) return l;
    const p = l.split(" ");
    return [...p.slice(0, 3), ...p.slice(3).filter((x) => keep.has(x))].join(" ");
  });
  return { sdp: out.join("\r\n") + "\r\n", ok: true };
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
      const h264 = preferH264((pc.localDescription || offer).sdp);
      console.info("[whip]", h264.ok ? "codec H264 dipakai" : "H264 tidak tersedia di browser ini");
      const sdp = h264.sdp;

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
