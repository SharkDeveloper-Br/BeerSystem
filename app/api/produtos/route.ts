export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { calcularEstoque } from '@/lib/estoque';

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const url = new URL(req.url);
    const ativo = url.searchParams.get('ativo');
    const comEstoque = url.searchParams.get('comEstoque') === 'true';
    const where: any = {};
    if (ativo !== null) where.ativo = ativo === 'true';
    const produtos = await prisma.produto.findMany({
      where,
      include: {
        categoria: true,
        unidadesVenda: { orderBy: { principal: 'desc' } },
      },
      orderBy: { nome: 'asc' },
    });

    if (comEstoque) {
      // A adega define de qual loja é o saldo. DONO informa via query; demais usam a própria.
      const user = (session as any).user as any;
      const adegaId = user?.papel === 'DONO' ? url.searchParams.get('adegaId') : (user?.adegaId ?? null);
      const estoque = await calcularEstoque(produtos.map((p: any) => p.id), adegaId || null);
      return NextResponse.json(
        produtos.map((p: any) => ({ ...p, estoqueAtual: estoque.get(p.id) ?? 0 }))
      );
    }

    return NextResponse.json(produtos);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user || !['DONO', 'ADEGA'].includes(((session as any).user as any)?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const body = await req.json();
    const { nome, categoriaId, unidadeBase, alertaMin, unidadesVenda } = body;
    if (!nome || !categoriaId || !unidadeBase) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 });
    }
    const produto = await prisma.produto.create({
      data: {
        nome,
        categoriaId,
        unidadeBase,
        alertaMin: alertaMin ?? 0,
        unidadesVenda: {
          create: (unidadesVenda ?? []).map((uv: any) => ({
            nome: uv?.nome ?? '',
            fator: uv?.fator ?? 1,
            preco: uv?.preco ?? 0,
            principal: uv?.principal ?? false,
          })),
        },
      },
      include: { unidadesVenda: true, categoria: true },
    });
    return NextResponse.json(produto);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
