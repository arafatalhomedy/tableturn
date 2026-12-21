import { useEffect, useState } from "react";
import { fetchMenuItemDetail, formatRupees, type MenuItemDetail } from "../api/menuApi";

interface MenuItemDetailDrawerProps {
  token: string;
  itemId: string;
  onClose: () => void;
}

const DAY_LABELS: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  7: "Sun",
};

function stationBadgeClass(station: string): string {
  if (station === "BAR") return "badge badge-bar";
  if (station === "BAKERY_DISPLAY") return "badge badge-bakery";
  return "badge badge-kitchen";
}

export function MenuItemDetailDrawer({ token, itemId, onClose }: MenuItemDetailDrawerProps) {
  const [detail, setDetail] = useState<MenuItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchMenuItemDetail(token, itemId)
      .then((data) => {
        if (active) setDetail(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load item");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, itemId]);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div>
            <h2 style={{ margin: 0 }}>{detail?.name ?? "Loading item..."}</h2>
            {detail && (
              <div className="card-sub" style={{ marginTop: 4 }}>
                {detail.category} · Canonical key: <code>{detail.canonicalKey}</code>
                {detail.itemCode ? (
                  <>
                    {" "}
                    · Legacy Excel code: <strong>{detail.itemCode}</strong>
                  </>
                ) : null}
              </div>
            )}
          </div>
          <button className="btn" type="button" onClick={onClose}>
            Close
          </button>
        </div>

        {loading && <p>Loading item details...</p>}
        {error && <div className="error-banner">{error}</div>}

        {detail && (
          <>
            <div className="badge-row" style={{ marginTop: 12 }}>
              <span className={stationBadgeClass(detail.stationType)}>
                Station: {detail.stationType}
              </span>
              {detail.isHappyHour && (
                <span className="badge badge-hh">
                  Happy Hour · 20% off Mon–Fri 16:00–18:59 IST (excl. KP)
                </span>
              )}
              {detail.seasonalTo && (
                <span className="badge badge-seasonal">
                  Seasonal until {new Date(detail.seasonalTo).toLocaleDateString("en-IN")}
                </span>
              )}
              {detail.allergens.length > 0 ? (
                detail.allergens.map((a) => (
                  <span key={a} className="badge badge-allergen">
                    Allergen: {a}
                  </span>
                ))
              ) : (
                <span className="badge badge-neutral">No base allergens</span>
              )}
            </div>

            <div className="drawer-section">
              <h3>Portions &amp; Outlet Prices (Excl. 5% GST)</h3>
              {detail.sizes.map((size) => (
                <div key={size.id} style={{ marginBottom: 14 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
                    {size.name}{" "}
                    {size.itemCode ? (
                      <span className="card-sub">(Excel code: {size.itemCode})</span>
                    ) : null}
                  </div>
                  <table className="size-table">
                    <thead>
                      <tr>
                        <th>Outlet</th>
                        <th>Base Price (Excl. GST)</th>
                        <th>Happy Hour</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {size.prices.map((p) => (
                        <tr key={p.outletId}>
                          <td>
                            <strong>{p.outletCode}</strong> · {p.outletName}
                          </td>
                          <td>
                            {p.isAvailable ? (
                              <strong>{formatRupees(p.pricePaise)}</strong>
                            ) : (
                              <span className="card-sub">—</span>
                            )}
                          </td>
                          <td>
                            {p.happyHourEligibleHere
                              ? `${p.happyHourDiscountPct}% off (${formatRupees(
                                  p.pricePaise -
                                    Math.round((p.pricePaise * p.happyHourDiscountPct) / 100),
                                )})`
                              : "Not eligible"}
                          </td>
                          <td>
                            {!p.isAvailable ? (
                              <span className="badge badge-neutral">Not sold at this cafe</span>
                            ) : p.isSoldOut ? (
                              <span className="badge badge-allergen">Sold Out</span>
                            ) : (
                              <span className="badge badge-hh">Available</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>

            <div className="drawer-section">
              <h3>Time-Slot Rules</h3>
              <table className="size-table">
                <thead>
                  <tr>
                    <th>Outlet</th>
                    <th>Happy Hour Window</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.timeSlots.outletRules.map((rule) => (
                    <tr key={rule.outletId}>
                      <td>
                        <strong>{rule.outletCode}</strong> · {rule.outletName}
                      </td>
                      <td>
                        {rule.happyHourRule
                          ? `${rule.happyHourRule.discountPct}% off · Mon–Fri ${rule.happyHourRule.windowIst}`
                          : detail.isHappyHour
                            ? "Excluded (no Happy Hour at KP)"
                            : "Not a Happy Hour item"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="drawer-section">
              <h3>Attached Shared Choice Groups ({detail.modifierGroups.length})</h3>
              {detail.modifierGroups.length === 0 ? (
                <p className="card-sub">No modifier groups attached to this item.</p>
              ) : (
                detail.modifierGroups.map((group) => (
                  <div
                    key={group.id}
                    style={{
                      border: "1px solid var(--border)",
                      borderRadius: 10,
                      padding: 12,
                      marginBottom: 10,
                    }}
                  >
                    <div className="card-header" style={{ marginBottom: 8 }}>
                      <strong>{group.name}</strong>
                      <span className="badge badge-neutral">
                        {group.selectionType} (min {group.minPicks}
                        {group.maxPicks !== null ? `, max ${group.maxPicks}` : ""})
                      </span>
                    </div>
                    <table className="size-table">
                      <thead>
                        <tr>
                          <th>Choice</th>
                          <th>Price</th>
                          <th>Allergen Impact &amp; Cafe Rules</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.options.map((opt) => (
                          <tr key={opt.id}>
                            <td>{opt.name}</td>
                            <td>{opt.pricePaise === 0 ? "Free (₹0)" : `+${formatRupees(opt.pricePaise)}`}</td>
                            <td>
                              <div className="badge-row">
                                {opt.removesAllergens.map((a) => (
                                  <span key={`rem-${a}`} className="badge badge-hh">
                                    Removes {a}
                                  </span>
                                ))}
                                {opt.addsAllergens.map((a) => (
                                  <span key={`add-${a}`} className="badge badge-allergen">
                                    Adds {a}
                                  </span>
                                ))}
                                {opt.outletRestrictions.map((r) => (
                                  <span key={r.outletId} className="badge badge-seasonal">
                                    {r.outletCode}:{" "}
                                    {r.unavailableDaysOfWeek.length > 0
                                      ? `Off ${r.unavailableDaysOfWeek
                                          .map((d) => DAY_LABELS[d] ?? `Day ${d}`)
                                          .join(", ")}`
                                      : r.isSoldOut
                                        ? "Sold out"
                                        : "Unavailable"}
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))
              )}
            </div>

            <div className="drawer-section">
              <h3>
                Excel Import Audit Trail{" "}
                {detail.importAudit.latestJob
                  ? `(${detail.importAudit.latestJob.fileName})`
                  : ""}
              </h3>
              {detail.importAudit.rows.length === 0 ? (
                <p className="card-sub">No matching import audit logs recorded yet.</p>
              ) : (
                <table className="size-table">
                  <thead>
                    <tr>
                      <th>Sheet / Row</th>
                      <th>Action</th>
                      <th>Normalisation / Before → After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.importAudit.rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.sheet} #{r.sourceRow}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              r.outcome === "CORRECTED"
                                ? "badge-seasonal"
                                : r.outcome === "LEFT_OUT"
                                  ? "badge-allergen"
                                  : "badge-hh"
                            }`}
                          >
                            {r.outcome}
                          </span>
                        </td>
                        <td style={{ fontSize: 12 }}>
                          <div>{r.reason ?? r.details ?? "Loaded as-is"}</div>
                          {(r.beforeValue || r.afterValue) && (
                            <div className="card-sub">
                              {r.beforeValue ?? "-"} → {r.afterValue ?? "-"}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
