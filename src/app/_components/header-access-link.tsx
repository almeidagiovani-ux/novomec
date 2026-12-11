"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function HeaderAccessLink({ authenticated }: { authenticated: boolean }) {
  const pathname = usePathname();
  const onLoginPage = pathname === "/entrar";
  const onHome = pathname === "/";
  const destination = authenticated ? "/conta" : onLoginPage ? "/" : "/entrar";
  const label = authenticated ? "Minha conta" : onLoginPage ? "Voltar ao início" : "Entre agora";

  return <div className="headerActions">
    {onHome && <a href="#como-funciona" className="headerNavLink">Como funciona</a>}
    <Link href={destination} className="loginLink">{label}</Link>
  </div>;
}
