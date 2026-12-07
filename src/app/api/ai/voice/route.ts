import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { formatOrTranscribeVoice, getAiConfig } from "@/lib/ai-gemini";

function extractLocalVoiceErrorFields(text: string): {
  cleanText: string;
  nhomLoi?: string;
  tinhTrangLoi?: string;
  phuongAn?: "Cắt" | "Bỏ" | "";
  klLoiGram?: number | null;
  chieuCaoCat?: number | null;
} {
  const s = text.trim();
  const lower = s.toLowerCase();

  let nhomLoi: string | undefined;
  if (lower.includes("file") || lower.includes("support") || lower.includes("gcode")) {
    nhomLoi = "Lỗi do file";
  } else if (lower.includes("nhân viên") || lower.includes("quên") || lower.includes("nhầm")) {
    nhomLoi = "Lỗi do nhân viên";
  } else {
    nhomLoi = "Lỗi do máy";
  }

  let tinhTrangLoi = s;
  if (lower.includes("lệch") || lower.includes("trượt")) tinhTrangLoi = "Lệch bước / Trượt bước";
  else if (lower.includes("support")) tinhTrangLoi = "Thiếu support / Gãy support";
  else if (lower.includes("tắc")) tinhTrangLoi = "Tắc đầu phun / Tắc nhựa";
  else if (lower.includes("kẹt")) tinhTrangLoi = "Kẹt nhựa cụm đùn";
  else if (lower.includes("bong") || lower.includes("tuột")) tinhTrangLoi = "Bong bàn / Tuột mẫu";
  else if (lower.includes("nhiệt")) tinhTrangLoi = "Lỗi nhiệt đầu phun / Bàn nhiệt";
  else if (lower.includes("điện") || lower.includes("đứng máy")) tinhTrangLoi = "Mất điện / Đứng máy giữa chừng";

  let phuongAn: "Cắt" | "Bỏ" | "" = "";
  if (lower.includes("cắt")) phuongAn = "Cắt";
  else if (lower.includes("bỏ") || lower.includes("hủy")) phuongAn = "Bỏ";

  const gramMatch = /(\d{1,5})\s*(?:g|gram|gam)\b/i.exec(s);
  const cutMatch = /(?:cao|cắt|z)\s*(\d{1,4}(?:[.,]\d+)?)\s*(?:mm|ly)?/i.exec(s);

  return {
    cleanText: s,
    nhomLoi,
    tinhTrangLoi,
    phuongAn,
    klLoiGram: gramMatch ? Number(gramMatch[1]) : null,
    chieuCaoCat: cutMatch ? Number(cutMatch[1].replace(",", ".")) : null,
  };
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      context?: "repair" | "error" | "maint";
      text?: string;
      audioBase64?: string;
      mimeType?: string;
    };
    const context = body.context || "repair";
    const text = String(body.text || "").trim();
    const audioBase64 = String(body.audioBase64 || "").trim();

    if (!text && !audioBase64) {
      return NextResponse.json(
        { error: "Chưa có nội dung giọng nói" },
        { status: 400 }
      );
    }

    const cfg = await getAiConfig();
    if (cfg.apiKey && cfg.enableVoiceAi) {
      const result = await formatOrTranscribeVoice({
        context,
        text,
        audioBase64,
        mimeType: body.mimeType,
      });
      return NextResponse.json({ ok: true, mode: "gemini", result });
    }

    if (audioBase64 && !text) {
      return NextResponse.json(
        {
          error:
            "Trình duyệt này cần Gemini API Key để nhận dạng file ghi âm (vào Cài đặt → Cấu hình AI)",
        },
        { status: 400 }
      );
    }

    if (context === "error") {
      return NextResponse.json({
        ok: true,
        mode: "local",
        result: extractLocalVoiceErrorFields(text),
      });
    }

    return NextResponse.json({
      ok: true,
      mode: "local",
      result: { cleanText: text },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý giọng nói" },
      { status: 500 }
    );
  }
}
