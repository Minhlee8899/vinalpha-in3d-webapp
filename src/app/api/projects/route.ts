import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isManagerRole, isSlicerRole } from "@/lib/auth";
import { upsertClusterAllocations } from "@/lib/allocations";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import { parseProjectRows } from "@/lib/factory";
import { deductAndAllocateStatuePlastic } from "@/lib/plastic";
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
      khoiLuongNhuaKg?: number | string;
      maVtNhua?: string;
      clusters?: ClusterTab[];
    };
    const duAn = String(body.duAn || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    const filesText = String(body.filesText || "");
    const ngayGiaoHang = String(body.ngayGiaoHang || "").trim();
    const soBanNhanBan = Math.max(1, Math.min(20, Number(body.soBanNhanBan || 1)));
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
    if (validClusters.length > 0 && !isManagerRole(user.vaiTro)) {
      return NextResponse.json(
        { error: "Chỉ Trưởng Bộ phận / Quản lý / Trưởng ca được gán cụm máy" },
        { status: 403 }
      );
    }

    const rawNames = Array.from(
      new Set(
        filesText
          .split(/[\r\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );

    if (!duAn || !cumChiTiet) {
      return NextResponse.json(
        { error: "Vui lòng chọn Dự án và Tên tượng" },
        { status: 400 }
      );
    }

    const existingRows = parseProjectRows(await getTabRows("Dự án", true));
    const existingKeys = new Set(
      existingRows
        .filter((p) => p.tenFile)
        .map((p) => `${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`)
    );

    const rowsToAppend: CellValue[][] = [];
    const cellUpdates: Array<{ range: string; values: CellValue[][] }> = [];
    const createdCumsSet = new Set<string>();
    let addedFilesCount = 0;
    let skipped = 0;

    if (rawNames.length === 0) {
      // Create empty project/statue shell(s) in "Chờ nhập file" status
      for (let copy = 1; copy <= soBanNhanBan; copy++) {
        const targetCum =
          soBanNhanBan > 1 ? `${cumChiTiet} (${copy})` : cumChiTiet;
        const alreadyExists = existingRows.some(
          (p) => p.duAn === duAn && p.cumChiTiet === targetCum
        );
        if (alreadyExists) {
          skipped++;
          continue;
        }
        createdCumsSet.add(targetCum);
        const r: CellValue[] = new Array(21).fill("");
        r[0] = duAn;
        r[1] = targetCum;
        r[2] = "";
        r[3] = "Chờ nhập file";
        r[6] = "Chưa hoàn thành";
        r[7] = ghiChu;
        r[16] = user.tenNv;
        r[19] = ngayGiaoHang;
        r[20] = soBanNhanBan > 1 ? soBanNhanBan : "";
        rowsToAppend.push(r);
      }

      if (rowsToAppend.length === 0 && validClusters.length === 0) {
        return NextResponse.json(
          { error: "Dự án / Tên tượng này đã tồn tại" },
          { status: 409 }
        );
      }
      if (rowsToAppend.length > 0) {
        await appendRows("Dự án", rowsToAppend);
      }
    } else {
      // Create files OR fill files into an existing "Chờ nhập file" placeholder
      for (let copy = 1; copy <= soBanNhanBan; copy++) {
        const targetCum =
          soBanNhanBan > 1 ? `${cumChiTiet} (${copy})` : cumChiTiet;
        const placeholders = existingRows.filter(
          (p) =>
            p.duAn === duAn &&
            p.cumChiTiet === targetCum &&
            (!p.tenFile || p.trangThai === "Chờ nhập file")
        );
        const primaryPlaceholder = placeholders[0];
        const effectiveNgayGiao =
          ngayGiaoHang || primaryPlaceholder?.ngayGiaoHang || "";
        const effectiveGhiChu = ghiChu || primaryPlaceholder?.ghiChu || "";

        const newFilesForCum: string[] = [];
        for (const tenFile of rawNames) {
          const key = `${duAn} | ${targetCum} | ${tenFile}`;
          if (existingKeys.has(key)) {
            skipped++;
            continue;
          }
          existingKeys.add(key);
          newFilesForCum.push(tenFile);
        }

        if (newFilesForCum.length === 0) continue;
        createdCumsSet.add(targetCum);

        const buildRow = (tenFile: string, creatorName: string): CellValue[] => {
          const r: CellValue[] = new Array(21).fill("");
          r[0] = duAn;
          r[1] = targetCum;
          r[2] = tenFile;
          r[3] = "Chờ in";
          r[5] = tenFile;
          r[6] = "Chưa hoàn thành";
          r[7] = effectiveGhiChu;
          r[13] = user.tenNv;
          r[16] = creatorName;
          r[19] = effectiveNgayGiao;
          r[20] = soBanNhanBan > 1 ? soBanNhanBan : "";
          return r;
        };

        if (primaryPlaceholder) {
          const firstFile = newFilesForCum[0];
          cellUpdates.push({
            range: `'Dự án'!A${primaryPlaceholder.rowNum}:U${primaryPlaceholder.rowNum}`,
            values: [
              buildRow(firstFile, primaryPlaceholder.nguoiTao || user.tenNv),
            ],
          });
          addedFilesCount += 1;

          for (const extraPh of placeholders.slice(1)) {
            cellUpdates.push({
              range: `'Dự án'!C${extraPh.rowNum}:D${extraPh.rowNum}`,
              values: [["DEL_EMPTY", "Đã xóa"]],
            });
          }

          for (const tenFile of newFilesForCum.slice(1)) {
            rowsToAppend.push(buildRow(tenFile, user.tenNv));
            addedFilesCount += 1;
          }
        } else {
          for (const tenFile of newFilesForCum) {
            rowsToAppend.push(buildRow(tenFile, user.tenNv));
            addedFilesCount += 1;
          }
        }
      }

      if (addedFilesCount === 0) {
        return NextResponse.json(
          { error: "Toàn bộ các file nhập vào đã tồn tại trong Dự án / Cụm này" },
          { status: 409 }
        );
      }

      if (cellUpdates.length > 0) {
        await batchUpdateCells(cellUpdates, ["Dự án"]);
      }
      if (rowsToAppend.length > 0) {
        await appendRows("Dự án", rowsToAppend);
      }
    }

    const createdCums = Array.from(createdCumsSet);
    const plasticRes =
      khoiLuongNhuaKg > 0 && createdCums.length > 0
        ? await deductAndAllocateStatuePlastic({
            duAn,
            statueNames: createdCums,
            kgPerStatue: khoiLuongNhuaKg,
            maVt: maVtNhua,
            nguoiLap: user.tenNv,
          })
        : { totalDeductedKg: 0, maVt: "", kgEach: 0 };

    const statuesToAllocate =
      createdCums.length > 0
        ? createdCums
        : Array.from({ length: soBanNhanBan }, (_, i) =>
            soBanNhanBan > 1 ? `${cumChiTiet} (${i + 1})` : cumChiTiet
          );
    const allocRes =
      validClusters.length > 0
        ? await upsertClusterAllocations({
            duAn,
            statueNames: statuesToAllocate,
            clusters: validClusters,
            nguoiGan: user.tenNv,
            ghiChu: "Gán cụm khi tạo dự án",
          })
        : { updatedCount: 0, clusterStr: "" };

    const noteParts: string[] = [];
    if (ghiChu) noteParts.push(ghiChu);
    if (skipped > 0) noteParts.push(`Bỏ qua ${skipped} mục trùng`);
    if (allocRes.updatedCount > 0) {
      noteParts.push(`Gán cụm: ${allocRes.clusterStr}`);
    }
    if (plasticRes.totalDeductedKg > 0) {
      noteParts.push(
        `Đã trừ kho ${plasticRes.totalDeductedKg} Kg (${plasticRes.maVt})`
      );
    }

    await appendAuditLog({
      nghiepVu: rawNames.length === 0 ? "Tạo Dự án chờ Slicing" : "Thêm File Dự án",
      khuVuc: cumChiTiet,
      doiTuong:
        rawNames.length === 0
          ? `${createdCums.length} tượng (Chờ nhập file)`
          : `${addedFilesCount} file`,
      duAn,
      chiTiet:
        rawNames.length === 0
          ? createdCums.join(", ")
          : rawNames.slice(0, 5).join(", ") + (rawNames.length > 5 ? "..." : ""),
      trangThaiMoi: rawNames.length === 0 ? "Chờ nhập file" : "Chờ in",
      nguoiThucHien: user.tenNv,
      ghiChu: noteParts.join(" | "),
    });

    const mainMsg =
      rawNames.length === 0
        ? rowsToAppend.length > 0
          ? `Đã tạo ${rowsToAppend.length} tượng trống file ("Chờ nhập file") trong Dự án "${duAn}" để Slicing điền file`
          : `Đã cập nhật phân bổ cụm máy cho "${duAn}"`
        : `Đã thêm ${addedFilesCount} file vào Dự án "${duAn}"`;

    return NextResponse.json({
      ok: true,
      added: rawNames.length === 0 ? rowsToAppend.length : addedFilesCount,
      skipped,
      plasticDeductedKg: plasticRes.totalDeductedKg,
      allocatedClusters: allocRes.clusterStr,
      message: `${mainMsg}${
        allocRes.updatedCount > 0 ? ` • Đã gán ${allocRes.clusterStr}` : ""
      }${
        plasticRes.totalDeductedKg > 0
          ? ` • Đã trừ ${plasticRes.totalDeductedKg} Kg (${plasticRes.maVt})`
          : ""
      }${skipped > 0 ? ` (bỏ qua ${skipped} trùng)` : ""}`,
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
