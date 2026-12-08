export type ShiftName = "Ca 1" | "Ca 2" | "Ca 3";

export const SHIFT_ORDER: ShiftName[] = ["Ca 1", "Ca 2", "Ca 3"];

export const SHIFT_LABELS: Record<ShiftName, string> = {
  "Ca 1": "Ca 1 (07:00–16:00)",
  "Ca 2": "Ca 2 (15:00–23:30)",
  "Ca 3": "Ca 3 (23:00–07:00)",
};

// Workday starts at 07:00 and runs until 06:59 the next morning (420 mins).
export const WORKDAY_START_MINUTES = 420;

export function shiftFromMinutes(mins: number): ShiftName {
  if (mins >= 420 && mins < 960) return "Ca 1"; // 07:00 - 15:59
  if (mins >= 960 && mins < 1410) return "Ca 2"; // 16:00 - 23:29
  return "Ca 3"; // 23:30 - 06:59
}

export function normalizeShiftName(raw: string | undefined): ShiftName | null {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("1")) return "Ca 1";
  if (s.includes("2")) return "Ca 2";
  if (s.includes("3")) return "Ca 3";
  return null;
}

export function formatUtcDateDdMmYyyy(utcMs: number): string {
  const d = new Date(utcMs);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function shiftCalendarDateByDays(
  dd: number,
  mm: number,
  yyyy: number,
  deltaDays: number
): string {
  const utc = Date.UTC(yyyy, mm - 1, dd + deltaDays);
  return formatUtcDateDdMmYyyy(utc);
}

interface ParsedDateTime {
  dd: number;
  mm: number;
  yyyy: number;
  mins: number | null;
}

function parseDateTimeComponents(raw: string | undefined): ParsedDateTime | null {
  if (!raw) return null;
  const m = raw
    .trim()
    .match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/
    );
  if (!m) return null;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  let yyyy = Number(m[3]);
  if (yyyy < 100) yyyy += 2000;
  if (!dd || !mm || mm > 12 || dd > 31) return null;
  const mins =
    m[4] !== undefined && m[5] !== undefined
      ? Number(m[4]) * 60 + Number(m[5])
      : null;
  return { dd, mm, yyyy, mins };
}

function parseTimeMinutes(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 24 || mi > 59) return null;
  return (h === 24 ? 0 : h) * 60 + mi;
}

export function resolveWorkDayAndShift(params: {
  updatedAt?: string;
  date?: string;
  time?: string;
  fallbackCa?: string;
}): { workDate: string; shift: ShiftName } {
  const upd = parseDateTimeComponents(params.updatedAt);
  if (upd && upd.mins !== null) {
    return {
      workDate: shiftCalendarDateByDays(
        upd.dd,
        upd.mm,
        upd.yyyy,
        upd.mins < WORKDAY_START_MINUTES ? -1 : 0
      ),
      shift: shiftFromMinutes(upd.mins),
    };
  }

  const base = upd || parseDateTimeComponents(params.date);
  const mins = base?.mins ?? parseTimeMinutes(params.time);
  if (base && mins !== null) {
    return {
      workDate: shiftCalendarDateByDays(
        base.dd,
        base.mm,
        base.yyyy,
        mins < WORKDAY_START_MINUTES ? -1 : 0
      ),
      shift: shiftFromMinutes(mins),
    };
  }

  const workDate = base
    ? shiftCalendarDateByDays(base.dd, base.mm, base.yyyy, 0)
    : "";
  const shift = normalizeShiftName(params.fallbackCa) || "Ca 1";
  return { workDate, shift };
}
