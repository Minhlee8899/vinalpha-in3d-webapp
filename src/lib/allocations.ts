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
 * Inserts or updates allowed machine clusters, squad ("Tổ đội"), and Slicing
 * engineer in "Phân bổ Cụm máy" for one or more statues of a project.
 */
export async function upsertClusterAllocations(params: {
  duAn: string;
  statueNames: string[];
  clusters?: ClusterTab[];
  nguoiGan: string;
  ghiChu?: string;
  toDoi?: string;
  slicerMaNv?: string;
  slicerTenNv?: string;
}): Promise<{ updatedCount: number; clusterStr: string }> {
  const uniqueStatues = Array.from(
    new Set(params.statueNames.map((s) => s.trim()).filter(Boolean))
  );
  if (uniqueStatues.length === 0 || !params.duAn.trim()) {
    return { updatedCount: 0, clusterStr: "" };
  }

  const validClustersInput = params.clusters
    ? params.clusters.filter((c) => CLUSTER_TABS.includes(c))
    : undefined;
  const hasClusterUpdate = Boolean(validClustersInput && validClustersInput.length > 0);
  const hasTeamUpdate = params.toDoi !== undefined;
  const hasSlicerUpdate = params.slicerMaNv !== undefined;

  if (!hasClusterUpdate && !hasTeamUpdate && !hasSlicerUpdate) {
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
  const updates: Array<{ range: string; values: CellValue[][] }> = [];
  const toAppend: CellValue[][] = [];
  let lastClusterStr = "";

  for (const targetCum of uniqueStatues) {
    const id = `${duAn} | ${targetCum}`;
    const existing = existingByKey.get(id);

    const nextClusters =
      hasClusterUpdate && validClustersInput
        ? validClustersInput
        : existing && existing.allowedClusters.length > 0
        ? existing.allowedClusters
        : [...CLUSTER_TABS];
    const clusterStr = nextClusters.join(" , ");
    lastClusterStr = clusterStr;

    const nextToDoi =
      params.toDoi !== undefined ? params.toDoi.trim() : existing?.toDoi || "";
    const nextSlicerMa =
      params.slicerMaNv !== undefined
        ? params.slicerMaNv.trim()
        : existing?.slicerMaNv || "";
    const nextSlicerTen =
      params.slicerMaNv !== undefined
        ? (params.slicerTenNv || "").trim()
        : existing?.slicerTenNv || "";
    const slicerCell = nextSlicerMa
      ? `${nextSlicerMa}${nextSlicerTen ? ` | ${nextSlicerTen}` : ""}`
      : "";

    if (existing) {
      updates.push({
        range: `'Phân bổ Cụm máy'!A${existing.rowNum}:I${existing.rowNum}`,
        values: [
          [
            existing.id || id,
            duAn,
            targetCum,
            clusterStr,
            params.nguoiGan,
            vn.dateTimeStr,
            ghiChu || existing.ghiChu,
            nextToDoi,
            slicerCell,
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
        nextToDoi,
        slicerCell,
      ]);
    }
  }

  if (updates.length > 0) {
    await batchUpdateCells(updates, ["Phân bổ Cụm máy"]);
  }
  if (toAppend.length > 0) {
    await appendRows("Phân bổ Cụm máy", toAppend);
  }

  const auditNote = [
    ghiChu,
    params.toDoi !== undefined ? `Tổ: ${params.toDoi || "Chung"}` : "",
    params.slicerMaNv !== undefined
      ? `Slicing: ${params.slicerTenNv || params.slicerMaNv || "Chung"}`
      : "",
  ]
    .filter(Boolean)
    .join(" | ");

  await appendAuditLog({
    nghiepVu: "Phân bổ Cụm máy",
    khuVuc: uniqueStatues.join(", "),
    doiTuong: lastClusterStr,
    duAn,
    chiTiet: `${uniqueStatues.length} cụm tượng → ${lastClusterStr}`,
    trangThaiMoi: lastClusterStr,
    nguoiThucHien: params.nguoiGan,
    ghiChu: auditNote,
  });

  return { updatedCount: uniqueStatues.length, clusterStr: lastClusterStr };
}
