import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `img-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("ItemModifierGroup (decision D32)", () => {
  it("attaches one group to two drinks and keeps the sort order", async () => {
    const company = await prisma.company.create({
      data: { name: "Attach Test", slug: `${suffix}-a` },
    });
    const group = await prisma.modifierGroup.create({
      data: {
        companyId: company.id,
        name: "MILK",
        selectionType: "REQUIRED_SINGLE",
      },
    });
    const latte = await prisma.menuItem.create({
      data: {
        companyId: company.id,
        canonicalKey: "cafe-latte",
        name: "Cafe Latte",
        category: "Coffee",
        stationType: "BAR",
        allergens: [],
      },
    });
    const cappuccino = await prisma.menuItem.create({
      data: {
        companyId: company.id,
        canonicalKey: "cappuccino",
        name: "Cappuccino",
        category: "Coffee",
        stationType: "BAR",
        allergens: [],
      },
    });

    const a = await prisma.itemModifierGroup.create({
      data: {
        companyId: company.id,
        menuItemId: latte.id,
        modifierGroupId: group.id,
        sortOrder: 1,
      },
    });
    const b = await prisma.itemModifierGroup.create({
      data: {
        companyId: company.id,
        menuItemId: cappuccino.id,
        modifierGroupId: group.id,
        sortOrder: 2,
      },
    });

    expect(a.sortOrder).toBe(1);
    expect(b.sortOrder).toBe(2);
    expect(a.isActive).toBe(true);
  });

  it("rejects the same group attached twice to one drink", async () => {
    const company = await prisma.company.create({
      data: { name: "Attach Dup", slug: `${suffix}-b` },
    });
    const group = await prisma.modifierGroup.create({
      data: {
        companyId: company.id,
        name: "SHOT",
        selectionType: "OPTIONAL_SINGLE",
      },
    });
    const item = await prisma.menuItem.create({
      data: {
        companyId: company.id,
        canonicalKey: "espresso",
        name: "Espresso",
        category: "Coffee",
        stationType: "BAR",
        allergens: [],
      },
    });
    const data = {
      companyId: company.id,
      menuItemId: item.id,
      modifierGroupId: group.id,
    };

    await prisma.itemModifierGroup.create({ data });

    await expect(prisma.itemModifierGroup.create({ data })).rejects.toThrow();
  });
});
