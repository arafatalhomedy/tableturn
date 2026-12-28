import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { io, type Socket } from "socket.io-client";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
import { sendToOutlet, startSocketServer } from "../src/socketServer.js";

const suffix = `live-${Date.now()}`;
const password = "test-password-123";
const screens: Socket[] = [];
let server: Server;
let baseUrl: string;
let companyId: string;
let baner: string;
let koregaonPark: string;
let cashier: string;
let headBarista: string;

async function login(email: string) {
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return (await res.json()).token as string;
}

// Opens a screen and collects every "test:message" it gets
async function openScreen(auth: Record<string, unknown>) {
  const socket = io(baseUrl, { auth, forceNew: true, reconnection: false });
  screens.push(socket);
  const messages: unknown[] = [];
  socket.on("test:message", (m) => messages.push(m));
  await new Promise<void>((resolve, reject) => {
    socket.on("connect", resolve);
    socket.on("connect_error", reject);
  });
  return messages;
}

beforeAll(async () => {
  const company = await prisma.company.create({
    data: { name: "Socket Server Test", slug: `${suffix}-co` },
  });
  companyId = company.id;
  const outlet = (code: string, name: string) =>
    prisma.outlet.create({ data: { companyId, code, name } });
  baner = (await outlet("BAN", "Baner")).id;
  koregaonPark = (await outlet("KP", "Koregaon Park")).id;
  await prisma.cafeTable.create({
    data: { companyId, outletId: baner, tableNo: 1, qrToken: `${suffix}-qr` },
  });

  const passwordHash = await bcrypt.hash(password, 12);
  for (const role of ["CASHIER", "HEAD_BARISTA"] as const) {
    await prisma.user.create({
      data: {
        companyId,
        outletId: role === "CASHIER" ? baner : null,
        name: role,
        email: `${role}-${suffix}@test.local`.toLowerCase(),
        passwordHash,
        role,
      },
    });
  }

  server = createServer(app).listen(0);
  startSocketServer(server);
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  cashier = await login(`cashier-${suffix}@test.local`);
  headBarista = await login(`head_barista-${suffix}@test.local`);
});

afterAll(async () => {
  for (const s of screens) s.disconnect();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

describe("Live connection, one room per cafe (Section 8)", () => {
  it("reaches every screen of the cafe, and no other cafe", async () => {
    const till = await openScreen({ token: cashier, outletId: baner });
    const guest = await openScreen({ qrToken: `${suffix}-qr` });
    const otherCafe = await openScreen({
      token: headBarista,
      outletId: koregaonPark,
    });

    sendToOutlet(companyId, baner, "test:message", "hello");
    sendToOutlet(companyId, koregaonPark, "test:message", "other");

    await expect.poll(() => till, { timeout: 2000 }).toEqual(["hello"]);
    await expect.poll(() => guest, { timeout: 2000 }).toEqual(["hello"]);
    await expect.poll(() => otherCafe, { timeout: 2000 }).toEqual(["other"]);
  });

  it("refuses a screen with no login", async () => {
    await expect(openScreen({ outletId: baner })).rejects.toThrow(
      "Not allowed",
    );
  });

  it("refuses a cashier opening another cafe", async () => {
    await expect(
      openScreen({ token: cashier, outletId: koregaonPark }),
    ).rejects.toThrow("Not allowed");
  });
});
