import { INFLOW_TYPES, OUTFLOW_TYPES } from "./constants";
import { loadFactorySnapshot } from "./factory";
import {
  appendAuditLog,
  appendRows,
  type CellValue,
  getVnNowParts,
  parseViNumber,
  shortUid,
} from "./sheets";
import { notifyLowStock } from "./telegram";

/**
 * Deducts statue plastic weight from Kho vật tư via "Xuất nhựa cho Dự án"
 * and allocates the same weight per statue via "Chia nhựa cho Cụm" so
 * per-statue plastic tracking matches warehouse stock without double counting.
 */
export async function deductAndAllocateStatuePlastic(params: {
  duAn: string;
  statueNames: string[];
  kgPerStatue: number;
  maVt?: string;
  nguoiLap: string;
}): Promise<{ totalDeductedKg: number; maVt: string; kgEach: number }> {
  const uniqueStatues = Array.from(
    new Set(params.statueNames.map((s) => s.trim()).filter(Boolean))
  );
  if (!Number.isFinite(params.kgPerStatue) || params.kgPerStatue <= 0 || uniqueStatues.length === 0) {
    return { totalDeductedKg: 0, maVt: "", kgEach: 0 };
  }

  const maVt = (params.maVt || "NHUA-1KG").trim() || "NHUA-1KG";
  const kgEach = Number(params.kgPerStatue.toFixed(2));
  const totalDeductedKg = Number((kgEach * uniqueStatues.length).toFixed(2));
  const vn = getVnNowParts();
  const datePart = vn.shortDateStr.replace(/\//g, "");

  const rowsToAppend: CellValue[][] = [
    [
      `XDA-${datePart}-${shortUid(4)}`,
      vn.dateStr,
      vn.timeStr,
      "Xuất nhựa cho Dự án",
      maVt,
      totalDeductedKg,
      0,
      0,
      params.duAn,
      "",
      "",
      params.nguoiLap,
      "",
      `Xuất khi tạo tượng: ${uniqueStatues.join(", ")}`,
    ],
  ];

  for (const targetCum of uniqueStatues) {
    rowsToAppend.push([
      `CNC-${datePart}-${shortUid(4)}`,
      vn.dateStr,
      vn.timeStr,
      "Chia nhựa cho Cụm",
      maVt,
      kgEach,
      0,
      0,
      params.duAn,
      "",
      "",
      params.nguoiLap,
      "",
      targetCum,
    ]);
  }

  await appendRows("Biến động Kho", rowsToAppend);

  await appendAuditLog({
    nghiepVu: "Xuất & Cấp nhựa theo tượng",
    khuVuc: "Kho vật tư",
    doiTuong: maVt,
    duAn: params.duAn,
    chiTiet: `Trừ ${totalDeductedKg} Kg ${maVt} → cấp ${kgEach} Kg/tượng cho: ${uniqueStatues.join(", ")}`,
    khoiLuong: totalDeductedKg,
    trangThaiMoi: "Đã trừ kho",
    nguoiThucHien: params.nguoiLap,
  });

  try {
    const snapshot = await loadFactorySnapshot(true);
    const kvtRows = snapshot.data["Kho vật tư"] || [];
    const bdRows = snapshot.data["Biến động Kho"] || [];
    const matRow = kvtRows.find((r, i) => i > 0 && (r[0] || "").trim() === maVt);
    if (matRow) {
      const dinhMuc = parseViNumber(matRow[4]);
      if (dinhMuc > 0) {
        let delta = 0;
        for (let i = 1; i < bdRows.length; i++) {
          const r = bdRows[i];
          if ((r?.[4] || "").trim() !== maVt) continue;
          const lp = (r?.[3] || "").trim();
          const q = parseViNumber(r?.[5]);
          if (INFLOW_TYPES.has(lp)) delta += q;
          else if (OUTFLOW_TYPES.has(lp)) delta -= q;
        }
        const newStock = Number((parseViNumber(matRow[5]) + delta).toFixed(2));
        if (newStock <= dinhMuc) {
          await notifyLowStock({
            maVt,
            tenVt: (matRow[1] || "").trim(),
            donVi: (matRow[3] || "").trim(),
            tonMoi: newStock,
            dinhMuc,
            nguoiLap: params.nguoiLap,
          });
        }
      }
    }
  } catch {
    // Low-stock notification should never block project creation
  }

  return { totalDeductedKg, maVt, kgEach };
}
