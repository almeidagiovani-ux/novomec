import "server-only";

import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { parseConsultationSnapshot } from "@/features/vehicle-search/services/consultation-snapshot";
import { buildChecklistItems } from "./checklist-builder";
import type {
  ChecklistItemStatus,
  ChecklistSummary,
  ChecklistVehicle,
  VehicleChecklist,
} from "./types";

type ChecklistWithItems = Awaited<ReturnType<typeof findChecklistRecord>>;

function findChecklistRecord(id: string, usuario: string) {
  return db.checklists.findFirst({
    where: { id, usuario },
    include: { itens: { orderBy: [{ ordem: "asc" }] } },
  });
}

function parseVehicle(value: string): ChecklistVehicle {
  return JSON.parse(value) as ChecklistVehicle;
}

function serializeChecklist(record: NonNullable<ChecklistWithItems>): VehicleChecklist {
  return {
    id: record.id,
    placa: record.placa,
    usuario: record.usuario,
    status: record.status as VehicleChecklist["status"],
    veiculo: parseVehicle(record.veiculo_json),
    odometro: record.odometro,
    observacoes: record.observacoes,
    criado_em: record.criado_em,
    atualizado_em: record.atualizado_em,
    concluido_em: record.concluido_em,
    itens: record.itens.map((item) => ({
      id: item.id,
      secao: item.secao,
      chave: item.chave,
      titulo: item.titulo,
      orientacao: item.orientacao,
      referencia: item.referencia,
      status: item.status as ChecklistItemStatus,
      observacao: item.observacao,
      origem: item.origem as "consulta" | "padrao",
      ordem: item.ordem,
    })),
  };
}

export async function createVehicleChecklist(
  placa: string,
  usuario: string,
): Promise<VehicleChecklist | null> {
  const cached = await db.veiculos_cache.findUnique({ where: { placa } });
  const consultation = parseConsultationSnapshot(cached?.resultado_json);
  if (!consultation) return null;

  const id = randomUUID();
  const now = new Date().toISOString();
  const vehicle: ChecklistVehicle = {
    placa: consultation.placa,
    marca: consultation.marca ?? null,
    modelo: consultation.modelo ?? null,
    motor: consultation.motor ?? null,
    ano_modelo: consultation.ano_modelo ?? null,
    cor: consultation.cor ?? null,
  };
  const seeds = buildChecklistItems(consultation);

  await db.checklists.create({
    data: {
      id,
      placa,
      usuario,
      veiculo_json: JSON.stringify(vehicle),
      consulta_json: JSON.stringify(consultation),
      criado_em: now,
      atualizado_em: now,
      itens: {
        create: seeds.map((item, ordem) => ({
          id: randomUUID(),
          ...item,
          ordem,
          atualizado_em: now,
        })),
      },
    },
  });

  return getVehicleChecklist(id, usuario);
}

export async function getVehicleChecklist(
  id: string,
  usuario: string,
): Promise<VehicleChecklist | null> {
  const record = await findChecklistRecord(id, usuario);
  return record ? serializeChecklist(record) : null;
}

export async function listVehicleChecklists(
  usuario: string,
  limit = 30,
): Promise<ChecklistSummary[]> {
  const records = await db.checklists.findMany({
    where: { usuario },
    include: { itens: { select: { status: true } } },
    orderBy: { atualizado_em: "desc" },
    take: limit,
  });

  return records.map((record) => {
    const completed = record.itens.filter((item) => item.status !== "pendente").length;
    const attention = record.itens.filter((item) => item.status === "atencao").length;
    return {
      id: record.id,
      placa: record.placa,
      usuario: record.usuario,
      status: record.status as ChecklistSummary["status"],
      veiculo: parseVehicle(record.veiculo_json),
      odometro: record.odometro,
      observacoes: record.observacoes,
      criado_em: record.criado_em,
      atualizado_em: record.atualizado_em,
      concluido_em: record.concluido_em,
      total_itens: record.itens.length,
      itens_concluidos: completed,
      itens_atencao: attention,
    };
  });
}

type ChecklistUpdate = {
  item?: {
    id: string;
    status?: ChecklistItemStatus;
    observacao?: string | null;
  };
  odometro?: number | null;
  observacoes?: string | null;
  action?: "concluir" | "reabrir";
};

export async function updateVehicleChecklist(
  id: string,
  usuario: string,
  update: ChecklistUpdate,
): Promise<{ checklist: VehicleChecklist | null; pending?: number }> {
  const current = await db.checklists.findFirst({ where: { id, usuario } });
  if (!current) return { checklist: null };
  const now = new Date().toISOString();

  if (update.item) {
    const item = await db.checklist_itens.findFirst({
      where: { id: update.item.id, checklist_id: id },
    });
    if (!item) return { checklist: null };
    await db.checklist_itens.update({
      where: { id: item.id },
      data: {
        ...(update.item.status !== undefined ? { status: update.item.status } : {}),
        ...(update.item.observacao !== undefined
          ? { observacao: update.item.observacao }
          : {}),
        atualizado_em: now,
      },
    });
  }

  if (update.action === "concluir") {
    const pending = await db.checklist_itens.count({
      where: { checklist_id: id, status: "pendente" },
    });
    if (pending > 0) return { checklist: await getVehicleChecklist(id, usuario), pending };
  }

  await db.checklists.update({
    where: { id },
    data: {
      ...(update.odometro !== undefined ? { odometro: update.odometro } : {}),
      ...(update.observacoes !== undefined ? { observacoes: update.observacoes } : {}),
      ...(update.action === "concluir"
        ? { status: "concluido", concluido_em: now }
        : update.action === "reabrir"
          ? { status: "em_andamento", concluido_em: null }
          : {}),
      atualizado_em: now,
    },
  });

  return { checklist: await getVehicleChecklist(id, usuario) };
}
