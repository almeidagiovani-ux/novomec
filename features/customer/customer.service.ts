import "server-only";

import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import type { TenantCustomer } from "./types";

type CustomerInput = {
  nome: string;
  email: string;
  telefone: string;
  documento: string;
  orderDate: string;
};

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function serializeCustomer(record: {
  id: string;
  nome: string;
  email: string;
  telefone: string;
  documento: string;
  criado_em: string;
  atualizado_em: string;
  ultima_ordem_em: string;
}): TenantCustomer {
  return {
    id: record.id,
    nome: record.nome,
    email: record.email,
    telefone: record.telefone,
    documento: record.documento,
    criado_em: record.criado_em,
    atualizado_em: record.atualizado_em,
    ultima_ordem_em: record.ultima_ordem_em,
  };
}

export async function upsertTenantCustomer(
  input: CustomerInput,
): Promise<TenantCustomer> {
  const now = new Date().toISOString();
  const document = digits(input.documento);
  const customer = await db.clientes.upsert({
    where: { documento_normalizado: document },
    create: {
      id: randomUUID(),
      nome: input.nome.trim(),
      email: input.email.trim().toLowerCase(),
      telefone: input.telefone,
      telefone_normalizado: digits(input.telefone),
      documento: input.documento,
      documento_normalizado: document,
      criado_em: now,
      atualizado_em: now,
      ultima_ordem_em: input.orderDate,
    },
    update: {
      nome: input.nome.trim(),
      email: input.email.trim().toLowerCase(),
      telefone: input.telefone,
      telefone_normalizado: digits(input.telefone),
      documento: input.documento,
      atualizado_em: now,
      ultima_ordem_em: input.orderDate,
    },
  });
  return serializeCustomer(customer);
}

export async function listTenantCustomers(
  query = "",
  limit = 100,
): Promise<TenantCustomer[]> {
  const term = query.trim();
  const normalized = digits(term);
  const customers = await db.clientes.findMany({
    where: term
      ? {
          OR: [
            { nome: { contains: term } },
            { email: { contains: term.toLowerCase() } },
            ...(normalized
              ? [
                  { documento_normalizado: { contains: normalized } },
                  { telefone_normalizado: { contains: normalized } },
                ]
              : []),
          ],
        }
      : undefined,
    orderBy: [{ ultima_ordem_em: "desc" }, { nome: "asc" }],
    take: Math.min(Math.max(limit, 1), 200),
  });
  return customers.map(serializeCustomer);
}
