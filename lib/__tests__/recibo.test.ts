import { montarHtmlRecibo } from '../recibo';

const base = { numero: 'ABC123', via: 1, usuarioNome: 'Ana', adegaNome: 'Anita', createdAt: '2026-12-03T13:00:00Z', total: 12, manual: false, itens: [] };

test('recibo em dinheiro mostra recebido e troco', () => {
  const html = montarHtmlRecibo({ ...base, formaPagamento: 'DINHEIRO', valorRecebido: 20, troco: 8 });
  expect(html).toContain('R$ 20,00');
  expect(html).toContain('TROCO');
  expect(html).toContain('R$ 8,00');
});

test('recibo no pix não mostra troco', () => {
  const html = montarHtmlRecibo({ ...base, formaPagamento: 'PIX', valorRecebido: null, troco: null });
  expect(html).toContain('Pix');
  expect(html).not.toContain('TROCO');
});
