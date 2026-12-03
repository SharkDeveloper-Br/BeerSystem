export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { normalizarQuantidade, validarProdutoUnidade } from '@/lib/validacao';
import { inicioDiaBR, fimDiaBR, hojeBR } from '@/lib/datas';
import { verificarEstoqueSuficiente, consumirLotes } from '@/lib/estoque';

const TIPOS_VALIDOS = ['ENTRADA', 'VENDA', 'AJUSTE', 'PERDA'];

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    const url = new URL(req.url);
    const produtoId = url.searchParams.get('produtoId');
    const tipo = url.searchParams.get('tipo');
    const usuarioId = url.searchParams.get('usuarioId');
    const de = url.searchParams.get('de');
    const ate = url.searchParams.get('ate');
    const limit = parseInt(url.searchParams.get('limit') ?? '100');
    const adegaIdParam = url.searchParams.get('adegaId');
    const where: any = {};
    if (produtoId) where.produtoId = produtoId;
    if (tipo) where.tipo = tipo;
    if (user.papel === 'FUNCIONARIO') {
      where.usuarioId = user.id;
    } else if (usuarioId) {
      where.usuarioId = usuarioId;
    }
    // Isolamento por adega
    if (user.papel === 'DONO') {
      if (adegaIdParam) where.adegaId = adegaIdParam;
    } else {
      where.adegaId = user.adegaId ?? '__none__'; // sem adega = não vê nada
    }
    if (de || ate) {
      where.createdAt = {};
      if (de) where.createdAt.gte = inicioDiaBR(de);
      if (ate) where.createdAt.lte = fimDiaBR(ate);
    }
    const movs = await prisma.movimentacao.findMany({
      where,
      include: {
        produto: { select: { nome: true } },
        unidadeVenda: { select: { nome: true } },
        usuario: { select: { nome: true, papel: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500),
    });
    const result = (movs ?? []).map((m: any) => ({
      id: m?.id,
      pedidoId: m?.pedidoId ?? null,
      produtoId: m?.produtoId,
      produtoNome: m?.produto?.nome ?? '',
      tipo: m?.tipo,
      quantidadeBase: m?.quantidadeBase,
      unidadeVendaId: m?.unidadeVendaId,
      unidadeVendaNome: m?.unidadeVenda?.nome ?? null,
      quantidadeVenda: m?.quantidadeVenda,
      usuarioId: m?.usuarioId,
      usuarioNome: m?.usuario?.nome ?? '',
      usuarioPapel: m?.usuario?.papel ?? '',
      adegaId: m?.adegaId ?? null,
      observacao: m?.observacao,
      createdAt: m?.createdAt?.toISOString?.() ?? '',
    }));
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    const body = await req.json();
    const { produtoId, tipo, quantidadeBase, unidadeVendaId, quantidadeVenda, observacao, porEmbalagem, validade, loteId } = body;
    if (!produtoId || !tipo || quantidadeBase === undefined || quantidadeBase === null) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 });
    }
    if (!TIPOS_VALIDOS.includes(tipo)) {
      return NextResponse.json({ error: 'Tipo de movimentação inválido' }, { status: 400 });
    }
    // Confirma no banco que a unidade de venda pertence ao produto informado
    const rel = await validarProdutoUnidade(produtoId, unidadeVendaId);
    if (!rel.ok) return NextResponse.json({ error: rel.error }, { status: rel.status });
    let qtdBaseInput = Number(quantidadeBase);
    if (porEmbalagem) {
      const prod = await prisma.produto.findUnique({
        where: { id: produtoId },
        select: { volumeEmbalagem: true },
      });
      if (prod?.volumeEmbalagem && prod.volumeEmbalagem > 0) {
        qtdBaseInput = qtdBaseInput * prod.volumeEmbalagem;
      }
    }
    const qtdBaseRes = normalizarQuantidade(qtdBaseInput, 'quantidade');
    if (!qtdBaseRes.ok) return NextResponse.json({ error: qtdBaseRes.error }, { status: qtdBaseRes.status });
    let qtdVenda: number | null = null;
    if (quantidadeVenda !== undefined && quantidadeVenda !== null && quantidadeVenda !== '') {
      const qv = normalizarQuantidade(quantidadeVenda, 'quantidade');
      if (!qv.ok) return NextResponse.json({ error: qv.error }, { status: qv.status });
      qtdVenda = qv.data;
    }
    // Validade só vale para lote (entrada/ajuste); formato YYYY-MM-DD
    let validadeData: Date | null = null;
    if (validade !== undefined && validade !== null && validade !== '') {
      if (tipo !== 'ENTRADA' && tipo !== 'AJUSTE') {
        return NextResponse.json({ error: 'Validade só vale para entrada ou ajuste' }, { status: 400 });
      }
      const d = typeof validade === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(validade) ? new Date(validade + 'T00:00:00Z') : null;
      if (!d || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== validade) {
        return NextResponse.json({ error: 'Data de validade inválida' }, { status: 400 });
      }
      validadeData = d;
    }
    if (loteId !== undefined && loteId !== null && (tipo !== 'PERDA' || typeof loteId !== 'string')) {
      return NextResponse.json({ error: 'Lote só pode ser escolhido na perda' }, { status: 400 });
    }
    // Permissions
    if (user.papel === 'FUNCIONARIO' && tipo !== 'VENDA') {
      return NextResponse.json({ error: 'Funcionário só pode registrar vendas' }, { status: 403 });
    }
    if (user.papel === 'ADEGA' && tipo === 'VENDA') {
      return NextResponse.json({ error: 'Adega não registra vendas' }, { status: 403 });
    }
    // Determina a adega da movimentação (isolamento por loja)
    let adegaId: string | null = null;
    if (user.papel === 'DONO') {
      adegaId = body.adegaId ?? null;
      if (!adegaId) {
        return NextResponse.json({ error: 'Selecione a adega para lançar a movimentação' }, { status: 400 });
      }
    } else {
      adegaId = user.adegaId ?? null;
      if (!adegaId) {
        return NextResponse.json({ error: 'Usuário sem adega vinculada' }, { status: 400 });
      }
    }

    // Cria movimentação em transação serializável quando houver baixa de estoque
    // para evitar race condition entre verificação e gravação
    try {
      const mov = await prisma.$transaction(async (tx: any) => {
        // Produto sem saldo não pode ser vendido nem baixado como perda
        if (tipo === 'VENDA' || tipo === 'PERDA') {
          const erroEstoque = await verificarEstoqueSuficiente(
            [{ produtoId: rel.data.produtoId, quantidadeBase: qtdBaseRes.data }],
            adegaId,
            tx
          );
          if (erroEstoque) throw new Error(`ESTOQUE:${erroEstoque}`);
        }

        const criada = await tx.movimentacao.create({
          data: {
            validade: validadeData,
            produtoId: rel.data.produtoId,
            tipo,
            quantidadeBase: qtdBaseRes.data,
            unidadeVendaId: rel.data.unidadeVendaId,
            quantidadeVenda: qtdVenda,
            usuarioId: user.id,
            adegaId,
            observacao: observacao ?? null,
          },
          include: {
            produto: { select: { nome: true } },
            usuario: { select: { nome: true } },
          },
        });
        let usouVencido = false;
        if (tipo === 'VENDA' || tipo === 'PERDA') {
          ({ usouVencido } = await consumirLotes([criada], adegaId as string, tx, hojeBR(), loteId ?? undefined));
        }
        return { ...criada, aviso: usouVencido && tipo === 'VENDA' ? 'Atenção: saiu produto de lote vencido' : null };
      }, { isolationLevel: 'Serializable' });

      return NextResponse.json(mov);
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
