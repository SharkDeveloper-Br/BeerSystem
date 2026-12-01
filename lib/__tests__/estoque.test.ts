import { formatarEmbalagens, statusEstoque } from '../estoque';

describe('formatarEmbalagens', () => {
  test('retorna null quando volumeEmbalagem eh 0', () => {
    expect(formatarEmbalagens(1000, 0)).toBeNull();
  });

  test('retorna null quando volumeEmbalagem eh negativo', () => {
    expect(formatarEmbalagens(1000, -10)).toBeNull();
  });

  test('calcula embalagens corretamente', () => {
    expect(formatarEmbalagens(9700, 970)).toBe('10');
  });

  test('arredonda para baixo', () => {
    expect(formatarEmbalagens(1450, 970)).toBe('1');
  });

  test('retorna 0 quando estoque eh 0', () => {
    expect(formatarEmbalagens(0, 970)).toBe('0');
  });
});

describe('statusEstoque', () => {
  test('sem volumeEmbalagem: critico quando estoque <= alertaMin', () => {
    expect(statusEstoque(5, 10, 0)).toBe('critico');
    expect(statusEstoque(10, 10, 0)).toBe('critico');
  });

  test('sem volumeEmbalagem: baixo quando estoque esta 1 acima do minimo', () => {
    expect(statusEstoque(11, 10, 0)).toBe('baixo');
  });

  test('sem volumeEmbalagem: ok quando estoque confortavel', () => {
    expect(statusEstoque(20, 10, 0)).toBe('ok');
  });

  test('com volumeEmbalagem: critico quando embalagens <= minimo em embalagens', () => {
    expect(statusEstoque(970, 1940, 970)).toBe('critico'); // 1 emb vs 2 emb min
    expect(statusEstoque(1940, 1940, 970)).toBe('critico'); // 2 emb vs 2 emb min
  });

  test('com volumeEmbalagem: baixo quando 1 embalagem acima do minimo', () => {
    expect(statusEstoque(2910, 1940, 970)).toBe('baixo'); // 3 emb vs 2 emb min
  });

  test('com volumeEmbalagem: ok quando confortavel', () => {
    expect(statusEstoque(9700, 1940, 970)).toBe('ok'); // 10 emb vs 2 emb min
  });
});
