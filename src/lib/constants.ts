export const CLUSTER_TABS = [
  "Cụm A",
  "Cụm B",
  "Cụm C",
  "Cụm D",
  "Cụm E",
  "IEMAI",
] as const;
export type ClusterTab = (typeof CLUSTER_TABS)[number];

export const CLUSTER_MODEL_SUBTITLE: Partial<Record<ClusterTab, string>> = {
  "Cụm E": "Dowel DM10 Plus",
};

export const CUM_E_DEFAULT_MACHINES: Array<{
  id: string;
  cum: ClusterTab;
  tenMay: string;
}> = Array.from({ length: 20 }, (_, i) => {
  const code = `E${String(i + 1).padStart(2, "0")}`;
  return {
    id: `Máy ${code}`,
    cum: "Cụm E" as ClusterTab,
    tenMay: `Máy ${code}`,
  };
});

export const RESOLVED_ERROR_STATES = new Set([
  "Đã khắc phục",
  "Hoàn thành",
  "Đã sửa xong",
]);

export const ERROR_GROUPS = [
  "Lỗi do máy",
  "Lỗi do nhân viên",
  "Lỗi do file",
  "Khác",
] as const;

export const ERROR_SUGGESTIONS_FILE = [
  "Thiếu support / Gãy support",
  "Bong bàn / Cong vênh",
  "Lỗi Gcode / Sai thông số cắt",
  "Hở lớp / Thiếu nhựa do file",
  "Sai kích thước / Sai chiều cao",
] as const;

export const ERROR_SUGGESTIONS_DEFAULT = [
  "Lệch bước / Trượt bước",
  "Bong bàn / Tuột mẫu",
  "Tách lớp / Tách nhựa",
  "Hết nhựa / Gãy sợi nhựa",
  "Mất điện / Đứng máy giữa chừng",
  "Tắc đầu phun / Tắc nhựa",
  "Kẹt nhựa cụm đùn",
  "Gãy bánh răng đùn",
  "Lỗi trục X / Y / Z",
  "Lỗi nhiệt đầu phun / Bàn nhiệt",
] as const;

export {
  HARDWARE_REPAIR_FAULT_SUGGESTIONS,
  READY_TO_PRINT_FAULT_SUGGESTIONS,
} from "./error-classifier";

export const FORBIDDEN_ERROR_DESCRIPTIONS = new Set([
  "đang sửa chữa",
  "đang sửa",
  "chờ sửa chữa",
  "đang chờ sửa chữa",
  "chờ sửa",
  "sửa chữa",
  "sửa máy",
  "đang bảo trì",
  "bảo trì",
  "bảo trì máy",
  "lỗi",
  "lỗi máy",
  "máy lỗi",
  "bị lỗi",
  "hỏng",
  "hỏng máy",
  "máy hỏng",
  "không",
]);

export function validateErrorDescription(text: string): string | null {
  const trimmed = String(text || "").trim();
  if (trimmed.length < 3 || FORBIDDEN_ERROR_DESCRIPTIONS.has(trimmed.toLowerCase())) {
    return "Vui lòng chọn hoặc nhập SỰ CỐ CỤ THỂ (VD: Lệch bước, Tắc đầu phun, Gãy bánh răng...) — không ghi trạng thái 'Đang sửa chữa' / 'Chờ sửa'!";
  }
  return null;
}

export const INFLOW_TYPES = new Set([
  "Nhập kho nhựa tổng",
  "Nhập linh kiện",
  "Nhập kho",
  "Thu hồi / Hoàn trả",
]);

export const OUTFLOW_TYPES = new Set([
  "Xuất nhựa cho Dự án",
  "Xuất linh kiện",
  "Xuất kho",
  "Hao hụt / Hủy",
]);

export const APPSHEET_APP_NAME = "CụmD-575084356";

export function resolveImageUrl(
  raw: string | undefined | null,
  fallbackTable = "Cụm A"
): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (
    s.startsWith("http://") ||
    s.startsWith("https://") ||
    s.startsWith("/api/image/") ||
    s.startsWith("data:image/")
  ) {
    return s;
  }
  const tableName = s.includes("_Images/")
    ? s.split("_Images/")[0]
    : fallbackTable;
  return `https://www.appsheet.com/template/gettablefileurl?appName=${encodeURIComponent(
    APPSHEET_APP_NAME
  )}&tableName=${encodeURIComponent(tableName)}&fileName=${encodeURIComponent(s)}`;
}

export function matchMachineByQrCode<
  T extends { id: string; tenMay: string; qrCode: string },
>(raw: string, machines: T[]): T | undefined {
  if (!machines || machines.length === 0) return undefined;
  const trimmed = String(raw || "").trim();
  if (!trimmed) return undefined;

  let extracted = trimmed;
  if (/^https?:\/\//i.test(extracted) || /[?&#](qr|machine|row)=/i.test(extracted)) {
    try {
      const urlObj = /^https?:\/\//i.test(extracted)
        ? new URL(extracted)
        : new URL(extracted, "https://vinalpha.local");
      const param =
        urlObj.searchParams.get("qr") ||
        urlObj.searchParams.get("machine") ||
        urlObj.searchParams.get("row");
      if (param && param.trim()) {
        extracted = param.trim();
      }
    } catch {
      const m = /[?&#](?:qr|machine|row)=([^&#]+)/i.exec(extracted);
      if (m?.[1]) extracted = m[1].trim();
    }
  }

  try {
    extracted = decodeURIComponent(extracted);
  } catch {
    // Keep original if malformed URI sequence
  }

  const origUpper = extracted.trim().toUpperCase();
  const stripped = extracted
    .replace(/^(?:MÃ\s*MÁY|MA\s*MAY)\s*[:：-]?\s*/i, "")
    .replace(/^(?:MÁY|MAY)\s+/i, "")
    .trim()
    .toUpperCase();

  const candidates = new Set<string>();
  if (origUpper) candidates.add(origUpper);
  if (stripped) candidates.add(stripped);

  const singleDigit = /^([A-E])(\d)$/.exec(stripped);
  if (singleDigit) {
    candidates.add(`${singleDigit[1]}0${singleDigit[2]}`);
  }

  const dmMatch =
    /^(?:DOWEL[-\s]*)?DM\s*10(?:\s*PLUS|\+)?[-\s#]*(\d{1,2})$/i.exec(stripped);
  if (dmMatch) {
    const num = Number(dmMatch[1]);
    if (num >= 1 && num <= 20) {
      candidates.add(`E${String(num).padStart(2, "0")}`);
    }
  }

  const embeddedRe = /(FAST-JET-\d+-\d+|YM-NT-\d+-\d+|[A-E]\d{2})/gi;
  for (const source of [origUpper, stripped]) {
    let match: RegExpExecArray | null;
    embeddedRe.lastIndex = 0;
    while ((match = embeddedRe.exec(source)) !== null) {
      candidates.add(match[1].toUpperCase());
    }
  }

  for (const token of candidates) {
    const hit = machines.find(
      (m) =>
        m.qrCode.toUpperCase() === token ||
        m.tenMay.toUpperCase() === token ||
        m.id.toUpperCase() === token
    );
    if (hit) return hit;
  }

  return undefined;
}
