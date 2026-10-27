export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const sUser = (session as any)?.user;
    const papelAtual = sUser?.papel;
    const body = await req.json();
    const { email, password, nome, papel, adegaId } = body;
    if (!email || !password || !nome) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 });
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: 'Não foi possível criar a conta. Verifique os dados informados.' }, { status: 400 });
    }

    let assignedPapel = 'FUNCIONARIO';
    let assignedAdegaId: string | null = null;
    let assignedAtivo = true;

    if (papelAtual === 'DONO') {
      assignedPapel = papel ?? 'FUNCIONARIO';
      // DONO define a adega para ADEGA/FUNCIONARIO; DONO não tem adega
      assignedAdegaId = assignedPapel === 'DONO' ? null : (adegaId ?? null);
      if (assignedPapel !== 'DONO' && !assignedAdegaId) {
        return NextResponse.json({ error: 'Selecione a adega deste usuário' }, { status: 400 });
      }
    } else if (papelAtual === 'ADEGA') {
      // Adega só cria funcionários da própria loja
      assignedPapel = 'FUNCIONARIO';
      assignedAdegaId = sUser?.adegaId ?? null;
      if (!assignedAdegaId) {
        return NextResponse.json({ error: 'Sua conta não está vinculada a uma adega' }, { status: 400 });
      }
    } else {
      // Auto-cadastro sem sessão: cria um funcionário PENDENTE (inativo e sem adega).
      // A conta não consegue acessar até um DONO/ADEGA ativar e vincular a uma loja.
      assignedPapel = 'FUNCIONARIO';
      assignedAdegaId = null;
      assignedAtivo = false;
    }

    const hash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        senha: hash,
        nome,
        papel: assignedPapel as any,
        adegaId: assignedAdegaId,
        ativo: assignedAtivo,
      },
    });
    return NextResponse.json({ id: user.id, nome: user.nome, email: user.email, papel: user.papel });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro interno' }, { status: 500 });
  }
}
