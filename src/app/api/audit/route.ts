import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getTabRows } from "@/lib/sheets";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const rows = await getTabRows("Sổ cái Biến động", false);
    const items = [];
    const start = Math.max(1, rows.length - 120);
    for (let i = rows.length - 1; i >= start; i--) {
      const r = rows[i];
      if (!r || !r[0]) continue;
      items.push({
        id: (r[0] || "").trim(),
        thoiGian: (r[1] || "").trim(),
        nghiepVu: (r[3] || "").trim(),
        khuVuc: (r[4] || "").trim(),
        doiTuong: (r[5] || "").trim(),
        duAn: (r[6] || "").trim(),
        chiTiet: (r[7] || "").trim(),
        khoiLuong: (r[8] || "").trim(),
        trangThaiMoi: (r[9] || "").trim(),
        nguoiThucHien: (r[10] || "").trim(),
        ghiChu: (r[11] || "").trim(),
      });
    }
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải Sổ cái" },
      { status: 500 }
    );
  }
}
