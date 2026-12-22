"use client";

import Link from "next/link";
import { ArrowRight, Clock, Gift, Heart, Pause, Play, User as UserIcon } from "lucide-react";
import { resolveMediaUrl, Track } from "@/lib/api";
import { usePlayer } from "@/context/PlayerContext";

interface Props {
  track: Track;
  playlist?: Track[];
  onLike?: (trackId: string) => void;
  compact?: boolean;
  minimal?: boolean;
}

function fmtDur(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function TrackCard({ track, playlist, onLike, compact = false, minimal = false }: Props) {
  const { currentTrack, isPlaying, playTrack } = usePlayer();
  const isActive = currentTrack?.id === track.id;

  return (
    <div
      className="group flex items-center gap-3 rounded-2xl transition-all"
      style={{
        padding: compact ? "10px 12px" : "12px 14px",
        backgroundColor: "var(--bg-card)",
        border: isActive ? "1px solid var(--accent-border)" : "1px solid var(--border-light)",
      }}
    >
      {/* Square cover with circular play overlay */}
      <button
        type="button"
        onClick={() => playTrack(track, playlist)}
        className="relative w-14 h-14 rounded-xl overflow-hidden shrink-0"
        aria-label="Воспроизвести"
      >
        <img
          src={resolveMediaUrl(track.cover_url)}
          alt={track.title}
          className="w-full h-full object-cover"
        />
        <span
          className={`absolute inset-0 flex items-center justify-center transition ${
            isActive
              ? "bg-black/45 opacity-100"
              : "bg-black/20 opacity-0 group-hover:opacity-100 group-hover:bg-black/40"
          }`}
        >
          <span
            className="w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm border border-white/70 text-white shadow"
            style={{ backgroundColor: isActive ? "var(--accent)" : "rgba(0,0,0,0.5)" }}
          >
            {isActive && isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </span>
        </span>
        {!isActive && (
          <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-black/60 backdrop-blur-sm text-white flex items-center justify-center group-hover:opacity-0 transition">
            <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
          </span>
        )}
      </button>

      {/* Track title + author + meta */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Link
            href={`/track/${track.id}`}
            className="text-sm font-semibold truncate hover:underline"
            style={{ color: "var(--text-heading)" }}
          >
            {track.title}
          </Link>
          {track.gift_recipient && (
            <Link
              href={`/gift/${track.id}`}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              <Gift className="w-2.5 h-2.5" /> Открытка
            </Link>
          )}
        </div>

        {minimal ? (
          <div className="flex items-center gap-2 text-xs mt-0.5 truncate" style={{ color: "var(--text-secondary)" }}>
            <span className="truncate">{track.genre}</span>
            <span className="opacity-50">•</span>
            <span className="shrink-0">{fmtDur(track.duration_sec)}</span>
            <span className="opacity-50">•</span>
            <span className="inline-flex items-center gap-0.5 shrink-0">
              <Play className="w-2.5 h-2.5 fill-current" /> {track.plays_count}
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1 text-xs mt-0.5 truncate" style={{ color: "var(--text-secondary)" }}>
              <UserIcon className="w-3 h-3 shrink-0 opacity-70" />
              <Link
                href={`/u/${encodeURIComponent(track.author.username)}`}
                className="truncate hover:underline"
              >
                {track.author.display_name}
              </Link>
              <span className="opacity-50">•</span>
              <span className="truncate">{track.genre}</span>
            </div>

            <div className="flex items-center gap-3 text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" /> {fmtDur(track.duration_sec)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Play className="w-2.5 h-2.5 fill-current" /> {track.plays_count}
              </span>
              <button
                type="button"
                onClick={() => onLike?.(track.id)}
                className="inline-flex items-center gap-1 transition hover:opacity-80"
                style={{ color: track.liked_by_me ? "var(--accent)" : "var(--text-muted)" }}
              >
                <Heart className={`w-3 h-3 ${track.liked_by_me ? "fill-current" : ""}`} />
                {track.likes_count}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Circular right arrow */}
      {!minimal && (
        <Link
          href={`/track/${track.id}`}
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-subtle)",
            border: "1px solid var(--border-light)",
            color: "var(--text-secondary)",
          }}
          title="Открыть трек"
        >
          <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
