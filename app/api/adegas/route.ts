export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const user = (session as any).user as any;
    // DONO vê todas; ADEGA vê apenas a sua
    const where: any = {};
    if (user.papel === 'ADEGA') where.id = user.adegaId ?? '__none__';
    else if (user.papel === 'FUNCIONARIO') return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    const adegas = await prisma.adega.findMany({
      where,
      include: { _count: { select: { usuarios: true } } },
      orderBy: { nome: 'asc' },
    });
    return NextResponse.json(adegas);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user || ((session as any).user as any)?.papel !== 'DONO') {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const body = await req.json();
    const { nome, primeiroAcesso } = body;
    if (!nome?.trim()) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 });
    const adega = await prisma.adega.create({
      data: {
        nome: nome.trim(),
        primeiroAcesso: primeiroAcesso === undefined ? true : !!primeiroAcesso,
      },
    });
    return NextResponse.json(adega);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
