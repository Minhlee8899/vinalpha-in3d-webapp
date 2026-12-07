import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ClusterTab, CLUSTER_TABS, loadFactorySnapshot } from "@/lib/factory";
import { appendAuditLog, appendRow, batchUpdateCells, getVnNowParts } from "@/lib/sheets";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      tab?: ClusterTab;
      runId?: string;
      nhomLoi?: string;
      tinhTrangLoi?: string;
      chiTietKhac?: string;
      phuongAn?: "Bỏ" | "Cắt";
      chieuCaoCat?: number;
      klLoiGram?: number;
      anhMau?: string;
      anhBienBan?: string;
    };
    const tab = body.tab as ClusterTab;
    const runId = String(body.runId || "").trim();
    const nhomLoi = String(body.nhomLoi || "Lỗi do máy").trim();
    const tinhTrangLoi = String(body.tinhTrangLoi || "").trim();
    const chiTietKhac = String(body.chiTietKhac || "").trim();
    const phuongAn = body.phuongAn === "Cắt" ? "Cắt" : "Bỏ";
    const chieuCaoCat = Number(body.chieuCaoCat || 0);
    const klLoiGram = Math.max(0, Number(body.klLoiGram || 0));
    const anhMau = String(body.anhMau || "").trim();
    const anhBienBan = String(body.anhBienBan || "").trim();

    if (!CLUSTER_TABS.includes(tab) || !runId) {
      return NextResponse.json({ error: "Thiếu thông tin phiếu lỗi" }, { status: 400 });
    }
    if (phuongAn === "Cắt" && chieuCaoCat <= 0) {
      return NextResponse.json(
        { error: "Phương án Cắt yêu cầu nhập Chiều cao cắt (mm) > 0" },
        { status: 400 }
      );
    }

    const snapshot = await loadFactorySnapshot(true);
    const run = snapshot.runs.find((r) => r.tab === tab && r.id === runId);
    if (!run) {
      return NextResponse.json({ error: "Không tìm thấy phiếu in" }, { status: 404 });
    }

    const vn = getVnNowParts();
    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [
      {
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Lỗi"]],
      },
      {
        range: `'${tab}'!N${run.rowNum}`,
        values: [[klLoiGram]],
      },
      {
        range: `'${tab}'!P${run.rowNum}:T${run.rowNum}`,
        values: [
          [
            nhomLoi,
            phuongAn,
            phuongAn === "Cắt" ? chieuCaoCat : "",
            chiTietKhac,
            tinhTrangLoi,
          ],
        ],
      },
      {
        range: `'${tab}'!V${run.rowNum}:Z${run.rowNum}`,
        values: [[user.tenNv, vn.dateTimeStr, user.maNv, 0, 0]],
      },
    ];
    if (anhMau || anhBienBan) {
      const mVal = anhMau || run.anhMau || "";
      const bVal = anhBienBan || run.anhBienBan || "";
      updates.push({
        range: `'${tab}'!J${run.rowNum}:M${run.rowNum}`,
        values: [[mVal, bVal, mVal, bVal]],
      });
    }

    const projMatch = snapshot.projectRows.find(
      (p) =>
        p.duAn === run.duAn &&
        p.cumChiTiet === run.cumChiTiet &&
        p.tenFile === run.tenFile
    );

    if (phuongAn === "Bỏ") {
      if (projMatch) {
        updates.push({
          range: `'Dự án'!D${projMatch.rowNum}`,
          values: [["Chờ in lại (Bỏ)"]],
        });
        updates.push({
          range: `'Dự án'!K${projMatch.rowNum}`,
          values: [[vn.dateTimeStr]],
        });
      }
    } else {
      // Cắt: tạo 1 dòng phần B chờ cắt + đưa trạng thái về Chờ cắt
      const partBName = `${run.tenFile} B`;
      const dupB = snapshot.projectRows.some(
        (p) =>
          p.duAn === run.duAn &&
          p.cumChiTiet === run.cumChiTiet &&
          p.tenFile === partBName
      );
      if (projMatch) {
        updates.push({
          range: `'Dự án'!D${projMatch.rowNum}:E${projMatch.rowNum}`,
          values: [["Đã in xong (chờ mảnh khác)", chieuCaoCat]],
        });
      }
      if (!dupB) {
        const partBRow: (string | number | boolean)[] = new Array(21).fill("");
        partBRow[0] = run.duAn;
        partBRow[1] = run.cumChiTiet;
        partBRow[2] = partBName;
        partBRow[3] = "Chờ cắt";
        partBRow[4] = chieuCaoCat;
        partBRow[5] = projMatch?.mauGoc || run.tenFile;
        partBRow[6] = "Chưa hoàn thành";
        partBRow[7] = `Tạo từ cắt lỗi — ghép với ${run.tenFile} (cao ${chieuCaoCat}mm)`;
        partBRow[10] = vn.dateTimeStr;
        partBRow[12] = run.tenFile;
        partBRow[13] = projMatch?.nvCat || "";
        partBRow[16] = projMatch?.nguoiTao || "Lê Hoàng Minh";
        partBRow[19] = projMatch?.ngayGiaoHang || "";
        await appendRow("Dự án", partBRow);
      }
    }

    // If Lỗi do máy & no other active print & no open Máy lỗi -> add Máy lỗi row
    const hasOpenError = snapshot.errorRows.some(
      (e) =>
        e.tenMay === run.tenMay &&
        !["Đã khắc phục", "Hoàn thành", "Đã sửa xong"].includes(e.trangThaiXuLy)
    );
    if (nhomLoi === "Lỗi do máy" && !hasOpenError) {
      const mlRow: (string | number | boolean)[] = new Array(24).fill("");
      mlRow[0] = run.id;
      mlRow[1] = tab;
      mlRow[2] = run.tenMay;
      mlRow[3] = vn.dateStr;
      mlRow[4] = vn.timeStr;
      mlRow[5] = vn.shift;
      mlRow[6] = user.tenNv;
      mlRow[7] = run.duAn;
      mlRow[8] = run.tenFile;
      mlRow[9] = phuongAn;
      mlRow[10] = tinhTrangLoi || chiTietKhac || "Lỗi máy khi in";
      mlRow[11] = anhMau || anhBienBan;
      mlRow[12] = anhMau;
      mlRow[13] = anhBienBan;
      mlRow[14] = run.cumChiTiet;
      mlRow[15] = "Chờ sửa";
      await appendRow("Máy lỗi", mlRow);
    }

    await batchUpdateCells(updates, [tab, "Dự án", "Máy lỗi"]);

    await appendAuditLog({
      nghiepVu: `Báo lỗi in (${phuongAn})`,
      khuVuc: tab,
      doiTuong: run.tenMay,
      duAn: run.duAn,
      chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
      khoiLuong: Number((klLoiGram / 1000).toFixed(3)),
      trangThaiMoi: phuongAn === "Bỏ" ? "Chờ in lại (Bỏ)" : "Chờ cắt",
      nguoiThucHien: user.tenNv,
      ghiChu: `${nhomLoi} • ${tinhTrangLoi || chiTietKhac || ""}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi báo sự cố" },
      { status: 500 }
    );
  }
}
