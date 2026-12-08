import { CLUSTER_TABS, type ClusterTab } from "./constants";
import { parseAllocationRows } from "./factory";
import {
  appendAuditLog,
  appendRows,
  batchUpdateCells,
  type CellValue,
  getTabRows,
  getVnNowParts,
} from "./sheets";

/**
 * Inserts or updates allowed machine clusters in "Phân bổ Cụm máy" for one or
 * more statues belonging to a project.
 */
export async function upsertClusterAllocations(params: {
  duAn: string;
  statueNames: string[];
  clusters: ClusterTab[];
  nguoiGan: string;
  ghiChu?: string;
}): Promise<{ updatedCount: number; clusterStr: string }> {
  const validClusters = params.clusters.filter((c) => CLUSTER_TABS.includes(c));
  const uniqueStatues = Array.from(
    new Set(params.statueNames.map((s) => s.trim()).filter(Boolean))
  );
  if (validClusters.length === 0 || uniqueStatues.length === 0 || !params.duAn.trim()) {
    return { updatedCount: 0, clusterStr: "" };
  }

  const duAn = params.duAn.trim();
  const ghiChu = (params.ghiChu || "").trim();
  const rows = await getTabRows("Phân bổ Cụm máy", true);
  const parsed = parseAllocationRows(rows);
  const existingByKey = new Map(
    parsed.map((a) => [`${a.duAn} | ${a.cumChiTiet}`, a])
  );

  const vn = getVnNowParts();
  const clusterStr = validClusters.join(" , ");
  const updates: Array<{ range: string; values: CellValue[][] }> = [];
  const toAppend: CellValue[][] = [];

  for (const targetCum of uniqueStatues) {
    const id = `${duAn} | ${targetCum}`;
    const existing = existingByKey.get(id);
    if (existing) {
      updates.push({
        range: `'Phân bổ Cụm máy'!A${existing.rowNum}:G${existing.rowNum}`,
        values: [
          [
            existing.id || id,
            duAn,
            targetCum,
            clusterStr,
            params.nguoiGan,
            vn.dateTimeStr,
            ghiChu || existing.ghiChu,
          ],
        ],
      });
    } else {
      toAppend.push([
        id,
        duAn,
        targetCum,
        clusterStr,
        params.nguoiGan,
        vn.dateTimeStr,
        ghiChu || "Phân bổ từ Web App",
      ]);
    }
  }

  if (updates.length > 0) {
    await batchUpdateCells(updates, ["Phân bổ Cụm máy"]);
  }
  if (toAppend.length > 0) {
    await appendRows("Phân bổ Cụm máy", toAppend);
  }

  await appendAuditLog({
    nghiepVu: "Phân bổ Cụm máy",
    khuVuc: uniqueStatues.join(", "),
    doiTuong: clusterStr,
    duAn,
    chiTiet: `${uniqueStatues.length} cụm tượng → ${clusterStr}`,
    trangThaiMoi: clusterStr,
    nguoiThucHien: params.nguoiGan,
    ghiChu,
  });

  return { updatedCount: uniqueStatues.length, clusterStr };
}
