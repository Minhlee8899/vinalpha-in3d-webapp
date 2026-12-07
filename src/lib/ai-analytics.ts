import { RESOLVED_ERROR_STATES } from "./constants";
import type {
  ClusterPlasticBalance,
  ClusterTab,
  MachineErrorRow,
  MachineInfo,
  PrintOptionsTree,
  PrintRun,
  ProjectRow,
} from "./factory";

export interface ChronicMachineAlert {
  machineId: string;
  tenMay: string;
  cum: ClusterTab;
  qrCode: string;
  status: MachineInfo["status"];
  totalRuns: number;
  errorRuns: number;
  errorRatePct: number;
  wastedKg: number;
  topErrorReason: string;
  repeatAfterFix: boolean;
  severity: "critical" | "warning";
  recommendedChecklist: string[];
}

export interface PlasticAnomalyAlert {
  kind: "low_balance" | "mount_vs_weigh_gap" | "high_error_loss";
  duAn: string;
  cumChiTiet: string;
  severity: "critical" | "warning";
  title: string;
  detail: string;
  metricValue: number;
}

export interface ShiftQualityRow {
  shift: "Ca 1" | "Ca 2" | "Ca 3";
  total: number;
  good: number;
  error: number;
  errorPct: number;
  goodKg: number;
  errorKg: number;
}

export interface ProjectDeadlineForecast {
  duAn: string;
  totalFiles: number;
  doneFiles: number;
  remainingFiles: number;
  printingFiles: number;
  pendingFiles: number;
  slicingFiles: number;
  filesPerDay: number;
  estimatedDaysLeft: number;
  nearestDeadline: string;
  daysUntilDeadline: number | null;
  status: "overdue" | "at_risk" | "on_track" | "no_deadline";
  estNeedPlasticKg: number;
  recommendation: string;
}

export interface SmartDispatchItem {
  machineId: string;
  tenMay: string;
  cum: ClusterTab;
  isDualHeadModel: boolean;
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  fileStatus: string;
  priorityReason: string;
  dualHeadPairCum?: string;
  machineRiskWarning?: string;
}

export interface FactoryAiInsights {
  generatedDate: string;
  summaryStats: {
    totalRuns: number;
    errorRuns: number;
    errorRatePct: number;
    goodKg: number;
    errorKg: number;
    criticalMachineCount: number;
    plasticAlertCount: number;
    atRiskProjectCount: number;
  };
  chronicMachines: ChronicMachineAlert[];
  plasticAnomalies: PlasticAnomalyAlert[];
  shiftComparison: ShiftQualityRow[];
  deadlineForecasts: ProjectDeadlineForecast[];
  dispatchSuggestions: SmartDispatchItem[];
}

export interface ProjectStatsLike {
  duAn: string;
  klLoiKg: number;
  klTongKg: number;
  pctLoiKg: number;
}

export function parseVnDateTimeMs(str: string | undefined): number {
  if (!str) return 0;
  const m = str
    .trim()
    .match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/
    );
  if (!m) return 0;
  const d = Number(m[1]);
  const mo = Number(m[2]) - 1;
  let y = Number(m[3]);
  if (y < 100) y += 2000;
  const h = Number(m[4] || 0);
  const mi = Number(m[5] || 0);
  const s = Number(m[6] || 0);
  return Date.UTC(y, mo, d, h, mi, s);
}

function buildChecklistForError(reason: string): string[] {
  const s = reason.toLowerCase();
  if (s.includes("lệch bước") || s.includes("trượt bước") || s.includes("trục")) {
    return [
      "Kiểm tra độ căng dây curoa GT2 X/Y và ốc lục giác puly motor",
      "Kiểm tra tản nhiệt driver bước & dòng Vref / jack cắm trục",
      "Giảm gia tốc (Acceleration/Jerk) nếu mẫu cao hoặc nặng",
    ];
  }
  if (s.includes("tắc") || s.includes("kẹt") || s.includes("đùn") || s.includes("bánh răng")) {
    return [
      "Vệ sinh / thông béc 0.4mm hoặc thay đầu phun mới nếu mòn",
      "Kiểm tra ống PTFE, bánh răng đùn và quạt làm mát khối tản nhiệt",
      "Kiểm tra cuộn nhựa có bị rối hoặc ẩm giòn không",
    ];
  }
  if (s.includes("bong") || s.includes("tuột") || s.includes("cong")) {
    return [
      "Vệ sinh tấm PEI bằng cồn, cân phẳng bàn (Bed Leveling)",
      "Tăng nhiệt bàn +5°C và thêm Brim 6–8mm cho chi tiết chân nhỏ",
    ];
  }
  if (s.includes("nhiệt")) {
    return [
      "Kiểm tra đầu dò thermistor & dây gia nhiệt hotend/bàn",
      "Kiểm tra nguồn cấp và giắc nối chịu tải cao",
    ];
  }
  if (s.includes("support") || s.includes("file") || s.includes("gcode")) {
    return [
      "Báo đội Slicing tăng mật độ Support / kiểm tra góc nghiêng trước khi in bù",
      "Kiểm tra lại tốc độ quạt làm mát lớp & lớp nền đầu tiên",
    ];
  }
  return [
    "Kiểm tra tổng quát cơ khí trục X/Y/Z, dây điện và đầu phun trước khi chạy tiếp",
    "Chạy file test ngắn hoặc mẫu nhẹ để theo dõi trước khi giao mẫu lớn",
  ];
}

function normalizeShiftLabel(raw: string): "Ca 1" | "Ca 2" | "Ca 3" | null {
  const s = raw.trim().toLowerCase();
  if (s.includes("1")) return "Ca 1";
  if (s.includes("2")) return "Ca 2";
  if (s.includes("3")) return "Ca 3";
  return null;
}

export function pickBestDispatchForMachine(
  machine: MachineInfo,
  tree: PrintOptionsTree | undefined,
  projectRows: ProjectRow[],
  chronicMachines: ChronicMachineAlert[] = []
): SmartDispatchItem | null {
  if (!tree) return null;

  const deadlineMap = new Map<string, number>();
  for (const pf of projectRows) {
    if (!pf.duAn || !pf.ngayGiaoHang) continue;
    const ms = parseVnDateTimeMs(pf.ngayGiaoHang);
    if (ms <= 0) continue;
    const prev = deadlineMap.get(pf.duAn);
    if (!prev || ms < prev) deadlineMap.set(pf.duAn, ms);
  }

  interface Candidate {
    duAn: string;
    cumChiTiet: string;
    tenFile: string;
    trangThai: string;
    priority: number;
    deadlineMs: number;
    dualHeadPairCum?: string;
  }

  const candidates: Candidate[] = [];
  for (const [duAn, cums] of Object.entries(tree)) {
    const dlMs = deadlineMap.get(duAn) || Number.MAX_SAFE_INTEGER;
    const cumNames = Object.keys(cums || {});
    for (const [cumChiTiet, files] of Object.entries(cums || {})) {
      for (const f of files) {
        let pairCum: string | undefined;
        if (machine.isDualHeadModel) {
          pairCum = cumNames.find(
            (otherCum) =>
              otherCum !== cumChiTiet &&
              (cums[otherCum] || []).some((of) => of.tenFile === f.tenFile)
          );
        }
        candidates.push({
          duAn,
          cumChiTiet,
          tenFile: f.tenFile,
          trangThai: f.trangThai,
          priority: f.priority,
          deadlineMs: dlMs,
          dualHeadPairCum: pairCum,
        });
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (machine.isDualHeadModel) {
      const aPair = a.dualHeadPairCum ? 0 : 1;
      const bPair = b.dualHeadPairCum ? 0 : 1;
      if (aPair !== bPair) return aPair - bPair;
    }
    if (a.deadlineMs !== b.deadlineMs) return a.deadlineMs - b.deadlineMs;
    return a.tenFile.localeCompare(b.tenFile, "vi");
  });

  const best = candidates[0];
  const chronic = chronicMachines.find(
    (c) => c.machineId === machine.id || c.tenMay === machine.tenMay
  );

  let priorityReason = "File chờ in ưu tiên theo thứ tự";
  if (best.priority === 1) priorityReason = "File Đã cắt nối — ưu tiên in ngay";
  else if (best.priority === 2) priorityReason = "File In bù (Bỏ) — ưu tiên bù mẫu";
  else if (best.dualHeadPairCum) priorityReason = "Khớp cặp In Đôi 2 đầu phun";
  else if (best.deadlineMs < Number.MAX_SAFE_INTEGER) {
    priorityReason = "Dự án có hạn giao hàng gần nhất";
  }

  return {
    machineId: machine.id,
    tenMay: machine.tenMay,
    cum: machine.cum,
    isDualHeadModel: machine.isDualHeadModel,
    duAn: best.duAn,
    cumChiTiet: best.cumChiTiet,
    tenFile: best.tenFile,
    fileStatus: best.trangThai,
    priorityReason,
    dualHeadPairCum: best.dualHeadPairCum,
    machineRiskWarning: chronic
      ? `${chronic.tenMay} đã lỗi ${chronic.errorRuns} lượt (${chronic.topErrorReason}) — nên kiểm tra cơ khí trước khi chạy`
      : undefined,
  };
}

export function computeFactoryAiInsights(params: {
  vnTodayDateStr: string;
  machines: MachineInfo[];
  runs: PrintRun[];
  errorRows: MachineErrorRow[];
  projectRows: ProjectRow[];
  printOptionsByCluster: Record<ClusterTab, PrintOptionsTree>;
  clusterPlasticBalances: ClusterPlasticBalance[];
  projectStats: ProjectStatsLike[];
}): FactoryAiInsights {
  const {
    vnTodayDateStr,
    machines,
    runs,
    errorRows,
    projectRows,
    printOptionsByCluster,
    clusterPlasticBalances,
    projectStats,
  } = params;

  const anchorMs = parseVnDateTimeMs(vnTodayDateStr);
  const doneSet = new Set(["Hoàn thành", "Đạt", "Chờ bàn giao"]);
  const errSet = new Set(["Lỗi", "Không đạt"]);

  // 1. Overall & Shift Comparison
  let totalRuns = 0;
  let errorRuns = 0;
  let goodG = 0;
  let errorG = 0;

  const shiftAgg: Record<
    "Ca 1" | "Ca 2" | "Ca 3",
    { total: number; good: number; error: number; goodG: number; errorG: number }
  > = {
    "Ca 1": { total: 0, good: 0, error: 0, goodG: 0, errorG: 0 },
    "Ca 2": { total: 0, good: 0, error: 0, goodG: 0, errorG: 0 },
    "Ca 3": { total: 0, good: 0, error: 0, goodG: 0, errorG: 0 },
  };

  const runsByMachine = new Map<string, PrintRun[]>();
  for (const r of runs) {
    if (r.tenMay) {
      const list = runsByMachine.get(r.tenMay) || [];
      list.push(r);
      runsByMachine.set(r.tenMay, list);
    }
    const isGood = doneSet.has(r.trangThai);
    const isErr = errSet.has(r.trangThai);
    if (!isGood && !isErr) continue;

    totalRuns++;
    const g = r.klTongGram || 0;
    if (isGood) goodG += g;
    else {
      errorRuns++;
      errorG += g;
    }

    const sh = normalizeShiftLabel(r.ca);
    if (sh) {
      shiftAgg[sh].total++;
      if (isGood) {
        shiftAgg[sh].good++;
        shiftAgg[sh].goodG += g;
      } else {
        shiftAgg[sh].error++;
        shiftAgg[sh].errorG += g;
      }
    }
  }

  const shiftComparison: ShiftQualityRow[] = (["Ca 1", "Ca 2", "Ca 3"] as const).map(
    (shift) => {
      const a = shiftAgg[shift];
      return {
        shift,
        total: a.total,
        good: a.good,
        error: a.error,
        errorPct: a.total > 0 ? Math.round((a.error * 100) / a.total) : 0,
        goodKg: Number((a.goodG / 1000).toFixed(2)),
        errorKg: Number((a.errorG / 1000).toFixed(2)),
      };
    }
  );

  // 2. Chronic Machines Detection
  const errorsByMachine = new Map<string, MachineErrorRow[]>();
  for (const e of errorRows) {
    if (!e.tenMay) continue;
    const arr = errorsByMachine.get(e.tenMay) || [];
    arr.push(e);
    errorsByMachine.set(e.tenMay, arr);
  }

  const chronicMachines: ChronicMachineAlert[] = [];
  for (const m of machines) {
    const mRuns = runsByMachine.get(m.tenMay) || [];
    const mErrors = errorsByMachine.get(m.tenMay) || [];
    const errRuns = mRuns.filter((r) => errSet.has(r.trangThai));
    const finishedCount = mRuns.filter(
      (r) => doneSet.has(r.trangThai) || errSet.has(r.trangThai)
    ).length;
    const rate =
      finishedCount > 0 ? Math.round((errRuns.length * 100) / finishedCount) : 0;

    // Detect if machine broke again within 48h after a resolved repair
    let repeatAfterFix = false;
    const resolvedTimes = mErrors
      .filter((e) => RESOLVED_ERROR_STATES.has(e.trangThaiXuLy) && e.hoanTatLuc)
      .map((e) => parseVnDateTimeMs(e.hoanTatLuc))
      .filter((t) => t > 0);
    if (resolvedTimes.length > 0) {
      for (const e of mErrors) {
        const startMs = parseVnDateTimeMs(`${e.ngay} ${e.gio}`);
        if (startMs <= 0) continue;
        if (
          resolvedTimes.some(
            (rt) => startMs > rt && startMs - rt <= 48 * 3600 * 1000
          )
        ) {
          repeatAfterFix = true;
          break;
        }
      }
    }

    const isChronic =
      errRuns.length >= 3 ||
      (finishedCount >= 4 && rate >= 35) ||
      (repeatAfterFix && errRuns.length >= 2);
    if (!isChronic) continue;

    const reasonCounts = new Map<string, number>();
    for (const r of errRuns) {
      const lbl = (r.tinhTrangLoi || r.nhomLoi || "").trim();
      if (lbl) reasonCounts.set(lbl, (reasonCounts.get(lbl) || 0) + 1);
    }
    for (const e of mErrors) {
      const lbl = (e.moTaLoi || "").trim();
      if (lbl) reasonCounts.set(lbl, (reasonCounts.get(lbl) || 0) + 1);
    }
    const topErrorReason =
      Array.from(reasonCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      "Lỗi lặp lại nhiều lần";
    const wastedKg = Number(
      (errRuns.reduce((s, r) => s + (r.klTongGram || 0), 0) / 1000).toFixed(2)
    );
    const severity: "critical" | "warning" =
      errRuns.length >= 4 || repeatAfterFix || rate >= 45 ? "critical" : "warning";

    chronicMachines.push({
      machineId: m.id,
      tenMay: m.tenMay,
      cum: m.cum,
      qrCode: m.qrCode,
      status: m.status,
      totalRuns: finishedCount,
      errorRuns: errRuns.length,
      errorRatePct: rate,
      wastedKg,
      topErrorReason,
      repeatAfterFix,
      severity,
      recommendedChecklist: buildChecklistForError(topErrorReason),
    });
  }

  chronicMachines.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "critical" ? -1 : 1;
    if (b.errorRuns !== a.errorRuns) return b.errorRuns - a.errorRuns;
    return b.errorRatePct - a.errorRatePct;
  });

  // 3. Plastic Anomalies
  const plasticAnomalies: PlasticAnomalyAlert[] = [];
  for (const b of clusterPlasticBalances) {
    if (b.remainingKg <= 5) {
      plasticAnomalies.push({
        kind: "low_balance",
        duAn: b.duAn,
        cumChiTiet: b.cumChiTiet,
        severity: b.remainingKg <= 0 ? "critical" : "warning",
        title:
          b.remainingKg <= 0
            ? `Cụm ${b.cumChiTiet} đã hết / âm nhựa (${b.remainingKg} Kg)`
            : `Cụm ${b.cumChiTiet} sắp hết nhựa (còn ${b.remainingKg} Kg)`,
        detail: `Đã chia ${b.allocatedKg} Kg • Đã lắp máy ${b.mountedKg} Kg (${b.mountedCount} lượt)`,
        metricValue: b.remainingKg,
      });
    }
    if (b.mountedKg > 0 && Math.abs(b.deltaMountedVsUsedKg) >= 3) {
      plasticAnomalies.push({
        kind: "mount_vs_weigh_gap",
        duAn: b.duAn,
        cumChiTiet: b.cumChiTiet,
        severity: b.deltaMountedVsUsedKg >= 6 ? "critical" : "warning",
        title: `Chênh lệch nhựa lắp máy vs cân in: ${b.deltaMountedVsUsedKg > 0 ? "+" : ""}${b.deltaMountedVsUsedKg} Kg`,
        detail: `Đã lắp ${b.mountedKg} Kg nhưng tổng cân in ghi nhận ${b.usedTotalKg} Kg (${b.duAn} • ${b.cumChiTiet})`,
        metricValue: b.deltaMountedVsUsedKg,
      });
    }
  }
  for (const ps of projectStats) {
    if (ps.pctLoiKg >= 25 && ps.klLoiKg >= 3) {
      plasticAnomalies.push({
        kind: "high_error_loss",
        duAn: ps.duAn,
        cumChiTiet: "Toàn dự án",
        severity: ps.pctLoiKg >= 35 ? "critical" : "warning",
        title: `Hao hụt nhựa lỗi cao (${ps.pctLoiKg}% • ${ps.klLoiKg} Kg)`,
        detail: `Dự án ${ps.duAn} có ${ps.klLoiKg} Kg nhựa lỗi trên tổng ${ps.klTongKg} Kg đã cân`,
        metricValue: ps.pctLoiKg,
      });
    }
  }

  // 4. Project Deadline Forecasts
  const deadlineForecasts: ProjectDeadlineForecast[] = [];
  const activeProjSet = new Set<string>();
  for (const pf of projectRows) {
    if (pf.duAn && pf.trangThai !== "Yêu cầu dự án") activeProjSet.add(pf.duAn);
  }

  for (const duAn of Array.from(activeProjSet).sort((a, b) => a.localeCompare(b, "vi"))) {
    const files = projectRows.filter(
      (p) =>
        p.duAn === duAn &&
        p.tenFile &&
        p.trangThai !== "Yêu cầu dự án" &&
        p.trangThai !== "Cắt chờ in"
    );
    if (files.length === 0) continue;

    const doneFiles = files.filter((p) => p.trangThai === "Hoàn thành").length;
    const printingFiles = files.filter((p) => p.trangThai === "Đang in").length;
    const slicingFiles = files.filter((p) => p.trangThai === "Chờ cắt").length;
    const remainingFiles = files.length - doneFiles;
    if (remainingFiles <= 0) continue;

    const pendingFiles = Math.max(0, remainingFiles - printingFiles - slicingFiles);

    const pGoodRuns = runs.filter(
      (r) => r.duAn === duAn && doneSet.has(r.trangThai)
    );
    const activeDaySet = new Set(
      pGoodRuns.map((r) => r.ngay.trim()).filter(Boolean)
    );
    const activeDays = Math.max(1, activeDaySet.size);
    const avgGoodKgPerFile =
      pGoodRuns.length > 0
        ? pGoodRuns.reduce((s, r) => s + (r.klTongGram || 0), 0) /
          1000 /
          pGoodRuns.length
        : 0.45;
    const filesPerDay =
      pGoodRuns.length > 0
        ? Number(Math.max(0.5, pGoodRuns.length / activeDays).toFixed(1))
        : 4;
    const estimatedDaysLeft = Number((remainingFiles / filesPerDay).toFixed(1));
    const estNeedPlasticKg = Number((remainingFiles * avgGoodKgPerFile).toFixed(1));

    let nearestDeadline = "";
    let nearestMs = Number.MAX_SAFE_INTEGER;
    for (const pf of files) {
      if (!pf.ngayGiaoHang) continue;
      const ms = parseVnDateTimeMs(pf.ngayGiaoHang);
      if (ms > 0 && ms < nearestMs) {
        nearestMs = ms;
        nearestDeadline = pf.ngayGiaoHang;
      }
    }

    let daysUntilDeadline: number | null = null;
    let status: ProjectDeadlineForecast["status"] = "no_deadline";
    if (nearestMs < Number.MAX_SAFE_INTEGER && anchorMs > 0) {
      daysUntilDeadline = Math.round((nearestMs - anchorMs) / (24 * 3600 * 1000));
      if (daysUntilDeadline < 0 || estimatedDaysLeft > daysUntilDeadline + 0.5) {
        status = daysUntilDeadline < 0 ? "overdue" : "at_risk";
      } else {
        status = "on_track";
      }
    }

    let recommendation = `Tốc độ hiện tại ~${filesPerDay} file/ngày, dự kiến xong sau ~${estimatedDaysLeft} ngày.`;
    if (status === "overdue") {
      recommendation = `Đã quá hạn giao (${nearestDeadline})! Cần dồn máy rảnh & cắt gấp ${slicingFiles} file chờ cắt.`;
    } else if (status === "at_risk") {
      recommendation = `Nguy cơ trễ hạn (${daysUntilDeadline} ngày nữa giao, dự kiến cần ${estimatedDaysLeft} ngày). Nên mở thêm Cụm phân bổ để chạy song song.`;
    } else if (slicingFiles >= 5) {
      recommendation = `Đang có ${slicingFiles} file Chờ cắt, cần đẩy đội Slicing xử lý sớm để tránh đứt chuyền.`;
    }

    deadlineForecasts.push({
      duAn,
      totalFiles: files.length,
      doneFiles,
      remainingFiles,
      printingFiles,
      pendingFiles,
      slicingFiles,
      filesPerDay,
      estimatedDaysLeft,
      nearestDeadline,
      daysUntilDeadline,
      status,
      estNeedPlasticKg,
      recommendation,
    });
  }

  const orderWeight = { overdue: 0, at_risk: 1, on_track: 2, no_deadline: 3 };
  deadlineForecasts.sort((a, b) => {
    if (orderWeight[a.status] !== orderWeight[b.status]) {
      return orderWeight[a.status] - orderWeight[b.status];
    }
    return b.remainingFiles - a.remainingFiles;
  });

  // 5. Smart Dispatch Suggestions for Idle Machines (up to 10 best picks)
  const dispatchSuggestions: SmartDispatchItem[] = [];
  const idleMachines = machines.filter((m) => m.status === "Rảnh");
  for (const m of idleMachines) {
    const pick = pickBestDispatchForMachine(
      m,
      printOptionsByCluster[m.cum],
      projectRows,
      chronicMachines
    );
    if (pick) dispatchSuggestions.push(pick);
  }
  dispatchSuggestions.sort((a, b) => {
    const aCut = a.fileStatus === "Đã cắt" ? 0 : 1;
    const bCut = b.fileStatus === "Đã cắt" ? 0 : 1;
    if (aCut !== bCut) return aCut - bCut;
    const aPair = a.dualHeadPairCum ? 0 : 1;
    const bPair = b.dualHeadPairCum ? 0 : 1;
    if (aPair !== bPair) return aPair - bPair;
    return a.tenMay.localeCompare(b.tenMay, "vi", { numeric: true });
  });

  const criticalMachineCount = chronicMachines.filter(
    (c) => c.severity === "critical"
  ).length;
  const atRiskProjectCount = deadlineForecasts.filter(
    (d) => d.status === "overdue" || d.status === "at_risk"
  ).length;

  return {
    generatedDate: vnTodayDateStr,
    summaryStats: {
      totalRuns,
      errorRuns,
      errorRatePct: totalRuns > 0 ? Number(((errorRuns * 100) / totalRuns).toFixed(1)) : 0,
      goodKg: Number((goodG / 1000).toFixed(2)),
      errorKg: Number((errorG / 1000).toFixed(2)),
      criticalMachineCount,
      plasticAlertCount: plasticAnomalies.length,
      atRiskProjectCount,
    },
    chronicMachines: chronicMachines.slice(0, 15),
    plasticAnomalies: plasticAnomalies.slice(0, 20),
    shiftComparison,
    deadlineForecasts: deadlineForecasts.slice(0, 12),
    dispatchSuggestions: dispatchSuggestions.slice(0, 10),
  };
}

export function buildFactoryAiSummaryPayload(params: {
  machines: MachineInfo[];
  insights: FactoryAiInsights;
  clusterPlasticBalances: ClusterPlasticBalance[];
  projectStats: ProjectStatsLike[];
  clusterOverview: Array<{
    cum: ClusterTab;
    total: number;
    printing: number;
    idle: number;
    error: number;
    maintenance: number;
    pctLoi: number;
    topErrorMachine: string;
  }>;
  errorGroups: Array<{ nhomLoi: string; total: number; pct: number }>;
  handoverCount: number;
  slicingCount: number;
  lowStockNames: string[];
}) {
  const { machines, insights, clusterPlasticBalances, projectStats } = params;
  return {
    date: insights.generatedDate,
    machinesOverview: {
      total: machines.length,
      printing: machines.filter((m) => m.status === "Đang in").length,
      idle: machines.filter((m) => m.status === "Rảnh").length,
      error: machines.filter((m) => m.status === "Lỗi").length,
      fixing: machines.filter((m) => m.status === "Đang sửa").length,
      maintenance: machines.filter((m) => m.status === "Bảo trì").length,
    },
    backlog: {
      handoverPending: params.handoverCount,
      slicingPending: params.slicingCount,
      lowStockMaterials: params.lowStockNames,
    },
    overallStats: insights.summaryStats,
    clusters: params.clusterOverview,
    errorGroups: params.errorGroups,
    shiftComparison: insights.shiftComparison,
    chronicMachines: insights.chronicMachines.slice(0, 8),
    plasticBalances: clusterPlasticBalances.slice(0, 15),
    plasticAnomalies: insights.plasticAnomalies.slice(0, 10),
    projects: projectStats.slice(0, 10),
    deadlineForecasts: insights.deadlineForecasts.slice(0, 8),
    topDispatchSuggestions: insights.dispatchSuggestions.slice(0, 6),
  };
}

export function answerFactoryQuestionLocal(
  question: string,
  summary: ReturnType<typeof buildFactoryAiSummaryPayload>
): string {
  const q = question.trim().toLowerCase();
  const lines: string[] = [];

  if (q.includes("máy") && (q.includes("lỗi") || q.includes("hỏng") || q.includes("ốm") || q.includes("sửa"))) {
    const top = summary.chronicMachines.slice(0, 5);
    if (top.length === 0) {
      return `Hiện tại chưa phát hiện máy nào có tần suất lỗi bất thường (>= 3 lượt lỗi). Tỷ lệ lỗi toàn xưởng là ${summary.overallStats.errorRatePct}% (${summary.overallStats.errorRuns}/${summary.overallStats.totalRuns} lượt).`;
    }
    lines.push(`🔧 **Top máy cần kiểm tra chuyên sâu (${summary.chronicMachines.length} máy):**`);
    top.forEach((m, i) => {
      lines.push(
        `${i + 1}. **${m.tenMay}** (${m.cum}): ${m.errorRuns}/${m.totalRuns} lượt lỗi (${m.errorRatePct}%, hỏng ${m.wastedKg} Kg) — hay gặp: *${m.topErrorReason}*${m.repeatAfterFix ? " ⚠️ Tái lỗi sau sửa" : ""}`
      );
    });
    if (top[0]?.recommendedChecklist.length) {
      lines.push(`\n**Gợi ý kiểm tra cho ${top[0].tenMay}:** ${top[0].recommendedChecklist[0]}.`);
    }
    return lines.join("\n");
  }

  if (q.includes("nhựa") || q.includes("tượng") || q.includes("cuộn") || q.includes("còn")) {
    lines.push(
      `🧵 **Tổng quan Nhựa & Tồn kho:** Đã cân đạt **${summary.overallStats.goodKg} Kg** | Lỗi **${summary.overallStats.errorKg} Kg**.`
    );
    if (summary.plasticBalances.length > 0) {
      lines.push("\n**Nhựa theo Cụm tượng:**");
      summary.plasticBalances.slice(0, 6).forEach((b) => {
        lines.push(
          `• **${b.cumChiTiet}** (${b.duAn}): Đã chia ${b.allocatedKg} Kg | Đã lắp ${b.mountedKg} Kg | **Còn ${b.remainingKg} Kg**`
        );
      });
    }
    if (summary.plasticAnomalies.length > 0) {
      lines.push("\n**Cảnh báo nhựa:**");
      summary.plasticAnomalies.slice(0, 4).forEach((a) => {
        lines.push(`• ${a.title} — ${a.detail}`);
      });
    }
    return lines.join("\n");
  }

  if (q.includes("ca ") || q.includes("năng suất") || q.includes("so sánh")) {
    lines.push("⏱️ **So sánh chất lượng 3 ca (dữ liệu tích lũy):**");
    summary.shiftComparison.forEach((s) => {
      lines.push(
        `• **${s.shift}**: ${s.total} lượt | ✅ ${s.good} đạt (${s.goodKg} Kg) | ❌ ${s.error} lỗi (${s.errorKg} Kg — **${s.errorPct}%**)`
      );
    });
    return lines.join("\n");
  }

  if (q.includes("tiến độ") || q.includes("giao") || q.includes("trễ") || q.includes("dự án") || q.includes("in gì")) {
    if (summary.deadlineForecasts.length > 0) {
      lines.push("📅 **Dự báo tiến độ các dự án đang chạy:**");
      summary.deadlineForecasts.slice(0, 5).forEach((p) => {
        lines.push(
          `• **${p.duAn}**: Còn ${p.remainingFiles}/${p.totalFiles} file • ~${p.filesPerDay} file/ngày (~${p.estimatedDaysLeft} ngày xong) • ${p.recommendation}`
        );
      });
    }
    if (summary.topDispatchSuggestions.length > 0) {
      lines.push("\n✨ **Gợi ý ghép máy rảnh -> file ưu tiên:**");
      summary.topDispatchSuggestions.slice(0, 4).forEach((d) => {
        lines.push(
          `• **${d.tenMay}** (${d.cum}) → **${d.tenFile}** (${d.duAn} / ${d.cumChiTiet}) — *${d.priorityReason}*`
        );
      });
    }
    return lines.join("\n");
  }

  // Default executive overview
  const mo = summary.machinesOverview;
  lines.push(
    `📊 **Tóm tắt nhanh xưởng ngày ${summary.date} (Dữ liệu thật):**`,
    `• **${mo.total} máy**: 🟢 ${mo.printing} đang in | ⚪ ${mo.idle} rảnh | 🔴 ${mo.error} lỗi | 🛠️ ${mo.fixing} đang sửa | 🔧 ${mo.maintenance} bảo trì`,
    `• **Sản lượng tích lũy**: ${summary.overallStats.totalRuns} lượt (${summary.overallStats.goodKg} Kg đạt | ${summary.overallStats.errorKg} Kg lỗi • ${summary.overallStats.errorRatePct}% lỗi)`,
    `• **Tồn đọng**: 📦 ${summary.backlog.handoverPending} chờ bàn giao | ✂️ ${summary.backlog.slicingPending} file chờ cắt`
  );
  if (summary.chronicMachines[0]) {
    const top = summary.chronicMachines[0];
    lines.push(
      `• **Máy lưu ý nhất**: ${top.tenMay} (${top.errorRuns} lỗi — ${top.topErrorReason})`
    );
  }
  lines.push(
    `\n💡 *Mẹo:* Vào **Cài đặt → Cấu hình AI** và gắn \`GEMINI_API_KEY\` để mở khóa hỏi đáp AI tự nhiên hơn & AI Vision đọc ảnh cân / chẩn đoán lỗi.`
  );
  return lines.join("\n");
}

export function buildDeterministicTelegramAiNote(insights: FactoryAiInsights): string {
  const bullets: string[] = [];
  if (insights.chronicMachines[0]) {
    const m = insights.chronicMachines[0];
    bullets.push(
      `• <b>Máy tái lỗi nhiều:</b> ${m.tenMay} (${m.errorRuns} lỗi/${m.totalRuns} lượt — ${m.topErrorReason})`
    );
  }
  if (insights.plasticAnomalies[0]) {
    const p = insights.plasticAnomalies[0];
    bullets.push(`• <b>Nhựa:</b> ${p.cumChiTiet} — ${p.title}`);
  }
  const atRisk = insights.deadlineForecasts.find(
    (d) => d.status === "overdue" || d.status === "at_risk"
  );
  if (atRisk) {
    bullets.push(
      `• <b>Tiến độ:</b> ${atRisk.duAn} còn ${atRisk.remainingFiles} file (~${atRisk.estimatedDaysLeft} ngày xong)`
    );
  }
  if (bullets.length === 0) {
    const worstShift = [...insights.shiftComparison].sort(
      (a, b) => b.errorPct - a.errorPct
    )[0];
    if (worstShift && worstShift.total > 0) {
      bullets.push(
        `• <b>So sánh ca:</b> ${worstShift.shift} đang có tỷ lệ lỗi cao nhất (${worstShift.errorPct}%).`
      );
    }
  }
  return bullets.join("\n");
}
