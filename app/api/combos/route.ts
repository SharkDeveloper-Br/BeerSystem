export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { normalizarPreco, validarItens } from '@/lib/validacao';

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    const url = new URL(req.url);
    const ativo = url.searchParams.get('ativo');
    const where: any = {};
    if (ativo !== null) where.ativo = ativo === 'true';

    // Cada adega enxerga somente os seus combos
    if (user.papel === 'DONO') {
      const adegaIdParam = url.searchParams.get('adegaId');
      if (adegaIdParam) where.adegaId = adegaIdParam;
    } else {
      if (!user.adegaId) return NextResponse.json([]);
      where.adegaId = user.adegaId;
    }

    const combos = await prisma.combo.findMany({
      where,
      include: {
        adega: { select: { id: true, nome: true } },
        itens: {
          include: {
            produto: { select: { id: true, nome: true, unidadeBase: true } },
            unidadeVenda: { select: { id: true, nome: true, fator: true } },
          },
        },
      },
      orderBy: { nome: 'asc' },
    });
    return NextResponse.json(combos);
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
    const user = (session as any).user as any;
    const body = await req.json();
    const { nome, preco, itens } = body;
    if (typeof nome !== 'string' || !nome.trim()) {
      return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 });
    }

    // O combo pertence a uma adega: cada loja monta os seus
    let adegaId: string | null = null;
    if (user.papel === 'DONO') {
      adegaId = body?.adegaId ?? null;
      if (!adegaId) {
        return NextResponse.json({ error: 'Selecione a adega do combo' }, { status: 400 });
      }
      const existe = await prisma.adega.findUnique({ where: { id: adegaId }, select: { id: true } });
      if (!existe) return NextResponse.json({ error: 'Adega não encontrada' }, { status: 400 });
    } else {
      adegaId = user.adegaId ?? null;
      if (!adegaId) return NextResponse.json({ error: 'Usuário sem adega vinculada' }, { status: 400 });
    }
    const precoRes = normalizarPreco(preco, 'preço do combo');
    if (!precoRes.ok) return NextResponse.json({ error: precoRes.error }, { status: precoRes.status });
    const itensRes = await validarItens(itens, 'quantidade do item');
    if (!itensRes.ok) return NextResponse.json({ error: itensRes.error }, { status: itensRes.status });

    const combo = await prisma.combo.create({
      data: {
        nome: nome.trim(),
        preco: precoRes.data,
        adegaId,
        itens: { create: itensRes.data },
      },
      include: { itens: true },
    });
    return NextResponse.json(combo);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
