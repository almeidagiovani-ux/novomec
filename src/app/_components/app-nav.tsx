"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeNavHref, navItemsFor, showsAppNav, type AccountMode } from "@/domain/app-nav";
import { Icon } from "./icons";

export function AppNav({ mode }: { mode: AccountMode }) {
  const pathname = usePathname();
  if (!showsAppNav(pathname)) return null;
  const items = navItemsFor(mode);
  const active = activeNavHref(items, pathname);
  return <nav className="appNav" aria-label={mode === "trabalhar" ? "Navegação de quem trabalha" : "Navegação de quem contrata"}>
    <ul>
      {items.map((item) => <li key={item.href}>
        <Link href={item.href} aria-current={active === item.href ? "page" : undefined}>
          <Icon name={item.icon} size={22} />
          <span>{item.label}</span>
        </Link>
      </li>)}
    </ul>
  </nav>;
}
