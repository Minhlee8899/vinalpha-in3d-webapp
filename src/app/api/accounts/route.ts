import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLog,
  appendRow,
  batchGetTabs,
  batchUpdateCells,
  ensureTabMinColumns,
  getVnNowParts,
} from "@/lib/sheets";
import {
  getCurrentUser,
  hashPin,
  hasFullAccessGrant,
  isManagerRole,
  isTopBossRole,
  ROLE_OPTIONS,
} from "@/lib/auth";
import {
  loadLiveUserTeamContext,
  loadTeamsSafe,
  saveTeamsList,
  syncStaffTeamColumns,
} from "@/lib/teams";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const [data, teams] = await Promise.all([
      batchGetTabs(["Tài khoản Web", "Nhân viên"], "J", true),
      loadTeamsSafe(true),
    ]);
    const webRows = data["Tài khoản Web"] || [];
    const nvRows = data["Nhân viên"] || [];

    const teamNamesForMa = (ma: string, fallbackCol: string) => {
      const fromTeams = teams
        .filter((t) => t.memberMaNvs.includes(ma) || t.slicerMaNv === ma)
        .map((t) => t.tenTo);
      if (fromTeams.length > 0) return fromTeams.join(", ");
      return fallbackCol;
    };

    const accounts = [];
    for (let i = 1; i < webRows.length; i++) {
      const r = webRows[i];
      if (!r || !r[0]) continue;
      const maNv = (r[0] || "").trim();
      accounts.push({
        rowNum: i + 1,
        fullAccess: hasFullAccessGrant(r),
        maNv,
        tenNv: (r[1] || "").trim(),
        vaiTro: (r[2] || "").trim(),
        trangThai: (r[4] || "").trim(),
        ngayTao: (r[5] || "").trim(),
        nguoiDuyet: (r[6] || "").trim(),
        ghiChu: (r[7] || "").trim(),
        toDoi: teamNamesForMa(maNv, (r[8] || "").trim()),
      });
    }

    const webIdSet = new Set(accounts.map((a) => a.maNv));
    const unactivatedStaff = [];
    for (let i = 1; i < nvRows.length; i++) {
      const r = nvRows[i];
      const ma = (r[0] || "").trim();
      if (!ma || webIdSet.has(ma)) continue;
      unactivatedStaff.push({
        maNv: ma,
        tenNv: (r[1] || "").trim(),
        vaiTro: (r[3] || "").trim(),
        toDoi: teamNamesForMa(ma, (r[5] || "").trim()),
      });
    }

    return NextResponse.json({
      accounts,
      unactivatedStaff,
      canManage: isManagerRole(user.vaiTro),
      roles: ROLE_OPTIONS,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải tài khoản" },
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
        { error: "Chỉ TBP / Quản lý mới được thêm nhân viên mới" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      maNv?: string;
      tenNv?: string;
      vaiTro?: string;
      toDoi?: string;
      pin?: string;
      ghiChu?: string;
    };

    const maNv = String(body.maNv || "").trim();
    const tenNv = String(body.tenNv || "").trim();
    const vaiTro = String(body.vaiTro || "Nhân viên vận hành").trim();
    const toDoi = String(body.toDoi || "").trim();
    const pin = String(body.pin || "").trim();
    const ghiChu = String(body.ghiChu || "").trim();

    if (!maNv || !tenNv) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Mã nhân viên và Họ tên" },
        { status: 400 }
      );
    }
    if (!ROLE_OPTIONS.includes(vaiTro)) {
      return NextResponse.json({ error: "Vai trò không hợp lệ" }, { status: 400 });
    }
    if (pin !== "" && !/^\d{4,8}$/.test(pin)) {
      return NextResponse.json(
        { error: "PIN ban đầu phải từ 4-8 chữ số (hoặc để trống để NV tự đặt khi đăng nhập)" },
        { status: 400 }
      );
    }

    const data = await batchGetTabs(["Tài khoản Web", "Nhân viên"], "J", true, false);
    const webRows = data["Tài khoản Web"] || [];
    const nvRows = data["Nhân viên"] || [];

    const existsInWeb = webRows.some(
      (r, idx) => idx > 0 && (r?.[0] || "").trim().toLowerCase() === maNv.toLowerCase()
    );
    if (existsInWeb) {
      return NextResponse.json(
        { error: `Mã nhân viên "${maNv}" đã tồn tại trên hệ thống` },
        { status: 409 }
      );
    }

    await ensureTabMinColumns("Tài khoản Web", 9, [
      { colLetter: "I", colIndex0: 8, title: "Tổ đội" },
    ]);
    await ensureTabMinColumns("Nhân viên", 6, [
      { colLetter: "F", colIndex0: 5, title: "Tổ đội" },
    ]);

    const vn = getVnNowParts();
    await appendRow("Tài khoản Web", [
      maNv,
      tenNv,
      vaiTro,
      pin ? hashPin(pin) : "",
      "Hoạt động",
      vn.dateTimeStr,
      ctx.tenNv,
      ghiChu || "TBP thêm trực tiếp trên Web",
      toDoi,
    ]);

    const nvIdx = nvRows.findIndex(
      (r, idx) => idx > 0 && (r?.[0] || "").trim().toLowerCase() === maNv.toLowerCase()
    );
    if (nvIdx > 0) {
      await batchUpdateCells(
        [
          {
            range: `'Nhân viên'!B${nvIdx + 1}:F${nvIdx + 1}`,
            values: [[tenNv, nvRows[nvIdx][2] || "", vaiTro, nvRows[nvIdx][4] || "", toDoi]],
          },
        ],
        ["Nhân viên"]
      );
    } else {
      await appendRow("Nhân viên", [
        maNv,
        tenNv,
        ghiChu || "Thêm từ Web",
        vaiTro,
        "",
        toDoi,
      ]);
    }

    if (toDoi) {
      const targetTeam = teams.find(
        (t) => t.tenTo.trim().toLowerCase() === toDoi.toLowerCase()
      );
      if (targetTeam) {
        const nextTeams = teams.map((t) =>
          t.id === targetTeam.id
            ? {
                ...t,
                memberMaNvs: Array.from(new Set([...t.memberMaNvs, maNv])),
                updatedAt: vn.dateTimeStr,
              }
            : t
        );
        await saveTeamsList(nextTeams);
        await syncStaffTeamColumns(nextTeams);
      }
    }

    await appendAuditLog({
      nghiepVu: "Thêm Nhân viên mới",
      khuVuc: "Nhân sự",
      doiTuong: `${tenNv} (${maNv})`,
      trangThaiMoi: toDoi ? `${vaiTro} • ${toDoi}` : vaiTro,
      nguoiThucHien: ctx.tenNv,
      ghiChu: pin ? "Đã cấp PIN sẵn" : "Chưa đặt PIN (NV tự đặt lần đầu)",
    });

    return NextResponse.json({
      ok: true,
      message: `Đã thêm nhân viên "${tenNv}" (${maNv})${
        toDoi ? ` vào ${toDoi}` : ""
      }`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi thêm nhân viên" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json({ error: "Chỉ TBP / Trưởng ca mới có quyền quản lý tài khoản" }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      maNv?: string;
      action?: "approve" | "lock" | "unlock" | "reset_pin" | "set_role" | "set_team";
      newPin?: string;
      vaiTro?: string;
      toDoi?: string;
    };
    const maNv = String(body.maNv || "").trim();
    const action = body.action;
    if (!maNv || !action) {
      return NextResponse.json({ error: "Thiếu thông tin" }, { status: 400 });
    }
    if (action === "set_team" && !isTopBossRole(user.vaiTro)) {
      return NextResponse.json(
        { error: "Chỉ TBP / Quản lý mới được gán Tổ đội cho nhân sự" },
        { status: 403 }
      );
    }

    const data = await batchGetTabs(["Tài khoản Web", "Nhân viên"], "J", true, false);
    const webRows = data["Tài khoản Web"] || [];
    const nvRows = data["Nhân viên"] || [];

    let rowIdx = -1;
    let curRow: string[] = [];
    for (let i = 1; i < webRows.length; i++) {
      if ((webRows[i][0] || "").trim() === maNv) {
        rowIdx = i + 1;
        curRow = webRows[i];
        break;
      }
    }
    const vn = getVnNowParts();

    if (action === "set_team") {
      const targetTeamName = String(body.toDoi || "").trim();
      const nvIdx = nvRows.findIndex((r, idx) => idx > 0 && (r[0] || "").trim() === maNv);
      if (rowIdx < 0 && nvIdx < 0) {
        return NextResponse.json({ error: "Không tìm thấy nhân viên" }, { status: 404 });
      }
      const staffName =
        (curRow[1] || (nvIdx >= 0 ? nvRows[nvIdx][1] : "") || maNv).trim();
      const teams = await loadTeamsSafe(true);
      const selectedTeamNames = new Set(
        targetTeamName
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      );
      const updatedTeams = teams.map((t) => {
        const shouldContain = selectedTeamNames.has(t.tenTo.trim().toLowerCase());
        const nextMembers = shouldContain
          ? Array.from(new Set([...t.memberMaNvs, maNv]))
          : t.memberMaNvs.filter((m) => m !== maNv);
        return {
          ...t,
          memberMaNvs: nextMembers,
          updatedAt: vn.dateTimeStr,
        };
      });
      await saveTeamsList(updatedTeams);
      await syncStaffTeamColumns(updatedTeams);
      await appendAuditLog({
        nghiepVu: "Xếp Tổ đội nhân sự",
        khuVuc: "Nhân sự",
        doiTuong: `${staffName} (${maNv})`,
        trangThaiMoi: targetTeamName || "Chưa xếp tổ",
        nguoiThucHien: user.tenNv,
      });
      return NextResponse.json({ ok: true });
    }

    if (rowIdx < 0) {
      return NextResponse.json({ error: "Không tìm thấy tài khoản" }, { status: 404 });
    }

    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [];
    const tenNv = (curRow[1] || "").trim();
    const currentRole = (curRow[2] || "").trim();

    if (action === "approve" || action === "unlock") {
      updates.push({
        range: `'Tài khoản Web'!E${rowIdx}:G${rowIdx}`,
        values: [["Hoạt động", curRow[5] || vn.dateTimeStr, user.tenNv]],
      });
      // Sync to Nhân viên tab if not yet present
      const existsInNv = nvRows.some((r, idx) => idx > 0 && (r[0] || "").trim() === maNv);
      if (!existsInNv) {
        await appendRow("Nhân viên", [maNv, tenNv, "Tài khoản tự đăng ký Web", currentRole, ""]);
      }
      await appendAuditLog({
        nghiepVu: action === "approve" ? "Duyệt Tài khoản Web" : "Mở khóa Tài khoản",
        khuVuc: "Nhân sự",
        doiTuong: `${tenNv} (${maNv})`,
        trangThaiMoi: "Hoạt động",
        nguoiThucHien: user.tenNv,
        ghiChu: `Vai trò: ${currentRole}`,
      });
    } else if (action === "lock") {
      updates.push({
        range: `'Tài khoản Web'!E${rowIdx}:G${rowIdx}`,
        values: [["Đã khóa", curRow[5] || vn.dateTimeStr, user.tenNv]],
      });
      await appendAuditLog({
        nghiepVu: "Khóa Tài khoản Web",
        khuVuc: "Nhân sự",
        doiTuong: `${tenNv} (${maNv})`,
        trangThaiMoi: "Đã khóa",
        nguoiThucHien: user.tenNv,
      });
    } else if (action === "reset_pin") {
      if (hasFullAccessGrant(curRow) && (user.maNv !== maNv || !body.newPin?.trim())) {
        return NextResponse.json({ error: "Chỉ chủ tài khoản toàn quyền được đổi PIN và không thể xóa PIN." }, { status: 403 });
      }
      const newPin = String(body.newPin || "").trim();
      if (newPin !== "" && !/^\d{4,8}$/.test(newPin)) {
        return NextResponse.json(
          { error: "PIN mới phải từ 4-8 chữ số (hoặc để trống để NV tự đặt lại)" },
          { status: 400 }
        );
      }
      updates.push({
        range: `'Tài khoản Web'!D${rowIdx}`,
        values: [[newPin ? hashPin(newPin) : ""]],
      });
      await appendAuditLog({
        nghiepVu: newPin ? "Đặt lại PIN Web" : "Xóa PIN để NV tự đặt lại",
        khuVuc: "Nhân sự",
        doiTuong: `${tenNv} (${maNv})`,
        trangThaiMoi: "Hoạt động",
        nguoiThucHien: user.tenNv,
      });
    } else if (action === "set_role") {
      const vaiTro = String(body.vaiTro || "").trim();
      if (!ROLE_OPTIONS.includes(vaiTro)) {
        return NextResponse.json({ error: "Vai trò không hợp lệ" }, { status: 400 });
      }
      updates.push({
        range: `'Tài khoản Web'!C${rowIdx}`,
        values: [[vaiTro]],
      });
      const nvIdx = nvRows.findIndex((r, idx) => idx > 0 && (r[0] || "").trim() === maNv);
      if (nvIdx > 0) {
        updates.push({
          range: `'Nhân viên'!D${nvIdx + 1}`,
          values: [[vaiTro]],
        });
      }
    }

    if (updates.length > 0) {
      await batchUpdateCells(updates, ["Tài khoản Web", "Nhân viên"]);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật tài khoản" },
      { status: 500 }
    );
  }
}
