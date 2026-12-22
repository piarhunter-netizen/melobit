export const PROFILE_BANNERS: Record<string, { label: string; gradient: string }> = {
  sunset: {
    label: "Закат",
    gradient: "linear-gradient(125deg, #1f1210 0%, #7c2d12 45%, #ff662e 100%)",
  },
  midnight: {
    label: "Полночь",
    gradient: "linear-gradient(125deg, #0f172a 0%, #1e293b 50%, #475569 100%)",
  },
  ocean: {
    label: "Океан",
    gradient: "linear-gradient(125deg, #082f49 0%, #0369a1 52%, #06b6d4 100%)",
  },
  violet: {
    label: "Неон",
    gradient: "linear-gradient(125deg, #1e1b4b 0%, #6d28d9 50%, #db2777 100%)",
  },
  emerald: {
    label: "Изумруд",
    gradient: "linear-gradient(125deg, #022c22 0%, #047857 52%, #10b981 100%)",
  },
};

export function getBannerGradient(style?: string | null): string {
  return (style && PROFILE_BANNERS[style]?.gradient) || PROFILE_BANNERS.sunset.gradient;
}

export function getInitials(name?: string | null): string {
  if (!name) return "M";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.trim().slice(0, 2).toUpperCase();
}
