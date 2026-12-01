import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
import LoginForm from './login-form';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const session = await getServerSession(authOptions);
  if (session?.user) {
    const papel = (session.user as any)?.papel;
    if (papel === 'FUNCIONARIO') redirect('/vendas');
    redirect('/dashboard');
  }
  return <LoginForm />;
}
