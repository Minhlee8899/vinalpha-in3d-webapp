import { NextResponse } from "next/server";
import { getCurrentUser, isPostProcessLeadRole, isTopBossRole } from "@/lib/auth";
import { loadFactorySnapshot } from "@/lib/factory";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (isPostProcessLeadRole(user.vaiTro) && !isTopBossRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Trưởng nhóm Hậu kỳ không có quyền xem phòng máy" },
      { status: 403 }
    );
  }

  try {
    const snapshot = await loadFactorySnapshot(false);
    return NextResponse.json({ machines: snapshot.machines });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách máy" },
      { status: 500 }
    );
  }
}
