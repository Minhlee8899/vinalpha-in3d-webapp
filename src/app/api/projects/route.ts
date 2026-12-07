import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSlicerRole } from "@/lib/auth";
import { parseProjectRows } from "@/lib/factory";
import {
  appendAuditLog,
  appendRows,
  batchUpdateCells,
  CellValue,
  getTabRows,
  getVnNowParts,
} from "@/lib/sheets";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isSlicerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Kỹ sư slicing / TBP / Trưởng ca được tạo mới File Dự án" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      duAn?: string;
      cumChiTiet?: string;
      filesText?: string;
      ngayGiaoHang?: string;
      soBanNhanBan?: number;
      ghiChu?: string;
    };
    const duAn = String(body.duAn || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    const filesText = String(body.filesText || "");
    const ngayGiaoHang = String(body.ngayGiaoHang || "").trim();
    const soBanNhanBan = Math.max(1, Math.min(20, Number(body.soBanNhanBan || 1)));
    const ghiChu = String(body.ghiChu || "").trim();

    const rawNames = Array.from(
      new Set(
        filesText
          .split(/[\r\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

    if (!duAn || !cumChiTiet || rawNames.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn Dự án, Tên tượng và nhập ít nhất 1 Tên File" },
        { status: 400 }
      );
    }

    const existingRows = parseProjectRows(await getTabRows("Dự án", true));
    const existingKeys = new Set(
      existingRows.map((p) => `${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`)
    );

    const rowsToAppend: CellValue[][] = [];
    let skipped = 0;

    for (let copy = 1; copy <= soBanNhanBan; copy++) {
      const targetCum =
        soBanNhanBan > 1 ? `${cumChiTiet} (${copy})` : cumChiTiet;
      for (const tenFile of rawNames) {
        const key = `${duAn} | ${targetCum} | ${tenFile}`;
        if (existingKeys.has(key)) {
          skipped++;
          continue;
        }
        existingKeys.add(key);
        const r: CellValue[] = new Array(21).fill("");
        r[0] = duAn;
        r[1] = targetCum;
        r[2] = tenFile;
        r[3] = "Chờ in";
        r[5] = tenFile;
        r[6] = "Chưa hoàn thành";
        r[7] = ghiChu;
        r[13] = user.tenNv;
        r[16] = user.tenNv;
        r[19] = ngayGiaoHang;
        r[20] = soBanNhanBan > 1 ? soBanNhanBan : "";
        rowsToAppend.push(r);
      }
    }

    if (rowsToAppend.length === 0) {
      return NextResponse.json(
        { error: "Toàn bộ các file nhập vào đã tồn tại trong Dự án / Cụm này" },
        { status: 409 }
      );
    }

    await appendRows("Dự án", rowsToAppend);

    await appendAuditLog({
      nghiepVu: "Thêm File Dự án",
      khuVuc: cumChiTiet,
      doiTuong: `${rowsToAppend.length} file`,
      duAn,
      chiTiet: rawNames.slice(0, 5).join(", ") + (rawNames.length > 5 ? "..." : ""),
      trangThaiMoi: "Chờ in",
      nguoiThucHien: user.tenNv,
      ghiChu: skipped > 0 ? `Bỏ qua ${skipped} file trùng` : ghiChu,
    });

    return NextResponse.json({
      ok: true,
      added: rowsToAppend.length,
      skipped,
      message: `Đã thêm ${rowsToAppend.length} file vào Dự án "${duAn}"${
        skipped > 0 ? ` (bỏ qua ${skipped} file trùng)` : ""
      }`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi thêm file dự án" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isSlicerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Kỹ sư slicing / TBP / Trưởng ca được sửa dòng Dự án" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      rowNum?: number;
      trangThai?: string;
      ngayGiaoHang?: string;
      ghiChu?: string;
    };
    const rowNum = Number(body.rowNum || 0);
    if (!rowNum) {
      return NextResponse.json({ error: "Thiếu rowNum" }, { status: 400 });
    }

    const existingRows = parseProjectRows(await getTabRows("Dự án", true));
    const target = existingRows.find((p) => p.rowNum === rowNum);
    if (!target) {
      return NextResponse.json({ error: "Không tìm thấy dòng Dự án" }, { status: 404 });
    }

    const updates: Array<{ range: string; values: CellValue[][] }> = [];
    if (body.trangThai !== undefined) {
      updates.push({
        range: `'Dự án'!D${rowNum}`,
        values: [[body.trangThai.trim()]],
      });
    }
    if (body.ghiChu !== undefined) {
      updates.push({
        range: `'Dự án'!H${rowNum}`,
        values: [[body.ghiChu.trim()]],
      });
    }
    if (body.ngayGiaoHang !== undefined) {
      updates.push({
        range: `'Dự án'!T${rowNum}`,
        values: [[body.ngayGiaoHang.trim()]],
      });
    }
    if (updates.length === 0) {
      return NextResponse.json({ ok: true });
    }

    await batchUpdateCells(updates, ["Dự án"]);
    const vn = getVnNowParts();
    await appendAuditLog({
      nghiepVu: "Cập nhật File Dự án",
      khuVuc: target.cumChiTiet,
      doiTuong: target.tenFile,
      duAn: target.duAn,
      trangThaiMoi: body.trangThai?.trim() || target.trangThai,
      nguoiThucHien: user.tenNv,
      ghiChu: `Cập nhật lúc ${vn.dateTimeStr}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật file dự án" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isSlicerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Kỹ sư slicing / TBP / Trưởng ca được xóa file Dự án" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as { rowNum?: number };
    const rowNum = Number(body.rowNum || 0);
    if (!rowNum) {
      return NextResponse.json({ error: "Thiếu rowNum" }, { status: 400 });
    }

    const existingRows = parseProjectRows(await getTabRows("Dự án", true));
    const target = existingRows.find((p) => p.rowNum === rowNum);
    if (!target) {
      return NextResponse.json({ error: "Không tìm thấy dòng Dự án" }, { status: 404 });
    }

    await batchUpdateCells(
      [
        {
          range: `'Dự án'!C${rowNum}:D${rowNum}`,
          values: [[`DEL_${target.tenFile}`, "Đã xóa"]],
        },
      ],
      ["Dự án"]
    );

    const vn = getVnNowParts();
    await appendAuditLog({
      nghiepVu: "Xóa File Dự án",
      khuVuc: target.cumChiTiet,
      doiTuong: target.tenFile,
      duAn: target.duAn,
      trangThaiMoi: "Đã xóa",
      nguoiThucHien: user.tenNv,
      ghiChu: `Xóa lúc ${vn.dateTimeStr}`,
    });

    return NextResponse.json({ ok: true, message: `Đã xóa file ${target.tenFile}` });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa file dự án" },
      { status: 500 }
    );
  }
}
