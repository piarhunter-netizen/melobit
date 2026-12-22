"use client";

import { useEffect, useState } from "react";
import { apiFetch, APP_NAME } from "@/lib/api";

interface PublicCfg {
  app_name: string;
  legal_entity_name: string;
  legal_inn: string;
  legal_email: string;
}

export default function PrivacyPage() {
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
        Политика конфиденциальности (152-ФЗ)
      </h1>
      <p>
        Оператор персональных данных: <b>{cfg?.legal_entity_name || "ИП"}</b> (ИНН: {cfg?.legal_inn || "—"}),
        контактный адрес: <b>{cfg?.legal_email || "support@example.com"}</b>.
      </p>
      <h2 className="text-base font-bold pt-2" style={{ color: "var(--text-heading)" }}>
        1. Какие данные обрабатываются
      </h2>
      <p>
        Для работы сервиса <b>{cfg?.app_name || APP_NAME}</b> обрабатываются: e-mail, имя пользователя,
        технические данные (IP, cookies), а также тексты запросов (промпты) для генерации музыки. Данные банковских
        карт на серверах сервиса не хранятся — обработка платежей осуществляется на стороне Robokassa (PCI DSS).
      </p>
      <h2 className="text-base font-bold pt-2" style={{ color: "var(--text-heading)" }}>
        2. Локализация и передача данных
      </h2>
      <p>
        Первичная база персональных данных пользователей размещается на серверах на территории Российской Федерации
        в соответствии с требованиями Федерального закона № 152-ФЗ. Тексты песен и промпты передаются внешним
        провайдерам ИИ-генерации (Kie.ai, SunoAPI, OpenRouter) в обезличенном виде без передачи персональных данных
        пользователя.
      </p>
    </div>
  );
}
