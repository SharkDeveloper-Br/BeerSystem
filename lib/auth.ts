import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';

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
        try {
          const user = await prisma.user.findUnique({
            where: { email: credentials.email },
          });
          if (!user || !user.ativo) return null;
          // Bloqueia login se a adega vinculada estiver desativada
          if (user.adegaId) {
            const adega = await prisma.adega.findUnique({
              where: { id: user.adegaId },
              select: { ativo: true },
            });
            if (!adega?.ativo) return null;
          }
          const isValid = await bcrypt.compare(credentials.password, user.senha);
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
      return token;
    },
    async session({ session, token }: any) {
      if (session?.user) {
        session.user.id = token.id as string;
        session.user.papel = token.papel as string;
        session.user.nome = token.nome as string;
        session.user.adegaId = (token.adegaId as string) ?? null;
        // Carrega dados atuais da loja (primeiroAcesso pode mudar após onboarding)
        if (token.adegaId) {
          try {
            const adega = await prisma.adega.findUnique({
              where: { id: token.adegaId as string },
              select: { nome: true, primeiroAcesso: true, ativo: true },
            });
            session.user.adegaNome = adega?.nome ?? null;
            session.user.primeiroAcesso = adega?.primeiroAcesso ?? false;
          } catch {
            session.user.adegaNome = null;
            session.user.primeiroAcesso = false;
          }
        } else {
          session.user.adegaNome = null;
          session.user.primeiroAcesso = false;
        }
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
