import type { NextFunction, Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "./db.js";
import { config } from "./config.js";
const LoginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export interface AuthClaims {
  userId: string;
  companyId: string;
  outletId: string | null;
  role: string;
  tokenVersion: number;
}

export async function login(req: Request, res: Response) {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request" });
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });
  const passwordOk = user
    ? await bcrypt.compare(parsed.data.password, user.passwordHash)
    : false;

  // Same message for unknown email, wrong password, or deactivated user
  if (!user || !user.isActive || !passwordOk) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const claims: AuthClaims = {
    userId: user.id,
    companyId: user.companyId,
    outletId: user.outletId,
    role: user.role,
    tokenVersion: user.tokenVersion,
  };

  const token = jwt.sign(claims, config.jwtSecret, { expiresIn: "8h" });
  return res.json({ token });
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";

  let claims: AuthClaims;
  try {
    claims = jwt.verify(token, config.jwtSecret) as AuthClaims;
  } catch {
    return res.status(401).json({ error: "Not logged in" });
  }

  const user = await prisma.user.findUnique({ where: { id: claims.userId } });
  if (!user || !user.isActive || user.tokenVersion !== claims.tokenVersion) {
    return res.status(401).json({ error: "Not logged in" });
  }

  res.locals.auth = {
    userId: user.id,
    companyId: user.companyId,
    outletId: user.outletId,
    role: user.role,
    tokenVersion: user.tokenVersion,
  } satisfies AuthClaims;

  return next();
}
