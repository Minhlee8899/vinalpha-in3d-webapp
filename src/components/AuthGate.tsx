"use client";

import { POST_PROCESS_HEAD_ROLE, POST_PROCESS_MEMBER_ROLE } from "@/lib/team-rules";
import { useState } from "react";
import { KeyRound, UserPlus, LogIn, ArrowLeft } from "lucide-react";

export interface AuthUser {
  chucVu?: string;
  maNv: string;
  tenNv: string;
  vaiTro: string;
}

const ROLES = [
  "Nhân viên vận hành",
  "Trưởng ca",
  "Trưởng nhóm Hậu kỳ",
  POST_PROCESS_HEAD_ROLE,
  POST_PROCESS_MEMBER_ROLE,
  "Kỹ sư slicing",
  "Chuyên viên bảo trì và bảo dưỡng",
  "Trưởng Bộ phận In 3D",
  "Quản lý",
];

export function AuthGate({
  onAuthenticated,
}: {
  onAuthenticated: (user: AuthUser) => void;
}) {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [maNv, setMaNv] = useState("");
  const [checkState, setCheckState] = useState<{
    state: "IDLE" | "ACTIVE" | "FIRST_SETUP" | "PENDING" | "LOCKED" | "NOT_FOUND";
    tenNv?: string;
    vaiTro?: string;
  }>({ state: "IDLE" });
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  // Register fields
  const [regMaNv, setRegMaNv] = useState("");
  const [regTenNv, setRegTenNv] = useState("");
  const [regVaiTro, setRegVaiTro] = useState("Nhân viên vận hành");
  const [regPin, setRegPin] = useState("");
  const [regGhiChu, setRegGhiChu] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleCheckCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const clean = maNv.trim();
    if (!clean) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maNv: clean }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Không kiểm tra được Mã NV");
      } else {
        setCheckState(json);
        setPin("");
        setConfirmPin("");
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maNv: maNv.trim(), pin: pin.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.user) {
        setError(json.error || "Sai mã PIN");
      } else {
        onAuthenticated(json.user);
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setBusy(false);
    }
  };

  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4,8}$/.test(pin.trim())) {
      setError("Mã PIN phải gồm 4 đến 8 chữ số");
      return;
    }
    if (pin.trim() !== confirmPin.trim()) {
      setError("PIN nhập lại chưa khớp");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/setup-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maNv: maNv.trim(), pin: pin.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.user) {
        setError(json.error || "Không tạo được PIN");
      } else {
        onAuthenticated(json.user);
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maNv: regMaNv.trim(),
          tenNv: regTenNv.trim(),
          vaiTro: regVaiTro,
          pin: regPin.trim(),
          ghiChu: regGhiChu.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Đăng ký thất bại");
      } else {
        setSuccessMsg(json.message);
        setRegMaNv("");
        setRegTenNv("");
        setRegPin("");
        setRegGhiChu("");
      }
    } catch {
      setError("Lỗi kết nối");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-900 px-4 py-8">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="mb-5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon-192.png"
            alt="VinAlpha"
            className="mx-auto mb-2.5 h-16 w-16 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm"
          />
          <h1 className="text-xl font-extrabold text-slate-900">VinAlpha In 3D</h1>
          <p className="text-xs text-slate-500">
            Hệ thống điều hành 154 máy • Đồng bộ Google Sheets
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTab("login");
              setError(null);
              setSuccessMsg(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-bold transition ${
              tab === "login"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500"
            }`}
          >
            <LogIn className="h-4 w-4" />
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("register");
              setError(null);
              setSuccessMsg(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-bold transition ${
              tab === "register"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500"
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Tự đăng ký
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
            {successMsg}
          </div>
        )}

        {tab === "login" ? (
          checkState.state === "IDLE" ? (
            <form onSubmit={handleCheckCode} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Mã nhân viên
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={maNv}
                  onChange={(e) => setMaNv(e.target.value)}
                  placeholder="VD: 4249943, 4319399..."
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-sm active:bg-blue-700 disabled:opacity-60"
              >
                {busy ? "Đang kiểm tra..." : "Tiếp tục"}
              </button>
              <p className="text-center text-xs text-slate-500">
                17 nhân sự cũ chỉ cần nhập Mã NV để tự đặt PIN lần đầu.
              </p>
            </form>
          ) : checkState.state === "ACTIVE" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Xin chào</div>
                <div className="text-base font-extrabold text-slate-900">
                  {checkState.tenNv} ({maNv})
                </div>
                <div className="text-xs font-semibold text-blue-600">
                  {checkState.vaiTro}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Nhập mã PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  autoFocus
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-center text-lg font-bold tracking-widest focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCheckState({ state: "IDLE" });
                    setError(null);
                  }}
                  className="flex items-center justify-center rounded-xl border border-slate-300 px-3.5 py-3 text-slate-700"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white disabled:opacity-60"
                >
                  {busy ? "Đang vào..." : "Đăng nhập"}
                </button>
              </div>
            </form>
          ) : checkState.state === "FIRST_SETUP" ? (
            <form onSubmit={handleSetupPin} className="space-y-4">
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                <div className="text-xs font-bold text-blue-700">
                  KÍCH HOẠT TÀI KHOẢN LẦN ĐẦU
                </div>
                <div className="mt-0.5 text-base font-extrabold text-slate-900">
                  {checkState.tenNv} ({maNv})
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  {checkState.vaiTro}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Đặt mã PIN mới (4-8 chữ số)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="VD: 1234"
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center text-lg font-bold tracking-widest"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Nhập lại PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="••••"
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center text-lg font-bold tracking-widest"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCheckState({ state: "IDLE" })}
                  className="flex items-center justify-center rounded-xl border border-slate-300 px-3.5 py-3 text-slate-700"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white"
                >
                  <KeyRound className="h-4 w-4" />
                  {busy ? "Đang lưu..." : "Tạo PIN & Vào xưởng"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {checkState.state === "PENDING"
                  ? `Tài khoản ${checkState.tenNv} (${maNv}) đang chờ TBP / Trưởng ca bấm Duyệt.`
                  : checkState.state === "LOCKED"
                  ? `Tài khoản ${checkState.tenNv} (${maNv}) hiện đang bị khóa.`
                  : `Chưa tìm thấy Mã NV "${maNv}". Hãy chuyển sang tab "Tự đăng ký" để lập tài khoản mới.`}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (checkState.state === "NOT_FOUND") {
                    setRegMaNv(maNv);
                    setTab("register");
                  }
                  setCheckState({ state: "IDLE" });
                }}
                className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white"
              >
                {checkState.state === "NOT_FOUND"
                  ? "Chuyển sang Tự đăng ký ngay"
                  : "Quay lại"}
              </button>
            </div>
          )
        ) : (
          <form onSubmit={handleRegister} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Mã nhân viên *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={regMaNv}
                onChange={(e) => setRegMaNv(e.target.value)}
                placeholder="VD: 4359999"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Họ và tên *
              </label>
              <input
                type="text"
                value={regTenNv}
                onChange={(e) => setRegTenNv(e.target.value)}
                placeholder="VD: Nguyễn Văn A"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Vai trò *
              </label>
              <select
                value={regVaiTro}
                onChange={(e) => setRegVaiTro(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Đặt mã PIN (4-8 chữ số) *
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={regPin}
                onChange={(e) => setRegPin(e.target.value)}
                placeholder="••••"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold tracking-widest"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Ghi chú (ca làm / cụm phụ trách)
              </label>
              <input
                type="text"
                value={regGhiChu}
                onChange={(e) => setRegGhiChu(e.target.value)}
                placeholder="VD: Ca 2 - Cụm B"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white disabled:opacity-60"
            >
              {busy ? "Đang gửi..." : "Gửi đăng ký tài khoản"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
