'use client';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Package, Plus, Edit, Trash2, Loader2, X, Power } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';

interface UnidadeVendaForm {
  id?: string;
  nome: string;
  fator: number;
  preco: number;
  principal: boolean;
}

interface Produto {
  id: string;
  nome: string;
  categoriaId: string;
  unidadeBase: string;
  alertaMin: number;
  ativo: boolean;
  categoria: { id: string; nome: string };
  unidadesVenda: { id: string; nome: string; fator: number; preco: number; principal: boolean }[];
  volumeEmbalagem: number;
}

interface Categoria {
  id: string;
  nome: string;
}

export default function ProdutosContent() {
  const { data: session, status } = useSession() || {};
  const isDono = (session?.user as any)?.papel === 'DONO';
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Produto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [filtroCategoria, setFiltroCategoria] = useState('');

  // Form state
  const [nome, setNome] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [unidadeBase, setUnidadeBase] = useState<'ML' | 'UN'>('ML');
  const [alertaMin, setAlertaMin] = useState('');
  const [volumeEmbalagem, setVolumeEmbalagem] = useState('');
  const [unidadesVenda, setUnidadesVenda] = useState<UnidadeVendaForm[]>([{ nome: '', fator: 1, preco: 0, principal: true }]);

  const loadData = async (catFilter?: string) => {
    try {
      const url = catFilter ? `/api/produtos?categoriaId=${catFilter}` : '/api/produtos';
      const [prods, cats] = await Promise.all([
        fetch(url).then(r => r.json()),
        fetch('/api/categorias').then(r => r.json()),
      ]);
      setProdutos(prods ?? []);
      setCategorias(cats ?? []);
    } catch { toast.error('Erro ao carregar'); }
    setLoading(false);
  };

  useEffect(() => {
    if (status === 'authenticated') loadData();
  }, [status]);

  const openCreate = () => {
    setEditing(null);
    setNome('');
    setCategoriaId(categorias?.[0]?.id ?? '');
    setUnidadeBase('ML');
    setAlertaMin('');
    setVolumeEmbalagem('');
    setUnidadesVenda([{ nome: '', fator: 1, preco: 0, principal: true }]);
    setDialogOpen(true);
  };

  const openEdit = (p: Produto) => {
    setEditing(p);
    setNome(p?.nome ?? '');
    setCategoriaId(p?.categoriaId ?? '');
    setUnidadeBase((p?.unidadeBase as 'ML' | 'UN') ?? 'ML');
    setAlertaMin(String(p?.alertaMin ?? 0));
    setVolumeEmbalagem(String(p?.volumeEmbalagem ?? 0));
    setUnidadesVenda(
      (p?.unidadesVenda ?? []).map((u: any) => ({ id: u?.id, nome: u?.nome ?? '', fator: u?.fator ?? 1, preco: u?.preco ?? 0, principal: u?.principal ?? false }))
    );
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!nome || !categoriaId) { toast.error('Preencha nome e categoria'); return; }
    const validUnits = unidadesVenda.filter((u: UnidadeVendaForm) => u?.nome && u?.fator > 0);
    if (validUnits?.length === 0) { toast.error('Adicione ao menos uma unidade de venda'); return; }
    setSubmitting(true);
    try {
      const body = {
        nome,
        categoriaId,
        unidadeBase,
        alertaMin: parseInt(alertaMin) || 0,
        volumeEmbalagem: parseInt(volumeEmbalagem) || 0,
        unidadesVenda: validUnits,
      };
      const url = editing ? `/api/produtos/${editing.id}` : '/api/produtos';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json())?.error ?? 'Erro');
      toast.success(editing ? 'Produto atualizado' : 'Produto criado');
      setDialogOpen(false);
      loadData();
    } catch (err: any) { toast.error(err?.message ?? 'Erro'); }
    setSubmitting(false);
  };

  const handleToggle = async (p: Produto) => {
    try {
      await fetch(`/api/produtos/${p?.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: !p?.ativo }),
      });
      toast.success(p?.ativo ? 'Produto desativado' : 'Produto ativado');
      loadData();
    } catch { toast.error('Erro'); }
  };

  const handleDelete = async (p: Produto) => {
    if (!confirm(`Excluir permanentemente o produto "${p?.nome}"? Essa ação não pode ser desfeita.`)) return;
    try {
      const res = await fetch(`/api/produtos/${p?.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? 'Erro ao excluir');
      setProdutos((prev) => prev.filter((x) => x?.id !== p?.id));
      toast.success('Produto excluído');
    } catch (err: any) { toast.error(err?.message ?? 'Erro ao excluir'); }
  };

  const addUnidade = () => {
    setUnidadesVenda([...(unidadesVenda ?? []), { nome: '', fator: 1, preco: 0, principal: false }]);
  };

  const removeUnidade = (idx: number) => {
    setUnidadesVenda((unidadesVenda ?? []).filter((_: UnidadeVendaForm, i: number) => i !== idx));
  };

  const updateUnidade = (idx: number, field: string, value: any) => {
    const updated = [...(unidadesVenda ?? [])];
    if (field === 'principal' && value) {
      updated.forEach((u: UnidadeVendaForm) => (u.principal = false));
    }
    (updated[idx] as any)[field] = value;
    setUnidadesVenda(updated);
  };

  if (loading || status === 'loading') {
    return <div className="flex items-center justify-center h-[60vh]"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">Produtos</h1>
          <p className="text-muted-foreground mt-1">Gerencie os produtos do estoque</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={filtroCategoria}
            onChange={(e) => {
              const val = e.target.value;
              setFiltroCategoria(val);
              setLoading(true);
              loadData(val || undefined);
            }}
            className="h-10 rounded-lg border border-border bg-card px-3 text-sm"
          >
            <option value="">Todas as categorias</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}</option>
            ))}
          </select>
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4 mr-2" /> Novo Produto
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Nome</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground hidden sm:table-cell">Categoria</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground hidden md:table-cell">Unidade Base</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground hidden md:table-cell">Unidades de Venda</th>
                  <th className="text-center py-3 px-2 font-medium text-muted-foreground">Status</th>
                  <th className="text-right py-3 px-2 font-medium text-muted-foreground">Ações</th>
                </tr>
              </thead>
              <tbody>
                {(produtos ?? []).map((p: Produto) => (
                  <tr key={p?.id} className="border-b border-border/50 hover:bg-accent/30 transition-colors">
                    <td className="py-3 px-2 font-medium">{p?.nome ?? ''}</td>
                    <td className="py-3 px-2 text-muted-foreground hidden sm:table-cell">{p?.categoria?.nome ?? ''}</td>
                    <td className="py-3 px-2 font-mono text-xs hidden md:table-cell">{p?.unidadeBase ?? ''}</td>
                    <td className="py-3 px-2 hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {(p?.unidadesVenda ?? []).map((u: any) => (
                          <Badge key={u?.id} variant={u?.principal ? 'default' : 'secondary'} className="text-xs">
                            {u?.nome ?? ''} · R$ {Number(u?.preco ?? 0).toFixed(2)}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center">
                      <Badge variant={p?.ativo ? 'secondary' : 'destructive'} className="text-xs">
                        {p?.ativo ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </td>
                    <td className="py-3 px-2 text-right">
                      {isDono && <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(p)} title="Editar">
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleToggle(p)} title={p?.ativo ? 'Desativar' : 'Ativar'}>
                          <Power className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-600" onClick={() => handleDelete(p)} title="Excluir">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(produtos?.length ?? 0) === 0 && (
              <p className="text-center text-muted-foreground py-8">Nenhum produto cadastrado</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Produto' : 'Novo Produto'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input value={nome} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNome(e.target.value)} placeholder="Ex: Absolut Vodka" />
            </div>
            <div className="space-y-2">
              <Label>Categoria</Label>
              <select
                value={categoriaId}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setCategoriaId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
              >
                <option value="">Selecione...</option>
                {(categorias ?? []).map((c: Categoria) => (
                  <option key={c?.id} value={c?.id ?? ''}>{c?.nome ?? ''}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Unidade Base</Label>
                <div className="flex gap-2">
                  {(['ML', 'UN'] as const).map((ub: 'ML' | 'UN') => (
                    <button
                      key={ub}
                      className={`px-3 py-2 rounded-lg text-sm font-medium border transition-all ${
                        unidadeBase === ub ? 'border-primary bg-primary/10 text-primary' : 'border-border'
                      }`}
                      onClick={() => setUnidadeBase(ub)}
                    >
                      {ub}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Alerta Mínimo ({unidadeBase})</Label>
                <Input type="number" value={alertaMin} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAlertaMin(e.target.value)} placeholder="0" />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Volume da embalagem ({unidadeBase})</Label>
              <Input
                type="number"
                min="0"
                value={volumeEmbalagem}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setVolumeEmbalagem(e.target.value)}
                placeholder="Ex: 970"
              />
              <p className="text-xs text-muted-foreground">
                Quantidade de {unidadeBase} por embalagem que chega no estoque. Deixe 0 para não usar.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Unidades de Venda</Label>
                <Button variant="ghost" size="sm" onClick={addUnidade}>
                  <Plus className="w-3 h-3 mr-1" /> Adicionar
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Fator = quantas unidades base essa venda consome. Preço em R$.</p>
              {(unidadesVenda ?? []).map((u: UnidadeVendaForm, idx: number) => (
                <div key={idx} className="rounded-lg border border-border p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      className="flex-1"
                      placeholder="Nome (ex: Dose, Garrafa)"
                      value={u?.nome ?? ''}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateUnidade(idx, 'nome', e.target.value)}
                    />
                    <button
                      className={`px-2 py-1 rounded text-xs font-medium border transition-all shrink-0 ${
                        u?.principal ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'
                      }`}
                      onClick={() => updateUnidade(idx, 'principal', true)}
                      title="Definir como unidade principal"
                    >
                      Principal
                    </button>
                    {(unidadesVenda?.length ?? 0) > 1 && (
                      <Button variant="ghost" size="icon" className="shrink-0" onClick={() => removeUnidade(idx)}>
                        <X className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Fator ({unidadeBase})</Label>
                      <Input
                        type="number"
                        placeholder="Fator"
                        value={u?.fator ?? 1}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateUnidade(idx, 'fator', parseInt(e.target.value) || 1)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Preço (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="0,00"
                        value={u?.preco ?? 0}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateUnidade(idx, 'preco', parseFloat(e.target.value) || 0)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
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
