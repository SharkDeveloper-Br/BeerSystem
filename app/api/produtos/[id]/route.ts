export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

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
    const { nome, categoriaId, unidadeBase, alertaMin, ativo, unidadesVenda } = body;

    // Reconcilia as unidades de venda por id (atualiza as existentes, cria as novas,
    // e remove as retiradas que não tenham histórico) para não gerar duplicatas.
    // Toda a operação é atômica via transação.
    const produto = await prisma.$transaction(async (tx: any) => {
      if (unidadesVenda) {
        const incoming = (unidadesVenda ?? []) as any[];
        const keepIds = incoming.map(u: any) => u?.id).filter((v): v is string => typeof v === 'string' && !!v);
        // Remove unidades retiradas no formulário que não possuem movimentações
        await tx.unidadeVenda.deleteMany({
          where: { produtoId: params?.id, id: { notIn: keepIds }, movimentacoes: { none: {} } },
        });
        // Atualiza as existentes
        for (const u of incoming) {
          if (u?.id) {
            await tx.unidadeVenda.update({
              where: { id: u.id },
              data: {
                nome: u?.nome ?? '',
                fator: u?.fator ?? 1,
                preco: u?.preco ?? 0,
                principal: u?.principal ?? false,
              },
            });
          }
        }
        // Cria as novas (sem id)
        const toCreate = incoming.filter(u: any) => !u?.id);
        if (toCreate.length > 0) {
          await tx.unidadeVenda.createMany({
            data: toCreate.map((uv: any) => ({
              produtoId: params?.id,
              nome: uv?.nome ?? '',
              fator: uv?.fator ?? 1,
              preco: uv?.preco ?? 0,
              principal: uv?.principal ?? false,
            })),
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
    if (!(session as any)?.user || !['DONO', 'ADEGA'].includes(((session as any).user as any)?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const movs = await prisma.movimentacao.count({ where: { produtoId: params?.id } });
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
