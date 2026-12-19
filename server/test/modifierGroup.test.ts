import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `mod-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("ModifierGroup and ModifierOption (decisions D28 to D30)", () => {
  it("stores a group and an option with one price and allergen lists", async () => {
    const company = await prisma.company.create({
      data: { name: "Modifier Test", slug: `${suffix}-a` },
    });
    const group = await prisma.modifierGroup.create({
      data: {
        companyId: company.id,
        name: "MILK",
        selectionType: "REQUIRED_SINGLE",
      },
    });
    const option = await prisma.modifierOption.create({
      data: {
        companyId: company.id,
        groupId: group.id,
        name: "Oat Milk",
        pricePaise: 6000,
        removesAllergens: ["DAIRY"],
        addsAllergens: [],
      },
    });

    expect(option.pricePaise).toBe(6000);
    expect(option.removesAllergens).toEqual(["DAIRY"]);
    expect(option.addsAllergens).toEqual([]);
    expect(option.isActive).toBe(true);
    expect(group.isActive).toBe(true);
  });

  it("rejects a second group with the same name in one company", async () => {
    const company = await prisma.company.create({
      data: { name: "Modifier Dup", slug: `${suffix}-b` },
    });
    const data = {
      companyId: company.id,
      name: "SHOT" as const,
      selectionType: "OPTIONAL_SINGLE" as const,
    };

    await prisma.modifierGroup.create({ data });

    await expect(prisma.modifierGroup.create({ data })).rejects.toThrow();
  });
});
