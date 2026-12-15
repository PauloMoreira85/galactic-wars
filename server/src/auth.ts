import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { config } from "./config.js";
import { prisma } from "./db.js";

export interface AuthedRequest extends Request {
  userId?: string;
}

export function signToken(userId: string) {
  return jwt.sign({ userId }, config.jwtSecret, { expiresIn: "30d" });
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Nao autenticado" });
  }
  try {
    const payload = jwt.verify(header.slice(7), config.jwtSecret) as { userId: string };
    if (!payload.userId || typeof payload.userId !== "string") throw new Error();
    req.userId = payload.userId;
  } catch {
    return res.status(401).json({ error: "Token invalido" });
  }
  // Depois de um novo cadastro, um token antigo não pode liberar nem as
  // rotas de leitura que não consultam o planeta (como os rankings).
  try {
    const account = await prisma.user.findUnique({where:{id:req.userId},select:{id:true}});
    if (!account) return res.status(401).json({error:"Conta não encontrada. Faça um novo cadastro."});
  } catch (error) { return next(error); }
  next();
}

// Exige que o usuário autenticado seja admin (ADMIN_USERS no env). Use APÓS requireAuth.
export async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.userId) return res.status(401).json({ error: "Nao autenticado" });
  const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { username: true } });
  if (!user || !config.adminUsers.includes(user.username.toLowerCase())) {
    return res.status(403).json({ error: "Acesso restrito (admin)" });
  }
  next();
}
