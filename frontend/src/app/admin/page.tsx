"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Coins,
  CreditCard,
  Crown,
  Music,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import { apiFetch, IS_DEMO_MODE } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface AdminOverview {
  total_users: number;
  active_subscriptions: number;
  total_revenue_rub: number;
  revenue_30d_rub: number;
  paid_orders: number;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  total_tracks: number;
  kie_credits: number | null;
  provider_mode: string;
  welcome_free_tokens: number;
  sandbox_payments: boolean;
}

interface AdminUserRow {
  id: string;
  email: string;
  username: string;
  display_name: string;
  token_balance: number;
  has_active_subscription: boolean;
  is_admin: boolean;
  is_active: boolean;
  created_at: string;
}

interface AdminPaymentRow {
  inv_id: number;
  user_email: string;
  tariff_code: string;
  payment_type: string;
  amount_rub: number;
  tokens_amount: number;
  status: string;
  provider: string;
  paid_at?: string | null;
  created_at: string;
}

interface AdminJobRow {
  id: string;
  user_email: string;
  mode: string;
  model_version: string;
  title: string;
  tokens_cost: number;
  status: string;
  provider_used?: string | null;
  error_message?: string | null;
  created_at: string;
}

export default function AdminPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const [tab, setTab] = useState<"users" | "payments" | "jobs">("users");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [jobs, setJobs] = useState<AdminJobRow[]>([]);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [ov, us, pm, jb] = await Promise.all([
        apiFetch<AdminOverview>("/api/admin/overview"),
        apiFetch<AdminUserRow[]>(`/api/admin/users?q=${encodeURIComponent(search)}`),
        apiFetch<AdminPaymentRow[]>("/api/admin/payments"),
        apiFetch<AdminJobRow[]>("/api/admin/jobs"),
      ]);
      setOverview(ov);
      setUsers(us);
      setPayments(pm);
      setJobs(jb);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Нет доступа к админ-панели");
    }
  }, [search]);

  useEffect(() => {
    if (authLoading) return;
    if (!user && !IS_DEMO_MODE) return;
    loadAll();
  }, [authLoading, user, loadAll]);

  const adjustTokens = async (userId: string, amount: number) => {
    setBusyId(userId);
    setNotice(null);
    setError(null);
    try {
      const res = await apiFetch<{ user_id: string; token_balance: number; delta: number }>(
        `/api/admin/users/${userId}/tokens`,
        {
          method: "POST",
          body: JSON.stringify({
            amount,
            reason: amount > 0 ? `Начисление +${amount} токенов из админ-панели` : `Списание ${amount} токенов из админ-панели`,
          }),
        }
      );
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, token_balance: res.token_balance } : u)));
      setNotice(`Баланс обновлён (${res.delta > 0 ? "+" : ""}${res.delta} токенов). Новый баланс: ${res.token_balance}.`);
      if (user?.id === userId) await refreshUser();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка изменения баланса");
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        Загрузка...
      </div>
    );
  }

  if (!IS_DEMO_MODE && (!user || !user.is_admin)) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <div
          className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <Shield className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-extrabold" style={{ color: "var(--text-heading)" }}>
          Доступ ограничен
        </h1>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Эта страница доступна только администратору проекта. Укажите свой email в переменной <code>ADMIN_EMAILS</code> в{" "}
          <code>.env</code>.
        </p>
        <Link href="/" className="btn-accent inline-block px-6 py-2.5 text-sm">
          На главную
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 py-2">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold flex items-center gap-2.5" style={{ color: "var(--text-heading)" }}>
            <Shield className="w-7 h-7" style={{ color: "var(--accent)" }} />
            Панель администратора
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            Выручка, пользователи, ручная выдача токенов и контроль баланса Kie.ai
          </p>
        </div>

        <button
          type="button"
          onClick={loadAll}
          className="btn-accent-outline px-4 py-2 text-xs inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Обновить данные
        </button>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* KPI Cards */}
      {overview && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              className="rounded-3xl p-5 space-y-1.5"
              style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
            >
              <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                <Users className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} /> Пользователи
              </div>
              <div className="text-3xl font-extrabold" style={{ color: "var(--text-heading)" }}>
                {overview.total_users}
              </div>
              <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Активных PRO-подписок: <b>{overview.active_subscriptions}</b>
              </div>
            </div>

            <div
              className="rounded-3xl p-5 space-y-1.5"
              style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
            >
              <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                <CreditCard className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} /> Выручка (всего)
              </div>
              <div className="text-3xl font-extrabold" style={{ color: "var(--text-heading)" }}>
                {overview.total_revenue_rub.toLocaleString("ru-RU")} ₽
              </div>
              <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                За 30 дней: <b>{overview.revenue_30d_rub.toLocaleString("ru-RU")} ₽</b> · Оплат: {overview.paid_orders}
              </div>
            </div>

            <div
              className="rounded-3xl p-5 space-y-1.5"
              style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
            >
              <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                <Music className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} /> Генерации / Треки
              </div>
              <div className="text-3xl font-extrabold" style={{ color: "var(--text-heading)" }}>
                {overview.total_jobs}
              </div>
              <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Успешно: <b>{overview.completed_jobs}</b> · Ошибки: {overview.failed_jobs} · Треков: {overview.total_tracks}
              </div>
            </div>

            <div
              className="rounded-3xl p-5 space-y-1.5"
              style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
            >
              <div className="text-xs flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} /> Баланс Kie.ai
              </div>
              <div className="text-3xl font-extrabold" style={{ color: "var(--accent)" }}>
                {overview.kie_credits !== null ? overview.kie_credits : "—"}
              </div>
              <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {overview.kie_credits !== null
                  ? `≈ ${Math.floor(overview.kie_credits / 12)} генераций Suno V6`
                  : `Режим: ${overview.provider_mode}`}
              </div>
            </div>
          </div>

          <div
            className="rounded-2xl px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs"
            style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
          >
            <span>
              Провайдер: <b style={{ color: "var(--text-heading)" }}>{overview.provider_mode}</b>
            </span>
            <span>
              Бесплатных токенов при регистрации:{" "}
              <b style={{ color: "var(--text-heading)" }}>{overview.welcome_free_tokens}</b>
            </span>
            <span>
              Тестовые оплаты:{" "}
              <b style={{ color: "var(--text-heading)" }}>{overview.sandbox_payments ? "Вкл" : "Выкл (Боевой)"}</b>
            </span>
          </div>
        </>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-6" style={{ borderBottom: "1px solid var(--border-light)" }}>
        {(
          [
            { id: "users", label: `Пользователи (${users.length})` },
            { id: "payments", label: `Платежи (${payments.length})` },
            { id: "jobs", label: `Генерации (${jobs.length})` },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="pb-3 text-sm font-semibold transition relative"
              style={{ color: active ? "var(--accent)" : "var(--text-secondary)" }}
            >
              {t.label}
              {active && (
                <span
                  className="absolute left-0 right-0 bottom-0 h-[2.5px] rounded-full"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab: Users */}
      {tab === "users" && (
        <div
          className="rounded-3xl p-5 space-y-4"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
        >
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по email или имени..."
              className="w-full h-10 pl-10 pr-4 rounded-full text-sm focus:outline-none"
              style={{
                backgroundColor: "var(--bg-input)",
                border: "1px solid var(--border-input)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-light)", color: "var(--text-muted)" }}>
                  <th className="py-2.5 pr-3">Пользователь</th>
                  <th className="py-2.5 px-3">Статус</th>
                  <th className="py-2.5 px-3">Баланс</th>
                  <th className="py-2.5 pl-3 text-right">Выдать / списать токены</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} style={{ borderBottom: "1px solid var(--border-light)" }}>
                    <td className="py-3 pr-3">
                      <div className="font-semibold" style={{ color: "var(--text-heading)" }}>
                        {u.display_name}{" "}
                        {u.is_admin && (
                          <span
                            className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                            style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                          >
                            ADMIN
                          </span>
                        )}
                      </div>
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {u.email} · @{u.username}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {u.has_active_subscription ? (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          <Crown className="w-3 h-3" /> PRO
                        </span>
                      ) : (
                        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                          Базовый
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-bold" style={{ color: "var(--text-heading)" }}>
                      <span className="inline-flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                        {u.token_balance}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => adjustTokens(u.id, 12)}
                          className="px-2.5 py-1 rounded-full text-xs font-semibold transition"
                          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          +12
                        </button>
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => adjustTokens(u.id, 48)}
                          className="px-2.5 py-1 rounded-full text-xs font-semibold transition"
                          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          +48
                        </button>
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => adjustTokens(u.id, -12)}
                          className="px-2.5 py-1 rounded-full text-xs font-semibold transition"
                          style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
                        >
                          -12
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Payments */}
      {tab === "payments" && (
        <div
          className="rounded-3xl p-5 overflow-x-auto"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
        >
          {payments.length === 0 ? (
            <div className="py-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>
              Платежей пока нет.
            </div>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-light)", color: "var(--text-muted)" }}>
                  <th className="py-2.5 pr-3">Счёт</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Тариф</th>
                  <th className="py-2.5 px-3">Сумма</th>
                  <th className="py-2.5 pl-3">Статус</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.inv_id} style={{ borderBottom: "1px solid var(--border-light)" }}>
                    <td className="py-3 pr-3 font-mono font-semibold" style={{ color: "var(--text-heading)" }}>
                      #{p.inv_id}
                    </td>
                    <td className="py-3 px-3" style={{ color: "var(--text-primary)" }}>
                      {p.user_email}
                    </td>
                    <td className="py-3 px-3" style={{ color: "var(--text-secondary)" }}>
                      {p.tariff_code} (+{p.tokens_amount} ток.)
                    </td>
                    <td className="py-3 px-3 font-bold" style={{ color: "var(--text-heading)" }}>
                      {p.amount_rub} ₽
                    </td>
                    <td className="py-3 pl-3">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                        style={{
                          backgroundColor: p.status === "paid" ? "rgba(16,185,129,0.14)" : "var(--bg-subtle)",
                          color: p.status === "paid" ? "#10b981" : "var(--text-secondary)",
                        }}
                      >
                        {p.status === "paid" ? "Оплачен" : p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab: Jobs */}
      {tab === "jobs" && (
        <div
          className="rounded-3xl p-5 overflow-x-auto"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
        >
          {jobs.length === 0 ? (
            <div className="py-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>
              Генераций пока нет.
            </div>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-light)", color: "var(--text-muted)" }}>
                  <th className="py-2.5 pr-3">Трек / Режим</th>
                  <th className="py-2.5 px-3">Пользователь</th>
                  <th className="py-2.5 px-3">Модель</th>
                  <th className="py-2.5 pl-3">Статус</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} style={{ borderBottom: "1px solid var(--border-light)" }}>
                    <td className="py-3 pr-3">
                      <div className="font-semibold" style={{ color: "var(--text-heading)" }}>
                        {j.title}
                      </div>
                      <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {j.mode} · {j.tokens_cost} ток. · {j.provider_used || "—"}
                      </div>
                    </td>
                    <td className="py-3 px-3" style={{ color: "var(--text-secondary)" }}>
                      {j.user_email}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs" style={{ color: "var(--text-primary)" }}>
                      {j.model_version}
                    </td>
                    <td className="py-3 pl-3">
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                        style={{
                          backgroundColor:
                            j.status === "completed"
                              ? "rgba(16,185,129,0.14)"
                              : j.status === "failed"
                                ? "rgba(239,68,68,0.14)"
                                : "var(--bg-subtle)",
                          color:
                            j.status === "completed"
                              ? "#10b981"
                              : j.status === "failed"
                                ? "#ef4444"
                                : "var(--text-secondary)",
                        }}
                      >
                        <Activity className="w-3 h-3" /> {j.status}
                      </span>
                      {j.error_message && (
                        <div className="text-[11px] text-red-500 mt-1 max-w-xs truncate">{j.error_message}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
