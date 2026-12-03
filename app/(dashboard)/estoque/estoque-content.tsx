'use client';
import { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { ArrowDownUp, Plus, AlertTriangle, Loader2, Check, Search, Beer, Package } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import ValidadeCard from './validade-card';

interface AdegaOpt { id: string; nome: string; }

interface Produto {
  id: string;
  nome: string;
  unidadeBase: string;
  categoria: { nome: string };
  unidadesVenda: { id: string; nome: string; fator: number; principal: boolean }[];
}

export default function EstoqueContent() {
  const { data: session, status } = useSession() || {};
  const router = useRouter();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tipo, setTipo] = useState<'ENTRADA' | 'AJUSTE' | 'PERDA'>('ENTRADA');
  const [selectedProduto, setSelectedProduto] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [observacao, setObservacao] = useState('');
  const [porEmbalagem, setPorEmbalagem] = useState(false);
  const [validade, setValidade] = useState('');
  const [atualizarValidade, setAtualizarValidade] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoriaAtiva, setCategoriaAtiva] = useState('TODOS');
  const [adegas, setAdegas] = useState<AdegaOpt[]>([]);
  const [selectedAdega, setSelectedAdega] = useState('');
  const isDono = (session?.user as any)?.papel === 'DONO';

  useEffect(() => {
    const papel = (session?.user as any)?.papel;
    if (status === 'authenticated' && papel === 'FUNCIONARIO') {
      router.replace('/vendas');
      return;
    }
    if (status === 'authenticated') {
      fetch('/api/produtos?ativo=true')
        .then(r => r.json())
        .then(d => setProdutos(Array.isArray(d) ? d : []))
        .catch(() => toast.error('Erro ao carregar produtos'))
        .finally(() => setLoading(false));
      if (papel === 'DONO') {
        fetch('/api/adegas')
          .then(r => r.json())
          .then(d => { if (Array.isArray(d)) setAdegas(d.map((a: any) => ({ id: a.id, nome: a.nome }))); })
          .catch(() => {});
      }
    }
  }, [status, session, router]);

  const produtoSelecionado = produtos.find((p: Produto) => p?.id === selectedProduto);
  const qtyNum = parseInt(quantidade) || 0;

  const categorias = useMemo(() => {
    const set = new Set<string>();
    produtos.forEach((p: Produto) => { if (p?.categoria?.nome) set.add(p.categoria.nome); });
    return Array.from(set).sort();
  }, [produtos]);

  const termo = searchTerm.trim().toLowerCase();
  const filteredProdutos = produtos.filter((p: Produto) => {
    const matchTermo = !termo || p?.nome?.toLowerCase()?.includes(termo) || p?.categoria?.nome?.toLowerCase()?.includes(termo);
    const matchCat = categoriaAtiva === 'TODOS' || p?.categoria?.nome === categoriaAtiva;
    return matchTermo && matchCat;
  });

  const handleSubmit = async () => {
    if (!selectedProduto || qtyNum <= 0) {
      toast.error('Selecione um produto e informe a quantidade');
      return;
    }
    if (isDono && !selectedAdega) {
      toast.error('Selecione a adega para lançar a movimentação');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/movimentacoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          produtoId: selectedProduto,
          tipo,
          quantidadeBase: qtyNum,
          observacao: observacao || null,
          adegaId: isDono ? selectedAdega : undefined,
          porEmbalagem,
          validade: tipo !== 'PERDA' && validade ? validade : undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err?.error ?? 'Erro');
      }
      const tipoLabel: Record<string, string> = {
        ENTRADA: 'Entrada registrada',
        AJUSTE: 'Ajuste registrado',
        PERDA: 'Perda registrada',
      };
      toast.success(tipoLabel[tipo] ?? 'Registrado');
      setSelectedProduto('');
      setQuantidade('');
      setObservacao('');
      setPorEmbalagem(false);
      setValidade('');
      setAtualizarValidade((n) => n + 1);
    } catch (err: any) {
      toast.error(err?.message ?? 'Erro ao registrar');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || status === 'loading') {
    return <div className="flex items-center justify-center h-[60vh]"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  const tipoConfig: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
    ENTRADA: { icon: <Plus className="w-4 h-4" />, color: 'border-green-500/50 bg-green-500/10 text-green-400', label: 'Entrada' },
    AJUSTE: { icon: <ArrowDownUp className="w-4 h-4" />, color: 'border-blue-500/50 bg-blue-500/10 text-blue-400', label: 'Ajuste' },
    PERDA: { icon: <AlertTriangle className="w-4 h-4" />, color: 'border-red-500/50 bg-red-500/10 text-red-400', label: 'Perda' },
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">Gestão de Estoque</h1>
        <p className="text-muted-foreground mt-1">Registre entradas, ajustes e perdas escolhendo o produto no catálogo</p>
      </div>

      {(!isDono || selectedAdega) && (
        <ValidadeCard adegaId={isDono ? selectedAdega : undefined} atualizar={atualizarValidade} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
        {/* Totem de produtos */}
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Buscar produto por nome..."
              value={searchTerm}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {['TODOS', ...categorias].map((cat: string) => (
              <button
                key={cat}
                onClick={() => setCategoriaAtiva(cat)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap border transition-all ${
                  categoriaAtiva === cat
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:border-primary/50'
                }`}
              >
                {cat === 'TODOS' ? 'Todos' : cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProdutos.map((p: Produto) => {
              const active = selectedProduto === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedProduto(p.id)}
                  className={`group text-left rounded-xl border p-3 transition-all active:scale-95 ${
                    active ? 'border-primary bg-primary/10 ring-2 ring-primary/30' : 'border-border bg-card hover:border-primary/60 hover:bg-accent/40'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center mb-2"><Beer className="w-4 h-4 text-primary" /></div>
                  <p className="font-semibold text-sm leading-tight line-clamp-2">{p.nome}</p>
                  <p className="text-xs text-muted-foreground mt-1">{p.categoria?.nome ?? ''}</p>
                  <Badge variant="secondary" className="mt-2 text-[10px] font-mono">base: {p.unidadeBase}</Badge>
                </button>
              );
            })}
          </div>

          {filteredProdutos.length === 0 && (
            <div className="text-center py-16 text-muted-foreground">
              <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p className="text-sm">Nenhum produto encontrado</p>
            </div>
          )}
        </div>

        {/* Painel de movimentação */}
        <div className="lg:sticky lg:top-4 h-fit">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ArrowDownUp className="w-5 h-5 text-primary" /> Nova Movimentação
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isDono && (
                <div className="space-y-2">
                  <Label>Adega</Label>
                  <Select value={selectedAdega} onValueChange={setSelectedAdega}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a adega" />
                    </SelectTrigger>
                    <SelectContent>
                      {adegas.map((a) => (
                        <SelectItem key={a.id} value={a.id}>{a.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-2">
                <Label>Tipo</Label>
                <div className="flex gap-2">
                  {(['ENTRADA', 'AJUSTE', 'PERDA'] as const).map((t: 'ENTRADA' | 'AJUSTE' | 'PERDA') => (
                    <button
                      key={t}
                      className={`flex-1 flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-medium border transition-all ${
                        tipo === t ? tipoConfig[t]?.color ?? '' : 'border-border hover:border-primary/50'
                      }`}
                      onClick={() => setTipo(t)}
                    >
                      {tipoConfig[t]?.icon}
                      {tipoConfig[t]?.label ?? t}
                    </button>
                  ))}
                </div>
              </div>

              {produtoSelecionado ? (
                <>
                  <div className="p-3 rounded-lg bg-accent/40 border border-border">
                    <p className="text-xs text-muted-foreground">Produto selecionado</p>
                    <p className="font-semibold text-sm">{produtoSelecionado.nome}</p>
                  </div>
                  {(produtoSelecionado as any).volumeEmbalagem > 0 && (
                    <div className="flex items-center gap-2">
                      <input
                        id="por-embalagem"
                        type="checkbox"
                        checked={porEmbalagem}
                        onChange={(e) => setPorEmbalagem(e.target.checked)}
                        className="rounded border-border"
                      />
                      <Label htmlFor="por-embalagem" className="text-sm cursor-pointer">
                        Lançar por embalagem ({(produtoSelecionado as any).volumeEmbalagem} {produtoSelecionado.unidadeBase}/embalagem)
                      </Label>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Quantidade {porEmbalagem ? '(embalagens)' : `(${produtoSelecionado.unidadeBase})`}</Label>
                    <Input
                      type="number"
                      min="1"
                      placeholder="Quantidade na unidade base"
                      value={quantidade}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuantidade(e.target.value)}
                    />
                  </div>
                  {tipo !== 'PERDA' && (
                    <div className="space-y-2">
                      <Label htmlFor="validade-lote">Validade do lote (opcional)</Label>
                      <Input
                        id="validade-lote"
                        type="date"
                        value={validade}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setValidade(e.target.value)}
                      />
                      <p className="text-[11px] text-muted-foreground">Sem data, este lote sai por último na venda.</p>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Observação (opcional)</Label>
                    <Input
                      placeholder="Ex: Compra fornecedor X"
                      value={observacao}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setObservacao(e.target.value)}
                    />
                  </div>
                  <Button onClick={handleSubmit} disabled={submitting || qtyNum <= 0} className="w-full">
                    {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Check className="w-4 h-4 mr-2" />}
                    Registrar {tipoConfig[tipo]?.label ?? ''}
                  </Button>
                </>
              ) : (
                <p className="text-center text-sm text-muted-foreground py-6">Selecione um produto no catálogo ao lado</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
