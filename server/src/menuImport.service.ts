import type { ImportJobStatus, MenuImportRow } from "@prisma/client";
import { prisma } from "./db.js";
import {
  MODIFIER_GROUP_SPECS,
  parseMenuWorkbookBuffer,
  type ParsedMenuWorkbook,
} from "./menuImport.parser.js";

export interface RunMenuImportInput {
  companyId: string;
  uploadedByUserId: string;
  fileName: string;
  buffer: Buffer;
  existingJobId?: string;
  logPerRow?: boolean;
}

export interface RunMenuImportResult {
  jobId: string;
  parsed: ParsedMenuWorkbook;
}

const HAPPY_HOUR_OUTLET_CODES = new Set(["BAN", "KOT", "VMN", "AUN"]);
const REF_DELIMITER = " || ref:";

function mapDisplayStatus(status: ImportJobStatus): string {
  if (status === "RUNNING") return "PROCESSING";
  if (status === "DONE") return "COMPLETED";
  return status;
}

function splitDetailsAndRef(row: Pick<MenuImportRow, "details" | "beforeValue" | "sheet" | "sourceRow">) {
  const rawDetails = row.details ?? "";
  const markerIdx = rawDetails.indexOf(REF_DELIMITER);
  if (markerIdx !== -1) {
    return {
      details: rawDetails.slice(0, markerIdx),
      rawReference: rawDetails.slice(markerIdx + REF_DELIMITER.length),
    };
  }
  return {
    details: rawDetails || null,
    rawReference: row.beforeValue ?? (rawDetails || `${row.sheet}#${row.sourceRow}`),
  };
}

/**
 * Persists a parsed workbook idempotently into PostgreSQL for one tenant company.
 * Safe to invoke both from the BullMQ worker (with retries) and from CLI/seed scripts.
 */
export async function runMenuImport(input: RunMenuImportInput): Promise<RunMenuImportResult> {
  const job = input.existingJobId
    ? await prisma.menuImportJob.update({
        where: { id: input.existingJobId },
        data: {
          status: "RUNNING",
          startedAt: new Date(),
          errorMessage: null,
        },
      })
    : await prisma.menuImportJob.create({
        data: {
          companyId: input.companyId,
          fileName: input.fileName,
          uploadedByUserId: input.uploadedByUserId,
          status: "RUNNING",
          startedAt: new Date(),
        },
      });

  try {
    const parsed = await parseMenuWorkbookBuffer(input.buffer);

    const outlets = await prisma.outlet.findMany({
      where: { companyId: input.companyId, isActive: true },
      select: { id: true, code: true },
    });
    const outletsByCode = new Map(outlets.map((o) => [o.code.toUpperCase(), o.id]));

    const existingItems = await prisma.menuItem.findMany({
      where: { companyId: input.companyId },
      select: { canonicalKey: true, isActive: true, deactivatedAt: true },
    });
    const existingItemMap = new Map(existingItems.map((i) => [i.canonicalKey, i]));

    await prisma.$transaction(
      async (tx) => {
        const groupIdByName = new Map<string, string>();
        for (const groupSpec of parsed.modifierGroups) {
          const dbGroup = await tx.modifierGroup.upsert({
            where: {
              companyId_name: {
                companyId: input.companyId,
                name: groupSpec.name,
              },
            },
            create: {
              companyId: input.companyId,
              name: groupSpec.name,
              selectionType: groupSpec.selectionType,
              minPicks: groupSpec.minPicks,
              maxPicks: groupSpec.maxPicks,
              isActive: true,
              deactivatedAt: null,
            },
            update: {
              selectionType: groupSpec.selectionType,
              minPicks: groupSpec.minPicks,
              maxPicks: groupSpec.maxPicks,
              isActive: true,
              deactivatedAt: null,
            },
          });
          groupIdByName.set(groupSpec.name, dbGroup.id);
        }

        const optionIdByCanonicalKey = new Map<string, string>();
        for (const optSpec of parsed.modifierOptions) {
          const groupId = groupIdByName.get(optSpec.group);
          if (!groupId) continue;
          const dbOption = await tx.modifierOption.upsert({
            where: {
              groupId_name: {
                groupId,
                name: optSpec.name,
              },
            },
            create: {
              companyId: input.companyId,
              groupId,
              canonicalKey: optSpec.canonicalKey,
              name: optSpec.name,
              pricePaise: optSpec.pricePaise,
              removesAllergens: optSpec.removesAllergens,
              addsAllergens: optSpec.addsAllergens,
              isActive: true,
              deactivatedAt: null,
            },
            update: {
              canonicalKey: optSpec.canonicalKey,
              pricePaise: optSpec.pricePaise,
              removesAllergens: optSpec.removesAllergens,
              addsAllergens: optSpec.addsAllergens,
              isActive: true,
              deactivatedAt: null,
            },
          });
          optionIdByCanonicalKey.set(optSpec.canonicalKey, dbOption.id);
        }

        const now = new Date();
        for (const item of parsed.items) {
          const prev = existingItemMap.get(item.canonicalKey);
          const itemDeactivatedAt = item.isActive
            ? null
            : prev && !prev.isActive && prev.deactivatedAt
              ? prev.deactivatedAt
              : now;

          const dbItem = await tx.menuItem.upsert({
            where: {
              companyId_canonicalKey: {
                companyId: input.companyId,
                canonicalKey: item.canonicalKey,
              },
            },
            create: {
              companyId: input.companyId,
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
              deactivatedAt: itemDeactivatedAt,
            },
            update: {
              itemCode: item.itemCode,
              name: item.name,
              category: item.category,
              stationType: item.stationType,
              allergens: item.allergens,
              isHappyHour: item.isHappyHour,
              seasonalFrom: item.seasonalFrom,
              seasonalTo: item.seasonalTo,
              isActive: item.isActive,
              deactivatedAt: itemDeactivatedAt,
            },
          });

          for (const size of item.sizes) {
            const dbSize = await tx.itemSize.upsert({
              where: {
                itemId_name: {
                  itemId: dbItem.id,
                  name: size.size,
                },
              },
              create: {
                companyId: input.companyId,
                itemId: dbItem.id,
                name: size.size,
                itemCode: size.itemCode,
                isActive: true,
                deactivatedAt: null,
              },
              update: {
                itemCode: size.itemCode,
                isActive: true,
                deactivatedAt: null,
              },
            });

            for (const price of size.prices) {
              const outletId = outletsByCode.get(price.outletCode);
              if (!outletId) continue;

              // Note: update omits runtime stock flags (isSoldOut, stockLimit) so live cafe toggles stay intact
              await tx.outletItemPrice.upsert({
                where: {
                  outletId_sizeId: {
                    outletId,
                    sizeId: dbSize.id,
                  },
                },
                create: {
                  companyId: input.companyId,
                  outletId,
                  sizeId: dbSize.id,
                  pricePaise: price.pricePaise,
                  isAvailable: price.isAvailable,
                  isSoldOut: false,
                  isActive: true,
                  deactivatedAt: null,
                },
                update: {
                  pricePaise: price.pricePaise,
                  isAvailable: price.isAvailable,
                  isActive: true,
                  deactivatedAt: null,
                },
              });
            }
          }

          const desiredGroupIds: string[] = [];
          for (const groupName of item.modifierGroups) {
            const groupId = groupIdByName.get(groupName);
            if (!groupId) continue;
            desiredGroupIds.push(groupId);
            await tx.itemModifierGroup.upsert({
              where: {
                menuItemId_modifierGroupId: {
                  menuItemId: dbItem.id,
                  modifierGroupId: groupId,
                },
              },
              create: {
                companyId: input.companyId,
                menuItemId: dbItem.id,
                modifierGroupId: groupId,
                sortOrder: MODIFIER_GROUP_SPECS[groupName].sortOrder,
                isActive: true,
                deactivatedAt: null,
              },
              update: {
                sortOrder: MODIFIER_GROUP_SPECS[groupName].sortOrder,
                isActive: true,
                deactivatedAt: null,
              },
            });
          }

          await tx.itemModifierGroup.updateMany({
            where: {
              companyId: input.companyId,
              menuItemId: dbItem.id,
              modifierGroupId: { notIn: desiredGroupIds },
              isActive: true,
            },
            data: {
              isActive: false,
              deactivatedAt: now,
            },
          });
        }

        // Idempotently ensure Happy Hour TimedPriceRules (D8, D33: BAN/KOT/VMN/AUN; KP excluded)
        for (const [code, outletId] of outletsByCode.entries()) {
          if (!HAPPY_HOUR_OUTLET_CODES.has(code)) continue;
          const existingRule = await tx.timedPriceRule.findFirst({
            where: { companyId: input.companyId, outletId, name: "Happy Hour" },
            select: { id: true },
          });
          if (!existingRule) {
            await tx.timedPriceRule.create({
              data: {
                companyId: input.companyId,
                outletId,
                name: "Happy Hour",
                discountPct: 20,
                startHour: 16,
                startMinute: 0,
                endHour: 19,
                endMinute: 0,
                daysOfWeek: [1, 2, 3, 4, 5],
                isActive: true,
              },
            });
          }
        }

        // Idempotently ensure Aundh Monday switch-off rule for Oat Milk & Almond Milk (D15)
        const aundhId = outletsByCode.get("AUN");
        if (aundhId) {
          for (const key of ["oat-milk", "almond-milk"]) {
            const optId = optionIdByCanonicalKey.get(key);
            if (!optId) continue;
            await tx.outletModifierAvailability.upsert({
              where: {
                outletId_modifierOptionId: {
                  outletId: aundhId,
                  modifierOptionId: optId,
                },
              },
              create: {
                companyId: input.companyId,
                outletId: aundhId,
                modifierOptionId: optId,
                isAvailable: true,
                isSoldOut: false,
                unavailableDaysOfWeek: [1],
                isActive: true,
              },
              update: {
                unavailableDaysOfWeek: [1],
                isActive: true,
                deactivatedAt: null,
              },
            });
          }
        }

        // Guard against duplicate audit rows if BullMQ retries a failed jobId
        if (input.existingJobId) {
          await tx.menuImportRow.deleteMany({
            where: { companyId: input.companyId, jobId: job.id },
          });
        }

        if (parsed.rowLogs.length > 0) {
          await tx.menuImportRow.createMany({
            data: parsed.rowLogs.map((row) => ({
              companyId: input.companyId,
              jobId: job.id,
              sheet: row.sheet,
              sourceRow: row.sourceRow,
              outcome: row.outcome,
              reason: row.reason,
              beforeValue: row.beforeValue,
              afterValue: row.afterValue,
              details: row.details,
            })),
          });
        }

        await tx.menuImportJob.update({
          where: { id: job.id },
          data: {
            status: "DONE",
            finishedAt: new Date(),
            loadedCount: parsed.summary.loadedCount,
            correctedCount: parsed.summary.correctedCount,
            leftOutCount: parsed.summary.leftOutCount,
            errorMessage: null,
          },
        });
      },
      { maxWait: 15000, timeout: 120000 },
    );

    if (input.logPerRow) {
      for (const row of parsed.rowLogs) {
        console.log(
          `[menu-import] job=${job.id} sheet=${row.sheet} row=${row.sourceRow} status=${row.outcome.toLowerCase()} reason=${JSON.stringify(row.reason)}`,
        );
      }
    }

    return { jobId: job.id, parsed };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown import error";
    await prisma.menuImportJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        finishedAt: new Date(),
        errorMessage: message,
      },
    });
    throw err;
  }
}

export async function getMenuImportReport(companyId: string, jobId: string) {
  const job = await prisma.menuImportJob.findFirst({
    where: { id: jobId, companyId },
    include: {
      rows: {
        orderBy: [{ sheet: "asc" }, { sourceRow: "asc" }],
      },
    },
  });

  if (!job) return null;

  const itemsRows = job.rows.filter((r) => r.sheet === "ITEMS");
  const modifierRows = job.rows.filter((r) => r.sheet === "MODIFIERS");

  const summarize = (list: typeof job.rows) => ({
    total: list.length,
    loaded: list.filter((r) => r.outcome === "LOADED").length,
    corrected: list.filter((r) => r.outcome === "CORRECTED").length,
    left_out: list.filter((r) => r.outcome === "LEFT_OUT").length,
  });

  return {
    id: job.id,
    jobId: job.id,
    fileName: job.fileName,
    uploadedByUserId: job.uploadedByUserId,
    status: job.status,
    displayStatus: mapDisplayStatus(job.status),
    createdAt: job.startedAt,
    startedAt: job.startedAt,
    completedAt: job.finishedAt,
    finishedAt: job.finishedAt,
    errorMessage: job.errorMessage,
    counts: {
      totalRows: job.rows.length,
      itemsTotal: itemsRows.length,
      modifiersTotal: modifierRows.length,
      loaded: job.loadedCount,
      corrected: job.correctedCount,
      left_out: job.leftOutCount,
      bySheet: {
        ITEMS: summarize(itemsRows),
        MODIFIERS: summarize(modifierRows),
      },
      // Backward-compatible Week 2 fields
      loadedCount: job.loadedCount,
      correctedCount: job.correctedCount,
      leftOutCount: job.leftOutCount,
      itemsSheetRows: itemsRows.length,
      modifiersSheetRows: modifierRows.length,
    },
    rows: job.rows.map((r) => {
      const parsedDetails = splitDetailsAndRef(r);
      const lowerStatus = r.outcome.toLowerCase() as "loaded" | "corrected" | "left_out";
      return {
        id: r.id,
        sheet: r.sheet,
        sheetName: r.sheet,
        rowNumber: r.sourceRow,
        sourceRow: r.sourceRow,
        status: lowerStatus,
        action: r.outcome,
        outcome: r.outcome,
        reason: r.reason && r.reason.trim() !== "" ? r.reason : "loaded",
        rawReference: parsedDetails.rawReference,
        beforeValue: r.beforeValue,
        afterValue: r.afterValue,
        details: parsedDetails.details,
      };
    }),
  };
}
