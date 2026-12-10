import { CLUSTER_TABS, type ClusterTab } from "./constants";
import { parseAllocationRows } from "./factory";
import {
  appendAuditLog,
  appendRows,
  batchUpdateCells,
  type CellValue,
  ensureTabMinColumns,
  getTabRows,
  getVnNowParts,
} from "./sheets";

/**
 * Inserts or updates allowed machine clusters, squad ("Tổ đội"), Slicing
 * engineer, and Hậu kỳ team lead in "Phân bổ Cụm máy" for one or more statues of a project.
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
  hauKyMaNv?: string;
  hauKyTenNv?: string;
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
  const hasHauKyUpdate = params.hauKyMaNv !== undefined;

  if (!hasClusterUpdate && !hasTeamUpdate && !hasSlicerUpdate && !hasHauKyUpdate) {
    return { updatedCount: 0, clusterStr: "" };
  }

  const duAn = params.duAn.trim();
  const ghiChu = (params.ghiChu || "").trim();
  await ensureTabMinColumns("Phân bổ Cụm máy", 10, [
    { colLetter: "J", colIndex0: 9, title: "Đội Hậu kỳ" },
  ]);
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

    const nextHauKyMa =
      params.hauKyMaNv !== undefined
        ? params.hauKyMaNv.trim()
        : existing?.hauKyMaNv || "";
    const nextHauKyTen =
      params.hauKyMaNv !== undefined
        ? (params.hauKyTenNv || "").trim()
        : existing?.hauKyTenNv || "";
    const hauKyCell = nextHauKyMa
      ? `${nextHauKyMa}${nextHauKyTen ? ` | ${nextHauKyTen}` : ""}`
      : "";

    if (existing) {
      const replaceTeam = existing.hauKyTeamId && hasHauKyUpdate && nextHauKyMa !== existing.hauKyMaNv;
      const lastColumn = replaceTeam ? "K" : "J";
      updates.push({
        range: `'Phân bổ Cụm máy'!A${existing.rowNum}:${lastColumn}${existing.rowNum}`,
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
            hauKyCell,
            ...(replaceTeam ? [""] : []),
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
        hauKyCell,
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
    params.hauKyMaNv !== undefined
      ? `Hậu kỳ: ${params.hauKyTenNv || params.hauKyMaNv || "Chưa gán"}`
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
