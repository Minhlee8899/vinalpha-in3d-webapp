import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole, isTopBossRole } from "@/lib/auth";
import {
  classifyFaultOnServer,
  getAiFaultLearningSummary,
  syncAiFaultLearningFromSheets,
} from "@/lib/error-learning";
import { loadLiveUserTeamContext } from "@/lib/teams";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const summary = await getAiFaultLearningSummary(false);
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải bộ nhớ AI học lỗi" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      action?: "classify" | "learn_from_history";
      nhomLoi?: string;
      tinhTrangLoi?: string;
      chiTietKhac?: string;
    };

    if (body.action === "learn_from_history") {
      const { ctx } = await loadLiveUserTeamContext(user, true);
      const allowed =
        ctx.isBoss ||
        ctx.isManager ||
        isTopBossRole(user.vaiTro) ||
        isManagerRole(user.vaiTro);
      if (!allowed) {
        return NextResponse.json(
          { error: "Chỉ Quản lý / Trưởng Bộ phận được đồng bộ huấn luyện AI" },
          { status: 403 }
        );
      }
      const summary = await syncAiFaultLearningFromSheets();
      return NextResponse.json({ ok: true, ...summary });
    }

    const tinhTrangLoi = String(body.tinhTrangLoi || "").trim();
    if (!tinhTrangLoi) {
      return NextResponse.json(
        { error: "Thiếu mô tả lỗi cần phân loại" },
        { status: 400 }
      );
    }

    const classification = await classifyFaultOnServer({
      nhomLoi: body.nhomLoi,
      tinhTrangLoi,
      chiTietKhac: body.chiTietKhac,
      persistGemini: true,
    });
    return NextResponse.json({ ok: true, classification });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi phân loại lỗi AI" },
      { status: 500 }
    );
  }
}
