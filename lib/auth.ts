import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { loginBloqueado, registrarLogin } from '@/lib/limite-login';

async function checarLogin(email: string, password: string) {
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.ativo) return null;
    // Bloqueia login se a adega vinculada estiver desativada
    if (user.adegaId) {
      const adega = await prisma.adega.findUnique({
        where: { id: user.adegaId },
        select: { ativo: true },
      });
      if (!adega?.ativo) return null;
    }
    const isValid = await bcrypt.compare(password, user.senha);
    if (!isValid) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.nome,
      papel: user.papel,
      adegaId: user.adegaId ?? null,
    } as any;
  } catch {
    return null;
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Senha', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }
        // Mensagem lida pelo login-form
        if (loginBloqueado(credentials.email)) throw new Error('BLOQUEADO');
        const user = await checarLogin(credentials.email, credentials.password);
        registrarLogin(credentials.email, !!user);
        return user;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }: any) {
      if (user) {
        token.id = user.id;
        token.papel = user.papel;
        token.nome = user.name;
        token.adegaId = user.adegaId ?? null;
      }
      // Relê do banco a cada request: desativar usuário/adega ou trocar papel vale na hora,
      // não só quando o token de 30 dias expira.
      if (token.id) {
        const atual = await prisma.user.findUnique({
          where: { id: token.id },
          select: { ativo: true, papel: true, adegaId: true, adega: { select: { ativo: true, nome: true, primeiroAcesso: true } } },
        });
        token.bloqueado = !atual?.ativo || (!!atual.adega && !atual.adega.ativo);
        token.papel = atual?.papel;
        token.adegaId = atual?.adegaId ?? null;
        token.adegaNome = atual?.adega?.nome ?? null;
        token.primeiroAcesso = atual?.adega?.primeiroAcesso ?? false;
      }
      return token;
    },
    async session({ session, token }: any) {
      // Sem user, toda API responde 401 e o middleware manda pro login
      if (token.bloqueado) return { ...session, user: undefined };
      if (session?.user) {
        session.user.id = token.id as string;
        session.user.papel = token.papel as string;
        session.user.nome = token.nome as string;
        session.user.adegaId = (token.adegaId as string) ?? null;
        session.user.adegaNome = token.adegaNome ?? null;
        session.user.primeiroAcesso = token.primeiroAcesso ?? false;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
  secret: process.env.NEXTAUTH_SECRET,
};
