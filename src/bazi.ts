/**
 * Deterministic Zi-Ping BaZi (四柱八字 / 四柱推命 / 사주팔자) & Annual Tai Sui Overlay Engine
 *
 * Uses lunar-typescript for exact astronomical JieQi (24 solar terms) pillar boundaries,
 * augmented with True Solar Time correction, 1.5x month-branch weighted hidden stems,
 * Five-Element distribution, Ten Gods, Na Yin, 12 Life Stages, Xun Kong,
 * Stem/Branch Clashes & Harmonies (刑冲合害), 80-year Da Yun cycles, and Annual Tai Sui overlay.
 */

import { Solar } from "lunar-typescript";
import {
  calculateTrueSolarTime,
  parseClockTime,
  parseIsoDate,
  type TrueSolarTimeResult,
} from "./true-solar-time.js";

export type ElementKey = "wood" | "fire" | "earth" | "metal" | "water";
export type Gender = "male" | "female";

export interface BaziInput {
  birthDate: string; // YYYY-MM-DD
  birthTime?: string | null; // HH:MM (omit or set unknownBirthTime=true for 3-pillar chart)
  unknownBirthTime?: boolean;
  gender?: Gender | null;
  longitude?: number | null;
  timeZone?: string | null;
  currentYear?: number;
}

export interface WeightedHiddenStem {
  stem: string;
  element: ElementKey;
  tenGod: string;
  role: "primary" | "secondary" | "residual";
  weight: number;
}

export interface PillarDetail {
  pillar: "year" | "month" | "day" | "hour";
  ganZhi: string;
  stem: string;
  branch: string;
  stemElement: ElementKey;
  branchElement: ElementKey;
  stemPolarity: "yang" | "yin";
  stemTenGod: string;
  hiddenStems: WeightedHiddenStem[];
  naYin: string;
  lifeStage12: string; // 十二长生
  xun: string;
  xunKong: string; // 旬空
}

export interface PillarInteraction {
  scope: "stem" | "branch";
  kind:
    | "stem_combination"
    | "stem_clash"
    | "branch_six_clash"
    | "branch_six_harmony"
    | "branch_three_harmony"
    | "branch_punishment"
    | "branch_six_harm";
  pillars: string[];
  glyphs: string;
  labelZh: string;
  labelEn: string;
}

export interface DaYunCycle {
  index: number;
  ganZhi: string;
  stem: string;
  branch: string;
  stemElement: ElementKey;
  branchElement: ElementKey;
  stemTenGod: string;
  startYear: number;
  endYear: number;
  startAge: number;
  endAge: number;
  xunKong: string;
}

export interface BaziChartResult {
  precisionLevel: "full_four_pillars" | "three_pillars_unknown_hour";
  timeStandard: "true_solar_time" | "civil_clock" | "noon_nominal";
  effectiveSolarDate: string;
  effectiveSolarTime: string;
  trueSolarTime: TrueSolarTimeResult | null;
  dayMaster: {
    stem: string;
    pinyin: string;
    element: ElementKey;
    polarity: "yang" | "yin";
    labelEn: string;
    labelZh: string;
  };
  pillars: {
    year: PillarDetail;
    month: PillarDetail;
    day: PillarDetail;
    hour: PillarDetail | null;
  };
  fiveElements: {
    scores: Record<ElementKey, number>;
    percentages: Record<ElementKey, number>;
    dominant: ElementKey;
    weakest: ElementKey;
    missingInchart: ElementKey[];
  };
  interactions: PillarInteraction[];
  luckCycles: {
    direction: "forward" | "reverse";
    startSolarDate: string;
    startsAfter: { years: number; months: number; days: number };
    cycles: DaYunCycle[];
  } | null;
}

const STEM_META: Record<
  string,
  { pinyin: string; element: ElementKey; polarity: "yang" | "yin"; en: string; zh: string; idx: number }
> = {
  甲: { pinyin: "Jia", element: "wood", polarity: "yang", en: "Jia Yang Wood", zh: "甲阳木", idx: 0 },
  乙: { pinyin: "Yi", element: "wood", polarity: "yin", en: "Yi Yin Wood", zh: "乙阴木", idx: 1 },
  丙: { pinyin: "Bing", element: "fire", polarity: "yang", en: "Bing Yang Fire", zh: "丙阳火", idx: 2 },
  丁: { pinyin: "Ding", element: "fire", polarity: "yin", en: "Ding Yin Fire", zh: "丁阴火", idx: 3 },
  戊: { pinyin: "Wu", element: "earth", polarity: "yang", en: "Wu Yang Earth", zh: "戊阳土", idx: 4 },
  己: { pinyin: "Ji", element: "earth", polarity: "yin", en: "Ji Yin Earth", zh: "己阴土", idx: 5 },
  庚: { pinyin: "Geng", element: "metal", polarity: "yang", en: "Geng Yang Metal", zh: "庚阳金", idx: 6 },
  辛: { pinyin: "Xin", element: "metal", polarity: "yin", en: "Xin Yin Metal", zh: "辛阴金", idx: 7 },
  壬: { pinyin: "Ren", element: "water", polarity: "yang", en: "Ren Yang Water", zh: "壬阳水", idx: 8 },
  癸: { pinyin: "Gui", element: "water", polarity: "yin", en: "Gui Yin Water", zh: "癸阴水", idx: 9 },
};

const BRANCH_ELEMENT: Record<string, { element: ElementKey; animalEn: string; animalZh: string }> = {
  子: { element: "water", animalEn: "Rat", animalZh: "鼠" },
  丑: { element: "earth", animalEn: "Ox", animalZh: "牛" },
  寅: { element: "wood", animalEn: "Tiger", animalZh: "虎" },
  卯: { element: "wood", animalEn: "Rabbit", animalZh: "兔" },
  辰: { element: "earth", animalEn: "Dragon", animalZh: "龙" },
  巳: { element: "fire", animalEn: "Snake", animalZh: "蛇" },
  午: { element: "fire", animalEn: "Horse", animalZh: "马" },
  未: { element: "earth", animalEn: "Goat", animalZh: "羊" },
  申: { element: "metal", animalEn: "Monkey", animalZh: "猴" },
  酉: { element: "metal", animalEn: "Rooster", animalZh: "鸡" },
  戌: { element: "earth", animalEn: "Dog", animalZh: "狗" },
  亥: { element: "water", animalEn: "Pig", animalZh: "猪" },
};

const ELEMENT_ORDER: readonly ElementKey[] = ["wood", "fire", "earth", "metal", "water"];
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

export function computeTenGod(dayMasterStem: string, targetStem: string): { zh: string; en: string } {
  const dm = STEM_META[dayMasterStem];
  const tg = STEM_META[targetStem];
  if (!dm || !tg) return { zh: "未知", en: "Unknown" };
  const samePol = dm.polarity === tg.polarity;
  if (dm.element === tg.element) {
    return samePol ? { zh: "比肩", en: "Friend (Bi Jian)" } : { zh: "劫财", en: "Rob Wealth (Jie Cai)" };
  }
  if (GENERATES[dm.element] === tg.element) {
    return samePol ? { zh: "食神", en: "Eating God (Shi Shen)" } : { zh: "伤官", en: "Hurting Officer (Shang Guan)" };
  }
  if (CONTROLS[dm.element] === tg.element) {
    return samePol ? { zh: "偏财", en: "Indirect Wealth (Pian Cai)" } : { zh: "正财", en: "Direct Wealth (Zheng Cai)" };
  }
  if (CONTROLS[tg.element] === dm.element) {
    return samePol ? { zh: "七杀", en: "Seven Killings (Qi Sha)" } : { zh: "正官", en: "Direct Officer (Zheng Guan)" };
  }
  return samePol ? { zh: "偏印", en: "Indirect Resource (Pian Yin)" } : { zh: "正印", en: "Direct Resource (Zheng Yin)" };
}

const HIDDEN_WEIGHTS: Record<number, readonly number[]> = {
  1: [1.0],
  2: [0.7, 0.3],
  3: [0.6, 0.3, 0.1],
};
const HIDDEN_ROLES = ["primary", "secondary", "residual"] as const;

const STEM_COMBINATIONS: ReadonlyArray<[string, string, string, string]> = [
  ["甲", "己", "甲己合化土", "Jia-Ji Stem Combination (Earth)"],
  ["乙", "庚", "乙庚合化金", "Yi-Geng Stem Combination (Metal)"],
  ["丙", "辛", "丙辛合化水", "Bing-Xin Stem Combination (Water)"],
  ["丁", "壬", "丁壬合化木", "Ding-Ren Stem Combination (Wood)"],
  ["戊", "癸", "戊癸合化火", "Wu-Gui Stem Combination (Fire)"],
];

const STEM_CLASHES: ReadonlyArray<[string, string, string, string]> = [
  ["甲", "庚", "甲庚相冲", "Jia-Geng Stem Clash"],
  ["乙", "辛", "乙辛相冲", "Yi-Xin Stem Clash"],
  ["丙", "壬", "丙壬相冲", "Bing-Ren Stem Clash"],
  ["丁", "癸", "丁癸相冲", "Ding-Gui Stem Clash"],
];

const BRANCH_SIX_CLASHES: ReadonlyArray<[string, string, string, string]> = [
  ["子", "午", "子午六冲", "Zi-Wu Six Clash"],
  ["丑", "未", "丑未六冲", "Chou-Wei Six Clash"],
  ["寅", "申", "寅申六冲", "Yin-Shen Six Clash"],
  ["卯", "酉", "卯酉六冲", "Mao-You Six Clash"],
  ["辰", "戌", "辰戌六冲", "Chen-Xu Six Clash"],
  ["巳", "亥", "巳亥六冲", "Si-Hai Six Clash"],
];

const BRANCH_SIX_HARMONIES: ReadonlyArray<[string, string, string, string]> = [
  ["子", "丑", "子丑六合土", "Zi-Chou Six Harmony (Earth)"],
  ["寅", "亥", "寅亥六合木", "Yin-Hai Six Harmony (Wood)"],
  ["卯", "戌", "卯戌六合火", "Mao-Xu Six Harmony (Fire)"],
  ["辰", "酉", "辰酉六合金", "Chen-You Six Harmony (Metal)"],
  ["巳", "申", "巳申六合水", "Si-Shen Six Harmony (Water)"],
  ["午", "未", "午未六合火土", "Wu-Wei Six Harmony (Fire/Earth)"],
];

const BRANCH_SIX_HARMS: ReadonlyArray<[string, string, string, string]> = [
  ["子", "未", "子未相害", "Zi-Wei Six Harm"],
  ["丑", "午", "丑午相害", "Chou-Wu Six Harm"],
  ["寅", "巳", "寅巳相害", "Yin-Si Six Harm"],
  ["卯", "辰", "卯辰相害", "Mao-Chen Six Harm"],
  ["申", "亥", "申亥相害", "Shen-Hai Six Harm"],
  ["酉", "戌", "酉戌相害", "You-Xu Six Harm"],
];

const BRANCH_PAIR_PUNISHMENTS: ReadonlyArray<[string, string, string, string]> = [
  ["子", "卯", "子卯无礼之刑", "Zi-Mao Uncivil Punishment"],
  ["寅", "巳", "寅巳相刑", "Yin-Si Punishment"],
  ["巳", "申", "巳申相刑", "Si-Shen Punishment"],
  ["寅", "申", "寅申相刑", "Yin-Shen Punishment"],
  ["丑", "戌", "丑戌相刑", "Chou-Xu Punishment"],
  ["戌", "未", "戌未相刑", "Xu-Wei Punishment"],
  ["丑", "未", "丑未相刑", "Chou-Wei Punishment"],
];

const SELF_PUNISHMENT_BRANCHES = new Set(["辰", "午", "酉", "亥"]);

const THREE_HARMONIES: ReadonlyArray<[readonly [string, string, string], string, string]> = [
  [["申", "子", "辰"], "申子辰三合水局", "Shen-Zi-Chen Three Harmony (Water)"],
  [["亥", "卯", "未"], "亥卯未三合木局", "Hai-Mao-Wei Three Harmony (Wood)"],
  [["寅", "午", "戌"], "寅午戌三合火局", "Yin-Wu-Xu Three Harmony (Fire)"],
  [["巳", "酉", "丑"], "巳酉丑三合金局", "Si-You-Chou Three Harmony (Metal)"],
];

function matchPair(a: string, b: string, x: string, y: string): boolean {
  return (a === x && b === y) || (a === y && b === x);
}

function detectPillarInteractions(pillars: PillarDetail[]): PillarInteraction[] {
  const out: PillarInteraction[] = [];

  for (let i = 0; i < pillars.length; i += 1) {
    for (let j = i + 1; j < pillars.length; j += 1) {
      const pA = pillars[i];
      const pB = pillars[j];
      const pairNames = [pA.pillar, pB.pillar];

      for (const [x, y, zh, en] of STEM_COMBINATIONS) {
        if (matchPair(pA.stem, pB.stem, x, y)) {
          out.push({ scope: "stem", kind: "stem_combination", pillars: pairNames, glyphs: `${pA.stem}${pB.stem}`, labelZh: zh, labelEn: en });
        }
      }
      for (const [x, y, zh, en] of STEM_CLASHES) {
        if (matchPair(pA.stem, pB.stem, x, y)) {
          out.push({ scope: "stem", kind: "stem_clash", pillars: pairNames, glyphs: `${pA.stem}${pB.stem}`, labelZh: zh, labelEn: en });
        }
      }
      for (const [x, y, zh, en] of BRANCH_SIX_CLASHES) {
        if (matchPair(pA.branch, pB.branch, x, y)) {
          out.push({ scope: "branch", kind: "branch_six_clash", pillars: pairNames, glyphs: `${pA.branch}${pB.branch}`, labelZh: zh, labelEn: en });
        }
      }
      for (const [x, y, zh, en] of BRANCH_SIX_HARMONIES) {
        if (matchPair(pA.branch, pB.branch, x, y)) {
          out.push({ scope: "branch", kind: "branch_six_harmony", pillars: pairNames, glyphs: `${pA.branch}${pB.branch}`, labelZh: zh, labelEn: en });
        }
      }
      for (const [x, y, zh, en] of BRANCH_SIX_HARMS) {
        if (matchPair(pA.branch, pB.branch, x, y)) {
          out.push({ scope: "branch", kind: "branch_six_harm", pillars: pairNames, glyphs: `${pA.branch}${pB.branch}`, labelZh: zh, labelEn: en });
        }
      }
      for (const [x, y, zh, en] of BRANCH_PAIR_PUNISHMENTS) {
        if (matchPair(pA.branch, pB.branch, x, y)) {
          out.push({ scope: "branch", kind: "branch_punishment", pillars: pairNames, glyphs: `${pA.branch}${pB.branch}`, labelZh: zh, labelEn: en });
        }
      }
      if (pA.branch === pB.branch && SELF_PUNISHMENT_BRANCHES.has(pA.branch)) {
        out.push({
          scope: "branch",
          kind: "branch_punishment",
          pillars: pairNames,
          glyphs: `${pA.branch}${pB.branch}`,
          labelZh: `${pA.branch}${pB.branch}自刑`,
          labelEn: `${pA.branch}-${pB.branch} Self-Punishment`,
        });
      }
    }
  }

  for (const [trio, zh, en] of THREE_HARMONIES) {
    const matchedPillars = pillars.filter((p) => trio.includes(p.branch));
    const distinct = new Set(matchedPillars.map((p) => p.branch));
    if (distinct.size === 3) {
      out.push({
        scope: "branch",
        kind: "branch_three_harmony",
        pillars: matchedPillars.map((p) => p.pillar),
        glyphs: trio.join(""),
        labelZh: zh,
        labelEn: en,
      });
    }
  }

  return out;
}

export function calculateBaziChart(input: BaziInput): BaziChartResult {
  parseIsoDate(input.birthDate);
  const isUnknownHour = Boolean(input.unknownBirthTime || !input.birthTime);

  let effectiveSolarDate = input.birthDate;
  let effectiveSolarTime = isUnknownHour ? "12:00" : input.birthTime!.trim();
  let timeStandard: BaziChartResult["timeStandard"] = isUnknownHour ? "noon_nominal" : "civil_clock";
  let tst: TrueSolarTimeResult | null = null;

  if (!isUnknownHour) {
    parseClockTime(effectiveSolarTime);
    if (input.longitude != null && input.timeZone) {
      tst = calculateTrueSolarTime({
        birthDate: input.birthDate,
        birthTime: effectiveSolarTime,
        longitude: input.longitude,
        timeZone: input.timeZone,
      });
      if (tst.clockQuality !== "dst_gap") {
        effectiveSolarDate = tst.date;
        effectiveSolarTime = tst.time;
        timeStandard = "true_solar_time";
      }
    }
  }

  const { year, month, day } = parseIsoDate(effectiveSolarDate);
  const { hour, minute } = parseClockTime(effectiveSolarTime);
  const solar = Solar.fromYmdHms(year, month, day, hour, minute, 0);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();
  // Use standard day boundary at 00:00 / late-Zi rolls day at 23:00 via sect=1 (classic Zi-Ping)
  ec.setSect(1);

  const dayMasterStem = ec.getDayGan();
  const dmMeta = STEM_META[dayMasterStem];

  function buildPillar(
    pillar: "year" | "month" | "day" | "hour",
    ganZhi: string,
    stem: string,
    branch: string,
    hideGans: string[],
    naYin: string,
    diShi: string,
    xun: string,
    xunKong: string,
  ): PillarDetail {
    const stemInfo = STEM_META[stem];
    const branchInfo = BRANCH_ELEMENT[branch];
    const monthMultiplier = pillar === "month" ? 1.5 : 1.0;
    const baseWeights = HIDDEN_WEIGHTS[hideGans.length] ?? [1.0];

    const hiddenStems: WeightedHiddenStem[] = hideGans.map((hStem, idx) => ({
      stem: hStem,
      element: STEM_META[hStem].element,
      tenGod: computeTenGod(dayMasterStem, hStem).zh,
      role: HIDDEN_ROLES[idx] ?? "residual",
      weight: Number(((baseWeights[idx] ?? 0.1) * monthMultiplier).toFixed(3)),
    }));

    return {
      pillar,
      ganZhi,
      stem,
      branch,
      stemElement: stemInfo.element,
      branchElement: branchInfo.element,
      stemPolarity: stemInfo.polarity,
      stemTenGod: pillar === "day" ? "日主" : computeTenGod(dayMasterStem, stem).zh,
      hiddenStems,
      naYin,
      lifeStage12: diShi,
      xun,
      xunKong,
    };
  }

  const yearPillar = buildPillar(
    "year",
    ec.getYear(),
    ec.getYearGan(),
    ec.getYearZhi(),
    ec.getYearHideGan(),
    ec.getYearNaYin(),
    ec.getYearDiShi(),
    ec.getYearXun(),
    ec.getYearXunKong(),
  );
  const monthPillar = buildPillar(
    "month",
    ec.getMonth(),
    ec.getMonthGan(),
    ec.getMonthZhi(),
    ec.getMonthHideGan(),
    ec.getMonthNaYin(),
    ec.getMonthDiShi(),
    ec.getMonthXun(),
    ec.getMonthXunKong(),
  );
  const dayPillar = buildPillar(
    "day",
    ec.getDay(),
    ec.getDayGan(),
    ec.getDayZhi(),
    ec.getDayHideGan(),
    ec.getDayNaYin(),
    ec.getDayDiShi(),
    ec.getDayXun(),
    ec.getDayXunKong(),
  );
  const hourPillar = isUnknownHour
    ? null
    : buildPillar(
        "hour",
        ec.getTime(),
        ec.getTimeGan(),
        ec.getTimeZhi(),
        ec.getTimeHideGan(),
        ec.getTimeNaYin(),
        ec.getTimeDiShi(),
        ec.getTimeXun(),
        ec.getTimeXunKong(),
      );

  const activePillars = [yearPillar, monthPillar, dayPillar, ...(hourPillar ? [hourPillar] : [])];

  // Weighted Five-Element scores (visible stems = 1.0 each + weighted hidden stems)
  const scores: Record<ElementKey, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const p of activePillars) {
    scores[p.stemElement] += 1.0;
    for (const hs of p.hiddenStems) {
      scores[hs.element] += hs.weight;
    }
  }
  const totalScore = ELEMENT_ORDER.reduce((acc, k) => acc + scores[k], 0) || 1;
  const percentages = Object.fromEntries(
    ELEMENT_ORDER.map((k) => [k, Number(((scores[k] / totalScore) * 100).toFixed(1))]),
  ) as Record<ElementKey, number>;
  const roundedScores = Object.fromEntries(
    ELEMENT_ORDER.map((k) => [k, Number(scores[k].toFixed(2))]),
  ) as Record<ElementKey, number>;

  const sortedElements = [...ELEMENT_ORDER].sort((a, b) => scores[b] - scores[a]);
  const missingInchart = ELEMENT_ORDER.filter((k) => scores[k] === 0);

  // 80-Year Da Yun Luck Cycles (requires gender)
  let luckCycles: BaziChartResult["luckCycles"] = null;
  if (input.gender) {
    const yun = ec.getYun(input.gender === "male" ? 1 : 0);
    const daYunArr = yun.getDaYun();
    const cycles: DaYunCycle[] = [];
    for (let i = 1; i < daYunArr.length && cycles.length < 8; i += 1) {
      const dy = daYunArr[i];
      const gz = dy.getGanZhi();
      if (!gz || gz.length < 2) continue;
      const stem = gz[0];
      const branch = gz[1];
      cycles.push({
        index: cycles.length + 1,
        ganZhi: gz,
        stem,
        branch,
        stemElement: STEM_META[stem].element,
        branchElement: BRANCH_ELEMENT[branch].element,
        stemTenGod: computeTenGod(dayMasterStem, stem).zh,
        startYear: dy.getStartYear(),
        endYear: dy.getEndYear(),
        startAge: dy.getStartAge(),
        endAge: dy.getEndAge(),
        xunKong: dy.getXunKong(),
      });
    }
    luckCycles = {
      direction: yun.isForward() ? "forward" : "reverse",
      startSolarDate: yun.getStartSolar().toYmd(),
      startsAfter: {
        years: yun.getStartYear(),
        months: yun.getStartMonth(),
        days: yun.getStartDay(),
      },
      cycles,
    };
  }

  return {
    precisionLevel: isUnknownHour ? "three_pillars_unknown_hour" : "full_four_pillars",
    timeStandard,
    effectiveSolarDate,
    effectiveSolarTime,
    trueSolarTime: tst,
    dayMaster: {
      stem: dayMasterStem,
      pinyin: dmMeta.pinyin,
      element: dmMeta.element,
      polarity: dmMeta.polarity,
      labelEn: dmMeta.en,
      labelZh: dmMeta.zh,
    },
    pillars: {
      year: yearPillar,
      month: monthPillar,
      day: dayPillar,
      hour: hourPillar,
    },
    fiveElements: {
      scores: roundedScores,
      percentages,
      dominant: sortedElements[0],
      weakest: sortedElements[sortedElements.length - 1],
      missingInchart,
    },
    interactions: detectPillarInteractions(activePillars),
    luckCycles,
  };
}

export interface AnnualOverlayResult {
  targetYear: number;
  annualGanZhi: string;
  annualStem: string;
  annualBranch: string;
  annualZodiacEn: string;
  annualZodiacZh: string;
  annualNaYin: string;
  liChunExactCst: string;
  dayMasterStemTenGod: { zh: string; en: string };
  pillarTriggers: Array<{
    natalPillar: "year" | "month" | "day" | "hour";
    natalGanZhi: string;
    triggers: string[];
  }>;
}

export function analyzeAnnualOverlay(chart: BaziChartResult, targetYear = 2027): AnnualOverlayResult {
  if (!Number.isInteger(targetYear) || targetYear < 1900 || targetYear > 2100) {
    throw new Error(`targetYear must be an integer within 1900..2100, received ${targetYear}.`);
  }
  const midYearSolar = Solar.fromYmdHms(targetYear, 6, 15, 12, 0, 0);
  const lunar = midYearSolar.getLunar();
  const ec = lunar.getEightChar();
  const annualGanZhi = ec.getYear();
  const annualStem = ec.getYearGan();
  const annualBranch = ec.getYearZhi();
  const liChun = Solar.fromYmdHms(targetYear, 2, 10, 12, 0, 0).getLunar().getJieQiTable()["立春"];

  const natalList = [
    chart.pillars.year,
    chart.pillars.month,
    chart.pillars.day,
    ...(chart.pillars.hour ? [chart.pillars.hour] : []),
  ];

  const pillarTriggers: AnnualOverlayResult["pillarTriggers"] = [];
  for (const p of natalList) {
    const triggers: string[] = [];
    if (p.ganZhi === annualGanZhi) {
      triggers.push("Fu Yin / Exact Pillar Duplication (伏吟)");
    }
    if (p.branch === annualBranch) {
      triggers.push(`Value Tai Sui / Same Branch (${annualBranch} 值太岁)`);
    }
    for (const [x, y, zh, en] of STEM_COMBINATIONS) {
      if (matchPair(p.stem, annualStem, x, y)) triggers.push(`${zh} (${en})`);
    }
    for (const [x, y, zh, en] of STEM_CLASHES) {
      if (matchPair(p.stem, annualStem, x, y)) triggers.push(`${zh} (${en})`);
    }
    for (const [x, y, zh, en] of BRANCH_SIX_CLASHES) {
      if (matchPair(p.branch, annualBranch, x, y)) triggers.push(`${zh} (${en} / 冲太岁)`);
    }
    for (const [x, y, zh, en] of BRANCH_SIX_HARMONIES) {
      if (matchPair(p.branch, annualBranch, x, y)) triggers.push(`${zh} (${en} / 合太岁)`);
    }
    for (const [x, y, zh, en] of BRANCH_SIX_HARMS) {
      if (matchPair(p.branch, annualBranch, x, y)) triggers.push(`${zh} (${en} / 害太岁)`);
    }
    for (const [x, y, zh, en] of BRANCH_PAIR_PUNISHMENTS) {
      if (matchPair(p.branch, annualBranch, x, y)) triggers.push(`${zh} (${en} / 刑太岁)`);
    }
    if (triggers.length > 0) {
      pillarTriggers.push({
        natalPillar: p.pillar,
        natalGanZhi: p.ganZhi,
        triggers,
      });
    }
  }

  const branchInfo = BRANCH_ELEMENT[annualBranch];
  return {
    targetYear,
    annualGanZhi,
    annualStem,
    annualBranch,
    annualZodiacEn: branchInfo.animalEn,
    annualZodiacZh: branchInfo.animalZh,
    annualNaYin: ec.getYearNaYin(),
    liChunExactCst: liChun.toYmdHms().slice(0, 16),
    dayMasterStemTenGod: computeTenGod(chart.dayMaster.stem, annualStem),
    pillarTriggers,
  };
}
