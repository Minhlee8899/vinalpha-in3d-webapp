import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLog,
  appendRow,
  batchGetTabs,
  batchUpdateCells,
  getVnNowParts,
} from "@/lib/sheets";
import { hasFullAccessGrant, hashPin, SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";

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

    const data = await batchGetTabs(["Tài khoản Web", "Nhân viên"], "J", true, false);
    const webRows = data["Tài khoản Web"] || [];
    const nvRows = data["Nhân viên"] || [];
    const vn = getVnNowParts();

    // If account exists in Tài khoản Web with empty PIN (after manager cleared PIN), update D{rowNum}
    for (let i = 1; i < webRows.length; i++) {
      const r = webRows[i];
      if ((r[0] || "").trim() === maNv) {
        const existingPinHash = (r[3] || "").trim();
        const status = (r[4] || "").trim();
        if (existingPinHash) {
          return NextResponse.json(
            { error: "Mã NV này đã có tài khoản Web, vui lòng đăng nhập bằng PIN" },
            { status: 409 }
          );
        }
        if (status !== "Hoạt động") {
          return NextResponse.json(
            { error: `Tài khoản đang ở trạng thái ${status}` },
            { status: 403 }
          );
        }
        if (hasFullAccessGrant(r)) {
          return NextResponse.json({ error: "Tài khoản toàn quyền cần khôi phục PIN qua quản trị hệ thống." }, { status: 403 });
        }
        const rowNum = i + 1;
        const tenNv = (r[1] || "").trim();
        const vaiTro = (r[2] || "").trim() || "Nhân viên vận hành";
        await batchUpdateCells(
          [
            {
              range: `'Tài khoản Web'!D${rowNum}`,
              values: [[hashPin(pin)]],
            },
          ],
          ["Tài khoản Web"]
        );
        await appendAuditLog({
          nghiepVu: "Đặt lại PIN cá nhân",
          khuVuc: "Nhân sự",
          doiTuong: `${tenNv} (${maNv})`,
          trangThaiMoi: "Hoạt động",
          nguoiThucHien: tenNv,
          ghiChu: "Tự đặt PIN sau khi được reset",
        });

        const user = { maNv, tenNv, vaiTro };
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
      }
    }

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
        {
          error:
            "Mã NV chưa có trong danh sách Nhân viên. Vui lòng dùng mục Tự đăng ký.",
        },
        { status: 404 }
      );
    }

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
