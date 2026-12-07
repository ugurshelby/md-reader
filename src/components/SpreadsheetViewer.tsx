"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown, Download, Search, Table2 } from "lucide-react";
import { SpreadsheetData } from "@/lib/types";

interface SpreadsheetViewerProps {
  data: SpreadsheetData;
  documentId: string;
  filename: string;
  hasBlob: boolean;
}

export function SpreadsheetViewer({
  data,
  documentId,
  filename,
  hasBlob,
}: SpreadsheetViewerProps) {
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [query, setQuery] = useState("");
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const sheet = data.sheets[activeSheetIdx] ?? data.sheets[0];

  const filteredRows = useMemo(() => {
    if (!sheet) return [];
    const q = query.trim().toLowerCase();
    const base = q
      ? sheet.rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q)))
      : sheet.rows;

    if (sortCol === null) return base;

    return [...base].sort((a, b) => {
      const av = a[sortCol] ?? "";
      const bv = b[sortCol] ?? "";
      const an = Number(av.replace(/,/g, "."));
      const bn = Number(bv.replace(/,/g, "."));
      if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== "" && bv !== "") {
        return sortDir === "asc" ? an - bn : bn - an;
      }
      return sortDir === "asc"
        ? av.localeCompare(bv, "tr")
        : bv.localeCompare(av, "tr");
    });
  }, [sheet, query, sortCol, sortDir]);

  const toggleSort = (colIndex: number) => {
    if (sortCol === colIndex) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(colIndex);
      setSortDir("asc");
    }
  };

  const exportCsv = () => {
    if (!sheet) return;
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [
      sheet.headers.map(esc).join(","),
      ...filteredRows.map((row) => row.map(esc).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sheet.name || filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!sheet) {
    return (
      <div className="p-10 text-center" style={{ color: "var(--text-secondary)" }}>
        Bu tabloda görüntülenecek sayfa bulunamadı.
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {data.sheets.map((s, idx) => {
            const active = idx === activeSheetIdx;
            return (
              <button
                key={s.name + idx}
                type="button"
                onClick={() => {
                  setActiveSheetIdx(idx);
                  setSortCol(null);
                  setQuery("");
                }}
                className="tactile flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium whitespace-nowrap cursor-pointer"
                style={{
                  background: active ? "var(--accent)" : "var(--bg-surface)",
                  color: active ? "#FFFFFF" : "var(--text-secondary)",
                  border: active ? "1px solid transparent" : "1px solid var(--border-hairline)",
                }}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>{s.name}</span>
                <span className="opacity-70 text-[11px]">{s.totalRows}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-full"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            <Search className="w-3.5 h-3.5" style={{ color: "var(--text-tertiary)" }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tabloda filtrele..."
              className="bg-transparent text-[13px] outline-none w-40"
              style={{ color: "var(--text-primary)" }}
            />
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="tactile flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium cursor-pointer"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-hairline)",
              color: "var(--text-secondary)",
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          {hasBlob && (
            <a
              href={`/api/documents/${documentId}/file?download=1`}
              className="tactile flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium"
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Orijinal</span>
            </a>
          )}
        </div>
      </div>

      {/* Data Grid */}
      <div
        className="rounded-2xl overflow-hidden"
        style={{
          border: "1px solid var(--read-border)",
          background: "var(--read-surface)",
        }}
      >
        <div className="overflow-auto max-h-[70vh]">
          <table className="w-full border-collapse text-left text-[13.5px]">
            <thead>
              <tr style={{ background: "var(--bg-elevated)" }}>
                <th
                  className="px-3 py-2.5 text-[11px] font-medium w-12 text-center sticky top-0 z-10"
                  style={{
                    background: "var(--bg-elevated)",
                    color: "var(--text-tertiary)",
                    borderBottom: "1px solid var(--read-border)",
                  }}
                >
                  #
                </th>
                {sheet.headers.map((header, colIdx) => (
                  <th
                    key={colIdx}
                    onClick={() => toggleSort(colIdx)}
                    className="px-3.5 py-2.5 font-semibold sticky top-0 z-10 cursor-pointer select-none whitespace-nowrap"
                    style={{
                      background: "var(--bg-elevated)",
                      color: sortCol === colIdx ? "var(--accent)" : "var(--read-heading)",
                      borderBottom: "1px solid var(--read-border)",
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span>{header}</span>
                      <ArrowUpDown className="w-3 h-3 opacity-55" />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {filteredRows.map((row, rowIdx) => (
                <tr
                  key={rowIdx}
                  className="hover-surface"
                  style={{ borderBottom: "1px solid var(--read-border)" }}
                >
                  <td
                    className="px-3 py-2 text-[11px] text-center"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {rowIdx + 1}
                  </td>
                  {row.map((cell, cellIdx) => (
                    <td
                      key={cellIdx}
                      className="px-3.5 py-2 max-w-[340px] truncate"
                      title={cell}
                      style={{ color: "var(--read-text)" }}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td
                    colSpan={sheet.headers.length + 1}
                    className="px-4 py-10 text-center text-[13px]"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    Eşleşen satır bulunamadı.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div
          className="px-4 py-2 text-[12px] flex items-center justify-between"
          style={{
            borderTop: "1px solid var(--read-border)",
            color: "var(--text-tertiary)",
          }}
        >
          <span>
            {filteredRows.length} / {sheet.totalRows} satır gösteriliyor
          </span>
          <span>{sheet.headers.length} sütun</span>
        </div>
      </div>
    </div>
  );
}
