"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, RotateCcw, Search, Sparkles } from "lucide-react";
import type { ProjectRow } from "@/lib/factory";

interface SearchTabProps {
  onTriggerReprint: (prefill: { duAn: string; cumChiTiet: string; tenFile: string }) => void;
}

const STATUS_FILTERS = [
  { key: "ALL", label: "Tất cả" },
  { key: "Chờ in", label: "Chờ in" },
  { key: "Đang in", label: "Đang in" },
  { key: "Hoàn thành", label: "Hoàn thành" },
  { key: "Báo lỗi", label: "Báo lỗi" },
  { key: "In bù", label: "In bù" },
  { key: "Chờ cắt", label: "Chờ cắt" },
];

function badgeClass(status: string) {
  const s = status.trim();
  if (s === "Hoàn thành") return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
  if (s === "Đang in") return "bg-amber-500/20 text-amber-300 border-amber-500/30";
  if (s === "Báo lỗi" || s === "Lỗi") return "bg-rose-500/20 text-rose-300 border-rose-500/30";
  if (s === "In bù") return "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30";
  if (s === "Chờ cắt") return "bg-violet-500/20 text-violet-300 border-violet-500/30";
  return "bg-sky-500/20 text-sky-300 border-sky-500/30";
}

export function SearchTab({ onTriggerReprint }: SearchTabProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [items, setItems] = useState<ProjectRow[]>([]);
  const [total, setTotal] = useState(0);
  const [canReprint, setCanReprint] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchSearch = useCallback(async (q: string, status: string) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (status && status !== "ALL") params.set("status", status);
      const res = await fetch(`/api/search?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tra cứu được dữ liệu");
      setItems(data.items || []);
      setTotal(data.total || 0);
      setCanReprint(Boolean(data.canReprint));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi kết nối");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchSearch(query, statusFilter);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, statusFilter, fetchSearch]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Tra cứu File & Dự án</h2>
            <p className="text-xs text-slate-400">
              Tìm nhanh file in, máy đang chạy, ngày giao và tạo phiếu In bù 1 chạm
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchSearch(query, statusFilter)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
            title="Làm mới"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập tên dự án, cụm chi tiết, tên file hoặc tên máy..."
            className="w-full rounded-xl border border-slate-700 bg-slate-950/90 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((chip) => {
            const active = statusFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setStatusFilter(chip.key)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "border-sky-400 bg-sky-500/20 text-sky-200"
                    : "border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between px-1 text-xs text-slate-400">
        <span>
          Hiển thị <strong className="text-slate-200">{items.length}</strong> /{" "}
          <strong className="text-slate-200">{total}</strong> file khớp
        </span>
        {loading && (
          <span className="inline-flex items-center gap-1 text-sky-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang tải...
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {items.map((item) => {
          const isCompleted = item.trangThai.trim() === "Hoàn thành";
          return (
            <div
              key={`${item.rowNum}-${item.tenFile}`}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-sky-300">
                    {item.duAn || "Chưa rõ dự án"} • {item.cumChiTiet || "Chung"}
                  </div>
                  <div className="break-words text-sm font-semibold text-white">
                    {item.tenFile || "(Không tên file)"}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeClass(
                    item.trangThai
                  )}`}
                >
                  {item.trangThai || "Chưa rõ"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-400">
                <div>
                  Máy in: <span className="text-slate-200">{item.mayIn || "—"}</span>
                </div>
                <div>
                  Cắt: <span className="text-slate-200">{item.nvCat || "—"}</span>
                </div>
                <div>
                  Giao hàng: <span className="text-slate-200">{item.ngayGiaoHang || "—"}</span>
                </div>
                <div>
                  Chiều cao: <span className="text-slate-200">{item.chieuCaoCat || "—"}</span>
                </div>
              </div>

              {item.ghiChu && (
                <div className="rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-300">
                  Ghi chú: {item.ghiChu}
                </div>
              )}

              {isCompleted && canReprint && (
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onTriggerReprint({
                        duAn: item.duAn,
                        cumChiTiet: item.cumChiTiet,
                        tenFile: item.tenFile,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 px-3 py-1.5 text-xs font-medium text-fuchsia-200 hover:bg-fuchsia-500/25"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    In bù (Sau BG)
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {!loading && items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-4 py-10 text-center text-sm text-slate-400">
            <Sparkles className="mx-auto mb-2 h-6 w-6 text-slate-500" />
            Không tìm thấy file nào khớp điều kiện lọc.
          </div>
        )}
      </div>
    </div>
  );
}
