// Navegação autenticada por modo (RENOVACAO_REV2 §6). Uma conta usa um único modo.
// A renderização só filtra atalhos: a autorização continua em cada consulta e ação.

export type AccountMode = "trabalhar" | "contratar";
export type NavIcon = "home" | "search" | "heart" | "calendar" | "list" | "chat";
export type NavItem = { href: string; label: string; icon: NavIcon };

const workerItems: readonly NavItem[] = [
  { href: "/conta", label: "Início", icon: "home" },
  { href: "/vagas", label: "Vagas", icon: "search" },
  { href: "/vagas/interesses", label: "Interesses", icon: "heart" },
  { href: "/compromissos", label: "Compromissos", icon: "calendar" },
];

const hirerItems: readonly NavItem[] = [
  { href: "/conta", label: "Início", icon: "home" },
  { href: "/vagas/minhas", label: "Minhas vagas", icon: "list" },
  { href: "/conversas", label: "Conversas", icon: "chat" },
  { href: "/compromissos", label: "Compromissos", icon: "calendar" },
];

export function accountModeOf(flags: { worker: boolean; hirer: boolean }): AccountMode | null {
  if (flags.worker === flags.hirer) return null;
  return flags.worker ? "trabalhar" : "contratar";
}

export function navItemsFor(mode: AccountMode): readonly NavItem[] {
  return mode === "trabalhar" ? workerItems : hirerItems;
}

/** A navegação do app não aparece na landing nem na entrada. */
export function showsAppNav(pathname: string) {
  return pathname !== "/" && pathname !== "/entrar" && !pathname.startsWith("/dev");
}

/** Item ativo: o de prefixo mais longo que casa com a rota atual. */
export function activeNavHref(items: readonly NavItem[], pathname: string): string | null {
  const matches = items.filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  if (!matches.length) return null;
  return matches.reduce((best, item) => (item.href.length > best.href.length ? item : best)).href;
}
