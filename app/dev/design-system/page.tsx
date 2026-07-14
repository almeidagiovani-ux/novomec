import { AlertCircle, CheckCircle2, Droplets, Loader2, Search } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const swatches = [
  ["Canvas", "bg-background", "#1F1D1B"],
  ["Surface 1", "bg-card", "#2B2825"],
  ["Surface 2", "bg-surface-elevated", "#34302C"],
  ["Surface 3", "bg-surface-selected", "#403A35"],
  ["Mustard", "bg-primary", "#D2A63C"],
  ["Technical", "bg-technical", "#7391A1"],
  ["Burgundy", "bg-critical", "#8E3B32"],
  ["Success", "bg-success", "#6F8F68"],
  ["Info", "bg-info", "#7391A1"],
];

export default function DesignSystemPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <Badge variant="technical">Interno</Badge>
        <h1 className="mt-3 text-3xl font-bold">Design system Novomec</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Referencia local para validar a identidade dark industrial quente em componentes reais.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Paleta</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {swatches.map(([name, className, hex]) => (
              <div key={name} className="rounded-md border border-border-subtle bg-surface-elevated p-3">
                <div className={`h-12 rounded-md border border-border ${className}`} />
                <div className="mt-2 flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold">{name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{hex}</span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tipografia e entrada</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold">Consulta por placa</h2>
            <p className="mt-2 text-base text-muted-foreground">
              Texto principal legivel, direto e orientado ao uso em oficina.
            </p>
            <div className="mt-4 font-mono text-4xl font-bold text-primary">5W-30</div>
          </div>
          <div className="flex flex-col gap-3">
            <Input value="ABC1D23" readOnly className="font-mono text-xl font-bold tracking-[0.18em]" />
            <Button>
              <Search className="size-4" aria-hidden="true" />
              Consultar
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Botoes e badges</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <Button>Primario</Button>
            <Button variant="secondary">Secundario</Button>
            <Button variant="technical">Tecnico</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Critico</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>Recomendado</Badge>
            <Badge variant="technical">Tecnico</Badge>
            <Badge variant="recommended">Selecionado</Badge>
            <Badge variant="critical">Critico</Badge>
            <Badge variant="success">Verificado</Badge>
            <Badge variant="neutral">Metadado</Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Resultado principal</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-primary/25 bg-primary-soft p-4">
            <div className="grid gap-4 md:grid-cols-[1.15fr_0.85fr_1fr]">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <Droplets className="size-4 text-primary" aria-hidden="true" />
                  Viscosidade
                  <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                </div>
                <div className="mt-2 whitespace-nowrap font-mono text-4xl font-bold leading-none text-primary">
                  5W-30
                </div>
              </div>
              <div className="rounded-md border border-technical/40 bg-technical-soft p-3">
                <div className="text-sm font-semibold text-muted-foreground">Capacidade</div>
                <div className="mt-2 font-mono text-2xl font-bold">4,2 L</div>
              </div>
              <div className="rounded-md border border-border-subtle bg-surface-elevated p-3">
                <div className="text-sm font-semibold text-muted-foreground">Especificacao</div>
                <div className="mt-2 font-semibold">API SN</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Alert>
          <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
          <AlertTitle>Sucesso</AlertTitle>
          <AlertDescription>Dados verificados carregados do banco local.</AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Consulta nao concluida</AlertTitle>
          <AlertDescription>Confira a placa e tente novamente.</AlertDescription>
        </Alert>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Estados</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          <div className="rounded-md border border-border-subtle bg-surface-elevated p-4 text-sm">
            <Loader2 className="mb-3 size-5 animate-spin text-primary" aria-hidden="true" />
            Consultando placa...
          </div>
          <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
            Nenhum filtro encontrado para este veiculo.
          </div>
          <div className="rounded-md border border-success/60 bg-success-soft p-4 text-sm">
            Resultado validado por fonte do fabricante.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
