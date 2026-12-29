import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import ExcelJS from "exceljs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { runMenuImport } from "../src/menuImport.service.js";

const suffix = `cat-${Date.now()}`;
const password = "test-password-123";
let server: Server;
let baseUrl: string;
let companyId: string;
let otherCompanyId: string;
let staffToken: string;
let otherToken: string;
let kpOutletId: string;
let banOutletId: string;
let vmnOutletId: string;
let aunOutletId: string;
let caramelLatteId: string;

async function buildMenuBuffer(): Promise<Buffer> {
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
  items.addRow(["KC278", "Butter Croissant", "Bakery", 180, 160, 168, 168, 168, "Bakery Display", "", "Y", "Egg"]);
  items.addRow(["KC335", "Gingerbread Latte", "Seasonal", 310, 290, 290, 290, 304, "Bar", "N", "N", ""]);
  items.addRow(["KC336", "Mango Cold Brew", "Seasonal", "300+GST", 280, 280, 294, 280, "Bar", "N", "Y", ""]);

  const mods = wb.addWorksheet("MODIFIERS");
  mods.addRow(["ITEM_CODE", "ITEM_NAME", "GROUP", "OPTION", "PRICE"]);
  mods.addRow(["KC204", "Caramel Latte Regular", "MILK", "Oat milk", 60]);
  mods.addRow(["KC204", "Caramel Latte Regular", "MILK", "Almond milk", 70]);
  mods.addRow(["KC204", "Caramel Latte Regular", "MILK", "Soy milk", 50]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

beforeAll(async () => {
  const hash = await bcrypt.hash(password, 12);
  const company = await prisma.company.create({
    data: { name: "Catalogue Test Co", slug: `${suffix}-a` },
  });
  companyId = company.id;

  const other = await prisma.company.create({
    data: { name: "Other Tenant Co", slug: `${suffix}-b` },
  });
  otherCompanyId = other.id;

  const kp = await prisma.outlet.create({ data: { companyId, code: "KP", name: "Koregaon Park" } });
  const ban = await prisma.outlet.create({ data: { companyId, code: "BAN", name: "Baner" } });
  await prisma.outlet.create({ data: { companyId, code: "KOT", name: "Kothrud" } });
  const vmn = await prisma.outlet.create({ data: { companyId, code: "VMN", name: "Viman Nagar" } });
  const aun = await prisma.outlet.create({ data: { companyId, code: "AUN", name: "Aundh" } });
  kpOutletId = kp.id;
  banOutletId = ban.id;
  vmnOutletId = vmn.id;
  aunOutletId = aun.id;

  // Happy Hour at BAN/VMN/AUN, excluded at KP
  for (const outletId of [ban.id, vmn.id, aun.id]) {
    await prisma.timedPriceRule.create({
      data: {
        companyId,
        outletId,
        name: "Happy Hour",
        discountPct: 20,
        startHour: 16,
        startMinute: 0,
        endHour: 19,
        endMinute: 0,
        daysOfWeek: [1, 2, 3, 4, 5],
      },
    });
  }

  const admin = await prisma.user.create({
    data: {
      companyId,
      outletId: kp.id,
      name: "Staff",
      email: `staff-${suffix}@test.local`,
      passwordHash: hash,
      role: "CASHIER",
    },
  });

  await prisma.user.create({
    data: {
      companyId: otherCompanyId,
      name: "Other Staff",
      email: `other-${suffix}@test.local`,
      passwordHash: hash,
      role: "ADMIN",
    },
  });

  await runMenuImport({
    companyId,
    uploadedByUserId: admin.id,
    fileName: "test.xlsx",
    buffer: await buildMenuBuffer(),
  });

  // Aundh Monday switch-off for Oat Milk & Almond Milk
  const oatAndAlmond = await prisma.modifierOption.findMany({
    where: { companyId, canonicalKey: { in: ["oat-milk", "almond-milk"] } },
  });
  for (const opt of oatAndAlmond) {
    await prisma.outletModifierAvailability.upsert({
      where: {
        outletId_modifierOptionId: {
          outletId: aun.id,
          modifierOptionId: opt.id,
        },
      },
      create: {
        companyId,
        outletId: aun.id,
        modifierOptionId: opt.id,
        unavailableDaysOfWeek: [1],
      },
      update: {
        unavailableDaysOfWeek: [1],
        isActive: true,
        deactivatedAt: null,
      },
    });
  }

  const cl = await prisma.menuItem.findUniqueOrThrow({
    where: { companyId_canonicalKey: { companyId, canonicalKey: "caramel-latte" } },
  });
  caramelLatteId = cl.id;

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

  staffToken = await loginAs(`staff-${suffix}@test.local`);
  otherToken = await loginAs(`other-${suffix}@test.local`);
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

describe("menu catalogue APIs (time slots, Aundh Monday rule, stations, tenant 404)", () => {
  it("applies Happy Hour 20% off at Baner Tue 17:00 IST, turns off at 19:00 IST, and excludes Koregaon Park", async () => {
    const tue5pm = encodeURIComponent("2026-12-22T17:00:00+05:30");
    const banMenuRes = await fetch(`${baseUrl}/api/v1/outlets/${banOutletId}/menu?at=${tue5pm}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    expect(banMenuRes.status).toBe(200);
    const banMenu = await banMenuRes.json();
    expect(banMenu.happyHourWindowActive).toBe(true);

    const clBan = banMenu.items.find((i: { canonicalKey: string }) => i.canonicalKey === "caramel-latte");
    expect(clBan.happyHourActiveNow).toBe(true);
    expect(clBan.sizes).toHaveLength(2);
    expect(clBan.sizes[0].pricePaise).toBe(26000);
    expect(clBan.sizes[0].effectivePricePaise).toBe(20800); // 20% off Regular
    expect(clBan.sizes[1].pricePaise).toBe(30000);
    expect(clBan.sizes[1].effectivePricePaise).toBe(24000); // 20% off Large

    const tue7pm = encodeURIComponent("2026-12-22T19:00:00+05:30");
    const banLateRes = await fetch(`${baseUrl}/api/v1/outlets/${banOutletId}/menu?at=${tue7pm}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const banLate = await banLateRes.json();
    expect(banLate.happyHourWindowActive).toBe(false);
    const clLate = banLate.items.find((i: { canonicalKey: string }) => i.canonicalKey === "caramel-latte");
    expect(clLate.sizes[0].effectivePricePaise).toBe(26000);

    const kpRes = await fetch(`${baseUrl}/api/v1/outlets/${kpOutletId}/menu?at=${tue5pm}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const kpMenu = await kpRes.json();
    expect(kpMenu.happyHourWindowActive).toBe(false);
    const clKp = kpMenu.items.find((i: { canonicalKey: string }) => i.canonicalKey === "caramel-latte");
    expect(clKp.happyHourActiveNow).toBe(false);
    expect(clKp.sizes[0].effectivePricePaise).toBe(28000);
  });

  it("hides blank-price items at that outlet and enforces seasonal window", async () => {
    const decDate = encodeURIComponent("2026-12-22T12:00:00+05:30");
    const vmnRes = await fetch(`${baseUrl}/api/v1/outlets/${vmnOutletId}/menu?at=${decDate}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const vmnMenu = await vmnRes.json();
    const keys = vmnMenu.items.map((i: { canonicalKey: string }) => i.canonicalKey);
    expect(keys).not.toContain("cortado"); // VMN price was blank
    expect(keys).not.toContain("mango-cold-brew"); // seasonal OFF
    expect(keys).toContain("gingerbread-latte"); // seasonal ON until 15 Jan 2027
    expect(keys).toContain("butter-croissant");

    const afterJan15 = encodeURIComponent("2027-01-16T12:00:00+05:30");
    const expiredRes = await fetch(`${baseUrl}/api/v1/outlets/${vmnOutletId}/menu?at=${afterJan15}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const expiredMenu = await expiredRes.json();
    expect(expiredMenu.items.map((i: { canonicalKey: string }) => i.canonicalKey)).not.toContain(
      "gingerbread-latte",
    );
  });

  it("switches off Oat Milk and Almond Milk at Aundh on Mondays without affecting other days or cafes", async () => {
    const monday = encodeURIComponent("2026-12-21T11:00:00+05:30");
    const tuesday = encodeURIComponent("2026-12-22T11:00:00+05:30");

    const aunMonRes = await fetch(`${baseUrl}/api/v1/outlets/${aunOutletId}/menu?at=${monday}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const aunMon = await aunMonRes.json();
    const clMon = aunMon.items.find((i: { canonicalKey: string }) => i.canonicalKey === "caramel-latte");
    const monOptionNames = clMon.modifierGroups[0].options.map((o: { name: string }) => o.name);
    expect(monOptionNames).toEqual(["Soy Milk"]);

    const aunTueRes = await fetch(`${baseUrl}/api/v1/outlets/${aunOutletId}/menu?at=${tuesday}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const aunTue = await aunTueRes.json();
    const clTue = aunTue.items.find((i: { canonicalKey: string }) => i.canonicalKey === "caramel-latte");
    const tueOptionNames = clTue.modifierGroups[0].options.map((o: { name: string }) => o.name);
    expect(tueOptionNames).toEqual(["Soy Milk", "Oat Milk", "Almond Milk"]);

    const kpMonRes = await fetch(`${baseUrl}/api/v1/outlets/${kpOutletId}/menu?at=${monday}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const kpMon = await kpMonRes.json();
    const clKpMon = kpMon.items.find((i: { canonicalKey: string }) => i.canonicalKey === "caramel-latte");
    expect(clKpMon.modifierGroups[0].options).toHaveLength(3);
  });

  it("returns cross-outlet item details and enforces 404 across tenants", async () => {
    const okRes = await fetch(`${baseUrl}/api/v1/menu/items/${caramelLatteId}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.item.stationType).toBe("BAR");
    expect(body.item.sizes).toHaveLength(2);
    expect(body.item.sizes[0].prices).toHaveLength(5);

    const crossRes = await fetch(`${baseUrl}/api/v1/menu/items/${caramelLatteId}`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(crossRes.status).toBe(404);
  });
});
