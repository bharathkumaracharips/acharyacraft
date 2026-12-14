"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Database,
  RefreshCw,
  Search,
  Table as TableIcon,
} from "lucide-react";

interface TableSummary {
  name: string;
  rowCount: number;
}

interface TableData {
  table: string;
  columns: string[];
  rows: Record<string, unknown>[];
  totalRows: number;
}

export default function DevDbInspectorPage() {
  const [tables, setTables] = useState<TableSummary[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>("");
  const [tableData, setTableData] = useState<TableData | null>(null);
  const [filterText, setFilterText] = useState("");
  const [loadingTables, setLoadingTables] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);
  const [error, setError] = useState("");

  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let ignore = false;
    async function loadTables() {
      try {
        const resp = await fetch("/api/dev/db/tables");
        const data = (await resp.json()) as {
          tables?: TableSummary[];
          error?: string;
        };
        if (ignore) return;
        if (!resp.ok || !data.tables) {
          setError(data.error ?? "Failed to load database tables.");
          return;
        }
        setError("");
        setTables(data.tables);
        if (data.tables.length > 0) {
          setSelectedTable((prev) => prev || data.tables![0].name);
        }
      } catch {
        if (!ignore) {
          setError(
            "Cannot reach the Rust API. Make sure `make dev-api` is running.",
          );
        }
      } finally {
        if (!ignore) setLoadingTables(false);
      }
    }
    void loadTables();
    return () => {
      ignore = true;
    };
  }, [refreshTick]);

  useEffect(() => {
    if (!selectedTable) return;
    let ignore = false;
    async function loadRows() {
      try {
        const resp = await fetch(
          `/api/dev/db/tables/${encodeURIComponent(selectedTable)}`,
        );
        const data = (await resp.json()) as TableData & { error?: string };
        if (ignore) return;
        if (!resp.ok) {
          setError(data.error ?? `Failed to load rows for ${selectedTable}.`);
          return;
        }
        setError("");
        setTableData(data);
      } catch {
        if (!ignore) {
          setError("Failed to fetch table rows from the Rust API.");
        }
      } finally {
        if (!ignore) setLoadingRows(false);
      }
    }
    void loadRows();
    return () => {
      ignore = true;
    };
  }, [selectedTable, refreshTick]);

  const filteredRows = useMemo(() => {
    if (!tableData) return [];
    const q = filterText.trim().toLowerCase();
    if (!q) return tableData.rows;
    return tableData.rows.filter((row) =>
      Object.values(row).some((val) =>
        String(val ?? "")
          .toLowerCase()
          .includes(q),
      ),
    );
  }, [tableData, filterText]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Storefront</span>
            </Link>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-amber-400" />
              <h1 className="text-sm font-semibold">
                SQLite Live DB Inspector
              </h1>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                READ-ONLY
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setLoadingTables(true);
              setLoadingRows(true);
              setRefreshTick((t) => t + 1);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                loadingTables || loadingRows ? "animate-spin" : ""
              }`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        {/* Sidebar: Tables List */}
        <aside className="w-full shrink-0 lg:w-64">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
            <div className="mb-3 flex items-center justify-between text-xs font-semibold tracking-wider text-zinc-400 uppercase">
              <span>Tables ({tables.length})</span>
            </div>
            <div className="space-y-1">
              {tables.map((t) => {
                const active = t.name === selectedTable;
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setSelectedTable(t.name)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                      active
                        ? "bg-amber-500/15 font-semibold text-amber-200 border border-amber-500/40"
                        : "text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <TableIcon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      <span className="truncate font-mono">{t.name}</span>
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-zinc-500">
                      {t.rowCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Table Viewer */}
        <main className="min-w-0 flex-1 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-300">
              {error}
            </div>
          )}

          {tableData && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-4 py-3">
                <div>
                  <h2 className="font-mono text-sm font-semibold text-zinc-100">
                    {tableData.table}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Showing {filteredRows.length} of {tableData.totalRows} rows
                    (max 200) · {tableData.columns.length} columns
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="search"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Filter rows..."
                    className="h-9 w-full rounded-xl border border-zinc-800 bg-zinc-950 pr-3 pl-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/30">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-900/80">
                      {tableData.columns.map((col) => (
                        <th
                          key={col}
                          className="whitespace-nowrap px-4 py-3 font-mono text-[11px] font-semibold text-zinc-300"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={Math.max(1, tableData.columns.length)}
                          className="px-4 py-10 text-center text-zinc-500"
                        >
                          No rows in this table yet.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className="transition hover:bg-zinc-900/60"
                        >
                          {tableData.columns.map((col) => {
                            const val = row[col];
                            return (
                              <td
                                key={col}
                                className="max-w-xs truncate px-4 py-2.5 font-mono text-[11px] text-zinc-300"
                                title={
                                  val === null ? "NULL" : String(val ?? "")
                                }
                              >
                                {val === null || val === undefined ? (
                                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-500">
                                    NULL
                                  </span>
                                ) : (
                                  String(val)
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
