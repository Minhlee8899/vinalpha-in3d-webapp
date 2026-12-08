import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole } from "@/lib/auth";
import {
  getAiConfig,
  maskApiKey,
  saveAiConfig,
  testGeminiConnection,
} from "@/lib/ai-gemini";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const cfg = await getAiConfig(false);
  return NextResponse.json({
    configured: Boolean(cfg.apiKey),
    source: cfg.source,
    maskedKey: maskApiKey(cfg.apiKey),
    model: cfg.model,
    enableVision: cfg.enableVision,
    enableTelegramAi: cfg.enableTelegramAi,
    enableVoiceAi: cfg.enableVoiceAi,
    enableUiAlerts: cfg.enableUiAlerts,
    updatedAt: cfg.updatedAt || "",
    updatedBy: cfg.updatedBy || "",
  });
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Trưởng Bộ phận / Quản lý được cấu hình AI" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      action?: "save" | "test";
      apiKey?: string;
      clearKey?: boolean;
      model?: string;
      enableVision?: boolean;
      enableTelegramAi?: boolean;
      enableVoiceAi?: boolean;
      enableUiAlerts?: boolean;
    };

    if (body.action === "test") {
      const test = await testGeminiConnection(body.apiKey, body.model);
      return NextResponse.json({
        ok: true,
        model: test.model,
        reply: test.reply,
        message: `Kết nối ${test.model} thành công: "${test.reply}"`,
      });
    }

    const saved = await saveAiConfig(
      {
        apiKey: body.apiKey,
        clearKey: body.clearKey,
        model: body.model,
        enableVision: body.enableVision,
        enableTelegramAi: body.enableTelegramAi,
        enableVoiceAi: body.enableVoiceAi,
        enableUiAlerts: body.enableUiAlerts,
      },
      user.tenNv
    );

    return NextResponse.json({
      ok: true,
      configured: Boolean(saved.apiKey),
      source: saved.source,
      maskedKey: maskApiKey(saved.apiKey),
      model: saved.model,
      enableVision: saved.enableVision,
      enableTelegramAi: saved.enableTelegramAi,
      enableVoiceAi: saved.enableVoiceAi,
      enableUiAlerts: saved.enableUiAlerts,
      updatedAt: saved.updatedAt || "",
      updatedBy: saved.updatedBy || "",
      message: saved.apiKey
        ? `Đã lưu cấu hình AI (${saved.model}) vào Sheet`
        : "Đã lưu cấu hình (chế độ Phân tích nội bộ — chưa gắn Gemini API Key)",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cấu hình AI" },
      { status: 500 }
    );
  }
}
