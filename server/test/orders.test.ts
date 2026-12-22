import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";

const suffix = `ord-${Date.now()}`;
const password = "test-password-123";
let server: Server;
let baseUrl: string;
let baner: string;
let koregaonPark: string;
let tableId: string;
let qrToken: string;
let largeLatte: string;
let oatMilk: string;
let extraShot: string;
const tokens: Record<string, string> = {};

async function login(email: string) {
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return (await res.json()).token as string;
}

function post(body: unknown, token?: string) {
  return fetch(`${baseUrl}/api/v1/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

beforeAll(async () => {
  const company = await prisma.company.create({
    data: { name: "Orders Test", slug: `${suffix}-co` },
  });
  baner = (
    await prisma.outlet.create({
      data: { companyId: company.id, code: "BAN", name: "Baner" },
    })
  ).id;
  koregaonPark = (
    await prisma.outlet.create({
      data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
    })
  ).id;

  const table = await prisma.cafeTable.create({
    data: {
      companyId: company.id,
      outletId: baner,
      tableNo: 4,
      qrToken: `${suffix}-qr`,
    },
  });
  tableId = table.id;
  qrToken = table.qrToken;

  const latte = await prisma.menuItem.create({
    data: {
      companyId: company.id,
      canonicalKey: "cafe-latte",
      name: "Cafe Latte",
      category: "Coffee",
      stationType: "BAR",
      allergens: ["DAIRY"],
      isHappyHour: true,
    },
  });
  largeLatte = (
    await prisma.itemSize.create({
      data: { companyId: company.id, itemId: latte.id, name: "LARGE" },
    })
  ).id;
  await prisma.outletItemPrice.create({
    data: {
      companyId: company.id,
      outletId: baner,
      sizeId: largeLatte,
      pricePaise: 22000,
    },
  });

  const milk = await prisma.modifierGroup.create({
    data: {
      companyId: company.id,
      name: "MILK",
      selectionType: "REQUIRED_SINGLE",
    },
  });
  const shot = await prisma.modifierGroup.create({
    data: {
      companyId: company.id,
      name: "SHOT",
      selectionType: "OPTIONAL_SINGLE",
    },
  });
  oatMilk = (
    await prisma.modifierOption.create({
      data: {
        companyId: company.id,
        groupId: milk.id,
        name: "Oat milk",
        pricePaise: 6000,
        removesAllergens: ["DAIRY"],
        addsAllergens: [],
      },
    })
  ).id;
  extraShot = (
    await prisma.modifierOption.create({
      data: {
        companyId: company.id,
        groupId: shot.id,
        name: "Extra shot",
        pricePaise: 6000,
        removesAllergens: [],
        addsAllergens: [],
      },
    })
  ).id;
  await prisma.itemModifierGroup.create({
    data: {
      companyId: company.id,
      menuItemId: latte.id,
      modifierGroupId: milk.id,
    },
  });
  await prisma.itemModifierGroup.create({
    data: {
      companyId: company.id,
      menuItemId: latte.id,
      modifierGroupId: shot.id,
    },
  });

  const hash = await bcrypt.hash(password, 12);
  for (const role of ["CASHIER", "VIEWER"] as const) {
    await prisma.user.create({
      data: {
        companyId: company.id,
        outletId: baner,
        name: role,
        email: `${role.toLowerCase()}-${suffix}@test.local`,
        passwordHash: hash,
        role,
      },
    });
  }

  server = app.listen(0);
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  tokens.CASHIER = await login(`cashier-${suffix}@test.local`);
  tokens.VIEWER = await login(`viewer-${suffix}@test.local`);
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

// Large Cafe Latte Rs 220 + Oat Milk Rs 60 + Extra Shot Rs 60 (design Section 3).
// Baner has no Happy Hour rule in this test, so the total never depends on the clock.
const latteLine = () => ({
  itemSizeId: largeLatte,
  modifierOptionIds: [oatMilk, extraShot],
  quantity: 1,
});

function staffOrder(channel: string, extra: Record<string, unknown> = {}) {
  return {
    channel,
    outletId: baner,
    guestFirstName: "Rahul",
    paymentMode: "UPI",
    items: [latteLine()],
    ...extra,
  };
}

describe("POST /api/v1/orders (task 2, D47)", () => {
  it("creates a counter order and saves its source", async () => {
    const res = await post(staffOrder("COUNTER"), tokens.CASHIER);
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.channel).toBe("COUNTER");
    expect(body.status).toBe("PAID");
  });

  it("creates an order desk order and saves its source", async () => {
    const res = await post(staffOrder("ORDER_DESK"), tokens.CASHIER);
    expect(res.status).toBe(201);
    expect((await res.json()).channel).toBe("ORDER_DESK");
  });

  it("creates a captain order with a table and saves its source", async () => {
    const res = await post(staffOrder("CAPTAIN", { tableId }), tokens.CASHIER);
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.channel).toBe("CAPTAIN");
    expect(body.tableId).toBe(tableId);
  });

  it("creates a table-QR order with no login, waiting for payment (D1)", async () => {
    const res = await post({
      channel: "TABLE_QR",
      qrToken,
      guestFirstName: "Asha",
      items: [latteLine()],
    });
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.channel).toBe("TABLE_QR");
    expect(body.status).toBe("PENDING_PAYMENT");
    expect(body.paidAt).toBeNull();
  });

  it("saves the source name in the database", async () => {
    const res = await post(staffOrder("ORDER_DESK"), tokens.CASHIER);
    const { id } = await res.json();
    const saved = await prisma.order.findUnique({ where: { id } });
    expect(saved?.channel).toBe("ORDER_DESK");
  });

  it("ignores prices sent by the browser and returns the server total", async () => {
    const res = await post(
      staffOrder("COUNTER", {
        items: [{ ...latteLine(), unitPricePaise: 100 }],
        grandTotalPaise: 100,
      }),
      tokens.CASHIER,
    );
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.subtotalPaise).toBe(34000);
    expect(body.gstPaise).toBe(1700);
    expect(body.grandTotalPaise).toBe(35700);
  });

  it("refuses a captain order without a table", async () => {
    const res = await post(staffOrder("CAPTAIN"), tokens.CASHIER);
    expect(res.status).toBe(400);
  });

  it("refuses a Viewer (403)", async () => {
    const res = await post(staffOrder("COUNTER"), tokens.VIEWER);
    expect(res.status).toBe(403);
  });

  it("gives a Baner cashier 404 for Koregaon Park", async () => {
    const res = await post(
      staffOrder("COUNTER", { outletId: koregaonPark }),
      tokens.CASHIER,
    );
    expect(res.status).toBe(404);
  });

  it("refuses a staff order with no login (401)", async () => {
    const res = await post(staffOrder("COUNTER"));
    expect(res.status).toBe(401);
  });

  it("gives each order the next daily token number", async () => {
    const first = await (
      await post(staffOrder("COUNTER"), tokens.CASHIER)
    ).json();
    const second = await (
      await post(staffOrder("COUNTER"), tokens.CASHIER)
    ).json();
    expect(second.dailyTokenNo).toBe(first.dailyTokenNo + 1);
  });
});
