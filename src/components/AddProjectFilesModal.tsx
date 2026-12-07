"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { ProjectRow } from "@/lib/factory";

interface AddProjectFilesModalProps {
  open: boolean;
  projectFiles: ProjectRow[];
  projectNames: string[];
  defaultDuAn?: string;
  defaultCum?: string;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
}

const NEW_OPTION = "__NEW__";

function formatDateDdMmYyyy(isoDate: string): string {
  const trimmed = isoDate.trim();
  if (!trimmed) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function AddProjectFilesModal({
  open,
  projectFiles,
  projectNames,
  defaultDuAn,
  defaultCum,
  onClose,
  onSuccess,
}: AddProjectFilesModalProps) {
  const [selectedDuAn, setSelectedDuAn] = useState<string>(NEW_OPTION);
  const [newDuAn, setNewDuAn] = useState("");
  const [selectedStatue, setSelectedStatue] = useState<string>(NEW_OPTION);
  const [newStatue, setNewStatue] = useState("");
  const [filesText, setFilesText] = useState("");
  const [ngayGiaoIso, setNgayGiaoIso] = useState("");
  const [copies, setCopies] = useState("1");
  const [ghiChu, setGhiChu] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const sortedProjects = useMemo(() => {
    const names = new Set<string>();
    for (const p of projectNames) {
      if (p && p.trim()) names.add(p.trim());
    }
    for (const row of projectFiles) {
      if (row.duAn && row.duAn.trim()) names.add(row.duAn.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, "vi"));
  }, [projectNames, projectFiles]);

  const statuesForProject = useMemo(() => {
    if (!selectedDuAn || selectedDuAn === NEW_OPTION) return [];
    const set = new Set<string>();
    for (const row of projectFiles) {
      if (row.duAn === selectedDuAn && row.cumChiTiet && row.cumChiTiet.trim()) {
        set.add(row.cumChiTiet.trim());
      }
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, "vi", { numeric: true })
    );
  }, [projectFiles, selectedDuAn]);

  useEffect(() => {
    if (!open) return;
    const initDuAn =
      defaultDuAn && sortedProjects.includes(defaultDuAn)
        ? defaultDuAn
        : sortedProjects[0] || NEW_OPTION;

    const initStatues =
      initDuAn !== NEW_OPTION
        ? Array.from(
            new Set(
              projectFiles
                .filter((p) => p.duAn === initDuAn && p.cumChiTiet?.trim())
                .map((p) => p.cumChiTiet.trim())
            )
          ).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
        : [];

    const initStat =
      defaultCum && initStatues.includes(defaultCum)
        ? defaultCum
        : initStatues[0] || NEW_OPTION;

    setSelectedDuAn(initDuAn);
    setSelectedStatue(initStat);
    setNewDuAn("");
    setNewStatue("");
    setFilesText("");
    setNgayGiaoIso("");
    setCopies("1");
    setGhiChu("");
    setErr(null);
    // Intentionally only reset when modal opens or defaults change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultDuAn, defaultCum]);

  if (!open) return null;

  function handleProjectChange(val: string) {
    setSelectedDuAn(val);
    setNewDuAn("");
    if (val === NEW_OPTION) {
      setSelectedStatue(NEW_OPTION);
      setNewStatue("");
      return;
    }
    const nextStatues = Array.from(
      new Set(
        projectFiles
          .filter((p) => p.duAn === val && p.cumChiTiet?.trim())
          .map((p) => p.cumChiTiet.trim())
      )
    ).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
    setSelectedStatue(nextStatues[0] || NEW_OPTION);
    setNewStatue("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const finalDuAn = (
      selectedDuAn === NEW_OPTION ? newDuAn : selectedDuAn
    ).trim();
    const finalCum = (
      selectedStatue === NEW_OPTION ? newStatue : selectedStatue
    ).trim();

    if (!finalDuAn) {
      setErr("Vui lòng chọn hoặc nhập Tên Dự án");
      return;
    }
    if (!finalCum) {
      setErr("Vui lòng chọn hoặc nhập Tên tượng");
      return;
    }
    if (!filesText.trim()) {
      setErr("Vui lòng nhập ít nhất 1 Tên File");
      return;
    }

    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          duAn: finalDuAn,
          cumChiTiet: finalCum,
          filesText,
          ngayGiaoHang: formatDateDdMmYyyy(ngayGiaoIso),
          soBanNhanBan: Number(copies || 1),
          ghiChu,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Không tạo được file");
      }
      onClose();
      await onSuccess(json.message || "Đã thêm file vào Dự án");
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : "Lỗi kết nối máy chủ"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
          <h3 className="text-base font-extrabold text-slate-900">
            Thêm Dự án / Nhập nhiều File
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 p-2 text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {err && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Dự án dropdown */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Dự án *
            </label>
            <select
              value={selectedDuAn}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {sortedProjects.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
              <option value={NEW_OPTION}>+ Thêm dự án mới...</option>
            </select>
            {selectedDuAn === NEW_OPTION && (
              <input
                type="text"
                required
                value={newDuAn}
                onChange={(e) => setNewDuAn(e.target.value)}
                placeholder="Nhập tên Dự án mới..."
                className="mt-2 w-full rounded-xl border border-blue-300 bg-blue-50/40 px-3 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            )}
          </div>

          {/* Tên tượng dropdown */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Tên tượng *
            </label>
            <select
              value={selectedStatue}
              onChange={(e) => {
                setSelectedStatue(e.target.value);
                if (e.target.value !== NEW_OPTION) setNewStatue("");
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {statuesForProject.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value={NEW_OPTION}>+ Thêm tên tượng mới...</option>
            </select>
            {selectedStatue === NEW_OPTION && (
              <input
                type="text"
                required
                value={newStatue}
                onChange={(e) => setNewStatue(e.target.value)}
                placeholder="Nhập tên tượng mới..."
                className="mt-2 w-full rounded-xl border border-blue-300 bg-blue-50/40 px-3 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            )}
          </div>

          {/* Danh sách File */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Danh sách File (nhập nhiều, mỗi dòng 1 file) *
            </label>
            <textarea
              rows={5}
              required
              value={filesText}
              onChange={(e) => setFilesText(e.target.value)}
              placeholder={"FILE_001\nFILE_002\nFILE_003"}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Ngày giao hàng + Số bản nhân bản */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Ngày giao hàng
              </label>
              <input
                type="date"
                value={ngayGiaoIso}
                onChange={(e) => setNgayGiaoIso(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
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
                value={copies}
                onChange={(e) => setCopies(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Ghi chú */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Ghi chú
            </label>
            <input
              type="text"
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              placeholder="Ghi chú (tuỳ chọn)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white shadow-sm active:bg-blue-700 disabled:opacity-60"
          >
            {busy ? "Đang ghi lên Google Sheet..." : "Lưu lên Google Sheet"}
          </button>
        </form>
      </div>
    </div>
  );
}
