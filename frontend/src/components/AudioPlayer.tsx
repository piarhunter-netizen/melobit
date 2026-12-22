"use client";

import Link from "next/link";
import {
  Download,
  Mic2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { resolveMediaUrl } from "@/lib/api";

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function AudioPlayer() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    repeat,
    shuffle,
    showLyrics,
    togglePlay,
    playNext,
    playPrev,
    seek,
    setVolume,
    setRepeat,
    setShuffle,
    setShowLyrics,
  } = usePlayer();

  if (!currentTrack) return null;

  const total = duration || currentTrack.duration_sec || 100;
  const pct = Math.min(100, Math.max(0, (currentTime / total) * 100));

  return (
    <>
      {showLyrics && (
        <div
          className="fixed bottom-28 right-5 z-50 w-80 sm:w-96 max-h-[60vh] overflow-y-auto rounded-2xl p-5"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-light)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-sm font-bold" style={{ color: "var(--text-heading)" }}>
                {currentTrack.title}
              </div>
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                Текст песни
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowLyrics(false)}
              className="p-1.5 rounded-full"
              style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-subtle)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <pre
            className="whitespace-pre-wrap text-sm font-sans leading-relaxed"
            style={{ color: "var(--text-primary)" }}
          >
            {currentTrack.lyrics || "Инструментальный трек (без слов)."}
          </pre>
        </div>
      )}

      <div
        className="fixed bottom-0 left-0 lg:left-[264px] right-0 z-40 px-4 lg:px-7 py-3"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderTop: "1px solid var(--border-light)",
          boxShadow: "var(--shadow-player)",
        }}
      >
        <div className="max-w-[1120px] mx-auto flex flex-col sm:flex-row items-center gap-3 sm:gap-6">
          {/* Left: Track Info */}
          <div className="flex items-center gap-3 w-full sm:w-60 shrink-0">
            <img
              src={resolveMediaUrl(currentTrack.cover_url)}
              alt={currentTrack.title}
              className="w-12 h-12 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0 flex-1">
              <Link
                href={`/track/${currentTrack.id}`}
                className="block text-sm font-semibold truncate hover:underline"
                style={{ color: "var(--text-heading)" }}
              >
                {currentTrack.title}
              </Link>
              <Link
                href={`/u/${encodeURIComponent(currentTrack.author.username)}`}
                className="block text-xs truncate hover:underline"
                style={{ color: "var(--text-muted)" }}
              >
                {currentTrack.author.display_name}
              </Link>
            </div>
          </div>

          {/* Center: Controls + Progress */}
          <div className="flex-1 w-full max-w-[520px] flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setShuffle(!shuffle)}
                className="p-1.5 transition"
                style={{ color: shuffle ? "var(--accent)" : "var(--text-secondary)" }}
                title="Перемешать"
              >
                <Shuffle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={playPrev}
                className="p-1.5 transition"
                style={{ color: "var(--text-primary)" }}
                title="Предыдущий"
              >
                <SkipBack className="w-4 h-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="w-11 h-11 rounded-full flex items-center justify-center transition hover:scale-105"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "#ffffff",
                  boxShadow: "var(--shadow-glow)",
                }}
                title={isPlaying ? "Пауза" : "Играть"}
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={playNext}
                className="p-1.5 transition"
                style={{ color: "var(--text-primary)" }}
                title="Следующий"
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => setRepeat(!repeat)}
                className="p-1.5 transition"
                style={{ color: repeat ? "var(--accent)" : "var(--text-secondary)" }}
                title="Повтор"
              >
                <Repeat className="w-4 h-4" />
              </button>
            </div>

            <div className="w-full flex items-center gap-2.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
              <span className="w-9 text-right">{formatTime(currentTime)}</span>
              <div className="relative flex-1 h-4 flex items-center group cursor-pointer">
                <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--border-light)" }}>
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: "var(--accent)" }}
                  />
                </div>
                <div
                  className="w-3.5 h-3.5 rounded-full pointer-events-none absolute -ml-1.5 shadow transition-transform group-hover:scale-110"
                  style={{
                    left: `${pct}%`,
                    backgroundColor: "var(--accent)",
                    border: "2px solid var(--bg-sidebar)",
                  }}
                />
                <input
                  type="range"
                  min={0}
                  max={total}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => seek(Number(e.target.value))}
                  className="absolute inset-0 w-full opacity-0 cursor-pointer"
                />
              </div>
              <span className="w-9">{formatTime(total)}</span>
            </div>
          </div>

          {/* Right: Volume + Lyrics + Download */}
          <div className="hidden md:flex items-center gap-3 w-48 justify-end shrink-0">
            <div className="flex items-center gap-1.5">
              <Volume2 className="w-4 h-4" style={{ color: "var(--text-secondary)" }} />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="studio-range w-20"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowLyrics(!showLyrics)}
              className="p-2 rounded-full transition"
              style={{
                color: showLyrics ? "var(--accent)" : "var(--text-secondary)",
                backgroundColor: showLyrics ? "var(--accent-soft)" : "transparent",
              }}
              title="Текст песни"
            >
              <Mic2 className="w-4 h-4" />
            </button>
            <a
              href={resolveMediaUrl(currentTrack.audio_url)}
              download={`${currentTrack.title}.wav`}
              className="p-2 rounded-full transition"
              style={{ color: "var(--text-secondary)" }}
              title="Скачать"
            >
              <Download className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
