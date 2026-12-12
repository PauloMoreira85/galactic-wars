-- Imposto por tipo de recurso: 3 aliquotas separadas (metalium/carbonum/plutonium).
-- -1 = herdar o taxRate unico (legado), mantendo o comportamento atual pra quem nao mexer.
ALTER TABLE "GalaxyState" ADD COLUMN "taxMetalium" INTEGER NOT NULL DEFAULT -1;
ALTER TABLE "GalaxyState" ADD COLUMN "taxCarbonum" INTEGER NOT NULL DEFAULT -1;
ALTER TABLE "GalaxyState" ADD COLUMN "taxPlutonium" INTEGER NOT NULL DEFAULT -1;
