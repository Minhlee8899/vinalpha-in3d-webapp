"use client";

import { useMemo, useState } from "react";
import { Plus, RotateCcw, Search, Sparkles, X } from "lucide-react";
import type { ProjectRow } from "@/lib/factory";

interface SearchTabProps {
  projectFiles: ProjectRow[];
  projectNames: string[];
  canManage: boolean;
  canSlice: boolean;
  onTriggerReprint: (prefill: {
    duAn: string;
    cumChiTiet: string;
    tenFile: string;
  }) => void;
  onAfterMutate: () => Promise<void>;
}

const STATUS_FILTERS = [
  { key: "ALL", label: "Tất cả" },
  { key: "Chờ in", label: "Chờ in" },
  { key: "Đang in", label: "Đang in" },
  { key: "Chờ bàn giao", label: "Chờ bàn giao" },
  { key: "Hoàn thành", label: "Hoàn thành" },
  { key: "Chờ in lại (Bỏ)", label: "Chờ in lại" },
  { key: "Chờ cắt", label: "Chờ cắt" },
  { key: "Đã cắt", label: "Đã cắt" },
];

function badgeClass(status: string) {
  const s = status.trim();
  if (s === "Hoàn thành") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (s === "Đang in") return "bg-blue-50 text-blue-700 border-blue-200";
  if (s === "Chờ bàn giao") return "bg-orange-50 text-orange-700 border-orange-200";
  if (s === "Chờ in lại (Bỏ)") return "bg-red-50 text-red-700 border-red-200";
  if (s === "Chờ cắt" || s === "Đã cắt")
    return "bg-purple-50 text-purple-700 border-purple-200";
  return "bg-sky-50 text-sky-700 border-sky-200";
}

export function SearchTab({
  projectFiles,
  projectNames,
  canManage,
  canSlice,
  onTriggerReprint,
  onAfterMutate,
}: SearchTabProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [projectFilter, setProjectFilter] = useState("ALL");

  // Batch add files modal
  const [showAdd, setShowAdd] = useState(false);
  const [addDuAn, setAddDuAn] = useState(projectNames[0] || "");
  const [addCum, setAddCum] = useState("");
  const [addFilesText, setAddFilesText] = useState("");
  const [addNgayGiao, setAddNgayGiao] = useState("");
  const [addCopies, setAddCopies] = useState("1");
  const [addGhiChu, setAddGhiChu] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projectFiles.filter((p) => {
      if (projectFilter !== "ALL" && p.duAn !== projectFilter) return false;
      if (statusFilter !== "ALL" && p.trangThai !== statusFilter) return false;
      if (q) {
        const hay = `${p.duAn} ${p.cumChiTiet} ${p.tenFile} ${p.mayIn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectFiles, projectFilter, statusFilter, query]);

  const displayed = filtered.slice(0, 120);

  async function handleBatchCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          duAn: addDuAn,
          cumChiTiet: addCum,
          filesText: addFilesText,
          ngayGiaoHang: addNgayGiao,
          soBanNhanBan: Number(addCopies || 1),
          ghiChu: addGhiChu,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Không thêm được file" });
      } else {
        setShowAdd(false);
        setAddFilesText("");
        setAddGhiChu("");
        setMsg({ type: "ok", text: json.message || "Đã thêm file vào Dự án" });
        await onAfterMutate();
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 p-3 pb-24">
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Tra cứu File &amp; Dự án ({projectFiles.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Tìm tức thì không độ trễ • Tạo phiếu In bù Sau BG 1 chạm
            </p>
          </div>
          {canSlice && (
            <button
              type="button"
              onClick={() => {
                if (!addDuAn && projectNames[0]) setAddDuAn(projectNames[0]);
                setShowAdd(true);
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-sm active:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm File
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nhập tên dự án, cụm, file hoặc máy in..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="max-w-[130px] rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Mọi Dự án</option>
            {projectNames.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {STATUS_FILTERS.map((chip) => {
            const active = statusFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setStatusFilter(chip.key)}
                className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                  active
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="flex items-center justify-between px-1 text-xs text-slate-500">
        <span>
          Hiển thị <strong className="text-slate-900">{displayed.length}</strong> /{" "}
          <strong className="text-slate-900">{filtered.length}</strong> file khớp
        </span>
      </div>

      <div className="space-y-2">
        {displayed.map((item) => {
          const isCompleted = item.trangThai.trim() === "Hoàn thành";
          return (
            <div
              key={`${item.rowNum}-${item.tenFile}`}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-blue-700">
                    {item.duAn || "Chưa rõ dự án"} • {item.cumChiTiet || "Chung"}
                  </div>
                  <div className="break-words text-sm font-extrabold text-slate-900">
                    {item.tenFile || "(Không tên file)"}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeClass(
                    item.trangThai
                  )}`}
                >
                  {item.trangThai || "Chưa rõ"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-500">
                <div>
                  Máy in: <span className="font-semibold text-slate-800">{item.mayIn || "—"}</span>
                </div>
                <div>
                  NV cắt: <span className="font-semibold text-slate-800">{item.nvCat || "—"}</span>
                </div>
                <div>
                  Giao hàng:{" "}
                  <span className="font-semibold text-slate-800">
                    {item.ngayGiaoHang || "—"}
                  </span>
                </div>
                <div>
                  Cao cắt:{" "}
                  <span className="font-semibold text-slate-800">
                    {item.chieuCaoCat || "—"}
                  </span>
                </div>
              </div>

              {item.ghiChu && (
                <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                  Ghi chú: {item.ghiChu}
                </div>
              )}

              {isCompleted && canManage && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onTriggerReprint({
                        duAn: item.duAn,
                        cumChiTiet: item.cumChiTiet,
                        tenFile: item.tenFile,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 active:bg-sky-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    In bù (Sau BG)
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {displayed.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
            <Sparkles className="mx-auto mb-2 h-6 w-6 text-slate-400" />
            Không tìm thấy file nào khớp điều kiện lọc.
          </div>
        )}
      </div>

      {/* Modal thêm file hàng loạt */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-base font-extrabold text-slate-900">
                Thêm File / Dự án hàng loạt
              </h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleBatchCreate} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Tên Dự án (chọn hoặc gõ dự án mới) *
                </label>
                <input
                  list="project-names-list"
                  required
                  value={addDuAn}
                  onChange={(e) => setAddDuAn(e.target.value)}
                  placeholder="VD: Điểm nhấn Quảng trường"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900"
                />
                <datalist id="project-names-list">
                  {projectNames.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Cụm chi tiết *
                </label>
                <input
                  type="text"
                  required
                  value={addCum}
                  onChange={(e) => setAddCum(e.target.value)}
                  placeholder="VD: CG.QT.DN.2"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Danh sách Tên File (mỗi dòng 1 file) *
                </label>
                <textarea
                  rows={5}
                  required
                  value={addFilesText}
                  onChange={(e) => setAddFilesText(e.target.value)}
                  placeholder={"FILE_001\nFILE_002\nFILE_003"}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Ngày giao hàng
                  </label>
                  <input
                    type="text"
                    value={addNgayGiao}
                    onChange={(e) => setAddNgayGiao(e.target.value)}
                    placeholder="VD: 15/12/2026"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số bản nhân bản
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={addCopies}
                    onChange={(e) => setAddCopies(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={addGhiChu}
                  onChange={(e) => setAddGhiChu(e.target.value)}
                  placeholder="Tuỳ chọn..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {busy ? "Đang ghi lên Google Sheet..." : "Lưu danh sách File"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
