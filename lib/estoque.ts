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

// ---------- Lotes / FEFO ----------
// Cada ENTRADA/AJUSTE é um lote. Saldo = quantidadeBase - consumos (tabela ConsumoLote).

export type LoteSaldo = {
  id: string;
  produtoId: string;
  validade: Date | null;
  createdAt: Date;
  saldo: number;
};

export const DIAS_ALERTA_VALIDADE = 30;

/** Lotes com saldo já vencidos ou vencendo em até 30 dias. */
export async function lotesEmAlerta(adegaId: string | null, hoje: string, tx: PrismaLike = prisma) {
  const limite = new Date(hoje + 'T00:00:00Z');
  limite.setUTCDate(limite.getUTCDate() + DIAS_ALERTA_VALIDADE);
  return (await lotesComSaldo(null, adegaId, tx)).filter((l) => l.validade && l.validade <= limite);
}

// Data 'YYYY-MM-DD' da validade (coluna DATE vem como meia-noite UTC)
export const diaValidade = (d: Date) => d.toISOString().slice(0, 10);

// Vence primeiro sai primeiro; sem validade por último; empate: o mais antigo
export function ordenarFEFO(a: LoteSaldo, b: LoteSaldo): number {
  if (a.validade && b.validade && a.validade.getTime() !== b.validade.getTime()) {
    return a.validade.getTime() - b.validade.getTime();
  }
  if (a.validade && !b.validade) return -1;
  if (!a.validade && b.validade) return 1;
  return a.createdAt.getTime() - b.createdAt.getTime();
}

/** Tira `quantidade` dos lotes em ordem FEFO. Muda o saldo dos lotes recebidos. */
export function alocarFEFO(
  lotes: LoteSaldo[],
  quantidade: number
): { consumos: { entradaId: string; quantidadeBase: number }[]; falta: number } {
  const consumos: { entradaId: string; quantidadeBase: number }[] = [];
  let resta = quantidade;
  for (const lote of [...lotes].sort(ordenarFEFO)) {
    if (resta <= 0) break;
    if (lote.saldo <= 0) continue;
    const tira = Math.min(lote.saldo, resta);
    lote.saldo -= tira;
    resta -= tira;
    consumos.push({ entradaId: lote.id, quantidadeBase: tira });
  }
  return { consumos, falta: resta };
}

/** Lotes com saldo > 0 da adega (de todos os produtos se produtoIds vier vazio). */
export async function lotesComSaldo(
  produtoIds: string[] | null,
  adegaId: string | null, // null = todas as adegas (painel do dono)
  tx: PrismaLike = prisma
): Promise<LoteSaldo[]> {
  // shortcut: lê todas as entradas do produto (inclusive as já zeradas); se ficar lento, guardar saldo no lote
  const entradas = await tx.movimentacao.findMany({
    where: {
      ...(adegaId ? { adegaId } : {}),
      tipo: { in: ['ENTRADA', 'AJUSTE'] },
      ...(produtoIds && produtoIds.length ? { produtoId: { in: produtoIds } } : {}),
    },
    select: { id: true, produtoId: true, validade: true, createdAt: true, quantidadeBase: true },
  });
  if (entradas.length === 0) return [];
  const usados = await tx.consumoLote.groupBy({
    by: ['entradaId'],
    where: { entradaId: { in: entradas.map((e) => e.id) } },
    _sum: { quantidadeBase: true },
  });
  const usadoMap = new Map(usados.map((u) => [u.entradaId, u._sum.quantidadeBase ?? 0]));
  return entradas
    .map((e) => ({
      id: e.id,
      produtoId: e.produtoId,
      validade: e.validade,
      createdAt: e.createdAt,
      saldo: e.quantidadeBase - (usadoMap.get(e.id) ?? 0),
    }))
    .filter((l) => l.saldo > 0);
}

/**
 * Grava de quais lotes cada saída (VENDA/PERDA) tirou. Rodar na mesma transação que cria as saídas.
 * loteId força um lote específico (baixa de vencido). Devolve se algum lote usado já venceu.
 */
export async function consumirLotes(
  saidas: { id: string; produtoId: string; quantidadeBase: number }[],
  adegaId: string,
  tx: PrismaLike = prisma,
  hoje: string,
  loteId?: string
): Promise<{ usouVencido: boolean }> {
  const lotes = await lotesComSaldo(Array.from(new Set(saidas.map((s) => s.produtoId))), adegaId, tx);
  const dados: { entradaId: string; saidaId: string; quantidadeBase: number }[] = [];
  const usados = new Set<string>();
  for (const s of saidas) {
    const doProduto = lotes.filter((l) => l.produtoId === s.produtoId && (!loteId || l.id === loteId));
    if (loteId && (doProduto.length === 0 || doProduto[0].saldo < s.quantidadeBase)) {
      throw new Error('ESTOQUE:Este lote não tem saldo suficiente');
    }
    const { consumos } = alocarFEFO(doProduto, s.quantidadeBase);
    // falta > 0 só se lotes e ledger divergirem; o ledger manda, então a saída segue
    for (const c of consumos) {
      dados.push({ ...c, saidaId: s.id });
      usados.add(c.entradaId);
    }
  }
  if (dados.length) await tx.consumoLote.createMany({ data: dados });
  const usouVencido = lotes.some((l) => usados.has(l.id) && !!l.validade && diaValidade(l.validade) < hoje);
  return { usouVencido };
}
