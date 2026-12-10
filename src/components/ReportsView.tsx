"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FolderKanban,
  Layers,
  Package,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import type {
  ClusterPlasticBalance,
  DailyPlasticDay,
  DailyReportDay,
} from "@/lib/factory";
import type { DashboardStats } from "./DashboardTab";
import type { MaterialItem } from "./AdminTab";
import { SHIFT_LABELS, type ShiftName } from "@/lib/shift";

export type ReportSubTab = "daily" | "projects" | "errors" | "stock";

interface ReportsViewProps {
  activeTab: ReportSubTab;
  days: number;
  onChangeDays: (days: number) => void;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
  onChangeTab: (tab: ReportSubTab) => void;
  dailyReports: DailyReportDay[];
  dailyPlasticDays?: DailyPlasticDay[];
  clusterPlasticBalances?: ClusterPlasticBalance[];
  stats: DashboardStats | null;
  materials: MaterialItem[];
  onSelectStatue?: (target: { duAn: string; cumChiTiet: string }) => void;
}

export function ReportsView({
  activeTab,
  days,
  onChangeDays,
  onRefresh,
  refreshing,
  onChangeTab,
  dailyReports,
  dailyPlasticDays = [],
  clusterPlasticBalances = [],
  stats,
  materials,
  onSelectStatue,
}: ReportsViewProps) {
  const [expandedDay, setExpandedDay] = useState<string | null>(
    dailyReports[0]?.ngay || null
  );
  const [expandedProject, setExpandedProject] = useState<Record<string, boolean>>({});

  const chartDays = useMemo(
    () => [...dailyReports].slice(0, 10).reverse(),
    [dailyReports]
  );
  const maxChartKg = useMemo(
    () => Math.max(1, ...chartDays.map((d) => d.klTongKg)),
    [chartDays]
  );

  const lowStockCount = materials.filter((m) => m.sapHet).length;

  return (
    <div className="space-y-3 p-3 pb-24">
      {/* Top 4-tab bar matching AppSheet Reports */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {[
          { key: "daily" as ReportSubTab, label: "Ngày & Ca", icon: CalendarDays },
          { key: "projects" as ReportSubTab, label: "Dự án", icon: FolderKanban },
          { key: "errors" as ReportSubTab, label: "Nhóm lỗi", icon: ShieldAlert },
          { key: "stock" as ReportSubTab, label: "Tồn kho", icon: Package },
        ].map((t) => {
          const Icon = t.icon;
          const on = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onChangeTab(t.key)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-bold transition ${
                on
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50 active:bg-slate-100"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-2">
        {(activeTab === "daily" || activeTab === "stock") && (
          <select aria-label="Số ngày báo cáo" value={days}
            onChange={(event) => onChangeDays(Number(event.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold">
            <option value={7}>7 ngày gần nhất</option>
            <option value={30}>30 ngày gần nhất</option>
            <option value={45}>45 ngày gần nhất</option>
          </select>
        )}
        <button type="button" disabled={refreshing} onClick={() => void onRefresh()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-blue-700 disabled:opacity-50">
          <RefreshCw className={refreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          Cập nhật
        </button>
      </div>

      {/* TAB 1: BÁO CÁO NGÀY & CA */}
      {activeTab === "daily" && (
        <div className="space-y-3">
          <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-[11px] font-semibold text-blue-900">
            <b>Ngày sản xuất:</b> 07:00 hôm trước → 07:00 sáng hôm sau •{" "}
            <span className="text-blue-800">
              Ca 1 (07:00–16:00) • Ca 2 (15:00–23:30) • Ca 3 (23:00–07:00)
            </span>
          </div>

          {/* Mini Bar Chart (Chart_SanLuong) */}
          {chartDays.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <BarChart3 className="h-4 w-4 text-blue-600" />
                  Sản lượng &amp; Lỗi theo Ngày (Kg)
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Đạt
                  </span>
                  <span className="inline-flex items-center gap-1 text-red-600">
                    <span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> Lỗi
                  </span>
                </div>
              </div>

              <div className="flex h-36 items-end gap-1.5 border-b border-slate-200 pb-1.5 pt-3">
                {chartDays.map((d) => {
                  const datH = Math.round((d.klDatKg / maxChartKg) * 100);
                  const loiH = Math.round((d.klLoiKg / maxChartKg) * 100);
                  const shortLabel = d.ngay.slice(0, 5);
                  return (
                    <button
                      key={d.ngay}
                      type="button"
                      onClick={() => setExpandedDay(d.ngay)}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1 group"
                      title={`${d.ngay}: Đạt ${d.klDatKg}kg • Lỗi ${d.klLoiKg}kg`}
                    >
                      <span className="text-[9px] font-bold text-slate-500">
                        {d.klTongKg > 0 ? d.klTongKg.toFixed(1) : "0"}
                      </span>
                      <div className="flex w-full max-w-[26px] flex-1 flex-col justify-end overflow-hidden rounded-t-md bg-slate-100">
                        {loiH > 0 && (
                          <div
                            style={{ height: `${Math.max(4, loiH)}%` }}
                            className="w-full bg-red-500"
                          />
                        )}
                        {datH > 0 && (
                          <div
                            style={{ height: `${Math.max(4, datH)}%` }}
                            className="w-full bg-emerald-500"
                          />
                        )}
                      </div>
                      <span
                        className={`text-[9px] font-bold ${
                          expandedDay === d.ngay ? "text-blue-700" : "text-slate-500"
                        }`}
                      >
                        {shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Accordion list by Day -> Shift -> Cluster */}
          {dailyReports.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Chưa có dữ liệu báo cáo sản lượng theo ngày.
            </div>
          ) : (
            dailyReports.map((day) => {
              const isOpen = (expandedDay ?? dailyReports[0]?.ngay) === day.ngay;
              return (
                <div
                  key={day.ngay}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDay(isOpen ? "" : day.ngay)
                    }
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left active:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          Ngày SX {day.ngay}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                          Đạt {day.pctDat}%
                        </span>
                        {day.loi > 0 && (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                            Lỗi Kg {day.pctLoiKg}%
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">
                        <b className="text-slate-900">{day.total}</b> mẫu (✅{" "}
                        <b className="text-emerald-700">{day.dat}</b> [HT {day.ht} • BG{" "}
                        {day.choBg}] | ❌ <b className="text-red-600">{day.loi}</b>)
                      </div>
                      <div className="text-[11px] font-semibold text-slate-700">
                        KL: <span className="text-emerald-700">{day.klDatKg} Kg Đạt</span> •{" "}
                        <span className="text-red-600">{day.klLoiKg} Kg Lỗi</span> • Tổng{" "}
                        <b>{day.klTongKg} Kg</b>
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-100 bg-slate-50/70 p-3 space-y-3">
                      {day.shifts.map((sh) => (
                        <div
                          key={sh.shift}
                          className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 pb-1.5">
                            <span className="text-xs font-extrabold text-blue-700">
                              {SHIFT_LABELS[sh.shift as ShiftName] || sh.shift} ({sh.total} mẫu)
                            </span>
                            <span className="text-[11px] font-semibold text-slate-700">
                              Đạt {sh.dat} ({sh.klDatKg} Kg) • Lỗi {sh.loi} ({sh.klLoiKg} Kg) •{" "}
                              <b className="text-emerald-700">{sh.pctDat}%</b>
                            </span>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-[11px]">
                              <thead>
                                <tr className="border-b border-slate-200 text-slate-500">
                                  <th className="py-1 pr-2 font-bold">Cụm</th>
                                  <th className="py-1 px-1 text-right font-bold">Đạt/Tổng</th>
                                  <th className="py-1 px-1 text-right font-bold">Lỗi</th>
                                  <th className="py-1 px-1 text-right font-bold">KL Đạt</th>
                                  <th className="py-1 px-1 text-right font-bold">KL Lỗi</th>
                                  <th className="py-1 pl-1.5 font-bold">Máy lỗi cao nhất</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {sh.clusters.map((c) => (
                                  <tr key={c.label} className="text-slate-700">
                                    <td className="py-1.5 pr-2 font-bold text-slate-900">
                                      {c.label}
                                    </td>
                                    <td className="py-1.5 px-1 text-right">
                                      <b className="text-emerald-700">{c.dat}</b>/{c.total}
                                    </td>
                                    <td className="py-1.5 px-1 text-right font-semibold text-red-600">
                                      {c.loi}
                                    </td>
                                    <td className="py-1.5 px-1 text-right">
                                      {c.klDatKg}kg
                                    </td>
                                    <td className="py-1.5 px-1 text-right text-red-600">
                                      {c.klLoiKg}kg
                                    </td>
                                    <td className="py-1.5 pl-1.5 text-[10px] text-slate-500">
                                      {c.topErrorMachine}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: BÁO CÁO DỰ ÁN + BÁO CÁO CỤM DỰ ÁN */}
      {activeTab === "projects" && (
        <div className="space-y-3">
          {!stats || stats.projects.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Chưa có dữ liệu Báo cáo Dự án.
            </div>
          ) : (
            stats.projects.map((p) => {
              const isOpen = Boolean(expandedProject[p.duAn]);
              const clusters = p.clusters || [];
              return (
                <div
                  key={p.duAn}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {p.duAn}
                      </h3>
                      <div className="text-[11px] text-slate-500">
                        Tổng {p.totalFiles} file • {clusters.length} cụm tượng
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                      {p.pctHtFile}% HT
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
                    {p.pctHtFile > 0 && (
                      <div style={{ width: `${p.pctHtFile}%` }} className="bg-emerald-500" />
                    )}
                    {p.pctBgFile > 0 && (
                      <div style={{ width: `${p.pctBgFile}%` }} className="bg-orange-500" />
                    )}
                    {p.pctIngFile > 0 && (
                      <div style={{ width: `${p.pctIngFile}%` }} className="bg-blue-500" />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px]">
                    <div>
                      <span className="text-slate-500">Tiến độ File:</span>{" "}
                      <b>
                        HT {p.htFiles} • BG {p.bgFiles} • In {p.ingFiles} • Chờ {p.waitFiles}
                      </b>
                    </div>
                    <div>
                      <span className="text-slate-500">Lượt in / Lỗi:</span>{" "}
                      <b>
                        {p.mauDat + p.mauLoi} lượt •{" "}
                        <span className="text-red-600">
                          {p.mauLoi} lỗi ({p.pctLoiDA}%)
                        </span>
                      </b>
                    </div>
                    <div>
                      <span className="text-slate-500">Nhựa Đạt / Lỗi:</span>{" "}
                      <b>
                        <span className="text-emerald-700">{p.klDatBgKg} Kg</span> /{" "}
                        <span className="text-red-600">{p.klLoiKg} Kg</span>
                      </b>
                    </div>
                    <div>
                      <span className="text-slate-500">Nhựa cấp / Còn:</span>{" "}
                      <b className="text-sky-700">
                        {p.nhuaCapKg.toLocaleString("vi-VN")} Kg /{" "}
                        {p.nhuaConKg.toLocaleString("vi-VN")} Kg
                      </b>
                    </div>
                  </div>

                  {clusters.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedProject((prev) => ({
                            ...prev,
                            [p.duAn]: !isOpen,
                          }))
                        }
                        className="flex w-full items-center justify-between text-xs font-bold text-blue-700"
                      >
                        <span>Báo cáo Cụm dự án ({clusters.length} tên tượng)</span>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="mt-2 overflow-x-auto">
                          <table className="w-full text-left text-[11px]">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500">
                                <th className="py-1 pr-2 font-bold">Tên tượng</th>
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
                                  className="cursor-pointer text-slate-700 hover:bg-indigo-50/70 active:bg-indigo-100"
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
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: BÁO CÁO NHÓM LỖI + TỔNG QUAN CỤM */}
      {activeTab === "errors" && (
        <div className="space-y-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              Báo cáo Nhóm lỗi
            </div>
            {!stats?.errorGroups || stats.errorGroups.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-500">
                Chưa có dữ liệu lỗi.
              </div>
            ) : (
              <div className="space-y-2.5">
                {stats.errorGroups.map((g, idx) => (
                  <div
                    key={g.nhomLoi}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-slate-900">
                        {idx === 0 ? "Cao nhất (#1)" : `#${idx + 1}`} • {g.nhomLoi}
                      </span>
                      <span className="font-extrabold text-red-600">
                        {g.total} lượt ({g.pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        style={{ width: `${Math.min(100, g.pct)}%` }}
                        className="h-full bg-red-500"
                      />
                    </div>
                    <div className="text-[11px] text-slate-600">
                      A: <b>{g.byCluster["Cụm A"]}</b> • B:{" "}
                      <b>{g.byCluster["Cụm B"]}</b> • C:{" "}
                      <b>{g.byCluster["Cụm C"]}</b> • D:{" "}
                      <b>{g.byCluster["Cụm D"]}</b> • E:{" "}
                      <b>{g.byCluster["Cụm E"] ?? 0}</b> • IEMAI:{" "}
                      <b>{g.byCluster.IEMAI}</b>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {stats?.clusterOverview && stats.clusterOverview.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2">
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <Layers className="h-4 w-4 text-blue-600" />
                Tổng quan 6 Cụm máy
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-2 font-bold">Cụm</th>
                      <th className="py-1.5 px-1.5 text-right font-bold">In/Tổng</th>
                      <th className="py-1.5 px-1.5 text-right font-bold">Lỗi/BT</th>
                      <th className="py-1.5 px-1.5 text-right font-bold">% Lỗi</th>
                      <th className="py-1.5 pl-1.5 font-bold">Máy lỗi nhiều</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.clusterOverview.map((co) => (
                      <tr key={co.cum} className="text-slate-700">
                        <td className="py-1.5 pr-2 font-bold text-slate-900">
                          {co.cum}
                        </td>
                        <td className="py-1.5 px-1.5 text-right">
                          <span className="font-bold text-blue-700">{co.printing}</span>/{co.total}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-semibold text-red-600">
                          {co.error}/{co.maintenance}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-bold">
                          {co.pctLoi}%
                        </td>
                        <td className="py-1.5 pl-1.5 text-slate-600">
                          {co.topErrorMachine}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: BÁO CÁO TỒN KHO + NHỰA CỤM TƯỢNG + LẤY NHỰA THEO NGÀY */}
      {activeTab === "stock" && (
        <div className="space-y-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <Package className="h-4 w-4 text-blue-600" />
                Báo cáo Tồn kho ({materials.length} mã)
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  lowStockCount > 0
                    ? "bg-red-100 text-red-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                {lowStockCount > 0 ? `${lowStockCount} sắp hết` : "Tồn kho ổn định"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-2 font-bold">Mã VT</th>
                    <th className="py-1.5 px-1.5 font-bold">Tên vật tư</th>
                    <th className="py-1.5 px-1.5 text-right font-bold">Tồn</th>
                    <th className="py-1.5 px-1.5 text-right font-bold">Định mức</th>
                    <th className="py-1.5 pl-1.5 text-right font-bold">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {materials.map((m) => (
                    <tr key={m.maVt} className="text-slate-700">
                      <td className="py-2 pr-2 font-mono font-bold text-slate-900">
                        {m.maVt}
                      </td>
                      <td className="py-2 px-1.5">
                        <div className="font-semibold text-slate-900">{m.tenVt}</div>
                        <div className="text-[10px] text-slate-500">{m.loai}</div>
                      </td>
                      <td className="py-2 px-1.5 text-right font-extrabold text-slate-900">
                        {m.tonSoSach.toLocaleString("vi-VN")} {m.donVi}
                      </td>
                      <td className="py-2 px-1.5 text-right text-slate-500">
                        {m.dinhMuc} {m.donVi}
                      </td>
                      <td className="py-2 pl-1.5 text-right">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            m.sapHet
                              ? "bg-red-100 text-red-700"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {m.sapHet ? "Sắp hết" : "Ổn định"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Nhựa còn lại theo Cụm tượng */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
            <div className="text-sm font-extrabold text-slate-900">
              Nhựa còn lại theo Cụm tượng (Kg)
            </div>
            {clusterPlasticBalances.length === 0 ? (
              <div className="py-3 text-center text-xs text-slate-500">
                Chưa có dữ liệu chia nhựa cho Cụm tượng.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-2 font-bold">Tên tượng</th>
                      <th className="py-1.5 px-1.5 text-right font-bold">Đã chia</th>
                      <th className="py-1.5 px-1.5 text-right font-bold">Đã lắp</th>
                      <th className="py-1.5 px-1.5 text-right font-bold">Đã in</th>
                      <th className="py-1.5 pl-1.5 text-right font-bold">Còn lại</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {clusterPlasticBalances.map((b) => (
                      <tr key={`${b.duAn}-${b.cumChiTiet}`} className="text-slate-700">
                        <td className="py-1.5 pr-2">
                          <div className="font-bold text-slate-900">{b.cumChiTiet}</div>
                          <div className="text-[10px] text-slate-500">{b.duAn}</div>
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-semibold">
                          {b.allocatedKg} Kg
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-semibold text-teal-700">
                          {b.mountedKg} Kg
                        </td>
                        <td className="py-1.5 px-1.5 text-right">
                          {b.usedTotalKg} Kg
                        </td>
                        <td
                          className={`py-1.5 pl-1.5 text-right font-extrabold ${
                            b.remainingKg <= 0 ? "text-red-600" : "text-emerald-700"
                          }`}
                        >
                          {b.remainingKg} Kg
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Lấy nhựa lắp máy theo Ngày (Số cuộn) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
            <div className="text-sm font-extrabold text-slate-900">
              Lấy nhựa lắp máy theo Ngày (Số cuộn)
            </div>
            {dailyPlasticDays.length === 0 ? (
              <div className="py-3 text-center text-xs text-slate-500">
                Chưa có phiếu Lấy nhựa lắp máy.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-2 font-bold">Ngày</th>
                      <th className="py-1.5 px-1.5 text-right font-bold">Số cuộn</th>
                      <th className="py-1.5 px-1.5 text-right font-bold">Lượt</th>
                      <th className="py-1.5 pl-1.5 font-bold">Theo Cụm máy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dailyPlasticDays.slice(0, 20).map((d) => (
                      <tr key={d.ngay} className="text-slate-700">
                        <td className="py-1.5 pr-2 font-bold text-slate-900">
                          {d.ngay}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-extrabold text-blue-700">
                          {d.totalCoils} cuộn
                        </td>
                        <td className="py-1.5 px-1.5 text-right">{d.count}</td>
                        <td className="py-1.5 pl-1.5 text-[10px] text-slate-500">
                          {Object.entries(d.byCluster)
                            .map(([k, v]) => `${k.replace("Cụm ", "")}:${v}`)
                            .join(" • ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
