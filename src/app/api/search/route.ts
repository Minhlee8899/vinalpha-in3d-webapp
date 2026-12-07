import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole } from "@/lib/auth";
import { loadFactorySnapshot } from "@/lib/factory";

export async function GET(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const statusFilter = (req.nextUrl.searchParams.get("status") || "").trim();

  try {
    const snapshot = await loadFactorySnapshot(false);
    let rows = snapshot.projectRows.filter(
      (p) => p.tenFile && p.trangThai !== "Yêu cầu dự án" && p.trangThai !== "Cắt chờ in"
    );

    if (statusFilter) {
      rows = rows.filter((p) => p.trangThai === statusFilter);
    }
    if (q) {
      rows = rows.filter(
        (p) =>
          p.tenFile.toLowerCase().includes(q) ||
          p.cumChiTiet.toLowerCase().includes(q) ||
          p.duAn.toLowerCase().includes(q) ||
          p.mayIn.toLowerCase().includes(q)
      );
    }

    return NextResponse.json({
      total: rows.length,
      items: rows.slice(0, 120),
      canReprint: isManagerRole(user.vaiTro),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tra cứu" },
      { status: 500 }
    );
  }
}
