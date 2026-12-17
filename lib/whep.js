// lib/whep.js
// WHEP (WebRTC-HTTP Egress Protocol) — nonton live langsung via WebRTC.
//
// Kenapa WHEP untuk viewer:
// - HLS MediaMTX membawa video H.264 dan audio AAC/Opus, tapi hasil konversi
//   dari WebRTC bisa kehilangan salah satu track (kasus umum: video VP8/VP9
//   tidak bisa dimux ke HLS -> penonton hanya dapat audio, layar hitam).
// - WHEP menerima track asli dari publisher (VP8/VP9/H264 + Opus) sehingga
//   video dan suara selalu tampil, plus latensi jauh lebih rendah.
// - HLS tetap dipakai sebagai fallback kalau WebRTC diblokir jaringan.
//
// Endpoint MediaMTX: https://live.mokibox.my.id/<path>/whep
// (path sama dengan yang ada di webrtc_url dari API live stream).

/** Turunkan URL WHEP dari `webrtc_url` API (https://host/<path>). */
export function deriveWhepUrl(webrtcUrl) {
  if (!webrtcUrl) return "";
  return `${String(webrtcUrl).replace(/\/+$/, "")}/whep`;
}

/** Tunggu ICE gathering selesai (WHEP non-trickle), dengan batas waktu. */
function waitIceGathering(pc, timeoutMs = 1500) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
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
 * Mainkan stream via WHEP.
 *
 * - url: endpoint WHEP (https://.../<path>/whep).
 * - onStream(MediaStream): dipanggil sekali saat track pertama datang;
 *   track berikutnya otomatis masuk ke MediaStream yang sama.
 * - onState: "connecting" | "live" | "failed" | "disconnected".
 * - pcConfig: opsional (default STUN Google).
 *
 * Balikkan handle { pc, stop() }; stop() mengakhiri sesi WHEP (DELETE) lalu
 * menutup PeerConnection. Throw kalau signaling gagal.
 */
export async function playWhep({ url, onStream, onState, pcConfig }) {
  if (typeof RTCPeerConnection === "undefined") {
    throw new Error("Browser ini tidak mendukung WebRTC.");
  }

  const notify = (s) => {
    try {
      if (onState) onState(s);
    } catch {
      // callback error tidak boleh menggagalkan playback
    }
  };
  notify("connecting");

  const pc = new RTCPeerConnection(
    pcConfig || { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }
  );
  const remoteStream = new MediaStream();
  let streamSent = false;

  const handle = {
    pc,
    sessionUrl: null,
    stop: async () => {
      try {
        if (handle.sessionUrl) {
          await fetch(handle.sessionUrl, { method: "DELETE" });
        }
      } catch {
        // best effort — sesi berakhir juga saat pc ditutup
      }
      try {
        pc.close();
      } catch {
        // ignore
      }
    },
  };

  try {
    pc.ontrack = (ev) => {
      remoteStream.addTrack(ev.track);
      if (!streamSent) {
        streamSent = true;
        try {
          if (onStream) onStream(remoteStream);
        } catch {
          // ignore
        }
      }
    };
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "connected") notify("live");
      else if (pc.connectionState === "failed") notify("failed");
      else if (pc.connectionState === "disconnected") notify("disconnected");
    });

    // Minta video + audio (m-line tetap ada walau salah satu track tidak
    // tersedia di stream — server cukup menjawab yang ada).
    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addTransceiver("audio", { direction: "recvonly" });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitIceGathering(pc);

    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/sdp" },
      body: pc.localDescription.sdp,
    });
    if (res.status !== 201) {
      const body = (await res.text().catch(() => "")).slice(0, 200);
      throw new Error(`Server WHEP menolak (${res.status})${body ? `: ${body}` : ""}`);
    }

    const answer = await res.text();
    const loc = res.headers.get("location") || "";
    if (loc) {
      try {
        handle.sessionUrl = new URL(loc, url).toString();
      } catch {
        handle.sessionUrl = null;
      }
    }
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
    return handle;
  } catch (err) {
    try {
      pc.close();
    } catch {
      // ignore
    }
    throw err;
  }
}
