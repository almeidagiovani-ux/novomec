import { NextRequest, NextResponse } from "next/server";

import { logDiagnostic } from "@/lib/observability";
import { consultaVeiculoResponseSchema } from "@/features/vehicle-search/schemas/consulta-response.schema";
import { consultarVeiculoPorPlaca } from "@/features/vehicle-search/services/vehicle-search.service";
import { sessionFromRequest } from "@/lib/auth/request-auth";
import { withTenantContext } from "@/lib/tenant-db";

const ERROR_CODES = {
  invalida: "INVALID_PLATE",
  nao_encontrada: "VEHICLE_NOT_FOUND",
  fonte_indisponivel: "SOURCE_UNAVAILABLE",
  interno: "INTERNAL_ERROR",
} as const;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ placa: string }> },
) {
  const requestId = crypto.randomUUID();
  const startedAt = performance.now();

  try {
    const session = await sessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        {
          erro: "Autenticacao necessaria.",
          error: {
            code: "UNAUTHORIZED",
            message: "Autenticacao necessaria.",
            fieldErrors: {},
          },
          requestId,
        },
        {
          status: 401,
          headers: { "x-request-id": requestId, "Cache-Control": "no-store" },
        },
      );
    }
    if (!session.operationalAccess) {
      return NextResponse.json(
        { erro: "Pagamento necessário.", error: { code: "PAYMENT_REQUIRED", message: "Pagamento necessário.", fieldErrors: {} }, requestId },
        { status: 402, headers: { "x-request-id": requestId, "Cache-Control": "no-store" } },
      );
    }

    const { placa } = await params;
    const result = await withTenantContext(session.activeTenantId, () =>
      consultarVeiculoPorPlaca(placa, session.userId),
    );

    if (!result.ok) {
      const status =
        result.codigo === "invalida"
          ? 400
          : result.codigo === "nao_encontrada"
            ? 404
            : result.codigo === "fonte_indisponivel"
              ? 502
              : 500;
      logDiagnostic(status >= 500 ? "warn" : "info", {
        category: "api",
        operation: "vehicle_lookup",
        requestId,
        result:
          result.codigo === "nao_encontrada"
            ? "not_found"
            : result.codigo === "invalida"
              ? "rejected"
              : "unavailable",
        durationMs: performance.now() - startedAt,
        errorCode: ERROR_CODES[result.codigo],
      });
      return NextResponse.json(
        {
          erro: result.erro,
          error: {
            code: ERROR_CODES[result.codigo],
            message: result.erro,
            fieldErrors: {},
          },
          requestId,
        },
        {
          status,
          headers: { "x-request-id": requestId, "Cache-Control": "no-store" },
        },
      );
    }

    const response = consultaVeiculoResponseSchema.safeParse(result.data);
    if (!response.success) throw new Error("invalid_response_contract");

    logDiagnostic("info", {
      category: "api",
      operation: "vehicle_lookup",
      requestId,
      result: "success",
      durationMs: performance.now() - startedAt,
    });
    return NextResponse.json(response.data, {
      headers: { "x-request-id": requestId, "Cache-Control": "no-store" },
    });
  } catch {
    const message = "Nao foi possivel concluir a consulta. Tente novamente.";
    logDiagnostic("error", {
      category: "api",
      operation: "vehicle_lookup",
      requestId,
      result: "error",
      durationMs: performance.now() - startedAt,
      errorCode: "INTERNAL_ERROR",
    });
    return NextResponse.json(
      {
        erro: message,
        error: { code: "INTERNAL_ERROR", message, fieldErrors: {} },
        requestId,
      },
      {
        status: 500,
        headers: { "x-request-id": requestId, "Cache-Control": "no-store" },
      },
    );
  }
}
