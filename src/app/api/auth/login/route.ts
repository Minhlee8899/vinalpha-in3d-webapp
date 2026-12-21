import { NextRequest, NextResponse } from "next/server";
import { batchGetTabs } from "@/lib/sheets";
import { effectiveAccountRole, SESSION_COOKIE_NAME, signSessionToken, verifyPin } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { maNv?: string; pin?: string };
    const maNv = String(body.maNv || "").trim();
    const pin = String(body.pin || "").trim();
    if (!maNv || !pin) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Mã NV và PIN" },
        { status: 400 }
      );
    }

    const webRows = (await batchGetTabs(["Tài khoản Web"], "J", true, false))["Tài khoản Web"] || [];
    for (let i = 1; i < webRows.length; i++) {
      const r = webRows[i];
      if ((r[0] || "").trim() === maNv) {
        const status = (r[4] || "").trim();
        if (status === "Chờ duyệt") {
          return NextResponse.json(
            { error: "Tài khoản đang chờ TBP / Trưởng ca duyệt" },
            { status: 403 }
          );
        }
        if (status !== "Hoạt động") {
          return NextResponse.json(
            { error: `Tài khoản đang bị khóa (${status})` },
            { status: 403 }
          );
        }
        if (!verifyPin(pin, (r[3] || "").trim())) {
          return NextResponse.json({ error: "Sai mã PIN" }, { status: 401 });
        }
        const user = {
          maNv,
          tenNv: (r[1] || "").trim(),
          vaiTro: effectiveAccountRole(r),
          chucVu: r[2]?.trim(),
        };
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

    return NextResponse.json(
      { error: "Không tìm thấy tài khoản. Hãy đặt PIN hoặc đăng ký mới." },
      { status: 404 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đăng nhập" },
      { status: 500 }
    );
  }
}
