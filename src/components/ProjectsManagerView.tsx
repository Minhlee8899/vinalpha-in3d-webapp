"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  Edit3,
  FolderKanban,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { ClusterTab } from "@/lib/constants";
import type {
  AllocationRow,
  ClusterPlasticBalance,
  ProjectRow,
} from "@/lib/factory";
import type { DashboardStats } from "./DashboardTab";
import {
  resolveStatueSummary,
  StatueSummaryPanel,
} from "./StatueSummaryCard";
import {
  canSlicerModifyStatueFiles,
  type TeamInfo,
  type UserTeamContext,
} from "@/lib/team-rules";
import { formatSliceWeight } from "@/lib/slice-weights";
import type { MaterialItem } from "./AdminTab";
import {
  AddProjectFilesModal,
  ClusterAllocationFieldset,
  defaultPlasticMaterialCode,
  StatuePlasticFieldset,
  TeamAndSlicerFieldset,
} from "./AddProjectFilesModal";
import { DeckThumb, PhotoStrip, type PhotoItem } from "./ImageWidgets";

interface ProjectsManagerViewProps {
  projectFiles: ProjectRow[];
  projectNames: string[];
  materials?: MaterialItem[];
  allocations?: AllocationRow[];
  teams?: TeamInfo[];
  slicerAccounts?: Array<{ maNv: string; tenNv: string }>;
  hauKyAccounts?: Array<{ maNv: string; tenNv: string }>;
  teamContext?: UserTeamContext | null;
  stats?: DashboardStats | null;
  clusterPlasticBalances?: ClusterPlasticBalance[];
  focusTarget?: { duAn: string; cumChiTiet: string; seq: number } | null;
  isBoss?: boolean;
  canEdit: boolean;
  canManage: boolean;
  onSelectStatue?: (target: { duAn: string; cumChiTiet: string }) => void;
  onTriggerReprint: (prefill: {
    duAn: string;
    cumChiTiet: string;
    tenFile: string;
  }) => void;
  onAfterMutate: () => Promise<void>;
}

const EDITABLE_STATUSES = [
  "Chờ in",
  "Đang in",
  "Chờ bàn giao",
  "Chờ Hậu kỳ nhận",
  "Chờ Slicing duyệt trả về",
  "Hoàn thành",
  "Chờ in lại (Bỏ)",
  "Chờ cắt",
  "Đã cắt",
  "Đã in xong (chờ mảnh khác)",
];

function badgeClass(status: string) {
  const s = status.trim();
  if (s === "Hoàn thành") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (s === "Đang in") return "bg-blue-50 text-blue-700 border-blue-200";
  if (s === "Chờ bàn giao") return "bg-orange-50 text-orange-700 border-orange-200";
  if (s === "Chờ Hậu kỳ nhận")
    return "bg-indigo-50 text-indigo-700 border-indigo-200";
  if (s === "Chờ Slicing duyệt trả về")
    return "bg-rose-50 text-rose-700 border-rose-200";
  if (s === "Chờ nhập file") return "bg-amber-50 text-amber-800 border-amber-200";
  if (s === "Chờ in lại (Bỏ)") return "bg-red-50 text-red-700 border-red-200";
  if (s === "Chờ cắt" || s === "Đã cắt")
    return "bg-purple-50 text-purple-700 border-purple-200";
  return "bg-sky-50 text-sky-700 border-sky-200";
}

export function ProjectsManagerView({
  projectFiles,
  projectNames,
  materials,
  allocations = [],
  teams = [],
  slicerAccounts = [],
  hauKyAccounts = [],
  teamContext = null,
  stats = null,
  clusterPlasticBalances = [],
  focusTarget = null,
  isBoss = false,
  canEdit,
  canManage,
  onSelectStatue,
  onTriggerReprint,
  onAfterMutate,
}: ProjectsManagerViewProps) {
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [selectedCum, setSelectedCum] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!focusTarget?.duAn || !focusTarget?.cumChiTiet) return;
    setSelectedProject(focusTarget.duAn);
    setSelectedCum(focusTarget.cumChiTiet);
    setQuery("");
  }, [focusTarget]);

  // Floating + sheet & modals
  const [showFabMenu, setShowFabMenu] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [modalPrefill, setModalPrefill] = useState<{
    duAn?: string;
    cum?: string;
  } | null>(null);
  const [showCloneModal, setShowCloneModal] = useState(false);
  const [editTarget, setEditTarget] = useState<ProjectRow | null>(null);

  // Edit statue modal (TBP / Quản lý only)
  const [editStatueTarget, setEditStatueTarget] = useState<{
    duAn: string;
    cumChiTiet: string;
  } | null>(null);
  const [stNgayGiao, setStNgayGiao] = useState("");
  const [stGhiChu, setStGhiChu] = useState("");
  const [stToDoi, setStToDoi] = useState("");
  const [stSlicerMa, setStSlicerMa] = useState("");
  const [stHauKyMa, setStHauKyMa] = useState("");
  const [stClusters, setStClusters] = useState<ClusterTab[]>([]);
  const [stAddPlasticKg, setStAddPlasticKg] = useState("");
  const [stMaVtNhua, setStMaVtNhua] = useState("NHUA-1KG");

  // Clone cluster state
  const [cloneDuAn, setCloneDuAn] = useState(projectNames[0] || "");
  const [cloneSourceCum, setCloneSourceCum] = useState("");
  const [cloneTargetCum, setCloneTargetCum] = useState("");
  const [cloneNgayGiao, setCloneNgayGiao] = useState("");
  const [cloneGhiChu, setCloneGhiChu] = useState("");
  const [cloneKhoiLuongKg, setCloneKhoiLuongKg] = useState("");
  const [cloneMaVtNhua, setCloneMaVtNhua] = useState("NHUA-1KG");
  const [cloneClusters, setCloneClusters] = useState<ClusterTab[]>([]);
  const [cloneToDoi, setCloneToDoi] = useState("");
  const [cloneSlicerMa, setCloneSlicerMa] = useState("");
  const [cloneHauKyMa, setCloneHauKyMa] = useState("");

  // Edit single file state
  const [editTenFile, setEditTenFile] = useState("");
  const [editStatus, setEditStatus] = useState("Chờ in");
  const [editNgayGiao, setEditNgayGiao] = useState("");
  const [editGhiChu, setEditGhiChu] = useState("");
  const [editKlSliceGram, setEditKlSliceGram] = useState("");

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Level 1: Dự án
  const projectsList = useMemo(() => {
    const names = Array.from(
      new Set(projectFiles.map((p) => p.duAn).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "vi"));
    return names.map((duAn) => {
      const files = projectFiles.filter((p) => p.duAn === duAn);
      const realFiles = files.filter((f) => Boolean(f.tenFile));
      const cums = new Set(files.map((f) => f.cumChiTiet).filter(Boolean));
      const waitingStatues = new Set(
        files.filter((f) => !f.tenFile).map((f) => f.cumChiTiet).filter(Boolean)
      ).size;
      const ht = realFiles.filter((f) => f.trangThai === "Hoàn thành").length;
      const totalSliceGram = realFiles.reduce(
        (sum, f) => sum + (f.klSliceGram || 0),
        0
      );
      return {
        duAn,
        total: realFiles.length,
        cumCount: cums.size,
        waitingStatues,
        ht,
        totalSliceGram,
        pct: realFiles.length > 0 ? Math.round((ht * 100) / realFiles.length) : 0,
      };
    });
  }, [projectFiles]);

  const allocMap = useMemo(() => {
    const m = new Map<string, AllocationRow>();
    for (const a of allocations) {
      m.set(`${a.duAn} | ${a.cumChiTiet}`, a);
    }
    return m;
  }, [allocations]);

  function canAddFileToStatue(duAn: string, cumChiTiet: string): boolean {
    if (isBoss) return true;
    if (!canEdit || !teamContext) return false;
    const alloc = allocMap.get(`${duAn} | ${cumChiTiet}`);
    return canSlicerModifyStatueFiles(teamContext, alloc || { cumChiTiet }).ok;
  }

  function canEditOrRenameFile(item: ProjectRow): boolean {
    if (isBoss) return true;
    if (!item.tenFile) return false;
    return canAddFileToStatue(item.duAn, item.cumChiTiet);
  }

  // Level 2: Cụm chi tiết trong Dự án
  const cumsInProject = useMemo(() => {
    if (!selectedProject) return [];
    const files = projectFiles.filter((p) => p.duAn === selectedProject);
    const names = Array.from(
      new Set(files.map((f) => f.cumChiTiet || "(Chung)"))
    ).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
    return names.map((cum) => {
      const cFiles = files.filter((f) => (f.cumChiTiet || "(Chung)") === cum);
      const realFiles = cFiles.filter((f) => Boolean(f.tenFile));
      const isAwaitingFiles = realFiles.length === 0;
      const ht = realFiles.filter((f) => f.trangThai === "Hoàn thành").length;
      const totalSliceGram = realFiles.reduce(
        (sum, f) => sum + (f.klSliceGram || 0),
        0
      );
      const dl = cFiles.find((f) => f.ngayGiaoHang)?.ngayGiaoHang || "";
      const note = cFiles.find((f) => f.ghiChu)?.ghiChu || "";
      const alloc = allocMap.get(`${selectedProject} | ${cum}`);
      return {
        cum,
        total: realFiles.length,
        isAwaitingFiles,
        ht,
        totalSliceGram,
        pct: realFiles.length > 0 ? Math.round((ht * 100) / realFiles.length) : 0,
        ngayGiaoHang: dl,
        ghiChu: note,
        alloc,
      };
    });
  }, [projectFiles, selectedProject, allocMap]);

  // Available source clusters for Clone modal
  const cloneSourceCums = useMemo(() => {
    if (!cloneDuAn) return [];
    return Array.from(
      new Set(
        projectFiles
          .filter((p) => p.duAn === cloneDuAn && p.cumChiTiet)
          .map((p) => p.cumChiTiet)
      )
    ).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
  }, [projectFiles, cloneDuAn]);

  // Level 3 or search results
  const visibleFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = projectFiles;
    if (selectedProject) {
      list = list.filter((p) => p.duAn === selectedProject);
      if (selectedCum) {
        list = list.filter((p) => (p.cumChiTiet || "(Chung)") === selectedCum);
      }
    }
    if (q) {
      list = list.filter((p) =>
        `${p.duAn} ${p.cumChiTiet} ${p.tenFile} ${p.mayIn} ${p.trangThai}`
          .toLowerCase()
          .includes(q)
      );
    }
    return list;
  }, [projectFiles, selectedProject, selectedCum, query]);

  async function handleCloneCluster(e: React.FormEvent) {
    e.preventDefault();
    const parsedKg = cloneKhoiLuongKg.trim() ? Number(cloneKhoiLuongKg) : 0;
    if (cloneKhoiLuongKg.trim() && (!Number.isFinite(parsedKg) || parsedKg <= 0)) {
      setMsg({ type: "err", text: "Khối lượng nhựa của tượng phải lớn hơn 0 (Kg)" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const cloneSlicerObj = slicerAccounts.find((s) => s.maNv === cloneSlicerMa);
      const cloneHauKyObj = hauKyAccounts.find((h) => h.maNv === cloneHauKyMa);
      const res = await fetch("/api/projects/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          duAn: cloneDuAn,
          sourceCum: cloneSourceCum,
          targetCum: cloneTargetCum,
          ngayGiaoHang: cloneNgayGiao,
          ghiChu: cloneGhiChu,
          khoiLuongNhuaKg: parsedKg > 0 ? parsedKg : 0,
          maVtNhua: cloneMaVtNhua,
          clusters: isBoss && cloneClusters.length > 0 ? cloneClusters : undefined,
          toDoi: isBoss && cloneToDoi ? cloneToDoi : undefined,
          slicerMaNv: isBoss && cloneSlicerMa ? cloneSlicerMa : undefined,
          slicerTenNv:
            isBoss && cloneSlicerMa
              ? cloneSlicerObj?.tenNv || cloneSlicerMa
              : undefined,
          hauKyMaNv: isBoss && cloneHauKyMa ? cloneHauKyMa : undefined,
          hauKyTenNv:
            isBoss && cloneHauKyMa
              ? cloneHauKyObj?.tenNv || cloneHauKyMa
              : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không nhân bản được");
      setShowCloneModal(false);
      setCloneTargetCum("");
      setCloneGhiChu("");
      setCloneKhoiLuongKg("");
      setCloneClusters([]);
      setCloneToDoi("");
      setCloneSlicerMa("");
      setCloneHauKyMa("");
      setMsg({ type: "ok", text: json.message || "Đã nhân bản cụm tượng" });
      await onAfterMutate();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi" });
    } finally {
      setBusy(false);
    }
  }

  function openEditStatueModal(c: (typeof cumsInProject)[number]) {
    if (!selectedProject) return;
    setEditStatueTarget({ duAn: selectedProject, cumChiTiet: c.cum });
    setStNgayGiao(c.ngayGiaoHang || "");
    setStGhiChu(c.ghiChu || "");
    setStToDoi(c.alloc?.toDoi || "");
    setStSlicerMa(c.alloc?.slicerMaNv || "");
    setStHauKyMa(c.alloc?.hauKyMaNv || "");
    setStClusters(c.alloc ? [...c.alloc.allowedClusters] : []);
    setStAddPlasticKg("");
    setStMaVtNhua(defaultPlasticMaterialCode(materials));
  }

  async function handleSaveStatueEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editStatueTarget) return;
    const addKg = stAddPlasticKg.trim() ? Number(stAddPlasticKg) : 0;
    if (stAddPlasticKg.trim() && (!Number.isFinite(addKg) || addKg <= 0)) {
      setMsg({ type: "err", text: "Khối lượng nhựa cấp thêm phải lớn hơn 0" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const slicerObj = slicerAccounts.find((s) => s.maNv === stSlicerMa);
      const hauKyObj = hauKyAccounts.find((h) => h.maNv === stHauKyMa);
      const res = await fetch("/api/projects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "statue",
          duAn: editStatueTarget.duAn,
          cumChiTiet: editStatueTarget.cumChiTiet,
          ngayGiaoHang: stNgayGiao,
          ghiChu: stGhiChu,
          clusters: stClusters,
          toDoi: stToDoi,
          slicerMaNv: stSlicerMa,
          slicerTenNv: slicerObj?.tenNv || stSlicerMa,
          hauKyMaNv: stHauKyMa,
          hauKyTenNv: hauKyObj?.tenNv || stHauKyMa,
          addPlasticKg: addKg > 0 ? addKg : 0,
          maVtNhua: stMaVtNhua,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không sửa được thông tin tượng");
      setEditStatueTarget(null);
      setMsg({
        type: "ok",
        text: json.message || `Đã cập nhật ${editStatueTarget.cumChiTiet}`,
      });
      await onAfterMutate();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi" });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    const trimmedFileName = editTenFile.trim();
    if (editTarget.tenFile && !trimmedFileName) {
      setMsg({ type: "err", text: "Tên file không được để trống" });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = {
        rowNum: editTarget.rowNum,
      };
      if (editTarget.tenFile) {
        payload.tenFile = trimmedFileName;
      }
      if (isBoss) {
        payload.trangThai = editStatus;
        payload.ngayGiaoHang = editNgayGiao;
        payload.ghiChu = editGhiChu;
        payload.klSliceGram = editKlSliceGram;
      }
      const res = await fetch("/api/projects", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không sửa được");
      setEditTarget(null);
      setMsg({
        type: "ok",
        text: json.message || `Đã cập nhật ${trimmedFileName || editTarget.tenFile}`,
      });
      await onAfterMutate();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi" });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteFile(item: ProjectRow) {
    if (!window.confirm(`Xóa file "${item.tenFile}" khỏi ${item.duAn} / ${item.cumChiTiet}?`)) {
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/projects", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowNum: item.rowNum }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không xóa được");
      setMsg({ type: "ok", text: json.message || "Đã xóa file" });
      await onAfterMutate();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi" });
    } finally {
      setBusy(false);
    }
  }

  const showFiles = Boolean(query.trim() || (selectedProject && selectedCum));

  return (
    <div className="space-y-3 p-3 pb-28">
      {/* Header + Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            {selectedProject ? (
              <button
                type="button"
                onClick={() => {
                  if (selectedCum) setSelectedCum(null);
                  else setSelectedProject(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700"
              >
                <ArrowLeft className="h-4 w-4" />
                {selectedCum ? `Quay lại ${selectedProject}` : "Tất cả Dự án"}
              </button>
            ) : (
              <div className="text-sm font-extrabold text-slate-900">
                Quản lý Dự án ({projectsList.length} dự án • {projectFiles.length} file)
              </div>
            )}
            <div className="truncate text-[11px] text-slate-500">
              {selectedProject
                ? selectedCum
                  ? `${selectedProject} → ${selectedCum}`
                  : `${selectedProject} • Chọn Cụm tượng`
                : "Chọn Dự án → Cụm tượng hoặc bấm + để tạo Dự án / Nhân bản"}
            </div>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm file, cụm tượng, dự án..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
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

      {/* Level 1: Projects */}
      {!selectedProject && !query.trim() && (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {projectsList.map((p) => (
            <button
              key={p.duAn}
              type="button"
              onClick={() => {
                setSelectedProject(p.duAn);
                setSelectedCum(null);
              }}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-slate-50"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <FolderKanban className="h-4 w-4 shrink-0 text-blue-600" />
                  <span className="truncate text-sm font-extrabold text-slate-900">
                    {p.duAn}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <span>
                    {p.total} file • {p.cumCount} cụm • HT: {p.ht} ({p.pct}%)
                    {p.totalSliceGram > 0
                      ? ` • KL slice: ${(p.totalSliceGram / 1000).toFixed(2).replace(".", ",")} Kg`
                      : ""}
                  </span>
                  {p.waitingStatues > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      Chờ điền file ({p.waitingStatues})
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          ))}
        </div>
      )}

      {/* Level 2: Cụm chi tiết inside Dự án */}
      {selectedProject && !selectedCum && !query.trim() && (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {cumsInProject.map((c) => (
            <div
              key={c.cum}
              className="flex items-center justify-between gap-2 px-4 py-3"
            >
              <button
                type="button"
                onClick={() => setSelectedCum(c.cum)}
                className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left active:bg-slate-50"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 shrink-0 text-indigo-600" />
                    <span className="truncate text-sm font-extrabold text-slate-900">
                      {c.cum}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {c.isAwaitingFiles ? (
                      <span className="font-semibold text-amber-700">
                        Chưa có file in • Chờ Slicing
                      </span>
                    ) : (
                      `HT ${c.ht}/${c.total} (${c.pct}%)`
                    )}
                    {c.totalSliceGram > 0
                      ? ` • KL slice: ${(c.totalSliceGram / 1000).toFixed(2).replace(".", ",")} Kg`
                      : ""}
                    {c.ngayGiaoHang ? ` • Giao: ${c.ngayGiaoHang}` : ""}
                  </div>
                  {(c.alloc?.toDoi || c.alloc?.slicerTenNv) && (
                    <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                      {c.alloc?.toDoi && (
                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-indigo-800">
                          {c.alloc.toDoi}
                        </span>
                      )}
                      {c.alloc?.slicerTenNv && (
                        <span className="rounded-full bg-purple-50 border border-purple-200 px-2 py-0.5 text-purple-800">
                          SL: {c.alloc.slicerTenNv}
                        </span>
                      )}
                      {c.alloc?.hauKyTenNv && (
                        <span className="rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-teal-800">
                          HK: {c.alloc.hauKyTenNv}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                      c.isAwaitingFiles
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {c.isAwaitingFiles ? "Chờ file" : c.total}
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                {isBoss && c.cum !== "(Chung)" && (
                  <button
                    type="button"
                    onClick={() => openEditStatueModal(c)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700"
                  >
                    Sửa
                  </button>
                )}
                {c.cum !== "(Chung)" && canAddFileToStatue(selectedProject, c.cum) && (
                  <button
                    type="button"
                    onClick={() => {
                      setModalPrefill({
                        duAn: selectedProject,
                        cum: c.cum,
                      });
                      setShowAddModal(true);
                    }}
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm ${
                      c.isAwaitingFiles
                        ? "bg-amber-600 active:bg-amber-700"
                        : "bg-blue-600 active:bg-blue-700"
                    }`}
                  >
                    {c.isAwaitingFiles ? "+ Điền file" : "+ File"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Level 3: File list (+ inline 8-metric statue summary when viewing a statue) */}
      {showFiles && (
        <div className="space-y-2">
          {selectedProject &&
            selectedCum &&
            selectedCum !== "(Chung)" &&
            !query.trim() && (
              <StatueSummaryPanel
                compact
                statue={resolveStatueSummary({
                  stats,
                  duAn: selectedProject,
                  cumChiTiet: selectedCum,
                  projectFiles,
                  clusterPlasticBalances,
                })}
              />
            )}
          <div className="px-1 text-xs text-slate-500">
            Hiển thị <b className="text-slate-900">{Math.min(120, visibleFiles.length)}</b> /{" "}
            <b className="text-slate-900">{visibleFiles.length}</b> file
          </div>
          {visibleFiles.slice(0, 120).map((item) => {
            const filePhotos: PhotoItem[] =
              item.photos && item.photos.length > 0
                ? item.photos
                : [
                    { url: item.anhMau || "", label: "Ảnh mẫu", stage: "done" },
                    { url: item.anhBienBan || "", label: "Biên bản", stage: "done" },
                    { url: item.anhFileCat || "", label: "Ảnh cắt", stage: "cut" },
                  ];
            const validCount = filePhotos.filter((p) => p.url).length;
            const isCompleted = item.trangThai === "Hoàn thành";
            return (
              <div
                key={`${item.rowNum}-${item.tenFile}`}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      {onSelectStatue && item.duAn && item.cumChiTiet ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectStatue({
                              duAn: item.duAn,
                              cumChiTiet: item.cumChiTiet,
                            })
                          }
                          className="min-w-0 truncate text-left text-xs font-bold text-blue-700 underline decoration-blue-200 underline-offset-2"
                        >
                          {item.duAn} • {item.cumChiTiet}
                        </button>
                      ) : (
                        <span className="min-w-0 truncate text-xs font-bold text-blue-700">
                          {item.duAn} • {item.cumChiTiet}
                        </span>
                      )}
                      <div className="flex shrink-0 flex-col items-end">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClass(
                            item.trangThai
                          )}`}
                        >
                          {item.trangThai}
                        </span>
                        {item.trangThai.trim() === "Đang in" &&
                          (item.nvDangIn || item.batDauInLuc) && (
                            <div className="mt-0.5 text-right leading-tight">
                              {item.nvDangIn && (
                                <div className="max-w-[140px] truncate text-[10px] font-bold text-blue-700">
                                  {item.nvDangIn}
                                </div>
                              )}
                              {item.batDauInLuc && (
                                <div className="text-[10px] font-semibold text-slate-500">
                                  {item.batDauInLuc}
                                </div>
                              )}
                            </div>
                          )}
                      </div>
                    </div>
                    <div className="break-words text-sm font-extrabold text-slate-900">
                      {item.tenFile || (
                        <span className="text-amber-700">
                          Chưa có file in (Chờ Kỹ sư Slicing điền tên file)
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {!item.tenFile
                        ? `Tạo bởi: ${item.nguoiTao || "—"} • Giao: ${item.ngayGiaoHang || "—"}`
                        : `Máy: ${item.mayIn || "—"} • Giao: ${item.ngayGiaoHang || "—"}`}
                      {item.klSliceGram && item.klSliceGram > 0 ? (
                        <span className="ml-1.5 inline-block rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                          KL slice: {formatSliceWeight(item.klSliceGram)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {validCount > 0 && <DeckThumb items={filePhotos} />}
                </div>
                {item.ghiChu && (
                  <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                    {item.ghiChu}
                  </div>
                )}
                {validCount > 1 && <PhotoStrip size="sm" items={filePhotos} />}

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  {!item.tenFile && canAddFileToStatue(item.duAn, item.cumChiTiet) && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalPrefill({
                          duAn: item.duAn,
                          cum: item.cumChiTiet || undefined,
                        });
                        setShowAddModal(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm active:bg-amber-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Điền danh sách file in
                    </button>
                  )}
                  {isCompleted && canManage && (
                    <button
                      type="button"
                      onClick={() =>
                        onTriggerReprint({
                          duAn: item.duAn,
                          cumChiTiet: item.cumChiTiet,
                          tenFile: item.tenFile,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      In bù
                    </button>
                  )}
                  {canEditOrRenameFile(item) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditTarget(item);
                        setEditTenFile(item.tenFile);
                        setEditStatus(item.trangThai);
                        setEditNgayGiao(item.ngayGiaoHang);
                        setEditGhiChu(item.ghiChu);
                        setEditKlSliceGram(
                          item.klSliceGram && item.klSliceGram > 0
                            ? String(item.klSliceGram)
                            : ""
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {isBoss ? "Sửa" : "Sửa tên file"}
                    </button>
                  )}
                  {isBoss && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteFile(item)}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* AppSheet-style Floating + Button (TBP / Quản lý hoặc KS Slicing thêm file) */}
      {(isBoss || canEdit) && (
        <button
          type="button"
          onClick={() => {
            if (isBoss) {
              setShowFabMenu(true);
            } else {
              setModalPrefill({
                duAn: selectedProject || undefined,
                cum:
                  selectedCum && selectedCum !== "(Chung)" ? selectedCum : undefined,
              });
              setShowAddModal(true);
            }
          }}
          className="fixed bottom-20 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-xl active:scale-95"
          title={isBoss ? "Thêm Dự án / Nhân bản Cụm" : "Thêm File in cho Tượng được giao"}
        >
          <Plus className="h-7 w-7" />
        </button>
      )}

      {/* FAB Action Sheet */}
      {showFabMenu && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center"
          onClick={() => setShowFabMenu(false)}
        >
          <div
            className="w-full max-w-md space-y-2 rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-extrabold text-slate-900">
                Thao tác Dự án (như AppSheet)
              </span>
              <button
                type="button"
                onClick={() => setShowFabMenu(false)}
                className="rounded-lg bg-slate-100 p-1.5 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowFabMenu(false);
                setModalPrefill(null);
                setShowAddModal(true);
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-left"
            >
              <Plus className="h-5 w-5 text-blue-700" />
              <div>
                <div className="text-sm font-extrabold text-blue-900">
                  Thêm Dự án mới / Nhập nhiều File
                </div>
                <div className="text-xs text-blue-700">
                  Chọn dự án, gán cụm máy, khối lượng nhựa &amp; nhập file (hoặc để trống cho Slicing)
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowFabMenu(false);
                const da = selectedProject || projectNames[0] || "";
                setCloneDuAn(da);
                const firstCum =
                  projectFiles.find((p) => p.duAn === da && p.cumChiTiet)?.cumChiTiet ||
                  "";
                setCloneSourceCum(selectedCum || firstCum);
                setCloneKhoiLuongKg("");
                setCloneMaVtNhua(defaultPlasticMaterialCode(materials));
                setCloneClusters([]);
                setCloneToDoi("");
                setCloneSlicerMa("");
                setShowCloneModal(true);
              }}
              className="flex w-full items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-left"
            >
              <Copy className="h-5 w-5 text-indigo-700" />
              <div>
                <div className="text-sm font-extrabold text-indigo-900">
                  Nhân bản Cụm tượng
                </div>
                <div className="text-xs text-indigo-700">
                  Sao chép toàn bộ file gốc của 1 Cụm sang Cụm mới (Chờ in)
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Modal Add Batch */}
      <AddProjectFilesModal
        open={showAddModal}
        projectFiles={projectFiles}
        projectNames={projectNames}
        materials={materials}
        allocations={allocations}
        teams={teams}
        slicerAccounts={slicerAccounts}
        hauKyAccounts={hauKyAccounts}
        teamContext={teamContext}
        isBoss={isBoss}
        canManage={canManage}
        defaultDuAn={modalPrefill?.duAn ?? (selectedProject || undefined)}
        defaultCum={
          modalPrefill?.cum ??
          (selectedCum && selectedCum !== "(Chung)" ? selectedCum : undefined)
        }
        onClose={() => {
          setShowAddModal(false);
          setModalPrefill(null);
        }}
        onSuccess={async (text) => {
          setMsg({ type: "ok", text });
          await onAfterMutate();
        }}
      />

      {/* Modal Clone Cluster */}
      {showCloneModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-base font-extrabold text-slate-900">
                Nhân bản Cụm tượng (AppSheet DuAn_NhanBan)
              </h3>
              <button
                type="button"
                onClick={() => setShowCloneModal(false)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCloneCluster} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Dự án *
                </label>
                <select
                  value={cloneDuAn}
                  onChange={(e) => {
                    const da = e.target.value;
                    setCloneDuAn(da);
                    const first =
                      projectFiles.find((p) => p.duAn === da && p.cumChiTiet)
                        ?.cumChiTiet || "";
                    setCloneSourceCum(first);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                >
                  {projectNames.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Tên tượng nguồn *
                </label>
                <select
                  value={cloneSourceCum}
                  onChange={(e) => setCloneSourceCum(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                >
                  {cloneSourceCums.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Tên tượng mới *
                </label>
                <input
                  type="text"
                  required
                  value={cloneTargetCum}
                  onChange={(e) => setCloneTargetCum(e.target.value)}
                  placeholder="VD: Quả bóng Tấm 2 (Lần 6)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900"
                />
              </div>
              <input
                type="text"
                value={cloneNgayGiao}
                onChange={(e) => setCloneNgayGiao(e.target.value)}
                placeholder="Ngày giao hàng mới (để trống giữ theo cụm cũ)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <input
                type="text"
                value={cloneGhiChu}
                onChange={(e) => setCloneGhiChu(e.target.value)}
                placeholder="Ghi chú (tuỳ chọn)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <StatuePlasticFieldset
                kgValue={cloneKhoiLuongKg}
                onKgChange={setCloneKhoiLuongKg}
                maVtValue={cloneMaVtNhua}
                onMaVtChange={setCloneMaVtNhua}
                materials={materials}
              />
              {isBoss && (
                <>
                  <TeamAndSlicerFieldset
                    teams={teams}
                    slicerAccounts={slicerAccounts}
                    hauKyAccounts={hauKyAccounts}
                    toDoi={cloneToDoi}
                    onToDoiChange={setCloneToDoi}
                    slicerMaNv={cloneSlicerMa}
                    onSlicerChange={setCloneSlicerMa}
                    hauKyMaNv={cloneHauKyMa}
                    onHauKyChange={setCloneHauKyMa}
                    onAutoFillClusters={(cls) => setCloneClusters(cls)}
                    canEdit={isBoss}
                  />
                  <ClusterAllocationFieldset
                    clusters={cloneClusters}
                    onChange={setCloneClusters}
                    canManage={isBoss}
                  />
                </>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white"
              >
                {busy ? "Đang nhân bản..." : "Xác nhận Nhân bản Cụm"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit File */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
          >
            <div>
              <div className="text-xs font-extrabold text-blue-700">
                {editTarget.duAn} • {editTarget.cumChiTiet || "(Chung)"}
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                {isBoss
                  ? `Sửa File: ${editTarget.tenFile || "(Chờ nhập file)"}`
                  : "Sửa tên File đã tải lên"}
              </h3>
            </div>
            {Boolean(editTarget.tenFile) && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Tên File *
                </label>
                <input
                  type="text"
                  required
                  value={editTenFile}
                  onChange={(e) => setEditTenFile(e.target.value)}
                  placeholder="Nhập tên file mới..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Tên file mới sẽ tự động đồng bộ với lịch sử ca in &amp; phiếu liên quan của tượng này.
                </p>
              </div>
            )}
            {isBoss && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Trạng thái
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  >
                    {EDITABLE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Ngày giao hàng
                  </label>
                  <input
                    type="text"
                    value={editNgayGiao}
                    onChange={(e) => setEditNgayGiao(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Khối lượng khi slice (Gram)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={editKlSliceGram}
                    onChange={(e) => setEditKlSliceGram(e.target.value)}
                    placeholder="VD: 320"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Ghi chú
                  </label>
                  <input
                    type="text"
                    value={editGhiChu}
                    onChange={(e) => setEditGhiChu(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-blue-600 py-2 text-sm font-bold text-white"
              >
                {busy ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Sửa Tượng (Chỉ TBP / Quản lý) */}
      {editStatueTarget && isBoss && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <form
            onSubmit={handleSaveStatueEdit}
            className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <div className="text-xs font-extrabold text-blue-700">
                  {editStatueTarget.duAn}
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Sửa Tượng: {editStatueTarget.cumChiTiet}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditStatueTarget(null)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Ngày giao hàng (dd/mm/yyyy)
              </label>
              <input
                type="text"
                value={stNgayGiao}
                onChange={(e) => setStNgayGiao(e.target.value)}
                placeholder="VD: 15/12/2026"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Ghi chú yêu cầu cho tượng
              </label>
              <input
                type="text"
                value={stGhiChu}
                onChange={(e) => setStGhiChu(e.target.value)}
                placeholder="Ghi chú kỹ thuật / yêu cầu..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <TeamAndSlicerFieldset
              teams={teams}
              slicerAccounts={slicerAccounts}
              hauKyAccounts={hauKyAccounts}
              toDoi={stToDoi}
              onToDoiChange={setStToDoi}
              slicerMaNv={stSlicerMa}
              onSlicerChange={setStSlicerMa}
              hauKyMaNv={stHauKyMa}
              onHauKyChange={setStHauKyMa}
              onAutoFillClusters={(cls) => setStClusters(cls)}
              canEdit={isBoss}
            />

            <ClusterAllocationFieldset
              clusters={stClusters}
              onChange={setStClusters}
              canManage={isBoss}
            />

            <StatuePlasticFieldset
              kgValue={stAddPlasticKg}
              onKgChange={setStAddPlasticKg}
              maVtValue={stMaVtNhua}
              onMaVtChange={setStMaVtNhua}
              materials={materials}
            />

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditStatueTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {busy ? "Đang lưu..." : "Lưu thay đổi Tượng"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
