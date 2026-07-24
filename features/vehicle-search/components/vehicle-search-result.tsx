import {
  AlertTriangle,
  BookOpen,
  CarFront,
  CheckCircle2,
  Droplets,
  Gauge,
  ShieldCheck,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FILTER_CATEGORIES,
  filterBrandPriority,
  formatBrand,
  sortFilterBrands,
} from "../constants";
import type {
  ConsultaVeiculo,
  DecisaoCuradoria,
  EvidenciaTecnicaOleo,
  FiltroItem,
} from "../types/vehicle";
import { StartChecklistButton } from "@/features/checklist/components/start-checklist-button";
import { WorkflowStepper } from "@/components/workflow/workflow-stepper";

function valueOrDash(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "-" : String(value);
}

function formatCapacity(value: number | null | undefined): string {
  if (typeof value !== "number") return "-";
  return `${new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(value)} L`;
}

function InfoItem({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="rounded-md border border-border-subtle bg-muted px-3 py-3 text-center">
      <div className="text-xs font-semibold uppercase text-muted-foreground">{label}</div>
      <div className="mt-1 break-words font-semibold text-foreground">{valueOrDash(value)}</div>
    </div>
  );
}

function MatchScoreBar({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, Math.round(score)));
  const color =
    value <= 20
      ? "bg-zinc-400"
      : value <= 40
        ? "bg-red-600"
        : value <= 60
          ? "bg-orange-500"
          : value <= 80
            ? "bg-yellow-400"
            : "bg-green-600";

  return (
    <div className="w-36 shrink-0" aria-label={`Correspondencia ${value}%`}>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-normal text-muted-foreground">
        <span>Correspondencia</span>
        <strong className="text-foreground">{value}%</strong>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function ProvenanceBadge({ data }: { data: ConsultaVeiculo }) {
  const source = data.proveniencia?.filtros ?? data.filtros;
  if (!source) return null;
  const label = source.origem === "base_aprendida" ? "Base aprendida" : "Catalogo local";
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge variant={source.origem === "base_aprendida" ? "technical" : "success"}>
        {label}
      </Badge>
      <Badge variant="neutral">Confianca {source.nivel_confianca ?? "alta"}</Badge>
      {source.match_score != null ? (
        <MatchScoreBar score={source.match_score} />
      ) : null}
    </span>
  );
}

function CurationBadge({ decision }: { decision: DecisaoCuradoria }) {
  const labels = {
    confirmado: "Confirmado",
    recomendado: "Recomendado",
    requer_validacao: "Requer validacao",
    conflito: "Conflito",
    indisponivel: "Indisponivel",
  } as const;
  const variant =
    decision.estado === "confirmado"
      ? "success"
      : decision.estado === "conflito"
        ? "critical"
        : decision.estado === "recomendado"
          ? "recommended"
          : "technical";

  return <Badge variant={variant}>{labels[decision.estado]}</Badge>;
}

function CurationWarning({ title, decision }: { title: string; decision: DecisaoCuradoria }) {
  if (decision.estado !== "conflito" && decision.estado !== "requer_validacao") return null;
  const details = Array.from(new Set([...decision.motivos, ...decision.conflitos])).slice(0, 2);

  return (
    <Alert variant={decision.estado === "conflito" ? "destructive" : "default"}>
      <AlertTriangle className="size-4" aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {details.map((detail) => (
          <p key={detail}>{detail}</p>
        ))}
      </AlertDescription>
    </Alert>
  );
}

function FilterCard({ title, filter }: { title: string; filter: FiltroItem | null | undefined }) {
  if (!filter?.codigo) return null;
  const brands = sortFilterBrands(Object.entries(filter.equivalentes ?? {}));

  return (
    <div className="rounded-md border border-border-subtle bg-surface-elevated p-4">
      <h4 className="text-xs font-semibold uppercase text-muted-foreground">{title}</h4>
      <div className="mt-1 font-mono text-xl font-bold text-primary">{filter.codigo}</div>
      {filter.alternativas_catalogo?.length ? (
        <div className="mt-2 text-xs text-muted-foreground">
          Alternativa no catalogo: {filter.alternativas_catalogo.join(", ")}
        </div>
      ) : null}
      {brands.length > 0 ? (
        <div className="mt-3 border-t border-dashed border-border pt-3">
          <span className="text-xs text-muted-foreground">
            {filter.equivalentes_status === "verificados"
              ? "Correspondentes verificados:"
              : "Correspondentes da base local:"}
          </span>
          <div className="mt-2 flex flex-wrap gap-2">
            {brands.flatMap(([brand, codes]) =>
              codes.slice(0, 3).map((code) => (
                <Badge
                  key={`${brand}-${code}`}
                  variant={filterBrandPriority(brand) < 3 ? "technical" : "neutral"}
                >
                  {formatBrand(brand)} {code}
                </Badge>
              )),
            )}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {filter.equivalentes_status === "verificados"
              ? "Correspondencias confirmadas em catalogos tecnicos."
              : "Correspondencias da base consolidada Novomec."}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function TechnicalOilEvidence({ evidence }: { evidence: EvidenciaTecnicaOleo }) {
  const stateLabel =
    evidence.estado === "fonte_oficial_compativel"
      ? "Aplicacao compativel"
      : evidence.estado === "fonte_oficial_proxima"
        ? "Referencia de ano proximo"
        : "Aplicacao a confirmar";
  const guidance =
    evidence.estado === "fonte_oficial_compativel"
      ? "Especificacao compativel com a identificacao do veiculo."
      : "Use como referencia e confirme a aplicacao no manual do ano do veiculo.";

  return (
    <div className="rounded-md border border-technical/40 bg-technical-soft p-4">
      <div className="flex flex-wrap items-center gap-2">
        <BookOpen className="size-5 text-technical" aria-hidden="true" />
        <h3 className="font-semibold text-foreground">Referencia tecnica</h3>
        <Badge variant="technical">{stateLabel}</Badge>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <InfoItem label="Referencia no documento" value={evidence.viscosidade_referencia} />
        <InfoItem
          label="Capacidade com filtro"
          value={formatCapacity(evidence.capacidade_com_filtro_l)}
        />
        <InfoItem
          label="Capacidade sem filtro"
          value={formatCapacity(evidence.capacidade_sem_filtro_l)}
        />
      </div>

      <div className="mt-3 space-y-1 text-sm text-muted-foreground">
        {evidence.certificacao ? <p>Classificacao: {evidence.certificacao}</p> : null}
        {evidence.viscosidades_alternativas.length > 0 ? (
          <p>Alternativas: {evidence.viscosidades_alternativas.join(", ")}</p>
        ) : null}
        <p className="font-medium text-foreground">{guidance}</p>
      </div>

    </div>
  );
}

function OilSummaryCard({ data }: { data: ConsultaVeiculo }) {
  const oil = data.lubrificantes?.oleo;
  const oilFilter = data.filtros?.filtros?.oleo;
  const decision = data.curadoria.oleo;
  const evidence = data.evidencias_tecnicas?.oleo ?? [];

  if (!oil) {
    return (
      <Card className="border-primary/30">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            <Droplets className="size-5 text-primary" aria-hidden="true" />
            Oleo do motor
            {evidence.length === 0 ? <CurationBadge decision={decision} /> : null}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {evidence.length === 0 ? (
            <CurationWarning title="Especificacao de oleo indisponivel" decision={decision} />
          ) : null}
          {evidence.map((item) => (
            <TechnicalOilEvidence key={item.id} evidence={item} />
          ))}
          <div className="rounded-md border border-primary/30 bg-technical-soft p-4 text-sm text-muted-foreground">
            {oilFilter?.codigo ? (
              <>
                Filtro de oleo:{" "}
                <strong className="font-mono text-foreground">{oilFilter.codigo}</strong>
              </>
            ) : (
              <>Filtro de oleo nao identificado.</>
            )}
            {evidence.length === 0 ? (
              <div className="mt-1 text-sm">Confira a especificacao no manual antes da troca.</div>
            ) : null}
          </div>
        </CardContent>
      </Card>
    );
  }

  const verified = Boolean(oil.verificado);

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <Droplets className="size-5 text-primary" aria-hidden="true" />
          Oleo do motor
          <CurationBadge decision={decision} />
          <Badge variant={verified ? "success" : "technical"}>
            {verified ? "Fonte verificada" : "Conferir manual"}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border border-primary/25 bg-primary-soft p-4">
          <div className="grid gap-4 md:grid-cols-[1.15fr_0.85fr_1fr]">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                Viscosidade
                {oil.viscosidade_verificada ? (
                  <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                ) : null}
              </div>
              <div className="mt-2 whitespace-nowrap font-mono text-4xl font-bold leading-none text-primary">
                {oil.viscosity || "Nao informado"}
              </div>
            </div>
            <div className="rounded-md border border-technical/40 bg-technical-soft p-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <Gauge className="size-4 text-technical" aria-hidden="true" />
                Capacidade
                {oil.capacidade_verificada ? (
                  <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                ) : null}
              </div>
              <div className="mt-2 whitespace-nowrap font-mono text-2xl font-bold text-foreground">
                {oil.capacityL == null ? "Nao informado" : formatCapacity(oil.capacityL)}
              </div>
            </div>
            <div className="rounded-md border border-border-subtle bg-surface-elevated p-3">
              <div className="text-sm font-semibold text-muted-foreground">Especificacao</div>
              <div className="mt-2 text-base font-semibold text-foreground">
                {oil.certification || "Nao informado"}
              </div>
            </div>
          </div>
          {oil.aviso || oil.aviso_capacidade ? (
            <div className="mt-3 rounded-md border border-technical/35 bg-technical-soft px-3 py-2 text-xs font-medium text-foreground">
              {oil.aviso || oil.aviso_capacidade}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function VehicleSearchResult({ data }: { data: ConsultaVeiculo }) {
  const filters = data.filtros?.filtros ?? {};
  const visibleFilters = FILTER_CATEGORIES.filter(({ key }) => filters[key]?.codigo);

  return (
    <div className="flex flex-col gap-4">
      <WorkflowStepper current="consulta" />
      <OilSummaryCard data={data} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CarFront className="size-5 text-technical" aria-hidden="true" />
            Veiculo identificado
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <InfoItem label="Placa" value={data.placa} />
            {data.placa_mercosul && data.placa_mercosul !== data.placa ? (
              <InfoItem label="Placa Mercosul" value={data.placa_mercosul} />
            ) : null}
            <InfoItem label="Marca" value={data.marca} />
            <InfoItem label="Modelo" value={data.modelo} />
            <InfoItem label="Motor" value={data.motor} />
            <InfoItem label="Ano Modelo" value={data.ano_modelo} />
            <InfoItem label="Ano Fabricacao" value={data.ano_fabricacao} />
            <InfoItem label="Cor" value={data.cor} />
            {data.combustivel ? <InfoItem label="Combustivel" value={data.combustivel} /> : null}
            {data.chassi ? <InfoItem label="Chassi" value={data.chassi} /> : null}
            {data.modelo_fipe ? <InfoItem label="Versao FIPE" value={data.modelo_fipe} /> : null}
            {data.codigo_fipe ? <InfoItem label="Codigo FIPE" value={data.codigo_fipe} /> : null}
            {data.valor_fipe ? <InfoItem label="Valor FIPE" value={data.valor_fipe} /> : null}
            {data.mes_referencia ? (
              <InfoItem label="Referencia FIPE" value={data.mes_referencia} />
            ) : null}
          </div>
        </CardContent>
      </Card>

      {data.filtros?.aplicacao_display ? (
        <Card>
          <CardHeader>
            <CardTitle>Aplicacao</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-6 text-muted-foreground">
            {data.filtros.aplicacao_display}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Filtros
            <ProvenanceBadge data={data} />
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <CurationWarning
            title={
              visibleFilters.length > 0
                ? "Aplicacao parcialmente validada"
                : "Aplicacao de filtros bloqueada"
            }
            decision={data.curadoria.filtros}
          />
          {visibleFilters.length > 0 ? (
            visibleFilters.map(({ key, label }) => (
              <FilterCard key={key} title={label} filter={filters[key]} />
            ))
          ) : (
            <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
              Nenhum filtro encontrado para este veiculo.
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 text-success" aria-hidden="true" />
        Curadoria deterministica - nenhuma IA define filtro, viscosidade ou capacidade.
      </div>
      <StartChecklistButton placa={data.placa} />
    </div>
  );
}
