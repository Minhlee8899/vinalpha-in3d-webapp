"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  Scissors,
  Plus,
  Check,
  Undo2,
} from "lucide-react";

interface HandoverItem {
  tab: string;
  id: string;
  tenMay: string;
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  klTongGram: number;
  nvCapNhat: string;
  capNhatLuc: string;
}

interface ReprintItem {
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
  ghiChu: string;
  nguoiDuyet: string;
  trangThaiLive: string;
  klKg: number;
}

interface CompletedFile {
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
}

interface SliceItem {
  rowNum: number;
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  chieuCaoCat: string;
  fileBiLoiGoc: string;
  nvCat: string;
  loiLuc: string;
  ghiChu: string;
}

export function HandoverTab({
  subTab,
  onChangeSubTab,
  prefillReprint,
  onClearPrefill,
  onAfterMutate,
}: {
  subTab: "bg" | "reprint" | "slice";
  onChangeSubTab: (s: "bg" | "reprint" | "slice") => void;
  prefillReprint: CompletedFile | null;
  onClearPrefill: () => void;
  onAfterMutate: () => Promise<void>;
}) {
  const [bgItems, setBgItems] = useState<HandoverItem[]>([]);
  const [rejectTarget, setRejectTarget] = useState<HandoverItem | null>(null);
  const [rejectPa, setRejectPa] = useState<"Bỏ" | "Cắt">("Bỏ");
  const [rejectCao, setRejectCao] = useState("");
  const [rejectReason, setRejectReason] = useState("");

  const [reprintItems, setReprintItems] = useState<ReprintItem[]>([]);
  const [completedFiles, setCompletedFiles] = useState<CompletedFile[]>([]);
  const [canManageReprint, setCanManageReprint] = useState(false);
  const [showReprintForm, setShowReprintForm] = useState(false);

  const [rpDuAn, setRpDuAn] = useState("");
  const [rpCum, setRpCum] = useState("");
  const [rpFile, setRpFile] = useState("");
  const [rpNguyenNhan, setRpNguyenNhan] = useState("Hậu kỳ làm mất");
  const [rpPhuongAn, setRpPhuongAn] = useState("In bù ngay (File cũ OK)");
  const [rpThuHoi, setRpThuHoi] = useState("Không có mẫu (Làm mất)");
  const [rpNguoiHK, setRpNguoiHK] = useState("");
  const [rpGhiChu, setRpGhiChu] = useState("");

  const [sliceItems, setSliceItems] = useState<SliceItem[]>([]);
  const [canSlice, setCanSlice] = useState(false);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "err" | "ok"; text: string } | null>(null);

  const loadAll = async () => {
    const [r1, r2, r3] = await Promise.all([
      fetch("/api/handover").then((r) => r.json()),
      fetch("/api/reprint").then((r) => r.json()),
      fetch("/api/slicing").then((r) => r.json()),
    ]);
    setBgItems(r1.items || []);
    setReprintItems(r2.requests || []);
    setCompletedFiles(r2.completedFiles || []);
    setCanManageReprint(Boolean(r2.canManage));
    setSliceItems(r3.items || []);
    setCanSlice(Boolean(r3.canSlice));
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (prefillReprint) {
      onChangeSubTab("reprint");
      setShowReprintForm(true);
      setRpDuAn(prefillReprint.duAn);
      setRpCum(prefillReprint.cumChiTiet);
      const cleanFile = prefillReprint.tenFile.includes(" (Bù ")
        ? prefillReprint.tenFile.split(" (Bù ")[0]
        : prefillReprint.tenFile;
      setRpFile(cleanFile);
      onClearPrefill();
    }
  }, [prefillReprint, onChangeSubTab, onClearPrefill]);

  const handleAcceptBg = async (item: HandoverItem) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: item.tab,
          runId: item.id,
          decision: "accept",
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi duyệt" });
      else {
        setMsg({ type: "ok", text: `Đã bàn giao Hoàn thành: ${item.tenFile}` });
        await Promise.all([loadAll(), onAfterMutate()]);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRejectBg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tab: rejectTarget.tab,
          runId: rejectTarget.id,
          decision: "reject",
          phuongAnReject: rejectPa,
          chieuCaoCat: rejectPa === "Cắt" ? Number(rejectCao) : 0,
          lyDo: rejectReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi trả về" });
      else {
        setRejectTarget(null);
        setRejectReason("");
        setRejectCao("");
        setMsg({ type: "ok", text: `Đã hoàn trả mẫu: ${rejectTarget.tenFile}` });
        await Promise.all([loadAll(), onAfterMutate()]);
      }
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
          ghiChu: rpGhiChu,
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi tạo phiếu" });
      else {
        setShowReprintForm(false);
        setRpGhiChu("");
        setMsg({
          type: "ok",
          text: `Đã lập lệnh In bù [${json.tenFileInBu}] sang Dự án!`,
        });
        await Promise.all([loadAll(), onAfterMutate()]);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCollectSample = async (id: string) => {
    setBusy(true);
    try {
      await fetch("/api/reprint", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleSliceAction = async (rowNum: number, action: "done" | "reprint") => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/slicing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowNum, action }),
      });
      const json = await res.json();
      if (!res.ok) setMsg({ type: "err", text: json.error || "Lỗi cập nhật cắt" });
      else {
        await Promise.all([loadAll(), onAfterMutate()]);
      }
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
    <div className="space-y-3 p-3 pb-24">
      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200 p-1">
        <button
          onClick={() => onChangeSubTab("bg")}
          className={`rounded-xl py-2 text-xs font-bold ${
            subTab === "bg" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
          }`}
        >
          Chờ bàn giao ({bgItems.length})
        </button>
        <button
          onClick={() => onChangeSubTab("reprint")}
          className={`rounded-xl py-2 text-xs font-bold ${
            subTab === "reprint"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600"
          }`}
        >
          In bù Sau BG ({reprintItems.length})
        </button>
        <button
          onClick={() => onChangeSubTab("slice")}
          className={`rounded-xl py-2 text-xs font-bold ${
            subTab === "slice"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600"
          }`}
        >
          Cần cắt ({sliceItems.length})
        </button>
      </div>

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

      {/* TAB 1: Chờ bàn giao */}
      {subTab === "bg" && (
        <div className="space-y-2.5">
          {bgItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              Không có mẫu nào đang chờ bàn giao Hậu kỳ.
            </div>
          ) : (
            bgItems.map((item) => (
              <div
                key={`${item.tab}-${item.id}`}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {item.tenFile}
                    </div>
                    <div className="text-xs font-semibold text-slate-600">
                      {item.duAn} • {item.cumChiTiet}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-extrabold text-orange-800">
                    {item.klTongGram}g
                  </span>
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500">
                  {item.tenMay} ({item.tab}) • NV: {item.nvCapNhat} • {item.capNhatLuc}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => handleAcceptBg(item)}
                    disabled={busy}
                    className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white active:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Nhận (Hoàn thành)
                  </button>
                  <button
                    onClick={() => setRejectTarget(item)}
                    disabled={busy}
                    className="flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
                  >
                    <XCircle className="h-4 w-4" />
                    Trả về
                  </button>
                </div>
              </div>
            ))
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
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
            >
              <div className="text-sm font-extrabold text-slate-900">
                Tạo lệnh In bù sau bàn giao
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Dự án (đã có mảnh Hoàn thành) *
                </label>
                <select
                  value={rpDuAn}
                  onChange={(e) => {
                    const da = e.target.value;
                    setRpDuAn(da);
                    const c = completedFiles.find((x) => x.duAn === da);
                    setRpCum(c?.cumChiTiet || "");
                    setRpFile(c?.tenFile || "");
                  }}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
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
                    setRpCum(c);
                    const f = completedFiles.find(
                      (x) => x.duAn === rpDuAn && x.cumChiTiet === c
                    );
                    setRpFile(f?.tenFile || "");
                  }}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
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
                  onChange={(e) => setRpFile(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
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
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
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
                    className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs font-semibold"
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
                    className="w-full rounded-xl border border-slate-300 px-2 py-2 text-xs font-semibold"
                  >
                    <option value="Đã thu hồi mẫu hỏng">Đã thu hồi</option>
                    <option value="Chưa thu hồi (Hậu kỳ nợ mẫu)">
                      Hậu kỳ nợ mẫu
                    </option>
                    <option value="Không có mẫu (Làm mất)">
                      Không có mẫu (Mất)
                    </option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Người Hậu kỳ yêu cầu *
                </label>
                <input
                  type="text"
                  required
                  value={rpNguoiHK}
                  onChange={(e) => setRpNguoiHK(e.target.value)}
                  placeholder="VD: Tổ trưởng Hậu kỳ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ghi chú chi tiết
                </label>
                <input
                  type="text"
                  value={rpGhiChu}
                  onChange={(e) => setRpGhiChu(e.target.value)}
                  placeholder="Mô tả chỗ lắp không khớp / làm rơi vỡ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white"
              >
                {busy ? "Đang tạo lệnh..." : "Duyệt & Tạo lệnh In bù"}
              </button>
            </form>
          )}

          {reprintItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              Chưa có phiếu Yêu cầu In bù sau bàn giao nào.
            </div>
          ) : (
            reprintItems.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {r.tenFileInBu}
                    </div>
                    <div className="text-xs text-slate-600">
                      {r.duAn} • {r.cumChiTiet}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      r.trachNhiem === "Phòng Hậu kỳ"
                        ? "bg-orange-100 text-orange-800"
                        : "bg-blue-100 text-blue-800"
                    }`}
                  >
                    {r.trachNhiem}
                  </span>
                </div>
                <div className="mt-1.5 text-xs text-slate-700">
                  {r.nguyenNhan} • HK: <b>{r.nguoiHauKy}</b> • Duyệt: {r.nguoiDuyet}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold">
                    Tiến độ: {r.trangThaiLive}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold">
                    {r.thuHoiMau}
                  </span>
                  {r.klKg > 0 && (
                    <span className="rounded bg-sky-50 px-2 py-0.5 font-bold text-sky-700">
                      {r.klKg} Kg
                    </span>
                  )}
                </div>
                {canManageReprint &&
                  r.thuHoiMau === "Chưa thu hồi (Hậu kỳ nợ mẫu)" && (
                    <button
                      onClick={() => handleCollectSample(r.id)}
                      disabled={busy}
                      className="mt-2.5 flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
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
        <div className="space-y-2.5">
          {sliceItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              Không có file nào đang chờ cắt.
            </div>
          ) : (
            sliceItems.map((s) => (
              <div
                key={s.rowNum}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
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
                  {s.chieuCaoCat && (
                    <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-800">
                      Cắt {s.chieuCaoCat}mm
                    </span>
                  )}
                </div>
                {s.ghiChu && (
                  <div className="mt-1 text-xs text-slate-500">{s.ghiChu}</div>
                )}
                {canSlice && (
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => handleSliceAction(s.rowNum, "done")}
                      disabled={busy}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-purple-600 py-2 text-xs font-bold text-white"
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      Đã cắt xong
                    </button>
                    <button
                      onClick={() => handleSliceAction(s.rowNum, "reprint")}
                      disabled={busy}
                      className="flex items-center justify-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Hủy cắt — In lại
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal trả về từ Bàn giao */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <form
            onSubmit={handleRejectBg}
            className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
          >
            <div className="text-base font-extrabold text-slate-900">
              Hoàn trả mẫu: {rejectTarget.tenFile}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["Bỏ", "Cắt"] as const).map((pa) => (
                <button
                  key={pa}
                  type="button"
                  onClick={() => setRejectPa(pa)}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    rejectPa === pa
                      ? "border-red-600 bg-red-50 text-red-700"
                      : "border-slate-200"
                  }`}
                >
                  {pa === "Bỏ" ? "Bỏ (In lại từ đầu)" : "Cắt (Gửi KS cắt)"}
                </button>
              ))}
            </div>
            {rejectPa === "Cắt" && (
              <input
                type="number"
                step="0.1"
                required
                value={rejectCao}
                onChange={(e) => setRejectCao(e.target.value)}
                placeholder="Chiều cao cắt (mm) *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
            )}
            <input
              type="text"
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Lý do Hậu kỳ trả về *"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-bold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white"
              >
                Xác nhận trả về
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
