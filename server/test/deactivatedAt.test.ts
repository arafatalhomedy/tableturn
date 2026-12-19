import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `deact-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("deactivation time", () => {
  it("records when a company and outlet are switched off", async () => {
    const company = await prisma.company.create({
      data: { name: "Deact Test", slug: `${suffix}-co` },
    });
    const outlet = await prisma.outlet.create({
      data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
    });

    expect(company.deactivatedAt).toBeNull();
    expect(outlet.deactivatedAt).toBeNull();

    const when = new Date();
    const closed = await prisma.outlet.update({
      where: { id: outlet.id },
      data: { isActive: false, deactivatedAt: when },
    });

    expect(closed.isActive).toBe(false);
    expect(closed.deactivatedAt?.getTime()).toBe(when.getTime());
  });
});
