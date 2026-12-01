import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const session = await getServerSession(authOptions);
  if (session?.user) {
    const papel = (session.user as any)?.papel;
    if (papel === 'FUNCIONARIO') {
      redirect('/vendas');
    }
    redirect('/dashboard');
  }
  redirect('/login');
}
