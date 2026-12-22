"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Gift, Pause, Play, Sparkles } from "lucide-react";
import { apiFetch, APP_NAME, resolveMediaUrl, Track } from "@/lib/api";
import { usePlayer } from "@/context/PlayerContext";

export function GiftCardClient() {
  const params = useParams<{ id: string }>();
  const { currentTrack, isPlaying, playTrack } = usePlayer();
  const [track, setTrack] = useState<Track | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    apiFetch<Track>(`/api/tracks/${params.id}`).then(setTrack).catch(() => {});
  }, [params?.id]);

  if (!track) {
    return (
      <div className="py-16 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        Открываем музыкальную открытку...
      </div>
    );
  }

  const isActive = currentTrack?.id === track.id;

  return (
    <div className="max-w-xl mx-auto py-6">
      <div
        className="rounded-[2rem] p-8 text-center space-y-6"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1.5px solid var(--accent-border)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <Gift className="w-4 h-4" /> Персональная музыкальная открытка
        </div>

        {track.gift_recipient && (
          <h1 className="text-3xl font-extrabold" style={{ color: "var(--text-heading)" }}>
            Для {track.gift_recipient} 🎉
          </h1>
        )}

        <div className="w-52 h-52 mx-auto rounded-3xl overflow-hidden shadow-lg">
          <img
            src={resolveMediaUrl(track.cover_url)}
            alt={track.title}
            className="w-full h-full object-cover"
          />
        </div>

        <div>
          <div className="text-xl font-bold" style={{ color: "var(--text-heading)" }}>
            {track.title}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            От: {track.author.display_name}
          </div>
        </div>

        {track.gift_message && (
          <p
            className="text-base leading-relaxed rounded-2xl p-4"
            style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-primary)" }}
          >
            «{track.gift_message}»
          </p>
        )}

        <button
          type="button"
          onClick={() => playTrack(track, [track])}
          className="btn-accent w-full py-4 text-[15px] inline-flex items-center justify-center gap-2"
        >
          {isActive && isPlaying ? (
            <>
              <Pause className="w-5 h-5 fill-current" /> Пауза
            </>
          ) : (
            <>
              <Play className="w-5 h-5 fill-current" /> Включить поздравительную песню
            </>
          )}
        </button>

        {track.lyrics && (
          <div className="text-left rounded-2xl p-4" style={{ backgroundColor: "var(--bg-subtle)" }}>
            <div className="text-xs font-semibold mb-2" style={{ color: "var(--text-muted)" }}>
              Текст поздравления:
            </div>
            <pre
              className="whitespace-pre-wrap text-sm font-sans leading-relaxed"
              style={{ color: "var(--text-primary)" }}
            >
              {track.lyrics}
            </pre>
          </div>
        )}

        <div className="pt-4" style={{ borderTop: "1px solid var(--border-light)" }}>
          <Link
            href="/create"
            className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
            style={{ color: "var(--accent)" }}
          >
            <Sparkles className="w-4 h-4" /> Создать свою песню в подарок в {APP_NAME} →
          </Link>
        </div>
      </div>
    </div>
  );
}
