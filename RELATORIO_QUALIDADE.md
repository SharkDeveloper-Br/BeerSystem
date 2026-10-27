# Relatório de Qualidade de Código e Arquitetura — Beer System

> **Revisor:** Subagente de Qualidade  
> **Data:** 2026-10-27  
> **Scope:** Inspeção completa do repositório (`prisma/`, `lib/`, `app/`, `components/`, `middleware.ts`)  
> **Ação:** Apenas leitura e análise. Nenhum arquivo foi modificado.

---

## 1. Visão Geral

O projeto é um sistema de controle de estoque/vendas para adegas (Beer System), construído com Next.js 14 (App Router), Prisma 6, PostgreSQL, NextAuth v4 (JWT), Tailwind CSS e shadcn/ui. A arquitetura é API Routes (`app/api/*/route.ts`) + páginas de dashboard (`app/(dashboard)/*-content.tsx`).

**Veredito geral:** Código funcional, com boas práticas de segurança em regras de negócio (isolamento por adega, validação server-side, preço sempre do banco), mas com oportunidades significativas de refatoração em separação de responsabilidades, testabilidade, tipagem e performance em escala.

---

## 2. Pontos Positivos

### Arquitetura & Segurança
| # | Item | Observação |
|---|------|------------|
| 2.1 | **Isolamento por adega (loja)** | Todas as APIs filtram dados pelo `adegaId` vinculado ao usuário autenticado. DONO pode alternar; ADEGA/FUNCIONARIO ficam restritos à própria loja. |
| 2.2 | **Preço sempre do banco** | A API de vendas (`/api/vendas`) busca `unidadeVenda.preco` no banco e rejeita qualquer preço enviado pelo cliente. |
| 2.3 | **Validação server-side robusta** | `lib/validacao.ts` normaliza preços/quantidades e valida integridade produto↔unidade, evitando IDOR. |
| 2.4 | **Bloqueio de vendas sem estoque** | `verificarEstoqueSuficiente` é chamada antes de criar vendas/perdas; retorna HTTP 409 com mensagem clara. |
| 2.5 | **Transações Prisma** | Vendas (`$transaction` com pedido + movimentações) e onboarding (múltiplas ENTRADAs + update de adega) usam transações. |
| 2.6 | **RBAC claro** | Middleware (`middleware.ts`) e APIs replicam as regras: DONO (tudo), ADEGA (estoque/produtos/usuários próprios), FUNCIONARIO (apenas vendas/caixa). |
| 2.7 | **Proteções de exclusão** | Impede deletar último DONO, usuário com histórico, produto com movimentações/combos, e auto-exclusão. |
| 2.8 | **Auto-cadastro seguro** | `/api/signup` sem sessão cria usuário `ativo=false`, exigindo ativação manual por DONO/ADEGA. |
| 2.9 | **Ledger imutável** | Estoque é calculado a partir de `Movimentacao` (ENTRADA/AJUSTE somam, VENDA/PERDA subtraem). Não há coluna de saldo mutável. |
| 2.10 | **Fuso horário Brasil** | `lib/datas.ts` centraliza conversões para UTC-3, evitando bugs de "vendas à noite caírem no dia seguinte". |

### Código & Organização
| # | Item | Observação |
|---|------|------------|
| 2.11 | **Design system documentado** | `STYLE_GUIDE.md` define tokens de cor, tipografia, espaçamento, animação e componentes de layout. |
| 2.12 | **Componentização de UI** | Uso extensivo de shadcn/ui (Dialog, Card, Button, Select, Badge, etc.) com consistência visual. |
| 2.13 | **Loading states** | Praticamente todas as páginas tratam `loading` e `status === 'loading'` da sessão. |
| 2.14 | **Recibo 80mm** | `lib/recibo.ts` gera HTML otimizado para impressora térmica, com vias numeradas controladas no servidor. |
| 2.15 | **ChunkLoadError handler** | `components/chunk-load-error-handler.tsx` trata race condition conhecida do Next.js dev server. |
| 2.16 | **Sidebar responsiva** | `components/sidebar.tsx` possui overlay mobile, collapse desktop e filtro de itens por papel. |
| 2.17 | **Onboarding flow** | Adega nova com `primeiroAcesso=true` é redirecionada para tela de montagem de estoque inicial. |

---

## 3. Pontos Negativos & Melhorias

### 🔴 Crítico / Alta Severidade

| # | Problema | Localização | Detalhamento |
|---|----------|-------------|--------------|
| 3.1 | **Race condition em vendas (estoque)** | `lib/estoque.ts` + `/api/vendas` | O estoque é verificado (`verificarEstoqueSuficiente`) e depois o pedido é criado **fora de uma transação que bloqueie leituras concorrentes**. Duas vendas simultâneas do mesmo produto podem passar na verificação e ambas criar movimentações, resultando em estoque negativo. **Recomendação:** usar `$transaction` com `SELECT FOR UPDATE` (raw query) ou adotar fila/serialização por produto. |
| 3.2 | **Schema Prisma com caminho absoluto fixo** | `prisma/schema.prisma` | `output = "/home/ubuntu/adega_estoque/nextjs_space/node_modules/.prisma/client"` quebra em qualquer ambiente que não seja exatamente esse path (Windows, CI, outro dev). **Recomendação:** remover `output` ou usar path relativo. |
| 3.3 | **Nenhum teste automatizado** | Todo o repo | Não há arquivos `*.test.ts`, `*.spec.ts` nem suite de teste configurada. Regras críticas (cálculo de estoque, validação de preço, permissões) não têm cobertura. |
| 3.4 | **Uso excessivo de `any`** | `middleware.ts`, `lib/auth.ts`, todas as APIs, páginas | `(session.user as any)?.papel`, `(params as any)`, `body: any`, etc. Anulam proteções do TypeScript. **Recomendação:** tipar `params` com `Promise<{id:string}>` (Next.js 15), usar `zod` para parse de body/query, e estender tipos do NextAuth corretamente. |
| 3.5 | **Cálculo de estoque ineficiente no Dashboard** | `app/api/dashboard/route.ts` | Carrega **todas** as movimentações de **todos** os produtos em `findMany` com `include: { movimentacoes }` e depois soma em loop JS. Para milhares de produtos/movimentações, isso é O(N×M) e consome memória. **Recomendação:** usar `groupBy` (como feito em `lib/estoque.ts`) ou uma view/materialized no PostgreSQL. |

### 🟡 Média Severidade

| # | Problema | Localização | Detalhamento |
|---|----------|-------------|--------------|
| 3.6 | **Duplicação de formatação de moeda** | `caixa-content.tsx`, `vendas-content.tsx`, `combos-content.tsx`, `recibo.ts` | A função `brl` (ou similar) está redefinida em ~4 arquivos. **Recomendação:** exportar de `lib/utils.ts` ou `lib/formatters.ts`. |
| 3.7 | **Componentes de página muito grandes** | `vendas-content.tsx` (~700 linhas), `produtos-content.tsx` (~340), `combos-content.tsx` (~440) | Misturam estado de UI, regras de negócio (carrinho, estoque reservado), chamadas de API e JSX. **Recomendação:** extrair hooks customizados (`useCart`, `useProdutos`, `useCombos`) e subcomponentes. |
| 3.8 | **Falta de separação Service/Controller nas APIs** | Todas as `route.ts` | Cada arquivo de API contém validação, query Prisma, lógica de negócio e formatação de resposta. **Recomendação:** criar camada `services/` (ex: `services/venda.service.ts`) para facilitar testes unitários. |
| 3.9 | `useEffect` com dependências suprimidas | `combos-content.tsx`, `vendas-content.tsx`, `estoque-content.tsx`, etc. | Vários `// eslint-disable-next-line react-hooks/exhaustive-deps` espalhados. Indicam que o modelo mental de efeitos está incorreto ou que funções não estão memorizadas. |
| 3.10 | **Não há rate limiting** | Todas as APIs | Login, signup e vendas estão expostos a brute-force / spam. **Recomendação:** adicionar `rate-limiter-flexible` ou middleware de throttling. |
| 3.11 | **Falta de logging estruturado** | Todas as APIs | Erros são capturados em `catch (error: any)` e retornados ao cliente, mas não são logados no servidor. Dificulta debugging em produção. |
| 3.12 | **Validação de query params frágil** | `app/api/movimentacoes/route.ts` | `parseInt(url.searchParams.get('limit') ?? '100')` pode retornar `NaN`. `Math.min(limit, 500)` com `NaN` comporta-se de forma inesperada. |
| 3.13 | **Onboarding aceita quantidades negativas/zero** | `app/api/onboarding/route.ts` | Filtra `Number(i?.quantidadeBase) > 0`, mas não valida se o produto existe ou se o valor é inteiro. |
| 3.14 | **Hardcoded `OFFSET_BR_MS`** | `lib/datas.ts` | `3 * 60 * 60 * 1000` funciona hoje (Brasil sem DST), mas é frágil. **Recomendação:** usar `date-fns-tz` ou `Intl.DateTimeFormat` com timezone. |

### 🟢 Baixa Severidade / Refatorações

| # | Problema | Localização | Detalhamento |
|---|----------|-------------|--------------|
| 3.15 | `next-auth.d.ts` com campos duplicados | `types/next-auth.d.ts` | Declara `role?` e `papel?`, `nome?` e `name?` (o último já vem de `DefaultSession`). |
| 3.16 | **Uso de `confirm()` nativo** | `produtos-content.tsx`, `combos-content.tsx`, `categorias-content.tsx` | Quebra experiência visual consistente; o projeto já tem `AlertDialog` do shadcn (usado apenas em `usuarios-content.tsx`). |
| 3.17 | **Manipulação direta de DOM no recibo** | `lib/recibo.ts` | Cria `iframe` manualmente para impressão. Funciona, mas foge do paradigma React. Considerar `react-to-print` ou similar. |
| 3.18 | **Middleware verboso e repetitivo** | `middleware.ts` | Cada rota repete `path?.startsWith(...) && !['DONO','ADEGA'].includes(papel)`. Pode ser reduzido a um mapa de configuração `Record<path, Papel[]>`. |
| 3.19 | **Falta de cache em dados estáticos** | `produtos`, `categorias`, `combos` | Catálogos são buscados a cada montagem de página. Next.js `unstable_cache` ou React `cache()` poderiam reduzir carga no DB. |
| 3.20 | **Índices compostos insuficientes** | `prisma/schema.prisma` | `Movimentacao` tem `@@index([adegaId])` e `@@index([tipo])`, mas queries frequentes filtram `adegaId + tipo + createdAt`. Um índice composto `(adegaId, tipo, createdAt)` melhoraria performance. |
| 3.21 | **Login sem React Hook Form/Zod** | `app/login/login-form.tsx` | Validação manual básica; sem schema de validação. |
| 3.22 | **Código de API de caixa duplica lógica de vendas** | `app/api/caixa/route.ts` | Calcula manualmente valor de vendas avulsas (`fator`, `preco`, `quantidadeVenda`) que já é calculado na criação da movimentação/venda. Risco de divergência. |
| 3.23 | **Não há tratamento de erros de rede nos `fetch`** | Vários `*-content.tsx` | Chamadas como `fetch('/api/adegas').then(r => r.json())` não verificam `r.ok` antes de fazer parse (em alguns casos sim, em outros não). |

---

## 4. Resumo por Dimensão

| Dimensão | Nota (1-5) | Justificativa |
|----------|-----------|---------------|
| **Segurança (regras de negócio)** | 4.0 | Isolamento por adega, validação server-side, RBAC, transações. Perde ponto por race condition de estoque e falta de rate limit. |
| **Tipagem TypeScript** | 2.5 | Presença massiva de `any`, castings (`as any`), falta de schemas de validação (Zod). |
| **Separação de Responsabilidades** | 2.5 | APIs e componentes acumulam muitas responsabilidades. Sem camada de service/teste. |
| **Testabilidade** | 1.0 | Zero testes. Componentes grandes e acoplados a hooks globais (`useSession`, `fetch`). |
| **Performance** | 3.0 | Uso de `groupBy` em estoque é bom, mas dashboard com N+1 e cálculo em JS puxa a nota para baixo. Sem caching. |
| **Consistência de Estilo** | 4.0 | shadcn/ui + Tailwind bem aplicados. STYLE_GUIDE existe. Pequenas inconsistências (uso de `confirm` vs AlertDialog). |
| **Tratamento de Erro** | 3.0 | Toasts para usuário são bons, mas logging servidor ausente e `catch` genéricos demais. |
| **Organização de Componentes** | 3.5 | shadcn/ui bem organizado. Páginas `*-content.tsx` poderiam ser quebradas em subcomponentes/hooks. |

---

## 5. Recomendações Prioritárias

1. **Adicionar testes unitários** começando pelas funções puras em `lib/estoque.ts`, `lib/validacao.ts` e `lib/datas.ts`.
2. **Tipar rigorosamente** as APIs com Zod (body, query, params) e remover `any`.
3. **Resolver race condition de estoque** usando transação com lock pessimista ou fila serializada.
4. **Extrair services** de `route.ts` para `services/` e hooks de páginas para `hooks/`.
5. **Refatorar dashboard API** para usar `groupBy` ao invés de carregar movimentações inline.
6. **Adicionar rate limiting** em `/api/auth/login`, `/api/signup` e `/api/vendas`.
7. **Remover `output` fixo** do `schema.prisma`.
8. **Adicionar índice composto** `(adegaId, tipo, createdAt)` em `Movimentacao`.

---

*Fim do relatório.*
