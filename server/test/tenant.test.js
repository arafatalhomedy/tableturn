import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
const suffix = Date.now().toString();
const password = "test-password-123";
let server;
let baseUrl;
let tokenA;
let outletA;
let outletB;
beforeAll(async () => {
    const hash = await bcrypt.hash(password, 12);
    const companyA = await prisma.company.create({
        data: { name: "Test Company A", slug: `test-a-${suffix}` },
    });
    const companyB = await prisma.company.create({
        data: { name: "Test Company B", slug: `test-b-${suffix}` },
    });
    const oA = await prisma.outlet.create({
        data: { companyId: companyA.id, code: "KP", name: "Outlet A" },
    });
    const oB = await prisma.outlet.create({
        data: { companyId: companyB.id, code: "KP", name: "Outlet B" },
    });
    outletA = oA.id;
    outletB = oB.id;
    await prisma.user.create({
        data: {
            companyId: companyA.id,
            outletId: oA.id,
            name: "Cashier A",
            email: `cashier-a-${suffix}@test.local`,
            passwordHash: hash,
            role: "CASHIER",
        },
    });
    server = app.listen(0);
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: `cashier-a-${suffix}@test.local`, password }),
    });
    tokenA = (await res.json()).token;
});
afterAll(async () => {
    await new Promise((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
});
describe("tenant isolation", () => {
    it("returns the outlet for the same company", async () => {
        const res = await fetch(`${baseUrl}/api/v1/outlets/${outletA}/menu`, {
            headers: { Authorization: `Bearer ${tokenA}` },
        });
        expect(res.status).toBe(200);
    });
    it("returns 404 when company A asks for company B's outlet", async () => {
        const res = await fetch(`${baseUrl}/api/v1/outlets/${outletB}/menu`, {
            headers: { Authorization: `Bearer ${tokenA}` },
        });
        expect(res.status).toBe(404);
    });
    it("returns 401 with no token", async () => {
        const res = await fetch(`${baseUrl}/api/v1/outlets/${outletA}/menu`);
        expect(res.status).toBe(401);
    });
    it("rejects a wrong password", async () => {
        const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: `cashier-a-${suffix}@test.local`,
                password: "wrong",
            }),
        });
        expect(res.status).toBe(401);
    });
});
//# sourceMappingURL=tenant.test.js.map