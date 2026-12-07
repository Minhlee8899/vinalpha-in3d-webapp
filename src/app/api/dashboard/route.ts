import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { computeDashboardStats, loadFactorySnapshot } from "@/lib/factory";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const snapshot = await loadFactorySnapshot(false);
    const stats = computeDashboardStats(snapshot);
    return NextResponse.json({ stats });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải Dashboard" },
      { status: 500 }
    );
  }
}
