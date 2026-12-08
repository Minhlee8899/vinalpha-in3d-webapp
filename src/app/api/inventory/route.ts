import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  clusterTabFromMachine,
  INFLOW_TYPES,
  loadFactorySnapshot,
  OUTFLOW_TYPES,
  parseAllocationRows,
} from "@/lib/factory";
import {
  appendAuditLog,
  appendRow,
  getTabRows,
  getVnNowParts,
  parseViNumber,
  shortUid,
} from "@/lib/sheets";
import {
  canUserAccessCluster,
  canUserOperateStatue,
  loadLiveUserTeamContext,
} from "@/lib/teams";
import { notifyLowStock } from "@/lib/telegram";

function inventoryIdPrefix(loaiPhieu: string): string {
  if (loaiPhieu === "Lấy nhựa lắp máy") return "LN";
  if (loaiPhieu === "Chia nhựa cho Cụm") return "CNC";
  if (loaiPhieu === "Xuất nhựa cho Dự án") return "XDA";
  if (loaiPhieu === "Nhập kho nhựa tổng") return "NKT";
  if (loaiPhieu === "Xuất linh kiện") return "XLK";
  if (loaiPhieu === "Nhập linh kiện") return "NLK";
  return "XK";
}

export async function GET() {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const snapshot = await loadFactorySnapshot(false);
    const kvtRows = snapshot.data["Kho vật tư"] || [];
    const bdRows = snapshot.data["Biến động Kho"] || [];

    const deltaMap = new Map<string, number>();
    const transactions = [];
    for (let i = 1; i < bdRows.length; i++) {
      const r = bdRows[i];
      if (!r || !r[0]) continue;
      const loaiPhieu = (r[3] || "").trim();
      const maVt = (r[4] || "").trim();
      const sl = parseViNumber(r[5]);
      if (maVt) {
        if (INFLOW_TYPES.has(loaiPhieu)) {
          deltaMap.set(maVt, (deltaMap.get(maVt) || 0) + sl);
        } else if (OUTFLOW_TYPES.has(loaiPhieu)) {
          deltaMap.set(maVt, (deltaMap.get(maVt) || 0) - sl);
        }
      }
      transactions.push({
        id: (r[0] || "").trim(),
        ngay: (r[1] || "").trim(),
        gio: (r[2] || "").trim(),
        loaiPhieu,
        maVt,
        soLuong: sl,
        doiTuong: (r[8] || "").trim(),
        nguoiLap: (r[11] || "").trim(),
        ghiChu: (r[13] || "").trim(),
      });
    }

    const materials = [];
    for (let i = 1; i < kvtRows.length; i++) {
      const r = kvtRows[i];
      const ma = (r[0] || "").trim();
      if (!ma) continue;
      const dauKy = parseViNumber(r[5]);
      const dinhMuc = parseViNumber(r[4]);
      const ton = dauKy + (deltaMap.get(ma) || 0);
      materials.push({
        maVt: ma,
        tenVt: (r[1] || "").trim(),
        loai: (r[2] || "").trim(),
        donVi: (r[3] || "").trim(),
        dinhMuc,
        tonSoSach: Number(ton.toFixed(2)),
        sapHet: dinhMuc > 0 && ton <= dinhMuc,
      });
    }

    const projectNames = Array.from(
      new Set(snapshot.projectRows.map((p) => p.duAn).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, "vi"));

    return NextResponse.json({
      materials,
      transactions: transactions.slice(-60).reverse(),
      projectNames,
      machineNames: snapshot.machines.map((m) => m.tenMay),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải kho vật tư" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = getCurrentUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  try {
    const body = (await req.json()) as {
      loaiPhieu?: string;
      maVt?: string;
      soLuong?: number;
      doiTuong?: string;
      cumChiTiet?: string;
      anhChungTu?: string;
      ghiChu?: string;
    };
    const loaiPhieu = String(body.loaiPhieu || "").trim();
    let maVt = String(body.maVt || "").trim();
    const soLuong = Number(body.soLuong || 0);
    const doiTuong = String(body.doiTuong || "").trim();
    const cumChiTiet = String(body.cumChiTiet || "").trim();
    const anhChungTu = String(body.anhChungTu || "").trim();
    const ghiChu = String(body.ghiChu || "").trim();

    if (!loaiPhieu || soLuong <= 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn Loại phiếu và Số lượng > 0" },
        { status: 400 }
      );
    }

    let storedGhiChu = ghiChu;
    if (loaiPhieu === "Lấy nhựa lắp máy") {
      if (!doiTuong || !ghiChu) {
        return NextResponse.json(
          { error: "Vui lòng chọn Dự án lấy nhựa và Máy in lắp nhựa" },
          { status: 400 }
        );
      }
      // AppSheet leaves Mã VT blank for Lấy nhựa lắp máy
      maVt = "";
      if (cumChiTiet && !ghiChu.includes("|")) {
        storedGhiChu = `${ghiChu} | ${cumChiTiet}`;
      }
      const machineName = ghiChu.split("|")[0]?.trim() || ghiChu;
      const targetStatue = cumChiTiet || ghiChu.split("|")[1]?.trim() || "";
      const machineCluster = clusterTabFromMachine(machineName);
      const [{ ctx }, allocSheetRows] = await Promise.all([
        loadLiveUserTeamContext(user, true),
        getTabRows("Phân bổ Cụm máy", true),
      ]);
      const clusterCheck = canUserAccessCluster(ctx, machineCluster);
      if (!clusterCheck.ok) {
        return NextResponse.json({ error: clusterCheck.error }, { status: 403 });
      }
      if (targetStatue) {
        const allocRows = parseAllocationRows(allocSheetRows);
        const alloc = allocRows.find(
          (a) => a.duAn === doiTuong && a.cumChiTiet === targetStatue
        );
        const statueCheck = canUserOperateStatue(
          ctx,
          alloc || { cumChiTiet: targetStatue }
        );
        if (!statueCheck.ok) {
          return NextResponse.json({ error: statueCheck.error }, { status: 403 });
        }
      }
    } else if (loaiPhieu === "Chia nhựa cho Cụm") {
      if (!doiTuong || !ghiChu) {
        return NextResponse.json(
          { error: "Vui lòng chọn Dự án và Tên tượng nhận nhựa" },
          { status: 400 }
        );
      }
      if (!maVt) maVt = "NHUA-1KG";
    } else if (!maVt) {
      return NextResponse.json(
        { error: "Vui lòng chọn Mã vật tư" },
        { status: 400 }
      );
    }

    const vn = getVnNowParts();
    const prefix = inventoryIdPrefix(loaiPhieu);
    const id = `${prefix}-${vn.shortDateStr.replace(/\//g, "")}-${shortUid(4)}`;

    await appendRow("Biến động Kho", [
      id,
      vn.dateStr,
      vn.timeStr,
      loaiPhieu,
      maVt,
      soLuong,
      0,
      0,
      doiTuong,
      "",
      "",
      user.tenNv,
      loaiPhieu === "Chia nhựa cho Cụm" || loaiPhieu === "Lấy nhựa lắp máy"
        ? ""
        : anhChungTu,
      storedGhiChu,
    ]);

    await appendAuditLog({
      nghiepVu: loaiPhieu,
      khuVuc: loaiPhieu === "Lấy nhựa lắp máy" ? ghiChu : "Kho vật tư",
      doiTuong: maVt || `${soLuong} cuộn`,
      duAn: doiTuong,
      chiTiet: `${loaiPhieu}: ${
        maVt || (cumChiTiet ? `${ghiChu} (${cumChiTiet})` : ghiChu) || ""
      }`,
      khoiLuong: soLuong,
      trangThaiMoi: "Đã ghi sổ",
      nguoiThucHien: user.tenNv,
      ghiChu: `Phiếu ${id}${storedGhiChu ? ` | ${storedGhiChu}` : ""}`,
    });

    if (maVt && OUTFLOW_TYPES.has(loaiPhieu)) {
      try {
        const snapshot = await loadFactorySnapshot(true);
        const kvtRows = snapshot.data["Kho vật tư"] || [];
        const bdRows = snapshot.data["Biến động Kho"] || [];
        const matRow = kvtRows.find((r, i) => i > 0 && (r[0] || "").trim() === maVt);
        if (matRow) {
          const dinhMuc = parseViNumber(matRow[4]);
          if (dinhMuc > 0) {
            let delta = 0;
            for (let i = 1; i < bdRows.length; i++) {
              const r = bdRows[i];
              if ((r?.[4] || "").trim() !== maVt) continue;
              const lp = (r?.[3] || "").trim();
              const q = parseViNumber(r?.[5]);
              if (INFLOW_TYPES.has(lp)) delta += q;
              else if (OUTFLOW_TYPES.has(lp)) delta -= q;
            }
            const newStock = Number((parseViNumber(matRow[5]) + delta).toFixed(2));
            if (newStock <= dinhMuc) {
              await notifyLowStock({
                maVt,
                tenVt: (matRow[1] || "").trim(),
                donVi: (matRow[3] || "").trim(),
                tonMoi: newStock,
                dinhMuc,
                nguoiLap: user.tenNv,
              });
            }
          }
        }
      } catch {}
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tạo phiếu kho" },
      { status: 500 }
    );
  }
}
