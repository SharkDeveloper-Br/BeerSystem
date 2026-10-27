'use client';
import { useState, useEffect } from 'react';
import { Store, Plus, Edit, Loader2, Power, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';

interface Adega {
  id: string;
  nome: string;
  ativo: boolean;
  primeiroAcesso: boolean;
  _count?: { usuarios: number };
}

export default function AdegasContent() {
  const [adegas, setAdegas] = useState<Adega[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [primeiroAcesso, setPrimeiroAcesso] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await fetch('/api/adegas').then((r) => r.json());
      setAdegas(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Erro ao carregar adegas');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setEditId(null);
    setNome('');
    setPrimeiroAcesso(true);
    setDialogOpen(true);
  }

  function openEdit(a: Adega) {
    setEditId(a.id);
    setNome(a.nome);
    setPrimeiroAcesso(a.primeiroAcesso);
    setDialogOpen(true);
  }

  async function save() {
    if (!nome.trim()) {
      toast.error('Informe o nome da adega');
      return;
    }
    setSaving(true);
    try {
      const payload = { nome: nome.trim(), primeiroAcesso };
      const res = editId
        ? await fetch(`/api/adegas/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetch('/api/adegas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? 'Erro ao salvar');
      }
      toast.success(editId ? 'Adega atualizada' : 'Adega criada');
      setDialogOpen(false);
      load();
    } catch (e: any) {
      toast.error(e?.message ?? 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  async function toggleAtivo(a: Adega) {
    try {
      const res = await fetch(`/api/adegas/${a.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: !a.ativo }),
      });
      if (!res.ok) throw new Error();
      load();
    } catch {
      toast.error('Erro ao alterar status');
    }
  }

  if (loading) {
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
            <Store className="h-7 w-7 text-primary" /> Adegas
          </h1>
          <p className="text-muted-foreground mt-1">Cadastre e gerencie as lojas (adegas) do sistema.</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="w-4 h-4 mr-2" /> Nova Adega
        </Button>
      </div>

      {adegas.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            <Store className="h-10 w-10 mx-auto mb-3 opacity-40" />
            Nenhuma adega cadastrada ainda.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {adegas.map((a) => (
            <Card key={a.id} className={a.ativo ? '' : 'opacity-60'}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-lg">{a.nome}</CardTitle>
                  {a.ativo ? (
                    <Badge className="bg-emerald-600">Ativa</Badge>
                  ) : (
                    <Badge variant="secondary">Inativa</Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border bg-muted/40">
                    {a._count?.usuarios ?? 0} usuário(s)
                  </span>
                  {a.primeiroAcesso && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-500/40 text-amber-400 bg-amber-500/10">
                      <Sparkles className="h-3 w-3" /> Primeiro acesso pendente
                    </span>
                  )}
                </div>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => openEdit(a)}>
                    <Edit className="h-3.5 w-3.5 mr-1" /> Editar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggleAtivo(a)}>
                    <Power className="h-3.5 w-3.5 mr-1" /> {a.ativo ? 'Desativar' : 'Ativar'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editId ? 'Editar Adega' : 'Nova Adega'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome da adega</Label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Adega Centro" />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label className="text-sm">Primeiro acesso</Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Quando ativo, a adega monta o estoque inicial escolhendo do catálogo ao entrar.
                </p>
              </div>
              <Switch checked={primeiroAcesso} onCheckedChange={setPrimeiroAcesso} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editId ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
