import type { NextFunction, Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "./db.js";
import { config } from "./config.js";
import { clearFailures, isLocked, recordFailure } from "./loginLimit.js";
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

  const { email, password } = parsed.data;

  if (isLocked(email)) {
    return res
      .status(429)
      .json({ error: "Too many attempts. Try again in 15 minutes." });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const passwordOk = user
    ? await bcrypt.compare(password, user.passwordHash)
    : false;

  // Same message for unknown email, wrong password, or deactivated user
  if (!user || !user.isActive || !passwordOk) {
    recordFailure(email);
    return res.status(401).json({ error: "Invalid email or password" });
  }

  clearFailures(email);

  const claims: AuthClaims = {
    userId: user.id,
    companyId: user.companyId,
    outletId: user.outletId,
    role: user.role,
    tokenVersion: user.tokenVersion,
  };

  const token = jwt.sign(claims, config.jwtSecret, { expiresIn: "8h" });

  const outlet = user.outletId
    ? await prisma.outlet.findUnique({ where: { id: user.outletId } })
    : null;
  const station = user.stationId
    ? await prisma.station.findUnique({ where: { id: user.stationId } })
    : null;

  // Only safe fields are sent. The password hash is never included.
  return res.json({
    token,
    user: { id: user.id, name: user.name, role: user.role },
    outlet: outlet
      ? { id: outlet.id, code: outlet.code, name: outlet.name }
      : null,
    station: station
      ? { id: station.id, name: station.name, type: station.type }
      : null,
  });
}

// Used by the API (requireAuth) and by live screens (socketServer.ts)
export async function verifyToken(token: string): Promise<AuthClaims | null> {
  let claims: AuthClaims;
  try {
    claims = jwt.verify(token, config.jwtSecret) as AuthClaims;
  } catch {
    return null;
  }

  const user = await prisma.user.findUnique({ where: { id: claims.userId } });
  if (!user || !user.isActive || user.tokenVersion !== claims.tokenVersion) {
    return null;
  }

  return {
    userId: user.id,
    companyId: user.companyId,
    outletId: user.outletId,
    role: user.role,
    tokenVersion: user.tokenVersion,
  };
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";

  const auth = await verifyToken(token);
  if (!auth) return res.status(401).json({ error: "Not logged in" });

  res.locals.auth = auth;
  return next();
}
