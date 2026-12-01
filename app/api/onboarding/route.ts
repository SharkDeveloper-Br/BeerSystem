export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

// Finaliza o primeiro acesso de uma adega: cria o estoque inicial (ENTRADAs)
// e marca a adega como primeiroAcesso=false.
export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    if (user.papel !== 'ADEGA') {
      return NextResponse.json({ error: 'Somente a adega pode montar o estoque inicial' }, { status: 403 });
    }
    const adegaId = user.adegaId as string | null;
    if (!adegaId) {
      return NextResponse.json({ error: 'Usuário sem adega vinculada' }, { status: 400 });
    }

    const body = await req.json();
    const itens = (body?.itens ?? []) as { produtoId: string; quantidadeBase: number }[];

    // Valida: rejeita quantidades negativas, zero ou não-numéricas
    for (const i of itens) {
      const qtd = Number(i?.quantidadeBase);
      if (!Number.isFinite(qtd) || !Number.isInteger(qtd) || qtd <= 0) {
        return NextResponse.json({ error: 'Quantidade inválida: deve ser um número inteiro maior que zero' }, { status: 400 });
      }
    }

    // Valida existência dos produtos
    const produtoIds = Array.from(new Set(itens.map((i: any) => i.produtoId).filter(Boolean)));
    if (produtoIds.length > 0) {
      const existentes = await prisma.produto.count({ where: { id: { in: produtoIds } } });
      if (existentes !== produtoIds.length) {
        return NextResponse.json({ error: 'Um ou mais produtos informados não existem' }, { status: 400 });
      }
    }

    // Cria as entradas de estoque inicial (se houver) e finaliza o onboarding numa transação.
    await prisma.$transaction([
      ...itens.map((i: any) =>
        prisma.movimentacao.create({
          data: {
            produtoId: i.produtoId,
            tipo: 'ENTRADA',
            quantidadeBase: Number(i.quantidadeBase),
            usuarioId: user.id,
            adegaId,
            observacao: 'Estoque inicial',
          },
        }),
      ),
      prisma.adega.update({ where: { id: adegaId }, data: { primeiroAcesso: false } }),
    ]);

    return NextResponse.json({ ok: true, total: itens.length });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
