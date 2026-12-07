import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { matchMachineByQrCode } from "@/lib/constants";
import { loadFactorySnapshot } from "@/lib/factory";
import { appendRow, getVnNowParts, shortUid } from "@/lib/sheets";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as { code?: string; machineName?: string };
    const rawCode = String(body.code || "").trim();
    const machineName = String(body.machineName || "").trim();
    const vn = getVnNowParts();

    if (machineName) {
      await appendRow("Quét QR", [
        shortUid(8).toLowerCase(),
        machineName,
        vn.dateTimeStr,
        `${user.tenNv} (${user.maNv})`,
      ]);
      return NextResponse.json({ ok: true });
    }

    if (!rawCode) {
      return NextResponse.json({ error: "Mã QR trống" }, { status: 400 });
    }
    const snapshot = await loadFactorySnapshot(false);
    const machine = matchMachineByQrCode(rawCode, snapshot.machines);
    if (!machine) {
      return NextResponse.json(
        { error: `Không tìm thấy máy khớp mã QR "${rawCode}" trong 134 máy.` },
        { status: 404 }
      );
    }

    await appendRow("Quét QR", [
      shortUid(8).toLowerCase(),
      machine.tenMay,
      vn.dateTimeStr,
      `${user.tenNv} (${user.maNv})`,
    ]);

    return NextResponse.json({ ok: true, machine });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi quét QR" },
      { status: 500 }
    );
  }
}
