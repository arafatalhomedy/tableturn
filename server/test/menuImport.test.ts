import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";

const suffix = `import-${Date.now()}`;

afterAll(async () => {
  await prisma.$disconnect();
});

describe("Menu import records (decisions D35, D37)", () => {
  it("records one job with one row per Excel row, and the outcome of each", async () => {
    const company = await prisma.company.create({
      data: { name: "Import Test", slug: `${suffix}-a` },
    });
    const admin = await prisma.user.create({
      data: {
        companyId: company.id,
        name: "Admin",
        email: `admin-${suffix}@test.local`,
        passwordHash: "not-used-in-this-test",
        role: "ADMIN",
      },
    });
    const job = await prisma.menuImportJob.create({
      data: {
        companyId: company.id,
        fileName: "KC_ITEMS_MODIFIERS_10DEC.xlsx",
        uploadedByUserId: admin.id,
      },
    });

    await prisma.menuImportRow.create({
      data: {
        companyId: company.id,
        jobId: job.id,
        sheet: "ITEMS",
        sourceRow: 2,
        outcome: "LOADED",
      },
    });
    await prisma.menuImportRow.create({
      data: {
        companyId: company.id,
        jobId: job.id,
        sheet: "ITEMS",
        sourceRow: 3,
        outcome: "CORRECTED",
        reason: "Stripped +GST",
        beforeValue: "231 +GST",
        afterValue: "231",
      },
    });
    await prisma.menuImportRow.create({
      data: {
        companyId: company.id,
        jobId: job.id,
        sheet: "MODIFIERS",
        sourceRow: 9,
        outcome: "LEFT_OUT",
        reason: "Blank price",
      },
    });

    const rows = await prisma.menuImportRow.findMany({
      where: { jobId: job.id },
    });
    expect(rows.length).toBe(3);
    expect(job.status).toBe("QUEUED");
    expect(rows.map((r) => r.outcome).sort()).toEqual([
      "CORRECTED",
      "LEFT_OUT",
      "LOADED",
    ]);
  });
});
