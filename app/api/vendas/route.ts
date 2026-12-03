export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { normalizarQuantidade, normalizarPreco } from '@/lib/validacao';
import { verificarEstoqueSuficiente, consumirLotes } from '@/lib/estoque';
import { hojeBR } from '@/lib/datas';
import { ehForma, calcularTroco } from '@/lib/caixa';

// Registra uma venda como um Pedido, agrupando as movimentações VENDA (ledger imutável).
export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    const body = await req.json();
    const itens = (body?.itens ?? []) as { produtoId: string; unidadeVendaId: string; quantidadeVenda: number }[];
    const combos = (body?.combos ?? []) as { comboId: string; quantidade: number }[];

    if (itens.length === 0 && combos.length === 0) {
      return NextResponse.json({ error: 'Pedido vazio' }, { status: 400 });
    }
    const formaPagamento = body?.formaPagamento;
    if (!ehForma(formaPagamento)) {
      return NextResponse.json({ error: 'Escolha a forma de pagamento' }, { status: 400 });
    }

    // Determina a adega da venda (isolamento por loja)
    let adegaId: string | null = null;
    if (user.papel === 'DONO') {
      adegaId = body?.adegaId ?? null;
      if (!adegaId) {
        return NextResponse.json({ error: 'Selecione a adega para registrar a venda' }, { status: 400 });
      }
    } else {
      adegaId = user.adegaId ?? null;
      if (!adegaId) {
        return NextResponse.json({ error: 'Usuário sem adega vinculada' }, { status: 400 });
      }
    }

    // Monta a lista de movimentações e calcula o total no servidor
    const movimentacoesData: any[] = [];
    let total = 0;

    // Produtos avulsos — a unidade de venda precisa pertencer ao produto informado
    // e o preço vem SEMPRE do banco (nunca do cliente).
    if (itens.length > 0) {
      const unidadeIds = Array.from(
        new Set(itens.map((i: any) => i?.unidadeVendaId).filter((v): v is string => typeof v === 'string' && !!v))
      );
      if (unidadeIds.length === 0) {
        return NextResponse.json({ error: 'Itens inválidos: unidade de venda não informada' }, { status: 400 });
      }
      const unidades = await prisma.unidadeVenda.findMany({
        where: { id: { in: unidadeIds } },
        select: { id: true, produtoId: true, preco: true, fator: true, produto: { select: { ativo: true } } },
      });
      const uMap = new Map(unidades.map((u: any) => [u.id, u]));
      for (const item of itens) {
        const u = uMap.get(item?.unidadeVendaId);
        if (!u) {
          return NextResponse.json({ error: 'Itens inválidos: unidade de venda não encontrada' }, { status: 400 });
        }
        if (u.produtoId !== item?.produtoId) {
          return NextResponse.json(
            { error: 'Itens inválidos: a unidade de venda não pertence ao produto informado' },
            { status: 400 }
          );
        }
        if (!u.produto?.ativo) {
          return NextResponse.json({ error: 'Itens inválidos: produto inativo' }, { status: 400 });
        }
        const qtdRes = normalizarQuantidade(item?.quantidadeVenda, 'quantidade');
        if (!qtdRes.ok) return NextResponse.json({ error: qtdRes.error }, { status: qtdRes.status });
        const qtd = qtdRes.data;
        total += (u.preco ?? 0) * qtd;
        movimentacoesData.push({
          produtoId: u.produtoId,
          tipo: 'VENDA',
          quantidadeBase: u.fator * qtd,
          unidadeVendaId: u.id,
          quantidadeVenda: qtd,
          usuarioId: user.id,
          adegaId,
        });
      }
    }

    // Combos
    if (combos.length > 0) {
      const comboIds = Array.from(
        new Set(combos.map((c: any) => c?.comboId).filter((v): v is string => typeof v === 'string' && !!v))
      );
      const comboRecords = await prisma.combo.findMany({
        where: {
          id: { in: comboIds },
          ativo: true,
          OR: [{ adegaId }, { adegaId: null }],
        },
        include: { itens: { include: { unidadeVenda: true } } },
      });
      const cMap = new Map(comboRecords.map((c: any) => [c.id, c]));
      for (const cSel of combos) {
        const combo: any = cMap.get(cSel?.comboId);
        if (!combo) {
          return NextResponse.json({ error: 'Combo inválido ou inativo' }, { status: 400 });
        }
        const comboQtdRes = normalizarQuantidade(cSel?.quantidade, 'quantidade do combo');
        if (!comboQtdRes.ok) return NextResponse.json({ error: comboQtdRes.error }, { status: comboQtdRes.status });
        const comboQtd = comboQtdRes.data;
        total += (combo.preco ?? 0) * comboQtd;
        for (const ci of combo.itens ?? []) {
          const totalQtdVenda = (ci.quantidade ?? 1) * comboQtd;
          movimentacoesData.push({
            produtoId: ci.produtoId,
            tipo: 'VENDA',
            quantidadeBase: (ci.unidadeVenda?.fator ?? 1) * totalQtdVenda,
            unidadeVendaId: ci.unidadeVendaId,
            quantidadeVenda: totalQtdVenda,
            usuarioId: user.id,
            adegaId,
            observacao: `Combo: ${combo.nome}`,
          });
        }
      }
    }

    if (movimentacoesData.length === 0) {
      return NextResponse.json({ error: 'Nenhum item válido no pedido' }, { status: 400 });
    }

    total = Math.round(total * 100) / 100;

    // Dinheiro: cliente informa quanto entregou; precisa cobrir o total
    let valorRecebido: number | null = null;
    if (formaPagamento === 'DINHEIRO') {
      const raw = body?.valorRecebido;
      if (raw === undefined || raw === null || raw === '') {
        return NextResponse.json({ error: 'Informe o valor recebido em dinheiro' }, { status: 400 });
      }
      const rec = normalizarPreco(raw, 'valor recebido');
      if (!rec.ok) return NextResponse.json({ error: rec.error }, { status: rec.status });
      if (rec.data < total) {
        return NextResponse.json({ error: 'Valor recebido é menor que o total do pedido' }, { status: 400 });
      }
      valorRecebido = rec.data;
    }

    // Cria pedido + movimentações em transação serializável para evitar race condition de estoque
    try {
      const { pedido, usouVencido } = await prisma.$transaction(async (tx: any) => {
        // Bloqueia a venda quando algum produto acabou ou não tem saldo suficiente
        const erroEstoque = await verificarEstoqueSuficiente(
          movimentacoesData.map((m: any) => ({ produtoId: m.produtoId, quantidadeBase: m.quantidadeBase })),
          adegaId,
          tx
        );
        if (erroEstoque) {
          throw new Error(`ESTOQUE:${erroEstoque}`);
        }

        const novoPedido = await tx.pedido.create({
          data: { total, formaPagamento, valorRecebido, usuarioId: user.id, adegaId },
        });
        const saidas = await tx.movimentacao.createManyAndReturn({
          data: movimentacoesData.map((m: any) => ({ ...m, pedidoId: novoPedido.id })),
          select: { id: true, produtoId: true, quantidadeBase: true },
        });
        const { usouVencido } = await consumirLotes(saidas, adegaId as string, tx, hojeBR());
        return { pedido: novoPedido, usouVencido };
      }, { isolationLevel: 'Serializable' });

      return NextResponse.json({ ok: true, pedidoId: pedido.id, total, valorRecebido, troco: calcularTroco(total, valorRecebido), itens: movimentacoesData.length,
        aviso: usouVencido ? 'Atenção: saiu produto de lote vencido' : null });
    } catch (error: any) {
      const msg = error?.message ?? '';
      if (msg.startsWith('ESTOQUE:')) {
        return NextResponse.json({ error: msg.replace('ESTOQUE:', '') }, { status: 409 });
      }
      if (msg?.includes('could not serialize access') || msg?.includes('SerializationFailure')) {
        return NextResponse.json({ error: 'Conflito de concorrência. Tente novamente.' }, { status: 409 });
      }
      return NextResponse.json({ error: msg ?? 'Erro' }, { status: 500 });
    }
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
