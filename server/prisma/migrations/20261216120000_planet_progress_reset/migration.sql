-- Apenas novos resets individuais iniciam uma nova contagem de progresso.
ALTER TABLE "Planet" ADD COLUMN "progressResetAt" DATETIME;
ALTER TABLE "Planet" ADD COLUMN "allianceSeenAt" DATETIME;
