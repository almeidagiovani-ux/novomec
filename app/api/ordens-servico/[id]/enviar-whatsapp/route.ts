import { NextRequest, NextResponse } from "next/server";

import {
  markServiceOrderSent,
  prepareServiceOrderApproval,
} from "@/features/service-order/service-order.service";
import { hasTenantRole, sessionFromRequest } from "@/lib/auth/request-auth";
import { publicApplicationUrl } from "@/lib/public-url";
import { withTenantContext } from "@/lib/tenant-db";
import {
  getWhatsAppStatus,
  sendWhatsAppMessage,
} from "@/lib/whatsapp-bridge";

function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function vehicleName(brandValue: string | null, modelValue: string | null): string {
  const brand = brandValue?.trim() ?? "";
  const model = modelValue?.trim().replace(new RegExp(`^${brand}/?`, "i"), "") ?? "";
  return [brand, model].filter(Boolean).join(" ");
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await sessionFromRequest(request);
  const id = Number((await params).id);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  if (!session.operationalAccess) return NextResponse.json({ erro: "Pagamento necessário." }, { status: 402 });
  if (!hasTenantRole(session, ["OWNER", "ADMIN", "TECHNICIAN"])) {
    return NextResponse.json({ erro: "Permissão insuficiente." }, { status: 403 });
  }
  if (!Number.isInteger(id) || id < 1) {
    return NextResponse.json({ erro: "OS invalida." }, { status: 400 });
  }

  const bridge = await getWhatsAppStatus(session.activeTenantId);
  if (bridge.state !== "conectado") {
    return NextResponse.json(
      { erro: "Conecte o WhatsApp da oficina antes de enviar." },
      { status: 409 },
    );
  }

  const prepared = await withTenantContext(session.activeTenantId, () =>
    prepareServiceOrderApproval(id, session.userId),
  );
  if (!prepared.order) return NextResponse.json({ erro: "OS nao encontrada." }, { status: 404 });
  if (!prepared.token) {
    return NextResponse.json({ erro: prepared.reason || "OS indisponivel para envio." }, { status: 409 });
  }

  const order = prepared.order;
  const vehicle = vehicleName(order.veiculo.marca, order.veiculo.modelo);
  const link = `${publicApplicationUrl(request)}/orcamento/${prepared.token}`;
  const message = [
    `Olá, ${order.cliente_nome}.`,
    "",
    `A oficina preparou o orçamento ${order.numero} para ${vehicle}, placa ${order.placa}.`,
    `Total: ${money(order.total_centavos)}.`,
    "",
    "Veja os itens e escolha o que deseja aprovar pelo link seguro:",
    link,
    "",
    "Este link é individual e válido por 7 dias.",
  ].join("\n");

  try {
    const sent = await sendWhatsAppMessage(
      session.activeTenantId,
      order.cliente_telefone || "",
      message,
    );
    await withTenantContext(session.activeTenantId, () =>
      markServiceOrderSent(id, session.userId, sent.messageId),
    );
    return NextResponse.json({
      ordem: { ...order, whatsapp_message_id: sent.messageId },
      enviado: true,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const message =
      code === "number_not_on_whatsapp"
        ? "O telefone informado não possui WhatsApp."
        : "Não foi possível enviar pelo WhatsApp. Verifique a conexão e tente novamente.";
    return NextResponse.json({ erro: message }, { status: 502 });
  }
}
