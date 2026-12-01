import { inicioDiaBR, fimDiaBR, hojeBR, inicioDeHojeBR, OFFSET_BR_MS } from '../datas';

describe('inicioDiaBR', () => {
  test('retorna inicio do dia no fuso BR', () => {
    const res = inicioDiaBR('2024-01-15');
    // 2024-01-15T00:00:00Z + 3h offset = 2024-01-15T03:00:00Z
    expect(res.toISOString()).toBe('2024-01-15T03:00:00.000Z');
  });
});

describe('fimDiaBR', () => {
  test('retorna fim do dia no fuso BR', () => {
    const res = fimDiaBR('2024-01-15');
    // 2024-01-15T23:59:59.999Z + 3h offset = 2024-01-16T02:59:59.999Z
    expect(res.toISOString()).toBe('2024-01-16T02:59:59.999Z');
  });
});

describe('hojeBR', () => {
  test('retorna string YYYY-MM-DD', () => {
    const res = hojeBR();
    expect(res).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('inicioDeHojeBR', () => {
  test('retorna Date no inicio do dia BR de hoje', () => {
    const res = inicioDeHojeBR();
    expect(res instanceof Date).toBe(true);
    // Verifica que eh o inicio do dia BR convertido para UTC (03:00 UTC)
    const hoje = hojeBR();
    const esperado = inicioDiaBR(hoje);
    expect(res.getTime()).toBe(esperado.getTime());
  });
});

describe('OFFSET_BR_MS', () => {
  test('offset BR eh 3 horas em ms', () => {
    expect(OFFSET_BR_MS).toBe(3 * 60 * 60 * 1000);
  });
});
