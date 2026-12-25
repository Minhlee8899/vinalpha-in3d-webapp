export const READY_TO_PRINT_FAULT_SUGGESTIONS = [
  "Lệch bước / Trượt bước",
  "Thiếu support / Gãy support",
  "Bong bàn / Tuột mẫu",
  "Tách lớp / Tách nhựa",
  "Hết nhựa / Gãy sợi nhựa",
  "Mất điện / Đứng máy giữa chừng",
] as const;

export const HARDWARE_REPAIR_FAULT_SUGGESTIONS = [
  "Tắc đầu phun / Tắc nhựa",
  "Kẹt nhựa cụm đùn",
  "Gãy bánh răng đùn",
  "Lỗi trục X / Y / Z",
  "Lỗi nhiệt đầu phun / Bàn nhiệt",
  "Lỗi Main / MCU / Màn hình",
  "Đứt / Trùng dây đai (curoa)",
  "Hỏng quạt / Cảm biến bàn",
] as const;

export type FaultCategory = "hardware_repair" | "ready_to_print";
export type FaultConfidence = "high" | "medium" | "low";
export type FaultSource = "rule" | "learned" | "gemini" | "group_default";
export type LearnedRuleSource = "operator" | "history" | "gemini";

export interface LearnedFaultRule {
  key: string;
  sampleText: string;
  needsHardwareRepair: boolean;
  hardwareVotes: number;
  resumeVotes: number;
  source: LearnedRuleSource;
  reason: string;
  updatedAt?: string;
}

export interface FaultClassification {
  needsHardwareRepair: boolean;
  category: FaultCategory;
  confidence: FaultConfidence;
  source: FaultSource;
  reason: string;
}

export interface HistoricalErrorLike {
  moTaLoi: string;
  bienPhapSua?: string;
  trangThaiXuLy?: string;
}

export function normalizeFaultKey(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/\bhãy\s+sp\b/g, "gãy support")
    .replace(/\bhãy\s+support\b/g, "gãy support")
    .replace(/\bsp\b/g, "support")
    .replace(/[.,;:!?/\\|()[\]{}'"]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const HARDWARE_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /bánh\s*răng|extruder\s*gear|hành\s*tinh/, label: "Bánh răng đùn" },
  { re: /cụm\s*đùn|cụm\s*máy\s*đùn|bộ\s*đẩy\s*nhựa|extruder/, label: "Cụm đùn nhựa" },
  { re: /kẹt\s*nhựa|tắc\s*đầu\s*phun|tắc\s*nhựa|tắc\s*béc|nghẹt|rò\s*nhựa|thông\s*tắc/, label: "Tắc / kẹt nhựa đầu phun" },
  { re: /lỗi\s*đầu\s*in|hỏng\s*đầu\s*in|đầu\s*phun\s*hỏng|hỏng\s*béc|hotend/, label: "Đầu in / hotend" },
  { re: /feed\s*kém|mòn\s*nhựa\s*(?:phần\s*ren|vị\s*trí\s*tiếp\s*xúc)|mòn\s*bánh\s*răng/, label: "Hao mòn cơ cấu đùn" },
  { re: /lỗi\s*trục|kẹt\s*trục|trục\s*[xyz]\b|mặt\s*bích|bạc\s*đạn|vòng\s*bi|vít\s*me|lead\s*screw/, label: "Trục cơ khí X/Y/Z" },
  { re: /dây\s*đai|curoa|belt/, label: "Dây đai / curoa" },
  { re: /mất\s*lò\s*xo|gãy\s*lò\s*xo|lò\s*xo/, label: "Linh kiện lò xo" },
  { re: /lỗi\s*home|không\s*home/, label: "Lỗi cảm biến hành trình / Home" },
  { re: /motor|động\s*cơ|stepper/, label: "Động cơ / motor" },
  { re: /lỗi\s*nhiệt|không\s*lên\s*nhiệt|quá\s*nhiệt|bàn\s*nhiệt|thermistor|gia\s*nhiệt/, label: "Nhiệt độ đầu phun / bàn nhiệt" },
  { re: /hỏng\s*quạt|quạt\s*không|thay\s*quạt|quạt\s*hotend|quạt\s*tản\s*nhiệt/, label: "Quạt tản nhiệt" },
  { re: /cảm\s*biến|bl\s*touch|endstop|công\s*tắc\s*hành\s*trình|probe/, label: "Cảm biến bàn / hành trình" },
  { re: /lỗi\s*main|hỏng\s*main|mainboard|main\s*extruder|\bmcu\b|bo\s*mạch|hỏng\s*mạch/, label: "Bo mạch Main / MCU" },
  { re: /lỗi\s*màn|hỏng\s*màn|treo\s*màn|cảm\s*ứng|màn\s*hình/, label: "Màn hình / cảm ứng" },
  { re: /hỏng\s*nguồn|lỗi\s*nguồn|chập|cháy|khói|đứt\s*dây|lỏng\s*dây|mất\s*kết\s*nối/, label: "Nguồn / dây điện" },
  { re: /bị\s*đơ|lag\s*máy|máy\s*bị\s*lag/, label: "Lỗi treo / đơ phần cứng máy" },
];

const READY_TO_PRINT_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /lệch\s*bước|trượt\s*bước|nhầm\s*bước|nhảy\s*bước|lệch\s*lớp|lệch\s*mẫu/, label: "Lệch bước / trượt bước" },
  { re: /support|cây\s*chống|gãy\s*sp|thiếu\s*sp|hãy\s*sp/, label: "Lỗi support / cây chống" },
  { re: /bong\s*bàn|tuột\s*mẫu|tróc\s*bàn|đổ\s*mẫu|rơi\s*mẫu|cong\s*vênh|co\s*nhựa|co\s*rút/, label: "Bong bàn / cong vênh mẫu" },
  { re: /tách\s*lớp|tách\s*nhựa|hở\s*lớp|nứt\s*lớp|thiếu\s*nhựa\s*do\s*file/, label: "Tách lớp / lỗi bề mặt mẫu" },
  { re: /hết\s*nhựa|gãy\s*sợi|đứt\s*sợi|rối\s*nhựa|rối\s*cuộn|tụt\s*nhựa/, label: "Hết / đứt sợi nhựa" },
  { re: /mất\s*điện|cúp\s*điện|đứng\s*máy\s*giữa\s*chừng|dừng\s*máy|dừng\s*hoạt\s*động/, label: "Mất điện / dừng giữa chừng" },
  { re: /gcode|thông\s*số\s*cắt|sai\s*kích\s*thước|sai\s*chiều\s*cao|do\s*file/, label: "Lỗi file / thông số cắt" },
  { re: /xơ\s*nhựa|kéo\s*tơ|stringing|ghi\s*nhầm|bấm\s*nhầm|nhầm\s*file/, label: "Lỗi vận hành / hoàn thiện mẫu" },
];

const RESOLUTION_HARDWARE_RE =
  /thay\s+(?:bánh\s*răng|đầu\s*phun|béc|quạt|main|mcu|cảm\s*biến|mặt\s*bích|lò\s*xo|dây\s*đai|curoa|hotend|màn|nguồn|motor|động\s*cơ|thermistor|thế)|thông\s*tắc|thông\s*nhựa|thông\s*đầu|gỡ\s*nhựa\s*kẹt|xử\s*lý\s*kẹt\s*nhựa|căng\s*dây|curoa|dây\s*đai|hàn\s*mạch|thay\s*linh\s*kiện|sửa\s*main|sửa\s*mcu|sửa\s*cụm\s*đùn/;

const RESOLUTION_RESUME_RE =
  /home\s*all|cân\s*(?:lại\s*)?bàn|căn\s*chỉnh\s*bàn|vệ\s*sinh\s*bàn|chạy\s*lại|in\s*lại|cắt\s*file|vẫn\s*tiếp\s*tục\s*vận\s*hành|chạy\s*(?:đc|được)|(?:ko|không)\s*sửa|xác\s*định\s*sai|khởi\s*động\s*lại|restart|reset\s*máy|load\s*nhựa|calib|chạy\s*cân\s*bàn/;

const IGNORED_HISTORY_DESCRIPTIONS = new Set([
  "chưa vận hành",
  "bảo dưỡng định kỳ",
  "bảo trì",
  "bảo trì máy",
  "bảo trì định kỳ",
  "bảo trì định kỳ / kiểm tra",
  "bảo trì / bảo dưỡng định kỳ",
  "lỗi",
  "lỗi máy",
  "máy lỗi",
  "hỏng",
  "hỏng máy",
  "đang chờ sửa chữa",
  "chờ sửa chữa",
  "đang sửa chữa",
  "chờ sửa",
  "đang sửa",
]);

function detectHardwareKeyword(normalized: string): string | null {
  for (const item of HARDWARE_PATTERNS) {
    if (item.re.test(normalized)) return item.label;
  }
  return null;
}

function detectReadyKeyword(normalized: string): string | null {
  for (const item of READY_TO_PRINT_PATTERNS) {
    if (item.re.test(normalized)) return item.label;
  }
  return null;
}

export function inferResolutionIsHardware(bienPhapSua: string): boolean | null {
  const norm = normalizeFaultKey(bienPhapSua);
  if (!norm || norm.length < 3) return null;
  if (/xử\s*lý\s*lệch\s*bước\s*trượt\s*bước\s*&?\s*kiểm\s*tra\s*cơ\s*khí|đã\s*sửa|đã\s*hoàn\s*tất\s*bảo\s*trì/.test(norm)) {
    return null;
  }
  if (RESOLUTION_HARDWARE_RE.test(norm)) return true;
  if (RESOLUTION_RESUME_RE.test(norm)) return false;
  return null;
}

export function learnRulesFromErrorHistory(
  errorRows: HistoricalErrorLike[]
): Map<string, LearnedFaultRule> {
  const stats = new Map<
    string,
    {
      sampleText: string;
      hardwareVotes: number;
      resumeVotes: number;
      totalCount: number;
    }
  >();

  for (const row of errorRows) {
    const rawDesc = String(row.moTaLoi || "").trim();
    const key = normalizeFaultKey(rawDesc);
    if (!key || key.length < 3 || IGNORED_HISTORY_DESCRIPTIONS.has(key)) continue;

    const entry = stats.get(key) || {
      sampleText: rawDesc,
      hardwareVotes: 0,
      resumeVotes: 0,
      totalCount: 0,
    };
    entry.totalCount += 1;

    const inferred = inferResolutionIsHardware(row.bienPhapSua || "");
    if (inferred === true) entry.hardwareVotes += 1;
    else if (inferred === false) entry.resumeVotes += 1;

    stats.set(key, entry);
  }

  const out = new Map<string, LearnedFaultRule>();
  for (const [key, st] of stats.entries()) {
    if (st.hardwareVotes === 0 && st.resumeVotes === 0) continue;
    const needsHardwareRepair = st.hardwareVotes >= st.resumeVotes;
    out.set(key, {
      key,
      sampleText: st.sampleText,
      needsHardwareRepair,
      hardwareVotes: st.hardwareVotes,
      resumeVotes: st.resumeVotes,
      source: "history",
      reason: needsHardwareRepair
        ? `Học từ lịch sử xưởng (${st.hardwareVotes}/${st.hardwareVotes + st.resumeVotes} lần KTV phải sửa/thay phần cứng)`
        : `Học từ lịch sử xưởng (${st.resumeVotes}/${st.hardwareVotes + st.resumeVotes} lần chỉ cân bàn/reset là chạy tiếp)`,
    });
  }
  return out;
}

function makeResult(
  needsHardwareRepair: boolean,
  confidence: FaultConfidence,
  source: FaultSource,
  reason: string
): FaultClassification {
  return {
    needsHardwareRepair,
    category: needsHardwareRepair ? "hardware_repair" : "ready_to_print",
    confidence,
    source,
    reason,
  };
}

export function classifyPrintFault(input: {
  nhomLoi?: string;
  tinhTrangLoi: string;
  chiTietKhac?: string;
  learnedRules?: ReadonlyMap<string, LearnedFaultRule>;
  historicalErrorRows?: HistoricalErrorLike[];
}): FaultClassification {
  const nhomLoi = String(input.nhomLoi || "").trim();
  const combinedText = [input.tinhTrangLoi, input.chiTietKhac]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(" ");
  const key = normalizeFaultKey(combinedText);
  const hardwareHit = detectHardwareKeyword(key);
  const readyHit = detectReadyKeyword(key);

  // 1. Operator-taught exact override (when no unexpected new hardware keyword appears)
  const exactRule = key ? input.learnedRules?.get(key) : undefined;
  if (exactRule && exactRule.source === "operator") {
    return makeResult(
      exactRule.needsHardwareRepair,
      "high",
      "learned",
      exactRule.reason || "AI đã học từ xác nhận trước đó của quản lý / vận hành"
    );
  }

  // 2. Safety-first hardware keyword rules (even on mixed descriptions like "Lệch bước, kẹt nhựa")
  if (hardwareHit) {
    return makeResult(
      true,
      "high",
      "rule",
      `Phát hiện lỗi phần cứng (${hardwareHit}) — cần KTV bảo trì kiểm tra và sửa`
    );
  }

  // 3. Explicit non-hardware error groups or known non-hardware fault keywords
  if (nhomLoi === "Lỗi do file" || nhomLoi === "Lỗi do nhân viên") {
    return makeResult(
      false,
      "high",
      "rule",
      `${nhomLoi} (không hỏng phần cứng máy) — máy có thể về Rảnh in tiếp luôn`
    );
  }
  if (readyHit) {
    return makeResult(
      false,
      "high",
      "rule",
      `Lỗi mẫu/vận hành (${readyHit}) không liên quan phần cứng — máy về Rảnh in tiếp luôn`
    );
  }

  // 4. Learned memory from sheet ("AI Học Lỗi") or live history votes
  if (exactRule) {
    return makeResult(
      exactRule.needsHardwareRepair,
      "medium",
      "learned",
      exactRule.reason
    );
  }
  if (input.historicalErrorRows && input.historicalErrorRows.length > 0 && key) {
    const historyRules = learnRulesFromErrorHistory(input.historicalErrorRows);
    const histRule = historyRules.get(key);
    if (histRule) {
      return makeResult(
        histRule.needsHardwareRepair,
        "medium",
        "learned",
        histRule.reason
      );
    }
  }

  // 5. Safe default for unknown descriptions
  if (nhomLoi === "Lỗi do máy") {
    return makeResult(
      true,
      "low",
      "group_default",
      "Chưa nhận diện rõ lỗi mới — tạm đưa vào Máy lỗi để KTV kiểm tra an toàn (có thể đổi tay nếu in tiếp được)"
    );
  }
  return makeResult(
    false,
    "low",
    "group_default",
    "Không thuộc nhóm Lỗi do máy và chưa có dấu hiệu hỏng phần cứng — máy về Rảnh in tiếp luôn"
  );
}
