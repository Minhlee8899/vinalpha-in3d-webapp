import { NextRequest, NextResponse } from "next/server";
import { getTabRows } from "@/lib/sheets";

const imageMemCache = new Map<string, { mime: string; buf: Buffer }>();

function decodeDataUrl(dataUrl: string): { mime: string; buf: Buffer } | null {
  const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) return null;
  return {
    mime: m[1],
    buf: Buffer.from(m[2], "base64"),
  };
}

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const id = String(context.params?.id || "").trim();
  if (!id) {
    return NextResponse.json({ error: "Thiếu ID ảnh" }, { status: 400 });
  }

  let cached = imageMemCache.get(id);
  if (!cached) {
    try {
      const rows = await getTabRows("Kho Ảnh Web", true);
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const rowId = (r[0] || "").trim();
        const dataUrl = (r[3] || "").trim();
        if (rowId && dataUrl.startsWith("data:image/")) {
          const decoded = decodeDataUrl(dataUrl);
          if (decoded) {
            imageMemCache.set(rowId, decoded);
          }
        }
      }
      cached = imageMemCache.get(id);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Lỗi đọc ảnh" },
        { status: 500 }
      );
    }
  }

  if (!cached) {
    return NextResponse.json({ error: "Không tìm thấy ảnh" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(cached.buf), {
    status: 200,
    headers: {
      "Content-Type": cached.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
