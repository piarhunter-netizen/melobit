import { DEMO_STATIC_TRACK_IDS } from "@/lib/demoApi";
import { GiftCardClient } from "./GiftCardClient";

export function generateStaticParams() {
  return DEMO_STATIC_TRACK_IDS.map((id) => ({ id }));
}

export default function GiftCardPage() {
  return <GiftCardClient />;
}
