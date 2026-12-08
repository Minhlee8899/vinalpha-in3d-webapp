"use client";

import { FolderOpen, Layers, X } from "lucide-react";
import type {
  ClusterPlasticBalance,
  ProjectClusterRow,
  ProjectRow,
} from "@/lib/factory";
import type { DashboardStats } from "./DashboardTab";

function fmtKg(val: number): string {
  const rounded = Math.round((val || 0) * 100) / 100;
  return rounded.toLocaleString("vi-VN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function resolveStatueSummary(params: {
  stats?: DashboardStats | null;
  duAn: string;
  cumChiTiet: string;
  projectFiles?: ProjectRow[];
  clusterPlasticBalances?: ClusterPlasticBalance[];
}): ProjectClusterRow {
  const normDuAn = params.duAn.trim().toLowerCase();
  const normCum = params.cumChiTiet.trim().toLowerCase();

  const projMatch = params.stats?.projects.find(
    (p) => p.duAn.trim().toLowerCase() === normDuAn
  );
  const clusterMatch = projMatch?.clusters?.find(
    (c) => c.cumChiTiet.trim().toLowerCase() === normCum
  );
  if (clusterMatch) return clusterMatch;

  const matchedRows = (params.projectFiles || []).filter(
    (p) =>
      p.duAn.trim().toLowerCase() === normDuAn &&
      p.cumChiTiet.trim().toLowerCase() === normCum &&
      p.trangThai !== "Yêu cầu dự án" &&
      p.trangThai !== "Cắt chờ in"
  );
  const realFiles = matchedRows.filter((f) => Boolean(f.tenFile));
  const htFiles = realFiles.filter((f) => f.trangThai === "Hoàn thành").length;
  const bgFiles = realFiles.filter((f) => f.trangThai === "Chờ bàn giao").length;
  const ingFiles = realFiles.filter((f) => f.trangThai === "Đang in").length;
  const waitFiles = Math.max(0, realFiles.length - htFiles - bgFiles - ingFiles);
  const klSliceGram = Number(
    realFiles.reduce((s, f) => s + (f.klSliceGram || 0), 0).toFixed(1)
  );
  const klSliceKg = Number((klSliceGram / 1000).toFixed(2));

  const bal = (params.clusterPlasticBalances || []).find(
    (b) =>
      b.duAn.trim().toLowerCase() === normDuAn &&
      b.cumChiTiet.trim().toLowerCase() === normCum
  );
  const nhuaGiaoKg = Number((bal?.allocatedKg || 0).toFixed(2));
  const nhuaDaLapKg = Number((bal?.mountedKg || 0).toFixed(2));
  const klLoiKg = Number((bal?.usedErrorKg || 0).toFixed(2));
  const klDatKg = Number((bal?.usedGoodKg || 0).toFixed(2));
  const nhuaConThuaKg = Number((nhuaGiaoKg - (klLoiKg + klDatKg)).toFixed(2));

  return {
    duAn: params.duAn.trim(),
    cumChiTiet: params.cumChiTiet.trim(),
    isAwaitingFiles: realFiles.length === 0 && matchedRows.length > 0,
    klSliceGram,
    klSliceKg,
    nhuaGiaoKg,
    nhuaDaLapKg,
    totalFiles: realFiles.length,
    htFiles,
    bgFiles,
    ingFiles,
    waitFiles,
    pctHt:
      realFiles.length > 0
        ? Math.round((100 * htFiles) / realFiles.length)
        : 0,
    totalRuns: 0,
    errorRuns: 0,
    pctLoi: 0,
    klLoiKg,
    klDatKg,
    klDatHoanThanhKg: klDatKg,
    klChoBgKg: 0,
    nhuaConThuaKg,
  };
}

export function StatueSummaryPanel({
  statue,
  compact = false,
  onOpenFiles,
}: {
  statue: ProjectClusterRow;
  compact?: boolean;
  onOpenFiles?: () => void;
}) {
  const pct = Math.min(100, Math.max(0, statue.pctHt || 0));
  const isOver = statue.nhuaConThuaKg < 0;
  const isWarn =
    statue.nhuaGiaoKg > 0 && statue.nhuaConThuaKg >= 0 && statue.nhuaConThuaKg <= 2;

  return (
    <div
      className={`rounded-2xl border border-indigo-200 bg-gradient-to-br from-white to-indigo-50/40 shadow-sm ${
        compact ? "p-3 space-y-2" : "p-3.5 space-y-2.5"
      }`}
    >
      {/* 1. Tên tượng */}
      <div className="flex items-start justify-between gap-2 border-b border-indigo-100 pb-2">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wide text-indigo-600">
            1. Tên tượng • {statue.duAn}
          </div>
          <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <Layers className="h-4 w-4 shrink-0 text-indigo-600" />
            <span className="truncate">{statue.cumChiTiet}</span>
          </div>
        </div>
        {onOpenFiles && (
          <button
            type="button"
            onClick={onOpenFiles}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 active:bg-blue-100"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Xem file
          </button>
        )}
      </div>

      {/* Items 2 → 7 ordered strictly per specification */}
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-3 text-xs">
        <div className="flex items-center justify-between gap-2 py-2">
          <span className="font-semibold text-slate-600">
            2. Khối lượng slice tổng của cả tượng
          </span>
          <span className="text-right font-extrabold text-indigo-700">
            {fmtKg(statue.klSliceKg)} Kg
            {statue.klSliceGram > 0 ? (
              <span className="ml-1 text-[10px] font-semibold text-slate-500">
                ({Math.round(statue.klSliceGram).toLocaleString("vi-VN")} g)
              </span>
            ) : (
              <span className="ml-1 text-[10px] font-normal text-slate-400">
                (Chưa nhập)
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 py-2">
          <span className="font-semibold text-slate-600">
            3. Khối lượng nhựa được giao
          </span>
          <span className="text-right font-extrabold text-sky-700">
            {fmtKg(statue.nhuaGiaoKg)} Kg
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 py-2">
          <span className="font-semibold text-slate-600">
            4. Hoàn thành / Tổng file
          </span>
          <span className="text-right font-extrabold text-slate-900">
            {statue.htFiles} / {statue.totalFiles} file
            {(statue.bgFiles > 0 || statue.ingFiles > 0) && (
              <span className="ml-1 text-[10px] font-semibold text-slate-500">
                (BG: {statue.bgFiles}, In: {statue.ingFiles})
              </span>
            )}
          </span>
        </div>

        <div className="py-2 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-600">5. % Hoàn thành</span>
            <span className="font-extrabold text-emerald-700">{pct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              style={{ width: `${pct}%` }}
              className="h-full bg-emerald-500 transition-all"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 py-2">
          <span className="font-semibold text-slate-600">6. Khối lượng lỗi</span>
          <span className="text-right font-extrabold text-red-600">
            {fmtKg(statue.klLoiKg)} Kg
            {statue.errorRuns > 0 && (
              <span className="ml-1 text-[10px] font-semibold text-red-400">
                ({statue.errorRuns} lượt)
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 py-2">
          <span className="font-semibold text-slate-600">7. Khối lượng đạt</span>
          <span className="text-right font-extrabold text-emerald-700">
            {fmtKg(statue.klDatKg)} Kg
            {statue.klChoBgKg > 0 && (
              <span className="ml-1 text-[10px] font-semibold text-slate-500">
                (Đạt: {fmtKg(statue.klDatHoanThanhKg)} + Chờ BG: {fmtKg(statue.klChoBgKg)})
              </span>
            )}
          </span>
        </div>

        {/* 8. Còn thừa / Tổng số kg được giao */}
        <div className="flex items-center justify-between gap-2 py-2.5">
          <div>
            <div className="font-bold text-slate-800">
              8. Còn thừa / Tổng số Kg được giao
            </div>
            <div className="text-[10px] text-slate-500">
              Đã in (Đạt + Lỗi): {fmtKg(statue.klDatKg + statue.klLoiKg)} Kg
              {statue.nhuaDaLapKg > 0
                ? ` • Đã lắp máy: ${fmtKg(statue.nhuaDaLapKg)} Kg`
                : ""}
            </div>
          </div>
          <span
            className={`shrink-0 rounded-xl px-2.5 py-1 text-right text-xs font-extrabold ${
              isOver
                ? "bg-red-100 text-red-700"
                : isWarn
                  ? "bg-amber-100 text-amber-800"
                  : statue.nhuaGiaoKg > 0
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-700"
            }`}
          >
            {fmtKg(statue.nhuaConThuaKg)} / {fmtKg(statue.nhuaGiaoKg)} Kg
          </span>
        </div>
      </div>
    </div>
  );
}

export function StatueSummaryModal({
  target,
  stats,
  projectFiles = [],
  clusterPlasticBalances = [],
  onClose,
  onOpenFiles,
}: {
  target: { duAn: string; cumChiTiet: string } | null;
  stats?: DashboardStats | null;
  projectFiles?: ProjectRow[];
  clusterPlasticBalances?: ClusterPlasticBalance[];
  onClose: () => void;
  onOpenFiles?: (target: { duAn: string; cumChiTiet: string }) => void;
}) {
  if (!target || !target.duAn || !target.cumChiTiet) return null;

  const statue = resolveStatueSummary({
    stats,
    duAn: target.duAn,
    cumChiTiet: target.cumChiTiet,
    projectFiles,
    clusterPlasticBalances,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">
            Thông tin Tổng hợp Tượng
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 p-2 text-slate-600 active:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <StatueSummaryPanel
          statue={statue}
          onOpenFiles={
            onOpenFiles
              ? () => {
                  onClose();
                  onOpenFiles(target);
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}
