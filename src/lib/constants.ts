export const CLUSTER_TABS = ["Cụm A", "Cụm B", "Cụm C", "Cụm D", "IEMAI"] as const;
export type ClusterTab = (typeof CLUSTER_TABS)[number];

export const RESOLVED_ERROR_STATES = new Set([
  "Đã khắc phục",
  "Hoàn thành",
  "Đã sửa xong",
]);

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
