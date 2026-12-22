import { DEMO_STATIC_USERNAMES } from "@/lib/demoApi";
import { PublicProfileClient } from "./PublicProfileClient";

export function generateStaticParams() {
  return DEMO_STATIC_USERNAMES.map((username) => ({ username }));
}

export default function PublicUserProfilePage() {
  return <PublicProfileClient />;
}
