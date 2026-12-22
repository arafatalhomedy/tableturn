import { describe, expect, it } from "vitest";
import {
  happyHourApplies,
  priceOrder,
  type HappyHourRule,
} from "../src/pricing.js";

// Happy Hour as stored for Baner, Kothrud, Viman Nagar and Aundh (D8, D33)
const RULE: HappyHourRule = {
  id: "rule-baner",
  discountPct: 20,
  startHour: 16,
  startMinute: 0,
  endHour: 19,
  endMinute: 0,
  daysOfWeek: [1, 2, 3, 4, 5],
};

// Large Cafe Latte Rs 220 + Oat Milk Rs 60 + Extra Shot Rs 60 (Section 3 example)
const LATTE = {
  unitBasePaise: 22000,
  modifierPaise: [6000, 6000],
  quantity: 1,
  isHappyHour: true,
};

// Wednesday 23 Dec 2026, times in IST written as UTC (IST = UTC + 5:30)
const WED_1600_IST = new Date("2026-12-23T10:30:00Z");
const WED_1859_IST = new Date("2026-12-23T13:29:00Z");
const WED_1900_IST = new Date("2026-12-23T13:30:00Z");
const WED_1000_IST = new Date("2026-12-23T04:30:00Z");
const SAT_1600_IST = new Date("2026-12-26T10:30:00Z");

describe("pricing (design Section 7.1)", () => {
  it("adds size price and choices, then 5% GST", () => {
    const order = priceOrder([LATTE], RULE, WED_1000_IST);
    expect(order.subtotalPaise).toBe(34000);
    expect(order.discountPaise).toBe(0);
    expect(order.gstPaise).toBe(1700);
    expect(order.grandTotalPaise).toBe(35700);
    expect(order.appliedRuleId).toBeNull();
  });

  it("takes 20% off the whole drink in Happy Hour", () => {
    const order = priceOrder([LATTE], RULE, WED_1600_IST);
    expect(order.lines[0]!.unitDiscountPaise).toBe(6800);
    expect(order.subtotalPaise).toBe(34000);
    expect(order.discountPaise).toBe(6800);
    expect(order.gstPaise).toBe(1360);
    expect(order.grandTotalPaise).toBe(28560);
    expect(order.appliedRuleId).toBe("rule-baner");
  });

  it("multiplies by quantity", () => {
    const order = priceOrder([{ ...LATTE, quantity: 2 }], RULE, WED_1000_IST);
    expect(order.subtotalPaise).toBe(68000);
    expect(order.grandTotalPaise).toBe(71400);
  });

  it("keeps Happy Hour at 6:59 pm and ends it at 7:00 pm", () => {
    expect(happyHourApplies(RULE, WED_1859_IST)).toBe(true);
    expect(happyHourApplies(RULE, WED_1900_IST)).toBe(false);
  });

  it("gives no Happy Hour on Saturday", () => {
    expect(happyHourApplies(RULE, SAT_1600_IST)).toBe(false);
  });

  it("gives no Happy Hour at a cafe with no rule (Koregaon Park, D8)", () => {
    const order = priceOrder([LATTE], null, WED_1600_IST);
    expect(order.discountPaise).toBe(0);
  });

  it("gives no discount to a drink not marked for Happy Hour", () => {
    const order = priceOrder(
      [{ ...LATTE, isHappyHour: false }],
      RULE,
      WED_1600_IST,
    );
    expect(order.discountPaise).toBe(0);
  });

  it("rounds GST to the nearest paisa", () => {
    const order = priceOrder(
      [
        {
          unitBasePaise: 10010,
          modifierPaise: [],
          quantity: 1,
          isHappyHour: false,
        },
      ],
      null,
      WED_1000_IST,
    );
    expect(order.gstPaise).toBe(501); // 10010 × 0.05 = 500.5 → 501
  });
});
