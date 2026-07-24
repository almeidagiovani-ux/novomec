import { NextRequest, NextResponse } from "next/server";
import {
  createVehicleChecklist,
  listVehicleChecklists,
} from "@/features/checklist/checklist.service";
import { placaSchema } from "@/features/vehicle-search/schemas/search-vehicle.schema";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

function sessionFrom(request: NextRequest) {
  return verifySessionToken(request.cookies.get(SESSION_COOKIE_NAME)?.value);
}

export async function GET(request: NextRequest) {
  const session = sessionFrom(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  return NextResponse.json(await listVehicleChecklists(session.username), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  const session = sessionFrom(request);
  if (!session) return NextResponse.json({ erro: "Autenticacao necessaria." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { placa?: unknown } | null;
  const parsed = placaSchema.safeParse(body?.placa);
  if (!parsed.success) return NextResponse.json({ erro: "Placa invalida." }, { status: 400 });

  const checklist = await createVehicleChecklist(parsed.data, session.username);
  if (!checklist) {
    return NextResponse.json(
      { erro: "Consulte a placa antes de iniciar o checklist." },
      { status: 409 },
    );
  }
  return NextResponse.json(checklist, { status: 201 });
}
