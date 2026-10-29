import type { Metadata } from "next";
import "./globals.css";
import "../components/ui/print.css";

export const metadata: Metadata = {
  title: "라이프플랜 AI",
  description: "재무설계사가 고객 상담에 사용하는 상담 지원 플랫폼입니다.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-bg font-sans text-navy antialiased">{children}</body>
    </html>
  );
}
