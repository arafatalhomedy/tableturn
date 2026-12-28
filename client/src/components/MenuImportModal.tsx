import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  fetchImportReport,
  uploadMenuWorkbook,
  type ImportReportResponse,
} from "../api/menuApi";

interface MenuImportModalProps {
  token: string;
  onClose: () => void;
  onImportDone: () => void;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(filename: string, mimeType: string, content: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function MenuImportModal({ token, onClose, onImportDone }: MenuImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [queuedStatus, setQueuedStatus] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReportResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "loaded" | "corrected" | "left_out">("all");
  const [sheetFilter, setSheetFilter] = useState<"ALL" | "ITEMS" | "MODIFIERS">("ALL");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const onImportDoneRef = useRef(onImportDone);
  onImportDoneRef.current = onImportDone;

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    setReport(null);
    setQueuedStatus(null);
    try {
      const res = await uploadMenuWorkbook(token, file);
      setJobId(res.jobId);
      setQueuedStatus(res.displayStatus ?? res.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const next = await fetchImportReport(token, jobId);
        if (!active) return;
        setReport(next);
        setQueuedStatus(next.displayStatus ?? next.status);
        if (next.status === "DONE") {
          onImportDoneRef.current();
          return;
        }
        if (next.status === "FAILED") {
          setError(next.errorMessage ?? "Import job failed");
          return;
        }
        timer = setTimeout(poll, 700);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to poll import status");
        }
      }
    };
    poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [token, jobId]);

  const filteredRows = useMemo(() => {
    if (!report) return [];
    const q = search.trim().toLowerCase();
    return report.rows.filter((r) => {
      if (sheetFilter !== "ALL" && r.sheet !== sheetFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.rawReference.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        (r.beforeValue ?? "").toLowerCase().includes(q) ||
        (r.afterValue ?? "").toLowerCase().includes(q)
      );
    });
  }, [report, sheetFilter, statusFilter, search]);

  function handleDownloadJson() {
    if (!report) return;
    triggerDownload(
      `menu-import-report-${report.jobId}.json`,
      "application/json;charset=utf-8",
      JSON.stringify(report, null, 2),
    );
  }

  function handleDownloadCsv() {
    if (!report) return;
    const headers = [
      "sheet",
      "rowNumber",
      "status",
      "rawReference",
      "reason",
      "beforeValue",
      "afterValue",
    ];
    const lines = [
      headers.join(","),
      ...report.rows.map((r) =>
        [
          r.sheet,
          r.rowNumber,
          r.status,
          r.rawReference,
          r.reason,
          r.beforeValue ?? "",
          r.afterValue ?? "",
        ]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];
    triggerDownload(
      `menu-import-report-${report.jobId}.csv`,
      "text/csv;charset=utf-8",
      lines.join("\n"),
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div>
            <h2 style={{ margin: 0 }}>Menu Workbook Import (BullMQ Background Job)</h2>
            <div className="card-sub">
              Idempotent Redis/BullMQ Excel loader for{" "}
              <code>KC_ITEMS_MODIFIERS_10DEC.xlsx</code>
            </div>
          </div>
          <button className="btn" type="button" onClick={onClose}>
            Close
          </button>
        </div>

        <form
          onSubmit={handleUpload}
          style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginTop: 16 }}
        >
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button className="btn btn-primary" type="submit" disabled={!file || uploading}>
            {uploading ? "Uploading..." : "Upload & Enqueue Import"}
          </button>
        </form>

        {jobId && (
          <div className="badge-row" style={{ marginTop: 12 }}>
            <span className="badge badge-neutral">
              Job ID: <code>{jobId}</code>
            </span>
            <span
              className={`badge ${
                report?.status === "DONE"
                  ? "badge-hh"
                  : report?.status === "FAILED"
                    ? "badge-allergen"
                    : "badge-seasonal"
              }`}
            >
              Status: {report?.displayStatus ?? queuedStatus ?? "QUEUED"}
            </span>
          </div>
        )}

        {error && (
          <div className="error-banner" style={{ marginTop: 12 }}>
            {error}
          </div>
        )}

        {report && (
          <div style={{ marginTop: 16 }}>
            <div className="badge-row" style={{ marginBottom: 10 }}>
              <span className="badge badge-neutral">
                Total Rows: {report.counts.totalRows}
              </span>
              <span className="badge badge-neutral">
                ITEMS: {report.counts.itemsTotal} (L:{report.counts.bySheet.ITEMS.loaded} / C:
                {report.counts.bySheet.ITEMS.corrected} / O:{report.counts.bySheet.ITEMS.left_out})
              </span>
              <span className="badge badge-neutral">
                MODIFIERS: {report.counts.modifiersTotal} (L:
                {report.counts.bySheet.MODIFIERS.loaded} / C:
                {report.counts.bySheet.MODIFIERS.corrected} / O:
                {report.counts.bySheet.MODIFIERS.left_out})
              </span>
              <span className="badge badge-hh">loaded: {report.counts.loaded}</span>
              <span className="badge badge-seasonal">
                corrected: {report.counts.corrected}
              </span>
              <span className="badge badge-allergen">
                left_out: {report.counts.left_out}
              </span>
            </div>

            <div className="controls-row" style={{ marginBottom: 12 }}>
              <div className="pill-group">
                {(["ALL", "ITEMS", "MODIFIERS"] as const).map((sheet) => (
                  <button
                    key={sheet}
                    type="button"
                    className={`pill ${sheetFilter === sheet ? "active" : ""}`}
                    onClick={() => setSheetFilter(sheet)}
                  >
                    {sheet}
                  </button>
                ))}
              </div>

              <div className="pill-group">
                {(["all", "corrected", "loaded", "left_out"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={`pill ${statusFilter === tab ? "active" : ""}`}
                    onClick={() => setStatusFilter(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="controls-row" style={{ marginBottom: 12 }}>
              <input
                className="search-input"
                type="search"
                placeholder="Filter rows by code, item name, modifier, or reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" type="button" onClick={handleDownloadCsv}>
                  Download CSV ({report.rows.length} rows)
                </button>
                <button className="btn" type="button" onClick={handleDownloadJson}>
                  Download JSON
                </button>
              </div>
            </div>

            <div className="card-sub" style={{ marginBottom: 8 }}>
              Showing {filteredRows.length} of {report.rows.length} rows
            </div>

            <div style={{ maxHeight: 380, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
              <table className="size-table">
                <thead>
                  <tr>
                    <th>Sheet</th>
                    <th>Row</th>
                    <th>Status</th>
                    <th>Raw Reference</th>
                    <th>Reason / Before → After</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.sheet}</td>
                      <td>{r.rowNumber}</td>
                      <td>
                        <span
                          className={`badge ${
                            r.status === "corrected"
                              ? "badge-seasonal"
                              : r.status === "left_out"
                                ? "badge-allergen"
                                : "badge-hh"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td style={{ fontSize: 12 }}>{r.rawReference}</td>
                      <td style={{ fontSize: 12 }}>
                        <div>{r.reason}</div>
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
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
