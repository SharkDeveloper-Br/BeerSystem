import { alocarFEFO, type LoteSaldo } from '../estoque';

const lote = (id: string, saldo: number, validade: string | null, criado = '2026-01-01'): LoteSaldo => ({
  id, produtoId: 'p', saldo,
  validade: validade ? new Date(validade + 'T00:00:00Z') : null,
  createdAt: new Date(criado + 'T00:00:00Z'),
});

test('sai primeiro o que vence primeiro, mesmo tendo chegado depois', () => {
  const lotes = [lote('velho', 10, '2027-06-01', '2026-01-01'), lote('novo', 10, '2027-01-01', '2026-02-01')];
  expect(alocarFEFO(lotes, 3).consumos).toEqual([{ entradaId: 'novo', quantidadeBase: 3 }]);
});

test('uma saída pega o fim de um lote e o começo do próximo', () => {
  const lotes = [lote('a', 2, '2027-01-01'), lote('b', 10, '2027-02-01')];
  const r = alocarFEFO(lotes, 5);
  expect(r.consumos).toEqual([{ entradaId: 'a', quantidadeBase: 2 }, { entradaId: 'b', quantidadeBase: 3 }]);
  expect(r.falta).toBe(0);
  expect(lotes.map((l) => l.saldo)).toEqual([0, 7]);
});

test('lote sem validade sai por último; empate vai pelo mais antigo', () => {
  const lotes = [lote('sem', 5, null, '2025-01-01'), lote('x2', 1, '2027-01-01', '2026-03-01'), lote('x1', 1, '2027-01-01', '2026-01-01')];
  expect(alocarFEFO(lotes, 3).consumos.map((c) => c.entradaId)).toEqual(['x1', 'x2', 'sem']);
});

test('avisa quanto faltou e ignora lote zerado', () => {
  const r = alocarFEFO([lote('z', 0, '2027-01-01'), lote('a', 2, null)], 5);
  expect(r.consumos).toEqual([{ entradaId: 'a', quantidadeBase: 2 }]);
  expect(r.falta).toBe(3);
});
