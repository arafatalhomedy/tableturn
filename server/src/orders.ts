import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { requireAuth, type AuthClaims } from "./auth.js";
import { prisma } from "./db.js";
import { canUseOutlet, requirePermission } from "./rbac.js";
import { priceOrder, type HappyHourRule } from "./pricing.js";

const STAFF_CHANNELS = ["COUNTER", "CAPTAIN", "ORDER_DESK"] as const;

// Unknown fields (for example a price sent by the browser) are dropped by z.object.
const ItemInput = z.object({
  itemSizeId: z.string().min(1),
  modifierOptionIds: z.array(z.string().min(1)).default([]),
  quantity: z.number().int().min(1).max(20),
});

const CreateOrderBody = z.discriminatedUnion("channel", [
  z.object({
    channel: z.enum(STAFF_CHANNELS),
    outletId: z.string().min(1),
    tableId: z.string().min(1).optional(),
    guestFirstName: z.string().trim().min(1).max(40),
    paymentMode: z.enum(["CASH", "UPI", "CARD", "OTHER"]),
    items: z.array(ItemInput).min(1),
  }),
  z.object({
    channel: z.literal("TABLE_QR"),
    qrToken: z.string().min(1),
    guestFirstName: z.string().trim().min(1).max(40),
    items: z.array(ItemInput).min(1),
  }),
]);

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Table-QR guests have no login (D47); every other channel needs staff with order:create.
export function orderAccess(req: Request, res: Response, next: NextFunction) {
  if (req.body?.channel === "TABLE_QR") return next();
  return requireAuth(req, res, () =>
    requirePermission("order:create")(req, res, next),
  );
}

const IST_OFFSET_MS = 330 * 60_000;

function startOfIstDay(now: Date): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET_MS);
}

export async function createOrder(req: Request, res: Response) {
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request" });
  }
  const body = parsed.data;

  try {
    const order = await prisma.$transaction(async (tx) => {
      // 1. Work out company, cafe and table for this channel
      let companyId: string;
      let outletId: string;
      let tableId: string | null = null;
      let createdByUserId: string | null = null;

      if (body.channel === "TABLE_QR") {
        const table = await tx.cafeTable.findFirst({
          where: { qrToken: body.qrToken, isActive: true },
        });
        if (!table) throw new HttpError(404, "Not found");
        companyId = table.companyId;
        outletId = table.outletId;
        tableId = table.id;
      } else {
        const auth = res.locals.auth as AuthClaims;
        const outlet = await tx.outlet.findFirst({
          where: {
            id: body.outletId,
            companyId: auth.companyId,
            isActive: true,
          },
        });
        if (!outlet || !canUseOutlet(auth, outlet.id))
          throw new HttpError(404, "Not found");
        companyId = auth.companyId;
        outletId = outlet.id;
        createdByUserId = auth.userId;

        if (body.channel === "CAPTAIN") {
          if (!body.tableId)
            throw new HttpError(400, "Captain orders need a table");
          const table = await tx.cafeTable.findFirst({
            where: { id: body.tableId, outletId, isActive: true },
          });
          if (!table) throw new HttpError(404, "Not found");
          tableId = table.id;
        }
      }

      // 2. Load sizes, their price at this cafe, and the chosen options (prices from the database only)
      const sizeIds = [...new Set(body.items.map((i) => i.itemSizeId))];
      const sizes = await tx.itemSize.findMany({
        where: { id: { in: sizeIds }, companyId, isActive: true },
        include: {
          item: true,
          prices: { where: { outletId, isActive: true, isAvailable: true } },
        },
      });
      const optionIds = [
        ...new Set(body.items.flatMap((i) => i.modifierOptionIds)),
      ];
      const options = await tx.modifierOption.findMany({
        where: { id: { in: optionIds }, companyId, isActive: true },
      });
      const links = await tx.itemModifierGroup.findMany({
        where: {
          menuItemId: { in: sizes.map((s) => s.itemId) },
          isActive: true,
        },
      });

      const lines = body.items.map((input) => {
        const size = sizes.find((s) => s.id === input.itemSizeId);
        const price = size?.prices[0];
        if (!size || !size.item.isActive || !price) {
          throw new HttpError(400, "Item not sold at this cafe");
        }
        const chosen = input.modifierOptionIds.map((id) => {
          const option = options.find((o) => o.id === id);
          const attached = links.some(
            (l) =>
              l.menuItemId === size.itemId &&
              l.modifierGroupId === option?.groupId,
          );
          if (!option || !attached)
            throw new HttpError(400, "Choice not allowed for this item");
          return option;
        });
        return { input, size, price, chosen };
      });

      // 3. Price on the server (Section 7.1). Staff orders are paid now; table-QR waits (D1).
      const now = new Date();
      const rule = await tx.timedPriceRule.findFirst({
        where: { companyId, outletId, isActive: true },
      });
      const happyHour: HappyHourRule | null = rule
        ? {
            id: rule.id,
            discountPct: rule.discountPct,
            startHour: rule.startHour,
            startMinute: rule.startMinute,
            endHour: rule.endHour,
            endMinute: rule.endMinute,
            daysOfWeek: rule.daysOfWeek,
          }
        : null;
      const priced = priceOrder(
        lines.map((l) => ({
          unitBasePaise: l.price.pricePaise,
          modifierPaise: l.chosen.map((o) => o.pricePaise),
          quantity: l.input.quantity,
          isHappyHour: l.size.item.isHappyHour,
        })),
        happyHour,
        now,
      );

      // 4. Daily token number per cafe, one order at a time per cafe
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${outletId}))`;
      const todayCount = await tx.order.count({
        where: { outletId, createdAt: { gte: startOfIstDay(now) } },
      });

      const isTableQr = body.channel === "TABLE_QR";
      return tx.order.create({
        data: {
          companyId,
          outletId,
          dailyTokenNo: todayCount + 1,
          channel: body.channel,
          tableId,
          guestFirstName: body.guestFirstName,
          status: isTableQr ? "PENDING_PAYMENT" : "PAID",
          paymentMode: isTableQr ? null : body.paymentMode,
          paidAt: isTableQr ? null : now,
          subtotalPaise: priced.subtotalPaise,
          discountPaise: priced.discountPaise,
          gstPaise: priced.gstPaise,
          grandTotalPaise: priced.grandTotalPaise,
          appliedRuleId: priced.appliedRuleId,
          createdByUserId,
          items: {
            create: lines.map((l, i) => ({
              menuItemId: l.size.itemId,
              itemSizeId: l.size.id,
              itemNameSnapshot: l.size.item.name,
              sizeLabelSnapshot: l.size.name,
              stationType: l.size.item.stationType,
              unitBasePaise: priced.lines[i]!.unitBasePaise,
              unitModifiersPaise: priced.lines[i]!.unitModifiersPaise,
              unitDiscountPaise: priced.lines[i]!.unitDiscountPaise,
              unitNetPaise: priced.lines[i]!.unitNetPaise,
              quantity: priced.lines[i]!.quantity,
              modifiersSnapshot: l.chosen.map((o) => ({
                id: o.id,
                name: o.name,
                pricePaise: o.pricePaise,
              })),
            })),
          },
        },
        include: { items: true },
      });
    });

    return res.status(201).json(order);
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
}
