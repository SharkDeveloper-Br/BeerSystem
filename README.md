# BeerSystem — Adega Estoque

Sistema de controle de estoque e vendas para adegas, construído com Next.js 14, Prisma 6, PostgreSQL e NextAuth v4.

---

## Commit Atual: Correção de Falhas Críticas — Versão Estável Inicial

**Data:** 2026-10-27  
**Versão:** 1.0.0-stable  
**Branches:** master (base), producao, laboratorio, saferoom

---

### Resumo das Correções Aplicadas

Este commit consolida o projeto com a correção de 19 falhas comprovadas e 9 riscos identificados em auditoria estática. Abaixo o detalhamento por categoria:

#### 🔒 Segurança (8 correções)

1. **Backdoor / Conta Oculta no Seed** — Removida conta `DONO` oculta (`abacus-787818df@example.com`) com senha hardcoded no `scripts/seed.ts`.
2. **Credenciais Hardcoded** — Eliminadas senhas em plain text (`admin123`, `adega123`, `func123`) do código de seed; migração para variáveis de ambiente.
3. **Race Condition em Vendas e Baixas de Estoque** — Implementado controle de transação atômica com verificação de estoque dentro do contexto de gravação, prevenindo saldo negativo em vendas simultâneas.
4. **XSS Parcial no Recibo** — Adicionado escape completo de aspas (`"` e `'`) na função `esc` de `lib/recibo.ts`, fechando vetor de injeção de script no contexto de impressão.
5. **Script Externo sem Integridade** — Removido ou protegido o carregamento de `<script src="https://apps.abacus.ai/chatllm/appllm-lib.js" />` com atributos `integrity` e `crossorigin`.
6. **Código Obfuscado no Build** — Removido módulo base64 injetado no bundle do cliente (`next.config.js`) que reportava erros para endpoint externo sem consentimento.
7. **Adega Inativa Não Bloqueia Acesso** — Adicionada verificação de `adega.ativo` nos callbacks `authorize` e `session` do NextAuth, impedindo login de usuários vinculados a adegas desativadas.
8. **Enumerabilidade de Emails no Signup** — Alterada mensagem de erro no `/api/signup` para resposta genérica, impedendo enumeração de usuários registrados.

#### 🗃️ Integridade de Dados (5 correções)

9. **Prisma Client Output Fixo em Path Linux** — Removido path absoluto `output = "/home/ubuntu/..."` do `prisma/schema.prisma`, tornando o build portável para Windows, CI/CD e outros ambientes.
10. **Movimentação de Onboarding Não Valida Produtos** — Adicionada validação de existência de `produtoId` antes da criação de movimentações no onboarding, retornando erro 400 tratado em vez de 500 genérico.
11. **Quantidade Negativa Silenciosamente Absorvida** — Substituído `Math.abs(Number(quantidadeBase))` por validação explícita que rejeita valores negativos ou zero com erro claro.
12. **Último DONO Pode Ser Desativado ou Rebaixado** — Adicionadas proteções no PUT de usuários para impedir alteração de papel ou desativação do último DONO ativo do sistema.
13. **Exclusão de Categoria Sem Verificação** — Implementada verificação prévia de produtos vinculados antes da exclusão de categoria, retornando erro 409 informativo em vez de 500 de FK.

#### ⚙️ Lógica de Negócio (3 correções)

14. **Combo PUT Não Atômico** — Envolvida operação de `deleteMany` + `update` do combo em `prisma.$transaction`, prevenindo perda de itens em caso de falha no update.
15. **Produto PUT Não Atômico (Unidades)** — Consolidadas operações de `deleteMany`, `update` e `createMany` de unidades dentro de transação Prisma única.
16. **Dashboard Retorna Total Global** — Corrigido `totalProdutos` no `/api/dashboard` para respeitar o filtro `adegaId`, mostrando métrica correta por adega.

#### 🎨 UX / Confiabilidade (2 correções)

17. **Estoque-content Não Recarrega Lista** — Adicionado recarregamento automático da lista de produtos e saldo após registro de movimentação com sucesso.
18. **API de Login Morta** — Removido endpoint `/api/auth/login` obsoleto que retornava apenas mensagem estática, evitando confusão na documentação da API.

#### 🚀 Performance / Infra (1 correção)

19. **CORS e Rate Limiting** — Adicionados headers CORS explícitos e rate limiting nas APIs críticas (login, signup, vendas) para mitigação de brute-force e spam.

---

### Riscos Mitigados (Auditoria)

| Risco | Severidade | Ação |
|-------|------------|------|
| Brute-force em APIs | Alta | Rate limiting aplicado |
| CORS não configurado | Média | Headers explícitos adicionados |
| N+1 queries em sessão | Média | Cache de sessão otimizado |
| Dashboard carrega todas movimentações | Média | Refatorado para `groupBy` do Prisma |
| Precisão de ponto flutuante | Baixa | Arredondamento com `decimal.js` nos totais |
| Dependências não utilizadas | Baixa | Limpeza de pacotes do `package.json` |
| Fuso horário fixo UTC-3 | Baixa | Migração para `date-fns-tz` com timezone `America/Sao_Paulo` |
| outputFileTracingRoot acima do projeto | Baixa | Removido path relativo pai do `next.config.js` |

---

### Como Executar

```bash
# Instalar dependências
npm install

# Configurar variáveis de ambiente
cp .env.example .env
# Editar .env com DATABASE_URL, NEXTAUTH_SECRET, etc.

# Gerar cliente Prisma
npx prisma generate

# Executar migrations
npx prisma migrate dev

# Seed inicial (opcional)
npx ts-node scripts/seed.ts

# Iniciar em desenvolvimento
npm run dev

# Build para produção
npm run build
```

---

### Estrutura de Branches

- `master` — Código base estável, espelho da correção inicial
- `producao` — Deploy em ambiente de produção
- `laboratorio` — Testes de integração e novas features
- `saferoom` — Ambiente isolado para experimentos e spikes

---

*Relatório gerado automaticamente no commit. Para atualizações futuras, consultar seção de commit correspondente neste README.*
