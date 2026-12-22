"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Gift,
  Layers,
  Mic,
  Music,
  Play,
  PlusCircle,
  Scissors,
  ShieldCheck,
  Sparkles,
  Video,
  Wand2,
} from "lucide-react";
import { apiFetch, APP_NAME, Track } from "@/lib/api";
import { TrackCard } from "@/components/TrackCard";
import { useAuth } from "@/context/AuthContext";

const FEATURES = [
  { icon: Mic, label: "Живой AI-вокал" },
  { icon: Layers, label: "2 варианта за раз" },
  { icon: Video, label: "Для Reels и Shorts" },
  { icon: Gift, label: "Песни в подарок" },
];

const CAPABILITIES = [
  {
    icon: Sparkles,
    title: "Модели Suno V6 и V6.1",
    desc: "Чистый русский вокал, правильная дикция, живые инструменты и студийное сведение.",
  },
  {
    icon: CheckCircle2,
    title: "Проверка русских ударений",
    desc: "Подскажем спорные слова и длинные строки ещё до генерации, чтобы не тратить токены зря.",
  },
  {
    icon: Wand2,
    title: "ИИ-продюсер в чате",
    desc: "Опишите повод своими словами — ИИ сам придумает текст, куплеты, припев и стиль.",
  },
  {
    icon: Gift,
    title: "Музыкальная открытка",
    desc: "Оформите поздравительную песню как красивую страницу-открытку и отправьте ссылкой.",
  },
  {
    icon: Scissors,
    title: "Каверы, стемы и WAV",
    desc: "Загружайте свои мелодии, делите трек на вокал/минус и выгружайте студийный WAV.",
  },
  {
    icon: ShieldCheck,
    title: "Без VPN и карты РФ",
    desc: "Работает напрямую из России, оплата через Robokassa с чеком 54-ФЗ и возвратом при сбое.",
  },
];

const STEPS = [
  { num: "01", title: "Опишите идею", desc: "Напишите тему, настроение или вставьте свой текст песни на русском." },
  { num: "02", title: "Выберите стиль", desc: "Поп, рэп, рок, шансон или электроника — настройте вокал и ударения." },
  { num: "03", title: "Подождите 1 минуту", desc: "Нейросеть сгенерирует сразу 2 полноценных трека с обложками." },
  { num: "04", title: "Скачайте или подарите", desc: "Скачайте MP3/WAV, поделитесь ссылкой или отправьте музыкальную открытку." },
];

const FAQS = [
  {
    q: "Нужен ли VPN или зарубежная карта?",
    a: "Нет. Сервис работает в России и СНГ без VPN, оплата принимается российскими картами и через СБП (Robokassa с чеком 54-ФЗ).",
  },
  {
    q: "Сколько треков создаётся за 1 генерацию?",
    a: "За 1 генерацию (12 токенов) вы получаете сразу 2 разных варианта трека. При техническом сбое токены автоматически возвращаются на баланс.",
  },
  {
    q: "Сгорают ли токены после отмены подписки?",
    a: "Нет, все оплаченные и начисленные токены остаются на вашем балансе бессрочно — даже после отключения автопродления.",
  },
  {
    q: "Можно ли использовать треки в Reels, YouTube и коммерчески?",
    a: "Да, созданные треки подходят для соцсетей, подкастов, поздравлений и коммерческих проектов в рамках пользовательского соглашения.",
  },
];

export default function HomePage() {
  const router = useRouter();
  const { user } = useAuth();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Track[]>("/api/tracks?sort=trending&limit=12")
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

  // Pick 4 distinct-genre showcase tracks so titles never duplicate or clip awkwardly
  const showcaseTracks: Track[] = [];
  const usedGenres = new Set<string>();
  for (const t of tracks) {
    if (showcaseTracks.length >= 4) break;
    if (!usedGenres.has(t.genre) && !t.title.includes("Альтернативная")) {
      usedGenres.add(t.genre);
      showcaseTracks.push(t);
    }
  }
  for (const t of tracks) {
    if (showcaseTracks.length >= 4) break;
    if (!showcaseTracks.some((s) => s.id === t.id)) showcaseTracks.push(t);
  }

  return (
    <div className="space-y-12 py-2">
      {/* Hero Split Grid */}
      <section className="grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-5">
          <h1
            className="text-3xl sm:text-[40px] font-extrabold tracking-tight leading-[1.14]"
            style={{ color: "var(--text-heading)" }}
          >
            Нейросеть Suno: создать песню и музыку{" "}
            <span style={{ color: "var(--accent)" }}>онлайн</span>
          </h1>

          <p className="text-base sm:text-[17px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {APP_NAME} — это нейросеть для музыки на моделях Suno V6, полностью на русском. Напишите пару строк о
            своей идее, и уже через минуту у вас будет песня с вокалом, музыкой и текстом сразу в двух вариантах.
            Студия, VPN и зарубежные карты не понадобятся.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/create" className="btn-accent inline-flex items-center gap-2 px-6 py-3 text-[15px]">
              <PlusCircle className="w-4 h-4" />
              <span>Создать трек</span>
            </Link>
            <Link href="/tariffs" className="btn-accent-outline inline-flex items-center justify-center px-6 py-3 text-[15px]">
              Тарифы
            </Link>
          </div>
          <p className="text-xs font-medium flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
            <span>От 15,6 ₽ за готовый трек · Оплата картами РФ и СБП (54-ФЗ)</span>
          </p>
        </div>

        {/* Right Showcase Card */}
        <div className="lg:col-span-6">
          <div
            className="rounded-3xl p-5 space-y-3"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-light)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div className="flex items-start justify-between gap-2 pb-1">
              <div>
                <div
                  className="text-[11px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: "var(--text-muted)" }}
                >
                  Реальные примеры треков
                </div>
                <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                  Сгенерированы на Suno V6 в {APP_NAME}
                </div>
              </div>
              <Link
                href="/trends"
                className="text-xs font-semibold inline-flex items-center gap-1 shrink-0 hover:underline"
                style={{ color: "var(--text-secondary)" }}
              >
                Обзор треков <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[...Array(4)].map((_, i) => (
                  <div
                    key={i}
                    className="h-[74px] rounded-2xl animate-pulse"
                    style={{ backgroundColor: "var(--bg-subtle)" }}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {showcaseTracks.map((tr) => (
                  <TrackCard key={tr.id} track={tr} playlist={tracks} onLike={handleLike} compact />
                ))}
              </div>
            )}

            <div className="pt-1 flex items-center gap-2 text-xs" style={{ color: "var(--text-secondary)" }}>
              <Music className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <span>
                Нажми <Play className="w-3 h-3 inline fill-current" style={{ color: "var(--accent)" }} /> и оцени
                живое звучание Suno V6.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Single-line Feature Pills */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {FEATURES.map((f) => {
          const Icon = f.icon;
          return (
            <div
              key={f.label}
              className="rounded-full px-5 py-3.5 flex items-center justify-center gap-2.5 text-sm font-semibold whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-light)",
                color: "var(--text-heading)",
              }}
            >
              <Icon className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
              <span>{f.label}</span>
            </div>
          );
        })}
      </section>

      {/* Capabilities 3x2 Grid */}
      <section className="space-y-5">
        <div>
          <span
            className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider mb-2"
            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
          >
            Возможности {APP_NAME}
          </span>
          <h2 className="text-2xl font-bold" style={{ color: "var(--text-heading)" }}>
            Всё для создания треков в одном окне
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="rounded-[24px] p-5 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1px solid var(--border-light)",
                }}
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base" style={{ color: "var(--text-heading)" }}>
                  {cap.title}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {cap.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4 Steps */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span
              className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider mb-2"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              Просто и быстро
            </span>
            <h2 className="text-2xl font-bold" style={{ color: "var(--text-heading)" }}>
              Как создать песню за 4 шага
            </h2>
          </div>
          <Link
            href="/create"
            className="text-sm font-semibold inline-flex items-center gap-1 hover:underline"
            style={{ color: "var(--accent)" }}
          >
            Открыть мастерскую <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((s) => (
            <div
              key={s.num}
              className="rounded-3xl p-5 space-y-2.5"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-light)",
              }}
            >
              <div className="text-xs font-extrabold" style={{ color: "var(--accent)" }}>
                {s.num}
              </div>
              <div className="font-bold text-base" style={{ color: "var(--text-heading)" }}>
                {s.title}
              </div>
              <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {s.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold" style={{ color: "var(--text-heading)" }}>
          Частые вопросы
        </h2>
        <div className="space-y-2.5">
          {FAQS.map((item) => (
            <details
              key={item.q}
              className="group rounded-[18px] px-5 py-4"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-light)",
              }}
            >
              <summary
                className="flex items-center justify-between cursor-pointer list-none font-semibold text-[15px]"
                style={{ color: "var(--text-heading)" }}
              >
                <span>{item.q}</span>
                <ChevronDown
                  className="w-4 h-4 transition-transform group-open:rotate-180 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
              </summary>
              <p className="mt-3 text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section
        className="rounded-3xl p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-light)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div className="space-y-1.5">
          <h2 className="text-2xl font-extrabold" style={{ color: "var(--text-heading)" }}>
            Готовы создать свой первый трек?
          </h2>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Выберите режим в Мастерской и получите сразу 2 студийных варианта песни за 1 минуту.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <Link href="/create" className="btn-accent px-6 py-3 text-sm inline-flex items-center gap-2">
            <PlusCircle className="w-4 h-4" /> Создать трек
          </Link>
          <Link href="/tariffs" className="btn-accent-outline px-6 py-3 text-sm">
            Тарифы
          </Link>
        </div>
      </section>

      {/* Clean Footer */}
      <footer
        className="pt-6 pb-2 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs"
        style={{ borderTop: "1px solid var(--border-light)", color: "var(--text-muted)" }}
      >
        <div>© {new Date().getFullYear()} {APP_NAME} · Независимый сервис на базе моделей Suno AI</div>
        <div className="flex items-center gap-5">
          <Link href="/legal/offer" className="hover:underline">
            Публичная оферта
          </Link>
          <Link href="/legal/privacy" className="hover:underline">
            Политика конфиденциальности (152-ФЗ)
          </Link>
        </div>
      </footer>
    </div>
  );
}
