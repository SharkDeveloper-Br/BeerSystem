import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // --- Users ---
  // Senhas vindas de variáveis de ambiente (nunca hardcoded).
  // Se não definidas, gera senhas aleatórias e imprime no console.
  function gerarSenha() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let pwd = '';
    for (let i = 0; i < 16; i++) pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    return pwd;
  }
  const donoPwd = process.env.SEED_DONO_PASSWORD || gerarSenha();
  const adegaPwd = process.env.SEED_ADEGA_PASSWORD || gerarSenha();
  const funcPwd = process.env.SEED_FUNC_PASSWORD || gerarSenha();

  const dono = await prisma.user.upsert({
    where: { email: 'admin@adega.com' },
    update: {},
    create: {
      nome: 'Carlos Silva',
      email: 'admin@adega.com',
      senha: await bcrypt.hash(donoPwd, 10),
      papel: 'DONO',
    },
  });

  const adega = await prisma.user.upsert({
    where: { email: 'adega@adega.com' },
    update: {},
    create: {
      nome: 'Maria Santos',
      email: 'adega@adega.com',
      senha: await bcrypt.hash(adegaPwd, 10),
      papel: 'ADEGA',
    },
  });

  const funcionario = await prisma.user.upsert({
    where: { email: 'func@adega.com' },
    update: {},
    create: {
      nome: 'João Oliveira',
      email: 'func@adega.com',
      senha: await bcrypt.hash(funcPwd, 10),
      papel: 'FUNCIONARIO',
    },
  });

  // --- Adega padrão (loja) ---
  let adegaLoja = await prisma.adega.findFirst({ where: { nome: 'Adega Central' } });
  if (!adegaLoja) {
    adegaLoja = await prisma.adega.create({
      data: { nome: 'Adega Central', primeiroAcesso: false },
    });
  }

  // Vincula usuários ADEGA/FUNCIONARIO existentes à loja padrão
  await prisma.user.updateMany({
    where: { email: { in: ['adega@adega.com', 'func@adega.com'] }, adegaId: null },
    data: { adegaId: adegaLoja.id },
  });

  // Migra movimentações antigas sem loja para a loja padrão
  await prisma.movimentacao.updateMany({
    where: { adegaId: null },
    data: { adegaId: adegaLoja.id },
  });

  // --- Categoria padrão ---
  await prisma.categoria.upsert({
    where: { id: 'nao-classificado' },
    update: {},
    create: { id: 'nao-classificado', nome: 'Não Classificado' },
  });

  // --- Categorias ---
  const categorias = [
    { nome: 'Destilados' },
    { nome: 'Cervejas' },
    { nome: 'Energéticos' },
    { nome: 'Vinhos' },
    { nome: 'Refrigerantes' },
  ];

  const catMap: Record<string, string> = {};
  for (const cat of categorias) {
    const c = await prisma.categoria.upsert({
      where: { nome: cat.nome },
      update: {},
      create: { nome: cat.nome },
    });
    catMap[cat.nome] = c.id;
  }

  // --- Produtos com unidades de venda ---
  const produtosData = [
    {
      nome: 'Absolut Vodka',
      categoriaId: catMap['Destilados'],
      unidadeBase: 'ML' as const,
      volumeEmbalagem: 750,
      alertaMin: 1500,
      unidades: [
        { nome: 'Dose', fator: 50, preco: 12, principal: true },
        { nome: 'Garrafa 750ml', fator: 750, preco: 120, principal: false },
      ],
    },
    {
      nome: 'Johnnie Walker Red',
      categoriaId: catMap['Destilados'],
      unidadeBase: 'ML' as const,
      volumeEmbalagem: 1000,
      alertaMin: 2000,
      unidades: [
        { nome: 'Dose', fator: 50, preco: 15, principal: true },
        { nome: 'Garrafa 1L', fator: 1000, preco: 160, principal: false },
      ],
    },
    {
      nome: 'Tanqueray Gin',
      categoriaId: catMap['Destilados'],
      unidadeBase: 'ML' as const,
      volumeEmbalagem: 750,
      alertaMin: 1500,
      unidades: [
        { nome: 'Dose', fator: 50, preco: 16, principal: true },
        { nome: 'Garrafa 750ml', fator: 750, preco: 150, principal: false },
      ],
    },
    {
      nome: 'Bacardi Rum',
      categoriaId: catMap['Destilados'],
      unidadeBase: 'ML' as const,
      volumeEmbalagem: 980,
      alertaMin: 1960,
      unidades: [
        { nome: 'Dose', fator: 50, preco: 12, principal: true },
        { nome: 'Garrafa 980ml', fator: 980, preco: 110, principal: false },
      ],
    },
    {
      nome: 'Heineken Long Neck',
      categoriaId: catMap['Cervejas'],
      unidadeBase: 'UN' as const,
      volumeEmbalagem: 1,
      alertaMin: 24,
      unidades: [
        { nome: 'Unidade', fator: 1, preco: 9, principal: true },
        { nome: 'Caixa 24un', fator: 24, preco: 190, principal: false },
      ],
    },
    {
      nome: 'Brahma Chopp Lata',
      categoriaId: catMap['Cervejas'],
      unidadeBase: 'UN' as const,
      volumeEmbalagem: 1,
      alertaMin: 30,
      unidades: [
        { nome: 'Lata', fator: 1, preco: 7, principal: true },
        { nome: 'Caixa 12un', fator: 12, preco: 72, principal: false },
      ],
    },
    {
      nome: 'Corona Extra',
      categoriaId: catMap['Cervejas'],
      unidadeBase: 'UN' as const,
      volumeEmbalagem: 1,
      alertaMin: 12,
      unidades: [
        { nome: 'Garrafa', fator: 1, preco: 11, principal: true },
        { nome: 'Caixa 24un', fator: 24, preco: 240, principal: false },
      ],
    },
    {
      nome: 'Red Bull 250ml',
      categoriaId: catMap['Energéticos'],
      unidadeBase: 'UN' as const,
      volumeEmbalagem: 1,
      alertaMin: 12,
      unidades: [
        { nome: 'Lata', fator: 1, preco: 10, principal: true },
        { nome: 'Pack 4un', fator: 4, preco: 36, principal: false },
      ],
    },
    {
      nome: 'Monster Energy',
      categoriaId: catMap['Energéticos'],
      unidadeBase: 'UN' as const,
      volumeEmbalagem: 1,
      alertaMin: 6,
      unidades: [
        { nome: 'Lata', fator: 1, preco: 11, principal: true },
      ],
    },
    {
      nome: 'Casillero del Diablo Cabernet',
      categoriaId: catMap['Vinhos'],
      unidadeBase: 'ML' as const,
      volumeEmbalagem: 750,
      alertaMin: 3000,
      unidades: [
        { nome: 'Taça', fator: 150, preco: 18, principal: true },
        { nome: 'Garrafa 750ml', fator: 750, preco: 85, principal: false },
      ],
    },
    {
      nome: 'Miolo Merlot',
      categoriaId: catMap['Vinhos'],
      unidadeBase: 'ML' as const,
      volumeEmbalagem: 750,
      alertaMin: 2250,
      unidades: [
        { nome: 'Taça', fator: 150, preco: 16, principal: true },
        { nome: 'Garrafa 750ml', fator: 750, preco: 75, principal: false },
      ],
    },
    {
      nome: 'Coca-Cola Lata',
      categoriaId: catMap['Refrigerantes'],
      unidadeBase: 'UN' as const,
      volumeEmbalagem: 1,
      alertaMin: 24,
      unidades: [
        { nome: 'Lata', fator: 1, preco: 6, principal: true },
        { nome: 'Caixa 12un', fator: 12, preco: 60, principal: false },
      ],
    },
  ];
  const produtoIds: string[] = [];
  for (const prod of produtosData) {
    // Check if product already exists
    const existing = await prisma.produto.findFirst({ where: { nome: prod.nome } });
    if (existing) {
      await prisma.produto.update({
        where: { id: existing.id },
        data: {
          volumeEmbalagem: prod.volumeEmbalagem,
          alertaMin: prod.alertaMin,
        },
      });
      produtoIds.push(existing.id);
      continue;
    }
    const p = await prisma.produto.create({
      data: {
        nome: prod.nome,
        categoriaId: prod.categoriaId,
        unidadeBase: prod.unidadeBase,
        volumeEmbalagem: prod.volumeEmbalagem,
        alertaMin: prod.alertaMin,
        unidadesVenda: {
          create: prod.unidades,
        },
      },
    });
    produtoIds.push(p.id);
  }

  // --- Movimentações de exemplo ---
  // Get all products with their units
  const allProducts = await prisma.produto.findMany({ include: { unidadesVenda: true } });

  for (const prod of allProducts) {
    // Check if already has movements
    const existingMovs = await prisma.movimentacao.count({ where: { produtoId: prod.id } });
    if (existingMovs > 0) continue;

    // Entrada inicial
    const entradaQty = prod.unidadeBase === 'ML' ? 5000 : 48;
    await prisma.movimentacao.create({
      data: {
        produtoId: prod.id,
        tipo: 'ENTRADA',
        quantidadeBase: entradaQty,
        usuarioId: adega.id,
        adegaId: adegaLoja.id,
        observacao: 'Estoque inicial',
      },
    });

    // Algumas vendas
    // shortcut: venda do seed não grava ConsumoLote (lote fica com saldo a mais); só banco local, usar consumirLotes se virar dado real
    const principal = prod.unidadesVenda.find((u: any) => u.principal) ?? prod.unidadesVenda[0];
    if (principal) {
      const vendasQty = Math.floor(Math.random() * 5) + 1;
      for (let i = 0; i < vendasQty; i++) {
        const qtdVenda = Math.floor(Math.random() * 3) + 1;
        await prisma.movimentacao.create({
          data: {
            produtoId: prod.id,
            tipo: 'VENDA',
            quantidadeBase: qtdVenda * (principal?.fator ?? 1),
            unidadeVendaId: principal.id,
            quantidadeVenda: qtdVenda,
            usuarioId: funcionario.id,
            adegaId: adegaLoja.id,
          },
        });
      }
    }
  }

  // --- Combos de exemplo ---
  const produtosComUnidades = await prisma.produto.findMany({ include: { unidadesVenda: true } });
  function findUnidade(produtoNome: string, unidadeNome: string) {
    const prod = produtosComUnidades.find((p) => p.nome === produtoNome);
    const un = prod?.unidadesVenda.find((u: any) => u.nome === unidadeNome);
    return prod && un ? { produtoId: prod.id, unidadeVendaId: un.id } : null;
  }

  const combosData = [
    {
      nome: 'Combo Balada',
      preco: 45,
      itens: [
        { ref: findUnidade('Absolut Vodka', 'Dose'), quantidade: 2 },
        { ref: findUnidade('Red Bull 250ml', 'Lata'), quantidade: 1 },
      ],
    },
    {
      nome: 'Combo Happy Hour',
      preco: 30,
      itens: [
        { ref: findUnidade('Heineken Long Neck', 'Unidade'), quantidade: 2 },
        { ref: findUnidade('Brahma Chopp Lata', 'Lata'), quantidade: 2 },
      ],
    },
  ];

  for (const combo of combosData) {
    const existing = await prisma.combo.findFirst({ where: { nome: combo.nome } });
    if (existing) continue;
    const validItens = combo.itens.filter((i) => i.ref !== null);
    if (validItens.length === 0) continue;
    await prisma.combo.create({
      data: {
        nome: combo.nome,
        preco: combo.preco,
        itens: {
          create: validItens.map((i) => ({
            produtoId: i.ref!.produtoId,
            unidadeVendaId: i.ref!.unidadeVendaId,
            quantidade: i.quantidade,
          })),
        },
      },
    });
  }

  console.log('Seed completed!');
  console.log('Users created:');
  console.log('  DONO: admin@adega.com / ' + donoPwd);
  console.log('  ADEGA: adega@adega.com / ' + adegaPwd);
  console.log('  FUNCIONARIO: func@adega.com / ' + funcPwd);
  if (!process.env.SEED_DONO_PASSWORD) {
    console.log('\nWARNING: Senhas de seed foram geradas aleatoriamente. Defina SEED_DONO_PASSWORD, SEED_ADEGA_PASSWORD e SEED_FUNC_PASSWORD para torná-las previsíveis.');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });