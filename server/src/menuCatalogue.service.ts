import { prisma } from "./db.js";

const IST_OFFSET_MS = 330 * 60 * 1000;

export interface IstClockParts {
  dayOfWeek: number; // 1 = Monday ... 7 = Sunday
  minutesOfDay: number;
  isoIst: string;
}

export function getIstClockParts(now: Date = new Date()): IstClockParts {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const jsDay = ist.getUTCDay();
  const dayOfWeek = jsDay === 0 ? 7 : jsDay;
  const minutesOfDay = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const pad = (n: number) => String(n).padStart(2, "0");
  const isoIst = `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())}+05:30`;
  return { dayOfWeek, minutesOfDay, isoIst };
}

export function isTimedRuleActiveAtIst(
  rule: {
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
    daysOfWeek: number[];
    isActive: boolean;
  },
  ist: IstClockParts,
): boolean {
  if (!rule.isActive) return false;
  if (!rule.daysOfWeek.includes(ist.dayOfWeek)) return false;
  const startMinutes = rule.startHour * 60 + rule.startMinute;
  const endMinutes = rule.endHour * 60 + rule.endMinute;
  if (rule.endMinute === 0) {
    // D33: endHour 19, endMinute 0 means up to 18:59 IST inclusive
    return ist.minutesOfDay >= startMinutes && ist.minutesOfDay < endMinutes;
  }
  return ist.minutesOfDay >= startMinutes && ist.minutesOfDay <= endMinutes;
}

function isInSeason(
  item: { seasonalFrom: Date | null; seasonalTo: Date | null },
  now: Date,
): boolean {
  if (item.seasonalFrom && now < item.seasonalFrom) return false;
  if (item.seasonalTo && now > item.seasonalTo) return false;
  return true;
}

export async function listCompanyOutlets(companyId: string) {
  const outlets = await prisma.outlet.findMany({
    where: { companyId, isActive: true },
    orderBy: { code: "asc" },
    include: {
      timedPriceRules: {
        where: { isActive: true },
        orderBy: { name: "asc" },
      },
    },
  });

  return outlets.map((o) => ({
    id: o.id,
    code: o.code,
    name: o.name,
    address: o.address,
    tableQrEnabled: o.tableQrEnabled,
    timedPriceRules: o.timedPriceRules.map((r) => ({
      id: r.id,
      name: r.name,
      discountPct: r.discountPct,
      startHour: r.startHour,
      startMinute: r.startMinute,
      endHour: r.endHour,
      endMinute: r.endMinute,
      daysOfWeek: r.daysOfWeek,
    })),
  }));
}

export async function getOutletMenu(
  companyId: string,
  outletId: string,
  now: Date = new Date(),
) {
  const outlet = await prisma.outlet.findFirst({
    where: { id: outletId, companyId, isActive: true },
    include: {
      timedPriceRules: {
        where: { isActive: true },
      },
    },
  });

  if (!outlet) return null;

  const ist = getIstClockParts(now);
  const activeHappyHourRule =
    outlet.timedPriceRules.find((rule) => isTimedRuleActiveAtIst(rule, ist)) ?? null;

  const rawItems = await prisma.menuItem.findMany({
    where: { companyId, isActive: true },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: {
      sizes: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        include: {
          prices: {
            where: {
              companyId,
              outletId: outlet.id,
              isActive: true,
              isAvailable: true,
              isSoldOut: false,
            },
          },
        },
      },
      modifierGroups: {
        where: { isActive: true, modifierGroup: { isActive: true } },
        orderBy: { sortOrder: "asc" },
        include: {
          modifierGroup: {
            include: {
              options: {
                where: { isActive: true },
                orderBy: [{ pricePaise: "asc" }, { name: "asc" }],
                include: {
                  outletAvailabilities: {
                    where: { companyId, outletId: outlet.id, isActive: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const items = rawItems
    .filter((item) => isInSeason(item, now))
    .map((item) => {
      const availableSizes = item.sizes
        .map((size) => {
          const outletPrice = size.prices[0];
          if (!outletPrice) return null;
          if (outletPrice.stockLimit !== null && outletPrice.stockLimit <= 0) return null;

          const happyHourApplies = item.isHappyHour && activeHappyHourRule !== null;
          const discountPct = happyHourApplies ? activeHappyHourRule.discountPct : 0;
          const discountPaise = happyHourApplies
            ? Math.round((outletPrice.pricePaise * discountPct) / 100)
            : 0;

          return {
            sizeId: size.id,
            name: size.name,
            itemCode: size.itemCode ?? item.itemCode,
            pricePaise: outletPrice.pricePaise,
            effectivePricePaise: outletPrice.pricePaise - discountPaise,
            happyHourDiscountPct: discountPct,
            stockLimit: outletPrice.stockLimit,
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null);

      if (availableSizes.length === 0) return null;

      const modifierGroups = item.modifierGroups
        .map((link) => {
          const options = link.modifierGroup.options
            .filter((opt) => {
              const avail = opt.outletAvailabilities[0];
              if (!avail) return true;
              if (!avail.isAvailable || avail.isSoldOut) return false;
              if (avail.unavailableDaysOfWeek.includes(ist.dayOfWeek)) return false;
              return true;
            })
            .map((opt) => ({
              id: opt.id,
              canonicalKey: opt.canonicalKey,
              name: opt.name,
              pricePaise: opt.pricePaise,
              removesAllergens: opt.removesAllergens,
              addsAllergens: opt.addsAllergens,
            }));

          return {
            id: link.modifierGroup.id,
            name: link.modifierGroup.name,
            selectionType: link.modifierGroup.selectionType,
            minPicks: link.modifierGroup.minPicks,
            maxPicks: link.modifierGroup.maxPicks,
            sortOrder: link.sortOrder,
            options,
          };
        })
        .filter((g) => g.options.length > 0);

      const happyHourActiveNow = item.isHappyHour && activeHappyHourRule !== null;
      const outletRule = outlet.timedPriceRules[0] ?? null;

      return {
        id: item.id,
        canonicalKey: item.canonicalKey,
        itemCode: item.itemCode,
        name: item.name,
        category: item.category,
        stationType: item.stationType,
        allergens: item.allergens,
        isHappyHour: item.isHappyHour,
        happyHourActiveNow,
        seasonalFrom: item.seasonalFrom,
        seasonalTo: item.seasonalTo,
        timeSlot: {
          isHappyHour: item.isHappyHour,
          happyHourActiveNow,
          happyHourRule:
            item.isHappyHour && outletRule
              ? {
                  name: outletRule.name,
                  discountPct: outletRule.discountPct,
                  daysOfWeek: outletRule.daysOfWeek,
                  windowIst: `${String(outletRule.startHour).padStart(2, "0")}:${String(outletRule.startMinute).padStart(2, "0")}–18:59 IST`,
                }
              : null,
          seasonalTo: item.seasonalTo,
        },
        sizes: availableSizes,
        modifierGroups,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    outletId: outlet.id,
    outletCode: outlet.code,
    outletName: outlet.name,
    evaluatedAtIst: ist.isoIst,
    dayOfWeekIst: ist.dayOfWeek,
    happyHourWindowActive: activeHappyHourRule !== null,
    items,
  };
}

export async function listCompanyMenuItems(
  companyId: string,
  options: { includeInactive?: boolean } = {},
) {
  const items = await prisma.menuItem.findMany({
    where: {
      companyId,
      ...(options.includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: {
      sizes: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        include: {
          prices: {
            where: { isActive: true },
            include: {
              outlet: { select: { id: true, code: true, name: true } },
            },
          },
        },
      },
      modifierGroups: {
        where: { isActive: true, modifierGroup: { isActive: true } },
        orderBy: { sortOrder: "asc" },
        include: {
          modifierGroup: {
            select: { id: true, name: true, selectionType: true },
          },
        },
      },
    },
  });

  return items.map((item) => ({
    id: item.id,
    canonicalKey: item.canonicalKey,
    itemCode: item.itemCode,
    name: item.name,
    category: item.category,
    stationType: item.stationType,
    allergens: item.allergens,
    isHappyHour: item.isHappyHour,
    seasonalFrom: item.seasonalFrom,
    seasonalTo: item.seasonalTo,
    isActive: item.isActive,
    sizes: item.sizes.map((s) => ({
      id: s.id,
      name: s.name,
      itemCode: s.itemCode ?? item.itemCode,
      prices: s.prices.map((p) => ({
        outletId: p.outlet.id,
        outletCode: p.outlet.code,
        outletName: p.outlet.name,
        pricePaise: p.pricePaise,
        isAvailable: p.isAvailable,
        isSoldOut: p.isSoldOut,
        stockLimit: p.stockLimit,
      })),
    })),
    modifierGroupCount: item.modifierGroups.length,
    modifierGroups: item.modifierGroups.map((mg) => mg.modifierGroup.name),
  }));
}

export async function getMenuItemDetail(companyId: string, itemId: string) {
  const item = await prisma.menuItem.findFirst({
    where: { id: itemId, companyId },
    include: {
      sizes: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        include: {
          prices: {
            where: { isActive: true },
            include: {
              outlet: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  timedPriceRules: { where: { isActive: true } },
                },
              },
            },
          },
        },
      },
      modifierGroups: {
        where: { isActive: true, modifierGroup: { isActive: true } },
        orderBy: { sortOrder: "asc" },
        include: {
          modifierGroup: {
            include: {
              options: {
                where: { isActive: true },
                orderBy: [{ pricePaise: "asc" }, { name: "asc" }],
                include: {
                  outletAvailabilities: {
                    where: { companyId, isActive: true },
                    include: {
                      outlet: { select: { id: true, code: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!item) return null;

  const outlets = await prisma.outlet.findMany({
    where: { companyId, isActive: true },
    orderBy: { code: "asc" },
    include: { timedPriceRules: { where: { isActive: true } } },
  });

  const latestJob = await prisma.menuImportJob.findFirst({
    where: { companyId, status: "DONE" },
    orderBy: { finishedAt: "desc" },
    select: { id: true, fileName: true, finishedAt: true },
  });

  const rawAuditRows = latestJob
    ? await prisma.menuImportRow.findMany({
        where: {
          companyId,
          jobId: latestJob.id,
          details: { contains: item.name, mode: "insensitive" },
        },
        orderBy: [{ sheet: "asc" }, { sourceRow: "asc" }],
      })
    : [];

  const lowerName = item.name.toLowerCase();
  const auditRows = rawAuditRows.filter((r) => {
    const details = (r.details ?? "").toLowerCase();
    // Match exact segment after "code | " so e.g. "Americano" never collides with "Iced Americano"
    const sepIdx = details.indexOf(" | ");
    if (sepIdx === -1) return false;
    const afterCode = details.slice(sepIdx + 3);
    if (r.sheet === "ITEMS") {
      return afterCode.startsWith(`${lowerName} (`);
    }
    return afterCode.startsWith(`${lowerName} `) || afterCode.startsWith(`${lowerName} ->`);
  });

  return {
    id: item.id,
    canonicalKey: item.canonicalKey,
    itemCode: item.itemCode,
    name: item.name,
    category: item.category,
    stationType: item.stationType,
    allergens: item.allergens,
    isHappyHour: item.isHappyHour,
    seasonalFrom: item.seasonalFrom,
    seasonalTo: item.seasonalTo,
    isActive: item.isActive,
    sizes: item.sizes.map((size) => {
      const priceByOutletCode = new Map(
        size.prices.map((p) => [p.outlet.code, p]),
      );
      return {
        id: size.id,
        name: size.name,
        itemCode: size.itemCode ?? item.itemCode,
        prices: outlets.map((outlet) => {
          const p = priceByOutletCode.get(outlet.code);
          const rule = outlet.timedPriceRules[0] ?? null;
          return {
            outletId: outlet.id,
            outletCode: outlet.code,
            outletName: outlet.name,
            pricePaise: p ? p.pricePaise : 0,
            isAvailable: p ? p.isAvailable : false,
            isSoldOut: p ? p.isSoldOut : false,
            stockLimit: p ? p.stockLimit : null,
            happyHourEligibleHere: item.isHappyHour && rule !== null,
            happyHourDiscountPct: item.isHappyHour && rule ? rule.discountPct : 0,
          };
        }),
      };
    }),
    timeSlots: {
      isHappyHour: item.isHappyHour,
      seasonalFrom: item.seasonalFrom,
      seasonalTo: item.seasonalTo,
      outletRules: outlets.map((o) => {
        const rule = o.timedPriceRules[0] ?? null;
        return {
          outletId: o.id,
          outletCode: o.code,
          outletName: o.name,
          happyHourRule:
            item.isHappyHour && rule
              ? {
                  name: rule.name,
                  discountPct: rule.discountPct,
                  daysOfWeek: rule.daysOfWeek,
                  windowIst: `${String(rule.startHour).padStart(2, "0")}:${String(rule.startMinute).padStart(2, "0")}–18:59 IST`,
                }
              : null,
        };
      }),
    },
    modifierGroups: item.modifierGroups.map((link) => ({
      id: link.modifierGroup.id,
      name: link.modifierGroup.name,
      selectionType: link.modifierGroup.selectionType,
      minPicks: link.modifierGroup.minPicks,
      maxPicks: link.modifierGroup.maxPicks,
      sortOrder: link.sortOrder,
      options: link.modifierGroup.options.map((opt) => ({
        id: opt.id,
        canonicalKey: opt.canonicalKey,
        name: opt.name,
        pricePaise: opt.pricePaise,
        removesAllergens: opt.removesAllergens,
        addsAllergens: opt.addsAllergens,
        outletRestrictions: opt.outletAvailabilities
          .filter((a) => !a.isAvailable || a.isSoldOut || a.unavailableDaysOfWeek.length > 0)
          .map((a) => ({
            outletId: a.outlet.id,
            outletCode: a.outlet.code,
            outletName: a.outlet.name,
            isAvailable: a.isAvailable,
            isSoldOut: a.isSoldOut,
            unavailableDaysOfWeek: a.unavailableDaysOfWeek,
          })),
      })),
    })),
    importAudit: {
      latestJob,
      rows: auditRows.map((r) => ({
        id: r.id,
        sheet: r.sheet,
        sourceRow: r.sourceRow,
        outcome: r.outcome,
        reason: r.reason,
        beforeValue: r.beforeValue,
        afterValue: r.afterValue,
        details: r.details,
      })),
    },
  };
}
