import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `happy-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("TimedPriceRule (decision D33)", () => {
  it("stores the Happy Hour rule for one cafe with the design values", async () => {
    const company = await prisma.company.create({
      data: { name: "Happy Test", slug: `${suffix}-a` },
    });
    const baner = await prisma.outlet.create({
      data: { companyId: company.id, code: "BAN", name: "Baner" },
    });

    const rule = await prisma.timedPriceRule.create({
      data: {
        companyId: company.id,
        outletId: baner.id,
        name: "Happy Hour",
        discountPct: 20,
        startHour: 16,
        startMinute: 0,
        endHour: 19,
        endMinute: 0,
        daysOfWeek: [1, 2, 3, 4, 5],
      },
    });

    expect(rule.discountPct).toBe(20);
    expect(rule.startHour).toBe(16);
    expect(rule.endHour).toBe(19);
    expect(rule.daysOfWeek).toEqual([1, 2, 3, 4, 5]);
    expect(rule.isActive).toBe(true);
  });

  it("allows a cafe's discount to be changed as data, not code", async () => {
    const company = await prisma.company.create({
      data: { name: "Happy Change", slug: `${suffix}-b` },
    });
    const kothrud = await prisma.outlet.create({
      data: { companyId: company.id, code: "KOT", name: "Kothrud" },
    });
    const rule = await prisma.timedPriceRule.create({
      data: {
        companyId: company.id,
        outletId: kothrud.id,
        name: "Happy Hour",
        discountPct: 20,
        startHour: 16,
        endHour: 19,
        daysOfWeek: [1, 2, 3, 4, 5],
      },
    });

    const changed = await prisma.timedPriceRule.update({
      where: { id: rule.id },
      data: { discountPct: 15 },
    });

    expect(changed.discountPct).toBe(15);
  });
});
