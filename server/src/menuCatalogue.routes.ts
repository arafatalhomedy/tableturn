import { Router, type Request, type Response } from "express";
import { requireAuth, type AuthClaims } from "./auth.js";
import { requireRole, STAFF_ROLES } from "./rbac.js";
import {
  getMenuItemDetail,
  listCompanyMenuItems,
  listCompanyOutlets,
} from "./menuCatalogue.service.js";

export const menuCatalogueRouter = Router();

menuCatalogueRouter.get(
  "/api/v1/outlets",
  requireAuth,
  requireRole(...STAFF_ROLES),
  async (_req: Request, res: Response) => {
    const auth = res.locals.auth as AuthClaims;
    const outlets = await listCompanyOutlets(auth.companyId);
    return res.json({ outlets });
  },
);

menuCatalogueRouter.get(
  "/api/v1/menu/items",
  requireAuth,
  requireRole(...STAFF_ROLES),
  async (req: Request, res: Response) => {
    const auth = res.locals.auth as AuthClaims;
    const includeInactive = req.query.includeInactive === "true";
    const items = await listCompanyMenuItems(auth.companyId, { includeInactive });
    return res.json({ items });
  },
);

menuCatalogueRouter.get(
  "/api/v1/menu/items/:id",
  requireAuth,
  requireRole(...STAFF_ROLES),
  async (req: Request, res: Response) => {
    const auth = res.locals.auth as AuthClaims;
    const item = await getMenuItemDetail(auth.companyId, String(req.params.id));

    if (!item) {
      return res.status(404).json({ error: "Not found" });
    }
    return res.json({ item });
  },
);
