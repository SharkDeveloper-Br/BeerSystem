// Utilitários de data no fuso do Brasil (UTC-3, sem horário de verão).
// O servidor roda em UTC; sem isso, vendas feitas à noite caem no "dia seguinte"
// e somem dos filtros por data (caixa, histórico, painel).
export const OFFSET_BR_MS = 3 * 60 * 60 * 1000;

// Início do dia (00:00 no Brasil) em UTC — aceita 'YYYY-MM-DD'
export function inicioDiaBR(dataISO: string): Date {
  return new Date(new Date(dataISO + 'T00:00:00.000Z').getTime() + OFFSET_BR_MS);
}

// Fim do dia (23:59:59.999 no Brasil) em UTC — aceita 'YYYY-MM-DD'
export function fimDiaBR(dataISO: string): Date {
  return new Date(new Date(dataISO + 'T23:59:59.999Z').getTime() + OFFSET_BR_MS);
}

// Data de hoje no Brasil no formato 'YYYY-MM-DD'
export function hojeBR(): string {
  const agora = new Date(Date.now() - OFFSET_BR_MS);
  return agora.toISOString().slice(0, 10);
}

// Início do dia de hoje (no Brasil) em UTC
export function inicioDeHojeBR(): Date {
  return inicioDiaBR(hojeBR());
}
