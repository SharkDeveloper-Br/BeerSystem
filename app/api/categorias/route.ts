export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    // Garante que a categoria padrão existe
    await prisma.categoria.upsert({
      where: { id: 'nao-classificado' },
      update: {},
      create: { id: 'nao-classificado', nome: 'Não Classificado' },
    });
    const categorias = await prisma.categoria.findMany({
      orderBy: { nome: 'asc' },
      include: { _count: { select: { produtos: true } } },
    });
    return NextResponse.json(categorias);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(session as any)?.user || !['DONO', 'ADEGA'].includes(((session as any).user as any)?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const { nome } = await req.json();
    if (!nome) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 });
    const cat = await prisma.categoria.create({ data: { nome } });
    return NextResponse.json(cat);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
