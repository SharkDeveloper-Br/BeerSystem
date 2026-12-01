import { DefaultSession, DefaultUser } from 'next-auth';
import { JWT } from 'next-auth/jwt';

declare module 'next-auth' {
  interface Session extends DefaultSession {
    user: {
      id: string;
      role?: string;
      papel?: string;
      nome?: string;
      adegaId?: string | null;
      adegaNome?: string | null;
      primeiroAcesso?: boolean;
    } & DefaultSession['user'];
  }

  interface User extends DefaultUser {
    id: string;
    role?: string;
    papel?: string;
    nome?: string;
    adegaId?: string | null;
    adegaNome?: string | null;
    primeiroAcesso?: boolean;
    // Mirror any fields added to Session['user'] above
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    role?: string;
    papel?: string;
    nome?: string;
    adegaId?: string | null;
    adegaNome?: string | null;
    primeiroAcesso?: boolean;
    bloqueado?: boolean;
  }
}

export {};
