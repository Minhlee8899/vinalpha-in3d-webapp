import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  ClusterTab,
  CLUSTER_TABS,
  loadFactorySnapshot,
  parseAllocationRows,
} from "@/lib/factory";
import { appendAuditLog, batchUpdateCells, getVnNowParts } from "@/lib/sheets";
import {
  canUserAccessCluster,
  canUserOperateStatue,
  loadLiveUserTeamContext,
} from "@/lib/teams";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      tab?: ClusterTab;
      runId?: string;
      klTongGram?: number;
      klMauGram?: number;
      klSupportGram?: number;
      anhMau?: string;
      ghiChu?: string;
    };
    const tab = body.tab as ClusterTab;
    const runId = String(body.runId || "").trim();
    const rawTong = Number(body.klTongGram || 0);
    const klMau = Math.max(0, Number(body.klMauGram || 0));
    const klSup = Math.max(0, Number(body.klSupportGram || 0));
    const klTong = rawTong > 0 ? rawTong : klMau + klSup;
    const anhMau = String(body.anhMau || "").trim();

    if (!CLUSTER_TABS.includes(tab) || !runId) {
      return NextResponse.json(
        { error: "Thiếu thông tin phiếu in" },
        { status: 400 }
      );
    }
    if (klTong <= 0) {
      return NextResponse.json(
        { error: "Khối lượng phải lớn hơn 0 (Gram)" },
        { status: 400 }
      );
    }
    if (!anhMau) {
      return NextResponse.json(
        { error: "Vui lòng chụp / tải lên Ảnh mẫu" },
        { status: 400 }
      );
    }

    const [snapshot, { ctx }] = await Promise.all([
      loadFactorySnapshot(true),
      loadLiveUserTeamContext(user, true),
    ]);
    const clusterCheck = canUserAccessCluster(ctx, tab);
    if (!clusterCheck.ok) {
      return NextResponse.json({ error: clusterCheck.error }, { status: 403 });
    }
    const run = snapshot.runs.find((r) => r.tab === tab && r.id === runId);
    if (!run) {
      return NextResponse.json({ error: "Không tìm thấy phiếu in" }, { status: 404 });
    }
    const allocRows = parseAllocationRows(snapshot.data["Phân bổ Cụm máy"] || []);
    const alloc = allocRows.find(
      (a) => a.duAn === run.duAn && a.cumChiTiet === run.cumChiTiet
    );
    const statueCheck = canUserOperateStatue(
      ctx,
      alloc || { cumChiTiet: run.cumChiTiet }
    );
    if (!statueCheck.ok) {
      return NextResponse.json({ error: statueCheck.error }, { status: 403 });
    }

    const vn = getVnNowParts();
    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [
      {
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Chờ bàn giao"]],
      },
      {
        range: `'${tab}'!J${run.rowNum}`,
        values: [[anhMau]],
      },
      {
        range: `'${tab}'!N${run.rowNum}`,
        values: [[klTong]],
      },
      {
        range: `'${tab}'!V${run.rowNum}:X${run.rowNum}`,
        values: [[user.tenNv, vn.dateTimeStr, user.maNv]],
      },
    ];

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
      ghiChu: `Khối lượng: ${klTong}g${body.ghiChu ? ` | ${body.ghiChu}` : ""}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật hoàn thành" },
      { status: 500 }
    );
  }
}
