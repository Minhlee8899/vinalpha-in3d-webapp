import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ERROR_GROUPS, validateErrorDescription } from "@/lib/constants";
import { classifyFaultOnServer, recordLearnedFault } from "@/lib/error-learning";
import {
  ClusterTab,
  CLUSTER_TABS,
  loadPrintErrorSnapshot,
  parseAllocationRows,
} from "@/lib/factory";
import { appendAuditLog, commitSheetRows, getVnNowParts, SheetsBusyError } from "@/lib/sheets";
import {
  canUserAccessCluster,
  canUserOperateStatue,
  loadLiveUserTeamContext,
} from "@/lib/teams";
import {
  notifyFileErrorDrop,
  notifyFileNeedCut,
  notifyMachineError,
} from "@/lib/telegram";

// Prevent concurrent double-submission within this server instance. Replays after
// the save are blocked by the persisted print status, even on another instance.
const inFlightErrorReports = new Set<string>();

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  let lockedRun: string | undefined;
  try {
    const body = (await req.json()) as {
      tab?: ClusterTab;
      runId?: string;
      nhomLoi?: string;
      tinhTrangLoi?: string;
      chiTietKhac?: string;
      phuongAn?: "Bỏ" | "Cắt" | "";
      chieuCaoCat?: number;
      klLoiGram?: number;
      anhMau?: string;
      anhBienBan?: string;
      needsHardwareRepair?: boolean;
      manualClassificationOverride?: boolean;
    };
    const tab = body.tab as ClusterTab;
    const runId = String(body.runId || "").trim();
    const nhomLoi = String(body.nhomLoi || "").trim();
    const tinhTrangLoi = String(body.tinhTrangLoi || "").trim();
    const chiTietKhac = String(body.chiTietKhac || "").trim();
    const rawPhuongAn = String(body.phuongAn || "").trim();
    const chieuCaoCat = Number(body.chieuCaoCat || 0);
    const klLoiGram = Number(body.klLoiGram || 0);
    const anhMau = String(body.anhMau || "").trim();
    const anhBienBan = String(body.anhBienBan || "").trim();

    if (!CLUSTER_TABS.includes(tab) || !runId) {
      return NextResponse.json({ error: "Thiếu thông tin phiếu lỗi" }, { status: 400 });
    }
    if (klLoiGram <= 0) {
      return NextResponse.json(
        { error: "Khối lượng phải lớn hơn 0 (Gram)" },
        { status: 400 }
      );
    }
    if (!anhMau) {
      return NextResponse.json(
        { error: "Vui lòng chụp / tải lên Ảnh mẫu" },
        { status: 400 }
      );
    }
    if (!(ERROR_GROUPS as readonly string[]).includes(nhomLoi)) {
      return NextResponse.json({ error: "Vui lòng chọn Nhóm lỗi" }, { status: 400 });
    }
    const descErr = validateErrorDescription(tinhTrangLoi);
    if (descErr) {
      return NextResponse.json({ error: descErr }, { status: 400 });
    }
    if (nhomLoi === "Khác" && !chiTietKhac) {
      return NextResponse.json(
        { error: "Vui lòng nhập Chi tiết lỗi khác" },
        { status: 400 }
      );
    }
    if (rawPhuongAn !== "Cắt" && rawPhuongAn !== "Bỏ") {
      return NextResponse.json(
        { error: "Vui lòng chọn Phương án xử lý (Cắt hoặc Bỏ)" },
        { status: 400 }
      );
    }
    const phuongAn: "Cắt" | "Bỏ" = rawPhuongAn;
    if (phuongAn === "Cắt" && chieuCaoCat <= 0) {
      return NextResponse.json(
        { error: "Chiều cao cắt phải lớn hơn 0" },
        { status: 400 }
      );
    }
    if (phuongAn === "Bỏ" && !anhBienBan) {
      return NextResponse.json(
        { error: "Phương án Bỏ bắt buộc chụp / tải lên Ảnh biên bản" },
        { status: 400 }
      );
    }

    const key = JSON.stringify([tab, runId]);
    if (inFlightErrorReports.has(key)) {
      return NextResponse.json(
        { error: "Phiếu in đang được báo lỗi. Hãy chờ tải lại trạng thái.", code: "ERROR_REPORT_IN_PROGRESS" },
        { status: 409 }
      );
    }
    inFlightErrorReports.add(key);
    lockedRun = key;

    const snapshot = await loadPrintErrorSnapshot(tab);
    const { ctx } = await loadLiveUserTeamContext(user, true, snapshot.data);
    const clusterCheck = canUserAccessCluster(ctx, tab);
    if (!clusterCheck.ok) {
      return NextResponse.json({ error: clusterCheck.error }, { status: 403 });
    }
    const run = snapshot.runs.find((r) => r.tab === tab && r.id === runId);
    if (!run) {
      return NextResponse.json({ error: "Không tìm thấy phiếu in" }, { status: 404 });
    }
    const allocRows = parseAllocationRows(snapshot.data["Phân bổ Cụm máy"] || []);
    const alloc = allocRows.find(
      (a) => a.duAn === run.duAn && a.cumChiTiet === run.cumChiTiet
    );
    const statueCheck = canUserOperateStatue(
      ctx,
      alloc || { cumChiTiet: run.cumChiTiet }
    );
    if (!statueCheck.ok) {
      return NextResponse.json({ error: statueCheck.error }, { status: 403 });
    }

    if (run.trangThai === "Lỗi") {
      return NextResponse.json(
        { error: "Phiếu này đã được báo lỗi. Không ghi lại hoặc gửi lại Telegram.", code: "ERROR_ALREADY_REPORTED" },
        { status: 409 }
      );
    }
    if (run.trangThai !== "Đang in") {
      return NextResponse.json(
        { error: "Phiếu này không còn ở trạng thái Đang in. Hãy tải lại danh sách máy.", code: "PRINT_RUN_NOT_ACTIVE" },
        { status: 409 }
      );
    }

    const vn = getVnNowParts();
    const storedChiTietKhac = nhomLoi === "Khác" ? chiTietKhac : "";
    const storedBienBan = phuongAn === "Bỏ" ? anhBienBan : "";

    const appends: Array<{ tab: string; row: (string | number | boolean)[] }> = [];
    const updates: Array<{ range: string; values: (string | number | boolean)[][] }> = [
      {
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Lỗi"]],
      },
      {
        range: `'${tab}'!J${run.rowNum}:K${run.rowNum}`,
        values: [[anhMau, storedBienBan]],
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
            storedChiTietKhac,
            tinhTrangLoi,
          ],
        ],
      },
      {
        range: `'${tab}'!V${run.rowNum}:X${run.rowNum}`,
        values: [[user.tenNv, vn.dateTimeStr, user.maNv]],
      },
    ];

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
          range: `'Dự án'!F${projMatch.rowNum}:G${projMatch.rowNum}`,
          values: [[projMatch.mauGoc || run.tenFile, "Chưa hoàn thành"]],
        });
        updates.push({
          range: `'Dự án'!K${projMatch.rowNum}`,
          values: [[vn.dateTimeStr]],
        });
      }
    } else {
      const partAName = `${run.tenFile} A`;
      const partBName = `${run.tenFile} B`;
      const mauGoc = projMatch?.mauGoc || run.tenFile;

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

      if (projMatch && !dupA) {
        updates.push({
          range: `'Dự án'!C${projMatch.rowNum}:I${projMatch.rowNum}`,
          values: [
            [
              partAName,
              "Cắt chờ in",
              chieuCaoCat,
              mauGoc,
              "Chưa hoàn thành",
              `Mảnh A (đã in tới cao ${chieuCaoCat}) — chờ ghép với ${partBName}`,
              run.tenMay,
            ],
          ],
        });
        updates.push({
          range: `'Dự án'!K${projMatch.rowNum}`,
          values: [[vn.dateTimeStr]],
        });
      } else if (!projMatch && !dupA) {
        const partARow: (string | number | boolean)[] = new Array(21).fill("");
        partARow[0] = run.duAn;
        partARow[1] = run.cumChiTiet;
        partARow[2] = partAName;
        partARow[3] = "Cắt chờ in";
        partARow[4] = chieuCaoCat;
        partARow[5] = mauGoc;
        partARow[6] = "Chưa hoàn thành";
        partARow[7] = `Mảnh A (đã in tới cao ${chieuCaoCat}) — chờ ghép với ${partBName}`;
        partARow[8] = run.tenMay;
        partARow[9] = `${run.ngay} ${run.gio}`.trim();
        partARow[10] = vn.dateTimeStr;
        partARow[16] = "Lê Hoàng Minh";
        partARow[20] = 1;
        appends.push({ tab: "Dự án", row: partARow });
      }

      if (!dupB) {
        const partBRow: (string | number | boolean)[] = new Array(21).fill("");
        partBRow[0] = run.duAn;
        partBRow[1] = run.cumChiTiet;
        partBRow[2] = partBName;
        partBRow[3] = "Chờ cắt";
        partBRow[4] = chieuCaoCat;
        partBRow[5] = mauGoc;
        partBRow[6] = "Chưa hoàn thành";
        partBRow[7] = `Tạo từ cắt lỗi — ghép với ${partAName} (cao ${chieuCaoCat})`;
        partBRow[10] = vn.dateTimeStr;
        partBRow[12] = run.tenFile;
        partBRow[13] = projMatch?.nvCat || "";
        partBRow[16] = projMatch?.nguoiTao || "Lê Hoàng Minh";
        partBRow[19] = projMatch?.ngayGiaoHang || "";
        partBRow[20] = 1;
        appends.push({ tab: "Dự án", row: partBRow });
      }
    }

    const classification = await classifyFaultOnServer({
      nhomLoi,
      tinhTrangLoi,
      chiTietKhac: storedChiTietKhac,
      historicalErrorRows: snapshot.errorRows,
      persistGemini: true,
    });
    const shouldLockForHardwareRepair =
      typeof body.needsHardwareRepair === "boolean"
        ? body.needsHardwareRepair
        : classification.needsHardwareRepair;

    const hasOpenError = snapshot.errorRows.some(
      (e) =>
        e.tenMay === run.tenMay && !e.isMaintenance &&
        !["Đã khắc phục", "Hoàn thành", "Đã sửa xong"].includes(e.trangThaiXuLy)
    );
    const hasSameRunError = snapshot.errorRows.some((e) => e.id === run.id);
    if (shouldLockForHardwareRepair && !hasOpenError && !hasSameRunError) {
      const mlDesc =
        storedChiTietKhac && storedChiTietKhac !== tinhTrangLoi
          ? `${tinhTrangLoi} — ${storedChiTietKhac}`
          : tinhTrangLoi;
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
      mlRow[9] = "Không";
      mlRow[10] = mlDesc;
      mlRow[11] = storedBienBan || anhMau;
      mlRow[12] = anhMau;
      mlRow[13] = "";
      mlRow[14] = run.cumChiTiet;
      mlRow[15] = "Chờ sửa";
      appends.push({ tab: "Máy lỗi", row: mlRow });
    }

    await commitSheetRows(updates, appends);

    if (
      body.manualClassificationOverride === true &&
      typeof body.needsHardwareRepair === "boolean" &&
      (ctx.isBoss || ctx.isManager) &&
      classification.source !== "rule"
    ) {
      const descToLearn =
        storedChiTietKhac && storedChiTietKhac !== tinhTrangLoi
          ? `${tinhTrangLoi} — ${storedChiTietKhac}`
          : tinhTrangLoi;
      void recordLearnedFault({
        description: descToLearn,
        needsHardwareRepair: body.needsHardwareRepair,
        source: "operator",
        reason: body.needsHardwareRepair
          ? `Quản lý (${user.tenNv}) xác nhận lỗi phần cứng cần KTV sửa`
          : `Quản lý (${user.tenNv}) xác nhận máy về Rảnh in tiếp luôn`,
      }).catch(() => {});
    }

    await appendAuditLog({
      nghiepVu: `Báo lỗi in (${phuongAn})`,
      khuVuc: tab,
      doiTuong: run.tenMay,
      duAn: run.duAn,
      chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
      khoiLuong: Number((klLoiGram / 1000).toFixed(3)),
      trangThaiMoi: phuongAn === "Bỏ" ? "Chờ in lại (Bỏ)" : "Chờ cắt",
      nguoiThucHien: user.tenNv,
      ghiChu: `${nhomLoi} • ${tinhTrangLoi}${storedChiTietKhac ? ` — ${storedChiTietKhac}` : ""} ${shouldLockForHardwareRepair ? "[Cần KTV sửa phần cứng]" : "[Máy về Rảnh luôn]"}`,
    });

    const tgTasks: Array<Promise<{ ok: boolean }>> = [];
    const descForTg =
      storedChiTietKhac && storedChiTietKhac !== tinhTrangLoi
        ? `${tinhTrangLoi} — ${storedChiTietKhac}`
        : tinhTrangLoi;
    if (shouldLockForHardwareRepair) {
      tgTasks.push(
        notifyMachineError({
          tenMay: run.tenMay,
          cum: tab,
          duAn: run.duAn,
          cumChiTiet: run.cumChiTiet,
          tenFile: run.tenFile,
          moTaLoi: descForTg,
          nvBao: user.tenNv,
          anhUrl: storedBienBan || anhMau,
        })
      );
    }
    if (phuongAn === "Cắt") {
      tgTasks.push(
        notifyFileNeedCut({
          duAn: run.duAn,
          cumChiTiet: run.cumChiTiet,
          partA: `${run.tenFile} A`,
          partB: `${run.tenFile} B`,
          chieuCaoCat,
          tenMay: run.tenMay,
          nguoiBao: user.tenNv,
          nvCat: projMatch?.nvCat,
          anhUrl: anhMau,
        })
      );
    } else if (nhomLoi === "Lỗi do file") {
      tgTasks.push(
        notifyFileErrorDrop({
          duAn: run.duAn,
          cumChiTiet: run.cumChiTiet,
          tenFile: run.tenFile,
          tenMay: run.tenMay,
          nguyenNhan: descForTg,
          nguoiBao: user.tenNv,
          nvCat: projMatch?.nvCat,
          anhUrl: storedBienBan || anhMau,
        })
      );
    }
    if (tgTasks.length > 0) {
      const results = await Promise.allSettled(tgTasks);
      if (results.some((result) => result.status === "rejected" || !result.value.ok)) {
        // Do not retry the business submission to resend a message that may have arrived.
        console.warn("[print-error] One or more Telegram alerts did not confirm delivery");
      }
    }

    return NextResponse.json({
      ok: true,
      needsHardwareRepair: shouldLockForHardwareRepair,
      machineNextStatus: shouldLockForHardwareRepair ? "Lỗi" : "Rảnh",
      classificationReason: classification.reason,
    });
  } catch (err) {
    if (err instanceof SheetsBusyError) {
      return NextResponse.json({ error: err.message }, { status: 429, headers: { "Retry-After": "60" } });
    }
    console.error("[print-error] Không xác nhận được giao dịch", err instanceof Error ? err.name : "unknown");
    return NextResponse.json(
      { error: "Chưa xác nhận được phiếu. Hãy kiểm tra trạng thái máy trước khi gửi lại." },
      { status: 500 }
    );
  } finally {
    if (lockedRun) inFlightErrorReports.delete(lockedRun);
  }
}
