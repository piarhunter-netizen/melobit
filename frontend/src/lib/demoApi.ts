import type {
  CreatePaymentResponse,
  GenerationJob,
  PublicProfile,
  TariffsResponse,
  TokenTransaction,
  Track,
  TrackComment,
  User,
} from "./api";
import rawRealDemoTracks from "./realDemoTracks.json";

const STORAGE_KEY = "melobit_gh_demo_state_v5";
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const DEMO_STATIC_TRACK_IDS = [
  "demo-1",
  "demo-2",
  "demo-3",
  "demo-4",
  "demo-gen-1",
  "demo-gen-2",
  "demo-gen-3",
  "demo-gen-4",
  "demo-gen-5",
  "demo-gen-6",
];
export const DEMO_STATIC_USERNAMES = ["melobit_studio", "demo_artist"];

function makeCoverSvgDataUri(title: string, genre: string, c1: string, c2: string, bg: string): string {
  const safeT = title.slice(0, 24).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const safeG = genre.slice(0, 18).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="512" height="512" fill="${bg}"/><circle cx="380" cy="130" r="150" fill="url(#g)" opacity="0.45"/><circle cx="120" cy="390" r="120" fill="url(#g)" opacity="0.3"/><rect x="40" y="40" width="150" height="34" rx="17" fill="rgba(255,255,255,0.16)"/><text x="115" y="62" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-size="14" font-weight="700">${safeG}</text><text x="40" y="420" fill="#fff" font-family="Arial,sans-serif" font-size="30" font-weight="800">${safeT}</text><text x="40" y="456" fill="rgba(255,255,255,0.7)" font-family="Arial,sans-serif" font-size="16">Suno V6 • Demo</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Synthesize a clean playable WAV blob URL in-browser as fallback when static MP3 files aren't bundled
let cachedSynthUrls: Record<number, string> = {};
function getSynthWavUrl(seed: number): string {
  if (typeof window === "undefined") return "";
  if (cachedSynthUrls[seed]) return cachedSynthUrls[seed];

  const sampleRate = 22050;
  const durationSec = 12;
  const totalSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, totalSamples * 2, true);

  const chords =
    seed % 2 === 0
      ? [
          [261.63, 329.63, 392.0, 493.88],
          [220.0, 261.63, 329.63, 392.0],
          [174.61, 220.0, 261.63, 349.23],
          [196.0, 246.94, 293.66, 392.0],
        ]
      : [
          [293.66, 349.23, 440.0, 523.25],
          [233.08, 293.66, 349.23, 440.0],
          [261.63, 329.63, 392.0, 493.88],
          [220.0, 277.18, 329.63, 440.0],
        ];
  const chordLen = Math.floor(totalSamples / chords.length);
  const beatLen = Math.floor((sampleRate * 60) / (108 + (seed % 3) * 10));

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const chord = chords[Math.min(Math.floor(i / chordLen), chords.length - 1)];
    let s = 0;
    for (let j = 0; j < chord.length; j++) {
      s += 0.14 * Math.sin(2 * Math.PI * chord[j] * t);
    }
    const beatPos = (i % beatLen) / beatLen;
    const kick = Math.exp(-beatPos * 10);
    s += 0.16 * kick * Math.sin(2 * Math.PI * (55 + 35 * kick) * t);

    let env = 1;
    if (i < sampleRate * 0.4) env = i / (sampleRate * 0.4);
    else if (i > totalSamples - sampleRate * 0.6) env = (totalSamples - i) / (sampleRate * 0.6);

    const clamped = Math.max(-0.95, Math.min(0.95, s * env));
    view.setInt16(44 + i * 2, Math.floor(clamped * 32767), true);
  }

  const url = URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
  cachedSynthUrls[seed] = url;
  return url;
}

const STUDIO_AUTHOR = {
  id: "studio-1",
  username: "melobit_studio",
  display_name: "MeloBit Studio",
  avatar_url: null,
  followers_count: 128,
  is_following: false,
};

function initialTracks(): Track[] {
  const now = new Date().toISOString();
  const hasRealMedia = process.env.NEXT_PUBLIC_HAS_DEMO_MP3 === "true";
  if (!hasRealMedia) return [];

  const list = Array.isArray(rawRealDemoTracks) ? (rawRealDemoTracks as Array<Record<string, unknown>>) : [];
  return list.map((item, index) => {
    const slot = Number(item.slot || index + 1);
    return {
      id: String(item.id || `demo-${slot}`),
      job_id: null,
      title: String(item.title || `Трек ${slot}`),
      genre: String(item.genre || "Поп"),
      style_tags: String(item.style_tags || "Suno V6, studio mix"),
      lyrics: item.lyrics ? String(item.lyrics) : null,
      prompt: String(item.prompt || item.title || ""),
      model_version: String(item.model_version || "suno_v6"),
      duration_sec: Number(item.duration_sec || 120),
      audio_url: `${BASE_PATH}/demo-media/track-${slot}.mp3`,
      wav_url: null,
      cover_url: `${BASE_PATH}/demo-media/cover-${slot}.jpg`,
      is_public: true,
      plays_count: Number(item.plays_count || 120),
      likes_count: Number(item.likes_count || 18),
      liked_by_me: false,
      gift_recipient: item.gift_recipient ? String(item.gift_recipient) : null,
      gift_message: item.gift_message ? String(item.gift_message) : null,
      author: { ...STUDIO_AUTHOR },
      created_at: now,
    };
  });
}

interface DemoState {
  user: User | null;
  tracks: Track[];
  jobs: GenerationJob[];
  transactions: TokenTransaction[];
  comments: Record<string, TrackComment[]>;
  followingStudio: boolean;
  nextInvId: number;
  pendingOrders: Record<number, { tariff_code: string; amount_rub: number; tokens: number; is_sub: boolean }>;
}

function loadState(): DemoState {
  const defaultState: DemoState = {
    user: null,
    tracks: initialTracks(),
    jobs: [],
    transactions: [],
    comments: {
      "demo-1": [
        {
          id: "c-1",
          content: "Очень чистое звучание для русского вокала, припев прямо заедает!",
          author: { id: "u-guest", username: "melobit_studio", display_name: "Дмитрий", avatar_url: null },
          created_at: new Date().toISOString(),
        },
      ],
    },
    followingStudio: false,
    nextInvId: 1001,
    pendingOrders: {},
  };

  if (typeof window === "undefined") return defaultState;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as DemoState;
    // Refresh ephemeral blob URLs on reload
    const fresh = initialTracks();
    parsed.tracks = parsed.tracks.map((t) => {
      const base = fresh.find((f) => f.id === t.id);
      if (base && t.audio_url.startsWith("blob:")) return { ...t, audio_url: base.audio_url };
      if (t.audio_url.startsWith("blob:")) return { ...t, audio_url: getSynthWavUrl(9) };
      return t;
    });
    return parsed;
  } catch {
    return defaultState;
  }
}

function saveState(state: DemoState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

const DEMO_TARIFFS: TariffsResponse = {
  subscription: {
    code: "monthly_pro",
    name: "Подписка PRO",
    kind: "subscription",
    price_rub: 399,
    tokens: 48,
    generations_approx: 4,
    tracks_approx: 8,
    price_per_token: 8.31,
    discount_percent: 0,
    badge: "ОСНОВНОЙ ДОСТУП",
    requires_subscription: false,
    description: "48 токенов каждый месяц, доступ к выгодным пакетам токенов и все 10 режимов студии.",
  },
  token_packs: [
    {
      code: "pack_single",
      name: "Разовая генерация",
      kind: "token_pack",
      price_rub: 149,
      tokens: 12,
      generations_approx: 1,
      tracks_approx: 2,
      price_per_token: 12.42,
      discount_percent: 0,
      badge: "БЕЗ ПОДПИСКИ",
      requires_subscription: false,
      description: "1 полная генерация (2 готовых варианта песни + обложки) без подписки и автосписаний.",
    },
    {
      code: "pack_start",
      name: "Старт",
      kind: "token_pack",
      price_rub: 199,
      tokens: 60,
      generations_approx: 5,
      tracks_approx: 10,
      price_per_token: 3.32,
      discount_percent: 60,
      badge: null,
      requires_subscription: true,
      description: "Идеально для первых песен в подарок и экспериментов.",
    },
    {
      code: "pack_hit",
      name: "Оптимум",
      kind: "token_pack",
      price_rub: 499,
      tokens: 156,
      generations_approx: 13,
      tracks_approx: 26,
      price_per_token: 3.2,
      discount_percent: 62,
      badge: "ХИТ",
      requires_subscription: true,
      description: "Оптимальный запас токенов для регулярного творчества и Reels.",
    },
    {
      code: "pack_plus",
      name: "Плюс",
      kind: "token_pack",
      price_rub: 999,
      tokens: 336,
      generations_approx: 28,
      tracks_approx: 56,
      price_per_token: 2.97,
      discount_percent: 64,
      badge: "ПОПУЛЯРНЫЙ",
      requires_subscription: true,
      description: "Выбор авторов: хватит на целый альбом, каверы и стемы.",
    },
    {
      code: "pack_premium",
      name: "Премиум",
      kind: "token_pack",
      price_rub: 1999,
      tokens: 768,
      generations_approx: 64,
      tracks_approx: 128,
      price_per_token: 2.6,
      discount_percent: 69,
      badge: "МАКС. ВЫГОДА",
      requires_subscription: true,
      description: "Максимальная выгода — от 15,6 ₽ за готовый трек.",
    },
  ],
  operation_costs: [],
  require_subscription_for_packs: true,
  sandbox_enabled: true,
  payment_provider: "Robokassa (Демо-режим)",
};

export async function handleDemoApiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const body = options.body && typeof options.body === "string" ? JSON.parse(options.body) : {};
  const [cleanPath, queryStr] = path.split("?");
  const params = new URLSearchParams(queryStr || "");
  const state = loadState();

  // Public config & health
  if (cleanPath === "/api/config/public") {
    return {
      app_name: "MeloBit",
      legal_entity_name: "ИП Демо-Версия (GitHub Pages)",
      legal_inn: "000000000000",
      legal_email: "support@example.com",
      provider_mode: "demo",
      sandbox_payments: true,
      welcome_free_tokens: 0,
      referral_bonus_tokens: 12,
    } as T;
  }

  if (cleanPath === "/api/auth/providers") {
    return {
      yandex: { enabled: false, auth_url: null },
      vk: { enabled: false, auth_url: null },
      telegram: { enabled: false, bot_username: null },
    } as T;
  }

  // Auth
  if (cleanPath === "/api/auth/register" || cleanPath === "/api/auth/login") {
    const email = (body.email || "demo@melobit.ru").trim().toLowerCase();
    const displayName = (body.display_name || email.split("@")[0] || "Демо Автор").trim();
    const demoUser: User = state.user || {
      id: "demo-user-1",
      email,
      username: "demo_artist",
      display_name: displayName,
      avatar_url: null,
      bio: "Демо-аккаунт для тестирования платформы MeloBit.",
      banner_style: "sunset",
      token_balance: 0,
      referral_code: "DEMO2026",
      has_active_subscription: false,
      is_admin: true,
      subscription: null,
      created_at: new Date().toISOString(),
    };
    state.user = demoUser;
    saveState(state);
    return { access_token: "demo-jwt-token", token_type: "bearer", user: demoUser } as T;
  }

  if (cleanPath === "/api/auth/me") {
    if (!state.user) throw new Error("Необходима авторизация");
    return state.user as T;
  }

  // Tariffs & Demo payments
  if (cleanPath === "/api/tariffs") {
    return DEMO_TARIFFS as T;
  }

  if (cleanPath === "/api/payments/create" && method === "POST") {
    if (!state.user) throw new Error("Необходима авторизация");
    const all = [DEMO_TARIFFS.subscription, ...DEMO_TARIFFS.token_packs];
    const tariff = all.find((t) => t.code === body.tariff_code) || DEMO_TARIFFS.subscription;
    if (tariff.kind === "token_pack" && tariff.requires_subscription && !state.user.has_active_subscription) {
      throw new Error("Покупка выгодных пакетов токенов доступна после оформления подписки PRO (399 ₽/мес).");
    }
    const invId = state.nextInvId++;
    state.pendingOrders[invId] = {
      tariff_code: tariff.code,
      amount_rub: tariff.price_rub,
      tokens: tariff.tokens,
      is_sub: tariff.kind === "subscription",
    };
    saveState(state);
    const resp: CreatePaymentResponse = {
      inv_id: invId,
      payment_url: "#demo-robokassa",
      amount_rub: tariff.price_rub,
      tokens_amount: tariff.tokens,
      tariff_code: tariff.code,
      is_test: true,
      sandbox_confirm_url: `/api/payments/sandbox/${invId}/confirm`,
    };
    return resp as T;
  }

  const sandboxMatch = cleanPath.match(/^\/api\/payments\/sandbox\/(\d+)\/confirm$/);
  if (sandboxMatch && method === "POST") {
    if (!state.user) throw new Error("Необходима авторизация");
    const invId = Number(sandboxMatch[1]);
    const ord = state.pendingOrders[invId];
    if (!ord) throw new Error("Счёт не найден");
    state.user.token_balance += ord.tokens;
    if (ord.is_sub) {
      state.user.has_active_subscription = true;
      state.user.subscription = {
        id: "demo-sub-1",
        plan_code: ord.tariff_code,
        status: "active",
        price_rub: ord.amount_rub,
        tokens_per_period: ord.tokens,
        current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
        auto_renew: true,
      };
    }
    state.transactions.unshift({
      id: `tx-${Date.now()}`,
      amount: ord.tokens,
      balance_after: state.user.token_balance,
      kind: ord.is_sub ? "subscription_grant" : "pack_purchase",
      description: `Демо-оплата счёта #${invId} (+${ord.tokens} токенов)`,
      created_at: new Date().toISOString(),
    });
    delete state.pendingOrders[invId];
    saveState(state);
    return { status: "paid", inv_id: invId, tokens_added: ord.tokens, new_balance: state.user.token_balance } as T;
  }

  if (cleanPath === "/api/subscription/cancel" && method === "POST") {
    if (state.user?.subscription) {
      state.user.subscription.auto_renew = false;
      state.user.subscription.status = "canceled";
      saveState(state);
    }
    return { status: "canceled", message: "Автопродление отключено (демо). Токены остаются на балансе." } as T;
  }

  // Tracks & Genres
  if (cleanPath === "/api/tracks/genres") {
    const counts: Record<string, number> = {};
    for (const t of state.tracks) counts[t.genre] = (counts[t.genre] || 0) + 1;
    const defaults = ["Поп", "Рэп / Хип-хоп", "Рок", "Шансон", "Электроника", "Лирика", "Поздравление", "Lo-Fi"];
    return defaults.map((name) => ({ name, count: counts[name] || 0 })) as T;
  }

  if (cleanPath === "/api/tracks" && method === "GET") {
    let list = [...state.tracks];
    const genre = params.get("genre");
    const q = (params.get("q") || "").toLowerCase();
    const sort = params.get("sort") || "trending";
    if (genre) list = list.filter((t) => t.genre === genre);
    if (q) list = list.filter((t) => `${t.title} ${t.style_tags} ${t.genre}`.toLowerCase().includes(q));
    if (sort === "new") list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    else if (sort === "top") list.sort((a, b) => b.plays_count - a.plays_count);
    else list.sort((a, b) => b.likes_count - a.likes_count);
    return list as T;
  }

  const trackRelatedMatch = cleanPath.match(/^\/api\/tracks\/([^/]+)\/related$/);
  if (trackRelatedMatch) {
    return state.tracks.filter((t) => t.id !== trackRelatedMatch[1]).slice(0, 6) as T;
  }

  const trackCommentsMatch = cleanPath.match(/^\/api\/tracks\/([^/]+)\/comments$/);
  if (trackCommentsMatch) {
    const tid = trackCommentsMatch[1];
    if (method === "GET") return (state.comments[tid] || []) as T;
    if (method === "POST") {
      if (!state.user) throw new Error("Необходима авторизация");
      const created: TrackComment = {
        id: `c-${Date.now()}`,
        content: String(body.content || ""),
        author: {
          id: state.user.id,
          username: state.user.username,
          display_name: state.user.display_name,
          avatar_url: null,
        },
        created_at: new Date().toISOString(),
      };
      state.comments[tid] = [created, ...(state.comments[tid] || [])];
      saveState(state);
      return created as T;
    }
  }

  const trackActionMatch = cleanPath.match(/^\/api\/tracks\/([^/]+)\/(like|play|report)$/);
  if (trackActionMatch && method === "POST") {
    const [, tid, action] = trackActionMatch;
    const tr = state.tracks.find((t) => t.id === tid);
    if (!tr) throw new Error("Трек не найден");
    if (action === "play") {
      tr.plays_count += 1;
      saveState(state);
      return { plays_count: tr.plays_count } as T;
    }
    if (action === "like") {
      tr.liked_by_me = !tr.liked_by_me;
      tr.likes_count += tr.liked_by_me ? 1 : -1;
      saveState(state);
      return { liked: tr.liked_by_me, likes_count: tr.likes_count } as T;
    }
    return { status: "reported", message: "Жалоба отправлена (демо)." } as T;
  }

  const trackDetailMatch = cleanPath.match(/^\/api\/tracks\/([^/]+)$/);
  if (trackDetailMatch && method === "GET") {
    const tr = state.tracks.find((t) => t.id === trackDetailMatch[1]);
    if (!tr) throw new Error("Трек не найден");
    return {
      ...tr,
      author: {
        ...tr.author,
        followers_count: tr.author.username === "melobit_studio" ? 128 + (state.followingStudio ? 1 : 0) : 12,
        is_following: tr.author.username === "melobit_studio" ? state.followingStudio : false,
      },
    } as T;
  }

  // Public Users & Follow
  const userFollowMatch = cleanPath.match(/^\/api\/users\/([^/]+)\/follow$/);
  if (userFollowMatch && method === "POST") {
    state.followingStudio = !state.followingStudio;
    saveState(state);
    return { following: state.followingStudio, followers_count: 128 + (state.followingStudio ? 1 : 0) } as T;
  }

  const userTracksMatch = cleanPath.match(/^\/api\/users\/([^/]+)\/tracks$/);
  if (userTracksMatch && method === "GET") {
    const uname = decodeURIComponent(userTracksMatch[1]);
    const tab = params.get("tab") || "popular";
    if (tab === "liked") return state.tracks.filter((t) => t.liked_by_me) as T;
    const list = state.tracks.filter((t) => t.author.username === uname);
    if (tab === "new") list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    else list.sort((a, b) => b.likes_count - a.likes_count);
    return list as T;
  }

  const userProfileMatch = cleanPath.match(/^\/api\/users\/([^/]+)$/);
  if (userProfileMatch && method === "GET") {
    const uname = decodeURIComponent(userProfileMatch[1]);
    const isDemoUser = state.user && uname === state.user.username;
    const userTracks = state.tracks.filter((t) => t.author.username === uname);
    const prof: PublicProfile = isDemoUser && state.user
      ? {
          id: state.user.id,
          username: state.user.username,
          display_name: state.user.display_name,
          avatar_url: null,
          bio: state.user.bio || "Демо-профиль автора MeloBit.",
          banner_style: state.user.banner_style || "sunset",
          is_pro: state.user.has_active_subscription,
          tracks_count: userTracks.length,
          total_plays: userTracks.reduce((a, b) => a + b.plays_count, 0),
          total_likes: userTracks.reduce((a, b) => a + b.likes_count, 0),
          followers_count: 12,
          following_count: state.followingStudio ? 1 : 0,
          comments_count: 0,
          is_following: false,
          is_me: true,
          created_at: state.user.created_at,
        }
      : {
          id: STUDIO_AUTHOR.id,
          username: "melobit_studio",
          display_name: "MeloBit Studio",
          avatar_url: null,
          bio: "Официальная демо-витрина треков, созданных на моделях Suno V6 / V6.1.",
          banner_style: "sunset",
          is_pro: true,
          tracks_count: userTracks.length,
          total_plays: userTracks.reduce((a, b) => a + b.plays_count, 0),
          total_likes: userTracks.reduce((a, b) => a + b.likes_count, 0),
          followers_count: 128 + (state.followingStudio ? 1 : 0),
          following_count: 4,
          comments_count: 12,
          is_following: state.followingStudio,
          is_me: false,
          created_at: new Date().toISOString(),
        };
    return prof as T;
  }

  // Profile cabinet
  if (cleanPath === "/api/profile/me" && method === "PATCH") {
    if (!state.user) throw new Error("Необходима авторизация");
    if (body.display_name) state.user.display_name = body.display_name;
    if (body.bio !== undefined) state.user.bio = body.bio;
    if (body.banner_style) state.user.banner_style = body.banner_style;
    saveState(state);
    return state.user as T;
  }

  if (cleanPath === "/api/profile/tracks") {
    if (!state.user) return [] as T;
    return state.tracks.filter((t) => t.author.username === state.user!.username) as T;
  }

  if (cleanPath === "/api/profile/transactions") {
    return state.transactions as T;
  }

  if (cleanPath === "/api/profile/referrals") {
    const origin = typeof window !== "undefined" ? `${window.location.origin}${BASE_PATH}` : "";
    return {
      referral_code: state.user?.referral_code || "DEMO2026",
      referral_link: `${origin}/auth/?ref=${state.user?.referral_code || "DEMO2026"}`,
      bonus_per_friend: 12,
      invited_count: 3,
      rewarded_count: 2,
      earned_tokens: 24,
    } as T;
  }

  // Studio endpoints
  if (cleanPath === "/api/studio/lyrics" && method === "POST") {
    const topic = String(body.topic || "Ночной город");
    const genre = String(body.genre || "Поп");
    return {
      title: topic.slice(0, 38),
      style_tags: `${genre}, expressive Russian vocals, modern studio mix, catchy chorus, 120 BPM`,
      lyrics: `[Intro]\n(мягкое вступление, атмосферный бит)\n\n[Verse 1]\nЭта история про ${topic.toLowerCase()},\nВ сердце снова загорается огонь.\nКаждый шаг ведёт к большой мечте,\nИ музыка летит по высоте.\n\n[Chorus]\nПусть эта песня зазвучит сегодня громко,\nВ ней каждый звук наполнен теплотой!\nЗабудь про грусть и все сомненья —\nСегодня этот мир поёт с тобой!`,
    } as T;
  }

  if (cleanPath === "/api/studio/stress-check" && method === "POST") {
    const text = String(body.lyrics || "");
    const notes: string[] = [];
    if (/\bзамок\b/i.test(text)) notes.push("Слово «замок»: уточните зАмок (крепость) или замОк (дверной).");
    if (/\bдорога\b/i.test(text)) notes.push("Слово «дорога»: дорОга (путь) или дорогА (ценна).");
    if (!/\[(Verse|Chorus|Куплет|Припев)/i.test(text)) {
      notes.push("Рекомендуем добавить теги [Verse] и [Chorus] — вокал Suno V6 звучит с ними чище.");
    }
    if (notes.length === 0) notes.push("Отличная структура! Спорных ударений и перегруженных строк не найдено.");
    return { annotated_lyrics: text, notes } as T;
  }

  if (cleanPath === "/api/studio/chat" && method === "POST") {
    const msgs = Array.isArray(body.messages) ? body.messages : [];
    const last = String(msgs[msgs.length - 1]?.content || "Песня о мечте");
    return {
      reply: `Отличная идея! Я подготовил черновик песни «${last.slice(0, 34)}» со структурой и тегами для Suno V6. Нажмите кнопку ниже, чтобы применить его в форму.`,
      draft: {
        title: last.slice(0, 34),
        genre: /рожд|поздрав|подар/i.test(last) ? "Поздравление" : "Поп",
        style_tags: "modern Russian pop, catchy chorus, clean expressive vocals, 120 BPM",
        lyrics: `[Verse 1]\nСегодня день наполнен светом,\nИ эта песня — только про тебя.\n\n[Chorus]\nПусть сбудутся мечты и планы,\nПусть каждый день приносит вдохновенье!`,
        vocal_gender: "auto",
        gift_recipient: /анн|максим|иван|мам|друг/i.test(last) ? "Друг" : null,
        gift_message: "С наилучшими пожеланиями! Эта песня создана специально для тебя.",
      },
    } as T;
  }

  if (cleanPath === "/api/studio/jobs") {
    return state.jobs as T;
  }

  if (cleanPath === "/api/studio/generate" && method === "POST") {
    if (!state.user) throw new Error("Необходима авторизация");
    const cost = body.mode === "sound" ? 3 : body.mode === "convert_wav" ? 1 : body.mode === "split_stems" ? (body.stem_count === 12 ? 50 : 10) : 12;
    if (state.user.token_balance < cost) {
      throw new Error(`Недостаточно токенов: требуется ${cost}, на балансе ${state.user.token_balance}. Пополните баланс на странице Тарифы.`);
    }
    state.user.token_balance -= cost;
    const jobId = `job-${Date.now()}`;
    const baseTitle = body.title || String(body.prompt || "Новый трек").slice(0, 32);
    const genre = body.genre || "Поп";
    const now = new Date().toISOString();

    const hasRealMedia = process.env.NEXT_PUBLIC_HAS_DEMO_MP3 === "true";
    const realCount = Array.isArray(rawRealDemoTracks) && rawRealDemoTracks.length > 0 ? rawRealDemoTracks.length : 2;
    const existingGenCount = state.jobs.length * 2;
    const makeDemoTrack = (idx: number): Track => {
      const slotNum = ((existingGenCount + idx - 1) % 6) + 1;
      const mediaNum = ((existingGenCount + idx - 1) % realCount) + 1;
      return {
        id: `demo-gen-${slotNum}`,
        job_id: jobId,
        title: `${baseTitle} (Версия ${idx})`,
        genre,
        style_tags: body.style_tags || `${genre}, Suno V6 demo`,
        lyrics: body.lyrics || "[Verse 1]\nДемо-версия трека, созданная в интерактивном превью.",
        prompt: body.prompt || baseTitle,
        model_version: body.model_version || "suno_v6_1",
        duration_sec: hasRealMedia ? 45 : 12,
        audio_url: hasRealMedia ? `${BASE_PATH}/demo-media/track-${mediaNum}.mp3` : getSynthWavUrl(Date.now() + idx),
        wav_url: null,
        cover_url: makeCoverSvgDataUri(baseTitle, genre, "#ff662e", "#f59e0b", "#18181b"),
        is_public: Boolean(body.is_public),
        plays_count: 1,
        likes_count: 0,
        liked_by_me: false,
        gift_recipient: body.gift_recipient || null,
        gift_message: body.gift_message || null,
        author: {
          id: state.user!.id,
          username: state.user!.username,
          display_name: state.user!.display_name,
          avatar_url: null,
        },
        created_at: now,
      };
    };

    const createdTracks = body.mode === "sound" || body.mode === "convert_wav" ? [makeDemoTrack(1)] : [makeDemoTrack(1), makeDemoTrack(2)];
    for (const tr of createdTracks) {
      state.tracks = [tr, ...state.tracks.filter((x) => x.id !== tr.id)];
    }
    const job: GenerationJob = {
      id: jobId,
      mode: body.mode || "simple",
      model_version: body.model_version || "suno_v6_1",
      title: baseTitle,
      prompt: body.prompt || baseTitle,
      tokens_cost: cost,
      status: "completed",
      provider_used: "demo",
      error_message: null,
      tracks: createdTracks,
      created_at: now,
      completed_at: now,
    };
    state.jobs.unshift(job);
    state.transactions.unshift({
      id: `tx-${Date.now()}`,
      amount: -cost,
      balance_after: state.user.token_balance,
      kind: "generation_hold",
      description: `Генерация «${baseTitle}» (${body.mode || "simple"})`,
      created_at: now,
    });
    saveState(state);
    return job as T;
  }

  // Admin Demo endpoints
  if (cleanPath === "/api/admin/overview") {
    return {
      total_users: state.user ? 2 : 1,
      active_subscriptions: state.user?.has_active_subscription ? 2 : 1,
      total_revenue_rub: 2480,
      revenue_30d_rub: 2480,
      paid_orders: 9,
      total_jobs: state.jobs.length + 14,
      completed_jobs: state.jobs.length + 14,
      failed_jobs: 0,
      total_tracks: state.tracks.length,
      kie_credits: 480,
      provider_mode: "demo (Suno V6)",
      welcome_free_tokens: 0,
      sandbox_payments: true,
    } as T;
  }

  if (cleanPath === "/api/admin/users") {
    const q = (params.get("q") || "").toLowerCase();
    const list = [
      ...(state.user
        ? [
            {
              id: state.user.id,
              email: state.user.email,
              username: state.user.username,
              display_name: state.user.display_name,
              token_balance: state.user.token_balance,
              has_active_subscription: state.user.has_active_subscription,
              is_admin: true,
              is_active: true,
              created_at: state.user.created_at,
            },
          ]
        : []),
      {
        id: "studio-1",
        email: "studio@melobit.ru",
        username: "melobit_studio",
        display_name: "MeloBit Studio",
        token_balance: 156,
        has_active_subscription: true,
        is_admin: false,
        is_active: true,
        created_at: new Date().toISOString(),
      },
    ];
    return (q ? list.filter((u) => u.email.toLowerCase().includes(q) || u.display_name.toLowerCase().includes(q)) : list) as T;
  }

  const adminTokMatch = cleanPath.match(/^\/api\/admin\/users\/([^/]+)\/tokens$/);
  if (adminTokMatch && method === "POST") {
    const uid = adminTokMatch[1];
    const delta = Number(body.amount || 0);
    if (state.user && state.user.id === uid) {
      state.user.token_balance = Math.max(0, state.user.token_balance + delta);
      saveState(state);
      return { user_id: uid, token_balance: state.user.token_balance, delta } as T;
    }
    return { user_id: uid, token_balance: Math.max(0, 156 + delta), delta } as T;
  }

  if (cleanPath === "/api/admin/payments") {
    return [
      {
        inv_id: 1009,
        user_email: state.user?.email || "client@example.ru",
        tariff_code: "pack_single",
        payment_type: "token_pack",
        amount_rub: 149,
        tokens_amount: 12,
        status: "paid",
        provider: "robokassa",
        paid_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      },
      {
        inv_id: 1008,
        user_email: "studio@melobit.ru",
        tariff_code: "monthly_pro",
        payment_type: "subscription",
        amount_rub: 399,
        tokens_amount: 48,
        status: "paid",
        provider: "robokassa",
        paid_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      },
    ] as T;
  }

  if (cleanPath === "/api/admin/jobs") {
    return state.jobs.map((j) => ({
      id: j.id,
      user_email: state.user?.email || "demo@melobit.ru",
      mode: j.mode,
      model_version: j.model_version,
      title: j.title || j.prompt,
      tokens_cost: j.tokens_cost,
      status: j.status,
      provider_used: j.provider_used || "kie",
      error_message: j.error_message || null,
      created_at: j.created_at,
    })) as T;
  }

  return {} as T;
}
