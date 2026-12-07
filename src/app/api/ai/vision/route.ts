import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  analyzeErrorPhoto,
  analyzePlasticPhoto,
  analyzeScalePhoto,
  getAiConfig,
} from "@/lib/ai-gemini";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      task?: "scale" | "error" | "plastic";
      imageDataUrl?: string;
    };
    const task = body.task;
    const imageDataUrl = String(body.imageDataUrl || "").trim();

    if (!task || !imageDataUrl) {
      return NextResponse.json(
        { error: "Thiếu ảnh hoặc loại phân tích AI Vision" },
        { status: 400 }
      );
    }

    const cfg = await getAiConfig();
    if (!cfg.apiKey) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình Gemini API Key (vào Cài đặt → Cấu hình AI để bật AI Vision đọc ảnh)",
        },
        { status: 400 }
      );
    }
    if (!cfg.enableVision) {
      return NextResponse.json(
        { error: "AI Vision đang tắt trong Cài đặt" },
        { status: 400 }
      );
    }

    if (task === "scale") {
      const result = await analyzeScalePhoto(imageDataUrl);
      return NextResponse.json({ ok: true, task, result });
    }
    if (task === "error") {
      const result = await analyzeErrorPhoto(imageDataUrl);
      return NextResponse.json({ ok: true, task, result });
    }
    if (task === "plastic") {
      const result = await analyzePlasticPhoto(imageDataUrl);
      return NextResponse.json({ ok: true, task, result });
    }

    return NextResponse.json(
      { error: "Tác vụ Vision không hợp lệ" },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi phân tích ảnh AI" },
      { status: 500 }
    );
  }
}
