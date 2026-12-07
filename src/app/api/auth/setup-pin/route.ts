import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog, appendRow, getTabRows, getVnNowParts } from "@/lib/sheets";
import { hashPin, SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { maNv?: string; pin?: string };
    const maNv = String(body.maNv || "").trim();
    const pin = String(body.pin || "").trim();
    if (!maNv || !/^\d{4,8}$/.test(pin)) {
      return NextResponse.json(
        { error: "Mã PIN phải gồm 4 đến 8 chữ số" },
        { status: 400 }
      );
    }

    const webRows = await getTabRows("Tài khoản Web", true);
    if (webRows.some((r, idx) => idx > 0 && (r[0] || "").trim() === maNv)) {
      return NextResponse.json(
        { error: "Mã NV này đã có tài khoản Web, vui lòng đăng nhập bằng PIN" },
        { status: 409 }
      );
    }

    const nvRows = await getTabRows("Nhân viên", true);
    let found: { tenNv: string; vaiTro: string } | null = null;
    for (let i = 1; i < nvRows.length; i++) {
      const r = nvRows[i];
      if ((r[0] || "").trim() === maNv) {
        found = {
          tenNv: (r[1] || "").trim(),
          vaiTro: (r[3] || "").trim() || "Nhân viên vận hành",
        };
        break;
      }
    }

    if (!found) {
      return NextResponse.json(
        { error: "Mã NV chưa có trong danh sách Nhân viên. Vui lòng dùng mục Đăng ký mới." },
        { status: 404 }
      );
    }

    const vn = getVnNowParts();
    await appendRow("Tài khoản Web", [
      maNv,
      found.tenNv,
      found.vaiTro,
      hashPin(pin),
      "Hoạt động",
      vn.dateTimeStr,
      "Tự kích hoạt (DS Nhân viên)",
      "Đặt PIN lần đầu",
    ]);

    await appendAuditLog({
      nghiepVu: "Kích hoạt Tài khoản Web",
      khuVuc: "Nhân sự",
      doiTuong: `${found.tenNv} (${maNv})`,
      trangThaiMoi: "Hoạt động",
      nguoiThucHien: found.tenNv,
      ghiChu: `Vai trò: ${found.vaiTro}`,
    });

    const user = { maNv, tenNv: found.tenNv, vaiTro: found.vaiTro };
    const token = signSessionToken(user);
    const res = NextResponse.json({ ok: true, user });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đặt PIN" },
      { status: 500 }
    );
  }
}
