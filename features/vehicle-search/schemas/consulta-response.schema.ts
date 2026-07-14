import { z } from "zod";

const fonteCuradoriaSchema = z.object({
  nome: z.string().min(1),
  versao: z.string().nullable().optional(),
  revisado_em: z.string().nullable().optional(),
  verificado: z.boolean(),
});

const decisaoCuradoriaSchema = z.object({
  estado: z.enum([
    "confirmado",
    "recomendado",
    "requer_validacao",
    "conflito",
    "indisponivel",
  ]),
  confianca: z.enum(["alta", "media", "baixa"]),
  pontuacao: z.number().min(0).max(100).nullable().optional(),
  motivos: z.array(z.string()),
  fontes: z.array(fonteCuradoriaSchema),
  conflitos: z.array(z.string()),
});

const evidenciaTecnicaOleoSchema = z.object({
  id: z.string().min(1),
  estado: z.enum([
    "fonte_oficial_compativel",
    "fonte_oficial_proxima",
    "aplicabilidade_pendente",
  ]),
  confianca: z.enum(["alta", "media", "baixa"]),
  viscosidade_referencia: z.string().nullable().optional(),
  viscosidades_alternativas: z.array(z.string()),
  capacidade_com_filtro_l: z.number().positive().nullable().optional(),
  capacidade_sem_filtro_l: z.number().positive().nullable().optional(),
  certificacao: z.string().nullable().optional(),
  resumo: z.string().nullable().optional(),
  aplicabilidade: z.string().min(1),
  observacao_aplicabilidade: z.string().nullable().optional(),
  fonte: z.object({
    id: z.string().min(1),
    fabricante: z.string().min(1),
    titulo: z.string().min(1),
    url: z.string().url(),
    versao: z.string().nullable().optional(),
    pagina_inicio: z.number().int().positive().nullable().optional(),
    pagina_fim: z.number().int().positive().nullable().optional(),
    oficial: z.boolean(),
    consultado_em: z.string().min(1),
    hash_documento: z.string().regex(/^[a-f0-9]{64}$/).nullable().optional(),
  }),
});

export const consultaVeiculoResponseSchema = z
  .object({
    fonte: z.enum(["api", "cache"]),
    placa: z.string().regex(/^[A-Z]{3}(?:\d{4}|\d[A-Z]\d{2})$/),
    marca: z.string().nullable().optional(),
    modelo: z.string().nullable().optional(),
    ano_modelo: z.number().int().nullable().optional(),
    ano_fabricacao: z.number().int().nullable().optional(),
    filtro_encontrado: z.boolean().optional(),
    evidencias_tecnicas: z
      .object({ oleo: z.array(evidenciaTecnicaOleoSchema) })
      .nullable()
      .optional(),
    curadoria: z.object({
      motor: z.literal("deterministico-v1"),
      filtros: decisaoCuradoriaSchema,
      oleo: decisaoCuradoriaSchema,
    }),
  })
  .passthrough();

export const consultaErrorResponseSchema = z.object({
  erro: z.string(),
  error: z.object({
    code: z.enum([
      "INVALID_PLATE",
      "VEHICLE_NOT_FOUND",
      "SOURCE_UNAVAILABLE",
      "INTERNAL_ERROR",
    ]),
    message: z.string(),
    fieldErrors: z.record(z.string(), z.array(z.string())),
  }),
  requestId: z.string().uuid(),
});
