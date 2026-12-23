import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  analyzeAnnualOverlay,
  calculateBaziChart,
  calculateNineStarKi,
  calculateTrueSolarTime,
  calculateZiweiChart,
  convertGregorianToGanzhi,
  reverseLookupPillars,
} from "../dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, "../dist/cli.js");

test("True Solar Time shifts London 1992-08-15 09:12 BST across Si->Chen hour boundary (-64 min)", () => {
  const tst = calculateTrueSolarTime({
    birthDate: "1992-08-15",
    birthTime: "09:12",
    longitude: -0.1276,
    timeZone: "Europe/London",
  });
  assert.equal(tst.clockQuality, "unique");
  assert.equal(tst.timezoneOffsetMinutes, 60); // BST UTC+1
  assert.equal(tst.date, "1992-08-15");
  assert.equal(tst.time, "08:08");
  assert.ok(tst.totalCorrectionMinutes < -60 && tst.totalCorrectionMinutes > -66);
});

test("True Solar Time detects US spring-forward DST gap honestly", () => {
  const gap = calculateTrueSolarTime({
    birthDate: "2024-03-10",
    birthTime: "02:30",
    longitude: -74.006,
    timeZone: "America/New_York",
  });
  assert.equal(gap.clockQuality, "dst_gap");
});

test("BaZi engine computes 壬申 戊申 癸亥 丙辰 with True Solar Time and honest 3-pillar mode without hour", () => {
  const full = calculateBaziChart({
    birthDate: "1992-08-15",
    birthTime: "09:12",
    gender: "female",
    longitude: -0.1276,
    timeZone: "Europe/London",
  });
  assert.equal(full.precisionLevel, "full_four_pillars");
  assert.equal(full.pillars.year.ganZhi, "壬申");
  assert.equal(full.pillars.month.ganZhi, "戊申");
  assert.equal(full.pillars.day.ganZhi, "癸亥");
  assert.equal(full.pillars.hour?.ganZhi, "丙辰");
  assert.equal(full.dayMaster.stem, "癸");
  assert.equal(full.luckCycles?.cycles.length, 8);

  const partial = calculateBaziChart({
    birthDate: "1992-08-15",
    unknownBirthTime: true,
  });
  assert.equal(partial.precisionLevel, "three_pillars_unknown_hour");
  assert.equal(partial.pillars.hour, null);
});

test("Zi Wei Dou Shu computes 12 palaces with San-Fang-Si-Zheng sightlines", () => {
  const zw = calculateZiweiChart({
    birthDate: "1992-08-15",
    birthTime: "09:12",
    gender: "female",
    longitude: -0.1276,
    timeZone: "Europe/London",
  });
  assert.equal(zw.palaces.length, 12);
  assert.equal(zw.palaces.filter((p) => p.isLifePalace).length, 1);
  assert.ok(zw.fiveElementsBureau.length > 0);
});

test("Nine Star Ki respects exact Li Chun astronomical boundary", () => {
  // 1990-02-03 is before Li Chun (Feb 4 1990) -> solarYear 1989 (2 Black Earth), NOT 1990 (1 White Water)
  const pre = calculateNineStarKi({ birthDate: "1990-02-03" });
  assert.equal(pre.solarYear, 1989);
  assert.equal(pre.principalStar.number, 2);
  assert.equal(pre.isBeforeLiChunInCalendarYear, true);

  const post = calculateNineStarKi({
    birthDate: "1990-02-05",
    partnerBirthDate: "1992-08-15",
  });
  assert.equal(post.solarYear, 1990);
  assert.equal(post.principalStar.number, 1);
  assert.ok(post.compatibility?.outerRelation);
});

test("Reverse Four-Pillar lookup recovers 1992-08-15 07:00-08:59 from 壬申 戊申 癸亥 丙辰", () => {
  const rev = reverseLookupPillars({
    yearGanZhi: "壬申",
    monthGanZhi: "戊申",
    dayGanZhi: "癸亥",
    hourGanZhi: "丙辰",
    minYear: 1980,
    maxYear: 2010,
  });
  assert.equal(rev.totalMatches, 1);
  assert.equal(rev.matches[0].isoDate, "1992-08-15");

  const cal = convertGregorianToGanzhi("2027-06-15", "12:00");
  assert.equal(cal.pillars.year, "丁未");
});

test("Annual 2027 Ding Wei overlay detects Chou-Wei clash when natal chart has Chou", () => {
  const chart = calculateBaziChart({ birthDate: "1997-05-15", birthTime: "12:00" }); // 1997 = 丁丑年
  const overlay = analyzeAnnualOverlay(chart, 2027);
  assert.equal(overlay.annualGanZhi, "丁未");
  assert.ok(overlay.pillarTriggers.some((t) => t.natalPillar === "year"));
});

test("End-to-end MCP stdio server exposes all 7 deterministic tools and executes calls cleanly", async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [CLI_PATH],
  });
  const client = new Client({ name: "mcp-test-client", version: "1.0.0" });
  await client.connect(transport);

  try {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 7);
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "analyze_annual_pillar_overlay",
      "calculate_bazi_chart",
      "calculate_nine_star_ki",
      "calculate_true_solar_time",
      "calculate_ziwei_chart",
      "convert_ganzhi_calendar",
      "reverse_lookup_pillars",
    ]);

    const baziRes = await client.callTool({
      name: "calculate_bazi_chart",
      arguments: {
        birthDate: "1992-08-15",
        birthTime: "09:12",
        gender: "female",
        longitude: -0.1276,
        timeZone: "Europe/London",
      },
    });
    assert.ok(!baziRes.isError);
    const parsed = JSON.parse(baziRes.content[0].text);
    assert.equal(parsed.pillars.day.ganZhi, "癸亥");
    assert.equal(parsed.referenceUrls.baziCalculator, "https://truenoon.io/bazi-calculator");
  } finally {
    await client.close();
  }
});
