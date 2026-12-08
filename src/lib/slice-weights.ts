export type SliceWeightUnit = "g" | "kg";

export interface ParsedFileWithWeight {
  tenFile: string;
  klSliceGram: number;
}

export interface BatchFilesWeightsParseResult {
  ok: boolean;
  error?: string;
  items: ParsedFileWithWeight[];
  totalGram: number;
  totalKg: number;
  rawFileCount: number;
  rawWeightCount: number;
  hasWeights: boolean;
}

/** Formats sliced file weight cleanly in grams (and kg when >= 1000g). */
export function formatSliceWeight(gram?: number): string {
  if (!gram || !Number.isFinite(gram) || gram <= 0) return "";
  if (gram >= 1000) {
    const kgStr = (gram / 1000).toFixed(2).replace(".", ",");
    return `${Math.round(gram).toLocaleString("vi-VN")} g (${kgStr} Kg)`;
  }
  const rounded = Math.round(gram * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toLocaleString("vi-VN") : String(rounded).replace(".", ",")} g`;
}

/**
 * Parses a numeric weight token accepting either "." or "," as decimal separator
 * (e.g. "342.5", "342,5", "1,250.5", "1.250,5", "0", or "-"). Returns null if invalid or < 0.
 */
export function parseFlexibleWeightNumber(raw: string): number | null {
  const cleaned = String(raw || "").trim().replace(/\s+/g, "");
  if (!cleaned) return null;
  if (cleaned === "-" || cleaned === "0") return 0;

  const lastDot = cleaned.lastIndexOf(".");
  const lastComma = cleaned.lastIndexOf(",");
  let normalized = cleaned;

  if (lastDot !== -1 && lastComma !== -1) {
    // Both present: whichever appears last is decimal separator; remove the other as thousands separator.
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    normalized = cleaned.replace(",", ".");
  }

  if (!/^[+-]?\d*(\.\d+)?$/.test(normalized)) {
    return null;
  }
  const val = Number(normalized);
  if (!Number.isFinite(val) || val < 0) return null;
  return val;
}

function parseSingleWeightTokenToGrams(
  tok: string,
  defaultUnit: SliceWeightUnit
): number | null {
  const trimmed = tok.trim();
  if (!trimmed) return null;
  if (trimmed === "-") return 0;

  const match = trimmed.match(
    /^([+-]?[\d.,\s-]+?)\s*(kg|kilograms?|g|gr|grams?)?$/i
  );
  if (!match) return null;

  const num = parseFlexibleWeightNumber(match[1]);
  if (num === null) return null;

  const rawUnit = (match[2] || "").toLowerCase();
  const unit: SliceWeightUnit = rawUnit.startsWith("k")
    ? "kg"
    : rawUnit.startsWith("g")
      ? "g"
      : defaultUnit;

  return unit === "kg"
    ? Math.round(num * 1000 * 10) / 10
    : Math.round(num * 10) / 10;
}

/**
 * Parses a batch of print filenames alongside optional per-file sliced weights.
 * Supports newline / semicolon / comma separation matching 1-to-1 with filenames,
 * as well as optional inline unit suffixes ("g" or "kg").
 */
export function parseBatchFilesAndWeights(
  filesText: string,
  weightsText: string,
  defaultUnit: SliceWeightUnit = "g"
): BatchFilesWeightsParseResult {
  const rawFiles = String(filesText || "")
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const buildDedupedZero = (): ParsedFileWithWeight[] => {
    const seen = new Set<string>();
    const out: ParsedFileWithWeight[] = [];
    for (const f of rawFiles) {
      if (seen.has(f)) continue;
      seen.add(f);
      out.push({ tenFile: f, klSliceGram: 0 });
    }
    return out;
  };

  const trimmedWeights = String(weightsText || "").trim();
  if (!trimmedWeights) {
    return {
      ok: true,
      items: buildDedupedZero(),
      totalGram: 0,
      totalKg: 0,
      rawFileCount: rawFiles.length,
      rawWeightCount: 0,
      hasWeights: false,
    };
  }

  if (rawFiles.length === 0) {
    return {
      ok: false,
      error: "Vui lòng nhập Danh sách File trước khi nhập khối lượng slice",
      items: [],
      totalGram: 0,
      totalKg: 0,
      rawFileCount: 0,
      rawWeightCount: 0,
      hasWeights: true,
    };
  }

  const lines = trimmedWeights
    .split(/[\r\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let rawWeights = lines;
  if (lines.length === 1 && rawFiles.length > 1) {
    const commaTokens = lines[0]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (commaTokens.length === rawFiles.length) {
      rawWeights = commaTokens;
    } else {
      const wsTokens = lines[0].split(/\s+/).filter(Boolean);
      if (wsTokens.length > 1) {
        rawWeights = wsTokens;
      } else if (commaTokens.length > 1) {
        rawWeights = commaTokens;
      } else {
        const mixedTokens = lines[0]
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (mixedTokens.length > 1) {
          rawWeights = mixedTokens;
        }
      }
    }
  }

  const grams: number[] = [];
  for (let i = 0; i < rawWeights.length; i++) {
    const tok = rawWeights[i];
    const g = parseSingleWeightTokenToGrams(tok, defaultUnit);
    if (g === null) {
      return {
        ok: false,
        error: `Khối lượng dòng ${i + 1} ("${tok}") không hợp lệ`,
        items: [],
        totalGram: 0,
        totalKg: 0,
        rawFileCount: rawFiles.length,
        rawWeightCount: rawWeights.length,
        hasWeights: true,
      };
    }
    grams.push(g);
  }

  if (rawWeights.length !== rawFiles.length) {
    return {
      ok: false,
      error: `Số mục khối lượng slice (${rawWeights.length}) chưa khớp với số file (${rawFiles.length}). Vui lòng nhập 1 dòng khối lượng cho mỗi file (nhập 0 nếu chưa rõ).`,
      items: [],
      totalGram: 0,
      totalKg: 0,
      rawFileCount: rawFiles.length,
      rawWeightCount: rawWeights.length,
      hasWeights: true,
    };
  }

  const byFile = new Map<string, ParsedFileWithWeight>();
  for (let i = 0; i < rawFiles.length; i++) {
    const tenFile = rawFiles[i];
    const w = grams[i];
    const existing = byFile.get(tenFile);
    if (!existing) {
      byFile.set(tenFile, { tenFile, klSliceGram: w });
    } else if (existing.klSliceGram <= 0 && w > 0) {
      existing.klSliceGram = w;
    }
  }

  const items = Array.from(byFile.values());
  const totalGram = Number(
    items.reduce((sum, item) => sum + item.klSliceGram, 0).toFixed(1)
  );
  const totalKg = Number((totalGram / 1000).toFixed(2));

  return {
    ok: true,
    items,
    totalGram,
    totalKg,
    rawFileCount: rawFiles.length,
    rawWeightCount: rawWeights.length,
    hasWeights: true,
  };
}

/**
 * Detects 2-column tab-separated Excel paste ("filename \t weight") and splits it
 * cleanly into separate filesText and weightsText payloads.
 */
export function trySplitTabSeparatedFilesAndWeights(
  pastedText: string
): { filesText: string; weightsText: string } | null {
  const nonEmptyLines = String(pastedText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (nonEmptyLines.length === 0) return null;

  const files: string[] = [];
  const weights: string[] = [];

  for (const line of nonEmptyLines) {
    const cols = line.split("\t").map((c) => c.trim());
    if (cols.length < 2 || !cols[0] || !cols[1]) return null;
    if (parseSingleWeightTokenToGrams(cols[1], "g") === null) return null;
    files.push(cols[0]);
    weights.push(cols[1]);
  }

  return {
    filesText: files.join("\n"),
    weightsText: weights.join("\n"),
  };
}
