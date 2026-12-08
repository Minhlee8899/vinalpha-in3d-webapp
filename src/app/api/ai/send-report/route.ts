import { NextRequest, NextResponse } from "next/server";
import type { AiFormulaStep } from "@/lib/ai-tools";
import { getCurrentUser, isManagerRole } from "@/lib/auth";
import { appendAuditLog, getVnNowParts } from "@/lib/sheets";
import { escHtml, sendTelegramAlert } from "@/lib/telegram";

function markdownBoldToTelegramHtml(raw: string): string {
  const escaped = escHtml(raw);
  return escaped.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Quản lý / Trưởng Bộ phận / Trưởng ca được gửi báo cáo AI lên Telegram" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      target?: "ketca" | "baotri" | "slicing";
      question?: string;
      answer?: string;
      formulas?: AiFormulaStep[];
    };

    const target: "ketca" | "baotri" | "slicing" =
      body.target === "baotri"
        ? "baotri"
        : body.target === "slicing"
        ? "slicing"
        : "ketca";
    const answer = String(body.answer || "").trim();
    if (!answer) {
      return NextResponse.json(
        { error: "Thiếu nội dung báo cáo AI để gửi" },
        { status: 400 }
      );
    }

    const vn = getVnNowParts();
    const parts: string[] = [
      `🧠 <b>BÁO CÁO PHÂN TÍCH AI XƯỞNG</b>`,
      `<i>${escHtml(vn.dateTimeStr)} • ${escHtml(vn.shift)} • Người gửi: ${escHtml(
        user.tenNv
      )}</i>`,
    ];

    if (body.question?.trim()) {
      parts.push(`❓ <b>Yêu cầu:</b> ${escHtml(body.question.trim())}`);
    }

    const validFormulas = Array.isArray(body.formulas)
      ? body.formulas.filter((f) => f && f.value !== null)
      : [];
    if (validFormulas.length > 0) {
      const fLines = validFormulas.slice(0, 6).map(
        (f) =>
          `• ${escHtml(f.label)}: <code>${escHtml(f.substituted)}</code> = <b>${escHtml(
            String(f.value)
          )}${f.unit ? ` ${escHtml(f.unit)}` : ""}</b>`
      );
      parts.push(`📐 <b>Công thức &amp; Kết quả:</b>\n${fLines.join("\n")}`);
    }

    parts.push(markdownBoldToTelegramHtml(answer));

    let html = parts.join("\n\n");
    if (html.length > 3800) {
      html = `${html.slice(0, 3780)}...`;
    }

    const sendRes = await sendTelegramAlert(target, html);
    if (!sendRes.ok) {
      return NextResponse.json(
        { error: sendRes.error || "Không gửi được báo cáo Telegram" },
        { status: 400 }
      );
    }

    await appendAuditLog({
      nghiepVu: "Gửi báo cáo AI Telegram",
      khuVuc: `Telegram (${target})`,
      doiTuong: body.question?.trim() || "Báo cáo AI",
      chiTiet: answer.slice(0, 140),
      trangThaiMoi: "Đã gửi",
      nguoiThucHien: user.tenNv,
    });

    const targetName =
      target === "baotri"
        ? "Bảo trì"
        : target === "slicing"
        ? "Slicing"
        : "Kết ca";

    return NextResponse.json({
      ok: true,
      message: `Đã gửi báo cáo AI lên nhóm Telegram ${targetName}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi gửi báo cáo AI" },
      { status: 500 }
    );
  }
}
