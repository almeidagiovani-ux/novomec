import "server-only";

import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import type { ChecklistVehicle } from "@/features/checklist/types";
import type {
  ServiceOrder,
  ServiceOrderItem,
  ServiceOrderStatus,
  ServiceOrderSummary,
} from "./types";

type OrderWithItems = Awaited<ReturnType<typeof findOrder>>;

function findOrder(id: number, usuario: string) {
  return db.ordens_servico.findFirst({
    where: { id, usuario },
    include: { itens: { orderBy: { ordem: "asc" } } },
  });
}

function orderNumber(id: number, createdAt: string): string {
  const date = new Date(createdAt);
  return `OS-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}-${String(id).padStart(4, "0")}`;
}

function serializeOrder(record: NonNullable<OrderWithItems>): ServiceOrder {
  const itens = record.itens.map((item) => ({
    id: item.id,
    tipo: item.tipo as ServiceOrderItem["tipo"],
    descricao: item.descricao,
    quantidade: item.quantidade,
    valor_centavos: item.valor_centavos,
    origem_checklist: item.origem_checklist,
    ordem: item.ordem,
  }));
  const subtotal = itens.reduce(
    (total, item) => total + Math.round(item.quantidade * item.valor_centavos),
    0,
  );
  return {
    id: record.id,
    numero: orderNumber(record.id, record.criado_em),
    checklist_id: record.checklist_id,
    usuario: record.usuario,
    placa: record.placa,
    status: record.status as ServiceOrderStatus,
    veiculo: JSON.parse(record.veiculo_json) as ChecklistVehicle,
    cliente_nome: record.cliente_nome,
    cliente_telefone: record.cliente_telefone,
    cliente_documento: record.cliente_documento,
    odometro: record.odometro,
    relato_cliente: record.relato_cliente,
    observacoes_internas: record.observacoes_internas,
    desconto_centavos: record.desconto_centavos,
    subtotal_centavos: subtotal,
    total_centavos: Math.max(0, subtotal - record.desconto_centavos),
    criado_em: record.criado_em,
    atualizado_em: record.atualizado_em,
    aprovado_em: record.aprovado_em,
    iniciado_em: record.iniciado_em,
    concluido_em: record.concluido_em,
    itens,
  };
}

export async function createServiceOrder(
  checklistId: string,
  usuario: string,
): Promise<{ order: ServiceOrder | null; reason?: "checklist_incompleto" }> {
  const checklist = await db.checklists.findFirst({
    where: { id: checklistId, usuario },
    include: { itens: { orderBy: { ordem: "asc" } }, ordem_servico: true },
  });
  if (!checklist) return { order: null };
  if (checklist.ordem_servico) {
    return { order: await getServiceOrder(checklist.ordem_servico.id, usuario) };
  }
  if (checklist.status !== "concluido") {
    return { order: null, reason: "checklist_incompleto" };
  }

  const now = new Date().toISOString();
  const attention = checklist.itens.filter((item) => item.status === "atencao");
  const created = await db.ordens_servico.create({
    data: {
      checklist_id: checklist.id,
      usuario,
      placa: checklist.placa,
      veiculo_json: checklist.veiculo_json,
      odometro: checklist.odometro,
      relato_cliente: checklist.observacoes,
      criado_em: now,
      atualizado_em: now,
      itens: {
        create: attention.map((item, ordem) => ({
          id: randomUUID(),
          tipo: "servico",
          descricao: item.observacao
            ? `${item.titulo}: ${item.observacao}`
            : `Verificar/corrigir: ${item.titulo}`,
          origem_checklist: item.id,
          ordem,
          criado_em: now,
          atualizado_em: now,
        })),
      },
    },
  });
  return { order: await getServiceOrder(created.id, usuario) };
}

export async function getServiceOrder(id: number, usuario: string): Promise<ServiceOrder | null> {
  const record = await findOrder(id, usuario);
  return record ? serializeOrder(record) : null;
}

export async function listServiceOrders(
  usuario: string,
  limit = 30,
): Promise<ServiceOrderSummary[]> {
  const records = await db.ordens_servico.findMany({
    where: { usuario },
    include: { itens: { orderBy: { ordem: "asc" } } },
    orderBy: { atualizado_em: "desc" },
    take: limit,
  });
  return records.map((record) => {
    const order = serializeOrder(record);
    const { itens, ...summary } = order;
    return { ...summary, quantidade_itens: itens.length };
  });
}

type OrderUpdate = {
  fields?: Partial<{
    cliente_nome: string | null;
    cliente_telefone: string | null;
    cliente_documento: string | null;
    odometro: number | null;
    relato_cliente: string | null;
    observacoes_internas: string | null;
    desconto_centavos: number;
  }>;
  add_item?: {
    tipo: ServiceOrderItem["tipo"];
    descricao: string;
    quantidade: number;
    valor_centavos: number;
  };
  item?: {
    id: string;
    tipo?: ServiceOrderItem["tipo"];
    descricao?: string;
    quantidade?: number;
    valor_centavos?: number;
  };
  remove_item?: string;
  action?: "solicitar_aprovacao" | "aprovar" | "iniciar" | "concluir" | "reabrir";
};

const NEXT_STATUS: Record<NonNullable<OrderUpdate["action"]>, ServiceOrderStatus> = {
  solicitar_aprovacao: "aguardando_aprovacao",
  aprovar: "aprovada",
  iniciar: "em_execucao",
  concluir: "concluida",
  reabrir: "rascunho",
};

export async function updateServiceOrder(
  id: number,
  usuario: string,
  update: OrderUpdate,
): Promise<{ order: ServiceOrder | null; reason?: string }> {
  const current = await db.ordens_servico.findFirst({ where: { id, usuario } });
  if (!current) return { order: null };
  const now = new Date().toISOString();

  if (update.add_item) {
    const count = await db.ordem_servico_itens.count({ where: { ordem_servico_id: id } });
    await db.ordem_servico_itens.create({
      data: {
        id: randomUUID(),
        ordem_servico_id: id,
        ...update.add_item,
        ordem: count,
        criado_em: now,
        atualizado_em: now,
      },
    });
  }
  if (update.item) {
    const item = await db.ordem_servico_itens.findFirst({
      where: { id: update.item.id, ordem_servico_id: id },
    });
    if (!item) return { order: null };
    const { id: itemId, ...data } = update.item;
    await db.ordem_servico_itens.update({
      where: { id: itemId },
      data: { ...data, atualizado_em: now },
    });
  }
  if (update.remove_item) {
    await db.ordem_servico_itens.deleteMany({
      where: { id: update.remove_item, ordem_servico_id: id },
    });
  }

  if (
    update.action === "solicitar_aprovacao" &&
    (!current.cliente_nome ||
      (await db.ordem_servico_itens.count({ where: { ordem_servico_id: id } })) === 0)
  ) {
    return {
      order: await getServiceOrder(id, usuario),
      reason: "Informe o cliente e adicione ao menos um item antes de solicitar aprovação.",
    };
  }

  await db.ordens_servico.update({
    where: { id },
    data: {
      ...update.fields,
      ...(update.action
        ? {
            status: NEXT_STATUS[update.action],
            aprovado_em: update.action === "aprovar" ? now : current.aprovado_em,
            iniciado_em: update.action === "iniciar" ? now : current.iniciado_em,
            concluido_em: update.action === "concluir" ? now : update.action === "reabrir" ? null : current.concluido_em,
          }
        : {}),
      atualizado_em: now,
    },
  });
  return { order: await getServiceOrder(id, usuario) };
}
