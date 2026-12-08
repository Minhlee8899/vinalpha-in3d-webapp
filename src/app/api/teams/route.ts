import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import {
  appendAuditLog,
  batchUpdateCells,
  ensureTabMinColumns,
  getVnNowParts,
  invalidateCache,
} from "@/lib/sheets";
import {
  loadLiveUserTeamContext,
  loadTeamsSafe,
  saveTeamsList,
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
    const { ctx, teams, webRows } = await loadLiveUserTeamContext(user, true);
    if (!ctx.isBoss) {
      return NextResponse.json(
        { error: "Chỉ TBP / Quản lý mới được tạo, sửa hoặc xóa Tổ đội" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      action?: "upsert" | "delete";
      id?: string;
      tenTo?: string;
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

      // Strip deleted team from Tài khoản Web col I
      const webUpdates: Array<{ range: string; values: (string | number | boolean)[][] }> = [];
      for (let i = 1; i < webRows.length; i++) {
        const r = webRows[i];
        const rawCol = (r?.[8] || "").trim();
        if (!rawCol) continue;
        const parts = rawCol
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (!parts.some((p) => p.toLowerCase() === target.tenTo.toLowerCase())) continue;
        const nextVal = parts
          .filter((p) => p.toLowerCase() !== target.tenTo.toLowerCase())
          .join(", ");
        webUpdates.push({
          range: `'Tài khoản Web'!I${i + 1}`,
          values: [[nextVal]],
        });
      }
      if (webUpdates.length > 0) {
        await ensureTabMinColumns("Tài khoản Web", 9, [
          { colLetter: "I", colIndex0: 8, title: "Tổ đội" },
        ]);
        await batchUpdateCells(webUpdates, ["Tài khoản Web"]);
      }
      invalidateCache(["Tài khoản Web", "Tổ đội"]);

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
    const oldTenTo = existingIdx >= 0 ? teams[existingIdx].tenTo : "";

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

    // Sync Tài khoản Web Col I cleanly for all accounts
    const webUpdates: Array<{ range: string; values: (string | number | boolean)[][] }> = [];
    for (let i = 1; i < webRows.length; i++) {
      const r = webRows[i];
      const ma = (r?.[0] || "").trim();
      if (!ma) continue;
      const existingTeams = String(r?.[8] || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const filtered = existingTeams.filter(
        (t) =>
          t.toLowerCase() !== tenTo.toLowerCase() &&
          (!oldTenTo || t.toLowerCase() !== oldTenTo.toLowerCase())
      );
      const shouldBeIn = memberSet.has(ma);
      const targetList = shouldBeIn ? [...filtered, tenTo] : filtered;
      const prevStr = existingTeams.join(", ");
      const nextStr = targetList.join(", ");
      if (prevStr !== nextStr) {
        webUpdates.push({
          range: `'Tài khoản Web'!I${i + 1}`,
          values: [[nextStr]],
        });
      }
    }
    if (webUpdates.length > 0) {
      await ensureTabMinColumns("Tài khoản Web", 9, [
        { colLetter: "I", colIndex0: 8, title: "Tổ đội" },
      ]);
      await batchUpdateCells(webUpdates, ["Tài khoản Web"]);
    }
    invalidateCache(["Tài khoản Web", "Tổ đội"]);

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
