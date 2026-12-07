import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ClusterTab, CLUSTER_TABS, loadFactorySnapshot } from "@/lib/factory";
import { appendAuditLog, appendRow, batchUpdateCells, getVnNowParts } from "@/lib/sheets";
import { notifyFileNeedCut } from "@/lib/telegram";

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const snapshot = await loadFactorySnapshot(false);
    const items = snapshot.runs
      .filter((r) => r.trangThai === "Chờ bàn giao")
      .map((r) => ({
        tab: r.tab,
        rowNum: r.rowNum,
        id: r.id,
        tenMay: r.tenMay,
        duAn: r.duAn,
        cumChiTiet: r.cumChiTiet,
        tenFile: r.tenFile,
        klTongGram: r.klTongGram,
        nvCapNhat: r.nvCapNhat || r.tenNv,
        capNhatLuc: r.capNhatLuc || `${r.ngay} ${r.gio}`,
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
      decision?: "accept" | "reject";
      phuongAnReject?: "Bỏ" | "Cắt";
      chieuCaoCat?: number;
      lyDo?: string;
    };
    const tab = body.tab as ClusterTab;
    const runId = String(body.runId || "").trim();
    const decision = body.decision;

    if (!CLUSTER_TABS.includes(tab) || !runId || !decision) {
      return NextResponse.json({ error: "Thiếu thông tin duyệt bàn giao" }, { status: 400 });
    }

    const snapshot = await loadFactorySnapshot(true);
    const run = snapshot.runs.find((r) => r.tab === tab && r.id === runId);
    if (!run) {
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

    if (decision === "accept") {
      updates.push({
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Hoàn thành"]],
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
        nghiepVu: "Hậu kỳ nhận mẫu",
        khuVuc: tab,
        doiTuong: run.tenMay,
        duAn: run.duAn,
        chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
        khoiLuong: Number((run.klTongGram / 1000).toFixed(3)),
        trangThaiMoi: "Hoàn thành",
        nguoiThucHien: user.tenNv,
        ghiChu: `Duyệt bàn giao phiếu ${run.id}`,
      });
    } else {
      const pa = body.phuongAnReject === "Cắt" ? "Cắt" : "Bỏ";
      const cao = Number(body.chieuCaoCat || 0);
      if (pa === "Cắt" && cao <= 0) {
        return NextResponse.json(
          { error: "Chọn Cắt khi trả về cần nhập Chiều cao cắt (mm) > 0" },
          { status: 400 }
        );
      }
      updates.push({
        range: `'${tab}'!I${run.rowNum}`,
        values: [["Lỗi"]],
      });
      updates.push({
        range: `'${tab}'!P${run.rowNum}:T${run.rowNum}`,
        values: [
          [
            "Hậu kỳ trả về",
            pa,
            pa === "Cắt" ? cao : "",
            body.lyDo || "",
            body.lyDo || "Hậu kỳ không nhận",
          ],
        ],
      });
      if (projMatch) {
        if (pa === "Bỏ") {
          updates.push({
            range: `'Dự án'!D${projMatch.rowNum}`,
            values: [["Chờ in lại (Bỏ)"]],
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
                  `Mảnh A (đã in tới cao ${cao}) — chờ ghép với ${partBName}: ${body.lyDo || ""}`,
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
            partBRow[7] = `Hậu kỳ trả về cắt ghép (${cao}mm): ${body.lyDo || ""}`;
            partBRow[10] = vn.dateTimeStr;
            partBRow[12] = run.tenFile;
            partBRow[13] = projMatch.nvCat || "";
            partBRow[16] = projMatch.nguoiTao || "Lê Hoàng Minh";
            partBRow[19] = projMatch.ngayGiaoHang || "";
            partBRow[20] = 1;
            await appendRow("Dự án", partBRow);
          }
        }
      }
      await batchUpdateCells(updates, [tab, "Dự án"]);
      await appendAuditLog({
        nghiepVu: "Hậu kỳ trả về (Đánh lỗi)",
        khuVuc: tab,
        doiTuong: run.tenMay,
        duAn: run.duAn,
        chiTiet: `${run.cumChiTiet} | ${run.tenFile}`,
        khoiLuong: Number((run.klTongGram / 1000).toFixed(3)),
        trangThaiMoi: pa === "Bỏ" ? "Chờ in lại (Bỏ)" : "Chờ cắt",
        nguoiThucHien: user.tenNv,
        ghiChu: `${pa}: ${body.lyDo || "Không nhận mẫu"}`,
      });
      if (pa === "Cắt") {
        await notifyFileNeedCut({
          duAn: run.duAn,
          cumChiTiet: run.cumChiTiet,
          partA: `${run.tenFile} A`,
          partB: `${run.tenFile} B`,
          chieuCaoCat: cao,
          tenMay: run.tenMay,
          nguoiBao: user.tenNv,
          nvCat: projMatch?.nvCat,
          source: "Hậu kỳ trả về",
          anhUrl: run.anhMau,
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi duyệt bàn giao" },
      { status: 500 }
    );
  }
}
