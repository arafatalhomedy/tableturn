import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchOutletMenu,
  fetchOutlets,
  formatRupees,
  type AuthSession,
  type OutletMenuResponse,
  type OutletSummary,
  type StationType,
} from "../api/menuApi";
import { MenuItemDetailDrawer } from "../components/MenuItemDetailDrawer";
import { MenuImportModal } from "../components/MenuImportModal";

interface MenuCataloguePageProps {
  session: AuthSession;
  onLogout: () => void;
}

const TIME_PRESETS = [
  { id: "live", label: "Live IST Time", atIso: undefined },
  {
    id: "happy-hour",
    label: "Tue 17:00 IST (Happy Hour)",
    atIso: "2026-12-22T17:00:00+05:30",
  },
  {
    id: "monday",
    label: "Mon 11:00 IST (Aundh Milk Check)",
    atIso: "2026-12-21T11:00:00+05:30",
  },
] as const;

function stationBadgeClass(station: StationType): string {
  if (station === "BAR") return "badge badge-bar";
  if (station === "BAKERY_DISPLAY") return "badge badge-bakery";
  return "badge badge-kitchen";
}

export function MenuCataloguePage({ session, onLogout }: MenuCataloguePageProps) {
  const [outlets, setOutlets] = useState<OutletSummary[]>([]);
  const [selectedOutletId, setSelectedOutletId] = useState<string>("");
  const [stationFilter, setStationFilter] = useState<"ALL" | StationType>("ALL");
  const [search, setSearch] = useState("");
  const [presetId, setPresetId] = useState<string>("live");
  const [menu, setMenu] = useState<OutletMenuResponse | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activePreset = TIME_PRESETS.find((p) => p.id === presetId) ?? TIME_PRESETS[0];

  const loadOutlets = useCallback(async () => {
    const list = await fetchOutlets(session.token);
    setOutlets(list);
    setSelectedOutletId((prev) => {
      if (prev && list.some((o) => o.id === prev)) return prev;
      if (session.outlet && list.some((o) => o.id === session.outlet?.id)) {
        return session.outlet.id;
      }
      return list[0]?.id ?? "";
    });
  }, [session.token, session.outlet]);

  const loadMenu = useCallback(async () => {
    if (!selectedOutletId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOutletMenu(
        session.token,
        selectedOutletId,
        activePreset.atIso,
      );
      setMenu(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load menu");
    } finally {
      setLoading(false);
    }
  }, [session.token, selectedOutletId, activePreset.atIso]);

  useEffect(() => {
    loadOutlets().catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load outlets");
      setLoading(false);
    });
  }, [loadOutlets]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const filteredItems = useMemo(() => {
    if (!menu) return [];
    const q = search.trim().toLowerCase();
    return menu.items.filter((item) => {
      if (stationFilter !== "ALL" && item.stationType !== stationFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.itemCode ?? "").toLowerCase().includes(q) ||
        item.sizes.some((s) => (s.itemCode ?? "").toLowerCase().includes(q))
      );
    });
  }, [menu, stationFilter, search]);

  return (
    <div>
      <header className="topbar">
        <div>
          <div className="brand-title">TableTurn · Kettle &amp; Crumb Menu Catalogue</div>
          <div className="brand-sub">
            Signed in as {session.user.name} ({session.user.role}) · Prices exclude 5% GST
          </div>
        </div>
        <div className="topbar-actions">
          {session.user.role === "ADMIN" && (
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => setShowImportModal(true)}
            >
              Import Excel Menu
            </button>
          )}
          <button className="btn btn-ghost" type="button" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className="container">
        <section className="controls-panel">
          <div className="controls-row">
            <div className="pill-group" role="tablist" aria-label="Outlets">
              {outlets.map((outlet) => (
                <button
                  key={outlet.id}
                  type="button"
                  className={`pill ${selectedOutletId === outlet.id ? "active" : ""}`}
                  onClick={() => setSelectedOutletId(outlet.id)}
                >
                  {outlet.code} · {outlet.name}
                </button>
              ))}
            </div>

            <select
              className="select-input"
              aria-label="IST time preview"
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
            >
              {TIME_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="controls-row">
            <div className="pill-group" role="tablist" aria-label="Kitchen Stations">
              {(["ALL", "BAR", "KITCHEN", "BAKERY_DISPLAY"] as const).map((station) => (
                <button
                  key={station}
                  type="button"
                  className={`pill ${stationFilter === station ? "active" : ""}`}
                  onClick={() => setStationFilter(station)}
                >
                  {station === "ALL" ? "All Stations" : station}
                </button>
              ))}
            </div>

            <input
              className="search-input"
              type="search"
              placeholder="Search item name, category, or code (e.g. Caramel Latte, KC297)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {menu && (
            <div className="meta-strip">
              <span>
                Showing <strong>{filteredItems.length}</strong> of {menu.items.length} available
                items at <strong>{menu.outletName}</strong> ({menu.outletCode})
              </span>
              <span>· IST Evaluated: {menu.evaluatedAtIst}</span>
              {menu.happyHourWindowActive ? (
                <span className="badge badge-hh">Happy Hour Window Active (20% Off)</span>
              ) : (
                <span className="badge badge-neutral">
                  {menu.outletCode === "KP"
                    ? "KP excluded from Happy Hour"
                    : "Outside Happy Hour window"}
                </span>
              )}
            </div>
          )}
        </section>

        {error && <div className="error-banner">{error}</div>}
        {loading && <p>Loading outlet catalogue...</p>}

        {!loading && menu && (
          <section className="grid">
            {filteredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="card"
                onClick={() => setSelectedItemId(item.id)}
              >
                <div className="card-header">
                  <div>
                    <h2 className="card-title">{item.name}</h2>
                    <div className="card-sub">
                      {item.category}
                      {item.itemCode ? ` · ${item.itemCode}` : ""}
                    </div>
                  </div>
                  <span className={stationBadgeClass(item.stationType)}>
                    {item.stationType}
                  </span>
                </div>

                <div className="badge-row">
                  {item.happyHourActiveNow ? (
                    <span className="badge badge-hh">Happy Hour 20% Off Active</span>
                  ) : item.isHappyHour ? (
                    <span className="badge badge-neutral">
                      {menu.outletCode === "KP"
                        ? "Happy Hour (Excluded at KP)"
                        : "Happy Hour (Mon–Fri 4–6:59 PM)"}
                    </span>
                  ) : null}
                  {item.seasonalTo && (
                    <span className="badge badge-seasonal">Seasonal until 15 Jan</span>
                  )}
                  <span className="badge badge-neutral">
                    {item.modifierGroups.length} choice group
                    {item.modifierGroups.length === 1 ? "" : "s"}
                  </span>
                  {item.allergens.map((a) => (
                    <span key={a} className="badge badge-allergen">
                      {a}
                    </span>
                  ))}
                </div>

                <table className="size-table">
                  <thead>
                    <tr>
                      <th>Portion</th>
                      <th>Code</th>
                      <th>Price (excl. GST)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.sizes.map((size) => (
                      <tr key={size.sizeId}>
                        <td>{size.name}</td>
                        <td>{size.itemCode ?? "-"}</td>
                        <td>
                          {size.happyHourDiscountPct > 0 ? (
                            <>
                              <span className="price-strike">
                                {formatRupees(size.pricePaise)}
                              </span>
                              <strong>{formatRupees(size.effectivePricePaise)}</strong>
                            </>
                          ) : (
                            <strong>{formatRupees(size.pricePaise)}</strong>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </button>
            ))}
          </section>
        )}
      </main>

      {selectedItemId && (
        <MenuItemDetailDrawer
          token={session.token}
          itemId={selectedItemId}
          onClose={() => setSelectedItemId(null)}
        />
      )}

      {showImportModal && (
        <MenuImportModal
          token={session.token}
          onClose={() => setShowImportModal(false)}
          onImportDone={() => {
            loadOutlets();
            loadMenu();
          }}
        />
      )}
    </div>
  );
}
