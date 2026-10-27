# Relatório de Auditoria — Beer System
> Data: 2026-10-27  
> Escopo: Next.js 14, Prisma 6.7, PostgreSQL, NextAuth v4  
> Método: Inspeção estática de código (sem execução de testes)

---

## Legenda
- **Severidade**: `CRÍTICA` | `ALTA` | `MÉDIA` | `BAIXA`
- **Tipo**: `COMPROVADA` (lógica/segurança claramente falha) | `SUSPEITA` (risco depende de cenário ou carga)

---

## 1. Falhas Comprovadas

### 1.1 Backdoor / Conta Oculta no Seed
- **Severidade**: CRÍTICA
- **Arquivo/Linha**: `scripts/seed.ts:25-34`
- **Descrição**: O seed cria uma conta `DONO` oculta (`abacus-787818df@example.com`) com senha hardcoded (`rZQuC2@A9P`). O email e a senha são conhecidos por quem tem acesso ao repositório.
- **Impacto**: Acesso total ao sistema sem autorização do dono real. Persiste a cada novo deploy que executa o seed.

### 1.2 Credenciais Hardcoded no Repositório
- **Severidade**: CRÍTICA
- **Arquivo/Linha**: `scripts/seed.ts:10-11,42,53`
- **Descrição**: Senhas em plain text (`admin123`, `adega123`, `func123`) documentadas diretamente no código de seed.
- **Impacto**: Exposição de credenciais padrão em versionamento. Facilita brute-force em ambientes que executaram o seed.

### 1.3 Race Condition em Vendas e Baixas de Estoque
- **Severidade**: ALTA
- **Arquivo/Linha**: `app/api/vendas/route.ts:131-148`, `app/api/movimentacoes/route.ts:122-128`
- **Descrição**: O estoque é verificado (`verificarEstoqueSuficiente`) **fora** da transação de gravação. Não há `SELECT FOR UPDATE`, locking pessimista nem transação serializável. Duas vendas simultâneas do mesmo produto podem passar na verificação e ambas serem gravadas, resultando em saldo negativo.
- **Impacto**: Estoque negativo no banco; vendas de produtos que acabaram; inconsistência financeira.

### 1.4 Prisma Client Output Fixo em Path Linux
- **Severidade**: ALTA
- **Arquivo/Linha**: `prisma/schema.prisma:4`
- **Descrição**: `output = "/home/ubuntu/adega_estoque/nextjs_space/node_modules/.prisma/client"` força o path absoluto do cliente gerado. Em Windows ou em qualquer outro diretório de deploy, o build falha ou gera erros de módulo não encontrado.
- **Impacto**: Build quebrado fora do ambiente Ubuntu exato. Impede CI/CD portátil.

### 1.5 XSS Parcial no Recibo (Aspas Não Escapadas)
- **Severidade**: ALTA
- **Arquivo/Linha**: `lib/recibo.ts:26-30`
- **Descrição**: A função `esc` escapa `& < >`, mas **não escapa aspas** (`"` e `'`). Se um nome de produto, usuário ou adega contiver aspas (ex: `Produto" onload=alert(1)`), o HTML injetado pode quebrar atributos ou executar scripts dependendo do contexto de renderização.
- **Impacto**: Execução de script arbitrário no contexto do recibo impresso (janela/iframe do navegador).

### 1.6 Script Externo Carregado sem Integridade
- **Severidade**: ALTA
- **Arquivo/Linha**: `app/layout.tsx:30`
- **Descrição**: `<script src="https://apps.abacus.ai/chatllm/appllm-lib.js" />` é carregado sem atributo `integrity` nem `crossorigin`. Se o servidor da Abacus for comprometido ou o DNS envenenado, código arbitrário é injetado na aplicação.
- **Impacto**: Supply-chain attack; execução de código arbitrário no navegador de todos os usuários.

### 1.7 Código Obfuscado no Build (Next Config)
- **Severidade**: ALTA
- **Arquivo/Linha**: `next.config.js:26-27`
- **Descrição**: Um módulo JavaScript codificado em base64 é injetado no bundle do cliente quando `NEXT_OUTPUT_MODE === 'standalone'`. O código decodificado é um reporter de erros que envia dados para `/__abacus/client-error`.
- **Impacto**: Código não auditável em produção; possível exfiltração de dados sensíveis (stack traces, URLs) para domínio externo sem consentimento explícito.

### 1.8 Adega Inativa Não Bloqueia Acesso de Usuários Vinculados
- **Severidade**: ALTA
- **Arquivo/Linha**: `lib/auth.ts:22` (authorize), `lib/auth.ts:55-66` (session)
- **Descrição**: O login verifica se o `User.ativo` é true, mas **nunca verifica** se a `Adega.ativo` é true. A sessão carrega `adega.ativo` mas não o utiliza para negar acesso. Usuários de uma adega desativada continuam logando e operando normalmente.
- **Impacto**: Adega "desativada" continua vendendo e movimentando estoque. Bypass de controle administrativo.

### 1.9 Movimentação de Onboarding Não Valida Existência de Produtos
- **Severidade**: MÉDIA
- **Arquivo/Linha**: `app/api/onboarding/route.ts:26-42`
- **Descrição**: Os itens enviados no onboarding são filtrados por `produtoId` e `quantidadeBase > 0`, mas não há verificação se o `produtoId` existe no banco. Requisições manipuladas podem criar movimentações com produtos inexistentes (FK quebrada? Não, Prisma valida FK na gravação, mas o erro retornado é 500 genérico e a UX falha).
- **Impacto**: Erro 500 não tratado; potencial poluição de dados se houver bypass de FK.

### 1.10 Quantidade Negativa Silenciosamente Absorvida
- **Severidade**: MÉDIA
- **Arquivo/Linha**: `app/api/movimentacoes/route.ts:93`, `app/api/onboarding/route.ts:34`
- **Descrição**: `Math.abs(Number(quantidadeBase))` converte valores negativos em positivos em vez de rejeitar. Um cliente bugado ou manipulado enviando `-100` vira `+100` sem erro.
- **Impacto**: Entradas/ajustes/perdas inesperados de grande volume; dificulta auditoria.

### 1.11 Último DONO Pode Ser Desativado ou Rebaixado de Papel
- **Severidade**: MÉDIA
- **Arquivo/Linha**: `app/api/usuarios/[id]/route.ts:29-37` (PUT), `app/api/usuarios/[id]/route.ts:71-77` (DELETE parcial)
- **Descrição**: A exclusão protege o último DONO (count <= 1), mas o **PUT permite alterar o papel** do último DONO para ADEGA/FUNCIONARIO, e também permite **desativar** o último DONO ativo. O sistema fica sem administrador.
- **Impacto**: Lockout administrativo total; nenhum usuário consegue gerenciar adegas, produtos ou usuários.

### 1.12 Exclusão de Categoria Sem Verificação de Produtos Vinculados
- **Severidade**: MÉDIA
- **Arquivo/Linha**: `app/api/categorias/[id]/route.ts:27`
- **Descrição**: `DELETE` chama `prisma.categoria.delete` diretamente. Se houver produtos vinculados, o Prisma lança erro de FK, retornado como 500 genérico.
- **Impacto**: Erro 500 não informativo; UX ruim. Não há prevenção clara.

### 1.13 Combo PUT Não é Atômico (Delete + Recria)
- **Severidade**: MÉDIA
- **Arquivo/Linha**: `app/api/combos/[id]/route.ts:42-48`
- **Descrição**: `comboItem.deleteMany` é executado antes do `combo.update`. Não está envolvido em `prisma.$transaction`. Se o update falhar após o delete, o combo fica sem itens.
- **Impacto**: Perda de dados do combo; estado inconsistente no banco.

### 1.14 Produto PUT Não é Atômico (Unidades)
- **Severidade**: MÉDIA
- **Arquivo/Linha**: `app/api/produtos/[id]/route.ts:33-66`
- **Descrição**: `deleteMany`, múltiplos `update` e `createMany` são executados em sequência fora de transação.
- **Impacto**: Produto com unidades em estado parcialmente atualizado se ocorrer falha no meio do processo.

### 1.15 Enumerabilidade de Emails no Signup
- **Severidade**: MÉDIA
- **Arquivo/Linha**: `app/api/signup/route.ts:18-20`
- **Descrição**: Retorna mensagem específica "Email já cadastrado" quando o email existe. Permite enumeração de usuários registrados via brute force de emails.
- **Impacto**: Leak de informação; facilita ataques de credential stuffing e phishing direcionado.

### 1.16 Dashboard Retorna Total de Produtos Globais Mesmo com Filtro de Adega
- **Severidade**: BAIXA
- **Arquivo/Linha**: `app/api/dashboard/route.ts:29`
- **Descrição**: `totalProdutos` sempre conta todos os produtos ativos do sistema, ignorando o filtro `adegaId`. Quando um DONO filtra por adega específica, o card "Total de Produtos" mostra o número global.
- **Impacto**: Métrica enganosa; confusão operacional.

### 1.17 Estoque-content.tsx Não Recarrega Lista Após Movimentação
- **Severidade**: BAIXA
- **Arquivo/Linha**: `app/(dashboard)/estoque/estoque-content.tsx:77-117`
- **Descrição**: Após registrar uma movimentação com sucesso, o componente exibe toast mas não recarrega a lista de produtos (nem o estoque).
- **Impacto**: Usuário não vê o saldo atualizado sem refresh manual; risco de duplo lançamento por acreditar que não funcionou.

### 1.18 API de Login Morta
- **Severidade**: BAIXA
- **Arquivo/Linha**: `app/api/auth/login/route.ts:4-5`
- **Descrição**: Endpoint `/api/auth/login` existe mas só retorna mensagem estática. Código morto que pode confundir integrações ou documentação.
- **Impacto**: Confusão de API; poluição de rotas.

---

## 2. Falhas Suspeitas / Riscos de Carga

### 2.1 Nenhum Rate Limiting / Brute Force
- **Severidade**: ALTA (suspeita)
- **Arquivo/Linha**: `app/api/auth/[...nextauth]/route.ts`, `app/api/signup/route.ts`, `app/api/vendas/route.ts`
- **Descrição**: Não há rate limiting em nenhuma API. Login, signup e vendas podem ser bombardeados.
- **Impacto**: Ataques de força bruta em credenciais; DoS via criação massiva de pedidos/movimentações.

### 2.2 CORS Não Configurado
- **Severidade**: MÉDIA (suspeita)
- **Arquivo/Linha**: `middleware.ts`, todas as `route.ts`
- **Descrição**: Não há configuração explícita de CORS nas APIs. Embora cookies de sessão mitiguem parte do risco, endpoints que aceitam JSON podem ser acessados de origens não confiáveis.
- **Impacto**: Possível CSRF-like em cenários de autenticação stateless ou se cookies forem roubados.

### 2.3 Session Callback Faz Query ao Banco a Cada Request
- **Severidade**: MÉDIA (suspeita)
- **Arquivo/Linha**: `lib/auth.ts:55-66`
- **Descrição**: `session` callback consulta `prisma.adega.findUnique` toda vez que a sessão é acessada (ou seja, em praticamente toda requisição autenticada).
- **Impacto**: N+1 queries sob carga; latência aumentada; pressão no PostgreSQL.

### 2.4 Dashboard Carrega Todas as Movimentações na Memória
- **Severidade**: MÉDIA (suspeita)
- **Arquivo/Linha**: `app/api/dashboard/route.ts:38-48`
- **Descrição**: Para calcular estoque, o endpoint busca **todos os produtos ativos** com **todas as suas movimentações** via `include: { movimentacoes: { ... } }`. Com milhares de movimentações, isso consome memória excessiva no servidor.
- **Impacto**: Estouro de memória (OOM) ou timeouts em bases com histórico grande. Deveria usar `groupBy` como `lib/estoque.ts`.

### 2.5 Precisão de Ponto Flutuante em Totais Financeiros
- **Severidade**: BAIXA (suspeita)
- **Arquivo/Linha**: `app/api/vendas/route.ts:72,107`, `app/api/caixa/route.ts:61,96`
- **Descrição**: Acumulação de `Float` em JavaScript (`total += preco * qtd`) pode introduzir imprecisões (ex: `0.1 + 0.2`). O arredondamento final mitiga, mas múltiplos itens podem gerar centavos divergentes entre cliente e servidor.
- **Impacto**: Pequenas discrepâncias de centavos em relatórios fiscais/caixa.

### 2.6 Dependências Não Utilizadas (Superfície de Ataque)
- **Severidade**: BAIXA (suspeita)
- **Arquivo/Linha**: `package.json`
- **Descrição**: Presença de pacotes pesados e não referenciados no código: `@aws-sdk/client-s3`, `@azure/storage-blob`, `maplibre-gl`, `react-plotly.js`, `chart.js`, `recharts`, `formik`, `yup`, `zustand`, `jotai`, `swr`, `@tanstack/react-query`, etc.
- **Impacto**: Aumento de superfície de ataque (vulnerabilidades em pacotes mortos); bundle maior; builds mais lentos.

### 2.7 Fuso Horário Fixo (UTC-3)
- **Severidade**: BAIXA (suspeita)
- **Arquivo/Linha**: `lib/datas.ts:4`
- **Descrição**: `OFFSET_BR_MS = 3 * 60 * 60 * 1000` assume Brasil sempre em UTC-3. Caso o horário de verão retorne, todas as datas de caixa/histórico/dashboard ficarão incorretas.
- **Impacto**: Relatórios com datas deslocadas em 1 hora.

### 2.8 next.config.js — outputFileTracingRoot Sobe Diretório Acima
- **Severidade**: BAIXA (suspeita)
- **Arquivo/Linha**: `next.config.js:10`
- **Descrição**: `outputFileTracingRoot: path.join(__dirname, '../')` faz o tracing incluir arquivos do diretório pai. Em deploys compartilhados, pode vazar arquivos sensíveis.
- **Impacto**: Vazamento acidental de arquivos fora do projeto no build standalone.

---

## 3. Resumo por Categoria

| Categoria | Comprovadas | Suspeitas |
|-----------|-------------|-----------|
| Segurança | 8 | 3 |
| Integridade de Dados | 5 | 2 |
| Lógica de Negócio | 3 | 1 |
| Performance/Infra | 1 | 3 |
| UX/Confiabilidade | 2 | 0 |
| **Total** | **19** | **9** |

---

## 4. Recomendações Imediatas (Não Executadas — Auditoria Apenas)

1. **Remover** a conta oculta e as senhas hardcoded do `seed.ts`; usar variáveis de ambiente para credenciais de seed.
2. **Corrigir** o `output` do Prisma para path relativo ou remover a linha.
3. **Adicionar** transação atômica (`$transaction`) em vendas com `SELECT FOR UPDATE` ou usar nível de isolamento `Serializable` para evitar race condition de estoque.
4. **Escapar** todas as entidades HTML no recibo (usar biblioteca como `he` ou `dompurify`).
5. **Remover ou proteger** o script externo da Abacus com `integrity`/`crossorigin`, ou removê-lo se não essencial.
6. **Verificar** `adega.ativo` no `authorize` e `session` callbacks do NextAuth.
7. **Tornar atômicas** as operações de PUT em produtos e combos.
8. **Adicionar** rate limiting nas APIs críticas (login, signup, vendas).
9. **Usar** `groupBy` do Prisma no dashboard em vez de carregar todas as movimentações.
10. **Validar** existência de produtos no onboarding e rejeitar quantidades negativas.

---
*Relatório gerado por inspeção estática. Nenhum arquivo foi modificado.*
