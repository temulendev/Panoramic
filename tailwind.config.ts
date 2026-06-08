import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        ink: "#111418",
        muted: "#5b6470",
        line: "#e7e9ec",
        wash: "#f7f8fa",
      },
      maxWidth: {
        reading: "44rem",
      },
    },
  },
  plugins: [],
};

export default config;
