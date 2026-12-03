'use client';
import { useState, useEffect, useCallback } from 'react';
import { CalendarClock, Loader2, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface LoteAlerta {
  loteId: string;
  produtoId: string;
  produtoNome: string;
  unidadeBase: string;
  volumeEmbalagem: number;
  saldo: number;
  validade: string;
  dias: number;
  vencido: boolean;
}

const fmtData = (iso: string) => iso.split('-').reverse().join('/');
const fmtSaldo = (l: LoteAlerta) =>
  l.volumeEmbalagem > 0 && l.saldo >= l.volumeEmbalagem
    ? `${Math.floor(l.saldo / l.volumeEmbalagem)} emb. (${l.saldo} ${l.unidadeBase})`
    : `${l.saldo} ${l.unidadeBase}`;
const fmtDias = (d: number) => (d < 0 ? `venceu há ${-d} dia${d === -1 ? '' : 's'}` : d === 0 ? 'vence hoje' : `vence em ${d} dia${d === 1 ? '' : 's'}`);

// Lotes vencidos ou vencendo em 30 dias, com baixa do vencido como perda
export default function ValidadeCard({ adegaId, atualizar }: { adegaId?: string; atualizar: number }) {
  const [lotes, setLotes] = useState<LoteAlerta[] | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);

  const carregar = useCallback(() => {
    fetch(`/api/estoque/validade${adegaId ? `?adegaId=${adegaId}` : ''}`)
      .then(r => r.json())
      .then(d => setLotes(Array.isArray(d?.lotes) ? d.lotes : []))
      .catch(() => setLotes([]));
  }, [adegaId]);

  useEffect(() => { carregar(); }, [carregar, atualizar]);

  const baixar = async (l: LoteAlerta) => {
    if (!confirm(`Baixar ${fmtSaldo(l)} de ${l.produtoNome} como perda por vencimento?`)) return;
    setBaixando(l.loteId);
    try {
      const res = await fetch('/api/movimentacoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          produtoId: l.produtoId, tipo: 'PERDA', quantidadeBase: l.saldo,
          loteId: l.loteId, observacao: `Vencimento ${fmtData(l.validade)}`, adegaId,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d?.error ?? 'Erro');
      toast.success('Lote vencido baixado como perda');
      carregar();
    } catch (e: any) {
      toast.error(e?.message ?? 'Erro ao baixar o lote');
    } finally {
      setBaixando(null);
    }
  };

  if (!lotes || lotes.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <CalendarClock className="w-5 h-5 text-amber-500" /> Validade
          <span className="text-xs font-normal text-muted-foreground">vencidos e vencendo em 30 dias</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {lotes.map((l) => (
          <div key={l.loteId} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div className="min-w-0">
              <p className="font-medium text-sm truncate">{l.produtoNome}</p>
              <p className="text-xs text-muted-foreground">
                Sobra {fmtSaldo(l)} · validade {fmtData(l.validade)}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${l.vencido ? 'bg-destructive/15 text-destructive' : 'bg-amber-500/15 text-amber-500'}`}>
                {fmtDias(l.dias)}
              </span>
              {l.vencido && (
                <Button size="sm" variant="destructive" disabled={baixando === l.loteId} onClick={() => baixar(l)}>
                  {baixando === l.loteId ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1" />}
                  Baixar como perda
                </Button>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
