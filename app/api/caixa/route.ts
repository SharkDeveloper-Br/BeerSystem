export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { inicioDiaBR, fimDiaBR, hojeBR } from '@/lib/datas';
import { calcularTroco } from '@/lib/caixa';

// GET /api/caixa?de=&ate=&adegaId=&usuarioId=  -> pedidos do período + total vendido
export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    const { searchParams } = new URL(req.url);
    const deStr = searchParams.get('de');
    const ateStr = searchParams.get('ate');
    const paramAdegaId = searchParams.get('adegaId');
    const paramUsuarioId = searchParams.get('usuarioId');

    let adegaId: string | null = null;
    if (user.papel === 'DONO') {
      adegaId = paramAdegaId || null;
      if (!adegaId) {
        return NextResponse.json({ pedidos: [], totalVendido: 0, contagem: 0, usuarios: [] });
      }
    } else {
      adegaId = user.adegaId ?? null;
      if (!adegaId) return NextResponse.json({ error: 'Usuário sem adega vinculada' }, { status: 400 });
    }

    // Datas sempre no fuso do Brasil (o servidor roda em UTC)
    const hoje = hojeBR();
    const de = inicioDiaBR(deStr || hoje);
    const ate = fimDiaBR(ateStr || hoje);

    // Filtro por usuário (funcionário só enxerga os próprios pedidos)
    let usuarioIdFiltro: string | null = null;
    if (user.papel === 'FUNCIONARIO') {
      usuarioIdFiltro = user.id;
    } else if (paramUsuarioId) {
      usuarioIdFiltro = paramUsuarioId;
    }

    const where: any = { adegaId, createdAt: { gte: de, lte: ate } };
    if (usuarioIdFiltro) where.usuarioId = usuarioIdFiltro;

    const pedidos = await prisma.pedido.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        usuario: { select: { id: true, nome: true } },
        movimentacoes: {
          include: {
            produto: { select: { nome: true } },
            unidadeVenda: { select: { nome: true } },
          },
        },
      },
    });

    let totalVendido = 0;
    const pedidosOut = pedidos.map((p: any) => {
      totalVendido += p.total ?? 0;
      const itens = (p.movimentacoes ?? []).map((m: any) => ({
        produtoNome: m.produto?.nome ?? '',
        quantidadeVenda: m.quantidadeVenda,
        unidadeVendaNome: m.unidadeVenda?.nome ?? null,
        observacao: m.observacao ?? null,
      }));
      return {
        id: p.id,
        total: p.total ?? 0,
        formaPagamento: p.formaPagamento,
        valorRecebido: p.valorRecebido ?? null,
        troco: calcularTroco(p.total ?? 0, p.valorRecebido),
        usuarioNome: p.usuario?.nome ?? '',
        createdAt: p.createdAt,
        itens,
      };
    });

    // Vendas lançadas manualmente no histórico (sem pedido) também entram no caixa
    const whereAvulsas: any = { adegaId, tipo: 'VENDA', pedidoId: null, createdAt: { gte: de, lte: ate } };
    if (usuarioIdFiltro) whereAvulsas.usuarioId = usuarioIdFiltro;
    const avulsas = await prisma.movimentacao.findMany({
      where: whereAvulsas,
      orderBy: { createdAt: 'desc' },
      include: {
        produto: { select: { nome: true } },
        usuario: { select: { id: true, nome: true } },
        unidadeVenda: { select: { nome: true, preco: true, fator: true } },
      },
    });

    for (const m of avulsas as any[]) {
      const fator = m.unidadeVenda?.fator ?? 1;
      const qtd = m.quantidadeVenda ?? (fator ? (m.quantidadeBase ?? 0) / fator : 0);
      const valor = Math.round((m.unidadeVenda?.preco ?? 0) * qtd * 100) / 100;
      totalVendido += valor;
      pedidosOut.push({
        id: m.id,
        total: valor,
        usuarioNome: m.usuario?.nome ?? '',
        createdAt: m.createdAt,
        avulsa: true,
        formaPagamento: 'DINHEIRO',
        itens: [
          {
            produtoNome: m.produto?.nome ?? '',
            quantidadeVenda: qtd,
            unidadeVendaNome: m.unidadeVenda?.nome ?? null,
            observacao: m.observacao ?? null,
          },
        ],
      } as any);
    }

    pedidosOut.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    totalVendido = Math.round(totalVendido * 100) / 100;

    // Usuários da adega para popular o filtro
    let usuarios: any[] = [];
    if (user.papel !== 'FUNCIONARIO') {
      const us = await prisma.user.findMany({
        where: { adegaId },
        select: { id: true, nome: true, papel: true },
        orderBy: [{ papel: 'asc' }, { nome: 'asc' }],
      });
      usuarios = (us ?? []).map((u: any) => ({ id: u.id, nome: u.nome, papel: u.papel }));
    }

    return NextResponse.json({
      pedidos: pedidosOut,
      totalVendido,
      contagem: pedidosOut.length,
      usuarios,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
