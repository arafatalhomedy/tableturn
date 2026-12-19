import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `menuitem-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("MenuItem (design Section 5.1)", () => {
  it("stores a menu item with the design defaults", async () => {
    const company = await prisma.company.create({
      data: { name: "Menu Item Test", slug: `${suffix}-a` },
    });
    const item = await prisma.menuItem.create({
      data: {
        companyId: company.id,
        canonicalKey: "cafe-latte",
        name: "Cafe Latte",
        category: "Coffee",
        stationType: "BAR",
        allergens: ["DAIRY"],
      },
    });

    expect(item.isActive).toBe(true);
    expect(item.isHappyHour).toBe(false);
    expect(item.allergens).toEqual(["DAIRY"]);
  });

  it("rejects a duplicate key inside one company, but allows it in another", async () => {
    const companyA = await prisma.company.create({
      data: { name: "Menu Item A", slug: `${suffix}-b` },
    });
    const companyB = await prisma.company.create({
      data: { name: "Menu Item B", slug: `${suffix}-c` },
    });
    const fields = {
      canonicalKey: "oat-latte",
      name: "Oat Latte",
      category: "Coffee",
      stationType: "BAR" as const,
      allergens: [] as string[],
    };

    await prisma.menuItem.create({
      data: { companyId: companyA.id, ...fields },
    });

    await expect(
      prisma.menuItem.create({ data: { companyId: companyA.id, ...fields } }),
    ).rejects.toThrow();

    await expect(
      prisma.menuItem.create({ data: { companyId: companyB.id, ...fields } }),
    ).resolves.toBeDefined();
  });
});
