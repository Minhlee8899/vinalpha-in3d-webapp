"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Package,
  PlusCircle,
  RefreshCw,
  Save,
  ShieldAlert,
  Unlock,
  Users,
  Wrench,
} from "lucide-react";
import type { AuthUser } from "./AuthGate";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import type { AllocationRow, MachineErrorRow, ProjectRow } from "@/lib/factory";
import { DeckThumb, PhotoCaptureInput, PhotoStrip, type PhotoItem } from "./ImageWidgets";
import { TelegramSettingsPanel } from "./TelegramSettingsPanel";

export type AdminSubTab =
  | "errors"
  | "inventory"
  | "stock"
  | "inventory_tx"
  | "allocations"
  | "unallocated"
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
  rowNum: number;
  maNv: string;
  tenNv: string;
  vaiTro: string;
  trangThai: string;
  ngayTao: string;
  nguoiDuyet: string;
  ghiChu: string;
}

export interface UnactivatedStaffItem {
  maNv: string;
  tenNv: string;
  vaiTro: string;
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
  roles: string[];
  allocations: AllocationRow[];
  projectFiles?: ProjectRow[];
  onLoggedOut: () => void;
  onAfterMutate: () => Promise<void>;
}

const RESOLVED_STATES = new Set(["Đã khắc phục", "Hoàn thành", "Đã sửa xong"]);

const INVENTORY_TYPES = [
  "Xuất nhựa cho Dự án",
  "Nhập kho nhựa tổng",
  "Lấy nhựa lắp máy",
  "Chia nhựa cho Cụm",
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
  roles,
  allocations,
  projectFiles = [],
  onLoggedOut,
  onAfterMutate,
}: AdminTabProps) {
  const [busyKey, setBusyKey] = useState("");
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Maintenance state
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [fixNotes, setFixNotes] = useState<Record<string, string>>({});

  // Inventory form state
  const [loaiPhieu, setLoaiPhieu] = useState("Xuất nhựa cho Dự án");
  const [maVt, setMaVt] = useState(materials[0]?.maVt || "");
  const [soLuong, setSoLuong] = useState("");
  const [doiTuong, setDoiTuong] = useState("");
  const [anhChungTu, setAnhChungTu] = useState("");
  const [ghiChu, setGhiChu] = useState("");

  useEffect(() => {
    if (!maVt && materials[0]?.maVt) {
      setMaVt(materials[0].maVt);
    }
  }, [materials, maVt]);

  // Allocations state
  const [allocDrafts, setAllocDrafts] = useState<Record<string, ClusterTab[]>>({});
  const [newAllocDuAn, setNewAllocDuAn] = useState(projectNames[0] || "");
  const [newAllocCum, setNewAllocCum] = useState("");
  const [newAllocClusters, setNewAllocClusters] = useState<ClusterTab[]>([...CLUSTER_TABS]);

  // Accounts draft roles
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});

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

  async function handleMaintenanceAction(errorId: string, action: "claim" | "resolve") {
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
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Thao tác bảo trì thất bại");
      setBanner({
        type: "ok",
        text:
          action === "claim"
            ? "Đã nhận sửa máy → Đang sửa"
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
    if (!maVt || !qty || qty <= 0) {
      setBanner({ type: "err", text: "Vui lòng chọn vật tư và nhập số lượng > 0" });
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
          maVt,
          soLuong: qty,
          doiTuong,
          anhChungTu,
          ghiChu,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tạo được phiếu kho");
      setBanner({ type: "ok", text: `Đã lưu phiếu ${data.id || ""} vào Google Sheet` });
      setSoLuong("");
      setDoiTuong("");
      setAnhChungTu("");
      setGhiChu("");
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
    key: string
  ) {
    if (clusters.length === 0) {
      setBanner({ type: "err", text: "Chọn ít nhất 1 cụm máy được phép in" });
      return;
    }
    setBusyKey(key);
    setBanner(null);
    try {
      const res = await fetch("/api/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duAn, cumChiTiet, clusters }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không lưu được phân bổ");
      setBanner({ type: "ok", text: data.message || "Đã cập nhật Phân bổ Cụm máy" });
      await onAfterMutate();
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
    action: "approve" | "lock" | "unlock" | "reset_pin" | "set_role",
    extra?: { newPin?: string; vaiTro?: string }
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

  const openErrors = errorItems.filter((e) => !RESOLVED_STATES.has(e.trangThaiXuLy));
  const displayedErrors = showAllErrors ? errorItems : openErrors;
  const pendingAccountsCount = accounts.filter((a) => a.trangThai === "Chờ duyệt").length;

  const allocKeySet = new Set(
    allocations.map((a) => `${a.duAn} | ${a.cumChiTiet}`)
  );
  const unallocatedList: Array<{ duAn: string; cumChiTiet: string; filesCount: number }> = [];
  const seenUnalloc = new Set<string>();
  for (const pf of projectFiles) {
    if (!pf.duAn || !pf.cumChiTiet) continue;
    const k = `${pf.duAn} | ${pf.cumChiTiet}`;
    if (allocKeySet.has(k) || seenUnalloc.has(k)) continue;
    seenUnalloc.add(k);
    unallocatedList.push({
      duAn: pf.duAn,
      cumChiTiet: pf.cumChiTiet,
      filesCount: projectFiles.filter(
        (x) => x.duAn === pf.duAn && x.cumChiTiet === pf.cumChiTiet
      ).length,
    });
  }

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
              <div className="text-xs font-bold text-emerald-700">{user.vaiTro}</div>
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
              { key: "errors" as AdminSubTab, label: "Máy lỗi", icon: Wrench, badge: openErrors.length },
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

      {/* SUBTAB 1: ERRORS */}
      {subTab === "errors" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-700">
              {showAllErrors
                ? `Tất cả phiếu (${errorItems.length})`
                : `Chờ sửa / Đang sửa (${openErrors.length})`}
            </span>
            <button
              type="button"
              onClick={() => setShowAllErrors((v) => !v)}
              className="text-xs font-bold text-blue-700"
            >
              {showAllErrors ? "Chỉ xem máy đang lỗi" : "Xem cả lịch sử đã sửa"}
            </button>
          </div>

          {displayedErrors.map((err) => {
            const done = RESOLVED_STATES.has(err.trangThaiXuLy);
            const fixing = err.trangThaiXuLy === "Đang sửa";
            const errPhotos: PhotoItem[] = [
              { url: err.anhLoi, label: "Ảnh lỗi", stage: "error" },
              { url: err.anhMau, label: "Ảnh mẫu", stage: "error" },
              { url: err.anhBienBan, label: "Biên bản", stage: "error" },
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
                            : fixing
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {err.trangThaiXuLy || "Chờ sửa"}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {err.moTaLoi || "(Chưa ghi mô tả lỗi)"}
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
                    <input
                      type="text"
                      value={fixNotes[err.id] ?? ""}
                      onChange={(e) =>
                        setFixNotes((prev) => ({ ...prev, [err.id]: e.target.value }))
                      }
                      placeholder="Biện pháp sửa chữa (VD: Thay đầu phun, căn bàn...)"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                    />
                    <div className="flex gap-2">
                      {!fixing && (
                        <button
                          type="button"
                          disabled={busyKey === `claim-${err.id}`}
                          onClick={() => void handleMaintenanceAction(err.id, "claim")}
                          className="flex-1 rounded-xl border border-amber-300 bg-amber-50 py-2 text-xs font-bold text-amber-800"
                        >
                          Nhận sửa máy
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyKey === `resolve-${err.id}`}
                        onClick={() => void handleMaintenanceAction(err.id, "resolve")}
                        className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white active:bg-emerald-700"
                      >
                        Đã khắc phục (Rảnh)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {displayedErrors.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-8 text-center text-xs text-slate-500">
              Không có phiếu máy lỗi nào cần xử lý.
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: INVENTORY / STOCK / INVENTORY_TX */}
      {(subTab === "inventory" || subTab === "stock" || subTab === "inventory_tx") && (
        <div className="space-y-4">
          {(subTab === "inventory" || subTab === "inventory_tx") && (
          <form
            onSubmit={handleInventorySubmit}
            className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <PlusCircle className="h-4 w-4 text-blue-600" />
              Lập phiếu Nhập / Xuất vật tư
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={loaiPhieu}
                onChange={(e) => setLoaiPhieu(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
              >
                {INVENTORY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <input
                type="number"
                step="any"
                min="0"
                value={soLuong}
                onChange={(e) => setSoLuong(e.target.value)}
                placeholder="Số lượng (Kg / Cái)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
              />
            </div>

            <select
              value={maVt}
              onChange={(e) => setMaVt(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
            >
              {materials.map((m) => (
                <option key={m.maVt} value={m.maVt}>
                  {m.maVt} — {m.tenVt} (Tồn: {m.tonSoSach} {m.donVi})
                </option>
              ))}
            </select>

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

            <input
              type="text"
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              placeholder="Ghi chú phiếu kho (tuỳ chọn)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />

            <PhotoCaptureInput
              label="Ảnh chứng từ kho"
              source={`Kho - ${loaiPhieu}`}
              value={anhChungTu}
              onChange={setAnhChungTu}
            />

            <button
              type="submit"
              disabled={busyKey === "inv-submit"}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {busyKey === "inv-submit" ? "Đang ghi vào Sheet..." : "Lưu phiếu biến động kho"}
            </button>
          </form>
          )}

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
                      {tx.loaiPhieu}: {tx.maVt} ({tx.soLuong})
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
                  type="text"
                  value={newAllocCum}
                  onChange={(e) => setNewAllocCum(e.target.value)}
                  placeholder="Cụm chi tiết..."
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-semibold text-slate-900"
                />
              </div>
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
                    "alloc-new"
                  )
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-xs font-bold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                Lưu gán mới
              </button>
            </div>
          )}

          <div className="space-y-2">
            {allocations.map((a) => {
              const key = `${a.duAn} | ${a.cumChiTiet}`;
              const currentClusters = allocDrafts[key] || a.allowedClusters;
              const dirty = Boolean(allocDrafts[key]);
              return (
                <div
                  key={`${a.rowNum}-${key}`}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"
                >
                  <div>
                    <div className="text-xs font-extrabold text-blue-700">{a.duAn}</div>
                    <div className="text-sm font-bold text-slate-900">{a.cumChiTiet}</div>
                    <div className="text-[11px] text-slate-500">
                      Cập nhật: {a.capNhatLuc || "—"} • {a.nguoiGan || "—"}
                    </div>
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
                  {canManage && dirty && (
                    <button
                      type="button"
                      disabled={busyKey === `alloc-${key}`}
                      onClick={() =>
                        void handleSaveAllocation(
                          a.duAn,
                          a.cumChiTiet,
                          currentClusters,
                          `alloc-${key}`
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
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 3B: UNALLOCATED (Cụm chờ gán máy) */}
      {subTab === "unallocated" && (
        <div className="space-y-2.5">
          {unallocatedList.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-xs font-bold text-emerald-800">
              Tất cả cụm tượng hiện tại đều đã được gán máy trong Phân bổ Cụm máy.
            </div>
          ) : (
            unallocatedList.map((u) => {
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
                      <div className="text-sm font-bold text-slate-900">
                        {u.cumChiTiet}
                      </div>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      {u.filesCount} file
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
            <div className="text-sm font-bold text-blue-700">{user.vaiTro}</div>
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
        </div>
      )}

      {/* SUBTAB 4: ACCOUNTS */}
      {subTab === "accounts" && (
        <div className="space-y-4">
          {!canManage && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Chỉ Trưởng bộ phận / Trưởng ca mới có quyền duyệt, khóa hoặc reset PIN tài khoản khác.
            </div>
          )}

          <div className="space-y-2.5">
            <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
              Tài khoản Web ({accounts.length})
            </div>
            {accounts.map((acc) => {
              const isPending = acc.trangThai === "Chờ duyệt";
              const isLocked = acc.trangThai === "Đã khóa";
              const draftRole = roleDrafts[acc.maNv] ?? acc.vaiTro;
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
                        Vai trò: <span className="font-bold text-slate-900">{acc.vaiTro}</span>{" "}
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
                          disabled={busyKey === `acc-reset_pin-${acc.maNv}`}
                          onClick={() => {
                            const pin = window.prompt(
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
                {unactivatedStaff.map((s) => (
                  <div
                    key={s.maNv}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{s.tenNv}</span>{" "}
                      <span className="font-semibold text-blue-700">({s.maNv})</span>
                    </div>
                    <span className="text-slate-500">{s.vaiTro}</span>
                  </div>
                ))}
              </div>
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
