import { prisma } from '@/lib/db';

// Utilitários de validação server-side. Nunca confie em dados vindos do cliente:
// preços, relações produto/unidade e quantidades são sempre revalidados aqui.

export type Resultado<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

const MAX_PRECO = 1_000_000;
const MAX_QUANTIDADE = 100_000;

/** Valida e normaliza um preço enviado pelo cliente (2 casas decimais, >= 0). */
export function normalizarPreco(valor: unknown, campo = 'preço'): Resultado<number> {
  if (valor === undefined || valor === null || valor === '') {
    return { ok: true, data: 0 };
  }
  const num = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(num)) {
    return { ok: false, error: `Informe um ${campo} válido`, status: 400 };
  }
  if (num < 0) {
    return { ok: false, error: `O ${campo} não pode ser negativo`, status: 400 };
  }
  if (num > MAX_PRECO) {
    return { ok: false, error: `O ${campo} informado é muito alto`, status: 400 };
  }
  return { ok: true, data: Math.round(num * 100) / 100 };
}

/** Valida uma quantidade inteira positiva. */
export function normalizarQuantidade(valor: unknown, campo = 'quantidade'): Resultado<number> {
  const num = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return { ok: false, error: `Informe uma ${campo} válida (número inteiro)`, status: 400 };
  }
  if (num <= 0) {
    return { ok: false, error: `A ${campo} deve ser maior que zero`, status: 400 };
  }
  if (num > MAX_QUANTIDADE) {
    return { ok: false, error: `A ${campo} informada é muito alta`, status: 400 };
  }
  return { ok: true, data: num };
}

export type UnidadeVendaValidada = { id?: string; nome: string; fator: number; preco: number; principal: boolean };

/** Fator <= 0 faria a venda somar estoque; preço negativo baixaria o caixa. */
export function validarUnidadesVenda(lista: unknown): Resultado<UnidadeVendaValidada[]> {
  if (lista === undefined || lista === null) return { ok: true, data: [] };
  if (!Array.isArray(lista)) return { ok: false, error: 'Unidades de venda inválidas', status: 400 };
  const out: UnidadeVendaValidada[] = [];
  for (const uv of lista as any[]) {
    const fator = normalizarQuantidade(uv?.fator ?? 1, 'quantidade por unidade de venda');
    if (!fator.ok) return fator;
    const preco = normalizarPreco(uv?.preco, 'preço');
    if (!preco.ok) return preco;
    out.push({
      ...(typeof uv?.id === 'string' && uv.id ? { id: uv.id } : {}),
      nome: String(uv?.nome ?? ''),
      fator: fator.data,
      preco: preco.data,
      principal: !!uv?.principal,
    });
  }
  return { ok: true, data: out };
}

export type ItemValidado ={ produtoId: string; unidadeVendaId: string; quantidade: number };

/**
 * Confirma no banco que cada unidade de venda pertence de fato ao produto informado
 * e que o produto está ativo. Evita que um cliente manipulado combine IDs de
 * produtos/unidades diferentes (referências inconsistentes / IDOR).
 */
export async function validarItens(itens: unknown, campoQuantidade = 'quantidade'): Promise<Resultado<ItemValidado[]>> {
  if (!Array.isArray(itens) || itens.length === 0) {
    return { ok: false, error: 'Adicione ao menos um item', status: 400 };
  }

  const brutos = itens as any[];
  const unidadeIds = Array.from(
    new Set(brutos.map((i) => i?.unidadeVendaId).filter((v): v is string => typeof v === 'string' && v.length > 0))
  );
  if (unidadeIds.length === 0) {
    return { ok: false, error: 'Itens inválidos: unidade de venda não informada', status: 400 };
  }

  const unidades = await prisma.unidadeVenda.findMany({
    where: { id: { in: unidadeIds } },
    select: { id: true, produtoId: true, produto: { select: { ativo: true } } },
  });
  const uMap = new Map(unidades.map((u) => [u.id, u]));

  const validados: ItemValidado[] = [];
  for (const item of brutos) {
    const produtoId = typeof item?.produtoId === 'string' ? item.produtoId : '';
    const unidadeVendaId = typeof item?.unidadeVendaId === 'string' ? item.unidadeVendaId : '';
    if (!produtoId || !unidadeVendaId) {
      return { ok: false, error: 'Itens inválidos: produto ou unidade não informado', status: 400 };
    }
    const unidade = uMap.get(unidadeVendaId);
    if (!unidade) {
      return { ok: false, error: 'Itens inválidos: unidade de venda não encontrada', status: 400 };
    }
    if (unidade.produtoId !== produtoId) {
      return {
        ok: false,
        error: 'Itens inválidos: a unidade de venda não pertence ao produto informado',
        status: 400,
      };
    }
    if (!unidade.produto?.ativo) {
      return { ok: false, error: 'Itens inválidos: produto inativo', status: 400 };
    }
    const qtd = normalizarQuantidade(item?.quantidade ?? 1, campoQuantidade);
    if (!qtd.ok) return qtd;
    validados.push({ produtoId, unidadeVendaId, quantidade: qtd.data });
  }

  return { ok: true, data: validados };
}

/** Valida um único par produto/unidade (unidade opcional). */
export async function validarProdutoUnidade(
  produtoId: unknown,
  unidadeVendaId: unknown
): Promise<Resultado<{ produtoId: string; unidadeVendaId: string | null; fator: number | null }>> {
  if (typeof produtoId !== 'string' || !produtoId) {
    return { ok: false, error: 'Produto não informado', status: 400 };
  }
  const produto = await prisma.produto.findUnique({ where: { id: produtoId }, select: { id: true, ativo: true } });
  if (!produto) return { ok: false, error: 'Produto não encontrado', status: 404 };
  if (!produto.ativo) return { ok: false, error: 'Produto inativo', status: 400 };

  if (unidadeVendaId === undefined || unidadeVendaId === null || unidadeVendaId === '') {
    return { ok: true, data: { produtoId, unidadeVendaId: null, fator: null } };
  }
  if (typeof unidadeVendaId !== 'string') {
    return { ok: false, error: 'Unidade de venda inválida', status: 400 };
  }
  const unidade = await prisma.unidadeVenda.findUnique({
    where: { id: unidadeVendaId },
    select: { id: true, produtoId: true, fator: true },
  });
  if (!unidade) return { ok: false, error: 'Unidade de venda não encontrada', status: 404 };
  if (unidade.produtoId !== produtoId) {
    return { ok: false, error: 'A unidade de venda não pertence ao produto informado', status: 400 };
  }
  return { ok: true, data: { produtoId, unidadeVendaId: unidade.id, fator: unidade.fator } };
}
