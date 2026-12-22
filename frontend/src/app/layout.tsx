import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { PlayerProvider } from "@/context/PlayerContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { Sidebar } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { AudioPlayer } from "@/components/AudioPlayer";
import { APP_NAME } from "@/lib/api";

export const metadata: Metadata = {
  title: `${APP_NAME} — Нейросеть Suno: создать песню и музыку онлайн на русском`,
  description:
    "Создавайте песни с вокалом, музыкой и текстом на русском языке через Suno V6 без VPN. Оплата в рублях, проверка ударений и музыкальные открытки.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <AuthProvider>
            <PlayerProvider>
              <div className="flex min-h-screen">
                <Sidebar />
                <div className="flex-1 flex flex-col min-w-0">
                  <TopBar />
                  <main className="flex-1 px-4 lg:px-9 pt-2 pb-36 max-w-[1160px] w-full mx-auto">
                    {children}
                  </main>
                </div>
              </div>
              <AudioPlayer />
            </PlayerProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
