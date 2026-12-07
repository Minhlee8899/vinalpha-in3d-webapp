export const CLUSTER_TABS = ["Cụm A", "Cụm B", "Cụm C", "Cụm D", "IEMAI"] as const;
export type ClusterTab = (typeof CLUSTER_TABS)[number];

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
  "Lỗi trục X / Y / Z",
  "Lệch bước / Trượt bước",
  "Kẹt nhựa cụm đùn",
  "Tắc đầu phun / Tắc nhựa",
  "Bong bàn / Tuột mẫu",
  "Hết nhựa / Gãy sợi nhựa",
  "Gãy bánh răng đùn",
  "Lỗi nhiệt đầu phun / Bàn nhiệt",
  "Mất điện / Đứng máy giữa chừng",
] as const;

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
  "Lấy nhựa lắp máy",
  "Chia nhựa cho Cụm",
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
