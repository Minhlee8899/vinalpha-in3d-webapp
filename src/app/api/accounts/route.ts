import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLog,
  appendRow,
  batchGetTabs,
  batchUpdateCells,
  ensureTabMinColumns,
  getVnNowParts,
} from "@/lib/sheets";
import { getCurrentUser, hashPin, isManagerRole, isTopBossRole, ROLE_OPTIONS } from "@/lib/auth";
import { loadTeamsSafe, saveTeamsList } from "@/lib/teams";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const data = await batchGetTabs(["Tài khoản Web", "Nhân viên"], "I", true);
    const webRows = data["Tài khoản Web"] || [];
    const nvRows = data["Nhân viên"] || [];

    const accounts = [];
    for (let i = 1; i < webRows.length; i++) {
      const r = webRows[i];
      if (!r || !r[0]) continue;
      accounts.push({
        rowNum: i + 1,
        maNv: (r[0] || "").trim(),
        tenNv: (r[1] || "").trim(),
        vaiTro: (r[2] || "").trim(),
        trangThai: (r[4] || "").trim(),
        ngayTao: (r[5] || "").trim(),
        nguoiDuyet: (r[6] || "").trim(),
        ghiChu: (r[7] || "").trim(),
        toDoi: (r[8] || "").trim(),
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

    const data = await batchGetTabs(["Tài khoản Web", "Nhân viên"], "I", true);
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
    if (rowIdx < 0) {
      return NextResponse.json({ error: "Không tìm thấy tài khoản" }, { status: 404 });
    }

    const vn = getVnNowParts();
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
    } else if (action === "set_team") {
      await ensureTabMinColumns("Tài khoản Web", 9, [
        { colLetter: "I", colIndex0: 8, title: "Tổ đội" },
      ]);
      const targetTeamName = String(body.toDoi || "").trim();
      updates.push({
        range: `'Tài khoản Web'!I${rowIdx}`,
        values: [[targetTeamName]],
      });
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
      await appendAuditLog({
        nghiepVu: "Xếp Tổ đội nhân sự",
        khuVuc: "Nhân sự",
        doiTuong: `${tenNv} (${maNv})`,
        trangThaiMoi: targetTeamName || "Chưa xếp tổ",
        nguoiThucHien: user.tenNv,
      });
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
