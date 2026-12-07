import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import { loadFactorySnapshot } from "@/lib/factory";
import {
  appendAuditLog,
  batchUpdateCells,
  type CellValue,
  getVnNowParts,
} from "@/lib/sheets";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      items?: Array<{ tab: ClusterTab; runId: string }>;
    };
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const validItems = rawItems.filter(
      (x) => CLUSTER_TABS.includes(x.tab) && String(x.runId || "").trim()
    );
    if (validItems.length === 0) {
      return NextResponse.json(
        { error: "Chưa chọn mẫu nào để duyệt bàn giao" },
        { status: 400 }
      );
    }

    const snapshot = await loadFactorySnapshot(true);
    const vn = getVnNowParts();
    const updates: Array<{ range: string; values: CellValue[][] }> = [];
    const touchedTabs = new Set<string>();
    const acceptedNames: string[] = [];
    let totalKg = 0;

    for (const reqItem of validItems) {
      const run = snapshot.runs.find(
        (r) => r.tab === reqItem.tab && r.id === reqItem.runId
      );
      if (!run || run.trangThai !== "Chờ bàn giao") continue;

      touchedTabs.add(reqItem.tab);
      acceptedNames.push(run.tenFile || run.id);
      totalKg += (run.klTongGram || 0) / 1000;

      updates.push({
        range: `'${reqItem.tab}'!I${run.rowNum}`,
        values: [["Hoàn thành"]],
      });

      const projMatch = snapshot.projectRows.find(
        (p) =>
          p.duAn === run.duAn &&
          p.cumChiTiet === run.cumChiTiet &&
          p.tenFile === run.tenFile
      );
      if (projMatch) {
        touchedTabs.add("Dự án");
        updates.push({
          range: `'Dự án'!D${projMatch.rowNum}`,
          values: [["Hoàn thành"]],
        });
        updates.push({
          range: `'Dự án'!G${projMatch.rowNum}`,
          values: [["Hoàn thành"]],
        });
        updates.push({
          range: `'Dự án'!L${projMatch.rowNum}`,
          values: [[projMatch.hoanThanhLuc || vn.dateTimeStr]],
        });
      }
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: "Không còn mẫu hợp lệ ở trạng thái Chờ bàn giao" },
        { status: 409 }
      );
    }

    await batchUpdateCells(updates, Array.from(touchedTabs));

    await appendAuditLog({
      nghiepVu: "Hậu kỳ nhận mẫu hàng loạt",
      khuVuc: Array.from(touchedTabs).filter((t) => t !== "Dự án").join(", "),
      doiTuong: `${acceptedNames.length} mẫu`,
      duAn: snapshot.runs.find((r) => r.id === validItems[0].runId)?.duAn || "",
      chiTiet:
        acceptedNames.slice(0, 5).join(", ") +
        (acceptedNames.length > 5 ? "..." : ""),
      khoiLuong: Number(totalKg.toFixed(3)),
      trangThaiMoi: "Hoàn thành",
      nguoiThucHien: user.tenNv,
      ghiChu: `Duyệt hàng loạt ${acceptedNames.length} mẫu`,
    });

    return NextResponse.json({
      ok: true,
      count: acceptedNames.length,
      message: `Đã duyệt nhận Hoàn thành ${acceptedNames.length} mẫu`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi duyệt hàng loạt" },
      { status: 500 }
    );
  }
}
