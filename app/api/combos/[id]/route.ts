export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { normalizarPreco, validarItens } from '@/lib/validacao';

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user || !['DONO', 'ADEGA'].includes(((session as any).user as any)?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const user = (session as any).user as any;
    const atual = await prisma.combo.findUnique({
      where: { id: params?.id },
      select: { adegaId: true },
    });
    if (!atual) return NextResponse.json({ error: 'Combo não encontrado' }, { status: 404 });
    // Escopo por loja: usuário ADEGA só altera combos da própria adega (inclusive bloqueia combos globais/sem adega)
    if (user?.papel !== 'DONO' && atual.adegaId !== user?.adegaId) {
      return NextResponse.json({ error: 'Combo de outra adega' }, { status: 403 });
    }

    const body = await req.json();
    const { nome, preco, ativo, itens } = body;

    const data: any = {};
    if (nome !== undefined) {
      if (typeof nome !== 'string' || !nome.trim()) {
        return NextResponse.json({ error: 'Nome inválido' }, { status: 400 });
      }
      data.nome = nome.trim();
    }
    if (preco !== undefined) {
      const precoRes = normalizarPreco(preco, 'preço do combo');
      if (!precoRes.ok) return NextResponse.json({ error: precoRes.error }, { status: precoRes.status });
      data.preco = precoRes.data;
    }
    if (ativo !== undefined) data.ativo = !!ativo;

    // Revalida as relações produto/unidade ANTES de apagar os itens atuais
    if (itens !== undefined) {
      const itensRes = await validarItens(itens, 'quantidade do item');
      if (!itensRes.ok) return NextResponse.json({ error: itensRes.error }, { status: itensRes.status });
      data.itens = { create: itensRes.data };
    }

    // Atômico: delete + update dentro de transação
    const combo = await prisma.$transaction(async (tx: any) => {
      if (itens !== undefined) {
        await tx.comboItem.deleteMany({ where: { comboId: params?.id } });
      }
      return tx.combo.update({
        where: { id: params?.id },
        data,
        include: { itens: true },
      });
    });
    return NextResponse.json(combo);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user || !['DONO', 'ADEGA'].includes(((session as any).user as any)?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const user = (session as any).user as any;
    const atual = await prisma.combo.findUnique({
      where: { id: params?.id },
      select: { adegaId: true },
    });
    if (!atual) return NextResponse.json({ error: 'Combo não encontrado' }, { status: 404 });
    // Escopo por loja: usuário ADEGA só exclui combos da própria adega (inclusive bloqueia combos globais/sem adega)
    if (user?.papel !== 'DONO' && atual.adegaId !== user?.adegaId) {
      return NextResponse.json({ error: 'Combo de outra adega' }, { status: 403 });
    }

    await prisma.comboItem.deleteMany({ where: { comboId: params?.id } });
    await prisma.combo.delete({ where: { id: params?.id } });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
