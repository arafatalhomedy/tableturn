import { useEffect, useState, type FormEvent } from "react";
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

export function MenuImportModal({ token, onClose, onImportDone }: MenuImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReportResponse | null>(null);
  const [filter, setFilter] = useState<"ALL" | "LOADED" | "CORRECTED" | "LEFT_OUT">("ALL");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    setReport(null);
    try {
      const res = await uploadMenuWorkbook(token, file);
      setJobId(res.jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    const poll = async () => {
      try {
        const next = await fetchImportReport(token, jobId);
        if (!active) return;
        setReport(next);
        if (next.status === "DONE") {
          onImportDone();
          return;
        }
        if (next.status === "FAILED") {
          setError(next.errorMessage ?? "Import job failed");
          return;
        }
        setTimeout(poll, 800);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to poll import status");
        }
      }
    };
    poll();
    return () => {
      active = false;
    };
  }, [token, jobId, onImportDone]);

  const filteredRows =
    report?.rows.filter((r) => filter === "ALL" || r.action === filter) ?? [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div>
            <h2 style={{ margin: 0 }}>Menu Workbook Import (BullMQ)</h2>
            <div className="card-sub">
              Idempotent Excel loader for <code>KC_ITEMS_MODIFIERS_10DEC.xlsx</code>
            </div>
          </div>
          <button className="btn" type="button" onClick={onClose}>
            Close
          </button>
        </div>

        <form
          onSubmit={handleUpload}
          style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 16 }}
        >
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button className="btn btn-primary" type="submit" disabled={!file || uploading}>
            {uploading ? "Uploading..." : "Upload & Run Import"}
          </button>
        </form>

        {error && (
          <div className="error-banner" style={{ marginTop: 12 }}>
            {error}
          </div>
        )}

        {report && (
          <div style={{ marginTop: 18 }}>
            <div className="badge-row" style={{ marginBottom: 12 }}>
              <span className="badge badge-neutral">Status: {report.status}</span>
              <span className="badge badge-neutral">
                ITEMS: {report.counts.itemsSheetRows} rows
              </span>
              <span className="badge badge-neutral">
                MODIFIERS: {report.counts.modifiersSheetRows} rows
              </span>
              <span className="badge badge-hh">LOADED: {report.counts.loadedCount}</span>
              <span className="badge badge-seasonal">
                CORRECTED: {report.counts.correctedCount}
              </span>
              <span className="badge badge-allergen">
                LEFT_OUT: {report.counts.leftOutCount}
              </span>
            </div>

            <div className="pill-group" style={{ marginBottom: 12 }}>
              {(["ALL", "CORRECTED", "LOADED", "LEFT_OUT"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`pill ${filter === tab ? "active" : ""}`}
                  onClick={() => setFilter(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            <table className="size-table">
              <thead>
                <tr>
                  <th>Sheet</th>
                  <th>Row</th>
                  <th>Action</th>
                  <th>Details / Before → After</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.slice(0, 120).map((r) => (
                  <tr key={r.id}>
                    <td>{r.sheetName}</td>
                    <td>{r.rowNumber}</td>
                    <td>{r.action}</td>
                    <td style={{ fontSize: 12 }}>
                      <div>{r.reason ?? r.details}</div>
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
        )}
      </div>
    </div>
  );
}
