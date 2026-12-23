/**
 * Deterministic Nine Star Ki (九星気学 / 九星气学 / 구성기학) Engine
 *
 * Strictly enforces astronomical solar-term boundaries (Li Chun 立春 for Principal Star,
 * 12 JieQi solar month boundaries for Month Star, Lo Shu flying palace for Inclination Star,
 * and lunar-typescript Day Nine Star).
 */

import { Solar } from "lunar-typescript";
import type { ElementKey } from "./bazi.js";
import { parseClockTime, parseIsoDate } from "./true-solar-time.js";

export type StarNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface NineStarDescriptor {
  number: StarNumber;
  nameEn: string;
  nameZh: string;
  nameJa: string;
  element: ElementKey;
  trigram: string;
  direction: string;
  archetypeEn: string;
  archetypeZh: string;
}

export const NINE_STAR_CATALOG: Record<StarNumber, NineStarDescriptor> = {
  1: {
    number: 1,
    nameEn: "1 White Water",
    nameZh: "一白水星（坎）",
    nameJa: "一白水星（いっぱくすいせい）",
    element: "water",
    trigram: "☵ Kan",
    direction: "North",
    archetypeEn: "The Deep Current — adaptable, observant, quietly resilient",
    archetypeZh: "深流洞察者 · 外柔内韧、敏锐沉潜",
  },
  2: {
    number: 2,
    nameEn: "2 Black Earth",
    nameZh: "二黑土星（坤）",
    nameJa: "二黒土星（じこくどせい）",
    element: "earth",
    trigram: "☷ Kun",
    direction: "Southwest",
    archetypeEn: "The Fertile Ground — nurturing, steady, detail-anchored",
    archetypeZh: "厚土守护者 · 踏实包容、善于托底",
  },
  3: {
    number: 3,
    nameEn: "3 Jade Wood",
    nameZh: "三碧木星（震）",
    nameJa: "三碧木星（さんぺきもくせい）",
    element: "wood",
    trigram: "☳ Zhen",
    direction: "East",
    archetypeEn: "The First Thunder — pioneering, kinetic, candid",
    archetypeZh: "春雷破局者 · 直率果敢、行动先行",
  },
  4: {
    number: 4,
    nameEn: "4 Green Wood",
    nameZh: "四绿木星（巽）",
    nameJa: "四緑木星（しろくもくせい）",
    element: "wood",
    trigram: "☴ Xun",
    direction: "Southeast",
    archetypeEn: "The Trade Wind — diplomatic, harmonizing, far-reaching",
    archetypeZh: "长风协调者 · 温和通达、善结善缘",
  },
  5: {
    number: 5,
    nameEn: "5 Yellow Earth",
    nameZh: "五黄土星（中宫）",
    nameJa: "五黄土星（ごおうどせい）",
    element: "earth",
    trigram: "✦ Center",
    direction: "Center",
    archetypeEn: "The Axis — magnetic gravity, commanding, transformative",
    archetypeZh: "中宫引力核 · 气场强烈、掌控中枢",
  },
  6: {
    number: 6,
    nameEn: "6 White Metal",
    nameZh: "六白金星（乾）",
    nameJa: "六白金星（ろっぱくきんせい）",
    element: "metal",
    trigram: "☰ Qian",
    direction: "Northwest",
    archetypeEn: "The Architect — principled, exacting, standard-setting",
    archetypeZh: "天穹定规者 · 重视秩序、高标自律",
  },
  7: {
    number: 7,
    nameEn: "7 Red Metal",
    nameZh: "七赤金星（兑）",
    nameJa: "七赤金星（しちせききんせい）",
    element: "metal",
    trigram: "☱ Dui",
    direction: "West",
    archetypeEn: "The Raconteur — articulate, aesthetically sharp, magnetic",
    archetypeZh: "悦泽鉴赏家 · 妙语审美、善于破冰",
  },
  8: {
    number: 8,
    nameEn: "8 White Earth",
    nameZh: "八白土星（艮）",
    nameJa: "八白土星（はっぱくどせい）",
    element: "earth",
    trigram: "艮 Gen",
    direction: "Northeast",
    archetypeEn: "The Mountain — deliberate, accumulative, turning-point builder",
    archetypeZh: "崇山筑基者 · 沉稳蓄力、大器守成",
  },
  9: {
    number: 9,
    nameEn: "9 Purple Fire",
    nameZh: "九紫火星（离）",
    nameJa: "九紫火星（きゅうしかせい）",
    element: "fire",
    trigram: "☲ Li",
    direction: "South",
    archetypeEn: "The Prism — radiant, discerning, visionary",
    archetypeZh: "离火显影者 · 直觉明亮、审美敏锐",
  },
};

// Original Lo Shu base square (row 0 = South top, row 2 = North bottom):
// SE(4) S(9) SW(2)
// E(3)  C(5) W(7)
// NE(8) N(1) NW(6)
const LO_SHU_BASE: readonly StarNumber[] = [4, 9, 2, 3, 5, 7, 8, 1, 6];

// Month star table indexed by (principalGroup: 0=[1,4,7], 1=[2,5,8], 2=[3,6,9]) and solarMonth (1=寅月 Feb .. 12=丑月 Jan)
const MONTH_STAR_TABLE: ReadonlyArray<readonly StarNumber[]> = [
  [8, 7, 6, 5, 4, 3, 2, 1, 9, 8, 7, 6], // Principal 1, 4, 7
  [2, 1, 9, 8, 7, 6, 5, 4, 3, 2, 1, 9], // Principal 2, 5, 8
  [5, 4, 3, 2, 1, 9, 8, 7, 6, 5, 4, 3], // Principal 3, 6, 9
];

const JIE_TERMS = [
  "立春",
  "惊蛰",
  "清明",
  "立夏",
  "芒种",
  "小暑",
  "立秋",
  "白露",
  "寒露",
  "立冬",
  "大雪",
  "小寒",
] as const;

function mod9Star(n: number): StarNumber {
  const m = ((n - 1) % 9 + 9) % 9 + 1;
  return m as StarNumber;
}

export function principalStarForSolarYear(solarYear: number): StarNumber {
  // Reference: 1984 -> 7 Red, formula ((11 - (year % 9)) % 9) or mod9Star(11 - (year % 9))
  return mod9Star(11 - (solarYear % 9));
}

export function computeInclinationStar(principal: StarNumber, month: StarNumber): StarNumber {
  // When `month` sits in Center (5), visiting star at palace base `b` is mod9Star(month + (b - 5)).
  // Find which base palace `b` holds `principal`: principal = mod9Star(month + b - 5) => b = mod9Star(principal - month + 5).
  // If principal lands in Center (b === 5, i.e. principal === month), classic Kyusei Kigaku maps Center inclination to Principal itself (5).
  return mod9Star(principal - month + 5);
}

export interface NineStarKiInput {
  birthDate: string; // YYYY-MM-DD
  birthTime?: string | null; // optional HH:MM (UTC+8 or local if timeZone given) for exact Li Chun day precision
  partnerBirthDate?: string | null; // optional second person YYYY-MM-DD for compatibility
}

export interface NineStarKiResult {
  code: string; // e.g. "8-5-8"
  solarYear: number;
  solarMonthIndex: number; // 1..12 starting at Li Chun
  activeSolarTermZh: string;
  liChunCutoffCst: string;
  isBeforeLiChunInCalendarYear: boolean;
  principalStar: NineStarDescriptor;
  monthStar: NineStarDescriptor;
  inclinationStar: NineStarDescriptor;
  dayStarNumber: StarNumber;
  monthLoShuGrid: number[][];
  compatibility?: {
    partnerBirthDate: string;
    partnerCode: string;
    partnerPrincipal: NineStarDescriptor;
    partnerMonth: NineStarDescriptor;
    outerRelation: string;
    innerRelation: string;
  };
}

const GENERATES: Record<ElementKey, ElementKey> = {
  wood: "fire",
  fire: "earth",
  earth: "metal",
  metal: "water",
  water: "wood",
};
const CONTROLS: Record<ElementKey, ElementKey> = {
  wood: "earth",
  fire: "metal",
  earth: "water",
  metal: "wood",
  water: "fire",
};

function describeElementRelation(a: ElementKey, b: ElementKey): string {
  if (a === b) return `Companion Resonance (${a} = ${b} / 比和同气)`;
  if (GENERATES[a] === b) return `Nurturing Flow (${a} generates ${b} / 相生滋养)`;
  if (GENERATES[b] === a) return `Supported Flow (${b} generates ${a} / 得生受助)`;
  if (CONTROLS[a] === b) return `Directing Tension (${a} shapes ${b} / 主导克制)`;
  return `Challenging Catalyst (${b} shapes ${a} / 磨合激发)`;
}

function solveSingleNineStar(birthDate: string, birthTime?: string | null) {
  const { year, month, day } = parseIsoDate(birthDate);
  const { hour, minute } = birthTime ? parseClockTime(birthTime) : { hour: 12, minute: 0 };

  const birthSolar = Solar.fromYmdHms(year, month, day, hour, minute, 0);
  const birthYmdHms = birthSolar.toYmdHms();

  const thisYearLiChun = Solar.fromYmdHms(year, 2, 10, 12, 0, 0).getLunar().getJieQiTable()["立春"];
  const liChunStr = thisYearLiChun.toYmdHms();
  const isBeforeLiChun = birthYmdHms < liChunStr;
  const solarYear = isBeforeLiChun ? year - 1 : year;

  // Gather the 12 Jie boundaries of `solarYear` (from solarYear's 立春 through solarYear+1's 小寒)
  const tableA = Solar.fromYmdHms(solarYear, 6, 15, 12, 0, 0).getLunar().getJieQiTable();
  const tableB = Solar.fromYmdHms(solarYear + 1, 2, 10, 12, 0, 0).getLunar().getJieQiTable();

  const boundaries: Array<{ idx: number; name: string; ts: string }> = [];
  for (let i = 0; i < 11; i += 1) {
    const termName = JIE_TERMS[i];
    boundaries.push({ idx: i + 1, name: termName, ts: tableA[termName].toYmdHms() });
  }
  boundaries.push({ idx: 12, name: "小寒", ts: tableB["小寒"].toYmdHms() });

  let solarMonthIndex = 1;
  let activeSolarTermZh = "立春";
  for (const b of boundaries) {
    if (birthYmdHms >= b.ts) {
      solarMonthIndex = b.idx;
      activeSolarTermZh = b.name;
    }
  }

  const principal = principalStarForSolarYear(solarYear);
  const group = (principal - 1) % 3;
  const monthStar = MONTH_STAR_TABLE[group][solarMonthIndex - 1];
  const inclination = computeInclinationStar(principal, monthStar);

  const dayStarRaw = birthSolar.getLunar().getDayNineStar().getNumber();
  const dayStarNumber = mod9Star(Number(dayStarRaw) || 1);

  const loShuFlat = LO_SHU_BASE.map((base) => mod9Star(monthStar + base - 5));
  const monthLoShuGrid = [
    loShuFlat.slice(0, 3),
    loShuFlat.slice(3, 6),
    loShuFlat.slice(6, 9),
  ];

  return {
    code: `${principal}-${monthStar}-${inclination}`,
    solarYear,
    solarMonthIndex,
    activeSolarTermZh,
    liChunCutoffCst: liChunStr.slice(0, 16),
    isBeforeLiChunInCalendarYear: isBeforeLiChun,
    principalStar: NINE_STAR_CATALOG[principal],
    monthStar: NINE_STAR_CATALOG[monthStar],
    inclinationStar: NINE_STAR_CATALOG[inclination],
    dayStarNumber,
    monthLoShuGrid,
  };
}

export function calculateNineStarKi(input: NineStarKiInput): NineStarKiResult {
  const main = solveSingleNineStar(input.birthDate, input.birthTime);
  if (!input.partnerBirthDate) {
    return main;
  }
  const partner = solveSingleNineStar(input.partnerBirthDate, null);
  return {
    ...main,
    compatibility: {
      partnerBirthDate: input.partnerBirthDate,
      partnerCode: partner.code,
      partnerPrincipal: partner.principalStar,
      partnerMonth: partner.monthStar,
      outerRelation: describeElementRelation(main.principalStar.element, partner.principalStar.element),
      innerRelation: describeElementRelation(main.monthStar.element, partner.monthStar.element),
    },
  };
}
