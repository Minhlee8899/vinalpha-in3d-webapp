import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { loadFactorySnapshot, parseAllocationRows } from "@/lib/factory";
import {
  appendAuditLog,
  appendRow,
  batchUpdateCells,
  getVnNowParts,
  shortUid,
} from "@/lib/sheets";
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
      machineId?: string;
      duAn?: string;
      cumChiTiet?: string;
      tenFile?: string;
      chayDau2?: boolean;
      cumDau2?: string;
    };
    const machineId = String(body.machineId || "").trim();
    const duAn = String(body.duAn || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    const tenFile = String(body.tenFile || "").trim();
    const chayDau2 = Boolean(body.chayDau2);
    const cumDau2 = String(body.cumDau2 || "").trim();

    if (!machineId || !duAn || !cumChiTiet || !tenFile) {
      return NextResponse.json(
        { error: "Thiếu thông tin Máy, Dự án, Cụm chi tiết hoặc Tên File" },
        { status: 400 }
      );
    }

    const [snapshot, { ctx }] = await Promise.all([
      loadFactorySnapshot(true, [], { allowStale: false }),
      loadLiveUserTeamContext(user, true),
    ]);
    const machine = snapshot.machines.find(
      (m) => m.id === machineId || m.tenMay === machineId
    );
    if (!machine) {
      return NextResponse.json({ error: "Không tìm thấy máy" }, { status: 404 });
    }
    const clusterCheck = canUserAccessCluster(ctx, machine.cum);
    if (!clusterCheck.ok) {
      return NextResponse.json({ error: clusterCheck.error }, { status: 403 });
    }
    const allocRows = parseAllocationRows(snapshot.data["Phân bổ Cụm máy"] || []);
    const alloc1 = allocRows.find(
      (a) => a.duAn === duAn && a.cumChiTiet === cumChiTiet
    );
    const statueCheck1 = canUserOperateStatue(ctx, alloc1 || { cumChiTiet });
    if (!statueCheck1.ok) {
      return NextResponse.json({ error: statueCheck1.error }, { status: 403 });
    }
    if (machine.cum === "IEMAI" && chayDau2 && cumDau2) {
      const alloc2 = allocRows.find(
        (a) => a.duAn === duAn && a.cumChiTiet === cumDau2
      );
      const statueCheck2 = canUserOperateStatue(
        ctx,
        alloc2 || { cumChiTiet: cumDau2 }
      );
      if (!statueCheck2.ok) {
        return NextResponse.json({ error: statueCheck2.error }, { status: 403 });
      }
    }
    if (machine.status === "Đang in") {
      return NextResponse.json(
        { error: `${machine.tenMay} đang có lệnh in chưa kết thúc` },
        { status: 409 }
      );
    }
    if (machine.openError || machine.status === "Lỗi" || machine.status === "Đang sửa") {
      return NextResponse.json(
        { error: `${machine.tenMay} đang ở trạng thái ${machine.status}, cần sửa trước khi in` },
        { status: 409 }
      );
    }

    // Anti-duplicate server check across all 5 clusters
    const existingRun = snapshot.runs.find(
      (r) =>
        r.duAn === duAn &&
        r.cumChiTiet === cumChiTiet &&
        r.tenFile === tenFile &&
        ["Đang in", "Chờ bàn giao", "Hoàn thành", "Đạt"].includes(r.trangThai)
    );
    if (existingRun) {
      return NextResponse.json(
        {
          error: `File [${tenFile}] đã có trạng thái "${existingRun.trangThai}" ở ${existingRun.tenMay} (${existingRun.tab})!`,
        },
        { status: 409 }
      );
    }

    const vn = getVnNowParts();
    const shortCode = machine.qrCode.replace(/[^A-Z0-9-]/gi, "");
    const baseId = `${vn.shortDateStr}-${shortCode}-${shortUid(4)}`;

    const row1: (string | number | boolean)[] = new Array(28).fill("");
    row1[0] = baseId;
    row1[1] = machine.tenMay;
    row1[2] = vn.dateStr;
    row1[3] = vn.timeStr;
    row1[4] = vn.shift;
    row1[5] = user.tenNv;
    row1[6] = duAn;
    row1[7] = tenFile;
    row1[8] = "Đang in";
    row1[14] = user.maNv;
    row1[20] = cumChiTiet;
    row1[21] = user.tenNv;
    row1[22] = vn.dateTimeStr;
    row1[23] = user.maNv;
    if (machine.cum === "IEMAI") {
      row1[26] = chayDau2 && Boolean(cumDau2);
      row1[27] = chayDau2 && cumDau2 ? cumDau2 : "";
    }

    await appendRow(machine.cum, row1.slice(0, machine.cum === "IEMAI" ? 28 : 26));

    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [];
    const projMatch = snapshot.projectRows.find(
      (p) => p.duAn === duAn && p.cumChiTiet === cumChiTiet && p.tenFile === tenFile
    );
    if (projMatch) {
      updates.push({
        range: `'Dự án'!D${projMatch.rowNum}`,
        values: [["Đang in"]],
      });
      if (!projMatch.mauGoc) {
        updates.push({
          range: `'Dự án'!F${projMatch.rowNum}:G${projMatch.rowNum}`,
          values: [[tenFile, projMatch.trangThaiMau || "Chưa hoàn thành"]],
        });
      }
      updates.push({
        range: `'Dự án'!I${projMatch.rowNum}:J${projMatch.rowNum}`,
        values: [[machine.tenMay, projMatch.batDauIn || vn.dateTimeStr]],
      });
    }

    // Dual head spawn for YM-NT-1200
    if (machine.cum === "IEMAI" && chayDau2 && cumDau2) {
      const row2: (string | number | boolean)[] = [...row1];
      row2[0] = `${baseId}-D2`;
      row2[20] = cumDau2;
      row2[26] = false;
      row2[27] = "";
      await appendRow("IEMAI", row2);

      const proj2 = snapshot.projectRows.find(
        (p) => p.duAn === duAn && p.cumChiTiet === cumDau2 && p.tenFile === tenFile
      );
      if (proj2) {
        updates.push({
          range: `'Dự án'!D${proj2.rowNum}`,
          values: [["Đang in"]],
        });
        updates.push({
          range: `'Dự án'!I${proj2.rowNum}:J${proj2.rowNum}`,
          values: [[machine.tenMay, proj2.batDauIn || vn.dateTimeStr]],
        });
      }
    }

    if (updates.length > 0) {
      await batchUpdateCells(updates, ["Dự án", machine.cum]);
    }

    await appendAuditLog({
      nghiepVu: "Bắt đầu in",
      khuVuc: machine.cum,
      doiTuong: machine.tenMay,
      duAn,
      chiTiet: `${cumChiTiet} | ${tenFile}${chayDau2 && cumDau2 ? ` (+ Đầu 2: ${cumDau2})` : ""}`,
      khoiLuong: 0,
      trangThaiMoi: "Đang in",
      nguoiThucHien: user.tenNv,
      ghiChu: `Phiếu ${baseId}`,
    });

    return NextResponse.json({ ok: true, id: baseId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi bắt đầu in" },
      { status: 500 }
    );
  }
}
