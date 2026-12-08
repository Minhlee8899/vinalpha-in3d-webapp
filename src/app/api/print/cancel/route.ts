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
      reason?: string;
    };
    const tab = body.tab as ClusterTab;
    const runId = String(body.runId || "").trim();
    const reason = String(body.reason || "").trim() || "Hủy lệnh bấm nhầm";

    if (!CLUSTER_TABS.includes(tab) || !runId) {
      return NextResponse.json({ error: "Thiếu thông tin hủy lệnh in" }, { status: 400 });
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
    if (run.trangThai !== "Đang in") {
      return NextResponse.json(
        { error: `Chỉ hủy được lệnh đang ở trạng thái "Đang in" (hiện tại: ${run.trangThai})` },
        { status: 409 }
      );
    }

    const canCancel = ctx.isManager || run.maNv === user.maNv;
    if (!canCancel) {
      return NextResponse.json(
        { error: "Chỉ người bấm lệnh hoặc Quản lý / Trưởng ca mới được hủy lệnh in" },
        { status: 403 }
      );
    }

    const vn = getVnNowParts();
    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [
      {
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Hủy"]],
      },
      {
        range: `'${tab}'!T${run.rowNum}`,
        values: [[reason]],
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
        p.tenFile === run.tenFile &&
        p.trangThai === "Đang in"
    );
    if (projMatch) {
      updates.push({
        range: `'Dự án'!D${projMatch.rowNum}`,
        values: [["Chờ in"]],
      });
      updates.push({
        range: `'Dự án'!I${projMatch.rowNum}:J${projMatch.rowNum}`,
        values: [["", ""]],
      });
    }

    await batchUpdateCells(updates, [tab, "Dự án"]);

    await appendAuditLog({
      nghiepVu: "Hủy lệnh in nhầm",
      khuVuc: tab,
      doiTuong: run.tenMay,
      duAn: run.duAn,
      chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
      trangThaiMoi: "Chờ in (Hủy lệnh)",
      nguoiThucHien: user.tenNv,
      ghiChu: reason,
    });

    return NextResponse.json({
      ok: true,
      message: `Đã hủy lệnh in ${run.tenFile} trên ${run.tenMay}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi hủy lệnh in" },
      { status: 500 }
    );
  }
}
