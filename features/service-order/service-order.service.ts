import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { controlDb } from "@/lib/control-db";
import {
  tenantIdFromContext,
  withTenantContext,
} from "@/lib/tenant-db";
import type { ChecklistVehicle } from "@/features/checklist/types";
import type {
  PublicServiceOrder,
  ServiceOrder,
  ServiceOrderItem,
  ServiceOrderStatus,
  ServiceOrderSummary,
} from "./types";
import { MAX_CURRENCY_CENTS } from "./currency";
import {
  customerEmailSchema,
  isValidBrazilianDocument,
  isValidSaoPauloPhone,
} from "@/features/customer/validation";
import { upsertTenantCustomer } from "@/features/customer/customer.service";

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
    decisao_cliente:
      item.decisao_cliente === "aprovado" || item.decisao_cliente === "recusado"
        ? (item.decisao_cliente as ServiceOrderItem["decisao_cliente"])
        : null,
    decidido_em: item.decidido_em,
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
    cliente_id: record.cliente_id,
    usuario: record.usuario,
    placa: record.placa,
    status: record.status as ServiceOrderStatus,
    veiculo: JSON.parse(record.veiculo_json) as ChecklistVehicle,
    cliente_nome: record.cliente_nome,
    cliente_email: record.cliente_email,
    cliente_telefone: record.cliente_telefone,
    cliente_documento: record.cliente_documento,
    odometro: record.odometro,
    relato_cliente: record.relato_cliente,
    observacoes_internas: record.observacoes_internas,
    desconto_centavos: record.desconto_centavos,
    subtotal_centavos: subtotal,
    total_centavos: Math.max(0, subtotal - record.desconto_centavos),
    total_aprovado_centavos: Math.max(
      0,
      itens
        .filter((item) => item.decisao_cliente === "aprovado")
        .reduce(
          (total, item) => total + Math.round(item.quantidade * item.valor_centavos),
          0,
        ) -
        (itens.every((item) => item.decisao_cliente === "aprovado")
          ? record.desconto_centavos
          : 0),
    ),
    criado_em: record.criado_em,
    atualizado_em: record.atualizado_em,
    aprovado_em: record.aprovado_em,
    recusado_em: record.recusado_em,
    decisao_cliente_em: record.decisao_cliente_em,
    iniciado_em: record.iniciado_em,
    concluido_em: record.concluido_em,
    orcamento_expira_em: record.orcamento_expira_em,
    orcamento_enviado_em: record.orcamento_enviado_em,
    whatsapp_message_id: record.whatsapp_message_id,
    aprovacao_snapshot_hash: record.aprovacao_snapshot_hash,
    itens,
  };
}

async function linkOrderCustomer(order: ServiceOrder): Promise<void> {
  if (
    !order.cliente_nome ||
    !order.cliente_email ||
    !order.cliente_telefone ||
    !order.cliente_documento ||
    !customerEmailSchema.safeParse(order.cliente_email).success ||
    !isValidSaoPauloPhone(order.cliente_telefone) ||
    !isValidBrazilianDocument(order.cliente_documento)
  ) {
    return;
  }
  const customer = await upsertTenantCustomer({
    nome: order.cliente_nome,
    email: order.cliente_email,
    telefone: order.cliente_telefone,
    documento: order.cliente_documento,
    orderDate: order.atualizado_em,
  });
  if (order.cliente_id !== customer.id) {
    await db.ordens_servico.update({
      where: { id: order.id },
      data: { cliente_id: customer.id },
    });
  }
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
    cliente_email: string | null;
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
  const clearsCustomer = Boolean(
    update.fields &&
      update.fields.cliente_nome === null &&
      update.fields.cliente_email === null &&
      update.fields.cliente_telefone === null &&
      update.fields.cliente_documento === null,
  );
  const hasContentUpdate = Boolean(
    update.fields || update.add_item || update.item || update.remove_item,
  );
  const approvalItems =
    update.action === "solicitar_aprovacao"
      ? await db.ordem_servico_itens.findMany({
          where: { ordem_servico_id: id },
          select: { quantidade: true, valor_centavos: true },
        })
      : [];
  if (hasContentUpdate && current.status !== "rascunho") {
    return {
      order: await getServiceOrder(id, usuario),
      reason: "O orçamento está bloqueado durante aprovação ou execução. Reabra como rascunho para editar.",
    };
  }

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
      !current.cliente_email ||
      !current.cliente_telefone ||
      !current.cliente_documento ||
      !customerEmailSchema.safeParse(current.cliente_email).success ||
      !isValidSaoPauloPhone(current.cliente_telefone) ||
      !isValidBrazilianDocument(current.cliente_documento) ||
      approvalItems.length === 0 ||
      approvalItems.some(
        (item) =>
          item.quantidade <= 0 ||
          item.valor_centavos <= 0 ||
          item.valor_centavos > MAX_CURRENCY_CENTS,
      ))
  ) {
    return {
      order: await getServiceOrder(id, usuario),
      reason:
        "Informe os dados válidos do cliente e um valor unitário maior que zero para todos os itens.",
    };
  }

  await db.ordens_servico.update({
    where: { id },
    data: {
      ...update.fields,
      ...(clearsCustomer ? { cliente_id: null } : {}),
      ...(update.action
        ? {
            status: NEXT_STATUS[update.action],
            aprovado_em: update.action === "aprovar" ? now : current.aprovado_em,
            recusado_em: update.action === "reabrir" ? null : current.recusado_em,
            decisao_cliente_em:
              update.action === "reabrir" ? null : current.decisao_cliente_em,
            iniciado_em: update.action === "iniciar" ? now : current.iniciado_em,
            concluido_em: update.action === "concluir" ? now : update.action === "reabrir" ? null : current.concluido_em,
            orcamento_token_hash:
              update.action === "reabrir" ? null : current.orcamento_token_hash,
            orcamento_expira_em:
              update.action === "reabrir" ? null : current.orcamento_expira_em,
          }
        : {}),
      atualizado_em: now,
    },
  });
  if (update.action === "reabrir") {
    await db.ordem_servico_itens.updateMany({
      where: { ordem_servico_id: id },
      data: { decisao_cliente: null, decidido_em: null },
    });
    await controlDb.publicResourceToken.updateMany({
      where: {
        tenantId: tenantIdFromContext(),
        resourceType: "SERVICE_ORDER",
        resourceId: String(id),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }
  const updatedOrder = await getServiceOrder(id, usuario);
  if (updatedOrder) await linkOrderCustomer(updatedOrder);
  return { order: await getServiceOrder(id, usuario) };
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function approvalSnapshot(order: ServiceOrder): string {
  return JSON.stringify({
    numero: order.numero,
    placa: order.placa,
    veiculo: order.veiculo,
    cliente: {
      nome: order.cliente_nome,
      email: order.cliente_email,
      telefone: order.cliente_telefone,
      documento: order.cliente_documento,
    },
    odometro: order.odometro,
    relato_cliente: order.relato_cliente,
    itens: order.itens.map((item) => ({
      tipo: item.tipo,
      descricao: item.descricao,
      quantidade: item.quantidade,
      valor_centavos: item.valor_centavos,
    })),
    desconto_centavos: order.desconto_centavos,
    total_centavos: order.total_centavos,
  });
}

export async function prepareServiceOrderApproval(
  id: number,
  usuario: string,
): Promise<{ order: ServiceOrder | null; token?: string; reason?: string }> {
  const order = await getServiceOrder(id, usuario);
  if (!order) return { order: null };
  if (
    !order.cliente_nome ||
    !order.cliente_email ||
    !order.cliente_telefone ||
    !order.cliente_documento ||
    !customerEmailSchema.safeParse(order.cliente_email).success ||
    !isValidSaoPauloPhone(order.cliente_telefone) ||
    !isValidBrazilianDocument(order.cliente_documento) ||
    order.itens.length === 0 ||
    order.itens.some(
      (item) =>
        item.quantidade <= 0 ||
        item.valor_centavos <= 0 ||
        item.valor_centavos > MAX_CURRENCY_CENTS,
    )
  ) {
    return {
      order,
      reason:
        "Preencha os dados válidos do cliente e um valor unitário maior que zero para todos os itens.",
    };
  }
  if (order.status !== "rascunho" && order.status !== "aguardando_aprovacao") {
    return { order, reason: "Esta OS não está disponível para uma nova solicitação de aprovação." };
  }
  await linkOrderCustomer(order);

  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const snapshotHash = createHash("sha256").update(approvalSnapshot(order)).digest("hex");
  await db.ordens_servico.update({
    where: { id },
    data: {
      status: "aguardando_aprovacao",
      orcamento_token_hash: tokenHash(token),
      orcamento_expira_em: expires,
      aprovacao_snapshot_hash: snapshotHash,
      aprovado_em: null,
      recusado_em: null,
      decisao_cliente_em: null,
      atualizado_em: now.toISOString(),
    },
  });
  await db.ordem_servico_itens.updateMany({
    where: { ordem_servico_id: id },
    data: { decisao_cliente: null, decidido_em: null },
  });
  await controlDb.$transaction([
    controlDb.publicResourceToken.updateMany({
      where: {
        tenantId: tenantIdFromContext(),
        resourceType: "SERVICE_ORDER",
        resourceId: String(id),
        revokedAt: null,
      },
      data: { revokedAt: now },
    }),
    controlDb.publicResourceToken.create({
      data: {
        tenantId: tenantIdFromContext(),
        resourceType: "SERVICE_ORDER",
        resourceId: String(id),
        tokenHash: tokenHash(token),
        expiresAt: new Date(expires),
      },
    }),
  ]);
  return { order: await getServiceOrder(id, usuario), token };
}

export async function markServiceOrderSent(
  id: number,
  usuario: string,
  messageId: string,
): Promise<void> {
  await db.ordens_servico.updateMany({
    where: { id, usuario },
    data: {
      whatsapp_message_id: messageId,
      orcamento_enviado_em: new Date().toISOString(),
      atualizado_em: new Date().toISOString(),
    },
  });
}

async function getPublicServiceOrderInTenant(token: string): Promise<PublicServiceOrder | null> {
  const record = await db.ordens_servico.findUnique({
    where: { orcamento_token_hash: tokenHash(token) },
    include: { itens: { orderBy: { ordem: "asc" } } },
  });
  if (!record || !record.orcamento_expira_em) return null;
  if (
    record.status === "aguardando_aprovacao" &&
    new Date(record.orcamento_expira_em) < new Date()
  ) return null;
  const order = serializeOrder(record);
  return {
    numero: order.numero,
    placa: order.placa,
    status: order.status,
    veiculo: order.veiculo,
    cliente_nome: order.cliente_nome,
    odometro: order.odometro,
    relato_cliente: order.relato_cliente,
    subtotal_centavos: order.subtotal_centavos,
    desconto_centavos: order.desconto_centavos,
    total_centavos: order.total_centavos,
    total_aprovado_centavos: order.total_aprovado_centavos,
    criado_em: order.criado_em,
    orcamento_expira_em: order.orcamento_expira_em,
    aprovado_em: order.aprovado_em,
    recusado_em: order.recusado_em,
    decisao_cliente_em: order.decisao_cliente_em,
    itens: order.itens,
  };
}

export async function getPublicServiceOrder(token: string): Promise<PublicServiceOrder | null> {
  const mapping = await controlDb.publicResourceToken.findUnique({
    where: { tokenHash: tokenHash(token) },
  });
  if (!mapping || mapping.revokedAt || mapping.expiresAt <= new Date()) return null;
  return withTenantContext(mapping.tenantId, () => getPublicServiceOrderInTenant(token));
}

async function decidePublicServiceOrderInTenant(
  token: string,
  decisions: Array<{ itemId: string; decision: "aprovado" | "recusado" }>,
  audit: { ip: string | null; userAgent: string | null },
): Promise<PublicServiceOrder | null> {
  const hash = tokenHash(token);
  const current = await db.ordens_servico.findUnique({
    where: { orcamento_token_hash: hash },
    include: { itens: { orderBy: { ordem: "asc" } } },
  });
  if (
    !current ||
    !current.orcamento_expira_em ||
    new Date(current.orcamento_expira_em) < new Date() ||
    current.status !== "aguardando_aprovacao"
  ) {
    return null;
  }
  if (
    current.aprovacao_snapshot_hash &&
    createHash("sha256").update(approvalSnapshot(serializeOrder(current))).digest("hex") !==
      current.aprovacao_snapshot_hash
  ) {
    return null;
  }
  if (
    decisions.length !== current.itens.length ||
    new Set(decisions.map((decision) => decision.itemId)).size !== current.itens.length ||
    decisions.some(
      (decision) => !current.itens.some((item) => item.id === decision.itemId),
    )
  ) {
    return null;
  }
  const now = new Date().toISOString();
  const approvedCount = decisions.filter(
    (decision) => decision.decision === "aprovado",
  ).length;
  const status: ServiceOrderStatus =
    approvedCount === decisions.length
      ? "aprovada"
      : approvedCount > 0
        ? "aprovada_parcialmente"
        : "recusada";
  await db.$transaction([
    ...decisions.map((decision) =>
      db.ordem_servico_itens.update({
        where: { id: decision.itemId },
        data: { decisao_cliente: decision.decision, decidido_em: now },
      }),
    ),
    db.ordens_servico.update({
      where: { id: current.id },
      data: {
        status,
        aprovado_em: approvedCount > 0 ? now : null,
        recusado_em: approvedCount === 0 ? now : null,
        decisao_cliente_em: now,
        aprovacao_ip: audit.ip,
        aprovacao_user_agent: audit.userAgent,
        atualizado_em: now,
      },
    }),
  ]);
  return getPublicServiceOrderInTenant(token);
}

export async function decidePublicServiceOrder(
  token: string,
  decisions: Array<{ itemId: string; decision: "aprovado" | "recusado" }>,
  auditData: { ip: string | null; userAgent: string | null },
): Promise<PublicServiceOrder | null> {
  const mapping = await controlDb.publicResourceToken.findUnique({
    where: { tokenHash: tokenHash(token) },
  });
  if (!mapping || mapping.revokedAt || mapping.expiresAt <= new Date()) return null;
  return withTenantContext(mapping.tenantId, () =>
    decidePublicServiceOrderInTenant(token, decisions, auditData),
  );
}
