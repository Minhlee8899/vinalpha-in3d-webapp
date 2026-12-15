import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildFactoryBootstrap } from "@/lib/factory";
import { FACTORY_PARTS, FACTORY_PARTS_HEADER, FACTORY_REUSE_HEADER } from "@/lib/factory-parts";
import { isFactoryView, selectFactoryView } from "@/lib/factory-view";

export async function GET(req: NextRequest) {
  const user = getCurrentUser({ allowPostProcessAccess: true });
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const params = req.nextUrl.searchParams;
  const fresh = params.get("fresh") === "1";
  const view = params.get("view");
  if (view !== null && !isFactoryView(view)) {
    return NextResponse.json({ error: "Màn hình đồng bộ không hợp lệ" }, { status: 400 });
  }

  try {
    const bootstrap = await buildFactoryBootstrap(user, fresh);
    const data = view === null ? bootstrap : selectFactoryView(bootstrap, view, {
      report: params.get("report"),
      reportDays: [7, 30, 45].find((days) => String(days) === params.get("days")),
      search: params.get("lookup") === "1" ? {
        catalog: params.get("catalog") === "1",
        project: params.get("project") || undefined,
        cluster: params.get("cluster") || undefined,
        status: params.get("status") || undefined,
        term: params.get("q")?.slice(0, 200),
        page: Math.max(1, Math.trunc(Number(params.get("page"))) || 1),
        edit: params.get("edit") === "1",
      } : undefined,
      machineId: params.get("machine"),
      statue: params.get("statue") === "1",
      statueProject: params.get("statueProject") || undefined,
      statueCluster: params.get("statueCluster") || undefined,
      qr: params.get("qr") === "1",
    });
    const etag = `W/"${createHash("sha256").update(JSON.stringify({ ...data, fetchedAt: "" })).digest("base64url")}"`;
    const headers = { "Cache-Control": "private, no-store", ETag: etag };
    const previousEtags = req.headers.get("if-none-match")?.split(",").map((value) => value.trim());
    if (previousEtags?.includes(etag)) {
      return new NextResponse(null, { status: 304, headers });
    }
    const knownParts = req.headers.get(FACTORY_PARTS_HEADER);
    if (view === null || knownParts === null) return NextResponse.json(data, { headers });

    const previousParts = new Set(knownParts.split(","));
    const body: Record<string, unknown> = { ...data };
    const parts: string[] = [];
    const unchanged: string[] = [];
    for (const key of FACTORY_PARTS) {
      const json = JSON.stringify(body[key]);
      // Small fields cost less to resend than to negotiate individually.
      if (!json || json.length < 1024) continue;
      const hash = createHash("sha256").update(json).digest("base64url").slice(0, 22);
      const part = key + "=" + hash;
      parts.push(part);
      if (previousParts.has(part)) {
        unchanged.push(key);
        delete body[key];
      }
    }
    return NextResponse.json(body, {
      headers: {
        ...headers,
        [FACTORY_PARTS_HEADER]: parts.join(","),
        [FACTORY_REUSE_HEADER]: unchanged.join(","),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu xưởng" },
      { status: 500 }
    );
  }
}
