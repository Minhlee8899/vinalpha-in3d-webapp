import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole } from "@/lib/auth";
import { loadFactorySnapshot } from "@/lib/factory";
import {
  appendAuditLog,
  appendRow,
  batchUpdateCells,
  getVnNowParts,
  shortUid,
} from "@/lib/sheets";
import { notifyReprintApproved } from "@/lib/telegram";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const snapshot = await loadFactorySnapshot(false);
    const ybRows = snapshot.data["Yêu cầu In bù"] || [];
    const projByKey = new Map(
      snapshot.projectRows.map((p) => [`${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`, p])
    );

    const requests = [];
    for (let i = 1; i < ybRows.length; i++) {
      const r = ybRows[i];
      if (!r || !r[0]) continue;
      const duAn = (r[2] || "").trim();
      const cumChiTiet = (r[3] || "").trim();
      const tenFileInBu = (r[6] || "").trim();
      const projMatch = projByKey.get(`${duAn} | ${cumChiTiet} | ${tenFileInBu}`);
      const klKg =
        snapshot.runs
          .filter(
            (run) =>
              run.duAn === duAn &&
              run.cumChiTiet === cumChiTiet &&
              run.tenFile === tenFileInBu
          )
          .reduce((s, x) => s + x.klTongGram, 0) / 1000;

      requests.push({
        rowNum: i + 1,
        id: (r[0] || "").trim(),
        thoiGian: (r[1] || "").trim(),
        duAn,
        cumChiTiet,
        tenFileGoc: (r[4] || "").trim(),
        lanBu: Number(r[5] || 1),
        tenFileInBu,
        nguyenNhan: (r[7] || "").trim(),
        trachNhiem: (r[8] || "").trim(),
        phuongAn: (r[9] || "").trim(),
        thuHoiMau: (r[10] || "").trim(),
        nguoiHauKy: (r[11] || "").trim(),
        ghiChu: (r[13] || "").trim(),
        nguoiDuyet: (r[14] || "").trim(),
        trangThaiLive: projMatch?.trangThai || "Chưa tạo",
        klKg: Number(klKg.toFixed(2)),
      });
    }

    const completedFiles = snapshot.projectRows
      .filter(
        (p) =>
          p.trangThai === "Hoàn thành" &&
          p.tenFile &&
          !p.tenFile.includes(" (Bù ")
      )
      .map((p) => ({
        duAn: p.duAn,
        cumChiTiet: p.cumChiTiet,
        tenFile: p.tenFile,
      }));

    return NextResponse.json({
      requests: requests.reverse(),
      completedFiles,
      canManage: isManagerRole(user.vaiTro),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải phiếu in bù" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ TBP / Quản lý / Trưởng ca được duyệt lệnh In bù Sau BG" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      duAn?: string;
      cumChiTiet?: string;
      tenFileGoc?: string;
      nguyenNhan?: string;
      phuongAn?: string;
      thuHoiMau?: string;
      nguoiHauKy?: string;
      anhMinhChung?: string;
      ghiChu?: string;
    };
    const duAn = String(body.duAn || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    const rawFile = String(body.tenFileGoc || "").trim();
    const tenFileGoc = rawFile.includes(" (Bù ")
      ? rawFile.split(" (Bù ")[0].trim()
      : rawFile;
    const nguyenNhan = String(body.nguyenNhan || "Hậu kỳ làm mất").trim();
    const phuongAn = String(body.phuongAn || "In bù ngay (File cũ OK)").trim();
    const thuHoiMau =
      nguyenNhan === "Hậu kỳ làm mất"
        ? "Không có mẫu (Làm mất)"
        : String(body.thuHoiMau || "Đã thu hồi mẫu hỏng").trim();
    const nguoiHauKy = String(body.nguoiHauKy || "").trim();
    const anhMinhChung = String(body.anhMinhChung || "").trim();
    const ghiChu = String(body.ghiChu || "").trim();

    if (!duAn || !cumChiTiet || !tenFileGoc || !nguoiHauKy) {
      return NextResponse.json(
        { error: "Vui lòng chọn Dự án, Cụm, Tên File gốc và nhập Tên người Hậu kỳ yêu cầu" },
        { status: 400 }
      );
    }

    const snapshot = await loadFactorySnapshot(true);
    const ybRows = snapshot.data["Yêu cầu In bù"] || [];
    let countExisting = 0;
    for (let i = 1; i < ybRows.length; i++) {
      const r = ybRows[i];
      if (
        (r[2] || "").trim() === duAn &&
        (r[3] || "").trim() === cumChiTiet &&
        (r[4] || "").trim() === tenFileGoc
      ) {
        countExisting++;
      }
    }
    const lanBu = countExisting + 1;
    const tenFileInBu = `${tenFileGoc} (Bù ${lanBu})`;
    const trachNhiem = ["Hậu kỳ làm mất", "Hậu kỳ làm vỡ / hỏng"].includes(nguyenNhan)
      ? "Phòng Hậu kỳ"
      : "Phòng In / File";
    const vn = getVnNowParts();
    const id = `BU-${vn.shortDateStr}-${shortUid(6)}`;

    await appendRow("Yêu cầu In bù", [
      id,
      vn.dateTimeStr,
      duAn,
      cumChiTiet,
      tenFileGoc,
      lanBu,
      tenFileInBu,
      nguyenNhan,
      trachNhiem,
      phuongAn,
      thuHoiMau,
      nguoiHauKy,
      anhMinhChung,
      ghiChu,
      user.tenNv,
    ]);

    const origProj = snapshot.projectRows.find(
      (p) => p.duAn === duAn && p.cumChiTiet === cumChiTiet && p.tenFile === tenFileGoc
    );
    const isSlice = phuongAn === "Chuyển KS sửa / cắt file trước";
    const newStatus = isSlice ? "Chờ cắt" : "Chờ in lại (Bỏ)";

    const projRow: (string | number | boolean)[] = new Array(21).fill("");
    projRow[0] = duAn;
    projRow[1] = cumChiTiet;
    projRow[2] = tenFileInBu;
    projRow[3] = newStatus;
    projRow[5] = origProj?.mauGoc || tenFileGoc;
    projRow[6] = "Chưa hoàn thành";
    projRow[7] = `[IN BÙ #${lanBu} | ${trachNhiem}] ${nguyenNhan} • ${thuHoiMau} • HK: ${nguoiHauKy}${ghiChu ? ` • ${ghiChu}` : ""} (Duyệt: ${user.tenNv})`;
    if (isSlice) projRow[10] = vn.dateTimeStr;
    projRow[13] = origProj?.nvCat || "";
    projRow[16] = origProj?.nguoiTao || "Lê Hoàng Minh";
    projRow[19] = origProj?.ngayGiaoHang || "";
    await appendRow("Dự án", projRow);

    await appendAuditLog({
      id: `SC-${id}`,
      nghiepVu: `In bù sau BG (${trachNhiem})`,
      khuVuc: cumChiTiet,
      doiTuong: origProj?.mayIn || "Phòng Hậu kỳ",
      duAn,
      chiTiet: tenFileInBu,
      khoiLuong: 0,
      trangThaiMoi: newStatus,
      nguoiThucHien: user.tenNv,
      ghiChu: `${nguyenNhan} | ${thuHoiMau} | HK: ${nguoiHauKy}${ghiChu ? ` | ${ghiChu}` : ""}`,
    });

    await notifyReprintApproved({
      duAn,
      cumChiTiet,
      tenFileInBu,
      nguyenNhan,
      phuongAn,
      nguoiHauKy,
      nguoiDuyet: user.tenNv,
      anhUrl: anhMinhChung,
    });

    return NextResponse.json({ ok: true, id, tenFileInBu });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tạo lệnh In bù" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isManagerRole(user.vaiTro)) {
    return NextResponse.json({ error: "Chỉ quản lý được cập nhật" }, { status: 403 });
  }

  try {
    const body = (await req.json()) as { id?: string };
    const id = String(body.id || "").trim();
    const snapshot = await loadFactorySnapshot(true);
    const ybRows = snapshot.data["Yêu cầu In bù"] || [];
    const idx = ybRows.findIndex((r, i) => i > 0 && (r[0] || "").trim() === id);
    if (idx < 0) {
      return NextResponse.json({ error: "Không tìm thấy phiếu" }, { status: 404 });
    }
    const rowNum = idx + 1;
    await batchUpdateCells(
      [{ range: `'Yêu cầu In bù'!K${rowNum}`, values: [["Đã thu hồi mẫu hỏng"]] }],
      ["Yêu cầu In bù"]
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật thu hồi mẫu" },
      { status: 500 }
    );
  }
}
