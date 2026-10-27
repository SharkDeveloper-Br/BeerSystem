export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const user = (session as any)?.user;
    if (!user || !['DONO', 'ADEGA'].includes(user?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const where: any = {};
    if (user.papel === 'ADEGA') {
      // Adega vê apenas seus funcionários
      where.adegaId = user.adegaId ?? '__none__';
      where.papel = 'FUNCIONARIO';
    }
    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        nome: true,
        email: true,
        papel: true,
        ativo: true,
        adegaId: true,
        adega: { select: { nome: true } },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(users);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
