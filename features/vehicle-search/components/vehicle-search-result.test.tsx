import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { ConsultaVeiculo, DecisaoCuradoria } from "../types/vehicle";
import { VehicleSearchResult } from "./vehicle-search-result";

afterEach(cleanup);

const unavailable: DecisaoCuradoria = {
  estado: "indisponivel",
  confianca: "baixa",
  pontuacao: null,
  motivos: ["nenhuma fonte compativel"],
  fontes: [],
  conflitos: [],
};

function resultWithOilDecision(decision: DecisaoCuradoria): ConsultaVeiculo {
  return {
    fonte: "cache",
    placa: "ABC1D23",
    marca: "MARCA QA",
    modelo: "MODELO QA",
    ano_modelo: 2024,
    filtro_encontrado: false,
    filtros: null,
    lubrificantes: null,
    ia: null,
    curadoria: {
      motor: "deterministico-v1",
      filtros: unavailable,
      oleo: decision,
    },
  };
}

describe("VehicleSearchResult", () => {
  it("shows and explains an oil conflict without displaying a recommendation", () => {
    render(
      <VehicleSearchResult
        data={resultWithOilDecision({
          ...unavailable,
          estado: "conflito",
          conflitos: ["Fonte A x Fonte B: capacidade divergente"],
        })}
      />,
    );

    expect(screen.getByText("Especificacao de oleo indisponivel")).toBeInTheDocument();
    expect(screen.getByText(/capacidade divergente/)).toBeInTheDocument();
    expect(screen.queryByText("5W-30")).not.toBeInTheDocument();
  });

  it("states that AI has no authority over technical recommendations", () => {
    render(<VehicleSearchResult data={resultWithOilDecision(unavailable)} />);
    expect(screen.getByText(/nenhuma IA define filtro/i)).toBeInTheDocument();
  });

  it("shows nearby official evidence without presenting it as a recommendation", () => {
    const data = resultWithOilDecision({
      ...unavailable,
      estado: "requer_validacao",
      confianca: "media",
      pontuacao: 70,
    });
    data.motor = "2.0 8V e 16V";
    data.evidencias_tecnicas = {
      oleo: [
        {
          id: "zafira-2008",
          estado: "fonte_oficial_proxima",
          confianca: "media",
          viscosidade_referencia: "SAE 5W-30",
          viscosidades_alternativas: ["SAE 15W-40"],
          capacidade_com_filtro_l: 4.5,
          capacidade_sem_filtro_l: 4.25,
          certificacao: "API-SJ ou superior",
          aplicabilidade: "Manual oficial de ano proximo; requer confirmacao.",
          fonte: {
            id: "manual-zafira",
            fabricante: "GENERAL MOTORS DO BRASIL",
            titulo: "Manual do Proprietario Chevrolet Zafira 2008",
            url: "https://www.chevrolet.com.br/manual-zafira-2008.pdf",
            pagina_inicio: 130,
            pagina_fim: 133,
            oficial: true,
            consultado_em: "2026-07-14",
          },
        },
      ],
    };

    render(<VehicleSearchResult data={data} />);

    expect(screen.getByText("Referencia de ano proximo")).toBeInTheDocument();
    expect(screen.getByText("SAE 5W-30")).toBeInTheDocument();
    expect(screen.getByText("4,5 L")).toBeInTheDocument();
    expect(screen.getByText(/confirme a aplicacao no manual/i)).toBeInTheDocument();
    expect(screen.queryByText(/Manual do Proprietario Chevrolet/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
