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
    title: "Tyde — O risco antes do impacto",
    description: "Inteligência climática, sanitária e comunitária para prevenir riscos urbanos e orientar ações no território.",
    applicationName: "Tyde",
    icons: {
      icon: "/favicon.svg",
      shortcut: "/favicon.svg",
    },
    openGraph: {
      title: "Tyde — O risco antes do impacto",
      description: "Sinais do clima e da comunidade transformados em ação.",
      type: "website",
      locale: "pt_BR",
      images: [{ url: `${origin}/og.png`, width: 1536, height: 1024, alt: "Tyde — inteligência urbana preventiva" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Tyde — O risco antes do impacto",
      description: "Sinais do clima e da comunidade transformados em ação.",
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
