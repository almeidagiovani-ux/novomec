export type ChecklistItemStatus = "pendente" | "ok" | "atencao" | "nao_aplicavel";
export type ChecklistStatus = "em_andamento" | "concluido";

export type ChecklistItem = {
  id: string;
  secao: string;
  chave: string;
  titulo: string;
  orientacao: string | null;
  referencia: string | null;
  status: ChecklistItemStatus;
  observacao: string | null;
  origem: "consulta" | "padrao";
  ordem: number;
};

export type ChecklistVehicle = {
  placa: string;
  marca: string | null;
  modelo: string | null;
  motor: string | null;
  ano_modelo: number | null;
  cor: string | null;
};

export type VehicleChecklist = {
  id: string;
  placa: string;
  usuario: string;
  status: ChecklistStatus;
  veiculo: ChecklistVehicle;
  odometro: number | null;
  observacoes: string | null;
  criado_em: string;
  atualizado_em: string;
  concluido_em: string | null;
  itens: ChecklistItem[];
};

export type ChecklistSummary = Omit<VehicleChecklist, "itens"> & {
  total_itens: number;
  itens_concluidos: number;
  itens_atencao: number;
};
