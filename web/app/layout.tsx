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
    title: "Tyde Comando — Vigilância epidemiológica de Pernambuco",
    description: "Dados epidemiológicos reais, mapa municipal interativo e rotas operacionais para equipes de saúde e resgate em Pernambuco.",
    applicationName: "Tyde",
    icons: {
      icon: "/favicon.svg",
      shortcut: "/favicon.svg",
    },
    openGraph: {
      title: "Tyde Comando — Pernambuco em vigilância",
      description: "Dados reais, prioridades municipais e rotas operacionais em uma única visão.",
      type: "website",
      locale: "pt_BR",
      images: [{ url: `${origin}/og.png`, width: 1536, height: 1024, alt: "Tyde Comando — inteligência epidemiológica de Pernambuco" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Tyde Comando — Pernambuco em vigilância",
      description: "Dados reais, prioridades municipais e rotas operacionais em uma única visão.",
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
