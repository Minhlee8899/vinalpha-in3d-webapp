import {
  ERROR_GROUPS,
  ERROR_SUGGESTIONS_DEFAULT,
  ERROR_SUGGESTIONS_FILE,
} from "./constants";
import { classifyPrintFault } from "./error-classifier";
import {
  buildDeterministicTelegramAiNote,
  buildFactoryAiSummaryPayload,
} from "./ai-analytics";
import {
  AI_TOOL_DECLARATIONS,
  executeAiTool,
  type AiAgentDataset,
  type AiAgentTrace,
} from "./ai-tools";
import {
  ensureTabExists,
  getTabRows,
  getVnNowParts,
  overwriteTabRows,
} from "./sheets";

export const AI_CONFIG_TAB = "Cấu hình AI";
export const DEFAULT_AI_MODEL = "gemini-3.5-flash-lite";

export type AiModelId =
  | "gemini-3.5-flash-lite"
  | "gemini-3.5-flash"
  | "gemini-3.8-flash";

export interface AiConfig {
  apiKey: string;
  model: AiModelId;
  enableVision: boolean;
  enableTelegramAi: boolean;
  enableVoiceAi: boolean;
  enableUiAlerts: boolean;
  source: "sheet" | "env" | "none";
  updatedAt?: string;
  updatedBy?: string;
}

const AI_CFG_TTL_MS = 60_000;
let aiCfgCache: { cfg: AiConfig; expiresAt: number } | null = null;

function normalizeModel(raw: string | undefined): AiModelId {
  const s = String(raw || "").trim();
  if (
    s === "gemini-3.5-flash-lite" ||
    s === "gemini-3.5-flash" ||
    s === "gemini-3.8-flash"
  ) {
    return s;
  }
  return DEFAULT_AI_MODEL;
}

function parseBool(val: string | undefined, fallback: boolean): boolean {
  const s = String(val ?? "").trim().toLowerCase();
  if (!s) return fallback;
  if (s === "false" || s === "0" || s === "no" || s === "off") return false;
  return true;
}

function envFallbackAiConfig(): AiConfig {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  return {
    apiKey: key,
    model: normalizeModel(process.env.GEMINI_MODEL),
    enableVision: true,
    enableTelegramAi: false,
    enableVoiceAi: true,
    enableUiAlerts: false,
    source: key ? "env" : "none",
  };
}

export async function getAiConfig(bypassCache = false): Promise<AiConfig> {
  const now = Date.now();
  if (!bypassCache && aiCfgCache && aiCfgCache.expiresAt > now) {
    return aiCfgCache.cfg;
  }

  const base = envFallbackAiConfig();
  try {
    const rows = await getTabRows(AI_CONFIG_TAB, bypassCache);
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

    const sheetKey = kv.get("API_KEY") || "";
    const apiKey = sheetKey || base.apiKey;
    const source: AiConfig["source"] = sheetKey
      ? "sheet"
      : base.apiKey
      ? "env"
      : "none";

    const cfg: AiConfig = {
      apiKey,
      model: normalizeModel(kv.get("MODEL") || base.model),
      enableVision: parseBool(kv.get("ENABLE_VISION"), base.enableVision),
      enableTelegramAi: parseBool(
        kv.get("ENABLE_TELEGRAM_AI"),
        base.enableTelegramAi
      ),
      enableVoiceAi: parseBool(kv.get("ENABLE_VOICE_AI"), base.enableVoiceAi),
      enableUiAlerts: parseBool(
        kv.get("ENABLE_UI_ALERTS"),
        base.enableUiAlerts
      ),
      source,
      updatedAt: updatedAt || undefined,
      updatedBy: updatedBy || undefined,
    };
    aiCfgCache = { cfg, expiresAt: now + AI_CFG_TTL_MS };
    return cfg;
  } catch {
    aiCfgCache = { cfg: base, expiresAt: now + 15_000 };
    return base;
  }
}

export async function saveAiConfig(
  patch: Partial<{
    apiKey: string;
    clearKey: boolean;
    model: string;
    enableVision: boolean;
    enableTelegramAi: boolean;
    enableVoiceAi: boolean;
    enableUiAlerts: boolean;
  }>,
  updatedBy: string
): Promise<AiConfig> {
  const existing = await getAiConfig(true);
  const vn = getVnNowParts();

  let sheetOnlyKey = "";
  if (existing.source === "sheet") sheetOnlyKey = existing.apiKey;

  if (patch.clearKey) {
    sheetOnlyKey = "";
  } else if (typeof patch.apiKey === "string") {
    const trimmed = patch.apiKey.trim();
    if (trimmed && !trimmed.includes("***")) {
      sheetOnlyKey = trimmed;
    }
  }

  const nextModel = normalizeModel(patch.model || existing.model);
  const nextVision =
    patch.enableVision !== undefined
      ? Boolean(patch.enableVision)
      : existing.enableVision;
  const nextTg =
    patch.enableTelegramAi !== undefined
      ? Boolean(patch.enableTelegramAi)
      : existing.enableTelegramAi;
  const nextVoice =
    patch.enableVoiceAi !== undefined
      ? Boolean(patch.enableVoiceAi)
      : existing.enableVoiceAi;
  const nextUiAlerts =
    patch.enableUiAlerts !== undefined
      ? Boolean(patch.enableUiAlerts)
      : existing.enableUiAlerts;

  await ensureTabExists(AI_CONFIG_TAB, [
    "Key",
    "Value",
    "UpdatedAt",
    "UpdatedBy",
  ]);

  await overwriteTabRows(AI_CONFIG_TAB, [
    ["Key", "Value", "UpdatedAt", "UpdatedBy"],
    ["API_KEY", sheetOnlyKey, vn.dateTimeStr, updatedBy],
    ["MODEL", nextModel, vn.dateTimeStr, updatedBy],
    ["ENABLE_VISION", String(nextVision), vn.dateTimeStr, updatedBy],
    ["ENABLE_TELEGRAM_AI", String(nextTg), vn.dateTimeStr, updatedBy],
    ["ENABLE_VOICE_AI", String(nextVoice), vn.dateTimeStr, updatedBy],
    ["ENABLE_UI_ALERTS", String(nextUiAlerts), vn.dateTimeStr, updatedBy],
  ]);

  const envKey = (process.env.GEMINI_API_KEY || "").trim();
  const effectiveKey = sheetOnlyKey || envKey;
  const cfg: AiConfig = {
    apiKey: effectiveKey,
    model: nextModel,
    enableVision: nextVision,
    enableTelegramAi: nextTg,
    enableVoiceAi: nextVoice,
    enableUiAlerts: nextUiAlerts,
    source: sheetOnlyKey ? "sheet" : envKey ? "env" : "none",
    updatedAt: vn.dateTimeStr,
    updatedBy,
  };
  aiCfgCache = { cfg, expiresAt: Date.now() + AI_CFG_TTL_MS };
  return cfg;
}

export function maskApiKey(key: string): string {
  const s = key.trim();
  if (!s) return "";
  if (s.length <= 10) return "***";
  return `${s.slice(0, 6)}***${s.slice(-4)}`;
}

function splitDataUrl(
  dataUrl: string,
  fallbackMime = "image/jpeg"
): { mimeType: string; data: string } {
  const m = /^data:([^;]+);base64,([\s\S]+)$/.exec(String(dataUrl || "").trim());
  if (m) {
    return { mimeType: m[1].trim(), data: m[2].trim() };
  }
  return { mimeType: fallbackMime, data: String(dataUrl || "").trim() };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

async function callGeminiOnce(params: {
  apiKey: string;
  model: string;
  systemInstruction?: string;
  contents: Array<{
    role?: "user" | "model";
    parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    >;
  }>;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const payload: Record<string, unknown> = {
    contents: params.contents,
    generationConfig: {
      temperature: params.temperature ?? 0.2,
      maxOutputTokens: params.maxOutputTokens ?? 1024,
      ...(params.jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };
  if (params.systemInstruction) {
    payload.systemInstruction = {
      parts: [{ text: params.systemInstruction }],
    };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(params.timeoutMs ?? 18000),
    cache: "no-store",
  });

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    error?: { message?: string; code?: number };
  };

  if (!res.ok || json.error) {
    throw new Error(
      json.error?.message || `Gemini API lỗi HTTP ${res.status}`
    );
  }

  const text =
    json.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim() || "";
  if (!text) {
    throw new Error("Gemini không trả về nội dung");
  }
  return text;
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemInstruction?: string;
  contents: Array<{
    role?: "user" | "model";
    parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    >;
  }>;
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  try {
    return await callGeminiOnce(params);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const shouldFallback =
      params.model !== DEFAULT_AI_MODEL &&
      /no longer available|not found|404|not supported/i.test(msg);
    if (shouldFallback) {
      return await callGeminiOnce({ ...params, model: DEFAULT_AI_MODEL });
    }
    throw err;
  }
}

export async function testGeminiConnection(
  overrideKey?: string,
  overrideModel?: string
): Promise<{ ok: boolean; model: string; reply: string }> {
  const cfg = await getAiConfig(true);
  const apiKey =
    overrideKey && !overrideKey.includes("***")
      ? overrideKey.trim()
      : cfg.apiKey;
  if (!apiKey) {
    throw new Error("Chưa có Gemini API Key");
  }
  const model = normalizeModel(overrideModel || cfg.model);
  const reply = await callGemini({
    apiKey,
    model,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: "Trả lời ngắn gọn bằng tiếng Việt (tối đa 10 chữ): Kết nối hệ thống xưởng VinAlpha In 3D thành công.",
          },
        ],
      },
    ],
    temperature: 0,
    maxOutputTokens: 64,
    timeoutMs: 12000,
  });
  return { ok: true, model, reply };
}

export async function analyzeScalePhoto(
  imageDataUrl: string
): Promise<{
  grams: number | null;
  confidence: "high" | "medium" | "low";
  rawReading: string;
  note: string;
}> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) throw new Error("Chưa cấu hình Gemini API Key");
  const { mimeType, data } = splitDataUrl(imageDataUrl, "image/jpeg");

  const raw = await callGemini({
    apiKey: cfg.apiKey,
    model: cfg.model,
    jsonMode: true,
    temperature: 0.1,
    maxOutputTokens: 256,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Bạn đang đọc ảnh chụp mẫu in 3D đặt trên cân điện tử ở xưởng VinAlpha.
Hãy đọc chính xác chỉ số khối lượng hiển thị trên màn hình cân và quy đổi ra đơn vị GRAM (g).
- Nếu cân đang hiển thị kg (ví dụ 1.25 kg) hãy đổi sang gram (1250).
- Nếu không nhìn thấy cân hoặc số bị mờ không chắc chắn, đặt grams = null và confidence = "low".
Trả về JSON đúng schema:
{"grams": number | null, "confidence": "high" | "medium" | "low", "rawReading": string, "note": string}`,
          },
          { inlineData: { mimeType, data } },
        ],
      },
    ],
  });

  const parsed = JSON.parse(stripJsonFences(raw)) as {
    grams?: number | null;
    confidence?: string;
    rawReading?: string;
    note?: string;
  };
  const grams =
    typeof parsed.grams === "number" &&
    Number.isFinite(parsed.grams) &&
    parsed.grams > 0
      ? Math.round(parsed.grams)
      : null;
  const conf =
    parsed.confidence === "high" ||
    parsed.confidence === "medium" ||
    parsed.confidence === "low"
      ? parsed.confidence
      : "low";
  return {
    grams,
    confidence: conf,
    rawReading: String(parsed.rawReading || ""),
    note: String(parsed.note || ""),
  };
}

export async function analyzeErrorPhoto(
  imageDataUrl: string
): Promise<{
  nhomLoi: string;
  tinhTrangLoi: string;
  phuongAn: "Cắt" | "Bỏ" | "";
  needsHardwareRepair: boolean;
  confidence: "high" | "medium" | "low";
  note: string;
}> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) throw new Error("Chưa cấu hình Gemini API Key");
  const { mimeType, data } = splitDataUrl(imageDataUrl, "image/jpeg");

  const suggestions = Array.from(
    new Set([...ERROR_SUGGESTIONS_DEFAULT, ...ERROR_SUGGESTIONS_FILE])
  );

  const raw = await callGemini({
    apiKey: cfg.apiKey,
    model: cfg.model,
    jsonMode: true,
    temperature: 0.15,
    maxOutputTokens: 320,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Bạn là kỹ sư trưởng xưởng in 3D VinAlpha. Quan sát ảnh mẫu in 3D bị lỗi này và gợi ý chuẩn phân loại:
- nhomLoi CHỈ ĐƯỢC CHỌN 1 trong: ${JSON.stringify(ERROR_GROUPS)}
- tinhTrangLoi: ưu tiên chọn từ gợi ý chuẩn (${JSON.stringify(suggestions)}) hoặc mô tả sự cố kỹ thuật cụ thể bằng tiếng Việt dưới 80 ký tự (TUYỆT ĐỐI KHÔNG ghi "Đang sửa chữa", "Lỗi", "Hỏng").
- phuongAn: "Cắt" (nếu phần thân dưới còn đẹp, lỗi ở tầng trên có thể cắt giữ lại phần dưới in nối tiếp) hoặc "Bỏ" (nếu bong bàn từ đáy, lệch nghiêm trọng toàn thân, nát mẫu) hoặc "" nếu chưa rõ.
- needsHardwareRepair: true CHỈ KHI có dấu hiệu hỏng phần cứng máy (gãy bánh răng, kẹt/tắc đầu phun, hỏng trục/dây đai/main/màn/cảm biến/nhiệt/quạt); false cho lỗi lệch bước thoáng qua, thiếu/gãy support, bong bàn, tách lớp, hết nhựa, mất điện (máy về Rảnh in tiếp được luôn).
Trả về JSON:
{"nhomLoi": string, "tinhTrangLoi": string, "phuongAn": "Cắt" | "Bỏ" | "", "needsHardwareRepair": boolean, "confidence": "high" | "medium" | "low", "note": string}`,
          },
          { inlineData: { mimeType, data } },
        ],
      },
    ],
  });

  const parsed = JSON.parse(stripJsonFences(raw)) as {
    nhomLoi?: string;
    tinhTrangLoi?: string;
    phuongAn?: string;
    needsHardwareRepair?: boolean;
    confidence?: string;
    note?: string;
  };
  const validGroup = ERROR_GROUPS.includes(
    parsed.nhomLoi as (typeof ERROR_GROUPS)[number]
  )
    ? String(parsed.nhomLoi)
    : "Lỗi do máy";
  const validPlan =
    parsed.phuongAn === "Cắt" || parsed.phuongAn === "Bỏ"
      ? parsed.phuongAn
      : "";
  const tinhTrangLoi = String(parsed.tinhTrangLoi || "Lệch bước / Trượt bước");
  const ruleCheck = classifyPrintFault({ nhomLoi: validGroup, tinhTrangLoi });
  const needsHardwareRepair =
    ruleCheck.confidence === "high"
      ? ruleCheck.needsHardwareRepair
      : typeof parsed.needsHardwareRepair === "boolean"
      ? parsed.needsHardwareRepair
      : ruleCheck.needsHardwareRepair;
  const conf =
    parsed.confidence === "high" ||
    parsed.confidence === "medium" ||
    parsed.confidence === "low"
      ? parsed.confidence
      : "medium";
  return {
    nhomLoi: validGroup,
    tinhTrangLoi,
    phuongAn: validPlan,
    needsHardwareRepair,
    confidence: conf,
    note: String(parsed.note || ""),
  };
}

export async function classifyFaultWithGemini(params: {
  nhomLoi?: string;
  description: string;
  examples?: Array<{ text: string; needsHardwareRepair: boolean }>;
}): Promise<{ needsHardwareRepair: boolean; reason: string } | null> {
  try {
    const cfg = await getAiConfig();
    if (!cfg.apiKey) return null;

    const fewShot = (params.examples || [])
      .slice(0, 12)
      .map(
        (ex) =>
          `- "${ex.text}" => ${ex.needsHardwareRepair ? "hardware_repair (cần KTV sửa)" : "ready_to_print (máy về Rảnh luôn)"}`
      )
      .join("\n");

    const raw = await callGemini({
      apiKey: cfg.apiKey,
      model: cfg.model,
      jsonMode: true,
      temperature: 0.1,
      maxOutputTokens: 200,
      timeoutMs: 4500,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Bạn là kỹ sư trưởng xưởng in 3D FDM VinAlpha. Hãy phân loại sự cố sau thành 1 trong 2 loại:
- needsHardwareRepair = true (Cần KTV sửa phần cứng): hỏng/gãy bánh răng đùn, kẹt/tắc đầu phun/cụm đùn, lỗi trục X/Y/Z, đứt/trùng dây đai, lỗi nhiệt/bàn nhiệt, hỏng quạt/cảm biến/BLTouch, lỗi Main/MCU/màn hình/nguồn/dây điện, máy đơ phần cứng.
- needsHardwareRepair = false (Máy về Rảnh in tiếp luôn): lệch bước/trượt bước thoáng qua, thiếu/gãy support, bong bàn/tuột mẫu, cong vênh, tách lớp, hết nhựa/gãy sợi nhựa, mất điện thoáng qua, lỗi file/gcode, lỗi thao tác nhân viên.
${fewShot ? `\nVÍ DỤ LỊCH SỬ XƯỞNG ĐÃ HỌC:\n${fewShot}\n` : ""}
Sự cố cần phân loại:
- Nhóm lỗi: "${params.nhomLoi || ""}"
- Mô tả: "${params.description}"

Trả về JSON: {"needsHardwareRepair": boolean, "reason": "giải thích ngắn dưới 90 ký tự tiếng Việt"}`,
            },
          ],
        },
      ],
    });

    const parsed = JSON.parse(stripJsonFences(raw)) as {
      needsHardwareRepair?: boolean;
      reason?: string;
    };
    if (typeof parsed.needsHardwareRepair !== "boolean") return null;
    return {
      needsHardwareRepair: parsed.needsHardwareRepair,
      reason:
        String(parsed.reason || "").trim() ||
        (parsed.needsHardwareRepair
          ? "AI đánh giá cần KTV kiểm tra phần cứng"
          : "AI đánh giá không hỏng phần cứng, máy về Rảnh luôn"),
    };
  } catch {
    return null;
  }
}

export async function analyzePlasticPhoto(
  imageDataUrl: string
): Promise<{
  unitKg: 1 | 3 | null;
  coilCount: number | null;
  note: string;
}> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) throw new Error("Chưa cấu hình Gemini API Key");
  const { mimeType, data } = splitDataUrl(imageDataUrl, "image/jpeg");

  const raw = await callGemini({
    apiKey: cfg.apiKey,
    model: cfg.model,
    jsonMode: true,
    temperature: 0.1,
    maxOutputTokens: 200,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Quan sát ảnh cuộn nhựa in 3D (FDM). Đếm số cuộn nhựa nhìn thấy (coilCount) và ước đoán quy cách phổ biến 1 Kg hoặc 3 Kg (unitKg).
Trả về JSON: {"unitKg": 1 | 3 | null, "coilCount": number | null, "note": string}`,
          },
          { inlineData: { mimeType, data } },
        ],
      },
    ],
  });

  const parsed = JSON.parse(stripJsonFences(raw)) as {
    unitKg?: number | null;
    coilCount?: number | null;
    note?: string;
  };
  return {
    unitKg: parsed.unitKg === 1 || parsed.unitKg === 3 ? parsed.unitKg : null,
    coilCount:
      typeof parsed.coilCount === "number" && parsed.coilCount > 0
        ? Math.round(parsed.coilCount)
        : null,
    note: String(parsed.note || ""),
  };
}

export async function askFactoryAssistant(params: {
  question: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  summaryPayload: unknown;
}): Promise<{ answer: string; model: string }> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) throw new Error("Chưa cấu hình Gemini API Key");

  const systemInstruction = `Bạn là Trợ lý Điều hành AI chuyên trách xưởng in 3D VinAlpha (154 máy, 6 cụm Cụm A / Cụm B / Cụm C / Cụm D / Cụm E [20 máy Dowel DM10 Plus E01..E20] / IEMAI, 3 ca).
QUY TẮC BẮT BUỘC:
1. Chỉ sử dụng con số và tên máy/dự án có trong JSON dữ liệu thật được cung cấp bên dưới. TUYỆT ĐỐI KHÔNG tự bịa số, tên máy, tên file hoặc số Kg.
2. Nếu dữ liệu JSON không có thông tin user hỏi, nói thẳng là dữ liệu hiện tại chưa có trường đó.
3. Trả lời bằng tiếng Việt ngắn gọn, rõ ý, ưu tiên gạch đầu dòng hành động thực tế cho Quản lý / Trưởng ca / KTV.`;

  const historyContents = (params.history || [])
    .slice(-6)
    .map((m) => ({
      role: (m.role === "assistant" ? "model" : "user") as "user" | "model",
      parts: [{ text: m.text }],
    }));

  const answer = await callGemini({
    apiKey: cfg.apiKey,
    model: cfg.model,
    systemInstruction,
    temperature: 0.25,
    maxOutputTokens: 1000,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `DỮ LIỆU THẬT XƯỞNG HIỆN TẠI (JSON):\n${JSON.stringify(
              params.summaryPayload
            )}`,
          },
        ],
      },
      {
        role: "model",
        parts: [
          {
            text: "Đã tiếp nhận dữ liệu thật của xưởng. Tôi sẵn sàng trả lời chính xác dựa trên số liệu này.",
          },
        ],
      },
      ...historyContents,
      {
        role: "user",
        parts: [{ text: params.question }],
      },
    ],
  });

  return { answer, model: cfg.model };
}

interface GeminiFunctionCallPart {
  functionCall?: {
    id?: string;
    name: string;
    args?: Record<string, unknown>;
  };
  text?: string;
  thoughtSignature?: string;
}

interface GeminiContentTurn {
  role?: "user" | "model";
  parts: Array<Record<string, unknown>>;
}

async function generateWithToolsRaw(params: {
  apiKey: string;
  model: AiModelId;
  systemInstruction: string;
  contents: GeminiContentTurn[];
  includeTools: boolean;
}): Promise<{
  modelUsed: AiModelId;
  content: GeminiContentTurn | null;
}> {
  const invoke = async (targetModel: string) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      targetModel
    )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
    const payload: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: params.systemInstruction }] },
      contents: params.contents,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1600,
      },
      ...(params.includeTools
        ? { tools: [{ functionDeclarations: AI_TOOL_DECLARATIONS }] }
        : {}),
    };
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(22000),
      cache: "no-store",
    });
    const json = (await res.json()) as {
      candidates?: Array<{ content?: GeminiContentTurn }>;
      error?: { message?: string; code?: number };
    };
    if (!res.ok || json.error) {
      throw new Error(
        json.error?.message || `Gemini API lỗi HTTP ${res.status}`
      );
    }
    return json.candidates?.[0]?.content || null;
  };

  try {
    return { modelUsed: params.model, content: await invoke(params.model) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const shouldFallback =
      params.model !== DEFAULT_AI_MODEL &&
      /no longer available|not found|404|not supported/i.test(msg);
    if (shouldFallback) {
      return {
        modelUsed: DEFAULT_AI_MODEL,
        content: await invoke(DEFAULT_AI_MODEL),
      };
    }
    throw err;
  }
}

export async function askFactoryAssistantDeep(params: {
  question: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  dataset: AiAgentDataset;
  canManage: boolean;
}): Promise<{ answer: string; model: string; trace: AiAgentTrace }> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) throw new Error("Chưa cấu hình Gemini API Key");

  const trace: AiAgentTrace = {
    toolSteps: [],
    formulas: [],
    proposedActions: [],
  };

  const systemInstruction = `Bạn là Chuyên gia Phân tích Số liệu & Điều hành AI chuyên sâu của xưởng in 3D VinAlpha (154 máy, 6 cụm Cụm A / Cụm B / Cụm C / Cụm D / Cụm E [20 máy Dowel DM10 Plus E01..E20] / IEMAI).
QUY TẮC VẬN HÀNH CHUẨN XƯỞNG:
- Ngày sản xuất tính từ 07:00 sáng hôm trước đến 06:59 sáng hôm sau (workDate).
- 3 Ca làm việc: Ca 1 (07:00–16:00), Ca 2 (15:00–23:30), Ca 3 (23:00–07:00).

QUY TẮC BẮT BUỘC KHI TRẢ LỜI:
1. LUÔN gọi tool (\`get_factory_overview\`, \`query_and_aggregate\`, \`inspect_detailed_rows\`) để lấy số liệu thật mới nhất từ hệ thống trước khi kết luận. TUYỆT ĐỐI KHÔNG tự bịa số liệu, tên máy, tên nhân viên hoặc số Kg.
2. Khi câu hỏi cần tính toán tỷ lệ, hiệu suất, OEE, trung bình, xếp hạng, cân đối nhựa hay dự báo/so sánh, BẮT BUỘC phải gọi \`calculate_formulas\` hoặc \`simulate_what_if\` với đúng các biến số lấy từ tool để máy chủ tính xác định và hiển thị minh bạch công thức cho người hỏi kiểm chứng.
3. Khi phát hiện điểm nghẽn có thể xử lý ngay (mở máy đang lỗi/rảnh, gán cụm máy cho tượng chưa gán nếu user có quyền \`canManage=${params.canManage}\`, mở màn hình báo cáo/kho, hoặc gửi tóm tắt lên Telegram), hãy gọi \`propose_system_action\` để tạo nút thao tác 1-chạm.
4. Trả lời tiếng Việt súc tích, có cấu trúc rõ ràng: (a) Số liệu thực tế đã kiểm tra, (b) Công thức & kết quả tính toán, (c) Nhận định nguyên nhân/rủi ro, (d) Hành động đề xuất.`;

  const historyContents: GeminiContentTurn[] = (params.history || [])
    .slice(-6)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }],
    }));

  const contents: GeminiContentTurn[] = [
    ...historyContents,
    { role: "user", parts: [{ text: params.question }] },
  ];

  let activeModel = cfg.model;
  const MAX_TOOL_ROUNDS = 5;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const { modelUsed, content } = await generateWithToolsRaw({
      apiKey: cfg.apiKey,
      model: activeModel,
      systemInstruction,
      contents,
      includeTools: true,
    });
    activeModel = modelUsed;

    const parts = (content?.parts || []) as GeminiFunctionCallPart[];
    const fnCalls = parts.filter((p) => Boolean(p.functionCall?.name));

    if (fnCalls.length === 0) {
      const answer = parts
        .map((p) => p.text || "")
        .join("")
        .trim();
      if (!answer) {
        throw new Error("Gemini không trả về nội dung");
      }
      return { answer, model: activeModel, trace };
    }

    // Preserve model content verbatim (including thoughtSignature & call id for Gemini 3.x)
    contents.push(content as GeminiContentTurn);

    const functionResponseParts: Array<Record<string, unknown>> = [];
    for (const part of fnCalls) {
      const fc = part.functionCall!;
      const result = executeAiTool(fc.name, fc.args || {}, params.dataset, trace);
      functionResponseParts.push({
        functionResponse: {
          ...(fc.id ? { id: fc.id } : {}),
          name: fc.name,
          response: { result },
        },
      });
    }
    contents.push({ role: "user", parts: functionResponseParts });
  }

  // Final synthesis round without tools if tool rounds hit limit
  const finalRes = await generateWithToolsRaw({
    apiKey: cfg.apiKey,
    model: activeModel,
    systemInstruction,
    contents: [
      ...contents,
      {
        role: "user",
        parts: [
          {
            text: "Hãy tổng hợp các số liệu và công thức vừa truy vấn thành báo cáo hoàn chỉnh bằng tiếng Việt cho câu hỏi ban đầu.",
          },
        ],
      },
    ],
    includeTools: false,
  });
  const finalAnswer = ((finalRes.content?.parts || []) as GeminiFunctionCallPart[])
    .map((p) => p.text || "")
    .join("")
    .trim();

  if (!finalAnswer) {
    throw new Error("Gemini không tổng hợp được báo cáo cuối");
  }
  return { answer: finalAnswer, model: finalRes.modelUsed, trace };
}

export async function formatOrTranscribeVoice(params: {
  context: "repair" | "error" | "maint";
  text?: string;
  audioBase64?: string;
  mimeType?: string;
}): Promise<{
  cleanText: string;
  nhomLoi?: string;
  tinhTrangLoi?: string;
  phuongAn?: "Cắt" | "Bỏ" | "";
  klLoiGram?: number | null;
  chieuCaoCat?: number | null;
}> {
  const cfg = await getAiConfig();
  if (!cfg.apiKey) throw new Error("Chưa cấu hình Gemini API Key");

  const promptByCtx =
    params.context === "error"
      ? `Chuẩn hóa lời nói báo lỗi in 3D thành JSON:
- nhomLoi thuộc: ${JSON.stringify(ERROR_GROUPS)}
- tinhTrangLoi: mô tả sự cố gọn rõ (ưu tiên theo chuẩn xưởng như Lệch bước / Trượt bước, Tắc đầu phun / Tắc nhựa, Bong bàn / Tuột mẫu, Thiếu support / Gãy support)
- phuongAn: "Cắt" hoặc "Bỏ" hoặc ""
- klLoiGram: số gram nếu người nói có nhắc (hoặc null)
- chieuCaoCat: số mm nếu người nói có nhắc chiều cao cắt (hoặc null)
- cleanText: câu mô tả tóm tắt gọn.
Trả về JSON.`
      : `Chuyển đổi / chuẩn hóa lời nói kỹ thuật viên bảo trì hoặc sửa máy in 3D thành câu mô tả kỹ thuật ngắn gọn, rõ ràng, chuyên nghiệp để lưu vào sổ xưởng (dưới 160 ký tự).
Trả về JSON: {"cleanText": string}`;

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: promptByCtx }];

  if (params.text?.trim()) {
    parts.push({ text: `Nội dung giọng nói: "${params.text.trim()}"` });
  }
  if (params.audioBase64?.trim()) {
    const cleanB64 = params.audioBase64.includes("base64,")
      ? params.audioBase64.split("base64,")[1]
      : params.audioBase64;
    parts.push({
      inlineData: {
        mimeType: params.mimeType || "audio/webm",
        data: cleanB64.trim(),
      },
    });
  }

  const raw = await callGemini({
    apiKey: cfg.apiKey,
    model: cfg.model,
    jsonMode: true,
    temperature: 0.15,
    maxOutputTokens: 300,
    contents: [{ role: "user", parts }],
  });

  const parsed = JSON.parse(stripJsonFences(raw)) as {
    cleanText?: string;
    nhomLoi?: string;
    tinhTrangLoi?: string;
    phuongAn?: string;
    klLoiGram?: number | null;
    chieuCaoCat?: number | null;
  };
  return {
    cleanText: String(parsed.cleanText || params.text || "").trim(),
    nhomLoi: ERROR_GROUPS.includes(
      parsed.nhomLoi as (typeof ERROR_GROUPS)[number]
    )
      ? parsed.nhomLoi
      : undefined,
    tinhTrangLoi: parsed.tinhTrangLoi
      ? String(parsed.tinhTrangLoi).trim()
      : undefined,
    phuongAn:
      parsed.phuongAn === "Cắt" || parsed.phuongAn === "Bỏ"
        ? parsed.phuongAn
        : undefined,
    klLoiGram:
      typeof parsed.klLoiGram === "number" && parsed.klLoiGram > 0
        ? Math.round(parsed.klLoiGram)
        : null,
    chieuCaoCat:
      typeof parsed.chieuCaoCat === "number" && parsed.chieuCaoCat > 0
        ? parsed.chieuCaoCat
        : null,
  };
}

export async function generateTelegramAiNote(
  summaryPayload: unknown,
  reportType: "shift" | "daily" | "weekly"
): Promise<string | null> {
  try {
    const cfg = await getAiConfig();
    if (!cfg.apiKey || !cfg.enableTelegramAi) return null;

    const text = await callGemini({
      apiKey: cfg.apiKey,
      model: cfg.model,
      temperature: 0.25,
      maxOutputTokens: 280,
      timeoutMs: 10000,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Viết đúng 3 gạch đầu dòng HTML an toàn cho Telegram (chỉ dùng <b>...</b> và ký tự thường, KHÔNG dùng markdown ** hay <br>) nhận xét điều hành cho báo cáo "${reportType}" từ JSON số liệu thật bên dưới. Mỗi dòng tối đa 22 chữ, chỉ nêu điểm nghẽn / máy lỗi lặp / nhựa / tiến độ thật trong JSON:
${JSON.stringify(summaryPayload)}`,
            },
          ],
        },
      ],
    });
    return text.trim() || null;
  } catch {
    return null;
  }
}

export async function buildTelegramAiSection(
  reportType: "shift" | "daily" | "weekly"
): Promise<string> {
  try {
    const cfg = await getAiConfig();
    if (!cfg.enableTelegramAi) return "";
    const { buildFactoryBootstrap } = await import("./factory");
    const bootstrap = await buildFactoryBootstrap(
      { maNv: "AI-REPORT", tenNv: "AI Điều hành", vaiTro: "Trưởng Bộ phận" },
      false
    );
    if (!bootstrap.aiInsights) return "";
    const summaryPayload = buildFactoryAiSummaryPayload({
      machines: bootstrap.machines,
      insights: bootstrap.aiInsights,
      clusterPlasticBalances: bootstrap.clusterPlasticBalances,
      projectStats: bootstrap.stats.projects,
      clusterOverview: bootstrap.stats.clusterOverview,
      errorGroups: bootstrap.stats.errorGroups,
      handoverCount: bootstrap.handoverItems.length,
      slicingCount: bootstrap.slicingItems.length,
      lowStockNames: bootstrap.materials
        .filter((m) => m.sapHet)
        .map((m) => `${m.tenVt} (${m.tonSoSach} ${m.donVi})`),
    });
    const geminiNote = await generateTelegramAiNote(summaryPayload, reportType);
    const body =
      geminiNote || buildDeterministicTelegramAiNote(bootstrap.aiInsights);
    if (!body.trim()) return "";
    return `\n\n🧠 <b>NHẬN XÉT AI ĐIỀU HÀNH:</b>\n${body.trim()}`;
  } catch {
    return "";
  }
}
