-- CreateEnum
CREATE TYPE "FormaPagamento" AS ENUM ('DINHEIRO', 'PIX', 'CARTAO');

-- AlterTable
ALTER TABLE "Pedido" ADD COLUMN     "formaPagamento" "FormaPagamento" NOT NULL DEFAULT 'DINHEIRO';

-- CreateTable
CREATE TABLE "Turno" (
    "id" TEXT NOT NULL,
    "adegaId" TEXT NOT NULL,
    "abertoPorId" TEXT NOT NULL,
    "fechadoPorId" TEXT,
    "saldoInicial" DOUBLE PRECISION NOT NULL,
    "abertoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechadoEm" TIMESTAMP(3),
    "esperadoDinheiro" DOUBLE PRECISION,
    "esperadoPix" DOUBLE PRECISION,
    "esperadoCartao" DOUBLE PRECISION,
    "contadoDinheiro" DOUBLE PRECISION,
    "contadoPix" DOUBLE PRECISION,
    "contadoCartao" DOUBLE PRECISION,

    CONSTRAINT "Turno_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Turno_adegaId_fechadoEm_idx" ON "Turno"("adegaId", "fechadoEm");

-- AddForeignKey
ALTER TABLE "Turno" ADD CONSTRAINT "Turno_adegaId_fkey" FOREIGN KEY ("adegaId") REFERENCES "Adega"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Turno" ADD CONSTRAINT "Turno_abertoPorId_fkey" FOREIGN KEY ("abertoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Turno" ADD CONSTRAINT "Turno_fechadoPorId_fkey" FOREIGN KEY ("fechadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
