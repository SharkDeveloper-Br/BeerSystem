import { normalizarPreco, normalizarQuantidade, validarUnidadesVenda } from '../validacao';

describe('normalizarPreco', () => {
  test('aceita numero valido', () => {
    const res = normalizarPreco(10.50);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toBe(10.50);
  });

  test('aceita string numerica', () => {
    const res = normalizarPreco('25.99');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toBe(25.99);
  });

  test('vazio retorna 0', () => {
    const res = normalizarPreco('');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toBe(0);
  });

  test('rejeita negativo', () => {
    const res = normalizarPreco(-5);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  test('rejeita valor muito alto', () => {
    const res = normalizarPreco(2_000_000);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  test('rejeita nao-numerico', () => {
    const res = normalizarPreco('abc');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });
});

describe('normalizarQuantidade', () => {
  test('aceita inteiro positivo', () => {
    const res = normalizarQuantidade(10);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toBe(10);
  });

  test('aceita string de inteiro', () => {
    const res = normalizarQuantidade('5');
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toBe(5);
  });

  test('rejeita zero', () => {
    const res = normalizarQuantidade(0);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  test('rejeita negativo', () => {
    const res = normalizarQuantidade(-3);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  test('rejeita decimal', () => {
    const res = normalizarQuantidade(3.5);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });

  test('rejeita nao-numerico', () => {
    const res = normalizarQuantidade('xyz');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(400);
  });
});

describe('validarUnidadesVenda', () => {
  test('rejeita fator negativo ou zero (venda somaria estoque)', () => {
    expect(validarUnidadesVenda([{ nome: 'Caixa', fator: -5, preco: 10 }]).ok).toBe(false);
    expect(validarUnidadesVenda([{ nome: 'Caixa', fator: 0, preco: 10 }]).ok).toBe(false);
  });

  test('rejeita preco negativo', () => {
    expect(validarUnidadesVenda([{ nome: 'Lata', fator: 1, preco: -3 }]).ok).toBe(false);
  });

  test('aceita valido e mantem id', () => {
    const res = validarUnidadesVenda([{ id: 'u1', nome: 'Lata', fator: '12', preco: '7.5', principal: true }]);
    expect(res).toEqual({ ok: true, data: [{ id: 'u1', nome: 'Lata', fator: 12, preco: 7.5, principal: true }] });
  });
});
