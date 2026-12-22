"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  BellOff,
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  Flag,
  Gift,
  Headphones,
  Heart,
  MessageSquare,
  Pause,
  Play,
  Share2,
  Sparkles,
  Tag,
} from "lucide-react";
import { apiFetch, resolveMediaUrl, Track, TrackComment } from "@/lib/api";
import { getInitials } from "@/lib/banners";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { TrackCard } from "@/components/TrackCard";

function fmtDur(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function TrackDetailClient() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { currentTrack, isPlaying, playTrack } = usePlayer();

  const [track, setTrack] = useState<Track | null>(null);
  const [related, setRelated] = useState<Track[]>([]);
  const [comments, setComments] = useState<TrackComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [commentSort, setCommentSort] = useState<"new" | "old">("new");
  const [lyricsExpanded, setLyricsExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedLyrics, setCopiedLyrics] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  // Report modal state
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportSent, setReportSent] = useState(false);

  useEffect(() => {
    if (!params?.id) return;
    apiFetch<Track>(`/api/tracks/${params.id}`).then(setTrack).catch(() => {});
    apiFetch<Track[]>(`/api/tracks/${params.id}/related`).then(setRelated).catch(() => {});
    apiFetch<TrackComment[]>(`/api/tracks/${params.id}/comments`).then(setComments).catch(() => {});
  }, [params?.id]);

  if (!track) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        Загрузка трека...
      </div>
    );
  }

  const isActive = currentTrack?.id === track.id;
  const styleTagsList = track.style_tags
    ? track.style_tags
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const lyricsLines = (track.lyrics || "").split("\n");
  const isLongLyrics = lyricsLines.length > 12;
  const displayedLyrics =
    isLongLyrics && !lyricsExpanded ? lyricsLines.slice(0, 12).join("\n") : track.lyrics || "";

  const sortedComments = commentSort === "new" ? comments : [...comments].reverse();

  const handleLike = async () => {
    if (!user) {
      router.push("/auth");
      return;
    }
    const res = await apiFetch<{ liked: boolean; likes_count: number }>(`/api/tracks/${track.id}/like`, {
      method: "POST",
    });
    setTrack({ ...track, liked_by_me: res.liked, likes_count: res.likes_count });
  };

  const handleFollow = async () => {
    if (!user) {
      router.push("/auth");
      return;
    }
    setFollowBusy(true);
    try {
      const res = await apiFetch<{ following: boolean; followers_count: number }>(
        `/api/users/${encodeURIComponent(track.author.username)}/follow`,
        { method: "POST" }
      );
      setTrack({
        ...track,
        author: {
          ...track.author,
          is_following: res.following,
          followers_count: res.followers_count,
        },
      });
    } finally {
      setFollowBusy(false);
    }
  };

  const handleComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push("/auth");
      return;
    }
    if (!commentText.trim()) return;
    const created = await apiFetch<TrackComment>(`/api/tracks/${track.id}/comments`, {
      method: "POST",
      body: JSON.stringify({ content: commentText.trim() }),
    });
    setComments([created, ...comments]);
    setCommentText("");
  };

  const handleReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    await apiFetch(`/api/tracks/${track.id}/report`, {
      method: "POST",
      body: JSON.stringify({ reason: reportReason.trim() }),
    });
    setReportSent(true);
    setReportReason("");
    setTimeout(() => setShowReport(false), 1800);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyLyrics = () => {
    if (!track.lyrics) return;
    navigator.clipboard.writeText(track.lyrics).catch(() => {});
    setCopiedLyrics(true);
    setTimeout(() => setCopiedLyrics(false), 2000);
  };

  const isMyTrack = user?.id === track.author.id;

  return (
    <div className="space-y-6 py-2">
      {/* Rich Hero Banner Card */}
      <section
        className="rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden"
        style={{
          background: "linear-gradient(125deg, #16141a 0%, #3a1a14 52%, #b53f16 100%)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <button
          type="button"
          onClick={() => {
            setShowReport(!showReport);
            setReportSent(false);
          }}
          title="Пожаловаться на трек"
          className="absolute top-5 right-5 z-20 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/75 transition"
        >
          <Flag className="w-4 h-4" />
        </button>
        <div className="grid md:grid-cols-[220px_minmax(0,1fr)] gap-6 items-center relative z-10">
          {/* Cover + Play overlay */}
          <button
            type="button"
            onClick={() => playTrack(track, [track, ...related])}
            className="group relative w-48 h-48 sm:w-[220px] sm:h-[220px] mx-auto md:mx-0 rounded-2xl overflow-hidden shadow-2xl shrink-0"
          >
            <img
              src={resolveMediaUrl(track.cover_url)}
              alt={track.title}
              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/45 transition">
              <span
                className="w-14 h-14 rounded-full flex items-center justify-center text-white shadow-xl transition group-hover:scale-105"
                style={{ backgroundColor: "var(--accent)" }}
              >
                {isActive && isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </span>
            </span>
          </button>

          {/* Info & Actions */}
          <div className="space-y-4 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur font-bold uppercase tracking-wider">
                Трек · {track.model_version.replace("_", " ").toUpperCase()}
              </span>
              <Link
                href={`/trends?genre=${encodeURIComponent(track.genre)}`}
                className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur font-semibold transition"
              >
                {track.genre}
              </Link>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              {track.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-white/80">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> {fmtDur(track.duration_sec)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />{" "}
                {new Date(track.created_at).toLocaleDateString("ru-RU", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5" /> {track.plays_count} прослушиваний
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5" /> {track.likes_count} лайков
              </span>
            </div>

            {styleTagsList.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-white/70 mr-1" />
                {styleTagsList.slice(0, 6).map((tag) => (
                  <Link
                    key={tag}
                    href={`/trends?q=${encodeURIComponent(tag)}`}
                    className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] text-white/90 transition"
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            )}

            {/* Embedded Clickable Author Card + Follow Button */}
            <div className="rounded-2xl bg-black/25 border border-white/15 p-3 flex flex-wrap items-center justify-between gap-3 max-w-xl">
              <Link
                href={`/u/${encodeURIComponent(track.author.username)}`}
                className="flex items-center gap-3 group min-w-0"
              >
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0"
                  style={{ background: "linear-gradient(135deg, #ff662e, #ff944d)" }}
                >
                  {getInitials(track.author.display_name)}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm text-white group-hover:underline truncate">
                    {track.author.display_name}
                  </div>
                  <div className="text-xs text-white/70">
                    {track.author.followers_count || 0} подписчиков · Перейти в профиль →
                  </div>
                </div>
              </Link>

              {!isMyTrack && (
                <button
                  type="button"
                  disabled={followBusy}
                  onClick={handleFollow}
                  className="px-4 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0"
                  style={{
                    backgroundColor: track.author.is_following ? "rgba(255,255,255,0.16)" : "#ff662e",
                    color: "#ffffff",
                  }}
                >
                  {track.author.is_following ? (
                    <>
                      <BellOff className="w-3.5 h-3.5" /> Вы подписаны
                    </>
                  ) : (
                    <>
                      <Bell className="w-3.5 h-3.5" /> Подписаться
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Action Buttons Row */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => playTrack(track, [track, ...related])}
                className="px-5 py-2.5 rounded-full bg-white text-[#111] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:bg-white/90 transition"
              >
                {isActive && isPlaying ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" /> Пауза
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" /> Слушать
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleLike}
                className="px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition"
                style={{
                  backgroundColor: track.liked_by_me ? "#ff662e" : "rgba(255,255,255,0.14)",
                  color: "#ffffff",
                }}
              >
                <Heart className={`w-4 h-4 ${track.liked_by_me ? "fill-current" : ""}`} />
                {track.likes_count}
              </button>

              <a
                href={resolveMediaUrl(track.audio_url)}
                download={`${track.title}.mp3`}
                className="px-3.5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" /> Скачать
              </a>

              <button
                type="button"
                onClick={handleCopyLink}
                className="px-3.5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                {copiedLink ? "Скопировано" : "Поделиться"}
              </button>

              <Link
                href={`/gift/${track.id}`}
                className="px-3.5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition"
              >
                <Gift className="w-4 h-4" /> Открытка
              </Link>

              <Link
                href={`/create?mode=custom&prompt=${encodeURIComponent(track.title)}`}
                className="px-3.5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-4 h-4" /> Похожий
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Inline Moderation Report Drawer */}
      {showReport && (
        <div
          className="rounded-2xl p-4 space-y-3"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
        >
          {reportSent ? (
            <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              Спасибо! Жалоба отправлена на модерацию.
            </div>
          ) : (
            <form onSubmit={handleReport} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Укажите причину жалобы (нарушение авторских прав, недопустимый контент и т.д.)..."
                className="flex-1 h-[40px] px-4 rounded-full text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--bg-input)",
                  border: "1px solid var(--border-input)",
                  color: "var(--text-primary)",
                }}
              />
              <button type="submit" className="btn-accent px-5 h-[40px] text-xs shrink-0">
                Отправить жалобу
              </button>
            </form>
          )}
        </div>
      )}

      {/* 2-Column Content */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Lyrics Card */}
          {track.lyrics && (
            <div
              className="rounded-3xl p-6 space-y-4"
              style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-bold text-lg" style={{ color: "var(--text-heading)" }}>
                  Текст песни «{track.title}»
                </h2>
                <button
                  type="button"
                  onClick={handleCopyLyrics}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    border: "1px solid var(--border-light)",
                    color: "var(--text-primary)",
                  }}
                >
                  {copiedLyrics ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLyrics ? "Скопировано" : "Копировать"}
                </button>
              </div>

              <pre
                className="whitespace-pre-wrap text-sm font-sans leading-relaxed"
                style={{ color: "var(--text-primary)" }}
              >
                {displayedLyrics}
              </pre>

              {isLongLyrics && (
                <button
                  type="button"
                  onClick={() => setLyricsExpanded(!lyricsExpanded)}
                  className="btn-accent-outline px-4 py-1.5 text-xs"
                >
                  {lyricsExpanded ? "Свернуть" : "Показать полностью"}
                </button>
              )}
            </div>
          )}

          {/* Comments Card */}
          <div
            className="rounded-3xl p-6 space-y-4"
            style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-bold text-lg flex items-center gap-2" style={{ color: "var(--text-heading)" }}>
                <MessageSquare className="w-5 h-5" style={{ color: "var(--accent)" }} /> Комментарии ({comments.length})
              </h2>
              <div className="inline-flex p-1 rounded-full gap-1" style={{ backgroundColor: "var(--bg-subtle)" }}>
                {(
                  [
                    { id: "new", label: "Новые" },
                    { id: "old", label: "Старые" },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setCommentSort(s.id)}
                    className="px-3 py-1 rounded-full text-xs font-semibold transition"
                    style={{
                      backgroundColor: commentSort === s.id ? "var(--bg-card)" : "transparent",
                      color: commentSort === s.id ? "var(--text-heading)" : "var(--text-secondary)",
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {user ? (
              <form onSubmit={handleComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Напишите комментарий к треку..."
                  className="flex-1 h-[42px] px-4 rounded-full text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    border: "1px solid var(--border-input)",
                    color: "var(--text-primary)",
                  }}
                />
                <button type="submit" className="btn-accent px-5 h-[42px] text-sm">
                  Отправить
                </button>
              </form>
            ) : (
              <div
                className="rounded-2xl p-4 text-sm flex items-center justify-between gap-3"
                style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
              >
                <span>Войдите в аккаунт, чтобы оставить комментарий.</span>
                <Link href="/auth" className="font-semibold hover:underline shrink-0" style={{ color: "var(--accent)" }}>
                  Войти →
                </Link>
              </div>
            )}

            {sortedComments.length === 0 ? (
              <div className="text-center py-6 text-sm" style={{ color: "var(--text-muted)" }}>
                Пока нет комментариев. Будьте первым!
              </div>
            ) : (
              <div className="space-y-2.5">
                {sortedComments.map((c) => (
                  <div key={c.id} className="rounded-2xl p-3.5" style={{ backgroundColor: "var(--bg-subtle)" }}>
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/u/${encodeURIComponent(c.author.username)}`}
                        className="text-xs font-bold hover:underline"
                        style={{ color: "var(--accent)" }}
                      >
                        {c.author.display_name}
                      </Link>
                      <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {new Date(c.created_at).toLocaleDateString("ru-RU")}
                      </span>
                    </div>
                    <div className="text-sm mt-1" style={{ color: "var(--text-primary)" }}>
                      {c.content}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Right Column */}
        <aside
          className="lg:col-span-4 lg:sticky lg:top-20 rounded-3xl p-5 space-y-4"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base" style={{ color: "var(--text-heading)" }}>
              Ещё треки
            </h2>
            <Link
              href={`/u/${encodeURIComponent(track.author.username)}`}
              className="text-xs font-semibold inline-flex items-center gap-1 hover:underline"
              style={{ color: "var(--accent)" }}
            >
              Профиль автора <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {related.map((rt) => (
              <TrackCard key={rt.id} track={rt} playlist={related} compact minimal />
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
