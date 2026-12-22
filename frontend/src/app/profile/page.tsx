"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Check, Coins, Copy, Crown, ExternalLink, Gift, History, Music, Palette, Shield } from "lucide-react";
import { apiFetch, TokenTransaction, Track, User } from "@/lib/api";
import { PROFILE_BANNERS } from "@/lib/banners";
import { useAuth } from "@/context/AuthContext";
import { TrackCard } from "@/components/TrackCard";

interface ReferralStats {
  referral_code: string;
  referral_link: string;
  bonus_per_friend: number;
  invited_count: number;
  rewarded_count: number;
  earned_tokens: number;
}

export default function ProfilePage() {
  const { user, loading, refreshUser } = useAuth();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [txs, setTxs] = useState<TokenTransaction[]>([]);
  const [refStats, setRefStats] = useState<ReferralStats | null>(null);
  const [copied, setCopied] = useState(false);
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);

  // Public profile editor state
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [bannerStyle, setBannerStyle] = useState("sunset");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.display_name);
    setBio(user.bio || "");
    setBannerStyle(user.banner_style || "sunset");
    apiFetch<Track[]>("/api/profile/tracks").then(setTracks).catch(() => {});
    apiFetch<TokenTransaction[]>("/api/profile/transactions").then(setTxs).catch(() => {});
    apiFetch<ReferralStats>("/api/profile/referrals").then(setRefStats).catch(() => {});
  }, [user]);

  if (loading) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        Загрузка...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <h1 className="text-2xl font-extrabold" style={{ color: "var(--text-heading)" }}>
          Личный кабинет
        </h1>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Войдите, чтобы управлять подпиской, треками, публичной страницей и балансом токенов.
        </p>
        <Link href="/auth" className="btn-accent inline-block px-7 py-3 text-sm">
          Войти / Регистрация
        </Link>
      </div>
    );
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setSavedNotice(false);
    try {
      await apiFetch<User>("/api/profile/me", {
        method: "PATCH",
        body: JSON.stringify({
          display_name: displayName,
          bio,
          banner_style: bannerStyle,
        }),
      });
      await refreshUser();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelSub = async () => {
    try {
      const res = await apiFetch<{ message: string }>("/api/subscription/cancel", { method: "POST" });
      setCancelMsg(res.message);
      await refreshUser();
    } catch {
      // ignore
    }
  };

  const copyRef = () => {
    if (!refStats) return;
    navigator.clipboard.writeText(refStats.referral_link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-7 py-2">
      {/* Header cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <div
          className="rounded-3xl p-6 flex flex-col justify-between gap-2"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
        >
          <div>
            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
              Профиль · @{user.username}
            </div>
            <div className="text-xl font-bold mt-1" style={{ color: "var(--text-heading)" }}>
              {user.display_name}
            </div>
            <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {user.email}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <Link
              href={`/u/${encodeURIComponent(user.username)}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
              style={{ color: "var(--accent)" }}
            >
              Публичный профиль <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {user.is_admin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full"
                style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
              >
                <Shield className="w-3.5 h-3.5" /> Админ-панель
              </Link>
            )}
          </div>
        </div>

        <div
          className="rounded-3xl p-6 flex flex-col justify-between"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
        >
          <div>
            <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
              <Coins className="w-4 h-4" style={{ color: "var(--accent)" }} /> Баланс токенов
            </div>
            <div className="text-3xl font-extrabold mt-1" style={{ color: "var(--text-heading)" }}>
              {user.token_balance}
            </div>
          </div>
          <Link href="/tariffs" className="text-xs font-semibold hover:underline mt-3" style={{ color: "var(--accent)" }}>
            Пополнить баланс →
          </Link>
        </div>

        <div
          className="rounded-3xl p-6 flex flex-col justify-between"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
        >
          <div>
            <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
              <Crown className="w-4 h-4" style={{ color: "var(--accent)" }} /> Подписка PRO
            </div>
            <div className="text-lg font-bold mt-1" style={{ color: "var(--text-heading)" }}>
              {user.has_active_subscription ? "Активна" : "Не оформлена"}
            </div>
            {user.subscription && (
              <div className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                До {new Date(user.subscription.current_period_end).toLocaleDateString("ru-RU")} ·{" "}
                {user.subscription.auto_renew ? "Автопродление вкл." : "Автопродление откл."}
              </div>
            )}
          </div>
          {user.subscription?.auto_renew ? (
            <button type="button" onClick={handleCancelSub} className="text-left text-xs text-red-500 hover:underline mt-3">
              Отменить автопродление
            </button>
          ) : (
            <Link href="/tariffs" className="text-xs font-semibold hover:underline mt-3" style={{ color: "var(--accent)" }}>
              Оформить за 399 ₽/мес →
            </Link>
          )}
        </div>
      </div>

      {cancelMsg && (
        <div
          className="rounded-2xl p-4 text-sm"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--text-primary)" }}
        >
          {cancelMsg}
        </div>
      )}

      {/* Public Profile Customization */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl p-6 space-y-4"
        style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: "var(--text-heading)" }}>
            <Palette className="w-5 h-5" style={{ color: "var(--accent)" }} /> Оформление публичной страницы автора
          </h2>
          {savedNotice && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
              <Check className="w-4 h-4" /> Сохранено
            </span>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              Имя / псевдоним автора
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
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
              Обложка профиля (баннер)
            </label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(PROFILE_BANNERS).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBannerStyle(key)}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-white transition"
                  style={{
                    background: item.gradient,
                    outline: bannerStyle === key ? "2.5px solid var(--accent)" : "none",
                    outlineOffset: "2px",
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
            О себе (био)
          </label>
          <textarea
            rows={2}
            maxLength={400}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Расскажите о своём стиле, любимых жанрах или контактах для коллабораций..."
            className="w-full px-3.5 py-2.5 rounded-xl text-sm resize-none focus:outline-none"
            style={{
              backgroundColor: "var(--bg-input)",
              border: "1px solid var(--border-input)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <button type="submit" disabled={savingProfile} className="btn-accent px-6 py-2.5 text-sm disabled:opacity-50">
          {savingProfile ? "Сохраняем..." : "Сохранить профиль"}
        </button>
      </form>

      {/* Referral Program */}
      {refStats && (
        <div
          className="rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          style={{
            backgroundColor: "var(--accent-soft)",
            border: "1px solid var(--accent-border)",
          }}
        >
          <div className="space-y-1">
            <div className="text-sm font-bold flex items-center gap-2" style={{ color: "var(--text-heading)" }}>
              <Gift className="w-4 h-4" style={{ color: "var(--accent)" }} /> Приглашай друзей — получай +
              {refStats.bonus_per_friend} токенов
            </div>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              За каждого друга, оформившего подписку, вы получаете 1 бесплатную генерацию (2 трека). Приглашено:{" "}
              <b>{refStats.invited_count}</b> · Заработано: <b>{refStats.earned_tokens} ток.</b>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={refStats.referral_link}
              className="px-3.5 py-2 rounded-full text-xs w-64"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-light)",
                color: "var(--text-primary)",
              }}
            />
            <button type="button" onClick={copyRef} className="btn-accent px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Copy className="w-3.5 h-3.5" /> {copied ? "Скопировано!" : "Копировать"}
            </button>
          </div>
        </div>
      )}

      {/* My Tracks */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold flex items-center gap-2" style={{ color: "var(--text-heading)" }}>
          <Music className="w-5 h-5" style={{ color: "var(--accent)" }} /> Мои треки ({tracks.length})
        </h2>
        {tracks.length === 0 ? (
          <div
            className="rounded-3xl p-8 text-center text-sm"
            style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)", color: "var(--text-secondary)" }}
          >
            Вы ещё не создавали треки.{" "}
            <Link href="/create" className="font-semibold underline" style={{ color: "var(--accent)" }}>
              Перейти в мастерскую →
            </Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {tracks.map((tr) => (
              <TrackCard key={tr.id} track={tr} playlist={tracks} />
            ))}
          </div>
        )}
      </section>

      {/* Token Ledger */}
      <section
        className="rounded-3xl p-6 space-y-4"
        style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
      >
        <h2 className="text-lg font-bold flex items-center gap-2" style={{ color: "var(--text-heading)" }}>
          <History className="w-5 h-5" style={{ color: "var(--accent)" }} /> История операций с токенами
        </h2>
        <div className="divide-y" style={{ borderColor: "var(--border-light)" }}>
          {txs.map((tx) => (
            <div key={tx.id} className="py-3 flex items-center justify-between gap-4 text-sm">
              <div>
                <div style={{ color: "var(--text-primary)" }}>{tx.description}</div>
                <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                  {new Date(tx.created_at).toLocaleString("ru-RU")} · Баланс: {tx.balance_after}
                </div>
              </div>
              <div className={`font-bold shrink-0 ${tx.amount > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}`}>
                {tx.amount > 0 ? `+${tx.amount}` : tx.amount} ток.
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
