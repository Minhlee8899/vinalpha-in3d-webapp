import { NextRequest, NextResponse } from "next/server";
import { upsertClusterAllocations } from "@/lib/allocations";
import { getCurrentUser } from "@/lib/auth";
import { CLUSTER_TABS, type ClusterTab } from "@/lib/constants";
import { parseAllocationRows, parseProjectRows } from "@/lib/factory";
import { deductAndAllocateStatuePlastic } from "@/lib/plastic";
import {
  appendAuditLog,
  appendRows,
  batchUpdateCells,
  type CellValue,
  ensureTabMinColumns,
  getTabRows,
  getVnNowParts,
} from "@/lib/sheets";
import {
  parseBatchFilesAndWeights,
  parseFlexibleWeightNumber,
} from "@/lib/slice-weights";
import {
  canSlicerModifyStatueFiles,
  loadLiveUserTeamContext,
} from "@/lib/teams";

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const { ctx } = await loadLiveUserTeamContext(user, true);
    if (!ctx.canFillProjectFiles) {
      return NextResponse.json(
        { error: "Chỉ TBP / Quản lý được tạo dự án và Kỹ sư Slicing được thêm file in" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      duAn?: string;
      cumChiTiet?: string;
      filesText?: string;
      sliceWeightsText?: string;
      sliceWeightUnit?: "g" | "kg";
      ngayGiaoHang?: string;
      soBanNhanBan?: number;
      ghiChu?: string;
      khoiLuongNhuaKg?: number | string;
      maVtNhua?: string;
      clusters?: ClusterTab[];
      toDoi?: string;
      slicerMaNv?: string;
      slicerTenNv?: string;
    };

    const duAn = String(body.duAn || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    const filesText = String(body.filesText || "");
    const sliceWeightsText = String(body.sliceWeightsText || "");
    const sliceWeightUnit = body.sliceWeightUnit === "kg" ? "kg" : "g";

    const parsedBatch = parseBatchFilesAndWeights(
      filesText,
      sliceWeightsText,
      sliceWeightUnit
    );
    if (!parsedBatch.ok) {
      return NextResponse.json(
        { error: parsedBatch.error || "Dữ liệu file / khối lượng slice không hợp lệ" },
        { status: 400 }
      );
    }
    const parsedItems = parsedBatch.items;

    if (!duAn || !cumChiTiet) {
      return NextResponse.json(
        { error: "Vui lòng chọn Dự án và Tên tượng" },
        { status: 400 }
      );
    }

    const existingRows = parseProjectRows(await getTabRows("Dự án", true));

    let ngayGiaoHang = "";
    let soBanNhanBan = 1;
    let ghiChu = "";
    let khoiLuongNhuaKg = 0;
    let maVtNhua = "NHUA-1KG";
    let validClusters: ClusterTab[] = [];
    let hasAllocationPatch = false;

    if (ctx.isBoss) {
      ngayGiaoHang = String(body.ngayGiaoHang || "").trim();
      soBanNhanBan = Math.max(1, Math.min(20, Number(body.soBanNhanBan || 1)));
      ghiChu = String(body.ghiChu || "").trim();
      const rawKg = body.khoiLuongNhuaKg;
      khoiLuongNhuaKg = rawKg === undefined || rawKg === "" ? 0 : Number(rawKg);
      if (!Number.isFinite(khoiLuongNhuaKg) || khoiLuongNhuaKg < 0) {
        return NextResponse.json(
          { error: "Khối lượng nhựa của tượng không hợp lệ" },
          { status: 400 }
        );
      }
      maVtNhua = String(body.maVtNhua || "NHUA-1KG").trim() || "NHUA-1KG";
      validClusters = (Array.isArray(body.clusters) ? body.clusters : []).filter(
        (c): c is ClusterTab => CLUSTER_TABS.includes(c as ClusterTab)
      );
      hasAllocationPatch =
        validClusters.length > 0 ||
        Boolean(body.toDoi?.trim()) ||
        Boolean(body.slicerMaNv?.trim());
    } else {
      // Kỹ sư Slicing: STRICTLY add files to an existing assigned statue only
      if (parsedItems.length === 0) {
        return NextResponse.json(
          {
            error:
              "Kỹ sư Slicing chỉ được thêm file in, không được tạo hoặc thao tác dự án trống",
          },
          { status: 403 }
        );
      }
      const statueExists = existingRows.some(
        (p) => p.duAn === duAn && p.cumChiTiet === cumChiTiet
      );
      if (!statueExists) {
        return NextResponse.json(
          {
            error:
              "Chỉ TBP / Quản lý được tạo Dự án / Tượng mới. Kỹ sư Slicing chỉ thêm file vào tượng đã được giao.",
          },
          { status: 403 }
        );
      }

      const allocRows = parseAllocationRows(
        await getTabRows("Phân bổ Cụm máy", true)
      );
      const alloc = allocRows.find(
        (a) => a.duAn === duAn && a.cumChiTiet === cumChiTiet
      );
      const check = canSlicerModifyStatueFiles(ctx, alloc || { cumChiTiet });
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 403 });
      }
      // Inherit deadline and notes from existing statue rows
      const firstRow = existingRows.find(
        (p) => p.duAn === duAn && p.cumChiTiet === cumChiTiet
      );
      ngayGiaoHang = firstRow?.ngayGiaoHang || "";
      ghiChu = firstRow?.ghiChu || "";
    }

    await ensureTabMinColumns("Dự án", 22, [
      { colLetter: "V", colIndex0: 21, title: "KL slice (g)" },
    ]);

    const existingRowByKey = new Map<string, (typeof existingRows)[number]>();
    for (const p of existingRows) {
      if (!p.tenFile) continue;
      existingRowByKey.set(`${p.duAn} | ${p.cumChiTiet} | ${p.tenFile}`, p);
    }

    const rowsToAppend: CellValue[][] = [];
    const cellUpdates: Array<{ range: string; values: CellValue[][] }> = [];
    const createdCumsSet = new Set<string>();
    let addedFilesCount = 0;
    let updatedWeightCount = 0;
    let skipped = 0;

    if (parsedItems.length === 0) {
      // Empty project/statue shell(s) in "Chờ nhập file" status (TBP / Quản lý only)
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
        const r: CellValue[] = new Array(22).fill("");
        r[0] = duAn;
        r[1] = targetCum;
        r[2] = "";
        r[3] = "Chờ nhập file";
        r[6] = "Chưa hoàn thành";
        r[7] = ghiChu;
        r[16] = ctx.tenNv;
        r[19] = ngayGiaoHang;
        r[20] = soBanNhanBan > 1 ? soBanNhanBan : "";
        rowsToAppend.push(r);
      }

      if (rowsToAppend.length === 0 && !hasAllocationPatch) {
        return NextResponse.json(
          { error: "Dự án / Tên tượng này đã tồn tại" },
          { status: 409 }
        );
      }
      if (rowsToAppend.length > 0) {
        await appendRows("Dự án", rowsToAppend);
      }
    } else {
      // Create files, fill into existing placeholder, or update slice weight for matching files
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
        const existingCumRow = existingRows.find(
          (p) => p.duAn === duAn && p.cumChiTiet === targetCum
        );
        const effectiveNgayGiao =
          ngayGiaoHang ||
          primaryPlaceholder?.ngayGiaoHang ||
          existingCumRow?.ngayGiaoHang ||
          "";
        const effectiveGhiChu =
          ghiChu || primaryPlaceholder?.ghiChu || existingCumRow?.ghiChu || "";

        const newFilesForCum: typeof parsedItems = [];
        for (const item of parsedItems) {
          const key = `${duAn} | ${targetCum} | ${item.tenFile}`;
          const existingMatch = existingRowByKey.get(key);
          if (existingMatch) {
            if (
              item.klSliceGram > 0 &&
              (existingMatch.klSliceGram || 0) !== item.klSliceGram
            ) {
              cellUpdates.push({
                range: `'Dự án'!V${existingMatch.rowNum}`,
                values: [[item.klSliceGram]],
              });
              updatedWeightCount += 1;
            } else {
              skipped++;
            }
            continue;
          }
          newFilesForCum.push(item);
        }

        if (newFilesForCum.length > 0) {
          createdCumsSet.add(targetCum);

          const buildRow = (
            item: (typeof parsedItems)[number],
            creatorName: string
          ): CellValue[] => {
            const r: CellValue[] = new Array(22).fill("");
            r[0] = duAn;
            r[1] = targetCum;
            r[2] = item.tenFile;
            r[3] = "Chờ in";
            r[5] = item.tenFile;
            r[6] = "Chưa hoàn thành";
            r[7] = effectiveGhiChu;
            r[13] = ctx.tenNv;
            r[16] = creatorName;
            r[19] = effectiveNgayGiao;
            r[20] = soBanNhanBan > 1 ? soBanNhanBan : "";
            r[21] = item.klSliceGram > 0 ? item.klSliceGram : "";
            return r;
          };

          if (primaryPlaceholder) {
            const firstItem = newFilesForCum[0];
            cellUpdates.push({
              range: `'Dự án'!A${primaryPlaceholder.rowNum}:V${primaryPlaceholder.rowNum}`,
              values: [
                buildRow(firstItem, primaryPlaceholder.nguoiTao || ctx.tenNv),
              ],
            });
            addedFilesCount += 1;

            for (const extraPh of placeholders.slice(1)) {
              cellUpdates.push({
                range: `'Dự án'!C${extraPh.rowNum}:D${extraPh.rowNum}`,
                values: [["DEL_EMPTY", "Đã xóa"]],
              });
            }

            for (const item of newFilesForCum.slice(1)) {
              rowsToAppend.push(buildRow(item, ctx.tenNv));
              addedFilesCount += 1;
            }
          } else {
            for (const item of newFilesForCum) {
              rowsToAppend.push(buildRow(item, ctx.tenNv));
              addedFilesCount += 1;
            }
          }
        }
      }

      if (addedFilesCount === 0 && updatedWeightCount === 0) {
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
      ctx.isBoss && khoiLuongNhuaKg > 0 && createdCums.length > 0
        ? await deductAndAllocateStatuePlastic({
            duAn,
            statueNames: createdCums,
            kgPerStatue: khoiLuongNhuaKg,
            maVt: maVtNhua,
            nguoiLap: ctx.tenNv,
          })
        : { totalDeductedKg: 0, maVt: "", kgEach: 0 };

    const statuesToAllocate =
      createdCums.length > 0
        ? createdCums
        : Array.from({ length: soBanNhanBan }, (_, i) =>
            soBanNhanBan > 1 ? `${cumChiTiet} (${i + 1})` : cumChiTiet
          );

    const allocRes =
      ctx.isBoss && hasAllocationPatch
        ? await upsertClusterAllocations({
            duAn,
            statueNames: statuesToAllocate,
            clusters: validClusters.length > 0 ? validClusters : undefined,
            nguoiGan: ctx.tenNv,
            ghiChu: "Gán tổ & cụm khi tạo dự án",
            toDoi: body.toDoi,
            slicerMaNv: body.slicerMaNv,
            slicerTenNv: body.slicerTenNv,
          })
        : { updatedCount: 0, clusterStr: "" };

    const noteParts: string[] = [];
    if (ghiChu) noteParts.push(ghiChu);
    if (skipped > 0) noteParts.push(`Bỏ qua ${skipped} mục trùng`);
    if (allocRes.updatedCount > 0) {
      noteParts.push(
        `Gán: ${allocRes.clusterStr}${body.toDoi ? ` | Tổ: ${body.toDoi}` : ""}`
      );
    }
    if (plasticRes.totalDeductedKg > 0) {
      noteParts.push(
        `Đã trừ kho ${plasticRes.totalDeductedKg} Kg (${plasticRes.maVt})`
      );
    }
    if (parsedBatch.totalGram > 0) {
      noteParts.push(
        `KL slice: ${parsedBatch.totalGram.toLocaleString("vi-VN")} g (${parsedBatch.totalKg} Kg)`
      );
    }

    await appendAuditLog({
      nghiepVu: parsedItems.length === 0 ? "Tạo Dự án chờ Slicing" : "Thêm File Dự án",
      khuVuc: cumChiTiet,
      doiTuong:
        parsedItems.length === 0
          ? `${createdCums.length} tượng (Chờ nhập file)`
          : addedFilesCount > 0
            ? `${addedFilesCount} file`
            : `Cập nhật KL ${updatedWeightCount} file`,
      duAn,
      chiTiet:
        parsedItems.length === 0
          ? createdCums.join(", ")
          : parsedItems
              .slice(0, 5)
              .map((i) => i.tenFile)
              .join(", ") + (parsedItems.length > 5 ? "..." : ""),
      trangThaiMoi: parsedItems.length === 0 ? "Chờ nhập file" : "Chờ in",
      nguoiThucHien: ctx.tenNv,
      ghiChu: noteParts.join(" | "),
    });

    const mainMsg =
      parsedItems.length === 0
        ? rowsToAppend.length > 0
          ? `Đã tạo ${rowsToAppend.length} tượng trống file ("Chờ nhập file") trong Dự án "${duAn}" để Slicing điền file`
          : `Đã cập nhật phân bổ cụm máy cho "${duAn}"`
        : addedFilesCount > 0
          ? `Đã thêm ${addedFilesCount} file vào Dự án "${duAn}"${
              updatedWeightCount > 0
                ? ` • cập nhật KL slice ${updatedWeightCount} file`
                : ""
            }`
          : `Đã cập nhật khối lượng slice cho ${updatedWeightCount} file trong "${duAn}"`;

    return NextResponse.json({
      ok: true,
      added: parsedItems.length === 0 ? rowsToAppend.length : addedFilesCount,
      updatedWeights: updatedWeightCount,
      totalSliceGram: parsedBatch.totalGram,
      skipped,
      plasticDeductedKg: plasticRes.totalDeductedKg,
      allocatedClusters: allocRes.clusterStr,
      message: `${mainMsg}${
        parsedBatch.totalGram > 0
          ? ` • Tổng KL slice: ${parsedBatch.totalGram.toLocaleString("vi-VN")} g (${parsedBatch.totalKg} Kg)`
          : ""
      }${
        allocRes.updatedCount > 0
          ? ` • Đã gán ${allocRes.clusterStr}${
              body.toDoi ? ` (${body.toDoi})` : ""
            }`
          : ""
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

  try {
    const { ctx } = await loadLiveUserTeamContext(user, true);
    if (!ctx.isBoss) {
      return NextResponse.json(
        { error: "Chỉ TBP / Quản lý mới có quyền chỉnh sửa thông tin dự án / tượng" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      mode?: "row" | "statue";
      rowNum?: number;
      trangThai?: string;
      ngayGiaoHang?: string;
      ghiChu?: string;
      klSliceGram?: number | string;
      duAn?: string;
      cumChiTiet?: string;
      clusters?: ClusterTab[];
      toDoi?: string;
      slicerMaNv?: string;
      slicerTenNv?: string;
      addPlasticKg?: number | string;
      maVtNhua?: string;
    };

    const vn = getVnNowParts();

    if (body.mode === "statue") {
      const duAn = String(body.duAn || "").trim();
      const cumChiTiet = String(body.cumChiTiet || "").trim();
      if (!duAn || !cumChiTiet) {
        return NextResponse.json(
          { error: "Thiếu Dự án hoặc Tên tượng" },
          { status: 400 }
        );
      }

      const existingRows = parseProjectRows(await getTabRows("Dự án", true));
      const matchedRows = existingRows.filter(
        (p) => p.duAn === duAn && p.cumChiTiet === cumChiTiet
      );
      if (matchedRows.length === 0) {
        return NextResponse.json(
          { error: "Không tìm thấy tượng trong Dự án" },
          { status: 404 }
        );
      }

      const updates: Array<{ range: string; values: CellValue[][] }> = [];
      for (const r of matchedRows) {
        if (body.ghiChu !== undefined) {
          updates.push({
            range: `'Dự án'!H${r.rowNum}`,
            values: [[body.ghiChu.trim()]],
          });
        }
        if (body.ngayGiaoHang !== undefined) {
          updates.push({
            range: `'Dự án'!T${r.rowNum}`,
            values: [[body.ngayGiaoHang.trim()]],
          });
        }
      }
      if (updates.length > 0) {
        await batchUpdateCells(updates, ["Dự án"]);
      }

      const validClusters = (
        Array.isArray(body.clusters) ? body.clusters : []
      ).filter((c): c is ClusterTab => CLUSTER_TABS.includes(c as ClusterTab));

      await upsertClusterAllocations({
        duAn,
        statueNames: [cumChiTiet],
        clusters: validClusters.length > 0 ? validClusters : undefined,
        nguoiGan: ctx.tenNv,
        ghiChu: "Sửa thông tin tượng",
        toDoi: body.toDoi,
        slicerMaNv: body.slicerMaNv,
        slicerTenNv: body.slicerTenNv,
      });

      const addKg = Number(body.addPlasticKg || 0);
      if (Number.isFinite(addKg) && addKg > 0) {
        await deductAndAllocateStatuePlastic({
          duAn,
          statueNames: [cumChiTiet],
          kgPerStatue: addKg,
          maVt: body.maVtNhua,
          nguoiLap: ctx.tenNv,
        });
      }

      await appendAuditLog({
        nghiepVu: "Cập nhật Tượng Dự án",
        khuVuc: cumChiTiet,
        doiTuong: `${matchedRows.length} dòng`,
        duAn,
        trangThaiMoi: body.toDoi ? `Tổ: ${body.toDoi}` : "Đã cập nhật",
        nguoiThucHien: ctx.tenNv,
        ghiChu: `Cập nhật lúc ${vn.dateTimeStr}${
          addKg > 0 ? ` | Cấp thêm ${addKg} Kg nhựa` : ""
        }`,
      });

      return NextResponse.json({
        ok: true,
        message: `Đã cập nhật tượng "${cumChiTiet}" (${duAn})`,
      });
    }

    // Single-row edit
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
    if (body.klSliceGram !== undefined) {
      const rawSlice = String(body.klSliceGram).trim();
      const parsedSlice = rawSlice === "" ? 0 : parseFlexibleWeightNumber(rawSlice);
      if (parsedSlice === null) {
        return NextResponse.json(
          { error: "Khối lượng slice không hợp lệ" },
          { status: 400 }
        );
      }
      await ensureTabMinColumns("Dự án", 22, [
        { colLetter: "V", colIndex0: 21, title: "KL slice (g)" },
      ]);
      updates.push({
        range: `'Dự án'!V${rowNum}`,
        values: [[parsedSlice > 0 ? Math.round(parsedSlice * 10) / 10 : ""]],
      });
    }
    if (updates.length === 0) {
      return NextResponse.json({ ok: true });
    }

    await batchUpdateCells(updates, ["Dự án"]);
    await appendAuditLog({
      nghiepVu: "Cập nhật File Dự án",
      khuVuc: target.cumChiTiet,
      doiTuong: target.tenFile || "(Chờ nhập file)",
      duAn: target.duAn,
      trangThaiMoi: body.trangThai?.trim() || target.trangThai,
      nguoiThucHien: ctx.tenNv,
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

  try {
    const { ctx } = await loadLiveUserTeamContext(user, true);
    if (!ctx.isBoss) {
      return NextResponse.json(
        { error: "Chỉ TBP / Quản lý mới được xóa dòng Dự án" },
        { status: 403 }
      );
    }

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
          values: [[`DEL_${target.tenFile || "EMPTY"}`, "Đã xóa"]],
        },
      ],
      ["Dự án"]
    );

    const vn = getVnNowParts();
    await appendAuditLog({
      nghiepVu: "Xóa File Dự án",
      khuVuc: target.cumChiTiet,
      doiTuong: target.tenFile || "(Chờ nhập file)",
      duAn: target.duAn,
      trangThaiMoi: "Đã xóa",
      nguoiThucHien: ctx.tenNv,
      ghiChu: `Xóa lúc ${vn.dateTimeStr}`,
    });

    return NextResponse.json({
      ok: true,
      message: `Đã xóa ${target.tenFile || target.cumChiTiet}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa file dự án" },
      { status: 500 }
    );
  }
}
