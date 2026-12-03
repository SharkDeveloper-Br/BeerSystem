'use client';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Package, AlertTriangle, Activity, TrendingUp, Beer, Loader2, CalendarClock } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';
import { formatarEmbalagens } from '@/lib/estoque';

interface AdegaOpt { id: string; nome: string; }

const RankingChart = dynamic(() => import('./ranking-chart'), { ssr: false, loading: () => <div className="h-64 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div> });

interface EstoqueItem {
  id: string;
  nome: string;
  categoriaNome: string;
  unidadeBase: string;
  alertaMin: number;
  volumeEmbalagem: number;
  estoqueAtual: number;
  unidadesVenda: { id: string; nome: string; fator: number; principal: boolean }[];
}

interface RankingItem {
  produtoId: string;
  produtoNome: string;
  unidadeBase: string;
  totalVendido: number;
}

interface DashboardData {
  totalProdutos: number;
  produtosEmAlerta: number;
  lotesValidade?: number;
  movsHoje: number;
  estoque: EstoqueItem[];
  ranking: RankingItem[];
}

export default function DashboardContent() {
  const { data: session, status } = useSession() || {};
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [adegas, setAdegas] = useState<AdegaOpt[]>([]);
  const [selectedAdega, setSelectedAdega] = useState<string>('all');
  const isDono = (session?.user as any)?.papel === 'DONO';

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
      return;
    }
    const papel = (session?.user as any)?.papel;
    if (papel === 'FUNCIONARIO') {
      router.replace('/vendas');
      return;
    }
    if (papel === 'ADEGA' && (session?.user as any)?.primeiroAcesso) {
      router.replace('/onboarding');
      return;
    }
    if (status === 'authenticated' && papel === 'DONO') {
      fetch('/api/adegas')
        .then(r => r.json())
        .then(d => { if (Array.isArray(d)) setAdegas(d.map((a: any) => ({ id: a.id, nome: a.nome }))); })
        .catch(() => {});
    }
  }, [status, session, router]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    const papel = (session?.user as any)?.papel;
    if (papel === 'FUNCIONARIO') return;
    if (papel === 'ADEGA' && (session?.user as any)?.primeiroAcesso) return;
    setLoading(true);
    const qs = isDono && selectedAdega !== 'all' ? `?adegaId=${selectedAdega}` : '';
    fetch(`/api/dashboard${qs}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => { toast.error('Erro ao carregar dashboard'); setLoading(false); });
  }, [status, session, isDono, selectedAdega]);

  if (loading || status === 'loading') {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const alertas = (data?.estoque ?? []).filter((p: EstoqueItem) => (p?.estoqueAtual ?? 0) < (p?.alertaMin ?? 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Visão geral do estoque e vendas</p>
        </div>
        {isDono && (
          <div className="w-full sm:w-64">
            <Select value={selectedAdega} onValueChange={setSelectedAdega}>
              <SelectTrigger>
                <SelectValue placeholder="Filtrar por adega" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as adegas</SelectItem>
                {adegas.map((a) => (
                  <SelectItem key={a.id} value={a.id}>{a.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total de Produtos</p>
                <p className="text-3xl font-bold font-mono mt-1">{data?.totalProdutos ?? 0}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <Package className="w-6 h-6 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Produtos em Alerta</p>
                <p className="text-3xl font-bold font-mono mt-1">{data?.produtosEmAlerta ?? 0}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-destructive/10 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-destructive" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Link href="/estoque" className="block">
          <Card className="h-full hover:border-amber-500/50 transition-colors">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Lotes vencendo (30 dias)</p>
                  <p className="text-3xl font-bold font-mono mt-1">{data?.lotesValidade ?? 0}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center">
                  <CalendarClock className="w-6 h-6 text-amber-500" />
                </div>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Movimentações Hoje</p>
                <p className="text-3xl font-bold font-mono mt-1">{data?.movsHoje ?? 0}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-chart-2/10 flex items-center justify-center">
                <Activity className="w-6 h-6" style={{ color: 'hsl(var(--chart-2))' }} />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ranking */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <TrendingUp className="w-5 h-5 text-primary" />
              Top 10 Mais Vendidos (30 dias)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(data?.ranking?.length ?? 0) > 0 ? (
              <RankingChart data={data?.ranking ?? []} />
            ) : (
              <p className="text-muted-foreground text-sm text-center py-8">Nenhuma venda registrada</p>
            )}
          </CardContent>
        </Card>

        {/* Alertas */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <AlertTriangle className="w-5 h-5 text-destructive" />
              Alertas de Reposição
            </CardTitle>
          </CardHeader>
          <CardContent>
            {alertas?.length > 0 ? (
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {alertas.map((p: EstoqueItem) => (
                  <div key={p?.id} className="flex items-center justify-between p-3 rounded-lg bg-destructive/5 border border-destructive/20">
                    <div>
                      <p className="font-medium text-sm">{p?.nome ?? ''}</p>
                      <p className="text-xs text-muted-foreground">{p?.categoriaNome ?? ''}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant="destructive" className="font-mono text-xs">
                        {p?.volumeEmbalagem > 0
                          ? `${formatarEmbalagens(p.estoqueAtual, p.volumeEmbalagem)} emb. (${p.estoqueAtual} ${p.unidadeBase})`
                          : `${p?.estoqueAtual ?? 0} ${p?.unidadeBase ?? ''}`
                        }
                      </Badge>
                      <p className="text-xs text-muted-foreground mt-1">
                        Mín: {p?.volumeEmbalagem > 0 ? `${formatarEmbalagens(p.alertaMin, p.volumeEmbalagem)} emb. (${p.alertaMin})` : p?.alertaMin ?? 0}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Beer className="w-10 h-10 mx-auto text-primary/30 mb-2" />
                <p className="text-muted-foreground text-sm">Todos os produtos estão abastecidos</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Estoque Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Package className="w-5 h-5 text-primary" />
            Estoque Atual
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground">Produto</th>
                  <th className="text-left py-3 px-2 font-medium text-muted-foreground hidden sm:table-cell">Categoria</th>
                  <th className="text-right py-3 px-2 font-medium text-muted-foreground">Estoque</th>
                  <th className="text-right py-3 px-2 font-medium text-muted-foreground hidden sm:table-cell">Alerta Mín.</th>
                  <th className="text-center py-3 px-2 font-medium text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody>
                {(data?.estoque ?? []).map((p: EstoqueItem) => {
                  const emAlerta = (p?.estoqueAtual ?? 0) < (p?.alertaMin ?? 0);
                  return (
                    <tr key={p?.id} className="border-b border-border/50 hover:bg-accent/30 transition-colors">
                      <td className="py-3 px-2 font-medium">{p?.nome ?? ''}</td>
                      <td className="py-3 px-2 text-muted-foreground hidden sm:table-cell">{p?.categoriaNome ?? ''}</td>
                      <td className="py-3 px-2 text-right font-mono">
                        {p?.estoqueAtual ?? 0} <span className="text-muted-foreground text-xs">{p?.unidadeBase ?? ''}</span>
                        {p?.volumeEmbalagem > 0 && (
                          <span className="block text-xs text-primary">
                            ≈ {formatarEmbalagens(p.estoqueAtual, p.volumeEmbalagem)} emb.
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-muted-foreground hidden sm:table-cell">
                        {p?.alertaMin ?? 0}
                        {p?.volumeEmbalagem > 0 && (
                          <span className="block text-xs text-primary">
                            ≈ {formatarEmbalagens(p.alertaMin, p.volumeEmbalagem)} emb.
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center">
                        {emAlerta ? (
                          <Badge variant="destructive" className="text-xs">Baixo</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs">OK</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {(data?.estoque?.length ?? 0) === 0 && (
              <p className="text-center text-muted-foreground py-8">Nenhum produto cadastrado</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
