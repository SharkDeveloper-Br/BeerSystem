'use client';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Calculator, Loader2, Banknote, Receipt, ChevronDown, ChevronUp, Printer } from 'lucide-react';
import { imprimirPedido } from '@/lib/recibo';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import TurnoCard from './turno-card';

interface PedidoItem {
  produtoNome: string;
  quantidadeVenda: number | null;
  unidadeVendaNome: string | null;
  observacao: string | null;
}
interface Pedido {
  id: string;
  total: number;
  usuarioNome: string;
  createdAt: string;
  itens: PedidoItem[];
  avulsa?: boolean;
  formaPagamento?: 'DINHEIRO' | 'PIX' | 'CARTAO';
  valorRecebido?: number | null;
  troco?: number | null;
}
interface UsuarioOpt { id: string; nome: string; papel: string; }
interface CaixaData {
  pedidos: Pedido[];
  totalVendido: number;
  contagem: number;
  usuarios?: UsuarioOpt[];
}
interface AdegaOpt { id: string; nome: string; }

const brl = (v: number) => `R$ ${Number(v ?? 0).toFixed(2).replace('.', ',')}`;
const formaLabel: Record<string, string> = { DINHEIRO: 'Dinheiro', PIX: 'Pix', CARTAO: 'Cartão' };
const papelLabel: Record<string, string> = { DONO: 'Dono', ADEGA: 'Adega', FUNCIONARIO: 'Funcionário' };
const fmtData = (iso: string) => {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
};
const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function CaixaContent() {
  const { data: session, status } = useSession() || {};
  const isDono = (session?.user as any)?.papel === 'DONO';
  const [adegas, setAdegas] = useState<AdegaOpt[]>([]);
  const [selectedAdega, setSelectedAdega] = useState('');
  const [de, setDe] = useState(hojeISO());
  const [ate, setAte] = useState(hojeISO());
  const [selectedUsuario, setSelectedUsuario] = useState('');
  const [usuarios, setUsuarios] = useState<UsuarioOpt[]>([]);
  const [data, setData] = useState<CaixaData | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandido, setExpandido] = useState<string | null>(null);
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

  useEffect(() => {
    if (status === 'authenticated' && isDono) {
      fetch('/api/adegas').then(r => r.json()).then(d => {
        if (Array.isArray(d)) setAdegas(d.map((a: any) => ({ id: a.id, nome: a.nome })));
      }).catch(() => {});
    }
  }, [status, isDono]);

  const carregar = () => {
    if (isDono && !selectedAdega) { setData(null); return; }
    setLoading(true);
    const params = new URLSearchParams();
    params.set('de', de);
    params.set('ate', ate);
    if (isDono && selectedAdega) params.set('adegaId', selectedAdega);
    if (selectedUsuario) params.set('usuarioId', selectedUsuario);
    fetch(`/api/caixa?${params.toString()}`)
      .then(r => r.json())
      .then(d => {
        if (d?.error) { setData(null); return; }
        setData(d);
        if (Array.isArray(d?.usuarios)) setUsuarios(d.usuarios);
      })
      .catch(() => toast.error('Erro ao carregar o caixa'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (status !== 'authenticated') return;
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, selectedAdega, selectedUsuario, de, ate]);

  // Ao trocar de adega, limpa o usuário selecionado (pode não pertencer à nova loja)
  useEffect(() => {
    setSelectedUsuario('');
    setUsuarios([]);
  }, [selectedAdega]);

  const atalho = (dias: number) => {
    const hoje = new Date();
    const inicio = new Date();
    inicio.setDate(hoje.getDate() - dias);
    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    setDe(fmt(inicio));
    setAte(fmt(hoje));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight">Caixa</h1>
          <p className="text-muted-foreground mt-1">Pedidos e total vendido no período</p>
        </div>
        {isDono && (
          <select
            value={selectedAdega}
            onChange={(e) => setSelectedAdega(e.target.value)}
            className="h-9 rounded-lg border border-border bg-card px-3 text-sm"
          >
            <option value="">Selecione a adega</option>
            {adegas.map((a) => (<option key={a.id} value={a.id}>{a.nome}</option>))}
          </select>
        )}
      </div>

      {/* Turno fica fora do loading do período: não recarrega ao trocar filtro */}
      {!(isDono && !selectedAdega) && <TurnoCard adegaId={isDono ? selectedAdega : undefined} />}

      {/* Filtros de período */}
      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row md:items-end gap-3 flex-wrap">
          <div><Label className="text-xs">De</Label><Input type="date" value={de} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDe(e.target.value)} className="w-auto" /></div>
          <div><Label className="text-xs">Até</Label><Input type="date" value={ate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAte(e.target.value)} className="w-auto" /></div>
          {(usuarios?.length ?? 0) > 0 && (
            <div>
              <Label className="text-xs">Usuário</Label>
              <select
                value={selectedUsuario}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedUsuario(e.target.value)}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm min-w-[180px] block"
              >
                <option value="">Todos</option>
                {usuarios.map((u) => (
                  <option key={u.id} value={u.id}>{u.nome} ({papelLabel[u.papel] ?? u.papel})</option>
                ))}
              </select>
            </div>
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => { setDe(hojeISO()); setAte(hojeISO()); }}>Hoje</Button>
            <Button variant="outline" size="sm" onClick={() => atalho(7)}>7 dias</Button>
            <Button variant="outline" size="sm" onClick={() => atalho(30)}>30 dias</Button>
          </div>
        </CardContent>
      </Card>

      {isDono && !selectedAdega ? (
        <div className="text-center py-20 text-muted-foreground">
          <Calculator className="w-10 h-10 mx-auto mb-2 opacity-40" />
          <p className="text-sm">Selecione uma adega para ver o caixa</p>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : (
        <>
          {/* Resumo do filtro aplicado */}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Mostrando:</span>
            <Badge variant="secondary" className="font-mono">
              {de === ate ? fmtData(de) : `${fmtData(de)} a ${fmtData(ate)}`}
            </Badge>
            <Badge variant="secondary">
              {selectedUsuario
                ? (usuarios.find((u) => u.id === selectedUsuario)?.nome ?? 'Usuário')
                : 'Todos os usuários'}
            </Badge>
          </div>

          {/* Totais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-muted-foreground text-xs"><Banknote className="w-4 h-4" /> Total vendido</div><p className="text-2xl font-bold font-mono text-primary mt-1">{brl(data?.totalVendido ?? 0)}</p></CardContent></Card>
            <Card><CardContent className="p-4"><div className="flex items-center gap-2 text-muted-foreground text-xs"><Receipt className="w-4 h-4" /> Pedidos</div><p className="text-2xl font-bold mt-1">{data?.contagem ?? 0}</p></CardContent></Card>
          </div>

          {/* Lista de pedidos */}
          {(data?.pedidos?.length ?? 0) === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Receipt className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p className="text-sm">Nenhum pedido no período selecionado</p>
            </div>
          ) : (
            <div className="space-y-2">
              {data!.pedidos.map((p: Pedido) => {
                const aberto = expandido === p.id;
                return (
                  <Card key={p.id}>
                    <CardContent className="p-0">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setExpandido(aberto ? null : p.id)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setExpandido(aberto ? null : p.id); }}
                        className="w-full flex items-center justify-between gap-3 p-4 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border border-primary/30 bg-primary/10 text-primary">
                              #{p.id.slice(-6).toUpperCase()}
                            </span>
                            <span className="font-mono text-sm text-muted-foreground">
                              {p.createdAt ? new Date(p.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : ''}
                            </span>
                            <Badge variant="secondary" className="text-[10px]">{p.usuarioNome}</Badge>
                            {p.formaPagamento && (
                              <Badge variant="outline" className="text-[10px]">{formaLabel[p.formaPagamento]}</Badge>
                            )}
                            {p.avulsa && (
                              <Badge variant="outline" className="text-[10px]">Manual</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 truncate">
                            {p.itens.length} {p.itens.length === 1 ? 'item' : 'itens'}
                            {p.troco != null && ` · recebido ${brl(p.valorRecebido ?? 0)} · troco ${brl(p.troco)}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold font-mono text-primary">{brl(p.total)}</span>
                          <Button
                            size="icon"
                            variant="secondary"
                            className="h-8 w-8"
                            title="Imprimir pedido"
                            disabled={imprimindo === p.id}
                            onClick={(e) => { e.stopPropagation(); imprimir(p.id); }}
                          >
                            {imprimindo === p.id
                              ? <Loader2 className="w-4 h-4 animate-spin" />
                              : <Printer className="w-4 h-4" />}
                          </Button>
                          {aberto ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                        </div>
                      </div>
                      {aberto && (
                        <div className="px-4 pb-4 space-y-1 border-t border-border pt-3">
                          {p.itens.map((it: PedidoItem, idx: number) => (
                            <div key={idx} className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">
                                {it.quantidadeVenda ?? ''}{it.unidadeVendaNome ? ` ${it.unidadeVendaNome}` : ''} · {it.produtoNome}
                                {it.observacao ? ` (${it.observacao})` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
