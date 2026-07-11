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
    title: "Tyde Comando — Mapa dos 94 bairros do Recife",
    description: "Mapa territorial do Recife com limites oficiais dos 94 bairros, seis RPAs, busca, navegação e rotas operacionais.",
    applicationName: "Tyde",
    icons: {
      icon: "/favicon.svg",
      shortcut: "/favicon.svg",
    },
    openGraph: {
      title: "Tyde Comando — Recife em detalhe",
      description: "Os 94 bairros e as seis RPAs do Recife em uma experiência territorial interativa.",
      type: "website",
      locale: "pt_BR",
      images: [{ url: `${origin}/og-recife.png`, width: 1536, height: 1024, alt: "Tyde Comando — mapa territorial dos 94 bairros do Recife" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Tyde Comando — Recife em detalhe",
      description: "Os 94 bairros e as seis RPAs do Recife em uma experiência territorial interativa.",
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
