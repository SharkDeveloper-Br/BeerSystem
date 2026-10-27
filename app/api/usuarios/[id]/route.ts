export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    const sUser = (session as any)?.user;
    if (!sUser || !['DONO', 'ADEGA'].includes(sUser?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }
    const body = await req.json();
    const target = await prisma.user.findUnique({ where: { id: params?.id } });
    if (!target) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });

    const data: any = {};

    if (sUser.papel === 'ADEGA') {
      // Adega só gerencia funcionários da própria loja
      if (target.papel !== 'FUNCIONARIO' || target.adegaId !== sUser.adegaId) {
        return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
      }
      if (body?.nome !== undefined) data.nome = body.nome;
      if (body?.ativo !== undefined) data.ativo = body.ativo;
      if (body?.password) data.senha = await bcrypt.hash(body.password, 10);
    } else {
      // DONO
      if (body?.nome !== undefined) data.nome = body.nome;
      if (body?.email !== undefined) data.email = body.email;
      if (body?.papel !== undefined) data.papel = body.papel;
      if (body?.ativo !== undefined) data.ativo = body.ativo;
      if (body?.adegaId !== undefined) data.adegaId = body.adegaId || null;
      if (body?.password) data.senha = await bcrypt.hash(body.password, 10);

      // Impedir que o último DONO ativo seja rebaixado ou desativado
      if (target.papel === 'DONO') {
        const rebaixando = body?.papel !== undefined && body.papel !== 'DONO';
        const desativando = body?.ativo !== undefined && body.ativo === false;
        if (rebaixando || desativando) {
          const outrosDonosAtivos = await prisma.user.count({
            where: { papel: 'DONO', ativo: true, id: { not: target.id } },
          });
          if (outrosDonosAtivos === 0) {
            return NextResponse.json(
              { error: 'Não é possível rebaixar ou desativar o único Dono ativo do sistema.' },
              { status: 400 }
            );
          }
        }
      }
    }

    const user = await prisma.user.update({
      where: { id: params?.id },
      data,
      select: { id: true, nome: true, email: true, papel: true, ativo: true, adegaId: true },
    });
    return NextResponse.json(user);
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    const sUser = (session as any)?.user;
    if (!sUser || !['DONO', 'ADEGA'].includes(sUser?.papel)) {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
    }

    const target = await prisma.user.findUnique({ where: { id: params?.id } });
    if (!target) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });

    // Impedir auto-exclusão
    if (target.id === sUser?.id) {
      return NextResponse.json({ error: 'Você não pode excluir seu próprio usuário' }, { status: 400 });
    }

    if (sUser.papel === 'ADEGA') {
      // Adega só exclui funcionários da própria loja
      if (target.papel !== 'FUNCIONARIO' || target.adegaId !== sUser.adegaId) {
        return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
      }
    } else if (target.papel === 'DONO') {
      // Impedir excluir o último DONO
      const donoCount = await prisma.user.count({ where: { papel: 'DONO' } });
      if (donoCount <= 1) {
        return NextResponse.json({ error: 'Não é possível excluir o único Dono do sistema' }, { status: 400 });
      }
    }

    // Verificar vínculos (movimentações/pedidos) — FK não permite exclusão
    const [movCount, pedCount] = await Promise.all([
      prisma.movimentacao.count({ where: { usuarioId: params?.id } }),
      prisma.pedido.count({ where: { usuarioId: params?.id } }),
    ]);
    if (movCount > 0 || pedCount > 0) {
      return NextResponse.json(
        {
          error:
            'Este usuário possui histórico de movimentações/vendas e não pode ser excluído. Você pode desativá-lo em vez de excluir.',
        },
        { status: 409 }
      );
    }

    await prisma.user.delete({ where: { id: params?.id } });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message ?? 'Erro' }, { status: 500 });
  }
}
