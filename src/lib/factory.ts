import { batchGetTabs, parseViNumber } from "./sheets";

export const CLUSTER_TABS = ["Cụm A", "Cụm B", "Cụm C", "Cụm D", "IEMAI"] as const;
export type ClusterTab = (typeof CLUSTER_TABS)[number];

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
  catLuc: string;
  nguoiTao: string;
  ngayGiaoHang: string;
}

export interface MachineErrorRow {
  rowNum: number;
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
  cumChiTiet: string;
  trangThaiXuLy: string;
  ktvKhacPhuc: string;
  bienPhapSua: string;
  hoanTatLuc: string;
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
}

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
      catLuc: (r[15] || "").trim(),
      nguoiTao: (r[16] || "").trim(),
      ngayGiaoHang: (r[19] || "").trim(),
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
      tenMay: (r[2] || "").trim(),
      ngay: (r[3] || "").trim(),
      gio: (r[4] || "").trim(),
      ca: (r[5] || "").trim(),
      nhanVien: (r[6] || "").trim(),
      duAn: (r[7] || "").trim(),
      tenFile: (r[8] || "").trim(),
      phuongAn: (r[9] || "").trim(),
      moTaLoi: (r[10] || "").trim(),
      cumChiTiet: (r[14] || "").trim(),
      trangThaiXuLy: (r[15] || "").trim(),
      ktvKhacPhuc: (r[16] || "").trim(),
      bienPhapSua: (r[17] || "").trim(),
      hoanTatLuc: (r[18] || "").trim(),
    });
  }
  return out;
}

const RESOLVED_ERROR_STATES = new Set(["Đã khắc phục", "Hoàn thành", "Đã sửa xong"]);

export async function loadFactorySnapshot(bypassCache = false) {
  const data = await batchGetTabs(
    [
      "Danh sách Máy",
      "Cụm A",
      "Cụm B",
      "Cụm C",
      "Cụm D",
      "IEMAI",
      "Dự án",
      "Máy lỗi",
      "Kho vật tư",
      "Biến động Kho",
      "Phân bổ Cụm máy",
      "Yêu cầu In bù",
    ],
    "AB",
    bypassCache
  );

  const runs: PrintRun[] = [];
  for (const tab of CLUSTER_TABS) {
    runs.push(...parseClusterRuns(tab, data[tab] || []));
  }
  const projectRows = parseProjectRows(data["Dự án"] || []);
  const errorRows = parseMachineErrors(data["Máy lỗi"] || []);

  // Build 134 machine live status map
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
      openErrorByMachine.set(err.tenMay, err);
    }
  }

  const machines: MachineInfo[] = [];
  for (let i = 1; i < (data["Danh sách Máy"] || []).length; i++) {
    const r = data["Danh sách Máy"][i];
    if (!r || !r[0]) continue;
    const id = r[0].trim();
    const cum = clusterTabFromMachine(r[2] || id, (r[1] || "").trim());
    const tenMay = (r[2] || id).trim();
    const mRuns = runsByMachine.get(tenMay) || [];
    const activeRuns = mRuns.filter((x) => x.trangThai === "Đang in");
    const openErr = openErrorByMachine.get(tenMay) || null;
    const latestRun = mRuns.length > 0 ? mRuns[mRuns.length - 1] : null;

    let status: MachineInfo["status"] = "Rảnh";
    if (openErr && openErr.trangThaiXuLy === "Đang sửa") {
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
      qrCode: tenMay.replace(/^Máy\s+/i, "").trim().toUpperCase(),
      status,
      isDualHeadModel: /YM-NT-1200/i.test(tenMay),
      activeRuns,
      openError: openErr,
      totalRuns,
      errorRuns,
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

export function buildAllocationMap(rows: string[][]): Map<string, Set<ClusterTab>> {
  const map = new Map<string, Set<ClusterTab>>();
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const duAn = (r[1] || "").trim();
    const cumCt = (r[2] || "").trim();
    const rawAssigned = (r[3] || "").trim();
    if (!duAn || !cumCt || !rawAssigned) continue;
    const allowed = new Set<ClusterTab>();
    for (const part of rawAssigned.split(",")) {
      const p = part.trim() as ClusterTab;
      if (CLUSTER_TABS.includes(p)) allowed.add(p);
    }
    map.set(`${duAn} | ${cumCt}`, allowed);
  }
  return map;
}

export function computeDashboardStats(snapshot: Awaited<ReturnType<typeof loadFactorySnapshot>>) {
  const { machines, runs, projectRows, data } = snapshot;

  // 1. Machine KPI
  const machineCounts = {
    total: machines.length,
    printing: machines.filter((m) => m.status === "Đang in").length,
    maintenance: machines.filter((m) => m.status === "Bảo trì").length,
    error: machines.filter((m) => m.status === "Lỗi" || m.status === "Đang sửa").length,
    idle: machines.filter((m) => m.status === "Rảnh").length,
  };

  // 2. Inventory plastic issued per project
  const plasticIssuedByProj = new Map<string, number>();
  let lowStockCount = 0;
  const stockDeltaByMat = new Map<string, number>();
  const bdRows = data["Biến động Kho"] || [];
  for (let i = 1; i < bdRows.length; i++) {
    const r = bdRows[i];
    const loaiPhieu = (r[3] || "").trim();
    const maVt = (r[4] || "").trim();
    const sl = parseViNumber(r[5]);
    const proj = (r[8] || "").trim();
    if (
      proj &&
      ["Xuất nhựa cho Dự án", "Nhập nhựa dự án", "Nhập kho"].includes(loaiPhieu)
    ) {
      plasticIssuedByProj.set(proj, (plasticIssuedByProj.get(proj) || 0) + sl);
    }
    if (maVt) {
      if (["Nhập kho nhựa tổng", "Nhập linh kiện", "Nhập kho"].includes(loaiPhieu)) {
        stockDeltaByMat.set(maVt, (stockDeltaByMat.get(maVt) || 0) + sl);
      } else if (["Xuất nhựa cho Dự án", "Xuất linh kiện", "Xuất kho"].includes(loaiPhieu)) {
        stockDeltaByMat.set(maVt, (stockDeltaByMat.get(maVt) || 0) - sl);
      }
    }
  }
  const kvtRows = data["Kho vật tư"] || [];
  for (let i = 1; i < kvtRows.length; i++) {
    const r = kvtRows[i];
    const ma = (r[0] || "").trim();
    if (!ma) continue;
    const dauKy = parseViNumber(r[5]);
    const dinhMuc = parseViNumber(r[4]);
    const ton = dauKy + (stockDeltaByMat.get(ma) || 0);
    if (dinhMuc > 0 && ton <= dinhMuc) lowStockCount++;
  }

  // 3. Per-project progress (matching SVG 3 bars!)
  const projNamesSet = new Set<string>();
  for (const p of projectRows) {
    if (p.duAn && p.trangThai !== "Yêu cầu dự án" && p.trangThai !== "Cắt chờ in") {
      projNamesSet.add(p.duAn);
    }
  }

  const projects = Array.from(projNamesSet)
    .sort((a, b) => a.localeCompare(b, "vi"))
    .map((duAn) => {
      const files = projectRows.filter(
        (p) =>
          p.duAn === duAn &&
          p.tenFile &&
          p.trangThai !== "Yêu cầu dự án" &&
          p.trangThai !== "Cắt chờ in"
      );
      const totalFiles = files.length;
      const htFiles = files.filter((p) => p.trangThai === "Hoàn thành").length;
      const bgFiles = files.filter((p) => p.trangThai === "Chờ bàn giao").length;
      const ingFiles = files.filter((p) => p.trangThai === "Đang in").length;
      const waitFiles = Math.max(0, totalFiles - htFiles - bgFiles - ingFiles);

      const pRuns = runs.filter((r) => r.duAn === duAn);
      const mauDat = pRuns.filter((r) => ["Đạt", "Hoàn thành"].includes(r.trangThai)).length;
      const mauChoBG = pRuns.filter((r) => r.trangThai === "Chờ bàn giao").length;
      const mauLoi = pRuns.filter((r) => ["Không đạt", "Lỗi"].includes(r.trangThai)).length;

      const klDatKg =
        pRuns
          .filter((r) => ["Đạt", "Hoàn thành"].includes(r.trangThai))
          .reduce((s, r) => s + r.klTongGram, 0) / 1000;
      const klChoBgKg =
        pRuns
          .filter((r) => r.trangThai === "Chờ bàn giao")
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

      // New project-based error rate (v1.000328+)
      const pctLoiDA = totalFiles > 0 ? Math.round((100 * mauLoi) / totalFiles) : 0;
      const pctBgDA = totalFiles > 0 ? Math.round((100 * mauChoBG) / totalFiles) : 0;
      const pctDatDA = totalFiles > 0 ? Math.round((100 * mauDat) / totalFiles) : 0;

      // Plastic weight bar (v1.000329)
      const pctLoiKg = klTongKg > 0 ? Math.round((100 * klLoiKg) / klTongKg) : 0;
      const pctDatKg = klTongKg > 0 ? 100 - pctLoiKg : 0;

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
        nhuaConKg: Number((nhuaCapKg - klTongKg).toFixed(2)),
      };
    });

  // 4. Factory totals
  const validProjectFiles = projectRows.filter(
    (p) => p.tenFile && p.trangThai !== "Yêu cầu dự án" && p.trangThai !== "Cắt chờ in"
  );
  const factoryFileTotals = {
    hoanThanh: validProjectFiles.filter((p) => p.trangThai === "Hoàn thành").length,
    dangIn: validProjectFiles.filter((p) => p.trangThai === "Đang in").length,
    choBanGiao: validProjectFiles.filter((p) => p.trangThai === "Chờ bàn giao").length,
    chuaIn: validProjectFiles.filter((p) =>
      ["Chờ in", "Chờ in lại (Bỏ)", "Chờ cắt", "Đã cắt", "Chưa hoàn thành"].includes(
        p.trangThai
      )
    ).length,
    choCat: validProjectFiles.filter((p) => p.trangThai === "Chờ cắt").length,
  };

  const openErrorsCount = snapshot.errorRows.filter(
    (e) => !RESOLVED_ERROR_STATES.has(e.trangThaiXuLy)
  ).length;

  const reprintCount = Math.max(0, (data["Yêu cầu In bù"] || []).length - 1);

  return {
    machineCounts,
    projects,
    factoryFileTotals,
    openErrorsCount,
    lowStockCount,
    reprintCount,
    totalsKg: {
      datKg: Number(projects.reduce((s, p) => s + p.klDatKg, 0).toFixed(2)),
      choBgKg: Number(projects.reduce((s, p) => s + p.klChoBgKg, 0).toFixed(2)),
      loiKg: Number(projects.reduce((s, p) => s + p.klLoiKg, 0).toFixed(2)),
      tongKg: Number(projects.reduce((s, p) => s + p.klTongKg, 0).toFixed(2)),
    },
  };
}
