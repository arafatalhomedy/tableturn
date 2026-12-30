import type { NextFunction, Request, Response } from "express";
import type { OrderStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { requireAuth, type AuthClaims } from "./auth.js";
import { sendAvailability } from "./availability.js";
import { prisma } from "./db.js";
import { can, canUseOutlet, requirePermission } from "./rbac.js";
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

function istDate(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// D53: one update checks and counts together, so two orders at the same moment cannot
// both take the last one. The second waits for the first, then changes no row (null).
async function takeStock(
  tx: Prisma.TransactionClient,
  priceId: string,
  quantity: number,
  today: string,
): Promise<{ itemSizeId: string; isLastOne: boolean } | null> {
  const [row] = await tx.$queryRaw<
    { itemSizeId: string; isLastOne: boolean }[]
  >`
    UPDATE "OutletItemPrice"
    SET "soldToday" = CASE WHEN "soldDateIst" = ${today} THEN "soldToday" ELSE 0 END + ${quantity},
        "soldDateIst" = ${today}
    WHERE "id" = ${priceId}
      AND NOT "isSoldOut"
      AND ("stockLimit" IS NULL
        OR CASE WHEN "soldDateIst" = ${today} THEN "soldToday" ELSE 0 END + ${quantity} <= "stockLimit")
    RETURNING "sizeId" AS "itemSizeId",
      COALESCE("soldToday" >= "stockLimit", false) AS "isLastOne"`;
  return row ?? null;
}

// D53: an order cancelled before the bar starts gives its stock back. Only the count of
// the day it was ordered changes. Returns the sizes that can be sold again.
async function returnStock(
  tx: Prisma.TransactionClient,
  order: {
    outletId: string;
    createdAt: Date;
    items: { itemSizeId: string; quantity: number }[];
  },
): Promise<string[]> {
  const backOnSale: string[] = [];
  const prices = await tx.outletItemPrice.findMany({
    where: {
      outletId: order.outletId,
      sizeId: { in: order.items.map((i) => i.itemSizeId) },
    },
    orderBy: { id: "asc" }, // same order as takeStock, so they never block each other
  });
  for (const price of prices) {
    const quantity = order.items
      .filter((i) => i.itemSizeId === price.sizeId)
      .reduce((sum, i) => sum + i.quantity, 0);
    const [row] = await tx.$queryRaw<{ isBackOnSale: boolean }[]>`
      UPDATE "OutletItemPrice"
      SET "soldToday" = "soldToday" - ${quantity}
      WHERE "id" = ${price.id} AND "soldDateIst" = ${istDate(order.createdAt)}
      RETURNING COALESCE("soldToday" < "stockLimit"
        AND "soldToday" + ${quantity} >= "stockLimit", false)
        AND NOT "isSoldOut" AS "isBackOnSale"`;
    if (row?.isBackOnSale) backOnSale.push(price.sizeId);
  }
  return backOnSale;
}

async function loadHappyHour(
  tx: Prisma.TransactionClient,
  companyId: string,
  outletId: string,
): Promise<HappyHourRule | null> {
  const rule = await tx.timedPriceRule.findFirst({
    where: { companyId, outletId, isActive: true },
  });
  return rule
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
}
export async function createOrder(req: Request, res: Response) {
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request" });
  }
  const body = parsed.data;

  const nowSoldOut: string[] = [];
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

      // Lock the chosen choices at this cafe, so one cannot be marked sold out halfway (Section 8)
      const choiceStock = await tx.$queryRaw<
        { modifierOptionId: string; isSoldOut: boolean }[]
      >`SELECT "modifierOptionId", "isSoldOut" FROM "OutletModifierAvailability"
        WHERE "outletId" = ${outletId} AND "modifierOptionId" = ANY(${optionIds})
        ORDER BY "modifierOptionId" FOR UPDATE`;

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
          if (choiceStock.some((c) => c.modifierOptionId === id && c.isSoldOut))
            throw new HttpError(409, `${option.name} is sold out`);
          return option;
        });
        return { input, size, price, chosen };
      });

      // 3. Price on the server (Section 7.1). Staff orders are paid now; table-QR waits (D1).
      const now = new Date();
      const happyHour = await loadHappyHour(tx, companyId, outletId);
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

      // 4. Take the stock. Lines for the same size are added up; always in the same
      // order, so two orders can never block each other (deadlock).
      const wanted = new Map<string, { name: string; quantity: number }>();
      for (const l of lines) {
        const before = wanted.get(l.price.id)?.quantity ?? 0;
        wanted.set(l.price.id, {
          name: l.size.item.name,
          quantity: before + l.input.quantity,
        });
      }
      for (const [priceId, { name, quantity }] of [...wanted].sort(
        ([a], [b]) => (a < b ? -1 : 1),
      )) {
        const taken = await takeStock(tx, priceId, quantity, istDate(now));
        if (!taken) throw new HttpError(409, `Not enough ${name} left today`);
        if (taken.isLastOne) nowSoldOut.push(taken.itemSizeId);
      }

      // 5. Daily token number per cafe, one order at a time per cafe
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

    // Only after the order is saved, so screens never show a change that was undone
    for (const itemSizeId of nowSoldOut) {
      sendAvailability(order.companyId, order.outletId, {
        itemSizeId,
        isSoldOut: true,
      });
    }
    return res.status(201).json(order);
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
}

// Design Section 6.2: the only legal moves. Everything else is 409 and changes nothing.
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ["PAID", "CANCELLED"],
  PAID: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["READY", "CANCELLED"],
  READY: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};
const STARTED: OrderStatus[] = ["IN_PROGRESS", "READY"];

const StatusBody = z.object({
  status: z.enum(["PAID", "IN_PROGRESS", "READY", "COMPLETED", "CANCELLED"]),
  paymentMode: z.enum(["CASH", "UPI", "CARD", "OTHER"]).optional(),
  reason: z
    .enum([
      "GUEST_CHANGED_MIND",
      "WRONG_ENTRY",
      "ITEM_NOT_AVAILABLE",
      "REMAKE",
      "OTHER",
    ])
    .optional(),
  note: z.string().trim().min(1).max(200).optional(),
});

export async function updateOrderStatus(req: Request, res: Response) {
  const parsed = StatusBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request" });
  }
  const body = parsed.data;
  const auth = res.locals.auth as AuthClaims;

  let backOnSale: string[] = [];
  try {
    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: String(req.params.id), companyId: auth.companyId },
        include: { items: { include: { menuItem: true } } },
      });
      if (!order || !canUseOutlet(auth, order.outletId))
        throw new HttpError(404, "Not found");

      const to = body.status;
      if (!NEXT[order.status].includes(to))
        throw new HttpError(409, "Illegal status change");

      const data: Prisma.OrderUpdateManyMutationInput = { status: to };

      if (to === "CANCELLED") {
        if (!body.reason)
          throw new HttpError(400, "A reason is required to cancel");
        if (body.reason === "OTHER" && !body.note) {
          throw new HttpError(
            400,
            "A note is required when the reason is OTHER",
          );
        }
        const started = STARTED.includes(order.status);
        if (started && !can(auth.role, "order:cancel-started")) {
          throw new HttpError(
            409,
            "Only a Cafe Manager or Admin can cancel after the bar has started",
          );
        }
        if (!started && !can(auth.role, "order:cancel-unstarted")) {
          throw new HttpError(403, "Not allowed for this role");
        }
        await tx.orderCancellation.create({
          data: {
            companyId: order.companyId,
            outletId: order.outletId,
            orderId: order.id,
            cancelledByUserId: auth.userId,
            reason: body.reason,
            note: body.note ?? null,
          },
        });
      }

      if (to === "PAID") {
        if (!body.paymentMode)
          throw new HttpError(400, "Payment mode is required");
        // Happy Hour is decided at payment time (Section 7.1)
        const now = new Date();
        const priced = priceOrder(
          order.items.map((i) => ({
            unitBasePaise: i.unitBasePaise,
            modifierPaise: [i.unitModifiersPaise],
            quantity: i.quantity,
            isHappyHour: i.menuItem.isHappyHour,
          })),
          await loadHappyHour(tx, order.companyId, order.outletId),
          now,
        );
        Object.assign(data, {
          paymentMode: body.paymentMode,
          paidAt: now,
          subtotalPaise: priced.subtotalPaise,
          discountPaise: priced.discountPaise,
          gstPaise: priced.gstPaise,
          grandTotalPaise: priced.grandTotalPaise,
          appliedRuleId: priced.appliedRuleId,
        });
        for (const [i, item] of order.items.entries()) {
          await tx.orderItem.update({
            where: { id: item.id },
            data: {
              unitDiscountPaise: priced.lines[i]!.unitDiscountPaise,
              unitNetPaise: priced.lines[i]!.unitNetPaise,
            },
          });
        }
      }

      // Only changes the order if nobody else changed it first
      const result = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data,
      });
      if (result.count === 0)
        throw new HttpError(409, "Order changed, try again");
      if (to === "CANCELLED" && !STARTED.includes(order.status))
        backOnSale = await returnStock(tx, order);
      return tx.order.findUniqueOrThrow({ where: { id: order.id } });
    });

    for (const itemSizeId of backOnSale) {
      sendAvailability(updated.companyId, updated.outletId, {
        itemSizeId,
        isSoldOut: false,
      });
    }
    return res.json(updated);
  } catch (err) {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    throw err;
  }
}
