"use client";

import {
  QrCode,
  Printer,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  Scissors,
  RefreshCw,
} from "lucide-react";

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
  }>;
  factoryFileTotals: {
    hoanThanh: number;
    dangIn: number;
    choBanGiao: number;
    chuaIn: number;
    choCat: number;
  };
  openErrorsCount: number;
  lowStockCount: number;
  reprintCount: number;
  totalsKg: {
    datKg: number;
    choBgKg: number;
    loiKg: number;
    tongKg: number;
  };
}

export function DashboardTab({
  stats,
  onOpenQr,
  onNavigate,
}: {
  stats: DashboardStats | null;
  onOpenQr: () => void;
  onNavigate: (tab: "machines" | "handover" | "search" | "admin", sub?: string) => void;
}) {
  if (!stats) {
    return (
      <div className="p-4 text-center text-sm text-slate-500">
        Đang tải dữ liệu Dashboard...
      </div>
    );
  }

  const { machineCounts: mc, projects, factoryFileTotals: ft, totalsKg } = stats;
  const oee = mc.total > 0 ? Math.round((mc.printing * 100) / mc.total) : 0;

  return (
    <div className="space-y-4 p-3 pb-24">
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
            onClick={() => onNavigate("machines", "Bảo trì")}
            className="rounded-xl border border-amber-100 bg-amber-50/70 p-2 text-center active:bg-amber-100"
          >
            <Wrench className="mx-auto mb-1 h-4 w-4 text-amber-600" />
            <div className="text-lg font-extrabold text-amber-700">{mc.maintenance}</div>
            <div className="text-[11px] font-semibold text-slate-600">Bảo trì</div>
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

      {/* 2. Thẻ tiến độ từng Dự án (3 thanh: Tiến độ file, Tỷ lệ lỗi/DA, Nhựa in Kg) */}
      <section className="space-y-3">
        <h2 className="px-0.5 text-sm font-extrabold text-slate-900">
          2. Tiến độ &amp; Nhựa theo Dự án
        </h2>
        {projects.map((p) => (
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
                  <div
                    style={{ width: `${p.pctHtFile}%` }}
                    className="bg-emerald-500"
                  />
                )}
                {p.pctBgFile > 0 && (
                  <div
                    style={{ width: `${p.pctBgFile}%` }}
                    className="bg-orange-500"
                  />
                )}
                {p.pctIngFile > 0 && (
                  <div
                    style={{ width: `${p.pctIngFile}%` }}
                    className="bg-yellow-400"
                  />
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
                    <div
                      style={{ width: `${p.pctLoiKg}%` }}
                      className="bg-red-500"
                    />
                    <div
                      style={{ width: `${p.pctDatKg}%` }}
                      className="bg-emerald-500"
                    />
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
          </div>
        ))}
      </section>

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
    </div>
  );
}
