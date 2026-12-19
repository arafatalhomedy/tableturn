import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `outlet-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("outlet switches", () => {
  it("stores the design defaults", async () => {
    const company = await prisma.company.create({
      data: { name: "Switch Test", slug: `${suffix}-co` },
    });
    const outlet = await prisma.outlet.create({
      data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
    });

    expect(outlet.tableQrEnabled).toBe(false);
    expect(outlet.qrPayBeforeBar).toBe(true);
    expect(outlet.callPickupOnDrinksOnly).toBe(false);
  });
});
