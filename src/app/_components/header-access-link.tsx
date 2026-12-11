"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function HeaderAccessLink({ authenticated }: { authenticated: boolean }) {
  const pathname = usePathname();
  const onLoginPage = pathname === "/entrar";
  const destination = authenticated ? "/conta" : onLoginPage ? "/" : "/entrar";
  const label = authenticated ? "Minha conta" : onLoginPage ? "Voltar ao início" : "Entre agora";

  return <Link href={destination} className="loginLink">{label}</Link>;
}
