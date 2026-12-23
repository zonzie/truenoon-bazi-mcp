/**
 * Sexagenary GanZhi Calendar (六十甲子干支历) Forward & Reverse Date Lookup Engine
 *
 * Solves one of the hardest LLM failure modes: converting between Gregorian dates
 * and Four-Pillar Sexagenary GanZhi (including reverse lookup from Four Pillars back to Gregorian dates!).
 */

import { Solar } from "lunar-typescript";
import { parseClockTime, parseIsoDate } from "./true-solar-time.js";

const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] as const;

export const JIAZI_60: readonly string[] = Array.from({ length: 60 }, (_, i) => `${STEMS[i % 10]}${BRANCHES[i % 12]}`);
const JIAZI_INDEX = new Map<string, number>(JIAZI_60.map((gz, i) => [gz, i]));

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function assertValidJiazi(ganZhi: string, fieldLabel = "GanZhi"): number {
  const trimmed = ganZhi.trim();
  const idx = JIAZI_INDEX.get(trimmed);
  if (idx === undefined) {
    throw new Error(
      `Invalid ${fieldLabel} "${ganZhi}". Must be one of the 60 valid Sexagenary pairs (e.g. 甲子, 癸亥, 丁未).`,
    );
  }
  return idx;
}

export interface GanzhiCalendarResult {
  solarDate: string;
  solarTime: string;
  lunarDateZh: string;
  isLeapLunarMonth: boolean;
  pillars: {
    year: string;
    month: string;
    day: string;
    hour: string;
  };
  naYin: {
    year: string;
    month: string;
    day: string;
    hour: string;
  };
  currentOrPrevJieQi: { name: string; timestampCst: string } | null;
  nextJieQi: { name: string; timestampCst: string } | null;
}

export function convertGregorianToGanzhi(date: string, time = "12:00"): GanzhiCalendarResult {
  const { year, month, day } = parseIsoDate(date);
  const { hour, minute } = parseClockTime(time);
  const solar = Solar.fromYmdHms(year, month, day, hour, minute, 0);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();
  ec.setSect(1);

  const prevJq = lunar.getPrevJieQi(true);
  const nextJq = lunar.getNextJieQi(false);

  return {
    solarDate: date,
    solarTime: time,
    lunarDateZh: `${lunar.getYearInGanZhi()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    isLeapLunarMonth: lunar.getMonth() < 0,
    pillars: {
      year: ec.getYear(),
      month: ec.getMonth(),
      day: ec.getDay(),
      hour: ec.getTime(),
    },
    naYin: {
      year: ec.getYearNaYin(),
      month: ec.getMonthNaYin(),
      day: ec.getDayNaYin(),
      hour: ec.getTimeNaYin(),
    },
    currentOrPrevJieQi: prevJq
      ? { name: prevJq.getName(), timestampCst: prevJq.getSolar().toYmdHms().slice(0, 16) }
      : null,
    nextJieQi: nextJq
      ? { name: nextJq.getName(), timestampCst: nextJq.getSolar().toYmdHms().slice(0, 16) }
      : null,
  };
}

export interface ReverseLookupInput {
  yearGanZhi?: string;
  monthGanZhi?: string;
  dayGanZhi?: string;
  hourGanZhi?: string;
  minYear?: number;
  maxYear?: number;
}

export interface ReverseDateMatch {
  isoDate: string;
  hourWindow: string | null;
  yearGanZhi: string;
  monthGanZhi: string;
  dayGanZhi: string;
  hourGanZhi: string | null;
  lunarDateZh: string;
}

const BRANCH_HOUR_WINDOWS: Record<string, { sampleHour: number; window: string }> = {
  子: { sampleHour: 0, window: "00:00–00:59 (Early Zi)" },
  丑: { sampleHour: 2, window: "01:00–02:59" },
  寅: { sampleHour: 4, window: "03:00–04:59" },
  卯: { sampleHour: 6, window: "05:00–06:59" },
  辰: { sampleHour: 8, window: "07:00–08:59" },
  巳: { sampleHour: 10, window: "09:00–10:59" },
  午: { sampleHour: 12, window: "11:00–12:59" },
  未: { sampleHour: 14, window: "13:00–14:59" },
  申: { sampleHour: 16, window: "15:00–16:59" },
  酉: { sampleHour: 18, window: "17:00–18:59" },
  戌: { sampleHour: 20, window: "19:00–20:59" },
  亥: { sampleHour: 22, window: "21:00–22:59" },
};

export function reverseLookupPillars(input: ReverseLookupInput): {
  searchedRange: [number, number];
  totalMatches: number;
  matches: ReverseDateMatch[];
} {
  const minYear = Math.max(1900, input.minYear ?? 1924);
  const maxYear = Math.min(2100, input.maxYear ?? 2044);
  if (minYear > maxYear) {
    throw new Error(`minYear (${minYear}) must be <= maxYear (${maxYear}).`);
  }
  if (!input.yearGanZhi && !input.dayGanZhi) {
    throw new Error("Provide at least yearGanZhi or dayGanZhi to perform a reverse lookup.");
  }

  const targetYearIdx = input.yearGanZhi ? assertValidJiazi(input.yearGanZhi, "yearGanZhi") : null;
  if (input.monthGanZhi) assertValidJiazi(input.monthGanZhi, "monthGanZhi");
  const targetDayIdx = input.dayGanZhi ? assertValidJiazi(input.dayGanZhi, "dayGanZhi") : null;
  if (input.hourGanZhi) assertValidJiazi(input.hourGanZhi, "hourGanZhi");

  const matches: ReverseDateMatch[] = [];

  // Candidate Gregorian years: remember a BaZi year spans ~Feb 4 of solarYear to ~Feb 4 of solarYear+1!
  const candidateYears: number[] = [];
  for (let y = minYear; y <= maxYear; y += 1) {
    if (targetYearIdx !== null) {
      const yIdxA = (((y - 1984) % 60) + 60) % 60;
      const yIdxB = (((y - 1 - 1984) % 60) + 60) % 60;
      if (yIdxA !== targetYearIdx && yIdxB !== targetYearIdx) continue;
    }
    candidateYears.push(y);
  }

  for (const y of candidateYears) {
    const jan1 = Solar.fromYmdHms(y, 1, 1, 12, 0, 0);
    const jan1DayIdx = JIAZI_INDEX.get(jan1.getLunar().getEightChar().getDay()) ?? 0;
    const step = targetDayIdx !== null ? 60 : 1;
    const startOffset = targetDayIdx !== null ? (targetDayIdx - jan1DayIdx + 60) % 60 : 0;

    for (let offset = startOffset; offset < 366; offset += step) {
      const daySolar = jan1.next(offset);
      if (daySolar.getYear() !== y) break;

      const sampleHourInfo = input.hourGanZhi
        ? BRANCH_HOUR_WINDOWS[input.hourGanZhi.trim()[1]]
        : null;
      const probeSolar = sampleHourInfo
        ? Solar.fromYmdHms(
            daySolar.getYear(),
            daySolar.getMonth(),
            daySolar.getDay(),
            sampleHourInfo.sampleHour,
            30,
            0,
          )
        : daySolar;

      const lunar = probeSolar.getLunar();
      const ec = lunar.getEightChar();
      ec.setSect(1);

      if (input.yearGanZhi && ec.getYear() !== input.yearGanZhi.trim()) continue;
      if (input.monthGanZhi && ec.getMonth() !== input.monthGanZhi.trim()) continue;
      if (input.dayGanZhi && ec.getDay() !== input.dayGanZhi.trim()) continue;
      if (input.hourGanZhi && ec.getTime() !== input.hourGanZhi.trim()) continue;

      matches.push({
        isoDate: `${probeSolar.getYear()}-${pad2(probeSolar.getMonth())}-${pad2(probeSolar.getDay())}`,
        hourWindow: sampleHourInfo ? sampleHourInfo.window : null,
        yearGanZhi: ec.getYear(),
        monthGanZhi: ec.getMonth(),
        dayGanZhi: ec.getDay(),
        hourGanZhi: input.hourGanZhi ? ec.getTime() : null,
        lunarDateZh: `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
      });

      if (matches.length >= 120) {
        return { searchedRange: [minYear, maxYear], totalMatches: matches.length, matches };
      }
    }
  }

  return { searchedRange: [minYear, maxYear], totalMatches: matches.length, matches };
}
