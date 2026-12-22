"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  Check,
  Crown,
  Headphones,
  Heart,
  Music,
  Play,
  Settings,
  Share2,
  Users,
} from "lucide-react";
import { apiFetch, PublicProfile, Track } from "@/lib/api";
import { getBannerGradient, getInitials } from "@/lib/banners";
import { TrackCard } from "@/components/TrackCard";
import { useAuth } from "@/context/AuthContext";
import { usePlayer } from "@/context/PlayerContext";

type ProfileTab = "popular" | "new" | "liked";

export function PublicProfileClient() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { playTrack } = usePlayer();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState<ProfileTab>("popular");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loadingTracks, setLoadingTracks] = useState(true);
  const [followBusy, setFollowBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const username = params?.username ? decodeURIComponent(params.username) : "";

  useEffect(() => {
    if (!username) return;
    setNotFound(false);
    apiFetch<PublicProfile>(`/api/users/${encodeURIComponent(username)}`)
      .then(setProfile)
      .catch(() => setNotFound(true));
  }, [username]);

  useEffect(() => {
    if (!username) return;
    setLoadingTracks(true);
    apiFetch<Track[]>(`/api/users/${encodeURIComponent(username)}/tracks?tab=${tab}`)
      .then(setTracks)
      .catch(() => setTracks([]))
      .finally(() => setLoadingTracks(false));
  }, [username, tab]);

  const handleFollow = async () => {
    if (!profile) return;
    if (!user) {
      router.push("/auth");
      return;
    }
    setFollowBusy(true);
    try {
      const res = await apiFetch<{ following: boolean; followers_count: number }>(
        `/api/users/${encodeURIComponent(profile.username)}/follow`,
        { method: "POST" }
      );
      setProfile({
        ...profile,
        is_following: res.following,
        followers_count: res.followers_count,
      });
    } finally {
      setFollowBusy(false);
    }
  };

  const handleLike = async (trackId: string) => {
    if (!user) {
      router.push("/auth");
      return;
    }
    try {
      const res = await apiFetch<{ liked: boolean; likes_count: number }>(`/api/tracks/${trackId}/like`, {
        method: "POST",
      });
      setTracks((prev) =>
        prev.map((t) => (t.id === trackId ? { ...t, liked_by_me: res.liked, likes_count: res.likes_count } : t))
      );
    } catch {
      // ignore
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (notFound) {
    return (
      <div className="max-w-lg mx-auto py-20 text-center space-y-4">
        <h1 className="text-2xl font-extrabold" style={{ color: "var(--text-heading)" }}>
          Автор не найден
        </h1>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Возможно, ссылка устарела или пользователь изменил адрес страницы.
        </p>
        <Link href="/trends" className="btn-accent inline-block px-6 py-2.5 text-sm">
          Перейти к трендам
        </Link>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="py-12 space-y-4">
        <div className="h-48 rounded-3xl animate-pulse" style={{ backgroundColor: "var(--bg-subtle)" }} />
        <div className="h-24 rounded-3xl animate-pulse" style={{ backgroundColor: "var(--bg-subtle)" }} />
      </div>
    );
  }

  return (
    <div className="space-y-6 py-2">
      {/* Artist Header Card with Cover Banner & Overlapping Avatar */}
      <section
        className="rounded-3xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-light)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        {/* Banner */}
        <div
          className="h-40 sm:h-48 w-full relative overflow-hidden"
          style={{ background: getBannerGradient(profile.banner_style) }}
        >
          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_80%_20%,#ffffff_0%,transparent_55%)]" />
        </div>

        {/* Avatar + Info + Actions */}
        <div className="px-5 sm:px-7 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 relative z-10">
            <div className="flex items-end gap-4">
              <div
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center text-2xl sm:text-3xl font-extrabold text-white shrink-0 shadow-xl"
                style={{
                  background: "linear-gradient(135deg, #ff662e, #ff944d)",
                  border: "4px solid var(--bg-card)",
                }}
              >
                {getInitials(profile.display_name)}
              </div>

              <div className="pb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight" style={{ color: "var(--text-heading)" }}>
                    {profile.display_name}
                  </h1>
                  {profile.is_pro && (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      <Crown className="w-3 h-3" /> PRO
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium mt-0.5" style={{ color: "var(--text-muted)" }}>
                  @{profile.username}
                </div>
              </div>
            </div>

            {/* Action buttons: Follow + Play All + Share */}
            <div className="flex flex-wrap items-center gap-2 sm:pb-1">
              {profile.is_me ? (
                <Link
                  href="/profile"
                  className="btn-accent-outline px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <Settings className="w-4 h-4" /> Редактировать профиль
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={followBusy}
                  onClick={handleFollow}
                  className={
                    profile.is_following
                      ? "px-5 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition"
                      : "btn-accent px-5 py-2.5 text-sm inline-flex items-center gap-1.5"
                  }
                  style={
                    profile.is_following
                      ? {
                          backgroundColor: "var(--bg-subtle)",
                          border: "1px solid var(--border-light)",
                          color: "var(--text-primary)",
                        }
                      : undefined
                  }
                >
                  {profile.is_following ? (
                    <>
                      <BellOff className="w-4 h-4" /> Вы подписаны
                    </>
                  ) : (
                    <>
                      <Bell className="w-4 h-4" /> Подписаться
                    </>
                  )}
                </button>
              )}

              {tracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => playTrack(tracks[0], tracks)}
                  className="btn-accent-outline px-4 py-2.5 text-sm inline-flex items-center gap-1.5"
                >
                  <Play className="w-4 h-4 fill-current" /> Слушать всё
                </button>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="px-4 py-2.5 rounded-full text-sm font-medium inline-flex items-center gap-1.5 transition hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  border: "1px solid var(--border-light)",
                  color: "var(--text-primary)",
                }}
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4" />}
                <span>{copied ? "Скопировано" : "Поделиться"}</span>
              </button>
            </div>
          </div>

          {/* Bio */}
          <p className="mt-4 text-sm leading-relaxed max-w-2xl" style={{ color: "var(--text-secondary)" }}>
            {profile.bio || "Автор создаёт уникальную музыку и песни в нейросети."}
          </p>

          {/* Clear Stats Bar */}
          <div
            className="mt-5 pt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm"
            style={{ borderTop: "1px solid var(--border-light)" }}
          >
            <div className="inline-flex items-center gap-1.5">
              <Music className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <b style={{ color: "var(--text-heading)" }}>{profile.tracks_count}</b>
              <span style={{ color: "var(--text-secondary)" }}>треков</span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Headphones className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <b style={{ color: "var(--text-heading)" }}>{profile.total_plays}</b>
              <span style={{ color: "var(--text-secondary)" }}>прослушиваний</span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Heart className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <b style={{ color: "var(--text-heading)" }}>{profile.total_likes}</b>
              <span style={{ color: "var(--text-secondary)" }}>лайков</span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <b style={{ color: "var(--text-heading)" }}>{profile.followers_count}</b>
              <span style={{ color: "var(--text-secondary)" }}>подписчиков</span>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <b style={{ color: "var(--text-heading)" }}>{profile.following_count}</b>
              <span style={{ color: "var(--text-secondary)" }}>подписок</span>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-6" style={{ borderBottom: "1px solid var(--border-light)" }}>
        {(
          [
            { id: "popular", label: "Популярные" },
            { id: "new", label: "Новые треки" },
            { id: "liked", label: "Понравившиеся" },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="pb-3 text-sm font-semibold transition relative"
              style={{
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {t.label}
              {active && (
                <span
                  className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-full"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Track List */}
      {loadingTracks ? (
        <div className="grid md:grid-cols-2 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-[78px] rounded-2xl animate-pulse" style={{ backgroundColor: "var(--bg-subtle)" }} />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div
          className="rounded-3xl p-10 text-center text-sm"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-light)",
            color: "var(--text-muted)",
          }}
        >
          {tab === "liked" ? "Автор пока не отмечал понравившиеся треки." : "У автора пока нет публичных треков."}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {tracks.map((tr) => (
            <TrackCard key={tr.id} track={tr} playlist={tracks} onLike={handleLike} />
          ))}
        </div>
      )}
    </div>
  );
}
