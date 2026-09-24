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
    title: "TYDE — Prioridade Territorial do Recife",
    description: "Workspace de inteligência territorial para priorizar os 94 bairros do Recife com indicadores rastreáveis e limitações explícitas.",
    applicationName: "Tyde",
    icons: {
      icon: "/favicon.png",
      shortcut: "/favicon.png",
    },
    openGraph: {
      title: "TYDE — Prioridade Territorial do Recife",
      description: "Prioridade operacional, qualidade dos dados e leitura territorial dos 94 bairros do Recife.",
      type: "website",
      locale: "pt_BR",
      images: [{ url: `${origin}/og-recife.png`, width: 1536, height: 1024, alt: "TYDE — Indicadores dos Bairros do Recife" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "TYDE — Prioridade Territorial do Recife",
      description: "Saneamento, chuva, maré e histórico epidemiológico com metodologia rastreável.",
      images: [`${origin}/og-recife.png`],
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
