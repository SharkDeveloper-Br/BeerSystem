export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { normalizarPreco } from '@/lib/validacao';
import { calcularEsperado, calcularDiferenca, type Forma, type PorForma } from '@/lib/caixa';

// GET   /api/caixa/turno?adegaId=  -> turno aberto + últimos fechados
// POST  { adegaId?, saldoInicial }  -> abre turno
// PATCH { adegaId?, contado: { DINHEIRO, PIX, CARTAO } } -> fecha turno

async function contexto(adegaIdParam: string | null | undefined) {
  const session = await getServerSession(authOptions);
  const user = (session as any)?.user;
  if (!user) return { erro: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) };
  const adegaId = user.papel === 'DONO' ? adegaIdParam || null : user.adegaId ?? null;
  if (!adegaId) return { erro: NextResponse.json({ error: 'Selecione a adega' }, { status: 400 }) };
  return { user, adegaId: adegaId as string };
}

// Vendas da adega no intervalo, por forma. Venda manual (sem pedido) conta como dinheiro.
async function esperadoDoTurno(db: any, adegaId: string, saldoInicial: number, de: Date, ate: Date): Promise<PorForma> {
  const createdAt = { gte: de, lte: ate };
  const pedidos = await db.pedido.groupBy({
    by: ['formaPagamento'],
    where: { adegaId, createdAt },
    _sum: { total: true },
  });
  const avulsas = await db.movimentacao.findMany({
    where: { adegaId, tipo: 'VENDA', pedidoId: null, createdAt },
    select: { quantidadeVenda: true, quantidadeBase: true, unidadeVenda: { select: { preco: true, fator: true } } },
  });
  const vendas: { forma: Forma; valor: number }[] = pedidos.map((p: any) => ({
    forma: p.formaPagamento,
    valor: p._sum.total ?? 0,
  }));
  for (const m of avulsas) {
    const fator = m.unidadeVenda?.fator || 1;
    const qtd = m.quantidadeVenda ?? (m.quantidadeBase ?? 0) / fator;
    vendas.push({ forma: 'DINHEIRO', valor: (m.unidadeVenda?.preco ?? 0) * qtd });
  }
  return calcularEsperado(saldoInicial, vendas);
}

const turnoOut = (t: any) => ({
  id: t.id,
  saldoInicial: t.saldoInicial,
  abertoEm: t.abertoEm,
  fechadoEm: t.fechadoEm,
  abertoPor: t.abertoPor?.nome ?? '',
  fechadoPor: t.fechadoPor?.nome ?? null,
  ...(t.fechadoEm
    ? (() => {
        const esperado = { DINHEIRO: t.esperadoDinheiro, PIX: t.esperadoPix, CARTAO: t.esperadoCartao };
        const contado = { DINHEIRO: t.contadoDinheiro, PIX: t.contadoPix, CARTAO: t.contadoCartao };
        return { esperado, contado, diferenca: calcularDiferenca(esperado, contado) };
      })()
    : {}),
});

const incluirNomes = { abertoPor: { select: { nome: true } }, fechadoPor: { select: { nome: true } } };

export async function GET(req: Request) {
  try {
    const ctx = await contexto(new URL(req.url).searchParams.get('adegaId'));
    if (ctx.erro) return ctx.erro;
    const { user, adegaId } = ctx;
    const aberto = await prisma.turno.findFirst({ where: { adegaId, fechadoEm: null }, include: incluirNomes });
    const fechados = await prisma.turno.findMany({
      where: { adegaId, fechadoEm: { not: null } },
      orderBy: { fechadoEm: 'desc' },
      take: 10,
      include: incluirNomes,
    });
    let abertoOut: any = null;
    if (aberto) {
      abertoOut = turnoOut(aberto);
      // Contagem cega: funcionário não vê o esperado antes de contar a gaveta
      if (user.papel !== 'FUNCIONARIO') {
        abertoOut.esperado = await esperadoDoTurno(prisma, adegaId, aberto.saldoInicial, aberto.abertoEm, new Date());
      }
    }
    return NextResponse.json({ aberto: abertoOut, fechados: fechados.map(turnoOut) });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const ctx = await contexto(body?.adegaId);
    if (ctx.erro) return ctx.erro;
    const { user, adegaId } = ctx;
    if (body?.saldoInicial === undefined || body?.saldoInicial === null || body?.saldoInicial === '') {
      return NextResponse.json({ error: 'Informe o saldo inicial' }, { status: 400 });
    }
    const saldo = normalizarPreco(body.saldoInicial, 'saldo inicial');
    if (!saldo.ok) return NextResponse.json({ error: saldo.error }, { status: saldo.status });

    // Serializable: dois cliques ao mesmo tempo não abrem dois turnos
    const turno = await prisma.$transaction(async (tx: any) => {
      const jaAberto = await tx.turno.findFirst({ where: { adegaId, fechadoEm: null } });
      if (jaAberto) return null;
      return tx.turno.create({
        data: { adegaId, abertoPorId: user.id, saldoInicial: saldo.data },
        include: incluirNomes,
      });
    }, { isolationLevel: 'Serializable' });
    if (!turno) return NextResponse.json({ error: 'Já existe um turno aberto nesta adega' }, { status: 409 });
    return NextResponse.json(turnoOut(turno));
  } catch (error: any) {
    if (String(error?.message).includes('could not serialize')) {
      return NextResponse.json({ error: 'Conflito. Tente de novo.' }, { status: 409 });
    }
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const ctx = await contexto(body?.adegaId);
    if (ctx.erro) return ctx.erro;
    const { user, adegaId } = ctx;

    const contado = {} as PorForma;
    for (const forma of ['DINHEIRO', 'PIX', 'CARTAO'] as Forma[]) {
      const v = body?.contado?.[forma];
      if (v === undefined || v === null || v === '') {
        return NextResponse.json({ error: `Informe o valor contado em ${forma.toLowerCase()}` }, { status: 400 });
      }
      const r = normalizarPreco(v, 'valor contado');
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      contado[forma] = r.data;
    }

    const aberto = await prisma.turno.findFirst({ where: { adegaId, fechadoEm: null } });
    if (!aberto) return NextResponse.json({ error: 'Nenhum turno aberto' }, { status: 409 });

    const fechadoEm = new Date();
    const esperado = await esperadoDoTurno(prisma, adegaId, aberto.saldoInicial, aberto.abertoEm, fechadoEm);
    // updateMany com fechadoEm null: se alguém fechou antes, não sobrescreve
    const r = await prisma.turno.updateMany({
      where: { id: aberto.id, fechadoEm: null },
      data: {
        fechadoEm,
        fechadoPorId: user.id,
        esperadoDinheiro: esperado.DINHEIRO,
        esperadoPix: esperado.PIX,
        esperadoCartao: esperado.CARTAO,
        contadoDinheiro: contado.DINHEIRO,
        contadoPix: contado.PIX,
        contadoCartao: contado.CARTAO,
      },
    });
    if (r.count === 0) return NextResponse.json({ error: 'Este turno já foi fechado' }, { status: 409 });
    const fechado = await prisma.turno.findUnique({ where: { id: aberto.id }, include: incluirNomes });
    return NextResponse.json(turnoOut(fechado));
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
