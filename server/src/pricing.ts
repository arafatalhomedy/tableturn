// Server-side pricing, design Section 7.1. Browser prices are never used.

export interface PriceLineInput {
  unitBasePaise: number; // OutletItemPrice.pricePaise for this cafe and size
  modifierPaise: number[]; // ModifierOption.pricePaise of each chosen option
  quantity: number;
  isHappyHour: boolean; // MenuItem.isHappyHour
}

export interface HappyHourRule {
  id: string;
  discountPct: number;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  daysOfWeek: number[]; // 1 = Monday ... 7 = Sunday
}

export interface PricedLine {
  unitBasePaise: number;
  unitModifiersPaise: number;
  unitDiscountPaise: number;
  unitNetPaise: number;
  quantity: number;
}

export interface PricedOrder {
  lines: PricedLine[];
  subtotalPaise: number;
  discountPaise: number;
  gstPaise: number;
  grandTotalPaise: number;
  appliedRuleId: string | null;
}

const IST_OFFSET_MINUTES = 330; // India Standard Time, UTC+5:30, no daylight saving (Section 4.2)
const GST_RATE = 0.05;

function istDayAndMinutes(at: Date): { day: number; minutes: number } {
  const ist = new Date(at.getTime() + IST_OFFSET_MINUTES * 60_000);
  const jsDay = ist.getUTCDay(); // 0 = Sunday
  return {
    day: jsDay === 0 ? 7 : jsDay,
    minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes(),
  };
}

// Matches 16:00:00 to 18:59:59 IST when the rule is 16:00 to 19:00 (D33, Section 7.1)
export function happyHourApplies(
  rule: HappyHourRule | null,
  at: Date,
): boolean {
  if (!rule) return false; // no rule at this cafe, for example Koregaon Park (D8)
  const { day, minutes } = istDayAndMinutes(at);
  const start = rule.startHour * 60 + rule.startMinute;
  const end = rule.endHour * 60 + rule.endMinute;
  return rule.daysOfWeek.includes(day) && minutes >= start && minutes < end;
}

export function priceOrder(
  lines: PriceLineInput[],
  rule: HappyHourRule | null,
  at: Date,
): PricedOrder {
  const ruleActive = happyHourApplies(rule, at);

  const priced = lines.map((line) => {
    const unitModifiersPaise = line.modifierPaise.reduce(
      (sum, p) => sum + p,
      0,
    );
    const unitGross = line.unitBasePaise + unitModifiersPaise;
    const unitDiscountPaise =
      ruleActive && line.isHappyHour
        ? Math.round((unitGross * rule!.discountPct) / 100)
        : 0;
    return {
      unitBasePaise: line.unitBasePaise,
      unitModifiersPaise,
      unitDiscountPaise,
      unitNetPaise: unitGross - unitDiscountPaise,
      quantity: line.quantity,
    };
  });

  const subtotalPaise = priced.reduce(
    (sum, l) => sum + (l.unitBasePaise + l.unitModifiersPaise) * l.quantity,
    0,
  );
  const discountPaise = priced.reduce(
    (sum, l) => sum + l.unitDiscountPaise * l.quantity,
    0,
  );
  const orderNet = subtotalPaise - discountPaise;
  const gstPaise = Math.round(orderNet * GST_RATE);
  const appliedRuleId = discountPaise > 0 ? rule!.id : null;

  return {
    lines: priced,
    subtotalPaise,
    discountPaise,
    gstPaise,
    grandTotalPaise: orderNet + gstPaise,
    appliedRuleId,
  };
}
