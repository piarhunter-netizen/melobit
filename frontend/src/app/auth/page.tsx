"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { Eye, EyeOff, Gift } from "lucide-react";
import { apiFetch, APP_NAME, IS_DEMO_MODE } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface OAuthProviders {
  yandex: { enabled: boolean; auth_url: string | null };
  vk: { enabled: boolean; auth_url: string | null };
  telegram: { enabled: boolean; bot_username: string | null };
}

function AuthInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, register } = useAuth();

  const [tab, setTab] = useState<"login" | "register">(searchParams.get("ref") ? "register" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [referralCode, setReferralCode] = useState(searchParams.get("ref") || "");
  const [providers, setProviders] = useState<OAuthProviders | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<OAuthProviders>("/api/auth/providers").then(setProviders).catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (tab === "login") {
        await login(email, password);
      } else {
        await register(email, password, displayName, referralCode);
      }
      router.push("/create");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка авторизации");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8">
      <div
        className="rounded-3xl p-6 sm:p-8 space-y-6"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-light)",
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div className="text-center space-y-1.5">
          <div className="text-2xl font-extrabold tracking-tight">
            <span style={{ color: "var(--text-heading)" }}>{APP_NAME.slice(0, -3)}</span>
            <span style={{ color: "var(--accent)" }}>{APP_NAME.slice(-3)}</span>
          </div>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Войдите, чтобы создавать треки и сохранять историю
          </p>
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold mt-1"
            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
          >
            <Gift className="w-3.5 h-3.5" /> 12 токенов бесплатно — хватит на 1 генерацию (2 трека)
          </div>
          {IS_DEMO_MODE && (
            <p className="text-[11px] pt-1" style={{ color: "var(--text-muted)" }}>
              Демо-режим: подойдёт любой email и пароль (например, demo@melobit.ru / 123456)
            </p>
          )}
        </div>

        <div
          className="grid grid-cols-2 p-1 rounded-full gap-1"
          style={{ backgroundColor: "var(--bg-subtle)", border: "1px solid var(--border-light)" }}
        >
          <button
            type="button"
            onClick={() => setTab("login")}
            className="py-2 rounded-full text-sm font-semibold transition"
            style={{
              backgroundColor: tab === "login" ? "var(--accent)" : "transparent",
              color: tab === "login" ? "#ffffff" : "var(--text-secondary)",
            }}
          >
            Вход
          </button>
          <button
            type="button"
            onClick={() => setTab("register")}
            className="py-2 rounded-full text-sm font-semibold transition"
            style={{
              backgroundColor: tab === "register" ? "var(--accent)" : "transparent",
              color: tab === "register" ? "#ffffff" : "var(--text-secondary)",
            }}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === "register" && (
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>
                Ваше имя
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Алексей"
                className="w-full h-[42px] px-4 rounded-xl text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--bg-input)",
                  border: "1px solid var(--border-input)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-[42px] px-4 rounded-xl text-sm focus:outline-none"
              style={{
                backgroundColor: "var(--bg-input)",
                border: "1px solid var(--border-input)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>
              Пароль
            </label>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className="w-full h-[42px] pl-4 pr-10 rounded-xl text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--bg-input)",
                  border: "1px solid var(--border-input)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1"
                style={{ color: "var(--text-muted)" }}
                aria-label="Показать пароль"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {tab === "register" && (
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>
                Реферальный код (если есть)
              </label>
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value)}
                placeholder="Необязательно"
                className="w-full h-[42px] px-4 rounded-xl text-sm uppercase focus:outline-none"
                style={{
                  backgroundColor: "var(--bg-input)",
                  border: "1px solid var(--border-input)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-accent w-full py-3 text-sm disabled:opacity-50">
            {loading ? "Загрузка..." : tab === "login" ? "Войти" : "Создать аккаунт"}
          </button>
        </form>

        {/* Clean divider + OAuth row */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px" style={{ backgroundColor: "var(--border-light)" }} />
            <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              Быстрый вход
            </span>
            <div className="flex-1 h-px" style={{ backgroundColor: "var(--border-light)" }} />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Яндекс ID", enabled: providers?.yandex.enabled, url: providers?.yandex.auth_url },
              { label: "VK ID", enabled: providers?.vk.enabled, url: providers?.vk.auth_url },
              { label: "Telegram", enabled: providers?.telegram.enabled, url: null },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={!p.enabled}
                onClick={() => p.url && (window.location.href = p.url)}
                className="py-2 px-2 rounded-xl text-xs font-semibold transition flex flex-col items-center justify-center gap-0.5 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  border: "1px solid var(--border-light)",
                  color: p.enabled ? "var(--text-primary)" : "var(--text-secondary)",
                }}
              >
                <span>{p.label}</span>
                {!p.enabled && (
                  <span className="text-[10px] font-normal" style={{ color: "var(--text-muted)" }}>
                    скоро
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-center" style={{ color: "var(--text-muted)" }}>
          Продолжая, вы принимаете{" "}
          <Link href="/legal/offer" className="underline" style={{ color: "var(--accent)" }}>
            оферту
          </Link>{" "}
          и{" "}
          <Link href="/legal/privacy" className="underline" style={{ color: "var(--accent)" }}>
            политику 152-ФЗ
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Загрузка...</div>}>
      <AuthInner />
    </Suspense>
  );
}
