import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `price-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("OutletItemPrice (decision D27)", () => {
  it("stores a price in whole paise with the design defaults", async () => {
    const company = await prisma.company.create({
      data: { name: "Price Test", slug: `${suffix}-a` },
    });
    const outlet = await prisma.outlet.create({
      data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
    });
    const item = await prisma.menuItem.create({
      data: {
        companyId: company.id,
        canonicalKey: "cafe-latte",
        name: "Cafe Latte",
        category: "Coffee",
        stationType: "BAR",
        allergens: [],
      },
    });
    const size = await prisma.itemSize.create({
      data: { companyId: company.id, itemId: item.id, name: "REGULAR" },
    });

    const price = await prisma.outletItemPrice.create({
      data: {
        companyId: company.id,
        outletId: outlet.id,
        sizeId: size.id,
        pricePaise: 22000,
      },
    });

    expect(price.pricePaise).toBe(22000);
    expect(price.isAvailable).toBe(true);
    expect(price.isSoldOut).toBe(false);
    expect(price.stockLimit).toBeNull();
    expect(price.soldToday).toBe(0);
    expect(price.soldDateIst).toBeNull();
    expect(price.isActive).toBe(true);
  });

  it("rejects a second price for the same outlet and size", async () => {
    const company = await prisma.company.create({
      data: { name: "Price Dup", slug: `${suffix}-b` },
    });
    const outlet = await prisma.outlet.create({
      data: { companyId: company.id, code: "BAN", name: "Baner" },
    });
    const item = await prisma.menuItem.create({
      data: {
        companyId: company.id,
        canonicalKey: "oat-latte",
        name: "Oat Latte",
        category: "Coffee",
        stationType: "BAR",
        allergens: [],
      },
    });
    const size = await prisma.itemSize.create({
      data: { companyId: company.id, itemId: item.id, name: "LARGE" },
    });
    const data = {
      companyId: company.id,
      outletId: outlet.id,
      sizeId: size.id,
      pricePaise: 26000,
    };

    await prisma.outletItemPrice.create({ data });

    await expect(prisma.outletItemPrice.create({ data })).rejects.toThrow();
  });
});
