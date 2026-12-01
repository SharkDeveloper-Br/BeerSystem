'use client';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { FolderOpen, Plus, Edit, Trash2, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';

interface Categoria {
  id: string;
  nome: string;
  _count?: { produtos: number };
}

interface ProdutoSimples {
  id: string;
  nome: string;
  categoriaId: string;
}

export default function CategoriasContent() {
  const { status } = useSession() || {};
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Categoria | null>(null);
  const [nome, setNome] = useState('');
  const [produtosCategoria, setProdutosCategoria] = useState<ProdutoSimples[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const data = await fetch('/api/categorias').then(r => r.json());
      setCategorias(data ?? []);
    } catch { toast.error('Erro ao carregar'); }
    setLoading(false);
  };

  useEffect(() => { if (status === 'authenticated') loadData(); }, [status]);

  const openCreate = () => { setEditing(null); setNome(''); setProdutosCategoria([]); setDialogOpen(true); };
  const openEdit = async (c: Categoria) => {
    setEditing(c);
    setNome(c?.nome ?? '');
    if (c?.id && c?.id !== 'nao-classificado') {
      try {
        const prods = await fetch(`/api/produtos?categoriaId=${c.id}`).then(r => r.json());
        setProdutosCategoria(Array.isArray(prods) ? prods.map((p: any) => ({ id: p.id, nome: p.nome, categoriaId: p.categoriaId })) : []);
      } catch {
        setProdutosCategoria([]);
      }
    } else {
      setProdutosCategoria([]);
    }
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!nome) { toast.error('Nome obrigatório'); return; }
    setSubmitting(true);
    try {
      const url = editing ? `/api/categorias/${editing.id}` : '/api/categorias';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome }) });
      if (!res.ok) throw new Error((await res.json())?.error ?? 'Erro');
      toast.success(editing ? 'Categoria atualizada' : 'Categoria criada');
      setDialogOpen(false);
      loadData();
    } catch (err: any) { toast.error(err?.message ?? 'Erro'); }
    setSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir esta categoria?')) return;
    try {
      const res = await fetch(`/api/categorias/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json())?.error ?? 'Erro');
      toast.success('Categoria excluída');
      loadData();
    } catch (err: any) { toast.error(err?.message ?? 'Não é possível excluir (há produtos vinculados)'); }
  };

  if (loading || status === 'loading') {
    return <div className="flex items-center justify-center h-[60vh]"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">Categorias</h1>
          <p className="text-muted-foreground mt-1">Organize os produtos por categoria</p>
        </div>
        <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" /> Nova Categoria</Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(categorias ?? []).map((c: Categoria) => (
          <Card key={c?.id} className="hover:bg-accent/30 transition-colors">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <FolderOpen className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium">{c?.nome ?? ''}</p>
                    <p className="text-xs text-muted-foreground">{c?._count?.produtos ?? 0} produtos</p>
                  </div>
                </div>
                {c?.id !== 'nao-classificado' && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(c)}><Edit className="w-4 h-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(c?.id ?? '')}><Trash2 className="w-4 h-4" /></Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? 'Editar Categoria' : 'Nova Categoria'}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input value={nome} disabled={editing?.id === 'nao-classificado'} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNome(e.target.value)} placeholder="Ex: Destilados" />
            </div>
            {editing?.id !== 'nao-classificado' && produtosCategoria.length > 0 && (
              <div className="space-y-2">
                <Label>Produtos nesta categoria</Label>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {produtosCategoria.map((p) => (
                    <div key={p.id} className="flex items-center gap-2 p-2 rounded-lg border border-border">
                      <span className="flex-1 text-sm truncate">{p.nome}</span>
                      <select
                        value={p.categoriaId}
                        onChange={async (e) => {
                          const novaCategoria = e.target.value;
                          try {
                            await fetch(`/api/produtos/${p.id}`, {
                              method: 'PUT',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ categoriaId: novaCategoria }),
                            });
                            toast.success(`${p.nome} movido`);
                            setProdutosCategoria(prev => prev.filter(x => x.id !== p.id));
                            loadData();
                          } catch {
                            toast.error('Erro ao mover produto');
                          }
                        }}
                        className="h-8 rounded border border-input bg-background px-2 text-sm"
                      >
                        {categorias.map(c => (
                          <option key={c.id} value={c.id}>{c.nome}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {editing ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
