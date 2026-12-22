"use client";

import { useEffect, useState } from "react";
import { apiFetch, APP_NAME } from "@/lib/api";

interface PublicCfg {
  app_name: string;
  legal_entity_name: string;
  legal_inn: string;
  legal_email: string;
}

export default function OfferPage() {
  const [cfg, setCfg] = useState<PublicCfg | null>(null);
  useEffect(() => {
    apiFetch<PublicCfg>("/api/config/public").then(setCfg).catch(() => {});
  }, []);

  return (
    <div
      className="max-w-3xl mx-auto rounded-3xl p-6 sm:p-8 space-y-4 text-sm leading-relaxed"
      style={{
        backgroundColor: "var(--bg-card)",
        border: "1px solid var(--border-light)",
        color: "var(--text-secondary)",
      }}
    >
      <h1 className="text-2xl font-extrabold" style={{ color: "var(--text-heading)" }}>
        Пользовательское соглашение (Публичная оферта)
      </h1>
      <p>
        Настоящее Соглашение регулирует порядок использования веб-сервиса <b>{cfg?.app_name || APP_NAME}</b>,
        предоставляемого <b>{cfg?.legal_entity_name || "ИП"}</b> (ИНН: {cfg?.legal_inn || "—"}, e-mail:{" "}
        {cfg?.legal_email || "support@example.com"}).
      </p>
      <h2 className="text-base font-bold pt-2" style={{ color: "var(--text-heading)" }}>
        1. Предмет и независимость сервиса
      </h2>
      <p>
        Сервис является независимой платформой и использует сторонние API-шлюзы для доступа к моделям генерации
        аудио и текстов. Сервис не является официальным сайтом Suno AI.
      </p>
      <h2 className="text-base font-bold pt-2" style={{ color: "var(--text-heading)" }}>
        2. Подписка, токены и оплата
      </h2>
      <p>
        Оплата подписки (399 ₽/мес с автопродлением) и пакетов токенов осуществляется через платёжный сервис
        Robokassa с формированием электронного кассового чека в соответствии с 54-ФЗ. Начисленные токены не имеют
        срока годности. При техническом сбое генерации токены автоматически возвращаются на баланс.
      </p>
      <h2 className="text-base font-bold pt-2" style={{ color: "var(--text-heading)" }}>
        3. Отмена подписки и возврат средств
      </h2>
      <p>
        Пользователь вправе отключить автопродление подписки в любой момент в Личном кабинете. Запрос на
        пропорциональный возврат за неиспользованные платные токены направляется на e-mail{" "}
        <b>{cfg?.legal_email || "support@example.com"}</b> в течение 10 календарных дней.
      </p>
    </div>
  );
}
