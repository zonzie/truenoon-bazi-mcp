/**
 * Deterministic True Solar Time (真太阳时 / 真太陽時 / 진태양시) Engine
 *
 * Combines:
 * 1. Historical IANA timezone wall-clock resolution (including DST overlap and DST spring-forward gap detection)
 * 2. Geographic longitude offset normalized into [-180°, +180°] (4 minutes per degree from standard meridian)
 * 3. Astronomical Equation of Time (EoT) approximation for Earth's orbital eccentricity and axial obliquity
 */

export type TrueSolarClockQuality = "unique" | "dst_overlap" | "dst_gap";

export interface TrueSolarTimeInput {
  /** Civil birth date in YYYY-MM-DD */
  birthDate: string;
  /** Local wall-clock time in HH:MM (24-hour) */
  birthTime: string;
  /** Geographic longitude in decimal degrees (-180 to +180, East positive, West negative) */
  longitude: number;
  /** IANA timezone identifier at birthplace (e.g. "Europe/London", "Asia/Taipei", "Asia/Tokyo", "Asia/Seoul", "America/New_York") */
  timeZone: string;
}

export interface TrueSolarTimeResult {
  date: string;
  time: string;
  dayShift: -1 | 0 | 1;
  totalCorrectionMinutes: number;
  longitudeCorrectionMinutes: number;
  equationOfTimeMinutes: number;
  timezoneOffsetMinutes: number;
  standardMeridianDegrees: number;
  clockQuality: TrueSolarClockQuality;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function parseIsoDate(value: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    throw new Error(`Invalid date "${value}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Non-existent calendar date "${value}".`);
  }
  if (year < 1900 || year > 2100) {
    throw new Error(`Year ${year} is outside supported astronomical range (1900..2100).`);
  }
  return { year, month, day };
}

export function parseClockTime(value: string): { hour: number; minute: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) {
    throw new Error(`Invalid time "${value}". Expected 24-hour HH:MM (00:00..23:59).`);
  }
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

function getDayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 1);
  const current = Date.UTC(year, month - 1, day);
  return Math.floor((current - start) / 86_400_000) + 1;
}

export function computeEquationOfTimeMinutes(year: number, month: number, day: number): number {
  const dayOfYear = getDayOfYear(year, month, day);
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

export function normalizeLongitudeDeltaDegrees(delta: number): number {
  let value = delta % 360;
  if (value > 180) value -= 360;
  if (value < -180) value += 360;
  return value;
}

interface WallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function readWallClockParts(utcMillis: number, timeZone: string): WallClockParts {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    throw new Error(`Invalid IANA timeZone "${timeZone}".`);
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(utcMillis)).map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function offsetMinutesAtUtc(timeZone: string, utcMillis: number): number {
  const parts = readWallClockParts(utcMillis, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return Math.round((asUtc - utcMillis) / 60_000);
}

function resolveLocalWallClock(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
):
  | { ok: true; utcMillis: number; offsetMinutes: number; clockQuality: "unique" | "dst_overlap" }
  | { ok: false; clockQuality: "dst_gap" } {
  const wallMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  const matched = new Map<number, number>();

  for (const probeHours of [-36, -24, -14, -12, -6, -3, -1, 0, 1, 3, 6, 12, 14, 24, 36]) {
    const probeUtc = wallMs - probeHours * 3_600_000;
    const candidateOffset = offsetMinutesAtUtc(timeZone, probeUtc);
    const candidateUtc = wallMs - candidateOffset * 60_000;
    const check = readWallClockParts(candidateUtc, timeZone);
    if (
      check.year === year &&
      check.month === month &&
      check.day === day &&
      check.hour === hour &&
      check.minute === minute
    ) {
      matched.set(candidateUtc, offsetMinutesAtUtc(timeZone, candidateUtc));
    }
  }

  if (matched.size === 0) {
    return { ok: false, clockQuality: "dst_gap" };
  }

  const sorted = [...matched.entries()].sort((a, b) => a[0] - b[0]);
  const [utcMillis, offsetMinutes] = sorted[0];
  return {
    ok: true,
    utcMillis,
    offsetMinutes,
    clockQuality: sorted.length > 1 ? "dst_overlap" : "unique",
  };
}

export function calculateTrueSolarTime(input: TrueSolarTimeInput): TrueSolarTimeResult {
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    throw new Error(`Longitude must be within [-180, 180], received ${input.longitude}.`);
  }

  const { year, month, day } = parseIsoDate(input.birthDate);
  const { hour, minute } = parseClockTime(input.birthTime);
  const resolved = resolveLocalWallClock(input.timeZone, year, month, day, hour, minute);

  if (!resolved.ok) {
    return {
      date: input.birthDate,
      time: input.birthTime,
      dayShift: 0,
      totalCorrectionMinutes: 0,
      longitudeCorrectionMinutes: 0,
      equationOfTimeMinutes: 0,
      timezoneOffsetMinutes: 0,
      standardMeridianDegrees: 0,
      clockQuality: "dst_gap",
    };
  }

  const standardMeridianDegrees = (resolved.offsetMinutes / 60) * 15;
  const longitudeDelta = normalizeLongitudeDeltaDegrees(input.longitude - standardMeridianDegrees);
  const longitudeCorrectionMinutes = longitudeDelta * 4;
  const equationOfTimeMinutes = computeEquationOfTimeMinutes(year, month, day);
  const totalCorrectionMinutes = longitudeCorrectionMinutes + equationOfTimeMinutes;

  const baseMinutes = hour * 60 + minute + Math.round(totalCorrectionMinutes);
  const dayShiftRaw = Math.floor(baseMinutes / 1440);
  const dayShift = (dayShiftRaw < 0 ? -1 : dayShiftRaw > 0 ? 1 : 0) as -1 | 0 | 1;
  const wrappedMinutes = ((baseMinutes % 1440) + 1440) % 1440;

  const shiftedDate = new Date(Date.UTC(year, month - 1, day + dayShiftRaw));
  const outDate = `${shiftedDate.getUTCFullYear()}-${pad2(shiftedDate.getUTCMonth() + 1)}-${pad2(shiftedDate.getUTCDate())}`;
  const outTime = `${pad2(Math.floor(wrappedMinutes / 60))}:${pad2(wrappedMinutes % 60)}`;

  return {
    date: outDate,
    time: outTime,
    dayShift,
    totalCorrectionMinutes: Number(totalCorrectionMinutes.toFixed(2)),
    longitudeCorrectionMinutes: Number(longitudeCorrectionMinutes.toFixed(2)),
    equationOfTimeMinutes: Number(equationOfTimeMinutes.toFixed(2)),
    timezoneOffsetMinutes: resolved.offsetMinutes,
    standardMeridianDegrees: Number(standardMeridianDegrees.toFixed(2)),
    clockQuality: resolved.clockQuality,
  };
}
