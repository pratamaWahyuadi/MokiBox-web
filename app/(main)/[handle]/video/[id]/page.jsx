"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bookmark, Heart, Loader2, Music2, Share2, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { usePlayerStore } from "@/stores/usePlayerStore";
import { parseHandle, profileHref } from "@/lib/paths.js";
import VideoPlayer from "@/components/feed/VideoPlayer.jsx";
import VideoActions from "@/components/feed/VideoActions.jsx";
import CommentDrawer from "@/components/feed/CommentDrawer.jsx";
import CommentSection from "@/components/feed/CommentSection.jsx";
import HashtagText from "@/components/common/HashtagText.jsx";
import Avatar from "@/components/common/Avatar.jsx";
import Button from "@/components/common/Button.jsx";
import ErrorState from "@/components/common/ErrorState.jsx";
import Spinner from "@/components/common/Spinner.jsx";
import { ApiError } from "@/lib/apiError.js";
import { useSaveVideo } from "@/hooks/useSaveVideo.js";
import { useShareVideo } from "@/hooks/useShareVideo.js";

/**
 * Halaman Detail Video — /@username/video/:id.
 *
 * Mobile (<md): feed vertikal ala FYP milik user itu — video yang diklik
 * ditampilkan pertama, swipe ke bawah pindah ke video berikutnya dari
 * profil yang sama (bukan halaman info). Snap-scroll + IntersectionObserver
 * menentukan video aktif; hanya video aktif yang memuat HLS (anti 429).
 *
 * Desktop (>=md): 2 kolom — player kiri, panel info + komentar kanan.
 */
export default function VideoDetailPage({ params }) {
  const router = useRouter();
  const handle = parseHandle(params?.handle);
  const videoId = params?.id;

  const isMuted = usePlayerStore((s) => s.isMuted);
  const toggleMute = usePlayerStore((s) => s.toggleMute);

  const [video, setVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [drawerVideoId, setDrawerVideoId] = useState(null);
  const [videos, setVideos] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const containerRef = useRef(null);
  const itemRefs = useRef([]);
  const listForOwnerRef = useRef(null);
  const mountedRef = useRef(true);

  // Viewport desktop via matchMedia — CSS hidden saja tidak cukup karena
  // <video> dalam elemen display:none tetap memutar audio (double sound).
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchVideo = useCallback(async () => {
    if (!videoId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getVideoById(videoId);
      setVideo(res?.data || null);
    } catch (err) {
      setError(err);
      setVideo(null);
    } finally {
      setLoading(false);
    }
  }, [videoId]);

  useEffect(() => {
    fetchVideo();
  }, [fetchVideo]);

  // Setelah detail pertama termuat, ambil daftar video user itu dan
  // gantikan list dengan urutan aslinya (video diklik dipindah ke depan).
  useEffect(() => {
    if (!video) return;
    const ownerId = video.user?.id;
    if (!ownerId || ownerId === listForOwnerRef.current) return;
    listForOwnerRef.current = ownerId;
    // JANGAN pakai guard `alive` dari cleanup effect — di React StrictMode
    // dev effect dijalankan 2x (run -> cleanup -> run), cleanup membatalkan
    // hasil fetch run pertama dan run kedua di-skip guard ref -> list tidak
    // pernah terisi. Gunakan mountedRef level komponen: setVideos via
    // functional update aman untuk dipanggil walau effect basi.
    api
      .getUserVideos(ownerId, { limit: 50 })
      .then((res) => {
        if (!mountedRef.current) return;
        const list = (res?.data || []).filter((v) => !v.status || v.status === "READY");
        if (list.length === 0) return;
        // Video yang diklik tetap di posisi pertama. Item dari
        // users/:id/videos TIDAK punya field user -> isi dari detail awal
        // (semua video di list ini pemiliknya sama).
        const enriched = list.map((v) =>
          v.user ? v : { ...v, user: video.user, is_owner: video.is_owner }
        );
        setVideos((prev) => {
          const base = prev.some((v) => v.id === video.id)
            ? prev
            : [video, ...prev.filter((v) => v.id !== video.id)];
          const missing = enriched.filter((v) => !base.some((b) => b.id === v.id));
          return missing.length ? [...base, ...missing] : base;
        });
      })
      .catch(() => {
        // gagal: reset supaya bisa dicoba lagi
        listForOwnerRef.current = null;
      });
  }, [video]);

  // Item dari users/:id/videos TIDAK menyertakan hls_playlist_url /
  // thumbnail_url (hanya metadata). Video tanpa playlist tidak akan pernah
  // termuat (buffering selamanya). Saat video itu JADI aktif dan playlist-nya
  // kosong, ambil detail lengkap via GET /videos/:id lalu merge ke list.
  useEffect(() => {
    const active = videos[activeIndex];
    if (!active || active.hls_playlist_url) return;
    let cancelled = false;
    api
      .getVideoById(active.id)
      .then((res) => {
        const full = res?.data;
        if (!full || cancelled || !mountedRef.current) return;
        setVideos((prev) =>
          prev.map((v) => (v.id === full.id ? { ...v, ...full, user: v.user || full.user } : v))
        );
      })
      .catch(() => {
        // playlist tetap null -> player akan tetap menunggu; retry saat
        // video ini aktif lagi (dependency activeIndex berubah).
      });
    return () => {
      cancelled = true;
    };
  }, [videos, activeIndex]);

  // IntersectionObserver: video yang paling terlihat = yang aktif.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const container = containerRef.current;
    if (!container || videos.length === 0) return undefined;

    const onIntersect = (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (visible.length > 0) {
        const idxAttr = visible[0].target.getAttribute("data-index");
        const idx = idxAttr ? Number(idxAttr) : 0;
        setActiveIndex((prev) => (prev === idx ? prev : idx));
      }
    };

    const observer = new IntersectionObserver(onIntersect, {
      root: container,
      threshold: [0.5, 0.85],
    });
    itemRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [videos.length]);

  const onTrackView = useCallback((id) => {
    api.trackView(id).catch(() => {});
  }, []);

  const onToggleLike = async (vid, currentlyLiked) => {
    // `videos` dipakai feed mobile, `video` dipakai panel desktop.
    const setLiked = (liked) => {
      const patch = (v) =>
        v && v.id === vid && Boolean(v.liked_by_me) !== liked
          ? { ...v, liked_by_me: liked, likes_count: v.likes_count + (liked ? 1 : -1) }
          : v;
      setVideos((prev) => prev.map(patch));
      setVideo(patch);
    };
    setLiked(!currentlyLiked);
    try {
      if (currentlyLiked) {
        await api.unlikeVideo(vid);
      } else {
        await api.likeVideo(vid);
      }
    } catch (err) {
      setLiked(currentlyLiked);
      if (!(err instanceof ApiError)) throw err;
    }
  };

  const bumpComments = useCallback((id, delta) => {
    setVideos((prev) =>
      prev.map((v) =>
        v && v.id === id
          ? { ...v, comments_count: Math.max(0, v.comments_count + delta) }
          : v
      )
    );
    setVideo((v) =>
      v && v.id === id
        ? { ...v, comments_count: Math.max(0, v.comments_count + delta) }
        : v
    );
  }, []);

  /** Hapus video (owner). Setelah sukses kembali ke profil. */
  const handleDeleteVideo = async () => {
    if (!video || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteVideo(video.id);
      router.replace(profileHref(video.user));
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? `[${err.code}] ${err.message}` : "Gagal menghapus video."
      );
      setDeleting(false);
    }
  };

  // Video non-READY (owner melihat video sendiri yang masih PROCESSING /
  // FAILED): backend GET /videos/:id untuk owner membolakannya tanpa
  // hls_playlist_url. Tampilkan status jelas + polling status sampai READY.
  // CATATAN: hook harus dipanggil sebelum early-return apapun (Rules of Hooks).
  const notReady = Boolean(video && video.status && video.status !== "READY");
  const activeVideoId = video?.id || null;
  const videoStatus = video?.status || null;

  useEffect(() => {
    if (!notReady || videoStatus === "FAILED" || !activeVideoId) return undefined;
    // Poll tiap 5 detik; begitu READY -> refetch detail lengkap.
    const timer = setInterval(async () => {
      try {
        const s = await api.getVideoStatus(activeVideoId);
        if (s?.data?.status === "READY") {
          fetchVideo();
        }
      } catch {
        // diam — poll berikutnya coba lagi
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [notReady, activeVideoId, videoStatus, fetchVideo]);

  if (loading) {
    return (
      <div className="h-full w-full bg-moki-bg flex items-center justify-center">
        <Spinner size={32} />
      </div>
    );
  }

  if (error || !video) {
    return (
      <div className="h-full w-full bg-moki-bg flex flex-col items-center justify-center px-6 text-center">
        <ErrorState
          error={error}
          onRetry={fetchVideo}
          title={error instanceof ApiError && error.code === "NOT_FOUND" ? "Video tidak ditemukan" : "Gagal memuat video"}
        />
        <button
          type="button"
          onClick={() => router.push("/home")}
          className="text-sm text-moki-mute hover:text-moki-text underline mt-1"
        >
          Kembali ke Beranda
        </button>
      </div>
    );
  }

  if (notReady) {
    return (
      <div className="h-full w-full bg-moki-bg flex flex-col items-center justify-center px-6 text-center">
        <Loader2 className={`w-10 h-10 text-moki-mute mb-3 ${video.status === "PROCESSING" ? "animate-spin" : ""}`} />
        <p className="text-sm font-semibold text-moki-text">
          {video.status === "FAILED"
            ? "Video gagal diproses"
            : "Video sedang diproses…"}
        </p>
        <p className="text-xs text-moki-mute mt-1 max-w-xs">
          {video.status === "FAILED"
            ? "Coba hapus dan upload ulang video ini."
            : "Halaman ini akan otomatis memuat video begitu siap."}
        </p>
        <button
          type="button"
          onClick={() => router.push(profileHref(video.user))}
          className="mt-4 px-4 py-2 rounded-full bg-moki-accent text-moki-bg text-sm font-semibold hover:brightness-110"
        >
          Kembali ke Profil
        </button>
        {video.is_owner ? (
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            className="mt-2 inline-flex items-center gap-1.5 text-xs text-red-500 hover:underline"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus video ini
          </button>
        ) : null}

        {deleteOpen ? (
          <DeleteVideoDialog
            deleting={deleting}
            error={deleteError}
            onClose={() => {
              if (!deleting) setDeleteOpen(false);
            }}
            onConfirm={handleDeleteVideo}
          />
        ) : null}
      </div>
    );
  }

  const goProfile = () => router.push(profileHref(video.user));

  // Daftar untuk feed mobile: hasil getUserVideos kalau sudah ada, kalau
  // belum (fallback) cukup video yang diklik.
  const feedList = videos.length > 0 ? videos : [video];

  return (
    <div className="h-full w-full bg-moki-bg">
      {/* Mobile: feed vertikal video milik user itu. Video yang diklik
          selalu jadi item pertama; swipe ke bawah = video berikutnya. */}
      <div
        ref={containerRef}
        className="md:hidden h-full w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar"
      >
        {feedList.map((v, idx) => (
          <section
            key={v.id}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            data-index={idx}
            className="relative h-full w-full snap-start"
          >
            <VideoPlayer
              video={v}
              isActive={idx === activeIndex}
              isMuted={isMuted}
              onToggleMute={toggleMute}
              onPlayStart={onTrackView}
            />
            {idx === 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => router.back()}
                  className="absolute top-3 left-3 z-20 w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center"
                  aria-label="Kembali"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                {video.is_owner ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteOpen(true);
                    }}
                    className="absolute top-4 right-16 z-20 w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center"
                    aria-label="Hapus video"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                ) : null}
              </>
            ) : null}
            <VideoActions
              video={v}
              onToggleLike={() => onToggleLike(v.id, v.liked_by_me)}
              onOpenComments={() => setDrawerVideoId(v.id)}
            />
          </section>
        ))}
      </div>

      <CommentDrawer
        open={Boolean(drawerVideoId)}
        onClose={() => setDrawerVideoId(null)}
        videoId={drawerVideoId}
        onCommentAdded={bumpComments}
      />

      {/* Desktop: player kiri + panel info/komentar kanan (tetap single video).
          isDesktop via matchMedia: <video> dalam container display:none Tetap
          PLAYING (audio double di mobile). isActive=false di mobile mematikan
          attach HLS + play pada player desktop. */}
      <div className="hidden md:flex h-full">
        <div className="flex-1 flex items-center justify-center p-6 min-w-0">
          <div className="relative h-full max-h-[90vh] aspect-[9/16] rounded-xl overflow-hidden shadow-xl">
            <VideoPlayer
              video={video}
              isActive={isDesktop}
              isMuted={isMuted}
              onToggleMute={toggleMute}
              onPlayStart={onTrackView}
            />
          </div>
        </div>

        <aside className="w-[420px] border-l border-moki-line flex flex-col bg-moki-bg">
          <header className="flex items-center gap-3 px-4 py-3 border-b border-moki-line">
            <button
              type="button"
              onClick={() => router.push("/home")}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold">Video</span>
            {video.is_owner ? (
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
                className="ml-auto w-9 h-9 rounded-full flex items-center justify-center text-moki-mute hover:text-red-500 hover:bg-moki-surface"
                aria-label="Hapus video"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            ) : null}
          </header>

          <div className="px-4 py-3 border-b border-moki-line">
            <div className="flex items-start gap-3">
              <button type="button" onClick={goProfile} aria-label={`Profil @${video.user.username}`}>
                <Avatar src={video.user.avatar_url} alt={video.user.display_name} size={44} />
              </button>
              <div className="flex-1 min-w-0">
                <button
                  type="button"
                  onClick={goProfile}
                  className="text-sm font-semibold hover:underline"
                >
                  {video.user.display_name}
                </button>
                <p className="text-xs text-moki-mute">@{video.user.username}</p>
                {video.title ? <p className="text-sm mt-2">{video.title}</p> : null}
                {video.description ? (
                  <p className="text-xs text-moki-mute mt-1 whitespace-pre-wrap">
                    <HashtagText text={video.description} linkClassName="font-semibold text-moki-accent hover:underline" />
                  </p>
                ) : null}
                <div className="mt-2 flex items-center gap-2 text-xs text-moki-mute">
                  <Music2 className="w-3.5 h-3.5" />
                  <span className="truncate">original sound — {video.user.display_name}</span>
                </div>
              </div>
              {!video.is_owner ? <FollowButton userId={video.user.id} /> : null}
            </div>
            <DesktopActions
              video={video}
              onToggleLike={() => onToggleLike(video.id, Boolean(video.liked_by_me))}
            />
          </div>

          <div className="flex-1 min-h-0">
            <CommentSection videoId={video.id} onCommentAdded={bumpComments} />
          </div>
        </aside>
      </div>

      {deleteOpen ? (
        <DeleteVideoDialog
          deleting={deleting}
          error={deleteError}
          onClose={() => {
            if (!deleting) setDeleteOpen(false);
          }}
          onConfirm={handleDeleteVideo}
        />
      ) : null}
    </div>
  );
}

/**
 * Dialog konfirmasi hapus video. Dipakai di halaman normal maupun layar
 * status non-READY (video sedang diproses / gagal).
 */
function DeleteVideoDialog({ deleting, error, onClose, onConfirm }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Hapus video"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-moki-surface border border-moki-line rounded-2xl p-5 shadow-xl"
      >
        <h2 className="text-base font-bold text-moki-text">Hapus video ini?</h2>
        <p className="mt-2 text-sm text-moki-mute leading-relaxed">
          Video akan dihapus permanen dari profil kamu. Tindakan ini tidak bisa
          dibatalkan.
        </p>
        {error ? <p className="mt-3 text-xs text-moki-accent">{error}</p> : null}
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" type="button" onClick={onClose} disabled={deleting}>
            Batal
          </Button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            {deleting ? "Menghapus…" : "Hapus"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Like, simpan, dan share di panel info desktop. */
function DesktopActions({ video, onToggleLike }) {
  const { saved, toggleSave } = useSaveVideo(video);
  const { share, shareToast } = useShareVideo(video);
  const liked = Boolean(video.liked_by_me);

  return (
    <div className="mt-3 flex items-center gap-2">
      <Button size="sm" variant="outline" onClick={onToggleLike} aria-pressed={liked} aria-label="Like">
        <Heart className={`w-4 h-4 ${liked ? "fill-moki-accent text-moki-accent" : ""}`} />
        {video.likes_count}
      </Button>
      <Button size="sm" variant="outline" onClick={toggleSave} aria-pressed={saved}>
        <Bookmark className={`w-4 h-4 ${saved ? "fill-moki-ink text-moki-ink" : ""}`} />
        {saved ? "Tersimpan" : "Simpan"}
      </Button>
      <Button size="sm" variant="outline" onClick={share}>
        <Share2 className="w-4 h-4" />
        {shareToast || "Share"}
      </Button>
    </div>
  );
}

function FollowButton({ userId }) {
  const [following, setFollowing] = useState(false);
  // Sibuk sampai status follow yang sebenarnya diketahui.
  const [busy, setBusy] = useState(true);

  // VideoObject.user tidak membawa is_following, jadi ambil dari profil.
  useEffect(() => {
    let alive = true;
    setBusy(true);
    api
      .getUserByIdOrUsername(userId)
      .then((res) => {
        if (alive) setFollowing(Boolean(res?.data?.is_following));
      })
      .catch(() => {
        // status tidak diketahui -> tetap tawarkan Follow (backend idempoten)
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    const was = following;
    setFollowing(!was);
    try {
      if (was) {
        await api.unfollowUser(userId);
      } else {
        await api.followUser(userId);
      }
    } catch (err) {
      setFollowing(was);
      if (!(err instanceof ApiError)) throw err;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      size="sm"
      variant={following ? "outline" : "primary"}
      onClick={toggle}
      disabled={busy}
    >
      {following ? "Following" : "Follow"}
    </Button>
  );
}
