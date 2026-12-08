import {
  CLUSTER_TABS,
  type ClusterTab,
  INFLOW_TYPES,
  OUTFLOW_TYPES,
  RESOLVED_ERROR_STATES,
} from "./constants";
import type { buildFactoryBootstrap, PrintRun } from "./factory";
import { getVnNowParts, parseDateTimeMs, parseViNumber } from "./sheets";
import {
  resolveWorkDayAndShift,
  SHIFT_LABELS,
  shiftCalendarDateByDays,
  type ShiftName,
} from "./shift";

export interface AiFormulaStep {
  name: string;
  label: string;
  expression: string;
  substituted: string;
  value: number | null;
  unit?: string;
  error?: string;
}

export interface AiToolStep {
  tool: string;
  summary: string;
  matchedRows?: number;
}

export type AiProposedAction =
  | { type: "open_machine"; label: string; machineKey: string }
  | {
      type: "allocate_clusters";
      label: string;
      duAn: string;
      cumChiTiet: string;
      clusters: ClusterTab[];
    }
  | { type: "navigate_view"; label: string; route: string }
  | {
      type: "send_telegram_report";
      label: string;
      target: "ketca" | "baotri" | "slicing";
      summaryText?: string;
    };

export interface AiAgentTrace {
  toolSteps: AiToolStep[];
  formulas: AiFormulaStep[];
  proposedActions: AiProposedAction[];
}

export interface AiAgentDataset {
  bootstrap: Awaited<ReturnType<typeof buildFactoryBootstrap>>;
  allRuns: PrintRun[];
  allInventoryRows: string[][];
}

// ---------- Safe Recursive-Descent Math Parser (No eval / new Function) ----------

type MathToken =
  | { kind: "num"; value: number }
  | { kind: "id"; value: string }
  | { kind: "op"; value: string }
  | { kind: "paren"; value: "(" | ")" }
  | { kind: "comma" };

function tokenizeMath(expr: string): MathToken[] {
  const tokens: MathToken[] = [];
  let i = 0;
  const n = expr.length;
  while (i < n) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let end = i + 1;
      while (end < n && ((expr[end] >= "0" && expr[end] <= "9") || expr[end] === ".")) {
        end++;
      }
      const num = Number(expr.slice(i, end));
      if (!Number.isFinite(num)) {
        throw new Error(`Số không hợp lệ: "${expr.slice(i, end)}"`);
      }
      tokens.push({ kind: "num", value: num });
      i = end;
      continue;
    }
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_") {
      let end = i + 1;
      while (
        end < n &&
        ((expr[end] >= "a" && expr[end] <= "z") ||
          (expr[end] >= "A" && expr[end] <= "Z") ||
          (expr[end] >= "0" && expr[end] <= "9") ||
          expr[end] === "_")
      ) {
        end++;
      }
      tokens.push({ kind: "id", value: expr.slice(i, end) });
      i = end;
      continue;
    }
    if ("+-*/%^".includes(ch)) {
      tokens.push({ kind: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push({ kind: "paren", value: ch });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ kind: "comma" });
      i++;
      continue;
    }
    throw new Error(`Ký tự không hợp lệ trong công thức: "${ch}"`);
  }
  return tokens;
}

function formatFormulaNumber(val: number): string {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
}

function buildSubstitutedExpression(
  expr: string,
  vars: Record<string, number>
): string {
  return expr.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b(?!\s*\()/g, (full) => {
    if (Object.prototype.hasOwnProperty.call(vars, full)) {
      const v = vars[full];
      return Number.isFinite(v) ? formatFormulaNumber(v) : full;
    }
    return full;
  });
}

export function evaluateMathExpression(
  expression: string,
  vars: Record<string, number> = {}
): { value: number | null; substituted: string; error?: string } {
  const expr = String(expression || "").trim();
  const substituted = buildSubstitutedExpression(expr, vars);
  if (!expr) {
    return { value: null, substituted, error: "Công thức trống" };
  }

  let tokens: MathToken[];
  try {
    tokens = tokenizeMath(expr);
  } catch (err) {
    return {
      value: null,
      substituted,
      error: err instanceof Error ? err.message : "Lỗi phân tích công thức",
    };
  }
  if (tokens.length === 0) {
    return { value: null, substituted, error: "Công thức trống" };
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const applyBuiltin = (fn: string, args: number[]): number => {
    const name = fn.toLowerCase();
    switch (name) {
      case "round": {
        if (args.length < 1 || args.length > 2) {
          throw new Error("round(x, digits) cần 1-2 tham số");
        }
        const digits = args.length === 2 ? Math.max(0, Math.min(6, Math.round(args[1]))) : 2;
        const factor = 10 ** digits;
        return Math.round((args[0] + Number.EPSILON) * factor) / factor;
      }
      case "ceil":
        if (args.length !== 1) throw new Error("ceil(x) cần 1 tham số");
        return Math.ceil(args[0]);
      case "floor":
        if (args.length !== 1) throw new Error("floor(x) cần 1 tham số");
        return Math.floor(args[0]);
      case "abs":
        if (args.length !== 1) throw new Error("abs(x) cần 1 tham số");
        return Math.abs(args[0]);
      case "sqrt":
        if (args.length !== 1 || args[0] < 0) {
          throw new Error("sqrt(x) yêu cầu x >= 0");
        }
        return Math.sqrt(args[0]);
      case "min":
        if (args.length === 0) throw new Error("min(...) cần ít nhất 1 tham số");
        return Math.min(...args);
      case "max":
        if (args.length === 0) throw new Error("max(...) cần ít nhất 1 tham số");
        return Math.max(...args);
      case "pct":
        if (args.length !== 2) throw new Error("pct(part, whole) cần 2 tham số");
        return args[1] === 0 ? 0 : (args[0] / args[1]) * 100;
      default:
        throw new Error(`Hàm không được hỗ trợ: ${fn}`);
    }
  };

  const parseExpr = (): number => parseAddSub();

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (true) {
      const tk = peek();
      if (tk?.kind === "op" && (tk.value === "+" || tk.value === "-")) {
        consume();
        const right = parseMulDiv();
        left = tk.value === "+" ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parsePower();
    while (true) {
      const tk = peek();
      if (
        tk?.kind === "op" &&
        (tk.value === "*" || tk.value === "/" || tk.value === "%")
      ) {
        consume();
        const right = parsePower();
        if ((tk.value === "/" || tk.value === "%") && right === 0) {
          throw new Error("Chia cho 0");
        }
        if (tk.value === "*") left *= right;
        else if (tk.value === "/") left /= right;
        else left %= right;
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    const tk = peek();
    if (tk?.kind === "op" && tk.value === "^") {
      consume();
      const exp = parsePower(); // right-associative
      return base ** exp;
    }
    return base;
  };

  const parseUnary = (): number => {
    const tk = peek();
    if (tk?.kind === "op" && (tk.value === "+" || tk.value === "-")) {
      consume();
      const inner = parseUnary();
      return tk.value === "-" ? -inner : inner;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tk = peek();
    if (!tk) throw new Error("Biểu thức kết thúc đột ngột");
    if (tk.kind === "num") {
      consume();
      return tk.value;
    }
    if (tk.kind === "paren" && tk.value === "(") {
      consume();
      const val = parseExpr();
      const close = consume();
      if (!close || close.kind !== "paren" || close.value !== ")") {
        throw new Error("Thiếu dấu đóng ngoặc ')'");
      }
      return val;
    }
    if (tk.kind === "id") {
      consume();
      const next = peek();
      if (next?.kind === "paren" && next.value === "(") {
        consume();
        const args: number[] = [];
        const afterOpen = peek();
        if (!(afterOpen?.kind === "paren" && afterOpen.value === ")")) {
          args.push(parseExpr());
          while (peek()?.kind === "comma") {
            consume();
            args.push(parseExpr());
          }
        }
        const close = consume();
        if (!close || close.kind !== "paren" || close.value !== ")") {
          throw new Error(`Thiếu dấu ')' cho hàm ${tk.value}`);
        }
        return applyBuiltin(tk.value, args);
      }
      if (!Object.prototype.hasOwnProperty.call(vars, tk.value)) {
        throw new Error(`Biến chưa khai báo: ${tk.value}`);
      }
      const v = Number(vars[tk.value]);
      if (!Number.isFinite(v)) {
        throw new Error(`Giá trị biến ${tk.value} không hợp lệ`);
      }
      return v;
    }
    throw new Error("Cú pháp công thức không hợp lệ");
  };

  try {
    const res = parseExpr();
    if (pos < tokens.length) {
      throw new Error("Dư token ở cuối công thức");
    }
    if (!Number.isFinite(res)) {
      return { value: null, substituted, error: "Kết quả không xác định" };
    }
    return {
      value: Math.round((res + Number.EPSILON) * 10000) / 10000,
      substituted,
    };
  } catch (err) {
    return {
      value: null,
      substituted,
      error: err instanceof Error ? err.message : "Lỗi tính toán",
    };
  }
}

// ---------- Date & Filter Helpers ----------

function parseDdMmYyyyUtcMs(raw: string | undefined): number {
  const m = String(raw || "")
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return 0;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  let yyyy = Number(m[3]);
  if (yyyy < 100) yyyy += 2000;
  if (!dd || !mm || mm > 12 || dd > 31) return 0;
  return Date.UTC(yyyy, mm - 1, dd);
}

function shiftWorkDateStr(baseWorkDate: string, deltaDays: number): string {
  const m = baseWorkDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return baseWorkDate;
  return shiftCalendarDateByDays(Number(m[1]), Number(m[2]), Number(m[3]), deltaDays);
}

interface QueryFilters {
  lastNDays?: number;
  workDateFrom?: string;
  workDateTo?: string;
  shift?: string;
  cluster?: string;
  duAn?: string;
  cumChiTiet?: string;
  tenMay?: string;
  nhanVien?: string;
  trangThai?: string;
  nhomLoi?: string;
  loaiPhieu?: string;
}

function normStr(s: string | undefined): string {
  return String(s || "").trim().toLowerCase();
}

function matchesSub(haystack: string | undefined, needle: string | undefined): boolean {
  const n = normStr(needle);
  if (!n) return true;
  return normStr(haystack).includes(n);
}

function buildDateWindow(
  filters: QueryFilters,
  currentWorkDate: string
): { fromMs: number; toMs: number } {
  let fromMs = filters.workDateFrom ? parseDdMmYyyyUtcMs(filters.workDateFrom) : 0;
  const toMs = filters.workDateTo ? parseDdMmYyyyUtcMs(filters.workDateTo) : 0;
  if (!fromMs && typeof filters.lastNDays === "number" && filters.lastNDays > 0) {
    const startStr = shiftWorkDateStr(currentWorkDate, -(Math.floor(filters.lastNDays) - 1));
    fromMs = parseDdMmYyyyUtcMs(startStr);
  }
  return { fromMs, toMs };
}

function inDateWindow(
  dateStr: string | undefined,
  win: { fromMs: number; toMs: number }
): boolean {
  if (!win.fromMs && !win.toMs) return true;
  const ms = parseDdMmYyyyUtcMs(dateStr);
  if (!ms) return false;
  if (win.fromMs && ms < win.fromMs) return false;
  if (win.toMs && ms > win.toMs) return false;
  return true;
}

function safePct(part: number, whole: number): number {
  return whole > 0 ? Math.round(((part * 100) / whole) * 10) / 10 : 0;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// ---------- Gemini Function Declarations ----------

export const AI_TOOL_DECLARATIONS = [
  {
    name: "get_factory_overview",
    description:
      "Lấy bức tranh tổng quan xưởng VinAlpha ngay thời điểm hiện tại: ngày sản xuất (07:00→07:00), ca hiện tại, số máy theo trạng thái, tồn kho vật tư & nhựa, tổng quan dự án, danh sách tượng chưa gán cụm máy, số mẫu chờ bàn giao / chờ cắt.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "query_and_aggregate",
    description:
      "Truy vấn, lọc và gom nhóm (GROUP BY) dữ liệu thật trên bất kỳ bảng nào của xưởng để tính tổng hợp chính xác (năng suất theo nhân viên, theo máy, theo ca, theo cụm, theo ngày SX, tỷ lệ lỗi, tiến độ file dự án, thời gian sửa lỗi, xuất/nhập/lắp nhựa kho).",
    parameters: {
      type: "OBJECT",
      properties: {
        table: {
          type: "STRING",
          enum: [
            "print_runs",
            "project_files",
            "machine_errors",
            "inventory_tx",
            "plastic_balances",
            "machines",
            "daily_reports",
          ],
          description: "Bảng dữ liệu cần phân tích",
        },
        groupBy: {
          type: "ARRAY",
          items: { type: "STRING" },
          description:
            "Các chiều gom nhóm, ví dụ: ['nhanVien'], ['cluster'], ['shift'], ['workDate'], ['workDate','shift'], ['duAn'], ['cumChiTiet'], ['tenMay'], ['nhomLoi'], ['tinhTrangLoi'], ['trangThai'], ['loaiPhieu'], ['ktvKhacPhuc'], hoặc [] để tính tổng chung.",
        },
        filters: {
          type: "OBJECT",
          description: "Bộ lọc tuỳ chọn",
          properties: {
            lastNDays: { type: "NUMBER", description: "Lấy N ngày sản xuất gần nhất (VD: 1 = hôm nay, 7 = 7 ngày)" },
            workDateFrom: { type: "STRING", description: "Từ ngày dd/mm/yyyy" },
            workDateTo: { type: "STRING", description: "Đến ngày dd/mm/yyyy" },
            shift: { type: "STRING", description: "Ca 1, Ca 2 hoặc Ca 3" },
            cluster: { type: "STRING", description: "Cụm A, Cụm B, Cụm C, Cụm D, Cụm E hoặc IEMAI" },
            duAn: { type: "STRING", description: "Tên dự án (khớp gần đúng)" },
            cumChiTiet: { type: "STRING", description: "Tên tượng / cụm chi tiết" },
            tenMay: { type: "STRING", description: "Tên máy (VD: A05, D35)" },
            nhanVien: { type: "STRING", description: "Tên hoặc mã nhân viên" },
            trangThai: { type: "STRING", description: "Trạng thái (Đang in, Hoàn thành, Chờ bàn giao, Lỗi, Rảnh...)" },
            nhomLoi: { type: "STRING", description: "Nhóm lỗi" },
            loaiPhieu: { type: "STRING", description: "Loại phiếu kho" },
          },
        },
        sortBy: { type: "STRING", description: "Tên trường số liệu để sắp xếp (mặc định sắp giảm dần theo chỉ số chính)" },
        sortDir: { type: "STRING", enum: ["desc", "asc"] },
        limit: { type: "NUMBER", description: "Số nhóm tối đa trả về (1..50, mặc định 20)" },
      },
      required: ["table"],
    },
  },
  {
    name: "inspect_detailed_rows",
    description:
      "Xem danh sách từng dòng chi tiết mới nhất (tối đa 25 dòng) sau khi lọc từ print_runs, project_files, machine_errors, inventory_tx, allocations, handover, slicing hoặc reprints.",
    parameters: {
      type: "OBJECT",
      properties: {
        table: {
          type: "STRING",
          enum: [
            "print_runs",
            "project_files",
            "machine_errors",
            "inventory_tx",
            "allocations",
            "handover",
            "slicing",
            "reprints",
          ],
        },
        filters: {
          type: "OBJECT",
          properties: {
            lastNDays: { type: "NUMBER" },
            workDateFrom: { type: "STRING" },
            workDateTo: { type: "STRING" },
            shift: { type: "STRING" },
            cluster: { type: "STRING" },
            duAn: { type: "STRING" },
            cumChiTiet: { type: "STRING" },
            tenMay: { type: "STRING" },
            nhanVien: { type: "STRING" },
            trangThai: { type: "STRING" },
            nhomLoi: { type: "STRING" },
            loaiPhieu: { type: "STRING" },
          },
        },
        limit: { type: "NUMBER" },
      },
      required: ["table"],
    },
  },
  {
    name: "calculate_formulas",
    description:
      "Chạy công thức toán học xác định trên các biến số liệu thật vừa lấy được (hỗ trợ +, -, *, /, %, ^, round(x,d), ceil, floor, abs, min, max, sqrt, pct(part,whole)). Công thức sau có thể dùng tên biến của công thức trước. Tất cả công thức sẽ hiển thị minh bạch cho người dùng kiểm chứng.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING", description: "Tiêu đề nhóm phép tính" },
        variables: {
          type: "OBJECT",
          description: "Từ điển tên_biến -> giá trị số (number) lấy từ dữ liệu thật",
        },
        formulas: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              name: { type: "STRING", description: "Tên biến kết quả (không dấu, không khoảng trắng, VD: ty_le_loi)" },
              label: { type: "STRING", description: "Nhãn tiếng Việt dễ hiểu (VD: Tỷ lệ lỗi theo khối lượng)" },
              expression: { type: "STRING", description: "Biểu thức toán, VD: round(pct(kl_loi, kl_tong), 2)" },
              unit: { type: "STRING", description: "Đơn vị kết quả (%, Kg, ngày, máy, lần/máy...)" },
            },
            required: ["name", "label", "expression"],
          },
        },
      },
      required: ["variables", "formulas"],
    },
  },
  {
    name: "simulate_what_if",
    description:
      "Mô phỏng kịch bản tiến độ & nhu cầu nhựa theo số máy dự kiến huy động hoặc số ngày mục tiêu cho một Dự án hoặc Cụm tượng, tự động tính và xuất công thức kiểm chứng.",
    parameters: {
      type: "OBJECT",
      properties: {
        duAn: { type: "STRING", description: "Tên dự án cần mô phỏng (để trống = toàn bộ dự án đang còn file)" },
        cumChiTiet: { type: "STRING", description: "Tên tượng cụ thể nếu muốn mô phỏng riêng tượng đó" },
        targetMachines: { type: "NUMBER", description: "Số máy giả định cùng chạy song song" },
        targetDays: { type: "NUMBER", description: "Số ngày mục tiêu muốn hoàn thành để tính ngược số máy cần huy động" },
        assumedWastePct: { type: "NUMBER", description: "Tỷ lệ hao hụt/lỗi giả định (%), nếu bỏ trống dùng tỷ lệ lỗi lịch sử thật" },
      },
    },
  },
  {
    name: "propose_system_action",
    description:
      "Đề xuất nút thao tác trực tiếp ngay dưới câu trả lời để người dùng bấm thực thi trên hệ thống: mở máy, gán cụm máy cho tượng chưa phân bổ, mở màn hình chức năng, hoặc gửi báo cáo lên nhóm Telegram.",
    parameters: {
      type: "OBJECT",
      properties: {
        actionType: {
          type: "STRING",
          enum: ["open_machine", "allocate_clusters", "navigate_view", "send_telegram_report"],
        },
        label: { type: "STRING", description: "Nhãn ngắn trên nút bấm tiếng Việt" },
        machineKey: { type: "STRING", description: "Tên hoặc mã máy khi actionType=open_machine (VD: Máy A05 hoặc A05)" },
        duAn: { type: "STRING", description: "Tên dự án khi actionType=allocate_clusters" },
        cumChiTiet: { type: "STRING", description: "Tên tượng khi actionType=allocate_clusters" },
        clusters: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "Danh sách cụm máy cho allocate_clusters: Cụm A, Cụm B, Cụm C, Cụm D, Cụm E, IEMAI",
        },
        route: {
          type: "STRING",
          description:
            "Đích chuyển trang khi actionType=navigate_view: clusters, handover, slicing, errors, search, projects, allocations, unallocated, reports, report_projects, report_errors, stock, inventory_tx",
        },
        telegramTarget: {
          type: "STRING",
          enum: ["ketca", "baotri", "slicing"],
          description: "Nhóm Telegram nhận báo cáo khi actionType=send_telegram_report",
        },
        summaryText: { type: "STRING", description: "Nội dung tóm tắt gợi ý gửi Telegram" },
      },
      required: ["actionType", "label"],
    },
  },
];

// ---------- Normalized Row Helpers ----------

interface NormalizedInvTx {
  id: string;
  ngay: string;
  gio: string;
  workDate: string;
  shift: ShiftName;
  loaiPhieu: string;
  maVt: string;
  soLuong: number;
  duAn: string;
  nguoiLap: string;
  ghiChu: string;
}

function parseAllInventoryTx(rows: string[][]): NormalizedInvTx[] {
  const out: NormalizedInvTx[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    const rawNgay = (r[1] || "").trim();
    const m = /^(\d{1,2}\/\d{1,2}\/\d{2,4})/.exec(rawNgay);
    const ngay = m ? m[1] : rawNgay;
    const gio = (r[2] || "").trim();
    const resolved = resolveWorkDayAndShift({ date: ngay, time: gio });
    out.push({
      id: (r[0] || "").trim(),
      ngay,
      gio,
      workDate: resolved.workDate || ngay,
      shift: resolved.shift,
      loaiPhieu: (r[3] || "").trim(),
      maVt: (r[4] || "").trim(),
      soLuong: parseViNumber(r[5]),
      duAn: (r[8] || "").trim(),
      nguoiLap: (r[11] || "").trim(),
      ghiChu: (r[13] || "").trim(),
    });
  }
  return out;
}

function getRunWorkDayShift(r: PrintRun): { workDate: string; shift: ShiftName } {
  return resolveWorkDayAndShift({
    updatedAt: r.capNhatLuc,
    date: r.ngay,
    time: r.gio,
    fallbackCa: r.ca,
  });
}

// ---------- Tool Executor ----------

const VALID_NAV_ROUTES = new Set([
  "dashboard",
  "clusters",
  "handover",
  "reprint",
  "slicing",
  "errors",
  "search",
  "projects",
  "allocations",
  "unallocated",
  "map",
  "running",
  "reports",
  "report_projects",
  "report_errors",
  "stock",
  "inventory_tx",
]);

export function executeAiTool(
  name: string,
  rawArgs: unknown,
  dataset: AiAgentDataset,
  trace: AiAgentTrace
): Record<string, unknown> {
  const args =
    rawArgs && typeof rawArgs === "object"
      ? (rawArgs as Record<string, unknown>)
      : {};
  const { bootstrap, allRuns, allInventoryRows } = dataset;
  const vnNow = getVnNowParts();

  if (name === "get_factory_overview") {
    const allocSet = new Set(
      bootstrap.allocations.map((a) => `${a.duAn} | ${a.cumChiTiet}`)
    );
    const unallocatedStatues: Array<{ duAn: string; cumChiTiet: string; fileCount: number }> = [];
    const seenUn = new Set<string>();
    for (const pf of bootstrap.projectFiles) {
      if (!pf.duAn || !pf.cumChiTiet) continue;
      const k = `${pf.duAn} | ${pf.cumChiTiet}`;
      if (allocSet.has(k) || seenUn.has(k)) continue;
      seenUn.add(k);
      const fc = bootstrap.projectFiles.filter(
        (x) => x.duAn === pf.duAn && x.cumChiTiet === pf.cumChiTiet && Boolean(x.tenFile)
      ).length;
      unallocatedStatues.push({ duAn: pf.duAn, cumChiTiet: pf.cumChiTiet, fileCount: fc });
    }

    const workDates = allRuns
      .map((r) => getRunWorkDayShift(r).workDate)
      .filter(Boolean)
      .sort((a, b) => parseDdMmYyyyUtcMs(a) - parseDdMmYyyyUtcMs(b));

    trace.toolSteps.push({
      tool: "get_factory_overview",
      summary: `Tổng quan xưởng lúc ${vnNow.dateTimeStr} (Ngày SX ${vnNow.workDateStr})`,
      matchedRows: bootstrap.machines.length,
    });

    return {
      nowVn: vnNow.dateTimeStr,
      currentWorkDate: vnNow.workDateStr,
      currentShift: vnNow.shift,
      workdayRule: "Ngày SX tính 07:00 sáng hôm trước → 07:00 sáng hôm sau; Ca 1 (07:00–16:00), Ca 2 (15:00–23:30), Ca 3 (23:00–07:00)",
      dataCoverage: {
        earliestWorkDate: workDates[0] || "",
        latestWorkDate: workDates[workDates.length - 1] || "",
        totalPrintRuns: allRuns.length,
        totalProjectRows: bootstrap.projectFiles.length,
        totalInventoryTx: Math.max(0, allInventoryRows.length - 1),
      },
      machineCounts: bootstrap.stats.machineCounts,
      factoryFileTotals: bootstrap.stats.factoryFileTotals,
      openErrorsCount: bootstrap.stats.openErrorsCount,
      handoverWaitingCount: bootstrap.handoverItems.length,
      slicingWaitingCount: bootstrap.slicingItems.length,
      reprintCount: bootstrap.stats.reprintCount,
      materials: bootstrap.materials,
      projectPlasticPools: bootstrap.projectPlasticPools,
      projectsSummary: bootstrap.stats.projects.map((p) => ({
        duAn: p.duAn,
        totalFiles: p.totalFiles,
        htFiles: p.htFiles,
        bgFiles: p.bgFiles,
        ingFiles: p.ingFiles,
        waitFiles: p.waitFiles,
        pctHtFile: p.pctHtFile,
        mauLoi: p.mauLoi,
        pctLoiDA: p.pctLoiDA,
        klDatBgKg: p.klDatBgKg,
        klLoiKg: p.klLoiKg,
        nhuaCapKg: p.nhuaCapKg,
        nhuaConKg: p.nhuaConKg,
      })),
      unallocatedStatuesCount: unallocatedStatues.length,
      unallocatedStatues: unallocatedStatues.slice(0, 15),
    };
  }

  if (name === "query_and_aggregate") {
    const table = String(args.table || "print_runs");
    const groupBy = Array.isArray(args.groupBy)
      ? args.groupBy.map((x) => String(x))
      : [];
    const filters = (
      args.filters && typeof args.filters === "object" ? args.filters : {}
    ) as QueryFilters;
    const sortBy = String(args.sortBy || "");
    const sortDir = args.sortDir === "asc" ? 1 : -1;
    const limit = Math.max(1, Math.min(50, Number(args.limit || 20)));
    const dateWin = buildDateWindow(filters, vnNow.workDateStr);

    if (table === "print_runs") {
      const matched = allRuns.filter((r) => {
        const ws = getRunWorkDayShift(r);
        if (!inDateWindow(ws.workDate, dateWin)) return false;
        if (filters.shift && normStr(ws.shift) !== normStr(filters.shift)) return false;
        if (filters.cluster && normStr(r.tab) !== normStr(filters.cluster)) return false;
        if (!matchesSub(r.duAn, filters.duAn)) return false;
        if (!matchesSub(r.cumChiTiet, filters.cumChiTiet)) return false;
        if (!matchesSub(r.tenMay, filters.tenMay)) return false;
        if (
          filters.nhanVien &&
          !matchesSub(r.tenNv, filters.nhanVien) &&
          !matchesSub(r.nvCapNhat, filters.nhanVien) &&
          !matchesSub(r.maNv, filters.nhanVien)
        ) {
          return false;
        }
        if (filters.trangThai && normStr(r.trangThai) !== normStr(filters.trangThai)) {
          return false;
        }
        if (!matchesSub(r.nhomLoi, filters.nhomLoi)) return false;
        return true;
      });

      const goodSet = new Set(["Hoàn thành", "Đạt", "Chờ bàn giao"]);
      const errSet = new Set(["Lỗi", "Không đạt"]);
      const grouped = new Map<string, { dims: Record<string, string>; runs: PrintRun[] }>();

      for (const r of matched) {
        const ws = getRunWorkDayShift(r);
        const dims: Record<string, string> = {};
        for (const dim of groupBy) {
          if (dim === "nhanVien") dims.nhanVien = r.tenNv || "(Chưa rõ NV)";
          else if (dim === "nvCapNhat") dims.nvCapNhat = r.nvCapNhat || r.tenNv || "(Chưa rõ)";
          else if (dim === "cluster" || dim === "tab") dims[dim] = r.tab;
          else if (dim === "shift" || dim === "ca") dims[dim] = ws.shift;
          else if (dim === "workDate" || dim === "ngay") dims[dim] = ws.workDate;
          else if (dim === "duAn") dims.duAn = r.duAn || "(Không rõ DA)";
          else if (dim === "cumChiTiet") dims.cumChiTiet = r.cumChiTiet || "(Không rõ tượng)";
          else if (dim === "tenMay") dims.tenMay = r.tenMay;
          else if (dim === "nhomLoi") dims.nhomLoi = r.nhomLoi || "Không lỗi";
          else if (dim === "tinhTrangLoi") dims.tinhTrangLoi = r.tinhTrangLoi || "—";
          else if (dim === "trangThai") dims.trangThai = r.trangThai;
        }
        const key = groupBy.length === 0 ? "ALL" : JSON.stringify(dims);
        const entry = grouped.get(key) || { dims, runs: [] };
        entry.runs.push(r);
        grouped.set(key, entry);
      }

      const summarizeBucket = (dims: Record<string, string>, list: PrintRun[]) => {
        const goodRuns = list.filter((x) => goodSet.has(x.trangThai));
        const errorRuns = list.filter((x) => errSet.has(x.trangThai));
        const printingRuns = list.filter((x) => x.trangThai === "Đang in");
        const outcomeCount = goodRuns.length + errorRuns.length;
        const goodKg = goodRuns.reduce((s, x) => s + x.klTongGram, 0) / 1000;
        const errorKg = errorRuns.reduce((s, x) => s + x.klTongGram, 0) / 1000;
        const totalKg = goodKg + errorKg;
        const uniqueMachines = new Set(list.map((x) => x.tenMay).filter(Boolean)).size;
        return {
          ...dims,
          totalRuns: list.length,
          outcomeRuns: outcomeCount,
          goodRuns: goodRuns.length,
          errorRuns: errorRuns.length,
          printingRuns: printingRuns.length,
          goodKg: round2(goodKg),
          errorKg: round2(errorKg),
          totalKg: round2(totalKg),
          avgGoodGram:
            goodRuns.length > 0 ? Math.round((goodKg * 1000) / goodRuns.length) : 0,
          errorRateByRunPct: safePct(errorRuns.length, outcomeCount),
          wasteKgPct: totalKg > 0 ? round2((errorKg * 100) / totalKg) : 0,
          uniqueMachines,
          kgPerMachine: uniqueMachines > 0 ? round2(goodKg / uniqueMachines) : 0,
        };
      };

      const rows = Array.from(grouped.values()).map((g) => summarizeBucket(g.dims, g.runs));
      const sortField = sortBy || (rows[0] && "goodKg" in rows[0] ? "goodKg" : "totalRuns");
      rows.sort((a, b) => {
        const av = Number((a as Record<string, unknown>)[sortField] ?? 0);
        const bv = Number((b as Record<string, unknown>)[sortField] ?? 0);
        return (av - bv) * sortDir;
      });

      const grandTotals = summarizeBucket({ scope: "TỔNG CỘNG" }, matched);
      trace.toolSteps.push({
        tool: "query_and_aggregate(print_runs)",
        summary: `Phân tích ${matched.length} lượt in${groupBy.length ? ` theo [${groupBy.join(", ")}]` : ""}`,
        matchedRows: matched.length,
      });

      return { table, matchedRows: matched.length, groupCount: rows.length, rows: rows.slice(0, limit), grandTotals };
    }

    if (table === "project_files") {
      const matched = bootstrap.projectFiles.filter((pf) => {
        if (!matchesSub(pf.duAn, filters.duAn)) return false;
        if (!matchesSub(pf.cumChiTiet, filters.cumChiTiet)) return false;
        if (!matchesSub(pf.mayIn, filters.tenMay)) return false;
        if (!matchesSub(pf.nvCat, filters.nhanVien) && !matchesSub(pf.nguoiTao, filters.nhanVien)) {
          return false;
        }
        if (filters.trangThai && normStr(pf.trangThai) !== normStr(filters.trangThai)) return false;
        return true;
      });

      const grouped = new Map<string, { dims: Record<string, string>; files: typeof matched }>();
      for (const pf of matched) {
        const dims: Record<string, string> = {};
        for (const dim of groupBy) {
          if (dim === "duAn") dims.duAn = pf.duAn || "—";
          else if (dim === "cumChiTiet") dims.cumChiTiet = pf.cumChiTiet || "—";
          else if (dim === "trangThai") dims.trangThai = pf.trangThai || "—";
          else if (dim === "ngayGiaoHang") dims.ngayGiaoHang = pf.ngayGiaoHang || "Chưa gán";
          else if (dim === "nvCat") dims.nvCat = pf.nvCat || "—";
        }
        const key = groupBy.length === 0 ? "ALL" : JSON.stringify(dims);
        const e = grouped.get(key) || { dims, files: [] };
        e.files.push(pf);
        grouped.set(key, e);
      }

      const summarizePf = (dims: Record<string, string>, list: typeof matched) => {
        const real = list.filter((x) => Boolean(x.tenFile));
        const ht = real.filter((x) => x.trangThai === "Hoàn thành").length;
        const bg = real.filter((x) => x.trangThai === "Chờ bàn giao").length;
        const ing = real.filter((x) => x.trangThai === "Đang in").length;
        const slicing = real.filter((x) => x.trangThai === "Chờ cắt").length;
        const waiting = Math.max(0, real.length - ht - bg - ing);
        const emptyShells = list.filter((x) => !x.tenFile).length;
        const totalSliceKg = round2(
          real.reduce((s, f) => s + (f.klSliceGram || 0), 0) / 1000
        );
        const deadlines = list
          .map((x) => x.ngayGiaoHang)
          .filter(Boolean)
          .sort((a, b) => parseDdMmYyyyUtcMs(a) - parseDdMmYyyyUtcMs(b));
        return {
          ...dims,
          totalFiles: real.length,
          htFiles: ht,
          bgFiles: bg,
          printingFiles: ing,
          slicingFiles: slicing,
          waitingFiles: waiting,
          emptyShellStatues: emptyShells,
          totalSliceKg,
          completionPct: safePct(ht, real.length),
          donePrintPct: safePct(ht + bg, real.length),
          earliestDeadline: deadlines[0] || "",
        };
      };

      const rows = Array.from(grouped.values()).map((g) => summarizePf(g.dims, g.files));
      const sortField = sortBy || "totalFiles";
      rows.sort((a, b) => {
        const av = Number((a as Record<string, unknown>)[sortField] ?? 0);
        const bv = Number((b as Record<string, unknown>)[sortField] ?? 0);
        return (av - bv) * sortDir;
      });

      trace.toolSteps.push({
        tool: "query_and_aggregate(project_files)",
        summary: `Phân tích ${matched.length} dòng Dự án`,
        matchedRows: matched.length,
      });

      return {
        table,
        matchedRows: matched.length,
        rows: rows.slice(0, limit),
        grandTotals: summarizePf({ scope: "TỔNG CỘNG" }, matched),
      };
    }

    if (table === "machine_errors") {
      const matched = bootstrap.errorItems.filter((er) => {
        const ws = resolveWorkDayAndShift({ date: er.ngay, time: er.gio, fallbackCa: er.ca });
        if (!inDateWindow(ws.workDate, dateWin)) return false;
        if (filters.shift && normStr(ws.shift) !== normStr(filters.shift)) return false;
        if (filters.cluster && normStr(er.cum) !== normStr(filters.cluster)) return false;
        if (!matchesSub(er.duAn, filters.duAn)) return false;
        if (!matchesSub(er.tenMay, filters.tenMay)) return false;
        if (
          filters.nhanVien &&
          !matchesSub(er.nhanVien, filters.nhanVien) &&
          !matchesSub(er.ktvKhacPhuc, filters.nhanVien)
        ) {
          return false;
        }
        if (filters.trangThai && normStr(er.trangThaiXuLy) !== normStr(filters.trangThai)) {
          return false;
        }
        if (!matchesSub(er.moTaLoi, filters.nhomLoi)) return false;
        return true;
      });

      const grouped = new Map<string, { dims: Record<string, string>; list: typeof matched }>();
      for (const er of matched) {
        const ws = resolveWorkDayAndShift({ date: er.ngay, time: er.gio, fallbackCa: er.ca });
        const dims: Record<string, string> = {};
        for (const dim of groupBy) {
          if (dim === "cluster" || dim === "cum") dims[dim] = er.cum;
          else if (dim === "tenMay") dims.tenMay = er.tenMay;
          else if (dim === "shift") dims.shift = ws.shift;
          else if (dim === "workDate") dims.workDate = ws.workDate;
          else if (dim === "ktvKhacPhuc") dims.ktvKhacPhuc = er.ktvKhacPhuc || "(Chưa nhận)";
          else if (dim === "trangThaiXuLy" || dim === "trangThai") dims[dim] = er.trangThaiXuLy;
          else if (dim === "moTaLoi") dims.moTaLoi = er.moTaLoi;
        }
        const key = groupBy.length === 0 ? "ALL" : JSON.stringify(dims);
        const e = grouped.get(key) || { dims, list: [] };
        e.list.push(er);
        grouped.set(key, e);
      }

      const summarizeErr = (dims: Record<string, string>, list: typeof matched) => {
        const openCount = list.filter(
          (x) => !RESOLVED_ERROR_STATES.has(x.trangThaiXuLy) && x.trangThaiXuLy !== "Đang sửa"
        ).length;
        const fixingCount = list.filter((x) => x.trangThaiXuLy === "Đang sửa").length;
        const resolvedList = list.filter((x) => RESOLVED_ERROR_STATES.has(x.trangThaiXuLy));
        const repairMins: number[] = [];
        for (const x of resolvedList) {
          const sMs = parseDateTimeMs(`${x.ngay} ${x.gio}`);
          const eMs = parseDateTimeMs(x.hoanTatLuc);
          if (sMs > 0 && eMs > sMs && eMs - sMs < 14 * 86400 * 1000) {
            repairMins.push((eMs - sMs) / 60000);
          }
        }
        const avgRepairMinutes =
          repairMins.length > 0
            ? Math.round(repairMins.reduce((a, b) => a + b, 0) / repairMins.length)
            : null;
        return {
          ...dims,
          totalTickets: list.length,
          openTickets: openCount,
          fixingTickets: fixingCount,
          resolvedTickets: resolvedList.length,
          avgRepairMinutes,
        };
      };

      const rows = Array.from(grouped.values()).map((g) => summarizeErr(g.dims, g.list));
      const sortField = sortBy || "totalTickets";
      rows.sort((a, b) => {
        const av = Number((a as Record<string, unknown>)[sortField] ?? 0);
        const bv = Number((b as Record<string, unknown>)[sortField] ?? 0);
        return (av - bv) * sortDir;
      });

      trace.toolSteps.push({
        tool: "query_and_aggregate(machine_errors)",
        summary: `Phân tích ${matched.length} phiếu sự cố máy`,
        matchedRows: matched.length,
      });

      return {
        table,
        matchedRows: matched.length,
        rows: rows.slice(0, limit),
        grandTotals: summarizeErr({ scope: "TỔNG CỘNG" }, matched),
      };
    }

    if (table === "inventory_tx") {
      const allTx = parseAllInventoryTx(allInventoryRows);
      const matched = allTx.filter((tx) => {
        if (!inDateWindow(tx.workDate, dateWin)) return false;
        if (filters.shift && normStr(tx.shift) !== normStr(filters.shift)) return false;
        if (!matchesSub(tx.duAn, filters.duAn) && !matchesSub(tx.ghiChu, filters.duAn)) {
          return false;
        }
        if (!matchesSub(tx.ghiChu, filters.cumChiTiet) && !matchesSub(tx.ghiChu, filters.tenMay)) {
          return false;
        }
        if (!matchesSub(tx.nguoiLap, filters.nhanVien)) return false;
        if (!matchesSub(tx.loaiPhieu, filters.loaiPhieu)) return false;
        return true;
      });

      const grouped = new Map<string, { dims: Record<string, string>; list: NormalizedInvTx[] }>();
      for (const tx of matched) {
        const dims: Record<string, string> = {};
        for (const dim of groupBy) {
          if (dim === "loaiPhieu") dims.loaiPhieu = tx.loaiPhieu;
          else if (dim === "maVt") dims.maVt = tx.maVt || "(Cuộn lắp máy)";
          else if (dim === "duAn") dims.duAn = tx.duAn || "—";
          else if (dim === "nguoiLap" || dim === "nhanVien") dims[dim] = tx.nguoiLap || "—";
          else if (dim === "workDate") dims.workDate = tx.workDate;
          else if (dim === "shift") dims.shift = tx.shift;
        }
        const key = groupBy.length === 0 ? "ALL" : JSON.stringify(dims);
        const e = grouped.get(key) || { dims, list: [] };
        e.list.push(tx);
        grouped.set(key, e);
      }

      const summarizeTx = (dims: Record<string, string>, list: NormalizedInvTx[]) => {
        let totalQty = 0;
        let inflowKg = 0;
        let outflowKg = 0;
        let mountedKg = 0;
        let allocatedToClusterKg = 0;
        for (const x of list) {
          totalQty += x.soLuong;
          if (INFLOW_TYPES.has(x.loaiPhieu)) inflowKg += x.soLuong;
          if (OUTFLOW_TYPES.has(x.loaiPhieu)) outflowKg += x.soLuong;
          if (x.loaiPhieu === "Lấy nhựa lắp máy") mountedKg += x.soLuong;
          if (x.loaiPhieu === "Chia nhựa cho Cụm") allocatedToClusterKg += x.soLuong;
        }
        return {
          ...dims,
          txCount: list.length,
          totalQty: round2(totalQty),
          inflowKg: round2(inflowKg),
          outflowKg: round2(outflowKg),
          mountedKg: round2(mountedKg),
          allocatedToClusterKg: round2(allocatedToClusterKg),
        };
      };

      const rows = Array.from(grouped.values()).map((g) => summarizeTx(g.dims, g.list));
      const sortField = sortBy || "totalQty";
      rows.sort((a, b) => {
        const av = Number((a as Record<string, unknown>)[sortField] ?? 0);
        const bv = Number((b as Record<string, unknown>)[sortField] ?? 0);
        return (av - bv) * sortDir;
      });

      trace.toolSteps.push({
        tool: "query_and_aggregate(inventory_tx)",
        summary: `Phân tích ${matched.length} phiếu Biến động Kho`,
        matchedRows: matched.length,
      });

      return {
        table,
        matchedRows: matched.length,
        rows: rows.slice(0, limit),
        grandTotals: summarizeTx({ scope: "TỔNG CỘNG" }, matched),
      };
    }

    if (table === "plastic_balances") {
      const matched = bootstrap.clusterPlasticBalances.filter((b) => {
        if (!matchesSub(b.duAn, filters.duAn)) return false;
        if (!matchesSub(b.cumChiTiet, filters.cumChiTiet)) return false;
        return true;
      });
      const totals = {
        allocatedKg: round2(matched.reduce((s, x) => s + x.allocatedKg, 0)),
        mountedKg: round2(matched.reduce((s, x) => s + x.mountedKg, 0)),
        usedGoodKg: round2(matched.reduce((s, x) => s + x.usedGoodKg, 0)),
        usedErrorKg: round2(matched.reduce((s, x) => s + x.usedErrorKg, 0)),
        remainingKg: round2(matched.reduce((s, x) => s + x.remainingKg, 0)),
        remainingByWeighKg: round2(matched.reduce((s, x) => s + x.remainingByWeighKg, 0)),
      };
      trace.toolSteps.push({
        tool: "query_and_aggregate(plastic_balances)",
        summary: `Kiểm tra định mức nhựa ${matched.length} cụm tượng`,
        matchedRows: matched.length,
      });
      return { table, matchedRows: matched.length, rows: matched.slice(0, limit), grandTotals: totals };
    }

    if (table === "machines") {
      const matched = bootstrap.machines.filter((m) => {
        if (filters.cluster && normStr(m.cum) !== normStr(filters.cluster)) return false;
        if (!matchesSub(m.tenMay, filters.tenMay)) return false;
        if (filters.trangThai && normStr(m.status) !== normStr(filters.trangThai)) return false;
        return true;
      });
      const rows = matched.map((m) => ({
        tenMay: m.tenMay,
        cum: m.cum,
        status: m.status,
        totalRuns: m.totalRuns,
        errorRuns: m.errorRuns,
        errorRatePct: safePct(m.errorRuns, m.totalRuns),
        activeFile: m.activeRuns[0]?.tenFile || "",
        activeOperator: m.activeRuns[0]?.tenNv || "",
      }));
      const sortField = sortBy || "errorRatePct";
      rows.sort((a, b) => {
        const av = Number((a as Record<string, unknown>)[sortField] ?? 0);
        const bv = Number((b as Record<string, unknown>)[sortField] ?? 0);
        return (av - bv) * sortDir;
      });
      trace.toolSteps.push({
        tool: "query_and_aggregate(machines)",
        summary: `Quét ${matched.length} máy in`,
        matchedRows: matched.length,
      });
      return { table, matchedRows: matched.length, rows: rows.slice(0, limit) };
    }

    // daily_reports
    const matchedDays = bootstrap.dailyReports.filter((d) => inDateWindow(d.ngay, dateWin));
    trace.toolSteps.push({
      tool: "query_and_aggregate(daily_reports)",
      summary: `Đọc báo cáo ${matchedDays.length} ngày sản xuất`,
      matchedRows: matchedDays.length,
    });
    return {
      table,
      matchedRows: matchedDays.length,
      rows: matchedDays.slice(0, limit).map((d) => ({
        workDate: d.ngay,
        total: d.total,
        dat: d.dat,
        ht: d.ht,
        choBg: d.choBg,
        loi: d.loi,
        klDatKg: d.klDatKg,
        klLoiKg: d.klLoiKg,
        klTongKg: d.klTongKg,
        pctDat: d.pctDat,
        pctLoiKg: d.pctLoiKg,
        shifts: d.shifts.map((s) => ({
          shift: s.shift,
          label: SHIFT_LABELS[s.shift as ShiftName] || s.shift,
          total: s.total,
          dat: s.dat,
          loi: s.loi,
          klDatKg: s.klDatKg,
          klLoiKg: s.klLoiKg,
          pctDat: s.pctDat,
        })),
      })),
    };
  }

  if (name === "inspect_detailed_rows") {
    const table = String(args.table || "print_runs");
    const filters = (
      args.filters && typeof args.filters === "object" ? args.filters : {}
    ) as QueryFilters;
    const limit = Math.max(1, Math.min(25, Number(args.limit || 15)));
    const dateWin = buildDateWindow(filters, vnNow.workDateStr);

    let rows: unknown[] = [];
    if (table === "print_runs") {
      rows = allRuns
        .filter((r) => {
          const ws = getRunWorkDayShift(r);
          if (!inDateWindow(ws.workDate, dateWin)) return false;
          if (filters.shift && normStr(ws.shift) !== normStr(filters.shift)) return false;
          if (filters.cluster && normStr(r.tab) !== normStr(filters.cluster)) return false;
          if (!matchesSub(r.duAn, filters.duAn)) return false;
          if (!matchesSub(r.cumChiTiet, filters.cumChiTiet)) return false;
          if (!matchesSub(r.tenMay, filters.tenMay)) return false;
          if (filters.nhanVien && !matchesSub(r.tenNv, filters.nhanVien) && !matchesSub(r.nvCapNhat, filters.nhanVien)) {
            return false;
          }
          if (filters.trangThai && normStr(r.trangThai) !== normStr(filters.trangThai)) return false;
          return true;
        })
        .slice(-limit)
        .reverse()
        .map((r) => ({
          id: r.id,
          cum: r.tab,
          tenMay: r.tenMay,
          duAn: r.duAn,
          cumChiTiet: r.cumChiTiet,
          tenFile: r.tenFile,
          trangThai: r.trangThai,
          nvIn: r.tenNv,
          batDau: `${r.ngay} ${r.gio} (${r.ca})`,
          capNhat: `${r.capNhatLuc} (${r.nvCapNhat})`,
          klGram: r.klTongGram,
          nhomLoi: r.nhomLoi,
          tinhTrangLoi: r.tinhTrangLoi,
        }));
    } else if (table === "project_files") {
      rows = bootstrap.projectFiles
        .filter((p) => {
          if (!matchesSub(p.duAn, filters.duAn)) return false;
          if (!matchesSub(p.cumChiTiet, filters.cumChiTiet)) return false;
          if (filters.trangThai && normStr(p.trangThai) !== normStr(filters.trangThai)) return false;
          return true;
        })
        .slice(0, limit);
    } else if (table === "machine_errors") {
      rows = bootstrap.errorItems
        .filter((e) => {
          if (filters.cluster && normStr(e.cum) !== normStr(filters.cluster)) return false;
          if (!matchesSub(e.tenMay, filters.tenMay)) return false;
          if (filters.trangThai && normStr(e.trangThaiXuLy) !== normStr(filters.trangThai)) return false;
          return true;
        })
        .slice(0, limit);
    } else if (table === "inventory_tx") {
      rows = parseAllInventoryTx(allInventoryRows)
        .filter((tx) => {
          if (!inDateWindow(tx.workDate, dateWin)) return false;
          if (!matchesSub(tx.duAn, filters.duAn)) return false;
          if (!matchesSub(tx.loaiPhieu, filters.loaiPhieu)) return false;
          if (!matchesSub(tx.nguoiLap, filters.nhanVien)) return false;
          return true;
        })
        .slice(-limit)
        .reverse();
    } else if (table === "allocations") {
      rows = bootstrap.allocations
        .filter(
          (a) =>
            matchesSub(a.duAn, filters.duAn) &&
            matchesSub(a.cumChiTiet, filters.cumChiTiet)
        )
        .slice(0, limit);
    } else if (table === "handover") {
      rows = bootstrap.handoverItems
        .filter((h) => matchesSub(h.duAn, filters.duAn))
        .slice(0, limit);
    } else if (table === "slicing") {
      rows = bootstrap.slicingItems
        .filter((s) => matchesSub(s.duAn, filters.duAn))
        .slice(0, limit);
    } else if (table === "reprints") {
      rows = bootstrap.reprintRequests
        .filter((r) => matchesSub(r.duAn, filters.duAn))
        .slice(0, limit);
    }

    trace.toolSteps.push({
      tool: `inspect_detailed_rows(${table})`,
      summary: `Đọc ${rows.length} dòng chi tiết từ ${table}`,
      matchedRows: rows.length,
    });
    return { table, count: rows.length, rows };
  }

  if (name === "calculate_formulas") {
    const rawVars =
      args.variables && typeof args.variables === "object"
        ? (args.variables as Record<string, unknown>)
        : {};
    const workingVars: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawVars)) {
      const num = Number(v);
      if (Number.isFinite(num)) workingVars[k] = num;
    }

    const formulaDefs = Array.isArray(args.formulas) ? args.formulas : [];
    const results: AiFormulaStep[] = [];
    for (const item of formulaDefs) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const varName = String(obj.name || "").trim();
      const label = String(obj.label || varName).trim();
      const expression = String(obj.expression || "").trim();
      const unit = obj.unit ? String(obj.unit).trim() : undefined;
      if (!expression) continue;

      const evaluated = evaluateMathExpression(expression, workingVars);
      const step: AiFormulaStep = {
        name: varName || `kq_${results.length + 1}`,
        label,
        expression,
        substituted: evaluated.substituted,
        value: evaluated.value,
        ...(unit ? { unit } : {}),
        ...(evaluated.error ? { error: evaluated.error } : {}),
      };
      results.push(step);
      trace.formulas.push(step);
      if (varName && evaluated.value !== null && Number.isFinite(evaluated.value)) {
        workingVars[varName] = evaluated.value;
      }
    }

    trace.toolSteps.push({
      tool: "calculate_formulas",
      summary: `Tính ${results.length} công thức${args.title ? `: ${String(args.title)}` : ""}`,
      matchedRows: results.length,
    });

    return { ok: true, results, finalVariables: workingVars };
  }

  if (name === "simulate_what_if") {
    const duAnFilter = String(args.duAn || "").trim();
    const cumFilter = String(args.cumChiTiet || "").trim();

    const targetFiles = bootstrap.projectFiles.filter((p) => {
      if (!p.tenFile || p.trangThai === "Yêu cầu dự án" || p.trangThai === "Cắt chờ in") {
        return false;
      }
      if (duAnFilter && !matchesSub(p.duAn, duAnFilter)) return false;
      if (cumFilter && !matchesSub(p.cumChiTiet, cumFilter)) return false;
      return true;
    });

    const totalFiles = targetFiles.length;
    const htFiles = targetFiles.filter((p) => p.trangThai === "Hoàn thành").length;
    const bgFiles = targetFiles.filter((p) => p.trangThai === "Chờ bàn giao").length;
    const remainingFiles = Math.max(0, totalFiles - htFiles - bgFiles);

    const histRuns = allRuns.filter((r) => {
      if (duAnFilter && !matchesSub(r.duAn, duAnFilter)) return false;
      if (cumFilter && !matchesSub(r.cumChiTiet, cumFilter)) return false;
      return true;
    });
    const goodRuns = histRuns.filter((r) =>
      ["Đạt", "Hoàn thành", "Chờ bàn giao"].includes(r.trangThai)
    );
    const errRuns = histRuns.filter((r) => ["Lỗi", "Không đạt"].includes(r.trangThai));
    const goodKg = goodRuns.reduce((s, x) => s + x.klTongGram, 0) / 1000;
    const errKg = errRuns.reduce((s, x) => s + x.klTongGram, 0) / 1000;

    const avgGoodKgPerFile = goodRuns.length > 0 ? round2(goodKg / goodRuns.length) : 0.75;
    const histWastePct =
      goodKg + errKg > 0 ? round2((errKg * 100) / (goodKg + errKg)) : 8;
    const wastePct =
      typeof args.assumedWastePct === "number" && Number.isFinite(args.assumedWastePct)
        ? Math.max(0, Math.min(80, args.assumedWastePct))
        : histWastePct;

    const activePrintingNow = targetFiles.filter((p) => p.trangThai === "Đang in").length;
    const targetMachines = Math.max(
      1,
      Number(args.targetMachines || activePrintingNow || Math.max(1, bootstrap.stats.machineCounts.printing))
    );
    const activeDays = Math.max(
      1,
      new Set(goodRuns.map((r) => getRunWorkDayShift(r).workDate).filter(Boolean)).size
    );
    const uniqueHistMachines = Math.max(
      1,
      new Set(histRuns.map((r) => r.tenMay).filter(Boolean)).size
    );
    const filesPerMachinePerDay =
      goodRuns.length > 0
        ? Math.max(0.5, round2(goodRuns.length / (activeDays * uniqueHistMachines)))
        : 1.5;

    const simVars: Record<string, number> = {
      file_con_lai: remainingFiles,
      so_may_chay: targetMachines,
      file_moi_may_ngay: filesPerMachinePerDay,
      kg_tb_moi_file: avgGoodKgPerFile,
      ty_le_hao_hut_pct: wastePct,
    };

    const simFormulas: Array<{ name: string; label: string; expression: string; unit: string }> = [
      {
        name: "so_ngay_du_kien",
        label: `Thời gian in hết ${remainingFiles} file còn lại với ${targetMachines} máy`,
        expression: "ceil((file_con_lai / (so_may_chay * file_moi_may_ngay)) * 10) / 10",
        unit: "ngày",
      },
      {
        name: "nhua_chuan_kg",
        label: "Nhựa tịnh ước cần cho phần còn lại",
        expression: "round(file_con_lai * kg_tb_moi_file, 2)",
        unit: "Kg",
      },
      {
        name: "tong_nhua_can_kg",
        label: `Tổng nhựa dự kiến (kể cả ${wastePct}% hao hụt/lỗi)`,
        expression: "round(nhua_chuan_kg * (1 + ty_le_hao_hut_pct / 100), 2)",
        unit: "Kg",
      },
    ];

    if (typeof args.targetDays === "number" && args.targetDays > 0) {
      simVars.so_ngay_muc_tieu = args.targetDays;
      simFormulas.push({
        name: "so_may_can_huy_dong",
        label: `Số máy cần huy động để xong trong ${args.targetDays} ngày`,
        expression: "ceil(file_con_lai / (so_ngay_muc_tieu * file_moi_may_ngay))",
        unit: "máy",
      });
    }

    const totalWarehousePlasticKg = round2(
      bootstrap.materials
        .filter((m) => m.maVt.startsWith("NHUA-"))
        .reduce((s, m) => s + m.tonSoSach, 0)
    );
    simVars.ton_kho_nhua_kg = totalWarehousePlasticKg;
    simFormulas.push({
      name: "chenh_lech_kho_kg",
      label: "Chênh lệch tồn kho nhựa tổng sau khi trừ phần cần thêm",
      expression: "round(ton_kho_nhua_kg - tong_nhua_can_kg, 2)",
      unit: "Kg",
    });

    const evalOut = executeAiTool(
      "calculate_formulas",
      {
        title: `Mô phỏng ${duAnFilter || "toàn xưởng"}${cumFilter ? ` / ${cumFilter}` : ""}`,
        variables: simVars,
        formulas: simFormulas,
      },
      dataset,
      trace
    );

    return {
      scope: duAnFilter || "Toàn xưởng",
      cumChiTiet: cumFilter || "Tất cả",
      totalFiles,
      htFiles,
      bgFiles,
      remainingFiles,
      activePrintingNow,
      targetMachines,
      filesPerMachinePerDay,
      avgGoodKgPerFile,
      wastePct,
      totalWarehousePlasticKg,
      calculated: evalOut.results,
    };
  }

  if (name === "propose_system_action") {
    const actionType = String(args.actionType || "");
    const label = String(args.label || "").trim();
    if (!label || trace.proposedActions.length >= 4) {
      return { ok: false, reason: "Thiếu nhãn hoặc đã đủ số nút thao tác tối đa" };
    }

    let action: AiProposedAction | null = null;
    if (actionType === "open_machine") {
      const key = String(args.machineKey || "").trim();
      const found = bootstrap.machines.find(
        (m) =>
          normStr(m.tenMay) === normStr(key) ||
          normStr(m.qrCode) === normStr(key) ||
          normStr(m.id) === normStr(key)
      );
      if (found) {
        action = { type: "open_machine", label, machineKey: found.tenMay };
      }
    } else if (actionType === "allocate_clusters") {
      const duAn = String(args.duAn || "").trim();
      const cumChiTiet = String(args.cumChiTiet || "").trim();
      const clusters = (Array.isArray(args.clusters) ? args.clusters : [])
        .map((x) => String(x).trim())
        .filter((c): c is ClusterTab => CLUSTER_TABS.includes(c as ClusterTab));
      if (duAn && cumChiTiet && clusters.length > 0) {
        action = { type: "allocate_clusters", label, duAn, cumChiTiet, clusters };
      }
    } else if (actionType === "navigate_view") {
      const route = String(args.route || "").trim();
      if (VALID_NAV_ROUTES.has(route)) {
        action = { type: "navigate_view", label, route };
      }
    } else if (actionType === "send_telegram_report") {
      const tgt = String(args.telegramTarget || "ketca");
      const target: "ketca" | "baotri" | "slicing" =
        tgt === "baotri" ? "baotri" : tgt === "slicing" ? "slicing" : "ketca";
      action = {
        type: "send_telegram_report",
        label,
        target,
        summaryText: args.summaryText ? String(args.summaryText) : undefined,
      };
    }

    if (!action) {
      return { ok: false, reason: "Tham số thao tác không khớp thực tế trong hệ thống" };
    }
    const sig = JSON.stringify(action);
    if (!trace.proposedActions.some((a) => JSON.stringify(a) === sig)) {
      trace.proposedActions.push(action);
    }
    return { ok: true, added: action };
  }

  return { error: `Tool không tồn tại: ${name}` };
}

// ---------- Deterministic Deep Fallback (When Gemini API is Unavailable) ----------

export function runLocalDeepFallback(
  question: string,
  dataset: AiAgentDataset
): { answer: string; trace: AiAgentTrace } {
  const trace: AiAgentTrace = { toolSteps: [], formulas: [], proposedActions: [] };
  const q = question.toLowerCase();

  if (/nhân viên|năng suất|ai in|người in|top/.test(q)) {
    const res = executeAiTool(
      "query_and_aggregate",
      { table: "print_runs", groupBy: ["nhanVien"], sortBy: "goodKg", limit: 10 },
      dataset,
      trace
    ) as {
      matchedRows: number;
      rows: Array<{
        nhanVien: string;
        totalRuns: number;
        goodRuns: number;
        errorRuns: number;
        goodKg: number;
        errorRateByRunPct: number;
      }>;
      grandTotals: { goodKg: number; errorKg: number; totalKg: number; errorRateByRunPct: number };
    };
    executeAiTool(
      "calculate_formulas",
      {
        title: "Hiệu suất tổng thể nhân sự",
        variables: {
          kl_dat_kg: res.grandTotals.goodKg,
          kl_tong_kg: res.grandTotals.totalKg,
          ty_le_loi_pct: res.grandTotals.errorRateByRunPct,
        },
        formulas: [
          {
            name: "ty_le_dat_kg_pct",
            label: "Tỷ lệ đạt theo khối lượng",
            expression: "round(pct(kl_dat_kg, kl_tong_kg), 2)",
            unit: "%",
          },
        ],
      },
      dataset,
      trace
    );
    const lines = res.rows.map(
      (r, idx) =>
        `- **#${idx + 1} ${r.nhanVien}**: ${r.goodKg} Kg đạt (${r.goodRuns} đạt / ${r.errorRuns} lỗi, tỷ lệ lỗi ${r.errorRateByRunPct}%)`
    );
    return {
      trace,
      answer: `**Tổng hợp năng suất theo Nhân viên (${res.matchedRows} lượt in):**\n${lines.join("\n")}\n\n**Tổng xưởng:** ${res.grandTotals.goodKg} Kg đạt / ${res.grandTotals.totalKg} Kg tổng.`,
    };
  }

  if (/nhựa|tồn kho|cuộn|hao hụt/.test(q)) {
    const overview = executeAiTool("get_factory_overview", {}, dataset, trace) as {
      materials: Array<{ maVt: string; tenVt: string; tonSoSach: number; donVi: string; sapHet: boolean }>;
    };
    const plasticRes = executeAiTool(
      "query_and_aggregate",
      { table: "plastic_balances", limit: 10 },
      dataset,
      trace
    ) as {
      grandTotals: { allocatedKg: number; mountedKg: number; remainingKg: number; usedErrorKg: number };
    };
    const plasticStockKg = overview.materials
      .filter((m) => m.maVt.startsWith("NHUA-"))
      .reduce((s, m) => s + m.tonSoSach, 0);
    executeAiTool(
      "calculate_formulas",
      {
        title: "Cân đối nhựa kho & cụm tượng",
        variables: {
          ton_kho_nhua_kg: round2(plasticStockKg),
          nhua_da_cap_kg: plasticRes.grandTotals.allocatedKg,
          nhua_da_lap_kg: plasticRes.grandTotals.mountedKg,
          nhua_hong_kg: plasticRes.grandTotals.usedErrorKg,
        },
        formulas: [
          {
            name: "con_chua_lap_kg",
            label: "Nhựa các cụm đã chia nhưng chưa lắp máy",
            expression: "round(nhua_da_cap_kg - nhua_da_lap_kg, 2)",
            unit: "Kg",
          },
          {
            name: "ty_le_lap_may_pct",
            label: "Tỷ lệ đã lấy nhựa lắp máy / đã chia",
            expression: "round(pct(nhua_da_lap_kg, nhua_da_cap_kg), 2)",
            unit: "%",
          },
        ],
      },
      dataset,
      trace
    );
    const matLines = overview.materials
      .filter((m) => m.maVt.startsWith("NHUA-"))
      .map((m) => `- **${m.maVt}** (${m.tenVt}): **${m.tonSoSach} ${m.donVi}**${m.sapHet ? " ⚠️ Sắp hết" : ""}`);
    return {
      trace,
      answer: `**Tồn kho Nhựa hiện tại:**\n${matLines.join("\n")}\n\n**Nhựa theo cụm tượng:** Đã chia ${plasticRes.grandTotals.allocatedKg} Kg • Đã lắp máy ${plasticRes.grandTotals.mountedKg} Kg • Còn chưa lắp ${plasticRes.grandTotals.remainingKg} Kg • Hỏng ${plasticRes.grandTotals.usedErrorKg} Kg.`,
    };
  }

  if (/mô phỏng|máy cần|dự báo|trễ|tiến độ|dự án/.test(q)) {
    const sim = executeAiTool("simulate_what_if", { targetDays: 3 }, dataset, trace) as {
      totalFiles: number;
      htFiles: number;
      remainingFiles: number;
      targetMachines: number;
      filesPerMachinePerDay: number;
    };
    return {
      trace,
      answer: `**Phân tích tiến độ & mô phỏng năng lực toàn xưởng:**\n- Tổng file: **${sim.totalFiles}** (Hoàn thành **${sim.htFiles}**, còn lại **${sim.remainingFiles}** file).\n- Năng suất lịch sử bình quân: **${sim.filesPerMachinePerDay} file/máy/ngày** (đang giả định **${sim.targetMachines} máy** chạy song song).\n- Xem chi tiết công thức tính thời gian, số máy cần huy động và cân đối nhựa kho trong bảng công thức bên trên.`,
    };
  }

  // Default: overview + 3-shift + cluster summary with formula
  const overview = executeAiTool("get_factory_overview", {}, dataset, trace) as {
    currentWorkDate: string;
    currentShift: string;
    machineCounts: { total: number; printing: number; idle: number; error: number; maintenance: number };
    handoverWaitingCount: number;
    slicingWaitingCount: number;
  };
  const shiftAgg = executeAiTool(
    "query_and_aggregate",
    { table: "print_runs", groupBy: ["shift"] },
    dataset,
    trace
  ) as {
    rows: Array<{ shift: string; totalRuns: number; errorRuns: number; goodKg: number; errorKg: number; errorRateByRunPct: number }>;
    grandTotals: { goodRuns: number; errorRuns: number; outcomeRuns: number; goodKg: number; errorKg: number; totalKg: number };
  };
  executeAiTool(
    "calculate_formulas",
    {
      title: "Hiệu suất vận hành & Chất lượng",
      variables: {
        may_dang_in: overview.machineCounts.printing,
        tong_may: overview.machineCounts.total,
        kl_dat_kg: shiftAgg.grandTotals.goodKg,
        kl_loi_kg: shiftAgg.grandTotals.errorKg,
        kl_tong_kg: shiftAgg.grandTotals.totalKg,
      },
      formulas: [
        {
          name: "hieu_suat_may_pct",
          label: "Tỷ lệ máy đang in / tổng máy",
          expression: "round(pct(may_dang_in, tong_may), 2)",
          unit: "%",
        },
        {
          name: "ty_le_hao_hut_kg_pct",
          label: "Tỷ lệ hao hụt theo khối lượng",
          expression: "round(pct(kl_loi_kg, kl_tong_kg), 2)",
          unit: "%",
        },
      ],
    },
    dataset,
    trace
  );

  const shiftLines = shiftAgg.rows.map(
    (s) => `- **${s.shift}**: Đạt ${s.goodKg} Kg • Lỗi ${s.errorKg} Kg (${s.errorRuns}/${s.totalRuns} mẫu, ${s.errorRateByRunPct}%)`
  );
  return {
    trace,
    answer: `**Báo cáo nhanh Ngày SX ${overview.currentWorkDate} (${overview.currentShift}):**\n- **Máy in (${overview.machineCounts.total}):** Đang in **${overview.machineCounts.printing}** | Rảnh **${overview.machineCounts.idle}** | Lỗi **${overview.machineCounts.error}** | Bảo trì **${overview.machineCounts.maintenance}**.\n- **Điểm nghẽn chờ xử lý:** Chờ bàn giao **${overview.handoverWaitingCount}** mẫu • Chờ cắt **${overview.slicingWaitingCount}** file.\n\n**Tổng hợp 3 Ca:**\n${shiftLines.join("\n")}`,
  };
}
