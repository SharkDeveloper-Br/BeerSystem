'use client';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Layers, Plus, Edit, Trash2, Loader2, X, Power, Store } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

function brl(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v ?? 0);
}

interface UnidadeVenda {
  id: string;
  nome: string;
  fator: number;
  preco: number;
  principal: boolean;
}

interface Produto {
  id: string;
  nome: string;
  unidadeBase: string;
  unidadesVenda: UnidadeVenda[];
}

interface ComboItemForm {
  produtoId: string;
  unidadeVendaId: string;
  quantidade: number;
}

interface Adega {
  id: string;
  nome: string;
}

interface Combo {
  id: string;
  nome: string;
  preco: number;
  ativo: boolean;
  adegaId?: string | null;
  adega?: { id: string; nome: string } | null;
  itens: {
    id: string;
    quantidade: number;
    produto: { id: string; nome: string; unidadeBase: string };
    unidadeVenda: { id: string; nome: string; fator: number };
  }[];
}

export default function CombosContent() {
  const { data: session } = useSession() || {};
  const isDono = (session?.user as any)?.papel === 'DONO';
  const [adegas, setAdegas] = useState<Adega[]>([]);
  const [adegaSel, setAdegaSel] = useState<string>('');
  const [combos, setCombos] = useState<Combo[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const [nome, setNome] = useState('');
  const [preco, setPreco] = useState<number>(0);
  const [itens, setItens] = useState<ComboItemForm[]>([]);

  async function load() {
    setLoading(true);
    try {
      const q = isDono && adegaSel ? `?adegaId=${adegaSel}` : '';
      const [cr, pr] = await Promise.all([
        fetch(`/api/combos${q}`),
        fetch('/api/produtos?ativo=true'),
      ]);
      const cData = await cr.json();
      const pData = await pr.json();
      setCombos(Array.isArray(cData) ? cData : []);
      setProdutos(Array.isArray(pData) ? pData : []);
    } catch (e) {
      toast.error('Erro ao carregar combos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDono, adegaSel]);

  useEffect(() => {
    if (!isDono) return;
    fetch('/api/adegas')
      .then((r) => r.json())
      .then((d) => setAdegas(Array.isArray(d) ? d : []))
      .catch(() => setAdegas([]));
  }, [isDono]);

  function openCreate() {
    setEditId(null);
    setNome('');
    setPreco(0);
    setItens([]);
    setDialogOpen(true);
  }

  function openEdit(c: Combo) {
    setEditId(c.id);
    setNome(c.nome);
    setPreco(c.preco);
    setItens(
      c.itens.map((i) => ({
        produtoId: i.produto.id,
        unidadeVendaId: i.unidadeVenda.id,
        quantidade: i.quantidade,
      }))
    );
    setDialogOpen(true);
  }

  function addItem() {
    setItens((prev) => [...prev, { produtoId: '', unidadeVendaId: '', quantidade: 1 }]);
  }

  function updateItem(idx: number, patch: Partial<ComboItemForm>) {
    setItens((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function removeItem(idx: number) {
    setItens((prev) => prev.filter((_, i) => i !== idx));
  }

  function unidadesDoProduto(produtoId: string): UnidadeVenda[] {
    return produtos.find((p) => p.id === produtoId)?.unidadesVenda ?? [];
  }

  async function save() {
    if (!nome.trim()) {
      toast.error('Informe o nome do combo');
      return;
    }
    const validItens = itens.filter((i) => i.produtoId && i.unidadeVendaId && i.quantidade > 0);
    if (validItens.length === 0) {
      toast.error('Adicione ao menos um item ao combo');
      return;
    }
    setSaving(true);
    try {
      const payload: any = { nome: nome.trim(), preco: Number(preco) || 0, itens: validItens };
      if (isDono && !editId) {
        if (!adegaSel) {
          toast.error('Selecione a adega do combo');
          setSaving(false);
          return;
        }
        payload.adegaId = adegaSel;
      }
      const res = editId
        ? await fetch(`/api/combos/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await fetch('/api/combos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? 'Erro ao salvar');
      }
      toast.success(editId ? 'Combo atualizado' : 'Combo criado');
      setDialogOpen(false);
      load();
    } catch (e: any) {
      toast.error(e?.message ?? 'Erro ao salvar combo');
    } finally {
      setSaving(false);
    }
  }

  async function toggleAtivo(c: Combo) {
    try {
      const res = await fetch(`/api/combos/${c.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: !c.ativo }),
      });
      if (!res.ok) throw new Error();
      toast.success(c.ativo ? 'Combo desativado' : 'Combo ativado');
      load();
    } catch {
      toast.error('Erro ao alterar status');
    }
  }

  async function remove(c: Combo) {
    if (
      !confirm(
        `Excluir permanentemente o combo "${c.nome}"? Essa ação não pode ser desfeita.`
      )
    )
      return;
    try {
      const res = await fetch(`/api/combos/${c.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Combo excluído');
      load();
    } catch {
      toast.error('Erro ao remover combo');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Layers className="h-6 w-6 text-amber-500" />
            Combos
          </h1>
          <p className="text-sm text-muted-foreground">
            Monte pacotes com vários itens e um preço único.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isDono && (
            <Select value={adegaSel} onValueChange={setAdegaSel}>
              <SelectTrigger className="w-[190px]">
                <SelectValue placeholder="Todas as adegas" />
              </SelectTrigger>
              <SelectContent>
                {adegas.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button onClick={openCreate} className="bg-amber-600 hover:bg-amber-700">
            <Plus className="h-4 w-4 mr-2" /> Novo Combo
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
        </div>
      ) : combos.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            <Layers className="h-10 w-10 mx-auto mb-3 opacity-40" />
            Nenhum combo cadastrado ainda.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {combos.map((c) => (
            <Card key={c.id} className={c.ativo ? '' : 'opacity-60'}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-lg">{c.nome}</CardTitle>
                  {c.ativo ? (
                    <Badge className="bg-emerald-600">Ativo</Badge>
                  ) : (
                    <Badge variant="secondary">Inativo</Badge>
                  )}
                </div>
                <div className="text-xl font-bold text-amber-500">{brl(c.preco)}</div>
                {isDono && (
                  <Badge variant="outline" className="w-fit gap-1 text-xs">
                    <Store className="h-3 w-3" />
                    {c.adega?.nome ?? 'Sem adega'}
                  </Badge>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1">
                  {c.itens.map((i) => (
                    <div key={i.id} className="text-sm text-muted-foreground flex justify-between">
                      <span>{i.produto.nome}</span>
                      <span className="text-foreground">
                        {i.quantidade}x {i.unidadeVenda.nome}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => openEdit(c)}>
                    <Edit className="h-3.5 w-3.5 mr-1" /> Editar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggleAtivo(c)}>
                    <Power className="h-3.5 w-3.5 mr-1" /> {c.ativo ? 'Desativar' : 'Ativar'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-500 hover:text-red-600"
                    onClick={() => remove(c)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editId ? 'Editar Combo' : 'Novo Combo'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Nome</Label>
                <Input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Combo Balada"
                />
              </div>
              <div className="space-y-1">
                <Label>Preço (R$)</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={preco}
                  onChange={(e) => setPreco(parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Itens do combo</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar item
                </Button>
              </div>
              {itens.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum item adicionado.</p>
              )}
              {itens.map((it, idx) => (
                <div key={idx} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">
                      Item {idx + 1}
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={() => removeItem(idx)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="space-y-2">
                    <Select
                      value={it.produtoId}
                      onValueChange={(v) =>
                        updateItem(idx, { produtoId: v, unidadeVendaId: '' })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Escolha o produto" />
                      </SelectTrigger>
                      <SelectContent>
                        {produtos.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="grid grid-cols-2 gap-2">
                      <Select
                        value={it.unidadeVendaId}
                        onValueChange={(v) => updateItem(idx, { unidadeVendaId: v })}
                        disabled={!it.produtoId}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Dose / Inteiro" />
                        </SelectTrigger>
                        <SelectContent>
                          {unidadesDoProduto(it.produtoId).map((u) => (
                            <SelectItem key={u.id} value={u.id}>
                              {u.nome}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="flex items-center gap-2">
                        <Label className="text-xs whitespace-nowrap">Qtd</Label>
                        <Input
                          type="number"
                          min={1}
                          value={it.quantidade}
                          onChange={(e) =>
                            updateItem(idx, { quantidade: parseInt(e.target.value) || 1 })
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving} className="bg-amber-600 hover:bg-amber-700">
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editId ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
