export type Outcome = "LOADED" | "CORRECTED" | "LEFT_OUT";

export interface PriceResult {
  outcome: Outcome;
  value: number | null;
  reason: string | null;
}

// D3, D4, D14
export function cleanPricePaise(
  raw: string | number | null | undefined,
  isPlusGst = false,
): PriceResult {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return {
      outcome: "LEFT_OUT",
      value: null,
      reason: "blank price, not sold at this cafe (D4)",
    };
  }

  const text = String(raw).replace(/Rs/gi, "").replace(/\+GST/gi, "").trim();
  const rupees = Number(text);
  if (!Number.isFinite(rupees) || rupees <= 0) {
    return {
      outcome: "LEFT_OUT",
      value: null,
      reason: `unreadable price "${raw}"`,
    };
  }

  if (isPlusGst) {
    return {
      outcome: "CORRECTED",
      value: Math.round(rupees * 100),
      reason: "stripped +GST (D3)",
    };
  }

  if (Math.round(rupees) % 2 === 1) {
    return {
      outcome: "CORRECTED",
      value: Math.round(rupees / 1.05) * 100,
      reason: "odd price includes GST, divided by 1.05 (D14)",
    };
  }

  return { outcome: "LOADED", value: Math.round(rupees * 100), reason: null };
}

// Section 9: flag prices about 5% above the same drink at other cafes. Flag only, never change.
export function flagInflated(
  rupees: number,
  siblingRupees: number[],
): { flagged: boolean; reason: string | null } {
  if (siblingRupees.length === 0) return { flagged: false, reason: null };
  const sorted = [...siblingRupees].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const ratio = rupees / median;
  if (ratio >= 1.04 && ratio <= 1.06) {
    return {
      flagged: true,
      reason: `about 5% above sister cafes (${median}), review (Section 9)`,
    };
  }
  return { flagged: false, reason: null };
}

// Section 9: exactly these four markers at the end of a name.
const LARGE_MARKER = /\s(Large|\(L\)|-L|LRG)$/i;
export function sizeFromName(name: string): {
  size: "REGULAR" | "LARGE";
  baseName: string;
} {
  if (LARGE_MARKER.test(name)) {
    return { size: "LARGE", baseName: name.replace(LARGE_MARKER, "").trim() };
  }
  return { size: "REGULAR", baseName: name.trim() };
}

// D8
export function happyHourFlag(raw: string | null | undefined): boolean {
  return ["y", "yes", "hh", "20%"].includes(
    String(raw ?? "")
      .trim()
      .toLowerCase(),
  );
}

// D5
const SEASONAL_ON = ["gingerbread latte", "pumpkin spice latte"];
export function seasonalIsOn(name: string): boolean {
  return SEASONAL_ON.includes(name.trim().toLowerCase());
}
