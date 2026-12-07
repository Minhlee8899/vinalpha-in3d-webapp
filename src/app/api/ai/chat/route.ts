import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  answerFactoryQuestionLocal,
  buildFactoryAiSummaryPayload,
} from "@/lib/ai-analytics";
import { askFactoryAssistant, getAiConfig } from "@/lib/ai-gemini";
import { buildFactoryBootstrap } from "@/lib/factory";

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

    const bootstrap = await buildFactoryBootstrap(user, false);
    const summaryPayload = buildFactoryAiSummaryPayload({
      machines: bootstrap.machines,
      insights: bootstrap.aiInsights,
      clusterPlasticBalances: bootstrap.clusterPlasticBalances,
      projectStats: bootstrap.stats.projects,
      clusterOverview: bootstrap.stats.clusterOverview,
      errorGroups: bootstrap.stats.errorGroups,
      handoverCount: bootstrap.handoverItems.length,
      slicingCount: bootstrap.slicingItems.length,
      lowStockNames: bootstrap.materials
        .filter((m) => m.sapHet)
        .map((m) => `${m.tenVt} (${m.tonSoSach} ${m.donVi})`),
    });

    const cfg = await getAiConfig();
    if (cfg.apiKey) {
      try {
        const res = await askFactoryAssistant({
          question,
          history: body.history,
          summaryPayload,
        });
        return NextResponse.json({
          ok: true,
          mode: "gemini",
          model: res.model,
          answer: res.answer,
        });
      } catch (gemErr) {
        const fallback = answerFactoryQuestionLocal(question, summaryPayload);
        return NextResponse.json({
          ok: true,
          mode: "local",
          model: "local-analytics",
          warning:
            gemErr instanceof Error
              ? `Gemini tạm gián đoạn (${gemErr.message}), đã chuyển sang Phân tích nội bộ.`
              : undefined,
          answer: fallback,
        });
      }
    }

    const answer = answerFactoryQuestionLocal(question, summaryPayload);
    return NextResponse.json({
      ok: true,
      mode: "local",
      model: "local-analytics",
      answer,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi Trợ lý AI" },
      { status: 500 }
    );
  }
}
