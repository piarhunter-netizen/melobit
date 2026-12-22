"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Coins, LogIn, LogOut, Menu, Moon, Search, Sun, User as UserIcon, X } from "lucide-react";
import { APP_NAME, IS_DEMO_MODE } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

export function TopBar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    router.push(`/trends?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <header className="sticky top-0 z-30 backdrop-blur-md" style={{ backgroundColor: "color-mix(in srgb, var(--bg-main) 88%, transparent)" }}>
      <div className="max-w-[1160px] mx-auto flex items-center justify-between gap-4 px-4 lg:px-9 py-4">
        <div className="flex items-center gap-3 flex-1">
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden p-2 rounded-full"
            style={{ color: "var(--text-primary)", backgroundColor: "var(--bg-card)", border: "1px solid var(--border-light)" }}
            aria-label="Меню"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <Link href="/" className="lg:hidden font-extrabold text-lg tracking-tight shrink-0">
            <span style={{ color: "var(--text-heading)" }}>{APP_NAME.slice(0, -3)}</span>
            <span style={{ color: "var(--accent)" }}>{APP_NAME.slice(-3)}</span>
          </Link>

          <form onSubmit={onSearch} className="relative flex-1 max-w-2xl hidden sm:block">
            <Search
              className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск треков и авторов..."
              className="w-full h-10 pl-10 pr-4 rounded-full text-sm focus:outline-none transition"
              style={{
                backgroundColor: "var(--bg-input)",
                border: "1px solid var(--border-input)",
                color: "var(--text-primary)",
              }}
            />
          </form>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {IS_DEMO_MODE && (
            <span
              className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
                border: "1px solid var(--accent-border)",
              }}
              title="Интерактивная демо-версия на GitHub Pages — без списания реальных средств"
            >
              Демо-режим
            </span>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className="lg:hidden w-9 h-9 rounded-full flex items-center justify-center"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-light)",
              color: "var(--text-secondary)",
            }}
            aria-label="Переключить тему"
          >
            {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/tariffs"
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full text-sm font-semibold transition"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1px solid var(--border-light)",
                  color: "var(--text-heading)",
                }}
              >
                <Coins className="w-4 h-4" style={{ color: "var(--accent)" }} />
                <span>{user.token_balance}</span>
              </Link>
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 px-3.5 h-10 rounded-full text-sm font-medium transition"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1px solid var(--border-light)",
                  color: "var(--text-primary)",
                }}
              >
                <UserIcon className="w-4 h-4" style={{ color: "var(--accent)" }} />
                <span className="hidden md:inline max-w-[110px] truncate">{user.display_name}</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                title="Выйти"
                className="w-10 h-10 rounded-full flex items-center justify-center transition"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1px solid var(--border-light)",
                  color: "var(--text-secondary)",
                }}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : pathname !== "/auth" ? (
            <Link href="/auth" className="btn-accent inline-flex items-center gap-2 px-5 h-10 text-sm">
              <LogIn className="w-4 h-4" />
              <span>Войти</span>
            </Link>
          ) : null}
        </div>
      </div>

      {mobileOpen && (
        <div
          className="lg:hidden px-4 py-3 space-y-1"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderTop: "1px solid var(--border-light)",
            borderBottom: "1px solid var(--border-light)",
          }}
        >
          {[
            { href: "/", label: "Главная" },
            { href: "/create", label: "Создать трек" },
            { href: "/trends", label: "Сейчас в тренде" },
            { href: "/feed", label: "Живая лента" },
            { href: "/tariffs", label: "Тарифы" },
            { href: "/profile", label: "Профиль" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block px-3.5 py-2.5 rounded-xl text-sm font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
