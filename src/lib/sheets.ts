import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  shiftCalendarDateByDays,
  shiftFromMinutes,
  WORKDAY_START_MINUTES,
} from "./shift";

export const SPREADSHEET_ID =
  process.env.SPREADSHEET_ID || "11BBtNh2BaYJ9cQ7JcjyhCNf2BYSgbNoA237sDVO2uZA";

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

let cachedSa: ServiceAccount | null = null;
let tokenCache: { token: string; expiresAt: number } | null = null;
let inflightToken: Promise<string> | null = null;

const sheetCache = new Map<string, { data: string[][]; expiresAt: number }>();
const inflightBatch = new Map<string, Promise<Record<string, string[][]>>>();
let sheetCacheGeneration = 0;
const verifiedTabCols = new Map<string, number>();
const verifiedTabHeaders = new Set<string>();
const CACHE_TTL_MS = 4000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  retries = 3
): Promise<Response> {
  const backoffs = [400, 900, 1800];
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      if (
        attempt < retries &&
        (res.status === 429 ||
          res.status === 500 ||
          res.status === 502 ||
          res.status === 503 ||
          res.status === 504)
      ) {
        const jitter = Math.floor(Math.random() * 180);
        await sleep((backoffs[attempt] || 1800) + jitter);
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        const jitter = Math.floor(Math.random() * 180);
        await sleep((backoffs[attempt] || 1800) + jitter);
        continue;
      }
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("Lỗi kết nối Google Sheets sau nhiều lần thử lại");
}

function getServiceAccount(): ServiceAccount {
  if (cachedSa) return cachedSa;
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (rawJson && rawJson.trim().startsWith("{")) {
    cachedSa = JSON.parse(rawJson) as ServiceAccount;
    return cachedSa;
  }
  const candidates = [
    process.env.GOOGLE_SERVICE_ACCOUNT_PATH,
    path.resolve(process.cwd(), "../vinalpha-engine/service-account.json"),
    "C:/Users/lemin/.gemini/antigravity/scratch/vinalpha-engine/service-account.json",
  ].filter(Boolean) as string[];

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      cachedSa = JSON.parse(fs.readFileSync(p, "utf8")) as ServiceAccount;
      return cachedSa;
    }
  }
  throw new Error(
    "Missing GOOGLE_SERVICE_ACCOUNT_JSON or service-account.json file"
  );
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export async function getAccessToken(): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.expiresAt > nowSec + 60) {
    return tokenCache.token;
  }
  if (inflightToken) return inflightToken;

  inflightToken = (async () => {
    try {
      const sa = getServiceAccount();
      const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
      const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
      const claim = base64Url(
        JSON.stringify({
          iss: sa.client_email,
          scope: "https://www.googleapis.com/auth/spreadsheets",
          aud: tokenUri,
          exp: nowSec + 3600,
          iat: nowSec,
        })
      );
      const sig = base64Url(
        crypto.sign("RSA-SHA256", Buffer.from(`${header}.${claim}`), sa.private_key)
      );
      const res = await fetchWithRetry(tokenUri, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${header}.${claim}.${sig}`,
      });
      const data = (await res.json()) as {
        access_token?: string;
        expires_in?: number;
        error?: unknown;
      };
      if (!res.ok || !data.access_token) {
        throw new Error(`Google OAuth error: ${JSON.stringify(data)}`);
      }
      tokenCache = {
        token: data.access_token,
        expiresAt: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      };
      return data.access_token;
    } finally {
      inflightToken = null;
    }
  })();

  return inflightToken;
}

export function invalidateCache(tabs?: string[]) {
  sheetCacheGeneration += 1;
  if (!tabs || tabs.length === 0) {
    sheetCache.clear();
    return;
  }
  for (const t of tabs) sheetCache.delete(t);
}

export class SheetsBusyError extends Error {
  constructor() {
    super("Google Sheets đang quá tải. Vui lòng đợi một phút rồi thử lại.");
  }
}

export class MissingSheetRangeError extends Error {
  constructor(readonly range: string) {
    super("Không tìm thấy vùng dữ liệu Google Sheets.");
  }
}

export async function readSheetRanges(ranges: string[]): Promise<string[][][]> {
  const token = await getAccessToken();
  const query = ranges.map(range => "ranges=" + encodeURIComponent(range)).join("&");
  const res = await fetchWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values:batchGet?${query}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 429 || res.status === 503) throw new SheetsBusyError();
  if (res.status === 400) {
    // Preserve the failed range for optional tabs without exposing Google's response.
    const body = await res.json().catch(() => null);
    const message = body?.error?.message;
    const failed = ranges.find(range => message === `Unable to parse range: ${range}`);
    if (failed) throw new MissingSheetRangeError(failed);
  }
  if (!res.ok) throw new Error(`Không đọc được Google Sheets (HTTP ${res.status})`);
  const json = await res.json() as { valueRanges?: Array<{ values?: string[][] }> };
  if (!json.valueRanges || json.valueRanges.length !== ranges.length) {
    throw new Error("Google Sheets trả về dữ liệu chưa đầy đủ.");
  }
  return json.valueRanges.map(range => (range.values || []).map(row => row.map(c => String(c ?? ""))));
}

export async function batchGetTabs(
  tabs: string[],
  _maxCols = "AB",
  bypassCache = false,
  allowStale = true
): Promise<Record<string, string[][]>> {
  const uniqueTabs = Array.from(new Set(tabs));
  const result: Record<string, string[][]> = {};
  const missing: string[] = [];
  const now = Date.now();

  for (const t of uniqueTabs) {
    const hit = !bypassCache ? sheetCache.get(t) : undefined;
    if (hit && hit.expiresAt > now) {
      result[t] = hit.data;
    } else {
      missing.push(t);
    }
  }

  if (missing.length > 0) {
    const generation = sheetCacheGeneration;
    const batchKey = `${generation}:${[...missing].sort().join("|")}`;
    // A post-save refresh must not reuse a request started before the save.
    const useSharedRead = !bypassCache && allowStale;
    let pending = useSharedRead ? inflightBatch.get(batchKey) : undefined;
    if (!pending) {
      pending = (async () => {
        try {
          const ranges = await readSheetRanges(missing.map(t => `'${t}'`));
          const expiresAt = Date.now() + CACHE_TTL_MS;
          const fetched: Record<string, string[][]> = {};
          for (let i = 0; i < missing.length; i++) {
            const rows = ranges[i];
            fetched[missing[i]] = rows;
            if (generation === sheetCacheGeneration) {
              sheetCache.set(missing[i], { data: rows, expiresAt });
            }
          }
          return fetched;
        } catch (err) {
          // Stale-if-error resilience so transient 429s never crash live polling
          const allHaveStale = missing.every((t) => sheetCache.has(t));
          if (allowStale && allHaveStale) {
            const recoveryExpiry = Date.now() + 4000;
            const staleOut: Record<string, string[][]> = {};
            for (const t of missing) {
              const cached = sheetCache.get(t)!;
              sheetCache.set(t, { data: cached.data, expiresAt: recoveryExpiry });
              staleOut[t] = cached.data;
            }
            return staleOut;
          }
          throw err;
        }
      })().finally(() => {
        if (useSharedRead) inflightBatch.delete(batchKey);
      });
      if (useSharedRead) inflightBatch.set(batchKey, pending);
    }

    const fetched = await pending;
    for (const t of missing) {
      result[t] = fetched[t] || [];
    }
  }

  return result;
}

export async function getTabRows(
  tab: string,
  bypassCache = false
): Promise<string[][]> {
  const data = await batchGetTabs([tab], "AB", bypassCache);
  return data[tab] || [];
}

export type CellValue = string | number | boolean;

export async function appendRows(
  tab: string,
  rows: CellValue[][]
): Promise<void> {
  if (rows.length === 0) return;
  const token = await getAccessToken();
  const range = encodeURIComponent(`'${tab}'!A1`);
  const res = await fetchWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: rows }),
    }
  );
  const json = (await res.json()) as { error?: unknown };
  if (!res.ok || json.error) {
    throw new Error(
      `Sheets append error (${tab}): ${JSON.stringify(json.error || json)}`
    );
  }
  invalidateCache([tab]);
}

export async function appendRow(
  tab: string,
  row: CellValue[]
): Promise<void> {
  return appendRows(tab, [row]);
}

export async function ensureTabExists(
  tabName: string,
  headers: string[]
): Promise<void> {
  const token = await getAccessToken();
  const metaRes = await fetchWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}?fields=sheets.properties.title`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const metaJson = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { title?: string } }>;
    error?: unknown;
  };
  if (!metaRes.ok || metaJson.error) {
    throw new Error(
      `Sheets metadata error: ${JSON.stringify(metaJson.error || metaJson)}`
    );
  }
  const exists = (metaJson.sheets || []).some(
    (s) => s.properties?.title === tabName
  );
  if (exists) return;

  const createRes = await fetchWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}:batchUpdate`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: tabName } } }],
      }),
    }
  );
  const createJson = (await createRes.json()) as { error?: unknown };
  if (!createRes.ok || createJson.error) {
    throw new Error(
      `Sheets addSheet error (${tabName}): ${JSON.stringify(createJson.error || createJson)}`
    );
  }

  if (headers.length > 0) {
    const hdrRange = encodeURIComponent(`'${tabName}'!A1`);
    await fetchWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${hdrRange}?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ values: [headers] }),
      }
    );
  }
  invalidateCache([tabName]);
}

export async function overwriteTabRows(
  tabName: string,
  rows: CellValue[][]
): Promise<void> {
  const token = await getAccessToken();
  const clearRange = encodeURIComponent(`'${tabName}'!A:Z`);
  await fetchWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${clearRange}:clear`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (rows.length > 0) {
    const putRange = encodeURIComponent(`'${tabName}'!A1`);
    const putRes = await fetchWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${putRange}?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ values: rows }),
      }
    );
    const putJson = (await putRes.json()) as { error?: unknown };
    if (!putRes.ok || putJson.error) {
      throw new Error(
        `Sheets overwrite error (${tabName}): ${JSON.stringify(putJson.error || putJson)}`
      );
    }
  }
  invalidateCache([tabName]);
}

let sheetIds: { expires: number; ids: Map<string, number> } | undefined;

async function loadSheetIds(token: string) {
  if (sheetIds && sheetIds.expires > Date.now()) return sheetIds.ids;
  const res = await fetchWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}?fields=sheets(properties(sheetId,title))`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 429 || res.status === 503) throw new SheetsBusyError();
  if (!res.ok) throw new Error("Không đọc được danh sách bảng.");
  const data = await res.json() as { sheets: { properties: { sheetId: number; title: string } }[] };
  const ids = new Map(data.sheets.map(({ properties: p }) => [p.title, p.sheetId]));
  sheetIds = { expires: Date.now() + 300000, ids };
  return ids;
}

// Commit related edits and appends together. Never replay an ambiguous append.
export async function commitSheetRows(
  updates: Array<{ range: string; values: CellValue[][] }>,
  appends: Array<{ tab: string; row: CellValue[] }>
) {
  const token = await getAccessToken();
  const ids = await loadSheetIds(token);
  const touched = new Set<string>();
  function sheetId(tab: string) {
    const id = ids.get(tab);
    if (id === undefined) throw new Error("Không tìm thấy bảng ghi dữ liệu.");
    touched.add(tab);
    return id;
  }
  function cells(row: CellValue[]) {
    return { values: row.map(value => ({
      userEnteredValue: typeof value === "number" ? { numberValue: value }
        : typeof value === "boolean" ? { boolValue: value } : { stringValue: value },
    })) };
  }
  const fields = "userEnteredValue";
  const requests = [
    ...updates.map(({ range, values }) => {
      // Only the single-row A:Z ranges built by our report handlers are supported.
      const match = /^'([^']+)'!([A-Z])([1-9]\d*)(?::([A-Z])\3)?$/.exec(range);
      if (!match || values.length !== 1 ||
          values[0].length !== (match[4] || match[2]).charCodeAt(0) - match[2].charCodeAt(0) + 1) {
        throw new Error("Vùng ghi phiếu không hợp lệ.");
      }
      const start = { sheetId: sheetId(match[1]), rowIndex: Number(match[3]) - 1,
        columnIndex: match[2].charCodeAt(0) - 65 };
      return { updateCells: { start, rows: values.map(cells), fields } };
    }),
    ...appends.map(({ tab, row }) => ({
      appendCells: { sheetId: sheetId(tab), rows: [cells(row)], fields },
    })),
  ];
  try {
    const res = await fetchWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}:batchUpdate`,
      { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ requests }) }, 0
    );
    if (res.status === 429) throw new SheetsBusyError();
    if (!res.ok) {
      console.error("[commitSheetRows] Sheets HTTP", res.status);
      throw new Error("Chưa xác nhận được giao dịch. Hãy kiểm tra lại trạng thái máy.");
    }
  } finally {
    invalidateCache(Array.from(touched));
  }
}

export async function batchUpdateCells(
  updates: Array<{ range: string; values: CellValue[][] }>,
  tabsToInvalidate: string[]
): Promise<void> {
  if (updates.length === 0) return;
  const token = await getAccessToken();
  const res = await fetchWithRetry(
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values:batchUpdate`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        valueInputOption: "USER_ENTERED",
        data: updates,
      }),
    }
  );
  const json = (await res.json()) as { error?: unknown };
  if (!res.ok || json.error) {
    throw new Error(
      `Sheets batchUpdate error: ${JSON.stringify(json.error || json)}`
    );
  }
  invalidateCache(tabsToInvalidate);
}

/**
 * Ensures a sheet tab has at least `minColumns` in its grid and populates
 * any missing column header labels in row 1 before writing cells there.
 */
export async function ensureTabMinColumns(
  tabName: string,
  minColumns: number,
  headerCells?: Array<{ colLetter: string; colIndex0: number; title: string }>
): Promise<void> {
  const cachedCols = verifiedTabCols.get(tabName) || 0;
  if (cachedCols < minColumns) {
    const token = await getAccessToken();
    const metaRes = await fetchWithRetry(
      `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}?fields=sheets.properties(sheetId,title,gridProperties)`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const metaJson = (await metaRes.json()) as {
      sheets?: Array<{
        properties?: {
          sheetId?: number;
          title?: string;
          gridProperties?: { columnCount?: number };
        };
      }>;
      error?: unknown;
    };
    if (!metaRes.ok || metaJson.error) {
      throw new Error(
        `Sheets metadata error (${tabName}): ${JSON.stringify(metaJson.error || metaJson)}`
      );
    }

    const sheet = (metaJson.sheets || []).find(
      (s) => s.properties?.title === tabName
    );
    if (!sheet || sheet.properties?.sheetId === undefined) {
      throw new Error(`Không tìm thấy tab "${tabName}" trên Google Sheet`);
    }

    const currentCols = sheet.properties.gridProperties?.columnCount || 0;
    if (currentCols < minColumns) {
      const addCount = minColumns - currentCols;
      const expandRes = await fetchWithRetry(
        `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}:batchUpdate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            requests: [
              {
                appendDimension: {
                  sheetId: sheet.properties.sheetId,
                  dimension: "COLUMNS",
                  length: addCount,
                },
              },
            ],
          }),
        }
      );
      const expandJson = (await expandRes.json()) as { error?: unknown };
      if (!expandRes.ok || expandJson.error) {
        throw new Error(
          `Sheets appendDimension error (${tabName}): ${JSON.stringify(expandJson.error || expandJson)}`
        );
      }
      verifiedTabCols.set(tabName, minColumns);
      invalidateCache([tabName]);
    } else {
      verifiedTabCols.set(tabName, currentCols);
    }
  }

  if (headerCells && headerCells.length > 0) {
    const unverified = headerCells.filter(
      (h) => !verifiedTabHeaders.has(`${tabName}:${h.colLetter}`)
    );
    if (unverified.length > 0) {
      const rows = await getTabRows(tabName, false);
      const headerRow = rows[0] || [];
      const headerUpdates: Array<{ range: string; values: CellValue[][] }> = [];
      for (const h of unverified) {
        if (!(headerRow[h.colIndex0] || "").trim()) {
          headerUpdates.push({
            range: `'${tabName}'!${h.colLetter}1`,
            values: [[h.title]],
          });
        }
        verifiedTabHeaders.add(`${tabName}:${h.colLetter}`);
      }
      if (headerUpdates.length > 0) {
        await batchUpdateCells(headerUpdates, [tabName]);
      }
    }
  }
}

export function getVnNowParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(date).map((p) => [p.type, p.value])
  );
  const dd = parts.day;
  const mm = parts.month;
  const yyyy = parts.year;
  const yy = yyyy.slice(2);
  const HH = parts.hour === "24" ? "00" : parts.hour;
  const MM = parts.minute;
  const SS = parts.second;
  const mins = Number(HH) * 60 + Number(MM);
  const shift = shiftFromMinutes(mins);
  const dateStr = `${dd}/${mm}/${yyyy}`;
  const workDateStr =
    mins < WORKDAY_START_MINUTES
      ? shiftCalendarDateByDays(Number(dd), Number(mm), Number(yyyy), -1)
      : dateStr;

  return {
    dateStr,
    workDateStr,
    shortDateStr: `${dd}/${mm}/${yy}`,
    timeStr: `${HH}:${MM}:${SS}`,
    dateTimeStr: `${dd}/${mm}/${yyyy} ${HH}:${MM}:${SS}`,
    shift,
  };
}

export function shortUid(len = 6): string {
  return crypto
    .randomBytes(Math.ceil(len / 2))
    .toString("hex")
    .slice(0, len)
    .toUpperCase();
}

export function parseViNumber(raw: string | number | undefined | null): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? "").trim().replace(/\s+/g, "").replace(/%$/, "");
  if (!s) return 0;
  if (s.includes(",") && s.includes(".")) {
    const n = Number(s.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  if (s.includes(",")) {
    const n = Number(s.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    const n = Number(s.replace(/\./g, ""));
    return Number.isFinite(n) ? n : 0;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function parseDateTimeMs(str: string | undefined): number {
  if (!str) return 0;
  const m = str
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (!m) return 0;
  const d = Number(m[1]);
  const mo = Number(m[2]) - 1;
  let y = Number(m[3]);
  if (y < 100) y += 2000;
  const h = Number(m[4] || 0);
  const mi = Number(m[5] || 0);
  const s = Number(m[6] || 0);
  return Date.UTC(y, mo, d, h, mi, s);
}

export async function appendAuditLog(params: {
  id?: string;
  nghiepVu: string;
  khuVuc: string;
  doiTuong: string;
  duAn?: string;
  chiTiet?: string;
  khoiLuong?: number;
  trangThaiMoi: string;
  nguoiThucHien: string;
  ghiChu?: string;
}) {
  try {
    const vn = getVnNowParts();
    const id = params.id || shortUid(8).toLowerCase();
    await appendRow("Sổ cái Biến động", [
      id,
      vn.dateTimeStr,
      vn.dateStr,
      params.nghiepVu,
      params.khuVuc,
      params.doiTuong,
      params.duAn || "",
      params.chiTiet || "",
      Number(params.khoiLuong ?? 0),
      params.trangThaiMoi,
      params.nguoiThucHien,
      params.ghiChu || "",
    ]);
  } catch (err) {
    console.warn("[appendAuditLog] failed:", err);
  }
}
