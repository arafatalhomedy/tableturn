import express from "express";
import { login, requireAuth, type AuthClaims } from "./auth.js";
import { prisma } from "./db.js";
import { canUseOutlet, requirePermission } from "./rbac.js";
import { setAvailability } from "./availability.js";
import { createOrder, orderAccess, updateOrderStatus } from "./orders.js";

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
  requirePermission("menu:read"),
  async (req, res) => {
    const auth = res.locals.auth as AuthClaims;

    // companyId comes only from the verified token, never from the URL or body
    const outlet = await prisma.outlet.findFirst({
      where: { id: req.params.id, companyId: auth.companyId },
    });

    if (!outlet || !canUseOutlet(auth, outlet.id)) {
      return res.status(404).json({ error: "Not found" });
    }

    // Menu items are added in a later step
    return res.json({ outletId: outlet.id, items: [] });
  },
);
app.patch(
  "/api/v1/outlets/:id/availability",
  requireAuth,
  requirePermission("soldout:set"),
  setAvailability,
);
app.post("/api/v1/orders", orderAccess, createOrder);
app.post(
  "/api/v1/orders/:id/status",
  requireAuth,
  requirePermission("order:status"),
  updateOrderStatus,
);
app.get(
  "/api/v1/reports/day",
  requireAuth,
  requirePermission("report:read"),
  (_req, res) => {
    // Real totals come after orders are built
    res.json({ report: "placeholder" });
  },
);
