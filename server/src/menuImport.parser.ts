import ExcelJS from "exceljs";
import type { GroupName, RowOutcome, SelectionType, SizeName, StationType } from "@prisma/client";

export const MAX_WORKBOOK_BYTES = 10 * 1024 * 1024; // D42: 10 MB memory upload limit

export const OUTLET_PRICE_COLUMNS = [
  { column: "PRICE_KP", code: "KP" },
  { column: "PRICE_BAN", code: "BAN" },
  { column: "PRICE_KOT", code: "KOT" },
  { column: "PRICE_VMN", code: "VMN" },
  { column: "PRICE_AUN", code: "AUN" },
] as const;

export type OutletCode = (typeof OUTLET_PRICE_COLUMNS)[number]["code"];

export type AllergenCode = "DAIRY" | "NUTS" | "GLUTEN" | "EGG";

export interface ModifierGroupSpec {
  name: GroupName;
  selectionType: SelectionType;
  minPicks: number;
  maxPicks: number | null;
  sortOrder: number;
}

export const MODIFIER_GROUP_SPECS: Record<GroupName, ModifierGroupSpec> = {
  MILK: { name: "MILK", selectionType: "REQUIRED_SINGLE", minPicks: 1, maxPicks: 1, sortOrder: 1 },
  SHOT: { name: "SHOT", selectionType: "OPTIONAL_SINGLE", minPicks: 0, maxPicks: 1, sortOrder: 2 },
  SYRUP: { name: "SYRUP", selectionType: "OPTIONAL_SINGLE", minPicks: 0, maxPicks: 1, sortOrder: 3 },
  SWEETNESS: { name: "SWEETNESS", selectionType: "OPTIONAL_SINGLE", minPicks: 0, maxPicks: 1, sortOrder: 4 },
  TEMPERATURE: { name: "TEMPERATURE", selectionType: "OPTIONAL_SINGLE", minPicks: 0, maxPicks: 1, sortOrder: 5 },
  ADD_ON: { name: "ADD_ON", selectionType: "MULTI_UP_TO_LIMIT", minPicks: 0, maxPicks: 5, sortOrder: 6 },
};

export interface CanonicalModifierOptionSpec {
  group: GroupName;
  canonicalKey: string;
  name: string;
  pricePaise: number;
  removesAllergens: AllergenCode[];
  addsAllergens: AllergenCode[];
}

export const CANONICAL_MODIFIER_OPTIONS: Record<string, CanonicalModifierOptionSpec> = {
  "oat milk": {
    group: "MILK",
    canonicalKey: "oat-milk",
    name: "Oat Milk",
    pricePaise: 6000,
    removesAllergens: ["DAIRY"],
    addsAllergens: [],
  },
  "almond milk": {
    group: "MILK",
    canonicalKey: "almond-milk",
    name: "Almond Milk",
    pricePaise: 7000,
    removesAllergens: ["DAIRY"],
    addsAllergens: ["NUTS"],
  },
  "soy milk": {
    group: "MILK",
    canonicalKey: "soy-milk",
    name: "Soy Milk",
    pricePaise: 5000,
    removesAllergens: ["DAIRY"],
    addsAllergens: [],
  },
  "lactose-free": {
    group: "MILK",
    canonicalKey: "lactose-free",
    name: "Lactose-Free",
    pricePaise: 4000,
    removesAllergens: [],
    addsAllergens: [],
  },
  skimmed: {
    group: "MILK",
    canonicalKey: "skimmed",
    name: "Skimmed",
    pricePaise: 0,
    removesAllergens: [],
    addsAllergens: [],
  },
  "extra shot": {
    group: "SHOT",
    canonicalKey: "extra-shot",
    name: "Extra Shot",
    pricePaise: 6000,
    removesAllergens: [],
    addsAllergens: [],
  },
  decaf: {
    group: "SHOT",
    canonicalKey: "decaf",
    name: "Decaf",
    pricePaise: 3000,
    removesAllergens: [],
    addsAllergens: [],
  },
  "vanilla syrup": {
    group: "SYRUP",
    canonicalKey: "vanilla-syrup",
    name: "Vanilla Syrup",
    pricePaise: 4000,
    removesAllergens: [],
    addsAllergens: [],
  },
  "caramel syrup": {
    group: "SYRUP",
    canonicalKey: "caramel-syrup",
    name: "Caramel Syrup",
    pricePaise: 4000,
    removesAllergens: [],
    addsAllergens: [],
  },
  "hazelnut syrup": {
    group: "SYRUP",
    canonicalKey: "hazelnut-syrup",
    name: "Hazelnut Syrup",
    pricePaise: 4000,
    removesAllergens: [],
    addsAllergens: [],
  },
  "sugar-free vanilla": {
    group: "SYRUP",
    canonicalKey: "sugar-free-vanilla",
    name: "Sugar-Free Vanilla",
    pricePaise: 5000,
    removesAllergens: [],
    addsAllergens: [],
  },
  "no sugar": {
    group: "SWEETNESS",
    canonicalKey: "no-sugar",
    name: "No Sugar",
    pricePaise: 0,
    removesAllergens: [],
    addsAllergens: [],
  },
  "less sugar": {
    group: "SWEETNESS",
    canonicalKey: "less-sugar",
    name: "Less Sugar",
    pricePaise: 0,
    removesAllergens: [],
    addsAllergens: [],
  },
  honey: {
    group: "SWEETNESS",
    canonicalKey: "honey",
    name: "Honey",
    pricePaise: 2000,
    removesAllergens: [],
    addsAllergens: [],
  },
  "extra hot": {
    group: "TEMPERATURE",
    canonicalKey: "extra-hot",
    name: "Extra Hot",
    pricePaise: 0,
    removesAllergens: [],
    addsAllergens: [],
  },
  "less ice": {
    group: "TEMPERATURE",
    canonicalKey: "less-ice",
    name: "Less Ice",
    pricePaise: 0,
    removesAllergens: [],
    addsAllergens: [],
  },
  "add egg": {
    group: "ADD_ON",
    canonicalKey: "add-egg",
    name: "Add Egg",
    pricePaise: 5000,
    removesAllergens: [],
    addsAllergens: ["EGG"],
  },
  "add chicken": {
    group: "ADD_ON",
    canonicalKey: "add-chicken",
    name: "Add Chicken",
    pricePaise: 9000,
    removesAllergens: [],
    addsAllergens: [],
  },
  "extra cheese": {
    group: "ADD_ON",
    canonicalKey: "extra-cheese",
    name: "Extra Cheese",
    pricePaise: 4000,
    removesAllergens: [],
    addsAllergens: ["DAIRY"],
  },
  "gluten-free bread": {
    group: "ADD_ON",
    canonicalKey: "gluten-free-bread",
    name: "Gluten-Free Bread",
    pricePaise: 6000,
    removesAllergens: ["GLUTEN"],
    addsAllergens: [],
  },
  warm: {
    group: "ADD_ON",
    canonicalKey: "warm",
    name: "Warm",
    pricePaise: 0,
    removesAllergens: [],
    addsAllergens: [],
  },
};

export const SEASONAL_ACTIVE_END_IST = new Date("2027-01-15T18:29:59.999Z"); // 2027-01-15 23:59:59.999 IST

const SEASONAL_ON_KEYS = new Set(["gingerbread-latte", "pumpkin-spice-latte"]);
const SEASONAL_OFF_KEYS = new Set([
  "strawberry-frappe",
  "diwali-kaju-latte",
  "monsoon-masala-mocha",
  "mango-cold-brew",
]);

const BAKERY_WARM_KEYS = new Set([
  "butter-croissant",
  "almond-croissant",
  "chocolate-croissant",
  "cinnamon-roll",
  "blueberry-muffin",
  "banana-bread",
  "brownie",
  "chocolate-chip-cookie",
]);

// Client Q13 / Section 9 audited allergen corrections applied during import (D38)
const AUDITED_ALLERGEN_OVERRIDES: Record<string, { allergens: AllergenCode[]; reason: string }> = {
  espresso: { allergens: [], reason: "non-dairy drink cleared of legacy DAIRY tag (Q13)" },
  "iced-americano": { allergens: [], reason: "non-dairy drink cleared of legacy DAIRY tag (Q13)" },
  "chamomile-tea": { allergens: [], reason: "non-dairy drink cleared of legacy DAIRY tag (Q13)" },
  "lemon-iced-tea": { allergens: [], reason: "non-dairy drink cleared of legacy DAIRY tag (Q13)" },
  "peach-iced-tea": { allergens: [], reason: "non-dairy drink cleared of legacy DAIRY tag (Q13)" },
  "cold-brew": { allergens: [], reason: "non-dairy drink cleared of legacy DAIRY tag (Q13)" },
  "cafe-latte": { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes (Q13)" },
  cappuccino: { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes (Q13)" },
  "caramel-latte": { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes (Q13)" },
  "flat-white": { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes (Q13)" },
  mocha: { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes (Q13)" },
  "turmeric-latte": { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes (Q13)" },
  "matcha-latte": { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes (Q13)" },
  "classic-frappe": { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes (Q13)" },
  "vietnamese-iced-coffee": { allergens: ["DAIRY"], reason: "milk drink aligned to DAIRY across sizes" },
  cortado: { allergens: ["DAIRY"], reason: "espresso-milk drink tagged DAIRY" },
  affogato: { allergens: ["DAIRY"], reason: "ice cream drink tagged DAIRY" },
  "oreo-frappe": { allergens: ["DAIRY", "GLUTEN"], reason: "milk & cookie frappe tagged DAIRY, GLUTEN" },
  "masala-chai": { allergens: ["DAIRY"], reason: "milk tea tagged DAIRY" },
  "pumpkin-spice-latte": { allergens: ["DAIRY"], reason: "milk latte tagged DAIRY" },
  "gingerbread-latte": { allergens: ["DAIRY"], reason: "milk latte tagged DAIRY" },
  "strawberry-frappe": { allergens: ["DAIRY"], reason: "milk frappe tagged DAIRY" },
  "diwali-kaju-latte": { allergens: ["DAIRY", "NUTS"], reason: "cashew milk latte tagged DAIRY, NUTS" },
  "monsoon-masala-mocha": { allergens: ["DAIRY"], reason: "milk mocha tagged DAIRY" },
  "almond-croissant": { allergens: ["NUTS", "GLUTEN", "DAIRY"], reason: "filled missing allergens NUTS, GLUTEN, DAIRY (Q13)" },
  "egg-mayo-sandwich": { allergens: ["EGG", "GLUTEN"], reason: "filled missing allergens EGG, GLUTEN (Q13)" },
  "masala-omelette": { allergens: ["EGG"], reason: "filled missing allergen EGG (Q13)" },
  "peri-peri-fries": { allergens: [], reason: "removed erroneous NUTS tag (Q13)" },
  shakshuka: { allergens: ["EGG"], reason: "replaced erroneous NUTS tag with EGG (Q13)" },
  "chicken-club": { allergens: ["GLUTEN"], reason: "replaced erroneous NUTS tag with GLUTEN (Q13)" },
  nachos: { allergens: ["DAIRY"], reason: "replaced erroneous EGG tag with DAIRY (Q13)" },
};

export interface ParsedOutletPrice {
  outletCode: OutletCode;
  pricePaise: number;
  isAvailable: boolean;
  wasCorrected: boolean;
  rawText: string;
  note: string | null;
}

export interface ParsedSize {
  size: SizeName;
  sourceRow: number;
  itemCode: string | null;
  rawName: string;
  prices: ParsedOutletPrice[];
}

export interface ParsedMenuItem {
  canonicalKey: string;
  itemCode: string | null;
  name: string;
  category: string;
  stationType: StationType;
  allergens: AllergenCode[];
  isHappyHour: boolean;
  seasonalFrom: Date | null;
  seasonalTo: Date | null;
  isActive: boolean;
  sizes: ParsedSize[];
  modifierGroups: GroupName[];
}

export interface ParsedRowLog {
  sheet: "ITEMS" | "MODIFIERS";
  sourceRow: number;
  outcome: RowOutcome;
  reason: string;
  rawReference: string;
  beforeValue: string | null;
  afterValue: string | null;
  details: string;
}

export interface SheetOutcomeSummary {
  total: number;
  loaded: number;
  corrected: number;
  left_out: number;
}

export interface ParsedMenuWorkbook {
  items: ParsedMenuItem[];
  modifierGroups: ModifierGroupSpec[];
  modifierOptions: CanonicalModifierOptionSpec[];
  rowLogs: ParsedRowLog[];
  summary: {
    totalItemRows: number;
    totalModifierRows: number;
    totalRows: number;
    uniqueBaseItems: number;
    loadedCount: number;
    correctedCount: number;
    leftOutCount: number;
    bySheet: {
      ITEMS: SheetOutcomeSummary;
      MODIFIERS: SheetOutcomeSummary;
    };
  };
}

export function slugifyCanonicalKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("");
    }
    if ("text" in value && value.text !== undefined) return String(value.text);
    if ("result" in value) return String(value.result ?? "");
  }
  return String(value);
}

interface SheetRow {
  sourceRow: number;
  values: Record<string, string>;
}

function readWorksheetRows(sheet: ExcelJS.Worksheet): SheetRow[] {
  const headers: string[] = [];
  sheet.getRow(1).eachCell((cell, col) => {
    headers[col] = cellText(cell.value).trim();
  });

  const rows: SheetRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values: Record<string, string> = {};
    row.eachCell((cell, col) => {
      const header = headers[col];
      if (header) {
        values[header] = cellText(cell.value).trim();
      }
    });
    if (Object.values(values).some((val) => val !== "")) {
      rows.push({ sourceRow: rowNumber, values });
    }
  });
  return rows;
}

const LARGE_SUFFIX_REGEX = /\s+(?:Large|\(L\)|-\s*L|LRG)$/i;
const REGULAR_SUFFIX_REGEX = /\s+(?:Regular|\(R\)|-\s*R|REG)$/i;

export function parseSizeAndBaseName(rawName: string): {
  baseName: string;
  size: SizeName;
  suffixStripped: string | null;
} {
  const trimmed = rawName.trim();
  const largeMatch = trimmed.match(LARGE_SUFFIX_REGEX);
  if (largeMatch) {
    return {
      baseName: trimmed.replace(LARGE_SUFFIX_REGEX, "").trim(),
      size: "LARGE",
      suffixStripped: largeMatch[0].trim(),
    };
  }
  const regularMatch = trimmed.match(REGULAR_SUFFIX_REGEX);
  if (regularMatch) {
    return {
      baseName: trimmed.replace(REGULAR_SUFFIX_REGEX, "").trim(),
      size: "REGULAR",
      suffixStripped: regularMatch[0].trim(),
    };
  }
  return { baseName: trimmed, size: "REGULAR", suffixStripped: null };
}

export function normalizeStationType(raw: string): {
  stationType: StationType | null;
  wasCorrected: boolean;
  reason: string | null;
} {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "bar" || cleaned === "barista") {
    const exactUpper = raw.trim() === "BAR";
    return {
      stationType: "BAR",
      wasCorrected: !exactUpper,
      reason: exactUpper ? null : `normalised PREP_AT "${raw.trim()}" -> BAR`,
    };
  }
  if (cleaned === "kitchen" || cleaned === "kitchn") {
    const exactUpper = raw.trim() === "KITCHEN";
    return {
      stationType: "KITCHEN",
      wasCorrected: !exactUpper,
      reason: exactUpper ? null : `normalised PREP_AT "${raw.trim()}" -> KITCHEN`,
    };
  }
  if (cleaned === "bakery display" || cleaned === "bakery_display") {
    const exactUpper = raw.trim() === "BAKERY_DISPLAY";
    return {
      stationType: "BAKERY_DISPLAY",
      wasCorrected: !exactUpper,
      reason: exactUpper ? null : `normalised PREP_AT "${raw.trim()}" -> BAKERY_DISPLAY`,
    };
  }
  return { stationType: null, wasCorrected: false, reason: `unknown PREP_AT "${raw.trim()}"` };
}

export function parseAllergenList(raw: string): AllergenCode[] {
  const text = raw.trim().toLowerCase();
  if (!text) return [];
  const found = new Set<AllergenCode>();
  if (/\b(milk|dairy)\b/.test(text)) found.add("DAIRY");
  if (/\bnuts?\b/.test(text)) found.add("NUTS");
  if (/\bgluten\b/.test(text)) found.add("GLUTEN");
  if (/\beggs?\b/.test(text)) found.add("EGG");
  return [...found];
}

export function parseHappyHourCell(raw: string): {
  isHappyHour: boolean;
  wasCorrected: boolean;
  reason: string | null;
} {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "50%") {
    return {
      isHappyHour: true,
      wasCorrected: true,
      reason: "normalised Happy Hour 50% -> 20% (D8)",
    };
  }
  if (cleaned === "y" || cleaned === "yes" || cleaned === "hh" || cleaned === "20%") {
    return {
      isHappyHour: true,
      wasCorrected: cleaned !== "y",
      reason: cleaned === "y" ? null : `normalised Happy Hour "${raw.trim()}" -> 20%`,
    };
  }
  return { isHappyHour: false, wasCorrected: false, reason: null };
}

export function parseOutletPriceCell(
  outletCode: OutletCode,
  raw: string,
): ParsedOutletPrice {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      outletCode,
      pricePaise: 0,
      isAvailable: false,
      wasCorrected: false,
      rawText: "",
      note: `${outletCode}: blank -> unavailable (D4)`,
    };
  }

  const hasPlusGst = /\+gst/i.test(trimmed);
  const hasRs = /\brs\.?/i.test(trimmed) || trimmed.includes("₹");
  const numericStr = trimmed
    .replace(/rs\.?/gi, "")
    .replace(/\+gst/gi, "")
    .replace(/[₹,\s]/g, "");
  const rupees = Number(numericStr);

  if (!Number.isFinite(rupees) || rupees <= 0) {
    return {
      outletCode,
      pricePaise: 0,
      isAvailable: false,
      wasCorrected: false,
      rawText: trimmed,
      note: `${outletCode}: unreadable "${trimmed}" -> unavailable`,
    };
  }

  if (hasPlusGst) {
    const cleanRupees = Math.round(rupees);
    return {
      outletCode,
      pricePaise: cleanRupees * 100,
      isAvailable: true,
      wasCorrected: true,
      rawText: trimmed,
      note: `${outletCode}: ${trimmed} -> Rs ${cleanRupees} (stripped +GST, D3)`,
    };
  }

  // Non-round plain prices (e.g. 231, 315, 294, 168, 304, 242) include 5% GST (D14)
  if (Math.round(rupees) % 10 !== 0) {
    const exclGstRupees = Math.round(rupees / 1.05);
    return {
      outletCode,
      pricePaise: exclGstRupees * 100,
      isAvailable: true,
      wasCorrected: true,
      rawText: trimmed,
      note: `${outletCode}: ${trimmed} -> Rs ${exclGstRupees} (removed 5% GST via /1.05, D14)`,
    };
  }

  const cleanRupees = Math.round(rupees);
  return {
    outletCode,
    pricePaise: cleanRupees * 100,
    isAvailable: true,
    wasCorrected: hasRs,
    rawText: trimmed,
    note: hasRs ? `${outletCode}: ${trimmed} -> Rs ${cleanRupees} (stripped Rs)` : null,
  };
}

function flagSiblingFivePercentAudit(prices: ParsedOutletPrice[]): string[] {
  const nonKpRound = prices
    .filter((p) => p.outletCode !== "KP" && p.isAvailable)
    .map((p) => p.pricePaise / 100);
  if (nonKpRound.length === 0) return [];
  const baseline = Math.min(...nonKpRound);
  const notes: string[] = [];

  for (const p of prices) {
    if (!p.isAvailable || p.wasCorrected) continue;
    const rupees = p.pricePaise / 100;
    const expected = p.outletCode === "KP" ? baseline + 20 : baseline;
    const ratio = rupees / expected;
    if (ratio >= 1.04 && ratio <= 1.06) {
      notes.push(
        `${p.outletCode}: Rs ${rupees} is ~5% above sister baseline Rs ${expected} (flagged for Neha review, D39)`,
      );
    }
  }
  return notes;
}

export function normalizeModifierGroup(raw: string): GroupName | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (cleaned === "milk" || cleaned === "milk options") return "MILK";
  if (cleaned === "shot" || cleaned === "shot options") return "SHOT";
  if (cleaned === "syrup" || cleaned === "syrup options") return "SYRUP";
  if (cleaned === "sweetness" || cleaned === "sweetness options") return "SWEETNESS";
  if (cleaned === "temperature" || cleaned === "temperature options") return "TEMPERATURE";
  if (cleaned === "add-on" || cleaned === "add on" || cleaned === "add_on") return "ADD_ON";
  return null;
}

export async function parseMenuWorkbookBuffer(data: Buffer): Promise<ParsedMenuWorkbook> {
  if (data.length > MAX_WORKBOOK_BYTES) {
    throw new Error("File too large (limit 10 MB)");
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data as unknown as ArrayBuffer);

  const itemsSheet = workbook.getWorksheet("ITEMS");
  const modifiersSheet = workbook.getWorksheet("MODIFIERS");
  if (!itemsSheet || !modifiersSheet) {
    throw new Error("Workbook must contain sheets ITEMS and MODIFIERS (Section 9)");
  }

  const rawItems = readWorksheetRows(itemsSheet);
  const rawModifiers = readWorksheetRows(modifiersSheet);

  const itemsByKey = new Map<string, ParsedMenuItem>();
  // Strict (ITEM_CODE, ITEM_NAME) lookup so duplicate codes like KC211/KC324/KC328 stay separated
  const itemKeyByCodeAndName = new Map<string, string>();
  const rowLogs: ParsedRowLog[] = [];
  const rawAllergensByBaseKey = new Map<string, Set<AllergenCode>>();
  const sizeRowRefsByBaseKey = new Map<string, Array<{ sourceRow: number; rawHappyHr: boolean }>>();

  for (const row of rawItems) {
    const code = (row.values.CODE ?? "").trim() || null;
    const rawName = (row.values.NAME ?? row.values.ITEM_NAME ?? "").trim();
    const category = (row.values.CATEGORY ?? "").trim() || "General";
    const prepAt = (row.values.PREP_AT ?? "").trim();
    const happyHrRaw = (row.values.HAPPY_HR ?? "").trim();
    const activeRaw = (row.values.ACTIVE ?? "Y").trim().toUpperCase();
    const allergensRaw = (row.values.ALLERGENS ?? "").trim();

    if (!rawName) {
      const rawReference = `${code ?? "-"} | (missing name)`;
      rowLogs.push({
        sheet: "ITEMS",
        sourceRow: row.sourceRow,
        outcome: "LEFT_OUT",
        reason: "missing item NAME",
        rawReference,
        beforeValue: JSON.stringify(row.values),
        afterValue: null,
        details: `Skipped row without item name || ref:${rawReference}`,
      });
      continue;
    }

    const station = normalizeStationType(prepAt);
    if (!station.stationType) {
      const rawReference = `${code ?? "-"} | ${rawName}`;
      rowLogs.push({
        sheet: "ITEMS",
        sourceRow: row.sourceRow,
        outcome: "LEFT_OUT",
        reason: station.reason ?? `unknown PREP_AT "${prepAt}"`,
        rawReference,
        beforeValue: prepAt,
        afterValue: null,
        details: `Unrecognised PREP_AT "${prepAt}" for ${rawName} || ref:${rawReference}`,
      });
      continue;
    }

    const { baseName, size, suffixStripped } = parseSizeAndBaseName(rawName);
    const canonicalKey = slugifyCanonicalKey(baseName);
    const prices = OUTLET_PRICE_COLUMNS.map(({ column, code: outletCode }) =>
      parseOutletPriceCell(outletCode, row.values[column] ?? ""),
    );
    const auditFlags = flagSiblingFivePercentAudit(prices);
    const hh = parseHappyHourCell(happyHrRaw);
    const parsedAllergens = parseAllergenList(allergensRaw);

    let isActive = activeRaw !== "N" && activeRaw !== "NO" && activeRaw !== "FALSE";
    let seasonalTo: Date | null = null;
    let seasonalNote: string | null = null;

    if (SEASONAL_ON_KEYS.has(canonicalKey)) {
      if (!isActive) {
        seasonalNote = "seasonal override: ACTIVE N -> active until 15 Jan 2027 (D5)";
      }
      isActive = true;
      seasonalTo = SEASONAL_ACTIVE_END_IST;
    } else if (SEASONAL_OFF_KEYS.has(canonicalKey)) {
      if (isActive) {
        seasonalNote = "seasonal override: ACTIVE Y -> inactive (D5)";
      }
      isActive = false;
    }

    const existing = itemsByKey.get(canonicalKey);
    const existingRawAllergens = rawAllergensByBaseKey.get(canonicalKey) ?? new Set<AllergenCode>();
    for (const a of parsedAllergens) existingRawAllergens.add(a);
    rawAllergensByBaseKey.set(canonicalKey, existingRawAllergens);

    const auditedOverride = AUDITED_ALLERGEN_OVERRIDES[canonicalKey];
    const resolvedAllergens = auditedOverride
      ? auditedOverride.allergens
      : [...existingRawAllergens];

    const sizeListRefs = sizeRowRefsByBaseKey.get(canonicalKey) ?? [];
    sizeListRefs.push({ sourceRow: row.sourceRow, rawHappyHr: hh.isHappyHour });
    sizeRowRefsByBaseKey.set(canonicalKey, sizeListRefs);

    const sizeEntry: ParsedSize = {
      size,
      sourceRow: row.sourceRow,
      itemCode: code,
      rawName,
      prices,
    };

    if (!existing) {
      const modifierGroups: GroupName[] = BAKERY_WARM_KEYS.has(canonicalKey) ? ["ADD_ON"] : [];
      itemsByKey.set(canonicalKey, {
        canonicalKey,
        itemCode: code,
        name: baseName,
        category,
        stationType: station.stationType,
        allergens: resolvedAllergens,
        isHappyHour: hh.isHappyHour,
        seasonalFrom: null,
        seasonalTo,
        isActive,
        sizes: [sizeEntry],
        modifierGroups,
      });
    } else {
      existing.sizes.push(sizeEntry);
      if (size === "REGULAR" && code) {
        existing.itemCode = code;
      }
      existing.isHappyHour = existing.isHappyHour || hh.isHappyHour;
      existing.allergens = auditedOverride
        ? auditedOverride.allergens
        : [...existingRawAllergens];
      if (existing.stationType === "KITCHEN" && station.stationType === "BAKERY_DISPLAY") {
        existing.stationType = station.stationType;
      }
    }

    if (code) {
      itemKeyByCodeAndName.set(`${code.toLowerCase()}::${rawName.toLowerCase()}`, canonicalKey);
    }

    const correctionNotes: string[] = [];
    const beforeParts: string[] = [];
    const afterParts: string[] = [];

    if (suffixStripped) {
      correctionNotes.push(`extracted size ${size} from "${rawName}" (D7)`);
      beforeParts.push(`NAME=${rawName}`);
      afterParts.push(`NAME=${baseName} [${size}]`);
    }
    for (const p of prices) {
      if (p.wasCorrected && p.note) {
        correctionNotes.push(p.note);
        beforeParts.push(`${p.outletCode}=${p.rawText}`);
        afterParts.push(`${p.outletCode}=${p.pricePaise / 100}`);
      }
    }
    if (station.wasCorrected && station.reason) {
      correctionNotes.push(station.reason);
      beforeParts.push(`PREP_AT=${prepAt}`);
      afterParts.push(`PREP_AT=${station.stationType}`);
    }
    if (hh.wasCorrected && hh.reason) {
      correctionNotes.push(hh.reason);
      beforeParts.push(`HAPPY_HR=${happyHrRaw}`);
      afterParts.push("HAPPY_HR=20%");
    }
    if (seasonalNote) {
      correctionNotes.push(seasonalNote);
      beforeParts.push(`ACTIVE=${activeRaw}`);
      afterParts.push(`isActive=${isActive}${seasonalTo ? ", seasonalTo=2027-01-15" : ""}`);
    }
    if (
      auditedOverride &&
      JSON.stringify([...parsedAllergens].sort()) !==
        JSON.stringify([...auditedOverride.allergens].sort())
    ) {
      correctionNotes.push(auditedOverride.reason);
      beforeParts.push(`ALLERGENS=${allergensRaw || "(blank)"}`);
      afterParts.push(`ALLERGENS=${auditedOverride.allergens.join(",") || "(none)"}`);
    }

    const blankNotes = prices.filter((p) => !p.isAvailable && p.note).map((p) => p.note!);
    const allDetails = [...correctionNotes, ...auditFlags, ...blankNotes];
    const hasCorrection = correctionNotes.length > 0 || auditFlags.length > 0;
    const rawReference = `${code ?? "-"} | ${rawName}`;

    rowLogs.push({
      sheet: "ITEMS",
      sourceRow: row.sourceRow,
      outcome: hasCorrection ? "CORRECTED" : "LOADED",
      reason:
        allDetails.length > 0
          ? allDetails.join("; ")
          : "verified item, station, prices, and allergens loaded without changes",
      rawReference,
      beforeValue: beforeParts.length > 0 ? beforeParts.join(" | ") : null,
      afterValue: afterParts.length > 0 ? afterParts.join(" | ") : null,
      details: `${code ?? "-"} | ${baseName} (${size}) -> ${station.stationType} || ref:${rawReference}`,
    });
  }

  // Reconcile Happy Hour mismatch across sizes (D8) in row logs
  for (const [canonicalKey, refs] of sizeRowRefsByBaseKey.entries()) {
    const item = itemsByKey.get(canonicalKey);
    if (!item || !item.isHappyHour || refs.length <= 1) continue;
    for (const ref of refs) {
      if (!ref.rawHappyHr) {
        const log = rowLogs.find((r) => r.sheet === "ITEMS" && r.sourceRow === ref.sourceRow);
        if (log) {
          const note = "aligned Happy Hour = true across Regular and Large sizes (D8)";
          log.outcome = "CORRECTED";
          log.reason = log.reason ? `${log.reason}; ${note}` : note;
          log.beforeValue = log.beforeValue ? `${log.beforeValue} | HAPPY_HR=off` : "HAPPY_HR=off";
          log.afterValue = log.afterValue ? `${log.afterValue} | HAPPY_HR=20%` : "HAPPY_HR=20%";
        }
      }
    }
  }

  // Parse MODIFIERS (420 rows) joining strictly on (ITEM_CODE, ITEM_NAME)
  const usedGroups = new Set<GroupName>();
  const usedOptions = new Map<string, CanonicalModifierOptionSpec>();

  for (const row of rawModifiers) {
    const itemCode = (row.values.ITEM_CODE ?? "").trim();
    const itemName = (row.values.ITEM_NAME ?? "").trim();
    const rawGroup = (row.values.GROUP ?? "").trim();
    const rawOption = (row.values.OPTION ?? "").trim();
    const rawPrice = (row.values.PRICE ?? "").trim();

    const rawReference = `${itemCode || "-"} | ${itemName || "-"} | ${rawGroup} | ${rawOption}`;
    const parentKey = itemKeyByCodeAndName.get(
      `${itemCode.toLowerCase()}::${itemName.toLowerCase()}`,
    );
    if (!parentKey) {
      rowLogs.push({
        sheet: "MODIFIERS",
        sourceRow: row.sourceRow,
        outcome: "LEFT_OUT",
        reason: `orphan modifier row (${itemCode}, ${itemName}) not found in ITEMS`,
        rawReference,
        beforeValue: `${itemCode} | ${itemName} | ${rawGroup} | ${rawOption}`,
        afterValue: null,
        details: `Orphan modifier row || ref:${rawReference}`,
      });
      continue;
    }

    const groupName = normalizeModifierGroup(rawGroup);
    if (!groupName) {
      rowLogs.push({
        sheet: "MODIFIERS",
        sourceRow: row.sourceRow,
        outcome: "LEFT_OUT",
        reason: `unknown modifier group "${rawGroup}"`,
        rawReference,
        beforeValue: rawGroup,
        afterValue: null,
        details: `${itemCode} | ${itemName} || ref:${rawReference}`,
      });
      continue;
    }

    const canonicalSpec = CANONICAL_MODIFIER_OPTIONS[rawOption.toLowerCase()];
    if (!canonicalSpec || canonicalSpec.group !== groupName) {
      rowLogs.push({
        sheet: "MODIFIERS",
        sourceRow: row.sourceRow,
        outcome: "LEFT_OUT",
        reason: `unknown modifier option "${rawOption}" for group ${groupName}`,
        rawReference,
        beforeValue: `${rawGroup} | ${rawOption}`,
        afterValue: null,
        details: `${itemCode} | ${itemName} || ref:${rawReference}`,
      });
      continue;
    }

    const parentItem = itemsByKey.get(parentKey)!;
    if (!parentItem.modifierGroups.includes(groupName)) {
      parentItem.modifierGroups.push(groupName);
    }
    usedGroups.add(groupName);
    usedOptions.set(`${canonicalSpec.group}::${canonicalSpec.canonicalKey}`, canonicalSpec);

    const rawPriceRupees = Number(rawPrice);
    const canonicalRupees = canonicalSpec.pricePaise / 100;
    const priceChanged = Number.isFinite(rawPriceRupees) && rawPriceRupees !== canonicalRupees;
    const groupChanged = rawGroup !== groupName;
    const optionChanged = rawOption !== canonicalSpec.name;

    const reasons: string[] = [];
    if (groupChanged) reasons.push(`group "${rawGroup}" -> ${groupName}`);
    if (optionChanged) reasons.push(`option "${rawOption}" -> "${canonicalSpec.name}"`);
    if (priceChanged) reasons.push(`price Rs ${rawPriceRupees} -> mode Rs ${canonicalRupees} (D9)`);

    const changed = reasons.length > 0;
    rowLogs.push({
      sheet: "MODIFIERS",
      sourceRow: row.sourceRow,
      outcome: changed ? "CORRECTED" : "LOADED",
      reason: changed
        ? reasons.join("; ")
        : "verified group, canonical option, and standard price loaded without changes",
      rawReference,
      beforeValue: changed ? `${rawGroup} | ${rawOption} | Rs ${rawPrice}` : null,
      afterValue: changed
        ? `${groupName} | ${canonicalSpec.name} | Rs ${canonicalRupees}`
        : null,
      details: `${itemCode} | ${itemName} -> ${groupName}:${canonicalSpec.name} || ref:${rawReference}`,
    });
  }

  // Ensure ADD_ON + Rs 0 Warm option is always included when bakery items are present
  const hasBakeryWarm = [...itemsByKey.values()].some((i) => i.modifierGroups.includes("ADD_ON"));
  if (hasBakeryWarm) {
    usedGroups.add("ADD_ON");
    const warmSpec = CANONICAL_MODIFIER_OPTIONS.warm;
    usedOptions.set(`${warmSpec.group}::${warmSpec.canonicalKey}`, warmSpec);
  }

  const items = [...itemsByKey.values()].map((item) => ({
    ...item,
    sizes: [...item.sizes].sort((a, b) => (a.size === b.size ? 0 : a.size === "REGULAR" ? -1 : 1)),
    modifierGroups: [...item.modifierGroups].sort(
      (a, b) => MODIFIER_GROUP_SPECS[a].sortOrder - MODIFIER_GROUP_SPECS[b].sortOrder,
    ),
  }));

  const itemRowLogs = rowLogs.filter((r) => r.sheet === "ITEMS");
  const modRowLogs = rowLogs.filter((r) => r.sheet === "MODIFIERS");

  const loadedCount = rowLogs.filter((r) => r.outcome === "LOADED").length;
  const correctedCount = rowLogs.filter((r) => r.outcome === "CORRECTED").length;
  const leftOutCount = rowLogs.filter((r) => r.outcome === "LEFT_OUT").length;

  return {
    items,
    modifierGroups: [...usedGroups]
      .map((name) => MODIFIER_GROUP_SPECS[name])
      .sort((a, b) => a.sortOrder - b.sortOrder),
    modifierOptions: [...usedOptions.values()],
    rowLogs,
    summary: {
      totalItemRows: rawItems.length,
      totalModifierRows: rawModifiers.length,
      totalRows: rowLogs.length,
      uniqueBaseItems: items.length,
      loadedCount,
      correctedCount,
      leftOutCount,
      bySheet: {
        ITEMS: {
          total: itemRowLogs.length,
          loaded: itemRowLogs.filter((r) => r.outcome === "LOADED").length,
          corrected: itemRowLogs.filter((r) => r.outcome === "CORRECTED").length,
          left_out: itemRowLogs.filter((r) => r.outcome === "LEFT_OUT").length,
        },
        MODIFIERS: {
          total: modRowLogs.length,
          loaded: modRowLogs.filter((r) => r.outcome === "LOADED").length,
          corrected: modRowLogs.filter((r) => r.outcome === "CORRECTED").length,
          left_out: modRowLogs.filter((r) => r.outcome === "LEFT_OUT").length,
        },
      },
    },
  };
}
