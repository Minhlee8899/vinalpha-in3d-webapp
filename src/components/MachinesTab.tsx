"use client";

import { useEffect, useMemo, useState } from "react";
import { QrCode, Search, X, Play, CheckCircle2, AlertTriangle, Wrench } from "lucide-react";
import type { ClusterTab, MachineInfo } from "@/lib/factory";

const CLUSTER_FILTER: Array<"Tất cả" | ClusterTab> = [
  "Tất cả",
  "Cụm A",
  "Cụm B",
  "Cụm C",
  "Cụm D",
  "IEMAI",
];

export function MachinesTab({
  machines,
  initialFilterStatus,
  selectedMachine,
  onSelectMachine,
  onOpenQr,
  onRefresh,
}: {
  machines: MachineInfo[];
  initialFilterStatus?: string;
  selectedMachine: MachineInfo | null;
  onSelectMachine: (m: MachineInfo | null) => void;
  onOpenQr: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [cumFilter, setCumFilter] = useState<"Tất cả" | ClusterTab>("Tất cả");
  const [statusFilter, setStatusFilter] = useState<string>(initialFilterStatus || "Tất cả");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (initialFilterStatus) setStatusFilter(initialFilterStatus);
  }, [initialFilterStatus]);

  // Print form state inside drawer
  const [mode, setMode] = useState<"main" | "finish" | "error" | "maint">("main");
  const [activeRunId, setActiveRunId] = useState("");
  const [optionsTree, setOptionsTree] = useState<
    Record<string, Record<string, Array<{ tenFile: string; trangThai: string; priority: number }>>>
  >({});
  const [loadingOpts, setLoadingOpts] = useState(false);

  const [duAn, setDuAn] = useState("");
  const [cumChiTiet, setCumChiTiet] = useState("");
  const [tenFile, setTenFile] = useState("");
  const [chayDau2, setChayDau2] = useState(false);
  const [cumDau2, setCumDau2] = useState("");

  // Finish state
  const [klMau, setKlMau] = useState("");
  const [klSup, setKlSup] = useState("0");

  // Error state
  const [nhomLoi, setNhomLoi] = useState("Lỗi do máy");
  const [tinhTrangLoi, setTinhTrangLoi] = useState("");
  const [phuongAn, setPhuongAn] = useState<"Bỏ" | "Cắt">("Bỏ");
  const [chieuCaoCat, setChieuCaoCat] = useState("");
  const [klLoi, setKlLoi] = useState("0");

  // Maintenance state
  const [maintDesc, setMaintDesc] = useState("");

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "err" | "ok"; text: string } | null>(null);

  useEffect(() => {
    if (!selectedMachine) return;
    setMode("main");
    setMsg(null);
    setKlMau("");
    setKlSup("0");
    setTinhTrangLoi("");
    setChieuCaoCat("");
    setKlLoi("0");
    setMaintDesc("");
    setChayDau2(false);
    setCumDau2("");
    if (selectedMachine.activeRuns[0]) {
      setActiveRunId(selectedMachine.activeRuns[0].id);
    }

    if (selectedMachine.status === "Rảnh" || selectedMachine.status === "Bảo trì") {
      setLoadingOpts(true);
      fetch(`/api/print/options?cum=${encodeURIComponent(selectedMachine.cum)}`)
        .then((r) => r.json())
        .then((json) => {
          const tree = json.tree || {};
          setOptionsTree(tree);
          const firstDa = Object.keys(tree)[0] || "";
          setDuAn(firstDa);
          const firstCum = firstDa ? Object.keys(tree[firstDa] || {})[0] || "" : "";
          setCumChiTiet(firstCum);
          const firstFile =
            firstDa && firstCum ? tree[firstDa][firstCum]?.[0]?.tenFile || "" : "";
          setTenFile(firstFile);
        })
        .catch(() => {})
        .finally(() => setLoadingOpts(false));
    }
  }, [selectedMachine]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return machines.filter((m) => {
      if (cumFilter !== "Tất cả" && m.cum !== cumFilter) return false;
      if (statusFilter !== "Tất cả") {
        if (statusFilter === "Lỗi" && m.status !== "Lỗi" && m.status !== "Đang sửa") {
          return false;
        } else if (statusFilter !== "Lỗi" && m.status !== statusFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${m.tenMay} ${m.qrCode} ${m.activeRuns.map((r) => `${r.duAn} ${r.tenFile}`).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [machines, cumFilter, statusFilter, query]);

  const statusBadgeClass = (s: MachineInfo["status"]) => {
    switch (s) {
      case "Đang in":
        return "bg-blue-100 text-blue-700 border-blue-200";
      case "Rảnh":
        return "bg-emerald-100 text-emerald-700 border-emerald-200";
      case "Bảo trì":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "Đang sửa":
      case "Lỗi":
        return "bg-red-100 text-red-700 border-red-200";
    }
  };

  const handleStartPrint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/print/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          machineId: selectedMachine.id,
          duAn,
          cumChiTiet,
          tenFile,
          chayDau2,
          cumDau2,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Không bắt đầu in được" });
      } else {
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối" });
    } finally {
      setBusy(false);
    }
  };

  const handleFinishPrint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/print/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: selectedMachine.cum,
          runId: activeRunId,
          klMauGram: Number(klMau),
          klSupportGram: Number(klSup || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Lỗi cập nhật hoàn thành" });
      } else {
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối" });
    } finally {
      setBusy(false);
    }
  };

  const handleErrorPrint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/print/error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: selectedMachine.cum,
          runId: activeRunId,
          nhomLoi,
          tinhTrangLoi,
          phuongAn,
          chieuCaoCat: phuongAn === "Cắt" ? Number(chieuCaoCat) : 0,
          klLoiGram: Number(klLoi || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Lỗi báo sự cố" });
      } else {
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối" });
    } finally {
      setBusy(false);
    }
  };

  const handleReportMaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "report_maintenance",
          machineId: selectedMachine.id,
          moTa: maintDesc,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Lỗi báo bảo trì" });
      } else {
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối" });
    } finally {
      setBusy(false);
    }
  };

  const projectsList = Object.keys(optionsTree).sort((a, b) => a.localeCompare(b, "vi"));
  const cumsList = duAn ? Object.keys(optionsTree[duAn] || {}).sort((a, b) => a.localeCompare(b, "vi")) : [];
  const filesList = duAn && cumChiTiet ? optionsTree[duAn]?.[cumChiTiet] || [] : [];

  return (
    <div className="space-y-3 p-3 pb-24">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm máy (A01, D12...), dự án, file..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm shadow-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <button
          onClick={onOpenQr}
          className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm"
        >
          <QrCode className="h-4 w-4 text-sky-400" />
          Quét QR
        </button>
      </div>

      {/* Bộ lọc Cụm */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {CLUSTER_FILTER.map((c) => (
          <button
            key={c}
            onClick={() => setCumFilter(c)}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
              cumFilter === c
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Bộ lọc Trạng thái */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {["Tất cả", "Đang in", "Rảnh", "Lỗi", "Bảo trì"].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
              statusFilter === st
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {st}
          </button>
        ))}
        <span className="ml-auto self-center text-xs font-semibold text-slate-500">
          {filtered.length} máy
        </span>
      </div>

      {/* Grid máy */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {filtered.map((m) => (
          <button
            key={m.id}
            onClick={() => onSelectMachine(m)}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-1">
              <div>
                <div className="text-sm font-extrabold text-slate-900">{m.tenMay}</div>
                <div className="text-[11px] font-semibold text-slate-500">{m.cum}</div>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadgeClass(
                  m.status
                )}`}
              >
                {m.status}
              </span>
            </div>

            {m.activeRuns.length > 0 ? (
              <div className="mt-2 rounded-lg bg-slate-50 p-1.5 text-[11px]">
                {m.activeRuns.map((r) => (
                  <div key={r.id} className="truncate font-semibold text-slate-800">
                    {r.tenFile}
                  </div>
                ))}
                <div className="truncate text-[10px] text-slate-500">
                  {m.activeRuns[0].duAn}
                </div>
              </div>
            ) : m.openError ? (
              <div className="mt-2 truncate rounded-lg bg-red-50 p-1.5 text-[11px] font-medium text-red-700">
                {m.openError.moTaLoi}
              </div>
            ) : (
              <div className="mt-2 text-[11px] text-slate-400">
                Bấm để chọn file in
              </div>
            )}
          </button>
        ))}
      </div>

      {/* Machine Action Drawer */}
      {selectedMachine && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-extrabold text-slate-900">
                    {selectedMachine.tenMay}
                  </h3>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusBadgeClass(
                      selectedMachine.status
                    )}`}
                  >
                    {selectedMachine.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {selectedMachine.cum} • QR: {selectedMachine.qrCode}
                  {selectedMachine.isDualHeadModel ? " • Máy In Đôi (2 đầu)" : ""}
                </p>
              </div>
              <button
                onClick={() => onSelectMachine(null)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {msg && (
              <div
                className={`mb-3 rounded-xl px-3 py-2 text-sm font-medium ${
                  msg.type === "err"
                    ? "bg-red-50 text-red-700"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {msg.text}
              </div>
            )}

            {/* Case 1: Đang in -> chọn hoàn thành hoặc báo lỗi */}
            {selectedMachine.status === "Đang in" && (
              <div className="space-y-3">
                {selectedMachine.activeRuns.length > 1 && (
                  <div className="flex gap-1.5">
                    {selectedMachine.activeRuns.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setActiveRunId(r.id)}
                        className={`flex-1 rounded-xl border px-2.5 py-2 text-xs font-bold ${
                          activeRunId === r.id
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        {r.id.endsWith("-D2") ? "Đầu 2" : "Đầu 1"}: {r.cumChiTiet}
                      </button>
                    ))}
                  </div>
                )}

                {(() => {
                  const curRun =
                    selectedMachine.activeRuns.find((r) => r.id === activeRunId) ||
                    selectedMachine.activeRuns[0];
                  if (!curRun) return null;
                  return (
                    <div className="rounded-xl bg-slate-50 p-3 text-xs">
                      <div className="font-bold text-slate-900">
                        {curRun.duAn} • {curRun.cumChiTiet}
                      </div>
                      <div className="mt-0.5 text-sm font-extrabold text-blue-700">
                        {curRun.tenFile}
                      </div>
                      <div className="mt-1 text-slate-500">
                        Bắt đầu: {curRun.ngay} {curRun.gio} ({curRun.ca}) • NV:{" "}
                        {curRun.tenNv}
                      </div>
                    </div>
                  );
                })()}

                {mode === "main" && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      onClick={() => setMode("finish")}
                      className="flex flex-col items-center gap-1 rounded-2xl bg-emerald-600 p-4 text-white shadow-sm active:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-6 w-6" />
                      <span className="text-sm font-bold">In xong &amp; Cân</span>
                    </button>
                    <button
                      onClick={() => setMode("error")}
                      className="flex flex-col items-center gap-1 rounded-2xl bg-red-600 p-4 text-white shadow-sm active:bg-red-700"
                    >
                      <AlertTriangle className="h-6 w-6" />
                      <span className="text-sm font-bold">Báo lỗi in</span>
                    </button>
                  </div>
                )}

                {mode === "finish" && (
                  <form onSubmit={handleFinishPrint} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Khối lượng mẫu (Gram) *
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        required
                        value={klMau}
                        onChange={(e) => setKlMau(e.target.value)}
                        placeholder="VD: 850"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Khối lượng support (Gram)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={klSup}
                        onChange={(e) => setKlSup(e.target.value)}
                        placeholder="0"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-bold"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setMode("main")}
                        className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"
                      >
                        Quay lại
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                      >
                        {busy ? "Đang lưu..." : "Xác nhận chuyển Chờ bàn giao"}
                      </button>
                    </div>
                  </form>
                )}

                {mode === "error" && (
                  <form onSubmit={handleErrorPrint} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Nhóm lỗi *
                        </label>
                        <select
                          value={nhomLoi}
                          onChange={(e) => setNhomLoi(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-semibold"
                        >
                          <option value="Lỗi do máy">Lỗi do máy</option>
                          <option value="Lỗi do nhân viên">Lỗi do nhân viên</option>
                          <option value="Lỗi do file">Lỗi do file</option>
                          <option value="Khác">Khác</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          KL nhựa hỏng (Gram)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={klLoi}
                          onChange={(e) => setKlLoi(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-bold"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Tình trạng / Mô tả lỗi *
                      </label>
                      <input
                        type="text"
                        required
                        value={tinhTrangLoi}
                        onChange={(e) => setTinhTrangLoi(e.target.value)}
                        placeholder="VD: Đứt nhựa, tắc đầu phun, bong bàn..."
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Phương án xử lý *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(["Bỏ", "Cắt"] as const).map((pa) => (
                          <button
                            key={pa}
                            type="button"
                            onClick={() => setPhuongAn(pa)}
                            className={`rounded-xl border py-2 text-sm font-bold ${
                              phuongAn === pa
                                ? "border-red-600 bg-red-50 text-red-700"
                                : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            {pa === "Bỏ" ? "Bỏ (In lại từ đầu)" : "Cắt (In nối phần B)"}
                          </button>
                        ))}
                      </div>
                    </div>

                    {phuongAn === "Cắt" && (
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Chiều cao đã in được (mm) *
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="1"
                          required
                          value={chieuCaoCat}
                          onChange={(e) => setChieuCaoCat(e.target.value)}
                          placeholder="VD: 145.5"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                        />
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setMode("main")}
                        className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"
                      >
                        Quay lại
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                      >
                        {busy ? "Đang gửi..." : "Xác nhận Báo lỗi"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Case 2: Rảnh / Bảo trì -> Bắt đầu in hoặc báo bảo trì */}
            {(selectedMachine.status === "Rảnh" ||
              selectedMachine.status === "Bảo trì") && (
              <div className="space-y-3">
                {mode === "main" ? (
                  <form onSubmit={handleStartPrint} className="space-y-3">
                    {loadingOpts ? (
                      <div className="py-4 text-center text-sm text-slate-500">
                        Đang tải danh sách file khả dụng...
                      </div>
                    ) : projectsList.length === 0 ? (
                      <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                        Hiện chưa có file chờ in khả dụng cho {selectedMachine.cum}.
                      </div>
                    ) : (
                      <>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-600">
                            Dự án *
                          </label>
                          <select
                            value={duAn}
                            onChange={(e) => {
                              const da = e.target.value;
                              setDuAn(da);
                              const c1 = Object.keys(optionsTree[da] || {})[0] || "";
                              setCumChiTiet(c1);
                              setTenFile(optionsTree[da]?.[c1]?.[0]?.tenFile || "");
                            }}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                          >
                            {projectsList.map((da) => (
                              <option key={da} value={da}>
                                {da}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-600">
                            Cụm chi tiết *
                          </label>
                          <select
                            value={cumChiTiet}
                            onChange={(e) => {
                              const c = e.target.value;
                              setCumChiTiet(c);
                              setTenFile(optionsTree[duAn]?.[c]?.[0]?.tenFile || "");
                            }}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                          >
                            {cumsList.map((c) => (
                              <option key={c} value={c}>
                                {c} ({optionsTree[duAn]?.[c]?.length || 0} file)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-600">
                            Tên File *
                          </label>
                          <select
                            value={tenFile}
                            onChange={(e) => setTenFile(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
                          >
                            {filesList.map((f) => (
                              <option key={f.tenFile} value={f.tenFile}>
                                {f.priority <= 2 ? "⚡ " : ""}
                                {f.tenFile} ({f.trangThai})
                              </option>
                            ))}
                          </select>
                        </div>

                        {selectedMachine.isDualHeadModel && (
                          <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
                            <label className="flex items-center gap-2 text-xs font-bold text-sky-900">
                              <input
                                type="checkbox"
                                checked={chayDau2}
                                onChange={(e) => {
                                  setChayDau2(e.target.checked);
                                  if (e.target.checked && !cumDau2) {
                                    setCumDau2(
                                      cumsList.find((c) => c !== cumChiTiet) || ""
                                    );
                                  }
                                }}
                              />
                              Chạy In Đôi (cả Đầu 2 song song cùng Tên File)
                            </label>
                            {chayDau2 && (
                              <select
                                value={cumDau2}
                                onChange={(e) => setCumDau2(e.target.value)}
                                className="w-full rounded-lg border border-sky-300 bg-white px-2.5 py-2 text-xs font-semibold"
                              >
                                <option value="">-- Chọn Cụm chi tiết Đầu 2 --</option>
                                {cumsList
                                  .filter((c) => c !== cumChiTiet)
                                  .map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                              </select>
                            )}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={busy || !tenFile}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-60"
                        >
                          <Play className="h-4 w-4" />
                          {busy ? "Đang gửi lệnh..." : "Bắt đầu in ngay"}
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setMode("maint")}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-800"
                    >
                      <Wrench className="h-4 w-4" />
                      Báo Bảo trì máy
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleReportMaint} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Lý do / Hạng mục bảo trì *
                      </label>
                      <input
                        type="text"
                        required
                        value={maintDesc}
                        onChange={(e) => setMaintDesc(e.target.value)}
                        placeholder="VD: Thay đầu phun, căn bàn..."
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setMode("main")}
                        className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"
                      >
                        Quay lại
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 rounded-xl bg-amber-600 py-2.5 text-sm font-bold text-white"
                      >
                        Xác nhận Bảo trì
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Case 3: Máy đang Lỗi / Đang sửa */}
            {(selectedMachine.status === "Lỗi" ||
              selectedMachine.status === "Đang sửa") && (
              <div className="space-y-3">
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                  <div className="font-bold">
                    Máy đang ở trạng thái: {selectedMachine.status}
                  </div>
                  <div className="mt-1 text-xs">
                    Sự cố: {selectedMachine.openError?.moTaLoi || "Chưa rõ mô tả"}
                  </div>
                  <div className="mt-0.5 text-xs">
                    Người báo: {selectedMachine.openError?.nhanVien || "—"} • KTV:{" "}
                    {selectedMachine.openError?.ktvKhacPhuc || "Chưa nhận"}
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  KTV bảo trì / Trưởng ca vào mục <b>Quản trị → Máy lỗi</b> để nhận sửa
                  và xác nhận hoàn tất trước khi in tiếp.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
