"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Package,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Unlock,
  Users,
  Wrench,
} from "lucide-react";
import type { AuthUser } from "./AuthGate";
import type { MachineErrorRow } from "@/lib/factory";

export type AdminSubTab = "errors" | "inventory" | "accounts" | "audit";

interface AdminTabProps {
  user: AuthUser;
  subTab: AdminSubTab;
  onChangeSubTab: (sub: AdminSubTab) => void;
  onLoggedOut: () => void;
  onAfterMutate: () => Promise<void>;
}

interface MaterialItem {
  maVt: string;
  tenVt: string;
  loai: string;
  donVi: string;
  dinhMuc: number;
  tonSoSach: number;
  sapHet: boolean;
}

interface InventoryTx {
  id: string;
  ngay: string;
  gio: string;
  loaiPhieu: string;
  maVt: string;
  soLuong: number;
  doiTuong: string;
  nguoiLap: string;
  ghiChu: string;
}

interface WebAccountItem {
  rowNum: number;
  maNv: string;
  tenNv: string;
  vaiTro: string;
  trangThai: string;
  ngayTao: string;
  nguoiDuyet: string;
  ghiChu: string;
}

interface UnactivatedStaffItem {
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

export function AdminTab({
  user,
  subTab,
  onChangeSubTab,
  onLoggedOut,
  onAfterMutate,
}: AdminTabProps) {
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState("");
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Maintenance state
  const [errorsList, setErrorsList] = useState<MachineErrorRow[]>([]);
  const [canFix, setCanFix] = useState(false);
  const [fixNotes, setFixNotes] = useState<Record<string, string>>({});

  // Inventory state
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTx[]>([]);
  const [projectNames, setProjectNames] = useState<string[]>([]);
  const [machineNames, setMachineNames] = useState<string[]>([]);
  const [loaiPhieu, setLoaiPhieu] = useState("Xuất dùng");
  const [maVt, setMaVt] = useState("");
  const [soLuong, setSoLuong] = useState("");
  const [doiTuong, setDoiTuong] = useState("");
  const [ghiChu, setGhiChu] = useState("");

  // Accounts state
  const [accounts, setAccounts] = useState<WebAccountItem[]>([]);
  const [unactivatedStaff, setUnactivatedStaff] = useState<UnactivatedStaffItem[]>([]);
  const [canManageAccounts, setCanManageAccounts] = useState(false);
  const [roleOptions, setRoleOptions] = useState<string[]>([]);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});

  // Audit state
  const [auditItems, setAuditItems] = useState<AuditLogItem[]>([]);

  const loadSubTab = useCallback(async (tab: AdminSubTab) => {
    setLoading(true);
    setBanner(null);
    try {
      if (tab === "errors") {
        const res = await fetch("/api/maintenance", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không tải được danh sách máy lỗi");
        setErrorsList(data.items || []);
        setCanFix(Boolean(data.canFix));
      } else if (tab === "inventory") {
        const res = await fetch("/api/inventory", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không tải được kho vật tư");
        const mats: MaterialItem[] = data.materials || [];
        setMaterials(mats);
        setTransactions(data.transactions || []);
        setProjectNames(data.projectNames || []);
        setMachineNames(data.machineNames || []);
        if (mats.length > 0 && !maVt) {
          setMaVt(mats[0].maVt);
        }
      } else if (tab === "accounts") {
        const res = await fetch("/api/accounts", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không tải được danh sách tài khoản");
        setAccounts(data.accounts || []);
        setUnactivatedStaff(data.unactivatedStaff || []);
        setCanManageAccounts(Boolean(data.canManage));
        setRoleOptions(data.roles || []);
      } else if (tab === "audit") {
        const res = await fetch("/api/audit", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không tải được Sổ cái");
        setAuditItems(data.items || []);
      }
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi tải dữ liệu",
      });
    } finally {
      setLoading(false);
    }
  }, [maVt]);

  useEffect(() => {
    void loadSubTab(subTab);
  }, [subTab, loadSubTab]);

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
    action: "claim" | "resolve"
  ) {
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
      setBanner({ type: "ok", text: data.message || "Đã cập nhật phiếu lỗi" });
      await loadSubTab("errors");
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
          ghiChu,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không tạo được phiếu kho");
      setBanner({ type: "ok", text: data.message || "Đã ghi phiếu biến động kho" });
      setSoLuong("");
      setDoiTuong("");
      setGhiChu("");
      await loadSubTab("inventory");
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
      setBanner({ type: "ok", text: data.message || "Đã cập nhật tài khoản" });
      await loadSubTab("accounts");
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

  const pendingAccountsCount = accounts.filter(
    (a) => a.trangThai === "Chờ duyệt"
  ).length;
  const openErrorsCount = errorsList.filter(
    (e) => e.trangThaiXuLy !== "Đã sửa xong"
  ).length;

  return (
    <div className="space-y-4">
      {/* User Identity Card */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
        <div className="min-w-0">
          <div className="text-xs text-slate-400">Đang đăng nhập cá nhân</div>
          <div className="truncate text-sm font-semibold text-white">
            {user.tenNv} <span className="text-sky-300">({user.maNv})</span>
          </div>
          <div className="text-xs text-emerald-300">{user.vaiTro}</div>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={busyKey === "logout"}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          Đăng xuất
        </button>
      </div>

      {/* Subtabs */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/70 p-1.5">
        {[
          {
            key: "errors" as AdminSubTab,
            label: "Máy lỗi",
            icon: Wrench,
            badge: openErrorsCount,
          },
          { key: "inventory" as AdminSubTab, label: "Kho nhựa", icon: Package, badge: 0 },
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
              className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-medium transition ${
                active
                  ? "bg-sky-500/20 text-sky-200 border border-sky-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span className="absolute right-1.5 top-1 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            banner.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="flex items-center justify-between px-1">
        <span className="text-xs text-slate-400">
          {loading ? "Đang đồng bộ Google Sheets..." : "Dữ liệu trực tiếp từ Sheet"}
        </span>
        <button
          type="button"
          onClick={() => void loadSubTab(subTab)}
          className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Tải lại
        </button>
      </div>

      {/* ERRORS SUBTAB */}
      {subTab === "errors" && (
        <div className="space-y-2.5">
          {errorsList.map((err) => {
            const done = err.trangThaiXuLy === "Đã sửa xong";
            const fixing = err.trangThaiXuLy === "Đang sửa";
            return (
              <div
                key={err.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-amber-300">
                      {err.tenMay} • {err.cum}
                    </div>
                    <div className="text-sm font-medium text-white">
                      {err.moTaLoi || "(Chưa ghi mô tả lỗi)"}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Báo lúc {err.ngay} {err.gio} • {err.nhanVien}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      done
                        ? "bg-emerald-500/20 text-emerald-300"
                        : fixing
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {err.trangThaiXuLy || "Chờ xử lý"}
                  </span>
                </div>

                {err.duAn && (
                  <div className="text-xs text-slate-300">
                    Dự án/File: {err.duAn} — {err.tenFile}
                  </div>
                )}

                {err.bienPhapSua && (
                  <div className="rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-xs text-emerald-200">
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
                      placeholder="Ghi chú biện pháp sửa chữa (VD: Thay đầu phun, căn bàn...)"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                    <div className="flex gap-2">
                      {!fixing && (
                        <button
                          type="button"
                          disabled={busyKey === `claim-${err.id}`}
                          onClick={() => void handleMaintenanceAction(err.id, "claim")}
                          className="flex-1 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2 text-xs font-medium text-amber-200"
                        >
                          Nhận sửa máy
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyKey === `resolve-${err.id}`}
                        onClick={() => void handleMaintenanceAction(err.id, "resolve")}
                        className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Đã sửa xong
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {!loading && errorsList.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-400">
              Không có phiếu máy lỗi nào.
            </div>
          )}
        </div>
      )}

      {/* INVENTORY SUBTAB */}
      {subTab === "inventory" && (
        <div className="space-y-4">
          <form
            onSubmit={handleInventorySubmit}
            className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <PlusCircle className="h-4 w-4 text-sky-400" />
              Lập phiếu Nhập / Xuất vật tư
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={loaiPhieu}
                onChange={(e) => setLoaiPhieu(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                <option value="Xuất dùng">Xuất dùng</option>
                <option value="Nhập kho">Nhập kho</option>
                <option value="Thu hồi / Hoàn trả">Thu hồi / Hoàn trả</option>
                <option value="Hao hụt / Hủy">Hao hụt / Hủy</option>
              </select>

              <input
                type="number"
                step="any"
                min="0"
                value={soLuong}
                onChange={(e) => setSoLuong(e.target.value)}
                placeholder="Số lượng"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>

            <select
              value={maVt}
              onChange={(e) => setMaVt(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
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
              placeholder="Đối tượng (VD: Tên dự án, tên máy hoặc NCC)"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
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
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />

            <button
              type="submit"
              disabled={busyKey === "inv-submit"}
              className="w-full rounded-xl bg-sky-600 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {busyKey === "inv-submit" ? "Đang ghi vào Sheet..." : "Lưu phiếu biến động kho"}
            </button>
          </form>

          <div className="space-y-2">
            <div className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Tồn kho hiện tại ({materials.length} mã)
            </div>
            {materials.map((m) => (
              <div
                key={m.maVt}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                  m.sapHet
                    ? "border-rose-500/40 bg-rose-500/10"
                    : "border-slate-800 bg-slate-900/70"
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-white">
                    {m.tenVt} <span className="text-slate-400">({m.maVt})</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {m.loai} • Định mức tối thiểu: {m.dinhMuc} {m.donVi}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`text-sm font-bold ${
                      m.sapHet ? "text-rose-300" : "text-emerald-300"
                    }`}
                  >
                    {m.tonSoSach} {m.donVi}
                  </div>
                  {m.sapHet && <div className="text-[10px] text-rose-300">Sắp hết</div>}
                </div>
              </div>
            ))}
          </div>

          {transactions.length > 0 && (
            <div className="space-y-2">
              <div className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Biến động gần đây
              </div>
              {transactions.slice(0, 12).map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs text-slate-300"
                >
                  <div className="flex justify-between font-medium text-white">
                    <span>
                      {tx.loaiPhieu}: {tx.maVt} ({tx.soLuong})
                    </span>
                    <span className="text-slate-400">
                      {tx.ngay} {tx.gio}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {tx.doiTuong || "—"} • {tx.nguoiLap} {tx.ghiChu ? `• ${tx.ghiChu}` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ACCOUNTS SUBTAB */}
      {subTab === "accounts" && (
        <div className="space-y-4">
          {!canManageAccounts && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Chỉ Trưởng bộ phận / Trưởng ca mới có quyền duyệt, khóa hoặc reset PIN tài khoản khác.
            </div>
          )}

          <div className="space-y-2.5">
            <div className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Tài khoản Web ({accounts.length})
            </div>
            {accounts.map((acc) => {
              const isPending = acc.trangThai === "Chờ duyệt";
              const isLocked = acc.trangThai === "Đã khóa";
              const draftRole = roleDrafts[acc.maNv] ?? acc.vaiTro;
              return (
                <div
                  key={acc.maNv}
                  className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {acc.tenNv} <span className="text-sky-300">({acc.maNv})</span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Vai trò: <span className="text-slate-200">{acc.vaiTro}</span> • Tạo:{" "}
                        {acc.ngayTao || "—"}
                      </div>
                      {acc.nguoiDuyet && (
                        <div className="text-[11px] text-slate-500">
                          Duyệt bởi: {acc.nguoiDuyet}
                        </div>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        isPending
                          ? "bg-amber-500/20 text-amber-300"
                          : isLocked
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      {acc.trangThai}
                    </span>
                  </div>

                  {canManageAccounts && (
                    <div className="space-y-2 border-t border-slate-800 pt-2.5">
                      {roleOptions.length > 0 && (
                        <div className="flex gap-2">
                          <select
                            value={draftRole}
                            onChange={(e) =>
                              setRoleDrafts((prev) => ({
                                ...prev,
                                [acc.maNv]: e.target.value,
                              }))
                            }
                            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                          >
                            {roleOptions.map((r) => (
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
                              className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-medium text-white"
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
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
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
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200"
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
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200"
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
                              `Nhập PIN mới (4-8 số) cho ${acc.tenNv} (${acc.maNv}), để trống để xóa PIN cho NV tự đặt lại:`
                            );
                            if (pin === null) return;
                            void handleAccountAction(acc.maNv, "reset_pin", {
                              newPin: pin.trim(),
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200"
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
              <div className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Nhân viên đã có trên Sheet chưa đặt PIN ({unactivatedStaff.length})
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 divide-y divide-slate-800">
                {unactivatedStaff.map((s) => (
                  <div
                    key={s.maNv}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-medium text-white">{s.tenNv}</span>{" "}
                      <span className="text-sky-300">({s.maNv})</span>
                    </div>
                    <span className="text-slate-400">{s.vaiTro}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* AUDIT SUBTAB */}
      {subTab === "audit" && (
        <div className="space-y-2">
          {auditItems.map((log, idx) => (
            <div
              key={`${log.id}-${idx}`}
              className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-1 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sky-300">{log.nghiepVu}</span>
                <span className="text-[11px] text-slate-400">{log.thoiGian}</span>
              </div>
              <div className="text-white">
                {log.doiTuong} {log.duAn ? `• ${log.duAn}` : ""}
              </div>
              {log.chiTiet && <div className="text-slate-300">{log.chiTiet}</div>}
              <div className="flex flex-wrap gap-x-3 text-[11px] text-slate-400">
                <span>Khu vực: {log.khuVuc || "—"}</span>
                <span>Trạng thái: {log.trangThaiMoi || "—"}</span>
                <span>NV: {log.nguoiThucHien || "—"}</span>
                {log.khoiLuong && <span>KL: {log.khoiLuong}g</span>}
              </div>
              {log.ghiChu && (
                <div className="text-[11px] text-slate-400">Ghi chú: {log.ghiChu}</div>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex justify-center py-8 text-xs text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Đang tải sổ cái...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
