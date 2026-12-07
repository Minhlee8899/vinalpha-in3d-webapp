import { NextRequest, NextResponse } from "next/server";
import { buildTelegramAiSection } from "@/lib/ai-gemini";
import { loadFactorySnapshot } from "@/lib/factory";
import {
  buildKpiReportHtml,
  buildShiftOrDailyReportHtml,
  sendTelegramAlert,
} from "@/lib/telegram";

export async function GET(req: NextRequest) {
  const isVercelCron = req.headers.get("x-vercel-cron") === "1";
  const secretParam = req.nextUrl.searchParams.get("secret") || "";
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const expectedSecret =
    process.env.CRON_SECRET ||
    process.env.AUTH_SECRET ||
    "";

  const authorized =
    isVercelCron ||
    (Boolean(expectedSecret) &&
      (secretParam === expectedSecret || bearer === expectedSecret));

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const typeParam = req.nextUrl.searchParams.get("type") || "daily";
    const type =
      typeParam === "shift" || typeParam === "weekly" ? typeParam : "daily";
    const snapshot = await loadFactorySnapshot(true);

    const html =
      type === "shift"
        ? buildShiftOrDailyReportHtml(snapshot, "shift")
        : type === "weekly"
        ? buildKpiReportHtml(snapshot, 7)
        : buildShiftOrDailyReportHtml(snapshot, "daily");

    const aiSection = await buildTelegramAiSection(type);
    const sent = await sendTelegramAlert("ketca", `${html}${aiSection}`);
    return NextResponse.json({ ok: sent.ok, type, sent });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cron Telegram error" },
      { status: 500 }
    );
  }
}
