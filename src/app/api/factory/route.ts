import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildFactoryBootstrap } from "@/lib/factory";

export async function GET(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const fresh = req.nextUrl.searchParams.get("fresh") === "1";

  try {
    const data = await buildFactoryBootstrap(user, fresh);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu xưởng" },
      { status: 500 }
    );
  }
}
