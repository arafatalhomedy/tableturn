export type StationType = "BAR" | "KITCHEN" | "BAKERY_DISPLAY";
export type GroupName = "MILK" | "SHOT" | "SYRUP" | "SWEETNESS" | "TEMPERATURE" | "ADD_ON";

export interface AuthSession {
  token: string;
  user: {
    id: string;
    name: string;
    role: string;
  };
  outlet: {
    id: string;
    code: string;
    name: string;
  } | null;
}

export interface OutletSummary {
  id: string;
  code: string;
  name: string;
  address: string | null;
  tableQrEnabled: boolean;
  timedPriceRules: Array<{
    id: string;
    name: string;
    discountPct: number;
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
    daysOfWeek: number[];
  }>;
}

export interface OutletMenuItem {
  id: string;
  canonicalKey: string;
  itemCode: string | null;
  name: string;
  category: string;
  stationType: StationType;
  allergens: string[];
  isHappyHour: boolean;
  happyHourActiveNow: boolean;
  seasonalFrom: string | null;
  seasonalTo: string | null;
  timeSlot: {
    isHappyHour: boolean;
    happyHourActiveNow: boolean;
    happyHourRule: {
      name: string;
      discountPct: number;
      daysOfWeek: number[];
      windowIst: string;
    } | null;
    seasonalTo: string | null;
  };
  sizes: Array<{
    sizeId: string;
    name: "REGULAR" | "LARGE";
    itemCode: string | null;
    pricePaise: number;
    effectivePricePaise: number;
    happyHourDiscountPct: number;
    stockLimit: number | null;
  }>;
  modifierGroups: Array<{
    id: string;
    name: GroupName;
    selectionType: string;
    minPicks: number;
    maxPicks: number | null;
    sortOrder: number;
    options: Array<{
      id: string;
      canonicalKey: string | null;
      name: string;
      pricePaise: number;
      removesAllergens: string[];
      addsAllergens: string[];
    }>;
  }>;
}

export interface OutletMenuResponse {
  outletId: string;
  outletCode: string;
  outletName: string;
  evaluatedAtIst: string;
  dayOfWeekIst: number;
  happyHourWindowActive: boolean;
  items: OutletMenuItem[];
}

export interface MenuItemDetail {
  id: string;
  canonicalKey: string;
  itemCode: string | null;
  name: string;
  category: string;
  stationType: StationType;
  allergens: string[];
  isHappyHour: boolean;
  seasonalFrom: string | null;
  seasonalTo: string | null;
  isActive: boolean;
  sizes: Array<{
    id: string;
    name: "REGULAR" | "LARGE";
    itemCode: string | null;
    prices: Array<{
      outletId: string;
      outletCode: string;
      outletName: string;
      pricePaise: number;
      isAvailable: boolean;
      isSoldOut: boolean;
      stockLimit: number | null;
      happyHourEligibleHere: boolean;
      happyHourDiscountPct: number;
    }>;
  }>;
  timeSlots: {
    isHappyHour: boolean;
    seasonalFrom: string | null;
    seasonalTo: string | null;
    outletRules: Array<{
      outletId: string;
      outletCode: string;
      outletName: string;
      happyHourRule: {
        name: string;
        discountPct: number;
        daysOfWeek: number[];
        windowIst: string;
      } | null;
    }>;
  };
  modifierGroups: Array<{
    id: string;
    name: GroupName;
    selectionType: string;
    minPicks: number;
    maxPicks: number | null;
    sortOrder: number;
    options: Array<{
      id: string;
      canonicalKey: string | null;
      name: string;
      pricePaise: number;
      removesAllergens: string[];
      addsAllergens: string[];
      outletRestrictions: Array<{
        outletId: string;
        outletCode: string;
        outletName: string;
        isAvailable: boolean;
        isSoldOut: boolean;
        unavailableDaysOfWeek: number[];
      }>;
    }>;
  }>;
  importAudit: {
    latestJob: {
      id: string;
      fileName: string;
      finishedAt: string | null;
    } | null;
    rows: Array<{
      id: string;
      sheet: "ITEMS" | "MODIFIERS";
      sourceRow: number;
      outcome: "LOADED" | "CORRECTED" | "LEFT_OUT";
      reason: string | null;
      beforeValue: string | null;
      afterValue: string | null;
      details: string | null;
    }>;
  };
}

export interface SheetOutcomeCounts {
  total: number;
  loaded: number;
  corrected: number;
  left_out: number;
}

export interface ImportReportResponse {
  id: string;
  jobId: string;
  fileName: string;
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED";
  displayStatus: string;
  createdAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  finishedAt: string | null;
  errorMessage: string | null;
  counts: {
    totalRows: number;
    itemsTotal: number;
    modifiersTotal: number;
    loaded: number;
    corrected: number;
    left_out: number;
    bySheet: {
      ITEMS: SheetOutcomeCounts;
      MODIFIERS: SheetOutcomeCounts;
    };
    loadedCount: number;
    correctedCount: number;
    leftOutCount: number;
    itemsSheetRows: number;
    modifiersSheetRows: number;
  };
  rows: Array<{
    id: string;
    sheet: "ITEMS" | "MODIFIERS";
    sheetName: "ITEMS" | "MODIFIERS";
    rowNumber: number;
    status: "loaded" | "corrected" | "left_out";
    action: "LOADED" | "CORRECTED" | "LEFT_OUT";
    reason: string;
    rawReference: string;
    beforeValue: string | null;
    afterValue: string | null;
    details: string | null;
  }>;
}

export function formatRupees(paise: number): string {
  const rupees = paise / 100;
  return Number.isInteger(rupees) ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}

async function apiJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return body as T;
}

export async function loginStaff(email: string, password: string): Promise<AuthSession> {
  const res = await fetch("/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.error ?? "Login failed");
  }
  return body as AuthSession;
}

export async function fetchOutlets(token: string): Promise<OutletSummary[]> {
  const data = await apiJson<{ outlets: OutletSummary[] }>("/api/v1/outlets", token);
  return data.outlets;
}

export async function fetchOutletMenu(
  token: string,
  outletId: string,
  atIso?: string,
): Promise<OutletMenuResponse> {
  const query = atIso ? `?at=${encodeURIComponent(atIso)}` : "";
  return apiJson<OutletMenuResponse>(`/api/v1/outlets/${outletId}/menu${query}`, token);
}

export async function fetchMenuItemDetail(
  token: string,
  itemId: string,
): Promise<MenuItemDetail> {
  const data = await apiJson<{ item: MenuItemDetail }>(`/api/v1/menu/items/${itemId}`, token);
  return data.item;
}

export async function uploadMenuWorkbook(
  token: string,
  file: File,
): Promise<{ jobId: string; status: string; displayStatus?: string; fileName: string }> {
  const form = new FormData();
  form.append("file", file);
  return apiJson<{ jobId: string; status: string; displayStatus?: string; fileName: string }>(
    "/api/v1/imports/menu",
    token,
    {
      method: "POST",
      body: form,
    },
  );
}

export async function fetchImportReport(
  token: string,
  jobId: string,
): Promise<ImportReportResponse> {
  return apiJson<ImportReportResponse>(`/api/v1/imports/menu/${jobId}`, token);
}
