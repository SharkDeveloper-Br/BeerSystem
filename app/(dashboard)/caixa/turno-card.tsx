'use client';
import { useState, useEffect, useCallback } from 'react';
import { Loader2, Lock, Unlock, AlertTriangle } from 'lucide-react';
import { MOTIVOS } from '@/lib/caixa';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

type Forma = 'DINHEIRO' | 'PIX' | 'CARTAO';
type PorForma = Record<Forma, number>;
interface Turno {
  id: string;
  saldoInicial: number;
  abertoEm: string;
  fechadoEm: string | null;
  abertoPor: string;
  fechadoPor: string | null;
  status: 'ABERTO' | 'CONFERENCIA' | 'FECHADO';
  motivo: string | null;
  justificativa: string | null;
  justificadoPor: string | null;
  esperado?: PorForma;
  contado?: PorForma;
  diferenca?: PorForma;
}

const FORMAS: [Forma, string, string][] = [
  ['DINHEIRO', 'Dinheiro', 'gaveta'],
  ['PIX', 'Pix', 'extrato do banco'],
  ['CARTAO', 'Cartão', 'maquininha'],
];
const brl = (v: number) => `R$ ${Number(v ?? 0).toFixed(2).replace('.', ',')}`;
const hora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const corDif = (v: number) => (v === 0 ? 'text-emerald-500' : v < 0 ? 'text-destructive' : 'text-amber-500');
const fmtDif = (v: number) => (v === 0 ? 'OK' : `${v > 0 ? '+' : ''}${brl(v)}`);
// Aceita "12,50" e "12.50"
const num = (s: string) => s.trim().replace(',', '.');

function Resultado({ t }: { t: Turno }) {
  return (
    <div className="grid grid-cols-4 gap-x-3 gap-y-1 text-sm">
      <span className="text-muted-foreground text-xs">Forma</span>
      <span className="text-muted-foreground text-xs text-right">Esperado</span>
      <span className="text-muted-foreground text-xs text-right">Informado</span>
      <span className="text-muted-foreground text-xs text-right">Diferença</span>
      {FORMAS.map(([f, label]) => (
        <div key={f} className="contents">
          <span>{label}</span>
          <span className="font-mono text-right">{brl(t.esperado![f])}</span>
          <span className="font-mono text-right">{brl(t.contado![f])}</span>
          <span className={`font-mono text-right font-semibold ${corDif(t.diferenca![f])}`}>{fmtDif(t.diferenca![f])}</span>
        </div>
      ))}
    </div>
  );
}

export default function TurnoCard({ adegaId }: { adegaId?: string }) {
  const [aberto, setAberto] = useState<Turno | null>(null);
  const [fechados, setFechados] = useState<Turno[]>([]);
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [saldo, setSaldo] = useState('');
  const [contado, setContado] = useState<Record<Forma, string>>({ DINHEIRO: '', PIX: '', CARTAO: '' });
  const [ultimo, setUltimo] = useState<Turno | null>(null);
  const [motivo, setMotivo] = useState('');
  const [texto, setTexto] = useState('');

  const carregar = useCallback(() => {
    setLoading(true);
    fetch(`/api/caixa/turno${adegaId ? `?adegaId=${adegaId}` : ''}`)
      .then(r => r.json())
      .then(d => {
        if (d?.error) throw new Error(d.error);
        setAberto(d.aberto);
        setFechados(d.fechados ?? []);
      })
      .catch((e) => toast.error(e?.message ?? 'Erro ao carregar o turno'))
      .finally(() => setLoading(false));
  }, [adegaId]);

  useEffect(() => { setUltimo(null); carregar(); }, [carregar]);

  const enviar = async (method: 'POST' | 'PATCH', body: any) => {
    setEnviando(true);
    try {
      const res = await fetch('/api/caixa/turno', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, adegaId }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d?.error ?? 'Erro');
      return d as Turno;
    } catch (e: any) {
      toast.error(e?.message ?? 'Erro');
      return null;
    } finally {
      setEnviando(false);
    }
  };

  const abrir = async () => {
    if (!saldo.trim()) { toast.error('Informe o saldo inicial (troco na gaveta)'); return; }
    const t = await enviar('POST', { saldoInicial: num(saldo) });
    if (t) { toast.success('Turno aberto'); setSaldo(''); setUltimo(null); carregar(); }
  };

  const fechar = async () => {
    if (FORMAS.some(([f]) => !contado[f].trim())) { toast.error('Preencha os três valores (use 0 se não teve)'); return; }
    const t = await enviar('PATCH', {
      contado: { DINHEIRO: num(contado.DINHEIRO), PIX: num(contado.PIX), CARTAO: num(contado.CARTAO) },
    });
    if (t) {
      setContado({ DINHEIRO: '', PIX: '', CARTAO: '' });
      if (t.status === 'FECHADO') { toast.success('Caixa bateu. Turno fechado'); setUltimo(t); }
      else toast.warning('Caixa não bateu. Justifique a diferença');
      carregar();
    }
  };

  const justificar = async () => {
    if (!motivo) { toast.error('Escolha o motivo'); return; }
    if (texto.trim().length < 10) { toast.error('Explique a diferença (mínimo 10 letras)'); return; }
    const t = await enviar('PATCH', { acao: 'justificar', motivo, justificativa: texto });
    if (t) { toast.success('Justificado. Turno fechado'); setUltimo(t); setMotivo(''); setTexto(''); carregar(); }
  };

  if (loading) {
    return <Card><CardContent className="p-6 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></CardContent></Card>;
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          {aberto?.status === 'CONFERENCIA' ? <AlertTriangle className="w-4 h-4 text-destructive" />
            : aberto ? <Unlock className="w-4 h-4 text-emerald-500" /> : <Lock className="w-4 h-4 text-muted-foreground" />}
          {aberto?.status === 'CONFERENCIA' ? 'Caixa não bateu: justificativa pendente' : aberto ? 'Turno aberto' : 'Turno fechado'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {ultimo && (
          <div className="rounded-lg border border-border p-3 space-y-2">
            <p className="text-sm font-medium">Resultado do fechamento</p>
            <Resultado t={ultimo} />
          </div>
        )}

        {aberto?.status === 'CONFERENCIA' ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Contado por {aberto.fechadoPor} em {hora(aberto.fechadoEm!)}. Os valores não mudam mais.
            </p>
            <Resultado t={aberto} />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label htmlFor="motivo" className="text-xs">Motivo</Label>
                <select id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">Selecione</option>
                  {Object.entries(MOTIVOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="justificativa" className="text-xs">Explicação ({texto.trim().length}/10 mín.)</Label>
                <textarea id="justificativa" value={texto} maxLength={500} rows={2}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Ex.: dei R$ 5 a mais de troco na venda das 22h"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
              </div>
            </div>
            <Button onClick={justificar} disabled={enviando}>
              {enviando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Justificar e fechar
            </Button>
          </div>
        ) : !aberto ? (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div>
              <Label htmlFor="saldo-inicial" className="text-xs">Saldo inicial (troco na gaveta)</Label>
              <Input id="saldo-inicial" inputMode="decimal" placeholder="0,00" value={saldo}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSaldo(e.target.value)} className="w-40" />
            </div>
            <Button onClick={abrir} disabled={enviando}>
              {enviando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Abrir turno
            </Button>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Desde {hora(aberto.abertoEm)} por {aberto.abertoPor} · saldo inicial {brl(aberto.saldoInicial)}
            </p>
            {aberto.esperado && (
              <div className="grid grid-cols-3 gap-2">
                {FORMAS.map(([f, label]) => (
                  <div key={f} className="rounded-lg bg-accent/30 p-2">
                    <p className="text-xs text-muted-foreground">{label} esperado</p>
                    <p className="font-mono font-semibold">{brl(aberto.esperado![f])}</p>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {FORMAS.map(([f, label, onde]) => (
                <div key={f}>
                  <Label htmlFor={`contado-${f}`} className="text-xs">{label} ({onde})</Label>
                  <Input id={`contado-${f}`} inputMode="decimal" placeholder="0,00" value={contado[f]}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setContado({ ...contado, [f]: e.target.value })} />
                </div>
              ))}
            </div>
            <Button onClick={fechar} disabled={enviando} variant="secondary">
              {enviando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Contar e fechar
            </Button>
          </>
        )}

        {fechados.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Turnos anteriores ({fechados.length})</summary>
            <div className="space-y-3 mt-3">
              {fechados.map((t) => (
                <div key={t.id} className="rounded-lg border border-border p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-xs text-muted-foreground">
                      {hora(t.abertoEm)} até {hora(t.fechadoEm!)} · contou: {t.fechadoPor ?? '-'}
                    </p>
                    {t.motivo
                      ? <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-destructive/15 text-destructive">Diferença justificada</span>
                      : <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">Bateu</span>}
                  </div>
                  <Resultado t={t} />
                  {t.motivo && (
                    <div className="text-xs rounded bg-destructive/10 p-2">
                      <p><b>{t.motivo}</b> · por {t.justificadoPor ?? '-'}</p>
                      <p className="text-muted-foreground mt-1 whitespace-pre-wrap">{t.justificativa}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
