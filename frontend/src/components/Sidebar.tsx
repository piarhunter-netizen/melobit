"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Coins,
  CreditCard,
  Flame,
  Home,
  LogIn,
  Moon,
  PlusCircle,
  Radio,
  Send,
  Sun,
  User as UserIcon,
} from "lucide-react";
import { APP_NAME } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

const NAV_ITEMS = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/create", label: "Создать трек", icon: PlusCircle },
  { href: "/trends", label: "Сейчас в тренде", icon: Flame },
  { href: "/feed", label: "Живая лента", icon: Radio },
  { href: "/tariffs", label: "Тарифы", icon: CreditCard },
  { href: "/profile", label: "Профиль", icon: UserIcon },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const brandMain = APP_NAME.length > 3 ? APP_NAME.slice(0, -3) : APP_NAME;
  const brandAccent = APP_NAME.length > 3 ? APP_NAME.slice(-3) : "";

  return (
    <aside
      className="hidden lg:flex lg:flex-col w-[264px] shrink-0 h-screen sticky top-0 select-none"
      style={{
        backgroundColor: "var(--bg-sidebar)",
        borderRight: "1px solid var(--border-light)",
      }}
    >
      {/* Logo + Theme toggle */}
      <div className="px-5 pt-6 pb-4 flex items-center justify-between">
        <Link href="/" className="text-[26px] font-extrabold tracking-tight leading-none">
          <span style={{ color: "var(--text-heading)" }}>{brandMain}</span>
          <span style={{ color: "var(--accent)" }}>{brandAccent}</span>
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "light" ? "Тёмная тема" : "Светлая тема"}
          className="w-9 h-9 rounded-full flex items-center justify-center transition hover:opacity-80"
          style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-subtle)" }}
        >
          {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-3 px-3.5 h-11 rounded-xl text-[15px] font-medium transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom area: Socials + Auth/Balance card */}
      <div className="px-4 py-3.5 space-y-3" style={{ borderTop: "1px solid var(--border-light)" }}>
        <div>
          <div
            className="text-[11px] font-semibold uppercase tracking-wider mb-1.5 px-1"
            style={{ color: "var(--text-muted)" }}
          >
            Мы в соцсетях
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a
              href="https://t.me"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-medium transition hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-light)",
                color: "var(--text-primary)",
              }}
            >
              <Send className="w-3.5 h-3.5 text-[#26a5e4]" /> Telegram
            </a>
            <a
              href="https://vk.com"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-medium transition hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-light)",
                color: "var(--text-primary)",
              }}
            >
              <span className="font-bold text-[#4c75a3]">VK</span> ВКонтакте
            </a>
          </div>
        </div>

        <div
          className="rounded-[18px] p-3 space-y-2"
          style={{
            backgroundColor: "var(--bg-subtle)",
            border: "1px solid var(--border-light)",
          }}
        >
          {user ? (
            <>
              <div className="flex items-center justify-between text-xs" style={{ color: "var(--text-secondary)" }}>
                <span className="truncate font-medium" style={{ color: "var(--text-heading)" }}>
                  {user.display_name}
                </span>
                {user.has_active_subscription && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    PRO
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Coins className="w-4 h-4" style={{ color: "var(--accent)" }} />
                  <span className="text-lg font-bold" style={{ color: "var(--text-heading)" }}>
                    {user.token_balance}
                  </span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                    токенов
                  </span>
                </div>
              </div>
              <Link href="/tariffs" className="btn-accent block w-full text-center py-2 text-xs">
                Пополнить баланс
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/auth"
                className={
                  pathname === "/auth"
                    ? "btn-accent-outline flex items-center justify-center gap-2 w-full py-2 text-sm"
                    : "btn-accent flex items-center justify-center gap-2 w-full py-2 text-sm"
                }
              >
                <LogIn className="w-4 h-4" /> Войти
              </Link>
              <div className="text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                Нет аккаунта?{" "}
                <Link href="/auth" className="font-medium hover:underline" style={{ color: "var(--accent)" }}>
                  Регистрация
                </Link>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-center gap-4 text-[11px] pb-0.5" style={{ color: "var(--text-muted)" }}>
          <Link href="/legal/offer" className="hover:underline">
            Оферта
          </Link>
          <Link href="/legal/privacy" className="hover:underline">
            Политика 152-ФЗ
          </Link>
        </div>
      </div>
    </aside>
  );
}
