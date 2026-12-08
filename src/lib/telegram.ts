import {
  CLUSTER_TABS,
  RESOLVED_ERROR_STATES,
} from "./constants";
import type {
  MachineErrorRow,
  MachineInfo,
  PrintRun,
  ProjectRow,
} from "./factory";
import {
  ensureTabExists,
  getTabRows,
  getVnNowParts,
  overwriteTabRows,
  parseDateTimeMs,
} from "./sheets";
import { resolveWorkDayAndShift, SHIFT_LABELS, type ShiftName } from "./shift";

export const TELEGRAM_CONFIG_TAB = "Cấu hình Telegram";
export const PUBLIC_APP_URL =
  process.env.NEXT_PUBLIC_APP_URL || "https://vinalpha-in3d-webapp-public.vercel.app";

export interface TelegramConfig {
  botToken: string;
  chatIdBaoTri: string;
  chatIdSlicing: string;
  chatIdKetCa: string;
  enableBaoTri: boolean;
  enableSlicing: boolean;
  enableKetCa: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface FactorySnapshotLike {
  machines: MachineInfo[];
  runs: PrintRun[];
  projectRows: ProjectRow[];
  errorRows: MachineErrorRow[];
}

const CFG_TTL_MS = 60_000;
let cfgCache: { cfg: TelegramConfig; expiresAt: number } | null = null;

function envFallbackConfig(): TelegramConfig {
  return {
    botToken: (process.env.TELEGRAM_BOT_TOKEN || "").trim(),
    chatIdBaoTri: (
      process.env.TELEGRAM_CHAT_ID_BAOTRI ||
      process.env.TELEGRAM_CHAT_ID ||
      ""
    ).trim(),
    chatIdSlicing: (process.env.TELEGRAM_CHAT_ID_SLICING || "").trim(),
    chatIdKetCa: (process.env.TELEGRAM_CHAT_ID_KETCA || "").trim(),
    enableBaoTri: true,
    enableSlicing: true,
    enableKetCa: true,
  };
}

function parseBool(val: string | undefined, fallback: boolean): boolean {
  const s = String(val ?? "").trim().toLowerCase();
  if (!s) return fallback;
  if (s === "false" || s === "0" || s === "no" || s === "off") return false;
  return true;
}

export async function getTelegramConfig(
  bypassCache = false
): Promise<TelegramConfig> {
  const now = Date.now();
  if (!bypassCache && cfgCache && cfgCache.expiresAt > now) {
    return cfgCache.cfg;
  }

  const base = envFallbackConfig();
  try {
    const rows = await getTabRows(TELEGRAM_CONFIG_TAB, bypassCache);
    const kv = new Map<string, string>();
    let updatedAt = "";
    let updatedBy = "";
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const key = (r?.[0] || "").trim();
      if (!key) continue;
      kv.set(key, (r?.[1] || "").trim());
      if (r?.[2]?.trim()) updatedAt = r[2].trim();
      if (r?.[3]?.trim()) updatedBy = r[3].trim();
    }

    const cfg: TelegramConfig = {
      botToken: kv.get("BOT_TOKEN") || base.botToken,
      chatIdBaoTri: kv.get("CHAT_ID_BAOTRI") || base.chatIdBaoTri,
      chatIdSlicing: kv.get("CHAT_ID_SLICING") || base.chatIdSlicing,
      chatIdKetCa: kv.get("CHAT_ID_KETCA") || base.chatIdKetCa,
      enableBaoTri: parseBool(kv.get("ENABLE_BAOTRI"), base.enableBaoTri),
      enableSlicing: parseBool(kv.get("ENABLE_SLICING"), base.enableSlicing),
      enableKetCa: parseBool(kv.get("ENABLE_KETCA"), base.enableKetCa),
      updatedAt: updatedAt || undefined,
      updatedBy: updatedBy || undefined,
    };
    cfgCache = { cfg, expiresAt: now + CFG_TTL_MS };
    return cfg;
  } catch {
    // Tab does not exist yet or transient error -> fallback cleanly to env
    cfgCache = { cfg: base, expiresAt: now + 15_000 };
    return base;
  }
}

export async function saveTelegramConfig(
  patch: Partial<TelegramConfig> & { clearToken?: boolean },
  updatedBy: string
): Promise<TelegramConfig> {
  const existing = await getTelegramConfig(true);
  const vn = getVnNowParts();

  let nextToken = existing.botToken;
  if (patch.clearToken) {
    nextToken = "";
  } else if (typeof patch.botToken === "string") {
    const trimmed = patch.botToken.trim();
    if (trimmed && !trimmed.includes("***")) {
      nextToken = trimmed;
    }
  }

  const next: TelegramConfig = {
    botToken: nextToken,
    chatIdBaoTri:
      patch.chatIdBaoTri !== undefined
        ? patch.chatIdBaoTri.trim()
        : existing.chatIdBaoTri,
    chatIdSlicing:
      patch.chatIdSlicing !== undefined
        ? patch.chatIdSlicing.trim()
        : existing.chatIdSlicing,
    chatIdKetCa:
      patch.chatIdKetCa !== undefined
        ? patch.chatIdKetCa.trim()
        : existing.chatIdKetCa,
    enableBaoTri:
      patch.enableBaoTri !== undefined
        ? Boolean(patch.enableBaoTri)
        : existing.enableBaoTri,
    enableSlicing:
      patch.enableSlicing !== undefined
        ? Boolean(patch.enableSlicing)
        : existing.enableSlicing,
    enableKetCa:
      patch.enableKetCa !== undefined
        ? Boolean(patch.enableKetCa)
        : existing.enableKetCa,
    updatedAt: vn.dateTimeStr,
    updatedBy,
  };

  await ensureTabExists(TELEGRAM_CONFIG_TAB, [
    "Key",
    "Value",
    "UpdatedAt",
    "UpdatedBy",
  ]);

  await overwriteTabRows(TELEGRAM_CONFIG_TAB, [
    ["Key", "Value", "UpdatedAt", "UpdatedBy"],
    ["BOT_TOKEN", next.botToken, vn.dateTimeStr, updatedBy],
    ["CHAT_ID_BAOTRI", next.chatIdBaoTri, vn.dateTimeStr, updatedBy],
    ["CHAT_ID_SLICING", next.chatIdSlicing, vn.dateTimeStr, updatedBy],
    ["CHAT_ID_KETCA", next.chatIdKetCa, vn.dateTimeStr, updatedBy],
    ["ENABLE_BAOTRI", String(next.enableBaoTri), vn.dateTimeStr, updatedBy],
    ["ENABLE_SLICING", String(next.enableSlicing), vn.dateTimeStr, updatedBy],
    ["ENABLE_KETCA", String(next.enableKetCa), vn.dateTimeStr, updatedBy],
  ]);

  cfgCache = { cfg: next, expiresAt: Date.now() + CFG_TTL_MS };
  return next;
}

export function maskBotToken(token: string): string {
  const s = token.trim();
  if (!s) return "";
  if (s.length <= 12) return "***";
  return `${s.slice(0, 6)}***${s.slice(-4)}`;
}

export function escHtml(s: string | undefined | null): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function extractLocalImageId(url?: string): string {
  const s = String(url || "").trim();
  const m = /(?:^|\/)api\/image\/([^/?#]+)/.exec(s);
  return m ? decodeURIComponent(m[1]) : "";
}

async function loadLocalWebImage(
  photoUrl?: string
): Promise<{ mime: string; buf: Buffer; ext: string } | null> {
  const id = extractLocalImageId(photoUrl);
  if (!id) return null;
  try {
    const rows = await getTabRows("Kho Ảnh Web", true);
    for (let i = rows.length - 1; i >= 1; i--) {
      const r = rows[i];
      if ((r?.[0] || "").trim() !== id) continue;
      const dataUrl = (r?.[3] || "").trim();
      const m = /^data:(image\/([a-zA-Z0-9.+-]+));base64,(.+)$/.exec(dataUrl);
      if (!m) return null;
      const rawExt = m[2].toLowerCase().replace("jpeg", "jpg");
      return {
        mime: m[1],
        ext: rawExt || "jpg",
        buf: Buffer.from(m[3], "base64"),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function resolvePublicPhotoUrl(url?: string): string {
  const s = String(url || "").trim();
  if (!s) return "";
  if (s.startsWith("/api/image/")) {
    return `${PUBLIC_APP_URL.replace(/\/+$/, "")}${s}`;
  }
  if (s.startsWith("https://") && !s.includes("appsheet.com")) {
    return s;
  }
  return "";
}

function machineQuickLink(qrOrName?: string): string {
  const code = String(qrOrName || "")
    .replace(/^Máy\s+/i, "")
    .trim();
  if (!code) return PUBLIC_APP_URL;
  return `${PUBLIC_APP_URL.replace(/\/+$/, "")}/?qr=${encodeURIComponent(code)}`;
}

export async function sendTelegramAlert(
  target: "baotri" | "slicing" | "ketca",
  html: string,
  photoUrl?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const cfg = await getTelegramConfig();
    if (!cfg.botToken) {
      return { ok: false, error: "Chưa cấu hình Bot Token" };
    }
    const enabled =
      target === "baotri"
        ? cfg.enableBaoTri
        : target === "slicing"
        ? cfg.enableSlicing
        : cfg.enableKetCa;
    if (!enabled) {
      return { ok: false, error: `Nhóm ${target} đang tắt` };
    }
    const chatId =
      target === "baotri"
        ? cfg.chatIdBaoTri
        : target === "slicing"
        ? cfg.chatIdSlicing
        : cfg.chatIdKetCa;
    if (!chatId) {
      return { ok: false, error: `Chưa cấu hình Chat ID cho nhóm ${target}` };
    }

    if (photoUrl && html.length <= 1024) {
      const localImg = await loadLocalWebImage(photoUrl);
      if (localImg) {
        const fd = new FormData();
        fd.append("chat_id", chatId);
        fd.append("caption", html);
        fd.append("parse_mode", "HTML");
        fd.append(
          "photo",
          new Blob([new Uint8Array(localImg.buf)], { type: localImg.mime }),
          `photo.${localImg.ext}`
        );
        const photoRes = await fetch(
          `https://api.telegram.org/bot${cfg.botToken}/sendPhoto`,
          {
            method: "POST",
            signal: AbortSignal.timeout(12000),
            body: fd,
          }
        );
        if (photoRes.ok) {
          return { ok: true };
        }
      }

      const publicPhoto = resolvePublicPhotoUrl(photoUrl);
      if (publicPhoto) {
        const photoRes = await fetch(
          `https://api.telegram.org/bot${cfg.botToken}/sendPhoto`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(10000),
            body: JSON.stringify({
              chat_id: chatId,
              photo: publicPhoto,
              caption: html,
              parse_mode: "HTML",
            }),
          }
        );
        if (photoRes.ok) {
          return { ok: true };
        }
      }
    }

    const msgRes = await fetch(
      `https://api.telegram.org/bot${cfg.botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(6000),
        body: JSON.stringify({
          chat_id: chatId,
          text: html,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      }
    );
    if (!msgRes.ok) {
      const errBody = await msgRes.text().catch(() => "");
      return {
        ok: false,
        error: `Telegram HTTP ${msgRes.status}: ${errBody.slice(0, 120)}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Lỗi gửi Telegram",
    };
  }
}

export async function notifyMachineError(p: {
  tenMay: string;
  cum: string;
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  moTaLoi: string;
  nvBao: string;
  anhUrl?: string;
}) {
  const link = machineQuickLink(p.tenMay);
  const text = [
    `🔴 <b>MÁY LỖI MỚI — ${escHtml(p.tenMay)}</b> (${escHtml(p.cum)})`,
    `📌 Sự cố: <b>${escHtml(p.moTaLoi)}</b>`,
    `📂 ${escHtml(p.duAn)} • ${escHtml(p.cumChiTiet)} • ${escHtml(p.tenFile)}`,
    `👤 Báo: ${escHtml(p.nvBao)} • <a href="${link}">Mở phiếu máy</a>`,
  ].join("\n");
  return sendTelegramAlert("baotri", text, p.anhUrl);
}

export async function notifyMaintenanceCreated(p: {
  tenMay: string;
  cum: string;
  moTa: string;
  nvBao: string;
  anhUrl?: string;
}) {
  const link = machineQuickLink(p.tenMay);
  const text = [
    `🔧 <b>BẢO TRÌ MÁY — ${escHtml(p.tenMay)}</b> (${escHtml(p.cum)})`,
    `📌 Nội dung: <b>${escHtml(p.moTa)}</b>`,
    `👤 Báo: ${escHtml(p.nvBao)} • <a href="${link}">Mở phiếu máy</a>`,
  ].join("\n");
  return sendTelegramAlert("baotri", text, p.anhUrl);
}

export async function notifyMaintenanceClaimed(p: {
  tenMay: string;
  cum: string;
  moTa: string;
  ktv: string;
}) {
  const link = machineQuickLink(p.tenMay);
  const text = [
    `🛠️ <b>ĐANG SỬA — ${escHtml(p.tenMay)}</b> (${escHtml(p.cum)})`,
    `📌 Lỗi: ${escHtml(p.moTa)}`,
    `👨‍🔧 KTV nhận: <b>${escHtml(p.ktv)}</b> • <a href="${link}">Xem máy</a>`,
  ].join("\n");
  return sendTelegramAlert("baotri", text);
}

export async function notifyMaintenanceResolved(p: {
  tenMay: string;
  cum: string;
  moTa: string;
  bienPhapSua: string;
  ktv: string;
  anhUrl?: string;
}) {
  const link = machineQuickLink(p.tenMay);
  const text = [
    `✅ <b>ĐÃ SỬA XONG → RẢNH — ${escHtml(p.tenMay)}</b> (${escHtml(p.cum)})`,
    `🔧 Biện pháp: <b>${escHtml(p.bienPhapSua)}</b>`,
    `📌 Lỗi gốc: ${escHtml(p.moTa)}`,
    `👨‍🔧 KTV: ${escHtml(p.ktv)} • <a href="${link}">Mở máy</a>`,
  ].join("\n");
  return sendTelegramAlert("baotri", text, p.anhUrl);
}

export async function notifyHandoverReturnRequested(p: {
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  tenMay: string;
  phuongAn: "Bỏ" | "Cắt";
  chieuCaoCat?: number;
  lyDo: string;
  nguoiHauKy: string;
  slicerTenNv?: string;
  anhUrl?: string;
}) {
  const text = [
    `🔄 <b>HẬU KỲ YÊU CẦU TRẢ VỀ — CHỜ SLICING DUYỆT</b>`,
    `📄 File: <code>${escHtml(p.tenFile)}</code> • Máy: ${escHtml(p.tenMay)}`,
    `📂 ${escHtml(p.duAn)} • ${escHtml(p.cumChiTiet)}`,
    `📌 Phương án: <b>${escHtml(p.phuongAn)}</b>${
      p.phuongAn === "Cắt" && p.chieuCaoCat
        ? ` (Cao ${escHtml(String(p.chieuCaoCat))} mm)`
        : ""
    } • Lý do: <b>${escHtml(p.lyDo)}</b>`,
    `👤 Hậu kỳ: ${escHtml(p.nguoiHauKy)}${
      p.slicerTenNv ? ` • KS Slicing phụ trách: <b>${escHtml(p.slicerTenNv)}</b>` : ""
    }`,
  ].join("\n");
  return sendTelegramAlert("slicing", text, p.anhUrl);
}

export async function notifyHandoverReturnApproved(p: {
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  phuongAn: "Bỏ" | "Cắt";
  ksSlicing: string;
  lyDo?: string;
}) {
  const statusLabel =
    p.phuongAn === "Cắt" ? "CHỜ CẮT FILE NỐI" : "QUAY LẠI CHỜ IN LẠI";
  const text = [
    `✅ <b>SLICING ĐÃ DUYỆT TRẢ VỀ → ${statusLabel}</b>`,
    `📄 File: <code>${escHtml(p.tenFile)}</code>`,
    `📂 ${escHtml(p.duAn)} • ${escHtml(p.cumChiTiet)}`,
    `👨‍💻 KS Slicing xác nhận: <b>${escHtml(p.ksSlicing)}</b>${
      p.lyDo ? ` • Lý do HK: ${escHtml(p.lyDo)}` : ""
    }`,
  ].join("\n");
  return sendTelegramAlert("slicing", text);
}

export async function notifyFileNeedCut(p: {
  duAn: string;
  cumChiTiet: string;
  partA: string;
  partB: string;
  chieuCaoCat: number;
  tenMay: string;
  nguoiBao: string;
  nvCat?: string;
  source?: string;
  anhUrl?: string;
}) {
  const text = [
    `✂️ <b>FILE CẦN CẮT</b>${p.source ? ` (${escHtml(p.source)})` : ""}`,
    `✅ Giữ: <code>${escHtml(p.partA)}</code> • ✂️ Cần cắt: <b><code>${escHtml(p.partB)}</code></b>`,
    `📏 Cao độ cắt: <b>${escHtml(String(p.chieuCaoCat))} mm</b> • Máy: ${escHtml(p.tenMay)}`,
    `📂 ${escHtml(p.duAn)} • ${escHtml(p.cumChiTiet)}`,
    `👤 Báo: ${escHtml(p.nguoiBao)}${p.nvCat ? ` • KS cắt: ${escHtml(p.nvCat)}` : ""}`,
  ].join("\n");
  return sendTelegramAlert("slicing", text, p.anhUrl);
}

export async function notifyFileErrorDrop(p: {
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  tenMay: string;
  nguyenNhan: string;
  nguoiBao: string;
  nvCat?: string;
  anhUrl?: string;
}) {
  const text = [
    `⚠️ <b>LỖI DO FILE (BỎ)</b> — ${escHtml(p.tenMay)}`,
    `📄 File: <code>${escHtml(p.tenFile)}</code>`,
    `📌 Nguyên nhân: <b>${escHtml(p.nguyenNhan)}</b>`,
    `📂 ${escHtml(p.duAn)} • ${escHtml(p.cumChiTiet)} • Báo: ${escHtml(p.nguoiBao)}${
      p.nvCat ? ` • KS: ${escHtml(p.nvCat)}` : ""
    }`,
  ].join("\n");
  return sendTelegramAlert("slicing", text, p.anhUrl);
}

export async function notifySlicingResult(p: {
  action: "done" | "reprint";
  duAn: string;
  cumChiTiet: string;
  tenFile: string;
  chieuCaoCat?: string;
  ksSlicing: string;
  ghiChu?: string;
  anhUrl?: string;
}) {
  const title =
    p.action === "done"
      ? `✅ <b>ĐÃ CẮT XONG (SẴN SÀNG IN)</b>`
      : `🔄 <b>HỦY CẮT — CHO IN LẠI (BỎ)</b>`;
  const text = [
    title,
    `📄 File: <code>${escHtml(p.tenFile)}</code>${
      p.chieuCaoCat ? ` • Cao ${escHtml(p.chieuCaoCat)}mm` : ""
    }`,
    `📂 ${escHtml(p.duAn)} • ${escHtml(p.cumChiTiet)}`,
    `👨‍💻 KS Slicing: <b>${escHtml(p.ksSlicing)}</b>${
      p.ghiChu ? ` • ${escHtml(p.ghiChu)}` : ""
    }`,
  ].join("\n");
  return sendTelegramAlert("slicing", text, p.anhUrl);
}

export async function notifyReprintApproved(p: {
  duAn: string;
  cumChiTiet: string;
  tenFileInBu: string;
  nguyenNhan: string;
  phuongAn: string;
  nguoiHauKy: string;
  nguoiDuyet: string;
  anhUrl?: string;
}) {
  const text = [
    `🔁 <b>IN BÙ SAU BÀN GIAO</b>`,
    `📄 File: <code>${escHtml(p.tenFileInBu)}</code>`,
    `📌 ${escHtml(p.nguyenNhan)} → <b>${escHtml(p.phuongAn)}</b>`,
    `📂 ${escHtml(p.duAn)} • ${escHtml(p.cumChiTiet)}`,
    `👤 HK: ${escHtml(p.nguoiHauKy)} • Duyệt: ${escHtml(p.nguoiDuyet)}`,
  ].join("\n");
  const r = await sendTelegramAlert("slicing", text, p.anhUrl);
  if (!r.ok) {
    return sendTelegramAlert("ketca", text, p.anhUrl);
  }
  return r;
}

export async function notifyLowStock(p: {
  maVt: string;
  tenVt: string;
  donVi: string;
  tonMoi: number;
  dinhMuc: number;
  nguoiLap: string;
}) {
  const text = [
    `📦 <b>CẢNH BÁO TỒN KHO THẤP</b>`,
    `⚠️ Vật tư: <b>${escHtml(p.tenVt || p.maVt)}</b> (<code>${escHtml(p.maVt)}</code>)`,
    `📉 Tồn hiện tại: <b>${escHtml(String(p.tonMoi))} ${escHtml(p.donVi)}</b> (Định mức tối thiểu: ${escHtml(String(p.dinhMuc))} ${escHtml(p.donVi)})`,
    `👤 Phiếu xuất mới lập bởi: ${escHtml(p.nguoiLap)}`,
  ].join("\n");
  return sendTelegramAlert("ketca", text);
}

export function buildShiftOrDailyReportHtml(
  snapshot: FactorySnapshotLike,
  mode: "shift" | "daily",
  shiftName?: string
): string {
  const now = new Date();
  const vnNow = getVnNowParts(now);
  let targetDate = vnNow.workDateStr;

  const vnHour = Number(vnNow.timeStr.slice(0, 2));
  const vnMin = Number(vnNow.timeStr.slice(3, 5));
  const vnMinutes = vnHour * 60 + vnMin;

  if (mode === "daily") {
    if (vnHour >= 7 && vnHour < 10) {
      const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
      targetDate = getVnNowParts(yesterday).dateStr;
    }
  }

  let activeShift = shiftName || vnNow.shift;

  const finishedStatuses = new Set(["Hoàn thành", "Đạt"]);
  const handoverStatuses = new Set([
    "Chờ bàn giao",
    "Chờ Hậu kỳ nhận",
    "Chờ Slicing duyệt trả về",
  ]);
  const errorStatuses = new Set(["Lỗi", "Không đạt"]);

  const filterRuns = (dateKey: string, shiftKey: string) =>
    snapshot.runs.filter((r) => {
      const isOutcome =
        finishedStatuses.has(r.trangThai) ||
        handoverStatuses.has(r.trangThai) ||
        errorStatuses.has(r.trangThai);
      if (!isOutcome) return false;
      const { workDate, shift } = resolveWorkDayAndShift({
        updatedAt: r.capNhatLuc,
        date: r.ngay,
        time: r.gio,
        fallbackCa: r.ca,
      });
      if (workDate !== dateKey) return false;
      if (mode === "shift" && shift !== shiftKey) return false;
      return true;
    });

  let scopedRuns = filterRuns(targetDate, activeShift);

  if (mode === "shift" && !shiftName && scopedRuns.length === 0) {
    let fallbackDate = "";
    let fallbackShift = "";
    if (vnMinutes >= 420 && vnMinutes <= 540) {
      fallbackDate = getVnNowParts(
        new Date(now.getTime() - 24 * 3600 * 1000)
      ).workDateStr;
      fallbackShift = "Ca 3";
    } else if (vnMinutes >= 900 && vnMinutes <= 1020) {
      fallbackDate = targetDate;
      fallbackShift = "Ca 1";
    } else if (vnMinutes >= 1410 || vnMinutes <= 90) {
      fallbackDate = targetDate;
      fallbackShift = "Ca 2";
    }
    if (fallbackDate && fallbackShift) {
      const prevRuns = filterRuns(fallbackDate, fallbackShift);
      if (prevRuns.length > 0) {
        targetDate = fallbackDate;
        activeShift = fallbackShift;
        scopedRuns = prevRuns;
      }
    }
  }

  let ht = 0;
  let cbg = 0;
  let loi = 0;
  let goodG = 0;
  let failG = 0;

  for (const r of scopedRuns) {
    const g = r.klTongGram || 0;
    if (finishedStatuses.has(r.trangThai)) {
      ht++;
      goodG += g;
    } else if (handoverStatuses.has(r.trangThai)) {
      cbg++;
      goodG += g;
    } else if (errorStatuses.has(r.trangThai)) {
      loi++;
      failG += g;
    }
  }

  const goodTotal = ht + cbg;
  const totalFinished = goodTotal + loi;
  const passPct = totalFinished > 0 ? Math.round((goodTotal * 100) / totalFinished) : 0;
  const totalKg = ((goodG + failG) / 1000).toFixed(2);
  const goodKg = (goodG / 1000).toFixed(2);
  const failKg = (failG / 1000).toFixed(2);

  // Project progress (Top 5 incomplete projects)
  const projMap = new Map<
    string,
    { total: number; ht: number; bg: number; printing: number; pending: number }
  >();
  for (const pf of snapshot.projectRows) {
    if (
      !pf.duAn ||
      !pf.tenFile ||
      pf.trangThai === "Yêu cầu dự án" ||
      pf.trangThai === "Cắt chờ in"
    ) {
      continue;
    }
    const cur = projMap.get(pf.duAn) || {
      total: 0,
      ht: 0,
      bg: 0,
      printing: 0,
      pending: 0,
    };
    cur.total++;
    if (pf.trangThai === "Hoàn thành") cur.ht++;
    else if (
      pf.trangThai === "Chờ bàn giao" ||
      pf.trangThai === "Chờ Hậu kỳ nhận"
    )
      cur.bg++;
    else if (pf.trangThai === "Đang in") cur.printing++;
    else cur.pending++;
    projMap.set(pf.duAn, cur);
  }
  const topProjects = Array.from(projMap.entries())
    .sort((a, b) => b[1].pending + b[1].printing - (a[1].pending + a[1].printing))
    .slice(0, 5);

  // Machines summary
  const printing = snapshot.machines.filter((m) => m.status === "Đang in");
  const idle = snapshot.machines.filter((m) => m.status === "Rảnh").length;
  const errM = snapshot.machines.filter((m) => m.status === "Lỗi").length;
  const fixingM = snapshot.machines.filter((m) => m.status === "Đang sửa").length;
  const maintM = snapshot.machines.filter((m) => m.status === "Bảo trì").length;

  const clusterSplit = CLUSTER_TABS.map((cum) => {
    const lbl = cum === "IEMAI" ? "IEMAI" : cum.replace("Cụm ", "");
    const c = printing.filter((m) => m.cum === cum).length;
    return `${lbl}:${c}`;
  }).join("|");

  const shiftDisplay = SHIFT_LABELS[activeShift as ShiftName] || activeShift;
  const header =
    mode === "shift"
      ? `📊 <b>BÁO CÁO KẾT ${escHtml(shiftDisplay.toUpperCase())} — NGÀY SX ${escHtml(targetDate)}</b>`
      : `☀️ <b>BÁO CÁO TỔNG HỢP NGÀY SX ${escHtml(targetDate)} (07:00 → 07:00)</b>`;

  const lines = [
    header,
    `• <b>Sản lượng:</b> ${totalFinished} mẫu (✅ ${ht} HT | 📦 ${cbg} Chờ BG | ❌ ${loi} Lỗi • Đạt ${passPct}%)`,
    `• <b>Nhựa in:</b> ${totalKg} Kg (Tốt ${goodKg} Kg | Lỗi ${failKg} Kg)`,
  ];

  if (topProjects.length > 0) {
    lines.push(`• <b>Tiến độ Dự án:</b>`);
    for (const [name, p] of topProjects) {
      lines.push(
        `  - ${escHtml(name)}: ✅${p.ht}/${p.total} • 📦${p.bg} • 🔵${p.printing} • 🔴${p.pending} chưa in`
      );
    }
  }

  lines.push(
    `• <b>${snapshot.machines.length} Máy hiện tại:</b> 🟢 ${printing.length} in (${clusterSplit}) | ⚪ ${idle} rảnh | 🔴 ${errM} lỗi | 🛠️ ${fixingM} sửa${
      maintM > 0 ? ` | 🔧 ${maintM} BT` : ""
    }`
  );

  return lines.join("\n");
}

export function buildKpiReportHtml(
  snapshot: FactorySnapshotLike,
  days = 7
): string {
  const now = Date.now();
  const cutoffMs = now - days * 24 * 3600 * 1000;

  const finishedStatuses = new Set(["Hoàn thành", "Đạt"]);
  const handoverStatuses = new Set([
    "Chờ bàn giao",
    "Chờ Hậu kỳ nhận",
    "Chờ Slicing duyệt trả về",
  ]);
  const errorStatuses = new Set(["Lỗi", "Không đạt"]);

  let goodCount = 0;
  let failCount = 0;
  let goodG = 0;
  let failG = 0;

  const staffMap = new Map<string, { good: number; fail: number; grams: number }>();

  for (const r of snapshot.runs) {
    const isGood = finishedStatuses.has(r.trangThai) || handoverStatuses.has(r.trangThai);
    const isFail = errorStatuses.has(r.trangThai);
    if (!isGood && !isFail) continue;

    const ts = parseDateTimeMs(r.capNhatLuc || `${r.ngay} ${r.gio}`);
    if (ts > 0 && ts < cutoffMs) continue;

    const nv = (r.nvCapNhat || r.tenNv || "Chưa rõ").trim();
    const cur = staffMap.get(nv) || { good: 0, fail: 0, grams: 0 };
    const g = r.klTongGram || 0;
    if (isGood) {
      goodCount++;
      goodG += g;
      cur.good++;
      cur.grams += g;
    } else {
      failCount++;
      failG += g;
      cur.fail++;
    }
    staffMap.set(nv, cur);
  }

  const ktvMap = new Map<string, number>();
  for (const e of snapshot.errorRows) {
    if (!RESOLVED_ERROR_STATES.has(e.trangThaiXuLy)) continue;
    const ts = parseDateTimeMs(e.hoanTatLuc || `${e.ngay} ${e.gio}`);
    if (ts > 0 && ts < cutoffMs) continue;
    const ktv = (e.ktvKhacPhuc || "").trim();
    if (!ktv) continue;
    ktvMap.set(ktv, (ktvMap.get(ktv) || 0) + 1);
  }

  const total = goodCount + failCount;
  const passPct = total > 0 ? Math.round((goodCount * 100) / total) : 0;

  const topStaff = Array.from(staffMap.entries())
    .sort((a, b) => b[1].good - a[1].good || a[1].fail - b[1].fail)
    .slice(0, 5);

  const topKtv = Array.from(ktvMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const lines = [
    `📈 <b>BÁO CÁO KPI ${days} NGÀY GẦN NHẤT</b>`,
    `• <b>Sản lượng:</b> ${total} lượt (✅ ${goodCount} đạt | ❌ ${failCount} lỗi • Đạt ${passPct}%)`,
    `• <b>Nhựa in:</b> ${((goodG + failG) / 1000).toFixed(2)} Kg (Tốt ${(goodG / 1000).toFixed(2)} Kg | Lỗi ${(failG / 1000).toFixed(2)} Kg)`,
  ];

  if (topStaff.length > 0) {
    lines.push(`• <b>Top 5 NV vận hành:</b>`);
    topStaff.forEach(([name, st], idx) => {
      lines.push(
        `  ${idx + 1}. ${escHtml(name)}: ✅${st.good} | ❌${st.fail} (${(st.grams / 1000).toFixed(1)} Kg)`
      );
    });
  }

  if (topKtv.length > 0) {
    lines.push(`• <b>Top KTV sửa máy:</b>`);
    topKtv.forEach(([name, cnt], idx) => {
      lines.push(`  ${idx + 1}. ${escHtml(name)}: ${cnt} phiếu đã sửa`);
    });
  }

  return lines.join("\n");
}
