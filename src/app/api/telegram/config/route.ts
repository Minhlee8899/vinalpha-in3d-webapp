import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole } from "@/lib/auth";
import {
  getTelegramConfig,
  maskBotToken,
  saveTelegramConfig,
} from "@/lib/telegram";

export async function GET(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Trưởng Bộ phận / Quản lý / Trưởng ca được xem cấu hình Telegram" },
      { status: 403 }
    );
  }

  try {
    const cfg = await getTelegramConfig(true);
    const discover = req.nextUrl.searchParams.get("discover") === "1";

    let discoveredChats: Array<{ id: string; title: string; type: string }> = [];
    let discoverNote = "";

    if (discover) {
      if (!cfg.botToken) {
        discoverNote = "Chưa có Bot Token. Hãy nhập Bot Token rồi Lưu trước khi dò nhóm.";
      } else {
        try {
          const tgRes = await fetch(
            `https://api.telegram.org/bot${cfg.botToken}/getUpdates?limit=30`,
            { signal: AbortSignal.timeout(6000) }
          );
          type TgChat = {
            id?: number | string;
            title?: string;
            username?: string;
            first_name?: string;
            type?: string;
          };
          const tgJson = (await tgRes.json()) as {
            ok?: boolean;
            description?: string;
            result?: Array<{
              message?: { chat?: TgChat };
              my_chat_member?: { chat?: TgChat };
              channel_post?: { chat?: TgChat };
            }>;
          };
          if (!tgJson.ok) {
            discoverNote = tgJson.description?.includes("webhook")
              ? "Bot đang bật Webhook nên getUpdates tạm khóa — bạn dán trực tiếp Chat ID đã có từ AppSheet vào nhé."
              : tgJson.description || "Không gọi được Telegram getUpdates";
          } else {
            const seen = new Map<string, { id: string; title: string; type: string }>();
            for (const u of tgJson.result || []) {
              const c = u.message?.chat || u.my_chat_member?.chat || u.channel_post?.chat;
              if (!c || c.id === undefined) continue;
              const id = String(c.id);
              const title =
                c.title || c.username || c.first_name || `Chat ${id}`;
              if (!seen.has(id)) {
                seen.set(id, { id, title, type: c.type || "group" });
              }
            }
            discoveredChats = Array.from(seen.values());
            if (discoveredChats.length === 0) {
              discoverNote =
                "Chưa thấy tin nhắn mới. Hãy nhắn /start hoặc 1 tin bất kỳ vào nhóm có Bot rồi bấm Dò nhóm lại.";
            }
          }
        } catch {
          discoverNote = "Hết thời gian kết nối Telegram khi dò nhóm";
        }
      }
    }

    return NextResponse.json({
      configured: Boolean(
        cfg.botToken && (cfg.chatIdBaoTri || cfg.chatIdSlicing || cfg.chatIdKetCa)
      ),
      hasToken: Boolean(cfg.botToken),
      maskedToken: maskBotToken(cfg.botToken),
      chatIdBaoTri: cfg.chatIdBaoTri,
      chatIdSlicing: cfg.chatIdSlicing,
      chatIdKetCa: cfg.chatIdKetCa,
      enableBaoTri: cfg.enableBaoTri,
      enableSlicing: cfg.enableSlicing,
      enableKetCa: cfg.enableKetCa,
      updatedAt: cfg.updatedAt || "",
      updatedBy: cfg.updatedBy || "",
      discoveredChats,
      discoverNote,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đọc cấu hình Telegram" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Trưởng Bộ phận / Quản lý / Trưởng ca được sửa cấu hình Telegram" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      botToken?: string;
      clearToken?: boolean;
      chatIdBaoTri?: string;
      chatIdSlicing?: string;
      chatIdKetCa?: string;
      enableBaoTri?: boolean;
      enableSlicing?: boolean;
      enableKetCa?: boolean;
    };

    const saved = await saveTelegramConfig(
      {
        botToken: body.botToken,
        clearToken: body.clearToken,
        chatIdBaoTri: body.chatIdBaoTri,
        chatIdSlicing: body.chatIdSlicing,
        chatIdKetCa: body.chatIdKetCa,
        enableBaoTri: body.enableBaoTri,
        enableSlicing: body.enableSlicing,
        enableKetCa: body.enableKetCa,
      },
      `${user.tenNv} (${user.maNv})`
    );

    return NextResponse.json({
      ok: true,
      configured: Boolean(
        saved.botToken &&
          (saved.chatIdBaoTri || saved.chatIdSlicing || saved.chatIdKetCa)
      ),
      hasToken: Boolean(saved.botToken),
      maskedToken: maskBotToken(saved.botToken),
      chatIdBaoTri: saved.chatIdBaoTri,
      chatIdSlicing: saved.chatIdSlicing,
      chatIdKetCa: saved.chatIdKetCa,
      enableBaoTri: saved.enableBaoTri,
      enableSlicing: saved.enableSlicing,
      enableKetCa: saved.enableKetCa,
      updatedAt: saved.updatedAt || "",
      updatedBy: saved.updatedBy || "",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu cấu hình Telegram" },
      { status: 500 }
    );
  }
}
