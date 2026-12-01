export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user || ((session as any).user as any)?.papel !== 'DONO') {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const { nome } = await req.json();
    const cat = await prisma.categoria.update({ where: { id: params?.id }, data: { nome } });
    return NextResponse.json(cat);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user || ((session as any).user as any)?.papel !== 'DONO') {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const id = params?.id;
    if (id === 'nao-classificado') {
      return NextResponse.json({ error: 'Não é possível excluir a categoria padrão' }, { status: 400 });
    }
    await prisma.$transaction(async (tx: any) => {
      await tx.produto.updateMany({
        where: { categoriaId: id },
        data: { categoriaId: 'nao-classificado' },
      });
      await tx.categoria.delete({ where: { id } });
    });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
