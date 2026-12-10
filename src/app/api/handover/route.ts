import { NextRequest, NextResponse } from "next/server";
import {
  getCurrentUser,
  isPostProcessLeadRole,
  isTopBossRole,
} from "@/lib/auth";
import {
  ClusterTab,
  CLUSTER_TABS,
  loadFactorySnapshot,
  parseAllocationRows,
} from "@/lib/factory";
import { appendAuditLog, appendRow, batchUpdateCells, getVnNowParts } from "@/lib/sheets";
import {
  canHauKyAccessStatue,
  canSlicerModifyStatueFiles,
  loadLiveUserTeamContext,
} from "@/lib/teams";
import {
  notifyFileNeedCut,
  notifyHandoverReturnApproved,
  notifyHandoverReturnRequested,
} from "@/lib/telegram";

const PENDING_HANDOVER_STATUSES = new Set([
  "Chờ bàn giao",
  "Chờ Hậu kỳ nhận",
  "Chờ Slicing duyệt trả về",
]);

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const [snapshot, { ctx }] = await Promise.all([
      loadFactorySnapshot(false),
      loadLiveUserTeamContext(user),
    ]);
    if (ctx.isLocked || ctx.isPostProcessHead || ctx.isPostProcessMember) {
      return NextResponse.json({ error: "Bạn không có quyền xem danh sách bàn giao" }, { status: 403 });
    }
    const allocations = ctx.isPostProcessLead
      ? parseAllocationRows(snapshot.data["Phân bổ Cụm máy"] || [])
      : [];
    const items = snapshot.runs
      .filter((r) => PENDING_HANDOVER_STATUSES.has(r.trangThai))
      .filter((r) => !ctx.isPostProcessLead || canHauKyAccessStatue(
        ctx, allocations.find((a) => a.duAn === r.duAn && a.cumChiTiet === r.cumChiTiet)
      ).ok)
      .map((r) => ({
        tab: r.tab,
        rowNum: r.rowNum,
        id: r.id,
        tenMay: ctx.isPostProcessLead ? "" : r.tenMay,
        duAn: r.duAn,
        cumChiTiet: r.cumChiTiet,
        tenFile: r.tenFile,
        klTongGram: r.klTongGram,
        nvCapNhat: r.nvCapNhat || r.tenNv,
        capNhatLuc: r.capNhatLuc || `${r.ngay} ${r.gio}`,
        trangThai: r.trangThai,
        phuongAn: r.phuongAn,
        chieuCaoCat: r.chieuCaoCat,
        tinhTrangLoi: r.tinhTrangLoi,
        nguoiTraVe: r.nhomLoi === "Hậu kỳ trả về" ? r.nvCapNhat : "",
      }))
      .sort((a, b) => a.duAn.localeCompare(b.duAn, "vi"));

    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách bàn giao" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      tab?: ClusterTab;
      runId?: string;
      duAn?: string;
      cumChiTiet?: string;
      tenFile?: string;
      decision?:
        | "send_to_hauky"
        | "hauky_confirm"
        | "hauky_return"
        | "hauky_return_after_accept"
        | "slicer_approve_return"
        | "slicer_reject_return"
        | "accept"
        | "reject";
      phuongAnReject?: "Bỏ" | "Cắt";
      chieuCaoCat?: number;
      lyDo?: string;
    };
    const rawDecision = body.decision;

    if (!rawDecision) {
      return NextResponse.json({ error: "Thiếu thông tin duyệt bàn giao" }, { status: 400 });
    }

    const decision =
      rawDecision === "accept"
        ? "send_to_hauky"
        : rawDecision === "reject"
        ? "hauky_return"
        : rawDecision;

    const [snapshot, { ctx }] = await Promise.all([
      loadFactorySnapshot(true),
      loadLiveUserTeamContext(user, true),
    ]);
    if (ctx.isLocked) {
      return NextResponse.json({ error: "Tài khoản của bạn đã bị khóa" }, { status: 403 });
    }

    let tab = body.tab as ClusterTab;
    let runId = String(body.runId || "").trim();
    let run =
      CLUSTER_TABS.includes(tab) && runId
        ? snapshot.runs.find((r) => r.tab === tab && r.id === runId)
        : undefined;

    if (!run && decision === "hauky_return_after_accept") {
      const targetDuAn = String(body.duAn || "").trim();
      const targetCum = String(body.cumChiTiet || "").trim();
      const targetFile = String(body.tenFile || "").trim();
      for (let i = snapshot.runs.length - 1; i >= 0; i--) {
        const candidate = snapshot.runs[i];
        if (
          candidate.duAn === targetDuAn &&
          candidate.cumChiTiet === targetCum &&
          candidate.tenFile === targetFile &&
          (candidate.trangThai === "Hoàn thành" || candidate.trangThai === "Đạt")
        ) {
          run = candidate;
          tab = candidate.tab;
          runId = candidate.id;
          break;
        }
      }
    }

    if (!run || !CLUSTER_TABS.includes(tab) || !runId) {
      return NextResponse.json({ error: "Không tìm thấy phiếu bàn giao" }, { status: 404 });
    }

    const vn = getVnNowParts();
    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [];
    const projMatch = snapshot.projectRows.find(
      (p) =>
        p.duAn === run.duAn &&
        p.cumChiTiet === run.cumChiTiet &&
        p.tenFile === run.tenFile
    );
    const allocRows = parseAllocationRows(snapshot.data["Phân bổ Cụm máy"] || []);
    const alloc = allocRows.find(
      (a) => a.duAn === run.duAn && a.cumChiTiet === run.cumChiTiet
    );
    const canHauKyAct = isTopBossRole(ctx.vaiTro) || isPostProcessLeadRole(ctx.vaiTro);

    if (decision === "send_to_hauky") {
      if (isPostProcessLeadRole(ctx.vaiTro) || ctx.isPostProcessHead || ctx.isPostProcessMember) {
        return NextResponse.json(
          {
            error:
              "Bước này do bộ phận In 3D bàn giao sang Hậu kỳ; Trưởng nhóm Hậu kỳ sẽ xác nhận ở tab Chờ Hậu kỳ nhận",
          },
          { status: 403 }
        );
      }
      if (run.trangThai !== "Chờ bàn giao") {
        return NextResponse.json(
          { error: `Mẫu đang ở trạng thái "${run.trangThai}", không thể bàn giao sang Hậu kỳ` },
          { status: 409 }
        );
      }
      updates.push({
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Chờ Hậu kỳ nhận"]],
      });
      updates.push({
        range: `'${tab}'!V${run.rowNum}:X${run.rowNum}`,
        values: [[ctx.tenNv, vn.dateTimeStr, ctx.maNv]],
      });
      if (projMatch) {
        updates.push({
          range: `'Dự án'!D${projMatch.rowNum}`,
          values: [["Chờ Hậu kỳ nhận"]],
        });
      }
      await batchUpdateCells(updates, [tab, "Dự án"]);
      await appendAuditLog({
        nghiepVu: "Bàn giao sang Hậu kỳ",
        khuVuc: tab,
        doiTuong: run.tenMay,
        duAn: run.duAn,
        chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
        khoiLuong: Number((run.klTongGram / 1000).toFixed(3)),
        trangThaiMoi: "Chờ Hậu kỳ nhận",
        nguoiThucHien: ctx.tenNv,
        ghiChu: `In 3D bàn giao sang Hậu kỳ (${run.id})`,
      });
      return NextResponse.json({
        ok: true,
        message: `Đã chuyển "${run.tenFile}" sang Chờ Hậu kỳ nhận`,
      });
    }

    if (decision === "hauky_confirm") {
      if (!canHauKyAct) {
        return NextResponse.json(
          {
            error:
              "Chỉ Trưởng nhóm Hậu kỳ hoặc TBP / Quản lý mới được xác nhận đã nhận bàn giao",
          },
          { status: 403 }
        );
      }
      const hkPerm = canHauKyAccessStatue(
        ctx,
        alloc || { cumChiTiet: run.cumChiTiet }
      );
      if (!hkPerm.ok) {
        return NextResponse.json(
          { error: hkPerm.error || "Bạn không phụ trách tượng này" },
          { status: 403 }
        );
      }
      if (run.trangThai !== "Chờ Hậu kỳ nhận") {
        return NextResponse.json(
          {
            error:
              run.trangThai === "Chờ bàn giao"
                ? "Mẫu chưa được In 3D bàn giao sang Hậu kỳ (đang Chờ bàn giao)"
                : `Mẫu đang ở trạng thái "${run.trangThai}"`,
          },
          { status: 409 }
        );
      }
      updates.push({
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Hoàn thành"]],
      });
      updates.push({
        range: `'${tab}'!V${run.rowNum}:X${run.rowNum}`,
        values: [[ctx.tenNv, vn.dateTimeStr, ctx.maNv]],
      });
      if (projMatch) {
        updates.push({
          range: `'Dự án'!D${projMatch.rowNum}`,
          values: [["Hoàn thành"]],
        });
        updates.push({
          range: `'Dự án'!G${projMatch.rowNum}`,
          values: [["Hoàn thành"]],
        });
        updates.push({
          range: `'Dự án'!L${projMatch.rowNum}`,
          values: [[projMatch.hoanThanhLuc || vn.dateTimeStr]],
        });
      }
      await batchUpdateCells(updates, [tab, "Dự án"]);
      await appendAuditLog({
        nghiepVu: "Hậu kỳ xác nhận đã nhận",
        khuVuc: tab,
        doiTuong: run.tenMay,
        duAn: run.duAn,
        chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
        khoiLuong: Number((run.klTongGram / 1000).toFixed(3)),
        trangThaiMoi: "Hoàn thành",
        nguoiThucHien: ctx.tenNv,
        ghiChu: `Trưởng nhóm Hậu kỳ xác nhận nhận đủ (${run.id})`,
      });
      return NextResponse.json({
        ok: true,
        message: `Hậu kỳ đã xác nhận nhận Hoàn thành: ${run.tenFile}`,
      });
    }

    if (
      decision === "hauky_return" ||
      decision === "hauky_return_after_accept"
    ) {
      if (!canHauKyAct) {
        return NextResponse.json(
          {
            error:
              "Chỉ Trưởng nhóm Hậu kỳ hoặc TBP / Quản lý mới được yêu cầu trả về",
          },
          { status: 403 }
        );
      }
      const hkPerm = canHauKyAccessStatue(
        ctx,
        alloc || { cumChiTiet: run.cumChiTiet }
      );
      if (!hkPerm.ok) {
        return NextResponse.json(
          { error: hkPerm.error || "Bạn không phụ trách tượng này" },
          { status: 403 }
        );
      }
      const allowedFromCurrent =
        decision === "hauky_return_after_accept"
          ? run.trangThai === "Hoàn thành" || run.trangThai === "Đạt"
          : run.trangThai === "Chờ Hậu kỳ nhận" || run.trangThai === "Chờ bàn giao";
      if (!allowedFromCurrent) {
        return NextResponse.json(
          { error: `Mẫu đang ở trạng thái "${run.trangThai}"` },
          { status: 409 }
        );
      }
      const pa = body.phuongAnReject === "Cắt" ? "Cắt" : "Bỏ";
      const cao = Number(body.chieuCaoCat || 0);
      const lyDoRaw = String(body.lyDo || "").trim();
      if (!lyDoRaw) {
        return NextResponse.json(
          { error: "Vui lòng nhập lý do trả về" },
          { status: 400 }
        );
      }
      const lyDo =
        decision === "hauky_return_after_accept"
          ? `(Sau nhận) ${lyDoRaw}`
          : lyDoRaw;
      if (pa === "Cắt" && cao <= 0) {
        return NextResponse.json(
          { error: "Chọn Cắt khi trả về cần nhập Chiều cao cắt (mm) > 0" },
          { status: 400 }
        );
      }
      updates.push({
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Chờ Slicing duyệt trả về"]],
      });
      updates.push({
        range: `'${tab}'!P${run.rowNum}:T${run.rowNum}`,
        values: [
          [
            "Hậu kỳ trả về",
            pa,
            pa === "Cắt" ? cao : "",
            ctx.tenNv,
            lyDo,
          ],
        ],
      });
      updates.push({
        range: `'${tab}'!V${run.rowNum}:X${run.rowNum}`,
        values: [[ctx.tenNv, vn.dateTimeStr, ctx.maNv]],
      });
      if (projMatch) {
        updates.push({
          range: `'Dự án'!D${projMatch.rowNum}`,
          values: [["Chờ Slicing duyệt trả về"]],
        });
        updates.push({
          range: `'Dự án'!G${projMatch.rowNum}`,
          values: [["Chưa hoàn thành"]],
        });
      }
      await batchUpdateCells(updates, [tab, "Dự án"]);
      await appendAuditLog({
        nghiepVu:
          decision === "hauky_return_after_accept"
            ? "Hậu kỳ báo lỗi trả về (Sau nhận)"
            : "Hậu kỳ yêu cầu trả về",
        khuVuc: tab,
        doiTuong: run.tenMay,
        duAn: run.duAn,
        chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
        khoiLuong: Number((run.klTongGram / 1000).toFixed(3)),
        trangThaiMoi: "Chờ Slicing duyệt trả về",
        nguoiThucHien: ctx.tenNv,
        ghiChu: `${pa}${pa === "Cắt" ? ` (${cao}mm)` : ""}: ${lyDo}`,
      });
      await notifyHandoverReturnRequested({
        duAn: run.duAn,
        cumChiTiet: run.cumChiTiet,
        tenFile: run.tenFile,
        tenMay: run.tenMay,
        phuongAn: pa,
        chieuCaoCat: pa === "Cắt" ? cao : undefined,
        lyDo,
        nguoiHauKy: ctx.tenNv,
        slicerTenNv: alloc?.slicerTenNv,
        anhUrl: run.anhMau,
      });
      return NextResponse.json({
        ok: true,
        message: `Đã gửi yêu cầu trả về "${run.tenFile}" — chờ KS Slicing phụ trách tượng xác nhận`,
      });
    }

    if (
      decision === "slicer_approve_return" ||
      decision === "slicer_reject_return"
    ) {
      if (run.trangThai !== "Chờ Slicing duyệt trả về") {
        return NextResponse.json(
          { error: `Mẫu đang ở trạng thái "${run.trangThai}"` },
          { status: 409 }
        );
      }
      const perm = canSlicerModifyStatueFiles(
        ctx,
        alloc || { cumChiTiet: run.cumChiTiet }
      );
      if (!perm.ok) {
        return NextResponse.json(
          {
            error:
              perm.error ||
              "Chỉ Kỹ sư Slicing phụ trách tượng hoặc TBP / Quản lý mới được duyệt trả về",
          },
          { status: 403 }
        );
      }

      if (decision === "slicer_reject_return") {
        updates.push({
          range: `'${tab}'!I${run.rowNum}`,
          values: [["Chờ Hậu kỳ nhận"]],
        });
        updates.push({
          range: `'${tab}'!V${run.rowNum}:X${run.rowNum}`,
          values: [[ctx.tenNv, vn.dateTimeStr, ctx.maNv]],
        });
        if (projMatch) {
          updates.push({
            range: `'Dự án'!D${projMatch.rowNum}`,
            values: [["Chờ Hậu kỳ nhận"]],
          });
        }
        await batchUpdateCells(updates, [tab, "Dự án"]);
        await appendAuditLog({
          nghiepVu: "Slicing từ chối trả về",
          khuVuc: tab,
          doiTuong: run.tenMay,
          duAn: run.duAn,
          chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
          trangThaiMoi: "Chờ Hậu kỳ nhận",
          nguoiThucHien: ctx.tenNv,
          ghiChu: body.lyDo?.trim() || "Trả lại Chờ Hậu kỳ nhận",
        });
        return NextResponse.json({
          ok: true,
          message: `Đã từ chối yêu cầu trả về — "${run.tenFile}" quay lại Chờ Hậu kỳ nhận`,
        });
      }

      // slicer_approve_return
      const pa: "Bỏ" | "Cắt" = run.phuongAn === "Cắt" ? "Cắt" : "Bỏ";
      const cao = Number(run.chieuCaoCat || 0);
      const lyDo = run.tinhTrangLoi || body.lyDo?.trim() || "Hậu kỳ trả về";

      updates.push({
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Lỗi"]],
      });
      updates.push({
        range: `'${tab}'!V${run.rowNum}:X${run.rowNum}`,
        values: [[ctx.tenNv, vn.dateTimeStr, ctx.maNv]],
      });

      if (projMatch) {
        if (pa === "Bỏ" || cao <= 0) {
          updates.push({
            range: `'Dự án'!D${projMatch.rowNum}`,
            values: [["Chờ in"]],
          });
          updates.push({
            range: `'Dự án'!G${projMatch.rowNum}`,
            values: [["Chưa hoàn thành"]],
          });
          updates.push({
            range: `'Dự án'!H${projMatch.rowNum}`,
            values: [
              [`Hậu kỳ trả về • KS Slicing (${ctx.tenNv}) duyệt in lại: ${lyDo}`],
            ],
          });
          updates.push({
            range: `'Dự án'!K${projMatch.rowNum}`,
            values: [[vn.dateTimeStr]],
          });
        } else {
          const partAName = `${run.tenFile} A`;
          const partBName = `${run.tenFile} B`;
          const mauGoc = projMatch.mauGoc || run.tenFile;
          const dupA = snapshot.projectRows.some(
            (p) =>
              p.duAn === run.duAn &&
              p.cumChiTiet === run.cumChiTiet &&
              p.tenFile === partAName
          );
          const dupB = snapshot.projectRows.some(
            (p) =>
              p.duAn === run.duAn &&
              p.cumChiTiet === run.cumChiTiet &&
              p.tenFile === partBName
          );
          if (!dupA) {
            updates.push({
              range: `'Dự án'!C${projMatch.rowNum}:I${projMatch.rowNum}`,
              values: [
                [
                  partAName,
                  "Cắt chờ in",
                  cao,
                  mauGoc,
                  "Chưa hoàn thành",
                  `Mảnh A (đã in tới cao ${cao}) — chờ ghép với ${partBName}: ${lyDo}`,
                  run.tenMay,
                ],
              ],
            });
            updates.push({
              range: `'Dự án'!K${projMatch.rowNum}`,
              values: [[vn.dateTimeStr]],
            });
          }
          if (!dupB) {
            const partBRow: (string | number | boolean)[] = new Array(21).fill("");
            partBRow[0] = run.duAn;
            partBRow[1] = run.cumChiTiet;
            partBRow[2] = partBName;
            partBRow[3] = "Chờ cắt";
            partBRow[4] = cao;
            partBRow[5] = mauGoc;
            partBRow[6] = "Chưa hoàn thành";
            partBRow[7] = `Hậu kỳ trả về cắt ghép (${cao}mm): ${lyDo}`;
            partBRow[10] = vn.dateTimeStr;
            partBRow[12] = run.tenFile;
            partBRow[13] = projMatch.nvCat || ctx.tenNv;
            partBRow[16] = projMatch.nguoiTao || "Lê Hoàng Minh";
            partBRow[19] = projMatch.ngayGiaoHang || "";
            partBRow[20] = 1;
            await appendRow("Dự án", partBRow);
          }
        }
      }

      await batchUpdateCells(updates, [tab, "Dự án"]);
      await appendAuditLog({
        nghiepVu: "Slicing duyệt trả về",
        khuVuc: tab,
        doiTuong: run.tenMay,
        duAn: run.duAn,
        chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
        khoiLuong: Number((run.klTongGram / 1000).toFixed(3)),
        trangThaiMoi: pa === "Cắt" && cao > 0 ? "Chờ cắt" : "Chờ in",
        nguoiThucHien: ctx.tenNv,
        ghiChu: `${pa}: ${lyDo}`,
      });
      if (pa === "Cắt" && cao > 0) {
        await notifyFileNeedCut({
          duAn: run.duAn,
          cumChiTiet: run.cumChiTiet,
          partA: `${run.tenFile} A`,
          partB: `${run.tenFile} B`,
          chieuCaoCat: cao,
          tenMay: run.tenMay,
          nguoiBao: run.nhomLoi === "Hậu kỳ trả về" ? run.nvCapNhat || ctx.tenNv : ctx.tenNv,
          nvCat: ctx.tenNv,
          source: "Hậu kỳ trả về (Slicing đã duyệt)",
          anhUrl: run.anhMau,
        });
      } else {
        await notifyHandoverReturnApproved({
          duAn: run.duAn,
          cumChiTiet: run.cumChiTiet,
          tenFile: run.tenFile,
          phuongAn: pa,
          ksSlicing: ctx.tenNv,
          lyDo,
        });
      }
      return NextResponse.json({
        ok: true,
        message:
          pa === "Cắt" && cao > 0
            ? `KS Slicing đã duyệt trả về → chuyển sang File cần cắt`
            : `KS Slicing đã duyệt trả về → "${run.tenFile}" quay lại Chờ in`,
      });
    }

    return NextResponse.json({ error: "Thao tác không hợp lệ" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi duyệt bàn giao" },
      { status: 500 }
    );
  }
}
