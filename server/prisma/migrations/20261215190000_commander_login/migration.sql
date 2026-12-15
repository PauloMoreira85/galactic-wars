-- O login antigo fica preservado no primeiro recadastro ou troca de comandante.
ALTER TABLE "User" ADD COLUMN "loginName" TEXT;
CREATE UNIQUE INDEX "User_loginName_key" ON "User"("loginName");
