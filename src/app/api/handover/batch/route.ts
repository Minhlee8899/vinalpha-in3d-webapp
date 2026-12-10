import { NextRequest, NextResponse } from "next/server";
import {
  getCurrentUser,
  isPostProcessLeadRole,
  isTopBossRole,
} from "@/lib/auth";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import { loadFactorySnapshot, parseAllocationRows } from "@/lib/factory";
import {
  appendAuditLog,
  batchUpdateCells,
  type CellValue,
  getVnNowParts,
} from "@/lib/sheets";
import { canHauKyAccessStatue, loadLiveUserTeamContext } from "@/lib/teams";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      mode?: "send_to_hauky" | "hauky_confirm";
      items?: Array<{ tab: ClusterTab; runId: string }>;
    };
    const mode = body.mode === "hauky_confirm" ? "hauky_confirm" : "send_to_hauky";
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

    const [snapshot, { ctx }] = await Promise.all([
      loadFactorySnapshot(true),
      loadLiveUserTeamContext(user, true),
    ]);
    if (ctx.isLocked) {
      return NextResponse.json({ error: "Tài khoản của bạn đã bị khóa" }, { status: 403 });
    }

    if (mode === "send_to_hauky" && (isPostProcessLeadRole(ctx.vaiTro) || ctx.isPostProcessHead || ctx.isPostProcessMember)) {
      return NextResponse.json(
        {
          error:
            "Bước bàn giao sang Hậu kỳ do bộ phận In 3D thao tác; Trưởng nhóm Hậu kỳ xác nhận ở tab Chờ Hậu kỳ nhận",
        },
        { status: 403 }
      );
    }

    if (
      mode === "hauky_confirm" &&
      !isTopBossRole(ctx.vaiTro) &&
      !isPostProcessLeadRole(ctx.vaiTro)
    ) {
      return NextResponse.json(
        {
          error:
            "Chỉ Trưởng nhóm Hậu kỳ hoặc TBP / Quản lý mới được xác nhận đã nhận bàn giao",
        },
        { status: 403 }
      );
    }

    const requiredStatus =
      mode === "hauky_confirm" ? "Chờ Hậu kỳ nhận" : "Chờ bàn giao";
    const targetStatus =
      mode === "hauky_confirm" ? "Hoàn thành" : "Chờ Hậu kỳ nhận";

    const allocRows = parseAllocationRows(
      snapshot.data["Phân bổ Cụm máy"] || []
    );
    const allocMap = new Map(
      allocRows.map((a) => [`${a.duAn} | ${a.cumChiTiet}`, a])
    );

    const vn = getVnNowParts();
    const updates: Array<{ range: string; values: CellValue[][] }> = [];
    const touchedTabs = new Set<string>();
    const acceptedNames: string[] = [];
    let totalKg = 0;

    for (const reqItem of validItems) {
      const run = snapshot.runs.find(
        (r) => r.tab === reqItem.tab && r.id === reqItem.runId
      );
      if (!run || run.trangThai !== requiredStatus) continue;
      if (mode === "hauky_confirm" && !ctx.isBoss) {
        const alloc = allocMap.get(`${run.duAn} | ${run.cumChiTiet}`);
        if (!canHauKyAccessStatue(ctx, alloc || { cumChiTiet: run.cumChiTiet }).ok) {
          continue;
        }
      }

      touchedTabs.add(reqItem.tab);
      acceptedNames.push(run.tenFile || run.id);
      totalKg += (run.klTongGram || 0) / 1000;

      updates.push({
        range: `'${reqItem.tab}'!I${run.rowNum}`,
        values: [[targetStatus]],
      });
      updates.push({
        range: `'${reqItem.tab}'!V${run.rowNum}:X${run.rowNum}`,
        values: [[ctx.tenNv, vn.dateTimeStr, ctx.maNv]],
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
          values: [[targetStatus]],
        });
        if (mode === "hauky_confirm") {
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
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: `Không còn mẫu hợp lệ ở trạng thái ${requiredStatus}` },
        { status: 409 }
      );
    }

    await batchUpdateCells(updates, Array.from(touchedTabs));

    await appendAuditLog({
      nghiepVu:
        mode === "hauky_confirm"
          ? "Hậu kỳ nhận mẫu hàng loạt"
          : "Bàn giao sang Hậu kỳ hàng loạt",
      khuVuc: Array.from(touchedTabs).filter((t) => t !== "Dự án").join(", "),
      doiTuong: `${acceptedNames.length} mẫu`,
      duAn: snapshot.runs.find((r) => r.id === validItems[0].runId)?.duAn || "",
      chiTiet:
        acceptedNames.slice(0, 5).join(", ") +
        (acceptedNames.length > 5 ? "..." : ""),
      khoiLuong: Number(totalKg.toFixed(3)),
      trangThaiMoi: targetStatus,
      nguoiThucHien: ctx.tenNv,
      ghiChu: `${
        mode === "hauky_confirm" ? "Hậu kỳ xác nhận nhận" : "Bàn giao sang Hậu kỳ"
      } ${acceptedNames.length} mẫu`,
    });

    return NextResponse.json({
      ok: true,
      count: acceptedNames.length,
      message:
        mode === "hauky_confirm"
          ? `Hậu kỳ đã xác nhận nhận Hoàn thành ${acceptedNames.length} mẫu`
          : `Đã bàn giao ${acceptedNames.length} mẫu sang Chờ Hậu kỳ nhận`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi duyệt hàng loạt" },
      { status: 500 }
    );
  }
}
