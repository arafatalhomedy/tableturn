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
import {
  closeMenuImportQueue,
  getMenuImportQueue,
  startMenuImportWorker,
} from "../src/menuImport.worker.js";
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

const realWorkbookPath = path.join(os.homedir(), "Downloads", "KC_ITEMS_MODIFIERS_10DEC.xlsx");
const hasRealWorkbook = fs.existsSync(realWorkbookPath);

async function buildSampleMenuBuffer(): Promise<Buffer> {
  if (hasRealWorkbook) {
    return fs.readFileSync(realWorkbookPath);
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
  items.addRow([
    "KC225",
    "Caramel Latte Large",
    "Cold Coffee",
    320,
    "300+GST",
    315,
    300,
    300,
    "Barista",
    "HH",
    "Y",
    "Contains milk",
  ]);
  items.addRow(["KC297", "Mushroom Melt", "Food", 300, 280, 294, 280, 280, "Kitchen", "", "Y", "Nuts"]);
  items.addRow([
    "KC278",
    "Butter Croissant",
    "Bakery",
    180,
    160,
    168,
    168,
    168,
    "Bakery Display",
    "",
    "Y",
    "Egg",
  ]);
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

async function uploadImportFile(token: string, buffer: Buffer, fileName = "KC_ITEMS_MODIFIERS_10DEC.xlsx") {
  const form = new FormData();
  form.append(
    "file",
    new Blob([new Uint8Array(buffer)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    fileName,
  );
  return fetch(`${baseUrl}/api/v1/imports/menu`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
}

interface ReportPayload {
  jobId: string;
  status: string;
  displayStatus: string;
  errorMessage: string | null;
  counts: {
    totalRows: number;
    itemsTotal: number;
    modifiersTotal: number;
    loaded: number;
    corrected: number;
    left_out: number;
    bySheet: {
      ITEMS: { total: number; loaded: number; corrected: number; left_out: number };
      MODIFIERS: { total: number; loaded: number; corrected: number; left_out: number };
    };
  };
  rows: Array<{
    sheet: string;
    rowNumber: number;
    status: string;
    reason: string;
    rawReference: string;
  }>;
}

async function pollUntilTerminal(token: string, jobId: string): Promise<ReportPayload> {
  for (let i = 0; i < 80; i++) {
    const res = await fetch(`${baseUrl}/api/v1/imports/menu/${jobId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as ReportPayload;
    if (body.status === "DONE" || body.status === "FAILED") {
      return body;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for job ${jobId}`);
}

async function snapshotCompanyDbCounts(targetCompanyId: string) {
  return {
    menuItems: await prisma.menuItem.count({ where: { companyId: targetCompanyId } }),
    itemSizes: await prisma.itemSize.count({ where: { companyId: targetCompanyId } }),
    outletItemPrices: await prisma.outletItemPrice.count({ where: { companyId: targetCompanyId } }),
    modifierGroups: await prisma.modifierGroup.count({ where: { companyId: targetCompanyId } }),
    modifierOptions: await prisma.modifierOption.count({ where: { companyId: targetCompanyId } }),
    itemModifierGroups: await prisma.itemModifierGroup.count({ where: { companyId: targetCompanyId } }),
    outletModifierAvailabilities: await prisma.outletModifierAvailability.count({
      where: { companyId: targetCompanyId },
    }),
    timedPriceRules: await prisma.timedPriceRule.count({ where: { companyId: targetCompanyId } }),
  };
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

  await prisma.user.create({
    data: {
      companyId,
      name: "Admin",
      email: `admin-${suffix}@test.local`,
      passwordHash: hash,
      role: "ADMIN",
    },
  });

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

describe("menu import BullMQ integration (async queue, full report, double-run idempotency)", () => {
  it("enqueues asynchronously in BullMQ (202 QUEUED before execution) and exposes non-empty row-by-row reasons", async () => {
    const buffer = await buildSampleMenuBuffer();

    // Pause worker briefly to prove POST /api/v1/imports/menu returns 202 without running synchronously in HTTP
    await worker.pause();
    const enqueueRes = await uploadImportFile(adminToken, buffer);
    expect(enqueueRes.status).toBe(202);
    const enqueueBody = (await enqueueRes.json()) as { jobId: string; status: string };
    expect(enqueueBody.jobId).toBeTruthy();
    expect(enqueueBody.status).toBe("QUEUED");

    const queuedBullJob = await getMenuImportQueue().getJob(enqueueBody.jobId);
    expect(queuedBullJob).toBeTruthy();

    const beforeFinish = await prisma.menuImportJob.findUniqueOrThrow({
      where: { id: enqueueBody.jobId },
    });
    expect(beforeFinish.status).toBe("QUEUED");

    worker.resume();
    const report = await pollUntilTerminal(adminToken, enqueueBody.jobId);
    expect(report.status).toBe("DONE");
    expect(report.displayStatus).toBe("COMPLETED");

    if (hasRealWorkbook) {
      expect(report.counts.itemsTotal).toBe(83);
      expect(report.counts.modifiersTotal).toBe(420);
      expect(report.counts.totalRows).toBe(503);
    }

    expect(report.rows.length).toBe(report.counts.totalRows);
    expect(report.rows.every((r) => ["loaded", "corrected", "left_out"].includes(r.status))).toBe(true);
    expect(report.rows.every((r) => r.reason.trim().length > 0)).toBe(true);
    expect(report.rows.every((r) => r.rawReference.trim().length > 0)).toBe(true);
  }, 30000);

  it("runs the exact same file twice via BullMQ (cold Run 1 -> warm Run 2) with strictly identical DB rows and report counts", async () => {
    const hash = await bcrypt.hash(password, 12);
    const idempCo = await prisma.company.create({
      data: { name: "Double Run Co", slug: `${suffix}-double` },
    });
    for (const [code, name] of [
      ["KP", "Koregaon Park"],
      ["BAN", "Baner"],
      ["KOT", "Kothrud"],
      ["VMN", "Viman Nagar"],
      ["AUN", "Aundh"],
    ]) {
      await prisma.outlet.create({ data: { companyId: idempCo.id, code, name } });
    }
    const idempEmail = `double-admin-${suffix}@test.local`;
    await prisma.user.create({
      data: {
        companyId: idempCo.id,
        name: "Double Admin",
        email: idempEmail,
        passwordHash: hash,
        role: "ADMIN",
      },
    });
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: idempEmail, password }),
    });
    const idempToken = ((await loginRes.json()) as { token: string }).token;

    const buffer = await buildSampleMenuBuffer();

    const firstRes = await uploadImportFile(idempToken, buffer);
    expect(firstRes.status).toBe(202);
    const firstAccepted = (await firstRes.json()) as { jobId: string };
    const report1 = await pollUntilTerminal(idempToken, firstAccepted.jobId);
    expect(report1.status).toBe("DONE");

    const dbCountsAfterRun1 = await snapshotCompanyDbCounts(idempCo.id);

    // Simulate a live staff sold-out toggle between runs and confirm Run 2 preserves it
    const caramelRegularPrice = await prisma.outletItemPrice.findFirstOrThrow({
      where: {
        companyId: idempCo.id,
        outlet: { code: "KP" },
        size: { item: { canonicalKey: "caramel-latte" }, name: "REGULAR" },
      },
    });
    await prisma.outletItemPrice.update({
      where: { id: caramelRegularPrice.id },
      data: { isSoldOut: true },
    });

    const secondRes = await uploadImportFile(idempToken, buffer);
    expect(secondRes.status).toBe(202);
    const secondAccepted = (await secondRes.json()) as { jobId: string };
    const report2 = await pollUntilTerminal(idempToken, secondAccepted.jobId);
    expect(report2.status).toBe("DONE");

    const dbCountsAfterRun2 = await snapshotCompanyDbCounts(idempCo.id);
    expect(dbCountsAfterRun2).toEqual(dbCountsAfterRun1);
    expect(report2.counts).toEqual(report1.counts);
    expect(report2.rows.map((r) => `${r.sheet}:${r.rowNumber}:${r.status}:${r.reason}`)).toEqual(
      report1.rows.map((r) => `${r.sheet}:${r.rowNumber}:${r.status}:${r.reason}`),
    );

    const preservedSoldOut = await prisma.outletItemPrice.findUniqueOrThrow({
      where: { id: caramelRegularPrice.id },
    });
    expect(preservedSoldOut.isSoldOut).toBe(true);

    // Cross-tenant query must return 404
    const crossTenantRes = await fetch(`${baseUrl}/api/v1/imports/menu/${secondAccepted.jobId}`, {
      headers: { Authorization: `Bearer ${otherAdminToken}` },
    });
    expect(crossTenantRes.status).toBe(404);
  }, 45000);

  it("rejects non-ADMIN uploads with 403 and marks corrupt workbooks FAILED without crashing worker", async () => {
    const buffer = await buildSampleMenuBuffer();
    const deniedRes = await uploadImportFile(cashierToken, buffer);
    expect(deniedRes.status).toBe(403);

    const corruptRes = await uploadImportFile(
      adminToken,
      Buffer.from("not-a-valid-xlsx-file"),
      "corrupt.xlsx",
    );
    expect(corruptRes.status).toBe(202);
    const corruptAccepted = (await corruptRes.json()) as { jobId: string };
    const corruptReport = await pollUntilTerminal(adminToken, corruptAccepted.jobId);
    expect(corruptReport.status).toBe("FAILED");
    expect(corruptReport.errorMessage).toBeTruthy();

    // Worker stays healthy for subsequent valid jobs
    const validRes = await uploadImportFile(adminToken, buffer);
    expect(validRes.status).toBe(202);
    const validAccepted = (await validRes.json()) as { jobId: string };
    const validReport = await pollUntilTerminal(adminToken, validAccepted.jobId);
    expect(validReport.status).toBe("DONE");
  }, 30000);
});
