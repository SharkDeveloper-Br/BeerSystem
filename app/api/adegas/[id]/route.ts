export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    const user = (session as any)?.user;
    if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const body = await req.json();
    const { nome, ativo, primeiroAcesso } = body;

    // ADEGA só pode encerrar o próprio primeiro acesso (onboarding)
    if (user.papel === 'ADEGA') {
      if (params?.id !== user.adegaId) {
        return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
      }
      const adega = await prisma.adega.update({
        where: { id: params?.id },
        data: { ...(primeiroAcesso !== undefined && { primeiroAcesso: !!primeiroAcesso }) },
      });
      return NextResponse.json(adega);
    }

    if (user.papel !== 'DONO') return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    const adega = await prisma.adega.update({
      where: { id: params?.id },
      data: {
        ...(nome !== undefined && { nome }),
        ...(ativo !== undefined && { ativo: !!ativo }),
        ...(primeiroAcesso !== undefined && { primeiroAcesso: !!primeiroAcesso }),
      },
    });
    return NextResponse.json(adega);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
