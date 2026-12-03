import { calcularEsperado, calcularDiferenca, ehForma, calcularTroco, temDiferenca, validarJustificativa } from '../caixa';

describe('calcularEsperado', () => {
  test('saldo inicial só entra no dinheiro', () => {
    const e = calcularEsperado(100, [
      { forma: 'DINHEIRO', valor: 50 },
      { forma: 'PIX', valor: 30.1 },
      { forma: 'PIX', valor: 0.2 },
      { forma: 'CARTAO', valor: 20 },
    ]);
    expect(e).toEqual({ DINHEIRO: 150, PIX: 30.3, CARTAO: 20 });
  });

  test('sem vendas: gaveta = saldo inicial', () => {
    expect(calcularEsperado(80, [])).toEqual({ DINHEIRO: 80, PIX: 0, CARTAO: 0 });
  });
});

describe('calcularDiferenca', () => {
  test('falta no dinheiro não some com sobra no pix', () => {
    const d = calcularDiferenca(
      { DINHEIRO: 150, PIX: 30, CARTAO: 20 },
      { DINHEIRO: 140, PIX: 40, CARTAO: 20 },
    );
    expect(d).toEqual({ DINHEIRO: -10, PIX: 10, CARTAO: 0 });
  });
});

test('ehForma', () => {
  expect(ehForma('PIX')).toBe(true);
  expect(ehForma('BOLETO')).toBe(false);
  expect(ehForma(undefined)).toBe(false);
});

test('calcularTroco', () => {
  expect(calcularTroco(12, 20)).toBe(8);
  expect(calcularTroco(12.3, 20)).toBe(7.7);
  expect(calcularTroco(12, 12)).toBe(0);
  expect(calcularTroco(12, null)).toBeNull();
});

test('temDiferenca: qualquer centavo conta', () => {
  expect(temDiferenca({ DINHEIRO: 0, PIX: 0, CARTAO: 0 })).toBe(false);
  expect(temDiferenca({ DINHEIRO: 0, PIX: -0.01, CARTAO: 0 })).toBe(true);
});

test('validarJustificativa', () => {
  expect(validarJustificativa('INVENTADO', 'texto bem longo aqui')).toMatch(/motivo/);
  expect(validarJustificativa('TROCO_ERRADO', '  ok      ')).toMatch(/mínimo/);
  expect(validarJustificativa('TROCO_ERRADO', 'x'.repeat(501))).toMatch(/longa/);
  expect(validarJustificativa('TROCO_ERRADO', 'Dei 10 a mais de troco')).toBeNull();
});
