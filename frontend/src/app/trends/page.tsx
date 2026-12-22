"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Flame } from "lucide-react";
import { apiFetch, Track } from "@/lib/api";
import { TrackCard } from "@/components/TrackCard";
import { useAuth } from "@/context/AuthContext";

function TrendsInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();

  const [sort, setSort] = useState<"trending" | "top" | "new">("trending");
  const [genre, setGenre] = useState(searchParams.get("genre") || "");
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [genres, setGenres] = useState<{ name: string; count: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setGenre(searchParams.get("genre") || "");
    setQ(searchParams.get("q") || "");
  }, [searchParams]);

  useEffect(() => {
    apiFetch<{ name: string; count: number }[]>("/api/tracks/genres").then(setGenres).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ sort, limit: "40" });
    if (genre) params.set("genre", genre);
    if (q) params.set("q", q);
    apiFetch<Track[]>(`/api/tracks?${params.toString()}`)
      .then(setTracks)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [sort, genre, q]);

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

  return (
    <div className="space-y-6 py-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-[28px] font-extrabold flex items-center gap-2.5" style={{ color: "var(--text-heading)" }}>
          <Flame className="w-7 h-7" style={{ color: "var(--accent)" }} />
          Сейчас в тренде
        </h1>
        <div className="flex gap-2">
          {[
            { id: "trending", label: "В тренде" },
            { id: "top", label: "Топ" },
            { id: "new", label: "Новинки" },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSort(s.id as "trending" | "top" | "new")}
              className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition"
              style={{
                backgroundColor: sort === s.id ? "var(--accent)" : "var(--bg-card)",
                color: sort === s.id ? "#ffffff" : "var(--text-secondary)",
                border: sort === s.id ? "1px solid var(--accent)" : "1px solid var(--border-light)",
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setGenre("")}
          className="px-3.5 py-1.5 rounded-full text-xs font-medium transition"
          style={{
            backgroundColor: !genre ? "var(--accent-soft)" : "var(--bg-card)",
            color: !genre ? "var(--accent)" : "var(--text-secondary)",
            border: !genre ? "1px solid var(--accent-border)" : "1px solid var(--border-light)",
          }}
        >
          Все жанры
        </button>
        {genres.map((g) => (
          <button
            key={g.name}
            type="button"
            onClick={() => setGenre(g.name)}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium transition"
            style={{
              backgroundColor: genre === g.name ? "var(--accent-soft)" : "var(--bg-card)",
              color: genre === g.name ? "var(--accent)" : "var(--text-secondary)",
              border: genre === g.name ? "1px solid var(--accent-border)" : "1px solid var(--border-light)",
            }}
          >
            {g.name}
          </button>
        ))}
      </div>

      {q && (
        <div className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Поиск: <b style={{ color: "var(--text-heading)" }}>«{q}»</b>{" "}
          <button type="button" onClick={() => setQ("")} className="ml-2 underline" style={{ color: "var(--accent)" }}>
            Сбросить
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid md:grid-cols-2 gap-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-[78px] rounded-2xl animate-pulse" style={{ backgroundColor: "var(--bg-subtle)" }} />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div
          className="rounded-3xl p-10 text-center text-sm"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)", color: "var(--text-muted)" }}
        >
          По вашему фильтру пока нет треков.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {tracks.map((track) => (
            <TrackCard key={track.id} track={track} playlist={tracks} onLike={handleLike} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function TrendsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Загрузка...</div>}>
      <TrendsInner />
    </Suspense>
  );
}
