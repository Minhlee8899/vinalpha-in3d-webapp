import { NextRequest, NextResponse } from "next/server";
import { getWebImage } from "@/lib/web-images";

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const id = String(context.params?.id || "").trim();
  if (!id) {
    return NextResponse.json({ error: "Thiếu ID ảnh" }, { status: 400 });
  }

  let cached;
  try {
    cached = await getWebImage(id);
  } catch {
    return NextResponse.json({ error: "Tạm thời không đọc được ảnh" }, { status: 503 });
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
