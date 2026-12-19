import type { NextFunction, Request, Response } from "express";
import type { AuthClaims } from "./auth.js";

export function requireRole(...allowed: string[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const auth = res.locals.auth as AuthClaims | undefined;
    if (!auth) {
      return res.status(401).json({ error: "Not logged in" });
    }
    if (!allowed.includes(auth.role)) {
      return res.status(403).json({ error: "Not allowed for this role" });
    }
    return next();
  };
}
export const STAFF_ROLES = [
  "ADMIN",
  "HEAD_BARISTA",
  "CAFE_MANAGER",
  "CASHIER",
  "BARISTA",
  "KITCHEN",
  "VIEWER",
] as const;
