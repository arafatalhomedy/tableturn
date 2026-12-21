import express from "express";
import { login, requireAuth, type AuthClaims } from "./auth.js";
import { prisma } from "./db.js";
import { requireRole, STAFF_ROLES } from "./rbac.js";
import { getOutletMenu } from "./menuCatalogue.service.js";
import { menuCatalogueRouter } from "./menuCatalogue.routes.js";
import { menuImportRouter } from "./menuImport.routes.js";

export const app = express();
app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/api/v1/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({ status: "ok", database: "ok" });
  } catch {
    return res.status(503).json({ status: "error", database: "down" });
  }
});

app.post("/api/v1/auth/login", login);

app.get(
  "/api/v1/outlets/:id/menu",
  requireAuth,
  requireRole(...STAFF_ROLES),
  async (req, res) => {
    const auth = res.locals.auth as AuthClaims;
    let at = new Date();
    if (typeof req.query.at === "string" && req.query.at.trim() !== "") {
      const parsedAt = new Date(req.query.at);
      if (Number.isNaN(parsedAt.getTime())) {
        return res.status(400).json({ error: "Invalid 'at' timestamp" });
      }
      at = parsedAt;
    }

    const menu = await getOutletMenu(auth.companyId, String(req.params.id), at);
    if (!menu) {
      return res.status(404).json({ error: "Not found" });
    }

    return res.json(menu);
  },
);

app.use(menuCatalogueRouter);
app.use(menuImportRouter);

app.get(
  "/api/v1/reports/day",
  requireAuth,
  requireRole("ADMIN", "CAFE_MANAGER", "VIEWER"),
  (_req, res) => {
    // Real totals come after orders are built
    res.json({ report: "placeholder" });
  },
);
