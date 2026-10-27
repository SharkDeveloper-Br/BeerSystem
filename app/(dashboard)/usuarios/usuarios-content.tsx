'use client';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Users, Plus, Edit, Loader2, UserCheck, UserX, Trash2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';

interface User {
  id: string;
  nome: string;
  email: string;
  papel: string;
  ativo: boolean;
  adegaId?: string | null;
  adega?: { nome: string } | null;
  createdAt: string;
}

interface Adega {
  id: string;
  nome: string;
}

export default function UsuariosContent() {
  const { data: session, status } = useSession() || {};
  const meuPapel = (session?.user as any)?.papel ?? '';
  const meuId = (session?.user as any)?.id ?? '';
  const isDono = meuPapel === 'DONO';

  const [users, setUsers] = useState<User[]>([]);
  const [adegas, setAdegas] = useState<Adega[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [deletingLoad, setDeletingLoad] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [papel, setPapel] = useState<'DONO' | 'ADEGA' | 'FUNCIONARIO'>('FUNCIONARIO');
  const [adegaId, setAdegaId] = useState('');

  const loadData = async () => {
    try {
      const reqs: Promise<any>[] = [fetch('/api/usuarios').then((r) => r.json())];
      if (isDono) reqs.push(fetch('/api/adegas').then((r) => r.json()));
      const [uData, aData] = await Promise.all(reqs);
      setUsers(Array.isArray(uData) ? uData : []);
      if (isDono) setAdegas(Array.isArray(aData) ? aData : []);
    } catch {
      toast.error('Erro ao carregar');
    }
    setLoading(false);
  };

  useEffect(() => {
    if (status === 'authenticated') loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const openCreate = () => {
    setEditing(null);
    setNome('');
    setEmail('');
    setPassword('');
    setPapel(isDono ? 'FUNCIONARIO' : 'FUNCIONARIO');
    setAdegaId('');
    setDialogOpen(true);
  };
  const openEdit = (u: User) => {
    setEditing(u);
    setNome(u?.nome ?? '');
    setEmail(u?.email ?? '');
    setPassword('');
    setPapel((u?.papel as any) ?? 'FUNCIONARIO');
    setAdegaId(u?.adegaId ?? '');
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!nome || (isDono && !email && !editing)) {
      toast.error('Preencha os dados obrigatórios');
      return;
    }
    if (!editing && !email) {
      toast.error('Informe o email');
      return;
    }
    if (!editing && !password) {
      toast.error('Senha obrigatória para novo usuário');
      return;
    }
    // DONO criando ADEGA/FUNCIONARIO precisa de adega
    if (isDono && !editing && papel !== 'DONO' && !adegaId) {
      toast.error('Selecione a adega deste usuário');
      return;
    }
    setSubmitting(true);
    try {
      if (editing) {
        const body: any = { nome };
        if (isDono) {
          body.email = email;
          body.papel = papel;
          body.adegaId = papel === 'DONO' ? null : adegaId;
        }
        if (password) body.password = password;
        const res = await fetch(`/api/usuarios/${editing.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error((await res.json())?.error ?? 'Erro');
        toast.success('Usuário atualizado');
      } else {
        const body: any = { nome, email, password };
        if (isDono) {
          body.papel = papel;
          if (papel !== 'DONO') body.adegaId = adegaId;
        }
        const res = await fetch('/api/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error((await res.json())?.error ?? 'Erro');
        toast.success('Usuário criado');
      }
      setDialogOpen(false);
      loadData();
    } catch (err: any) {
      toast.error(err?.message ?? 'Erro');
    }
    setSubmitting(false);
  };

  const toggleAtivo = async (u: User) => {
    try {
      await fetch(`/api/usuarios/${u?.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: !u?.ativo }),
      });
      toast.success(u?.ativo ? 'Usuário desativado' : 'Usuário ativado');
      loadData();
    } catch {
      toast.error('Erro');
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeletingLoad(true);
    try {
      const res = await fetch(`/api/usuarios/${deleting.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json())?.error ?? 'Erro');
      toast.success('Usuário excluído');
      setDeleting(null);
      loadData();
    } catch (err: any) {
      toast.error(err?.message ?? 'Erro ao excluir');
    }
    setDeletingLoad(false);
  };

  const papelColors: Record<string, string> = {
    DONO: 'bg-primary/10 text-primary border-primary/30',
    ADEGA: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    FUNCIONARIO: 'bg-green-500/10 text-green-400 border-green-500/30',
  };

  if (loading || status === 'loading') {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight flex items-center gap-2">
            <Users className="h-7 w-7 text-primary" /> {isDono ? 'Usuários' : 'Funcionários'}
          </h1>
          <p className="text-muted-foreground mt-1">
            {isDono ? 'Gerencie os usuários do sistema' : 'Gerencie os funcionários da sua adega'}
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4 mr-2" /> {isDono ? 'Novo Usuário' : 'Novo Funcionário'}
        </Button>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Nome</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground hidden sm:table-cell">Email</th>
                  <th className="text-center py-3 px-2 font-medium text-muted-foreground">Papel</th>
                  {isDono && (
                    <th className="text-left py-3 px-2 font-medium text-muted-foreground hidden md:table-cell">Adega</th>
                  )}
                  <th className="text-center py-3 px-2 font-medium text-muted-foreground">Status</th>
                  <th className="text-right py-3 px-2 font-medium text-muted-foreground">Ações</th>
                </tr>
              </thead>
              <tbody>
                {(users ?? []).map((u: User) => (
                  <tr key={u?.id} className="border-b border-border/50 hover:bg-accent/30 transition-colors">
                    <td className="py-3 px-2 font-medium">{u?.nome ?? ''}</td>
                    <td className="py-3 px-2 text-muted-foreground hidden sm:table-cell">
                      <span suppressHydrationWarning>{u?.email ?? ''}</span>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className={`inline-flex px-2 py-1 rounded-md text-xs font-medium border ${papelColors[u?.papel ?? ''] ?? ''}`}>
                        {u?.papel === 'FUNCIONARIO' ? 'Funcionário' : u?.papel === 'ADEGA' ? 'Adega' : 'Dono'}
                      </span>
                    </td>
                    {isDono && (
                      <td className="py-3 px-2 text-muted-foreground hidden md:table-cell">{u?.adega?.nome ?? '—'}</td>
                    )}
                    <td className="py-3 px-2 text-center">
                      <Badge variant={u?.ativo ? 'secondary' : 'destructive'} className="text-xs">
                        {u?.ativo ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </td>
                    <td className="py-3 px-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(u)}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => toggleAtivo(u)}>
                          {u?.ativo ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                        </Button>
                        {u?.id !== meuId && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleting(u)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(users?.length ?? 0) === 0 && (
              <p className="text-center text-muted-foreground py-8">Nenhum usuário encontrado</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Editar' : 'Novo'} {isDono ? 'Usuário' : 'Funcionário'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo" />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@exemplo.com"
                disabled={!!editing && !isDono}
              />
            </div>
            <div className="space-y-2">
              <Label>{editing ? 'Nova Senha (deixe vazio para manter)' : 'Senha'}</Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            {isDono && (
              <>
                <div className="space-y-2">
                  <Label>Papel</Label>
                  <div className="flex gap-2">
                    {(['DONO', 'ADEGA', 'FUNCIONARIO'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`px-3 py-2 rounded-lg text-sm font-medium border transition-all ${
                          papel === p ? 'border-primary bg-primary/10 text-primary' : 'border-border'
                        }`}
                        onClick={() => setPapel(p)}
                      >
                        {p === 'FUNCIONARIO' ? 'Funcionário' : p === 'ADEGA' ? 'Adega' : 'Dono'}
                      </button>
                    ))}
                  </div>
                </div>
                {papel !== 'DONO' && (
                  <div className="space-y-2">
                    <Label>Adega</Label>
                    <select
                      value={adegaId}
                      onChange={(e) => setAdegaId(e.target.value)}
                      className="h-10 w-full px-3 rounded-md border border-input bg-background text-sm"
                    >
                      <option value="">Selecione a adega...</option>
                      {adegas.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}

            {!isDono && (
              <p className="text-xs text-muted-foreground">
                O funcionário será vinculado automaticamente à sua adega.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {editing ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir <strong>{deleting?.nome}</strong>? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingLoad}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={deletingLoad}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingLoad ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
