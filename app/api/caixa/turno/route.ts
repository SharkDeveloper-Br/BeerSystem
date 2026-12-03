export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { normalizarPreco } from '@/lib/validacao';
import {
  calcularEsperado, calcularDiferenca, temDiferenca, validarJustificativa, MOTIVOS, type Forma, type PorForma,
} from '@/lib/caixa';

// GET   /api/caixa/turno?adegaId=  -> turno aberto + últimos fechados
// POST  { adegaId?, saldoInicial }  -> abre turno
// PATCH { adegaId?, contado: { DINHEIRO, PIX, CARTAO } } -> conta: FECHADO se bateu, CONFERENCIA se não
// PATCH { adegaId?, acao: 'justificar', motivo, justificativa } -> CONFERENCIA -> FECHADO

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
  status: t.status,
  abertoPor: t.abertoPor?.nome ?? '',
  fechadoPor: t.fechadoPor?.nome ?? null,
  motivo: t.motivo ? MOTIVOS[t.motivo] ?? t.motivo : null,
  justificativa: t.justificativa ?? null,
  justificadoPor: t.justificadoPor?.nome ?? null,
  justificadoEm: t.justificadoEm ?? null,
  ...(t.fechadoEm
    ? (() => {
        const esperado = { DINHEIRO: t.esperadoDinheiro, PIX: t.esperadoPix, CARTAO: t.esperadoCartao };
        const contado = { DINHEIRO: t.contadoDinheiro, PIX: t.contadoPix, CARTAO: t.contadoCartao };
        return { esperado, contado, diferenca: calcularDiferenca(esperado, contado) };
      })()
    : {}),
});

const incluirNomes = {
  abertoPor: { select: { nome: true } },
  fechadoPor: { select: { nome: true } },
  justificadoPor: { select: { nome: true } },
};
// Turno que ainda trava a adega: aberto ou esperando justificativa
const naoFechado = { status: { not: 'FECHADO' as const } };

export async function GET(req: Request) {
  try {
    const ctx = await contexto(new URL(req.url).searchParams.get('adegaId'));
    if (ctx.erro) return ctx.erro;
    const { user, adegaId } = ctx;
    const aberto = await prisma.turno.findFirst({ where: { adegaId, ...naoFechado }, include: incluirNomes });
    const fechados = await prisma.turno.findMany({
      where: { adegaId, status: 'FECHADO' },
      orderBy: { fechadoEm: 'desc' },
      take: 10,
      include: incluirNomes,
    });
    let abertoOut: any = null;
    if (aberto) {
      abertoOut = turnoOut(aberto);
      // Contagem cega: funcionário não vê o esperado antes de contar a gaveta
      if (aberto.status === 'ABERTO' && user.papel !== 'FUNCIONARIO') {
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
      const jaAberto = await tx.turno.findFirst({ where: { adegaId, ...naoFechado } });
      if (jaAberto) return null;
      return tx.turno.create({
        data: { adegaId, abertoPorId: user.id, saldoInicial: saldo.data },
        include: incluirNomes,
      });
    }, { isolationLevel: 'Serializable' });
    if (!turno) return NextResponse.json({ error: 'Já existe um turno aberto ou esperando justificativa nesta adega' }, { status: 409 });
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

    if (body?.acao === 'justificar') {
      const erro = validarJustificativa(body?.motivo, body?.justificativa);
      if (erro) return NextResponse.json({ error: erro }, { status: 400 });
      const emConf = await prisma.turno.findFirst({ where: { adegaId, status: 'CONFERENCIA' } });
      if (!emConf) return NextResponse.json({ error: 'Nenhum turno esperando justificativa' }, { status: 409 });
      const j = await prisma.turno.updateMany({
        where: { id: emConf.id, status: 'CONFERENCIA' },
        data: {
          status: 'FECHADO',
          motivo: body.motivo,
          justificativa: String(body.justificativa).trim(),
          justificadoPorId: user.id,
          justificadoEm: new Date(),
        },
      });
      if (j.count === 0) return NextResponse.json({ error: 'Este turno já foi justificado' }, { status: 409 });
      const t = await prisma.turno.findUnique({ where: { id: emConf.id }, include: incluirNomes });
      return NextResponse.json(turnoOut(t));
    }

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

    const aberto = await prisma.turno.findFirst({ where: { adegaId, status: 'ABERTO' } });
    if (!aberto) return NextResponse.json({ error: 'Nenhum turno aberto para contar' }, { status: 409 });

    const fechadoEm = new Date();
    const esperado = await esperadoDoTurno(prisma, adegaId, aberto.saldoInicial, aberto.abertoEm, fechadoEm);
    const bateu = !temDiferenca(calcularDiferenca(esperado, contado));
    // updateMany com status ABERTO: se alguém contou antes, não sobrescreve (valor contado não muda depois)
    const r = await prisma.turno.updateMany({
      where: { id: aberto.id, status: 'ABERTO' },
      data: {
        status: bateu ? 'FECHADO' : 'CONFERENCIA',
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
    if (r.count === 0) return NextResponse.json({ error: 'Este turno já foi contado' }, { status: 409 });
    const fechado = await prisma.turno.findUnique({ where: { id: aberto.id }, include: incluirNomes });
    return NextResponse.json(turnoOut(fechado));
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
