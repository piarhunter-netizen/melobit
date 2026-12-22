"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Crown, ExternalLink, Infinity as InfinityIcon, Lock, RefreshCw, Sparkles } from "lucide-react";
import { apiFetch, APP_NAME, CreatePaymentResponse, TariffsResponse } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function TariffsPage() {
  const { user, refreshUser } = useAuth();
  const router = useRouter();

  const [data, setData] = useState<TariffsResponse | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>("monthly_pro");
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<CreatePaymentResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<TariffsResponse>("/api/tariffs")
      .then((res) => {
        setData(res);
        setSelectedCode(res.subscription.code);
      })
      .catch(() => setError("Не удалось загрузить тарифы"));
  }, []);

  if (!data) {
    return (
      <div className="py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
        Загрузка тарифов...
      </div>
    );
  }

  const sub = data.subscription;
  const openPacks = data.token_packs.filter((p) => !p.requires_subscription);
  const proPacks = data.token_packs.filter((p) => p.requires_subscription);
  const packsLocked = data.require_subscription_for_packs && !user?.has_active_subscription;
  const selectedItem =
    selectedCode === sub.code
      ? sub
      : data.token_packs.find((p) => p.code === selectedCode) || sub;

  const nextMonthDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString("ru-RU");
  const payBtnLabel = loading ? "Создаём счёт..." : user ? "Оплатить" : "Войти и оплатить";

  const handleCheckout = async () => {
    if (!user) {
      router.push("/auth");
      return;
    }
    if (!agreed) return;
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const order = await apiFetch<CreatePaymentResponse>("/api/payments/create", {
        method: "POST",
        body: JSON.stringify({ tariff_code: selectedItem.code }),
      });
      if (order.sandbox_confirm_url) {
        setPendingOrder(order);
      } else {
        window.location.href = order.payment_url;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка создания счёта");
    } finally {
      setLoading(false);
    }
  };

  const handleSandboxConfirm = async () => {
    if (!pendingOrder) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ tokens_added: number; new_balance: number }>(
        `/api/payments/sandbox/${pendingOrder.inv_id}/confirm`,
        { method: "POST" }
      );
      await refreshUser();
      setSuccessMsg(`Оплата подтверждена! Начислено +${res.tokens_added} токенов. Новый баланс: ${res.new_balance}.`);
      setPendingOrder(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка подтверждения");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 py-2">
      <div className="space-y-3">
        <h1 className="text-[28px] font-extrabold" style={{ color: "var(--text-heading)" }}>
          Тарифы
        </h1>
        <p className="text-[15px]" style={{ color: "var(--text-secondary)" }}>
          Оформите подписку и докупайте токены пакетами со скидкой до 69%, когда их не хватает
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          {[
            { icon: Sparkles, text: "1 генерация = 12 токенов = 2 трека" },
            { icon: InfinityIcon, text: "Токены не сгорают" },
            { icon: RefreshCw, text: "Отмена подписки в любой момент" },
          ].map((pill) => {
            const Icon = pill.icon;
            return (
              <span
                key={pill.text}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1px solid var(--border-light)",
                  color: "var(--text-primary)",
                }}
              >
                <Icon className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                {pill.text}
              </span>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-4">
          <span>{successMsg}</span>
          <Link href="/create" className="btn-accent px-4 py-2 text-xs shrink-0">
            В мастерскую →
          </Link>
        </div>
      )}

      {pendingOrder && (
        <div
          className="rounded-3xl p-5 space-y-3"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1.5px solid var(--accent)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="flex items-center justify-between">
            <div className="font-bold text-base" style={{ color: "var(--text-heading)" }}>
              Счёт #{pendingOrder.inv_id} • {pendingOrder.amount_rub} ₽ ({pendingOrder.tokens_amount} токенов)
            </div>
            <button
              type="button"
              onClick={() => setPendingOrder(null)}
              className="text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              Закрыть
            </button>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            Подписанная ссылка Robokassa с чеком 54-ФЗ готова. В тестовом режиме можно мгновенно имитировать
            оплату или открыть страницу Robokassa:
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={handleSandboxConfirm}
              className="btn-accent px-5 py-2.5 text-xs"
            >
              {loading ? "Зачисляем..." : "Тест: имитировать успешную оплату"}
            </button>
            <a
              href={pendingOrder.payment_url}
              target="_blank"
              rel="noreferrer"
              className="btn-accent-outline px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
            >
              Открыть Robokassa <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        <div className="space-y-7">
          {/* Step 1: Quick One-Time Purchase OR PRO Subscription */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span
                className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center text-white"
                style={{ backgroundColor: "var(--accent)" }}
              >
                1
              </span>
              <h2 className="text-lg font-bold" style={{ color: "var(--text-heading)" }}>
                Быстрый старт или подписка PRO
              </h2>
            </div>

            {openPacks.length > 0 && (
              <div className="grid sm:grid-cols-1 gap-3">
                {openPacks.map((pack) => {
                  const isSelected = selectedCode === pack.code;
                  return (
                    <button
                      key={pack.code}
                      type="button"
                      onClick={() => setSelectedCode(pack.code)}
                      className="w-full text-left rounded-[22px] p-5 transition relative"
                      style={{
                        backgroundColor: isSelected ? "var(--accent-soft)" : "var(--bg-card)",
                        border: isSelected
                          ? "1.5px solid var(--accent)"
                          : "1px solid var(--border-light)",
                      }}
                    >
                      <span
                        className="absolute top-4 right-4 w-5 h-5 rounded-full flex items-center justify-center"
                        style={{
                          backgroundColor: isSelected ? "var(--accent)" : "transparent",
                          border: isSelected ? "none" : "1.5px solid var(--border-input)",
                          color: "#ffffff",
                        }}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <div className="flex flex-wrap items-center justify-between gap-4 pr-8">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-base" style={{ color: "var(--text-heading)" }}>
                              {pack.name}
                            </span>
                            {pack.badge && (
                              <span
                                className="px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                                style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                              >
                                {pack.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                            {pack.description}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-2xl font-extrabold" style={{ color: "var(--text-heading)" }}>
                            {pack.price_rub} ₽
                          </div>
                          <div className="text-xs font-semibold" style={{ color: "var(--accent)" }}>
                            {pack.tokens} токенов · {pack.tracks_approx} песни
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedCode(sub.code)}
              className="w-full text-left rounded-[22px] p-5 sm:p-6 transition relative"
              style={{
                backgroundColor: selectedCode === sub.code ? "var(--accent-soft)" : "var(--bg-card)",
                border:
                  selectedCode === sub.code
                    ? "1.5px solid var(--accent)"
                    : "1px solid var(--border-light)",
              }}
            >
              <span
                className="absolute top-4 right-4 w-5 h-5 rounded-full flex items-center justify-center"
                style={{
                  backgroundColor: selectedCode === sub.code ? "var(--accent)" : "transparent",
                  border: selectedCode === sub.code ? "none" : "1.5px solid var(--border-input)",
                  color: "#ffffff",
                }}
              >
                {selectedCode === sub.code && <Check className="w-3 h-3 stroke-[3]" />}
              </span>

              <div className="grid sm:grid-cols-2 gap-4 items-center pr-6">
                <div>
                  <div
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider"
                    style={{ color: "var(--accent)" }}
                  >
                    <Crown className="w-3.5 h-3.5" /> {APP_NAME} PRO
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold" style={{ color: "var(--text-heading)" }}>
                      {sub.price_rub} ₽
                    </span>
                    <span className="text-sm" style={{ color: "var(--text-secondary)" }}>
                      / месяц
                    </span>
                  </div>
                  <div className="mt-2 text-sm">
                    <span className="font-bold text-lg" style={{ color: "var(--accent)" }}>
                      {sub.tokens}
                    </span>{" "}
                    <span style={{ color: "var(--text-primary)" }}>токенов каждый месяц</span>
                  </div>
                  <div className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                    ≈ {sub.generations_approx} генерации · {sub.tracks_approx} треков ·{" "}
                    {sub.price_per_token.toFixed(2)} ₽ за токен
                  </div>
                </div>

                <ul className="space-y-2 text-xs sm:text-[13px]" style={{ color: "var(--text-primary)" }}>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
                    <span>Токены приходят сразу после каждого списания</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
                    <span>Открываются пакеты токенов со скидкой до 69%</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
                    <span>Отменить можно в профиле в один клик, токены останутся у вас</span>
                  </li>
                </ul>
              </div>
            </button>
          </div>

          {/* Step 2: Token Packs (High-contrast even when locked!) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center text-white"
                style={{ backgroundColor: "var(--accent)" }}
              >
                2
              </span>
              <h2 className="text-lg font-bold" style={{ color: "var(--text-heading)" }}>
                Пакет токенов
              </h2>
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1px solid var(--border-light)",
                  color: "var(--text-secondary)",
                }}
              >
                по желанию
              </span>
            </div>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Разовая покупка, только для подписчиков. Токен в пакете дешевле до 69%, чем в подписке.
            </p>

            <div className="grid sm:grid-cols-2 gap-3.5">
              {proPacks.map((pack) => {
                const isSelected = selectedCode === pack.code;
                const locked = pack.requires_subscription && packsLocked;
                return (
                  <button
                    key={pack.code}
                    type="button"
                    disabled={locked}
                    onClick={() => setSelectedCode(pack.code)}
                    className="text-left rounded-[22px] p-5 transition disabled:cursor-not-allowed relative"
                    style={{
                      backgroundColor: isSelected ? "var(--accent-soft)" : "var(--bg-card)",
                      border: isSelected
                        ? "1.5px solid var(--accent)"
                        : "1px solid var(--border-light)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-base" style={{ color: "var(--text-heading)" }}>
                        {pack.name}
                      </span>
                      {pack.badge && (
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          {pack.badge}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-2xl font-extrabold" style={{ color: "var(--text-heading)" }}>
                        {pack.price_rub} ₽
                      </span>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        -{pack.discount_percent}%
                      </span>
                    </div>

                    <div className="mt-2 text-sm font-semibold" style={{ color: "var(--accent)" }}>
                      {pack.tokens} токенов
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      ≈ {pack.generations_approx} генераций · {pack.tracks_approx} треков ·{" "}
                      {pack.price_per_token.toFixed(2)} ₽/ток.
                    </div>

                    {packsLocked && (
                      <div
                        className="mt-3.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium"
                        style={{ backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" }}
                      >
                        <Lock className="w-3 h-3" /> Доступно после подписки
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Sticky Summary Card */}
        <aside
          className="lg:sticky lg:top-20 rounded-3xl p-6 space-y-5"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-light)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <div className="font-bold text-base" style={{ color: "var(--text-heading)" }}>
            К оплате сегодня
          </div>

          <div
            className="flex items-baseline justify-between pb-4"
            style={{ borderBottom: "1px solid var(--border-light)" }}
          >
            <div>
              <div className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                Итого
              </div>
              <div className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                {selectedItem.name} · {selectedItem.tokens} токенов
              </div>
            </div>
            <div className="text-3xl font-extrabold" style={{ color: "var(--text-heading)" }}>
              {selectedItem.price_rub} ₽
            </div>
          </div>

          {selectedItem.kind === "subscription" && (
            <div
              className="rounded-2xl p-3.5 text-xs leading-relaxed"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--text-primary)" }}
            >
              <RefreshCw className="w-3.5 h-3.5 inline mr-1.5" style={{ color: "var(--accent)" }} />
              Затем <b>{sub.price_rub} ₽</b> раз в месяц, следующее списание <b>{nextMonthDate}</b>. Отменить
              можно в любой момент в профиле.
            </div>
          )}

          <label className="flex items-start gap-2.5 text-xs leading-relaxed cursor-pointer" style={{ color: "var(--text-secondary)" }}>
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="studio-check mt-0.5"
            />
            <span>
              Нажимая «{payBtnLabel}», я{" "}
              {selectedItem.kind === "subscription" ? "даю согласие на регулярные списания, " : "даю согласие на "}
              <Link href="/legal/privacy" className="underline" style={{ color: "var(--accent)" }}>
                обработку данных
              </Link>{" "}
              и принимаю условия{" "}
              <Link href="/legal/offer" className="underline" style={{ color: "var(--accent)" }}>
                публичной оферты
              </Link>
              .
            </span>
          </label>

          <button
            type="button"
            disabled={!agreed || loading}
            onClick={handleCheckout}
            className={
              agreed && !loading
                ? "btn-accent w-full py-3.5 text-[15px]"
                : "w-full py-3.5 rounded-full text-[15px] font-semibold cursor-not-allowed transition"
            }
            style={
              !agreed || loading
                ? {
                    backgroundColor: "var(--bg-subtle)",
                    color: "var(--text-muted)",
                    border: "1px solid var(--border-light)",
                  }
                : undefined
            }
          >
            {payBtnLabel}
          </button>

          <div className="text-center space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
              <Lock className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              Безопасная оплата через Робокассу (54-ФЗ)
            </div>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              При технической ошибке генерации токены автоматически возвращаются на баланс.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
