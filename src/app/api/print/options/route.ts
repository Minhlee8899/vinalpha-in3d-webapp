import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isPostProcessLeadRole, isTopBossRole } from "@/lib/auth";
import {
  buildPrintOptionsByCluster,
  ClusterTab,
  CLUSTER_TABS,
  loadFactorySnapshot,
} from "@/lib/factory";
import { loadLiveUserTeamContext } from "@/lib/teams";

export async function GET(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (isPostProcessLeadRole(user.vaiTro) && !isTopBossRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Trưởng nhóm Hậu kỳ không có quyền xem lệnh in phòng máy" },
      { status: 403 }
    );
  }

  const cumParam = (req.nextUrl.searchParams.get("cum") || "Cụm A").trim() as ClusterTab;
  const clusterTab: ClusterTab = CLUSTER_TABS.includes(cumParam) ? cumParam : "Cụm A";

  try {
    const [snapshot, { ctx }] = await Promise.all([
      loadFactorySnapshot(false),
      loadLiveUserTeamContext(user, false),
    ]);
    const byCluster = buildPrintOptionsByCluster(snapshot, ctx);
    return NextResponse.json({ clusterTab, tree: byCluster[clusterTab] || {} });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách file" },
      { status: 500 }
    );
  }
}
