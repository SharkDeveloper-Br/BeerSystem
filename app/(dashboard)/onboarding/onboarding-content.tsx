'use client';
import { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Loader2, Search, Beer, Package, Check, Store, ShoppingCart } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface Produto {
  id: string;
  nome: string;
  unidadeBase: string;
  categoria: { nome: string };
}

export default function OnboardingContent() {
  const { data: session, status, update } = useSession() || {};
  const router = useRouter();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoriaAtiva, setCategoriaAtiva] = useState('TODOS');
  // mapa produtoId -> quantidade (string do input)
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});

  useEffect(() => {
    if (status === 'unauthenticated') { router.replace('/login'); return; }
    if (status !== 'authenticated') return;
    const papel = (session?.user as any)?.papel;
    const primeiroAcesso = (session?.user as any)?.primeiroAcesso;
    // Somente ADEGA em primeiro acesso permanece aqui
    if (papel !== 'ADEGA') { router.replace('/dashboard'); return; }
    if (!primeiroAcesso) { router.replace('/dashboard'); return; }
    fetch('/api/produtos?ativo=true')
      .then(r => r.json())
      .then(d => setProdutos(Array.isArray(d) ? d : []))
      .catch(() => toast.error('Erro ao carregar catálogo'))
      .finally(() => setLoading(false));
  }, [status, session, router]);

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

  const setQtd = (id: string, v: string) => {
    setQuantidades((prev) => ({ ...prev, [id]: v }));
  };

  const selecionados = useMemo(() => {
    return Object.entries(quantidades)
      .map(([produtoId, v]) => ({ produtoId, qtd: parseInt(v) || 0 }))
      .filter((i) => i.qtd > 0);
  }, [quantidades]);

  const handleFinalizar = async (pular: boolean) => {
    setSubmitting(true);
    try {
      const itens = pular ? [] : selecionados.map((i) => ({ produtoId: i.produtoId, quantidadeBase: i.qtd }));
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itens }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err?.error ?? 'Erro');
      }
      toast.success(pular ? 'Configuração concluída' : 'Estoque inicial cadastrado com sucesso');
      // Atualiza a sessão para refletir primeiroAcesso=false
      if (update) { await update(); }
      router.replace('/dashboard');
    } catch (err: any) {
      toast.error(err?.message ?? 'Erro ao finalizar');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || status === 'loading') {
    return <div className="flex items-center justify-center h-[60vh]"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  const adegaNome = (session?.user as any)?.adegaNome ?? 'sua adega';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 flex items-start gap-4">
        <div className="w-12 h-12 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
          <Store className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">Bem-vindo à {adegaNome}!</h1>
          <p className="text-muted-foreground mt-1">Monte seu estoque inicial escolhendo os produtos do catálogo e informando a quantidade que você tem hoje. Você pode ajustar tudo depois na tela de Estoque.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        {/* Catálogo */}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredProdutos.map((p: Produto) => {
              const val = quantidades[p.id] ?? '';
              const active = (parseInt(val) || 0) > 0;
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3 transition-all ${
                    active ? 'border-primary bg-primary/10 ring-2 ring-primary/30' : 'border-border bg-card'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"><Beer className="w-4 h-4 text-primary" /></div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm leading-tight line-clamp-2">{p.nome}</p>
                      <p className="text-xs text-muted-foreground">{p.categoria?.nome ?? ''}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={val}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQtd(p.id, e.target.value)}
                      className="h-9"
                    />
                    <Badge variant="secondary" className="text-[10px] font-mono whitespace-nowrap">{p.unidadeBase}</Badge>
                  </div>
                </div>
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

        {/* Resumo */}
        <div className="lg:sticky lg:top-4 h-fit">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShoppingCart className="w-5 h-5 text-primary" /> Resumo do estoque
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Produtos selecionados</span>
                <span className="font-mono font-semibold">{selecionados.length}</span>
              </div>
              {selecionados.length > 0 && (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {selecionados.map((s) => {
                    const p = produtos.find((x) => x.id === s.produtoId);
                    return (
                      <div key={s.produtoId} className="flex items-center justify-between text-sm p-2 rounded-lg bg-accent/40">
                        <span className="truncate mr-2">{p?.nome ?? ''}</span>
                        <span className="font-mono text-muted-foreground whitespace-nowrap">{s.qtd} {p?.unidadeBase ?? ''}</span>
                      </div>
                    );
                  })}
                </div>
              )}
              <Button onClick={() => handleFinalizar(false)} disabled={submitting || selecionados.length === 0} className="w-full">
                {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Check className="w-4 h-4 mr-2" />}
                Finalizar e criar estoque
              </Button>
              <Button onClick={() => handleFinalizar(true)} disabled={submitting} variant="ghost" className="w-full text-muted-foreground">
                Pular por enquanto
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
