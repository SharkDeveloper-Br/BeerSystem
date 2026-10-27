import { Papel, UnidadeBase, TipoMovimentacao } from '@prisma/client';

export type { Papel, UnidadeBase, TipoMovimentacao };

export interface SessionUser {
  id: string;
  email: string;
  nome: string;
  papel: Papel;
}

export interface ProdutoComEstoque {
  id: string;
  nome: string;
  categoriaId: string;
  categoriaNome: string;
  unidadeBase: UnidadeBase;
  alertaMin: number;
  ativo: boolean;
  estoqueAtual: number;
  unidadesVenda: {
    id: string;
    nome: string;
    fator: number;
    principal: boolean;
  }[];
}

export interface MovimentacaoCompleta {
  id: string;
  produtoId: string;
  produtoNome: string;
  tipo: TipoMovimentacao;
  quantidadeBase: number;
  unidadeVendaId: string | null;
  unidadeVendaNome: string | null;
  quantidadeVenda: number | null;
  usuarioId: string;
  usuarioNome: string;
  observacao: string | null;
  createdAt: string;
}
