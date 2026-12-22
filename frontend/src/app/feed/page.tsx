"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Radio } from "lucide-react";
import { apiFetch, Track } from "@/lib/api";
import { TrackCard } from "@/components/TrackCard";
import { useAuth } from "@/context/AuthContext";

export default function FeedPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Track[]>("/api/tracks?sort=new&limit=32")
      .then(setTracks)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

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
      <div>
        <h1 className="text-[28px] font-extrabold flex items-center gap-2.5" style={{ color: "var(--text-heading)" }}>
          <Radio className="w-7 h-7" style={{ color: "var(--accent)" }} />
          Живая лента
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          Свежие треки, только что созданные участниками сообщества
        </p>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 gap-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-[78px] rounded-2xl animate-pulse" style={{ backgroundColor: "var(--bg-subtle)" }} />
          ))}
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
