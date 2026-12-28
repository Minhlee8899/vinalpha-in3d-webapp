import {
  CLUSTER_TABS,
  type ClusterTab,
  CUM_E_DEFAULT_MACHINES,
  INFLOW_TYPES,
  OUTFLOW_TYPES,
  RESOLVED_ERROR_STATES,
  resolveImageUrl,
} from "./constants";
import {
  hasFullAccessGrant,
  isManagerRole,
  isPostProcessLeadRole,
  isSlicerRole,
  isTechRole,
  isTopBossRole,
  ROLE_OPTIONS,
} from "./auth";
import {
  batchGetTabs,
  getVnNowParts,
  parseDateTimeMs,
  parseViNumber,
} from "./sheets";
import { getPostProcessLeads, getPostProcessMembers, loadPostProcessTeams } from "./post-process";
import { computeFactoryAiInsights } from "./ai-analytics";
import { getAiConfig } from "./ai-gemini";
import { resolveWorkDayAndShift, SHIFT_ORDER } from "./shift";
import { parseFlexibleWeightNumber } from "./slice-weights";
import {
  buildUserTeamContext,
  canHauKyAccessStatue,
  canUserAccessCluster,
  canUserOperateStatue,
  getPostProcessTeamIds,
  loadTeamsSafe,
  TEAMS_TAB,
  type UserTeamContext,
} from "./teams";

export {
  CLUSTER_TABS,
  type ClusterTab,
  INFLOW_TYPES,
  OUTFLOW_TYPES,
  RESOLVED_ERROR_STATES,
};

export interface PrintRun {
  tab: ClusterTab;
  rowNum: number;
  id: string;
  tenMay: string;
  ngay: string;
  gio: string;
  ca: string;
  tenNv: string;
  duAn: string;
  tenFile: string;
  trangThai: string;
  klTongGram: number;
  maNv: string;
  nhomLoi: string;
  phuongAn: string;
  chieuCaoCat: string;
  tinhTrangLoi: string;
  cumChiTiet: string;
  nvCapNhat: string;
  capNhatLuc: string;
  klMauGram: number;
  klSupportGram: number;
  chayDau2: boolean;
  cumDau2: string;
  anhMau: string;
  anhBienBan: string;
}

export type PhotoStage = "done" | "handover" | "error" | "cut" | "doc";

export interface StagePhoto {
  url: string;
  label: string;
  stage: PhotoStage;
}

export interface ProjectRow {
  rowNum: number;
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  trangThai: string;
  chieuCaoCat: string;
  mauGoc: string;
  trangThaiMau: string;
  ghiChu: string;
  mayIn: string;
  batDauIn: string;
  loiLuc: string;
  hoanThanhLuc: string;
  fileBiLoiGoc: string;
  nvCat: string;
  anhFileCat: string;
  catLuc: string;
  nguoiTao: string;
  ngayGiaoHang: string;
  anhMau?: string;
  anhBienBan?: string;
  photos?: StagePhoto[];
  nvDangIn?: string;
  batDauInLuc?: string;
  klSliceGram?: number;
}

export interface MachineErrorRow {
  rowNum: number;
  isMaintenance: boolean;
  id: string;
  cum: string;
  tenMay: string;
  ngay: string;
  gio: string;
  ca: string;
  nhanVien: string;
  duAn: string;
  tenFile: string;
  phuongAn: string;
  moTaLoi: string;
  anhLoi: string;
  anhMau: string;
  anhBienBan: string;
  cumChiTiet: string;
  trangThaiXuLy: string;
  ktvKhacPhuc: string;
  bienPhapSua: string;
  hoanTatLuc: string;
  anhSuaXong?: string;
}

export interface MachinePlasticMount {
  id: string;
  ngay: string;
  gio: string;
  duAn: string;
  cumChiTiet: string;
  soKg: number;
  nguoiLap: string;
  anhChungTu?: string;
}

export interface PlasticOverviewStats {
  warehouseRemainingKg: number;
  projectsRemainingKg: number;
  factoryTotalRemainingKg: number;
  totalWarehouseSupplyKg: number;
  totalIssuedToProjectsKg: number;
  totalWeighedUsedKg: number;
  totalMountedKg: number;
  warehouseItems: Array<{
    maVt: string;
    tenVt: string;
    donVi: string;
    tonKg: number;
  }>;
}

export interface MachineInfo {
  id: string;
  cum: ClusterTab;
  tenMay: string;
  qrCode: string;
  status: "Đang sửa" | "Lỗi" | "Đang in" | "Bảo trì" | "Rảnh";
  isDualHeadModel: boolean;
  activeRuns: PrintRun[];
  openError: MachineErrorRow | null;
  totalRuns: number;
  errorRuns: number;
  recentRuns: PrintRun[];
  recentPlasticMounts?: MachinePlasticMount[];
  totalPlasticMounts?: number;
  totalPlasticMountedKg?: number;
}

export interface ProjectClusterRow {
  duAn: string;
  cumChiTiet: string;
  isAwaitingFiles?: boolean;
  klSliceGram: number;
  klSliceKg: number;
  nhuaGiaoKg: number;
  nhuaDaLapKg: number;
  totalFiles: number;
  htFiles: number;
  bgFiles: number;
  ingFiles: number;
  waitFiles: number;
  pctHt: number;
  totalRuns: number;
  errorRuns: number;
  pctLoi: number;
  klLoiKg: number;
  klDatKg: number;
  klDatHoanThanhKg: number;
  klChoBgKg: number;
  nhuaConThuaKg: number;
}

export interface ReportMetricsRow {
  label: string;
  total: number;
  dat: number;
  ht: number;
  choBg: number;
  loi: number;
  klDatKg: number;
  klLoiKg: number;
  klTongKg: number;
  pctDat: number;
  pctLoiMau: number;
  pctLoiKg: number;
  topErrorMachine: string;
}

export interface DailyReportShift extends ReportMetricsRow {
  shift: string;
  clusters: ReportMetricsRow[];
}

export interface DailyReportDay extends ReportMetricsRow {
  ngay: string;
  sortKey: number;
  shifts: DailyReportShift[];
}

export interface DailyPlasticCoilItem {
  id: string;
  gio: string;
  duAn: string;
  cumChiTiet: string;
  mayIn: string;
  cumMay: string;
  soCuon: number;
  nguoiLap: string;
  anhChungTu: string;
}

export interface DailyPlasticDay {
  ngay: string;
  sortKey: number;
  totalCoils: number;
  count: number;
  byCluster: Record<string, number>;
  byProject: Record<string, number>;
  items: DailyPlasticCoilItem[];
}

export interface ClusterPlasticBalance {
  duAn: string;
  cumChiTiet: string;
  allocatedKg: number;
  mountedKg: number;
  mountedCount: number;
  usedGoodKg: number;
  usedErrorKg: number;
  usedTotalKg: number;
  remainingKg: number;
  remainingByWeighKg: number;
  deltaMountedVsUsedKg: number;
  pctUsed: number;
  lastAllocatedAt: string;
}

export interface ProjectPlasticPool {
  duAn: string;
  issuedToProjectKg: number;
  allocatedToClustersKg: number;
  unallocatedKg: number;
}

function summarizeReportBucket(label: string, bucket: PrintRun[]): ReportMetricsRow {
  let ht = 0;
  let choBg = 0;
  let loi = 0;
  let datG = 0;
  let loiG = 0;
  const byMachine = new Map<string, { total: number; loi: number }>();

  for (const r of bucket) {
    const g = r.klTongGram || 0;
    const isHt = r.trangThai === "Hoàn thành" || r.trangThai === "Đạt";
    const isBg =
      r.trangThai === "Chờ bàn giao" ||
      r.trangThai === "Chờ Hậu kỳ nhận" ||
      r.trangThai === "Chờ Slicing duyệt trả về";
    const isErr = r.trangThai === "Lỗi" || r.trangThai === "Không đạt";
    if (isHt) {
      ht++;
      datG += g;
    } else if (isBg) {
      choBg++;
      datG += g;
    } else if (isErr) {
      loi++;
      loiG += g;
    }
    if (r.tenMay) {
      const mStat = byMachine.get(r.tenMay) || { total: 0, loi: 0 };
      mStat.total++;
      if (isErr) mStat.loi++;
      byMachine.set(r.tenMay, mStat);
    }
  }

  const dat = ht + choBg;
  const total = dat + loi;
  const klDatKg = Number((datG / 1000).toFixed(2));
  const klLoiKg = Number((loiG / 1000).toFixed(2));
  const klTongKg = Number(((datG + loiG) / 1000).toFixed(2));
  const pctDat = total > 0 ? Number(((dat * 100) / total).toFixed(1)) : 0;
  const pctLoiMau = total > 0 ? Number(((loi * 100) / total).toFixed(1)) : 0;
  const pctLoiKg =
    datG + loiG > 0 ? Number(((loiG * 100) / (datG + loiG)).toFixed(1)) : 0;

  let topErrorMachine = total === 0 ? "Chưa có dữ liệu" : "Không có lỗi (0%)";
  if (loi > 0) {
    const ranked = Array.from(byMachine.entries())
      .filter(([, s]) => s.loi > 0)
      .sort((a, b) => {
        const pctA = a[1].loi / a[1].total;
        const pctB = b[1].loi / b[1].total;
        if (pctB !== pctA) return pctB - pctA;
        return b[1].loi - a[1].loi;
      });
    if (ranked.length > 0) {
      const topPct = Math.round((ranked[0][1].loi * 100) / ranked[0][1].total);
      const topNames = ranked
        .filter(
          ([, s]) =>
            Math.round((s.loi * 100) / s.total) === topPct &&
            s.loi === ranked[0][1].loi
        )
        .slice(0, 3)
        .map(([n]) => n)
        .join(", ");
      topErrorMachine = `${topNames} — ${topPct}% (${ranked[0][1].loi}/${ranked[0][1].total} lỗi)`;
    }
  }

  return {
    label,
    total,
    dat,
    ht,
    choBg,
    loi,
    klDatKg,
    klLoiKg,
    klTongKg,
    pctDat,
    pctLoiMau,
    pctLoiKg,
    topErrorMachine,
  };
}

function resolveReportDayAndShift(r: PrintRun) {
  return resolveWorkDayAndShift({
    updatedAt: r.capNhatLuc,
    date: r.ngay,
    time: r.gio,
    fallbackCa: r.ca,
  });
}

export function buildDailyReports(runs: PrintRun[]): DailyReportDay[] {
  const outcomeStatuses = new Set([
    "Hoàn thành",
    "Đạt",
    "Chờ bàn giao",
    "Lỗi",
    "Không đạt",
  ]);
  const byDay = new Map<string, Array<{ run: PrintRun; shift: string }>>();
  for (const r of runs) {
    if (!outcomeStatuses.has(r.trangThai)) continue;
    const { workDate, shift } = resolveReportDayAndShift(r);
    if (!workDate) continue;
    const arr = byDay.get(workDate) || [];
    arr.push({ run: r, shift });
    byDay.set(workDate, arr);
  }

  const days: DailyReportDay[] = [];
  for (const [ngay, entries] of Array.from(byDay.entries())) {
    const dayRuns = entries.map((e) => e.run);
    const daySummary = summarizeReportBucket(`Tổng ngày ${ngay}`, dayRuns);
    const shifts: DailyReportShift[] = [];

    for (const sh of SHIFT_ORDER) {
      const shRuns = entries.filter((e) => e.shift === sh).map((e) => e.run);
      if (shRuns.length === 0) continue;
      const shSummary = summarizeReportBucket(sh, shRuns);
      const clusters: ReportMetricsRow[] = CLUSTER_TABS.map((cum) =>
        summarizeReportBucket(
          cum,
          shRuns.filter((r) => r.tab === cum)
        )
      );
      shifts.push({
        ...shSummary,
        shift: sh,
        clusters,
      });
    }

    days.push({
      ...daySummary,
      ngay,
      sortKey: parseDateTimeMs(ngay),
      shifts,
    });
  }

  return days.sort((a, b) => b.sortKey - a.sortKey).slice(0, 45);
}

export interface ClusterOverviewRow {
  cum: ClusterTab;
  total: number;
  printing: number;
  idle: number;
  error: number;
  maintenance: number;
  totalRuns: number;
  errorRuns: number;
  pctLoi: number;
  topErrorMachine: string;
}

export interface ErrorGroupRow {
  nhomLoi: string;
  total: number;
  pct: number;
  byCluster: Record<ClusterTab, number>;
}

export interface AllocationRow {
  rowNum: number;
  id: string;
  duAn: string;
  cumChiTiet: string;
  allowedClusters: ClusterTab[];
  nguoiGan: string;
  capNhatLuc: string;
  ghiChu: string;
  toDoi: string;
  slicerMaNv: string;
  slicerTenNv: string;
  hauKyTeamId?: string;
  hauKyMaNv?: string;
  hauKyTenNv?: string;
}

export type PrintOptionsTree = Record<
  string,
  Record<string, Array<{ tenFile: string; trangThai: string; priority: number }>>
>;

export function normalizeMachineName(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (/^Máy\s+/i.test(s)) return s;
  return `Máy ${s}`;
}

export function clusterTabFromMachine(tenMay: string, fallbackCum?: string): ClusterTab {
  if (fallbackCum && CLUSTER_TABS.includes(fallbackCum as ClusterTab)) {
    return fallbackCum as ClusterTab;
  }
  const clean = tenMay.replace(/^Máy\s+/i, "").trim().toUpperCase();
  if (clean.startsWith("A")) return "Cụm A";
  if (clean.startsWith("B")) return "Cụm B";
  if (clean.startsWith("C")) return "Cụm C";
  if (clean.startsWith("D")) return "Cụm D";
  if (clean.startsWith("E") || /^DM\s*10/i.test(clean) || /^DOWEL/i.test(clean)) {
    return "Cụm E";
  }
  return "IEMAI";
}

export function parseClusterRuns(tab: ClusterTab, rows: string[][]): PrintRun[] {
  const out: PrintRun[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0] || !r[0].trim()) continue;
    out.push({
      tab,
      rowNum: i + 1,
      id: (r[0] || "").trim(),
      tenMay: (r[1] || "").trim(),
      ngay: (r[2] || "").trim(),
      gio: (r[3] || "").trim(),
      ca: (r[4] || "").trim(),
      tenNv: (r[5] || "").trim(),
      duAn: (r[6] || "").trim(),
      tenFile: (r[7] || "").trim(),
      trangThai: (r[8] || "").trim(),
      klTongGram: parseViNumber(r[13]),
      maNv: (r[14] || "").trim(),
      nhomLoi: (r[15] || "").trim(),
      phuongAn: (r[16] || "").trim(),
      chieuCaoCat: (r[17] || "").trim(),
      tinhTrangLoi: (r[19] || "").trim(),
      cumChiTiet: (r[20] || "").trim(),
      nvCapNhat: (r[21] || "").trim(),
      capNhatLuc: (r[22] || "").trim(),
      klMauGram: parseViNumber(r[24]),
      klSupportGram: parseViNumber(r[25]),
      chayDau2: String(r[26] || "").toUpperCase() === "TRUE",
      cumDau2: (r[27] || "").trim(),
      anhMau: resolveImageUrl((r[11] || r[9] || "").trim(), tab),
      anhBienBan: resolveImageUrl((r[12] || r[10] || "").trim(), tab),
    });
  }
  return out;
}

export function parseProjectRows(rows: string[][]): ProjectRow[] {
  const out: ProjectRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const duAn = (r[0] || "").trim();
    const tenFile = (r[2] || "").trim();
    if (!duAn && !tenFile) continue;
    if (
      tenFile.startsWith("BATCH_") ||
      tenFile.startsWith("CLONE_") ||
      tenFile.startsWith("DEL_")
    ) {
      continue;
    }
    out.push({
      rowNum: i + 1,
      duAn,
      cumChiTiet: (r[1] || "").trim(),
      tenFile,
      trangThai: (r[3] || "").trim(),
      chieuCaoCat: (r[4] || "").trim(),
      mauGoc: (r[5] || "").trim(),
      trangThaiMau: (r[6] || "").trim(),
      ghiChu: (r[7] || "").trim(),
      mayIn: (r[8] || "").trim(),
      batDauIn: (r[9] || "").trim(),
      loiLuc: (r[10] || "").trim(),
      hoanThanhLuc: (r[11] || "").trim(),
      fileBiLoiGoc: (r[12] || "").trim(),
      nvCat: (r[13] || "").trim(),
      anhFileCat: resolveImageUrl((r[14] || "").trim(), "Dự án"),
      catLuc: (r[15] || "").trim(),
      nguoiTao: (r[16] || "").trim(),
      ngayGiaoHang: (r[19] || "").trim(),
      klSliceGram: parseFlexibleWeightNumber(r[21] || "") ?? 0,
    });
  }
  return out;
}

export function parseMachineErrors(rows: string[][]): MachineErrorRow[] {
  const out: MachineErrorRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0] || !r[0].trim()) continue;
    out.push({
      rowNum: i + 1,
      id: (r[0] || "").trim(),
      cum: (r[1] || "").trim(),
      isMaintenance: r[0].includes("-BT-") ||
        (r[8]?.trim() === "Bảo trì" && r[9]?.trim() === "Bảo trì"),
      tenMay: (r[2] || "").trim(),
      ngay: (r[3] || "").trim(),
      gio: (r[4] || "").trim(),
      ca: (r[5] || "").trim(),
      nhanVien: (r[6] || "").trim(),
      duAn: (r[7] || "").trim(),
      tenFile: (r[8] || "").trim(),
      phuongAn: (r[9] || "").trim(),
      moTaLoi: (r[10] || "").trim(),
      anhLoi: resolveImageUrl((r[11] || "").trim(), "Máy lỗi"),
      anhMau: resolveImageUrl((r[12] || "").trim(), "Máy lỗi"),
      anhBienBan: resolveImageUrl((r[13] || "").trim(), "Máy lỗi"),
      cumChiTiet: (r[14] || "").trim(),
      trangThaiXuLy: (r[15] || "").trim(),
      ktvKhacPhuc: (r[16] || "").trim(),
      bienPhapSua: (r[17] || "").trim(),
      hoanTatLuc: (r[18] || "").trim(),
      anhSuaXong: resolveImageUrl((r[24] || "").trim(), "Máy lỗi"),
    });
  }
  return out;
}

export function parseAllocationRows(rows: string[][]): AllocationRow[] {
  const out: AllocationRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const duAn = (r[1] || "").trim();
    const cumChiTiet = (r[2] || "").trim();
    if (!duAn || !cumChiTiet) continue;
    const rawAssigned = (r[3] || "").trim();
    const allowedClusters: ClusterTab[] = [];
    for (const part of rawAssigned.split(",")) {
      const p = part.trim() as ClusterTab;
      if (CLUSTER_TABS.includes(p) && !allowedClusters.includes(p)) {
        allowedClusters.push(p);
      }
    }
    const rawSlicer = (r[8] || "").trim();
    const slicerParts = rawSlicer.split("|").map((s) => s.trim());
    const rawHauKy = (r[9] || "").trim();
    const hauKyParts = rawHauKy.split("|").map((s) => s.trim());
    out.push({
      rowNum: i + 1,
      id: (r[0] || "").trim() || `${duAn} | ${cumChiTiet}`,
      duAn,
      cumChiTiet,
      allowedClusters,
      nguoiGan: (r[4] || "").trim(),
      capNhatLuc: (r[5] || "").trim(),
      ghiChu: (r[6] || "").trim(),
      toDoi: (r[7] || "").trim(),
      slicerMaNv: slicerParts[0] || "",
      slicerTenNv: slicerParts[1] || slicerParts[0] || "",
      hauKyTeamId: (r[10] || "").trim(),
      hauKyMaNv: hauKyParts[0] || "",
      hauKyTenNv: hauKyParts[1] || hauKyParts[0] || "",
    });
  }
  return out;
}

export function buildAllocationMap(rows: string[][]): Map<string, Set<ClusterTab>> {
  const map = new Map<string, Set<ClusterTab>>();
  for (const a of parseAllocationRows(rows)) {
    map.set(`${a.duAn} | ${a.cumChiTiet}`, new Set(a.allowedClusters));
  }
  return map;
}

// Reports need fresh permissions and the selected cluster, not the entire factory.
export async function loadPrintErrorSnapshot(tab: ClusterTab) {
  const data = await batchGetTabs(
    [tab, "Dự án", "Máy lỗi", "Phân bổ Cụm máy", "Tài khoản Web", TEAMS_TAB],
    "AB", true, false
  );
  return {
    data,
    runs: parseClusterRuns(tab, data[tab]),
    projectRows: parseProjectRows(data["Dự án"]),
    errorRows: parseMachineErrors(data["Máy lỗi"]),
  };
}

export async function loadFactorySnapshot(
  bypassCache = false,
  extraTabs: string[] = [],
  { allowStale = true }: { allowStale?: boolean } = {}
) {
  const baseTabs = [
    "Danh sách Máy",
    ...CLUSTER_TABS,
    "Dự án",
    "Máy lỗi",
    "Kho vật tư",
    "Biến động Kho",
    "Phân bổ Cụm máy",
    "Yêu cầu In bù",
  ];
  const data = await batchGetTabs(
    [...baseTabs, ...extraTabs],
    "AB",
    bypassCache,
    allowStale
  );

  const runs: PrintRun[] = [];
  for (const tab of CLUSTER_TABS) {
    runs.push(...parseClusterRuns(tab, data[tab] || []));
  }
  const projectRows = parseProjectRows(data["Dự án"] || []);
  const errorRows = parseMachineErrors(data["Máy lỗi"] || []);

  const runsByMachine = new Map<string, PrintRun[]>();
  for (const run of runs) {
    if (!run.tenMay) continue;
    const arr = runsByMachine.get(run.tenMay) || [];
    arr.push(run);
    runsByMachine.set(run.tenMay, arr);
  }

  const openErrorByMachine = new Map<string, MachineErrorRow>();
  for (const err of errorRows) {
    if (!RESOLVED_ERROR_STATES.has(err.trangThaiXuLy)) {
      // An actual fault must not be hidden by a later scheduled service ticket.
      if (!err.isMaintenance || openErrorByMachine.get(err.tenMay)?.isMaintenance !== false) {
        openErrorByMachine.set(err.tenMay, err);
      }
    }
  }

  const rawMachineEntries: Array<{
    id: string;
    cum: ClusterTab;
    tenMay: string;
    orderIdx: number;
  }> = [];
  const seenMachineKeys = new Set<string>();
  const dsmRows = data["Danh sách Máy"] || [];
  for (let i = 1; i < dsmRows.length; i++) {
    const r = dsmRows[i];
    if (!r || !r[0]) continue;
    const id = r[0].trim();
    const tenMay = (r[2] || id).trim();
    const cum = clusterTabFromMachine(tenMay || id, (r[1] || "").trim());
    seenMachineKeys.add(tenMay.toLowerCase());
    rawMachineEntries.push({
      id,
      cum,
      tenMay,
      orderIdx: rawMachineEntries.length,
    });
  }
  for (const extra of CUM_E_DEFAULT_MACHINES) {
    if (seenMachineKeys.has(extra.tenMay.toLowerCase())) continue;
    seenMachineKeys.add(extra.tenMay.toLowerCase());
    rawMachineEntries.push({
      id: extra.id,
      cum: extra.cum,
      tenMay: extra.tenMay,
      orderIdx: rawMachineEntries.length,
    });
  }
  rawMachineEntries.sort((a, b) => {
    const ca = CLUSTER_TABS.indexOf(a.cum);
    const cb = CLUSTER_TABS.indexOf(b.cum);
    if (ca !== cb) return ca - cb;
    return a.orderIdx - b.orderIdx;
  });

  const plasticMountsByMachine = new Map<string, MachinePlasticMount[]>();
  const bdRows = data["Biến động Kho"] || [];
  for (let i = 1; i < bdRows.length; i++) {
    const r = bdRows[i];
    if (!r) continue;
    const loaiPhieu = (r[3] || "").trim();
    if (loaiPhieu !== "Lấy nhựa lắp máy") continue;
    const ghiChu = (r[13] || "").trim();
    const parts = ghiChu.split("|").map((s) => s.trim());
    const rawMachine = (parts[0] || "").trim();
    const normCode = rawMachine.replace(/^Máy\s+/i, "").trim().toUpperCase();
    if (!normCode) continue;
    const rawNgay = (r[1] || "").trim();
    const ngayMatch = /^(\d{1,2}\/\d{1,2}\/\d{2,4})/.exec(rawNgay);
    const ngay = ngayMatch ? ngayMatch[1] : rawNgay;
    const mount: MachinePlasticMount = {
      id: (r[0] || "").trim() || `mount-${i}`,
      ngay,
      gio: (r[2] || "").trim(),
      duAn: (r[8] || "").trim(),
      cumChiTiet: (parts[1] || "").trim(),
      soKg: Number(parseViNumber(r[5]).toFixed(2)),
      nguoiLap: (r[11] || "").trim(),
      anhChungTu: resolveImageUrl((r[12] || "").trim(), "Biến động Kho"),
    };
    const arr = plasticMountsByMachine.get(normCode) || [];
    arr.push(mount);
    plasticMountsByMachine.set(normCode, arr);
  }

  const machines: MachineInfo[] = [];
  for (const entry of rawMachineEntries) {
    const { id, cum, tenMay } = entry;
    const mRuns = runsByMachine.get(tenMay) || [];
    const activeRuns = mRuns.filter((x) => x.trangThai === "Đang in");
    const openErr = openErrorByMachine.get(tenMay) || null;
    const latestRun = mRuns.length > 0 ? mRuns[mRuns.length - 1] : null;
    const qrCode = tenMay.replace(/^Máy\s+/i, "").trim().toUpperCase();
    const mMounts = plasticMountsByMachine.get(qrCode) || [];
    const totalPlasticMountedKg = Number(
      mMounts.reduce((s, x) => s + x.soKg, 0).toFixed(2)
    );

    let status: MachineInfo["status"] = "Rảnh";
    if (openErr?.isMaintenance && !activeRuns.length) {
      status = "Bảo trì";
    } else if (openErr && openErr.trangThaiXuLy === "Đang sửa") {
      status = "Đang sửa";
    } else if (activeRuns.length > 0) {
      status = "Đang in";
    } else if (openErr) {
      status = "Lỗi";
    } else if (latestRun && latestRun.trangThai === "Bảo trì") {
      status = "Bảo trì";
    }

    const totalRuns = mRuns.filter((x) =>
      ["Đạt", "Hoàn thành", "Chờ bàn giao", "Không đạt", "Lỗi"].includes(x.trangThai)
    ).length;
    const errorRuns = mRuns.filter((x) =>
      ["Không đạt", "Lỗi"].includes(x.trangThai)
    ).length;

    machines.push({
      id,
      cum,
      tenMay,
      qrCode,
      status,
      isDualHeadModel: /YM-NT-1200/i.test(tenMay),
      activeRuns,
      openError: openErr,
      totalRuns,
      errorRuns,
      recentRuns: mRuns.slice(-10).reverse(),
      recentPlasticMounts: mMounts.slice(-15).reverse(),
      totalPlasticMounts: mMounts.length,
      totalPlasticMountedKg,
    });
  }

  return {
    data,
    runs,
    projectRows,
    errorRows,
    machines,
  };
}

export function computeDashboardStats(
  snapshot: Awaited<ReturnType<typeof loadFactorySnapshot>>
) {
  const { machines, runs, projectRows, data } = snapshot;

  // 1. Machine KPI
  const machineCounts = {
    total: machines.length,
    printing: machines.filter((m) => m.status === "Đang in").length,
    maintenance: machines.filter((m) => m.status === "Bảo trì").length,
    error: machines.filter((m) => m.status === "Lỗi" || m.status === "Đang sửa")
      .length,
    idle: machines.filter((m) => m.status === "Rảnh").length,
  };

  // 2. Inventory plastic issued per project & allocated/mounted per statue
  const plasticIssuedByProj = new Map<string, number>();
  const statueAllocByNormKey = new Map<string, number>();
  const statueMountedByNormKey = new Map<string, number>();
  const statueNamesByProjNorm = new Map<string, Map<string, string>>();
  const registerStatueName = (p: string, c: string) => {
    const pk = p.trim().toLowerCase();
    const ck = c.trim().toLowerCase();
    if (!pk || !ck) return;
    const m = statueNamesByProjNorm.get(pk) || new Map<string, string>();
    if (!m.has(ck)) m.set(ck, c.trim());
    statueNamesByProjNorm.set(pk, m);
  };
  let lowStockCount = 0;
  let totalMountedKg = 0;
  const stockDeltaByMat = new Map<string, number>();
  const isPlasticCode = (maVt: string, tenVt = "", loai = "", donVi = "") => {
    const ma = maVt.trim();
    if (/^LK[-_]/i.test(ma) || /linh\s*kiện/i.test(loai)) return false;
    return (
      /^NHUA/i.test(ma) ||
      /nhựa/i.test(tenVt) ||
      /nhựa/i.test(loai) ||
      donVi.trim().toLowerCase() === "kg"
    );
  };
  const bdRows = data["Biến động Kho"] || [];
  for (let i = 1; i < bdRows.length; i++) {
    const r = bdRows[i];
    const loaiPhieu = (r[3] || "").trim();
    const maVt = (r[4] || "").trim();
    const sl = parseViNumber(r[5]);
    const proj = (r[8] || "").trim();
    const ghiChu = (r[13] || "").trim();
    if (
      proj &&
      ["Xuất nhựa cho Dự án", "Nhập nhựa dự án"].includes(loaiPhieu)
    ) {
      plasticIssuedByProj.set(proj, (plasticIssuedByProj.get(proj) || 0) + sl);
    } else if (
      proj &&
      loaiPhieu === "Thu hồi / Hoàn trả" &&
      isPlasticCode(maVt)
    ) {
      plasticIssuedByProj.set(proj, (plasticIssuedByProj.get(proj) || 0) - sl);
    }
    if (proj && loaiPhieu === "Chia nhựa cho Cụm" && ghiChu) {
      registerStatueName(proj, ghiChu);
      const nk = `${proj.toLowerCase()}||${ghiChu.toLowerCase()}`;
      statueAllocByNormKey.set(nk, (statueAllocByNormKey.get(nk) || 0) + sl);
    }
    if (loaiPhieu === "Lấy nhựa lắp máy") {
      totalMountedKg += sl;
      if (proj && ghiChu) {
        const statuePart = (ghiChu.split("|")[1] || "").trim();
        if (statuePart) {
          registerStatueName(proj, statuePart);
          const nk = `${proj.toLowerCase()}||${statuePart.toLowerCase()}`;
          statueMountedByNormKey.set(nk, (statueMountedByNormKey.get(nk) || 0) + sl);
        }
      }
    }
    if (maVt) {
      if (INFLOW_TYPES.has(loaiPhieu)) {
        stockDeltaByMat.set(maVt, (stockDeltaByMat.get(maVt) || 0) + sl);
      } else if (OUTFLOW_TYPES.has(loaiPhieu)) {
        stockDeltaByMat.set(maVt, (stockDeltaByMat.get(maVt) || 0) - sl);
      }
    }
  }
  const warehouseItems: PlasticOverviewStats["warehouseItems"] = [];
  const seenPlasticCodes = new Set<string>();
  const kvtRows = data["Kho vật tư"] || [];
  for (let i = 1; i < kvtRows.length; i++) {
    const r = kvtRows[i];
    const ma = (r[0] || "").trim();
    if (!ma) continue;
    const tenVt = (r[1] || "").trim();
    const loai = (r[2] || "").trim();
    const donVi = (r[3] || "").trim();
    const dauKy = parseViNumber(r[5]);
    const dinhMuc = parseViNumber(r[4]);
    const ton = dauKy + (stockDeltaByMat.get(ma) || 0);
    if (dinhMuc > 0 && ton <= dinhMuc) lowStockCount++;
    if (isPlasticCode(ma, tenVt, loai, donVi)) {
      seenPlasticCodes.add(ma);
      warehouseItems.push({
        maVt: ma,
        tenVt,
        donVi: donVi || "Kg",
        tonKg: Number(ton.toFixed(2)),
      });
    }
  }
  for (const [ma, delta] of stockDeltaByMat.entries()) {
    if (seenPlasticCodes.has(ma) || !/^NHUA/i.test(ma)) continue;
    warehouseItems.push({
      maVt: ma,
      tenVt: ma,
      donVi: "Kg",
      tonKg: Number(delta.toFixed(2)),
    });
  }

  // 3. Per-project progress + per-cluster detail
  const projNamesSet = new Set<string>();
  const validProjectFiles = projectRows.filter(
    (p) => p.tenFile && p.trangThai !== "Yêu cầu dự án" && p.trangThai !== "Cắt chờ in"
  );
  for (const p of validProjectFiles) {
    if (p.duAn) projNamesSet.add(p.duAn);
  }
  for (const p of projectRows) {
    if (p.duAn && p.trangThai === "Chờ nhập file") projNamesSet.add(p.duAn);
  }

  const projects = Array.from(projNamesSet)
    .sort((a, b) => a.localeCompare(b, "vi"))
    .map((duAn) => {
      const files = validProjectFiles.filter((p) => p.duAn === duAn);
      const totalFiles = files.length;
      const htFiles = files.filter((p) => p.trangThai === "Hoàn thành").length;
      const bgFiles = files.filter((p) =>
        ["Chờ bàn giao", "Chờ Hậu kỳ nhận"].includes(p.trangThai)
      ).length;
      const ingFiles = files.filter((p) => p.trangThai === "Đang in").length;
      const waitFiles = Math.max(0, totalFiles - htFiles - bgFiles - ingFiles);

      const pRuns = runs.filter((r) => r.duAn === duAn);
      const mauDat = pRuns.filter((r) => ["Đạt", "Hoàn thành"].includes(r.trangThai)).length;
      const mauChoBG = pRuns.filter((r) =>
        ["Chờ bàn giao", "Chờ Hậu kỳ nhận", "Chờ Slicing duyệt trả về"].includes(
          r.trangThai
        )
      ).length;
      const mauLoi = pRuns.filter((r) => ["Không đạt", "Lỗi"].includes(r.trangThai)).length;

      const klDatKg =
        pRuns
          .filter((r) => ["Đạt", "Hoàn thành"].includes(r.trangThai))
          .reduce((s, r) => s + r.klTongGram, 0) / 1000;
      const klChoBgKg =
        pRuns
          .filter((r) =>
            ["Chờ bàn giao", "Chờ Hậu kỳ nhận", "Chờ Slicing duyệt trả về"].includes(
              r.trangThai
            )
          )
          .reduce((s, r) => s + r.klTongGram, 0) / 1000;
      const klLoiKg =
        pRuns
          .filter((r) => ["Không đạt", "Lỗi"].includes(r.trangThai))
          .reduce((s, r) => s + r.klTongGram, 0) / 1000;
      const klTongKg = klDatKg + klChoBgKg + klLoiKg;
      const nhuaCapKg = plasticIssuedByProj.get(duAn) || 0;

      const pctHtFile = totalFiles > 0 ? Math.round((100 * htFiles) / totalFiles) : 0;
      const pctBgFile = totalFiles > 0 ? Math.round((100 * bgFiles) / totalFiles) : 0;
      const pctIngFile = totalFiles > 0 ? Math.round((100 * ingFiles) / totalFiles) : 0;
      const pctWaitFile = Math.max(0, 100 - pctHtFile - pctBgFile - pctIngFile);

      const totalProjRuns = mauDat + mauChoBG + mauLoi;
      const pctLoiDA =
        totalProjRuns > 0 ? Math.round((100 * mauLoi) / totalProjRuns) : 0;
      const pctBgDA =
        totalProjRuns > 0 ? Math.round((100 * mauChoBG) / totalProjRuns) : 0;
      const pctDatDA =
        totalProjRuns > 0 ? Math.round((100 * mauDat) / totalProjRuns) : 0;

      const pctLoiKg = klTongKg > 0 ? Math.round((100 * klLoiKg) / klTongKg) : 0;
      const pctDatKg = klTongKg > 0 ? 100 - pctLoiKg : 0;

      // Per-Cụm chi tiết breakdown (AppSheet Báo cáo Cụm dự án + 8-metric statue summary)
      const normDuAn = duAn.trim().toLowerCase();
      const cumCanonicalMap = new Map<string, string>();
      for (const f of files) {
        const c = f.cumChiTiet.trim();
        if (c && !cumCanonicalMap.has(c.toLowerCase())) cumCanonicalMap.set(c.toLowerCase(), c);
      }
      for (const p of projectRows) {
        if (
          p.duAn.trim().toLowerCase() === normDuAn &&
          p.trangThai === "Chờ nhập file" &&
          p.cumChiTiet.trim()
        ) {
          const c = p.cumChiTiet.trim();
          if (!cumCanonicalMap.has(c.toLowerCase())) cumCanonicalMap.set(c.toLowerCase(), c);
        }
      }
      const extraFromBd = statueNamesByProjNorm.get(normDuAn);
      if (extraFromBd) {
        extraFromBd.forEach((orig, nk) => {
          if (!cumCanonicalMap.has(nk)) cumCanonicalMap.set(nk, orig);
        });
      }

      const cumNames = Array.from(cumCanonicalMap.values()).sort((a, b) =>
        a.localeCompare(b, "vi", { numeric: true })
      );
      const clusters: ProjectClusterRow[] = cumNames.map((cumChiTiet) => {
        const normCum = cumChiTiet.trim().toLowerCase();
        const cFiles = files.filter((f) => f.cumChiTiet.trim().toLowerCase() === normCum);
        const cRuns = pRuns.filter((r) => r.cumChiTiet.trim().toLowerCase() === normCum);
        const hasPlaceholder = projectRows.some(
          (p) =>
            p.duAn.trim().toLowerCase() === normDuAn &&
            p.cumChiTiet.trim().toLowerCase() === normCum &&
            (!p.tenFile || p.trangThai === "Chờ nhập file")
        );
        const cHt = cFiles.filter((f) => f.trangThai === "Hoàn thành").length;
        const cBg = cFiles.filter((f) =>
          ["Chờ bàn giao", "Chờ Hậu kỳ nhận"].includes(f.trangThai)
        ).length;
        const cIng = cFiles.filter((f) => f.trangThai === "Đang in").length;
        const cWait = Math.max(0, cFiles.length - cHt - cBg - cIng);
        const cTotalRuns = cRuns.filter((r) =>
          [
            "Đạt",
            "Hoàn thành",
            "Chờ bàn giao",
            "Chờ Hậu kỳ nhận",
            "Chờ Slicing duyệt trả về",
            "Không đạt",
            "Lỗi",
          ].includes(r.trangThai)
        ).length;
        const cErrRuns = cRuns.filter((r) =>
          ["Không đạt", "Lỗi"].includes(r.trangThai)
        ).length;

        const klSliceGram = Number(
          cFiles.reduce((s, f) => s + (f.klSliceGram || 0), 0).toFixed(1)
        );
        const klSliceKg = Number((klSliceGram / 1000).toFixed(2));
        const nhuaGiaoKg = Number(
          (statueAllocByNormKey.get(`${normDuAn}||${normCum}`) || 0).toFixed(2)
        );
        const nhuaDaLapKg = Number(
          (statueMountedByNormKey.get(`${normDuAn}||${normCum}`) || 0).toFixed(2)
        );
        const klDatHoanThanhKg = Number(
          (
            cRuns
              .filter((r) => ["Đạt", "Hoàn thành"].includes(r.trangThai))
              .reduce((s, r) => s + r.klTongGram, 0) / 1000
          ).toFixed(2)
        );
        const klChoBgKg = Number(
          (
            cRuns
              .filter((r) =>
                ["Chờ bàn giao", "Chờ Hậu kỳ nhận", "Chờ Slicing duyệt trả về"].includes(
                  r.trangThai
                )
              )
              .reduce((s, r) => s + r.klTongGram, 0) / 1000
          ).toFixed(2)
        );
        const klDatKg = Number((klDatHoanThanhKg + klChoBgKg).toFixed(2));
        const klLoiKg = Number(
          (
            cRuns
              .filter((r) => ["Không đạt", "Lỗi"].includes(r.trangThai))
              .reduce((s, r) => s + r.klTongGram, 0) / 1000
          ).toFixed(2)
        );
        const nhuaConThuaKg =
          nhuaGiaoKg > 0
            ? Number((nhuaGiaoKg - (klLoiKg + klDatKg)).toFixed(2))
            : 0;

        return {
          duAn,
          cumChiTiet,
          isAwaitingFiles: cFiles.length === 0 && hasPlaceholder,
          klSliceGram,
          klSliceKg,
          nhuaGiaoKg,
          nhuaDaLapKg,
          totalFiles: cFiles.length,
          htFiles: cHt,
          bgFiles: cBg,
          ingFiles: cIng,
          waitFiles: cWait,
          pctHt: cFiles.length > 0 ? Math.round((100 * cHt) / cFiles.length) : 0,
          totalRuns: cTotalRuns,
          errorRuns: cErrRuns,
          pctLoi: cTotalRuns > 0 ? Math.round((100 * cErrRuns) / cTotalRuns) : 0,
          klLoiKg,
          klDatKg,
          klDatHoanThanhKg,
          klChoBgKg,
          nhuaConThuaKg,
        };
      });

      return {
        duAn,
        totalFiles,
        htFiles,
        bgFiles,
        ingFiles,
        waitFiles,
        pctHtFile,
        pctBgFile,
        pctIngFile,
        pctWaitFile,
        mauDat,
        mauChoBG,
        mauLoi,
        pctLoiDA,
        pctBgDA,
        pctDatDA,
        klDatKg: Number(klDatKg.toFixed(2)),
        klChoBgKg: Number(klChoBgKg.toFixed(2)),
        klLoiKg: Number(klLoiKg.toFixed(2)),
        klTongKg: Number(klTongKg.toFixed(2)),
        klDatBgKg: Number((klDatKg + klChoBgKg).toFixed(2)),
        pctLoiKg,
        pctDatKg,
        nhuaCapKg: Number(nhuaCapKg.toFixed(2)),
        nhuaConKg:
          nhuaCapKg > 0 ? Number((nhuaCapKg - klTongKg).toFixed(2)) : 0,
        clusters,
      };
    });

  // 4. Factory totals
  const factoryFileTotals = {
    hoanThanh: validProjectFiles.filter((p) => p.trangThai === "Hoàn thành").length,
    dangIn: validProjectFiles.filter((p) => p.trangThai === "Đang in").length,
    choBanGiao: validProjectFiles.filter((p) =>
      ["Chờ bàn giao", "Chờ Hậu kỳ nhận", "Chờ Slicing duyệt trả về"].includes(
        p.trangThai
      )
    ).length,
    chuaIn: validProjectFiles.filter((p) =>
      ["Chờ in", "Chờ in lại (Bỏ)", "Chờ cắt", "Đã cắt", "Chưa hoàn thành"].includes(
        p.trangThai
      )
    ).length,
    choCat: validProjectFiles.filter((p) => p.trangThai === "Chờ cắt").length,
  };

  // 5. Cluster Overview (Tổng quan Cụm parity)
  const clusterOverview: ClusterOverviewRow[] = CLUSTER_TABS.map((cum) => {
    const cm = machines.filter((m) => m.cum === cum);
    const totalRuns = cm.reduce((s, m) => s + m.totalRuns, 0);
    const errorRuns = cm.reduce((s, m) => s + m.errorRuns, 0);
    const topMachine = [...cm]
      .filter((m) => m.errorRuns > 0)
      .sort((a, b) => b.errorRuns - a.errorRuns)[0];
    return {
      cum,
      total: cm.length,
      printing: cm.filter((m) => m.status === "Đang in").length,
      idle: cm.filter((m) => m.status === "Rảnh").length,
      error: cm.filter((m) => m.status === "Lỗi" || m.status === "Đang sửa").length,
      maintenance: cm.filter((m) => m.status === "Bảo trì").length,
      totalRuns,
      errorRuns,
      pctLoi: totalRuns > 0 ? Math.round((100 * errorRuns) / totalRuns) : 0,
      topErrorMachine: topMachine
        ? `${topMachine.qrCode} (${topMachine.errorRuns} lỗi)`
        : "—",
    };
  });

  // 6. Error Group Stats (Báo cáo Nhóm lỗi parity)
  const errRuns = runs.filter((r) => ["Không đạt", "Lỗi"].includes(r.trangThai));
  const errGroupMap = new Map<string, { total: number; byCluster: Record<ClusterTab, number> }>();
  for (const r of errRuns) {
    const grp = r.nhomLoi || "Khác";
    const entry = errGroupMap.get(grp) || {
      total: 0,
      byCluster: {
        "Cụm A": 0,
        "Cụm B": 0,
        "Cụm C": 0,
        "Cụm D": 0,
        "Cụm E": 0,
        IEMAI: 0,
      },
    };
    entry.total += 1;
    entry.byCluster[r.tab] = (entry.byCluster[r.tab] || 0) + 1;
    errGroupMap.set(grp, entry);
  }
  const totalErrCount = errRuns.length;
  const errorGroups: ErrorGroupRow[] = Array.from(errGroupMap.entries())
    .map(([nhomLoi, info]) => ({
      nhomLoi,
      total: info.total,
      pct: totalErrCount > 0 ? Math.round((100 * info.total) / totalErrCount) : 0,
      byCluster: info.byCluster,
    }))
    .sort((a, b) => b.total - a.total);

  const openErrorsCount = snapshot.errorRows.filter(
    (e) => !e.isMaintenance && !RESOLVED_ERROR_STATES.has(e.trangThaiXuLy)
  ).length;

  const openMaintenanceCount = snapshot.errorRows.filter(
    (e) => e.isMaintenance && !RESOLVED_ERROR_STATES.has(e.trangThaiXuLy)
  ).length;

  const reprintCount = Math.max(0, (data["Yêu cầu In bù"] || []).length - 1);

  const totalsKg = {
    datKg: Number(projects.reduce((s, p) => s + p.klDatKg, 0).toFixed(2)),
    choBgKg: Number(projects.reduce((s, p) => s + p.klChoBgKg, 0).toFixed(2)),
    loiKg: Number(projects.reduce((s, p) => s + p.klLoiKg, 0).toFixed(2)),
    tongKg: Number(projects.reduce((s, p) => s + p.klTongKg, 0).toFixed(2)),
  };
  const warehouseRemainingKg = Number(
    warehouseItems.reduce((s, item) => s + item.tonKg, 0).toFixed(2)
  );
  const totalIssuedToProjectsKg = Number(
    Array.from(plasticIssuedByProj.values())
      .reduce((s, v) => s + v, 0)
      .toFixed(2)
  );
  const totalWeighedUsedKg = totalsKg.tongKg;
  const projectsRemainingKg = Number(
    projects
      .reduce((s, p) => s + (p.nhuaCapKg > 0 ? Math.max(0, p.nhuaConKg) : 0), 0)
      .toFixed(2)
  );
  const factoryTotalRemainingKg = Number(
    (warehouseRemainingKg + projectsRemainingKg).toFixed(2)
  );
  const totalWarehouseSupplyKg = Number(
    (warehouseRemainingKg + totalIssuedToProjectsKg).toFixed(2)
  );
  const plasticOverview: PlasticOverviewStats = {
    warehouseRemainingKg,
    projectsRemainingKg,
    factoryTotalRemainingKg,
    totalWarehouseSupplyKg,
    totalIssuedToProjectsKg,
    totalWeighedUsedKg,
    totalMountedKg: Number(totalMountedKg.toFixed(2)),
    warehouseItems,
  };

  return {
    machineCounts,
    projects,
    factoryFileTotals,
    clusterOverview,
    errorGroups,
    openErrorsCount,
    openMaintenanceCount,
    lowStockCount,
    reprintCount,
    totalsKg,
    plasticOverview,
  };
}

export function buildPrintOptionsByCluster(
  snapshot: Awaited<ReturnType<typeof loadFactorySnapshot>>,
  teamCtx?: UserTeamContext
): Record<ClusterTab, PrintOptionsTree> {
  const { projectRows, runs, data } = snapshot;
  const allocRows = parseAllocationRows(data["Phân bổ Cụm máy"] || []);
  const allocRowMap = new Map(
    allocRows.map((a) => [`${a.duAn} | ${a.cumChiTiet}`, a])
  );

  const blockedKeys = new Set<string>();
  for (const r of runs) {
    if (
      [
        "Đang in",
        "Chờ bàn giao",
        "Chờ Hậu kỳ nhận",
        "Chờ Slicing duyệt trả về",
        "Hoàn thành",
        "Đạt",
      ].includes(r.trangThai)
    ) {
      blockedKeys.add(`${r.duAn} | ${r.cumChiTiet} | ${r.tenFile}`);
    }
  }

  const readyStatuses = new Set([
    "Đã cắt",
    "Chờ in lại (Bỏ)",
    "Chờ in",
    "Chưa hoàn thành",
  ]);

  const byCluster: Record<ClusterTab, PrintOptionsTree> = {
    "Cụm A": {},
    "Cụm B": {},
    "Cụm C": {},
    "Cụm D": {},
    "Cụm E": {},
    IEMAI: {},
  };

  for (const p of projectRows) {
    if (!p.duAn || !p.cumChiTiet || !p.tenFile) continue;
    if (!readyStatuses.has(p.trangThai)) continue;
    if (blockedKeys.has(`${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`)) continue;

    const priority =
      p.trangThai === "Đã cắt" ? 1 : p.trangThai === "Chờ in lại (Bỏ)" ? 2 : 3;
    const allocRow = allocRowMap.get(`${p.duAn} | ${p.cumChiTiet}`);
    if (teamCtx && !canUserOperateStatue(teamCtx, allocRow).ok) {
      continue;
    }

    for (const clusterTab of CLUSTER_TABS) {
      if (teamCtx && !canUserAccessCluster(teamCtx, clusterTab).ok) continue;
      if (
        allocRow &&
        allocRow.allowedClusters.length > 0 &&
        !allocRow.allowedClusters.includes(clusterTab)
      ) {
        continue;
      }
      const tree = byCluster[clusterTab];
      if (!tree[p.duAn]) tree[p.duAn] = {};
      if (!tree[p.duAn][p.cumChiTiet]) tree[p.duAn][p.cumChiTiet] = [];
      tree[p.duAn][p.cumChiTiet].push({
        tenFile: p.tenFile,
        trangThai: p.trangThai,
        priority,
      });
    }
  }

  for (const clusterTab of CLUSTER_TABS) {
    const tree = byCluster[clusterTab];
    for (const da of Object.keys(tree)) {
      for (const cum of Object.keys(tree[da])) {
        tree[da][cum].sort((a, b) =>
          a.priority !== b.priority
            ? a.priority - b.priority
            : a.tenFile.localeCompare(b.tenFile, "vi")
        );
      }
    }
  }

  return byCluster;
}

export async function buildFactoryBootstrap(
  user: { maNv: string; tenNv: string; vaiTro: string },
  bypassCache = false
) {
  const [snapshot, teams, aiCfg] = await Promise.all([
    loadFactorySnapshot(bypassCache, ["Tài khoản Web", "Nhân viên"]),
    loadTeamsSafe(bypassCache),
    getAiConfig(bypassCache),
  ]);
  const webRows = snapshot.data["Tài khoản Web"] || [];
  const teamContext = buildUserTeamContext(user, webRows, teams);
  const postProcessTeams = teamContext.isBoss || teamContext.isPostProcessHead || teamContext.isPostProcessLead || teamContext.isPostProcessMember
    ? await loadPostProcessTeams(bypassCache)
    : [];
  teamContext.postProcessTeamIds = getPostProcessTeamIds(teamContext, postProcessTeams);
  const stats = computeDashboardStats(snapshot);
  const printOptionsByCluster = buildPrintOptionsByCluster(snapshot, teamContext);

  const photosByFull = new Map<string, StagePhoto[]>();
  const photosByFile = new Map<string, StagePhoto[]>();
  const pushStagePhoto = (
    map: Map<string, StagePhoto[]>,
    key: string,
    photo: StagePhoto
  ) => {
    if (!photo.url) return;
    const arr = map.get(key) || [];
    if (!arr.some((x) => x.url === photo.url)) {
      arr.push(photo);
      map.set(key, arr);
    }
  };

  for (let i = snapshot.runs.length - 1; i >= 0; i--) {
    const r = snapshot.runs[i];
    if (!r.duAn || !r.tenFile) continue;
    if (!r.anhMau && !r.anhBienBan) continue;

    let stage: PhotoStage = "done";
    let lblMau = "In xong";
    let lblBb = "Biên bản";
    if (r.trangThai === "Chờ bàn giao") {
      stage = "handover";
      lblMau = "Bàn giao";
      lblBb = "Biên bản BG";
    } else if (r.trangThai === "Lỗi" || r.trangThai === "Không đạt") {
      stage = "error";
      lblMau = "Ảnh lỗi";
      lblBb = "BB lỗi";
    }

    const fullKey = `${r.duAn} | ${r.cumChiTiet} | ${r.tenFile}`;
    const fileKey = `${r.duAn} | ${r.tenFile}`;
    if (r.anhMau) {
      if (r.cumChiTiet) pushStagePhoto(photosByFull, fullKey, { url: r.anhMau, label: lblMau, stage });
      pushStagePhoto(photosByFile, fileKey, { url: r.anhMau, label: lblMau, stage });
    }
    if (r.anhBienBan) {
      if (r.cumChiTiet) pushStagePhoto(photosByFull, fullKey, { url: r.anhBienBan, label: lblBb, stage });
      pushStagePhoto(photosByFile, fileKey, { url: r.anhBienBan, label: lblBb, stage });
    }
  }

  for (let i = snapshot.errorRows.length - 1; i >= 0; i--) {
    const e = snapshot.errorRows[i];
    if (!e.duAn || !e.tenFile) continue;
    const fullKey = `${e.duAn} | ${e.cumChiTiet} | ${e.tenFile}`;
    const fileKey = `${e.duAn} | ${e.tenFile}`;
    if (e.anhLoi) {
      if (e.cumChiTiet) pushStagePhoto(photosByFull, fullKey, { url: e.anhLoi, label: "Ảnh lỗi", stage: "error" });
      pushStagePhoto(photosByFile, fileKey, { url: e.anhLoi, label: "Ảnh lỗi", stage: "error" });
    }
    if (e.anhMau) {
      if (e.cumChiTiet) pushStagePhoto(photosByFull, fullKey, { url: e.anhMau, label: "Mẫu lỗi", stage: "error" });
      pushStagePhoto(photosByFile, fileKey, { url: e.anhMau, label: "Mẫu lỗi", stage: "error" });
    }
    if (e.anhBienBan) {
      if (e.cumChiTiet) pushStagePhoto(photosByFull, fullKey, { url: e.anhBienBan, label: "BB lỗi", stage: "error" });
      pushStagePhoto(photosByFile, fileKey, { url: e.anhBienBan, label: "BB lỗi", stage: "error" });
    }
  }

  const handoverStatuses = new Set([
    "Chờ bàn giao",
    "Chờ Hậu kỳ nhận",
    "Chờ Slicing duyệt trả về",
  ]);
  const handoverItems = snapshot.runs
    .filter((r) => handoverStatuses.has(r.trangThai))
    .map((r) => ({
      tab: r.tab,
      rowNum: r.rowNum,
      id: r.id,
      tenMay: r.tenMay,
      duAn: r.duAn,
      cumChiTiet: r.cumChiTiet,
      tenFile: r.tenFile,
      klTongGram: r.klTongGram,
      nvCapNhat: r.nvCapNhat || r.tenNv,
      capNhatLuc: r.capNhatLuc || `${r.ngay} ${r.gio}`,
      anhMau: r.anhMau,
      anhBienBan: r.anhBienBan,
      trangThai: r.trangThai,
      phuongAn: r.phuongAn,
      chieuCaoCat: r.chieuCaoCat,
      tinhTrangLoi: r.tinhTrangLoi,
      nguoiTraVe: r.nhomLoi === "Hậu kỳ trả về" ? r.nvCapNhat : "",
    }))
    .sort((a, b) => a.duAn.localeCompare(b.duAn, "vi"));

  const ybRows = snapshot.data["Yêu cầu In bù"] || [];
  const projByKey = new Map(
    snapshot.projectRows.map((p) => [`${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`, p])
  );
  const reprintRequests = [];
  for (let i = 1; i < ybRows.length; i++) {
    const r = ybRows[i];
    if (!r || !r[0]) continue;
    const duAn = (r[2] || "").trim();
    const cumChiTiet = (r[3] || "").trim();
    const tenFileInBu = (r[6] || "").trim();
    const projMatch = projByKey.get(`${duAn} | ${cumChiTiet} | ${tenFileInBu}`);
    const klKg =
      snapshot.runs
        .filter(
          (run) =>
            run.duAn === duAn &&
            run.cumChiTiet === cumChiTiet &&
            run.tenFile === tenFileInBu
        )
        .reduce((s, x) => s + x.klTongGram, 0) / 1000;

    reprintRequests.push({
      id: (r[0] || "").trim(),
      thoiGian: (r[1] || "").trim(),
      duAn,
      cumChiTiet,
      tenFileGoc: (r[4] || "").trim(),
      lanBu: Number(r[5] || 1),
      tenFileInBu,
      nguyenNhan: (r[7] || "").trim(),
      trachNhiem: (r[8] || "").trim(),
      phuongAn: (r[9] || "").trim(),
      thuHoiMau: (r[10] || "").trim(),
      nguoiHauKy: (r[11] || "").trim(),
      anhMinhChung: resolveImageUrl((r[12] || "").trim(), "Yêu cầu In bù"),
      ghiChu: (r[13] || "").trim(),
      nguoiDuyet: (r[14] || "").trim(),
      trangThaiLive: projMatch?.trangThai || "Chưa tạo",
      klKg: Number(klKg.toFixed(2)),
    });
  }
  reprintRequests.reverse();

  const completedFiles = snapshot.projectRows
    .filter(
      (p) =>
        p.trangThai === "Hoàn thành" && p.tenFile && !p.tenFile.includes(" (Bù ")
    )
    .map((p) => ({
      duAn: p.duAn,
      cumChiTiet: p.cumChiTiet,
      tenFile: p.tenFile,
    }));

  const slicingItems = snapshot.projectRows
    .filter((p) => p.trangThai === "Chờ cắt")
    .map((p) => {
      const targetName = p.fileBiLoiGoc || p.tenFile;
      const errPhotos =
        photosByFull.get(`${p.duAn} | ${p.cumChiTiet} | ${targetName}`) ||
        photosByFile.get(`${p.duAn} | ${targetName}`) ||
        [];
      return {
        rowNum: p.rowNum,
        duAn: p.duAn,
        cumChiTiet: p.cumChiTiet,
        tenFile: p.tenFile,
        chieuCaoCat: p.chieuCaoCat,
        fileBiLoiGoc: p.fileBiLoiGoc,
        nvCat: p.nvCat,
        loiLuc: p.loiLuc,
        ghiChu: p.ghiChu,
        anhFileCat: p.anhFileCat,
        anhLoi: errPhotos[0]?.url || "",
      };
    });

  // Inventory & Plastic Tracking (Daily coils + Project Pool + Per-statue Balance)
  const kvtRows = snapshot.data["Kho vật tư"] || [];
  const bdRows = snapshot.data["Biến động Kho"] || [];
  const deltaMap = new Map<string, number>();
  const transactions = [];

  const dailyCoilsMap = new Map<string, DailyPlasticDay>();
  const projectPoolMap = new Map<
    string,
    { issued: number; allocated: number }
  >();
  const clusterAllocMap = new Map<
    string,
    { duAn: string; cumChiTiet: string; allocatedKg: number; lastAllocatedAt: string }
  >();
  const mountedByCluster = new Map<
    string,
    { duAn: string; cumChiTiet: string; kg: number; count: number; lastAt: string }
  >();

  for (let i = 1; i < bdRows.length; i++) {
    const r = bdRows[i];
    if (!r || !r[0]) continue;
    const id = (r[0] || "").trim();
    const rawNgay = (r[1] || "").trim();
    const ngayMatch = /^(\d{1,2}\/\d{1,2}\/\d{2,4})/.exec(rawNgay);
    const ngay = ngayMatch ? ngayMatch[1] : rawNgay;
    const gio = (r[2] || "").trim();
    const loaiPhieu = (r[3] || "").trim();
    const maVt = (r[4] || "").trim();
    const sl = parseViNumber(r[5]);
    const doiTuong = (r[8] || "").trim();
    const nguoiLap = (r[11] || "").trim();
    const anhChungTu = resolveImageUrl((r[12] || "").trim(), "Biến động Kho");
    const ghiChu = (r[13] || "").trim();

    if (maVt) {
      if (INFLOW_TYPES.has(loaiPhieu)) {
        deltaMap.set(maVt, (deltaMap.get(maVt) || 0) + sl);
      } else if (OUTFLOW_TYPES.has(loaiPhieu)) {
        deltaMap.set(maVt, (deltaMap.get(maVt) || 0) - sl);
      }
    }

    if (loaiPhieu === "Lấy nhựa lắp máy" && ngay) {
      const parts = ghiChu.split("|").map((s) => s.trim());
      const mayIn = parts[0] || "";
      const cumChiTiet = parts[1] || "";
      const cumMay = mayIn ? clusterTabFromMachine(mayIn) : "Khác";
      const workDay =
        resolveWorkDayAndShift({ date: ngay, time: gio }).workDate || ngay;
      const existing = dailyCoilsMap.get(workDay) || {
        ngay: workDay,
        sortKey: parseDateTimeMs(workDay),
        totalCoils: 0,
        count: 0,
        byCluster: {},
        byProject: {},
        items: [],
      };
      existing.totalCoils = Number((existing.totalCoils + sl).toFixed(2));
      existing.count += 1;
      existing.byCluster[cumMay] = Number(
        ((existing.byCluster[cumMay] || 0) + sl).toFixed(2)
      );
      if (doiTuong) {
        existing.byProject[doiTuong] = Number(
          ((existing.byProject[doiTuong] || 0) + sl).toFixed(2)
        );
      }
      existing.items.push({
        id,
        gio: gio ? `${ngay.slice(0, 5)} ${gio}` : "",
        duAn: doiTuong,
        cumChiTiet,
        mayIn,
        cumMay,
        soCuon: sl,
        nguoiLap,
        anhChungTu,
      });
      dailyCoilsMap.set(workDay, existing);

      if (doiTuong && cumChiTiet) {
        const key = `${doiTuong} | ${cumChiTiet}`;
        const mnt = mountedByCluster.get(key) || {
          duAn: doiTuong,
          cumChiTiet,
          kg: 0,
          count: 0,
          lastAt: "",
        };
        mnt.kg += sl;
        mnt.count += 1;
        mnt.lastAt = `${ngay} ${gio}`.trim();
        mountedByCluster.set(key, mnt);
      }
    }

    if (
      (loaiPhieu === "Xuất nhựa cho Dự án" || loaiPhieu === "Nhập nhựa dự án") &&
      doiTuong
    ) {
      const pPool = projectPoolMap.get(doiTuong) || { issued: 0, allocated: 0 };
      pPool.issued += sl;
      projectPoolMap.set(doiTuong, pPool);
    }

    if (loaiPhieu === "Chia nhựa cho Cụm" && doiTuong) {
      const pPool = projectPoolMap.get(doiTuong) || { issued: 0, allocated: 0 };
      pPool.allocated += sl;
      projectPoolMap.set(doiTuong, pPool);

      const cumChiTiet = ghiChu;
      if (cumChiTiet) {
        const key = `${doiTuong} | ${cumChiTiet}`;
        const cAlloc = clusterAllocMap.get(key) || {
          duAn: doiTuong,
          cumChiTiet,
          allocatedKg: 0,
          lastAllocatedAt: "",
        };
        cAlloc.allocatedKg += sl;
        cAlloc.lastAllocatedAt = `${ngay} ${gio}`.trim();
        clusterAllocMap.set(key, cAlloc);
      }
    }

    transactions.push({
      id,
      ngay,
      gio,
      loaiPhieu,
      maVt,
      soLuong: sl,
      doiTuong,
      nguoiLap,
      anhChungTu,
      ghiChu,
    });
  }

  const dailyPlasticDays: DailyPlasticDay[] = Array.from(dailyCoilsMap.values())
    .map((d) => ({
      ...d,
      items: [...d.items].reverse(),
    }))
    .sort((a, b) => b.sortKey - a.sortKey)
    .slice(0, 45);

  const projectPlasticPools: ProjectPlasticPool[] = Array.from(
    projectPoolMap.entries()
  )
    .map(([duAn, p]) => ({
      duAn,
      issuedToProjectKg: Number(p.issued.toFixed(2)),
      allocatedToClustersKg: Number(p.allocated.toFixed(2)),
      unallocatedKg: Number((p.issued - p.allocated).toFixed(2)),
    }))
    .sort((a, b) => a.duAn.localeCompare(b.duAn, "vi"));

  // Sum print usage per (duAn | cumChiTiet)
  const usageByCluster = new Map<string, { goodG: number; errorG: number }>();
  for (const run of snapshot.runs) {
    if (!run.duAn || !run.cumChiTiet) continue;
    const isGood =
      run.trangThai === "Hoàn thành" ||
      run.trangThai === "Đạt" ||
      run.trangThai === "Chờ bàn giao";
    const isError = run.trangThai === "Lỗi" || run.trangThai === "Không đạt";
    if (!isGood && !isError) continue;
    const k = `${run.duAn} | ${run.cumChiTiet}`;
    const u = usageByCluster.get(k) || { goodG: 0, errorG: 0 };
    if (isGood) u.goodG += run.klTongGram || 0;
    else u.errorG += run.klTongGram || 0;
    usageByCluster.set(k, u);
  }

  const allClusterKeys = Array.from(clusterAllocMap.keys());

  const clusterPlasticBalances: ClusterPlasticBalance[] = allClusterKeys
    .map((k) => {
      const alloc = clusterAllocMap.get(k);
      const mnt = mountedByCluster.get(k);
      const u = usageByCluster.get(k) || { goodG: 0, errorG: 0 };
      const duAn = alloc?.duAn || mnt?.duAn || "";
      const cumChiTiet = alloc?.cumChiTiet || mnt?.cumChiTiet || "";
      const allocatedKg = Number((alloc?.allocatedKg || 0).toFixed(2));
      const mountedKg = Number((mnt?.kg || 0).toFixed(2));
      const mountedCount = mnt?.count || 0;
      const usedGoodKg = Number((u.goodG / 1000).toFixed(2));
      const usedErrorKg = Number((u.errorG / 1000).toFixed(2));
      const usedTotalKg = Number((usedGoodKg + usedErrorKg).toFixed(2));
      const remainingKg = Number((allocatedKg - mountedKg).toFixed(2));
      const remainingByWeighKg = Number((allocatedKg - usedTotalKg).toFixed(2));
      const deltaMountedVsUsedKg = Number((mountedKg - usedTotalKg).toFixed(2));
      const pctUsed =
        allocatedKg > 0
          ? Math.round(((mountedKg > 0 ? mountedKg : usedTotalKg) * 100) / allocatedKg)
          : 0;
      return {
        duAn,
        cumChiTiet,
        allocatedKg,
        mountedKg,
        mountedCount,
        usedGoodKg,
        usedErrorKg,
        usedTotalKg,
        remainingKg,
        remainingByWeighKg,
        deltaMountedVsUsedKg,
        pctUsed,
        lastAllocatedAt: alloc?.lastAllocatedAt || mnt?.lastAt || "",
      };
    })
    .sort((a, b) => {
      const daCmp = a.duAn.localeCompare(b.duAn, "vi");
      if (daCmp !== 0) return daCmp;
      return a.cumChiTiet.localeCompare(b.cumChiTiet, "vi", { numeric: true });
    });
  const materials = [];
  for (let i = 1; i < kvtRows.length; i++) {
    const r = kvtRows[i];
    const ma = (r[0] || "").trim();
    if (!ma) continue;
    const dauKy = parseViNumber(r[5]);
    const dinhMuc = parseViNumber(r[4]);
    const ton = dauKy + (deltaMap.get(ma) || 0);
    materials.push({
      maVt: ma,
      tenVt: (r[1] || "").trim(),
      loai: (r[2] || "").trim(),
      donVi: (r[3] || "").trim(),
      dinhMuc,
      tonSoSach: Number(ton.toFixed(2)),
      sapHet: dinhMuc > 0 && ton <= dinhMuc,
    });
  }

  // Accounts
  const nvRows = snapshot.data["Nhân viên"] || [];
  const teamNamesForMa = (ma: string, fallbackCol: string) => {
    const fromTeams = teams
      .filter((t) => t.memberMaNvs.includes(ma) || t.slicerMaNv === ma)
      .map((t) => t.tenTo);
    if (fromTeams.length > 0) return fromTeams.join(", ");
    return fallbackCol;
  };
  const accounts = [];
  for (let i = 1; i < webRows.length; i++) {
    const r = webRows[i];
    if (!r || !r[0]) continue;
    const ma = (r[0] || "").trim();
    accounts.push({
      rowNum: i + 1,
      fullAccess: hasFullAccessGrant(r),
      maNv: ma,
      tenNv: (r[1] || "").trim(),
      vaiTro: (r[2] || "").trim(),
      trangThai: (r[4] || "").trim(),
      ngayTao: (r[5] || "").trim(),
      nguoiDuyet: (r[6] || "").trim(),
      ghiChu: (r[7] || "").trim(),
      toDoi: teamNamesForMa(ma, (r[8] || "").trim()),
    });
  }
  const webIdSet = new Set(accounts.map((a) => a.maNv));
  const unactivatedStaff = [];
  for (let i = 1; i < nvRows.length; i++) {
    const r = nvRows[i];
    const ma = (r[0] || "").trim();
    if (!ma || webIdSet.has(ma)) continue;
    unactivatedStaff.push({
      maNv: ma,
      tenNv: (r[1] || "").trim(),
      vaiTro: (r[3] || "").trim(),
      toDoi: teamNamesForMa(ma, (r[5] || "").trim()),
    });
  }

  const activeRunByFull = new Map<string, { tenNv: string; startedAt: string }>();
  const activeRunByFile = new Map<string, { tenNv: string; startedAt: string }>();
  for (const r of snapshot.runs) {
    if (r.trangThai !== "Đang in") continue;
    const info = {
      tenNv: r.tenNv,
      startedAt: [r.ngay, r.gio].filter(Boolean).join(" "),
    };
    if (r.duAn && r.tenFile) {
      if (r.cumChiTiet) {
        activeRunByFull.set(`${r.duAn} | ${r.cumChiTiet} | ${r.tenFile}`, info);
      }
      activeRunByFile.set(`${r.duAn} | ${r.tenFile}`, info);
    }
  }

  const projectFiles = snapshot.projectRows
    .filter(
      (p) =>
        (p.tenFile || (p.duAn && p.trangThai === "Chờ nhập file")) &&
        p.trangThai !== "Yêu cầu dự án" &&
        p.trangThai !== "Cắt chờ in"
    )
    .map((p) => {
      const exact = photosByFull.get(`${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`) || [];
      const fallback = photosByFile.get(`${p.duAn} | ${p.tenFile}`) || [];
      const combined: StagePhoto[] = [];
      const seenUrl = new Set<string>();
      for (const ph of [...exact, ...fallback]) {
        if (!seenUrl.has(ph.url)) {
          seenUrl.add(ph.url);
          combined.push(ph);
        }
      }
      if (p.anhFileCat && !seenUrl.has(p.anhFileCat)) {
        seenUrl.add(p.anhFileCat);
        combined.push({ url: p.anhFileCat, label: "Ảnh cắt", stage: "cut" });
      }
      const activeRun =
        p.trangThai === "Đang in"
          ? activeRunByFull.get(`${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`) ||
            activeRunByFile.get(`${p.duAn} | ${p.tenFile}`)
          : undefined;
      return {
        ...p,
        anhMau: combined[0]?.url || "",
        anhBienBan: combined[1]?.url || "",
        photos: combined,
        nvDangIn: activeRun?.tenNv || "",
        batDauInLuc: activeRun?.startedAt || p.batDauIn || "",
      };
    });
  const projectNames = Array.from(
    new Set(snapshot.projectRows.map((p) => p.duAn).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "vi"));
  const allocations = parseAllocationRows(snapshot.data["Phân bổ Cụm máy"] || []);
  const vnNow = getVnNowParts();

  const receivedSeen = new Set<string>();
  const completedProjKeys = new Set(
    snapshot.projectRows
      .filter((p) => p.trangThai === "Hoàn thành" && p.tenFile)
      .map(
        (p) =>
          `${p.duAn.trim().toLowerCase()}||${p.cumChiTiet
            .trim()
            .toLowerCase()}||${p.tenFile.trim().toLowerCase()}`
      )
  );
  const receivedHandoverItems = [];
  for (let i = snapshot.runs.length - 1; i >= 0; i--) {
    const r = snapshot.runs[i];
    if (r.trangThai !== "Hoàn thành" && r.trangThai !== "Đạt") continue;
    const k = `${r.duAn.trim().toLowerCase()}||${r.cumChiTiet
      .trim()
      .toLowerCase()}||${r.tenFile.trim().toLowerCase()}`;
    if (!completedProjKeys.has(k) || receivedSeen.has(k)) continue;
    receivedSeen.add(k);
    receivedHandoverItems.push({
      tab: r.tab,
      rowNum: r.rowNum,
      id: r.id,
      tenMay: r.tenMay,
      duAn: r.duAn,
      cumChiTiet: r.cumChiTiet,
      tenFile: r.tenFile,
      klTongGram: r.klTongGram,
      nvCapNhat: r.nvCapNhat || r.tenNv,
      capNhatLuc: r.capNhatLuc || `${r.ngay} ${r.gio}`,
      anhMau: r.anhMau,
      anhBienBan: r.anhBienBan,
      trangThai: "Hoàn thành",
    });
  }

  const isRestrictedHauKy = Boolean(
    (teamContext.isPostProcessLead || teamContext.isPostProcessHead || teamContext.isPostProcessMember) && !teamContext.isBoss
  );
  if (isRestrictedHauKy) {
    const isHead = Boolean(teamContext.isPostProcessHead && !teamContext.isLocked);
    const assignedAllocations = allocations.filter((a) => {
      if (isHead) return true;
      if (teamContext.isPostProcessMember) {
        return Boolean(a.hauKyTeamId && teamContext.postProcessTeamIds?.includes(a.hauKyTeamId));
      }
      return canHauKyAccessStatue(teamContext, a).ok;
    });
    const assignedKeys = new Set(
      assignedAllocations.map(
        (a) =>
          `${a.duAn.trim().toLowerCase()}||${a.cumChiTiet
            .trim()
            .toLowerCase()}`
      )
    );
    const isAssigned = (duAn: string, cumChiTiet: string) =>
      assignedKeys.has(
        `${duAn.trim().toLowerCase()}||${cumChiTiet.trim().toLowerCase()}`
      );

    const scopedProjectFiles = projectFiles
      .filter((pf) => isHead || isAssigned(pf.duAn, pf.cumChiTiet))
      .map((pf) => ({
        ...pf,
        mayIn: "",
        nvDangIn: "",
      }));
    const scopedHandoverItems = handoverItems
      .filter((h) => isAssigned(h.duAn, h.cumChiTiet))
      .map((h) => ({ ...h, tenMay: "" }));
    const scopedReceivedItems = receivedHandoverItems
      .filter((h) => isAssigned(h.duAn, h.cumChiTiet))
      .map((h) => ({ ...h, tenMay: "" }));
    const scopedCompletedFiles = completedFiles.filter((c) =>
      isAssigned(c.duAn, c.cumChiTiet)
    );
    const scopedReprintRequests = reprintRequests.filter((r) =>
      isAssigned(r.duAn, r.cumChiTiet)
    );
    const scopedProjectNames = Array.from(
      new Set(assignedAllocations.map((a) => a.duAn).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "vi"));
    const scopedProjectsStats = stats.projects
      .map((p) => {
        const clusters = (p.clusters || []).filter((c) =>
          isAssigned(p.duAn, c.cumChiTiet)
        );
        return { ...p, clusters };
      })
      .filter((p) => p.clusters.length > 0);

    return {
      user: {
        maNv: teamContext.maNv,
        tenNv: teamContext.tenNv,
        vaiTro: teamContext.vaiTro,
      },
      permissions: {
        canManage: false,
        canTech: false,
        canSlice: false,
        isBoss: false,
        canCreateOrEditProject: false,
        canFillProjectFiles: false,
        canConfirmHauKy: Boolean(teamContext.isPostProcessLead && !teamContext.isLocked),
      },
      teams: [],
      postProcessManagement: isHead
        ? { teams: postProcessTeams, leads: getPostProcessLeads(webRows), members: getPostProcessMembers(webRows) }
        : null,
      teamContext,
      stats: {
        ...stats,
        machineCounts: { total: 0, printing: 0, maintenance: 0, error: 0, idle: 0 },
        projects: scopedProjectsStats,
        clusterOverview: [],
        errorGroups: [],
        openErrorsCount: 0,
        openMaintenanceCount: 0,
        lowStockCount: 0,
        plasticOverview: {
          warehouseRemainingKg: 0,
          projectsRemainingKg: 0,
          factoryTotalRemainingKg: 0,
          totalWarehouseSupplyKg: 0,
          totalIssuedToProjectsKg: 0,
          totalWeighedUsedKg: 0,
          totalMountedKg: 0,
          warehouseItems: [],
        },
      },
      machines: [],
      printOptionsByCluster: {
        "Cụm A": {},
        "Cụm B": {},
        "Cụm C": {},
        "Cụm D": {},
        "Cụm E": {},
        IEMAI: {},
      },
      handoverItems: teamContext.isPostProcessMember ? [] : scopedHandoverItems,
      receivedHandoverItems: teamContext.isPostProcessMember ? [] : scopedReceivedItems,
      reprintRequests: teamContext.isPostProcessMember ? [] : scopedReprintRequests,
      completedFiles: scopedCompletedFiles,
      slicingItems: [],
      errorItems: [],
      materials: [],
      transactions: [],
      projectNames: scopedProjectNames,
      machineNames: [],
      accounts: [],
      unactivatedStaff: [],
      roles: ROLE_OPTIONS,
      allocations: assignedAllocations,
      projectFiles: scopedProjectFiles,
      dailyReports: [],
      dailyPlasticDays: [],
      clusterPlasticBalances: [],
      projectPlasticPools: [],
      aiInsights: undefined,
      aiAlertsEnabled: false,
      fetchedAt: vnNow.dateTimeStr,
    };
  }

  const aiInsights = computeFactoryAiInsights({
    vnTodayDateStr: vnNow.workDateStr,
    machines: snapshot.machines,
    runs: snapshot.runs,
    errorRows: snapshot.errorRows,
    projectRows: snapshot.projectRows,
    printOptionsByCluster,
    clusterPlasticBalances,
    projectStats: stats.projects,
  });

  return {
    user: {
      maNv: teamContext.maNv,
      tenNv: teamContext.tenNv,
      vaiTro: teamContext.vaiTro,
    },
    permissions: {
      canManage: teamContext.isManager,
      canTech: isTechRole(teamContext.vaiTro),
      canSlice: teamContext.canFillProjectFiles,
      isBoss: teamContext.isBoss,
      canCreateOrEditProject: teamContext.canCreateOrEditProject,
      canFillProjectFiles: teamContext.canFillProjectFiles,
      canConfirmHauKy:
        teamContext.isBoss || isPostProcessLeadRole(teamContext.vaiTro),
    },
    teams,
    postProcessManagement: teamContext.isBoss && !teamContext.isLocked
      ? { teams: postProcessTeams, leads: getPostProcessLeads(webRows), members: getPostProcessMembers(webRows) }
      : null,
    teamContext,
    stats,
    machines: snapshot.machines,
    printOptionsByCluster,
    handoverItems,
    receivedHandoverItems,
    reprintRequests,
    completedFiles,
    slicingItems,
    errorItems: [...snapshot.errorRows].reverse(),
    materials,
    transactions: transactions
      .filter((t) => t.loaiPhieu !== "Lấy nhựa lắp máy")
      .slice(-60)
      .reverse(),
    projectNames,
    machineNames: snapshot.machines.map((m) => m.tenMay),
    accounts,
    unactivatedStaff,
    roles: ROLE_OPTIONS,
    allocations,
    projectFiles,
    dailyReports: buildDailyReports(snapshot.runs),
    dailyPlasticDays,
    clusterPlasticBalances,
    projectPlasticPools,
    aiInsights,
    aiAlertsEnabled: Boolean(aiCfg.enableUiAlerts),
    fetchedAt: vnNow.dateTimeStr,
  };
}
