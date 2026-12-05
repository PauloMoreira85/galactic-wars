-- Modo férias: planeta congelado (sem produção, pesquisa, ataque/defesa).
ALTER TABLE "Planet" ADD COLUMN "onVacation" BOOLEAN NOT NULL DEFAULT false;
