'use client';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import {
  History,
  Loader2,
  Filter,
  ArrowDownCircle,
  ShoppingCart,
  SlidersHorizontal,
  AlertTriangle,
  User as UserIcon,
  Printer,
} from 'lucide-react';
import { imprimirPedido } from '@/lib/recibo';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

interface Mov {
  id: string;
  pedidoId: string | null;
  produtoNome: string;
  tipo: string;
  quantidadeBase: number;
  unidadeVendaNome: string | null;
  quantidadeVenda: number | null;
  usuarioNome: string;
  usuarioPapel: string;
  observacao: string | null;
  createdAt: string;
}

const tipoMeta: Record<string, { label: string; classes: string; Icon: any }> = {
  ENTRADA: { label: 'Entrada', classes: 'bg-green-500/10 text-green-400 border-green-500/30', Icon: ArrowDownCircle },
  VENDA: { label: 'Venda', classes: 'bg-blue-500/10 text-blue-400 border-blue-500/30', Icon: ShoppingCart },
  AJUSTE: { label: 'Ajuste', classes: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30', Icon: SlidersHorizontal },
  PERDA: { label: 'Perda', classes: 'bg-red-500/10 text-red-400 border-red-500/30', Icon: AlertTriangle },
};

const papelMeta: Record<string, { label: string; classes: string }> = {
  DONO: { label: 'Dono', classes: 'bg-primary/10 text-primary border-primary/30' },
  ADEGA: { label: 'Adega', classes: 'bg-blue-500/10 text-blue-400 border-blue-500/30' },
  FUNCIONARIO: { label: 'Funcionário', classes: 'bg-green-500/10 text-green-400 border-green-500/30' },
};

export default function MovimentacoesContent() {
  const { data: session, status } = useSession() || {};
  const [movs, setMovs] = useState<Mov[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroDe, setFiltroDe] = useState('');
  const [filtroAte, setFiltroAte] = useState('');
  const papel = (session?.user as any)?.papel ?? '';
  const [imprimindo, setImprimindo] = useState<string | null>(null);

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

  const loadData = async (tipo?: string, de?: string, ate?: string) => {
    try {
      const params = new URLSearchParams();
      if (tipo) params.set('tipo', tipo);
      if (de) params.set('de', de);
      if (ate) params.set('ate', ate);
      params.set('limit', '200');
      const data = await fetch(`/api/movimentacoes?${params.toString()}`).then((r) => r.json());
      setMovs(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Erro ao carregar');
    }
    setLoading(false);
  };

  useEffect(() => {
    if (status === 'authenticated') loadData();
  }, [status]);

  const applyFilters = () => {
    setLoading(true);
    loadData(filtroTipo, filtroDe, filtroAte);
  };

  const clearFilters = () => {
    setFiltroTipo('');
    setFiltroDe('');
    setFiltroAte('');
    setLoading(true);
    loadData();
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
      <div>
        <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight flex items-center gap-2">
          <History className="h-7 w-7 text-primary" /> Histórico de Pedidos
        </h1>
        <p className="text-muted-foreground mt-1">
          {papel === 'FUNCIONARIO' ? 'Seus pedidos recentes' : 'Todos os pedidos e movimentações do estoque'}
        </p>
      </div>

      {papel !== 'FUNCIONARIO' && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-2">
                <Label className="text-xs">Tipo</Label>
                <select
                  value={filtroTipo}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFiltroTipo(e.target.value)}
                  className="h-10 px-3 rounded-md border border-input bg-background text-sm min-w-[120px]"
                >
                  <option value="">Todos</option>
                  <option value="ENTRADA">Entrada</option>
                  <option value="VENDA">Venda</option>
                  <option value="AJUSTE">Ajuste</option>
                  <option value="PERDA">Perda</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">De</Label>
                <Input type="date" value={filtroDe} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFiltroDe(e.target.value)} className="w-auto" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Até</Label>
                <Input type="date" value={filtroAte} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFiltroAte(e.target.value)} className="w-auto" />
              </div>
              <Button onClick={applyFilters} size="sm"><Filter className="w-4 h-4 mr-1" /> Filtrar</Button>
              <Button onClick={clearFilters} variant="secondary" size="sm">Limpar</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {(movs?.length ?? 0) === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            <History className="h-10 w-10 mx-auto mb-3 opacity-40" />
            Nenhum pedido encontrado.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {movs.map((m) => {
            const meta = tipoMeta[m?.tipo ?? ''] ?? tipoMeta.AJUSTE;
            const Icon = meta.Icon;
            const pm = papelMeta[m?.usuarioPapel ?? ''] ?? { label: m?.usuarioPapel ?? '', classes: 'bg-muted text-muted-foreground border-border' };
            return (
              <Card key={m?.id} className="overflow-hidden">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold leading-tight">{m?.produtoNome ?? ''}</div>
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border shrink-0 ${meta.classes}`}>
                      <Icon className="h-3.5 w-3.5" /> {meta.label}
                    </span>
                  </div>

                  {m?.pedidoId ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border border-primary/30 bg-primary/10 text-primary">
                      Pedido #{m.pedidoId.slice(-6).toUpperCase()}
                    </span>
                  ) : null}

                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold">
                      {m?.quantidadeVenda ? m.quantidadeVenda : m?.quantidadeBase ?? 0}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {m?.quantidadeVenda ? (m?.unidadeVendaNome ?? 'un') : 'base'}
                    </span>
                    {m?.quantidadeVenda ? (
                      <span className="text-xs text-muted-foreground ml-auto">({m?.quantidadeBase} base)</span>
                    ) : null}
                  </div>

                  {m?.observacao ? (
                    <p className="text-xs text-muted-foreground bg-muted/40 rounded-md px-2 py-1">{m.observacao}</p>
                  ) : null}

                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted shrink-0">
                        <UserIcon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{m?.usuarioNome ?? ''}</div>
                        <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium border ${pm.classes}`}>
                          {pm.label}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {m?.tipo === 'VENDA' ? (
                        <Button
                          size="icon"
                          variant="secondary"
                          className="h-8 w-8"
                          title="Imprimir pedido"
                          disabled={imprimindo === (m.pedidoId ?? m.id)}
                          onClick={() => imprimir(m.pedidoId ?? m.id)}
                        >
                          {imprimindo === (m.pedidoId ?? m.id)
                            ? <Loader2 className="w-4 h-4 animate-spin" />
                            : <Printer className="w-4 h-4" />}
                        </Button>
                      ) : null}
                    <div className="text-right text-xs text-muted-foreground font-mono">
                      {m?.createdAt
                        ? new Date(m.createdAt).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'America/Sao_Paulo',
                          })
                        : ''}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
