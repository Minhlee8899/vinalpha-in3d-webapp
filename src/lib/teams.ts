import {
  effectiveAccountRole,
  isManagerRole,
  isPostProcessLeadRole,
  isTopBossRole,
} from "./auth";
import { loadPostProcessTeams } from "./post-process";
import type { ClusterTab } from "./constants";
import {
  batchGetTabs,
  batchUpdateCells,
  type CellValue,
  ensureTabExists,
  ensureTabMinColumns,
  getTabRows,
  getVnNowParts,
  invalidateCache,
  overwriteTabRows,
} from "./sheets";
import {
  getPostProcessTeamIds,
  isPostProcessHeadRole,
  isPostProcessMemberRole,
  normalizeClusterList,
  type TeamInfo,
  type UserTeamContext,
} from "./team-rules";

export * from "./team-rules";

export const TEAMS_TAB = "Tổ đội";
export const TEAMS_HEADERS = [
  "Mã tổ",
  "Tên tổ đội",
  "Cụm máy phụ trách",
  "Mã KS Slicing",
  "Tên KS Slicing",
  "Thành viên (Mã NV)",
  "Ghi chú",
  "Cập nhật lúc",
];

let teamsCache: { data: TeamInfo[]; expiresAt: number } | null = null;

export function invalidateTeamsCache() {
  teamsCache = null;
}

export function parseTeamsRows(rows: string[][]): TeamInfo[] {
  const out: TeamInfo[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const id = (r[0] || "").trim();
    const tenTo = (r[1] || "").trim();
    if (!tenTo) continue;
    const allowedClusters = normalizeClusterList(r[2]);
    const slicerMaNv = (r[3] || "").trim();
    const slicerTenNv = (r[4] || "").trim();
    const memberMaNvs = Array.from(
      new Set(
        String(r[5] || "")
          .split(/[,;\r\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    out.push({
      id: id || `TO-${i}`,
      tenTo,
      allowedClusters,
      slicerMaNv,
      slicerTenNv,
      memberMaNvs,
      ghiChu: (r[6] || "").trim(),
      updatedAt: (r[7] || "").trim(),
    });
  }
  return out;
}

export async function loadTeamsSafe(bypassCache = false): Promise<TeamInfo[]> {
  const now = Date.now();
  if (!bypassCache && teamsCache && teamsCache.expiresAt > now) {
    return teamsCache.data;
  }
  try {
    const rows = await getTabRows(TEAMS_TAB, bypassCache);
    const parsed = parseTeamsRows(rows);
    teamsCache = { data: parsed, expiresAt: now + 5000 };
    return parsed;
  } catch {
    const empty: TeamInfo[] = [];
    teamsCache = { data: empty, expiresAt: now + 5000 };
    return empty;
  }
}

export async function saveTeamsList(teams: TeamInfo[]): Promise<void> {
  await ensureTabExists(TEAMS_TAB, TEAMS_HEADERS);
  const vn = getVnNowParts();
  const rows: (string | number | boolean)[][] = [TEAMS_HEADERS];
  for (const t of teams) {
    rows.push([
      t.id,
      t.tenTo,
      t.allowedClusters.join(" , "),
      t.slicerMaNv,
      t.slicerTenNv,
      t.memberMaNvs.join(" , "),
      t.ghiChu,
      t.updatedAt || vn.dateTimeStr,
    ]);
  }
  await overwriteTabRows(TEAMS_TAB, rows);
  teamsCache = { data: teams, expiresAt: Date.now() + 5000 };
}

/**
 * Synchronizes "Tổ đội" column on both "Tài khoản Web" (Col I) and "Nhân viên" (Col F)
 * directly from the authoritative teams list so every staff member's squad is mirrored cleanly.
 */
export async function syncStaffTeamColumns(teams: TeamInfo[]): Promise<void> {
  const teamsByMa = new Map<string, string[]>();
  const addTeamForMa = (ma: string, tenTo: string) => {
    const cleanMa = ma.trim();
    if (!cleanMa || !tenTo.trim()) return;
    const arr = teamsByMa.get(cleanMa) || [];
    if (!arr.some((x) => x.toLowerCase() === tenTo.trim().toLowerCase())) {
      arr.push(tenTo.trim());
    }
    teamsByMa.set(cleanMa, arr);
  };

  for (const t of teams) {
    for (const ma of t.memberMaNvs) {
      addTeamForMa(ma, t.tenTo);
    }
    if (t.slicerMaNv) {
      addTeamForMa(t.slicerMaNv, t.tenTo);
    }
  }

  await ensureTabMinColumns("Tài khoản Web", 9, [
    { colLetter: "I", colIndex0: 8, title: "Tổ đội" },
  ]);
  await ensureTabMinColumns("Nhân viên", 6, [
    { colLetter: "F", colIndex0: 5, title: "Tổ đội" },
  ]);

  const data = await batchGetTabs(["Tài khoản Web", "Nhân viên"], "I", true);
  const webRows = data["Tài khoản Web"] || [];
  const nvRows = data["Nhân viên"] || [];

  const updates: Array<{ range: string; values: CellValue[][] }> = [];
  for (let i = 1; i < webRows.length; i++) {
    const r = webRows[i];
    const ma = (r?.[0] || "").trim();
    if (!ma) continue;
    const nextStr = (teamsByMa.get(ma) || []).join(", ");
    const prevStr = (r?.[8] || "").trim();
    if (prevStr !== nextStr) {
      updates.push({
        range: `'Tài khoản Web'!I${i + 1}`,
        values: [[nextStr]],
      });
    }
  }

  for (let i = 1; i < nvRows.length; i++) {
    const r = nvRows[i];
    const ma = (r?.[0] || "").trim();
    if (!ma) continue;
    const nextStr = (teamsByMa.get(ma) || []).join(", ");
    const prevStr = (r?.[5] || "").trim();
    if (prevStr !== nextStr) {
      updates.push({
        range: `'Nhân viên'!F${i + 1}`,
        values: [[nextStr]],
      });
    }
  }

  if (updates.length > 0) {
    await batchUpdateCells(updates, ["Tài khoản Web", "Nhân viên"]);
  }
  invalidateCache(["Tài khoản Web", "Nhân viên", TEAMS_TAB]);
}

export function buildUserTeamContext(
  sessionUser: { maNv: string; tenNv: string; vaiTro: string },
  webRows: string[][],
  teams: TeamInfo[]
): UserTeamContext {
  const accRow = webRows.find(
    (r, idx) => idx > 0 && (r[0] || "").trim() === sessionUser.maNv
  );
  const vaiTro = accRow ? effectiveAccountRole(accRow) : sessionUser.vaiTro.trim();
  const tenNv = (accRow?.[1] || sessionUser.tenNv || "").trim();
  const isLocked = Boolean(accRow && !vaiTro);

  const colTeams = String(accRow?.[8] || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const teamSet = new Set<string>(colTeams);
  for (const t of teams) {
    if (
      t.memberMaNvs.includes(sessionUser.maNv) ||
      t.slicerMaNv === sessionUser.maNv
    ) {
      teamSet.add(t.tenTo);
    }
  }
  const teamNames = Array.from(teamSet);

  const isBoss = isTopBossRole(vaiTro);
  const isManager = isManagerRole(vaiTro);
  const isSlicerOnly = vaiTro === "Kỹ sư slicing";
  const canCreateOrEditProject = isBoss && !isLocked;
  const canFillProjectFiles = (isBoss || isSlicerOnly) && !isLocked;

  let allowedClusters: ClusterTab[] | null = null;
  if (!isBoss) {
    const clusterSet = new Set<ClusterTab>();
    for (const tName of teamNames) {
      const matchedTeam = teams.find(
        (t) => t.tenTo.trim().toLowerCase() === tName.trim().toLowerCase()
      );
      if (matchedTeam) {
        for (const c of matchedTeam.allowedClusters) {
          clusterSet.add(c);
        }
      }
    }
    if (clusterSet.size > 0) {
      allowedClusters = Array.from(clusterSet);
    }
  }

  return {
    maNv: sessionUser.maNv,
    tenNv,
    vaiTro,
    isLocked,
    isBoss,
    isManager,
    isSlicerOnly,
    isPostProcessLead: isPostProcessLeadRole(vaiTro),
    isPostProcessHead: isPostProcessHeadRole(vaiTro),
    isPostProcessMember: isPostProcessMemberRole(vaiTro),
    canCreateOrEditProject,
    canFillProjectFiles,
    teamNames,
    allowedClusters,
  };
}

export async function loadLiveUserTeamContext(
  sessionUser: { maNv: string; tenNv: string; vaiTro: string },
  bypassCache = false,
  prefetched?: Record<string, string[][]>
): Promise<{
  ctx: UserTeamContext;
  teams: TeamInfo[];
  webRows: string[][];
}> {
  const [webRows, teams] = prefetched
    ? [prefetched["Tài khoản Web"], parseTeamsRows(prefetched[TEAMS_TAB])] as const
    : await Promise.all([
        getTabRows("Tài khoản Web", bypassCache),
        loadTeamsSafe(bypassCache),
      ]);
  const ctx = buildUserTeamContext(sessionUser, webRows, teams);
  if (ctx.isPostProcessLead && !ctx.isLocked) {
    const postProcessTeams = await loadPostProcessTeams(bypassCache);
    ctx.postProcessTeamIds = getPostProcessTeamIds(ctx, postProcessTeams);
  }
  return { ctx, teams, webRows };
}
