import { DEMO_STATIC_TRACK_IDS } from "@/lib/demoApi";
import { TrackDetailClient } from "./TrackDetailClient";

export function generateStaticParams() {
  return DEMO_STATIC_TRACK_IDS.map((id) => ({ id }));
}

export default function TrackDetailPage() {
  return <TrackDetailClient />;
}
