'use client';
import { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import {
  ShoppingCart, Loader2, Check, History, Search, Plus, Minus,
  Trash2, Layers, X, Beer, Package, AlertTriangle, Printer
} from 'lucide-react';
import { imprimirPedido } from '@/lib/recibo';
import { formatarEmbalagens, statusEstoque } from '@/lib/estoque';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';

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
  categoria: { nome: string };
  unidadesVenda: UnidadeVenda[];
  estoqueAtual?: number;
  volumeEmbalagem?: number;
  alertaMin?: number;
}

interface ComboItemRef {
  id: string;
  quantidade: number;
  produto: { id: string; nome: string; unidadeBase: string };
  unidadeVenda: { id: string; nome: string; fator: number };
}

interface Combo {
  id: string;
  nome: string;
  preco: number;
  itens: ComboItemRef[];
}

interface Movimentacao {
  id: string;
  pedidoId?: string | null;
  produtoNome: string;
  quantidadeBase: number;
  quantidadeVenda: number | null;
  unidadeVendaNome: string | null;
  observacao?: string | null;
  createdAt: string;
}

interface CartItem {
  key: string;
  tipo: 'produto' | 'combo';
  nome: string;
  detalhe: string;
  precoUnit: number;
  quantidade: number;
  produtoId?: string;
  unidadeVendaId?: string;
  comboId?: string;
}

const brl = (v: number) => `R$ ${Number(v ?? 0).toFixed(2).replace('.', ',')}`;

interface AdegaOpt { id: string; nome: string; }

export default function VendasContent() {
  const { data: session, status } = useSession() || {};
  const isDono = (session?.user as any)?.papel === 'DONO';
  const [adegas, setAdegas] = useState<AdegaOpt[]>([]);
  const [selectedAdega, setSelectedAdega] = useState('');
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [vendasRecentes, setVendasRecentes] = useState<Movimentacao[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoriaAtiva, setCategoriaAtiva] = useState('TODOS');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [histOpen, setHistOpen] = useState(false);
  const [produtoDialog, setProdutoDialog] = useState<Produto | null>(null);
  const [ultimoPedido, setUltimoPedido] = useState<{ id: string; total: number; valorRecebido: number | null; troco: number | null } | null>(null);
  const [recebido, setRecebido] = useState('');
  const [imprimindo, setImprimindo] = useState<string | null>(null);
  const [formaPagamento, setFormaPagamento] = useState<'' | 'DINHEIRO' | 'PIX' | 'CARTAO'>('');

  const imprimir = async (id: string) => {
    setImprimindo(id);
    try {
      const r = await imprimirPedido(id);
      toast.success(`Recibo enviado para impressão (Via ${r.via})`);
    } catch (err: any) {
      toast.error(err?.message ?? 'Erro ao imprimir');
    } finally {
      setImprimindo(null);
    }
  };

  const carregar = () => {
    const adegaQuery = isDono && selectedAdega ? `&adegaId=${selectedAdega}` : '';
    Promise.all([
      fetch(`/api/produtos?ativo=true&comEstoque=true${adegaQuery}`).then(r => r.json()),
      fetch(`/api/combos?ativo=true${adegaQuery}`).then(r => r.json()),
      fetch('/api/movimentacoes?tipo=VENDA&limit=50').then(r => r.json()),
    ])
      .then(([prods, cmbs, movs]) => {
        setProdutos(Array.isArray(prods) ? prods : []);
        setCombos(Array.isArray(cmbs) ? cmbs : []);
        setVendasRecentes(Array.isArray(movs) ? movs : []);
      })
      .catch(() => toast.error('Erro ao carregar dados'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (status === 'authenticated') {
      setLoading(true);
      carregar();
      if ((session?.user as any)?.papel === 'DONO') {
        fetch('/api/adegas')
          .then(r => r.json())
          .then(d => { if (Array.isArray(d)) setAdegas(d.map((a: any) => ({ id: a.id, nome: a.nome }))); })
          .catch(() => {});
      }
    }
  }, [status, session]);

  // O DONO troca de loja: o saldo precisa ser recarregado para a adega escolhida
  useEffect(() => {
    if (status === 'authenticated' && isDono && selectedAdega) {
      fetch(`/api/produtos?ativo=true&comEstoque=true&adegaId=${selectedAdega}`)
        .then(r => r.json())
        .then(d => { if (Array.isArray(d)) setProdutos(d); })
        .catch(() => {});
      fetch(`/api/combos?ativo=true&adegaId=${selectedAdega}`)
        .then(r => r.json())
        .then(d => { if (Array.isArray(d)) setCombos(d); })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAdega, status, isDono]);

  const categorias = useMemo(() => {
    const set = new Set<string>();
    produtos.forEach((p: Produto) => { if (p?.categoria?.nome) set.add(p.categoria.nome); });
    return Array.from(set).sort();
  }, [produtos]);

  const termo = searchTerm.trim().toLowerCase();

  const produtosFiltrados = produtos.filter((p: Produto) => {
    const matchTermo = !termo || p?.nome?.toLowerCase()?.includes(termo) || p?.categoria?.nome?.toLowerCase()?.includes(termo);
    const matchCat = categoriaAtiva === 'TODOS' || categoriaAtiva === 'COMBOS' ? categoriaAtiva !== 'COMBOS' : p?.categoria?.nome === categoriaAtiva;
    return matchTermo && matchCat;
  });

  const combosFiltrados = combos.filter((c: Combo) =>
    !termo || c?.nome?.toLowerCase()?.includes(termo)
  );

  const mostrarCombos = (categoriaAtiva === 'TODOS' || categoriaAtiva === 'COMBOS') && combosFiltrados.length > 0;
  const mostrarProdutos = categoriaAtiva !== 'COMBOS';

  const total = cart.reduce((s: number, i: CartItem) => s + i.precoUnit * i.quantidade, 0);
  // Aceita "20" e "20,50"; NaN quando vazio
  const recebidoNum = recebido.trim() ? Number(recebido.trim().replace(',', '.')) : NaN;
  const trocoAoVivo = Math.round((recebidoNum - Math.round(total * 100) / 100) * 100) / 100;
  const dinheiroOk = formaPagamento !== 'DINHEIRO' || (Number.isFinite(recebidoNum) && trocoAoVivo >= 0);
  const totalItens = cart.reduce((s: number, i: CartItem) => s + i.quantidade, 0);

  // ----- Controle de estoque -----
  const estoquePorProduto = useMemo(() => {
    const m = new Map<string, number>();
    produtos.forEach((p: Produto) => m.set(p.id, Number(p.estoqueAtual ?? 0)));
    return m;
  }, [produtos]);

  const unidadePorId = useMemo(() => {
    const m = new Map<string, UnidadeVenda>();
    produtos.forEach((p: Produto) => (p.unidadesVenda ?? []).forEach((u: UnidadeVenda) => m.set(u.id, u)));
    return m;
  }, [produtos]);

  const comboPorId = useMemo(() => {
    const m = new Map<string, Combo>();
    combos.forEach((c: Combo) => m.set(c.id, c));
    return m;
  }, [combos]);

  // Quanto de cada produto (na unidade base) já está reservado no carrinho
  const reservadoPorProduto = useMemo(() => {
    const m = new Map<string, number>();
    const somar = (produtoId: string, qtd: number) => m.set(produtoId, (m.get(produtoId) ?? 0) + qtd);
    cart.forEach((c: CartItem) => {
      if (c.tipo === 'produto' && c.produtoId && c.unidadeVendaId) {
        const u = unidadePorId.get(c.unidadeVendaId);
        somar(c.produtoId, (u?.fator ?? 1) * c.quantidade);
      } else if (c.tipo === 'combo' && c.comboId) {
        const combo = comboPorId.get(c.comboId);
        (combo?.itens ?? []).forEach((it: ComboItemRef) => {
          somar(it.produto.id, (it.unidadeVenda?.fator ?? 1) * (it.quantidade ?? 0) * c.quantidade);
        });
      }
    });
    return m;
  }, [cart, unidadePorId, comboPorId]);

  const disponivel = (produtoId: string) =>
    (estoquePorProduto.get(produtoId) ?? 0) - (reservadoPorProduto.get(produtoId) ?? 0);

  const produtoEsgotado = (p: Produto) => (estoquePorProduto.get(p.id) ?? 0) <= 0;

  // Retorna mensagem de erro ou null quando é possível adicionar
  const checarProduto = (produtoId: string, nome: string, fator: number, vezes = 1) => {
    const estoque = estoquePorProduto.get(produtoId) ?? 0;
    if (estoque <= 0) return `O produto "${nome}" acabou e não pode ser vendido.`;
    if (disponivel(produtoId) < fator * vezes) {
      return `Estoque insuficiente de "${nome}". Restam ${disponivel(produtoId)}.`;
    }
    return null;
  };

  const checarCombo = (c: Combo, vezes = 1) => {
    for (const it of c.itens ?? []) {
      const erro = checarProduto(it.produto.id, it.produto.nome, (it.unidadeVenda?.fator ?? 1) * (it.quantidade ?? 0), vezes);
      if (erro) return erro;
    }
    return null;
  };

  const comboIndisponivel = (c: Combo) =>
    (c.itens ?? []).some((it: ComboItemRef) => (estoquePorProduto.get(it.produto.id) ?? 0) <= 0);

  const addToCart = (item: Omit<CartItem, 'quantidade'>, qtd = 1) => {
    setCart((prev: CartItem[]) => {
      const existing = prev.find((c: CartItem) => c.key === item.key);
      if (existing) {
        return prev.map((c: CartItem) => c.key === item.key ? { ...c, quantidade: c.quantidade + qtd } : c);
      }
      return [...prev, { ...item, quantidade: qtd }];
    });
  };

  const changeQty = (key: string, delta: number) => {
    if (delta > 0) {
      const item = cart.find((c: CartItem) => c.key === key);
      if (item?.tipo === 'produto' && item.produtoId && item.unidadeVendaId) {
        const u = unidadePorId.get(item.unidadeVendaId);
        const erro = checarProduto(item.produtoId, item.nome, (u?.fator ?? 1) * delta);
        if (erro) { toast.error(erro); return; }
      } else if (item?.tipo === 'combo' && item.comboId) {
        const combo = comboPorId.get(item.comboId);
        if (combo) {
          const erro = checarCombo(combo, delta);
          if (erro) { toast.error(erro); return; }
        }
      }
    }
    setCart((prev: CartItem[]) =>
      prev
        .map((c: CartItem) => c.key === key ? { ...c, quantidade: c.quantidade + delta } : c)
        .filter((c: CartItem) => c.quantidade > 0)
    );
  };

  const removeItem = (key: string) => setCart((prev: CartItem[]) => prev.filter((c: CartItem) => c.key !== key));

  const addCombo = (c: Combo) => {
    const erro = checarCombo(c);
    if (erro) { toast.error(erro); return; }
    addToCart({
      key: `combo:${c.id}`,
      tipo: 'combo',
      nome: c.nome,
      detalhe: `${c.itens?.length ?? 0} itens`,
      precoUnit: c.preco ?? 0,
      comboId: c.id,
    });
    toast.success(`${c.nome} adicionado`);
  };

  const abrirProduto = (p: Produto) => {
    if (produtoEsgotado(p)) {
      toast.error(`O produto "${p.nome}" acabou e não pode ser vendido.`);
      return;
    }
    if ((p?.unidadesVenda?.length ?? 0) === 1) {
      const u = p.unidadesVenda[0];
      const erro = checarProduto(p.id, p.nome, u.fator ?? 1);
      if (erro) { toast.error(erro); return; }
      addToCart({
        key: `prod:${p.id}:${u.id}`,
        tipo: 'produto',
        nome: p.nome,
        detalhe: u.nome,
        precoUnit: u.preco ?? 0,
        produtoId: p.id,
        unidadeVendaId: u.id,
      });
      toast.success(`${p.nome} adicionado`);
      return;
    }
    setProdutoDialog(p);
  };

  const finalizar = async () => {
    if (cart.length === 0) { toast.error('Adicione itens ao pedido'); return; }
    if (isDono && !selectedAdega) { toast.error('Selecione a adega para registrar a venda'); return; }
    if (!formaPagamento) { toast.error('Escolha a forma de pagamento'); return; }
    if (!dinheiroOk) { toast.error('Valor recebido menor que o total'); return; }
    setSubmitting(true);
    try {
      const itens = cart.filter((c: CartItem) => c.tipo === 'produto').map((c: CartItem) => ({
        produtoId: c.produtoId, unidadeVendaId: c.unidadeVendaId, quantidadeVenda: c.quantidade,
      }));
      const combosSel = cart.filter((c: CartItem) => c.tipo === 'combo').map((c: CartItem) => ({
        comboId: c.comboId, quantidade: c.quantidade,
      }));
      const res = await fetch('/api/vendas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itens, combos: combosSel, formaPagamento,
          valorRecebido: formaPagamento === 'DINHEIRO' ? recebidoNum : undefined,
          adegaId: isDono ? selectedAdega : undefined,
        }),
      });
      const criado = await res.json();
      if (!res.ok) throw new Error(criado?.error ?? 'Erro');
      toast.success('Pedido registrado com sucesso!');
      if (criado?.aviso) toast.warning(criado.aviso);
      if (criado?.pedidoId) setUltimoPedido({ id: criado.pedidoId, total: criado?.total ?? 0, valorRecebido: criado?.valorRecebido ?? null, troco: criado?.troco ?? null });
      setCart([]);
      setFormaPagamento('');
      setRecebido('');
      const adegaQuery = isDono && selectedAdega ? `&adegaId=${selectedAdega}` : '';
      const [movs, prods] = await Promise.all([
        fetch('/api/movimentacoes?tipo=VENDA&limit=50').then(r => r.json()),
        fetch(`/api/produtos?ativo=true&comEstoque=true${adegaQuery}`).then(r => r.json()),
      ]);
      setVendasRecentes(Array.isArray(movs) ? movs : []);
      if (Array.isArray(prods)) setProdutos(prods);
    } catch (err: any) {
      toast.error(err?.message ?? 'Erro ao registrar pedido');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || status === 'loading') {
    return <div className="flex items-center justify-center h-[60vh]"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">Lançar Venda</h1>
          <p className="text-muted-foreground mt-1">Monte o pedido tocando nos produtos</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isDono && (
            <select
              value={selectedAdega}
              onChange={(e) => setSelectedAdega(e.target.value)}
              className="h-9 rounded-lg border border-border bg-card px-3 text-sm"
            >
              <option value="">Selecione a adega</option>
              {adegas.map((a) => (
                <option key={a.id} value={a.id}>{a.nome}</option>
              ))}
            </select>
          )}
          <Button variant="secondary" onClick={() => setHistOpen(true)}>
            <History className="w-4 h-4 mr-2" /> Recentes
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        {/* Totem */}
        <div className="space-y-4">
          {/* Busca */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Buscar produto por nome..."
              value={searchTerm}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Abas de categoria */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {['TODOS', ...(combos.length > 0 ? ['COMBOS'] : []), ...categorias].map((cat: string) => (
              <button
                key={cat}
                onClick={() => setCategoriaAtiva(cat)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap border transition-all ${
                  categoriaAtiva === cat
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:border-primary/50'
                }`}
              >
                {cat === 'TODOS' ? 'Todos' : cat === 'COMBOS' ? '⭐ Combos' : cat}
              </button>
            ))}
          </div>

          {/* Grade de combos */}
          {mostrarCombos && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-primary uppercase tracking-wide flex items-center gap-1"><Layers className="w-3 h-3" /> Combos</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {combosFiltrados.map((c: Combo) => (
                  <button
                    key={c.id}
                    onClick={() => addCombo(c)}
                    aria-disabled={comboIndisponivel(c)}
                    className={`group text-left rounded-xl border-2 p-3 transition-all ${
                      comboIndisponivel(c)
                        ? 'border-destructive/40 bg-destructive/5 opacity-60 cursor-not-allowed'
                        : 'border-primary/40 bg-primary/5 hover:bg-primary/10 hover:border-primary active:scale-95'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${comboIndisponivel(c) ? 'bg-destructive/15' : 'bg-primary/15'}`}>
                        {comboIndisponivel(c) ? <AlertTriangle className="w-4 h-4 text-destructive" /> : <Layers className="w-4 h-4 text-primary" />}
                      </div>
                      <Badge variant={comboIndisponivel(c) ? 'destructive' : 'default'} className="text-[10px]">{comboIndisponivel(c) ? 'ACABOU' : 'COMBO'}</Badge>
                    </div>
                    <p className="font-semibold text-sm leading-tight line-clamp-2">{c.nome}</p>
                    <p className="text-xs text-muted-foreground mt-1">{c.itens?.length ?? 0} itens</p>
                    {comboIndisponivel(c) ? (
                      <p className="mt-2 text-xs font-semibold text-destructive">Item do combo esgotado</p>
                    ) : (
                      <p className="font-bold text-primary mt-2 font-mono">{brl(c.preco)}</p>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Grade de produtos */}
          {mostrarProdutos && (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {produtosFiltrados.map((p: Produto) => {
                const principal = p.unidadesVenda?.find((u: UnidadeVenda) => u.principal) ?? p.unidadesVenda?.[0];
                const esgotado = produtoEsgotado(p);
                return (
                  <button
                    key={p.id}
                    onClick={() => abrirProduto(p)}
                    aria-disabled={esgotado}
                    className={`group relative text-left rounded-xl border p-3 transition-all ${
                      esgotado
                        ? 'border-destructive/40 bg-destructive/5 opacity-60 cursor-not-allowed'
                        : 'border-border bg-card hover:border-primary/60 hover:bg-accent/40 active:scale-95'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${esgotado ? 'bg-destructive/15' : 'bg-primary/10'}`}>
                        {esgotado ? <AlertTriangle className="w-4 h-4 text-destructive" /> : <Beer className="w-4 h-4 text-primary" />}
                      </div>
                      {esgotado && (
                        <Badge variant="destructive" className="text-[10px]">ACABOU</Badge>
                      )}
                    </div>
                    <p className="font-semibold text-sm leading-tight line-clamp-2">{p.nome}</p>
                    <p className="text-xs text-muted-foreground mt-1">{p.categoria?.nome ?? ''}</p>
                    {esgotado ? (
                      <p className="mt-2 text-xs font-semibold text-destructive">Produto esgotado</p>
                    ) : (
                      <>
                        {principal && (
                          <p className="font-bold text-primary mt-2 font-mono">{brl(principal.preco)}<span className="text-[10px] text-muted-foreground font-sans ml-1">/ {principal.nome}</span></p>
                        )}
                        <p className="text-[10px] text-muted-foreground mt-1">
                          Estoque: {estoquePorProduto.get(p.id) ?? 0} {p.unidadeBase}
                          {p.volumeEmbalagem && p.volumeEmbalagem > 0 && (
                            <span className="ml-1 text-primary font-medium">
                              (≈ {formatarEmbalagens(estoquePorProduto.get(p.id) ?? 0, p.volumeEmbalagem)} emb.)
                            </span>
                          )}
                        </p>
                        {(() => {
                          const st = statusEstoque(estoquePorProduto.get(p.id) ?? 0, p.alertaMin ?? 0, p.volumeEmbalagem ?? 0);
                          if (st === 'critico') return <Badge variant="destructive" className="text-[10px] mt-1">BAIXO</Badge>;
                          if (st === 'baixo') return <Badge variant="outline" className="text-[10px] mt-1 border-yellow-500 text-yellow-500">ACABANDO</Badge>;
                          return null;
                        })()}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {mostrarProdutos && produtosFiltrados.length === 0 && !mostrarCombos && (
            <div className="text-center py-16 text-muted-foreground">
              <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p className="text-sm">Nenhum produto encontrado</p>
            </div>
          )}
        </div>

        {/* Carrinho / Pedido */}
        <div className="lg:sticky lg:top-4 h-fit">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShoppingCart className="w-5 h-5 text-primary" /> Pedido
                {totalItens > 0 && <Badge variant="secondary" className="ml-auto">{totalItens}</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {cart.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-8">Toque nos produtos para montar o pedido</p>
              ) : (
                <div className="space-y-2 max-h-[45vh] overflow-y-auto">
                  {cart.map((c: CartItem) => (
                    <div key={c.key} className="flex items-center gap-2 p-2 rounded-lg bg-accent/30">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{c.nome}</p>
                        <p className="text-xs text-muted-foreground truncate">{c.detalhe} · {brl(c.precoUnit)}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button variant="outline" size="icon" className="w-7 h-7" onClick={() => changeQty(c.key, -1)}><Minus className="w-3 h-3" /></Button>
                        <span className="w-6 text-center text-sm font-mono">{c.quantidade}</span>
                        <Button variant="outline" size="icon" className="w-7 h-7" onClick={() => changeQty(c.key, 1)}><Plus className="w-3 h-3" /></Button>
                        <Button variant="ghost" size="icon" className="w-7 h-7 text-destructive" onClick={() => removeItem(c.key)}><Trash2 className="w-3 h-3" /></Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-border pt-3 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="text-2xl font-bold font-mono text-primary">{brl(total)}</span>
              </div>

              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Forma de pagamento">
                {([['DINHEIRO', 'Dinheiro'], ['PIX', 'Pix'], ['CARTAO', 'Cartão']] as const).map(([v, label]) => (
                  <Button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={formaPagamento === v}
                    variant={formaPagamento === v ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setFormaPagamento(v)}
                  >
                    {label}
                  </Button>
                ))}
              </div>

              {formaPagamento === 'DINHEIRO' && (
                <div className="grid grid-cols-2 gap-2 items-end">
                  <div>
                    <label htmlFor="valor-recebido" className="text-xs text-muted-foreground">Valor recebido</label>
                    <Input id="valor-recebido" inputMode="decimal" placeholder="0,00" value={recebido} autoFocus
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRecebido(e.target.value)} />
                  </div>
                  <div className="text-right" aria-live="polite">
                    <p className="text-xs text-muted-foreground">Troco</p>
                    <p className={`text-xl font-bold font-mono ${Number.isFinite(recebidoNum) && trocoAoVivo < 0 ? 'text-destructive' : 'text-emerald-500'}`}>
                      {!Number.isFinite(recebidoNum) ? '—' : trocoAoVivo < 0 ? `Falta ${brl(-trocoAoVivo)}` : brl(trocoAoVivo)}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                {cart.length > 0 && (
                  <Button variant="secondary" onClick={() => setCart([])} className="shrink-0">Limpar</Button>
                )}
                <Button onClick={finalizar} disabled={submitting || cart.length === 0 || !formaPagamento || !dinheiroOk} className="flex-1">
                  {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Check className="w-4 h-4 mr-2" />}
                  Finalizar Pedido
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Dialog de seleção de unidade */}
      <Dialog open={!!produtoDialog} onOpenChange={(o: boolean) => { if (!o) setProdutoDialog(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{produtoDialog?.nome ?? ''}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Selecione a unidade de venda:</p>
            {(produtoDialog?.unidadesVenda ?? []).map((u: UnidadeVenda) => {
              const semEstoque = !!produtoDialog && disponivel(produtoDialog.id) < (u.fator ?? 1);
              return (
              <button
                key={u.id}
                disabled={semEstoque}
                onClick={() => {
                  if (!produtoDialog) return;
                  const erro = checarProduto(produtoDialog.id, produtoDialog.nome, u.fator ?? 1);
                  if (erro) { toast.error(erro); return; }
                  addToCart({
                    key: `prod:${produtoDialog.id}:${u.id}`,
                    tipo: 'produto',
                    nome: produtoDialog.nome,
                    detalhe: u.nome,
                    precoUnit: u.preco ?? 0,
                    produtoId: produtoDialog.id,
                    unidadeVendaId: u.id,
                  });
                  toast.success(`${produtoDialog.nome} (${u.nome}) adicionado`);
                  setProdutoDialog(null);
                }}
                className={`w-full flex items-center justify-between p-3 rounded-lg border transition-all ${
                  semEstoque ? 'border-destructive/40 bg-destructive/5 opacity-60 cursor-not-allowed' : 'border-border hover:border-primary hover:bg-accent/40'
                }`}
              >
                <span className="font-medium text-sm">{u.nome}</span>
                {semEstoque
                  ? <span className="text-xs font-semibold text-destructive">Sem estoque</span>
                  : <span className="font-bold font-mono text-primary">{brl(u.preco)}</span>}
              </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog de vendas recentes */}
      {/* Pedido finalizado: opção de impressão */}
      <Dialog open={!!ultimoPedido} onOpenChange={(o) => { if (!o) setUltimoPedido(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Check className="w-5 h-5 text-primary" /> Pedido finalizado
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg bg-accent/30 p-3 space-y-1">
              <p className="text-sm text-muted-foreground">Pedido</p>
              <p className="font-mono font-semibold">#{ultimoPedido?.id.slice(-6).toUpperCase()}</p>
              <p className="text-sm text-muted-foreground pt-2">Valor pago</p>
              <p className="text-xl font-bold text-primary font-mono">{brl(ultimoPedido?.total ?? 0)}</p>
              {ultimoPedido?.troco != null && (
                <div className="flex justify-between pt-2 text-sm">
                  <span className="text-muted-foreground">Recebido {brl(ultimoPedido.valorRecebido ?? 0)}</span>
                  <span className="font-bold font-mono text-emerald-500">Troco {brl(ultimoPedido.troco)}</span>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                className="flex-1"
                disabled={imprimindo === ultimoPedido?.id}
                onClick={() => ultimoPedido && imprimir(ultimoPedido.id)}
              >
                {imprimindo === ultimoPedido?.id
                  ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  : <Printer className="w-4 h-4 mr-2" />}
                Imprimir pedido
              </Button>
              <Button variant="secondary" onClick={() => setUltimoPedido(null)}>Fechar</Button>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              Cada impressão gera uma via numerada (Via 1, Via 2, ...).
            </p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={histOpen} onOpenChange={setHistOpen}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><History className="w-5 h-5 text-primary" /> Vendas Recentes</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {vendasRecentes.map((v: Movimentacao) => (
              <div key={v.id} className="flex items-center justify-between p-3 rounded-lg bg-accent/30">
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{v.produtoNome}{v.observacao ? ` • ${v.observacao}` : ''}</p>
                  <p className="text-xs text-muted-foreground">{v.quantidadeVenda ?? 0} {v.unidadeVendaNome ?? ''} · {v.quantidadeBase} base</p>
                  {v.pedidoId ? (
                    <span className="inline-flex mt-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border border-primary/30 bg-primary/10 text-primary">
                      Pedido #{v.pedidoId.slice(-6).toUpperCase()}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <p className="text-xs text-muted-foreground font-mono">
                    {v.createdAt ? new Date(v.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : ''}
                  </p>
                  <Button
                    size="icon"
                    variant="secondary"
                    className="h-8 w-8"
                    title="Imprimir pedido"
                    disabled={imprimindo === (v.pedidoId ?? v.id)}
                    onClick={() => imprimir(v.pedidoId ?? v.id)}
                  >
                    {imprimindo === (v.pedidoId ?? v.id)
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Printer className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
            ))}
            {vendasRecentes.length === 0 && <p className="text-center text-muted-foreground py-8 text-sm">Nenhuma venda registrada</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
