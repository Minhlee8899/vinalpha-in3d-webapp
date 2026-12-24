import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isTechRole } from "@/lib/auth";
import { clusterTabFromMachine, loadFactorySnapshot, RESOLVED_ERROR_STATES } from "@/lib/factory";
import {
  appendAuditLog,
  commitSheetRows,
  batchUpdateCells,
  ensureTabMinColumns,
  getVnNowParts,
  shortUid,
} from "@/lib/sheets";
import { canUserAccessCluster, loadLiveUserTeamContext } from "@/lib/teams";
import {
  notifyMachineError,
  notifyMaintenanceClaimed,
  notifyMaintenanceCreated,
  notifyMaintenanceResolved,
} from "@/lib/telegram";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const snapshot = await loadFactorySnapshot(false);
    return NextResponse.json({
      items: [...snapshot.errorRows].reverse(),
      canFix: isTechRole(user.vaiTro),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách máy lỗi" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      action?: "claim" | "resolve" | "report_maintenance" | "report_error";
      errorId?: string;
      bienPhapSua?: string;
      machineId?: string;
      moTa?: string;
      anhLoi?: string;
      anhSuaXong?: string;
    };
    const action = body.action;
    const anhLoi = String(body.anhLoi || "").trim();
    const anhSuaXong = String(body.anhSuaXong || "").trim();
    const vn = getVnNowParts();
    const snapshot = await loadFactorySnapshot(true, [], { allowStale: false });

    if (action === "report_error") {
      const m = snapshot.machines.find(
        (x) => x.id === body.machineId || x.tenMay === body.machineId
      );
      if (!m) return NextResponse.json({ error: "Không tìm thấy máy" }, { status: 404 });
      const { ctx } = await loadLiveUserTeamContext(user, true);
      const clusterCheck = canUserAccessCluster(ctx, m.cum);
      if (!clusterCheck.ok) {
        return NextResponse.json({ error: clusterCheck.error }, { status: 403 });
      }
      if (m.openError || m.activeRuns.length) {
        return NextResponse.json(
          { error: "Máy đang in hoặc đã có phiếu chưa hoàn tất." },
          { status: 409 }
        );
      }
      const moTa = String(body.moTa || "").trim();
      if (!moTa) {
        return NextResponse.json(
          { error: "Vui lòng nhập mô tả lỗi máy" },
          { status: 400 }
        );
      }
      const id = `${vn.shortDateStr}-${m.qrCode}-LOI-${shortUid(3)}`;
      const row: (string | number | boolean)[] = new Array(m.cum === "IEMAI" ? 28 : 26).fill("");
      row[0] = id;
      row[1] = m.tenMay;
      row[2] = vn.dateStr;
      row[3] = vn.timeStr;
      row[4] = vn.shift;
      row[5] = user.tenNv;
      row[6] = "Báo lỗi máy";
      row[7] = moTa;
      row[8] = "Lỗi";
      if (anhLoi) {
        row[9] = anhLoi;
        row[11] = anhLoi;
      }
      row[14] = user.maNv;

      const mlRow: (string | number | boolean)[] = new Array(24).fill("");
      mlRow[0] = id;
      mlRow[1] = m.cum;
      mlRow[2] = m.tenMay;
      mlRow[3] = vn.dateStr;
      mlRow[4] = vn.timeStr;
      mlRow[5] = vn.shift;
      mlRow[6] = user.tenNv;
      mlRow[7] = "Báo lỗi máy";
      mlRow[8] = "Lỗi máy";
      mlRow[9] = "Không";
      mlRow[10] = moTa;
      if (anhLoi) mlRow[11] = anhLoi;
      mlRow[15] = "Chờ sửa";
      await commitSheetRows([], [{ tab: m.cum, row }, { tab: "Máy lỗi", row: mlRow }]);

      await appendAuditLog({
        nghiepVu: "Báo lỗi máy",
        khuVuc: m.cum,
        doiTuong: m.tenMay,
        trangThaiMoi: "Lỗi",
        nguoiThucHien: user.tenNv,
        ghiChu: moTa,
      });
      await notifyMachineError({
        tenMay: m.tenMay,
        cum: m.cum,
        duAn: "Báo lỗi máy",
        cumChiTiet: "Máy rảnh",
        tenFile: "Lỗi máy",
        moTaLoi: moTa,
        nvBao: user.tenNv,
        anhUrl: anhLoi,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "report_maintenance") {
      const m = snapshot.machines.find(
        (x) => x.id === body.machineId || x.tenMay === body.machineId
      );
      if (!m) return NextResponse.json({ error: "Không tìm thấy máy" }, { status: 404 });
      const { ctx } = await loadLiveUserTeamContext(user, true);
      const clusterCheck = canUserAccessCluster(ctx, m.cum);
      if (!clusterCheck.ok) {
        return NextResponse.json({ error: clusterCheck.error }, { status: 403 });
      }
      if (m.openError || m.activeRuns.length) {
        return NextResponse.json({ error: "Máy đang in hoặc đã có phiếu chưa hoàn tất." }, { status: 409 });
      }
      const id = `${vn.shortDateStr}-${m.qrCode}-BT-${shortUid(3)}`;
      const moTaBt = String(body.moTa || "").trim() || "Bảo trì / bảo dưỡng định kỳ";
      const row: (string | number | boolean)[] = new Array(m.cum === "IEMAI" ? 28 : 26).fill("");
      row[0] = id;
      row[1] = m.tenMay;
      row[2] = vn.dateStr;
      row[3] = vn.timeStr;
      row[4] = vn.shift;
      row[5] = user.tenNv;
      row[6] = "Bảo trì / Bảo dưỡng";
      row[7] = moTaBt;
      row[8] = "Bảo trì";
      if (anhLoi) {
        row[9] = anhLoi;
        row[11] = anhLoi;
      }
      row[14] = user.maNv;

      const mlRow: (string | number | boolean)[] = new Array(24).fill("");
      mlRow[0] = id;
      mlRow[1] = m.cum;
      mlRow[2] = m.tenMay;
      mlRow[3] = vn.dateStr;
      mlRow[4] = vn.timeStr;
      mlRow[5] = vn.shift;
      mlRow[6] = user.tenNv;
      mlRow[7] = "Bảo trì / Bảo dưỡng";
      mlRow[8] = "Bảo trì";
      mlRow[9] = "Bảo trì";
      mlRow[10] = moTaBt;
      if (anhLoi) mlRow[11] = anhLoi;
      mlRow[15] = "Chờ sửa";
      await commitSheetRows([], [{ tab: m.cum, row }, { tab: "Máy lỗi", row: mlRow }]);

      await appendAuditLog({
        nghiepVu: "Báo bảo trì / bảo dưỡng",
        khuVuc: m.cum,
        doiTuong: m.tenMay,
        trangThaiMoi: "Bảo trì",
        nguoiThucHien: user.tenNv,
        ghiChu: moTaBt,
      });
      await notifyMaintenanceCreated({
        tenMay: m.tenMay,
        cum: m.cum,
        moTa: moTaBt,
        nvBao: user.tenNv,
        anhUrl: anhLoi,
      });
      return NextResponse.json({ ok: true });
    }

    if (!isTechRole(user.vaiTro)) {
      return NextResponse.json(
        { error: "Chỉ KTV bảo trì / TBP / Trưởng ca được nhận & hoàn tất sửa máy" },
        { status: 403 }
      );
    }

    const errRow = snapshot.errorRows.find((e) => e.id === body.errorId);
    if (!errRow) {
      return NextResponse.json({ error: "Không tìm thấy phiếu lỗi" }, { status: 404 });
    }

    if (RESOLVED_ERROR_STATES.has(errRow.trangThaiXuLy)) {
      return NextResponse.json({ error: "Phiếu đã hoàn tất." }, { status: 409 });
    }
    if (action === "claim") {
      await batchUpdateCells(
        [
          {
            range: `'Máy lỗi'!P${errRow.rowNum}:Q${errRow.rowNum}`,
            values: [["Đang sửa", user.tenNv]],
          },
          {
            range: `'Máy lỗi'!T${errRow.rowNum}:U${errRow.rowNum}`,
            values: [[user.maNv, user.vaiTro]],
          },
        ],
        ["Máy lỗi"]
      );
      await appendAuditLog({
        nghiepVu: errRow.isMaintenance ? "KTV nhận bảo trì máy" : "KTV nhận sửa máy",
        khuVuc: errRow.cum,
        doiTuong: errRow.tenMay,
        trangThaiMoi: "Đang sửa",
        nguoiThucHien: user.tenNv,
        ghiChu: errRow.moTaLoi,
      });
      await notifyMaintenanceClaimed({
        tenMay: errRow.tenMay,
        cum: errRow.cum,
        moTa: errRow.moTaLoi,
        ktv: user.tenNv,
        isMaintenance: errRow.isMaintenance,
      });
    } else if (action === "resolve") {
      const bienPhap = String(body.bienPhapSua || "").trim();
      if (!bienPhap) {
        return NextResponse.json(
          {
            error: errRow.isMaintenance
              ? "Vui lòng nhập nội dung bảo trì / sửa chữa"
              : "Vui lòng nhập Biện pháp sửa chữa",
          },
          { status: 400 }
        );
      }
      if (!anhSuaXong) {
        return NextResponse.json(
          { error: "Vui lòng chụp ảnh xác nhận sau khi sửa xong máy" },
          { status: 400 }
        );
      }
      await ensureTabMinColumns("Máy lỗi", 25, [
        { colLetter: "Y", colIndex0: 24, title: "Ảnh sửa xong" },
      ]);
      const resolution = [
        {
          range: `'Máy lỗi'!P${errRow.rowNum}:Y${errRow.rowNum}`,
          values: [
            [
              "Đã khắc phục",
              user.tenNv,
              bienPhap,
              vn.dateTimeStr,
              user.maNv,
              user.vaiTro,
              vn.dateStr,
              vn.timeStr,
              vn.shift,
              anhSuaXong,
            ],
          ],
        },
      ];

      const tab = clusterTabFromMachine(errRow.tenMay, errRow.cum);
      const suaId = `${errRow.id}-SUA-${shortUid(3)}`;
      const suaRow: (string | number | boolean)[] = new Array(tab === "IEMAI" ? 28 : 26).fill("");
      suaRow[0] = suaId;
      suaRow[1] = errRow.tenMay;
      suaRow[2] = vn.dateStr;
      suaRow[3] = vn.timeStr;
      suaRow[4] = vn.shift;
      suaRow[5] = user.tenNv;
      suaRow[6] = "Bảo trì / Sửa chữa";
      suaRow[7] = `Đã sửa: ${bienPhap}`;
      suaRow[8] = "Rảnh";
      suaRow[9] = anhSuaXong;
      suaRow[11] = anhSuaXong;
      suaRow[14] = user.maNv;
      suaRow[18] = bienPhap;
      suaRow[19] = errRow.moTaLoi;
      suaRow[20] = `Lỗi: ${errRow.moTaLoi}`;
      suaRow[21] = user.tenNv;
      suaRow[22] = vn.dateTimeStr;
      suaRow[23] = user.maNv;
      await commitSheetRows(resolution, [{ tab, row: suaRow }]);

      await appendAuditLog({
        nghiepVu: errRow.isMaintenance ? "Hoàn tất bảo trì máy" : "Hoàn tất sửa máy",
        khuVuc: tab,
        doiTuong: errRow.tenMay,
        duAn: errRow.isMaintenance ? "Bảo trì / Bảo dưỡng" : "Bảo trì / Sửa chữa",
        chiTiet: errRow.isMaintenance ? `Đã bảo trì: ${bienPhap}` : `Đã sửa: ${bienPhap}`,
        trangThaiMoi: "Rảnh",
        nguoiThucHien: user.tenNv,
        ghiChu: `Phiếu ${errRow.id}`,
      });
      await notifyMaintenanceResolved({
        tenMay: errRow.tenMay,
        cum: tab,
        moTa: errRow.moTaLoi,
        bienPhapSua: bienPhap,
        ktv: user.tenNv,
        anhUrl: anhSuaXong,
        isMaintenance: errRow.isMaintenance,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý sửa máy" },
      { status: 500 }
    );
  }
}
