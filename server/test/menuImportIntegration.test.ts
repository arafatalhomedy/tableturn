import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import ExcelJS from "exceljs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { runMenuImport } from "../src/menuImport.service.js";
import { closeMenuImportQueue, startMenuImportWorker } from "../src/menuImport.worker.js";
import type { Worker } from "bullmq";

const suffix = `impint-${Date.now()}`;
const password = "test-password-123";
let server: Server;
let worker: Worker;
let baseUrl: string;
let companyId: string;
let otherCompanyId: string;
let adminToken: string;
let cashierToken: string;
let otherAdminToken: string;
let adminUserId: string;

async function buildSampleMenuBuffer(): Promise<Buffer> {
  const realPath = path.join(os.homedir(), "Downloads", "KC_ITEMS_MODIFIERS_10DEC.xlsx");
  if (fs.existsSync(realPath)) {
    return fs.readFileSync(realPath);
  }
  const wb = new ExcelJS.Workbook();
  const items = wb.addWorksheet("ITEMS");
  items.addRow([
    "CODE",
    "NAME",
    "CATEGORY",
    "PRICE_KP",
    "PRICE_BAN",
    "PRICE_KOT",
    "PRICE_VMN",
    "PRICE_AUN",
    "PREP_AT",
    "HAPPY_HR",
    "ACTIVE",
    "ALLERGENS",
  ]);
  items.addRow(["KC275", "Cortado", "Coffee", 231, 200, "Rs 200", "", 200, "Bar", "50%", "Y", ""]);
  items.addRow(["KC204", "Caramel Latte Regular", "Beverage", 280, 260, 260, 260, 260, "bar", "", "Y", ""]);
  items.addRow(["KC225", "Caramel Latte Large", "Cold Coffee", 320, "300+GST", 315, 300, 300, "Barista", "HH", "Y", "Contains milk"]);
  items.addRow(["KC297", "Mushroom Melt", "Food", 300, 280, 294, 280, 280, "Kitchen", "", "Y", "Nuts"]);
  items.addRow(["KC278", "Butter Croissant", "Bakery", 180, 160, 168, 168, 168, "Bakery Display", "", "Y", "Egg"]);
  items.addRow(["KC335", "Gingerbread Latte", "Seasonal", 310, 290, 290, 290, 304, "Bar", "N", "N", ""]);
  items.addRow(["KC332", "Pumpkin Spice Latte", "Seasonal", 310, 290, 290, 290, 290, "Bar", "N", "N", ""]);
  items.addRow(["KC336", "Mango Cold Brew", "Seasonal", "300+GST", 280, 280, 294, 280, "Bar", "N", "Y", ""]);

  const mods = wb.addWorksheet("MODIFIERS");
  mods.addRow(["ITEM_CODE", "ITEM_NAME", "GROUP", "OPTION", "PRICE"]);
  mods.addRow(["KC204", "Caramel Latte Regular", "MILK", "Oat milk", 70]);
  mods.addRow(["KC225", "Caramel Latte Large", "Milk options", "Almond milk", 80]);
  mods.addRow(["KC275", "Cortado", "MILK", "Oat milk", 50]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

beforeAll(async () => {
  const hash = await bcrypt.hash(password, 12);
  const company = await prisma.company.create({
    data: { name: "Import Integration Co", slug: `${suffix}-a` },
  });
  companyId = company.id;

  const otherCompany = await prisma.company.create({
    data: { name: "Other Co", slug: `${suffix}-b` },
  });
  otherCompanyId = otherCompany.id;

  for (const [code, name] of [
    ["KP", "Koregaon Park"],
    ["BAN", "Baner"],
    ["KOT", "Kothrud"],
    ["VMN", "Viman Nagar"],
    ["AUN", "Aundh"],
  ]) {
    await prisma.outlet.create({ data: { companyId, code, name } });
  }

  const admin = await prisma.user.create({
    data: {
      companyId,
      name: "Admin",
      email: `admin-${suffix}@test.local`,
      passwordHash: hash,
      role: "ADMIN",
    },
  });
  adminUserId = admin.id;

  await prisma.user.create({
    data: {
      companyId,
      name: "Cashier",
      email: `cashier-${suffix}@test.local`,
      passwordHash: hash,
      role: "CASHIER",
    },
  });

  await prisma.user.create({
    data: {
      companyId: otherCompanyId,
      name: "Other Admin",
      email: `other-admin-${suffix}@test.local`,
      passwordHash: hash,
      role: "ADMIN",
    },
  });

  worker = startMenuImportWorker();
  server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;

  async function loginAs(email: string) {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return (await res.json()).token as string;
  }

  adminToken = await loginAs(`admin-${suffix}@test.local`);
  cashierToken = await loginAs(`cashier-${suffix}@test.local`);
  otherAdminToken = await loginAs(`other-admin-${suffix}@test.local`);
});

afterAll(async () => {
  await worker.close();
  await closeMenuImportQueue();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

describe("menu import integration (idempotency, BullMQ, RBAC, tenant isolation)", () => {
  it("runs idempotently twice with zero duplicate records and identical row logs", async () => {
    const buffer = await buildSampleMenuBuffer();

    const first = await runMenuImport({
      companyId,
      uploadedByUserId: adminUserId,
      fileName: "KC_ITEMS_MODIFIERS_10DEC.xlsx",
      buffer,
    });

    const firstCounts = {
      items: await prisma.menuItem.count({ where: { companyId } }),
      sizes: await prisma.itemSize.count({ where: { companyId } }),
      prices: await prisma.outletItemPrice.count({ where: { companyId } }),
      groups: await prisma.modifierGroup.count({ where: { companyId } }),
      options: await prisma.modifierOption.count({ where: { companyId } }),
      links: await prisma.itemModifierGroup.count({ where: { companyId } }),
    };

    const second = await runMenuImport({
      companyId,
      uploadedByUserId: adminUserId,
      fileName: "KC_ITEMS_MODIFIERS_10DEC.xlsx",
      buffer,
    });

    const secondCounts = {
      items: await prisma.menuItem.count({ where: { companyId } }),
      sizes: await prisma.itemSize.count({ where: { companyId } }),
      prices: await prisma.outletItemPrice.count({ where: { companyId } }),
      groups: await prisma.modifierGroup.count({ where: { companyId } }),
      options: await prisma.modifierOption.count({ where: { companyId } }),
      links: await prisma.itemModifierGroup.count({ where: { companyId } }),
    };

    expect(secondCounts).toEqual(firstCounts);
    expect(second.parsed.summary).toEqual(first.parsed.summary);

    // Check shared ModifierGroup reuse (only 1 MILK group attached to multiple drinks)
    const milkGroups = await prisma.modifierGroup.findMany({
      where: { companyId, name: "MILK" },
    });
    expect(milkGroups.length).toBe(1);

    const oatOption = await prisma.modifierOption.findFirst({
      where: { companyId, canonicalKey: "oat-milk" },
    });
    expect(oatOption?.pricePaise).toBe(6000);
    expect(oatOption?.removesAllergens).toEqual(["DAIRY"]);

    // Verify 3 sample items (Caramel Latte, Mushroom Melt, Butter Croissant) match Excel rules
    const caramel = await prisma.menuItem.findUniqueOrThrow({
      where: { companyId_canonicalKey: { companyId, canonicalKey: "caramel-latte" } },
      include: { sizes: { include: { prices: { include: { outlet: true } } } } },
    });
    expect(caramel.stationType).toBe("BAR");
    expect(caramel.isHappyHour).toBe(true);
    const caramelLargeKot = caramel.sizes
      .find((s) => s.name === "LARGE")
      ?.prices.find((p) => p.outlet.code === "KOT");
    expect(caramelLargeKot?.pricePaise).toBe(30000); // 315 / 1.05 = 300

    const mushroom = await prisma.menuItem.findUniqueOrThrow({
      where: { companyId_canonicalKey: { companyId, canonicalKey: "mushroom-melt" } },
      include: { sizes: { include: { prices: { include: { outlet: true } } } } },
    });
    expect(mushroom.stationType).toBe("KITCHEN");
    expect(mushroom.sizes[0].prices.find((p) => p.outlet.code === "KOT")?.pricePaise).toBe(28000); // 294 / 1.05 = 280

    const croissant = await prisma.menuItem.findUniqueOrThrow({
      where: { companyId_canonicalKey: { companyId, canonicalKey: "butter-croissant" } },
      include: {
        sizes: { include: { prices: { include: { outlet: true } } } },
        modifierGroups: { include: { modifierGroup: { include: { options: true } } } },
      },
    });
    expect(croissant.stationType).toBe("BAKERY_DISPLAY");
    expect(croissant.sizes[0].prices.find((p) => p.outlet.code === "KOT")?.pricePaise).toBe(16000); // 168 / 1.05 = 160
    expect(
      croissant.modifierGroups.some((mg) =>
        mg.modifierGroup.options.some((o) => o.canonicalKey === "warm" && o.pricePaise === 0),
      ),
    ).toBe(true);
  }, 30000);

  it("rejects non-ADMIN uploads with 403 and processes ADMIN BullMQ job (202 Accepted) + enforces 404 across tenants", async () => {
    const buffer = await buildSampleMenuBuffer();
    const formCashier = new FormData();
    formCashier.append(
      "file",
      new Blob([new Uint8Array(buffer)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "KC_ITEMS_MODIFIERS_10DEC.xlsx",
    );

    const deniedRes = await fetch(`${baseUrl}/api/v1/imports/menu`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cashierToken}` },
      body: formCashier,
    });
    expect(deniedRes.status).toBe(403);

    const formAdmin = new FormData();
    formAdmin.append(
      "file",
      new Blob([new Uint8Array(buffer)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      "KC_ITEMS_MODIFIERS_10DEC.xlsx",
    );

    const acceptedRes = await fetch(`${baseUrl}/api/v1/imports/menu`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: formAdmin,
    });
    expect(acceptedRes.status).toBe(202);
    const acceptedBody = await acceptedRes.json();
    expect(acceptedBody.jobId).toBeTruthy();

    // Poll until BullMQ worker completes the job
    let report: { status: string; counts: { totalRows: number } } | null = null;
    for (let i = 0; i < 40; i++) {
      const pollRes = await fetch(`${baseUrl}/api/v1/imports/menu/${acceptedBody.jobId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(pollRes.status).toBe(200);
      report = await pollRes.json();
      if (report?.status === "DONE" || report?.status === "FAILED") break;
      await new Promise((r) => setTimeout(r, 150));
    }

    expect(report?.status).toBe("DONE");
    expect(report?.counts.totalRows).toBeGreaterThan(0);

    // Cross-tenant job lookup must return 404
    const crossTenantRes = await fetch(`${baseUrl}/api/v1/imports/menu/${acceptedBody.jobId}`, {
      headers: { Authorization: `Bearer ${otherAdminToken}` },
    });
    expect(crossTenantRes.status).toBe(404);
  }, 30000);
});
