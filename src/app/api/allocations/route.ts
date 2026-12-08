import { NextRequest, NextResponse } from "next/server";
import { upsertClusterAllocations } from "@/lib/allocations";
import { getCurrentUser } from "@/lib/auth";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import { loadLiveUserTeamContext } from "@/lib/teams";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const { ctx } = await loadLiveUserTeamContext(user, true);
    if (!ctx.isManager) {
      return NextResponse.json(
        { error: "Chỉ Trưởng Bộ phận / Quản lý / Trưởng ca được phân bổ cụm máy" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      duAn?: string;
      cumChiTiet?: string;
      clusters?: ClusterTab[];
      ghiChu?: string;
      toDoi?: string;
      slicerMaNv?: string;
      slicerTenNv?: string;
      hauKyMaNv?: string;
      hauKyTenNv?: string;
    };
    const duAn = String(body.duAn || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    const clusters = (Array.isArray(body.clusters) ? body.clusters : []).filter((c) =>
      CLUSTER_TABS.includes(c)
    );
    const ghiChu = String(body.ghiChu || "").trim();

    if (
      (body.toDoi !== undefined ||
        body.slicerMaNv !== undefined ||
        body.hauKyMaNv !== undefined) &&
      !ctx.isBoss
    ) {
      return NextResponse.json(
        {
          error:
            "Chỉ TBP / Quản lý mới được giao Tượng cho Tổ đội, KS Slicing & Đội Hậu kỳ",
        },
        { status: 403 }
      );
    }

    if (!duAn || !cumChiTiet) {
      return NextResponse.json(
        { error: "Vui lòng nhập Dự án và Cụm chi tiết" },
        { status: 400 }
      );
    }
    if (
      clusters.length === 0 &&
      body.toDoi === undefined &&
      body.slicerMaNv === undefined &&
      body.hauKyMaNv === undefined
    ) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 cụm máy hoặc Tổ đội / Slicing / Hậu kỳ" },
        { status: 400 }
      );
    }

    const res = await upsertClusterAllocations({
      duAn,
      statueNames: [cumChiTiet],
      clusters: clusters.length > 0 ? clusters : undefined,
      nguoiGan: ctx.tenNv,
      ghiChu,
      toDoi: body.toDoi,
      slicerMaNv: body.slicerMaNv,
      slicerTenNv: body.slicerTenNv,
      hauKyMaNv: body.hauKyMaNv,
      hauKyTenNv: body.hauKyTenNv,
    });

    return NextResponse.json({
      ok: true,
      message: `Đã lưu phân bổ ${duAn} | ${cumChiTiet} → ${res.clusterStr}${
        body.toDoi ? ` • Tổ: ${body.toDoi}` : ""
      }${body.hauKyTenNv ? ` • HK: ${body.hauKyTenNv}` : ""}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu phân bổ cụm máy" },
      { status: 500 }
    );
  }
}
