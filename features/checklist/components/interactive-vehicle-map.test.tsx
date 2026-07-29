import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ChecklistItem } from "../types";
import { InteractiveVehicleMap } from "./interactive-vehicle-map";

const items: ChecklistItem[] = [
  {
    id: "motor",
    secao: "Motor e fluidos",
    chave: "oleo",
    titulo: "Oleo",
    orientacao: null,
    referencia: "SAE 5W-30",
    status: "ok",
    observacao: null,
    origem: "consulta",
    ordem: 0,
  },
  {
    id: "pneu",
    secao: "Pneus e rodas",
    chave: "pneus",
    titulo: "Pneus",
    orientacao: null,
    referencia: null,
    status: "atencao",
    observacao: "Desgaste",
    origem: "padrao",
    ordem: 1,
  },
];

describe("InteractiveVehicleMap", () => {
  it("represents checklist sections and exposes their live status", () => {
    render(<InteractiveVehicleMap items={items} />);

    expect(
      screen.getByRole("img", { name: "Automóvel interativo com as áreas do checklist" }),
    ).toBeInTheDocument();
    const tires = screen.getAllByRole("link", { name: /Pneus e rodas: 1 de 1 verificados/i });
    expect(tires.length).toBeGreaterThan(0);
    fireEvent.click(tires[0]!);
    expect(screen.getAllByText("Pneus e rodas").length).toBeGreaterThan(0);
    expect(screen.getByText("1/1 · 1 atenção")).toBeInTheDocument();
  });
});
