// Trava o login de um email depois de muitas senhas erradas seguidas.
// shortcut: guarda em memória de um processo só; com mais de um servidor, mover pro banco ou Redis.
const MAX_FALHAS = 5;
const JANELA_MS = 15 * 60 * 1000;
const falhas = new Map<string, { n: number; ate: number }>();

export function loginBloqueado(email: string, agora = Date.now()): boolean {
  const f = falhas.get(email.trim().toLowerCase());
  return !!f && f.ate > agora && f.n >= MAX_FALHAS;
}

export function registrarLogin(email: string, ok: boolean, agora = Date.now()): void {
  const chave = email.trim().toLowerCase();
  if (ok) {
    falhas.delete(chave);
    return;
  }
  // Limpa entradas vencidas pra o mapa não crescer sem fim com emails inventados
  if (falhas.size > 10_000) falhas.forEach((v, k) => v.ate <= agora && falhas.delete(k));
  const f = falhas.get(chave);
  falhas.set(chave, { n: f && f.ate > agora ? f.n + 1 : 1, ate: agora + JANELA_MS });
}
