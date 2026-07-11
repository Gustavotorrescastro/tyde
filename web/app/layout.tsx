import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;

  return {
    metadataBase: new URL(origin),
    title: "Tyde Comando — Inteligência epidemiológica de Pernambuco",
    description: "Painel territorial para autoridades e equipes de saúde e resgate coordenarem prioridades epidemiológicas em Pernambuco.",
    applicationName: "Tyde",
    icons: {
      icon: "/favicon.svg",
      shortcut: "/favicon.svg",
    },
    openGraph: {
      title: "Tyde Comando — Pernambuco em vigilância",
      description: "Território, sinais epidemiológicos e orientação operacional em uma única visão.",
      type: "website",
      locale: "pt_BR",
      images: [{ url: `${origin}/og.png`, width: 1536, height: 1024, alt: "Tyde Comando — inteligência epidemiológica de Pernambuco" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Tyde Comando — Pernambuco em vigilância",
      description: "Território, sinais epidemiológicos e orientação operacional em uma única visão.",
      images: [`${origin}/og.png`],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
