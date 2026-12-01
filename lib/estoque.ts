import { prisma } from '@/lib/db';

// Cálculo de estoque a partir do ledger de Movimentações (fonte única da verdade).
// ENTRADA e AJUSTE somam; VENDA e PERDA subtraem.

const TIPOS_ENTRADA = ['ENTRADA', 'AJUSTE'];

/** Cliente Prisma ou transação (para uso dentro de $transaction). */
export type PrismaLike = typeof prisma;

/**
 * Retorna o estoque atual (em unidade base) de cada produto informado,
 * considerando apenas as movimentações da adega indicada.
 */
export async function calcularEstoque(
  produtoIds: string[],
  adegaId: string | null,
  tx: PrismaLike = prisma
): Promise<Map<string, number>> {
  const estoque = new Map<string, number>();
  const ids = Array.from(new Set((produtoIds ?? []).filter(Boolean)));
  if (ids.length === 0) return estoque;

  const where: any = { produtoId: { in: ids } };
  if (adegaId) where.adegaId = adegaId;

  const grupos = await tx.movimentacao.groupBy({
    by: ['produtoId', 'tipo'],
    where,
    _sum: { quantidadeBase: true },
  });

  for (const id of ids) estoque.set(id, 0);
  for (const g of grupos) {
    const atual = estoque.get(g.produtoId) ?? 0;
    const qtd = g._sum?.quantidadeBase ?? 0;
    estoque.set(g.produtoId, TIPOS_ENTRADA.includes(g.tipo) ? atual + qtd : atual - qtd);
  }
  return estoque;
}

export type NecessidadeItem = {
  produtoId: string;
  quantidadeBase: number;
  /** Nome amigável usado nas mensagens de erro. */
  descricao?: string;
};

/**
 * Verifica se há estoque suficiente para atender todos os itens.
 * Soma a necessidade por produto (um mesmo produto pode aparecer em vários itens/combos).
 * Retorna null quando há estoque; caso contrário, a mensagem de erro pronta.
 */
export async function verificarEstoqueSuficiente(
  itens: NecessidadeItem[],
  adegaId: string | null,
  tx: PrismaLike = prisma
): Promise<string | null> {
  if (!itens || itens.length === 0) return null;

  const necessidade = new Map<string, number>();
  for (const item of itens) {
    necessidade.set(item.produtoId, (necessidade.get(item.produtoId) ?? 0) + item.quantidadeBase);
  }

  const produtoIds = Array.from(necessidade.keys());
  const [estoque, produtos] = await Promise.all([
    calcularEstoque(produtoIds, adegaId, tx),
    tx.produto.findMany({
      where: { id: { in: produtoIds } },
      select: { id: true, nome: true, unidadeBase: true },
    }),
  ]);
  const nomes = new Map(produtos.map((p) => [p.id, p.nome]));

  const esgotados: string[] = [];
  const insuficientes: string[] = [];

  necessidade.forEach((precisa, produtoId) => {
    const disponivel = estoque.get(produtoId) ?? 0;
    const nome = nomes.get(produtoId) ?? 'Produto';
    if (disponivel <= 0) {
      esgotados.push(nome);
    } else if (disponivel < precisa) {
      insuficientes.push(`${nome} (restam ${disponivel})`);
    }
  });

  if (esgotados.length > 0) {
    return esgotados.length === 1
      ? `O produto "${esgotados[0]}" acabou e não pode ser vendido.`
      : `Estes produtos acabaram e não podem ser vendidos: ${esgotados.join(', ')}.`;
  }
  if (insuficientes.length > 0) {
    return `Estoque insuficiente para: ${insuficientes.join(', ')}.`;
  }
  return null;
}

export function formatarEmbalagens(estoqueBase: number, volumeEmbalagem: number): string | null {
  if (!volumeEmbalagem || volumeEmbalagem <= 0) return null;
  const emb = Math.floor(estoqueBase / volumeEmbalagem);
  return `${emb}`;
}

export function statusEstoque(
  estoqueBase: number,
  alertaMin: number,
  volumeEmbalagem: number
): 'ok' | 'baixo' | 'critico' {
  if (volumeEmbalagem > 0) {
    const embEstoque = Math.floor(estoqueBase / volumeEmbalagem);
    const embMin = Math.floor(alertaMin / volumeEmbalagem);
    if (embEstoque <= embMin) return 'critico';
    if (embEstoque <= embMin + 1) return 'baixo';
    return 'ok';
  }
  if (estoqueBase <= alertaMin) return 'critico';
  if (estoqueBase <= alertaMin + 1) return 'baixo';
  return 'ok';
}
