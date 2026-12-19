import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `size-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("ItemSize (decision D26)", () => {
  it("stores a size with the design defaults and links it to one item", async () => {
    const company = await prisma.company.create({
      data: { name: "Size Test", slug: `${suffix}-a` },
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

    expect(size.isActive).toBe(true);
    expect(size.deactivatedAt).toBeNull();
    expect(size.itemId).toBe(item.id);
  });

  it("rejects a second Regular size on the same item", async () => {
    const company = await prisma.company.create({
      data: { name: "Size Dup", slug: `${suffix}-b` },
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
    await prisma.itemSize.create({
      data: { companyId: company.id, itemId: item.id, name: "REGULAR" },
    });

    await expect(
      prisma.itemSize.create({
        data: { companyId: company.id, itemId: item.id, name: "REGULAR" },
      }),
    ).rejects.toThrow();
  });
});
