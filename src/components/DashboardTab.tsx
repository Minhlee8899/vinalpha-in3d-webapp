"use client";

import { useState } from "react";
import {
  QrCode,
  Printer,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  Package,
  PackageCheck,
  Scissors,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Layers,
  ShieldAlert,
  Sparkles,
  BarChart3,
} from "lucide-react";
import type {
  ClusterOverviewRow,
  ErrorGroupRow,
  PlasticOverviewStats,
  ProjectClusterRow,
} from "@/lib/factory";
import type { FactoryAiInsights } from "@/lib/ai-analytics";

export interface DashboardStats {
  machineCounts: {
    total: number;
    printing: number;
    maintenance: number;
    error: number;
    idle: number;
  };
  projects: Array<{
    duAn: string;
    totalFiles: number;
    htFiles: number;
    bgFiles: number;
    ingFiles: number;
    waitFiles: number;
    pctHtFile: number;
    pctBgFile: number;
    pctIngFile: number;
    pctWaitFile: number;
    mauDat: number;
    mauChoBG: number;
    mauLoi: number;
    pctLoiDA: number;
    pctBgDA: number;
    pctDatDA: number;
    klDatKg: number;
    klChoBgKg: number;
    klLoiKg: number;
    klTongKg: number;
    klDatBgKg: number;
    pctLoiKg: number;
    pctDatKg: number;
    nhuaCapKg: number;
    nhuaConKg: number;
    clusters?: ProjectClusterRow[];
  }>;
  factoryFileTotals: {
    hoanThanh: number;
    dangIn: number;
    choBanGiao: number;
    chuaIn: number;
    choCat: number;
  };
  clusterOverview?: ClusterOverviewRow[];
  errorGroups?: ErrorGroupRow[];
  openErrorsCount: number;
  openMaintenanceCount?: number;
  lowStockCount: number;
  reprintCount: number;
  totalsKg: {
    datKg: number;
    choBgKg: number;
    loiKg: number;
    tongKg: number;
  };
  plasticOverview?: PlasticOverviewStats;
}

export function DashboardTab({
  stats,
  aiInsights,
  showAiAlerts = false,
  sectionMode = "all",
  onOpenQr,
  onOpenAi,
  onNavigate,
  onSelectStatue,
}: {
  stats: DashboardStats | null;
  aiInsights?: FactoryAiInsights | null;
  showAiAlerts?: boolean;
  sectionMode?: "all" | "projects" | "errors";
  onOpenQr: () => void;
  onOpenAi?: () => void;
  onNavigate: (
    tab: "machines" | "handover" | "search" | "admin" | "reports",
    sub?: string
  ) => void;
  onSelectStatue?: (target: { duAn: string; cumChiTiet: string }) => void;
}) {
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});

  if (!stats) {
    return (
      <div className="p-6 text-center text-sm font-medium text-slate-500">
        Đang tải dữ liệu Dashboard...
      </div>
    );
  }

  const { machineCounts: mc, projects, factoryFileTotals: ft, totalsKg } = stats;
  const oee = mc.total > 0 ? Math.round((mc.printing * 100) / mc.total) : 0;

  return (
    <div className="space-y-4 p-3 pb-24">
      {sectionMode === "all" && (
        <>
      {/* Nút Quét QR 1 chạm */}
      <button
        onClick={onOpenQr}
        className="flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-slate-900 to-blue-900 px-4 py-3.5 text-left text-white shadow-md active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
            <QrCode className="h-6 w-6" />
          </div>
          <div>
            <div className="text-sm font-extrabold">Quét QR Máy In 3D</div>
            <div className="text-xs text-slate-300">
              Quét tem trên máy để bắt đầu / hoàn thành / báo lỗi ngay
            </div>
          </div>
        </div>
        <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold">
          Mở camera
        </span>
      </button>

      {showAiAlerts && onOpenAi && aiInsights && (
        <button
          type="button"
          onClick={onOpenAi}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50 px-3.5 py-2.5 text-left shadow-sm active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-violet-950">
                Trợ lý AI Xưởng • Phân tích &amp; Hỏi đáp
              </div>
              <div className="truncate text-[11px] font-semibold text-violet-800">
                {aiInsights.chronicMachines.length} máy cần soi lỗi •{" "}
                {aiInsights.summaryStats.plasticAlertCount} cảnh báo nhựa •{" "}
                {aiInsights.dispatchSuggestions.length} gợi ý chạy máy
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-bold text-white">
            Mở AI
          </span>
        </button>
      )}

      {/* 1. Tình trạng 134 máy */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">
            1. Tình trạng Máy in ({mc.total} máy)
          </h2>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
            Hiệu suất: {oee}%
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          <button
            onClick={() => onNavigate("machines", "Đang in")}
            className="rounded-xl border border-blue-100 bg-blue-50/70 p-2 text-center active:bg-blue-100"
          >
            <Printer className="mx-auto mb-1 h-4 w-4 text-blue-600" />
            <div className="text-lg font-extrabold text-blue-700">{mc.printing}</div>
            <div className="text-[11px] font-semibold text-slate-600">Đang in</div>
          </button>
          <button
            onClick={() => onNavigate("admin", "maintenance")}
            className="rounded-xl border border-amber-100 bg-amber-50/70 p-2 text-center active:bg-amber-100"
          >
            <Wrench className="mx-auto mb-1 h-4 w-4 text-amber-600" />
            <div className="text-lg font-extrabold text-amber-700">{mc.maintenance}</div>
            <div className="text-[11px] font-semibold text-slate-600">Bảo trì / BD</div>
          </button>
          <button
            onClick={() => onNavigate("admin", "errors")}
            className="rounded-xl border border-red-100 bg-red-50/70 p-2 text-center active:bg-red-100"
          >
            <AlertTriangle className="mx-auto mb-1 h-4 w-4 text-red-600" />
            <div className="text-lg font-extrabold text-red-700">{mc.error}</div>
            <div className="text-[11px] font-semibold text-slate-600">Máy lỗi</div>
          </button>
          <button
            onClick={() => onNavigate("machines", "Rảnh")}
            className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-2 text-center active:bg-emerald-100"
          >
            <CheckCircle2 className="mx-auto mb-1 h-4 w-4 text-emerald-600" />
            <div className="text-lg font-extrabold text-emerald-700">{mc.idle}</div>
            <div className="text-[11px] font-semibold text-slate-600">Đang rảnh</div>
          </button>
        </div>
      </section>

      {/* Lối tắt xử lý nhanh */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={() => onNavigate("handover", "bg")}
          className="flex flex-col items-start rounded-2xl border border-orange-200 bg-white p-3 text-left shadow-sm active:bg-orange-50"
        >
          <PackageCheck className="mb-1 h-4 w-4 text-orange-600" />
          <div className="text-lg font-extrabold text-orange-600">{ft.choBanGiao}</div>
          <div className="text-[11px] font-bold text-slate-700">Chờ bàn giao</div>
        </button>
        <button
          onClick={() => onNavigate("handover", "slice")}
          className="flex flex-col items-start rounded-2xl border border-purple-200 bg-white p-3 text-left shadow-sm active:bg-purple-50"
        >
          <Scissors className="mb-1 h-4 w-4 text-purple-600" />
          <div className="text-lg font-extrabold text-purple-700">{ft.choCat}</div>
          <div className="text-[11px] font-bold text-slate-700">File cần cắt</div>
        </button>
        <button
          onClick={() => onNavigate("handover", "reprint")}
          className="flex flex-col items-start rounded-2xl border border-sky-200 bg-white p-3 text-left shadow-sm active:bg-sky-50"
        >
          <RefreshCw className="mb-1 h-4 w-4 text-sky-600" />
          <div className="text-lg font-extrabold text-sky-700">{stats.reprintCount}</div>
          <div className="text-[11px] font-bold text-slate-700">In bù Sau BG</div>
        </button>
      </div>

      {/* 2 ô vuông tổng quan nhựa kho & toàn xưởng */}
      {stats.plasticOverview && (() => {
        const po = stats.plasticOverview;
        const nonZeroItems = po.warehouseItems.filter((it) => it.tonKg !== 0);
        const warehouseSubText =
          nonZeroItems.length > 0
            ? nonZeroItems
                .slice(0, 2)
                .map((it) => `${it.maVt}: ${it.tonKg.toLocaleString("vi-VN")} ${it.donVi}`)
                .join(" • ")
            : `Tổng nguồn nhập: ${po.totalWarehouseSupplyKg.toLocaleString("vi-VN")} Kg`;
        return (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("admin", "inventory_tx")}
              className="flex flex-col justify-between rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/90 to-white p-3 text-left shadow-sm active:bg-teal-100/70"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-teal-800">
                <Package className="h-4 w-4 shrink-0 text-teal-600" />
                <span className="leading-tight">Trong kho còn (Chưa chia DA)</span>
              </div>
              <div className="mt-2 text-2xl font-extrabold tracking-tight text-teal-900">
                {po.warehouseRemainingKg.toLocaleString("vi-VN")}{" "}
                <span className="text-sm font-bold text-teal-700">Kg</span>
              </div>
              <div className="mt-1 truncate text-[10px] font-medium text-slate-600">
                {warehouseSubText}
              </div>
              <div className="mt-1.5 text-[10px] font-bold text-teal-700">
                Bấm xem kho / Nhập nhựa →
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("admin", "inventory")}
              className="flex flex-col justify-between rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/90 to-white p-3 text-left shadow-sm active:bg-indigo-100/70"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-800">
                <Layers className="h-4 w-4 shrink-0 text-indigo-600" />
                <span className="leading-tight">Tổng còn lại cả xưởng</span>
              </div>
              <div className="mt-2 text-2xl font-extrabold tracking-tight text-indigo-900">
                {po.factoryTotalRemainingKg.toLocaleString("vi-VN")}{" "}
                <span className="text-sm font-bold text-indigo-700">Kg</span>
              </div>
              <div className="mt-1 text-[10px] font-semibold text-slate-700">
                Kho: {po.warehouseRemainingKg.toLocaleString("vi-VN")} Kg + DA còn:{" "}
                {po.projectsRemainingKg.toLocaleString("vi-VN")} Kg
              </div>
              <div className="mt-1 text-[10px] text-slate-500">
                Đã chia DA: {po.totalIssuedToProjectsKg.toLocaleString("vi-VN")} Kg • Đã in:{" "}
                {po.totalWeighedUsedKg.toLocaleString("vi-VN")} Kg
              </div>
            </button>
          </div>
        );
      })()}
        </>
      )}

      {(sectionMode === "all" || sectionMode === "projects") && (
      /* 2. Thẻ tiến độ từng Dự án (3 thanh + Chi tiết Cụm dự án) */
      <section className="space-y-3">
        <h2 className="px-0.5 text-sm font-extrabold text-slate-900">
          2. Tiến độ &amp; Nhựa theo Dự án
        </h2>
        {projects.map((p) => {
          const isExpanded = Boolean(expandedProjects[p.duAn]);
          const clusters = p.clusters || [];
          return (
            <div
              key={p.duAn}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
            >
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="text-base font-extrabold text-slate-900">{p.duAn}</h3>
                <span className="shrink-0 text-xs font-extrabold text-emerald-600">
                  HT: {p.pctHtFile}%{p.bgFiles > 0 ? ` • Chờ BG: ${p.pctBgFile}%` : ""}
                </span>
              </div>

              {/* Thanh 1: Tiến độ file */}
              <div className="mb-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700">Tiến độ file</span>
                  <span className="text-slate-600">
                    HT {p.htFiles} ({p.pctHtFile}%) • BG {p.bgFiles} ({p.pctBgFile}%) • In{" "}
                    {p.ingFiles} ({p.pctIngFile}%) • Chưa {p.waitFiles} ({p.pctWaitFile}%)
                  </span>
                </div>
                <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200">
                  {p.pctHtFile > 0 && (
                    <div style={{ width: `${p.pctHtFile}%` }} className="bg-emerald-500" />
                  )}
                  {p.pctBgFile > 0 && (
                    <div style={{ width: `${p.pctBgFile}%` }} className="bg-orange-500" />
                  )}
                  {p.pctIngFile > 0 && (
                    <div style={{ width: `${p.pctIngFile}%` }} className="bg-yellow-400" />
                  )}
                </div>
              </div>

              {/* Thanh 2: Tỷ lệ lỗi / Dự án */}
              <div className="mb-3 border-t border-slate-100 pt-2.5">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700">Tỷ lệ lỗi / Dự án</span>
                  <span className="font-semibold text-red-600">
                    Lỗi: {p.pctLoiDA}% ({p.mauLoi}/{p.totalFiles}) • Chờ BG: {p.pctBgDA}% (
                    {p.mauChoBG}) • HT: {p.pctDatDA}% ({p.mauDat})
                  </span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
                  {p.pctLoiDA > 0 && (
                    <div
                      style={{ width: `${Math.min(100, p.pctLoiDA)}%` }}
                      className="bg-red-500"
                    />
                  )}
                  {p.pctBgDA > 0 && (
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100 - p.pctLoiDA, p.pctBgDA))}%`,
                      }}
                      className="bg-orange-500"
                    />
                  )}
                  {p.pctDatDA > 0 && (
                    <div
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100 - p.pctLoiDA - p.pctBgDA, p.pctDatDA)
                        )}%`,
                      }}
                      className="bg-sky-500"
                    />
                  )}
                </div>
              </div>

              {/* Thanh 3: Nhựa in (Kg) */}
              <div className="mb-2.5 border-t border-slate-100 pt-2.5">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700">Nhựa in (Kg)</span>
                  <span className="font-semibold text-slate-800">
                    Lỗi: {p.klLoiKg} Kg ({p.pctLoiKg}%) • Đạt: {p.klDatBgKg} Kg ({p.pctDatKg}%) • Tổng:{" "}
                    {p.klTongKg} Kg
                  </span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
                  {p.klTongKg > 0 && (
                    <>
                      <div style={{ width: `${p.pctLoiKg}%` }} className="bg-red-500" />
                      <div style={{ width: `${p.pctDatKg}%` }} className="bg-emerald-500" />
                    </>
                  )}
                </div>
              </div>

              {/* Khung số liệu 3 dòng */}
              <div className="space-y-0.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px]">
                <div className="text-slate-700">
                  HT: <b>{p.mauDat}</b> | Chờ BG: <b>{p.mauChoBG}</b> | Lỗi:{" "}
                  <b>{p.mauLoi}</b> | Tổng file: <b>{p.totalFiles}</b>
                </div>
                <div className="font-bold text-slate-900">
                  KL HT: {p.klDatKg} Kg | Chờ BG: {p.klChoBgKg} Kg | Lỗi: {p.klLoiKg} Kg |
                  Tổng: {p.klTongKg} Kg
                </div>
                <div className="font-semibold text-sky-700">
                  Nhựa cấp: {p.nhuaCapKg.toLocaleString("vi-VN")} Kg | Còn lại:{" "}
                  {p.nhuaConKg.toLocaleString("vi-VN")} Kg | Lỗi Kg: {p.pctLoiKg}%
                </div>
              </div>

              {/* Nút mở rộng Chi tiết Cụm dự án */}
              {clusters.length > 0 && (
                <div className="mt-2.5 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedProjects((prev) => ({ ...prev, [p.duAn]: !isExpanded }))
                    }
                    className="flex w-full items-center justify-between text-xs font-bold text-blue-700"
                  >
                    <span>Chi tiết theo Cụm chi tiết ({clusters.length} cụm)</span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="mt-2 space-y-1.5">
                      <div className="text-[10px] font-semibold text-indigo-700">
                        Bấm vào từng tượng để xem đủ 8 chỉ số (KL slice, nhựa giao, tiến độ, đạt/lỗi, còn thừa)
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-1 pr-2 font-bold">Tượng / Cụm CT</th>
                              <th className="py-1 px-1.5 text-right font-bold">HT/Tổng</th>
                              <th className="py-1 px-1.5 text-right font-bold">%HT</th>
                              <th className="py-1 px-1.5 text-right font-bold">Lỗi</th>
                              <th className="py-1 pl-1.5 text-right font-bold">KL Đạt</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {clusters.map((c) => (
                              <tr
                                key={c.cumChiTiet}
                                onClick={() =>
                                  onSelectStatue?.({
                                    duAn: p.duAn,
                                    cumChiTiet: c.cumChiTiet,
                                  })
                                }
                                className="cursor-pointer text-slate-700 transition-colors hover:bg-indigo-50/70 active:bg-indigo-100"
                              >
                                <td className="py-2 pr-2 font-bold text-blue-700">
                                  <span className="inline-flex items-center gap-1">
                                    <span>{c.cumChiTiet}</span>
                                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                                  </span>
                                </td>
                                <td className="py-2 px-1.5 text-right">
                                  {c.htFiles}/{c.totalFiles}
                                </td>
                                <td className="py-2 px-1.5 text-right font-bold text-emerald-700">
                                  {c.pctHt}%
                                </td>
                                <td className="py-2 px-1.5 text-right font-semibold text-red-600">
                                  {c.errorRuns} ({c.pctLoi}%)
                                </td>
                                <td className="py-2 pl-1.5 text-right font-semibold">
                                  {c.klDatKg}kg
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
      )}

      {sectionMode === "all" && (
        <>
      {/* 3. Tổng xưởng */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <h2 className="mb-2 text-sm font-extrabold text-slate-900">
          3. Tổng khối lượng &amp; Trạng thái xưởng
        </h2>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-slate-50 p-2.5">
            <div className="text-slate-500">KL Hoàn thành / Chờ BG</div>
            <div className="mt-0.5 font-extrabold text-emerald-700">
              {totalsKg.datKg} Kg / {totalsKg.choBgKg} Kg
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5">
            <div className="text-slate-500">KL Nhựa lỗi / Tổng đã in</div>
            <div className="mt-0.5 font-extrabold text-red-600">
              {totalsKg.loiKg} Kg / {totalsKg.tongKg} Kg
            </div>
          </div>
          <button
            onClick={() => onNavigate("admin", "errors")}
            className="rounded-xl bg-slate-50 p-2.5 text-left active:bg-slate-100"
          >
            <div className="text-slate-500">Máy lỗi chờ sửa</div>
            <div className="mt-0.5 font-extrabold text-slate-900">
              {stats.openErrorsCount} phiếu
            </div>
          </button>
          <button
            onClick={() => onNavigate("admin", "inventory")}
            className="rounded-xl bg-slate-50 p-2.5 text-left active:bg-slate-100"
          >
            <div className="text-slate-500">Vật tư sắp hết</div>
            <div className="mt-0.5 font-extrabold text-amber-700">
              {stats.lowStockCount} loại
            </div>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate("admin", "inventory_tx")}
          className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-left shadow-sm active:bg-emerald-100"
        >
          <div>
            <div className="text-xs font-extrabold text-emerald-950">
              Lấy nhựa lắp máy &amp; Nhựa Cụm tượng
            </div>
            <div className="text-[11px] text-emerald-700">
              Xem số cuộn/ngày &amp; số Kg còn lại từng tượng
            </div>
          </div>
          <span className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
            Mở
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("reports", "daily")}
          className="flex items-center justify-between rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-left shadow-sm active:bg-blue-100"
        >
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 shrink-0 text-blue-700" />
            <div>
              <div className="text-xs font-extrabold text-blue-900">
                Xem Báo cáo chi tiết (Ngày &amp; Ca)
              </div>
              <div className="text-[11px] text-blue-700">
                Dự án • Nhóm lỗi • Tồn kho
              </div>
            </div>
          </div>
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white">
            Mở
          </span>
        </button>
      </div>
        </>
      )}

      {(sectionMode === "all" || sectionMode === "errors") && (
        <>
      {/* 4. Tổng quan 6 Cụm máy (AppSheet Tổng quan Cụm parity) */}
      {stats.clusterOverview && stats.clusterOverview.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="mb-2 flex items-center gap-1.5">
            <Layers className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-extrabold text-slate-900">
              4. Tổng quan 6 Cụm máy (A, B, C, D, E, IEMAI)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 pr-2 font-bold">Cụm</th>
                  <th className="py-1.5 px-1.5 text-right font-bold">In/Tổng</th>
                  <th className="py-1.5 px-1.5 text-right font-bold">Lỗi/BT</th>
                  <th className="py-1.5 px-1.5 text-right font-bold">% Lỗi lượt</th>
                  <th className="py-1.5 pl-1.5 font-bold">Máy lỗi nhiều</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.clusterOverview.map((co) => (
                  <tr key={co.cum} className="text-slate-700">
                    <td className="py-1.5 pr-2 font-bold text-slate-900">{co.cum}</td>
                    <td className="py-1.5 px-1.5 text-right">
                      <span className="font-bold text-blue-700">{co.printing}</span>/{co.total}
                    </td>
                    <td className="py-1.5 px-1.5 text-right font-semibold">
                      <span className="text-red-600">{co.error}</span>
                      <span className="text-slate-400">/</span>
                      <span className="text-amber-700">{co.maintenance}</span>
                    </td>
                    <td className="py-1.5 px-1.5 text-right font-bold">
                      {co.pctLoi}%
                    </td>
                    <td className="py-1.5 pl-1.5 text-slate-600">{co.topErrorMachine}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. Thống kê Nhóm lỗi (AppSheet Báo cáo Nhóm lỗi parity) */}
      {stats.errorGroups && stats.errorGroups.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="mb-2 flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-red-600" />
            <h2 className="text-sm font-extrabold text-slate-900">
              5. Thống kê Nhóm lỗi
            </h2>
          </div>
          <div className="space-y-2">
            {stats.errorGroups.map((g) => (
              <div key={g.nhomLoi} className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{g.nhomLoi}</span>
                  <span className="font-extrabold text-red-600">
                    {g.total} lượt ({g.pct}%)
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  A: {g.byCluster["Cụm A"]} • B: {g.byCluster["Cụm B"]} • C:{" "}
                  {g.byCluster["Cụm C"]} • D: {g.byCluster["Cụm D"]} • E:{" "}
                  {g.byCluster["Cụm E"] ?? 0} • IEMAI: {g.byCluster.IEMAI}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
        </>
      )}
    </div>
  );
}
