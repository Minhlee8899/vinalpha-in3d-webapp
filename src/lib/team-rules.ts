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

export function isPostProcessLeadRole(vaiTro: string): boolean {
  const r = vaiTro.trim();
  return r === "Trưởng nhóm Hậu kỳ" || r === "Trưởng ca Hậu kỳ";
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
  if (ctx.isBoss) {
    return { ok: true };
  }
  if (ctx.isPostProcessLead) {
    return {
      ok: false,
      error: "Tài khoản Trưởng nhóm Hậu kỳ không có quyền thao tác phòng máy",
    };
  }
  if (!ctx.allowedClusters) {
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
  if (ctx.isBoss) {
    return { ok: true };
  }
  if (ctx.isPostProcessLead) {
    return {
      ok: false,
      error: "Tài khoản Trưởng nhóm Hậu kỳ không có quyền thao tác in trên máy",
    };
  }
  const team = String(alloc?.toDoi || "").trim();
  if (!team) {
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

export function canHauKyAccessStatue(
  ctx: UserTeamContext,
  alloc:
    | {
        cumChiTiet?: string;
        hauKyMaNv?: string;
        hauKyTenNv?: string;
      }
    | undefined
): { ok: boolean; error?: string } {
  if (ctx.isLocked) {
    return { ok: false, error: "Tài khoản của bạn đã bị khóa" };
  }
  if (ctx.isBoss) {
    return { ok: true };
  }
  if (!ctx.isPostProcessLead) {
    return {
      ok: false,
      error: "Chỉ Trưởng nhóm Hậu kỳ hoặc TBP / Quản lý mới được thao tác bước Hậu kỳ",
    };
  }
  const hkMa = String(alloc?.hauKyMaNv || "").trim();
  const hkTen = String(alloc?.hauKyTenNv || "").trim();
  if (!hkMa) {
    return {
      ok: false,
      error: `Tượng "${alloc?.cumChiTiet || ""}" chưa được giao cho Đội Hậu kỳ của bạn`,
    };
  }
  if (hkMa === ctx.maNv) {
    return { ok: true };
  }
  return {
    ok: false,
    error: `Tượng "${alloc?.cumChiTiet || ""}" đã giao cho Trưởng nhóm Hậu kỳ ${hkTen || hkMa}`,
  };
}
