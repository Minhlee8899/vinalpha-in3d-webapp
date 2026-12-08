import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { askFactoryAssistantDeep, getAiConfig } from "@/lib/ai-gemini";
import { type AiAgentDataset, runLocalDeepFallback } from "@/lib/ai-tools";
import { buildFactoryBootstrap, loadFactorySnapshot } from "@/lib/factory";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      question?: string;
      history?: Array<{ role: "user" | "assistant"; text: string }>;
    };
    const question = String(body.question || "").trim();
    if (!question) {
      return NextResponse.json(
        { error: "Vui lòng nhập câu hỏi về tình hình xưởng" },
        { status: 400 }
      );
    }

    const [snapshot, bootstrap] = await Promise.all([
      loadFactorySnapshot(false, ["Tài khoản Web", "Nhân viên"]),
      buildFactoryBootstrap(user, false),
    ]);

    const dataset: AiAgentDataset = {
      bootstrap,
      allRuns: snapshot.runs,
      allInventoryRows: snapshot.data["Biến động Kho"] || [],
    };

    const cfg = await getAiConfig();
    if (cfg.apiKey) {
      try {
        const res = await askFactoryAssistantDeep({
          question,
          history: body.history,
          dataset,
          canManage: bootstrap.permissions.canManage,
        });
        return NextResponse.json({
          ok: true,
          mode: "gemini",
          model: res.model,
          answer: res.answer,
          trace: res.trace,
        });
      } catch (gemErr) {
        const fallback = runLocalDeepFallback(question, dataset);
        return NextResponse.json({
          ok: true,
          mode: "local",
          model: "local-analytics",
          warning:
            gemErr instanceof Error
              ? `Gemini tạm gián đoạn (${gemErr.message}), đã chuyển sang Phân tích nội bộ.`
              : undefined,
          answer: fallback.answer,
          trace: fallback.trace,
        });
      }
    }

    const fallback = runLocalDeepFallback(question, dataset);
    return NextResponse.json({
      ok: true,
      mode: "local",
      model: "local-analytics",
      answer: fallback.answer,
      trace: fallback.trace,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi Trợ lý AI" },
      { status: 500 }
    );
  }
}
