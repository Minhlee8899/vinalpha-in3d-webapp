"use client";

import { usePhotoDraft } from "./usePhotoDraft";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Package,
  PlusCircle,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Unlock,
  Users,
  Wrench,
} from "lucide-react";
import type { AuthUser } from "./AuthGate";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import type {
  AllocationRow,
  ClusterPlasticBalance,
  DailyPlasticDay,
  MachineErrorRow,
  ProjectPlasticPool,
  ProjectRow,
} from "@/lib/factory";
import type { TeamInfo } from "@/lib/team-rules";
import { DeckThumb, PhotoCaptureInput, PhotoStrip, type PhotoItem } from "./ImageWidgets";
import { TelegramSettingsPanel } from "./TelegramSettingsPanel";
import { AiSettingsPanel } from "./AiSettingsPanel";
import { VoiceInputButton } from "./VoiceInputButton";

export type AdminSubTab =
  | "errors"
  | "maintenance"
  | "inventory"
  | "stock"
  | "inventory_tx"
  | "allocations"
  | "unallocated"
  | "teams"
  | "accounts"
  | "audit"
  | "settings";

export interface MaterialItem {
  maVt: string;
  tenVt: string;
  loai: string;
  donVi: string;
  dinhMuc: number;
  tonSoSach: number;
  sapHet: boolean;
}

export interface InventoryTx {
  id: string;
  ngay: string;
  gio: string;
  loaiPhieu: string;
  maVt: string;
  soLuong: number;
  doiTuong: string;
  nguoiLap: string;
  anhChungTu?: string;
  ghiChu: string;
}

export interface WebAccountItem {
  fullAccess?: boolean;
  rowNum: number;
  maNv: string;
  tenNv: string;
  vaiTro: string;
  trangThai: string;
  ngayTao: string;
  nguoiDuyet: string;
  ghiChu: string;
  toDoi?: string;
}

export interface UnactivatedStaffItem {
  maNv: string;
  tenNv: string;
  vaiTro: string;
  toDoi?: string;
}

interface AuditLogItem {
  id: string;
  thoiGian: string;
  nghiepVu: string;
  khuVuc: string;
  doiTuong: string;
  duAn: string;
  chiTiet: string;
  khoiLuong: string;
  trangThaiMoi: string;
  nguoiThucHien: string;
  ghiChu: string;
}

interface AdminTabProps {
  user: AuthUser;
  subTab: AdminSubTab;
  standalone?: boolean;
  onChangeSubTab: (sub: AdminSubTab) => void;
  errorItems: MachineErrorRow[];
  canFix: boolean;
  materials: MaterialItem[];
  transactions: InventoryTx[];
  projectNames: string[];
  machineNames: string[];
  accounts: WebAccountItem[];
  unactivatedStaff: UnactivatedStaffItem[];
  canManage: boolean;
  isBoss?: boolean;
  teams?: TeamInfo[];
  roles: string[];
  allocations: AllocationRow[];
  projectFiles?: ProjectRow[];
  dailyPlasticDays?: DailyPlasticDay[];
  clusterPlasticBalances?: ClusterPlasticBalance[];
  projectPlasticPools?: ProjectPlasticPool[];
  onSelectStatue?: (target: { duAn: string; cumChiTiet: string }) => void;
  onLoggedOut: () => void;
  onAfterMutate: () => Promise<void>;
}

const RESOLVED_STATES = new Set(["Đã khắc phục", "Hoàn thành", "Đã sửa xong"]);

const INVENTORY_TYPES = [
  "Lấy nhựa lắp máy",
  "Chia nhựa cho Cụm",
  "Xuất nhựa cho Dự án",
  "Nhập kho nhựa tổng",
  "Xuất linh kiện",
  "Nhập linh kiện",
  "Thu hồi / Hoàn trả",
  "Hao hụt / Hủy",
];

export function AdminTab({
  user,
  subTab,
  standalone = false,
  onChangeSubTab,
  errorItems,
  canFix,
  materials,
  transactions,
  projectNames,
  machineNames,
  accounts,
  unactivatedStaff,
  canManage,
  isBoss = false,
  teams = [],
  roles,
  allocations,
  projectFiles = [],
  dailyPlasticDays = [],
  clusterPlasticBalances = [],
  projectPlasticPools = [],
  onSelectStatue,
  onLoggedOut,
  onAfterMutate,
}: AdminTabProps) {
  const [busyKey, setBusyKey] = useState("");
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Maintenance state
  const maintenanceOnly = subTab === "maintenance";
  const [showAllErrors, setShowAllErrors] = useState(false);
  const repairs = usePhotoDraft(user.maNv, "repairs", {
    notes: {} as Record<string, string>, photos: {} as Record<string, string>,
  });
  const [fixNotes, setFixNotes] = repairs.field("notes");
  const [fixPhotos, setFixPhotos] = repairs.field("photos");

  // Inventory form state (default Lấy nhựa lắp máy like AppSheet)
  const inventory = usePhotoDraft(user.maNv, "inventory", {
    loaiPhieu: "Lấy nhựa lắp máy",
    maVt: materials[0]?.maVt || "NHUA-1KG",
    soLuong: "1",
    doiTuong: projectNames[0] || "",
    anhChungTu: "",
    ghiChu: "",
    plCumChiTiet: "",
  });
  const [loaiPhieu, setLoaiPhieu] = inventory.field("loaiPhieu");
  const [maVt, setMaVt] = inventory.field("maVt");
  const [soLuong, setSoLuong] = inventory.field("soLuong");
  const [doiTuong, setDoiTuong] = inventory.field("doiTuong");
  const [anhChungTu, setAnhChungTu] = inventory.field("anhChungTu");
  const [ghiChu, setGhiChu] = inventory.field("ghiChu");
  const [plCumChiTiet, setPlCumChiTiet] = inventory.field("plCumChiTiet");

  const [expandedCoilDay, setExpandedCoilDay] = useState<string | null>(null);
  const [plasticProjectFilter, setPlasticProjectFilter] = useState("ALL");

  useEffect(() => {
    if (!maVt && materials[0]?.maVt) {
      setMaVt(materials[0].maVt);
    }
  }, [materials, maVt]);

  useEffect(() => {
    if (
      !doiTuong &&
      projectNames[0] &&
      (loaiPhieu === "Lấy nhựa lắp máy" ||
        loaiPhieu === "Chia nhựa cho Cụm" ||
        loaiPhieu === "Xuất nhựa cho Dự án")
    ) {
      setDoiTuong(projectNames[0]);
    }
  }, [projectNames, doiTuong, loaiPhieu]);

  // Allocations state
  const [allocDrafts, setAllocDrafts] = useState<Record<string, ClusterTab[]>>({});
  const [allocTeamDrafts, setAllocTeamDrafts] = useState<Record<string, string>>({});
  const [allocSlicerDrafts, setAllocSlicerDrafts] = useState<Record<string, string>>({});
  const [allocHauKyDrafts, setAllocHauKyDrafts] = useState<Record<string, string>>({});
  const [newAllocDuAn, setNewAllocDuAn] = useState(projectNames[0] || "");
  const [newAllocCum, setNewAllocCum] = useState("");
  const [newAllocClusters, setNewAllocClusters] = useState<ClusterTab[]>([...CLUSTER_TABS]);
  const [newAllocToDoi, setNewAllocToDoi] = useState("");
  const [newAllocSlicerMa, setNewAllocSlicerMa] = useState("");
  const [newAllocHauKyMa, setNewAllocHauKyMa] = useState("");
  const [hideCompletedAlloc, setHideCompletedAlloc] = useState(true);
  const [allocQuery, setAllocQuery] = useState("");

  // Accounts draft roles & squad editor state
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [teamDrafts, setTeamDrafts] = useState<Record<string, string>>({});
  const [editTeamId, setEditTeamId] = useState("");
  const [teamNameInput, setTeamNameInput] = useState("");
  const [teamClustersInput, setTeamClustersInput] = useState<ClusterTab[]>(["Cụm A"]);
  const [teamSlicerInput, setTeamSlicerInput] = useState("");
  const [teamMembersInput, setTeamMembersInput] = useState<string[]>([]);
  const [teamNoteInput, setTeamNoteInput] = useState("");
  const [teamMemberQuery, setTeamMemberQuery] = useState("");
  const [teamMemberOnlyUnassigned, setTeamMemberOnlyUnassigned] = useState(false);
  const [quickAddMemberByTeam, setQuickAddMemberByTeam] = useState<Record<string, string>>({});
  const [unassignedDraftByMa, setUnassignedDraftByMa] = useState<Record<string, string>>({});

  // Staff list filter + Add new employee modal/form state
  const [staffTeamFilter, setStaffTeamFilter] = useState("ALL");
  const [staffQuery, setStaffQuery] = useState("");
  const [showAddStaffForm, setShowAddStaffForm] = useState(false);
  const [newStaffMaNv, setNewStaffMaNv] = useState("");
  const [newStaffTenNv, setNewStaffTenNv] = useState("");
  const [newStaffVaiTro, setNewStaffVaiTro] = useState("Nhân viên vận hành");
  const [newStaffToDoi, setNewStaffToDoi] = useState("");
  const [newStaffPin, setNewStaffPin] = useState("");

  // Audit log (fetched on demand)
  const [auditItems, setAuditItems] = useState<AuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await fetch("/api/audit", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tải được Sổ cái");
      setAuditItems(data.items || []);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "Lỗi kết nối Sổ cái");
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === "audit") {
      void loadAudit();
    }
  }, [subTab, loadAudit]);

  async function handleLogout() {
    setBusyKey("logout");
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      onLoggedOut();
    } finally {
      setBusyKey("");
    }
  }

  async function handleMaintenanceAction(
    errorId: string,
    action: "claim" | "resolve",
    isMaint = false
  ) {
    const anhSuaXong = (fixPhotos[errorId] || "").trim();
    if (action === "resolve" && !anhSuaXong) {
      setBanner({
        type: "err",
        text: isMaint
          ? "Vui lòng chụp ảnh xác nhận sau khi bảo trì xong máy"
          : "Vui lòng chụp ảnh xác nhận sau khi sửa xong máy",
      });
      return;
    }
    setBusyKey(`${action}-${errorId}`);
    setBanner(null);
    try {
      const res = await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          errorId,
          bienPhapSua: fixNotes[errorId] || "",
          anhSuaXong: action === "resolve" ? anhSuaXong : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Thao tác bảo trì thất bại");
      if (action === "resolve") {
        setFixNotes(prev => {
          const next = { ...prev };
          delete next[errorId];
          return next;
        });
        setFixPhotos((prev) => {
          const next = { ...prev };
          delete next[errorId];
          return next;
        });
      }
      setBanner({
        type: "ok",
        text:
          action === "claim"
            ? isMaint
              ? "Đã nhận bảo trì máy → Đang bảo trì"
              : "Đã nhận sửa máy → Đang sửa"
            : isMaint
            ? "Đã hoàn tất bảo trì → Máy về Rảnh"
            : "Đã xác nhận khắc phục → Máy về Rảnh",
      });
      await onAfterMutate();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi cập nhật",
      });
    } finally {
      setBusyKey("");
    }
  }

  async function handleInventorySubmit(e: React.FormEvent) {
    e.preventDefault();
    const qty = Number(soLuong);
    if (!qty || qty <= 0) {
      setBanner({ type: "err", text: "Vui lòng nhập số lượng lớn hơn 0" });
      return;
    }
    if (loaiPhieu === "Lấy nhựa lắp máy") {
      if (!doiTuong.trim() || !ghiChu.trim()) {
        setBanner({
          type: "err",
          text: "Vui lòng chọn Dự án lấy nhựa và Máy in lắp nhựa",
        });
        return;
      }
    } else if (loaiPhieu === "Chia nhựa cho Cụm") {
      if (!doiTuong.trim() || !ghiChu.trim()) {
        setBanner({
          type: "err",
          text: "Vui lòng chọn Dự án và Tên tượng nhận nhựa",
        });
        return;
      }
    } else if (!maVt) {
      setBanner({ type: "err", text: "Vui lòng chọn vật tư" });
      return;
    }

    setBusyKey("inv-submit");
    setBanner(null);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loaiPhieu,
          maVt: loaiPhieu === "Lấy nhựa lắp máy" ? "" : maVt,
          soLuong: qty,
          doiTuong,
          cumChiTiet: loaiPhieu === "Lấy nhựa lắp máy" ? plCumChiTiet : "",
          anhChungTu:
            loaiPhieu === "Chia nhựa cho Cụm" || loaiPhieu === "Lấy nhựa lắp máy"
              ? ""
              : anhChungTu,
          ghiChu,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tạo được phiếu kho");
      setBanner({
        type: "ok",
        text: `Đã lưu phiếu ${data.id || ""} (${loaiPhieu}) vào Google Sheet`,
      });
      setSoLuong(loaiPhieu === "Lấy nhựa lắp máy" ? "1" : "");
      if (
        loaiPhieu !== "Lấy nhựa lắp máy" &&
        loaiPhieu !== "Chia nhựa cho Cụm"
      ) {
        setDoiTuong("");
      }
      setAnhChungTu("");
      setGhiChu("");
      setPlCumChiTiet("");
      inventory.clear();
      await onAfterMutate();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi tạo phiếu kho",
      });
    } finally {
      setBusyKey("");
    }
  }

  async function handleSaveAllocation(
    duAn: string,
    cumChiTiet: string,
    clusters: ClusterTab[],
    key: string,
    extra?: { toDoi?: string; slicerMaNv?: string; hauKyMaNv?: string }
  ) {
    if (clusters.length === 0) {
      setBanner({ type: "err", text: "Chọn ít nhất 1 cụm máy được phép in" });
      return;
    }
    setBusyKey(key);
    setBanner(null);
    try {
      const slicerAcc = extra?.slicerMaNv
        ? accounts.find((a) => a.maNv === extra.slicerMaNv)
        : undefined;
      const hauKyAcc = extra?.hauKyMaNv
        ? accounts.find((a) => a.maNv === extra.hauKyMaNv)
        : undefined;
      const payload: Record<string, unknown> = { duAn, cumChiTiet, clusters };
      if (extra?.toDoi !== undefined) payload.toDoi = extra.toDoi;
      if (extra?.slicerMaNv !== undefined) {
        payload.slicerMaNv = extra.slicerMaNv;
        payload.slicerTenNv = slicerAcc?.tenNv || extra.slicerMaNv;
      }
      if (extra?.hauKyMaNv !== undefined) {
        payload.hauKyMaNv = extra.hauKyMaNv;
        payload.hauKyTenNv = hauKyAcc?.tenNv || extra.hauKyMaNv;
      }
      const res = await fetch("/api/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không lưu được phân bổ");
      setBanner({ type: "ok", text: data.message || "Đã cập nhật Phân bổ Cụm máy" });
      await onAfterMutate();
      const draftKey = `${duAn.trim()} | ${cumChiTiet.trim()}`;
      setAllocDrafts((prev) => {
        if (!(draftKey in prev)) return prev;
        const next = { ...prev };
        delete next[draftKey];
        return next;
      });
      setAllocTeamDrafts((prev) => {
        if (!(draftKey in prev)) return prev;
        const next = { ...prev };
        delete next[draftKey];
        return next;
      });
      setAllocSlicerDrafts((prev) => {
        if (!(draftKey in prev)) return prev;
        const next = { ...prev };
        delete next[draftKey];
        return next;
      });
      setAllocHauKyDrafts((prev) => {
        if (!(draftKey in prev)) return prev;
        const next = { ...prev };
        delete next[draftKey];
        return next;
      });
      if (key === "alloc-new") {
        setNewAllocCum("");
        setNewAllocToDoi("");
        setNewAllocSlicerMa("");
        setNewAllocHauKyMa("");
      }
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi lưu phân bổ",
      });
    } finally {
      setBusyKey("");
    }
  }

  async function handleAccountAction(
    targetMaNv: string,
    action: "approve" | "lock" | "unlock" | "reset_pin" | "set_role" | "set_team",
    extra?: { newPin?: string; vaiTro?: string; toDoi?: string }
  ) {
    setBusyKey(`acc-${action}-${targetMaNv}`);
    setBanner(null);
    try {
      const res = await fetch("/api/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maNv: targetMaNv,
          action,
          ...extra,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không cập nhật được tài khoản");
      setBanner({ type: "ok", text: "Đã cập nhật tài khoản lên Google Sheet" });
      await onAfterMutate();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi cập nhật tài khoản",
      });
    } finally {
      setBusyKey("");
    }
  }

  function startEditTeam(t: TeamInfo) {
    setEditTeamId(t.id);
    setTeamNameInput(t.tenTo);
    setTeamClustersInput(
      t.allowedClusters.length > 0 ? [...t.allowedClusters] : ["Cụm A"]
    );
    setTeamSlicerInput(t.slicerMaNv || "");
    setTeamMembersInput([...t.memberMaNvs]);
    setTeamNoteInput(t.ghiChu || "");
  }

  function resetTeamForm() {
    setEditTeamId("");
    setTeamNameInput("");
    setTeamClustersInput(["Cụm A"]);
    setTeamSlicerInput("");
    setTeamMembersInput([]);
    setTeamNoteInput("");
  }

  async function handleSaveTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!teamNameInput.trim()) {
      setBanner({ type: "err", text: "Vui lòng nhập Tên Tổ đội" });
      return;
    }
    if (teamClustersInput.length === 0) {
      setBanner({ type: "err", text: "Chọn ít nhất 1 Cụm máy phụ trách cho Tổ đội" });
      return;
    }
    setBusyKey("team-save");
    setBanner(null);
    try {
      const slicerAcc = accounts.find((a) => a.maNv === teamSlicerInput);
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert",
          id: editTeamId || undefined,
          tenTo: teamNameInput.trim(),
          allowedClusters: teamClustersInput,
          slicerMaNv: teamSlicerInput,
          slicerTenNv: slicerAcc?.tenNv || "",
          memberMaNvs: teamMembersInput,
          ghiChu: teamNoteInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không lưu được Tổ đội");
      setBanner({ type: "ok", text: data.message || "Đã lưu Tổ đội" });
      resetTeamForm();
      await onAfterMutate();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi lưu Tổ đội",
      });
    } finally {
      setBusyKey("");
    }
  }

  async function handleDeleteTeam(team: TeamInfo) {
    if (!window.confirm(`Xóa Tổ đội "${team.tenTo}"?`)) return;
    setBusyKey(`team-del-${team.id}`);
    setBanner(null);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: team.id, tenTo: team.tenTo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không xóa được Tổ đội");
      if (editTeamId === team.id) resetTeamForm();
      setBanner({ type: "ok", text: data.message || "Đã xóa Tổ đội" });
      await onAfterMutate();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi xóa Tổ đội",
      });
    } finally {
      setBusyKey("");
    }
  }

  async function handleQuickTeamMember(
    team: TeamInfo,
    targetMaNv: string,
    action: "add_member" | "remove_member"
  ) {
    if (!targetMaNv) return;
    setBusyKey(`team-${action}-${team.id}-${targetMaNv}`);
    setBanner(null);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          id: team.id,
          tenTo: team.tenTo,
          maNv: targetMaNv,
          exclusive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không cập nhật được thành viên tổ");
      setBanner({ type: "ok", text: data.message || "Đã cập nhật thành viên tổ" });
      if (action === "add_member") {
        setQuickAddMemberByTeam((prev) => ({ ...prev, [team.id]: "" }));
        setUnassignedDraftByMa((prev) => {
          const next = { ...prev };
          delete next[targetMaNv];
          return next;
        });
      }
      await onAfterMutate();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi cập nhật thành viên tổ",
      });
    } finally {
      setBusyKey("");
    }
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("staff-create");
    setBanner(null);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maNv: newStaffMaNv.trim(),
          tenNv: newStaffTenNv.trim(),
          vaiTro: newStaffVaiTro,
          toDoi: newStaffToDoi,
          pin: newStaffPin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thêm được nhân viên mới");
      setBanner({ type: "ok", text: data.message || "Đã thêm nhân viên mới" });
      setNewStaffMaNv("");
      setNewStaffTenNv("");
      setNewStaffVaiTro("Nhân viên vận hành");
      setNewStaffToDoi("");
      setNewStaffPin("");
      setShowAddStaffForm(false);
      await onAfterMutate();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi thêm nhân viên",
      });
    } finally {
      setBusyKey("");
    }
  }

  const allOpen = errorItems.filter((e) => !RESOLVED_STATES.has(e.trangThaiXuLy));
  const serviceCount = allOpen.filter((e) => e.isMaintenance).length;
  const faultCount = allOpen.length - serviceCount;
  const matchesType = (e: MachineErrorRow) => Boolean(e.isMaintenance) === maintenanceOnly;
  const tickets = errorItems.filter(matchesType);
  const openErrors = allOpen.filter(matchesType);
  const displayedErrors = showAllErrors ? tickets : openErrors;
  const pendingAccountsCount = accounts.filter((a) => a.trangThai === "Chờ duyệt").length;
  const activeAccounts = accounts.filter((a) => a.trangThai !== "Đã khóa");
  const allActiveStaff = [
    ...activeAccounts.map((a) => ({
      maNv: a.maNv,
      tenNv: a.tenNv,
      vaiTro: a.vaiTro,
      toDoi: a.toDoi || "",
      activated: true,
    })),
    ...unactivatedStaff.map((s) => ({
      maNv: s.maNv,
      tenNv: s.tenNv,
      vaiTro: s.vaiTro,
      toDoi: s.toDoi || "",
      activated: false,
    })),
  ].sort((a, b) => a.tenNv.localeCompare(b.tenNv, "vi"));
  const slicerAccounts = allActiveStaff.filter(
    (a) =>
      a.vaiTro === "Kỹ sư slicing" ||
      a.vaiTro === "Trưởng Bộ phận In 3D" ||
      a.vaiTro === "Quản lý" ||
      a.vaiTro === "Trưởng ca"
  );
  const hauKyAccounts = allActiveStaff.filter(
    (a) =>
      a.vaiTro === "Trưởng nhóm Hậu kỳ" || a.vaiTro === "Trưởng ca Hậu kỳ"
  );
  const unassignedStaff = allActiveStaff.filter((s) => {
    if (s.toDoi.trim()) return false;
    return !teams.some(
      (t) => t.memberMaNvs.includes(s.maNv) || t.slicerMaNv === s.maNv
    );
  });
  const staffByMa = new Map(allActiveStaff.map((s) => [s.maNv, s]));

  const clusterProgressMap = new Map<
    string,
    { total: number; ht: number; bg: number; donePrint: number; isDone: boolean }
  >();
  for (const pf of projectFiles) {
    if (!pf.duAn || !pf.cumChiTiet) continue;
    const k = `${pf.duAn} | ${pf.cumChiTiet}`;
    const cur = clusterProgressMap.get(k) || {
      total: 0,
      ht: 0,
      bg: 0,
      donePrint: 0,
      isDone: false,
    };
    if (pf.tenFile) {
      cur.total += 1;
      if (pf.trangThai === "Hoàn thành") cur.ht += 1;
      else if (pf.trangThai === "Chờ bàn giao") cur.bg += 1;
    }
    cur.donePrint = cur.ht + cur.bg;
    cur.isDone = cur.total > 0 && cur.donePrint === cur.total;
    clusterProgressMap.set(k, cur);
  }

  const newAllocCumSet = new Set<string>();
  for (const pf of projectFiles) {
    if (!pf.cumChiTiet) continue;
    if (newAllocDuAn.trim() && pf.duAn !== newAllocDuAn.trim()) continue;
    newAllocCumSet.add(pf.cumChiTiet);
  }
  const newAllocCumOptions = Array.from(newAllocCumSet).sort((a, b) =>
    a.localeCompare(b, "vi", { numeric: true })
  );

  const allocKeySet = new Set(
    allocations.map((a) => `${a.duAn} | ${a.cumChiTiet}`)
  );
  const unallocatedList: Array<{
    duAn: string;
    cumChiTiet: string;
    filesCount: number;
    htFiles: number;
    donePrintFiles: number;
    isDone: boolean;
  }> = [];
  const seenUnalloc = new Set<string>();
  for (const pf of projectFiles) {
    if (!pf.duAn || !pf.cumChiTiet) continue;
    const k = `${pf.duAn} | ${pf.cumChiTiet}`;
    if (allocKeySet.has(k) || seenUnalloc.has(k)) continue;
    seenUnalloc.add(k);
    const prog = clusterProgressMap.get(k) || {
      total: 0,
      ht: 0,
      bg: 0,
      donePrint: 0,
      isDone: false,
    };
    unallocatedList.push({
      duAn: pf.duAn,
      cumChiTiet: pf.cumChiTiet,
      filesCount: prog.total,
      htFiles: prog.ht,
      donePrintFiles: prog.donePrint,
      isDone: prog.isDone,
    });
  }
  unallocatedList.sort((a, b) => {
    const daCmp = a.duAn.localeCompare(b.duAn, "vi");
    return daCmp !== 0
      ? daCmp
      : a.cumChiTiet.localeCompare(b.cumChiTiet, "vi", { numeric: true });
  });

  const enrichedAllocations = allocations.map((a) => ({
    ...a,
    progress: clusterProgressMap.get(`${a.duAn} | ${a.cumChiTiet}`) || {
      total: 0,
      ht: 0,
      bg: 0,
      donePrint: 0,
      isDone: false,
    },
  }));

  const normalizedAllocQ = allocQuery.trim().toLowerCase();
  const matchesAllocQuery = (duAn: string, cumChiTiet: string) =>
    !normalizedAllocQ ||
    `${duAn} ${cumChiTiet}`.toLowerCase().includes(normalizedAllocQ);

  const visibleUnallocated = unallocatedList.filter(
    (u) =>
      (!hideCompletedAlloc || !u.isDone) &&
      matchesAllocQuery(u.duAn, u.cumChiTiet)
  );
  const visibleAllocated = enrichedAllocations.filter(
    (a) =>
      (!hideCompletedAlloc || !a.progress.isDone) &&
      matchesAllocQuery(a.duAn, a.cumChiTiet)
  );
  const completedAllocCount = enrichedAllocations.filter(
    (a) => a.progress.isDone
  ).length;
  const completedUnallocCount = unallocatedList.filter((u) => u.isDone).length;
  const totalCompletedAllocCount = completedAllocCount + completedUnallocCount;

  return (
    <div className="space-y-3 p-3 pb-24">
      {!standalone && (
        <>
          {/* User Identity Card */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-500">
                Đang đăng nhập cá nhân
              </div>
              <div className="truncate text-sm font-extrabold text-slate-900">
                {user.tenNv} <span className="text-blue-700">({user.maNv})</span>
              </div>
              <div className="text-xs font-bold text-emerald-700">{user.chucVu || user.vaiTro}</div>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={busyKey === "logout"}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 active:bg-red-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </button>
          </div>

          {/* 5 Subtabs */}
          <div className="grid grid-cols-5 gap-1 rounded-2xl bg-slate-200 p-1">
            {[
              { key: "errors" as AdminSubTab, label: "Máy lỗi", icon: Wrench, badge: faultCount },
              { key: "inventory" as AdminSubTab, label: "Kho", icon: Package, badge: 0 },
              { key: "allocations" as AdminSubTab, label: "Phân bổ", icon: Layers, badge: 0 },
              {
                key: "accounts" as AdminSubTab,
                label: "Tài khoản",
                icon: Users,
                badge: pendingAccountsCount,
              },
              { key: "audit" as AdminSubTab, label: "Sổ cái", icon: ClipboardList, badge: 0 },
            ].map((item) => {
              const Icon = item.icon;
              const active = subTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onChangeSubTab(item.key)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[10px] font-bold transition ${
                    active
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span className="absolute right-1 top-0.5 rounded-full bg-red-600 px-1.5 text-[9px] font-extrabold text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      {banner && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            banner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* SUBTAB 1: ERRORS & MAINTENANCE */}
      {(subTab === "errors" || subTab === "maintenance") && (
        <div className="space-y-2.5">
          <div className="flex gap-2">
            <button
              type="button"
              aria-pressed={!maintenanceOnly}
              onClick={() => onChangeSubTab("errors")}
              className={`rounded-lg px-3 py-2 text-xs font-bold ${
                !maintenanceOnly
                  ? "bg-red-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              Máy lỗi ({faultCount})
            </button>
            <button
              type="button"
              aria-pressed={maintenanceOnly}
              onClick={() => onChangeSubTab("maintenance")}
              className={`rounded-lg px-3 py-2 text-xs font-bold ${
                maintenanceOnly
                  ? "bg-amber-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              Bảo trì / Bảo dưỡng ({serviceCount})
            </button>
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-700">
              {showAllErrors
                ? `Tất cả phiếu (${tickets.length})`
                : maintenanceOnly
                ? `Đang bảo trì / Chờ bảo trì (${openErrors.length})`
                : `Chờ sửa / Đang sửa (${openErrors.length})`}
            </span>
            <button
              type="button"
              onClick={() => setShowAllErrors((v) => !v)}
              className="text-xs font-bold text-blue-700"
            >
              {showAllErrors
                ? "Chỉ xem phiếu đang mở"
                : maintenanceOnly
                ? "Xem cả lịch sử đã bảo trì"
                : "Xem cả lịch sử đã sửa"}
            </button>
          </div>

          {repairs.failed && <p role="alert">Thiết bị không lưu được nháp sửa máy.</p>}
          {displayedErrors.map((err) => {
            const done = RESOLVED_STATES.has(err.trangThaiXuLy);
            const fixing = err.trangThaiXuLy === "Đang sửa";
            const statusLabel = err.isMaintenance
              ? done
                ? "Đã bảo trì"
                : fixing
                ? "Đang bảo trì"
                : "Chờ bảo trì"
              : err.trangThaiXuLy || "Chờ sửa";
            const errPhotos: PhotoItem[] = [
              { url: err.anhLoi, label: err.isMaintenance ? "Ảnh máy" : "Ảnh lỗi", stage: "error" },
              { url: err.anhMau, label: "Ảnh mẫu", stage: "error" },
              { url: err.anhBienBan, label: "Biên bản", stage: "error" },
              {
                url: err.anhSuaXong || "",
                label: err.isMaintenance ? "Ảnh bảo trì xong" : "Ảnh sửa xong",
                stage: "done",
              },
            ];
            const validCount = errPhotos.filter((p) => p.url).length;
            return (
              <div
                key={err.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-blue-700">
                        {err.tenMay} • {err.cum}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          done
                            ? "bg-emerald-100 text-emerald-800"
                            : fixing || err.isMaintenance
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {err.moTaLoi ||
                        (err.isMaintenance
                          ? "(Chưa ghi hạng mục bảo trì)"
                          : "(Chưa ghi mô tả lỗi)")}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Báo lúc {err.ngay} {err.gio} • {err.nhanVien}
                    </div>
                    {err.duAn && (
                      <div className="text-xs text-slate-600">
                        {err.duAn} — {err.tenFile}
                      </div>
                    )}
                  </div>
                  {validCount > 0 && <DeckThumb items={errPhotos} />}
                </div>

                {validCount > 1 && <PhotoStrip items={errPhotos} />}

                {err.bienPhapSua && (
                  <div className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800">
                    KTV ({err.ktvKhacPhuc}): {err.bienPhapSua}
                  </div>
                )}

                {canFix && !done && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={fixNotes[err.id] ?? ""}
                        onChange={(e) =>
                          setFixNotes((prev) => ({ ...prev, [err.id]: e.target.value }))
                        }
                        placeholder={
                          err.isMaintenance
                            ? "Nội dung bảo trì / bảo dưỡng đã thực hiện..."
                            : "Biện pháp sửa chữa (VD: Thay đầu phun, căn bàn...)"
                        }
                        className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                      />
                      <VoiceInputButton
                        context="repair"
                        compact
                        onResult={(v) =>
                          setFixNotes((prev) => ({ ...prev, [err.id]: v.cleanText }))
                        }
                      />
                    </div>
                    <PhotoCaptureInput
                      label={
                        err.isMaintenance
                          ? "Ảnh xác nhận đã bảo trì xong *"
                          : "Ảnh xác nhận đã sửa xong *"
                      }
                      source={`${err.tenMay} - ${
                        err.isMaintenance ? "Đã bảo trì xong" : "Đã sửa xong"
                      }`}
                      value={fixPhotos[err.id] || ""}
                      onChange={(url) =>
                        setFixPhotos((prev) => ({ ...prev, [err.id]: url }))
                      }
                    />
                    <div className="flex gap-2">
                      {!fixing && (
                        <button
                          type="button"
                          disabled={busyKey === `claim-${err.id}`}
                          onClick={() =>
                            void handleMaintenanceAction(
                              err.id,
                              "claim",
                              err.isMaintenance
                            )
                          }
                          className="flex-1 rounded-xl border border-amber-300 bg-amber-50 py-2 text-xs font-bold text-amber-800"
                        >
                          {err.isMaintenance ? "Nhận bảo trì" : "Nhận sửa máy"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={
                          busyKey === `resolve-${err.id}` || !fixPhotos[err.id]
                        }
                        onClick={() =>
                          void handleMaintenanceAction(
                            err.id,
                            "resolve",
                            err.isMaintenance
                          )
                        }
                        className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white active:bg-emerald-700 disabled:opacity-50"
                      >
                        {err.isMaintenance
                          ? "Hoàn tất bảo trì (Rảnh)"
                          : "Đã khắc phục (Rảnh)"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {displayedErrors.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-8 text-center text-xs text-slate-500">
              {maintenanceOnly
                ? "Không có máy nào đang bảo trì / bảo dưỡng."
                : "Không có phiếu máy lỗi nào cần xử lý."}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: INVENTORY / STOCK / INVENTORY_TX */}
      {(subTab === "inventory" || subTab === "stock" || subTab === "inventory_tx") && (() => {
        const isCoilPickup = loaiPhieu === "Lấy nhựa lắp máy";
        const isSplitCluster = loaiPhieu === "Chia nhựa cho Cụm";
        const isProjectIssue = loaiPhieu === "Xuất nhựa cho Dự án";
        const isPlasticType = isSplitCluster || isProjectIssue || loaiPhieu === "Nhập kho nhựa tổng";
        const plasticMaterials = materials.filter((m) => m.maVt.startsWith("NHUA-"));
        const displayedMaterials =
          isPlasticType && plasticMaterials.length > 0 ? plasticMaterials : materials;
        const statuesForProject = Array.from(
          new Set(
            projectFiles
              .filter((p) => p.duAn === doiTuong && p.cumChiTiet?.trim())
              .map((p) => p.cumChiTiet.trim())
          )
        ).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
        const selectedPool = projectPlasticPools.find((p) => p.duAn === doiTuong);
        const filteredBalances =
          plasticProjectFilter === "ALL"
            ? clusterPlasticBalances
            : clusterPlasticBalances.filter((b) => b.duAn === plasticProjectFilter);
        const balanceProjects = Array.from(
          new Set(clusterPlasticBalances.map((b) => b.duAn).filter(Boolean))
        );

        return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-200 p-1">
            <button
              type="button"
              onClick={() => onChangeSubTab("inventory_tx")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
                subTab === "inventory_tx" || subTab === "inventory"
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              <PlusCircle className="h-4 w-4" />
              Phiếu Nhập / Xuất
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab("stock")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
                subTab === "stock"
                  ? "bg-white text-teal-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              <Package className="h-4 w-4" />
              Tồn kho ({materials.length})
            </button>
          </div>

          {(subTab === "inventory" || subTab === "inventory_tx") && (
          <form
            onSubmit={handleInventorySubmit}
            className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3"
          >
            {inventory.notice}
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <PlusCircle className="h-4 w-4 text-blue-600" />
              {isCoilPickup
                ? "Lấy nhựa lắp máy (theo Cuộn)"
                : isSplitCluster
                ? "Chia nhựa cho Cụm tượng (theo Kg)"
                : "Lập phiếu Nhập / Xuất vật tư"}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Loại phiếu *
                </label>
                <select
                  value={loaiPhieu}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setLoaiPhieu(nextType);
                    setGhiChu("");
                    setPlCumChiTiet("");
                    setAnhChungTu("");
                    if (nextType === "Lấy nhựa lắp máy") {
                      setSoLuong("1");
                      if (!doiTuong && projectNames[0]) setDoiTuong(projectNames[0]);
                    } else if (nextType === "Chia nhựa cho Cụm") {
                      setSoLuong("");
                      setMaVt(plasticMaterials[0]?.maVt || "NHUA-1KG");
                      if (!doiTuong && projectNames[0]) setDoiTuong(projectNames[0]);
                    } else if (nextType === "Nhập kho nhựa tổng") {
                      setSoLuong("");
                      if (!maVt.startsWith("NHUA-")) {
                        setMaVt(plasticMaterials[0]?.maVt || "NHUA-1KG");
                      }
                      setDoiTuong("");
                    } else if (nextType === "Xuất nhựa cho Dự án") {
                      setSoLuong("");
                      if (!maVt.startsWith("NHUA-")) {
                        setMaVt(plasticMaterials[0]?.maVt || "NHUA-1KG");
                      }
                    } else {
                      setSoLuong("");
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
                >
                  {INVENTORY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  {isCoilPickup
                    ? "Số cuộn lấy lắp máy *"
                    : isSplitCluster
                    ? "Số Kg chia cho Cụm *"
                    : "Số lượng (Kg / Cái) *"}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={soLuong}
                  onChange={(e) => setSoLuong(e.target.value)}
                  placeholder={isCoilPickup ? "1" : "Số lượng..."}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>
            </div>

            {!isCoilPickup && (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  {isSplitCluster
                    ? "Quy cách cuộn chia Cụm"
                    : "Vật tư / Loại nhựa *"}
                </label>
                <select
                  value={maVt}
                  onChange={(e) => setMaVt(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  {displayedMaterials.map((m) => (
                    <option key={m.maVt} value={m.maVt}>
                      {m.maVt} — {m.tenVt} (Tồn: {m.tonSoSach} {m.donVi})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(isCoilPickup || isSplitCluster || isProjectIssue) ? (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-600">
                    {isSplitCluster
                      ? "Chia từ Dự án *"
                      : isProjectIssue
                      ? "Xuất gắn cho Dự án *"
                      : "Dự án lấy nhựa *"}
                  </label>
                  {isSplitCluster && selectedPool && (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-700">
                      Còn chưa chia: {selectedPool.unallocatedKg} Kg
                    </span>
                  )}
                </div>
                <select
                  required
                  value={doiTuong}
                  onChange={(e) => {
                    setDoiTuong(e.target.value);
                    if (isSplitCluster) setGhiChu("");
                    if (isCoilPickup) setPlCumChiTiet("");
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  <option value="">-- Chọn Dự án --</option>
                  {projectNames.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Dự án / Máy liên quan
                </label>
                <input
                  list="inv-targets"
                  value={doiTuong}
                  onChange={(e) => setDoiTuong(e.target.value)}
                  placeholder="Dự án / Máy liên quan (VD: Điểm nhấn Quảng trường, Máy A01...)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
                <datalist id="inv-targets">
                  {projectNames.map((p) => (
                    <option key={`p-${p}`} value={p} />
                  ))}
                  {machineNames.map((m) => (
                    <option key={`m-${m}`} value={m} />
                  ))}
                </datalist>
              </div>
            )}

            {isCoilPickup ? (
              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Máy in lắp nhựa *
                  </label>
                  <select
                    required
                    value={ghiChu}
                    onChange={(e) => setGhiChu(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="">-- Chọn Máy in --</option>
                    {machineNames.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Tên tượng trừ nhựa (tự động trừ vào Cụm tượng)
                  </label>
                  <select
                    value={plCumChiTiet}
                    onChange={(e) => setPlCumChiTiet(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="">-- Không trừ riêng tượng (chỉ ghi theo Dự án) --</option>
                    {statuesForProject.map((s) => {
                      const bal = clusterPlasticBalances.find(
                        (b) => b.duAn === doiTuong && b.cumChiTiet === s
                      );
                      return (
                        <option key={s} value={s}>
                          {s}
                          {bal ? ` (Còn ${bal.remainingKg} Kg)` : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            ) : isSplitCluster ? (
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Tên tượng nhận nhựa *
                </label>
                <select
                  required
                  value={ghiChu}
                  onChange={(e) => setGhiChu(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                >
                  <option value="">-- Chọn Tên tượng --</option>
                  {statuesForProject.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <input
                type="text"
                value={ghiChu}
                onChange={(e) => setGhiChu(e.target.value)}
                placeholder="Ghi chú phiếu kho (tuỳ chọn)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            )}

            {!isSplitCluster && !isCoilPickup && (
              <PhotoCaptureInput key={loaiPhieu}
                label="Ảnh chứng từ kho"
                source={`Kho - ${loaiPhieu}`}
                value={anhChungTu}
                onChange={setAnhChungTu}
              />
            )}

            <button
              type="submit"
              disabled={busyKey === "inv-submit"}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {busyKey === "inv-submit"
                ? "Đang ghi vào Sheet..."
                : isCoilPickup
                ? "Xác nhận Lấy nhựa lắp máy"
                : isSplitCluster
                ? "Lưu Chia nhựa cho Cụm tượng"
                : "Lưu phiếu biến động kho"}
            </button>
          </form>
          )}

          {/* Card A: Nhựa theo Cụm tượng (Đã chia & Còn lại Kg) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-slate-900">
                Nhựa theo Cụm tượng (Đã chia &amp; Còn lại Kg)
              </div>
              {balanceProjects.length > 1 && (
                <select
                  value={plasticProjectFilter}
                  onChange={(e) => setPlasticProjectFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700"
                >
                  <option value="ALL">Tất cả Dự án</option>
                  {balanceProjects.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {projectPlasticPools.length > 0 && (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {projectPlasticPools.map((pool) => (
                  <div
                    key={pool.duAn}
                    className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-[11px]"
                  >
                    <div className="truncate font-extrabold text-sky-900">
                      {pool.duAn}
                    </div>
                    <div className="text-slate-700">
                      Cấp DA: <b>{pool.issuedToProjectKg} Kg</b> • Đã chia tượng:{" "}
                      <b>{pool.allocatedToClustersKg} Kg</b> • Chưa chia:{" "}
                      <b className="text-sky-700">{pool.unallocatedKg} Kg</b>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {filteredBalances.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500">
                Chưa có phiếu Chia nhựa cho Cụm nào. Chọn loại phiếu &ldquo;Chia nhựa cho Cụm&rdquo; ở trên để chia nhựa cho từng tượng.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredBalances.map((b) => {
                  const low = b.remainingKg <= 0;
                  const pct = Math.min(100, Math.max(0, b.pctUsed));
                  return (
                    <div
                      key={`${b.duAn}-${b.cumChiTiet}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-bold text-blue-700">
                            {b.duAn}
                          </div>
                          {onSelectStatue ? (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectStatue({
                                  duAn: b.duAn,
                                  cumChiTiet: b.cumChiTiet,
                                })
                              }
                              className="text-left text-sm font-extrabold text-slate-900 underline decoration-indigo-300 underline-offset-2"
                            >
                              {b.cumChiTiet}
                            </button>
                          ) : (
                            <div className="text-sm font-extrabold text-slate-900">
                              {b.cumChiTiet}
                            </div>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                            low
                              ? "bg-red-100 text-red-700"
                              : b.remainingKg <= 5
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          Còn lại: {b.remainingKg} Kg
                        </span>
                      </div>

                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full ${low ? "bg-red-500" : "bg-blue-600"}`}
                        />
                      </div>

                      <div className="space-y-0.5 text-[11px] text-slate-600">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span>
                            Đã chia: <b className="text-slate-900">{b.allocatedKg} Kg</b> • Đã lắp máy:{" "}
                            <b className="text-teal-700">{b.mountedKg} Kg</b>{" "}
                            <span className="text-slate-500">({b.mountedCount} lượt)</span>
                          </span>
                          <span className="font-bold text-slate-700">{b.pctUsed}%</span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
                          <span>
                            Đã cân in: <b>{b.usedTotalKg} Kg</b> (Đạt {b.usedGoodKg} + Lỗi {b.usedErrorKg})
                          </span>
                          {b.mountedKg > 0 ? (
                            <span>
                              Chênh lắp - cân: <b>{b.deltaMountedVsUsedKg} Kg</b>
                            </span>
                          ) : b.usedTotalKg > 0 ? (
                            <span>
                              Còn theo cân cũ: <b>{b.remainingByWeighKg} Kg</b>
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Card B: Thống kê Lấy nhựa lắp máy theo Ngày (Số cuộn) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-slate-900">
                Thống kê Lấy nhựa lắp máy theo Ngày (Số cuộn)
              </div>
              <span className="text-[11px] font-bold text-slate-500">
                {dailyPlasticDays.length} ngày
              </span>
            </div>

            {dailyPlasticDays.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500">
                Chưa có lượt lấy nhựa lắp máy nào.
              </div>
            ) : (
              <div className="space-y-2">
                {dailyPlasticDays.slice(0, 15).map((day) => {
                  const isOpen =
                    (expandedCoilDay ?? dailyPlasticDays[0]?.ngay) === day.ngay;
                  const clusterSummary = Object.entries(day.byCluster)
                    .filter(([, v]) => v > 0)
                    .map(([k, v]) => `${k.replace("Cụm ", "")}: ${v}`)
                    .join(" • ");
                  return (
                    <div
                      key={day.ngay}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCoilDay(isOpen ? "" : day.ngay)
                        }
                        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left active:bg-slate-100"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold text-slate-900">
                              Ngày {day.ngay}
                            </span>
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-extrabold text-blue-800">
                              {day.totalCoils} cuộn ({day.count} lượt)
                            </span>
                          </div>
                          {clusterSummary && (
                            <div className="mt-0.5 truncate text-[11px] text-slate-500">
                              {clusterSummary}
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-blue-700">
                          {isOpen ? "Thu gọn" : "Chi tiết"}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="divide-y divide-slate-100 border-t border-slate-200 bg-white">
                          {day.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-slate-900">
                                  {item.mayIn || "Chưa rõ máy"} •{" "}
                                  <span className="text-blue-700">
                                    {item.soCuon} cuộn
                                  </span>
                                </div>
                                <div className="truncate text-slate-500">
                                  {item.gio} • {item.nguoiLap} • {item.duAn}
                                  {item.cumChiTiet ? ` • ${item.cumChiTiet}` : ""}
                                </div>
                              </div>
                              {item.anhChungTu && (
                                <DeckThumb
                                  items={[
                                    {
                                      url: item.anhChungTu,
                                      label: "Cuộn nhựa",
                                      stage: "doc",
                                    },
                                  ]}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {(subTab === "inventory" || subTab === "stock") && (
          <div className="space-y-2">
            <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
              Tồn kho hiện tại ({materials.length} mã)
            </div>
            {materials.map((m) => (
              <div
                key={m.maVt}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 shadow-sm ${
                  m.sapHet
                    ? "border-red-200 bg-red-50"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {m.tenVt} <span className="text-slate-500">({m.maVt})</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {m.loai} • Định mức: {m.dinhMuc} {m.donVi}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`text-sm font-extrabold ${
                      m.sapHet ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    {m.tonSoSach} {m.donVi}
                  </div>
                  {m.sapHet && (
                    <div className="text-[10px] font-bold text-red-600">Sắp hết</div>
                  )}
                </div>
              </div>
            ))}
          </div>
          )}

          {(subTab === "inventory" || subTab === "inventory_tx") && transactions.length > 0 && (
            <div className="space-y-2">
              <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Biến động gần đây
              </div>
              {transactions.slice(0, 15).map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-sm"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-bold text-slate-900">
                      {tx.loaiPhieu}
                      {tx.maVt ? `: ${tx.maVt}` : ""} ({tx.soLuong}
                      {tx.loaiPhieu === "Lấy nhựa lắp máy" ? " cuộn" : ""})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {tx.ngay} {tx.gio} • {tx.nguoiLap}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {tx.doiTuong || "—"} {tx.ghiChu ? `• ${tx.ghiChu}` : ""}
                    </div>
                  </div>
                  {tx.anhChungTu && (
                    <DeckThumb
                      items={[
                        { url: tx.anhChungTu, label: "Chứng từ", stage: "doc" },
                      ]}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        );
      })()}

      {/* SUBTAB 3 & 3B: PHÂN BỔ CỤM MÁY & CỤM CHỜ GÁN MÁY */}
      {(subTab === "allocations" || subTab === "unallocated") && (
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-200 p-1">
          <button
            type="button"
            onClick={() => onChangeSubTab("allocations")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
              subTab === "allocations"
                ? "bg-white text-blue-700 shadow-sm"
                : "text-slate-600"
            }`}
          >
            <Layers className="h-4 w-4" />
            Đã phân bổ ({allocations.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab("unallocated")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
              subTab === "unallocated"
                ? "bg-white text-amber-700 shadow-sm"
                : "text-slate-600"
            }`}
          >
            <Layers className="h-4 w-4" />
            Cụm chờ gán máy
            {unallocatedList.length > 0 && (
              <span className="rounded-full bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {unallocatedList.length}
              </span>
            )}
          </button>
        </div>
      )}

      {/* SUBTAB 3: ALLOCATIONS (Phân bổ Cụm máy) */}
      {subTab === "allocations" && (
        <div className="space-y-3">
          {!canManage && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Chỉ Trưởng Bộ phận / Quản lý / Trưởng ca được thay đổi Phân bổ Cụm máy.
            </div>
          )}

          {canManage && (
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
              <div className="text-xs font-extrabold text-slate-900">
                Gán mới Phân bổ Cụm máy
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  list="alloc-proj-list"
                  value={newAllocDuAn}
                  onChange={(e) => setNewAllocDuAn(e.target.value)}
                  placeholder="Dự án..."
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-900"
                />
                <datalist id="alloc-proj-list">
                  {projectNames.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
                <input
                  list="alloc-cum-list"
                  type="text"
                  value={newAllocCum}
                  onChange={(e) => setNewAllocCum(e.target.value)}
                  placeholder="Cụm chi tiết..."
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-900"
                />
                <datalist id="alloc-cum-list">
                  {newAllocCumOptions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              {isBoss && (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newAllocToDoi}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewAllocToDoi(val);
                      const t = teams.find((x) => x.tenTo === val);
                      if (t) {
                        if (t.allowedClusters.length > 0) {
                          setNewAllocClusters([...t.allowedClusters]);
                        }
                        if (t.slicerMaNv) {
                          setNewAllocSlicerMa(t.slicerMaNv);
                        }
                      }
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="">-- Tổ đội phụ trách (Chung) --</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.tenTo}>
                        {t.tenTo} ({t.allowedClusters.join(", ")})
                      </option>
                    ))}
                  </select>
                  <select
                    value={newAllocSlicerMa}
                    onChange={(e) => setNewAllocSlicerMa(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="">-- KS Slicing phụ trách --</option>
                    {slicerAccounts.map((s) => (
                      <option key={s.maNv} value={s.maNv}>
                        {s.tenNv} ({s.maNv})
                      </option>
                    ))}
                  </select>
                  <select
                    value={newAllocHauKyMa}
                    onChange={(e) => setNewAllocHauKyMa(e.target.value)}
                    className="col-span-2 rounded-xl border border-teal-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="">-- Đội / Trưởng nhóm Hậu kỳ nhận mẫu --</option>
                    {hauKyAccounts.map((hk) => (
                      <option key={hk.maNv} value={hk.maNv}>
                        {hk.tenNv} ({hk.maNv})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {CLUSTER_TABS.map((c) => {
                  const on = newAllocClusters.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        setNewAllocClusters((prev) =>
                          on ? prev.filter((x) => x !== c) : [...prev, c]
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                        on
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={busyKey === "alloc-new"}
                onClick={() =>
                  void handleSaveAllocation(
                    newAllocDuAn,
                    newAllocCum,
                    newAllocClusters,
                    "alloc-new",
                    isBoss
                      ? {
                          toDoi: newAllocToDoi,
                          slicerMaNv: newAllocSlicerMa,
                          hauKyMaNv: newAllocHauKyMa,
                        }
                      : undefined
                  )
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-xs font-bold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                Lưu gán mới
              </button>
            </div>
          )}

          {/* Bộ lọc tìm kiếm & ẩn cụm đã in xong */}
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={allocQuery}
                onChange={(e) => setAllocQuery(e.target.value)}
                placeholder="Tìm dự án, cụm tượng..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setHideCompletedAlloc((v) => !v)}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                hideCompletedAlloc
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              {hideCompletedAlloc ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Đang ẩn đã in xong ({totalCompletedAllocCount})
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Ẩn cụm đã in xong ({totalCompletedAllocCount})
                </>
              )}
            </button>
          </div>

          {/* PHẦN 1: DỰ ÁN / CỤM TƯỢNG CHƯA GÁN */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wide text-amber-800">
                  Chưa gán cụm máy
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                  {visibleUnallocated.length}
                </span>
              </div>
              {hideCompletedAlloc && completedUnallocCount > 0 && (
                <button
                  type="button"
                  onClick={() => setHideCompletedAlloc(false)}
                  className="text-[11px] font-bold text-blue-700 hover:underline"
                >
                  +{completedUnallocCount} đã in xong
                </button>
              )}
            </div>

            {visibleUnallocated.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center text-xs font-bold text-emerald-800">
                Không có cụm tượng nào đang chờ gán máy.
              </div>
            ) : (
              visibleUnallocated.map((u) => {
                const key = `${u.duAn} | ${u.cumChiTiet}`;
                const currentClusters = allocDrafts[key] || [...CLUSTER_TABS];
                const currentToDoi = allocTeamDrafts[key] ?? "";
                const currentSlicer = allocSlicerDrafts[key] ?? "";
                const currentHauKy = allocHauKyDrafts[key] ?? "";
                return (
                  <div
                    key={key}
                    className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-sm space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-blue-700">
                          {u.duAn}
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {u.cumChiTiet}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          u.isDone
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {u.filesCount === 0
                          ? "Chờ Slicing điền file"
                          : u.isDone
                          ? `Đã in xong (${u.donePrintFiles}/${u.filesCount})`
                          : `${u.donePrintFiles}/${u.filesCount} file xong`}
                      </span>
                    </div>
                    {isBoss && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={currentToDoi}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAllocTeamDrafts((prev) => ({ ...prev, [key]: val }));
                            const t = teams.find((x) => x.tenTo === val);
                            if (t) {
                              if (t.allowedClusters.length > 0) {
                                setAllocDrafts((prev) => ({
                                  ...prev,
                                  [key]: [...t.allowedClusters],
                                }));
                              }
                              if (t.slicerMaNv) {
                                setAllocSlicerDrafts((prev) => ({
                                  ...prev,
                                  [key]: t.slicerMaNv,
                                }));
                              }
                            }
                          }}
                          className="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-900"
                        >
                          <option value="">-- Chọn Tổ đội --</option>
                          {teams.map((t) => (
                            <option key={t.id} value={t.tenTo}>
                              {t.tenTo}
                            </option>
                          ))}
                        </select>
                        <select
                          value={currentSlicer}
                          onChange={(e) =>
                            setAllocSlicerDrafts((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-900"
                        >
                          <option value="">-- Chọn KS Slicing --</option>
                          {slicerAccounts.map((s) => (
                            <option key={s.maNv} value={s.maNv}>
                              {s.tenNv}
                            </option>
                          ))}
                        </select>
                        <select
                          value={currentHauKy}
                          onChange={(e) =>
                            setAllocHauKyDrafts((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          className="col-span-2 rounded-xl border border-teal-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-900"
                        >
                          <option value="">-- Chọn Đội / Trưởng nhóm Hậu kỳ --</option>
                          {hauKyAccounts.map((hk) => (
                            <option key={hk.maNv} value={hk.maNv}>
                              {hk.tenNv}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {CLUSTER_TABS.map((c) => {
                        const on = currentClusters.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            disabled={!canManage}
                            onClick={() =>
                              setAllocDrafts((prev) => ({
                                ...prev,
                                [key]: on
                                  ? currentClusters.filter((x) => x !== c)
                                  : [...currentClusters, c],
                              }))
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                              on
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-200 bg-slate-50 text-slate-500"
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        disabled={busyKey === `unalloc-${key}`}
                        onClick={() =>
                          void handleSaveAllocation(
                            u.duAn,
                            u.cumChiTiet,
                            currentClusters,
                            `unalloc-${key}`,
                            isBoss
                              ? {
                                  toDoi: currentToDoi,
                                  slicerMaNv: currentSlicer,
                                  hauKyMaNv: currentHauKy,
                                }
                              : undefined
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Gán Cụm máy in
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* PHẦN 2: DỰ ÁN / CỤM TƯỢNG ĐÃ GÁN */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wide text-emerald-800">
                  Đã gán cụm máy
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                  {visibleAllocated.length}
                </span>
              </div>
              {hideCompletedAlloc && completedAllocCount > 0 && (
                <button
                  type="button"
                  onClick={() => setHideCompletedAlloc(false)}
                  className="text-[11px] font-bold text-blue-700 hover:underline"
                >
                  Hiện {completedAllocCount} cụm đã in xong
                </button>
              )}
            </div>

            {visibleAllocated.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500 space-y-2">
                <div>
                  {completedAllocCount > 0 && hideCompletedAlloc
                    ? `Tất cả ${completedAllocCount} cụm đã gán đều đã in xong và đang được ẩn.`
                    : "Không có cụm đã gán nào khớp bộ lọc."}
                </div>
                {completedAllocCount > 0 && hideCompletedAlloc && (
                  <button
                    type="button"
                    onClick={() => setHideCompletedAlloc(false)}
                    className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Xem các cụm đã in xong
                  </button>
                )}
              </div>
            ) : (
              visibleAllocated.map((a) => {
                const key = `${a.duAn} | ${a.cumChiTiet}`;
                const currentClusters = allocDrafts[key] || a.allowedClusters;
                const currentToDoi = allocTeamDrafts[key] ?? (a.toDoi || "");
                const currentSlicer = allocSlicerDrafts[key] ?? (a.slicerMaNv || "");
                const currentHauKy = allocHauKyDrafts[key] ?? (a.hauKyMaNv || "");
                const dirty =
                  Boolean(allocDrafts[key]) ||
                  (key in allocTeamDrafts && allocTeamDrafts[key] !== (a.toDoi || "")) ||
                  (key in allocSlicerDrafts &&
                    allocSlicerDrafts[key] !== (a.slicerMaNv || "")) ||
                  (key in allocHauKyDrafts &&
                    allocHauKyDrafts[key] !== (a.hauKyMaNv || ""));
                return (
                  <div
                    key={`${a.rowNum}-${key}`}
                    className={`rounded-2xl border bg-white p-3.5 shadow-sm space-y-2 ${
                      a.progress.isDone
                        ? "border-emerald-200 bg-emerald-50/30"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-blue-700">
                          {a.duAn}
                        </div>
                        {onSelectStatue ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectStatue({
                                duAn: a.duAn,
                                cumChiTiet: a.cumChiTiet,
                              })
                            }
                            className="text-left text-sm font-bold text-slate-900 underline decoration-indigo-300 underline-offset-2"
                          >
                            {a.cumChiTiet}
                          </button>
                        ) : (
                          <div className="text-sm font-bold text-slate-900">
                            {a.cumChiTiet}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500">
                          Cập nhật: {a.capNhatLuc || "—"} • {a.nguoiGan || "—"}
                        </div>
                        {(a.toDoi || a.slicerTenNv || a.hauKyTenNv) && (
                          <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                            {a.toDoi && (
                              <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-indigo-800">
                                Tổ: {a.toDoi}
                              </span>
                            )}
                            {a.slicerTenNv && (
                              <span className="rounded-full bg-purple-50 border border-purple-200 px-2 py-0.5 text-purple-800">
                                Slicing: {a.slicerTenNv}
                              </span>
                            )}
                            {a.hauKyTenNv && (
                              <span className="rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-teal-800">
                                HK: {a.hauKyTenNv}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      {a.progress.total > 0 && (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            a.progress.isDone
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {a.progress.isDone
                            ? a.progress.ht === a.progress.total
                              ? `Hoàn thành (${a.progress.ht}/${a.progress.total})`
                              : `Đã in xong (${a.progress.donePrint}/${a.progress.total})`
                            : `In xong ${a.progress.donePrint}/${a.progress.total}`}
                        </span>
                      )}
                    </div>
                    {isBoss && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={currentToDoi}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAllocTeamDrafts((prev) => ({ ...prev, [key]: val }));
                            const t = teams.find((x) => x.tenTo === val);
                            if (t) {
                              if (t.allowedClusters.length > 0) {
                                setAllocDrafts((prev) => ({
                                  ...prev,
                                  [key]: [...t.allowedClusters],
                                }));
                              }
                              if (t.slicerMaNv) {
                                setAllocSlicerDrafts((prev) => ({
                                  ...prev,
                                  [key]: t.slicerMaNv,
                                }));
                              }
                            }
                          }}
                          className="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-900"
                        >
                          <option value="">-- Tổ đội (Chung) --</option>
                          {teams.map((t) => (
                            <option key={t.id} value={t.tenTo}>
                              {t.tenTo}
                            </option>
                          ))}
                        </select>
                        <select
                          value={currentSlicer}
                          onChange={(e) =>
                            setAllocSlicerDrafts((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-900"
                        >
                          <option value="">-- KS Slicing (Chung) --</option>
                          {slicerAccounts.map((s) => (
                            <option key={s.maNv} value={s.maNv}>
                              {s.tenNv}
                            </option>
                          ))}
                        </select>
                        <select
                          value={currentHauKy}
                          onChange={(e) =>
                            setAllocHauKyDrafts((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          className="col-span-2 rounded-xl border border-teal-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-900"
                        >
                          <option value="">-- Đội / Trưởng nhóm Hậu kỳ --</option>
                          {hauKyAccounts.map((hk) => (
                            <option key={hk.maNv} value={hk.maNv}>
                              {hk.tenNv}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {CLUSTER_TABS.map((c) => {
                        const on = currentClusters.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            disabled={!canManage}
                            onClick={() =>
                              setAllocDrafts((prev) => ({
                                ...prev,
                                [key]: on
                                  ? currentClusters.filter((x) => x !== c)
                                  : [...currentClusters, c],
                              }))
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                              on
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-200 bg-slate-50 text-slate-500"
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                    {canManage && dirty && (
                      <button
                        type="button"
                        disabled={busyKey === `alloc-${key}`}
                        onClick={() =>
                          void handleSaveAllocation(
                            a.duAn,
                            a.cumChiTiet,
                            currentClusters,
                            `alloc-${key}`,
                            isBoss
                              ? {
                                  toDoi: currentToDoi,
                                  slicerMaNv: currentSlicer,
                                  hauKyMaNv: currentHauKy,
                                }
                              : undefined
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Lưu thay đổi
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3B: UNALLOCATED (Cụm chờ gán máy) */}
      {subTab === "unallocated" && (
        <div className="space-y-2.5">
          {completedUnallocCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setHideCompletedAlloc((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  hideCompletedAlloc
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                {hideCompletedAlloc ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Đang ẩn đã in xong ({completedUnallocCount})
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    Ẩn cụm đã in xong ({completedUnallocCount})
                  </>
                )}
              </button>
            </div>
          )}

          {visibleUnallocated.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-xs font-bold text-emerald-800">
              {completedUnallocCount > 0 && hideCompletedAlloc
                ? `Tất cả cụm tượng chưa gán còn lại (${completedUnallocCount} cụm) đều đã in xong.`
                : "Tất cả cụm tượng hiện tại đều đã được gán máy trong Phân bổ Cụm máy."}
            </div>
          ) : (
            visibleUnallocated.map((u) => {
              const key = `${u.duAn} | ${u.cumChiTiet}`;
              const currentClusters = allocDrafts[key] || [...CLUSTER_TABS];
              return (
                <div
                  key={key}
                  className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-sm space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-blue-700">
                        {u.duAn}
                      </div>
                      {onSelectStatue ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectStatue({
                              duAn: u.duAn,
                              cumChiTiet: u.cumChiTiet,
                            })
                          }
                          className="text-left text-sm font-bold text-slate-900 underline decoration-indigo-300 underline-offset-2"
                        >
                          {u.cumChiTiet}
                        </button>
                      ) : (
                        <div className="text-sm font-bold text-slate-900">
                          {u.cumChiTiet}
                        </div>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        u.isDone
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {u.filesCount === 0
                        ? "Chờ Slicing điền file"
                        : u.isDone
                        ? `Đã in xong (${u.donePrintFiles}/${u.filesCount})`
                        : `${u.donePrintFiles}/${u.filesCount} file xong`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CLUSTER_TABS.map((c) => {
                      const on = currentClusters.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          disabled={!canManage}
                          onClick={() =>
                            setAllocDrafts((prev) => ({
                              ...prev,
                              [key]: on
                                ? currentClusters.filter((x) => x !== c)
                                : [...currentClusters, c],
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                            on
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-500"
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      disabled={busyKey === `unalloc-${key}`}
                      onClick={() =>
                        void handleSaveAllocation(
                          u.duAn,
                          u.cumChiTiet,
                          currentClusters,
                          `unalloc-${key}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Gán Cụm máy in
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SUBTAB 6: SETTINGS */}
      {subTab === "settings" && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-400">
              Tài khoản đang sử dụng
            </div>
            <div className="text-base font-extrabold text-slate-900">
              {user.tenNv} ({user.maNv})
            </div>
            <div className="text-sm font-bold text-blue-700">{user.chucVu || user.vaiTro}</div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={busyKey === "logout"}
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất khỏi thiết bị này
              </button>
            </div>
          </div>

          {canManage && <TelegramSettingsPanel />}
          {canManage && <AiSettingsPanel />}
        </div>
      )}

      {/* SUBTAB 4 & 4B: CHIA TỔ ĐỘI & NHÂN VIÊN */}
      {(subTab === "accounts" || subTab === "teams") && (
        <div className="space-y-4">
          {!canManage && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Chỉ TBP / Quản lý mới được tạo, chia Tổ đội hoặc thêm nhân viên; Trưởng ca được duyệt/khóa/reset PIN.
            </div>
          )}

          {/* Thanh chuyển nhanh giữa Chia Tổ đội & Danh sách Nhân viên */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-200 p-1">
            <button
              type="button"
              onClick={() => onChangeSubTab("teams")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
                subTab === "teams"
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              <Users className="h-4 w-4" />
              Chia Tổ đội ({teams.length} tổ)
            </button>
            <button
              type="button"
              onClick={() => onChangeSubTab("accounts")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition ${
                subTab === "accounts"
                  ? "bg-white text-blue-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              <Users className="h-4 w-4" />
              Nhân viên ({accounts.length + unactivatedStaff.length})
              {pendingAccountsCount > 0 && (
                <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {pendingAccountsCount}
                </span>
              )}
            </button>
          </div>

          {subTab === "teams" && (
            <div className="space-y-4">
              {/* TÓM TẮT NHANH */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl border border-indigo-200 bg-white p-2.5 shadow-sm">
                  <div className="text-lg font-extrabold text-indigo-700">
                    {teams.length}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600">Tổ đội</div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-white p-2.5 shadow-sm">
                  <div className="text-lg font-extrabold text-emerald-700">
                    {allActiveStaff.length - unassignedStaff.length}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600">Đã xếp tổ</div>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-white p-2.5 shadow-sm">
                  <div className="text-lg font-extrabold text-amber-700">
                    {unassignedStaff.length}
                  </div>
                  <div className="text-[11px] font-bold text-slate-600">Chưa có tổ</div>
                </div>
              </div>

              {/* FORM TẠO / SỬA TỔ ĐỘI */}
              {isBoss && (
                <form
                  onSubmit={handleSaveTeam}
                  className="space-y-3 rounded-2xl border border-indigo-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold uppercase tracking-wide text-indigo-900">
                      {editTeamId ? `Sửa Tổ đội (${editTeamId})` : "+ Tạo & Chia Tổ đội mới"}
                    </div>
                    {editTeamId && (
                      <button
                        type="button"
                        onClick={resetTeamForm}
                        className="text-[11px] font-bold text-slate-600 underline"
                      >
                        Hủy sửa
                      </button>
                    )}
                  </div>

                  {/* Gợi ý nhanh tên tổ */}
                  {!editTeamId && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-500">
                        Gợi ý nhanh:
                      </span>
                      {[
                        { label: "Tổ 1", cluster: "Cụm A" as ClusterTab },
                        { label: "Tổ 2", cluster: "Cụm B" as ClusterTab },
                        { label: "Tổ 3", cluster: "Cụm C" as ClusterTab },
                        { label: "Tổ 4", cluster: "Cụm D" as ClusterTab },
                        { label: "Tổ 5", cluster: "Cụm E" as ClusterTab },
                        { label: "Tổ IEMAI", cluster: "IEMAI" as ClusterTab },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setTeamNameInput(`${preset.label} - ${preset.cluster}`);
                            setTeamClustersInput([preset.cluster]);
                          }}
                          className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800 active:bg-indigo-100"
                        >
                          + {preset.label} ({preset.cluster})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={teamNameInput}
                      onChange={(e) => setTeamNameInput(e.target.value)}
                      placeholder="Tên tổ đội (VD: Tổ 1 - Cụm A)"
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                    <select
                      value={teamSlicerInput}
                      onChange={(e) => setTeamSlicerInput(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="">-- Gắn KS Slicing phụ trách --</option>
                      {slicerAccounts.map((s) => (
                        <option key={s.maNv} value={s.maNv}>
                          {s.tenNv} ({s.maNv}) — {s.vaiTro}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 text-[11px] font-bold text-slate-600">
                      Cụm máy phụ trách *
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CLUSTER_TABS.map((c) => {
                        const on = teamClustersInput.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() =>
                              setTeamClustersInput((prev) =>
                                on ? prev.filter((x) => x !== c) : [...prev, c]
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                              on
                                ? "border-indigo-600 bg-indigo-600 text-white"
                                : "border-slate-200 bg-slate-50 text-slate-600"
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-600">
                        Chọn thành viên vào tổ ({teamMembersInput.length} đã chọn)
                      </span>
                      <button
                        type="button"
                        onClick={() => setTeamMemberOnlyUnassigned((v) => !v)}
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                          teamMemberOnlyUnassigned
                            ? "border-amber-500 bg-amber-50 text-amber-800"
                            : "border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {teamMemberOnlyUnassigned ? "Đang lọc: Chưa có tổ" : "Chỉ hiện người chưa có tổ"}
                      </button>
                    </div>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={teamMemberQuery}
                        onChange={(e) => setTeamMemberQuery(e.target.value)}
                        placeholder="Tìm tên, mã NV hoặc vai trò..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900"
                      />
                    </div>
                    <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                      {allActiveStaff
                        .filter((a) => {
                          if (
                            teamMemberOnlyUnassigned &&
                            a.toDoi &&
                            !teamMembersInput.includes(a.maNv)
                          ) {
                            return false;
                          }
                          const q = teamMemberQuery.trim().toLowerCase();
                          if (!q) return true;
                          return `${a.tenNv} ${a.maNv} ${a.vaiTro} ${a.toDoi}`
                            .toLowerCase()
                            .includes(q);
                        })
                        .map((a) => {
                          const picked = teamMembersInput.includes(a.maNv);
                          return (
                            <button
                              key={a.maNv}
                              type="button"
                              onClick={() =>
                                setTeamMembersInput((prev) =>
                                  picked
                                    ? prev.filter((x) => x !== a.maNv)
                                    : [...prev, a.maNv]
                                )
                              }
                              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-bold ${
                                picked
                                  ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                                  : "border-slate-200 bg-white text-slate-700"
                              }`}
                            >
                              <div className="min-w-0 truncate">
                                <span>{picked ? "✓ " : "+ "}</span>
                                <span>{a.tenNv}</span>{" "}
                                <span className="text-slate-500">({a.maNv})</span>
                              </div>
                              <div className="flex shrink-0 items-center gap-1 text-[10px]">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                                  {a.vaiTro}
                                </span>
                                {a.toDoi && (
                                  <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-indigo-800">
                                    {a.toDoi}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={teamNoteInput}
                    onChange={(e) => setTeamNoteInput(e.target.value)}
                    placeholder="Ghi chú tổ đội (tuỳ chọn)..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                  />

                  <button
                    type="submit"
                    disabled={busyKey === "team-save"}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white shadow-sm active:bg-indigo-700"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {busyKey === "team-save"
                      ? "Đang lưu Tổ đội..."
                      : editTeamId
                      ? "Lưu thay đổi Tổ đội"
                      : "Tạo & Lưu Tổ đội"}
                  </button>
                </form>
              )}

              {/* DANH SÁCH TỔ ĐÃ CHIA */}
              <div className="space-y-2.5">
                <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                  Các Tổ đội hiện có ({teams.length})
                </div>
                {teams.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-indigo-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
                    Chưa có Tổ đội nào. Dùng form phía trên để tạo Tổ 1, Tổ 2... và chia nhân sự vào từng tổ.
                  </div>
                ) : (
                  teams.map((t) => {
                    const addCandidate = quickAddMemberByTeam[t.id] || "";
                    const eligibleToAdd = allActiveStaff.filter(
                      (s) => !t.memberMaNvs.includes(s.maNv)
                    );
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-indigo-200 bg-white p-3.5 shadow-sm space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-extrabold text-slate-900">
                              {t.tenTo}{" "}
                              <span className="text-[11px] font-bold text-indigo-600">
                                ({t.id})
                              </span>
                            </div>
                            <div className="text-xs text-slate-600">
                              Cụm máy:{" "}
                              <b className="text-blue-700">
                                {t.allowedClusters.join(", ") || "—"}
                              </b>{" "}
                              • KS Slicing:{" "}
                              <b className="text-purple-700">
                                {t.slicerTenNv || t.slicerMaNv || "Chưa gắn"}
                              </b>
                            </div>
                          </div>
                          {isBoss && (
                            <div className="flex shrink-0 gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditTeam(t)}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `team-del-${t.id}`}
                                onClick={() => void handleDeleteTeam(t)}
                                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700"
                              >
                                Xóa
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Danh sách thành viên dạng chip có nút gỡ × */}
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold text-slate-500">
                            Thành viên trong tổ ({t.memberMaNvs.length}):
                          </div>
                          {t.memberMaNvs.length === 0 ? (
                            <div className="text-[11px] italic text-slate-400">
                              Chưa có nhân viên nào trong tổ này
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {t.memberMaNvs.map((ma) => {
                                const info = staffByMa.get(ma);
                                const label = info ? `${info.tenNv} (${ma})` : ma;
                                return (
                                  <span
                                    key={ma}
                                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900"
                                  >
                                    <span>{label}</span>
                                    {info?.vaiTro && (
                                      <span className="text-[9px] font-semibold text-emerald-700">
                                        • {info.vaiTro}
                                      </span>
                                    )}
                                    {isBoss && (
                                      <button
                                        type="button"
                                        title={`Gỡ ${label} khỏi ${t.tenTo}`}
                                        disabled={
                                          busyKey === `team-remove_member-${t.id}-${ma}`
                                        }
                                        onClick={() =>
                                          void handleQuickTeamMember(t, ma, "remove_member")
                                        }
                                        className="ml-0.5 rounded-full px-1 text-red-600 hover:bg-red-100"
                                      >
                                        ×
                                      </button>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Thêm nhanh nhân viên vào tổ này */}
                        {isBoss && eligibleToAdd.length > 0 && (
                          <div className="flex gap-1.5 border-t border-slate-100 pt-2">
                            <select
                              value={addCandidate}
                              onChange={(e) =>
                                setQuickAddMemberByTeam((prev) => ({
                                  ...prev,
                                  [t.id]: e.target.value,
                                }))
                              }
                              className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50/40 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                            >
                              <option value="">+ Chọn nhân viên để thêm vào {t.tenTo}...</option>
                              {eligibleToAdd.map((s) => (
                                <option key={s.maNv} value={s.maNv}>
                                  {s.tenNv} ({s.maNv}) — {s.vaiTro}
                                  {s.toDoi ? ` [${s.toDoi}]` : " [Chưa có tổ]"}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={
                                !addCandidate ||
                                busyKey === `team-add_member-${t.id}-${addCandidate}`
                              }
                              onClick={() =>
                                void handleQuickTeamMember(t, addCandidate, "add_member")
                              }
                              className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                            >
                              Thêm vào tổ
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* NHÂN VIÊN CHƯA CHIA VÀO TỔ */}
              <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                    Nhân viên chưa chia vào tổ ({unassignedStaff.length})
                  </span>
                </div>
                {unassignedStaff.length === 0 ? (
                  <div className="rounded-xl bg-white px-3 py-3 text-center text-xs font-bold text-emerald-700">
                    Toàn bộ nhân viên đều đã được chia vào Tổ đội.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {unassignedStaff.map((s) => {
                      const pickedTeamId = unassignedDraftByMa[s.maNv] || teams[0]?.id || "";
                      const pickedTeam = teams.find((t) => t.id === pickedTeamId);
                      return (
                        <div
                          key={s.maNv}
                          className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-white p-2.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900">
                              {s.tenNv} <span className="text-blue-700">({s.maNv})</span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {s.vaiTro} {!s.activated ? "• Chưa đặt PIN Web" : ""}
                            </div>
                          </div>
                          {isBoss && teams.length > 0 && (
                            <div className="flex shrink-0 gap-1.5">
                              <select
                                value={pickedTeamId}
                                onChange={(e) =>
                                  setUnassignedDraftByMa((prev) => ({
                                    ...prev,
                                    [s.maNv]: e.target.value,
                                  }))
                                }
                                className="rounded-xl border border-indigo-200 bg-indigo-50/40 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                              >
                                {teams.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.tenTo}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={
                                  !pickedTeam ||
                                  busyKey ===
                                    `team-add_member-${pickedTeam?.id}-${s.maNv}`
                                }
                                onClick={() => {
                                  if (pickedTeam) {
                                    void handleQuickTeamMember(
                                      pickedTeam,
                                      s.maNv,
                                      "add_member"
                                    );
                                  }
                                }}
                                className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white"
                              >
                                Gán vào tổ
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {subTab === "accounts" && (
            <div className="space-y-4">
              {/* NÚT + FORM THÊM NHÂN VIÊN MỚI */}
              {isBoss && (
                <div className="space-y-2.5 rounded-2xl border border-blue-200 bg-blue-50/40 p-3.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold uppercase tracking-wide text-blue-950">
                      Quản lý &amp; Thêm Nhân viên
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddStaffForm((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm active:bg-blue-700"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      {showAddStaffForm ? "Đóng form" : "+ Thêm Nhân viên mới"}
                    </button>
                  </div>

                  {showAddStaffForm && (
                    <form
                      onSubmit={handleCreateStaff}
                      className="space-y-2.5 rounded-xl border border-blue-200 bg-white p-3"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          value={newStaffMaNv}
                          onChange={(e) => setNewStaffMaNv(e.target.value)}
                          placeholder="Mã NV (VD: 4359999)"
                          className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-900"
                        />
                        <input
                          type="text"
                          required
                          value={newStaffTenNv}
                          onChange={(e) => setNewStaffTenNv(e.target.value)}
                          placeholder="Họ và tên nhân viên"
                          className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-900"
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          value={newStaffVaiTro}
                          onChange={(e) => setNewStaffVaiTro(e.target.value)}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
                        >
                          {roles.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        <select
                          value={newStaffToDoi}
                          onChange={(e) => setNewStaffToDoi(e.target.value)}
                          className="rounded-xl border border-indigo-200 bg-indigo-50/40 px-2.5 py-2 text-xs font-semibold text-slate-900"
                        >
                          <option value="">-- Xếp vào Tổ đội (tuỳ chọn) --</option>
                          {teams.map((t) => (
                            <option key={t.id} value={t.tenTo}>
                              {t.tenTo} ({t.allowedClusters.join(", ")})
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={newStaffPin}
                          onChange={(e) => setNewStaffPin(e.target.value)}
                          placeholder="PIN (4-8 số, bỏ trống = NV tự đặt)"
                          className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busyKey === "staff-create"}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-xs font-bold text-white"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {busyKey === "staff-create"
                          ? "Đang lưu nhân viên..."
                          : "Lưu Nhân viên mới"}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* LỌC THEO TỔ ĐỘI + TÌM TÊN */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={staffQuery}
                    onChange={(e) => setStaffQuery(e.target.value)}
                    placeholder="Tìm tên, mã NV, vai trò hoặc tên tổ..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStaffTeamFilter("ALL")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      staffTeamFilter === "ALL"
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => setStaffTeamFilter("UNASSIGNED")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      staffTeamFilter === "UNASSIGNED"
                        ? "bg-amber-600 text-white"
                        : "border border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    Chưa xếp tổ ({unassignedStaff.length})
                  </button>
                  {teams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStaffTeamFilter(t.tenTo)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        staffTeamFilter === t.tenTo
                          ? "bg-indigo-600 text-white"
                          : "border border-indigo-200 bg-indigo-50 text-indigo-800"
                      }`}
                    >
                      {t.tenTo} ({t.memberMaNvs.length})
                    </button>
                  ))}
                </div>
              </div>

          <div className="space-y-2.5">
            <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
              Tài khoản Web ({accounts.length})
            </div>
            {accounts
              .filter((acc) => {
                if (staffTeamFilter === "UNASSIGNED" && (acc.toDoi || "").trim()) {
                  return false;
                }
                if (
                  staffTeamFilter !== "ALL" &&
                  staffTeamFilter !== "UNASSIGNED" &&
                  !(acc.toDoi || "")
                    .split(",")
                    .map((s) => s.trim().toLowerCase())
                    .includes(staffTeamFilter.toLowerCase())
                ) {
                  return false;
                }
                const q = staffQuery.trim().toLowerCase();
                if (!q) return true;
                return `${acc.tenNv} ${acc.maNv} ${acc.vaiTro} ${acc.toDoi || ""}`
                  .toLowerCase()
                  .includes(q);
              })
              .map((acc) => {
              const isPending = acc.trangThai === "Chờ duyệt";
              const isLocked = acc.trangThai === "Đã khóa";
              const draftRole = roleDrafts[acc.maNv] ?? acc.vaiTro;
              const draftTeam = teamDrafts[acc.maNv] ?? (acc.toDoi || "");
              return (
                <div
                  key={acc.maNv}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {acc.tenNv} <span className="text-blue-700">({acc.maNv})</span>
                      </div>
                      <div className="text-xs text-slate-600">
                        {acc.fullAccess && <span className="mr-2 font-bold text-emerald-700">Toàn quyền • Không phụ thuộc chức vụ</span>}
                        Vai trò: <span className="font-bold text-slate-900">{acc.vaiTro}</span>{" "}
                        • Tổ đội:{" "}
                        <span className="font-bold text-indigo-700">
                          {acc.toDoi || "Chưa xếp tổ"}
                        </span>{" "}
                        • Tạo: {acc.ngayTao || "—"}
                      </div>
                      {acc.nguoiDuyet && (
                        <div className="text-[11px] text-slate-500">
                          Duyệt bởi: {acc.nguoiDuyet}
                        </div>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isPending
                          ? "bg-amber-100 text-amber-800"
                          : isLocked
                          ? "bg-red-100 text-red-700"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {acc.trangThai}
                    </span>
                  </div>

                  {canManage && (
                    <div className="space-y-2 border-t border-slate-100 pt-2.5">
                      {roles.length > 0 && (
                        <div className="flex gap-2">
                          <select
                            value={draftRole}
                            onChange={(e) =>
                              setRoleDrafts((prev) => ({
                                ...prev,
                                [acc.maNv]: e.target.value,
                              }))
                            }
                            className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                          >
                            {roles.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                          {draftRole !== acc.vaiTro && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleAccountAction(acc.maNv, "set_role", {
                                  vaiTro: draftRole,
                                })
                              }
                              className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
                            >
                              Lưu vai trò
                            </button>
                          )}
                        </div>
                      )}

                      {isBoss &&
                        (teams.length > 0 ? (
                          <div className="flex gap-2">
                            <select
                              value={draftTeam}
                              onChange={(e) =>
                                setTeamDrafts((prev) => ({
                                  ...prev,
                                  [acc.maNv]: e.target.value,
                                }))
                              }
                              className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50/40 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                            >
                              <option value="">-- Chưa xếp Tổ đội --</option>
                              {teams.map((t) => (
                                <option key={t.id} value={t.tenTo}>
                                  {t.tenTo} ({t.allowedClusters.join(", ")})
                                </option>
                              ))}
                            </select>
                            {draftTeam !== (acc.toDoi || "") && (
                              <button
                                type="button"
                                disabled={busyKey === `acc-set_team-${acc.maNv}`}
                                onClick={() =>
                                  void handleAccountAction(acc.maNv, "set_team", {
                                    toDoi: draftTeam,
                                  })
                                }
                                className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white"
                              >
                                Lưu Tổ đội
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onChangeSubTab("teams")}
                            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-bold text-indigo-800"
                          >
                            <Users className="h-3.5 w-3.5" />
                            + Tạo Tổ đội để xếp nhân sự này
                          </button>
                        ))}

                      <div className="flex flex-wrap gap-2">
                        {isPending && (
                          <button
                            type="button"
                            disabled={busyKey === `acc-approve-${acc.maNv}`}
                            onClick={() => void handleAccountAction(acc.maNv, "approve")}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Duyệt vào xưởng
                          </button>
                        )}
                        {!isPending && !isLocked && (
                          <button
                            type="button"
                            disabled={busyKey === `acc-lock-${acc.maNv}`}
                            onClick={() => void handleAccountAction(acc.maNv, "lock")}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            Khóa TK
                          </button>
                        )}
                        {isLocked && (
                          <button
                            type="button"
                            disabled={busyKey === `acc-unlock-${acc.maNv}`}
                            onClick={() => void handleAccountAction(acc.maNv, "unlock")}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            Mở khóa
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={(acc.fullAccess && user.maNv !== acc.maNv) || busyKey === `acc-reset_pin-${acc.maNv}`}
                          onClick={() => {
                            const pin = window.prompt(
                              acc.fullAccess ? "Nhập PIN mới (4-8 số). Không thể xóa PIN toàn quyền." :
                              `Nhập PIN mới (4-8 số) cho ${acc.tenNv} (${acc.maNv}), hoặc để trống rồi OK để xóa PIN cho NV tự đặt lại:`
                            );
                            if (pin === null) return;
                            void handleAccountAction(acc.maNv, "reset_pin", {
                              newPin: pin.trim(),
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Reset PIN
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {unactivatedStaff.length > 0 && (
            <div className="space-y-2">
              <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Nhân viên đã có trên Sheet chưa đặt PIN ({unactivatedStaff.length})
              </div>
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
                {unactivatedStaff
                  .filter((s) => {
                    if (staffTeamFilter === "UNASSIGNED" && (s.toDoi || "").trim()) {
                      return false;
                    }
                    if (
                      staffTeamFilter !== "ALL" &&
                      staffTeamFilter !== "UNASSIGNED" &&
                      !(s.toDoi || "")
                        .split(",")
                        .map((x) => x.trim().toLowerCase())
                        .includes(staffTeamFilter.toLowerCase())
                    ) {
                      return false;
                    }
                    const q = staffQuery.trim().toLowerCase();
                    if (!q) return true;
                    return `${s.tenNv} ${s.maNv} ${s.vaiTro} ${s.toDoi || ""}`
                      .toLowerCase()
                      .includes(q);
                  })
                  .map((s) => {
                    const draftTeam = teamDrafts[s.maNv] ?? (s.toDoi || "");
                    return (
                      <div key={s.maNv} className="space-y-2 px-3.5 py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-slate-900">{s.tenNv}</span>{" "}
                            <span className="font-semibold text-blue-700">({s.maNv})</span>
                            <div className="text-[11px] text-slate-500">
                              {s.vaiTro} • Tổ đội:{" "}
                              <b className="text-indigo-700">
                                {s.toDoi || "Chưa xếp tổ"}
                              </b>
                            </div>
                          </div>
                        </div>
                        {isBoss && teams.length > 0 && (
                          <div className="flex gap-2">
                            <select
                              value={draftTeam}
                              onChange={(e) =>
                                setTeamDrafts((prev) => ({
                                  ...prev,
                                  [s.maNv]: e.target.value,
                                }))
                              }
                              className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50/40 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                            >
                              <option value="">-- Chưa xếp Tổ đội --</option>
                              {teams.map((t) => (
                                <option key={t.id} value={t.tenTo}>
                                  {t.tenTo} ({t.allowedClusters.join(", ")})
                                </option>
                              ))}
                            </select>
                            {draftTeam !== (s.toDoi || "") && (
                              <button
                                type="button"
                                disabled={busyKey === `acc-set_team-${s.maNv}`}
                                onClick={() =>
                                  void handleAccountAction(s.maNv, "set_team", {
                                    toDoi: draftTeam,
                                  })
                                }
                                className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white"
                              >
                                Lưu Tổ đội
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 5: AUDIT */}
      {subTab === "audit" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-600">
              120 biến động gần nhất trên Sổ cái
            </span>
            <button
              type="button"
              onClick={() => void loadAudit()}
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${auditLoading ? "animate-spin" : ""}`} />
              Tải lại
            </button>
          </div>

          {auditError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {auditError}
            </div>
          )}

          {auditItems.map((log, idx) => (
            <div
              key={`${log.id}-${idx}`}
              className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm space-y-1 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-blue-700">{log.nghiepVu}</span>
                <span className="text-[11px] text-slate-500">{log.thoiGian}</span>
              </div>
              <div className="font-semibold text-slate-900">
                {log.doiTuong} {log.duAn ? `• ${log.duAn}` : ""}
              </div>
              {log.chiTiet && <div className="text-slate-600">{log.chiTiet}</div>}
              <div className="flex flex-wrap gap-x-3 text-[11px] text-slate-500">
                <span>Khu vực: {log.khuVuc || "—"}</span>
                <span>Trạng thái: {log.trangThaiMoi || "—"}</span>
                <span>NV: {log.nguoiThucHien || "—"}</span>
                {log.khoiLuong && <span>KL: {log.khoiLuong}</span>}
              </div>
              {log.ghiChu && (
                <div className="text-[11px] text-slate-500">Ghi chú: {log.ghiChu}</div>
              )}
            </div>
          ))}

          {auditLoading && (
            <div className="flex justify-center py-8 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Đang tải sổ cái...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
