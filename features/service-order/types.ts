import type { ChecklistVehicle } from "@/features/checklist/types";

export type ServiceOrderStatus =
  | "rascunho"
  | "aguardando_aprovacao"
  | "aprovada"
  | "em_execucao"
  | "concluida";

export type ServiceOrderItem = {
  id: string;
  tipo: "servico" | "peca";
  descricao: string;
  quantidade: number;
  valor_centavos: number;
  origem_checklist: string | null;
  ordem: number;
};

export type ServiceOrder = {
  id: number;
  numero: string;
  checklist_id: string;
  usuario: string;
  placa: string;
  status: ServiceOrderStatus;
  veiculo: ChecklistVehicle;
  cliente_nome: string | null;
  cliente_telefone: string | null;
  cliente_documento: string | null;
  odometro: number | null;
  relato_cliente: string | null;
  observacoes_internas: string | null;
  desconto_centavos: number;
  subtotal_centavos: number;
  total_centavos: number;
  criado_em: string;
  atualizado_em: string;
  aprovado_em: string | null;
  iniciado_em: string | null;
  concluido_em: string | null;
  itens: ServiceOrderItem[];
};

export type ServiceOrderSummary = Omit<ServiceOrder, "itens"> & {
  quantidade_itens: number;
};
