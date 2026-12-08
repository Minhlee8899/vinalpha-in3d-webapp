import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole } from "@/lib/auth";
import { upsertClusterAllocations } from "@/lib/allocations";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Trưởng Bộ phận / Quản lý / Trưởng ca được phân bổ cụm máy" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      duAn?: string;
      cumChiTiet?: string;
      clusters?: ClusterTab[];
      ghiChu?: string;
    };
    const duAn = String(body.duAn || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    const clusters = (Array.isArray(body.clusters) ? body.clusters : []).filter((c) =>
      CLUSTER_TABS.includes(c)
    );
    const ghiChu = String(body.ghiChu || "").trim();

    if (!duAn || !cumChiTiet || clusters.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập Dự án, Cụm chi tiết và chọn ít nhất 1 cụm máy" },
        { status: 400 }
      );
    }

    const res = await upsertClusterAllocations({
      duAn,
      statueNames: [cumChiTiet],
      clusters,
      nguoiGan: user.tenNv,
      ghiChu,
    });

    return NextResponse.json({
      ok: true,
      message: `Đã lưu phân bổ ${duAn} | ${cumChiTiet} → ${res.clusterStr}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu phân bổ cụm máy" },
      { status: 500 }
    );
  }
}
