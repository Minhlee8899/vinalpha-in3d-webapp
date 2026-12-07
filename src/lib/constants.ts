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
