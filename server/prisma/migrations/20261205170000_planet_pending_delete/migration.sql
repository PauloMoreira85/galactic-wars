-- Exclusão adiada do planeta: fica "abandonado" até os combates nele resolverem.
ALTER TABLE "Planet" ADD COLUMN "pendingDeleteTick" INTEGER NOT NULL DEFAULT 0;
