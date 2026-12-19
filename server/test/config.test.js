import { describe, expect, it } from "vitest";
describe("config", () => {
    it("loads a secret when one is set", async () => {
        const { config } = await import("../src/config.js");
        expect(config.jwtSecret.length).toBeGreaterThanOrEqual(16);
    });
});
//# sourceMappingURL=config.test.js.map