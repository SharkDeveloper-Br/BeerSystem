-- CreateEnum
CREATE TYPE "StatusTurno" AS ENUM ('ABERTO', 'CONFERENCIA', 'FECHADO');

-- AlterTable
ALTER TABLE "Turno" ADD COLUMN     "justificadoEm" TIMESTAMP(3),
ADD COLUMN     "justificadoPorId" TEXT,
ADD COLUMN     "justificativa" TEXT,
ADD COLUMN     "motivo" TEXT,
ADD COLUMN     "status" "StatusTurno" NOT NULL DEFAULT 'ABERTO';

-- CreateIndex
CREATE INDEX "Turno_adegaId_status_idx" ON "Turno"("adegaId", "status");

-- AddForeignKey
ALTER TABLE "Turno" ADD CONSTRAINT "Turno_justificadoPorId_fkey" FOREIGN KEY ("justificadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Turnos que já tinham fechado antes do status existir
UPDATE "Turno" SET "status" = 'FECHADO' WHERE "fechadoEm" IS NOT NULL;
