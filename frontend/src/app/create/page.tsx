"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChangeEvent, FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Coins,
  Copy,
  Disc3,
  FileAudio,
  Gift,
  Guitar,
  Lightbulb,
  Loader2,
  Mic,
  Play,
  Rocket,
  Scissors,
  Send,
  Sliders,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  apiFetch,
  GenerationJob,
  getStoredToken,
  getWsUrl,
  IS_DEMO_MODE,
  resolveMediaUrl,
  Track,
  uploadAudioFile,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { usePlayer } from "@/context/PlayerContext";
import { CustomSelect } from "@/components/CustomSelect";

const STUDIO_MODES = [
  {
    id: "simple",
    label: "Обычный",
    cost: 12,
    icon: Rocket,
    featured: true,
    desc: "Быстрое создание — опишите идею в пару строк, и ИИ сам напишет текст, стиль и 2 трека",
    bullets: ["Автоматический текст", "Подбор стиля", "2 варианта трека"],
  },
  {
    id: "custom",
    label: "Расширенный",
    cost: 12,
    icon: Sliders,
    featured: true,
    desc: "Полный студийный контроль — свой текст, проверка ударений, теги стиля, голос и модель",
    bullets: ["Свой текст + ударения", "Выбор голоса и Suno V6.1", "Слайдеры стиля и креатива"],
  },
  {
    id: "ai_chat",
    label: "ИИ-чат / Подарок",
    cost: 12,
    icon: Bot,
    featured: false,
    desc: "Живой диалог с ИИ-продюсером и персональная музыкальная открытка",
    bullets: ["Диалог с ИИ-автором", "К любому поводу", "Веб-открытка по ссылке"],
  },
  {
    id: "cover",
    label: "Создать кавер",
    cost: 12,
    icon: Copy,
    featured: false,
    desc: "Загрузите аудио или выберите трек и смените жанр / вокал",
    bullets: ["Загрузка MP3/WAV", "Новый стиль и вокал", "Сохранение мелодии"],
  },
  {
    id: "extend",
    label: "Расширение трека",
    cost: 12,
    icon: Disc3,
    featured: false,
    desc: "Продлите понравившийся фрагмент с нужной секунды",
    bullets: ["Выбор точки старта", "Плавное продолжение", "2 варианта финала"],
  },
  {
    id: "sound",
    label: "Создать звук",
    cost: 3,
    icon: Volume2,
    featured: false,
    desc: "Звуковые эффекты, эмбиент, джинглы и бесшовные лупы",
    bullets: ["Всего 3 токена", "Джинглы и SFX", "Для видео и игр"],
  },
  {
    id: "add_vocals",
    label: "+ Вокал",
    cost: 12,
    icon: Mic,
    featured: false,
    desc: "Наложите реалистичный ИИ-вокал на вашу минусовку",
    bullets: ["Мужской / женский", "По вашему тексту", "Синхронизация ритма"],
  },
  {
    id: "add_instrumental",
    label: "+ Инструментал",
    cost: 12,
    icon: Guitar,
    featured: false,
    desc: "Создайте студийную аранжировку под ваш вокал или напев",
    bullets: ["Любой жанр", "Чистый микс", "2 варианта"],
  },
  {
    id: "split_stems",
    label: "Разделить трек",
    cost: 10,
    icon: Scissors,
    featured: false,
    desc: "Вокал + минус (10 ток.) или мультитрек до 12 стемов",
    bullets: ["Вокал + минус", "До 12 стемов", "Для караоке и DAW"],
  },
  {
    id: "convert_wav",
    label: "Экспорт в WAV",
    cost: 1,
    icon: FileAudio,
    featured: false,
    desc: "Несжатый студийный формат WAV 16-bit / 44.1 kHz",
    bullets: ["Всего 1 токен", "Без потерь качества", "Для дистрибуции"],
  },
] as const;

type ModeId = (typeof STUDIO_MODES)[number]["id"];

const SOURCE_MODES = new Set<ModeId>([
  "cover",
  "extend",
  "add_vocals",
  "add_instrumental",
  "split_stems",
  "convert_wav",
]);

const MODEL_OPTIONS = [
  { value: "suno_v6_1", label: "Suno V6.1", badge: "Новая" },
  { value: "suno_v6", label: "Suno V6", badge: "Флагман" },
  { value: "suno_v6_1_wild", label: "Suno V6.1 Wild", badge: "Креатив" },
  { value: "suno_v6_wild", label: "Suno V6 Wild" },
  { value: "suno_v6_mini", label: "Suno V6 Mini", badge: "Быстрая" },
];

const GENRE_OPTIONS = [
  "Поп",
  "Рэп / Хип-хоп",
  "Рок",
  "Шансон",
  "Электроника",
  "Лирика",
  "Поздравление",
  "Lo-Fi",
].map((g) => ({ value: g, label: g }));

const QUICK_TAGS = [
  "Russian pop",
  "synthwave",
  "female vocal",
  "male vocal",
  "acoustic guitar",
  "hip-hop 808",
  "rock drums",
  "120 BPM",
  "catchy chorus",
  "shanson",
];

interface ChatDraft {
  title: string;
  genre: string;
  style_tags: string;
  lyrics: string;
  vocal_gender: "auto" | "female" | "male";
  gift_recipient?: string | null;
  gift_message?: string | null;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  draft?: ChatDraft | null;
}

function StudioInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { playTrack } = usePlayer();

  const initialPrompt = searchParams.get("prompt") || "";
  const initialMode = searchParams.get("mode") as ModeId | null;

  const [selectedMode, setSelectedMode] = useState<ModeId | null>(
    initialMode || (initialPrompt ? "simple" : null)
  );
  const [modelVersion, setModelVersion] = useState("suno_v6_1");
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("Поп");
  const [prompt, setPrompt] = useState(initialPrompt);
  const [lyrics, setLyrics] = useState("");
  const [styleTags, setStyleTags] = useState("");
  const [excludedStyles, setExcludedStyles] = useState("");
  const [vocalGender, setVocalGender] = useState<"auto" | "female" | "male">("auto");
  const [instrumental, setInstrumental] = useState(false);
  const [styleWeight, setStyleWeight] = useState(65);
  const [weirdness, setWeirdness] = useState(50);
  const [stemCount, setStemCount] = useState<2 | 12>(2);
  const [isPublic, setIsPublic] = useState(true);

  const [libraryTracks, setLibraryTracks] = useState<Track[]>([]);
  const [sourceTrackId, setSourceTrackId] = useState<string>("");
  const [sourceAudioUrl, setSourceAudioUrl] = useState<string>("");
  const [uploadedFilename, setUploadedFilename] = useState<string>("");
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [sourceAudioWeight, setSourceAudioWeight] = useState(65);
  const [extendFromSec, setExtendFromSec] = useState(30);

  const [enableGift, setEnableGift] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState("");
  const [giftMessage, setGiftMessage] = useState("");

  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Привет! Я твой ИИ-продюсер. Расскажи, какую песню хочешь создать — для кого она, по какому поводу и в каком стиле? Я напишу текст, подберу теги и соберу черновик.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);

  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [assistingLyrics, setAssistingLyrics] = useState(false);
  const [checkingStress, setCheckingStress] = useState(false);
  const [stressNotes, setStressNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showProTools, setShowProTools] = useState(false);

  const activeModeObj = STUDIO_MODES.find((m) => m.id === selectedMode) || STUDIO_MODES[0];
  const currentCost = selectedMode === "split_stems" ? (stemCount === 12 ? 50 : 10) : activeModeObj.cost;
  const needsSource = selectedMode ? SOURCE_MODES.has(selectedMode) : false;

  const loadJobs = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<GenerationJob[]>("/api/studio/jobs");
      setJobs(data);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    if (!needsSource) return;
    const reqs = user
      ? Promise.all([
          apiFetch<Track[]>("/api/profile/tracks").catch(() => []),
          apiFetch<Track[]>("/api/tracks?limit=12").catch(() => []),
        ])
      : Promise.all([Promise.resolve([] as Track[]), apiFetch<Track[]>("/api/tracks?limit=12").catch(() => [])]);
    reqs.then(([mine, pub]) => {
      const seen = new Set<string>();
      const merged: Track[] = [];
      for (const t of [...mine, ...pub]) {
        if (!seen.has(t.id)) {
          seen.add(t.id);
          merged.push(t);
        }
      }
      setLibraryTracks(merged);
    });
  }, [needsSource, user]);

  useEffect(() => {
    if (!user || IS_DEMO_MODE) return;
    const token = getStoredToken();
    let ws: WebSocket | null = null;
    if (token) {
      try {
        ws = new WebSocket(`${getWsUrl()}/ws/notifications?token=${encodeURIComponent(token)}`);
        ws.onmessage = () => {
          loadJobs();
          refreshUser();
        };
      } catch {
        // fallback polling
      }
    }
    const interval = setInterval(() => {
      setJobs((prev) => {
        if (prev.some((j) => j.status === "queued" || j.status === "processing")) {
          loadJobs();
          refreshUser();
        }
        return prev;
      });
    }, 3000);

    return () => {
      clearInterval(interval);
      ws?.close();
    };
  }, [user, loadJobs, refreshUser]);

  const addTag = (tag: string) => {
    const existing = styleTags
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!existing.includes(tag)) {
      setStyleTags([...existing, tag].join(", "));
    }
  };

  const handleAudioUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) {
      router.push("/auth");
      return;
    }
    setError(null);
    setUploadingAudio(true);
    try {
      const uploaded = await uploadAudioFile(file);
      setSourceAudioUrl(uploaded.url);
      setUploadedFilename(uploaded.filename);
      setSourceTrackId("");
      setNotice(`Файл «${uploaded.filename}» загружен и готов к обработке.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить аудио");
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleChatSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    if (!user) {
      router.push("/auth");
      return;
    }
    setError(null);
    const nextMsgs: ChatMsg[] = [...chatMessages, { role: "user", content: text }];
    setChatMessages(nextMsgs);
    setChatInput("");
    setChatSending(true);
    try {
      const res = await apiFetch<{ reply: string; draft: ChatDraft | null }>("/api/studio/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: nextMsgs.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setChatMessages([...nextMsgs, { role: "assistant", content: res.reply, draft: res.draft }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка ИИ-чата");
    } finally {
      setChatSending(false);
    }
  };

  const applyChatDraft = (draft: ChatDraft) => {
    setTitle(draft.title);
    setGenre(draft.genre);
    setStyleTags(draft.style_tags);
    setLyrics(draft.lyrics);
    setPrompt(draft.title);
    setVocalGender(draft.vocal_gender || "auto");
    if (draft.gift_recipient) {
      setEnableGift(true);
      setGiftRecipient(draft.gift_recipient);
      setGiftMessage(draft.gift_message || "");
    }
    setNotice("Черновик из чата применён! Проверьте текст и нажмите «Запустить».");
  };

  const handleGenerateLyrics = async () => {
    if (!user) {
      router.push("/auth");
      return;
    }
    setError(null);
    setAssistingLyrics(true);
    try {
      const res = await apiFetch<{ title: string; style_tags: string; lyrics: string }>("/api/studio/lyrics", {
        method: "POST",
        body: JSON.stringify({
          topic: prompt || title || "Песня о мечте и ночном городе",
          genre,
          mood: enableGift ? "Тёплое праздничное" : "Энергичное",
          occasion: enableGift ? `Поздравление для ${giftRecipient || "близкого человека"}` : undefined,
        }),
      });
      setTitle(res.title);
      setStyleTags(res.style_tags);
      setLyrics(res.lyrics);
      if (selectedMode === "simple") setSelectedMode("custom");
      setNotice("ИИ написал структурированный текст и подобрал теги стиля.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сгенерировать текст");
    } finally {
      setAssistingLyrics(false);
    }
  };

  const handleStressCheck = async () => {
    if (!lyrics.trim()) return;
    if (!user) {
      router.push("/auth");
      return;
    }
    setCheckingStress(true);
    setError(null);
    try {
      const res = await apiFetch<{ annotated_lyrics: string; notes: string[] }>("/api/studio/stress-check", {
        method: "POST",
        body: JSON.stringify({ lyrics }),
      });
      setLyrics(res.annotated_lyrics);
      setStressNotes(res.notes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка проверки ударений");
    } finally {
      setCheckingStress(false);
    }
  };

  const handleSubmit = async () => {
    if (!user) {
      router.push("/auth");
      return;
    }
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await apiFetch<GenerationJob>("/api/studio/generate", {
        method: "POST",
        body: JSON.stringify({
          mode: selectedMode || "simple",
          model_version: modelVersion,
          prompt: prompt || title || "Новый трек",
          lyrics: lyrics || undefined,
          style_tags: styleTags || undefined,
          excluded_styles: excludedStyles || undefined,
          title: title || undefined,
          genre,
          vocal_gender: vocalGender,
          instrumental,
          style_weight: styleWeight,
          weirdness,
          source_track_id: sourceTrackId || undefined,
          source_audio_url: sourceAudioUrl || undefined,
          source_audio_weight: sourceAudioWeight,
          extend_from_sec: selectedMode === "extend" ? extendFromSec : undefined,
          stem_count: stemCount,
          is_public: isPublic,
          gift_recipient: enableGift ? giftRecipient || undefined : undefined,
          gift_message: enableGift ? giftMessage || undefined : undefined,
        }),
      });
      setNotice("Генерация запущена! Готовые треки появятся справа через 30–60 секунд.");
      await Promise.all([loadJobs(), refreshUser()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка запуска генерации");
    } finally {
      setSubmitting(false);
    }
  };

  // === VIEW 1: Clean 3-Card Main Mode Picker + Collapsible PRO Tools (7) ===
  if (!selectedMode) {
    const featuredModes = STUDIO_MODES.slice(0, 3);
    const proModes = STUDIO_MODES.slice(3);

    return (
      <div className="space-y-7 py-3">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div
            className="w-16 h-16 mx-auto rounded-[20px] flex items-center justify-center text-white"
            style={{
              background: "linear-gradient(145deg, #ff662e, #ff8a5c)",
              boxShadow: "0 12px 28px rgba(255,102,46,0.3)",
            }}
          >
            <Wand2 className="w-7 h-7" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold" style={{ color: "var(--text-heading)" }}>
            Мастерская треков
          </h1>
          <p className="text-[15px]" style={{ color: "var(--text-secondary)" }}>
            Выберите один из 3 простых сценариев — нейросеть Suno V6 создаст 2 студийных варианта песни за минуту
          </p>

          <button
            type="button"
            onClick={() => setSelectedMode("simple")}
            className="mt-2 inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full text-xs sm:text-sm transition hover:opacity-90"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-light)",
              color: "var(--text-primary)",
            }}
          >
            <span
              className="w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <Lightbulb className="w-3.5 h-3.5" />
            </span>
            <span>
              <b>Впервые здесь?</b> Начните с режима «Обычный» — просто опишите идею в пару строк
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
          </button>
        </div>

        {/* Row 1: 3 Primary Clear Modes */}
        <div className="grid md:grid-cols-3 gap-4">
          {featuredModes.map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.id}
                className="rounded-3xl p-6 flex flex-col justify-between transition hover:-translate-y-0.5"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1.5px solid var(--accent-border)",
                  boxShadow: "var(--shadow-card)",
                }}
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold" style={{ color: "var(--text-heading)" }}>
                        {m.label}
                      </h2>
                      <span className="text-xs font-semibold" style={{ color: "var(--accent)" }}>
                        {m.cost} токенов · 2 трека
                      </span>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {m.desc}
                  </p>
                  <ul className="space-y-1.5 text-xs" style={{ color: "var(--text-primary)" }}>
                    {m.bullets.map((b) => (
                      <li key={b} className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedMode(m.id);
                    setError(null);
                    setNotice(null);
                    if (m.id === "ai_chat") setEnableGift(true);
                  }}
                  className="btn-accent mt-5 w-full py-3 text-sm inline-flex items-center justify-center gap-1.5"
                >
                  <span>Выбрать</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Collapsible PRO Tools Drawer (7 specialized tools) */}
        <div className="space-y-4 pt-1">
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setShowProTools(!showProTools)}
              className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition hover:opacity-90"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-light)",
                color: "var(--text-primary)",
              }}
            >
              <Sliders className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <span>
                {showProTools
                  ? "Скрыть PRO-инструменты"
                  : `PRO-инструменты (${proModes.length}): каверы, стемы, WAV, вокал, звуки`}
              </span>
            </button>
          </div>

          {showProTools && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {proModes.map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.id}
                    className="rounded-3xl p-5 flex flex-col justify-between transition hover:-translate-y-0.5"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      border: "1px solid var(--border-light)",
                    }}
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <div
                          className="w-11 h-11 rounded-2xl flex items-center justify-center"
                          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span
                          className="px-2.5 py-1 rounded-full text-xs font-bold"
                          style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
                        >
                          {m.cost} ток.
                        </span>
                      </div>

                      <div>
                        <h2 className="text-base font-bold truncate" style={{ color: "var(--text-heading)" }}>
                          {m.label}
                        </h2>
                        <p className="text-xs leading-relaxed mt-1 min-h-[34px]" style={{ color: "var(--text-secondary)" }}>
                          {m.desc}
                        </p>
                      </div>

                      <ul className="space-y-1.5 text-xs" style={{ color: "var(--text-primary)" }}>
                        {m.bullets.map((b) => (
                          <li key={b} className="flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                            <span className="truncate">{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMode(m.id);
                        setError(null);
                        setNotice(null);
                      }}
                      className="btn-accent-outline mt-5 w-full py-2.5 text-sm inline-flex items-center justify-center gap-1.5"
                    >
                      <span>Выбрать</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  const librarySelectOptions = [
    { value: "", label: "Выбрать трек из библиотеки..." },
    ...libraryTracks.map((t) => ({ value: t.id, label: `${t.title} (${t.genre})` })),
  ];

  // === VIEW 2: Focused Workspace ===
  return (
    <div className="space-y-6 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedMode(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-light)",
              color: "var(--text-primary)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Все режимы
          </button>
          <h1 className="text-xl sm:text-2xl font-extrabold" style={{ color: "var(--text-heading)" }}>
            {activeModeObj.label}
          </h1>
        </div>

        {user && (
          <Link
            href="/tariffs"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-light)",
              color: "var(--text-heading)",
            }}
          >
            <Coins className="w-4 h-4" style={{ color: "var(--accent)" }} />
            Баланс: {user.token_balance} ток.
          </Link>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div
          className="lg:col-span-7 rounded-3xl p-5 sm:p-6 space-y-5"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-light)",
          }}
        >
          {/* Interactive AI Chat Block */}
          {selectedMode === "ai_chat" && (
            <div
              className="rounded-2xl p-4 space-y-3"
              style={{ backgroundColor: "var(--bg-subtle)", border: "1px solid var(--border-light)" }}
            >
              <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--accent)" }}>
                <Bot className="w-4 h-4" /> Диалог с ИИ-продюсером
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl p-3 text-sm ${msg.role === "user" ? "ml-8" : "mr-6"}`}
                    style={{
                      backgroundColor: msg.role === "user" ? "var(--accent)" : "var(--bg-card)",
                      color: msg.role === "user" ? "#ffffff" : "var(--text-primary)",
                      border: msg.role === "user" ? "none" : "1px solid var(--border-light)",
                    }}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    {msg.draft && (
                      <div
                        className="mt-3 rounded-xl p-3 space-y-2 text-xs"
                        style={{ backgroundColor: "var(--accent-soft)", color: "var(--text-primary)" }}
                      >
                        <div className="font-bold" style={{ color: "var(--text-heading)" }}>
                          Черновик: «{msg.draft.title}» ({msg.draft.genre})
                        </div>
                        <div className="opacity-80">{msg.draft.style_tags}</div>
                        <button
                          type="button"
                          onClick={() => applyChatDraft(msg.draft!)}
                          className="btn-accent px-4 py-1.5 text-xs"
                        >
                          Применить черновик в форму ↓
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleChatSend} className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Напиши: Поп-песня на день рождения Анны, весёлая, женский вокал..."
                  className="flex-1 h-[42px] px-4 rounded-full text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    border: "1px solid var(--border-input)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="submit"
                  disabled={chatSending}
                  className="btn-accent px-4 h-[42px] text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {chatSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </form>
            </div>
          )}

          {/* Source Audio Upload / Custom Library Picker */}
          {needsSource && (
            <div
              className="rounded-2xl p-4 space-y-3.5"
              style={{ backgroundColor: "var(--bg-subtle)", border: "1px solid var(--border-light)" }}
            >
              <div className="text-xs font-bold" style={{ color: "var(--text-heading)" }}>
                1. Загрузите аудиофайл (MP3 / WAV до 50 МБ) или выберите трек из библиотеки
              </div>

              <div className="grid sm:grid-cols-2 gap-3 items-center">
                <label
                  className="h-[42px] flex items-center justify-center gap-2 px-4 rounded-xl cursor-pointer text-xs font-semibold transition"
                  style={{
                    backgroundColor: sourceAudioUrl ? "var(--accent-soft)" : "var(--bg-card)",
                    border: sourceAudioUrl ? "1.5px solid var(--accent)" : "1px dashed var(--border-input)",
                    color: sourceAudioUrl ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {uploadingAudio ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  <span className="truncate">
                    {uploadingAudio
                      ? "Загружаем..."
                      : uploadedFilename
                      ? `Загружен: ${uploadedFilename}`
                      : "Загрузить MP3 / WAV"}
                  </span>
                  <input
                    type="file"
                    accept=".mp3,.wav,.ogg,.m4a,.flac,audio/*"
                    onChange={handleAudioUpload}
                    className="hidden"
                  />
                </label>

                <CustomSelect
                  value={sourceTrackId}
                  onChange={(val) => {
                    setSourceTrackId(val);
                    if (val) {
                      setSourceAudioUrl("");
                      setUploadedFilename("");
                    }
                  }}
                  options={librarySelectOptions}
                  placeholder="Выбрать трек из библиотеки..."
                />
              </div>

              {selectedMode === "extend" && (
                <div>
                  <div className="flex justify-between text-xs mb-1.5" style={{ color: "var(--text-secondary)" }}>
                    <span>Продлить с секунды</span>
                    <span className="font-bold" style={{ color: "var(--text-heading)" }}>
                      {extendFromSec} сек.
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={240}
                    value={extendFromSec}
                    onChange={(e) => setExtendFromSec(Number(e.target.value))}
                    className="studio-range w-full"
                  />
                </div>
              )}

              {(selectedMode === "cover" || selectedMode === "add_vocals") && (
                <div>
                  <div className="flex justify-between text-xs mb-1.5" style={{ color: "var(--text-secondary)" }}>
                    <span>Влияние исходного аудио</span>
                    <span className="font-bold" style={{ color: "var(--text-heading)" }}>
                      {sourceAudioWeight}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={sourceAudioWeight}
                    onChange={(e) => setSourceAudioWeight(Number(e.target.value))}
                    className="studio-range w-full"
                  />
                </div>
              )}
            </div>
          )}

          {/* Perfectly Aligned 3-Column Row with CustomSelect (all 42px tall!) */}
          {selectedMode !== "split_stems" && selectedMode !== "convert_wav" && (
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                  Название
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ночной Петербург"
                  className="w-full h-[42px] px-3.5 rounded-xl text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    border: "1px solid var(--border-input)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                  Жанр
                </label>
                <CustomSelect value={genre} onChange={setGenre} options={GENRE_OPTIONS} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                  Модель
                </label>
                <CustomSelect value={modelVersion} onChange={setModelVersion} options={MODEL_OPTIONS} />
              </div>
            </div>
          )}

          {selectedMode !== "split_stems" && selectedMode !== "convert_wav" && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  {selectedMode === "sound" ? "Описание звука / эффекта" : "Идея песни (о чём и какое настроение)"}
                </label>
                <button
                  type="button"
                  disabled={assistingLyrics}
                  onClick={handleGenerateLyrics}
                  className="inline-flex items-center gap-1 text-xs font-semibold hover:underline disabled:opacity-50"
                  style={{ color: "var(--accent)" }}
                >
                  {assistingLyrics ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  Написать текст через ИИ
                </button>
              </div>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Например: Тёплая поп-песня на день рождения Анны, энергичный припев, женский вокал..."
                className="w-full px-3.5 py-2.5 rounded-xl text-sm resize-none focus:outline-none"
                style={{
                  backgroundColor: "var(--bg-input)",
                  border: "1px solid var(--border-input)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          )}

          {(selectedMode === "custom" || selectedMode === "ai_chat" || selectedMode === "add_vocals" || selectedMode === "extend") &&
            !instrumental && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                    Текст песни ([Verse], [Chorus])
                  </label>
                  <button
                    type="button"
                    disabled={checkingStress || !lyrics.trim()}
                    onClick={handleStressCheck}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition"
                    style={{
                      backgroundColor: lyrics.trim() ? "var(--accent-soft)" : "var(--bg-subtle)",
                      border: lyrics.trim() ? "1px solid var(--accent-border)" : "1px solid var(--border-light)",
                      color: lyrics.trim() ? "var(--accent)" : "var(--text-muted)",
                      cursor: lyrics.trim() ? "pointer" : "not-allowed",
                    }}
                  >
                    {checkingStress ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Проверить ударения
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={lyrics}
                  onChange={(e) => setLyrics(e.target.value)}
                  placeholder={"[Verse 1]\nНапишите куплеты...\n\n[Chorus]\nИ запоминающийся припев..."}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm resize-y focus:outline-none leading-relaxed"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    border: "1px solid var(--border-input)",
                    color: "var(--text-primary)",
                  }}
                />
                {stressNotes.length > 0 && (
                  <div
                    className="mt-2 rounded-xl p-3 space-y-1 text-xs"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--text-primary)" }}
                  >
                    {stressNotes.map((n, i) => (
                      <div key={i}>• {n}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

          {(selectedMode === "custom" || selectedMode === "cover" || selectedMode === "add_instrumental" || selectedMode === "ai_chat") && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                  Теги стиля (на английском для максимальной точности)
                </label>
                <input
                  type="text"
                  value={styleTags}
                  onChange={(e) => setStyleTags(e.target.value)}
                  placeholder="Russian pop, synthwave, female vocal, 124 BPM"
                  className="w-full h-[42px] px-3.5 rounded-xl text-sm focus:outline-none"
                  style={{
                    backgroundColor: "var(--bg-input)",
                    border: "1px solid var(--border-input)",
                    color: "var(--text-primary)",
                  }}
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {QUICK_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => addTag(tag)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium transition hover:opacity-80"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        border: "1px solid var(--border-light)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>

              {selectedMode === "custom" && (
                <>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                      Исключить стили
                    </label>
                    <input
                      type="text"
                      value={excludedStyles}
                      onChange={(e) => setExcludedStyles(e.target.value)}
                      placeholder="heavy metal, autotune"
                      className="w-full h-[42px] px-3.5 rounded-xl text-sm focus:outline-none"
                      style={{
                        backgroundColor: "var(--bg-input)",
                        border: "1px solid var(--border-input)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4 pt-1">
                    <div>
                      <div className="flex justify-between text-xs mb-2" style={{ color: "var(--text-secondary)" }}>
                        <span>Влияние стиля</span>
                        <span className="font-semibold" style={{ color: "var(--text-heading)" }}>
                          {styleWeight}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={styleWeight}
                        onChange={(e) => setStyleWeight(Number(e.target.value))}
                        className="studio-range w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-2" style={{ color: "var(--text-secondary)" }}>
                        <span>Необычность</span>
                        <span className="font-semibold" style={{ color: "var(--text-heading)" }}>
                          {weirdness}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={weirdness}
                        onChange={(e) => setWeirdness(Number(e.target.value))}
                        className="studio-range w-full"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {selectedMode === "split_stems" && (
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                { count: 2 as const, title: "2 дорожки (Вокал + Минус)", cost: "10 токенов" },
                { count: 12 as const, title: "До 12 стемов (Мультитрек)", cost: "50 токенов" },
              ].map((opt) => (
                <button
                  key={opt.count}
                  type="button"
                  onClick={() => setStemCount(opt.count)}
                  className="p-3.5 rounded-2xl text-left transition"
                  style={{
                    backgroundColor: stemCount === opt.count ? "var(--accent-soft)" : "var(--bg-subtle)",
                    border: stemCount === opt.count ? "1.5px solid var(--accent)" : "1px solid var(--border-light)",
                  }}
                >
                  <div className="font-semibold text-sm" style={{ color: "var(--text-heading)" }}>
                    {opt.title}
                  </div>
                  <div className="text-xs font-semibold mt-0.5" style={{ color: "var(--accent)" }}>
                    {opt.cost}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Clean Vocal Segmented Control + Custom Checkboxes */}
          {selectedMode !== "split_stems" && selectedMode !== "convert_wav" && (
            <div className="space-y-3.5 pt-3" style={{ borderTop: "1px solid var(--border-light)" }}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  Голос вокала
                </span>
                <div
                  className="inline-flex p-1 rounded-full gap-1"
                  style={{ backgroundColor: "var(--bg-subtle)", border: "1px solid var(--border-light)" }}
                >
                  {(
                    [
                      { id: "auto", label: "Авто" },
                      { id: "female", label: "Женский" },
                      { id: "male", label: "Мужской" },
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVocalGender(v.id)}
                      className="px-3.5 py-1 rounded-full text-xs font-semibold transition"
                      style={{
                        backgroundColor: vocalGender === v.id ? "var(--accent)" : "transparent",
                        color: vocalGender === v.id ? "#ffffff" : "var(--text-secondary)",
                      }}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs" style={{ color: "var(--text-primary)" }}>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={instrumental}
                    onChange={(e) => setInstrumental(e.target.checked)}
                    className="studio-check"
                  />
                  <span>Без слов (инструментал)</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                    className="studio-check"
                  />
                  <span>Опубликовать в ленте</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold" style={{ color: "var(--accent)" }}>
                  <input
                    type="checkbox"
                    checked={enableGift}
                    onChange={(e) => setEnableGift(e.target.checked)}
                    className="studio-check"
                  />
                  <Gift className="w-3.5 h-3.5" />
                  <span>Открытка-подарок</span>
                </label>
              </div>
            </div>
          )}

          {enableGift && selectedMode !== "split_stems" && selectedMode !== "convert_wav" && (
            <div
              className="rounded-2xl p-4 space-y-2.5"
              style={{ backgroundColor: "var(--accent-soft)", border: "1px solid var(--accent-border)" }}
            >
              <div className="text-xs font-bold" style={{ color: "var(--accent)" }}>
                Персональная веб-открытка для отправки в Telegram / WhatsApp
              </div>
              <input
                type="text"
                value={giftRecipient}
                onChange={(e) => setGiftRecipient(e.target.value)}
                placeholder="Имя получателя (например: Анна)"
                className="w-full h-[40px] px-3.5 rounded-xl text-sm"
                style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-input)", color: "var(--text-primary)" }}
              />
              <textarea
                rows={2}
                value={giftMessage}
                onChange={(e) => setGiftMessage(e.target.value)}
                placeholder="Текст поздравления на открытке..."
                className="w-full px-3.5 py-2 rounded-xl text-sm resize-none"
                style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-input)", color: "var(--text-primary)" }}
              />
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-600 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                {error}
                {error.includes("Недостаточно токенов") && (
                  <Link href="/tariffs" className="block mt-1 font-bold underline">
                    Пополнить баланс →
                  </Link>
                )}
              </div>
            </div>
          )}

          {notice && (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="btn-accent w-full py-3.5 text-[15px] inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            <span>{user ? `Создать трек • ${currentCost} токенов` : "Войти и создать трек"}</span>
          </button>
        </div>

        {/* Sticky Right Queue */}
        <div
          className="lg:col-span-5 lg:sticky lg:top-20 rounded-3xl p-5 sm:p-6 space-y-4"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-light)",
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base" style={{ color: "var(--text-heading)" }}>
              Ваши генерации
            </h2>
            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
              Живая очередь
            </span>
          </div>

          {!user ? (
            <div className="text-center py-8 space-y-2.5">
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                После входа здесь будут появляться ваши треки и история генераций.
              </p>
              <Link href="/auth" className="inline-block text-sm font-semibold hover:underline" style={{ color: "var(--accent)" }}>
                Перейти ко входу →
              </Link>
            </div>
          ) : jobs.length === 0 ? (
            <div className="text-center py-8 text-sm" style={{ color: "var(--text-muted)" }}>
              Здесь появятся ваши готовые треки.
            </div>
          ) : (
            <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-2xl p-3.5 space-y-2.5"
                  style={{ backgroundColor: "var(--bg-subtle)", border: "1px solid var(--border-light)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate" style={{ color: "var(--text-heading)" }}>
                      {job.title || job.prompt || "Генерация"}
                    </span>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0"
                      style={{
                        backgroundColor: job.status === "completed" ? "rgba(16,185,129,0.14)" : "var(--accent-soft)",
                        color: job.status === "completed" ? "#10b981" : "var(--accent)",
                      }}
                    >
                      {job.status === "queued" && "В очереди"}
                      {job.status === "processing" && "Создаётся..."}
                      {job.status === "completed" && "Готово"}
                      {job.status === "failed" && "Ошибка (возврат)"}
                    </span>
                  </div>

                  {job.tracks.map((tr) => (
                    <div
                      key={tr.id}
                      className="flex items-center gap-3 p-2 rounded-xl"
                      style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
                    >
                      <img
                        src={resolveMediaUrl(tr.cover_url)}
                        alt={tr.title}
                        className="w-11 h-11 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/track/${tr.id}`}
                          className="block text-sm font-semibold truncate hover:underline"
                          style={{ color: "var(--text-heading)" }}
                        >
                          {tr.title}
                        </Link>
                        <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                          {tr.genre}
                        </div>
                      </div>
                      {tr.gift_recipient && (
                        <Link
                          href={`/gift/${tr.id}`}
                          className="p-2 rounded-full"
                          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                          title="Открыть подарочную открытку"
                        >
                          <Gift className="w-4 h-4" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => playTrack(tr, job.tracks)}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: "var(--accent)" }}
                      >
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CreatePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Загрузка мастерской...</div>}>
      <StudioInner />
    </Suspense>
  );
}
