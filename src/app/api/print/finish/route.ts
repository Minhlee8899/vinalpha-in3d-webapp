import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ClusterTab, CLUSTER_TABS, loadFactorySnapshot } from "@/lib/factory";
import { appendAuditLog, batchUpdateCells, getVnNowParts } from "@/lib/sheets";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      tab?: ClusterTab;
      runId?: string;
      klMauGram?: number;
      klSupportGram?: number;
      anhMau?: string;
      anhBienBan?: string;
      ghiChu?: string;
    };
    const tab = body.tab as ClusterTab;
    const runId = String(body.runId || "").trim();
    const klMau = Math.max(0, Number(body.klMauGram || 0));
    const klSup = Math.max(0, Number(body.klSupportGram || 0));
    const klTong = klMau + klSup;
    const anhMau = String(body.anhMau || "").trim();
    const anhBienBan = String(body.anhBienBan || "").trim();

    if (!CLUSTER_TABS.includes(tab) || !runId || klTong <= 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập khối lượng mẫu (gram) lớn hơn 0" },
        { status: 400 }
      );
    }

    const snapshot = await loadFactorySnapshot(true);
    const run = snapshot.runs.find((r) => r.tab === tab && r.id === runId);
    if (!run) {
      return NextResponse.json({ error: "Không tìm thấy phiếu in" }, { status: 404 });
    }

    const vn = getVnNowParts();
    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [
      {
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Chờ bàn giao"]],
      },
      {
        range: `'${tab}'!N${run.rowNum}`,
        values: [[klTong]],
      },
      {
        range: `'${tab}'!V${run.rowNum}:Z${run.rowNum}`,
        values: [[user.tenNv, vn.dateTimeStr, user.maNv, klMau, klSup]],
      },
    ];
    if (anhMau || anhBienBan) {
      const mVal = anhMau || run.anhMau || "";
      const bVal = anhBienBan || run.anhBienBan || "";
      updates.push({
        range: `'${tab}'!J${run.rowNum}:M${run.rowNum}`,
        values: [[mVal, bVal, mVal, bVal]],
      });
    }

    const projMatch = snapshot.projectRows.find(
      (p) =>
        p.duAn === run.duAn &&
        p.cumChiTiet === run.cumChiTiet &&
        p.tenFile === run.tenFile
    );
    if (projMatch) {
      updates.push({
        range: `'Dự án'!D${projMatch.rowNum}`,
        values: [["Chờ bàn giao"]],
      });
      updates.push({
        range: `'Dự án'!L${projMatch.rowNum}`,
        values: [[vn.dateTimeStr]],
      });
    }

    await batchUpdateCells(updates, [tab, "Dự án"]);

    await appendAuditLog({
      nghiepVu: "In xong (Chờ bàn giao)",
      khuVuc: tab,
      doiTuong: run.tenMay,
      duAn: run.duAn,
      chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
      khoiLuong: Number((klTong / 1000).toFixed(3)),
      trangThaiMoi: "Chờ bàn giao",
      nguoiThucHien: user.tenNv,
      ghiChu: `Mẫu: ${klMau}g, Support: ${klSup}g${body.ghiChu ? ` | ${body.ghiChu}` : ""}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật hoàn thành" },
      { status: 500 }
    );
  }
}
