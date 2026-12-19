import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";

const suffix = `station-${Date.now()}`;
const email = `bar-${suffix}@test.local`;
const password = "test-password-123";
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const company = await prisma.company.create({
    data: { name: "Station Test", slug: `${suffix}-co` },
  });
  const outlet = await prisma.outlet.create({
    data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
  });
  const station = await prisma.station.create({
    data: {
      companyId: company.id,
      outletId: outlet.id,
      name: "Bar 1",
      type: "BAR",
    },
  });
  await prisma.user.create({
    data: {
      companyId: company.id,
      outletId: outlet.id,
      stationId: station.id,
      name: "Bar Terminal",
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "BARISTA",
    },
  });

  server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

describe("station login", () => {
  it("gives the bar terminal its BAR station", async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.user.role).toBe("BARISTA");
    expect(body.station.type).toBe("BAR");
    expect(body.station.name).toBe("Bar 1");
  });
});
