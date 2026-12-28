"use client";

import { usePhotoDraft } from "./usePhotoDraft";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  FolderKanban,
  Package,
  XCircle,
  Scissors,
  Plus,
  Check,
  Undo2,
  Search,
} from "lucide-react";
import type { AllocationRow, ProjectRow } from "@/lib/factory";
import {
  canSlicerModifyStatueFiles,
  type TeamInfo,
  type UserTeamContext,
} from "@/lib/team-rules";
import type { MaterialItem } from "./AdminTab";
import { AddProjectFilesModal } from "./AddProjectFilesModal";
import { DeckThumb, PhotoCaptureInput, PhotoStrip, type PhotoItem } from "./ImageWidgets";

export interface HandoverItem {
  tab: string;
  id: string;
  tenMay: string;
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  klTongGram: number;
  nvCapNhat: string;
  capNhatLuc: string;
  anhMau?: string;
  anhBienBan?: string;
  trangThai?: string;
  phuongAn?: string;
  chieuCaoCat?: string;
  tinhTrangLoi?: string;
  nguoiTraVe?: string;
}

export interface ReprintItem {
  id: string;
  thoiGian: string;
  duAn: string;
  cumChiTiet: string;
  tenFileGoc: string;
  lanBu: number;
  tenFileInBu: string;
  nguyenNhan: string;
  trachNhiem: string;
  phuongAn: string;
  thuHoiMau: string;
  nguoiHauKy: string;
  anhMinhChung?: string;
  ghiChu: string;
  nguoiDuyet: string;
  trangThaiLive: string;
  klKg: number;
}

export interface CompletedFile {
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
}

export interface SliceItem {
  rowNum: number;
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  chieuCaoCat: string;
  fileBiLoiGoc: string;
  nvCat: string;
  loiLuc: string;
  ghiChu: string;
  anhFileCat?: string;
  anhLoi?: string;
}

function sliceKey(s: SliceItem) {
  return JSON.stringify([s.rowNum, s.duAn, s.cumChiTiet, s.tenFile, s.chieuCaoCat]);
}

export function HandoverTab({
  userId,
  subTab,
  standaloneMode = false,
  onChangeSubTab,
  bgItems,
  receivedItems = [],
  reprintItems,
  completedFiles,
  sliceItems,
  projectFiles = [],
  projectNames = [],
  materials,
  allocations,
  teams = [],
  slicerAccounts = [],
  hauKyAccounts = [],
  teamContext = null,
  isBoss = false,
  canManageReprint,
  canSlice,
  canConfirmHauKy = false,
  isPostProcessLead = false,
  prefillReprint,
  tabCounts,
  onClearPrefill,
  onAfterMutate,
}: {
  userId: string;
  subTab: "bg" | "reprint" | "slice";
  standaloneMode?: boolean;
  onChangeSubTab: (s: "bg" | "reprint" | "slice") => void;
  bgItems: HandoverItem[];
  receivedItems?: HandoverItem[];
  reprintItems: ReprintItem[];
  completedFiles: CompletedFile[];
  sliceItems: SliceItem[];
  projectFiles?: ProjectRow[];
  projectNames?: string[];
  materials?: MaterialItem[];
  allocations?: AllocationRow[];
  teams?: TeamInfo[];
  slicerAccounts?: Array<{ maNv: string; tenNv: string }>;
  hauKyAccounts?: Array<{ maNv: string; tenNv: string }>;
  teamContext?: UserTeamContext | null;
  isBoss?: boolean;
  canManageReprint: boolean;
  canSlice: boolean;
  canConfirmHauKy?: boolean;
  isPostProcessLead?: boolean;
  prefillReprint: CompletedFile | null;
  tabCounts?: { bg?: number; slice?: number; reprint?: number };
  onClearPrefill: () => void;
  onAfterMutate: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [bgStage, setBgStage] = useState<
    | "Chờ bàn giao"
    | "Chờ Hậu kỳ nhận"
    | "Chờ Slicing duyệt trả về"
    | "Hoàn thành"
  >(isPostProcessLead ? "Chờ Hậu kỳ nhận" : "Chờ bàn giao");
  const [selectedBgGroup, setSelectedBgGroup] = useState<{
    duAn: string;
    cumChiTiet: string;
  } | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});
  const [rejectTarget, setRejectTarget] = useState<HandoverItem | null>(null);
  const [rejectPa, setRejectPa] = useState<"Bỏ" | "Cắt">("Bỏ");
  const [rejectCao, setRejectCao] = useState("");
  const [rejectReason, setRejectReason] = useState("");

  const [showReprintForm, setShowReprintForm] = useState(false);
  const rp = usePhotoDraft(userId, "reprint", {
    rpDuAn: "",
    rpCum: "",
    rpFile: "",
    rpNguyenNhan: "Hậu kỳ làm mất",
    rpPhuongAn: "In bù ngay (File cũ OK)",
    rpThuHoi: "Không có mẫu (Làm mất)",
    rpNguoiHK: "",
    rpAnhMinhChung: "",
    rpGhiChu: "",
  });
  const [rpDuAn, setRpDuAn] = rp.field("rpDuAn");
  const [rpCum, setRpCum] = rp.field("rpCum");
  const [rpFile, setRpFile] = rp.field("rpFile");
  const [rpNguyenNhan, setRpNguyenNhan] = rp.field("rpNguyenNhan");
  const [rpPhuongAn, setRpPhuongAn] = rp.field("rpPhuongAn");
  const [rpThuHoi, setRpThuHoi] = rp.field("rpThuHoi");
  const [rpNguoiHK, setRpNguoiHK] = rp.field("rpNguoiHK");
  const [rpAnhMinhChung, setRpAnhMinhChung] = rp.field("rpAnhMinhChung");
  const [rpGhiChu, setRpGhiChu] = rp.field("rpGhiChu");

  const slices = usePhotoDraft(userId, "slicing", { photos: {} as Record<string, string> });
  const [slicePhotoMap, setSlicePhotoMap] = slices.field("photos");
  const [fillShellTarget, setFillShellTarget] = useState<{
    duAn: string;
    cumChiTiet: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "err" | "ok"; text: string } | null>(null);

  useEffect(() => {
    if (prefillReprint) {
      onChangeSubTab("reprint");
      setShowReprintForm(true);
      setRpDuAn(prefillReprint.duAn);
      setRpCum(prefillReprint.cumChiTiet);
      const cleanFile = prefillReprint.tenFile.includes(" (Bù ")
        ? prefillReprint.tenFile.split(" (Bù ")[0]
        : prefillReprint.tenFile;
      if (prefillReprint.duAn !== rpDuAn || prefillReprint.cumChiTiet !== rpCum || cleanFile !== rpFile) {
        setRpAnhMinhChung("");
        setRpGhiChu("");
        setRpNguoiHK("");
      }
      setRpFile(cleanFile);
      onClearPrefill();
    }
  }, [prefillReprint, onChangeSubTab, onClearPrefill]);

  const bgStageCounts = useMemo(() => {
    let choBg = 0;
    let choHk = 0;
    let choSlice = 0;
    for (const x of bgItems) {
      const st = x.trangThai || "Chờ bàn giao";
      if (st === "Chờ Hậu kỳ nhận") choHk++;
      else if (st === "Chờ Slicing duyệt trả về") choSlice++;
      else choBg++;
    }
    return { choBg, choHk, choSlice, hoanThanh: receivedItems.length };
  }, [bgItems, receivedItems]);

  const bgStageItems = useMemo(() => {
    if (bgStage === "Hoàn thành") {
      return receivedItems;
    }
    return bgItems.filter((x) => (x.trangThai || "Chờ bàn giao") === bgStage);
  }, [bgItems, receivedItems, bgStage]);

  const bgGroupedByProject = useMemo(() => {
    const projMap = new Map<
      string,
      Map<string, { items: HandoverItem[]; totalGram: number; coverPhoto: string }>
    >();
    for (const item of bgStageItems) {
      const da = item.duAn || "(Chưa rõ dự án)";
      const cum = item.cumChiTiet || "(Chưa gán cụm)";
      let cumMap = projMap.get(da);
      if (!cumMap) {
        cumMap = new Map();
        projMap.set(da, cumMap);
      }
      let grp = cumMap.get(cum);
      if (!grp) {
        grp = { items: [], totalGram: 0, coverPhoto: "" };
        cumMap.set(cum, grp);
      }
      grp.items.push(item);
      grp.totalGram += item.klTongGram || 0;
      if (!grp.coverPhoto) {
        grp.coverPhoto = item.anhMau || item.anhBienBan || "";
      }
    }
    return Array.from(projMap.entries())
      .sort(([a], [b]) => a.localeCompare(b, "vi"))
      .map(([duAn, cumMap]) => {
        const groups = Array.from(cumMap.entries())
          .sort(([a], [b]) => a.localeCompare(b, "vi", { numeric: true }))
          .map(([cumChiTiet, g]) => ({
            duAn,
            cumChiTiet,
            count: g.items.length,
            totalKg: Number((g.totalGram / 1000).toFixed(2)),
            coverPhoto: g.coverPhoto,
          }));
        return {
          duAn,
          totalCount: groups.reduce((s, g) => s + g.count, 0),
          groups,
        };
      });
  }, [bgStageItems]);

  useEffect(() => {
    if (!selectedBgGroup) return;
    const stillExists = bgStageItems.some(
      (x) =>
        (x.duAn || "(Chưa rõ dự án)") === selectedBgGroup.duAn &&
        (x.cumChiTiet || "(Chưa gán cụm)") === selectedBgGroup.cumChiTiet
    );
    if (!stillExists) {
      setSelectedBgGroup(null);
    }
  }, [bgStageItems, selectedBgGroup]);

  const filteredBg = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = bgStageItems;
    if (selectedBgGroup && !q) {
      list = list.filter(
        (x) =>
          (x.duAn || "(Chưa rõ dự án)") === selectedBgGroup.duAn &&
          (x.cumChiTiet || "(Chưa gán cụm)") === selectedBgGroup.cumChiTiet
      );
    }
    if (!q) return list;
    return list.filter((x) =>
      `${x.duAn} ${x.cumChiTiet} ${x.tenFile} ${x.tenMay} ${x.tinhTrangLoi || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [bgStageItems, selectedBgGroup, query]);

  const filteredSlice = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sliceItems;
    return sliceItems.filter((x) =>
      `${x.duAn} ${x.cumChiTiet} ${x.tenFile} ${x.fileBiLoiGoc}`.toLowerCase().includes(q)
    );
  }, [sliceItems, query]);

  const pendingShells = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projectFiles.filter((p) => {
      if (p.tenFile || p.trangThai !== "Chờ nhập file") return false;
      if (!isBoss && teamContext) {
        const alloc = allocations?.find(
          (a) =>
            a.duAn.trim().toLowerCase() === p.duAn.trim().toLowerCase() &&
            a.cumChiTiet.trim().toLowerCase() === p.cumChiTiet.trim().toLowerCase()
        );
        if (!canSlicerModifyStatueFiles(teamContext, alloc).ok) {
          return false;
        }
      }
      if (!q) return true;
      return `${p.duAn} ${p.cumChiTiet} ${p.nguoiTao} ${p.ghiChu}`
        .toLowerCase()
        .includes(q);
    });
  }, [projectFiles, query, isBoss, teamContext, allocations]);

  const selectedList = useMemo(
    () => filteredBg.filter((x) => selectedKeys[`${x.tab}||${x.id}`]),
    [filteredBg, selectedKeys]
  );

  function canSlicerApproveReturnItem(item: HandoverItem): boolean {
    if (isBoss) return true;
    if (!teamContext || !teamContext.isSlicerOnly || teamContext.isLocked) {
      return false;
    }
    const alloc = allocations?.find(
      (a) =>
        a.duAn.trim().toLowerCase() === item.duAn.trim().toLowerCase() &&
        a.cumChiTiet.trim().toLowerCase() ===
          item.cumChiTiet.trim().toLowerCase()
    );
    return canSlicerModifyStatueFiles(
      teamContext,
      alloc || { cumChiTiet: item.cumChiTiet }
    ).ok;
  }

  const handleBatchAccept = async () => {
    if (selectedList.length === 0) return;
    const batchMode =
      bgStage === "Chờ Hậu kỳ nhận" ? "hauky_confirm" : "send_to_hauky";
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/handover/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: batchMode,
          items: selectedList.map((x) => ({ tab: x.tab, runId: x.id })),
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi duyệt hàng loạt" });
      else {
        setSelectMode(false);
        setSelectedKeys({});
        setMsg({
          type: "ok",
          text: json.message || `Đã duyệt ${selectedList.length} mẫu`,
        });
        await onAfterMutate();
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleHandoverDecision = async (
    item: HandoverItem,
    decision:
      | "send_to_hauky"
      | "hauky_confirm"
      | "slicer_approve_return"
      | "slicer_reject_return"
  ) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: item.tab,
          runId: item.id,
          decision,
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi xử lý bàn giao" });
      else {
        setMsg({
          type: "ok",
          text: json.message || `Đã cập nhật bàn giao: ${item.tenFile}`,
        });
        await onAfterMutate();
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleRejectBg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusy(true);
    setMsg(null);
    const isAfterAccept = rejectTarget.trangThai === "Hoàn thành";
    try {
      const res = await fetch("/api/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: rejectTarget.tab,
          runId: rejectTarget.id,
          duAn: rejectTarget.duAn,
          cumChiTiet: rejectTarget.cumChiTiet,
          tenFile: rejectTarget.tenFile,
          decision: isAfterAccept
            ? "hauky_return_after_accept"
            : "hauky_return",
          phuongAnReject: rejectPa,
          chieuCaoCat: rejectPa === "Cắt" ? Number(rejectCao) : 0,
          lyDo: rejectReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi trả về" });
      else {
        const fileName = rejectTarget.tenFile;
        setRejectTarget(null);
        setRejectReason("");
        setRejectCao("");
        setMsg({
          type: "ok",
          text:
            json.message ||
            `Đã gửi yêu cầu trả về "${fileName}" — chờ Slicing xác nhận`,
        });
        await onAfterMutate();
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateReprint = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/reprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          duAn: rpDuAn,
          cumChiTiet: rpCum,
          tenFileGoc: rpFile,
          nguyenNhan: rpNguyenNhan,
          phuongAn: rpPhuongAn,
          thuHoiMau: rpThuHoi,
          nguoiHauKy: rpNguoiHK,
          anhMinhChung: rpAnhMinhChung,
          ghiChu: rpGhiChu,
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi tạo phiếu" });
      else {
        rp.clear();
        setShowReprintForm(false);
        setRpGhiChu("");
        setRpAnhMinhChung("");
        setMsg({
          type: "ok",
          text: `Đã lập lệnh In bù [${json.tenFileInBu}] sang Dự án!`,
        });
        await onAfterMutate();
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleCollectSample = async (id: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/reprint", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi cập nhật thu hồi mẫu" });
      else {
        setMsg({ type: "ok", text: "Đã xác nhận thu hồi mẫu hỏng" });
        await onAfterMutate();
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const handleSliceAction = async (item: SliceItem, action: "done" | "reprint") => {
    const { rowNum } = item;
    const key = sliceKey(item);
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/slicing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rowNum,
          action,
          anhFileCat: action === "done" ? slicePhotoMap[key] || "" : "",
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi cập nhật cắt" });
      else {
        setSlicePhotoMap(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        setMsg({
          type: "ok",
          text:
            action === "done"
              ? "Đã xác nhận cắt file xong → Đã cắt"
              : "Đã hủy cắt → Chờ in lại (Bỏ)",
        });
        await onAfterMutate();
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  };

  const rpProjects = Array.from(new Set(completedFiles.map((c) => c.duAn))).sort();
  const rpCums = Array.from(
    new Set(completedFiles.filter((c) => c.duAn === rpDuAn).map((c) => c.cumChiTiet))
  ).sort();
  const rpFiles = completedFiles
    .filter((c) => c.duAn === rpDuAn && c.cumChiTiet === rpCum)
    .map((c) => c.tenFile)
    .sort();

  return (
    <div className="space-y-3 p-3 pb-28">
      {/* Sub-tabs (hidden when opened directly as standalone View from AppSheet nav/menu) */}
      {!standaloneMode && (
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200 p-1">
          <button
            type="button"
            onClick={() => onChangeSubTab("bg")}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              subTab === "bg" ? "bg-white text-orange-700 shadow-sm" : "text-slate-600"
            }`}
          >
            Bàn giao ({tabCounts?.bg ?? bgItems.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab("slice")}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              subTab === "slice" ? "bg-white text-purple-700 shadow-sm" : "text-slate-600"
            }`}
          >
            File cần cắt ({tabCounts?.slice ?? (sliceItems.length + pendingShells.length)})
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab("reprint")}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              subTab === "reprint" ? "bg-white text-sky-700 shadow-sm" : "text-slate-600"
            }`}
          >
            In bù Sau BG ({tabCounts?.reprint ?? reprintItems.length})
          </button>
        </div>
      )}

      {subTab !== "reprint" && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Lọc nhanh theo dự án, cụm, file hoặc máy..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
      )}

      {msg && (
        <div
          className={`rounded-xl px-3 py-2 text-sm font-medium ${
            msg.type === "err"
              ? "bg-red-50 text-red-700"
              : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* TAB 1: Chờ bàn giao 2 bước (In 3D -> Trưởng ca Hậu kỳ -> Hoàn thành / Slicing duyệt trả về) */}
      {subTab === "bg" && (
        <div className="space-y-3">
          {/* 3 Stage Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
            {(isPostProcessLead && !isBoss
              ? [
                  {
                    key: "Chờ Hậu kỳ nhận" as const,
                    label: "Chờ Hậu kỳ nhận",
                    count: bgStageCounts.choHk,
                    activeCls: "bg-indigo-600 text-white",
                  },
                  {
                    key: "Chờ Slicing duyệt trả về" as const,
                    label: "Chờ Slicing duyệt",
                    count: bgStageCounts.choSlice,
                    activeCls: "bg-rose-600 text-white",
                  },
                  {
                    key: "Hoàn thành" as const,
                    label: "Đã nhận (Lỗi trả)",
                    count: bgStageCounts.hoanThanh,
                    activeCls: "bg-emerald-600 text-white",
                  },
                ]
              : [
                  {
                    key: "Chờ bàn giao" as const,
                    label: "In 3D → HK",
                    count: bgStageCounts.choBg,
                    activeCls: "bg-orange-600 text-white",
                  },
                  {
                    key: "Chờ Hậu kỳ nhận" as const,
                    label: "Chờ Hậu kỳ nhận",
                    count: bgStageCounts.choHk,
                    activeCls: "bg-indigo-600 text-white",
                  },
                  {
                    key: "Chờ Slicing duyệt trả về" as const,
                    label: "Slicing duyệt trả",
                    count: bgStageCounts.choSlice,
                    activeCls: "bg-rose-600 text-white",
                  },
                ]
            ).map((st) => {
              const active = bgStage === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => {
                    setBgStage(st.key);
                    setSelectedBgGroup(null);
                    setSelectMode(false);
                    setSelectedKeys({});
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                    active ? `${st.activeCls} shadow-sm` : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span className="truncate">{st.label}</span>
                  <span
                    className={`mt-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      active ? "bg-white/25 text-white" : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {st.count}
                  </span>
                </button>
              );
            })}
          </div>

          {bgStageItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              {bgStage === "Chờ bàn giao"
                ? "Không có mẫu nào đang chờ In 3D bàn giao sang Hậu kỳ."
                : bgStage === "Chờ Hậu kỳ nhận"
                ? "Không có mẫu nào đang chờ Trưởng nhóm Hậu kỳ xác nhận đã nhận."
                : bgStage === "Hoàn thành"
                ? "Chưa có mẫu đã nhận nào thuộc tượng bạn phụ trách."
                : "Không có yêu cầu trả về nào đang chờ KS Slicing xác nhận."}
            </div>
          ) : !selectedBgGroup && !query.trim() ? (
            /* AppSheet Group List View: Dự án -> Cụm tượng */
            <div className="space-y-3.5">
              {bgGroupedByProject.map((proj) => (
                <div key={proj.duAn} className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-700">
                      <FolderKanban className="h-3.5 w-3.5 text-blue-600" />
                      <span>{proj.duAn}</span>
                    </div>
                    <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-extrabold text-orange-800">
                      {proj.totalCount} mẫu
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    {proj.groups.map((grp) => (
                      <button
                        key={`${grp.duAn}||${grp.cumChiTiet}`}
                        type="button"
                        onClick={() =>
                          setSelectedBgGroup({
                            duAn: grp.duAn,
                            cumChiTiet: grp.cumChiTiet,
                          })
                        }
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left active:bg-slate-50"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {grp.coverPhoto ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={grp.coverPhoto}
                              alt={grp.cumChiTiet}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-11 w-11 shrink-0 rounded-xl border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-sm font-extrabold text-slate-900">
                              {grp.cumChiTiet}
                            </div>
                            <div className="text-xs text-slate-500">
                              {grp.count} mẫu • {grp.totalKg} Kg
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-extrabold text-orange-800">
                            {grp.count}
                          </span>
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* AppSheet Deck View inside selected Cụm tượng (or search results) */
            <div className="space-y-2.5">
              {selectedBgGroup && !query.trim() && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBgGroup(null);
                      setSelectMode(false);
                      setSelectedKeys({});
                    }}
                    className="inline-flex min-w-0 items-center gap-1.5 text-xs font-extrabold text-blue-700"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {selectedBgGroup.cumChiTiet}
                      <span className="font-semibold text-slate-500">
                        {" "}
                        • {selectedBgGroup.duAn}
                      </span>
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {((bgStage === "Chờ bàn giao" && !isPostProcessLead) ||
                      (bgStage === "Chờ Hậu kỳ nhận" && canConfirmHauKy)) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectMode((v) => !v);
                          setSelectedKeys({});
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          selectMode
                            ? "bg-slate-900 text-white"
                            : "border border-blue-200 bg-blue-50 text-blue-700"
                        }`}
                      >
                        {selectMode ? "Xong" : "Chọn nhiều mẫu"}
                      </button>
                    )}
                    <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-extrabold text-orange-800">
                      {filteredBg.length}
                    </span>
                  </div>
                </div>
              )}

              {selectMode && filteredBg.length > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 shadow-sm">
                  <button
                    type="button"
                    onClick={() => {
                      const allChecked = filteredBg.every(
                        (x) => selectedKeys[`${x.tab}||${x.id}`]
                      );
                      if (allChecked) {
                        setSelectedKeys({});
                      } else {
                        const next: Record<string, boolean> = {};
                        for (const x of filteredBg) next[`${x.tab}||${x.id}`] = true;
                        setSelectedKeys(next);
                      }
                    }}
                    className="text-xs font-extrabold text-emerald-900"
                  >
                    {filteredBg.every((x) => selectedKeys[`${x.tab}||${x.id}`])
                      ? "Bỏ chọn tất cả"
                      : `Chọn tất cả (${filteredBg.length})`}
                  </button>
                  <button
                    type="button"
                    disabled={busy || selectedList.length === 0}
                    onClick={() => void handleBatchAccept()}
                    className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    {bgStage === "Chờ Hậu kỳ nhận"
                      ? `HK xác nhận nhận (${selectedList.length})`
                      : `Giao Hậu kỳ (${selectedList.length})`}
                  </button>
                </div>
              )}

              {filteredBg.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                  Không tìm thấy mẫu chờ bàn giao nào khớp bộ lọc.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  {filteredBg.map((item) => {
                    const itemKey = `${item.tab}||${item.id}`;
                    const isChecked = Boolean(selectedKeys[itemKey]);
                    const photos: PhotoItem[] = [
                      { url: item.anhMau || "", label: "Bàn giao", stage: "handover" },
                      {
                        url: item.anhBienBan || "",
                        label: "Biên bản",
                        stage: "handover",
                      },
                    ];
                    const validCount = photos.filter((p) => p.url).length;
                    return (
                      <div key={`${item.tab}-${item.id}`} className="p-3.5">
                        <div className="flex items-start gap-3">
                          {selectMode && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) =>
                                setSelectedKeys((prev) => ({
                                  ...prev,
                                  [itemKey]: e.target.checked,
                                }))
                              }
                              className="mt-2 h-5 w-5 shrink-0 accent-emerald-600"
                            />
                          )}
                          {validCount > 0 && <DeckThumb items={photos} />}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="break-words text-sm font-extrabold text-slate-900">
                              {item.tenFile}
                            </div>
                            <div className="text-xs font-bold text-slate-600">
                              {!isPostProcessLead && item.tenMay ? (
                                <>
                                  {item.tenMay} ({item.tab}) •{" "}
                                </>
                              ) : null}
                              <span className="text-orange-700">
                                {item.klTongGram}g
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {item.duAn} • {item.cumChiTiet || "—"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              NV: {item.nvCapNhat} • {item.capNhatLuc}
                            </div>
                            {item.trangThai === "Chờ Slicing duyệt trả về" && (
                              <div className="mt-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-900">
                                <b>Hậu kỳ trả về ({item.phuongAn || "Bỏ"}</b>
                                {item.phuongAn === "Cắt" && item.chieuCaoCat
                                  ? ` • ${item.chieuCaoCat}mm`
                                  : ""}
                                <b>):</b> {item.tinhTrangLoi || "Không đạt"}
                              </div>
                            )}
                          </div>
                        </div>

                        {validCount > 1 && <PhotoStrip size="sm" items={photos} />}

                        {!selectMode && (
                          <div className="mt-3 flex gap-2">
                            {(item.trangThai || "Chờ bàn giao") === "Chờ bàn giao" &&
                              (!isPostProcessLead ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleHandoverDecision(item, "send_to_hauky")
                                  }
                                  disabled={busy}
                                  className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-orange-600 py-2 text-xs font-bold text-white active:bg-orange-700 disabled:opacity-60"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                  Bàn giao sang Hậu kỳ
                                </button>
                              ) : (
                                <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-center text-[11px] font-semibold text-slate-600">
                                  Đang chờ bộ phận In 3D bàn giao sang Hậu kỳ
                                </div>
                              ))}

                            {item.trangThai === "Chờ Hậu kỳ nhận" &&
                              (canConfirmHauKy ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleHandoverDecision(item, "hauky_confirm")
                                    }
                                    disabled={busy}
                                    className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white active:bg-emerald-700 disabled:opacity-60"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                    Hậu kỳ đã nhận (Hoàn thành)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRejectTarget(item)}
                                    disabled={busy}
                                    className="flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-60"
                                  >
                                    <XCircle className="h-4 w-4" />
                                    Trả về
                                  </button>
                                </>
                              ) : (
                                <div className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50 py-2 text-center text-[11px] font-bold text-indigo-800">
                                  Đã giao — chờ Trưởng nhóm Hậu kỳ xác nhận đã nhận
                                </div>
                              ))}

                            {item.trangThai === "Hoàn thành" && canConfirmHauKy && (
                              <button
                                type="button"
                                onClick={() => setRejectTarget(item)}
                                disabled={busy}
                                className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-60"
                              >
                                <XCircle className="h-4 w-4" />
                                Đã nhận xong — Báo lỗi trả về
                              </button>
                            )}

                            {item.trangThai === "Chờ Slicing duyệt trả về" &&
                              (canSlicerApproveReturnItem(item) ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleHandoverDecision(
                                        item,
                                        "slicer_approve_return"
                                      )
                                    }
                                    disabled={busy}
                                    className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-rose-600 py-2 text-xs font-bold text-white active:bg-rose-700 disabled:opacity-60"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                    {item.phuongAn === "Cắt"
                                      ? "Slicing duyệt → Chờ cắt"
                                      : "Slicing duyệt → Chờ in lại"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleHandoverDecision(
                                        item,
                                        "slicer_reject_return"
                                      )
                                    }
                                    disabled={busy}
                                    className="flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-60"
                                  >
                                    Từ chối trả
                                  </button>
                                </>
                              ) : (
                                <div className="flex-1 rounded-xl border border-rose-200 bg-rose-50 py-2 text-center text-[11px] font-bold text-rose-800">
                                  Đang chờ KS Slicing phụ trách tượng xác nhận trả về
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: In bù Sau BG */}
      {subTab === "reprint" && (
        <div className="space-y-3">
          {canManageReprint && (
            <button
              onClick={() => {
                setShowReprintForm(!showReprintForm);
                if (!rpDuAn && rpProjects[0]) {
                  const da = rpProjects[0];
                  setRpDuAn(da);
                  const c = completedFiles.find((x) => x.duAn === da);
                  if (c) {
                    setRpCum(c.cumChiTiet);
                    setRpFile(c.tenFile);
                  }
                }
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-slate-900 py-3 text-sm font-bold text-white shadow-sm"
            >
              <Plus className="h-4 w-4 text-sky-400" />
              {showReprintForm ? "Đóng form lập phiếu" : "Lập phiếu In bù Sau BG"}
            </button>
          )}

          {showReprintForm && canManageReprint && (
            <form
              onSubmit={handleCreateReprint}
              className="space-y-3 rounded-2xl border border-sky-200 bg-white p-3.5 shadow-sm"
            >
              {rp.notice}
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Dự án (đã có mảnh Hoàn thành) *
                </label>
                <select
                  value={rpDuAn}
                  onChange={(e) => {
                    setRpAnhMinhChung("");
                    const da = e.target.value;
                    setRpDuAn(da);
                    const c = completedFiles.find((x) => x.duAn === da);
                    setRpCum(c?.cumChiTiet || "");
                    setRpFile(c?.tenFile || "");
                  }}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                >
                  <option value="">-- Chọn Dự án --</option>
                  {rpProjects.map((da) => (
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
                  value={rpCum}
                  onChange={(e) => {
                    const c = e.target.value;
                    setRpAnhMinhChung("");
                    setRpCum(c);
                    const f = completedFiles.find(
                      (x) => x.duAn === rpDuAn && x.cumChiTiet === c
                    );
                    setRpFile(f?.tenFile || "");
                  }}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                >
                  <option value="">-- Chọn Cụm --</option>
                  {rpCums.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Tên File gốc *
                </label>
                <select
                  value={rpFile}
                  onChange={(e) => { setRpAnhMinhChung(""); setRpFile(e.target.value); }}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                >
                  <option value="">-- Chọn File --</option>
                  {rpFiles.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Nguyên nhân (tự phân định Trách nhiệm) *
                </label>
                <select
                  value={rpNguyenNhan}
                  onChange={(e) => {
                    const v = e.target.value;
                    setRpNguyenNhan(v);
                    if (v === "Hậu kỳ làm mất") setRpThuHoi("Không có mẫu (Làm mất)");
                    else if (rpThuHoi === "Không có mẫu (Làm mất)")
                      setRpThuHoi("Đã thu hồi mẫu hỏng");
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                >
                  <option value="Hậu kỳ làm mất">
                    Hậu kỳ làm mất (→ Phòng Hậu kỳ)
                  </option>
                  <option value="Hậu kỳ làm vỡ / hỏng">
                    Hậu kỳ làm vỡ / hỏng (→ Phòng Hậu kỳ)
                  </option>
                  <option value="Lắp không khớp / cong vênh (trả mẫu)">
                    Lắp không khớp / cong vênh (→ Phòng In / File)
                  </option>
                  <option value="Lỗi in / file phát hiện muộn (trả mẫu)">
                    Lỗi in / file phát hiện muộn (→ Phòng In / File)
                  </option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Phương án xử lý
                  </label>
                  <select
                    value={rpPhuongAn}
                    onChange={(e) => setRpPhuongAn(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="In bù ngay (File cũ OK)">In bù ngay</option>
                    <option value="Chuyển KS sửa / cắt file trước">
                      KS sửa/cắt file
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Thu hồi mẫu hỏng
                  </label>
                  <select
                    value={rpThuHoi}
                    onChange={(e) => setRpThuHoi(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="Đã thu hồi mẫu hỏng">Đã thu hồi</option>
                    <option value="Chưa thu hồi (Hậu kỳ nợ mẫu)">
                      Chưa thu hồi (Nợ mẫu)
                    </option>
                    <option value="Không có mẫu (Làm mất)">Không có mẫu</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Người Hậu kỳ yêu cầu / làm mất *
                </label>
                <input
                  type="text"
                  required
                  value={rpNguoiHK}
                  onChange={(e) => setRpNguoiHK(e.target.value)}
                  placeholder="VD: Nguyễn Văn A (Phòng HK)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ghi chú thêm
                </label>
                <input
                  type="text"
                  value={rpGhiChu}
                  onChange={(e) => setRpGhiChu(e.target.value)}
                  placeholder="Tuỳ chọn..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <PhotoCaptureInput key={JSON.stringify([rpDuAn, rpCum, rpFile])}
                label="Ảnh minh chứng / mẫu trả"
                source={`In bù - ${rpFile || "File"}`}
                value={rpAnhMinhChung}
                onChange={setRpAnhMinhChung}
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {busy ? "Đang tạo lệnh..." : "Duyệt & Tạo lệnh In bù"}
              </button>
            </form>
          )}

          {reprintItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              Chưa có phiếu In bù Sau bàn giao nào.
            </div>
          ) : (
            reprintItems.map((rp) => (
              <div
                key={rp.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {rp.tenFileInBu}
                    </div>
                    <div className="text-xs font-semibold text-slate-600">
                      {rp.duAn} • {rp.cumChiTiet}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                    {rp.trangThaiLive}
                  </span>
                </div>
                <div className="text-xs text-slate-700">
                  <b>{rp.trachNhiem}</b> • {rp.nguyenNhan} • HK: {rp.nguoiHauKy}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {rp.thuHoiMau} • Duyệt: {rp.nguoiDuyet}
                  </span>
                  {rp.klKg > 0 && <span className="font-bold">{rp.klKg} Kg</span>}
                </div>
                <PhotoStrip
                  items={[
                    { url: rp.anhMinhChung || "", label: "Minh chứng", stage: "doc" },
                  ]}
                />
                {canManageReprint && rp.thuHoiMau.startsWith("Chưa thu hồi") && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCollectSample(rp.id)}
                    className="mt-1 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Xác nhận đã thu hồi mẫu hỏng
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: File cần cắt */}
      {subTab === "slice" && (
        <div className="space-y-3">
          {pendingShells.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                  Dự án / Tượng mới chờ điền tên file ({pendingShells.length})
                </span>
              </div>
              {pendingShells.map((sh) => (
                <div
                  key={`${sh.rowNum}-${sh.duAn}-${sh.cumChiTiet}`}
                  className="rounded-xl border border-amber-200 bg-white p-3 shadow-sm space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-blue-700">
                        {sh.duAn}
                      </div>
                      <div className="text-sm font-bold text-slate-900">
                        {sh.cumChiTiet || "(Chưa rõ tên tượng)"}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                      Chờ nhập file
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Tạo bởi: {sh.nguoiTao || "—"} • Giao: {sh.ngayGiaoHang || "—"}
                    {sh.ghiChu ? ` • ${sh.ghiChu}` : ""}
                  </div>
                  {canSlice && (
                    <button
                      type="button"
                      onClick={() =>
                        setFillShellTarget({
                          duAn: sh.duAn,
                          cumChiTiet: sh.cumChiTiet,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm active:bg-amber-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Điền tên file in
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {filteredSlice.length === 0 && pendingShells.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              Không có file nào đang Chờ cắt.
            </div>
          ) : (
            filteredSlice.map((s) => (
              <div
                key={sliceKey(s)}
                className="rounded-2xl border border-purple-200 bg-white p-3.5 shadow-sm space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {s.tenFile}
                    </div>
                    <div className="text-xs font-semibold text-slate-600">
                      {s.duAn} • {s.cumChiTiet}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-extrabold text-purple-800">
                    Cao {s.chieuCaoCat || "?"} mm
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  Gốc lỗi: {s.fileBiLoiGoc || "—"} • Lúc: {s.loiLuc || "—"}
                </div>
                {s.ghiChu && <div className="text-xs text-slate-500">{s.ghiChu}</div>}
                <PhotoStrip
                  items={[
                    { url: s.anhFileCat || "", label: "File cắt", stage: "cut" },
                    { url: s.anhLoi || "", label: "Ảnh lỗi gốc", stage: "error" },
                  ]}
                />

                {canSlice && (
                  <div className="space-y-2 pt-1">
                    <PhotoCaptureInput
                      label="Ảnh file cắt (nếu cần)"
                      source={`Cắt file - ${s.tenFile}`}
                      value={slicePhotoMap[sliceKey(s)] || ""}
                      onChange={(url) =>
                        setSlicePhotoMap((prev) => ({ ...prev, [sliceKey(s)]: url }))
                      }
                    />
                    <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSliceAction(s, "done")}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-purple-600 py-2 text-xs font-bold text-white active:bg-purple-700"
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      Đã cắt xong
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSliceAction(s, "reprint")}
                      className="flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      In lại từ đầu
                    </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Trả về / Không nhận */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <form
            onSubmit={handleRejectBg}
            className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              Yêu cầu trả về mẫu (Chờ Slicing duyệt): {rejectTarget.tenFile}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(["Bỏ", "Cắt"] as const).map((pa) => (
                <button
                  key={pa}
                  type="button"
                  onClick={() => setRejectPa(pa)}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    rejectPa === pa
                      ? "border-red-600 bg-red-50 text-red-700"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {pa === "Bỏ" ? "Bỏ (In lại từ đầu)" : "Cắt (In nối phần B)"}
                </button>
              ))}
            </div>
            {rejectPa === "Cắt" && (
              <input
                type="number"
                step="0.1"
                min="1"
                required
                value={rejectCao}
                onChange={(e) => setRejectCao(e.target.value)}
                placeholder="Chiều cao đã in được (mm) *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
              />
            )}
            <input
              type="text"
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Lý do trả về (VD: Sai kích thước, nứt vỡ...)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-red-600 py-2 text-sm font-bold text-white"
              >
                {busy ? "Đang lưu..." : "Xác nhận trả về"}
              </button>
            </div>
          </form>
        </div>
      )}

      <AddProjectFilesModal
        open={Boolean(fillShellTarget)}
        projectFiles={projectFiles}
        projectNames={projectNames}
        materials={materials}
        allocations={allocations}
        teams={teams}
        slicerAccounts={slicerAccounts}
        hauKyAccounts={hauKyAccounts}
        teamContext={teamContext}
        isBoss={isBoss}
        canManage={canManageReprint}
        defaultDuAn={fillShellTarget?.duAn}
        defaultCum={fillShellTarget?.cumChiTiet}
        onClose={() => setFillShellTarget(null)}
        onSuccess={async (text) => {
          setMsg({ type: "ok", text });
          await onAfterMutate();
        }}
      />
    </div>
  );
}
