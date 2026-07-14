/**
 * Tipos de domínio da consulta veicular.
 * Derivados do contrato real do MVP (API.md → GET /consulta/:placa) e do
 * comportamento observável em public/index.html. Não inventar campos.
 */

export type OrigemFiltros = "catalogo_local" | "base_aprendida";
export type NivelConfianca = "alta" | "media" | "baixa";
export type EstadoCuradoria =
  | "confirmado"
  | "recomendado"
  | "requer_validacao"
  | "conflito"
  | "indisponivel";
export type ConfiancaCuradoria = "alta" | "media" | "baixa";

export interface FonteCuradoria {
  nome: string;
  versao?: string | null;
  revisado_em?: string | null;
  verificado: boolean;
}

export interface DecisaoCuradoria {
  estado: EstadoCuradoria;
  confianca: ConfiancaCuradoria;
  pontuacao?: number | null;
  motivos: string[];
  fontes: FonteCuradoria[];
  conflitos: string[];
}

export interface CuradoriaConsulta {
  motor: "deterministico-v1";
  filtros: DecisaoCuradoria;
  oleo: DecisaoCuradoria;
}

/** Equivalentes de um filtro: marca → lista de códigos. */
export type Equivalentes = Record<string, string[]>;

export interface FiltroItem {
  codigo?: string | null;
  alternativas_catalogo?: string[] | null;
  nome?: string | null;
  tipo?: string | null;
  dimensoes?: string | null;
  equivalentes?: Equivalentes | null;
  equivalentes_status?: "verificados" | "base_local" | null;
  equivalentes_fontes?: Array<{
    fabricante?: string | null;
    titulo: string;
    pagina: number;
  }> | null;
}

export type CategoriaFiltro =
  | "ar_cabine"
  | "ar_motor"
  | "oleo"
  | "combustivel"
  | "combustivel2"
  | "transmissao"
  | "cambio_auto";

export type FiltrosPorCategoria = {
  [K in CategoriaFiltro]?: FiltroItem | null;
};

export interface AplicacaoFiltros {
  fabricante?: string | null;
  aplicacao?: string | null;
  versao?: string | null;
  motor?: string | null;
  ano_inicio?: string | null;
  ano_fim?: string | null;
  combustivel?: string | null;
  origem?: OrigemFiltros | null;
  nivel_confianca?: NivelConfianca | null;
  match_score?: number | null;
  aplicacao_display?: string | null;
  similar?: boolean;
  base_aprendida?: boolean;
  filtros?: FiltrosPorCategoria | null;
}

export interface Oleo {
  viscosity?: string | null;
  capacityL?: number | null;
  certification?: string | null;
  verificado?: boolean;
  viscosidade_verificada?: boolean;
  capacidade_verificada?: boolean;
  fonte?: string | null;
  motorizacao?: string | null;
  aviso_capacidade?: string | null;
  aviso?: string | null;
}

export interface Lubrificantes {
  oleo?: Oleo | null;
}

export type EstadoEvidenciaTecnica =
  | "fonte_oficial_compativel"
  | "fonte_oficial_proxima"
  | "aplicabilidade_pendente";

export interface EvidenciaTecnicaOleo {
  id: string;
  estado: EstadoEvidenciaTecnica;
  confianca: ConfiancaCuradoria;
  viscosidade_referencia?: string | null;
  viscosidades_alternativas: string[];
  capacidade_com_filtro_l?: number | null;
  capacidade_sem_filtro_l?: number | null;
  certificacao?: string | null;
  resumo?: string | null;
  aplicabilidade: string;
  observacao_aplicabilidade?: string | null;
  fonte: {
    id: string;
    fabricante: string;
    titulo: string;
    url: string;
    versao?: string | null;
    pagina_inicio?: number | null;
    pagina_fim?: number | null;
    oficial: boolean;
    consultado_em: string;
    hash_documento?: string | null;
  };
}

export interface EvidenciasTecnicas {
  oleo: EvidenciaTecnicaOleo[];
}

export interface SugestaoIa {
  mensagem_mecanico?: string | null;
}

export interface ProvenienciaFiltros {
  origem?: OrigemFiltros | null;
  nivel_confianca?: NivelConfianca | null;
  match_score?: number | null;
  verificado?: boolean;
}

export interface ProvenienciaOleo {
  verificado?: boolean;
  fonte?: string | null;
}

export interface Proveniencia {
  veiculo?: string | null;
  filtros?: ProvenienciaFiltros | null;
  oleo?: ProvenienciaOleo | null;
  ia?: string | null;
}

export type FonteConsulta = "api" | "cache";

export interface ConsultaVeiculo {
  fonte: FonteConsulta;
  placa: string;
  placa_mercosul?: string | null;
  marca?: string | null;
  modelo?: string | null;
  motor?: string | null;
  ano_modelo?: number | null;
  ano_fabricacao?: number | null;
  cor?: string | null;
  chassi?: string | null;
  combustivel?: string | null;
  modelo_fipe?: string | null;
  codigo_fipe?: string | null;
  valor_fipe?: string | null;
  mes_referencia?: string | null;
  filtro_encontrado?: boolean;
  filtros?: AplicacaoFiltros | null;
  lubrificantes?: Lubrificantes | null;
  evidencias_tecnicas?: EvidenciasTecnicas | null;
  ia?: SugestaoIa | null;
  curadoria: CuradoriaConsulta;
  proveniencia?: Proveniencia | null;
}

/** Resultado tipado de uma consulta (sucesso ou erro recuperável). */
export type ResultadoConsulta =
  | { ok: true; data: ConsultaVeiculo }
  | { ok: false; erro: string; codigo: "invalida" | "nao_encontrada" | "fonte_indisponivel" | "interno" };
