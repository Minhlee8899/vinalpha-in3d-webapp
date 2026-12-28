"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  QrCode,
  Search,
  X,
  Play,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  Ban,
  History,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  ChevronRight,
  Layers,
  Loader2,
  Lock,
  Package,
  Sparkles,
} from "lucide-react";
import type {
  AllocationRow,
  ClusterOverviewRow,
  ClusterPlasticBalance,
  ClusterTab,
  MachineInfo,
  PrintOptionsTree,
  ProjectRow,
} from "@/lib/factory";
import {
  canUserAccessCluster,
  canUserOperateStatue,
  type UserTeamContext,
} from "@/lib/team-rules";
import { formatSliceWeight } from "@/lib/slice-weights";
import {
  pickBestDispatchForMachine,
  type FactoryAiInsights,
} from "@/lib/ai-analytics";
import {
  CLUSTER_MODEL_SUBTITLE,
  CLUSTER_TABS,
  ERROR_GROUPS,
  ERROR_SUGGESTIONS_FILE,
  validateErrorDescription,
} from "@/lib/constants";
import {
  classifyPrintFault,
  HARDWARE_REPAIR_FAULT_SUGGESTIONS,
  READY_TO_PRINT_FAULT_SUGGESTIONS,
  type FaultClassification,
} from "@/lib/error-classifier";
import { usePhotoDraft } from "./usePhotoDraft";
import { PhotoCaptureInput, PhotoStrip, type PhotoStage } from "./ImageWidgets";
import { VoiceInputButton } from "./VoiceInputButton";

const CLUSTER_FILTER: Array<"Tất cả" | ClusterTab> = [
  "Tất cả",
  ...CLUSTER_TABS,
];

function formatPrintStartShort(ngay?: string, gio?: string): string {
  const d = (ngay || "").trim();
  const t = (gio || "").trim();
  const shortDate = d.length >= 5 ? d.slice(0, 5) : d;
  const shortTime = t.length >= 5 ? t.slice(0, 5) : t;
  return [shortDate, shortTime].filter(Boolean).join(" ");
}

export function MachinesTab({
  machines,
  clusterOverview,
  teamContext = null,
  initialFilterStatus,
  onSelectMachine,
  onOpenQr,
}: {
  machines: MachineInfo[];
  clusterOverview?: ClusterOverviewRow[];
  teamContext?: UserTeamContext | null;
  initialFilterStatus?: string;
  onSelectMachine: (m: MachineInfo | null) => void;
  onOpenQr: () => void;
}) {
  const [cumFilter, setCumFilter] = useState<"Tất cả" | ClusterTab>("Tất cả");
  const [statusFilter, setStatusFilter] = useState<string>(initialFilterStatus || "Tất cả");
  const [query, setQuery] = useState("");

  useEffect(() => {
    setStatusFilter(initialFilterStatus || "Tất cả");
    if (initialFilterStatus) {
      setCumFilter("Tất cả");
    }
  }, [initialFilterStatus]);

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
        const hay = `${m.tenMay} ${m.qrCode} ${m.activeRuns
          .map((r) => `${r.duAn} ${r.cumChiTiet} ${r.tenFile} ${r.tenNv}`)
          .join(" ")}`.toLowerCase();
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

  const clusterCards = useMemo(() => {
    if (clusterOverview && clusterOverview.length > 0) return clusterOverview;
    return CLUSTER_TABS.map((cum) => {
        const cm = machines.filter((m) => m.cum === cum);
        const totalRuns = cm.reduce((s, m) => s + m.totalRuns, 0);
        const errorRuns = cm.reduce((s, m) => s + m.errorRuns, 0);
        return {
          cum,
          total: cm.length,
          printing: cm.filter((m) => m.status === "Đang in").length,
          idle: cm.filter((m) => m.status === "Rảnh").length,
          error: cm.filter((m) => m.status === "Lỗi" || m.status === "Đang sửa")
            .length,
          maintenance: cm.filter((m) => m.status === "Bảo trì").length,
          totalRuns,
          errorRuns,
          pctLoi: totalRuns > 0 ? Math.round((100 * errorRuns) / totalRuns) : 0,
          topErrorMachine: "—",
        };
      }
    );
  }, [clusterOverview, machines]);

  const showClusterDeck =
    cumFilter === "Tất cả" && statusFilter === "Tất cả" && !query.trim();

  return (
    <div className="space-y-3 p-3 pb-24">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm máy (A01, D12, E01...), dự án, file..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none"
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

      {teamContext && !teamContext.isBoss && teamContext.teamNames.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-900">
          <Lock className="h-3.5 w-3.5 shrink-0 text-indigo-700" />
          <span>
            Tổ đội: <b>{teamContext.teamNames.join(", ")}</b> • Cụm phụ trách:{" "}
            <b>
              {teamContext.allowedClusters && teamContext.allowedClusters.length > 0
                ? teamContext.allowedClusters.join(", ")
                : "Chưa giới hạn cụm"}
            </b>
          </span>
        </div>
      )}

      {showClusterDeck ? (
        /* AppSheet Chọn Cụm Deck View */
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
              Chọn Cụm Máy ({machines.length} máy)
            </span>
          </div>
          <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {clusterCards.map((c) => (
              <button
                key={c.cum}
                type="button"
                onClick={() => setCumFilter(c.cum)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left active:bg-slate-50"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-600" />
                    <span className="text-base font-extrabold text-slate-900">
                      {c.cum}
                    </span>
                    {CLUSTER_MODEL_SUBTITLE[c.cum] && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                        {CLUSTER_MODEL_SUBTITLE[c.cum]}
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {c.total} máy
                    </span>
                    {teamContext &&
                      !teamContext.isBoss &&
                      !canUserAccessCluster(teamContext, c.cum as ClusterTab).ok && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Ngoài tổ
                        </span>
                      )}
                  </div>
                  <div className="text-xs text-slate-600">
                    <b className="text-blue-700">{c.printing} đang in</b> •{" "}
                    <b className="text-emerald-700">{c.idle} rảnh</b> •{" "}
                    <b className="text-red-600">{c.error} lỗi</b>
                    {c.maintenance > 0 ? ` • ${c.maintenance} BT` : ""}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
                    Lỗi {c.pctLoi}%
                  </span>
                  <ChevronRight className="h-5 w-5 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setCumFilter("Tất cả");
                setStatusFilter("Tất cả");
                setQuery("");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Chọn Cụm
            </button>
            <span className="text-xs font-semibold text-slate-500">
              {filtered.length} máy
            </span>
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
                {st === "Bảo trì" ? "Bảo trì / BD" : st}
              </button>
            ))}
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
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-slate-900">
                      {m.tenMay}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      {m.cum}
                      {CLUSTER_MODEL_SUBTITLE[m.cum] ? ` • ${CLUSTER_MODEL_SUBTITLE[m.cum]}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadgeClass(
                        m.status
                      )}`}
                    >
                      {m.status}
                    </span>
                    {m.status === "Đang in" && m.activeRuns[0] && (
                      <div className="mt-0.5 text-right leading-tight">
                        <div className="max-w-[112px] truncate text-[10px] font-bold text-blue-700">
                          {m.activeRuns[0].tenNv || "Chưa rõ NV"}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-500">
                          {formatPrintStartShort(m.activeRuns[0].ngay, m.activeRuns[0].gio)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {m.activeRuns.length > 0 ? (
                  <div className="mt-2 rounded-lg bg-slate-50 p-1.5 text-[11px]">
                    {m.activeRuns.map((r) => (
                      <div key={r.id}>
                        <div className="truncate font-semibold text-slate-800">
                          {r.tenFile}
                        </div>
                        {m.activeRuns.length > 1 && (
                          <div className="truncate text-[10px] text-blue-700">
                            {r.tenNv || "—"} • {formatPrintStartShort(r.ngay, r.gio)}
                          </div>
                        )}
                      </div>
                    ))}
                    <div className="truncate text-[10px] text-slate-500">
                      {m.activeRuns[0].duAn}
                    </div>
                  </div>
                ) : m.openError ? (
                  <div className={`mt-2 flex items-center gap-2 rounded-lg p-1.5 text-[11px] font-medium ${m.openError.isMaintenance ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"}`}>
                    {(m.openError.anhLoi || m.openError.anhMau || m.openError.anhBienBan) && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={m.openError.anhLoi || m.openError.anhMau || m.openError.anhBienBan}
                        alt={m.openError.moTaLoi}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 shrink-0 rounded-md border border-red-200 object-cover"
                      />
                    )}
                    <span className="line-clamp-2">{m.openError.moTaLoi}</span>
                  </div>
                ) : (
                  <div className="mt-2 text-[11px] text-slate-400">
                    Bấm để chọn file in
                  </div>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function MachineActionDrawer({
  selectedMachine,
  printOptionsByCluster,
  projectNames = [],
  projectFiles = [],
  allocations = [],
  clusterPlasticBalances = [],
  aiInsights,
  teamContext = null,
  canFix,
  canManage,
  currentUserMaNv,
  onClose,
  onRefresh,
}: {
  selectedMachine: MachineInfo | null;
  printOptionsByCluster?: Record<ClusterTab, PrintOptionsTree>;
  projectNames?: string[];
  projectFiles?: ProjectRow[];
  allocations?: AllocationRow[];
  clusterPlasticBalances?: ClusterPlasticBalance[];
  aiInsights?: FactoryAiInsights | null;
  teamContext?: UserTeamContext | null;
  canFix?: boolean;
  canManage?: boolean;
  currentUserMaNv?: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}) {
  const onSelectMachine = (m: MachineInfo | null) => {
    if (!m) onClose();
  };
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
  // Print form state inside drawer
  const [activeRunId, setActiveRunId] = useState(selectedMachine?.activeRuns[0]?.id || "");
  const scope = selectedMachine ? JSON.stringify(["machine", selectedMachine.id,
    selectedMachine.openError?.id || (selectedMachine.activeRuns.length ? activeRunId : ["idle", selectedMachine.totalRuns])]) : "";
  const draft = usePhotoDraft(currentUserMaNv, scope, {
    mode: "main" as "main" | "finish" | "error" | "maint" | "fault",
    klTong: "", finAnhMau: "", nhomLoi: "", tinhTrangLoi: "", chiTietKhac: "",
    phuongAn: "" as "" | "Cắt" | "Bỏ", chieuCaoCat: "", klLoi: "", errAnhMau: "", errAnhBb: "",
    faultDesc: "", faultAnh: "", maintDesc: "", maintAnh: "", fixNote: "", fixPhoto: "",
  });
  const [savedMode, setSavedMode] = draft.field("mode");
  const [plastic, setPlastic] = useState(false);
  const mode = plastic ? "plastic" : savedMode;
  function setMode(next: typeof mode) {
    setPlastic(next === "plastic");
    if (next !== "plastic") setSavedMode(next);
  }
  const [optionsTree, setOptionsTree] = useState<PrintOptionsTree>({});
  const [loadingOpts, setLoadingOpts] = useState(false);

  const [duAn, setDuAn] = useState("");
  const [cumChiTiet, setCumChiTiet] = useState("");
  const [tenFile, setTenFile] = useState("");
  const [chayDau2, setChayDau2] = useState(false);
  const [cumDau2, setCumDau2] = useState("");

  // Finish state
  const [klTong, setKlTong] = draft.field("klTong");
  const [finAnhMau, setFinAnhMau] = draft.field("finAnhMau");

  // Error state
  const [nhomLoi, setNhomLoi] = draft.field("nhomLoi");
  const [tinhTrangLoi, setTinhTrangLoi] = draft.field("tinhTrangLoi");
  const [chiTietKhac, setChiTietKhac] = draft.field("chiTietKhac");
  const [phuongAn, setPhuongAn] = draft.field("phuongAn");
  const [chieuCaoCat, setChieuCaoCat] = draft.field("chieuCaoCat");
  const [klLoi, setKlLoi] = draft.field("klLoi");
  const [errAnhMau, setErrAnhMau] = draft.field("errAnhMau");
  const [errAnhBb, setErrAnhBb] = draft.field("errAnhBb");

  // Maintenance & Repair state
  const [faultDesc, setFaultDesc] = draft.field("faultDesc");
  const [faultAnh, setFaultAnh] = draft.field("faultAnh");
  const [maintDesc, setMaintDesc] = draft.field("maintDesc");
  const [maintAnh, setMaintAnh] = draft.field("maintAnh");
  const [fixNote, setFixNote] = draft.field("fixNote");
  const [fixPhoto, setFixPhoto] = draft.field("fixPhoto");
  const [showHistory, setShowHistory] = useState(false);
  const [showPlasticHistory, setShowPlasticHistory] = useState(false);

  // Plastic mount state ("Lắp nhựa cho máy")
  const [plDuAn, setPlDuAn] = useState("");
  const [plCumChiTiet, setPlCumChiTiet] = useState("");
  const [plUnitKg, setPlUnitKg] = useState<1 | 3>(1);
  const [plQty, setPlQty] = useState("1");

  // AI Vision & Hint state
  const [finAnhDataUrl, setFinAnhDataUrl] = useState("");
  const [errAnhDataUrl, setErrAnhDataUrl] = useState("");
  const [aiVisionBusy, setAiVisionBusy] = useState(false);
  const [aiHint, setAiHint] = useState<string | null>(null);
  const [repairModeOverride, setRepairModeOverride] = useState<"auto" | "ready" | "repair">("auto");
  const [aiServerCls, setAiServerCls] = useState<FaultClassification | null>(null);
  const [aiClassifying, setAiClassifying] = useState(false);
  const [faultHardwareConfirmed, setFaultHardwareConfirmed] = useState(false);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "err" | "ok"; text: string } | null>(null);

  const openedMachineIdRef = useRef<string | null>(null);
  const loadedOptionsKeyRef = useRef<string | null>(null);
  const sendingPrintErrorRef = useRef(false);

  // Effect A: Reset drawer mode & form inputs ONLY when opening a different machine or reopening after close
  useEffect(() => {
    if (!selectedMachine) {
      openedMachineIdRef.current = null;
      loadedOptionsKeyRef.current = null;
      return;
    }
    if (openedMachineIdRef.current === selectedMachine.id) {
      return;
    }

    openedMachineIdRef.current = selectedMachine.id;
    loadedOptionsKeyRef.current = null;

    setMsg(null);
    setShowHistory(false);
    setShowPlasticHistory(false);
    setChayDau2(false);
    setCumDau2("");
    setPlDuAn("");
    setPlCumChiTiet("");
    setPlUnitKg(1);
    setPlQty(selectedMachine.cum === "IEMAI" ? "5" : "1");
    setFinAnhDataUrl("");
    setErrAnhDataUrl("");
    setAiHint(null);
  }, [selectedMachine]);

  // Effect B: Keep activeRunId valid if background sync updates activeRuns without resetting mode or inputs
  useEffect(() => {
    if (!selectedMachine?.activeRuns.length) return;
    if (!selectedMachine.activeRuns.some((r) => r.id === activeRunId)) {
      setActiveRunId(selectedMachine.activeRuns[0].id);
    }
  }, [selectedMachine, activeRunId]);

  useEffect(() => {
    setFinAnhDataUrl("");
    setErrAnhDataUrl("");
    setAiHint(null);
    setMsg(null);
    setRepairModeOverride("auto");
    setAiServerCls(null);
    setFaultHardwareConfirmed(false);
  }, [scope]);
  useEffect(() => { if (!finAnhMau) setFinAnhDataUrl(""); }, [finAnhMau]);
  useEffect(() => { if (!errAnhMau) setErrAnhDataUrl(""); }, [errAnhMau]);

  // Effect C: Load print options once per opened idle/maintenance machine without overwriting user selections
  useEffect(() => {
    if (
      !selectedMachine || selectedMachine.openError ||
      (selectedMachine.status !== "Rảnh" && selectedMachine.status !== "Bảo trì")
    ) {
      return;
    }

    const key = `${selectedMachine.id}:${selectedMachine.cum}`;
    const preloaded = printOptionsByCluster?.[selectedMachine.cum];

    if (loadedOptionsKeyRef.current === key) {
      if (preloaded) {
        setOptionsTree(preloaded);
      }
      return;
    }

    loadedOptionsKeyRef.current = key;
    let cancelled = false;

    const applyTree = (tree: PrintOptionsTree) => {
      if (cancelled) return;
      setOptionsTree(tree);
      const firstDa =
        Object.keys(tree).sort((a, b) => a.localeCompare(b, "vi"))[0] || "";
      setDuAn(firstDa);
      const firstCum = firstDa
        ? Object.keys(tree[firstDa] || {}).sort((a, b) => a.localeCompare(b, "vi"))[0] || ""
        : "";
      setCumChiTiet(firstCum);
      const firstFile =
        firstDa && firstCum ? tree[firstDa][firstCum]?.[0]?.tenFile || "" : "";
      setTenFile(firstFile);
    };

    if (preloaded) {
      setLoadingOpts(false);
      applyTree(preloaded);
    } else {
      setLoadingOpts(true);
      fetch(`/api/print/options?cum=${encodeURIComponent(selectedMachine.cum)}`)
        .then((r) => r.json())
        .then((json) => applyTree(json.tree || {}))
        .catch(() => {
          if (!cancelled) {
            setMsg({ type: "err", text: "Không tải được danh sách file" });
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingOpts(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [selectedMachine, printOptionsByCluster]);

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
        draft.clear();
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleFinishPrint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine) return;
    const tongGram = Number(klTong);
    if (!Number.isFinite(tongGram) || tongGram <= 0) {
      setMsg({ type: "err", text: "Khối lượng phải lớn hơn 0 (Gram)" });
      return;
    }
    if (!finAnhMau.trim()) {
      setMsg({ type: "err", text: "Vui lòng chụp / tải lên Ảnh mẫu" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/print/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: selectedMachine.cum,
          runId: activeRunId,
          klTongGram: tongGram,
          anhMau: finAnhMau,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Lỗi cập nhật hoàn thành" });
      } else {
        draft.clear();
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleErrorPrint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine || sendingPrintErrorRef.current) return;
    const errGram = Number(klLoi);
    if (!Number.isFinite(errGram) || errGram <= 0) {
      setMsg({ type: "err", text: "Khối lượng phải lớn hơn 0 (Gram)" });
      return;
    }
    if (!errAnhMau.trim()) {
      setMsg({ type: "err", text: "Vui lòng chụp / tải lên Ảnh mẫu" });
      return;
    }
    if (!nhomLoi) {
      setMsg({ type: "err", text: "Vui lòng chọn Nhóm lỗi" });
      return;
    }
    const descErr = validateErrorDescription(tinhTrangLoi);
    if (descErr) {
      setMsg({ type: "err", text: descErr });
      return;
    }
    if (nhomLoi === "Khác" && !chiTietKhac.trim()) {
      setMsg({ type: "err", text: "Vui lòng nhập Chi tiết lỗi khác" });
      return;
    }
    if (phuongAn !== "Cắt" && phuongAn !== "Bỏ") {
      setMsg({ type: "err", text: "Vui lòng chọn Phương án xử lý (Cắt hoặc Bỏ)" });
      return;
    }
    if (phuongAn === "Cắt" && (!Number.isFinite(Number(chieuCaoCat)) || Number(chieuCaoCat) <= 0)) {
      setMsg({ type: "err", text: "Chiều cao cắt phải lớn hơn 0" });
      return;
    }
    if (phuongAn === "Bỏ" && !errAnhBb.trim()) {
      setMsg({ type: "err", text: "Phương án Bỏ bắt buộc chụp / tải lên Ảnh biên bản" });
      return;
    }

    sendingPrintErrorRef.current = true;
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
          tinhTrangLoi: tinhTrangLoi.trim(),
          chiTietKhac: nhomLoi === "Khác" ? chiTietKhac.trim() : "",
          phuongAn,
          chieuCaoCat: phuongAn === "Cắt" ? Number(chieuCaoCat) : 0,
          klLoiGram: errGram,
          anhMau: errAnhMau,
          anhBienBan: phuongAn === "Bỏ" ? errAnhBb : "",
          needsHardwareRepair: effectiveNeedsRepair,
          manualClassificationOverride: repairModeOverride !== "auto",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Lỗi báo sự cố" });
      } else {
        draft.clear();
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      sendingPrintErrorRef.current = false;
      setBusy(false);
    }
  };

  const handleCancelPrint = async () => {
    if (!selectedMachine) return;
    const reason = window.prompt("Lý do hủy lệnh in nhầm (để trống nếu bấm nhầm):");
    if (reason === null) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/print/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: selectedMachine.cum,
          runId: activeRunId,
          reason: reason.trim() || "Hủy lệnh bấm nhầm",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Không hủy được lệnh in" });
      } else {
        draft.clear();
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleReportFault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine) return;
    if (!faultDesc.trim()) {
      setMsg({ type: "err", text: "Vui lòng nhập mô tả lỗi máy" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "report_error",
          machineId: selectedMachine.id,
          moTa: faultDesc.trim(),
          anhLoi: faultAnh,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Lỗi báo máy lỗi" });
      } else {
        draft.clear();
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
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
          anhLoi: maintAnh,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Lỗi báo bảo trì / bảo dưỡng" });
      } else {
        draft.clear();
        await onRefresh();
        onSelectMachine(null);
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleRepairInDrawer = async (action: "claim" | "resolve") => {
    if (!selectedMachine?.openError) return;
    if (action === "resolve" && !fixNote.trim()) {
      setMsg({ type: "err", text: "Vui lòng nhập Biện pháp sửa chữa" });
      return;
    }
    if (action === "resolve" && !fixPhoto.trim()) {
      setMsg({
        type: "err",
        text: "Vui lòng chụp ảnh xác nhận sau khi sửa xong máy",
      });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          errorId: selectedMachine.openError.id,
          bienPhapSua: fixNote.trim(),
          anhSuaXong: action === "resolve" ? fixPhoto.trim() : "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Lỗi cập nhật sửa máy" });
      } else {
        if (action === "resolve") draft.clear();
        await onRefresh();
        if (action === "resolve") onSelectMachine(null);
        else setMsg({ type: "ok", text: "Đã nhận sửa máy" });
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const projectsList = Object.keys(optionsTree).sort((a, b) => a.localeCompare(b, "vi"));
  const cumsList = duAn
    ? Object.keys(optionsTree[duAn] || {}).sort((a, b) => a.localeCompare(b, "vi"))
    : [];
  const filesList = duAn && cumChiTiet ? optionsTree[duAn]?.[cumChiTiet] || [] : [];

  const localErrorCls = useMemo(
    () =>
      classifyPrintFault({
        nhomLoi,
        tinhTrangLoi,
        chiTietKhac: nhomLoi === "Khác" ? chiTietKhac : "",
      }),
    [nhomLoi, tinhTrangLoi, chiTietKhac]
  );

  const activeErrorCls =
    localErrorCls.confidence === "low" && aiServerCls ? aiServerCls : localErrorCls;
  const effectiveNeedsRepair =
    repairModeOverride === "repair"
      ? true
      : repairModeOverride === "ready"
      ? false
      : activeErrorCls.needsHardwareRepair;

  const idleFaultCls = useMemo(
    () =>
      faultDesc.trim().length >= 3
        ? classifyPrintFault({ nhomLoi: "Lỗi do máy", tinhTrangLoi: faultDesc })
        : null,
    [faultDesc]
  );

  useEffect(() => {
    if (mode !== "error") return;
    const text = tinhTrangLoi.trim();
    if (text.length < 3 || localErrorCls.confidence !== "low") {
      setAiServerCls(null);
      setAiClassifying(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setAiClassifying(true);
      try {
        const res = await fetch("/api/ai/classify-error", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nhomLoi,
            tinhTrangLoi: text,
            chiTietKhac: nhomLoi === "Khác" ? chiTietKhac.trim() : "",
          }),
        });
        const json = await res.json();
        if (!cancelled && res.ok && json.classification) {
          setAiServerCls(json.classification as FaultClassification);
        }
      } catch {
        // Ignore transient classify network errors; safe local default applies
      } finally {
        if (!cancelled) setAiClassifying(false);
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, nhomLoi, tinhTrangLoi, chiTietKhac, localErrorCls.confidence]);

  const plasticProjects = useMemo(() => {
    const s = new Set<string>(projectNames);
    for (const b of clusterPlasticBalances) {
      if (b.duAn) s.add(b.duAn);
    }
    for (const p of Object.keys(optionsTree)) {
      if (p) s.add(p);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, "vi"));
  }, [projectNames, clusterPlasticBalances, optionsTree]);

  const statuesForPlasticProject = (da: string): string[] => {
    if (!da) return [];
    const s = new Set<string>();
    for (const b of clusterPlasticBalances) {
      if (b.duAn === da && b.cumChiTiet) s.add(b.cumChiTiet);
    }
    for (const pf of projectFiles) {
      if (pf.duAn === da && pf.cumChiTiet?.trim()) s.add(pf.cumChiTiet.trim());
    }
    for (const c of Object.keys(optionsTree[da] || {})) {
      if (c) s.add(c);
    }
    const list = Array.from(s);
    const filtered =
      teamContext && !teamContext.isBoss && allocations.length > 0
        ? list.filter((cum) => {
            const alloc = allocations.find(
              (a) =>
                a.duAn.trim().toLowerCase() === da.trim().toLowerCase() &&
                a.cumChiTiet.trim().toLowerCase() === cum.trim().toLowerCase()
            );
            return canUserOperateStatue(teamContext, alloc).ok;
          })
        : list;
    return filtered.sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
  };

  const plasticStatues = statuesForPlasticProject(plDuAn);
  const selectedStatueBalance =
    clusterPlasticBalances.find(
      (b) => b.duAn === plDuAn && b.cumChiTiet === plCumChiTiet
    ) || null;
  const isIemai = selectedMachine?.cum === "IEMAI";
  const parsedPlQty = Number(plQty);
  const totalPlasticKg =
    Number.isFinite(parsedPlQty) && parsedPlQty > 0
      ? Number((parsedPlQty * (isIemai ? 1 : plUnitKg)).toFixed(2))
      : 0;

  const openPlasticMode = () => {
    if (!selectedMachine) return;
    const curRun =
      selectedMachine.activeRuns.find((r) => r.id === activeRunId) ||
      selectedMachine.activeRuns[0];
    const defaultDa =
      (selectedMachine.status === "Đang in" ? curRun?.duAn : duAn) ||
      plasticProjects[0] ||
      "";
    const candidates = statuesForPlasticProject(defaultDa);
    const defaultCum =
      (selectedMachine.status === "Đang in" ? curRun?.cumChiTiet : cumChiTiet) ||
      candidates[0] ||
      "";
    setPlDuAn(defaultDa);
    setPlCumChiTiet(defaultCum);
    setPlUnitKg(1);
    setPlQty(selectedMachine.cum === "IEMAI" ? "5" : "1");
    setMsg(null);
    setMode("plastic");
  };

  const handleMountPlastic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMachine) return;
    if (!plDuAn.trim() || !plCumChiTiet.trim()) {
      setMsg({ type: "err", text: "Vui lòng chọn Dự án và Tên tượng trừ nhựa" });
      return;
    }
    if (totalPlasticKg <= 0) {
      setMsg({ type: "err", text: "Số lượng nhựa lắp phải lớn hơn 0" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const nextRemaining =
        selectedStatueBalance !== null
          ? Number((selectedStatueBalance.remainingKg - totalPlasticKg).toFixed(2))
          : null;
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loaiPhieu: "Lấy nhựa lắp máy",
          maVt: "",
          soLuong: totalPlasticKg,
          doiTuong: plDuAn.trim(),
          cumChiTiet: plCumChiTiet.trim(),
          ghiChu: selectedMachine.tenMay,
          anhChungTu: "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Không ghi được phiếu lắp nhựa" });
        return;
      }
      await onRefresh();
      setMode("main");
      setMsg({
        type: "ok",
        text: `Đã lắp ${totalPlasticKg} Kg cho ${selectedMachine.tenMay} • Trừ ${plCumChiTiet}${
          nextRemaining !== null ? ` (còn ${nextRemaining} Kg)` : ""
        }`,
      });
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleRunVision = async (task: "scale" | "error") => {
    let dataUrl = task === "scale" ? finAnhDataUrl : errAnhDataUrl;
    const savedPhoto = task === "scale" ? finAnhMau : errAnhMau;
    if (!dataUrl && !savedPhoto.startsWith("/api/image/")) {
      setMsg({ type: "err", text: "Vui lòng chụp ảnh trước rồi bấm AI phân tích" });
      return;
    }
    setAiVisionBusy(true);
    setAiHint(null);
    setMsg(null);
    try {
      if (!dataUrl) {
        // Restored drafts store a URL only. Fetch its compressed image on explicit AI use.
        const photo = await fetch(savedPhoto);
        if (!photo.ok) throw new Error("Không đọc được ảnh");
        const blob = await photo.blob();
        if (!blob.type.startsWith("image/") || blob.size > 49000) throw new Error("Ảnh không hợp lệ");
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      }
      const res = await fetch("/api/ai/vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, imageDataUrl: dataUrl }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "AI không đọc được ảnh này" });
        return;
      }
      if (task === "scale") {
        const r = json.result as {
          grams: number | null;
          confidence: string;
          rawReading: string;
          note: string;
        };
        if (r.grams && r.grams > 0) {
          setKlTong(String(r.grams));
          setAiHint(
            `AI đọc cân: ${r.grams}g (${r.rawReading || r.confidence})${r.note ? ` — ${r.note}` : ""}`
          );
        } else {
          setAiHint(
            `AI chưa thấy rõ số trên cân${r.note ? ` (${r.note})` : ""}. Vui lòng nhập tay.`
          );
        }
      } else if (task === "error") {
        const r = json.result as {
          nhomLoi: string;
          tinhTrangLoi: string;
          phuongAn: "Cắt" | "Bỏ" | "";
          needsHardwareRepair?: boolean;
          confidence: string;
          note: string;
        };
        if (r.nhomLoi) setNhomLoi(r.nhomLoi);
        if (r.tinhTrangLoi) setTinhTrangLoi(r.tinhTrangLoi);
        if (r.phuongAn) setPhuongAn(r.phuongAn);
        setRepairModeOverride("auto");
        setAiHint(
          `AI chẩn đoán (${r.confidence}): ${r.nhomLoi} • ${r.tinhTrangLoi}${
            r.phuongAn ? ` • Đề xuất: ${r.phuongAn}` : ""
          }${
            typeof r.needsHardwareRepair === "boolean"
              ? r.needsHardwareRepair
                ? " • Cần KTV sửa phần cứng"
                : " • Máy về Rảnh in tiếp luôn"
              : ""
          }${r.note ? ` (${r.note})` : ""}`
        );
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối dịch vụ AI Vision" });
    } finally {
      setAiVisionBusy(false);
    }
  };

  if (!selectedMachine) return null;

  const clusterAccess =
    teamContext && !teamContext.isBoss
      ? canUserAccessCluster(teamContext, selectedMachine.cum)
      : { ok: true };

  const machineChronicAlert = aiInsights?.chronicMachines.find(
    (c) =>
      c.machineId === selectedMachine.id ||
      c.tenMay === selectedMachine.tenMay
  );
  const bestDispatch =
    aiInsights && !selectedMachine.openError &&
    (selectedMachine.status === "Rảnh" || selectedMachine.status === "Bảo trì")
      ? pickBestDispatchForMachine(
          selectedMachine,
          optionsTree,
          projectFiles,
          aiInsights.chronicMachines || []
        )
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl">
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
                  {selectedMachine.cum}
                  {CLUSTER_MODEL_SUBTITLE[selectedMachine.cum]
                    ? ` (${CLUSTER_MODEL_SUBTITLE[selectedMachine.cum]})`
                    : ""}{" "}
                  • QR: {selectedMachine.qrCode} • Lượt in:{" "}
                  {selectedMachine.totalRuns} (Lỗi: {selectedMachine.errorRuns})
                  {selectedMachine.isDualHeadModel ? " • 2 đầu phun" : ""}
                </p>
              </div>
              <button
                onClick={() => onSelectMachine(null)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {draft.notice}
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

            {aiHint && (
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-900">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />
                <span>{aiHint}</span>
              </div>
            )}

            {machineChronicAlert && (
              <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900 space-y-1">
                <div className="flex items-center gap-1.5 font-extrabold text-rose-800">
                  <Sparkles className="h-3.5 w-3.5" />
                  Cảnh báo AI sức khỏe máy: {machineChronicAlert.errorRuns}/
                  {machineChronicAlert.totalRuns} lượt lỗi ({machineChronicAlert.errorRatePct}%)
                </div>
                <div>
                  Hay gặp: <b>{machineChronicAlert.topErrorReason}</b>
                  {machineChronicAlert.repeatAfterFix
                    ? " • Từng tái lỗi sau khi sửa"
                    : ""}
                </div>
                {machineChronicAlert.recommendedChecklist[0] && (
                  <div className="text-rose-700">
                    Gợi ý kiểm tra: {machineChronicAlert.recommendedChecklist[0]}
                  </div>
                )}
              </div>
            )}

            {/* Case 1: Đang in -> chọn hoàn thành, báo lỗi, lắp thêm nhựa hoặc hủy lệnh nhầm */}
            {selectedMachine.status === "Đang in" && mode !== "plastic" && (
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
                  const runAlloc = allocations.find(
                    (a) =>
                      a.duAn.trim().toLowerCase() === curRun.duAn.trim().toLowerCase() &&
                      a.cumChiTiet.trim().toLowerCase() ===
                        curRun.cumChiTiet.trim().toLowerCase()
                  );
                  const runStatueAccess =
                    teamContext && !teamContext.isBoss
                      ? canUserOperateStatue(teamContext, runAlloc)
                      : { ok: true };
                  const isRunLocked = !clusterAccess.ok || !runStatueAccess.ok;
                  const lockMessage =
                    (!clusterAccess.ok ? clusterAccess.error : "") ||
                    (!runStatueAccess.ok ? runStatueAccess.error : "");
                  const canCancel = Boolean(
                    !isRunLocked &&
                      (canManage || (currentUserMaNv && curRun.maNv === currentUserMaNv))
                  );
                  return (
                    <>
                      <div className="rounded-xl bg-slate-50 p-3 text-xs">
                        <div className="font-bold text-slate-900">
                          {curRun.duAn} • {curRun.cumChiTiet}
                        </div>
                        <div className="mt-0.5 text-sm font-extrabold text-blue-700">
                          {curRun.tenFile}
                        </div>
                        <div className="mt-1 text-slate-600">
                          NV ấn in: <b className="text-slate-900">{curRun.tenNv || "—"}</b> • Bắt đầu:{" "}
                          <b className="text-blue-700">
                            {curRun.ngay} {curRun.gio}
                          </b>{" "}
                          ({curRun.ca})
                        </div>
                      </div>

                      {isRunLocked && (
                        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                          <span>
                            {lockMessage ||
                              "Máy hoặc cụm tượng này đang thuộc Tổ đội khác phụ trách. Bạn chỉ có quyền xem."}
                          </span>
                        </div>
                      )}

                      {mode === "main" && !isRunLocked && (
                        <div className="space-y-2 pt-1">
                          <div className="grid grid-cols-2 gap-2.5">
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
                          <button
                            type="button"
                            onClick={openPlasticMode}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 py-2.5 text-xs font-bold text-teal-800 active:bg-teal-100"
                          >
                            <Package className="h-4 w-4" />
                            Lắp thêm nhựa cho máy (Trừ nhựa cụm tượng)
                          </button>
                          {canCancel && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCancelPrint()}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                            >
                              <Ban className="h-3.5 w-3.5 text-red-500" />
                              Hủy lệnh in nhầm (Trả file về Chờ in)
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}

                {(mode === "finish" || mode === "error") && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-600">
                      Trạng thái *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMode("finish");
                          setMsg(null);
                        }}
                        className={`rounded-xl border py-2 text-xs font-bold ${
                          mode === "finish"
                            ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        Chờ bàn giao (In xong)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode("error");
                          setMsg(null);
                        }}
                        className={`rounded-xl border py-2 text-xs font-bold ${
                          mode === "error"
                            ? "border-red-600 bg-red-600 text-white shadow-sm"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        Lỗi
                      </button>
                    </div>
                  </div>
                )}

                {mode === "finish" && (
                  <form onSubmit={handleFinishPrint} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Khối lượng (Gram) *
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        required
                        value={klTong}
                        onChange={(e) => setKlTong(e.target.value)}
                        placeholder="VD: 850"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-bold text-slate-900"
                      />
                      {(() => {
                        const curRun =
                          selectedMachine.activeRuns.find(
                            (r) => r.id === activeRunId
                          ) || selectedMachine.activeRuns[0];
                        if (!curRun) return null;
                        const pf = projectFiles.find(
                          (p) =>
                            p.duAn === curRun.duAn &&
                            p.cumChiTiet === curRun.cumChiTiet &&
                            p.tenFile === curRun.tenFile
                        );
                        if (!pf?.klSliceGram || pf.klSliceGram <= 0) return null;
                        return (
                          <p className="mt-1 text-[11px] font-semibold text-indigo-700">
                            KL slice tham chiếu: {formatSliceWeight(pf.klSliceGram)}
                          </p>
                        );
                      })()}
                    </div>
                    <PhotoCaptureInput key={scope}
                      label="Ảnh mẫu *"
                      source={`${selectedMachine.tenMay} - Hoàn thành`}
                      value={finAnhMau}
                      onChange={setFinAnhMau}
                      onDataUrlReady={setFinAnhDataUrl}
                    />
                    {finAnhMau && (
                      <button
                        type="button"
                        disabled={aiVisionBusy}
                        onClick={() => void handleRunVision("scale")}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 py-2 text-xs font-extrabold text-violet-800 active:bg-violet-100 disabled:opacity-50"
                      >
                        {aiVisionBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        AI đọc số cân từ ảnh &amp; tự điền Gram
                      </button>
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
                        className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                      >
                        {busy ? "Đang lưu..." : "Xác nhận chuyển Chờ bàn giao"}
                      </button>
                    </div>
                  </form>
                )}

                {mode === "error" && (
                  <form onSubmit={handleErrorPrint} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Khối lượng (Gram) *
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        required
                        value={klLoi}
                        onChange={(e) => setKlLoi(e.target.value)}
                        placeholder="VD: 150"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-bold text-slate-900"
                      />
                    </div>

                    <PhotoCaptureInput key={scope}
                      label="Ảnh mẫu *"
                      source={`${selectedMachine.tenMay} - Lỗi`}
                      value={errAnhMau}
                      onChange={setErrAnhMau}
                      onDataUrlReady={setErrAnhDataUrl}
                    />
                    {errAnhMau && (
                      <button
                        type="button"
                        disabled={aiVisionBusy}
                        onClick={() => void handleRunVision("error")}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 py-2 text-xs font-extrabold text-violet-800 active:bg-violet-100 disabled:opacity-50"
                      >
                        {aiVisionBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        AI chẩn đoán ảnh lỗi &amp; gợi ý Nhóm lỗi / Phương án
                      </button>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Nhóm lỗi *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {ERROR_GROUPS.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => {
                              const prevWasFile = nhomLoi === "Lỗi do file";
                              const nextIsFile = g === "Lỗi do file";
                              setNhomLoi(g);
                              setRepairModeOverride("auto");
                              if (prevWasFile !== nextIsFile) {
                                setTinhTrangLoi("");
                              }
                              if (g !== "Khác") {
                                setChiTietKhac("");
                              }
                            }}
                            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                              nhomLoi === g
                                ? "border-red-600 bg-red-50 text-red-700"
                                : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="block text-xs font-bold text-slate-600">
                          Sự cố / Nguyên nhân lỗi cụ thể (VD: Lệch bước, Tắc nhựa...) *
                        </label>
                        <VoiceInputButton
                          context="error"
                          compact
                          onResult={(v) => {
                            if (v.nhomLoi) setNhomLoi(v.nhomLoi);
                            if (v.tinhTrangLoi) setTinhTrangLoi(v.tinhTrangLoi);
                            else if (v.cleanText) setTinhTrangLoi(v.cleanText);
                            if (v.phuongAn) setPhuongAn(v.phuongAn);
                            if (v.klLoiGram && !klLoi) setKlLoi(String(v.klLoiGram));
                            if (v.chieuCaoCat && !chieuCaoCat)
                              setChieuCaoCat(String(v.chieuCaoCat));
                            setAiHint(`Giọng nói đã điền: "${v.cleanText}"`);
                          }}
                        />
                      </div>
                      {nhomLoi === "Lỗi do file" ? (
                        <div className="mb-2 space-y-1">
                          <div className="text-[10px] font-bold text-emerald-700">
                            Lỗi file — Máy sẽ về Rảnh luôn để in tiếp
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {ERROR_SUGGESTIONS_FILE.map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => {
                                  setTinhTrangLoi(p);
                                  setRepairModeOverride("auto");
                                }}
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                                  tinhTrangLoi === p
                                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                                    : "border-emerald-200 bg-emerald-50/50 text-emerald-800"
                                }`}
                              >
                                {p}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="mb-2 space-y-2">
                          <div className="space-y-1">
                            <div className="text-[10px] font-bold text-emerald-700">
                              Không do phần cứng (Máy về Rảnh in tiếp luôn)
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {READY_TO_PRINT_FAULT_SUGGESTIONS.map((p) => (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => {
                                    setTinhTrangLoi(p);
                                    setRepairModeOverride("auto");
                                  }}
                                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                                    tinhTrangLoi === p
                                      ? "border-emerald-600 bg-emerald-600 text-white"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-800"
                                  }`}
                                >
                                  {p}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="text-[10px] font-bold text-red-700">
                              Lỗi phần cứng (Chuyển Máy lỗi — cần KTV sửa)
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {HARDWARE_REPAIR_FAULT_SUGGESTIONS.map((p) => (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => {
                                    setTinhTrangLoi(p);
                                    setRepairModeOverride("auto");
                                  }}
                                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                                    tinhTrangLoi === p
                                      ? "border-red-600 bg-red-600 text-white"
                                      : "border-red-200 bg-red-50 text-red-700"
                                  }`}
                                >
                                  {p}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                      <input
                        type="text"
                        required
                        value={tinhTrangLoi}
                        onChange={(e) => {
                          setTinhTrangLoi(e.target.value);
                          setRepairModeOverride("auto");
                        }}
                        placeholder="Chọn gợi ý hoặc nhập sự cố cụ thể..."
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                    </div>

                    {tinhTrangLoi.trim().length >= 3 && (
                      <div
                        className={`space-y-2 rounded-xl border p-3 text-xs ${
                          effectiveNeedsRepair
                            ? "border-red-200 bg-red-50 text-red-900"
                            : "border-emerald-200 bg-emerald-50 text-emerald-900"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-extrabold">
                            {effectiveNeedsRepair
                              ? "Lỗi phần cứng cần sửa — Chuyển sang mục MÁY LỖI"
                              : "Máy sẽ về chế độ RẢNH luôn (In tiếp được ngay)"}
                          </div>
                          {aiClassifying && (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-violet-700">
                              <Loader2 className="h-3 w-3 animate-spin" /> AI đang phân tích
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] leading-relaxed">
                          {repairModeOverride !== "auto"
                            ? "Bạn đã chỉnh tay phân loại — bấm hoàn tác bên dưới nếu muốn quay lại kết luận tự động."
                            : activeErrorCls.reason}
                          {!effectiveNeedsRepair &&
                            " Không tạo phiếu Máy lỗi, không cần KTV bảo trì hay Trưởng ca ấn sửa."}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                          {repairModeOverride !== "auto" && (
                            <button
                              type="button"
                              onClick={() => setRepairModeOverride("auto")}
                              className="text-[11px] font-bold underline decoration-dotted opacity-80 hover:opacity-100"
                            >
                              Hoàn tác về phân loại tự động
                            </button>
                          )}
                          {!effectiveNeedsRepair ? (
                            <button
                              type="button"
                              onClick={() => setRepairModeOverride("repair")}
                              className="text-[11px] font-semibold text-red-700 underline decoration-dotted hover:text-red-800"
                            >
                              Trường hợp máy có hỏng cơ khí/phần cứng thật → Bấm chuyển gọi KTV sửa
                            </button>
                          ) : (canManage || repairModeOverride === "repair") ? (
                            <button
                              type="button"
                              onClick={() => setRepairModeOverride("ready")}
                              className="text-[11px] font-semibold text-emerald-700 underline decoration-dotted hover:text-emerald-800"
                            >
                              Quản lý xác nhận không hỏng phần cứng → Cho máy Rảnh luôn
                            </button>
                          ) : null}
                        </div>
                      </div>
                    )}

                    {nhomLoi === "Khác" && (
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Chi tiết lỗi khác *
                        </label>
                        <input
                          type="text"
                          required
                          value={chiTietKhac}
                          onChange={(e) => setChiTietKhac(e.target.value)}
                          placeholder="Ghi rõ lỗi khác..."
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Phương án xử lý *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(["Cắt", "Bỏ"] as const).map((pa) => (
                          <button
                            key={pa}
                            type="button"
                            onClick={() => {
                              setPhuongAn(pa);
                              if (pa === "Cắt") {
                                setErrAnhBb("");
                              } else {
                                setChieuCaoCat("");
                              }
                            }}
                            className={`rounded-xl border py-2.5 text-sm font-bold ${
                              phuongAn === pa
                                ? "border-red-600 bg-red-50 text-red-700"
                                : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            {pa === "Cắt" ? "Cắt (In nối phần B)" : "Bỏ (In lại từ đầu)"}
                          </button>
                        ))}
                      </div>
                    </div>

                    {phuongAn === "Cắt" && (
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Chiều cao cắt (mm) *
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          required
                          value={chieuCaoCat}
                          onChange={(e) => setChieuCaoCat(e.target.value)}
                          placeholder="VD: 145.5"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
                        />
                      </div>
                    )}

                    {phuongAn === "Bỏ" && (
                      <PhotoCaptureInput key={scope}
                        label="Ảnh biên bản *"
                        source={`${selectedMachine.tenMay} - Biên bản lỗi`}
                        value={errAnhBb}
                        onChange={setErrAnhBb}
                      />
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
                        className={`flex-1 rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-60 ${
                          effectiveNeedsRepair ? "bg-red-600" : "bg-emerald-600"
                        }`}
                      >
                        {busy
                          ? "Đang gửi..."
                          : effectiveNeedsRepair
                          ? "Xác nhận Báo lỗi & Gọi KTV sửa"
                          : "Xác nhận Báo lỗi (Máy về Rảnh luôn)"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Case 2: Rảnh / Bảo trì -> Bắt đầu in, lắp nhựa hoặc báo bảo trì */}
            {(selectedMachine.status === "Rảnh" ||
              selectedMachine.status === "Bảo trì") && !selectedMachine.openError &&
              mode !== "plastic" && (
              <div className="space-y-3">
                {!clusterAccess.ok ? (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      {clusterAccess.error ||
                        `${selectedMachine.cum} không thuộc cụm máy Tổ đội của bạn phụ trách.`}
                    </span>
                  </div>
                ) : (
                  <>
                    {mode === "main" && (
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
                        {bestDispatch && (
                          <div className="rounded-xl border border-violet-200 bg-violet-50/80 p-2.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 font-extrabold text-violet-900">
                                  <Sparkles className="h-3.5 w-3.5 text-violet-700" />
                                  Gợi ý AI ưu tiên
                                  {bestDispatch.dualHeadPairCum && (
                                    <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] text-sky-800">
                                      In Đôi
                                    </span>
                                  )}
                                </div>
                                <div className="truncate font-bold text-slate-800">
                                  {bestDispatch.duAn} • {bestDispatch.cumChiTiet} →{" "}
                                  {bestDispatch.tenFile}
                                </div>
                                <div className="text-[10px] text-violet-800">
                                  {bestDispatch.priorityReason}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setDuAn(bestDispatch.duAn);
                                  setCumChiTiet(bestDispatch.cumChiTiet);
                                  setTenFile(bestDispatch.tenFile);
                                  if (
                                    selectedMachine.isDualHeadModel &&
                                    bestDispatch.dualHeadPairCum
                                  ) {
                                    setChayDau2(true);
                                    setCumDau2(bestDispatch.dualHeadPairCum);
                                  }
                                }}
                                className="shrink-0 rounded-xl bg-violet-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                              >
                                Chọn ngay
                              </button>
                            </div>
                          </div>
                        )}
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-600">
                            Dự án *
                          </label>
                          <select
                            value={duAn}
                            onChange={(e) => {
                              const da = e.target.value;
                              setDuAn(da);
                              const c1 =
                                Object.keys(optionsTree[da] || {}).sort((a, b) =>
                                  a.localeCompare(b, "vi")
                                )[0] || "";
                              setCumChiTiet(c1);
                              setTenFile(optionsTree[da]?.[c1]?.[0]?.tenFile || "");
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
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
                            Tên tượng *
                          </label>
                          <select
                            value={cumChiTiet}
                            onChange={(e) => {
                              const c = e.target.value;
                              setCumChiTiet(c);
                              setTenFile(optionsTree[duAn]?.[c]?.[0]?.tenFile || "");
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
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
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                          >
                            {filesList.map((f) => (
                              <option key={f.tenFile} value={f.tenFile}>
                                {f.priority <= 2 ? "⚡ " : ""}
                                {f.tenFile} ({f.trangThai})
                              </option>
                            ))}
                          </select>
                          {(() => {
                            const pf = projectFiles.find(
                              (p) =>
                                p.duAn === duAn &&
                                p.cumChiTiet === cumChiTiet &&
                                p.tenFile === tenFile
                            );
                            if (!pf?.klSliceGram || pf.klSliceGram <= 0) return null;
                            return (
                              <p className="mt-1 text-[11px] font-semibold text-indigo-700">
                                KL slice dự kiến: {formatSliceWeight(pf.klSliceGram)}
                              </p>
                            );
                          })()}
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
                                className="w-full rounded-lg border border-sky-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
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

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={openPlasticMode}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 py-2.5 text-xs font-bold text-teal-800 active:bg-teal-100"
                      >
                        <Package className="h-4 w-4" />
                        Lắp nhựa cho máy
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMsg(null);
                            setMode("fault");
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-red-50 py-2.5 text-xs font-bold text-red-700 active:bg-red-100"
                        >
                          <AlertTriangle className="h-4 w-4" />
                          Báo lỗi máy
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMsg(null);
                            setMode("maint");
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-800 active:bg-amber-100"
                        >
                          <Wrench className="h-4 w-4" />
                          Bảo trì / Bảo dưỡng
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {mode === "fault" && (
                  <form onSubmit={handleReportFault} className="space-y-3 rounded-xl border border-red-200 bg-red-50/40 p-3">
                    <div className="text-xs font-extrabold text-red-800">
                      Báo lỗi máy (Hiển thị ở cột Máy lỗi)
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="block text-xs font-bold text-slate-700">
                          Mô tả lỗi máy *
                        </label>
                        <VoiceInputButton
                          context="error"
                          compact
                          onResult={(v) => setFaultDesc(v.cleanText)}
                        />
                      </div>
                      <input
                        type="text"
                        required
                        value={faultDesc}
                        onChange={(e) => {
                          setFaultDesc(e.target.value);
                          setFaultHardwareConfirmed(false);
                        }}
                        placeholder="VD: Kẹt nhựa cụm đùn, lỗi màn hình, hỏng nguồn..."
                        className="w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {[
                          "Kẹt nhựa cụm đùn",
                          "Gãy bánh răng đùn",
                          "Lỗi trục X / Y / Z",
                          "Lỗi màn hình",
                          "Lỗi main / nguồn",
                          "Hỏng đầu phun / nhiệt",
                        ].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setFaultDesc(preset);
                              setFaultHardwareConfirmed(false);
                            }}
                            className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 active:bg-red-100"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    {idleFaultCls && !idleFaultCls.needsHardwareRepair && idleFaultCls.confidence !== "low" && (
                      <div className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">
                        <div className="font-extrabold">
                          AI nhận diện đây không phải lỗi hỏng phần cứng
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          {idleFaultCls.reason}. Máy hiện đang <b>Rảnh sẵn</b>, có thể quay lại chọn file in tiếp luôn mà không cần gọi KTV sửa!
                        </p>
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setMsg(null);
                              setFaultDesc("");
                              setFaultHardwareConfirmed(false);
                              setMode("main");
                            }}
                            className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white"
                          >
                            Quay lại cho in tiếp luôn
                          </button>
                          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={faultHardwareConfirmed}
                              onChange={(e) => setFaultHardwareConfirmed(e.target.checked)}
                            />
                            Máy có lỗi cơ khí / phần cứng thật cần KTV kiểm tra
                          </label>
                        </div>
                      </div>
                    )}
                    <PhotoCaptureInput
                      key={`${scope}-fault`}
                      label="Ảnh lỗi máy"
                      source={`${selectedMachine.tenMay} - Báo lỗi máy`}
                      value={faultAnh}
                      onChange={setFaultAnh}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMsg(null);
                          setMode("main");
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700"
                      >
                        Quay lại
                      </button>
                      <button
                        type="submit"
                        disabled={
                          busy ||
                          !faultDesc.trim() ||
                          Boolean(
                            idleFaultCls &&
                              !idleFaultCls.needsHardwareRepair &&
                              idleFaultCls.confidence !== "low" &&
                              !faultHardwareConfirmed
                          )
                        }
                        className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Xác nhận Báo lỗi
                      </button>
                    </div>
                  </form>
                )}

                {mode === "maint" && (
                  <form onSubmit={handleReportMaint} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                    <div className="text-xs font-extrabold text-amber-900">
                      Bảo trì / Bảo dưỡng máy (Hiển thị ở mục Bảo trì / Bảo dưỡng)
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label className="block text-xs font-bold text-slate-700">
                          Hạng mục bảo trì / bảo dưỡng *
                        </label>
                        <VoiceInputButton
                          context="maint"
                          compact
                          onResult={(v) => setMaintDesc(v.cleanText)}
                        />
                      </div>
                      <input
                        type="text"
                        required
                        value={maintDesc}
                        onChange={(e) => setMaintDesc(e.target.value)}
                        placeholder="VD: Vệ sinh trục, tra dầu, thay đầu phun định kỳ, căn bàn..."
                        className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                    <PhotoCaptureInput key={scope}
                      label="Ảnh tình trạng máy"
                      source={`${selectedMachine.tenMay} - Bảo trì / Bảo dưỡng`}
                      value={maintAnh}
                      onChange={setMaintAnh}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMsg(null);
                          setMode("main");
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700"
                      >
                        Quay lại
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 rounded-xl bg-amber-600 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Xác nhận Bảo trì / Bảo dưỡng
                      </button>
                    </div>
                  </form>
                )}
                  </>
                )}
              </div>
            )}

            {/* Shared Mode: Lắp nhựa cho máy (trừ thẳng vào nhựa cụm tượng) */}
            {mode === "plastic" && (
              <form onSubmit={handleMountPlastic} className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-3 py-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-teal-900">
                    <Package className="h-4 w-4 text-teal-700" />
                    Lắp nhựa cho {selectedMachine.tenMay}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("main");
                      setMsg(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-teal-700"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Quay lại
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Dự án *
                  </label>
                  <select
                    required
                    value={plDuAn}
                    onChange={(e) => {
                      const da = e.target.value;
                      setPlDuAn(da);
                      const nextStatues = statuesForPlasticProject(da);
                      setPlCumChiTiet(nextStatues[0] || "");
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  >
                    <option value="">-- Chọn Dự án --</option>
                    {plasticProjects.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tên tượng / Cụm chi tiết trừ nhựa *
                  </label>
                  <select
                    required
                    value={plCumChiTiet}
                    onChange={(e) => setPlCumChiTiet(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  >
                    <option value="">-- Chọn Tên tượng --</option>
                    {plasticStatues.map((c) => {
                      const bal = clusterPlasticBalances.find(
                        (b) => b.duAn === plDuAn && b.cumChiTiet === c
                      );
                      return (
                        <option key={c} value={c}>
                          {c}
                          {bal ? ` (Còn ${bal.remainingKg} Kg)` : " (Chưa chia nhựa)"}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {plDuAn && plCumChiTiet && (
                  selectedStatueBalance ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700">
                          Nhựa cụm {plCumChiTiet}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                            selectedStatueBalance.remainingKg <= 0
                              ? "bg-red-100 text-red-700"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          Còn {selectedStatueBalance.remainingKg} Kg
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Đã chia: <b>{selectedStatueBalance.allocatedKg} Kg</b> • Đã lắp máy:{" "}
                        <b>{selectedStatueBalance.mountedKg} Kg</b>
                        {totalPlasticKg > 0 && (
                          <>
                            {" "}
                            • Sau lắp này:{" "}
                            <b
                              className={
                                selectedStatueBalance.remainingKg - totalPlasticKg < 0
                                  ? "text-red-600"
                                  : "text-teal-700"
                              }
                            >
                              {Number(
                                (selectedStatueBalance.remainingKg - totalPlasticKg).toFixed(2)
                              )}{" "}
                              Kg
                            </b>
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                      Cụm tượng <b>{plCumChiTiet}</b> chưa có phiếu &ldquo;Chia nhựa cho Cụm&rdquo;. Vẫn ghi nhận lắp máy (còn lại sẽ ghi âm -{totalPlasticKg} Kg đến khi chia bổ sung).
                    </div>
                  )
                )}

                {!isIemai ? (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <label className="block text-xs font-bold text-slate-600">
                      Quy cách &amp; Số cuộn lắp máy *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[1, 3].map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setPlUnitKg(u as 1 | 3)}
                          className={`rounded-xl border py-2 text-xs font-bold ${
                            plUnitKg === u
                              ? "border-teal-600 bg-teal-600 text-white"
                              : "border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          Cuộn {u} Kg
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setPlQty(String(n))}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                            plQty === String(n)
                              ? "border-teal-600 bg-teal-50 text-teal-800"
                              : "border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          {n} cuộn
                        </button>
                      ))}
                      <input
                        type="number"
                        step="any"
                        min="0.1"
                        required
                        value={plQty}
                        onChange={(e) => setPlQty(e.target.value)}
                        className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div className="text-right text-[11px] font-bold text-teal-800">
                      Tổng trừ cụm tượng: {totalPlasticKg} Kg
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <label className="block text-xs font-bold text-slate-600">
                      Số Kg nhựa hạt nạp máy Fast-Jet-1500 *
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[5, 10, 20, 25].map((kg) => (
                        <button
                          key={kg}
                          type="button"
                          onClick={() => setPlQty(String(kg))}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                            plQty === String(kg)
                              ? "border-teal-600 bg-teal-50 text-teal-800"
                              : "border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          {kg} Kg
                        </button>
                      ))}
                      <input
                        type="number"
                        step="any"
                        min="0.1"
                        required
                        value={plQty}
                        onChange={(e) => setPlQty(e.target.value)}
                        className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("main");
                      setMsg(null);
                    }}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    disabled={busy || totalPlasticKg <= 0}
                    className="flex-1 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-60"
                  >
                    {busy
                      ? "Đang trừ nhựa..."
                      : `Xác nhận Lắp nhựa (-${totalPlasticKg} Kg)`}
                  </button>
                </div>
              </form>
            )}

            {/* Case 3: Máy đang Lỗi / Đang sửa -> KTV nhận sửa & hoàn tất ngay tại đây */}
            {(selectedMachine.status === "Lỗi" ||
              selectedMachine.status === "Đang sửa" ||
              (selectedMachine.status === "Bảo trì" && selectedMachine.openError)) && (
              <div className="space-y-3">
                <div className={`rounded-xl border p-3 text-sm ${selectedMachine.openError?.isMaintenance ? "border-amber-200 bg-amber-50 text-amber-900" : "border-red-200 bg-red-50 text-red-900"}`}>
                  <div className="font-bold">
                    Máy đang ở trạng thái: {selectedMachine.status}
                  </div>
                  <div className="mt-1 text-xs">
                    {selectedMachine.openError?.isMaintenance ? "Hạng mục" : "Sự cố"}: {selectedMachine.openError?.moTaLoi || "Chưa rõ mô tả"}
                  </div>
                  <div className="mt-0.5 text-xs">
                    Người báo: {selectedMachine.openError?.nhanVien || "—"} • KTV:{" "}
                    {selectedMachine.openError?.ktvKhacPhuc || "Chưa nhận"}
                  </div>
                  {selectedMachine.openError && (
                    <div className="mt-2">
                      <PhotoStrip
                        items={[
                          { url: selectedMachine.openError.anhLoi, label: "Ảnh lỗi", stage: "error" },
                          { url: selectedMachine.openError.anhMau, label: "Ảnh mẫu", stage: "error" },
                          { url: selectedMachine.openError.anhBienBan, label: "Biên bản", stage: "error" },
                        ]}
                      />
                    </div>
                  )}
                </div>

                {canFix && selectedMachine.openError ? (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={fixNote}
                        onChange={(e) => setFixNote(e.target.value)}
                        placeholder="Biện pháp sửa chữa (VD: Thay đầu phun mới, căn bàn...)"
                        className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                      <VoiceInputButton
                        context="repair"
                        compact
                        onResult={(v) => setFixNote(v.cleanText)}
                      />
                    </div>
                    <PhotoCaptureInput key={scope}
                      label="Ảnh xác nhận đã sửa xong *"
                      source={`${selectedMachine.tenMay} - Đã sửa xong`}
                      value={fixPhoto}
                      onChange={setFixPhoto}
                    />
                    <div className="flex gap-2">
                      {selectedMachine.openError.trangThaiXuLy !== "Đang sửa" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRepairInDrawer("claim")}
                          className="flex-1 rounded-xl border border-amber-400 bg-amber-100 py-2 text-xs font-bold text-amber-900"
                        >
                          {selectedMachine.openError.isMaintenance ? "Nhận bảo trì" : "Nhận sửa máy"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy || !fixPhoto}
                        onClick={() => void handleRepairInDrawer("resolve")}
                        className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {selectedMachine.openError.isMaintenance ? "Hoàn tất bảo trì" : "Đã sửa xong"} (Trả máy Rảnh)
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    KTV bảo trì / Trưởng ca nhận sửa và xác nhận hoàn tất trước khi in tiếp.
                  </p>
                )}
              </div>
            )}

            {/* Lịch sử lắp nhựa của máy */}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowPlasticHistory((s) => !s)}
                className="flex w-full items-center justify-between text-xs font-bold text-teal-800"
              >
                <span className="flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-teal-600" />
                  Lịch sử lắp nhựa ({selectedMachine.totalPlasticMounts || 0} lần •{" "}
                  {(selectedMachine.totalPlasticMountedKg || 0).toLocaleString("vi-VN")} Kg)
                </span>
                {showPlasticHistory ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {!showPlasticHistory &&
                selectedMachine.recentPlasticMounts &&
                selectedMachine.recentPlasticMounts.length > 0 && (
                  <div className="mt-1 truncate text-[11px] text-slate-500">
                    Gần nhất:{" "}
                    <b>
                      {selectedMachine.recentPlasticMounts[0].ngay}{" "}
                      {selectedMachine.recentPlasticMounts[0].gio}
                    </b>{" "}
                    • +{selectedMachine.recentPlasticMounts[0].soKg} Kg
                    {selectedMachine.recentPlasticMounts[0].nguoiLap
                      ? ` • ${selectedMachine.recentPlasticMounts[0].nguoiLap}`
                      : ""}
                    {selectedMachine.recentPlasticMounts[0].duAn
                      ? ` (${selectedMachine.recentPlasticMounts[0].duAn}${
                          selectedMachine.recentPlasticMounts[0].cumChiTiet
                            ? ` / ${selectedMachine.recentPlasticMounts[0].cumChiTiet}`
                            : ""
                        })`
                      : ""}
                  </div>
                )}
              {showPlasticHistory && (
                <div className="mt-2 space-y-1.5">
                  {selectedMachine.recentPlasticMounts &&
                  selectedMachine.recentPlasticMounts.length > 0 ? (
                    selectedMachine.recentPlasticMounts.map((pm) => (
                      <div
                        key={pm.id}
                        className="rounded-xl border border-teal-100 bg-teal-50/50 px-2.5 py-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">
                            {pm.ngay} {pm.gio}
                            {pm.nguoiLap ? ` • ${pm.nguoiLap}` : ""}
                          </span>
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            +{pm.soKg} Kg
                          </span>
                        </div>
                        {(pm.duAn || pm.cumChiTiet) && (
                          <div className="mt-0.5 text-slate-600">
                            {[pm.duAn, pm.cumChiTiet].filter(Boolean).join(" • ")}
                          </div>
                        )}
                        {pm.anhChungTu && (
                          <div className="mt-1">
                            <PhotoStrip
                              size="sm"
                              items={[
                                { url: pm.anhChungTu, label: "Chứng từ", stage: "done" },
                              ]}
                            />
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-center text-[11px] text-slate-500">
                      Chưa ghi nhận lần lắp nhựa nào trên máy này.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Lịch sử 10 lượt gần nhất của máy */}
            {selectedMachine.recentRuns && selectedMachine.recentRuns.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowHistory((s) => !s)}
                  className="flex w-full items-center justify-between text-xs font-bold text-slate-600"
                >
                  <span className="flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5" />
                    Lịch sử in gần đây ({selectedMachine.recentRuns.length} lượt)
                  </span>
                  {showHistory ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {showHistory && (
                  <div className="mt-2 space-y-1.5">
                    {selectedMachine.recentRuns.map((r) => {
                      const st: PhotoStage =
                        r.trangThai === "Chờ bàn giao"
                          ? "handover"
                          : r.trangThai === "Lỗi" || r.trangThai === "Không đạt"
                          ? "error"
                          : "done";
                      const lblMau =
                        st === "handover"
                          ? "Bàn giao"
                          : st === "error"
                          ? "Ảnh lỗi"
                          : "In xong";
                      return (
                        <div
                          key={r.id}
                          className="rounded-xl border border-slate-100 bg-slate-50 px-2.5 py-2 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-bold text-slate-900">
                              {r.tenFile || r.duAn}
                            </span>
                            <span className="shrink-0 font-semibold text-blue-700">
                              {r.trangThai}
                            </span>
                          </div>
                          <div className="text-slate-500">
                            {r.ngay} {r.gio} • {r.tenNv}
                            {r.klTongGram > 0 ? ` • ${r.klTongGram}g` : ""}
                          </div>
                          <PhotoStrip
                            size="sm"
                            items={[
                              { url: r.anhMau, label: lblMau, stage: st },
                              { url: r.anhBienBan, label: "Biên bản", stage: st },
                            ]}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
  );
}
