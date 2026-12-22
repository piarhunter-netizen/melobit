export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "MeloBit";
export const IS_DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
const RAW_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const API_URL = RAW_API_URL === "same-origin" ? "" : RAW_API_URL.replace(/\/$/, "");

export function getWsUrl(): string {
  const configured = process.env.NEXT_PUBLIC_WS_URL;
  if (configured && configured !== "same-origin") {
    return configured.replace(/\/$/, "");
  }
  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}`;
  }
  return API_URL ? API_URL.replace(/^http/, "ws") : "ws://localhost:8000";
}

export const WS_URL = API_URL ? API_URL.replace(/^http/, "ws") : "";

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return "";
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:") ||
    url.startsWith("blob:")
  ) {
    return url;
  }
  if (IS_DEMO_MODE) return url;
  return `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export interface Subscription {
  id: string;
  plan_code: string;
  status: string;
  price_rub: number;
  tokens_per_period: number;
  current_period_end: string;
  auto_renew: boolean;
}

export interface User {
  id: string;
  email: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  banner_style?: string | null;
  token_balance: number;
  referral_code: string;
  has_active_subscription: boolean;
  is_admin?: boolean;
  subscription?: Subscription | null;
  created_at: string;
}

export interface PublicProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  banner_style: string;
  is_pro: boolean;
  tracks_count: number;
  total_plays: number;
  total_likes: number;
  followers_count: number;
  following_count: number;
  comments_count: number;
  is_following: boolean;
  is_me: boolean;
  created_at: string;
}

export interface TrackAuthor {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
  followers_count?: number;
  is_following?: boolean;
}

export interface Track {
  id: string;
  job_id?: string | null;
  title: string;
  genre: string;
  style_tags: string;
  lyrics?: string | null;
  prompt: string;
  model_version: string;
  duration_sec: number;
  audio_url: string;
  wav_url?: string | null;
  cover_url?: string | null;
  is_public: boolean;
  plays_count: number;
  likes_count: number;
  liked_by_me: boolean;
  gift_recipient?: string | null;
  gift_message?: string | null;
  author: TrackAuthor;
  created_at: string;
}

export interface GenerationJob {
  id: string;
  mode: string;
  model_version: string;
  title?: string | null;
  prompt: string;
  tokens_cost: number;
  status: "queued" | "processing" | "completed" | "failed";
  provider_used?: string | null;
  error_message?: string | null;
  tracks: Track[];
  created_at: string;
  completed_at?: string | null;
}

export interface TariffItem {
  code: string;
  name: string;
  kind: "subscription" | "token_pack";
  price_rub: number;
  tokens: number;
  generations_approx: number;
  tracks_approx: number;
  price_per_token: number;
  discount_percent: number;
  badge?: string | null;
  requires_subscription: boolean;
  description: string;
}

export interface OperationCost {
  mode: string;
  label: string;
  tokens: number;
  variants: number;
  description: string;
}

export interface TariffsResponse {
  subscription: TariffItem;
  token_packs: TariffItem[];
  operation_costs: OperationCost[];
  require_subscription_for_packs: boolean;
  sandbox_enabled: boolean;
  payment_provider: string;
}

export interface CreatePaymentResponse {
  inv_id: number;
  payment_url: string;
  amount_rub: number;
  tokens_amount: number;
  tariff_code: string;
  is_test: boolean;
  sandbox_confirm_url?: string | null;
}

export interface TokenTransaction {
  id: string;
  amount: number;
  balance_after: number;
  kind: string;
  reference_id?: string | null;
  description: string;
  created_at: string;
}

export interface TrackComment {
  id: string;
  content: string;
  author: TrackAuthor;
  created_at: string;
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("melobit_token");
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("melobit_token", token);
  else localStorage.removeItem("melobit_token");
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (IS_DEMO_MODE) {
    const { handleDemoApiFetch } = await import("./demoApi");
    return handleDemoApiFetch<T>(path, options);
  }
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Ошибка сервера (${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.detail) {
        detail = typeof errData.detail === "string" ? errData.detail : JSON.stringify(errData.detail);
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }

  return res.json() as Promise<T>;
}

export async function uploadAudioFile(file: File): Promise<{ url: string; filename: string; size_bytes: number }> {
  if (IS_DEMO_MODE) {
    return {
      url: URL.createObjectURL(file),
      filename: file.name,
      size_bytes: file.size,
    };
  }
  const token = getStoredToken();
  const form = new FormData();
  form.append("file", file);
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}/api/studio/upload-audio`, {
    method: "POST",
    headers,
    body: form,
  });
  if (!res.ok) {
    let detail = `Ошибка загрузки (${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.detail) detail = String(errData.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json();
}
