import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Adicionando novas bebidas...');

  // Categorias novas
  const novasCategorias = [
    { nome: 'Água' },
    { nome: 'Sucos' },
    { nome: 'Sidra' },
    { nome: 'Chás' },
  ];

  const catMap: Record<string, string> = {};
  for (const cat of novasCategorias) {
    const c = await prisma.categoria.upsert({
      where: { nome: cat.nome },
      update: {},
      create: { nome: cat.nome },
    });
    catMap[cat.nome] = c.id;
    console.log(`Categoria criada: ${cat.nome} (${c.id})`);
  }

  // Buscar categorias existentes
  const cats = await prisma.categoria.findMany();
  for (const c of cats) {
    catMap[c.nome] = c.id;
  }

  // Dados: [nome, categoriaNome, unidadeBase, alertaMin, [{nomeUnidade, fator, preco, principal}]]
  const produtosData: any[] = [
    // Cervejas
    { nome: 'Heineken 0.0', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 10, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 210, principal: false }] },
    { nome: 'Amstel', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 8, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 170, principal: false }] },
    { nome: 'Amstel Ultra', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 9, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 190, principal: false }] },
    { nome: 'Eisenbahn', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 12, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 250, principal: false }] },
    { nome: 'Baden Baden', categoria: 'Cervejas', base: 'UN', alerta: 6, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 15, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 160, principal: false }] },
    { nome: 'Devassa', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 8, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 170, principal: false }] },
    { nome: 'Schin Cerveja', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 100, principal: false }] },
    { nome: 'Kaiser', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 100, principal: false }] },
    { nome: 'Bavaria', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 100, principal: false }] },
    { nome: 'Sol', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 10, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 210, principal: false }] },
    { nome: 'Lagunitas IPA', categoria: 'Cervejas', base: 'UN', alerta: 6, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 16, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 170, principal: false }] },
    { nome: 'Tiger', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 11, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 230, principal: false }] },
    { nome: 'Blue Moon', categoria: 'Cervejas', base: 'UN', alerta: 6, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 18, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 190, principal: false }] },
    { nome: 'Glacial', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 100, principal: false }] },
    { nome: 'Desperados', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 14, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 300, principal: false }] },
    { nome: 'No Grau', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 8, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 170, principal: false }] },
    { nome: 'Itaipava', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 100, principal: false }] },
    { nome: 'Heineken Silver', categoria: 'Cervejas', base: 'UN', alerta: 12, unidades: [{ nome: 'Garrafa Long Neck', fator: 1, preco: 11, principal: true }, { nome: 'Caixa 24un', fator: 24, preco: 230, principal: false }] },

    // Refrigerantes
    { nome: 'Schin Refrigerante', categoria: 'Refrigerantes', base: 'UN', alerta: 24, unidades: [{ nome: 'Lata 350ml', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 55, principal: false }] },
    { nome: 'Itubaína', categoria: 'Refrigerantes', base: 'UN', alerta: 24, unidades: [{ nome: 'Garrafa 2L', fator: 1, preco: 10, principal: true }, { nome: 'Pack 6un', fator: 6, preco: 55, principal: false }] },
    { nome: 'Fys Guaraná', categoria: 'Refrigerantes', base: 'UN', alerta: 24, unidades: [{ nome: 'Lata 350ml', fator: 1, preco: 4, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 45, principal: false }] },
    { nome: 'Fys Laranja', categoria: 'Refrigerantes', base: 'UN', alerta: 24, unidades: [{ nome: 'Lata 350ml', fator: 1, preco: 4, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 45, principal: false }] },

    // Água
    { nome: 'Água Schin', categoria: 'Água', base: 'UN', alerta: 48, unidades: [{ nome: 'Garrafa 500ml', fator: 1, preco: 3, principal: true }, { nome: 'Pack 12un', fator: 12, preco: 32, principal: false }] },

    // Sucos
    { nome: 'Viva Schin Laranja', categoria: 'Sucos', base: 'UN', alerta: 24, unidades: [{ nome: 'Lata 350ml', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 55, principal: false }] },
    { nome: 'Viva Schin Uva', categoria: 'Sucos', base: 'UN', alerta: 24, unidades: [{ nome: 'Lata 350ml', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 55, principal: false }] },

    // Sidra
    { nome: 'Strongbow Maçã', categoria: 'Sidra', base: 'UN', alerta: 12, unidades: [{ nome: 'Lata 330ml', fator: 1, preco: 14, principal: true }, { nome: 'Pack 4un', fator: 4, preco: 50, principal: false }] },
    { nome: 'Strongbow Pera', categoria: 'Sidra', base: 'UN', alerta: 12, unidades: [{ nome: 'Lata 330ml', fator: 1, preco: 14, principal: true }, { nome: 'Pack 4un', fator: 4, preco: 50, principal: false }] },

    // Chás
    { nome: 'Schin Chá Verde', categoria: 'Chás', base: 'UN', alerta: 24, unidades: [{ nome: 'Lata 350ml', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 55, principal: false }] },
    { nome: 'Schin Chá Pêssego', categoria: 'Chás', base: 'UN', alerta: 24, unidades: [{ nome: 'Lata 350ml', fator: 1, preco: 5, principal: true }, { nome: 'Caixa 12un', fator: 12, preco: 55, principal: false }] },

    // Destilado (Skinka é cachaça)
    { nome: 'Skinka', categoria: 'Destilados', base: 'ML', alerta: 1000, unidades: [{ nome: 'Dose', fator: 50, preco: 10, principal: true }, { nome: 'Garrafa 960ml', fator: 960, preco: 100, principal: false }] },
  ];

  for (const prod of produtosData) {
    const existing = await prisma.produto.findFirst({ where: { nome: prod.nome } });
    if (existing) {
      console.log(`Produto já existe: ${prod.nome}`);
      continue;
    }

    const categoriaId = catMap[prod.categoria];
    if (!categoriaId) {
      console.error(`Categoria não encontrada: ${prod.categoria}`);
      continue;
    }

    const p = await prisma.produto.create({
      data: {
        nome: prod.nome,
        categoriaId,
        unidadeBase: prod.base,
        alertaMin: prod.alerta,
        unidadesVenda: {
          create: prod.unidades,
        },
      },
    });
    console.log(`Produto criado: ${prod.nome} (${p.id})`);
  }

  // Movimentações de entrada inicial para os novos produtos (sem estoque, não vende)
  const adegaLoja = await prisma.adega.findFirst({ where: { nome: 'Adega Central' } });
  if (adegaLoja) {
    const novosProdutos = await prisma.produto.findMany({ where: { movimentacoes: { none: {} } }, include: { unidadesVenda: true } });
    const usuarioAdega = await prisma.user.findFirst({ where: { email: 'adega@adega.com' } });
    for (const prod of novosProdutos) {
      const entradaQty = prod.unidadeBase === 'ML' ? 5000 : 48;
      await prisma.movimentacao.create({
        data: {
          produtoId: prod.id,
          tipo: 'ENTRADA',
          quantidadeBase: entradaQty,
          usuarioId: usuarioAdega?.id ?? adegaLoja.id,
          adegaId: adegaLoja.id,
          observacao: 'Estoque inicial',
        },
      });
    }
    console.log(`Entradas criadas para ${novosProdutos.length} novos produtos`);
  }

  console.log('Concluído!');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });