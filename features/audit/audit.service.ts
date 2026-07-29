import { controlDb } from "@/lib/control-db";

const PRIVATE_KEYS = /password|senha|secret|token|code|codigo|document|cpf|cnpj|phone|email/i;

function safeMetadata(metadata: Record<string, unknown> | undefined): string | null {
  if (!metadata) return null;
  const sanitized = Object.fromEntries(
    Object.entries(metadata)
      .filter(([key]) => !PRIVATE_KEYS.test(key))
      .slice(0, 30),
  );
  return JSON.stringify(sanitized).slice(0, 4000);
}

export async function audit(input: {
  tenantId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await controlDb.auditLog.create({
    data: {
      tenantId: input.tenantId ?? null,
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadataJson: safeMetadata(input.metadata),
    },
  });
}
