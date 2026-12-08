"use client";

import { useEffect, useMemo, useState } from "react";
import { Layers, Package, Users, X } from "lucide-react";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import type { AllocationRow, ProjectRow } from "@/lib/factory";
import {
  canSlicerModifyStatueFiles,
  type TeamInfo,
  type UserTeamContext,
} from "@/lib/team-rules";
import {
  formatSliceWeight,
  parseBatchFilesAndWeights,
  trySplitTabSeparatedFilesAndWeights,
  type SliceWeightUnit,
} from "@/lib/slice-weights";
import type { MaterialItem } from "./AdminTab";

export function TeamAndSlicerFieldset({
  teams = [],
  slicerAccounts = [],
  hauKyAccounts = [],
  toDoi,
  onToDoiChange,
  slicerMaNv,
  onSlicerChange,
  hauKyMaNv = "",
  onHauKyChange,
  onAutoFillClusters,
  canEdit = true,
}: {
  teams?: TeamInfo[];
  slicerAccounts?: Array<{ maNv: string; tenNv: string }>;
  hauKyAccounts?: Array<{ maNv: string; tenNv: string }>;
  toDoi: string;
  onToDoiChange: (val: string) => void;
  slicerMaNv: string;
  onSlicerChange: (maNv: string) => void;
  hauKyMaNv?: string;
  onHauKyChange?: (maNv: string) => void;
  onAutoFillClusters?: (clusters: ClusterTab[]) => void;
  canEdit?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-950">
          <Users className="h-3.5 w-3.5 text-indigo-600" />
          Giao Tổ đội, KS Slicing &amp; Đội Hậu kỳ
        </div>
        <span className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-bold text-indigo-700">
          {toDoi ? toDoi : "Chung"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            Tổ đội vận hành
          </label>
          <select
            disabled={!canEdit}
            value={toDoi}
            onChange={(e) => {
              const val = e.target.value;
              onToDoiChange(val);
              const t = teams.find((x) => x.tenTo === val);
              if (t) {
                if (onAutoFillClusters && t.allowedClusters.length > 0) {
                  onAutoFillClusters([...t.allowedClusters]);
                }
                if (t.slicerMaNv) {
                  onSlicerChange(t.slicerMaNv);
                }
              }
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 disabled:opacity-60"
          >
            <option value="">-- Chung (Mọi tổ) --</option>
            {teams.map((t) => (
              <option key={t.id} value={t.tenTo}>
                {t.tenTo} ({t.allowedClusters.join(", ")})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            KS Slicing phụ trách
          </label>
          <select
            disabled={!canEdit}
            value={slicerMaNv}
            onChange={(e) => onSlicerChange(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 disabled:opacity-60"
          >
            <option value="">-- Chung --</option>
            {slicerAccounts.map((s) => (
              <option key={s.maNv} value={s.maNv}>
                {s.tenNv} ({s.maNv})
              </option>
            ))}
          </select>
        </div>
      </div>
      {onHauKyChange && (
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            Đội / Trưởng nhóm Hậu kỳ nhận mẫu
          </label>
          <select
            disabled={!canEdit}
            value={hauKyMaNv}
            onChange={(e) => onHauKyChange(e.target.value)}
            className="w-full rounded-xl border border-teal-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 disabled:opacity-60"
          >
            <option value="">-- Chọn Trưởng nhóm Hậu kỳ --</option>
            {hauKyAccounts.map((hk) => (
              <option key={hk.maNv} value={hk.maNv}>
                {hk.tenNv} ({hk.maNv})
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

export function ClusterAllocationFieldset({
  clusters,
  onChange,
  existingClusters,
  canManage = true,
  statueCount = 1,
}: {
  clusters: ClusterTab[];
  onChange: (next: ClusterTab[]) => void;
  existingClusters?: ClusterTab[] | null;
  canManage?: boolean;
  statueCount?: number;
}) {
  const isAllSelected = clusters.length === CLUSTER_TABS.length;
  const count = Math.max(1, Math.min(20, statueCount || 1));
  const summaryLabel =
    clusters.length === 0
      ? "Chưa chọn (Gán sau)"
      : existingClusters &&
        existingClusters.length === clusters.length &&
        existingClusters.every((c) => clusters.includes(c))
      ? "Đã gán sẵn"
      : `Sẽ gán ${count > 1 ? `${count} tượng: ` : ""}${clusters.join(", ")}`;

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-950">
          <Layers className="h-3.5 w-3.5 text-indigo-600" />
          Phân bổ Cụm máy được phép in
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
            clusters.length > 0
              ? "border-indigo-200 bg-white text-indigo-700"
              : "border-slate-200 bg-white text-slate-500"
          }`}
        >
          {summaryLabel}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CLUSTER_TABS.map((c) => {
          const on = clusters.includes(c);
          return (
            <button
              key={c}
              type="button"
              disabled={!canManage}
              onClick={() =>
                onChange(
                  on ? clusters.filter((x) => x !== c) : [...clusters, c]
                )
              }
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-60 ${
                on
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      {canManage ? (
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500">
            Chọn cụm máy để chạy ngay không cần vào mục Phân bổ.
          </span>
          <button
            type="button"
            onClick={() => onChange(isAllSelected ? [] : [...CLUSTER_TABS])}
            className="shrink-0 font-bold text-indigo-700 hover:underline"
          >
            {isAllSelected ? "Bỏ chọn" : "Chọn cả 5 cụm"}
          </button>
        </div>
      ) : (
        <div className="text-[11px] font-medium text-amber-700">
          Chỉ Trưởng Bộ phận / Quản lý / Trưởng ca mới có quyền gán cụm máy.
        </div>
      )}
    </div>
  );
}

export const FALLBACK_PLASTIC_MATERIALS: Array<{
  maVt: string;
  tenVt: string;
  donVi: string;
  tonSoSach?: number;
}> = [
  { maVt: "NHUA-1KG", tenVt: "Nhựa in 3D - Cuộn 1 Kg", donVi: "Kg" },
  { maVt: "NHUA-3KG", tenVt: "Nhựa in 3D - Cuộn 3 Kg", donVi: "Kg" },
  { maVt: "NHUA-HAT", tenVt: "Nhựa hạt Fast-Jet 1500", donVi: "Kg" },
];

export function defaultPlasticMaterialCode(materials?: MaterialItem[]): string {
  const plastic = (materials || []).filter((m) => m.maVt.startsWith("NHUA-"));
  const withStock = plastic.find((m) => m.tonSoSach > 0);
  return withStock?.maVt || plastic[0]?.maVt || "NHUA-1KG";
}

export function StatuePlasticFieldset({
  kgValue,
  onKgChange,
  maVtValue,
  onMaVtChange,
  materials,
  statueCount = 1,
}: {
  kgValue: string;
  onKgChange: (v: string) => void;
  maVtValue: string;
  onMaVtChange: (v: string) => void;
  materials?: MaterialItem[];
  statueCount?: number;
}) {
  const options = useMemo(() => {
    const plastic = (materials || []).filter((m) => m.maVt.startsWith("NHUA-"));
    return plastic.length > 0 ? plastic : FALLBACK_PLASTIC_MATERIALS;
  }, [materials]);

  const parsedKg = Number(kgValue);
  const count = Math.max(1, Math.min(20, statueCount || 1));
  const totalDeduct =
    Number.isFinite(parsedKg) && parsedKg > 0
      ? Number((parsedKg * count).toFixed(2))
      : 0;
  const selectedMat = options.find((m) => m.maVt === maVtValue);
  const currentStock =
    selectedMat && typeof selectedMat.tonSoSach === "number"
      ? selectedMat.tonSoSach
      : null;
  const afterStock =
    currentStock !== null ? Number((currentStock - totalDeduct).toFixed(2)) : null;

  return (
    <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-teal-900">
          <Package className="h-3.5 w-3.5 text-teal-700" />
          Khối lượng nhựa của tượng (Tự trừ kho nhựa)
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-teal-700 border border-teal-200">
          Tuỳ chọn
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            Khối lượng / 1 tượng (Kg)
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={kgValue}
            onChange={(e) => onKgChange(e.target.value)}
            placeholder="VD: 25"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            Loại nhựa trừ kho
          </label>
          <select
            value={maVtValue}
            onChange={(e) => onMaVtChange(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-teal-500 focus:outline-none"
          >
            {options.map((m) => (
              <option key={m.maVt} value={m.maVt}>
                {m.maVt}
                {typeof m.tonSoSach === "number"
                  ? ` (Tồn: ${m.tonSoSach} ${m.donVi})`
                  : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {totalDeduct > 0 && (
        <div
          className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${
            afterStock !== null && afterStock < 0
              ? "border border-amber-300 bg-amber-50 text-amber-800"
              : "border border-teal-200 bg-white text-teal-800"
          }`}
        >
          Trừ kho <b>{maVtValue}</b>: <b>{totalDeduct} Kg</b>
          {count > 1 ? ` (${parsedKg} Kg × ${count} tượng)` : ""}
          {currentStock !== null && afterStock !== null && (
            <>
              {" "}
              • Tồn: <b>{currentStock}</b> → <b>{afterStock} Kg</b>
            </>
          )}
          {afterStock !== null && afterStock < 0 && (
            <div className="text-[10px] font-bold text-red-600">
              Lưu ý: Tồn kho hiện không đủ, vẫn ghi âm sổ sách nếu tiếp tục.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface AddProjectFilesModalProps {
  open: boolean;
  projectFiles: ProjectRow[];
  projectNames: string[];
  materials?: MaterialItem[];
  allocations?: AllocationRow[];
  teams?: TeamInfo[];
  slicerAccounts?: Array<{ maNv: string; tenNv: string }>;
  hauKyAccounts?: Array<{ maNv: string; tenNv: string }>;
  teamContext?: UserTeamContext | null;
  isBoss?: boolean;
  canManage?: boolean;
  defaultDuAn?: string;
  defaultCum?: string;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void> | void;
}

const NEW_OPTION = "__NEW__";

function formatDateDdMmYyyy(isoDate: string): string {
  const trimmed = isoDate.trim();
  if (!trimmed) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function parseDdMmYyyyToIso(raw: string | undefined): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(trimmed);
  if (!m) return "";
  const dd = m[1].padStart(2, "0");
  const mm = m[2].padStart(2, "0");
  const yyyy = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${yyyy}-${mm}-${dd}`;
}

export function AddProjectFilesModal({
  open,
  projectFiles,
  projectNames,
  materials,
  allocations,
  teams = [],
  slicerAccounts = [],
  hauKyAccounts = [],
  teamContext = null,
  isBoss = false,
  canManage = false,
  defaultDuAn,
  defaultCum,
  onClose,
  onSuccess,
}: AddProjectFilesModalProps) {
  const bossAllowed = Boolean(isBoss);
  const [selectedDuAn, setSelectedDuAn] = useState<string>(NEW_OPTION);
  const [newDuAn, setNewDuAn] = useState("");
  const [selectedStatue, setSelectedStatue] = useState<string>(NEW_OPTION);
  const [newStatue, setNewStatue] = useState("");
  const [filesText, setFilesText] = useState("");
  const [sliceWeightsText, setSliceWeightsText] = useState("");
  const [sliceWeightUnit, setSliceWeightUnit] = useState<SliceWeightUnit>("g");
  const [ngayGiaoIso, setNgayGiaoIso] = useState("");
  const [copies, setCopies] = useState("1");
  const [khoiLuongKg, setKhoiLuongKg] = useState("");
  const [maVtNhua, setMaVtNhua] = useState("NHUA-1KG");
  const [selectedClusters, setSelectedClusters] = useState<ClusterTab[]>([]);
  const [clustersTouched, setClustersTouched] = useState(false);
  const [selectedToDoi, setSelectedToDoi] = useState("");
  const [selectedSlicerMa, setSelectedSlicerMa] = useState("");
  const [selectedHauKyMa, setSelectedHauKyMa] = useState("");
  const [teamTouched, setTeamTouched] = useState(false);
  const [ghiChu, setGhiChu] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const allocMap = useMemo(() => {
    const m = new Map<string, AllocationRow>();
    for (const a of allocations || []) {
      m.set(`${a.duAn} | ${a.cumChiTiet}`, a);
    }
    return m;
  }, [allocations]);

  const slicerAllowedByProject = useMemo(() => {
    const map = new Map<string, Set<string>>();
    if (bossAllowed) return map;
    for (const row of projectFiles) {
      const da = row.duAn?.trim();
      const cum = row.cumChiTiet?.trim();
      if (!da || !cum) continue;
      if (teamContext) {
        const alloc = allocMap.get(`${da} | ${cum}`);
        if (!canSlicerModifyStatueFiles(teamContext, alloc || { cumChiTiet: cum }).ok) {
          continue;
        }
      }
      const set = map.get(da) || new Set<string>();
      set.add(cum);
      map.set(da, set);
    }
    return map;
  }, [bossAllowed, projectFiles, teamContext, allocMap]);

  const sortedProjects = useMemo(() => {
    if (!bossAllowed) {
      return Array.from(slicerAllowedByProject.keys()).sort((a, b) =>
        a.localeCompare(b, "vi")
      );
    }
    const names = new Set<string>();
    for (const p of projectNames) {
      if (p && p.trim()) names.add(p.trim());
    }
    for (const row of projectFiles) {
      if (row.duAn && row.duAn.trim()) names.add(row.duAn.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, "vi"));
  }, [bossAllowed, slicerAllowedByProject, projectNames, projectFiles]);

  const statuesForProject = useMemo(() => {
    if (!selectedDuAn || selectedDuAn === NEW_OPTION) return [];
    if (!bossAllowed) {
      const set = slicerAllowedByProject.get(selectedDuAn);
      return set
        ? Array.from(set).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
        : [];
    }
    const set = new Set<string>();
    for (const row of projectFiles) {
      if (row.duAn === selectedDuAn && row.cumChiTiet && row.cumChiTiet.trim()) {
        set.add(row.cumChiTiet.trim());
      }
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, "vi", { numeric: true })
    );
  }, [bossAllowed, slicerAllowedByProject, projectFiles, selectedDuAn]);

  useEffect(() => {
    if (!open) return;
    const initDuAn =
      defaultDuAn && sortedProjects.includes(defaultDuAn)
        ? defaultDuAn
        : sortedProjects[0] || (bossAllowed ? NEW_OPTION : "");

    const initStatues =
      initDuAn && initDuAn !== NEW_OPTION
        ? bossAllowed
          ? Array.from(
              new Set(
                projectFiles
                  .filter((p) => p.duAn === initDuAn && p.cumChiTiet?.trim())
                  .map((p) => p.cumChiTiet.trim())
              )
            ).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
          : Array.from(slicerAllowedByProject.get(initDuAn) || []).sort((a, b) =>
              a.localeCompare(b, "vi", { numeric: true })
            )
        : [];

    const initStat =
      defaultCum && initStatues.includes(defaultCum)
        ? defaultCum
        : initStatues[0] || (bossAllowed ? NEW_OPTION : "");

    setSelectedDuAn(initDuAn);
    setSelectedStatue(initStat);
    setNewDuAn("");
    setNewStatue("");
    setFilesText("");
    setSliceWeightsText("");
    setSliceWeightUnit("g");
    setNgayGiaoIso("");
    setCopies("1");
    setKhoiLuongKg("");
    setMaVtNhua(defaultPlasticMaterialCode(materials));
    setSelectedClusters([]);
    setClustersTouched(false);
    setSelectedToDoi("");
    setSelectedSlicerMa("");
    setSelectedHauKyMa("");
    setTeamTouched(false);
    setGhiChu("");
    setErr(null);
    // Intentionally only reset when modal opens or defaults change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultDuAn, defaultCum, bossAllowed]);

  const activeDuAn = (
    selectedDuAn === NEW_OPTION ? newDuAn : selectedDuAn
  ).trim();
  const activeCum = (
    selectedStatue === NEW_OPTION ? newStatue : selectedStatue
  ).trim();

  const existingAlloc = useMemo(() => {
    if (!activeDuAn || !activeCum) return undefined;
    return allocMap.get(`${activeDuAn} | ${activeCum}`);
  }, [allocMap, activeDuAn, activeCum]);

  const existingPlaceholder = useMemo(() => {
    if (!activeDuAn || !activeCum) return undefined;
    return projectFiles.find(
      (p) =>
        p.duAn === activeDuAn &&
        p.cumChiTiet === activeCum &&
        (!p.tenFile || p.trangThai === "Chờ nhập file")
    );
  }, [projectFiles, activeDuAn, activeCum]);

  const existingStatueMeta = useMemo(() => {
    if (!activeDuAn || !activeCum) return undefined;
    return projectFiles.find(
      (p) => p.duAn === activeDuAn && p.cumChiTiet === activeCum
    );
  }, [projectFiles, activeDuAn, activeCum]);

  const parsedBatch = useMemo(
    () =>
      parseBatchFilesAndWeights(
        filesText,
        sliceWeightsText,
        sliceWeightUnit
      ),
    [filesText, sliceWeightsText, sliceWeightUnit]
  );

  useEffect(() => {
    if (!open) return;
    setClustersTouched(false);
    setTeamTouched(false);
    setSelectedClusters(existingAlloc ? [...existingAlloc.allowedClusters] : []);
    setSelectedToDoi(existingAlloc?.toDoi || "");
    setSelectedSlicerMa(existingAlloc?.slicerMaNv || "");
    setSelectedHauKyMa(existingAlloc?.hauKyMaNv || "");
  }, [open, activeDuAn, activeCum, existingAlloc]);

  useEffect(() => {
    if (!open || !existingPlaceholder) return;
    setGhiChu((prev) => prev || existingPlaceholder.ghiChu || "");
    setNgayGiaoIso(
      (prev) => prev || parseDdMmYyyyToIso(existingPlaceholder.ngayGiaoHang)
    );
  }, [open, existingPlaceholder]);

  if (!open) return null;

  function handleProjectChange(val: string) {
    setSelectedDuAn(val);
    setNewDuAn("");
    if (val === NEW_OPTION) {
      setSelectedStatue(NEW_OPTION);
      setNewStatue("");
      return;
    }
    const nextStatues = bossAllowed
      ? Array.from(
          new Set(
            projectFiles
              .filter((p) => p.duAn === val && p.cumChiTiet?.trim())
              .map((p) => p.cumChiTiet.trim())
          )
        ).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }))
      : Array.from(slicerAllowedByProject.get(val) || []).sort((a, b) =>
          a.localeCompare(b, "vi", { numeric: true })
        );
    setSelectedStatue(nextStatues[0] || (bossAllowed ? NEW_OPTION : ""));
    setNewStatue("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const finalDuAn = (
      selectedDuAn === NEW_OPTION ? newDuAn : selectedDuAn
    ).trim();
    const finalCum = (
      selectedStatue === NEW_OPTION ? newStatue : selectedStatue
    ).trim();

    if (!finalDuAn) {
      setErr("Vui lòng chọn hoặc nhập Tên Dự án");
      return;
    }
    if (!finalCum) {
      setErr("Vui lòng chọn hoặc nhập Tên tượng");
      return;
    }
    if (!bossAllowed && !filesText.trim()) {
      setErr("Kỹ sư Slicing bắt buộc phải nhập ít nhất 1 Tên File in");
      return;
    }
    if (!parsedBatch.ok) {
      setErr(parsedBatch.error || "Khối lượng slice không hợp lệ");
      return;
    }

    const parsedKg = bossAllowed && khoiLuongKg.trim() ? Number(khoiLuongKg) : 0;
    if (
      bossAllowed &&
      khoiLuongKg.trim() &&
      (!Number.isFinite(parsedKg) || parsedKg <= 0)
    ) {
      setErr("Khối lượng nhựa của tượng phải lớn hơn 0 (Kg)");
      return;
    }
    if (
      bossAllowed &&
      existingPlaceholder &&
      !filesText.trim() &&
      !clustersTouched &&
      !teamTouched &&
      parsedKg <= 0
    ) {
      setErr(
        "Tượng này đang chờ điền tên file in — vui lòng nhập danh sách file vào ô trên"
      );
      return;
    }

    const shouldSendClusters =
      bossAllowed &&
      selectedClusters.length > 0 &&
      (!existingAlloc || clustersTouched || teamTouched);
    const shouldSendTeam =
      bossAllowed &&
      (teamTouched ||
        (!existingAlloc &&
          (Boolean(selectedToDoi) ||
            Boolean(selectedSlicerMa) ||
            Boolean(selectedHauKyMa))));
    const slicerObj = slicerAccounts.find((s) => s.maNv === selectedSlicerMa);
    const hauKyObj = hauKyAccounts.find((h) => h.maNv === selectedHauKyMa);

    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          duAn: finalDuAn,
          cumChiTiet: finalCum,
          filesText,
          sliceWeightsText,
          sliceWeightUnit,
          ...(bossAllowed
            ? {
                ngayGiaoHang: formatDateDdMmYyyy(ngayGiaoIso),
                soBanNhanBan: Number(copies || 1),
                khoiLuongNhuaKg: parsedKg > 0 ? parsedKg : 0,
                maVtNhua,
                clusters: shouldSendClusters ? selectedClusters : undefined,
                toDoi: shouldSendTeam ? selectedToDoi : undefined,
                slicerMaNv: shouldSendTeam ? selectedSlicerMa : undefined,
                slicerTenNv: shouldSendTeam
                  ? slicerObj?.tenNv || selectedSlicerMa
                  : undefined,
                hauKyMaNv: shouldSendTeam ? selectedHauKyMa : undefined,
                hauKyTenNv: shouldSendTeam
                  ? hauKyObj?.tenNv || selectedHauKyMa
                  : undefined,
                ghiChu,
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Không tạo được file");
      }
      onClose();
      await onSuccess(json.message || "Đã thêm file vào Dự án");
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : "Lỗi kết nối máy chủ"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
          <h3 className="text-base font-extrabold text-slate-900">
            {bossAllowed
              ? "Thêm Dự án / Nhập nhiều File"
              : "Thêm File in cho Tượng được giao (Kỹ sư Slicing)"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 p-2 text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!bossAllowed && sortedProjects.length === 0 ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-800 space-y-2">
            <div>
              Hiện chưa có Tượng nào được giao cho bạn hoặc Tổ đội của bạn.
            </div>
            <div>
              Vui lòng liên hệ <b>TBP / Quản lý</b> để tạo Dự án &amp; gán Tổ đội / KS Slicing trước khi thêm file.
            </div>
          </div>
        ) : (
        <>
        {err && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Dự án dropdown */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Dự án *
            </label>
            <select
              value={selectedDuAn}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {sortedProjects.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
              {bossAllowed && (
                <option value={NEW_OPTION}>+ Thêm dự án mới...</option>
              )}
            </select>
            {bossAllowed && selectedDuAn === NEW_OPTION && (
              <input
                type="text"
                required
                value={newDuAn}
                onChange={(e) => setNewDuAn(e.target.value)}
                placeholder="Nhập tên Dự án mới..."
                className="mt-2 w-full rounded-xl border border-blue-300 bg-blue-50/40 px-3 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            )}
          </div>

          {/* Tên tượng dropdown */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Tên tượng *
            </label>
            <select
              value={selectedStatue}
              onChange={(e) => {
                setSelectedStatue(e.target.value);
                if (e.target.value !== NEW_OPTION) setNewStatue("");
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {statuesForProject.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              {bossAllowed && (
                <option value={NEW_OPTION}>+ Thêm tên tượng mới...</option>
              )}
            </select>
            {bossAllowed && selectedStatue === NEW_OPTION && (
              <input
                type="text"
                required
                value={newStatue}
                onChange={(e) => setNewStatue(e.target.value)}
                placeholder="Nhập tên tượng mới..."
                className="mt-2 w-full rounded-xl border border-blue-300 bg-blue-50/40 px-3 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            )}
          </div>

          {!bossAllowed && existingStatueMeta && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
              <div className="font-bold text-slate-800">
                Thông tin tượng do TBP / Quản lý giao:
              </div>
              <div className="text-slate-600">
                Tổ đội: <b className="text-indigo-700">{existingAlloc?.toDoi || "Chung"}</b> • Cụm máy:{" "}
                <b className="text-blue-700">
                  {existingAlloc?.allowedClusters.join(", ") || "Mọi cụm"}
                </b>
              </div>
              <div className="text-slate-600">
                Ngày giao hàng: <b>{existingStatueMeta.ngayGiaoHang || "Chưa gán"}</b>
                {existingStatueMeta.ghiChu ? ` • Ghi chú: ${existingStatueMeta.ghiChu}` : ""}
              </div>
            </div>
          )}

          {/* Danh sách File */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-600">
                Danh sách File (mỗi dòng 1 file) {!bossAllowed ? "*" : ""}
              </label>
              {bossAllowed && (
                <span className="text-[10px] font-semibold text-slate-500">
                  Có thể bỏ trống
                </span>
              )}
            </div>
            <textarea
              rows={4}
              required={!bossAllowed}
              value={filesText}
              onChange={(e) => setFilesText(e.target.value)}
              onPaste={(e) => {
                if (sliceWeightsText.trim()) return;
                const pasted = e.clipboardData?.getData("text") || "";
                const split = trySplitTabSeparatedFilesAndWeights(pasted);
                if (split) {
                  e.preventDefault();
                  setFilesText(split.filesText);
                  setSliceWeightsText(split.weightsText);
                }
              }}
              placeholder={
                bossAllowed
                  ? "Để trống nếu chỉ tạo Dự án / Tượng cho Slicing điền file sau...\nHoặc nhập:\nFILE_001\nFILE_002"
                  : "Nhập tên từng file in (mỗi dòng 1 file, hoặc dán 2 cột từ Excel):\nFILE_001\nFILE_002"
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            {existingPlaceholder ? (
              <div className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
                Tượng này đang chờ điền tên file in — vui lòng nhập danh sách file vào ô trên.
              </div>
            ) : (
              bossAllowed &&
              !filesText.trim() && (
                <div className="mt-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-[11px] font-semibold text-blue-800">
                  Để trống ô file → Tạo sẵn Dự án / Tượng ở trạng thái <b>&ldquo;Chờ nhập file&rdquo;</b> để Kỹ sư Slicing vào điền tên file sau.
                </div>
              )
            )}
          </div>

          {/* Khối lượng khi slice ra (nhập nhiều dòng tương ứng tên file) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-700">
                Khối lượng khi slice ra (mỗi dòng 1 số)
              </label>
              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSliceWeightUnit("g")}
                    className={`rounded-md px-2 py-0.5 ${
                      sliceWeightUnit === "g"
                        ? "bg-blue-600 text-white"
                        : "text-slate-600"
                    }`}
                  >
                    Gram (g)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSliceWeightUnit("kg")}
                    className={`rounded-md px-2 py-0.5 ${
                      sliceWeightUnit === "kg"
                        ? "bg-blue-600 text-white"
                        : "text-slate-600"
                    }`}
                  >
                    Kg
                  </button>
                </div>
                <span className="text-[10px] font-semibold text-slate-500">
                  Có thể bỏ trống
                </span>
              </div>
            </div>
            <textarea
              rows={3}
              value={sliceWeightsText}
              onChange={(e) => setSliceWeightsText(e.target.value)}
              placeholder={
                sliceWeightUnit === "g"
                  ? "Nhập khối lượng tương ứng từng file ở trên (g):\n320\n450\n(Mẹo: có thể copy 2 cột Tên file + Khối lượng từ Excel dán vào ô Tên file)"
                  : "Nhập khối lượng tương ứng từng file ở trên (Kg):\n0.32\n0.45"
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            {sliceWeightsText.trim() && !parsedBatch.ok && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
                {parsedBatch.error}
              </div>
            )}
            {parsedBatch.ok && parsedBatch.hasWeights && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-900 space-y-1">
                <div className="font-bold">
                  Đã khớp {parsedBatch.items.length} file • Tổng KL slice:{" "}
                  {parsedBatch.totalGram.toLocaleString("vi-VN")} g ({parsedBatch.totalKg} Kg)
                </div>
                <div className="max-h-24 overflow-y-auto space-y-0.5 font-mono text-[10px] text-emerald-800">
                  {parsedBatch.items.slice(0, 8).map((it, idx) => (
                    <div key={`${it.tenFile}-${idx}`} className="flex justify-between gap-2">
                      <span className="truncate">
                        {idx + 1}. {it.tenFile}
                      </span>
                      <span className="shrink-0 font-bold">
                        {it.klSliceGram > 0 ? formatSliceWeight(it.klSliceGram) : "0 g"}
                      </span>
                    </div>
                  ))}
                  {parsedBatch.items.length > 8 && (
                    <div className="italic text-emerald-700">
                      ...và {parsedBatch.items.length - 8} file khác
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {bossAllowed && (
            <>
              {/* Ngày giao hàng + Số bản nhân bản */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Ngày giao hàng
                  </label>
                  <input
                    type="date"
                    value={ngayGiaoIso}
                    onChange={(e) => setNgayGiaoIso(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số bản nhân bản
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={copies}
                    onChange={(e) => setCopies(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Khối lượng nhựa của tượng (Tự trừ kho nhựa) */}
              <StatuePlasticFieldset
                kgValue={khoiLuongKg}
                onKgChange={setKhoiLuongKg}
                maVtValue={maVtNhua}
                onMaVtChange={setMaVtNhua}
                materials={materials}
                statueCount={Number(copies || 1)}
              />

              {/* Giao Tổ đội, KS Slicing & Đội Hậu kỳ */}
              <TeamAndSlicerFieldset
                teams={teams}
                slicerAccounts={slicerAccounts}
                hauKyAccounts={hauKyAccounts}
                toDoi={selectedToDoi}
                onToDoiChange={(val) => {
                  setTeamTouched(true);
                  setSelectedToDoi(val);
                }}
                slicerMaNv={selectedSlicerMa}
                onSlicerChange={(ma) => {
                  setTeamTouched(true);
                  setSelectedSlicerMa(ma);
                }}
                hauKyMaNv={selectedHauKyMa}
                onHauKyChange={(ma) => {
                  setTeamTouched(true);
                  setSelectedHauKyMa(ma);
                }}
                onAutoFillClusters={(cls) => {
                  setClustersTouched(true);
                  setSelectedClusters(cls);
                }}
                canEdit={bossAllowed}
              />

              {/* Phân bổ Cụm máy được phép in */}
              <ClusterAllocationFieldset
                clusters={selectedClusters}
                onChange={(next) => {
                  setClustersTouched(true);
                  setSelectedClusters(next);
                }}
                existingClusters={existingAlloc?.allowedClusters || null}
                canManage={canManage || bossAllowed}
                statueCount={Number(copies || 1)}
              />

              {/* Ghi chú */}
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={ghiChu}
                  onChange={(e) => setGhiChu(e.target.value)}
                  placeholder="Ghi chú (tuỳ chọn)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white shadow-sm active:bg-blue-700 disabled:opacity-60"
          >
            {busy
              ? "Đang ghi lên Google Sheet..."
              : bossAllowed
              ? "Lưu lên Google Sheet"
              : "Thêm File in vào Tượng"}
          </button>
        </form>
        </>
        )}
      </div>
    </div>
  );
}
