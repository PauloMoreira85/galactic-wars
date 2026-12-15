import type { User } from "@prisma/client";
import { config } from "./config.js";
import { prisma } from "./db.js";

type Identity = Pick<User, "username" | "loginName">;

// Contas anteriores à migração usam o nome original até a primeira troca.
export function accountLogin(user: Identity) {
  return user.loginName ?? user.username;
}

export function isAdminAccount(user: Identity) {
  return config.adminUsers.includes(accountLogin(user).toLowerCase());
}

export async function isAdminUser(userId: string) {
  const user = await prisma.user.findUnique({where:{id:userId}, select:{username:true, loginName:true}});
  return !!user && isAdminAccount(user);
}

export function reservedName(name: string, owner?: Identity | null) {
  const key = name.toLowerCase();
  return config.adminUsers.includes(key) && (!owner || accountLogin(owner).toLowerCase() !== key);
}

// Impede que o login anterior seja ocupado após uma troca de nome público.
// Conferir na fila de escrita, com a mesma comparação usada na autenticação.
export async function identifierInUse(value: string, exceptUserId = "") {
  const rows = await prisma.$queryRaw<{id:string}[]>`
    SELECT id FROM User WHERE id <> ${exceptUserId} AND (
      LOWER(username) = LOWER(${value}) OR LOWER(loginName) = LOWER(${value})
      OR LOWER(email) = LOWER(${value})
    ) LIMIT 1`;
  return rows.length > 0;
}
