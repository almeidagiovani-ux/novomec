import type { ChecklistVehicle } from "@/features/checklist/types";

export type ServiceOrderStatus =
  | "rascunho"
  | "aguardando_aprovacao"
  | "aprovada"
  | "aprovada_parcialmente"
  | "recusada"
  | "em_execucao"
  | "concluida";

export type ServiceOrderItem = {
  id: string;
  tipo: "servico" | "peca";
  descricao: string;
  quantidade: number;
  valor_centavos: number;
  origem_checklist: string | null;
  decisao_cliente: "aprovado" | "recusado" | null;
  decidido_em: string | null;
  ordem: number;
};

export type ServiceOrder = {
  id: number;
  numero: string;
  checklist_id: string;
  cliente_id: string | null;
  usuario: string;
  placa: string;
  status: ServiceOrderStatus;
  veiculo: ChecklistVehicle;
  cliente_nome: string | null;
  cliente_email: string | null;
  cliente_telefone: string | null;
  cliente_documento: string | null;
  odometro: number | null;
  relato_cliente: string | null;
  observacoes_internas: string | null;
  desconto_centavos: number;
  subtotal_centavos: number;
  total_centavos: number;
  total_aprovado_centavos: number;
  criado_em: string;
  atualizado_em: string;
  aprovado_em: string | null;
  recusado_em: string | null;
  decisao_cliente_em: string | null;
  iniciado_em: string | null;
  concluido_em: string | null;
  orcamento_expira_em: string | null;
  orcamento_enviado_em: string | null;
  whatsapp_message_id: string | null;
  aprovacao_snapshot_hash: string | null;
  itens: ServiceOrderItem[];
};

export type ServiceOrderSummary = Omit<ServiceOrder, "itens"> & {
  quantidade_itens: number;
};

export type PublicServiceOrder = Pick<
  ServiceOrder,
  | "numero"
  | "placa"
  | "status"
  | "veiculo"
  | "cliente_nome"
  | "odometro"
  | "relato_cliente"
  | "subtotal_centavos"
  | "desconto_centavos"
  | "total_centavos"
  | "total_aprovado_centavos"
  | "criado_em"
  | "orcamento_expira_em"
  | "aprovado_em"
  | "recusado_em"
  | "decisao_cliente_em"
  | "itens"
>;
