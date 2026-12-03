// Fechamento de caixa: cada forma de pagamento é conferida separada.
// Só o dinheiro fica na gaveta (soma o saldo inicial); Pix confere com o banco, cartão com a maquininha.
export const FORMAS = ['DINHEIRO', 'PIX', 'CARTAO'] as const;
export type Forma = (typeof FORMAS)[number];
export type PorForma = Record<Forma, number>;

const r2 = (v: number) => Math.round(v * 100) / 100;

export function ehForma(v: unknown): v is Forma {
  return typeof v === 'string' && (FORMAS as readonly string[]).includes(v);
}

export function calcularEsperado(saldoInicial: number, vendas: { forma: Forma; valor: number }[]): PorForma {
  const out: PorForma = { DINHEIRO: saldoInicial, PIX: 0, CARTAO: 0 };
  for (const v of vendas) out[v.forma] += v.valor;
  return { DINHEIRO: r2(out.DINHEIRO), PIX: r2(out.PIX), CARTAO: r2(out.CARTAO) };
}

// Positivo = sobrou, negativo = faltou
export function calcularDiferenca(esperado: PorForma, contado: PorForma): PorForma {
  return {
    DINHEIRO: r2(contado.DINHEIRO - esperado.DINHEIRO),
    PIX: r2(contado.PIX - esperado.PIX),
    CARTAO: r2(contado.CARTAO - esperado.CARTAO),
  };
}

// Troco da venda em dinheiro; null quando não se aplica
export function calcularTroco(total: number, valorRecebido: number | null | undefined): number | null {
  return valorRecebido == null ? null : r2(valorRecebido - total);
}
