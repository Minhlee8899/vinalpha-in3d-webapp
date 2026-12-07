import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { appendRow, getVnNowParts, shortUid } from "@/lib/sheets";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as { dataUrl?: string; source?: string };
    const dataUrl = String(body.dataUrl || "").trim();
    const source = String(body.source || "Web").trim();

    if (!dataUrl.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "Dữ liệu ảnh không hợp lệ" },
        { status: 400 }
      );
    }
    if (dataUrl.length > 49000) {
      return NextResponse.json(
        { error: "Ảnh sau nén vẫn quá 49KB, vui lòng chụp lại ảnh nhỏ hơn" },
        { status: 400 }
      );
    }

    const vn = getVnNowParts();
    const id = `IMG-${shortUid(8)}`;
    await appendRow("Kho Ảnh Web", [
      id,
      vn.dateTimeStr,
      `${source} (${user.tenNv})`,
      dataUrl,
    ]);

    return NextResponse.json({
      ok: true,
      id,
      url: `/api/image/${id}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu ảnh" },
      { status: 500 }
    );
  }
}
