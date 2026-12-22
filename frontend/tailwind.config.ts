import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "#090a0f",
        surface: "#12141e",
        surfaceHover: "#191c2b",
        borderSubtle: "rgba(255,255,255,0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
