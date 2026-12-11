"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

export function HeaderAccessLink({ authenticated, unread = 0 }: { authenticated: boolean; unread?: number }) {
  const pathname = usePathname();
  const onLoginPage = pathname === "/entrar";
  const onHome = pathname === "/";
  const destination = authenticated ? "/conta" : onLoginPage ? "/" : "/entrar";
  const label = authenticated ? "Minha conta" : onLoginPage ? "Voltar ao início" : "Entre agora";

  return <div className="headerActions">
    {onHome && !authenticated && <a href="#como-funciona" className="headerNavLink">Como funciona</a>}
    {authenticated && <Link
      href="/avisos"
      className="headerIconLink"
      aria-label={unread > 0 ? `Avisos: ${unread} não ${unread === 1 ? "lido" : "lidos"}` : "Avisos"}
      aria-current={pathname === "/avisos" ? "page" : undefined}
    >
      <Icon name="bell" size={22} />
      {unread > 0 && <span className="headerBadge" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
    </Link>}
    <Link href={destination} className="loginLink">{label}</Link>
  </div>;
}
