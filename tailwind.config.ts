// ported from samsung-youngcreator-PB (team project), adapted for 라이프플랜 AI
// 토큰 값은 SPEC §9.0 팔레트로 교체했다.
import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        /** 헤드라인, 내비, 금액 강조 */
        navy: {
          DEFAULT: "#142B50",
          50: "#F2F5FA",
          100: "#E3E9F3",
          600: "#1D3A69",
          700: "#142B50",
          900: "#0C1B33",
        },
        /** 액션 버튼, 링크, 활성 상태 — 액션에만 쓴다 */
        blue: {
          DEFAULT: "#2563EB",
          50: "#EFF4FE",
          100: "#DCE7FD",
          500: "#3B74EE",
          600: "#2563EB",
          700: "#1D4FD7",
        },
        /** 페이지 배경 */
        bg: "#F5F7FB",
        /** 카드 */
        surface: {
          DEFAULT: "#FFFFFF",
          2: "#F0F3F9",
        },
        border: {
          DEFAULT: "#E5EAF2",
          strong: "#CFD8E8",
        },
        /** 보조 텍스트 */
        muted: "#6B7A90",
        /** 상태색 — 색만으로 구분하지 않고 항상 텍스트를 함께 쓴다 (SPEC §9.0) */
        caution: "#B45309",
        danger: "#B42318",
        ok: "#17703F",
      },
      fontFamily: {
        sans: [
          "var(--font-sans)",
          "Pretendard",
          "-apple-system",
          "BlinkMacSystemFont",
          "Malgun Gothic",
          "sans-serif",
        ],
      },
      borderRadius: {
        "2xl": "1rem",
      },
      boxShadow: {
        card: "0 1px 2px rgba(20, 43, 80, 0.04), 0 1px 3px rgba(20, 43, 80, 0.03)",
        pop: "0 8px 24px rgba(20, 43, 80, 0.10)",
      },
      maxWidth: {
        shell: "1120px",
      },
    },
  },
  plugins: [],
};

export default config;
