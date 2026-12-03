export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { calcularTroco } from '@/lib/caixa';

// POST /api/recibo/[id] -> registra uma nova via de impressão e devolve os dados do recibo.
// O id pode ser de um Pedido (venda pelo caixa) ou de uma movimentação de VENDA lançada manualmente.
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    const id = params?.id;
    if (!id) return NextResponse.json({ error: 'Pedido não informado' }, { status: 400 });

    const podeVer = (adegaId: string | null, usuarioId: string) => {
      if (user.papel === 'DONO') return true;
      if (!user.adegaId || adegaId !== user.adegaId) return false;
      if (user.papel === 'FUNCIONARIO' && usuarioId !== user.id) return false;
      return true;
    };

    // Se veio o id de uma movimentação que pertence a um pedido, imprime o pedido inteiro
    let pedidoId = id;
    const movRef = await prisma.movimentacao.findUnique({ where: { id }, select: { pedidoId: true } });
    if (movRef?.pedidoId) pedidoId = movRef.pedidoId;

    const pedido = await prisma.pedido.findUnique({
      where: { id: pedidoId },
      include: {
        usuario: { select: { id: true, nome: true } },
        adega: { select: { nome: true } },
        movimentacoes: {
          include: {
            produto: { select: { nome: true } },
            unidadeVenda: { select: { nome: true, preco: true, fator: true } },
          },
        },
      },
    });

    if (pedido) {
      if (!podeVer(pedido.adegaId ?? null, pedido.usuarioId)) {
        return NextResponse.json({ error: 'Sem permissão para imprimir este pedido' }, { status: 403 });
      }
      const atualizado = await prisma.pedido.update({
        where: { id: pedido.id },
        data: { impressoes: { increment: 1 } },
        select: { impressoes: true },
      });
      const itens = (pedido.movimentacoes ?? []).map((m: any) => {
        const fator = m.unidadeVenda?.fator ?? 1;
        const qtd = m.quantidadeVenda ?? (fator ? (m.quantidadeBase ?? 0) / fator : 0);
        const precoUnit = m.unidadeVenda?.preco ?? 0;
        return {
          produtoNome: m.produto?.nome ?? '',
          quantidade: qtd,
          unidadeNome: m.unidadeVenda?.nome ?? null,
          precoUnit,
          subtotal: Math.round(precoUnit * qtd * 100) / 100,
          observacao: m.observacao ?? null,
        };
      });
      return NextResponse.json({
        numero: pedido.id.slice(-6).toUpperCase(),
        via: atualizado.impressoes,
        usuarioNome: pedido.usuario?.nome ?? '',
        adegaNome: pedido.adega?.nome ?? null,
        createdAt: pedido.createdAt,
        total: pedido.total ?? 0,
        formaPagamento: pedido.formaPagamento,
        valorRecebido: pedido.valorRecebido ?? null,
        troco: calcularTroco(pedido.total ?? 0, pedido.valorRecebido),
        manual: false,
        itens,
      });
    }

    // Venda lançada manualmente no histórico (sem pedido)
    const mov = await prisma.movimentacao.findUnique({
      where: { id },
      include: {
        produto: { select: { nome: true } },
        usuario: { select: { id: true, nome: true } },
        adega: { select: { nome: true } },
        unidadeVenda: { select: { nome: true, preco: true, fator: true } },
      },
    });
    if (!mov) return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 });
    if (mov.tipo !== 'VENDA') {
      return NextResponse.json({ error: 'Somente vendas podem ser impressas' }, { status: 400 });
    }
    if (!podeVer(mov.adegaId ?? null, mov.usuarioId)) {
      return NextResponse.json({ error: 'Sem permissão para imprimir este pedido' }, { status: 403 });
    }
    const movAtualizado = await prisma.movimentacao.update({
      where: { id: mov.id },
      data: { impressoes: { increment: 1 } },
      select: { impressoes: true },
    });
    const fator = mov.unidadeVenda?.fator ?? 1;
    const qtd = mov.quantidadeVenda ?? (fator ? (mov.quantidadeBase ?? 0) / fator : 0);
    const precoUnit = mov.unidadeVenda?.preco ?? 0;
    const subtotal = Math.round(precoUnit * qtd * 100) / 100;
    return NextResponse.json({
      numero: mov.id.slice(-6).toUpperCase(),
      via: movAtualizado.impressoes,
      usuarioNome: mov.usuario?.nome ?? '',
      adegaNome: mov.adega?.nome ?? null,
      createdAt: mov.createdAt,
      total: subtotal,
      manual: true,
      itens: [
        {
          produtoNome: mov.produto?.nome ?? '',
          quantidade: qtd,
          unidadeNome: mov.unidadeVenda?.nome ?? null,
          precoUnit,
          subtotal,
          observacao: mov.observacao ?? null,
        },
      ],
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
