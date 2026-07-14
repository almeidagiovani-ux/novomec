import { CarFront, Gauge } from "lucide-react";

export function AppHeader() {
  return (
    <header className="border-b border-border-subtle bg-sidebar/95">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-primary bg-primary text-primary-foreground shadow-sm"
          >
            <CarFront className="size-7" strokeWidth={1.8} />
            <span className="absolute inset-x-2 bottom-1 h-0.5 bg-primary-foreground/75" />
          </span>
          <div className="min-w-0">
            <h1
              className="font-brand text-2xl leading-none text-foreground"
              aria-label="Novomec"
            >
              <span>Novo</span><span className="text-primary">mec</span>
            </h1>
            <p className="truncate text-sm text-muted-foreground">
              Consulta de veiculo, filtros e oleo por placa
            </p>
          </div>
        </div>
        <div className="hidden items-center gap-2 rounded-md border border-border-subtle bg-surface-elevated px-3 py-2 text-xs font-semibold text-muted-foreground sm:flex">
          <Gauge className="size-4 text-technical" aria-hidden="true" />
          Oficina local
        </div>
      </div>
    </header>
  );
}
