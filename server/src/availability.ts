import type { Request, Response } from "express";
import { z } from "zod";
import type { AuthClaims } from "./auth.js";
import { prisma } from "./db.js";
import { istDate } from "./istDate.js";
import { canUseOutlet } from "./rbac.js";
import { sendToOutlet } from "./socketServer.js";

type AvailabilityChange = { isSoldOut: boolean } & (
  | { menuItemId: string }
  | { itemSizeId: string }
  | { modifierOptionId: string }
);

// Tells every till, kitchen screen and table-QR guest of one cafe at once (Section 8)
export function sendAvailability(
  companyId: string,
  outletId: string,
  change: AvailabilityChange,
) {
  sendToOutlet(companyId, outletId, "menu:availability_updated", change);
}

// R25: sold out by cafe, for a whole item (all its sizes) or for one choice.
const AvailabilityBody = z.union([
  z.strictObject({ menuItemId: z.string().min(1), isSoldOut: z.boolean() }),
  z.strictObject({
    modifierOptionId: z.string().min(1),
    isSoldOut: z.boolean(),
  }),
]);

// PATCH /api/v1/outlets/:id/availability (design Sections 6.1 and 8)
export async function setAvailability(req: Request, res: Response) {
  const parsed = AvailabilityBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request" });
  }
  const body = parsed.data;
  const auth = res.locals.auth as AuthClaims;
  const companyId = auth.companyId;

  const outlet = await prisma.outlet.findFirst({
    where: { id: String(req.params.id), companyId, isActive: true },
  });
  if (!outlet || !canUseOutlet(auth, outlet.id)) {
    return res.status(404).json({ error: "Not found" });
  }

  if ("menuItemId" in body) {
    const changed = await prisma.outletItemPrice.updateMany({
      where: {
        outletId: outlet.id,
        companyId,
        isActive: true,
        size: { itemId: body.menuItemId },
      },
      data: { isSoldOut: body.isSoldOut },
    });
    if (changed.count === 0) {
      return res.status(404).json({ error: "Not found" });
    }
  } else {
    const { modifierOptionId, isSoldOut } = body;
    const option = await prisma.modifierOption.findFirst({
      where: { id: modifierOptionId, companyId, isActive: true },
    });
    if (!option) return res.status(404).json({ error: "Not found" });

    await prisma.outletModifierAvailability.upsert({
      where: {
        outletId_modifierOptionId: { outletId: outlet.id, modifierOptionId },
      },
      update: { isSoldOut },
      create: { companyId, outletId: outlet.id, modifierOptionId, isSoldOut },
    });
  }

  sendAvailability(companyId, outlet.id, body);

  // D56: a size that reached its daily limit has nothing left, so it stays sold out
  if ("menuItemId" in body && !body.isSoldOut) {
    const nothingLeft = await prisma.outletItemPrice.findMany({
      where: {
        outletId: outlet.id,
        isActive: true,
        size: { itemId: body.menuItemId },
        soldDateIst: istDate(new Date()),
        soldToday: { gte: prisma.outletItemPrice.fields.stockLimit },
      },
    });
    for (const { sizeId } of nothingLeft) {
      sendAvailability(companyId, outlet.id, {
        itemSizeId: sizeId,
        isSoldOut: true,
      });
    }
  }
  return res.json({ outletId: outlet.id, ...body });
}
