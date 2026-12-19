import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";

const suffix = `resp-${Date.now()}`;
const email = `resp-${suffix}@test.local`;
const password = "test-password-123";
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const company = await prisma.company.create({
    data: { name: "Response Test", slug: `${suffix}-co` },
  });
  const outlet = await prisma.outlet.create({
    data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
  });
  await prisma.user.create({
    data: {
      companyId: company.id,
      outletId: outlet.id,
      name: "Response Cashier",
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "CASHIER",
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

describe("login response", () => {
  it("returns token, user, outlet, and no password hash", async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.token).toBeTruthy();
    expect(body.user.role).toBe("CASHIER");
    expect(body.outlet.code).toBe("KP");
    expect(body.station).toBeNull();
    expect(JSON.stringify(body)).not.toContain("passwordHash");
  });
});
