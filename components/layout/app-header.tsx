"use client";

import { CarFront, ClipboardCheck, FileText, LockKeyhole, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { LogoutButton } from "@/features/auth/components/logout-button";

export function AppHeader({ username }: { username: string | null }) {
  const pathname = usePathname();
  if (pathname.startsWith("/orcamento/")) return null;

  return (
    <header className="border-b border-border-subtle bg-sidebar/95">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Pagina inicial Novomec"
        >
          <span
            aria-hidden="true"
            className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-primary bg-primary text-primary-foreground shadow-sm"
          >
            <CarFront className="size-7" strokeWidth={1.8} />
            <span className="absolute inset-x-2 bottom-1 h-0.5 bg-primary-foreground/75" />
          </span>
          <div className="min-w-0">
            <p
              className="font-brand text-2xl leading-none text-foreground"
              aria-label="Novomec"
            >
              <span>Novo</span>
              <span className="text-primary">mec</span>
            </p>
            <p className="truncate text-sm text-muted-foreground">
              Consulta de veículo, filtros e óleo por placa
            </p>
          </div>
        </Link>
        {username ? (
          <div className="flex shrink-0 items-center gap-1">
            <nav className="flex items-center rounded-md border border-border-subtle bg-surface-elevated p-1" aria-label="Navegação principal">
              <Link href="/consulta" title="Consulta" className="flex h-8 items-center gap-1.5 rounded-sm px-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
                <Search className="size-4" /><span className="hidden md:inline">Consulta</span>
              </Link>
              <Link href="/checklists" title="Checklists" className="flex h-8 items-center gap-1.5 rounded-sm px-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
                <ClipboardCheck className="size-4" /><span className="hidden md:inline">Checklists</span>
              </Link>
              <Link href="/ordens-servico" title="Ordens de serviço" className="flex h-8 items-center gap-1.5 rounded-sm px-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
                <FileText className="size-4" /><span className="hidden lg:inline">Ordens</span>
              </Link>
            </nav>
            <div className="flex items-center gap-1 rounded-md border border-border-subtle bg-surface-elevated p-1 pl-2 text-xs font-semibold text-muted-foreground">
              <UserRound className="hidden size-4 text-technical sm:block" aria-hidden="true" />
              <span className="hidden max-w-28 truncate lg:inline">{username}</span>
              <LogoutButton />
            </div>
          </div>
        ) : (
          <div className="hidden items-center gap-2 rounded-md border border-border-subtle bg-surface-elevated px-3 py-2 text-xs font-semibold text-muted-foreground sm:flex">
            <LockKeyhole className="size-4 text-technical" aria-hidden="true" />
            Acesso reservado
          </div>
        )}
      </div>
    </header>
  );
}
