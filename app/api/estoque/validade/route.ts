export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { lotesEmAlerta, diaValidade } from '@/lib/estoque';
import { hojeBR } from '@/lib/datas';

// GET /api/estoque/validade?adegaId= -> lotes com saldo vencidos ou vencendo em até 30 dias
export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const user = (session as any)?.user;
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const adegaId = user.papel === 'DONO' ? new URL(req.url).searchParams.get('adegaId') : user.adegaId;
    if (!adegaId) return NextResponse.json({ error: 'Selecione a adega' }, { status: 400 });

    const hoje = hojeBR();
    const lotes = await lotesEmAlerta(adegaId, hoje);
    if (lotes.length === 0) return NextResponse.json({ lotes: [], vencidos: 0, vencendo: 0 });

    const produtos = await prisma.produto.findMany({
      where: { id: { in: Array.from(new Set(lotes.map((l) => l.produtoId))) } },
      select: { id: true, nome: true, unidadeBase: true, volumeEmbalagem: true },
    });
    const pMap = new Map(produtos.map((p) => [p.id, p]));
    const hojeMs = new Date(hoje + 'T00:00:00Z').getTime();
    const out = lotes
      .map((l) => {
        const p = pMap.get(l.produtoId);
        const dias = Math.round((l.validade!.getTime() - hojeMs) / 86400000);
        return {
          loteId: l.id,
          produtoId: l.produtoId,
          produtoNome: p?.nome ?? '',
          unidadeBase: p?.unidadeBase ?? 'UN',
          volumeEmbalagem: p?.volumeEmbalagem ?? 0,
          saldo: l.saldo,
          validade: diaValidade(l.validade!),
          dias,
          vencido: dias < 0,
        };
      })
      .sort((a, b) => a.dias - b.dias);
    const vencidos = out.filter((l) => l.vencido).length;
    return NextResponse.json({ lotes: out, vencidos, vencendo: out.length - vencidos });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
