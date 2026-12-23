/**
 * Deterministic 12-Palace Zi Wei Dou Shu (紫微斗数 / 紫微斗數 / 자미두수) Engine
 *
 * Wraps iztro@2.6.1 with True Solar Time normalization, late-Zi next-day rollover convention,
 * Major/Minor/Adjective stars with Brightness (庙旺平陷), Four Transformations (四化),
 * 10-year Decadal ranges, and San-Fang-Si-Zheng (三方四正) sightlines.
 */

import { astro } from "iztro";
import {
  calculateTrueSolarTime,
  parseClockTime,
  parseIsoDate,
  type TrueSolarTimeResult,
} from "./true-solar-time.js";
import type { Gender } from "./bazi.js";

export interface ZiweiInput {
  birthDate: string; // YYYY-MM-DD
  birthTime: string; // HH:MM
  gender: Gender;
  longitude?: number | null;
  timeZone?: string | null;
}

export interface ZiweiStarItem {
  name: string;
  brightness: string | null;
  mutagen: string | null; // 禄 / 权 / 科 / 忌
}

export interface ZiweiPalaceItem {
  index: number;
  nameZh: string;
  nameEn: string;
  ganZhi: string;
  heavenlyStem: string;
  earthlyBranch: string;
  isLifePalace: boolean;
  isBodyPalace: boolean;
  decadalAgeRange: [number, number];
  majorStars: ZiweiStarItem[];
  minorStars: ZiweiStarItem[];
  adjectiveStars: string[];
  sanFangSiZheng: {
    oppositePalace: string;
    trinePalaces: [string, string];
  };
}

export interface ZiweiChartResult {
  timeStandard: "true_solar_time" | "civil_clock";
  effectiveSolarDate: string;
  effectiveSolarTime: string;
  engineDateAfterLateZi: string;
  shichenIndex: number;
  trueSolarTime: TrueSolarTimeResult | null;
  lunarDate: string;
  fiveElementsBureau: string;
  soulStar: string; // 命主
  bodyStar: string; // 身主
  lifePalaceName: string;
  bodyPalaceName: string;
  palaces: ZiweiPalaceItem[];
}

const PALACE_EN: Record<string, string> = {
  命宫: "Life Palace (Ming)",
  兄弟: "Siblings Palace",
  夫妻: "Spouse Palace",
  子女: "Children Palace",
  财帛: "Wealth Palace",
  疾厄: "Health Palace",
  迁移: "Travel / Migration Palace",
  仆役: "Friends / Allies Palace",
  官禄: "Career Palace",
  田宅: "Property / Home Palace",
  福德: "Spirit / Fortune Palace",
  父母: "Parents Palace",
};

export function calculateZiweiChart(input: ZiweiInput): ZiweiChartResult {
  parseIsoDate(input.birthDate);
  parseClockTime(input.birthTime);

  let effectiveSolarDate = input.birthDate;
  let effectiveSolarTime = input.birthTime.trim();
  let timeStandard: ZiweiChartResult["timeStandard"] = "civil_clock";
  let tst: TrueSolarTimeResult | null = null;

  if (input.longitude != null && input.timeZone) {
    tst = calculateTrueSolarTime({
      birthDate: input.birthDate,
      birthTime: effectiveSolarTime,
      longitude: input.longitude,
      timeZone: input.timeZone,
    });
    if (tst.clockQuality === "dst_gap") {
      throw new Error(
        `Local birth time ${input.birthTime} falls inside a DST spring-forward gap in ${input.timeZone}.`,
      );
    }
    effectiveSolarDate = tst.date;
    effectiveSolarTime = tst.time;
    timeStandard = "true_solar_time";
  }

  const rawHour = Number(effectiveSolarTime.slice(0, 2));
  const rawTimeIndex = Math.floor((rawHour + 1) / 2); // 12 = 23:00..23:59 late Zi
  const baseDate = new Date(`${effectiveSolarDate}T12:00:00Z`);
  if (rawTimeIndex === 12) {
    baseDate.setUTCDate(baseDate.getUTCDate() + 1);
  }
  const engineDate = baseDate.toISOString().slice(0, 10);
  const shichenIndex = rawTimeIndex % 12;

  const { algorithm, dayDivide, yearDivide, horoscopeDivide, ageDivide } = astro.getConfig();
  const prev = { algorithm, dayDivide, yearDivide, horoscopeDivide, ageDivide };
  try {
    const astrolabe = astro.withOptions({
      type: "solar",
      dateStr: engineDate,
      timeIndex: shichenIndex,
      gender: input.gender,
      fixLeap: true,
      language: "zh-CN",
      astroType: "heaven",
      config: {
        algorithm: "default",
        dayDivide: "forward",
        yearDivide: "normal",
        horoscopeDivide: "normal",
        ageDivide: "normal",
      },
    });

    const rawPalaces = astrolabe.palaces;
    const palaces: ZiweiPalaceItem[] = rawPalaces.map((p, idx) => {
      const opp = rawPalaces[(idx + 6) % 12];
      const trineA = rawPalaces[(idx + 4) % 12];
      const trineB = rawPalaces[(idx + 8) % 12];

      return {
        index: idx,
        nameZh: p.name,
        nameEn: PALACE_EN[p.name] ?? p.name,
        ganZhi: `${p.heavenlyStem}${p.earthlyBranch}`,
        heavenlyStem: p.heavenlyStem,
        earthlyBranch: p.earthlyBranch,
        isLifePalace: p.name === "命宫",
        isBodyPalace: p.isBodyPalace,
        decadalAgeRange: [p.decadal.range[0], p.decadal.range[1]],
        majorStars: p.majorStars.map((s) => ({
          name: s.name,
          brightness: s.brightness || null,
          mutagen: s.mutagen || null,
        })),
        minorStars: p.minorStars.map((s) => ({
          name: s.name,
          brightness: s.brightness || null,
          mutagen: s.mutagen || null,
        })),
        adjectiveStars: p.adjectiveStars.map((s) => s.name),
        sanFangSiZheng: {
          oppositePalace: `${opp.name} (${opp.heavenlyStem}${opp.earthlyBranch})`,
          trinePalaces: [
            `${trineA.name} (${trineA.heavenlyStem}${trineA.earthlyBranch})`,
            `${trineB.name} (${trineB.heavenlyStem}${trineB.earthlyBranch})`,
          ],
        },
      };
    });

    const lifePalace = palaces.find((p) => p.isLifePalace) ?? palaces[0];
    const bodyPalace = palaces.find((p) => p.isBodyPalace) ?? palaces[0];

    return {
      timeStandard,
      effectiveSolarDate,
      effectiveSolarTime,
      engineDateAfterLateZi: engineDate,
      shichenIndex,
      trueSolarTime: tst,
      lunarDate: astrolabe.lunarDate,
      fiveElementsBureau: astrolabe.fiveElementsClass,
      soulStar: astrolabe.soul,
      bodyStar: astrolabe.body,
      lifePalaceName: `${lifePalace.nameZh} (${lifePalace.ganZhi})`,
      bodyPalaceName: `${bodyPalace.nameZh} (${bodyPalace.ganZhi})`,
      palaces,
    };
  } finally {
    astro.config(prev);
  }
}
