import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSlicerRole } from "@/lib/auth";
import { parseProjectRows } from "@/lib/factory";
import { deductAndAllocateStatuePlastic } from "@/lib/plastic";
import { appendAuditLog, appendRows, type CellValue, getTabRows } from "@/lib/sheets";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isSlicerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Kỹ sư slicing / TBP / Trưởng ca được nhân bản cụm" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      duAn?: string;
      sourceCum?: string;
      targetCum?: string;
      ngayGiaoHang?: string;
      ghiChu?: string;
      khoiLuongNhuaKg?: number | string;
      maVtNhua?: string;
    };
    const duAn = String(body.duAn || "").trim();
    const sourceCum = String(body.sourceCum || "").trim();
    const targetCum = String(body.targetCum || "").trim();
    const ngayGiaoHang = String(body.ngayGiaoHang || "").trim();
    const ghiChu = String(body.ghiChu || "").trim();
    const rawKg = body.khoiLuongNhuaKg;
    const khoiLuongNhuaKg =
      rawKg === undefined || rawKg === "" ? 0 : Number(rawKg);
    if (!Number.isFinite(khoiLuongNhuaKg) || khoiLuongNhuaKg < 0) {
      return NextResponse.json(
        { error: "Khối lượng nhựa của tượng không hợp lệ" },
        { status: 400 }
      );
    }
    const maVtNhua = String(body.maVtNhua || "NHUA-1KG").trim() || "NHUA-1KG";

    if (!duAn || !sourceCum || !targetCum) {
      return NextResponse.json(
        { error: "Vui lòng chọn Dự án, Cụm nguồn và nhập tên Cụm mới" },
        { status: 400 }
      );
    }
    if (sourceCum === targetCum) {
      return NextResponse.json(
        { error: "Tên cụm mới phải khác cụm nguồn" },
        { status: 400 }
      );
    }

    const existingRows = parseProjectRows(await getTabRows("Dự án", true));
    const sourceFiles = existingRows.filter(
      (p) =>
        p.duAn === duAn &&
        p.cumChiTiet === sourceCum &&
        p.tenFile &&
        !p.tenFile.includes(" (Bù ") &&
        !p.fileBiLoiGoc
    );

    if (sourceFiles.length === 0) {
      return NextResponse.json(
        { error: `Không tìm thấy file gốc nào trong ${duAn} / ${sourceCum}` },
        { status: 404 }
      );
    }

    const existingKeys = new Set(
      existingRows.map((p) => `${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`)
    );

    const rowsToAppend: CellValue[][] = [];
    for (const src of sourceFiles) {
      const key = `${duAn} | ${targetCum} | ${src.tenFile}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const r: CellValue[] = new Array(21).fill("");
      r[0] = duAn;
      r[1] = targetCum;
      r[2] = src.tenFile;
      r[3] = "Chờ in";
      r[5] = src.tenFile;
      r[6] = "Chưa hoàn thành";
      r[7] = ghiChu || `Nhân bản từ ${sourceCum}`;
      r[13] = src.nvCat || user.tenNv;
      r[16] = user.tenNv;
      r[19] = ngayGiaoHang || src.ngayGiaoHang || "";
      rowsToAppend.push(r);
    }

    if (rowsToAppend.length === 0) {
      return NextResponse.json(
        { error: `Toàn bộ file của ${targetCum} đã tồn tại` },
        { status: 409 }
      );
    }

    await appendRows("Dự án", rowsToAppend);

    const plasticRes =
      khoiLuongNhuaKg > 0
        ? await deductAndAllocateStatuePlastic({
            duAn,
            statueNames: [targetCum],
            kgPerStatue: khoiLuongNhuaKg,
            maVt: maVtNhua,
            nguoiLap: user.tenNv,
          })
        : { totalDeductedKg: 0, maVt: "", kgEach: 0 };

    await appendAuditLog({
      nghiepVu: "Nhân bản Cụm tượng",
      khuVuc: targetCum,
      doiTuong: `${rowsToAppend.length} file`,
      duAn,
      chiTiet: `${sourceCum} → ${targetCum}`,
      trangThaiMoi: "Chờ in",
      nguoiThucHien: user.tenNv,
      ghiChu:
        plasticRes.totalDeductedKg > 0
          ? `${ghiChu ? `${ghiChu} | ` : ""}Đã trừ kho ${plasticRes.totalDeductedKg} Kg (${plasticRes.maVt})`
          : ghiChu,
    });

    return NextResponse.json({
      ok: true,
      added: rowsToAppend.length,
      plasticDeductedKg: plasticRes.totalDeductedKg,
      message: `Đã nhân bản ${rowsToAppend.length} file từ "${sourceCum}" sang "${targetCum}"${
        plasticRes.totalDeductedKg > 0
          ? ` • Đã trừ ${plasticRes.totalDeductedKg} Kg (${plasticRes.maVt}) khỏi kho nhựa`
          : ""
      }`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi nhân bản cụm" },
      { status: 500 }
    );
  }
}
