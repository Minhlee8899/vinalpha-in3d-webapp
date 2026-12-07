import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole } from "@/lib/auth";
import { buildTelegramAiSection } from "@/lib/ai-gemini";
import { loadFactorySnapshot } from "@/lib/factory";
import { getVnNowParts } from "@/lib/sheets";
import {
  buildKpiReportHtml,
  buildShiftOrDailyReportHtml,
  escHtml,
  getTelegramConfig,
  sendTelegramAlert,
} from "@/lib/telegram";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Trưởng Bộ phận / Quản lý / Trưởng ca được gửi báo cáo Telegram" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      type?: "test" | "shift" | "daily" | "weekly";
      target?: "baotri" | "slicing" | "ketca";
    };
    const type = body.type || "shift";

    if (type === "test") {
      const cfg = await getTelegramConfig(true);
      if (!cfg.botToken) {
        return NextResponse.json(
          { error: "Chưa cấu hình Bot Token Telegram" },
          { status: 400 }
        );
      }

      const vn = getVnNowParts();
      const targets: Array<{ key: "baotri" | "slicing" | "ketca"; label: string; chatId: string }> = [
        { key: "baotri", label: "Bảo trì / Máy lỗi", chatId: cfg.chatIdBaoTri },
        { key: "slicing", label: "Slicing / Cắt file", chatId: cfg.chatIdSlicing },
        { key: "ketca", label: "Kết ca / Báo cáo", chatId: cfg.chatIdKetCa },
      ];
      const filtered = body.target
        ? targets.filter((t) => t.key === body.target)
        : targets.filter((t) => Boolean(t.chatId));

      if (filtered.length === 0) {
        return NextResponse.json(
          { error: "Chưa nhập Chat ID cho nhóm Telegram nào" },
          { status: 400 }
        );
      }

      const results: Array<{ key: string; label: string; ok: boolean; error?: string }> = [];
      for (const t of filtered) {
        const res = await sendTelegramAlert(
          t.key,
          `🔔 <b>TEST KẾT NỐI VINALPHA IN 3D WEB</b>\n• Nhóm: <b>${escHtml(t.label)}</b>\n• Lúc: ${escHtml(vn.dateTimeStr)} • Người gửi: ${escHtml(user.tenNv)}`
        );
        results.push({ key: t.key, label: t.label, ...res });
      }
      const okCount = results.filter((r) => r.ok).length;
      if (okCount === 0) {
        return NextResponse.json(
          {
            error: results.map((r) => `${r.label}: ${r.error || "Thất bại"}`).join(" | "),
            results,
          },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        results,
        message: `Đã gửi test thành công tới ${okCount}/${filtered.length} nhóm Telegram.`,
      });
    }

    const snapshot = await loadFactorySnapshot(true);
    let html = "";
    if (type === "shift") {
      html = buildShiftOrDailyReportHtml(snapshot, "shift");
    } else if (type === "daily") {
      html = buildShiftOrDailyReportHtml(snapshot, "daily");
    } else if (type === "weekly") {
      html = buildKpiReportHtml(snapshot, 7);
    } else {
      return NextResponse.json({ error: "Loại báo cáo không hợp lệ" }, { status: 400 });
    }

    const aiSection = await buildTelegramAiSection(type);
    const sent = await sendTelegramAlert("ketca", `${html}${aiSection}`);
    if (!sent.ok) {
      return NextResponse.json(
        { error: sent.error || "Không gửi được báo cáo Telegram" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Đã gửi báo cáo (${type}) lên nhóm Kết ca Telegram!`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi gửi báo cáo Telegram" },
      { status: 500 }
    );
  }
}
