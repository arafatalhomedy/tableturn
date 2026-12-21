import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `ac-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

async function setup(tag: string) {
  const company = await prisma.company.create({
    data: { name: "Allergen Test", slug: `${suffix}-${tag}` },
  });
  const admin = await prisma.user.create({
    data: {
      companyId: company.id,
      name: "Admin",
      email: `${suffix}-${tag}@test.local`,
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  const item = await prisma.menuItem.create({
    data: {
      companyId: company.id,
      canonicalKey: "espresso",
      name: "Espresso",
      category: "Coffee",
      stationType: "BAR",
      allergens: ["DAIRY"],
    },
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
      name: "Oat milk",
      pricePaise: 6000,
      removesAllergens: ["DAIRY"],
      addsAllergens: [],
    },
  });
  return { company, admin, item, option };
}

describe("AllergenCorrection (decisions D44, D45)", () => {
  it("saves a correction that points to one menu item", async () => {
    const { company, admin, item } = await setup("one");
    const row = await prisma.allergenCorrection.create({
      data: {
        companyId: company.id,
        menuItemId: item.id,
        field: "allergens",
        oldValue: "DAIRY",
        newValue: "",
        reason: "Espresso has no milk",
        changedByUserId: admin.id,
      },
    });
    expect(row.isActive).toBe(true);
    expect(row.modifierOptionId).toBeNull();
  });

  it("refuses a correction with no target", async () => {
    const { company, admin } = await setup("none");
    await expect(
      prisma.allergenCorrection.create({
        data: {
          companyId: company.id,
          field: "allergens",
          oldValue: "DAIRY",
          newValue: "",
          reason: "no target",
          changedByUserId: admin.id,
        },
      }),
    ).rejects.toThrow();
  });

  it("refuses a correction with two targets", async () => {
    const { company, admin, item, option } = await setup("two");
    await expect(
      prisma.allergenCorrection.create({
        data: {
          companyId: company.id,
          menuItemId: item.id,
          modifierOptionId: option.id,
          field: "allergens",
          oldValue: "DAIRY",
          newValue: "",
          reason: "two targets",
          changedByUserId: admin.id,
        },
      }),
    ).rejects.toThrow();
  });
});
