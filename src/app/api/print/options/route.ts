import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  buildAllocationMap,
  ClusterTab,
  CLUSTER_TABS,
  loadFactorySnapshot,
} from "@/lib/factory";

export async function GET(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const cumParam = (req.nextUrl.searchParams.get("cum") || "Cụm A").trim() as ClusterTab;
  const clusterTab: ClusterTab = CLUSTER_TABS.includes(cumParam) ? cumParam : "Cụm A";

  try {
    const snapshot = await loadFactorySnapshot(false);
    const { projectRows, runs, data } = snapshot;
    const allocMap = buildAllocationMap(data["Phân bổ Cụm máy"] || []);

    // Files blocked from re-picking because already active or done on any cluster
    const blockedKeys = new Set<string>();
    for (const r of runs) {
      if (["Đang in", "Chờ bàn giao", "Hoàn thành", "Đạt"].includes(r.trangThai)) {
        blockedKeys.add(`${r.duAn} | ${r.cumChiTiet} | ${r.tenFile}`);
      }
    }

    const readyStatuses = new Set(["Đã cắt", "Chờ in lại (Bỏ)", "Chờ in", "Chưa hoàn thành"]);
    const tree: Record<
      string,
      Record<string, Array<{ tenFile: string; trangThai: string; priority: number }>>
    > = {};

    for (const p of projectRows) {
      if (!p.duAn || !p.cumChiTiet || !p.tenFile) continue;
      if (!readyStatuses.has(p.trangThai)) continue;
      if (blockedKeys.has(`${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`)) continue;

      const allocKey = `${p.duAn} | ${p.cumChiTiet}`;
      const allowedClusters = allocMap.get(allocKey);
      if (allowedClusters && !allowedClusters.has(clusterTab)) continue;

      if (!tree[p.duAn]) tree[p.duAn] = {};
      if (!tree[p.duAn][p.cumChiTiet]) tree[p.duAn][p.cumChiTiet] = [];

      const priority =
        p.trangThai === "Đã cắt" ? 1 : p.trangThai === "Chờ in lại (Bỏ)" ? 2 : 3;
      tree[p.duAn][p.cumChiTiet].push({
        tenFile: p.tenFile,
        trangThai: p.trangThai,
        priority,
      });
    }

    for (const da of Object.keys(tree)) {
      for (const cum of Object.keys(tree[da])) {
        tree[da][cum].sort((a, b) =>
          a.priority !== b.priority
            ? a.priority - b.priority
            : a.tenFile.localeCompare(b.tenFile, "vi")
        );
      }
    }

    return NextResponse.json({ clusterTab, tree });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách file" },
      { status: 500 }
    );
  }
}
