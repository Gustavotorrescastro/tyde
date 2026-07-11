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
    title: "TYDE — Rede Bairros Autocuidadores do Recife",
    description: "Monitoramento territorial de sensores de lixo, esgoto e nível da água conectado ao Semáforo de Saúde Única nos bairros do Recife.",
    applicationName: "Tyde",
    icons: {
      icon: "/favicon.svg",
      shortcut: "/favicon.svg",
    },
    openGraph: {
      title: "TYDE — Rede Bairros Autocuidadores",
      description: "Sensores hiperlocais e dados públicos unidos para antecipar riscos de arboviroses, leptospirose e doenças diarreicas no Recife.",
      type: "website",
      locale: "pt_BR",
      images: [{ url: `${origin}/og-recife.png`, width: 1536, height: 1024, alt: "TYDE — Rede Bairros Autocuidadores do Recife" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "TYDE — Rede Bairros Autocuidadores",
      description: "Sensores hiperlocais e dados públicos unidos no Semáforo de Saúde Única dos bairros do Recife.",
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
