import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import {
  appendAuditLog,
  getVnNowParts,
  invalidateCache,
} from "@/lib/sheets";
import {
  loadLiveUserTeamContext,
  loadTeamsSafe,
  saveTeamsList,
  syncStaffTeamColumns,
  type TeamInfo,
} from "@/lib/teams";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const teams = await loadTeamsSafe(true);
    return NextResponse.json({ ok: true, teams });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách Tổ đội" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const { ctx, teams } = await loadLiveUserTeamContext(user, true);
    if (!ctx.isBoss) {
      return NextResponse.json(
        { error: "Chỉ TBP / Quản lý mới được tạo, sửa, xóa hoặc chia Tổ đội" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      action?: "upsert" | "delete" | "add_member" | "remove_member";
      id?: string;
      tenTo?: string;
      maNv?: string;
      exclusive?: boolean;
      allowedClusters?: ClusterTab[];
      slicerMaNv?: string;
      slicerTenNv?: string;
      memberMaNvs?: string[];
      ghiChu?: string;
    };

    const action = body.action || "upsert";
    const tenTo = String(body.tenTo || "").trim();
    const teamId = String(body.id || "").trim();
    const vn = getVnNowParts();

    if (action === "delete") {
      const target = teams.find(
        (t) =>
          (teamId && t.id === teamId) ||
          (tenTo && t.tenTo.toLowerCase() === tenTo.toLowerCase())
      );
      if (!target) {
        return NextResponse.json({ error: "Không tìm thấy Tổ đội" }, { status: 404 });
      }
      const nextTeams = teams.filter((t) => t.id !== target.id);
      await saveTeamsList(nextTeams);
      await syncStaffTeamColumns(nextTeams);
      invalidateCache(["Tài khoản Web", "Nhân viên", "Tổ đội"]);

      await appendAuditLog({
        nghiepVu: "Xóa Tổ đội",
        khuVuc: "Nhân sự",
        doiTuong: target.tenTo,
        trangThaiMoi: "Đã xóa",
        nguoiThucHien: ctx.tenNv,
      });

      return NextResponse.json({
        ok: true,
        teams: nextTeams,
        message: `Đã xóa Tổ đội "${target.tenTo}"`,
      });
    }

    if (action === "add_member") {
      const targetMaNv = String(body.maNv || "").trim();
      const target = teams.find(
        (t) =>
          (teamId && t.id === teamId) ||
          (tenTo && t.tenTo.toLowerCase() === tenTo.toLowerCase())
      );
      if (!target || !targetMaNv) {
        return NextResponse.json(
          { error: "Thiếu Tổ đội hoặc Mã NV cần thêm vào tổ" },
          { status: 400 }
        );
      }
      const exclusive = body.exclusive !== false;
      const nextTeams = teams.map((t) => {
        if (t.id === target.id) {
          return {
            ...t,
            memberMaNvs: Array.from(new Set([...t.memberMaNvs, targetMaNv])),
            updatedAt: vn.dateTimeStr,
          };
        }
        if (exclusive && t.memberMaNvs.includes(targetMaNv)) {
          return {
            ...t,
            memberMaNvs: t.memberMaNvs.filter((m) => m !== targetMaNv),
            updatedAt: vn.dateTimeStr,
          };
        }
        return t;
      });
      await saveTeamsList(nextTeams);
      await syncStaffTeamColumns(nextTeams);

      await appendAuditLog({
        nghiepVu: "Thêm nhân viên vào Tổ đội",
        khuVuc: "Nhân sự",
        doiTuong: targetMaNv,
        trangThaiMoi: target.tenTo,
        nguoiThucHien: ctx.tenNv,
      });

      return NextResponse.json({
        ok: true,
        teams: nextTeams,
        message: `Đã thêm nhân viên (${targetMaNv}) vào "${target.tenTo}"`,
      });
    }

    if (action === "remove_member") {
      const targetMaNv = String(body.maNv || "").trim();
      const target = teams.find(
        (t) =>
          (teamId && t.id === teamId) ||
          (tenTo && t.tenTo.toLowerCase() === tenTo.toLowerCase())
      );
      if (!target || !targetMaNv) {
        return NextResponse.json(
          { error: "Thiếu Tổ đội hoặc Mã NV cần gỡ" },
          { status: 400 }
        );
      }
      const nextTeams = teams.map((t) => {
        if (t.id !== target.id) return t;
        return {
          ...t,
          memberMaNvs: t.memberMaNvs.filter((m) => m !== targetMaNv),
          slicerMaNv: t.slicerMaNv === targetMaNv ? "" : t.slicerMaNv,
          slicerTenNv: t.slicerMaNv === targetMaNv ? "" : t.slicerTenNv,
          updatedAt: vn.dateTimeStr,
        };
      });
      await saveTeamsList(nextTeams);
      await syncStaffTeamColumns(nextTeams);

      await appendAuditLog({
        nghiepVu: "Gỡ nhân viên khỏi Tổ đội",
        khuVuc: "Nhân sự",
        doiTuong: targetMaNv,
        trangThaiMoi: `Rời ${target.tenTo}`,
        nguoiThucHien: ctx.tenNv,
      });

      return NextResponse.json({
        ok: true,
        teams: nextTeams,
        message: `Đã gỡ (${targetMaNv}) khỏi "${target.tenTo}"`,
      });
    }

    if (!tenTo) {
      return NextResponse.json(
        { error: "Vui lòng nhập Tên Tổ đội" },
        { status: 400 }
      );
    }

    const allowedClusters = (
      Array.isArray(body.allowedClusters) ? body.allowedClusters : []
    ).filter((c): c is ClusterTab => CLUSTER_TABS.includes(c as ClusterTab));

    if (allowedClusters.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 Cụm máy phụ trách cho Tổ đội" },
        { status: 400 }
      );
    }

    const slicerMaNv = String(body.slicerMaNv || "").trim();
    const slicerTenNv = String(body.slicerTenNv || "").trim();
    const rawMembers = Array.isArray(body.memberMaNvs)
      ? body.memberMaNvs.map((m) => String(m).trim()).filter(Boolean)
      : [];
    const memberSet = new Set(rawMembers);
    if (slicerMaNv) memberSet.add(slicerMaNv);
    const memberMaNvs = Array.from(memberSet);

    const existingIdx = teams.findIndex(
      (t) =>
        (teamId && t.id === teamId) ||
        t.tenTo.toLowerCase() === tenTo.toLowerCase()
    );

    const nextTeam: TeamInfo = {
      id:
        existingIdx >= 0
          ? teams[existingIdx].id
          : teamId || `TO-${String(teams.length + 1).padStart(2, "0")}`,
      tenTo,
      allowedClusters,
      slicerMaNv,
      slicerTenNv,
      memberMaNvs,
      ghiChu: String(body.ghiChu || "").trim(),
      updatedAt: vn.dateTimeStr,
    };

    const nextTeams = [...teams];
    if (existingIdx >= 0) {
      nextTeams[existingIdx] = nextTeam;
    } else {
      nextTeams.push(nextTeam);
    }

    await saveTeamsList(nextTeams);
    await syncStaffTeamColumns(nextTeams);
    invalidateCache(["Tài khoản Web", "Nhân viên", "Tổ đội"]);

    await appendAuditLog({
      nghiepVu: existingIdx >= 0 ? "Cập nhật Tổ đội" : "Tạo Tổ đội mới",
      khuVuc: "Nhân sự",
      doiTuong: tenTo,
      chiTiet: `Cụm: ${allowedClusters.join(", ")} | KS Slicing: ${
        slicerTenNv || slicerMaNv || "Chưa gắn"
      } | ${memberMaNvs.length} thành viên`,
      trangThaiMoi: allowedClusters.join(", "),
      nguoiThucHien: ctx.tenNv,
    });

    return NextResponse.json({
      ok: true,
      teams: nextTeams,
      team: nextTeam,
      message: `Đã lưu Tổ đội "${tenTo}" (${allowedClusters.join(", ")})`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu Tổ đội" },
      { status: 500 }
    );
  }
}
