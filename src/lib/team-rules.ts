import { CLUSTER_TABS, type ClusterTab } from "./constants";

export interface TeamInfo {
  id: string;
  tenTo: string;
  allowedClusters: ClusterTab[];
  slicerMaNv: string;
  slicerTenNv: string;
  memberMaNvs: string[];
  ghiChu: string;
  updatedAt: string;
}

export interface UserTeamContext {
  maNv: string;
  tenNv: string;
  vaiTro: string;
  isLocked: boolean;
  isBoss: boolean;
  isManager: boolean;
  isSlicerOnly: boolean;
  isPostProcessLead?: boolean;
  canCreateOrEditProject: boolean;
  canFillProjectFiles: boolean;
  teamNames: string[];
  allowedClusters: ClusterTab[] | null;
}

export function normalizeClusterList(raw: string | undefined): ClusterTab[] {
  const out: ClusterTab[] = [];
  for (const part of String(raw || "").split(",")) {
    const c = part.trim() as ClusterTab;
    if (CLUSTER_TABS.includes(c) && !out.includes(c)) {
      out.push(c);
    }
  }
  return out;
}

export function canUserAccessCluster(
  ctx: UserTeamContext,
  cluster: ClusterTab
): { ok: boolean; error?: string } {
  if (ctx.isLocked) {
    return { ok: false, error: "Tài khoản của bạn đã bị khóa" };
  }
  if (ctx.isBoss || !ctx.allowedClusters) {
    return { ok: true };
  }
  if (!ctx.allowedClusters.includes(cluster)) {
    return {
      ok: false,
      error: `Bạn thuộc [${ctx.teamNames.join(", ")}] chỉ được thao tác trên [${ctx.allowedClusters.join(", ")}], không thao tác được trên ${cluster}`,
    };
  }
  return { ok: true };
}

export function canUserOperateStatue(
  ctx: UserTeamContext,
  alloc: { cumChiTiet?: string; toDoi?: string } | undefined
): { ok: boolean; error?: string } {
  if (ctx.isLocked) {
    return { ok: false, error: "Tài khoản của bạn đã bị khóa" };
  }
  const team = String(alloc?.toDoi || "").trim();
  if (ctx.isBoss || !team) {
    return { ok: true };
  }
  const matched = ctx.teamNames.some(
    (t) => t.trim().toLowerCase() === team.toLowerCase()
  );
  if (!matched) {
    return {
      ok: false,
      error: `Tượng "${alloc?.cumChiTiet || ""}" đã giao cho "${team}" (bạn thuộc: ${
        ctx.teamNames.join(", ") || "Chưa xếp tổ"
      })`,
    };
  }
  return { ok: true };
}

export function canSlicerModifyStatueFiles(
  ctx: UserTeamContext,
  alloc:
    | {
        cumChiTiet?: string;
        toDoi?: string;
        slicerMaNv?: string;
        slicerTenNv?: string;
      }
    | undefined
): { ok: boolean; error?: string } {
  if (ctx.isLocked) {
    return { ok: false, error: "Tài khoản của bạn đã bị khóa" };
  }
  if (ctx.isBoss) {
    return { ok: true };
  }
  if (!ctx.isSlicerOnly) {
    return {
      ok: false,
      error: "Chỉ TBP / Quản lý hoặc Kỹ sư Slicing được thao tác file dự án",
    };
  }
  const slicerMa = String(alloc?.slicerMaNv || "").trim();
  if (slicerMa) {
    if (slicerMa === ctx.maNv) {
      return { ok: true };
    }
    return {
      ok: false,
      error: `Tượng "${alloc?.cumChiTiet || ""}" được gắn riêng cho KS Slicing ${
        alloc?.slicerTenNv || slicerMa
      }`,
    };
  }
  const team = String(alloc?.toDoi || "").trim();
  if (team) {
    const matched = ctx.teamNames.some(
      (t) => t.trim().toLowerCase() === team.toLowerCase()
    );
    if (!matched) {
      return {
        ok: false,
        error: `Tượng "${alloc?.cumChiTiet || ""}" thuộc "${team}", ngoài phạm vi tổ đội của bạn`,
      };
    }
  }
  return { ok: true };
}
