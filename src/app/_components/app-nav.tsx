"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeNavHref, navItemsFor, showsAppNav, type AccountMode, type NavBadgeKey } from "@/domain/app-nav";
import { badgeText, initialsOf } from "@/domain/app-shell";
import { Icon } from "./icons";

export type ShellIdentity = {
  mode: AccountMode;
  displayName: string | null;
  place: string;
  badges: Partial<Record<NavBadgeKey, number>>;
};

/** Barra inferior no celular e trilho lateral a partir de 768px (docs/APP_SHELL.md). */
export function AppNav({ identity, unread }: { identity: ShellIdentity; unread: number }) {
  const pathname = usePathname();
  if (!showsAppNav(pathname)) return null;
  const { mode, badges } = identity;
  const items = navItemsFor(mode);
  const active = activeNavHref(items, pathname);
  const label = mode === "trabalhar" ? "Navegação de quem trabalha" : "Navegação de quem contrata";
  const unreadText = badgeText(unread);

  return <>
    <aside className="sideRail" aria-label="Área logada">
      <Link href="/conta" className="brand railBrand" aria-label="Freela Limeira — início da conta">
        <span className="brandMark"><Icon name="work" size={21} /></span>
        <span className="brandText"><span>Freela</span><span className="brandLocal">Limeira</span></span>
      </Link>
      <nav className="railMode" aria-label="Modo da conta">
        {(["trabalhar", "contratar"] as const).map((option) => <Link
          key={option}
          href={option === mode ? "/conta" : `/conta/perfil?modo=${option}`}
          aria-current={option === mode ? "true" : undefined}
          title={option === mode ? undefined : "Trocar de modo no perfil"}
        >
          <Icon name={option === "trabalhar" ? "worker" : "store"} size={16} />
          {option === "trabalhar" ? "Trabalhar" : "Contratar"}
        </Link>)}
      </nav>
      <nav aria-label={label}>
        <ul className="railList">
          {items.map((item) => {
            const count = item.badge ? badgeText(badges[item.badge]) : null;
            return <li key={item.href}>
              <Link href={item.href} aria-current={active === item.href ? "page" : undefined}>
                <Icon name={item.icon} size={22} />
                <span className="railLabel">{item.label}</span>
                {count && <span className="railCount" aria-label={`${count} pendente${count === "1" ? "" : "s"}`}>{count}</span>}
              </Link>
            </li>;
          })}
          <li>
            <Link href="/avisos" aria-current={pathname === "/avisos" ? "page" : undefined}>
              <Icon name="bell" size={22} />
              <span className="railLabel">Avisos</span>
              {unreadText && <span className="railCount" aria-label={`${unreadText} não lido${unreadText === "1" ? "" : "s"}`}>{unreadText}</span>}
            </Link>
          </li>
        </ul>
      </nav>
      <Link href="/conta/perfil" className="railProfile">
        <span className="railAvatar" aria-hidden="true">{initialsOf(identity.displayName)}</span>
        <span className="railProfileText">
          <strong>{identity.displayName ?? "Seu perfil"}</strong>
          <span>{mode === "trabalhar" ? "Trabalhar" : "Contratar"}{identity.place ? ` · ${identity.place}` : ""}</span>
        </span>
        <Icon name="chevron" size={18} />
      </Link>
    </aside>

    <nav className="bottomNav" aria-label={label}>
      <ul>
        {items.map((item) => {
          const count = item.badge ? badgeText(badges[item.badge]) : null;
          return <li key={item.href}>
            <Link href={item.href} aria-current={active === item.href ? "page" : undefined}>
              <span className="bottomIcon"><Icon name={item.icon} size={22} />{count && <span className="bottomBadge" aria-hidden="true">{count}</span>}</span>
              <span>{item.label}</span>
              {count && <span className="srOnly">, {count} pendente{count === "1" ? "" : "s"}</span>}
            </Link>
          </li>;
        })}
      </ul>
    </nav>
  </>;
}
