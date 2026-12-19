import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcrypt";
import { app } from "../src/app.js";
import { prisma } from "../src/db.js";
const suffix = `revoke-${Date.now()}`;
const password = "test-password-123";
const email = `cashier-${suffix}@test.local`;
let server;
let baseUrl;
let token;
beforeAll(async () => {
    const company = await prisma.company.create({
        data: { name: "Revoke Test", slug: `${suffix}-co` },
    });
    const outlet = await prisma.outlet.create({
        data: { companyId: company.id, code: "KP", name: "Koregaon Park" },
    });
    await prisma.user.create({
        data: {
            companyId: company.id,
            outletId: outlet.id,
            name: "Cashier",
            email,
            passwordHash: await bcrypt.hash(password, 12),
            role: "CASHIER",
        },
    });
    server = app.listen(0);
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
    });
    token = (await res.json()).token;
});
afterAll(async () => {
    await new Promise((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
});
describe("same-day revocation", () => {
    it("accepts the token before deactivation", async () => {
        const res = await fetch(`${baseUrl}/api/v1/outlets/x/menu`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        expect(res.status).toBe(404); // reached the route; outlet "x" does not exist
    });
    it("refuses the same token after deactivation", async () => {
        await prisma.user.update({
            where: { email },
            data: {
                isActive: false,
                deactivatedAt: new Date(),
                tokenVersion: { increment: 1 },
            },
        });
        const res = await fetch(`${baseUrl}/api/v1/outlets/x/menu`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        expect(res.status).toBe(401);
    });
});
//# sourceMappingURL=revocation.test.js.map