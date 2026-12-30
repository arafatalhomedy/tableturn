import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { io, type Socket } from "socket.io-client";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { startSocketServer } from "../src/socketServer.js";

const suffix = `ord-${Date.now()}`;
const password = "test-password-123";
let server: Server;
let baseUrl: string;
let baner: string;
let koregaonPark: string;
let tableId: string;
let qrToken: string;
let latteId: string;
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

function setSoldOut(
  body: unknown,
  token = tokens.CAFE_MANAGER,
  outletId = baner,
) {
  return fetch(`${baseUrl}/api/v1/outlets/${outletId}/availability`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

// Sets the limit and forgets earlier sales, so every test starts the same way
function setLimit(stockLimit: number | null) {
  return prisma.outletItemPrice.updateMany({
    where: { outletId: baner, sizeId: largeLatte },
    data: { stockLimit, soldToday: 0, soldDateIst: null },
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
  latteId = latte.id;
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
  for (const role of ["CASHIER", "CAFE_MANAGER", "VIEWER"] as const) {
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
  startSocketServer(server);
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  tokens.CASHIER = await login(`cashier-${suffix}@test.local`);
  tokens.VIEWER = await login(`viewer-${suffix}@test.local`);
  tokens.CAFE_MANAGER = await login(`cafe_manager-${suffix}@test.local`);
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

function setStatus(
  id: string,
  body: Record<string, unknown>,
  token = tokens.CASHIER,
) {
  return fetch(`${baseUrl}/api/v1/orders/${id}/status`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

async function paidOrderId() {
  return (await (await post(staffOrder("COUNTER"), tokens.CASHIER)).json())
    .id as string;
}

async function statusInDb(id: string) {
  return (await prisma.order.findUniqueOrThrow({ where: { id } })).status;
}

describe("POST /api/v1/orders/:id/status (design Section 6.2)", () => {
  it("moves a paid order forward step by step", async () => {
    const id = await paidOrderId();
    for (const status of ["IN_PROGRESS", "READY", "COMPLETED"]) {
      expect((await setStatus(id, { status })).status).toBe(200);
    }
    expect(await statusInDb(id)).toBe("COMPLETED");
  });

  it("refuses going backwards and keeps the status", async () => {
    const id = await paidOrderId();
    await setStatus(id, { status: "IN_PROGRESS" });
    await setStatus(id, { status: "READY" });
    const res = await setStatus(id, { status: "PAID", paymentMode: "CASH" });
    expect(res.status).toBe(409);
    expect(await statusInDb(id)).toBe("READY");
  });

  it("refuses skipping payment for a table-QR order and keeps the status", async () => {
    const qr = await (
      await post({
        channel: "TABLE_QR",
        qrToken,
        guestFirstName: "Asha",
        items: [latteLine()],
      })
    ).json();
    const res = await setStatus(qr.id, { status: "IN_PROGRESS" });
    expect(res.status).toBe(409);
    expect(await statusInDb(qr.id)).toBe("PENDING_PAYMENT");
  });

  it("records payment for a table-QR order", async () => {
    const qr = await (
      await post({
        channel: "TABLE_QR",
        qrToken,
        guestFirstName: "Asha",
        items: [latteLine()],
      })
    ).json();
    const res = await setStatus(qr.id, { status: "PAID", paymentMode: "UPI" });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.status).toBe("PAID");
    expect(body.paymentMode).toBe("UPI");
    expect(body.paidAt).not.toBeNull();
  });

  it("needs a payment mode to record payment", async () => {
    const qr = await (
      await post({
        channel: "TABLE_QR",
        qrToken,
        guestFirstName: "Asha",
        items: [latteLine()],
      })
    ).json();
    const res = await setStatus(qr.id, { status: "PAID" });
    expect(res.status).toBe(400);
    expect(await statusInDb(qr.id)).toBe("PENDING_PAYMENT");
  });

  it("lets a cashier cancel an unstarted order with a reason", async () => {
    const id = await paidOrderId();
    const res = await setStatus(id, {
      status: "CANCELLED",
      reason: "GUEST_CHANGED_MIND",
    });
    expect(res.status).toBe(200);
    expect(await statusInDb(id)).toBe("CANCELLED");
    expect(
      await prisma.orderCancellation.count({ where: { orderId: id } }),
    ).toBe(1);
  });

  it("refuses a cashier cancelling after the bar has started and keeps the status", async () => {
    const id = await paidOrderId();
    await setStatus(id, { status: "IN_PROGRESS" });
    const res = await setStatus(id, { status: "CANCELLED", reason: "REMAKE" });
    expect(res.status).toBe(409);
    expect(await statusInDb(id)).toBe("IN_PROGRESS");
  });

  it("lets a manager cancel after the bar has started", async () => {
    const id = await paidOrderId();
    await setStatus(id, { status: "IN_PROGRESS" });
    const res = await setStatus(
      id,
      { status: "CANCELLED", reason: "REMAKE" },
      tokens.CAFE_MANAGER,
    );
    expect(res.status).toBe(200);
    expect(await statusInDb(id)).toBe("CANCELLED");
  });

  it("needs a note when the reason is OTHER", async () => {
    const id = await paidOrderId();
    const res = await setStatus(id, { status: "CANCELLED", reason: "OTHER" });
    expect(res.status).toBe(400);
    expect(await statusInDb(id)).toBe("PAID");
  });

  it("refuses a Viewer (403)", async () => {
    const id = await paidOrderId();
    const res = await setStatus(id, { status: "IN_PROGRESS" }, tokens.VIEWER);
    expect(res.status).toBe(403);
    expect(await statusInDb(id)).toBe("PAID");
  });

  it("gives 404 for an order that does not exist", async () => {
    const res = await setStatus("no-such-order", { status: "IN_PROGRESS" });
    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/v1/outlets/:id/availability (sold out, D53)", () => {
  const qrOrder = () => ({
    channel: "TABLE_QR",
    qrToken,
    guestFirstName: "Asha",
    items: [latteLine()],
  });

  it("refuses a sold-out item from the counter and the table QR, then sells it again", async () => {
    const off = await setSoldOut({ menuItemId: latteId, isSoldOut: true });
    expect(off.status).toBe(200);
    expect((await post(staffOrder("COUNTER"), tokens.CASHIER)).status).toBe(
      409,
    );
    expect((await post(qrOrder())).status).toBe(409);

    await setSoldOut({ menuItemId: latteId, isSoldOut: false });
    expect((await post(staffOrder("COUNTER"), tokens.CASHIER)).status).toBe(
      201,
    );
  });

  it("refuses only orders with the sold-out choice", async () => {
    await setSoldOut({ modifierOptionId: oatMilk, isSoldOut: true });
    const withOat = await post(staffOrder("COUNTER"), tokens.CASHIER);
    expect(withOat.status).toBe(409);
    expect((await withOat.json()).error).toBe("Oat milk is sold out");

    const withoutOat = await post(
      staffOrder("COUNTER", {
        items: [{ ...latteLine(), modifierOptionIds: [extraShot] }],
      }),
      tokens.CASHIER,
    );
    expect(withoutOat.status).toBe(201);

    await setSoldOut({ modifierOptionId: oatMilk, isSoldOut: false });
    expect((await post(staffOrder("COUNTER"), tokens.CASHIER)).status).toBe(
      201,
    );
  });

  it("refuses a cashier (403)", async () => {
    const res = await setSoldOut(
      { menuItemId: latteId, isSoldOut: true },
      tokens.CASHIER,
    );
    expect(res.status).toBe(403);
  });

  it("gives a Baner manager 404 for Koregaon Park", async () => {
    const res = await setSoldOut(
      { menuItemId: latteId, isSoldOut: true },
      tokens.CAFE_MANAGER,
      koregaonPark,
    );
    expect(res.status).toBe(404);
  });

  it("gives 404 for an unknown item or choice", async () => {
    const item = await setSoldOut({ menuItemId: "nope", isSoldOut: true });
    const choice = await setSoldOut({
      modifierOptionId: "nope",
      isSoldOut: true,
    });
    expect([item.status, choice.status]).toEqual([404, 404]);
  });

  it("refuses a request with both an item and a choice (400)", async () => {
    const res = await setSoldOut({
      menuItemId: latteId,
      modifierOptionId: oatMilk,
      isSoldOut: true,
    });
    expect(res.status).toBe(400);
  });
});

describe("Daily limit (D53)", () => {
  // No choices: a locked choice makes the orders wait in line, which would hide the race
  const plainLatte = (quantity = 1) => ({ itemSizeId: largeLatte, quantity });
  const counterOrder = (quantity = 1) =>
    post(
      staffOrder("COUNTER", { items: [plainLatte(quantity)] }),
      tokens.CASHIER,
    );
  const qrOrder = () =>
    post({
      channel: "TABLE_QR",
      qrToken,
      guestFirstName: "Asha",
      items: [plainLatte()],
    });

  afterAll(() => setLimit(null));

  it("accepts only one of two orders sent at the same moment for the last item", async () => {
    // Repeated, because a race can pass once by luck
    for (let round = 0; round < 20; round++) {
      await setLimit(1);
      const [counter, qr] = await Promise.all([counterOrder(), qrOrder()]);
      expect([counter.status, qr.status].sort()).toEqual([201, 409]);
    }
  });

  it("refuses more than what is left and does not count the refused order", async () => {
    await setLimit(3);
    expect((await counterOrder(2)).status).toBe(201);
    expect((await counterOrder(2)).status).toBe(409);
    expect((await counterOrder(1)).status).toBe(201);
  });

  it("adds up two lines for the same item", async () => {
    await setLimit(1);
    const res = await post(
      staffOrder("COUNTER", { items: [plainLatte(), plainLatte()] }),
      tokens.CASHIER,
    );
    expect(res.status).toBe(409);
  });

  it("starts again from zero on a new day", async () => {
    await prisma.outletItemPrice.updateMany({
      where: { outletId: baner, sizeId: largeLatte },
      data: { stockLimit: 1, soldToday: 1, soldDateIst: "2026-01-01" },
    });
    expect((await counterOrder()).status).toBe(201);
    expect((await counterOrder()).status).toBe(409);
  });
});

describe("Live sold-out message (Section 8, D55)", () => {
  const screens: Socket[] = [];

  // Opens a screen and collects every sold-out message it gets
  async function openScreen(auth: Record<string, unknown>) {
    const socket = io(baseUrl, { auth, forceNew: true, reconnection: false });
    screens.push(socket);
    const messages: unknown[] = [];
    socket.on("menu:availability_updated", (m) => messages.push(m));
    await new Promise<void>((resolve, reject) => {
      socket.on("connect", resolve);
      socket.on("connect_error", reject);
    });
    return messages;
  }

  afterAll(async () => {
    for (const s of screens) s.disconnect();
    await setLimit(null);
  });

  it("reaches every screen of the cafe, and no other cafe", async () => {
    const till = await openScreen({ token: tokens.CASHIER, outletId: baner });
    const kitchen = await openScreen({
      token: tokens.CAFE_MANAGER,
      outletId: baner,
    });
    const guest = await openScreen({ qrToken });
    // A Viewer may open any cafe (Section 2.2), so this screen is at Koregaon Park
    const otherCafe = await openScreen({
      token: tokens.VIEWER,
      outletId: koregaonPark,
    });

    const off = { menuItemId: latteId, isSoldOut: true };
    const on = { menuItemId: latteId, isSoldOut: false };
    await setSoldOut(off);
    await setSoldOut(on);

    for (const messages of [till, kitchen, guest]) {
      await expect.poll(() => messages, { timeout: 2000 }).toEqual([off, on]);
    }
    expect(otherCafe).toEqual([]);
  });

  it("keeps showing sold out when the limit is reached and a manager switches it on", async () => {
    await setLimit(1);
    await paidOrderId();
    const till = await openScreen({ token: tokens.CASHIER, outletId: baner });
    const on = { menuItemId: latteId, isSoldOut: false };
    await setSoldOut(on);
    await expect
      .poll(() => till, { timeout: 2000 })
      .toEqual([on, { itemSizeId: largeLatte, isSoldOut: true }]);
    expect((await post(staffOrder("COUNTER"), tokens.CASHIER)).status).toBe(
      409,
    );
  });

  it("tells the screens when the last one is sold, and when it is back", async () => {
    const till = await openScreen({ token: tokens.CASHIER, outletId: baner });
    await setLimit(2);
    await paidOrderId();
    const id = await paidOrderId();
    await setStatus(id, { status: "CANCELLED", reason: "WRONG_ENTRY" });
    await expect
      .poll(() => till, { timeout: 2000 })
      .toEqual([
        { itemSizeId: largeLatte, isSoldOut: true },
        { itemSizeId: largeLatte, isSoldOut: false },
      ]);
  });
});

describe("Cancelled orders and stock (D53)", () => {
  // A manager, because only a manager may cancel after the bar has started (Section 6.2)
  const cancel = (id: string) =>
    setStatus(
      id,
      { status: "CANCELLED", reason: "GUEST_CHANGED_MIND" },
      tokens.CAFE_MANAGER,
    );
  const orderStatus = async () =>
    (await post(staffOrder("COUNTER"), tokens.CASHIER)).status;

  afterAll(() => setLimit(null));

  it("gives the stock back when the bar has not started", async () => {
    await setLimit(1);
    const id = await paidOrderId();
    expect(await orderStatus()).toBe(409);
    expect((await cancel(id)).status).toBe(200);
    expect(await orderStatus()).toBe(201);
  });

  it("keeps the stock counted when the bar has started", async () => {
    await setLimit(1);
    const id = await paidOrderId();
    await setStatus(id, { status: "IN_PROGRESS" });
    expect((await cancel(id)).status).toBe(200);
    expect(await orderStatus()).toBe(409);
  });

  it("gives the stock back only once when cancelled twice at the same moment", async () => {
    await setLimit(2);
    const id = await paidOrderId();
    await paidOrderId();
    const results = await Promise.all([cancel(id), cancel(id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await orderStatus()).toBe(201);
    expect(await orderStatus()).toBe(409);
  });
});
