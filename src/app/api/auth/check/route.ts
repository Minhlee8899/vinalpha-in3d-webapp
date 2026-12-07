import { NextRequest, NextResponse } from "next/server";
import { getTabRows } from "@/lib/sheets";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { maNv?: string };
    const maNv = String(body.maNv || "").trim();
    if (!maNv) {
      return NextResponse.json({ error: "Vui lòng nhập Mã nhân viên" }, { status: 400 });
    }

    const webRows = await getTabRows("Tài khoản Web", true);
    for (let i = 1; i < webRows.length; i++) {
      const r = webRows[i];
      if ((r[0] || "").trim() === maNv) {
        const status = (r[4] || "").trim();
        return NextResponse.json({
          state:
            status === "Hoạt động"
              ? "ACTIVE"
              : status === "Chờ duyệt"
              ? "PENDING"
              : "LOCKED",
          maNv,
          tenNv: (r[1] || "").trim(),
          vaiTro: (r[2] || "").trim(),
          trangThai: status,
        });
      }
    }

    const nvRows = await getTabRows("Nhân viên", true);
    for (let i = 1; i < nvRows.length; i++) {
      const r = nvRows[i];
      if ((r[0] || "").trim() === maNv) {
        return NextResponse.json({
          state: "FIRST_SETUP",
          maNv,
          tenNv: (r[1] || "").trim(),
          vaiTro: (r[3] || "").trim() || "Nhân viên vận hành",
        });
      }
    }

    return NextResponse.json({
      state: "NOT_FOUND",
      maNv,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi hệ thống" },
      { status: 500 }
    );
  }
}
