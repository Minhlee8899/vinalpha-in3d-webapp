import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { upsertClusterAllocations } from "@/lib/allocations";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import { parseProjectRows } from "@/lib/factory";
import { deductAndAllocateStatuePlastic } from "@/lib/plastic";
import { appendAuditLog, appendRows, type CellValue, ensureTabMinColumns, getTabRows } from "@/lib/sheets";
import { loadLiveUserTeamContext } from "@/lib/teams";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const { ctx } = await loadLiveUserTeamContext(user, true);
    if (!ctx.isBoss) {
      return NextResponse.json(
        { error: "Chỉ TBP / Quản lý mới được nhân bản cụm tượng" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      duAn?: string;
      sourceCum?: string;
      targetCum?: string;
      ngayGiaoHang?: string;
      ghiChu?: string;
      khoiLuongNhuaKg?: number | string;
      maVtNhua?: string;
      clusters?: ClusterTab[];
      toDoi?: string;
      slicerMaNv?: string;
      slicerTenNv?: string;
      hauKyMaNv?: string;
      hauKyTenNv?: string;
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
    const validClusters = (Array.isArray(body.clusters) ? body.clusters : []).filter(
      (c): c is ClusterTab => CLUSTER_TABS.includes(c as ClusterTab)
    );
    const hasAllocationPatch =
      validClusters.length > 0 ||
      Boolean(body.toDoi?.trim()) ||
      Boolean(body.slicerMaNv?.trim()) ||
      Boolean(body.hauKyMaNv?.trim());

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

      const r: CellValue[] = new Array(22).fill("");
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
      r[21] = src.klSliceGram && src.klSliceGram > 0 ? src.klSliceGram : "";
      rowsToAppend.push(r);
    }

    if (rowsToAppend.length === 0) {
      return NextResponse.json(
        { error: `Toàn bộ file của ${targetCum} đã tồn tại` },
        { status: 409 }
      );
    }

    await ensureTabMinColumns("Dự án", 22, [
      { colLetter: "V", colIndex0: 21, title: "KL slice (g)" },
    ]);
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

    const allocRes = hasAllocationPatch
      ? await upsertClusterAllocations({
          duAn,
          statueNames: [targetCum],
          clusters: validClusters.length > 0 ? validClusters : undefined,
          nguoiGan: ctx.tenNv,
          ghiChu: `Gán khi nhân bản từ ${sourceCum}`,
          toDoi: body.toDoi,
          slicerMaNv: body.slicerMaNv,
          slicerTenNv: body.slicerTenNv,
          hauKyMaNv: body.hauKyMaNv,
          hauKyTenNv: body.hauKyTenNv,
        })
      : { updatedCount: 0, clusterStr: "" };

    await appendAuditLog({
      nghiepVu: "Nhân bản Cụm tượng",
      khuVuc: targetCum,
      doiTuong: `${rowsToAppend.length} file`,
      duAn,
      chiTiet: `${sourceCum} → ${targetCum}`,
      trangThaiMoi: "Chờ in",
      nguoiThucHien: user.tenNv,
      ghiChu: [
        ghiChu,
        allocRes.updatedCount > 0 ? `Gán cụm: ${allocRes.clusterStr}` : "",
        plasticRes.totalDeductedKg > 0
          ? `Đã trừ kho ${plasticRes.totalDeductedKg} Kg (${plasticRes.maVt})`
          : "",
      ]
        .filter(Boolean)
        .join(" | "),
    });

    return NextResponse.json({
      ok: true,
      added: rowsToAppend.length,
      plasticDeductedKg: plasticRes.totalDeductedKg,
      allocatedClusters: allocRes.clusterStr,
      message: `Đã nhân bản ${rowsToAppend.length} file từ "${sourceCum}" sang "${targetCum}"${
        allocRes.updatedCount > 0 ? ` • Đã gán ${allocRes.clusterStr}` : ""
      }${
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
