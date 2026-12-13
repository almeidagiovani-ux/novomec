import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Plus_Jakarta_Sans } from "next/font/google";
import { auth } from "@/auth";
import { Icon } from "./_components/icons";
import { HeaderAccessLink } from "./_components/header-access-link";
import { PwaConnectivityStatus } from "./_components/pwa-connectivity-status";
import { PwaRegistration } from "./_components/pwa-registration";
import { AppNav } from "./_components/app-nav";
import { readShellIdentity } from "@/server/home-summary";
import { countUnreadNotifications } from "@/server/internal-notifications";
import { getPublicSiteOrigin } from "@/domain/seo-policy";
import "./globals.css";

// Uma família só, pesos 400–800, para interface e títulos (docs/APP_SHELL.md).
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-interface", display: "swap" });

const publicSiteOrigin = getPublicSiteOrigin(process.env.PUBLIC_SITE_URL, process.env.NODE_ENV);

export const metadata: Metadata = {
  metadataBase: publicSiteOrigin ? new URL(publicSiteOrigin) : undefined,
  title: "Freela Limeira | Diárias e vagas em Limeira e região",
  description: "Prévia da Freela Limeira: perfis e vagas locais, conversas por aceite e compromissos bilaterais. Pagamentos e avaliações ainda não estão disponíveis.",
  robots: publicSiteOrigin ? { index: true, follow: true } : { index: false, follow: false },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Freela Limeira",
    title: "Freela Limeira | Diárias e vagas em Limeira e região",
    description: "Perfis e vagas locais, conversas por aceite e compromissos bilaterais. Prévia sem pagamentos ou avaliações.",
  },
  twitter: {
    card: "summary",
    title: "Freela Limeira | Diárias e vagas em Limeira e região",
    description: "Prévia local de perfis, vagas e compromissos bilaterais.",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icons/pwa-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#1e1b4b",
  colorScheme: "light",
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const userId = session?.user?.id;
  const identity = userId ? await readShellIdentity(userId) : null;
  const unread = userId && identity ? await countUnreadNotifications(userId) : 0;
  return <html lang="pt-BR" className={jakarta.variable} data-scroll-behavior="smooth"><body>
    <PwaRegistration />
    <PwaConnectivityStatus />
    <header className="siteHeader">
      <div className="shell top">
        <Link href="/" className="brand" aria-label="Freela Limeira — página inicial">
          <span className="brandMark"><Icon name="work" size={21} /></span>
          <span className="brandText"><span>Freela</span><span className="brandLocal">Limeira</span></span>
        </Link>
        <HeaderAccessLink authenticated={Boolean(session?.user)} unread={unread} />
      </div>
    </header>
    <div className={identity ? "appShell" : undefined}>
      {identity && <AppNav identity={identity} unread={unread} />}
      <main className="shell">{children}</main>
    </div>
  </body></html>;
}
