import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `avail-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("OutletModifierAvailability (decision D31)", () => {
  it("lets one cafe switch off a choice on Mondays, without changing other cafes", async () => {
    const company = await prisma.company.create({
      data: { name: "Availability Test", slug: `${suffix}-a` },
    });
    const aundh = await prisma.outlet.create({
      data: { companyId: company.id, code: "AUN", name: "Aundh" },
    });
    const kp = await prisma.outlet.create({
      data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
    });
    const group = await prisma.modifierGroup.create({
      data: {
        companyId: company.id,
        name: "MILK",
        selectionType: "REQUIRED_SINGLE",
      },
    });
    const oat = await prisma.modifierOption.create({
      data: {
        companyId: company.id,
        groupId: group.id,
        name: "Oat Milk",
        pricePaise: 6000,
        removesAllergens: ["DAIRY"],
        addsAllergens: [],
      },
    });

    const off = await prisma.outletModifierAvailability.create({
      data: {
        companyId: company.id,
        outletId: aundh.id,
        modifierOptionId: oat.id,
        unavailableDaysOfWeek: [1],
      },
    });

    expect(off.isAvailable).toBe(true);
    expect(off.isSoldOut).toBe(false);
    expect(off.unavailableDaysOfWeek).toEqual([1]);

    const kpRow = await prisma.outletModifierAvailability.create({
      data: {
        companyId: company.id,
        outletId: kp.id,
        modifierOptionId: oat.id,
      },
    });
    expect(kpRow.unavailableDaysOfWeek).toEqual([]);
  });

  it("rejects a second setting for the same cafe and choice", async () => {
    const company = await prisma.company.create({
      data: { name: "Availability Dup", slug: `${suffix}-b` },
    });
    const outlet = await prisma.outlet.create({
      data: { companyId: company.id, code: "BAN", name: "Baner" },
    });
    const group = await prisma.modifierGroup.create({
      data: {
        companyId: company.id,
        name: "SYRUP",
        selectionType: "OPTIONAL_SINGLE",
      },
    });
    const option = await prisma.modifierOption.create({
      data: {
        companyId: company.id,
        groupId: group.id,
        name: "Vanilla Syrup",
        pricePaise: 4000,
        removesAllergens: [],
        addsAllergens: [],
      },
    });
    const data = {
      companyId: company.id,
      outletId: outlet.id,
      modifierOptionId: option.id,
    };

    await prisma.outletModifierAvailability.create({ data });

    await expect(
      prisma.outletModifierAvailability.create({ data }),
    ).rejects.toThrow();
  });
});
