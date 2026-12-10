import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { parseAllocationRows, parseProjectRows } from "@/lib/factory";
import { getPostProcessLeads, getPostProcessMembers, loadPostProcessTeams, savePostProcessTeam } from "@/lib/post-process";
import {
  appendAuditLog,
  appendRow,
  batchUpdateCells,
  ensureTabMinColumns,
  getTabRows,
  getVnNowParts,
} from "@/lib/sheets";
import { loadLiveUserTeamContext } from "@/lib/teams";

const ALLOCATIONS_TAB = "Phân bổ Cụm máy";

export async function POST(req: NextRequest) {
  const user = getCurrentUser({ allowPostProcessAccess: true });
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const { ctx, webRows } = await loadLiveUserTeamContext(user, true);
    if (ctx.isLocked || (!ctx.isBoss && !ctx.isPostProcessHead)) {
      return NextResponse.json({ error: "Bạn không có quyền quản lý tổ Hậu kỳ" }, { status: 403 });
    }

    const body = await req.json();
    if (body.action === "save_team") {
      const id = String(body.id || "").trim();
      const name = String(body.name || "").trim();
      const leadId = String(body.leadId || "").trim();
      if (!name || name.length > 100) {
        return NextResponse.json({ error: "Nhập tên tổ từ 1 đến 100 ký tự" }, { status: 400 });
      }
      const lead = getPostProcessLeads(webRows).find((item) => item.id === leadId);
      if (leadId && !lead) {
        return NextResponse.json({ error: "Chọn tài khoản Trưởng nhóm Hậu kỳ đang hoạt động" }, { status: 400 });
      }
      if (body.memberIds !== undefined && (!Array.isArray(body.memberIds) ||
        body.memberIds.some((member: unknown) => typeof member !== "string" || !member.trim()))) {
        return NextResponse.json({ error: "Danh sách thành viên không hợp lệ" }, { status: 400 });
      }
      const memberIds = body.memberIds === undefined
        ? undefined
        : [...new Set<string>((body.memberIds as string[]).map((member) => member.trim()))];
      const result = await savePostProcessTeam(
        { id, name, leadId, memberIds },
        new Set(getPostProcessMembers(webRows).map((member) => member.id))
      );
      if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
      await appendAuditLog({
        nghiepVu: id ? "Cập nhật Tổ Hậu kỳ" : "Tạo Tổ Hậu kỳ",
        khuVuc: "Hậu kỳ",
        doiTuong: name,
        chiTiet: `${lead?.name || "Chưa có trưởng nhóm"} · ${result.team.memberIds.length} thành viên`,
        trangThaiMoi: "Đang hoạt động",
        nguoiThucHien: ctx.tenNv,
      });
      return NextResponse.json({ team: result.team });
    }

    if (body.action !== "assign_statue") {
      return NextResponse.json({ error: "Thao tác không hợp lệ" }, { status: 400 });
    }
    const duAn = String(body.duAn || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    if (!duAn || !cumChiTiet || typeof body.teamId !== "string") {
      return NextResponse.json({ error: "Thiếu dự án, tượng hoặc tổ Hậu kỳ" }, { status: 400 });
    }
    const teamId = body.teamId.trim();
    const [projectRows, teams] = await Promise.all([
      getTabRows("Dự án", true),
      loadPostProcessTeams(true),
    ]);
    if (!parseProjectRows(projectRows).some((row) => row.duAn === duAn && row.cumChiTiet === cumChiTiet)) {
      return NextResponse.json({ error: "Không tìm thấy tượng trong dự án" }, { status: 404 });
    }
    const team = teams.find((item) => item.id === teamId);
    if (teamId && (!team || !getPostProcessLeads(webRows).some((lead) => lead.id === team.leadId))) {
      return NextResponse.json({ error: "Tổ cần có Trưởng nhóm Hậu kỳ đang hoạt động" }, { status: 400 });
    }

    await ensureTabMinColumns(ALLOCATIONS_TAB, 11, [
      { colLetter: "K", colIndex0: 10, title: "Mã tổ Hậu kỳ" },
    ]);
    const allocations = parseAllocationRows(await getTabRows(ALLOCATIONS_TAB, true));
    const rows = allocations.filter((row) => row.duAn === duAn && row.cumChiTiet === cumChiTiet);
    if (rows.length) {
      await batchUpdateCells(rows.map((row) => ({
        range: `'${ALLOCATIONS_TAB}'!J${row.rowNum}:K${row.rowNum}`,
        values: [["", teamId]],
      })), [ALLOCATIONS_TAB]);
    } else if (teamId) {
      await appendRow(ALLOCATIONS_TAB, [
        `${duAn} | ${cumChiTiet}`, duAn, cumChiTiet, "", ctx.tenNv, getVnNowParts().dateTimeStr,
        "", "", "", "", teamId,
      ]);
    }
    await appendAuditLog({
      nghiepVu: "Phân Tượng Hậu kỳ",
      khuVuc: "Hậu kỳ",
      duAn,
      doiTuong: cumChiTiet,
      trangThaiMoi: team?.name || "Chưa giao tổ",
      nguoiThucHien: ctx.tenNv,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Lỗi lưu phân công Hậu kỳ",
    }, { status: 500 });
  }
}
