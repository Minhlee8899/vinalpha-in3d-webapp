import { CLUSTER_TABS } from "./constants";
import { classifyFaultWithGemini, getAiConfig } from "./ai-gemini";
import {
  classifyPrintFault,
  learnRulesFromErrorHistory,
  normalizeFaultKey,
  type FaultClassification,
  type HistoricalErrorLike,
  type LearnedFaultRule,
  type LearnedRuleSource,
} from "./error-classifier";
import {
  appendRow,
  batchGetTabs,
  batchUpdateCells,
  ensureTabExists,
  getTabRows,
  getVnNowParts,
  MissingSheetRangeError,
  overwriteTabRows,
} from "./sheets";

export const AI_ERROR_MEMORY_TAB = "AI Học Lỗi";
const HEADERS = [
  "Khóa chuẩn hóa",
  "Mô tả lỗi",
  "Phân loại",
  "Nguồn học",
  "Lý do",
  "Số lần",
  "Cập nhật lúc",
];

const CACHE_TTL_MS = 60_000;
let memoryCache: { rules: Map<string, LearnedFaultRule>; expiresAt: number } | null = null;

function parseRuleSource(raw: string | undefined): LearnedRuleSource {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "operator") return "operator";
  if (s === "gemini") return "gemini";
  return "history";
}

function parseCategoryNeedsHardware(raw: string | undefined): boolean | null {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "hardware_repair" || s === "phần cứng" || s === "cần sửa") return true;
  if (s === "ready_to_print" || s === "rảnh luôn" || s === "in tiếp") return false;
  return null;
}

export async function loadLearnedFaultRules(
  fresh = false
): Promise<Map<string, LearnedFaultRule>> {
  if (!fresh && memoryCache && memoryCache.expiresAt > Date.now()) {
    return memoryCache.rules;
  }
  try {
    const rows = await getTabRows(AI_ERROR_MEMORY_TAB, fresh);
    const rules = new Map<string, LearnedFaultRule>();
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const key = normalizeFaultKey(r?.[0] || r?.[1] || "");
      const needsHardware = parseCategoryNeedsHardware(r?.[2]);
      if (!key || needsHardware === null) continue;
      const count = Math.max(1, Number(r?.[5] || 1) || 1);
      rules.set(key, {
        key,
        sampleText: String(r?.[1] || r?.[0] || "").trim(),
        needsHardwareRepair: needsHardware,
        hardwareVotes: needsHardware ? count : 0,
        resumeVotes: needsHardware ? 0 : count,
        source: parseRuleSource(r?.[3]),
        reason: String(r?.[4] || "").trim(),
        updatedAt: String(r?.[6] || "").trim(),
      });
    }
    memoryCache = { rules, expiresAt: Date.now() + CACHE_TTL_MS };
    return rules;
  } catch (err) {
    if (err instanceof MissingSheetRangeError && err.range === `'${AI_ERROR_MEMORY_TAB}'`) {
      const empty = new Map<string, LearnedFaultRule>();
      memoryCache = { rules: empty, expiresAt: Date.now() + CACHE_TTL_MS };
      return empty;
    }
    return memoryCache?.rules || new Map<string, LearnedFaultRule>();
  }
}

export async function recordLearnedFault(entry: {
  description: string;
  needsHardwareRepair: boolean;
  source: LearnedRuleSource;
  reason?: string;
}): Promise<void> {
  const sampleText = String(entry.description || "").trim();
  const key = normalizeFaultKey(sampleText);
  if (!key || key.length < 3) return;

  await ensureTabExists(AI_ERROR_MEMORY_TAB, HEADERS);
  const rows = await getTabRows(AI_ERROR_MEMORY_TAB, true);
  const vn = getVnNowParts();
  const category = entry.needsHardwareRepair ? "hardware_repair" : "ready_to_print";
  const reason =
    String(entry.reason || "").trim() ||
    (entry.source === "operator"
      ? entry.needsHardwareRepair
        ? "Người vận hành / quản lý xác nhận là lỗi phần cứng cần sửa"
        : "Người vận hành / quản lý xác nhận máy về Rảnh in tiếp luôn"
      : entry.needsHardwareRepair
      ? "AI phân loại lỗi phần cứng cần KTV sửa"
      : "AI phân loại không hỏng phần cứng, máy về Rảnh luôn");

  let existingIdx = -1;
  for (let i = 1; i < rows.length; i++) {
    if (normalizeFaultKey(rows[i]?.[0] || "") === key) {
      existingIdx = i;
      break;
    }
  }

  if (existingIdx >= 1) {
    const prevCount = Math.max(0, Number(rows[existingIdx]?.[5] || 0) || 0);
    await batchUpdateCells(
      [
        {
          range: `'${AI_ERROR_MEMORY_TAB}'!A${existingIdx + 1}:G${existingIdx + 1}`,
          values: [
            [
              key,
              sampleText,
              category,
              entry.source,
              reason,
              prevCount + 1,
              vn.dateTimeStr,
            ],
          ],
        },
      ],
      [AI_ERROR_MEMORY_TAB]
    );
  } else {
    await appendRow(AI_ERROR_MEMORY_TAB, [
      key,
      sampleText,
      category,
      entry.source,
      reason,
      1,
      vn.dateTimeStr,
    ]);
  }
  memoryCache = null;
}

export async function classifyFaultOnServer(params: {
  nhomLoi?: string;
  tinhTrangLoi: string;
  chiTietKhac?: string;
  historicalErrorRows?: HistoricalErrorLike[];
  persistGemini?: boolean;
}): Promise<FaultClassification> {
  const learnedRules = await loadLearnedFaultRules(false);
  const local = classifyPrintFault({
    nhomLoi: params.nhomLoi,
    tinhTrangLoi: params.tinhTrangLoi,
    chiTietKhac: params.chiTietKhac,
    learnedRules,
    historicalErrorRows: params.historicalErrorRows,
  });

  if (local.confidence !== "low") {
    return local;
  }

  const combined = [params.tinhTrangLoi, params.chiTietKhac]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(" ");
  if (!combined) return local;

  const cfg = await getAiConfig().catch(() => null);
  if (!cfg?.apiKey) {
    return local;
  }

  const examples = Array.from(learnedRules.values())
    .slice(0, 12)
    .map((r) => ({
      text: r.sampleText,
      needsHardwareRepair: r.needsHardwareRepair,
    }));

  const geminiResult = await classifyFaultWithGemini({
    nhomLoi: params.nhomLoi,
    description: combined,
    examples,
  });

  if (!geminiResult) {
    return local;
  }

  if (params.persistGemini) {
    void recordLearnedFault({
      description: combined,
      needsHardwareRepair: geminiResult.needsHardwareRepair,
      source: "gemini",
      reason: geminiResult.reason,
    }).catch(() => {});
  }

  return {
    needsHardwareRepair: geminiResult.needsHardwareRepair,
    category: geminiResult.needsHardwareRepair ? "hardware_repair" : "ready_to_print",
    confidence: "medium",
    source: "gemini",
    reason: geminiResult.reason,
  };
}

export interface AiFaultLearningSummary {
  totalPatterns: number;
  hardwareCount: number;
  readyCount: number;
  operatorCount: number;
  updatedAt: string;
  items: Array<{
    key: string;
    sampleText: string;
    needsHardwareRepair: boolean;
    source: LearnedRuleSource;
    reason: string;
    count: number;
  }>;
}

export async function getAiFaultLearningSummary(
  fresh = false
): Promise<AiFaultLearningSummary> {
  const rules = await loadLearnedFaultRules(fresh);
  const items = Array.from(rules.values())
    .map((r) => ({
      key: r.key,
      sampleText: r.sampleText,
      needsHardwareRepair: r.needsHardwareRepair,
      source: r.source,
      reason: r.reason,
      count: Math.max(1, r.hardwareVotes + r.resumeVotes),
      updatedAt: r.updatedAt || "",
    }))
    .sort((a, b) => b.count - a.count || a.sampleText.localeCompare(b.sampleText, "vi"));

  return {
    totalPatterns: items.length,
    hardwareCount: items.filter((x) => x.needsHardwareRepair).length,
    readyCount: items.filter((x) => !x.needsHardwareRepair).length,
    operatorCount: items.filter((x) => x.source === "operator").length,
    updatedAt: items.map((x) => x.updatedAt).filter(Boolean).sort().pop() || "",
    items: items.map(({ updatedAt: _u, ...rest }) => rest),
  };
}

export async function syncAiFaultLearningFromSheets(): Promise<AiFaultLearningSummary> {
  const existing = await loadLearnedFaultRules(true);
  const tabs = ["Máy lỗi", ...CLUSTER_TABS];
  const data = await batchGetTabs(tabs, "AB", true);
  const mlRows = data["Máy lỗi"] || [];

  const historicalRows: HistoricalErrorLike[] = [];
  const counts = new Map<string, { sampleText: string; nhomLoi: string; count: number }>();

  const registerSample = (desc: string, nhomLoi = "") => {
    const clean = String(desc || "").trim();
    const key = normalizeFaultKey(clean);
    if (!key || key.length < 3) return;
    if (
      /^(chưa vận hành|bảo dưỡng định kỳ|bảo trì|lỗi|lỗi máy|hỏng|chờ sửa|đang sửa|đang chờ sửa chữa|chờ sửa chữa)$/.test(
        key
      )
    ) {
      return;
    }
    const prev = counts.get(key) || { sampleText: clean, nhomLoi, count: 0 };
    prev.count += 1;
    if (!prev.nhomLoi && nhomLoi) prev.nhomLoi = nhomLoi;
    counts.set(key, prev);
  };

  for (let i = 1; i < mlRows.length; i++) {
    const r = mlRows[i];
    const id = String(r?.[0] || "").trim();
    const moTaLoi = String(r?.[10] || "").trim();
    const bienPhapSua = String(r?.[17] || "").trim();
    const isMaint =
      id.includes("-BT-") ||
      (String(r?.[8] || "").trim() === "Bảo trì" &&
        String(r?.[9] || "").trim() === "Bảo trì");
    if (isMaint || !moTaLoi) continue;
    historicalRows.push({
      moTaLoi,
      bienPhapSua,
      trangThaiXuLy: String(r?.[15] || "").trim(),
    });
    registerSample(moTaLoi, "Lỗi do máy");
  }

  for (const tab of CLUSTER_TABS) {
    const rows = data[tab] || [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const st = String(r?.[8] || "").trim();
      if (st !== "Lỗi" && st !== "Không đạt") continue;
      const nhom = String(r?.[15] || "").trim();
      const tt = String(r?.[19] || "").trim();
      const ctk = String(r?.[18] || "").trim();
      if (tt) registerSample(tt, nhom);
      else if (ctk) registerSample(ctk, nhom);
    }
  }

  const historyVotes = learnRulesFromErrorHistory(historicalRows);
  const cfg = await getAiConfig().catch(() => null);
  const vn = getVnNowParts();
  const outRows: Array<Array<string | number>> = [HEADERS];
  let geminiCalls = 0;

  // Preserve operator-taught rules first even if not seen in current snapshot
  for (const [key, rule] of existing.entries()) {
    if (rule.source === "operator" && !counts.has(key)) {
      outRows.push([
        key,
        rule.sampleText,
        rule.needsHardwareRepair ? "hardware_repair" : "ready_to_print",
        "operator",
        rule.reason,
        Math.max(1, rule.hardwareVotes + rule.resumeVotes),
        rule.updatedAt || vn.dateTimeStr,
      ]);
    }
  }

  for (const [key, info] of counts.entries()) {
    const prev = existing.get(key);
    let needsHardwareRepair: boolean;
    let source: LearnedRuleSource;
    let reason: string;

    if (prev?.source === "operator") {
      needsHardwareRepair = prev.needsHardwareRepair;
      source = "operator";
      reason = prev.reason;
    } else {
      const cls = classifyPrintFault({
        nhomLoi: info.nhomLoi,
        tinhTrangLoi: info.sampleText,
        learnedRules: historyVotes,
      });

      if (cls.confidence === "low" && cfg?.apiKey && geminiCalls < 12) {
        geminiCalls += 1;
        const gRes = await classifyFaultWithGemini({
          nhomLoi: info.nhomLoi,
          description: info.sampleText,
        });
        if (gRes) {
          needsHardwareRepair = gRes.needsHardwareRepair;
          source = "gemini";
          reason = gRes.reason;
        } else {
          needsHardwareRepair = cls.needsHardwareRepair;
          source = "history";
          reason = cls.reason;
        }
      } else {
        needsHardwareRepair = cls.needsHardwareRepair;
        source = cls.source === "learned" ? "history" : cls.source === "gemini" ? "gemini" : "history";
        reason = cls.reason;
      }
    }

    outRows.push([
      key,
      info.sampleText,
      needsHardwareRepair ? "hardware_repair" : "ready_to_print",
      source,
      reason,
      info.count,
      vn.dateTimeStr,
    ]);
  }

  await ensureTabExists(AI_ERROR_MEMORY_TAB, HEADERS);
  await overwriteTabRows(AI_ERROR_MEMORY_TAB, outRows);
  memoryCache = null;

  return getAiFaultLearningSummary(true);
}
