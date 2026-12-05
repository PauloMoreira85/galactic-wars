-- Bots do RUR: marca planetas controlados pela máquina (preenchem o mundo).
ALTER TABLE "Planet" ADD COLUMN "isBot" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Planet" ADD COLUMN "botActive" BOOLEAN NOT NULL DEFAULT false;
