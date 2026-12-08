"use client";

import { useMemo, useState } from "react";
import { MapPin, Printer, QrCode, Search } from "lucide-react";
import { CLUSTER_MODEL_SUBTITLE, CLUSTER_TABS } from "@/lib/constants";
import type { MachineInfo } from "@/lib/factory";

interface FloorMapViewProps {
  mode: "map" | "running" | "qr_list";
  machines: MachineInfo[];
  onSelectMachine: (m: MachineInfo) => void;
  onOpenQr?: () => void;
}

function tileColor(status: MachineInfo["status"]) {
  switch (status) {
    case "Đang in":
      return "border-blue-500 bg-blue-600 text-white";
    case "Rảnh":
      return "border-emerald-300 bg-emerald-50 text-emerald-900";
    case "Bảo trì":
      return "border-amber-400 bg-amber-400 text-slate-950";
    case "Đang sửa":
    case "Lỗi":
      return "border-red-600 bg-red-600 text-white";
  }
}

export function FloorMapView({
  mode,
  machines,
  onSelectMachine,
  onOpenQr,
}: FloorMapViewProps) {
  const [query, setQuery] = useState("");

  const runningMachines = useMemo(
    () => machines.filter((m) => m.status === "Đang in"),
    [machines]
  );

  const filteredQr = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return machines;
    return machines.filter((m) =>
      `${m.tenMay} ${m.qrCode} ${m.cum} ${m.status}`.toLowerCase().includes(q)
    );
  }, [machines, query]);

  if (mode === "running") {
    return (
      <div className="space-y-3 p-3 pb-24">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Printer className="h-4 w-4 text-blue-600" />
            Máy đang vận hành ({runningMachines.length}/{machines.length})
          </div>
        </div>

        {runningMachines.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Hiện không có máy nào đang chạy.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {runningMachines.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMachine(m)}
                className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left active:bg-slate-50"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900">
                      {m.tenMay}
                    </span>
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                      {m.cum}
                    </span>
                  </div>
                  {m.activeRuns.map((r) => (
                    <div key={r.id} className="text-xs space-y-0.5">
                      <div className="truncate font-bold text-blue-700">
                        {r.tenFile}
                      </div>
                      <div className="truncate text-slate-500">
                        {r.duAn} • {r.cumChiTiet}
                      </div>
                      <div className="truncate text-[11px] font-semibold text-slate-700">
                        NV in: <span className="text-blue-700">{r.tenNv || "—"}</span> • Bắt đầu:{" "}
                        {[r.ngay, r.gio].filter(Boolean).join(" ")}
                      </div>
                    </div>
                  ))}
                </div>
                <span className="shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                  Xong / Lỗi
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mode === "qr_list") {
    return (
      <div className="space-y-3 p-3 pb-24">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <QrCode className="h-4 w-4 text-blue-600" />
              Tem QR {machines.length} Máy
            </div>
            {onOpenQr && (
              <button
                type="button"
                onClick={onOpenQr}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm active:bg-blue-700"
              >
                <QrCode className="h-3.5 w-3.5" />
                Quét QR
              </button>
            )}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã tem (A01, D12, E01, YM-NT-1200...)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {filteredQr.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMachine(m)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left active:bg-slate-50"
            >
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  {m.tenMay}
                </div>
                <div className="text-xs text-slate-500">
                  Mã QR: <b className="text-blue-700">{m.qrCode}</b> • {m.cum}
                </div>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tileColor(
                  m.status
                )}`}
              >
                {m.status}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // mode === "map" (Sơ đồ 134 Máy)
  return (
    <div className="space-y-3 p-3 pb-24">
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <MapPin className="h-4 w-4 text-blue-600" />
            Sơ đồ {machines.length} Máy
          </div>
          <span className="text-[11px] text-slate-500">Bấm ô máy để thao tác</span>
        </div>
        <div className="flex flex-wrap gap-2 text-[10px] font-bold">
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-blue-600" /> Đang in
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded border border-emerald-400 bg-emerald-50" />{" "}
            Rảnh
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-red-600" /> Lỗi / Đang sửa
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-amber-400" /> Bảo trì
          </span>
        </div>
      </div>

      {CLUSTER_TABS.map((cum) => {
        const list = machines.filter((m) => m.cum === cum);
        if (list.length === 0) return null;
        const printingCount = list.filter((m) => m.status === "Đang in").length;
        return (
          <div
            key={cum}
            className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900">
                {cum}
                {CLUSTER_MODEL_SUBTITLE[cum] ? ` • ${CLUSTER_MODEL_SUBTITLE[cum]}` : ""}
              </span>
              <span className="text-[11px] font-bold text-blue-700">
                Đang in: {printingCount}/{list.length}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6">
              {list.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMachine(m)}
                  className={`flex flex-col items-center justify-center rounded-xl border px-1 py-2 text-center shadow-sm active:scale-95 ${tileColor(
                    m.status
                  )}`}
                >
                  <span className="w-full truncate text-[11px] font-extrabold">
                    {m.qrCode.replace(/^YM-NT-/, "YM").replace(/^FAST-JET-/, "FJ")}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
