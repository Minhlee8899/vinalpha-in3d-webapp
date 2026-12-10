import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildFactoryBootstrap } from "@/lib/factory";

export async function GET(req: NextRequest) {
  const user = getCurrentUser({ allowPostProcessAccess: true });
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const fresh = req.nextUrl.searchParams.get("fresh") === "1";

  try {
    const data = await buildFactoryBootstrap(user, fresh);
    const etag = `W/"${createHash("sha256").update(JSON.stringify({ ...data, fetchedAt: "" })).digest("base64url")}"`;
    const headers = { "Cache-Control": "private, no-store", ETag: etag };
    const previousEtags = req.headers.get("if-none-match")?.split(",").map((value) => value.trim());
    if (previousEtags?.includes(etag)) {
      return new NextResponse(null, { status: 304, headers });
    }
    return NextResponse.json(data, { headers });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu xưởng" },
      { status: 500 }
    );
  }
}
