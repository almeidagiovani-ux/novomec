import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { PublicApproval } from "@/features/service-order/components/public-approval";
import { getPublicServiceOrder } from "@/features/service-order/service-order.service";
import type { PublicServiceOrder } from "@/features/service-order/types";

export const metadata: Metadata = {
  title: "Orçamento | Novomec",
  robots: { index: false, follow: false },
};

function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function vehicleName(order: PublicServiceOrder): string {
  const brand = order.veiculo.marca?.trim() ?? "";
  const model =
    order.veiculo.modelo?.trim().replace(new RegExp(`^${brand}/?`, "i"), "") ?? "";
  return [brand, model].filter(Boolean).join(" ");
}

export default async function PublicEstimatePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const token = (await params).token;
  const order = await getPublicServiceOrder(token);
  if (!order) notFound();
  const vehicle = vehicleName(order);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <section className="overflow-hidden rounded-md border border-workflow-service/45 bg-card">
        <div className="border-b border-workflow-service/30 bg-workflow-service-soft px-5 py-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase text-workflow-service">Orçamento digital</p>
              <Badge variant={order.status === "aprovada" ? "success" : "critical"}>
                {order.status === "aprovada" ? "Aprovado" : "Aguardando aprovação"}
              </Badge>
            </div>
            <h1 className="mt-3 whitespace-nowrap font-mono text-xl font-bold sm:text-2xl">
              {order.numero}
            </h1>
            <p className="mt-2 font-semibold">{vehicle}</p>
            <p className="font-mono text-sm text-muted-foreground">
              {order.placa} · {order.veiculo.motor || "Motor não informado"}
            </p>
          </div>
        </div>

        <div className="grid gap-3 border-b border-border-subtle px-5 py-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">Cliente</p>
            <p className="mt-1 font-semibold">{order.cliente_nome}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">Quilometragem</p>
            <p className="mt-1 font-semibold">
              {order.odometro ? `${order.odometro.toLocaleString("pt-BR")} km` : "Não informada"}
            </p>
          </div>
          {order.relato_cliente ? (
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Solicitação</p>
              <p className="mt-1 text-sm leading-6">{order.relato_cliente}</p>
            </div>
          ) : null}
        </div>

        <div>
          <div className="border-b border-border-subtle px-5 py-3">
            <h2 className="font-semibold">Serviços e peças</h2>
          </div>
          {order.itens.map((item) => (
            <div
              key={item.id}
              className="grid grid-cols-[1fr_auto] gap-3 border-b border-border-subtle px-5 py-4"
            >
              <div>
                <Badge variant="neutral">{item.tipo === "peca" ? "Peça" : "Serviço"}</Badge>
                <p className="mt-2 font-semibold leading-5">{item.descricao}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.quantidade.toLocaleString("pt-BR")} × {money(item.valor_centavos)}
                </p>
              </div>
              <strong className="self-end">
                {money(Math.round(item.quantidade * item.valor_centavos))}
              </strong>
            </div>
          ))}
        </div>

        <div className="space-y-2 bg-surface-elevated px-5 py-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <strong>{money(order.subtotal_centavos)}</strong>
          </div>
          {order.desconto_centavos > 0 ? (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Desconto</span>
              <strong>- {money(order.desconto_centavos)}</strong>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-border pt-3 text-xl">
            <span className="font-semibold">Total</span>
            <strong className="text-workflow-service">{money(order.total_centavos)}</strong>
          </div>
        </div>
      </section>

      <div className="mt-4">
        <PublicApproval token={token} initialOrder={order} />
      </div>
    </main>
  );
}
