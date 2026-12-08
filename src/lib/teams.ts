import { isManagerRole, isTopBossRole } from "./auth";
import type { ClusterTab } from "./constants";
import {
  ensureTabExists,
  getTabRows,
  getVnNowParts,
  overwriteTabRows,
} from "./sheets";
import {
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

export function buildUserTeamContext(
  sessionUser: { maNv: string; tenNv: string; vaiTro: string },
  webRows: string[][],
  teams: TeamInfo[]
): UserTeamContext {
  const accRow = webRows.find(
    (r, idx) => idx > 0 && (r[0] || "").trim() === sessionUser.maNv
  );
  const vaiTro = (accRow?.[2] || sessionUser.vaiTro || "").trim();
  const tenNv = (accRow?.[1] || sessionUser.tenNv || "").trim();
  const isLocked = (accRow?.[4] || "").trim() === "Đã khóa";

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
    canCreateOrEditProject,
    canFillProjectFiles,
    teamNames,
    allowedClusters,
  };
}

export async function loadLiveUserTeamContext(
  sessionUser: { maNv: string; tenNv: string; vaiTro: string },
  bypassCache = false
): Promise<{
  ctx: UserTeamContext;
  teams: TeamInfo[];
  webRows: string[][];
}> {
  const [webRows, teams] = await Promise.all([
    getTabRows("Tài khoản Web", bypassCache),
    loadTeamsSafe(bypassCache),
  ]);
  const ctx = buildUserTeamContext(sessionUser, webRows, teams);
  return { ctx, teams, webRows };
}
