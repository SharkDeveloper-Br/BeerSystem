export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { inicioDeHojeBR, hojeBR } from '@/lib/datas';
import { lotesEmAlerta } from '@/lib/estoque';

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    if (user?.papel === 'FUNCIONARIO') {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }

    // Determina o filtro de adega (isolamento por loja)
    const url = new URL(req.url);
    const adegaIdParam = url.searchParams.get('adegaId');
    let adegaFilter: string | null = null;
    if (user.papel === 'DONO') {
      adegaFilter = adegaIdParam || null; // null = agregado de todas as adegas
    } else {
      adegaFilter = user.adegaId ?? '__none__'; // sem adega = não vê nada
    }
    const movWhereBase: any = adegaFilter ? { adegaId: adegaFilter } : {};

    // Total de produtos ativos
    const totalProdutos = await prisma.produto.count({ where: { ativo: true } });

    // Movimentações hoje
    const today = inicioDeHojeBR();
    const movsHoje = await prisma.movimentacao.count({
      where: { ...movWhereBase, createdAt: { gte: today } },
    });

    // Estoque atual de todos os produtos via aggregate
    const produtos = await prisma.produto.findMany({
      where: { ativo: true },
      include: {
        categoria: true,
        unidadesVenda: { orderBy: { principal: 'desc' } },
        movimentacoes: {
          where: movWhereBase,
          select: { tipo: true, quantidadeBase: true },
        },
      },
    });

    const estoqueData = (produtos ?? []).map((p: any) => {
      const movs = p?.movimentacoes ?? [];
      let estoque = 0;
      for (const m of movs) {
        const qty = m?.quantidadeBase ?? 0;
        if (m?.tipo === 'ENTRADA' || m?.tipo === 'AJUSTE') {
          estoque += qty;
        } else {
          estoque -= qty;
        }
      }
      return {
        id: p?.id,
        nome: p?.nome ?? '',
        categoriaNome: p?.categoria?.nome ?? '',
        unidadeBase: p?.unidadeBase ?? 'UN',
        alertaMin: p?.alertaMin ?? 0,
        volumeEmbalagem: p?.volumeEmbalagem ?? 0,
        estoqueAtual: estoque,
        unidadesVenda: (p?.unidadesVenda ?? []).map((uv: any) => ({
          id: uv?.id,
          nome: uv?.nome ?? '',
          fator: uv?.fator ?? 1,
          principal: uv?.principal ?? false,
        })),
      };
    });

    const produtosEmAlerta = estoqueData.filter((p: any) => p?.estoqueAtual < (p?.alertaMin ?? 0))?.length ?? 0;
    const lotesValidade = (await lotesEmAlerta(adegaFilter, hojeBR())).length;

    // Ranking top 10 mais vendidos (últimos 30 dias)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const vendas = await prisma.movimentacao.groupBy({
      by: ['produtoId'],
      where: {
        ...movWhereBase,
        tipo: 'VENDA',
        createdAt: { gte: thirtyDaysAgo },
      },
      _sum: { quantidadeBase: true },
      orderBy: { _sum: { quantidadeBase: 'desc' } },
      take: 10,
    });

    const topProdutoIds = (vendas ?? []).map((v: any) => v?.produtoId).filter(Boolean);
    const topProdutos = await prisma.produto.findMany({
      where: { id: { in: topProdutoIds } },
      select: { id: true, nome: true, unidadeBase: true },
    });
    const prodMap: Record<string, any> = {};
    for (const p of topProdutos ?? []) {
      if (p?.id) prodMap[p.id] = p;
    }

    const ranking = (vendas ?? []).map((v: any) => ({
      produtoId: v?.produtoId ?? '',
      produtoNome: prodMap[v?.produtoId]?.nome ?? 'Desconhecido',
      unidadeBase: prodMap[v?.produtoId]?.unidadeBase ?? 'UN',
      totalVendido: v?._sum?.quantidadeBase ?? 0,
    }));

    return NextResponse.json({
      totalProdutos,
      produtosEmAlerta,
      lotesValidade,
      movsHoje,
      estoque: estoqueData,
      ranking,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
