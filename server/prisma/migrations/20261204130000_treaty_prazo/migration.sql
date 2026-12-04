-- Pacto (NAP) entre galáxias com prazo: início/fim em ticks.
-- startTick NULL = vale assim que assinado; endTick NULL = prazo indefinido.
ALTER TABLE "GalaxyTreaty" ADD COLUMN "startTick" INTEGER;
ALTER TABLE "GalaxyTreaty" ADD COLUMN "endTick" INTEGER;
