import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

export default withAuth(
  function middleware(req) {
    const token = req.nextauth?.token as any;
    const path = req.nextUrl?.pathname ?? '';
    const papel = token?.papel ?? '';

    // Rotas exclusivas do DONO
    if (path?.startsWith('/adegas') && papel !== 'DONO') {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    // Gestão de usuários: DONO (todos) e ADEGA (seus funcionários)
    if (path?.startsWith('/usuarios') && !['DONO', 'ADEGA'].includes(papel)) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    // Onboarding (primeiro acesso): apenas ADEGA
    if (path?.startsWith('/onboarding') && papel !== 'ADEGA') {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    // Rotas de DONO e ADEGA
    if (path?.startsWith('/categorias') && !['DONO', 'ADEGA'].includes(papel)) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    if (path?.startsWith('/produtos') && !['DONO', 'ADEGA'].includes(papel)) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
    if (path?.startsWith('/combos') && !['DONO', 'ADEGA'].includes(papel)) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }

    // Rotas de FUNCIONARIO: vendas, caixa e histórico
    if (papel === 'FUNCIONARIO') {
      const allowed = ['/dashboard', '/vendas', '/caixa', '/api'];
      const isAllowed = allowed.some((p: string) => path?.startsWith(p));
      if (!isAllowed) {
        return NextResponse.redirect(new URL('/vendas', req.url));
      }
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token && !token.bloqueado,
    },
  }
);

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/vendas/:path*',
    '/estoque/:path*',
    '/produtos/:path*',
    '/combos/:path*',
    '/categorias/:path*',
    '/usuarios/:path*',
    '/movimentacoes/:path*',
    '/adegas/:path*',
    '/onboarding/:path*',
    '/caixa/:path*',
  ],
};
