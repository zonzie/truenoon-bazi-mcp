/**
 * Truenoon BaZi, True Solar Time, Zi Wei Dou Shu, Nine Star Ki & GanZhi MCP Server
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { analyzeAnnualOverlay, calculateBaziChart } from "./bazi.js";
import { convertGregorianToGanzhi, reverseLookupPillars } from "./ganzhi.js";
import { calculateNineStarKi } from "./nine-star-ki.js";
import { calculateTrueSolarTime } from "./true-solar-time.js";
import { calculateZiweiChart } from "./ziwei.js";

export const SERVER_VERSION = "0.1.0";

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

function formatJsonResult(payload: Record<string, unknown>) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function formatToolError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ error: message }, null, 2),
      },
    ],
  };
}

export function createTruenoonBaziMcpServer(): McpServer {
  const server = new McpServer({
    name: "truenoon-bazi-mcp",
    version: SERVER_VERSION,
  });

  // 1. True Solar Time
  server.tool(
    "calculate_true_solar_time",
    "Convert local civil clock time into exact True Solar Time (真太阳时 / 真太陽時 / 진태양시) using historical IANA timezone + DST rules, longitude offset (4 min/degree), and the astronomical Equation of Time. Essential before plotting Hour or Day Pillars near shichen boundaries.",
    {
      birthDate: z.string().describe("Civil birth date in YYYY-MM-DD (1900..2100)"),
      birthTime: z.string().describe("Local wall-clock time in 24-hour HH:MM"),
      longitude: z.number().min(-180).max(180).describe("Birthplace longitude in decimal degrees (East positive, West negative, e.g. -0.13 for London, 121.56 for Taipei, 139.69 for Tokyo, 126.98 for Seoul)"),
      timeZone: z.string().describe("IANA timezone identifier at birthplace (e.g. 'Europe/London', 'Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul', 'America/Los_Angeles')"),
    },
    READ_ONLY_ANNOTATIONS,
    async (args) => {
      try {
        const result = calculateTrueSolarTime(args);
        return formatJsonResult({
          ...result,
          interactiveVisualCalculator: "https://truenoon.io/true-solar-time-calculator",
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // 2. Full Four Pillars BaZi Chart
  server.tool(
    "calculate_bazi_chart",
    "Deterministically calculate a Zi-Ping BaZi chart (四柱八字 / 四柱推命 / 사주팔자 / Four Pillars of Destiny): Year/Month/Day/Hour GanZhi, Day Master (日主), weighted Five Elements (五行 with 1.5x month command), Hidden Stems (藏干), Ten Gods (十神), Na Yin (纳音), 12 Life Stages (十二长生), Xun Kong (旬空), Stem/Branch Clashes & Harmonies (刑冲合害), and 80-Year Da Yun Luck Cycles (大运). Eliminates LLM calendrical hallucinations.",
    {
      birthDate: z.string().describe("Civil birth date in YYYY-MM-DD (1900..2100)"),
      birthTime: z.string().optional().describe("Local wall-clock birth time in 24-hour HH:MM. Omit if birth hour is unknown."),
      unknownBirthTime: z.boolean().optional().describe("Set true when birth hour is unknown to compute an honest 3-pillar chart without inventing an Hour Pillar."),
      gender: z.enum(["male", "female"]).optional().describe("Required only if 80-year Da Yun luck cycles should be calculated."),
      longitude: z.number().min(-180).max(180).optional().describe("Optional birthplace longitude in decimal degrees for True Solar Time correction."),
      timeZone: z.string().optional().describe("Optional birthplace IANA timezone (required alongside longitude for True Solar Time correction)."),
    },
    READ_ONLY_ANNOTATIONS,
    async (args) => {
      try {
        const chart = calculateBaziChart(args);
        return formatJsonResult({
          ...chart,
          referenceUrls: {
            baziCalculator: "https://truenoon.io/bazi-calculator",
            fiveElementsCalculator: "https://truenoon.io/wuxing-calculator",
            sampleMonograph: "https://truenoon.io/sample-report",
          },
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // 3. 12-Palace Zi Wei Dou Shu Astrolabe
  server.tool(
    "calculate_ziwei_chart",
    "Deterministically calculate a complete 12-Palace Zi Wei Dou Shu astrolabe (紫微斗数 / 紫微斗數 / 자미두수 / Purple Star Astrology) with optional True Solar Time and late-Zi rollover: Five-Element Bureau (五行局), Life & Body Palaces (命宫/身宫), Major & Minor Stars with Brightness (庙旺平陷), Four Transformations (四化 禄权科忌), San-Fang-Si-Zheng (三方四正) sightlines, and 10-year Decadal ranges (大限).",
    {
      birthDate: z.string().describe("Civil birth date in YYYY-MM-DD (1900..2100)"),
      birthTime: z.string().describe("Local wall-clock birth time in 24-hour HH:MM"),
      gender: z.enum(["male", "female"]).describe("Biological/chart gender ('male' or 'female') required by Zi Wei Dou Shu decadal direction"),
      longitude: z.number().min(-180).max(180).optional().describe("Optional birthplace longitude for True Solar Time correction before shichen bucketing"),
      timeZone: z.string().optional().describe("Optional birthplace IANA timezone for True Solar Time correction"),
    },
    READ_ONLY_ANNOTATIONS,
    async (args) => {
      try {
        const ziwei = calculateZiweiChart(args);
        return formatJsonResult({
          ...ziwei,
          interactiveAstrolabeSample: "https://truenoon.io/sample-report",
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // 4. Nine Star Ki (Kyusei Kigaku)
  server.tool(
    "calculate_nine_star_ki",
    "Deterministically calculate Nine Star Ki (九星気学 / 九星气学 / 구성기학) strictly anchored to astronomical Li Chun (立春) and the 12 solar-month JieQi cutoffs: 3-star code (Principal Star 本命星, Month Star 月命星, Inclination Palace 倾斜宫), Day Star, 3x3 Lo Shu grid, and optional two-person compatibility.",
    {
      birthDate: z.string().describe("Gregorian birth date in YYYY-MM-DD (1900..2100)"),
      birthTime: z.string().optional().describe("Optional birth time in HH:MM (useful when born right on Feb 3–5 Li Chun boundary)"),
      partnerBirthDate: z.string().optional().describe("Optional second person's birth date (YYYY-MM-DD) for outer/inner Five-Element compatibility"),
    },
    READ_ONLY_ANNOTATIONS,
    async (args) => {
      try {
        const result = calculateNineStarKi(args);
        return formatJsonResult({
          ...result,
          interactiveLoShuAstrolabe: "https://truenoon.io/nine-star-ki-calculator",
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // 5. Gregorian -> GanZhi Calendar & JieQi
  server.tool(
    "convert_ganzhi_calendar",
    "Convert any Gregorian date and time (1900..2100) into the Sexagenary GanZhi calendar (六十甲子干支历): Year/Month/Day/Hour GanZhi pillars, Na Yin melodic elements, Lunar date, and surrounding 24 Solar Terms (二十四节气) exact timestamps.",
    {
      date: z.string().describe("Gregorian date in YYYY-MM-DD (1900..2100)"),
      time: z.string().optional().describe("Optional 24-hour time in HH:MM (defaults to '12:00')"),
    },
    READ_ONLY_ANNOTATIONS,
    async (args) => {
      try {
        const result = convertGregorianToGanzhi(args.date, args.time ?? "12:00");
        return formatJsonResult({
          ...result,
          interactiveConverter: "https://truenoon.io/ganzhi-date-converter",
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // 6. Reverse Lookup: Four Pillars -> Gregorian Dates
  server.tool(
    "reverse_lookup_pillars",
    "Find exact Gregorian dates (1900..2100) matching given Sexagenary GanZhi pillars (反查四柱干支对应的公历日期). Supports querying by Year + Month + Day + Hour GanZhi, or partial combinations (e.g. all 癸亥 days in 1992, or exact birth date from Four Pillars).",
    {
      yearGanZhi: z.string().optional().describe("Optional Year Pillar in Chinese characters (e.g. '壬申', '丁未')"),
      monthGanZhi: z.string().optional().describe("Optional Month Pillar in Chinese characters (e.g. '戊申')"),
      dayGanZhi: z.string().optional().describe("Optional Day Pillar in Chinese characters (e.g. '癸亥')"),
      hourGanZhi: z.string().optional().describe("Optional Hour Pillar in Chinese characters (e.g. '丙辰')"),
      minYear: z.number().int().min(1900).max(2100).optional().describe("Start year of search window (default 1924)"),
      maxYear: z.number().int().min(1900).max(2100).optional().describe("End year of search window (default 2044)"),
    },
    READ_ONLY_ANNOTATIONS,
    async (args) => {
      try {
        const result = reverseLookupPillars(args);
        return formatJsonResult({
          ...result,
          interactiveReverseLookup: "https://truenoon.io/ganzhi-date-converter",
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // 7. Annual Pillar & Tai Sui Overlay (e.g. 2026 Bing Wu / 2027 Ding Wei)
  server.tool(
    "analyze_annual_pillar_overlay",
    "Overlay a target year's Sexagenary Pillar & Tai Sui (流年与犯太岁分析, e.g. 2026 丙午 Fire Horse or 2027 丁未 Fire Goat) onto a natal BaZi chart, scanning all natal pillars for Fu Yin, Value/Clash/Punishment/Harm/Harmony Tai Sui (值/冲/刑/害/合太岁) and Day Master Ten-God themes.",
    {
      birthDate: z.string().describe("Natal birth date in YYYY-MM-DD (1900..2100)"),
      birthTime: z.string().optional().describe("Optional natal birth time in HH:MM"),
      unknownBirthTime: z.boolean().optional().describe("Set true if natal birth hour is unknown"),
      longitude: z.number().min(-180).max(180).optional().describe("Optional birthplace longitude for True Solar Time"),
      timeZone: z.string().optional().describe("Optional birthplace IANA timezone"),
      targetYear: z.number().int().min(1900).max(2100).optional().describe("Target annual forecast year (defaults to 2027 Ding Wei Year of the Fire Goat)"),
    },
    READ_ONLY_ANNOTATIONS,
    async (args) => {
      try {
        const chart = calculateBaziChart({
          birthDate: args.birthDate,
          birthTime: args.birthTime,
          unknownBirthTime: args.unknownBirthTime,
          longitude: args.longitude,
          timeZone: args.timeZone,
        });
        const overlay = analyzeAnnualOverlay(chart, args.targetYear ?? 2027);
        return formatJsonResult({
          dayMaster: chart.dayMaster,
          natalPillars: {
            year: chart.pillars.year.ganZhi,
            month: chart.pillars.month.ganZhi,
            day: chart.pillars.day.ganZhi,
            hour: chart.pillars.hour?.ganZhi ?? null,
          },
          annualOverlay: overlay,
          interactive2027Almanac: "https://truenoon.io/2027-bazi-fortune",
        });
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  return server;
}
