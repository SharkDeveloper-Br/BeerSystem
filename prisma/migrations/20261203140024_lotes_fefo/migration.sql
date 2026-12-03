-- AlterTable
ALTER TABLE "Movimentacao" ADD COLUMN     "validade" DATE;

-- CreateTable
CREATE TABLE "ConsumoLote" (
    "id" TEXT NOT NULL,
    "entradaId" TEXT NOT NULL,
    "saidaId" TEXT,
    "quantidadeBase" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsumoLote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsumoLote_entradaId_idx" ON "ConsumoLote"("entradaId");

-- CreateIndex
CREATE INDEX "ConsumoLote_saidaId_idx" ON "ConsumoLote"("saidaId");

-- AddForeignKey
ALTER TABLE "ConsumoLote" ADD CONSTRAINT "ConsumoLote_entradaId_fkey" FOREIGN KEY ("entradaId") REFERENCES "Movimentacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumoLote" ADD CONSTRAINT "ConsumoLote_saidaId_fkey" FOREIGN KEY ("saidaId") REFERENCES "Movimentacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Estoque que já existe: distribui as saídas antigas (VENDA/PERDA) nas entradas,
-- da mais velha para a mais nova (FIFO), por produto e adega.
-- Assim o saldo dos lotes começa igual ao estoque do ledger.
INSERT INTO "ConsumoLote" ("id", "entradaId", "saidaId", "quantidadeBase", "createdAt")
SELECT 'hist_' || e."id", e."id", NULL,
       LEAST(e."quantidadeBase", s."saida" - e."acumAntes"), CURRENT_TIMESTAMP
FROM (
  SELECT "id", "produtoId", "adegaId", "quantidadeBase",
         COALESCE(SUM("quantidadeBase") OVER (
           PARTITION BY "produtoId", "adegaId" ORDER BY "createdAt", "id"
           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS "acumAntes"
  FROM "Movimentacao"
  WHERE "tipo" IN ('ENTRADA', 'AJUSTE')
) e
JOIN (
  SELECT "produtoId", "adegaId", SUM("quantidadeBase") AS "saida"
  FROM "Movimentacao"
  WHERE "tipo" IN ('VENDA', 'PERDA')
  GROUP BY "produtoId", "adegaId"
) s ON s."produtoId" = e."produtoId" AND s."adegaId" IS NOT DISTINCT FROM e."adegaId"
WHERE s."saida" - e."acumAntes" > 0;
