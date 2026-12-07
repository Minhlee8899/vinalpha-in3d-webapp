import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole } from "@/lib/auth";
import { CLUSTER_TABS, ClusterTab, parseAllocationRows } from "@/lib/factory";
import {
  appendAuditLog,
  appendRow,
  batchUpdateCells,
  getTabRows,
  getVnNowParts,
} from "@/lib/sheets";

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

    const rows = await getTabRows("Phân bổ Cụm máy", true);
    const parsed = parseAllocationRows(rows);
    const existing = parsed.find(
      (a) => a.duAn === duAn && a.cumChiTiet === cumChiTiet
    );

    const vn = getVnNowParts();
    const clusterStr = clusters.join(" , ");
    const id = `${duAn} | ${cumChiTiet}`;

    if (existing) {
      await batchUpdateCells(
        [
          {
            range: `'Phân bổ Cụm máy'!A${existing.rowNum}:G${existing.rowNum}`,
            values: [
              [
                existing.id || id,
                duAn,
                cumChiTiet,
                clusterStr,
                user.tenNv,
                vn.dateTimeStr,
                ghiChu || existing.ghiChu,
              ],
            ],
          },
        ],
        ["Phân bổ Cụm máy"]
      );
    } else {
      await appendRow("Phân bổ Cụm máy", [
        id,
        duAn,
        cumChiTiet,
        clusterStr,
        user.tenNv,
        vn.dateTimeStr,
        ghiChu || "Phân bổ từ Web App",
      ]);
    }

    await appendAuditLog({
      nghiepVu: "Phân bổ Cụm máy",
      khuVuc: cumChiTiet,
      doiTuong: clusterStr,
      duAn,
      chiTiet: id,
      trangThaiMoi: clusterStr,
      nguoiThucHien: user.tenNv,
      ghiChu,
    });

    return NextResponse.json({
      ok: true,
      message: `Đã lưu phân bổ ${id} → ${clusterStr}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu phân bổ cụm máy" },
      { status: 500 }
    );
  }
}
