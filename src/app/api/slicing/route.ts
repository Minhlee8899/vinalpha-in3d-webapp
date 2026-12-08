import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isSlicerRole } from "@/lib/auth";
import { loadFactorySnapshot, parseAllocationRows } from "@/lib/factory";
import { appendAuditLog, batchUpdateCells, getVnNowParts } from "@/lib/sheets";
import {
  canSlicerModifyStatueFiles,
  loadLiveUserTeamContext,
} from "@/lib/teams";
import { notifySlicingResult } from "@/lib/telegram";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const snapshot = await loadFactorySnapshot(false);
    const items = snapshot.projectRows
      .filter((p) => p.trangThai === "Chờ cắt")
      .map((p) => ({
        rowNum: p.rowNum,
        duAn: p.duAn,
        cumChiTiet: p.cumChiTiet,
        tenFile: p.tenFile,
        chieuCaoCat: p.chieuCaoCat,
        fileBiLoiGoc: p.fileBiLoiGoc,
        nvCat: p.nvCat,
        loiLuc: p.loiLuc,
        ghiChu: p.ghiChu,
      }));
    return NextResponse.json({ items, canSlice: isSlicerRole(user.vaiTro) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải File cần cắt" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  if (!isSlicerRole(user.vaiTro)) {
    return NextResponse.json(
      { error: "Chỉ Kỹ sư slicing / TBP / Trưởng ca được xác nhận cắt file" },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      rowNum?: number;
      action?: "done" | "reprint";
      anhFileCat?: string;
      ghiChu?: string;
    };
    const rowNum = Number(body.rowNum || 0);
    const action = body.action || "done";
    const anhFileCat = String(body.anhFileCat || "").trim();
    if (!rowNum) {
      return NextResponse.json({ error: "Thiếu rowNum" }, { status: 400 });
    }

    const [snapshot, { ctx }] = await Promise.all([
      loadFactorySnapshot(true),
      loadLiveUserTeamContext(user, true),
    ]);
    const row = snapshot.projectRows.find((p) => p.rowNum === rowNum);
    if (!row) {
      return NextResponse.json({ error: "Không tìm thấy dòng file cắt" }, { status: 404 });
    }
    const allocRows = parseAllocationRows(snapshot.data["Phân bổ Cụm máy"] || []);
    const alloc = allocRows.find(
      (a) => a.duAn === row.duAn && a.cumChiTiet === row.cumChiTiet
    );
    const sliceCheck = canSlicerModifyStatueFiles(
      ctx,
      alloc || { cumChiTiet: row.cumChiTiet }
    );
    if (!sliceCheck.ok) {
      return NextResponse.json({ error: sliceCheck.error }, { status: 403 });
    }

    const vn = getVnNowParts();
    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [];
    if (action === "done") {
      updates.push({
        range: `'Dự án'!D${rowNum}`,
        values: [["Đã cắt"]],
      });
      updates.push({
        range: `'Dự án'!N${rowNum}`,
        values: [[user.tenNv]],
      });
      updates.push({
        range: `'Dự án'!P${rowNum}`,
        values: [[vn.dateTimeStr]],
      });
      if (anhFileCat) {
        updates.push({
          range: `'Dự án'!O${rowNum}`,
          values: [[anhFileCat]],
        });
      }
      await batchUpdateCells(updates, ["Dự án"]);
      await appendAuditLog({
        nghiepVu: "Kỹ sư đã cắt file",
        khuVuc: row.cumChiTiet,
        doiTuong: row.tenFile,
        duAn: row.duAn,
        chiTiet: `Cao cắt ${row.chieuCaoCat || "—"}mm`,
        trangThaiMoi: "Đã cắt",
        nguoiThucHien: user.tenNv,
        ghiChu: body.ghiChu || "",
      });
      await notifySlicingResult({
        action: "done",
        duAn: row.duAn,
        cumChiTiet: row.cumChiTiet,
        tenFile: row.tenFile,
        chieuCaoCat: row.chieuCaoCat,
        ksSlicing: user.tenNv,
        ghiChu: body.ghiChu || "",
        anhUrl: anhFileCat || row.anhFileCat,
      });
    } else {
      updates.push({
        range: `'Dự án'!D${rowNum}`,
        values: [["Chờ in lại (Bỏ)"]],
      });
      updates.push({
        range: `'Dự án'!H${rowNum}`,
        values: [[`Hủy cắt — In lại (${user.tenNv}): ${body.ghiChu || "In lại từ đầu"}`]],
      });
      await batchUpdateCells(updates, ["Dự án"]);
      await appendAuditLog({
        nghiepVu: "Hủy cắt — Cho in lại",
        khuVuc: row.cumChiTiet,
        doiTuong: row.tenFile,
        duAn: row.duAn,
        chiTiet: row.tenFile,
        trangThaiMoi: "Chờ in lại (Bỏ)",
        nguoiThucHien: user.tenNv,
        ghiChu: body.ghiChu || "In lại từ đầu",
      });
      await notifySlicingResult({
        action: "reprint",
        duAn: row.duAn,
        cumChiTiet: row.cumChiTiet,
        tenFile: row.tenFile,
        ksSlicing: user.tenNv,
        ghiChu: body.ghiChu || "In lại từ đầu",
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý file cắt" },
      { status: 500 }
    );
  }
}
