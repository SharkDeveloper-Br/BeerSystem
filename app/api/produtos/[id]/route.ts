export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { validarUnidadesVenda } from '@/lib/validacao';

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const produto = await prisma.produto.findUnique({
      where: { id: params?.id },
      include: { categoria: true, unidadesVenda: true },
    });
    if (!produto) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 });
    return NextResponse.json(produto);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user || !['DONO', 'ADEGA'].includes(((session as any).user as any)?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const body = await req.json();
    // Produto e preço valem pra todas as adegas: ADEGA só troca a categoria (tela Categorias)
    if ((session as any).user.papel !== 'DONO' && Object.keys(body ?? {}).some((k) => k !== 'categoriaId')) {
      return NextResponse.json({ error: 'Só o Dono pode alterar produtos' }, { status: 403 });
    }
    const { nome, categoriaId, unidadeBase, alertaMin, volumeEmbalagem, ativo, unidadesVenda } = body;
    const uvRes = validarUnidadesVenda(unidadesVenda);
    if (!uvRes.ok) return NextResponse.json({ error: uvRes.error }, { status: uvRes.status });

    // Reconcilia as unidades de venda por id (atualiza as existentes, cria as novas,
    // e remove as retiradas que não tenham histórico) para não gerar duplicatas.
    // Toda a operação é atômica via transação.
    const produto = await prisma.$transaction(async (tx: any) => {
      if (unidadesVenda) {
        const incoming = uvRes.data;
        const keepIds = incoming.map((u) => u.id).filter((v): v is string => !!v);
        // Remove unidades retiradas no formulário que não possuem movimentações
        await tx.unidadeVenda.deleteMany({
          where: { produtoId: params?.id, id: { notIn: keepIds }, movimentacoes: { none: {} } },
        });
        // Atualiza as existentes (só as deste produto)
        for (const { id, ...dados } of incoming) {
          if (id) await tx.unidadeVenda.updateMany({ where: { id, produtoId: params?.id }, data: dados });
        }
        // Cria as novas (sem id)
        const toCreate = incoming.filter((u) => !u.id);
        if (toCreate.length > 0) {
          await tx.unidadeVenda.createMany({
            data: toCreate.map((uv) => ({ ...uv, produtoId: params?.id })),
          });
        }
      }

      return tx.produto.update({
        where: { id: params?.id },
        data: {
          ...(nome !== undefined && { nome }),
          ...(categoriaId !== undefined && { categoriaId }),
          ...(unidadeBase !== undefined && { unidadeBase }),
          ...(alertaMin !== undefined && { alertaMin }),
          ...(volumeEmbalagem !== undefined && { volumeEmbalagem }),
          ...(ativo !== undefined && { ativo }),
        },
        include: { unidadesVenda: true, categoria: true },
      });
    });
    return NextResponse.json(produto);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if ((session as any)?.user?.papel !== 'DONO') {
      return NextResponse.json({ error: 'Só o Dono pode excluir produtos' }, { status: 403 });
    }
    const movs =await prisma.movimentacao.count({ where: { produtoId: params?.id } });
    if (movs > 0) {
      return NextResponse.json(
        { error: 'Este produto possui movimentações e não pode ser excluído. Use o botão desativar.' },
        { status: 400 }
      );
    }
    const emCombos = await prisma.comboItem.count({ where: { produtoId: params?.id } });
    if (emCombos > 0) {
      return NextResponse.json(
        { error: 'Este produto está em combos e não pode ser excluído. Remova-o dos combos primeiro.' },
        { status: 400 }
      );
    }
    await prisma.unidadeVenda.deleteMany({ where: { produtoId: params?.id } });
    await prisma.produto.delete({ where: { id: params?.id } });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
