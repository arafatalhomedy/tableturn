import type { NextFunction, Request, Response } from "express";
import type { AuthClaims } from "./auth.js";

export const STAFF_ROLES = [
  "ADMIN",
  "HEAD_BARISTA",
  "CAFE_MANAGER",
  "CASHIER",
  "BARISTA",
  "KITCHEN",
  "VIEWER",
] as const;

export type Role = (typeof STAFF_ROLES)[number];

// D46: who may do what, from design Sections 2.2, 6.1 and 6.2.
// Routes check this table instead of writing their own role lists.
export const PERMISSIONS = {
  "menu:read": [...STAFF_ROLES], // 6.1 GET /outlets/{id}/menu, "Staff"
  "admin:setup": ["ADMIN"], // 2.2 Administrator; 6.1 /admin/*
  "choices:manage": ["ADMIN", "HEAD_BARISTA"], // 2.2 Head Barista: manage modifier groups
  "menu:import": ["ADMIN"], // 6.1 POST /imports/menu
  "order:create": ["CASHIER", "CAFE_MANAGER", "ADMIN"], // 6.1 POST /orders
  "order:cancel-unstarted": ["CASHIER", "CAFE_MANAGER", "ADMIN"], // 2.2 Cashier: cancel unstarted orders
  "order:cancel-started": ["CAFE_MANAGER", "ADMIN"], // 6.2 only Cafe Manager or Admin
  "order:status": [
    "ADMIN",
    "HEAD_BARISTA",
    "CAFE_MANAGER",
    "CASHIER",
    "BARISTA",
    "KITCHEN",
  ], // 6.1 status route "Staff"; not Viewer (D47)
  "soldout:set": ["CAFE_MANAGER", "HEAD_BARISTA"], // 2.2 Cafe Manager and Head Barista
  "tickets:read": ["BARISTA", "KITCHEN", "HEAD_BARISTA", "CAFE_MANAGER"], // 6.1 GET /kitchen/tickets
  "ticket:ready": ["BARISTA", "KITCHEN", "HEAD_BARISTA", "CAFE_MANAGER"], // 6.1 POST /kitchen/tickets/{id}/ready
  "print:reprint": ["BARISTA", "KITCHEN"], // 2.2 Barista: reprint sticker; Kitchen: fallback slip
  "report:read": ["ADMIN", "CAFE_MANAGER", "VIEWER"], // 6.1 GET /reports/day
  "day:close": ["CAFE_MANAGER"], // 2.2 Cafe Manager: lock day close
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

// Design Section 2.2, Scope column: these roles work across all cafes.
// Every other role works only in its own cafe (D46).
export const ALL_CAFE_ROLES: readonly Role[] = [
  "ADMIN",
  "HEAD_BARISTA",
  "VIEWER",
];

export function canUseOutlet(
  auth: { role: string; outletId: string | null },
  outletId: string,
): boolean {
  if ((ALL_CAFE_ROLES as readonly string[]).includes(auth.role)) return true;
  return auth.outletId === outletId;
}
export function can(role: string, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly string[]).includes(role);
}

export function requirePermission(permission: Permission) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const auth = res.locals.auth as AuthClaims | undefined;
    if (!auth) {
      return res.status(401).json({ error: "Not logged in" });
    }
    if (!can(auth.role, permission)) {
      return res.status(403).json({ error: "Not allowed for this role" });
    }
    return next();
  };
}
