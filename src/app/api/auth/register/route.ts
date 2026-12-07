import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog, appendRow, getTabRows, getVnNowParts } from "@/lib/sheets";
import { hashPin, ROLE_OPTIONS } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      maNv?: string;
      tenNv?: string;
      vaiTro?: string;
      pin?: string;
      ghiChu?: string;
    };
    const maNv = String(body.maNv || "").trim();
    const tenNv = String(body.tenNv || "").trim();
    const vaiTro = String(body.vaiTro || "Nhân viên vận hành").trim();
    const pin = String(body.pin || "").trim();
    const ghiChu = String(body.ghiChu || "").trim();

    if (!maNv || !tenNv) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Mã NV và Họ tên" },
        { status: 400 }
      );
    }
    if (!/^\d{4,8}$/.test(pin)) {
      return NextResponse.json(
        { error: "Mã PIN phải gồm 4 đến 8 chữ số" },
        { status: 400 }
      );
    }
    if (!ROLE_OPTIONS.includes(vaiTro)) {
      return NextResponse.json({ error: "Vai trò không hợp lệ" }, { status: 400 });
    }

    const webRows = await getTabRows("Tài khoản Web", true);
    if (webRows.some((r, idx) => idx > 0 && (r[0] || "").trim() === maNv)) {
      return NextResponse.json(
        { error: "Mã NV này đã tồn tại trong Tài khoản Web" },
        { status: 409 }
      );
    }

    const nvRows = await getTabRows("Nhân viên", true);
    const inNv = nvRows.some((r, idx) => idx > 0 && (r[0] || "").trim() === maNv);
    if (inNv) {
      return NextResponse.json(
        {
          error:
            "Mã NV này đã có sẵn trong danh sách Nhân viên! Vui lòng chuyển sang tab Đăng nhập để đặt PIN và vào làm luôn.",
        },
        { status: 409 }
      );
    }

    const vn = getVnNowParts();
    await appendRow("Tài khoản Web", [
      maNv,
      tenNv,
      vaiTro,
      hashPin(pin),
      "Chờ duyệt",
      vn.dateTimeStr,
      "",
      ghiChu || "Tự đăng ký qua Web",
    ]);

    await appendAuditLog({
      nghiepVu: "Đăng ký Tài khoản mới",
      khuVuc: "Nhân sự",
      doiTuong: `${tenNv} (${maNv})`,
      trangThaiMoi: "Chờ duyệt",
      nguoiThucHien: tenNv,
      ghiChu: `Vai trò đề xuất: ${vaiTro}`,
    });

    return NextResponse.json({
      ok: true,
      message: "Đã gửi yêu cầu đăng ký! Vui lòng báo TBP / Trưởng ca bấm Duyệt trên App.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đăng ký" },
      { status: 500 }
    );
  }
}
