# truenoon-bazi-mcp

**Deterministic BaZi (Four Pillars of Destiny · 四柱八字 · 四柱推命 · 사주팔자), True Solar Time, Zi Wei Dou Shu, Nine Star Ki, and Sexagenary GanZhi Calendar MCP Server** for Claude Desktop, Claude Code, Cursor, Windsurf, Cline, and any Model Context Protocol client.

Built and open-sourced by **[Truenoon](https://truenoon.io)** — because LLMs should interpret charts in plain language, **never guess astronomical solar terms, historical DST offsets, or sexagenary pillars**.

[![npm version](https://img.shields.io/npm/v/truenoon-bazi-mcp.svg)](https://www.npmjs.com/package/truenoon-bazi-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](./LICENSE)
[![Node >= 18.18](https://img.shields.io/badge/node-%3E%3D18.18-brightgreen.svg)](https://nodejs.org)
[![Glama MCP Server](https://glama.ai/mcp/servers/zonzie/truenoon-bazi-mcp/badges/score.svg)](https://glama.ai/mcp/servers/zonzie/truenoon-bazi-mcp)
[![Powered by Truenoon](https://img.shields.io/badge/Visual%20Atlas-truenoon.io-1a3c32)](https://truenoon.io)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-zonzie-truenoon-bazi-mcp-207071a5/badge.svg)](https://www.tensorblock.co/mcp/servers/github-zonzie-truenoon-bazi-mcp-207071a5)


---

## Why This MCP Server Exists

Large Language Models routinely hallucinate Chinese and East Asian astronomical calendars:
- Getting the **Year or Month Pillar wrong** around `Li Chun` (立春, ~Feb 4) and the 24 Solar Terms (`二十四節氣`);
- Ignoring **True Solar Time (真太陽時)** — e.g. a birth in London (`0.13°W`) during British Summer Time (`UTC+1`) at `09:12` civil clock is actually **`08:08` True Solar Time (`-64 minutes`)**, shifting the Hour Pillar across the `09:00` *Chen / Si* boundary;
- Failing at **reverse Four-Pillar lookups** (finding the exact Gregorian birth date from `壬申 戊申 癸亥 丙辰`).

`truenoon-bazi-mcp` runs **100% locally offline with zero API keys**, returning deterministic JSON verified against astronomical solar terms.

### Interactive Visual Web Calculators (Zero Sign-Up)

Prefer exploring visual astrolabes and interactive monographs in the browser?
- **[Free BaZi Birth Chart Calculator](https://truenoon.io/bazi-calculator)** — Four Pillars, Hidden Stems, Ten Gods & 80-Year Da Yun
- **[True Solar Time Calculator](https://truenoon.io/true-solar-time-calculator)** — Longitude + Equation of Time + Historical DST Dial
- **[BaZi Five Elements (Wu Xing) Calculator](https://truenoon.io/wuxing-calculator)** — Weighted Mineral Balance & Seasonal Climate
- **[Nine Star Ki Calculator & Lo Shu Astrolabe](https://truenoon.io/nine-star-ki-calculator)** — 3-Star Code (`Honmei / Getsumei / Keisha`) & Compatibility
- **[Sexagenary GanZhi Date Converter & Reverse Lookup](https://truenoon.io/ganzhi-date-converter)** — 1900–2100 Pillars ↔ Gregorian Dates
- **[2027 Year of the Fire Goat (Ding Wei) Almanac](https://truenoon.io/2027-bazi-fortune)** — Personal Tai Sui & Day Master Annual Overlay
- **[20-Chapter Interactive Sample Monograph](https://truenoon.io/sample-report)** ([简体中文](https://truenoon.io/zh-CN/sample-report) · [繁體中文](https://truenoon.io/zh-TW/sample-report) · [日本語・和紙手札](https://truenoon.io/ja/sample-report) · [한국어·한지 명식집](https://truenoon.io/ko/sample-report))
- **Multilingual Web Editions**: [English](https://truenoon.io) · [简体中文八字排盘](https://truenoon.io/zh-CN/bazi-calculator) · [繁體中文生辰八字排盤](https://truenoon.io/zh-TW/bazi-calculator) · [日本語 四柱推命](https://truenoon.io/ja/bazi-calculator) & [九星気学](https://truenoon.io/ja/nine-star-ki-calculator) · [한국어 무료 사주팔자 만세력](https://truenoon.io/ko/bazi-calculator)

---

## Quick Install (Zero Configuration)

### Claude Code

```bash
claude mcp add truenoon-bazi -- npx -y truenoon-bazi-mcp
```

### Claude Desktop / Cursor / Windsurf / Cline (`mcpServers` JSON)

Add to your `claude_desktop_config.json` or `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "truenoon-bazi": {
      "command": "npx",
      "args": ["-y", "truenoon-bazi-mcp"]
    }
  }
}
```

---

## 7 Deterministic Tools Included

| Tool Name | What It Computes |
| :--- | :--- |
| `calculate_true_solar_time` | Converts civil clock time into exact **True Solar Time** (`真太阳时`) using historical IANA timezone/DST rules, `4 min/deg` longitude correction, and the astronomical Equation of Time (`均时差`). Detects invalid DST spring-forward gaps and fall-back overlaps. |
| `calculate_bazi_chart` | Full Zi-Ping **Four Pillars of Destiny** (`四柱八字 / 四柱推命 / 사주팔자`): Year/Month/Day/Hour GanZhi, Day Master (`日主`), `1.5×` month-command weighted Hidden Stems (`藏干`), Five-Element percentages, Ten Gods (`十神`), Na Yin (`纳音`), 12 Life Stages (`十二长生`), Xun Kong (`旬空`), Stem/Branch Clashes & Harmonies (`刑冲合害`), and 80-Year Da Yun Luck Cycles (`大运`). Supports honest 3-pillar mode when birth time is unknown. |
| `calculate_ziwei_chart` | Full 12-Palace **Zi Wei Dou Shu** (`紫微斗数十二宫`) astrolabe via `iztro`: Five-Element Bureau, Life & Body Palaces, Major/Minor stars with Brightness (`庙旺平陷`), Four Transformations (`四化 禄权科忌`), `三方四正` triangle sightlines, and 10-year Decadal age ranges (`大限`). |
| `calculate_nine_star_ki` | Solar-term-accurate **Nine Star Ki** (`九星気学`): exact `Li Chun` & 12 solar month cutoffs, Principal Star (`本命星`), Month Star (`月命星`), Inclination Palace (`倾斜宫`), Day Star, 3×3 Lo Shu magic square, and optional 2-person compatibility. |
| `convert_ganzhi_calendar` | Converts any Gregorian date/time (`1900–2100`) to Sexagenary GanZhi pillars, Lunar date, Na Yin, and surrounding 24 Solar Term timestamps. |
| `reverse_lookup_pillars` | Reverse-searches `1900–2100` to find exact Gregorian dates & shichen windows matching target Four Pillars (e.g. `壬申 戊申 癸亥 丙辰` → `1992-08-15 07:00–08:59`). |
| `analyze_annual_pillar_overlay` | Overlays any forecast year (default **`2027 丁未` Fire Goat**) onto a natal BaZi chart to detect Fu Yin, Value/Clash/Punishment/Harm/Harmony Tai Sui (`犯太岁 / 合太岁`), and Day Master Ten-God themes. |

---

## Programmatic TypeScript / Node.js SDK Usage

You can also import the pure calculation engines directly without MCP transport:

```ts
import {
  calculateTrueSolarTime,
  calculateBaziChart,
  calculateZiweiChart,
  calculateNineStarKi,
  reverseLookupPillars,
} from "truenoon-bazi-mcp";

// London 1992-08-15 09:12 BST -> 08:08 True Solar Time (-64 min)
const chart = calculateBaziChart({
  birthDate: "1992-08-15",
  birthTime: "09:12",
  gender: "female",
  longitude: -0.1276,
  timeZone: "Europe/London",
});

console.log(chart.pillars.year.ganZhi, chart.pillars.month.ganZhi, chart.pillars.day.ganZhi, chart.pillars.hour?.ganZhi);
// => "壬申 戊申 癸亥 丙辰"
```

---

## Astronomical & Classical Conventions

1. **Year & Month Boundaries**: Strictly follow astronomical Solar Terms (`立春` for Year Pillar and Nine Star Ki Principal Star; the 12 *Jie* `節` terms for Month Pillars and Month Stars), never Lunar New Year (`正月初一`).
2. **True Solar Time**: Historical IANA timezone offsets (including historical summer-time rules in China, Taiwan, Japan, Korea, Europe, and North America) are resolved first, then adjusted by `(longitude - standardMeridian) × 4 min + EquationOfTime`.
3. **Unknown Birth Hour Honesty**: Setting `unknownBirthTime: true` omits the Hour Pillar cleanly rather than silently fabricating midnight (`00:00`).

---

## Try Online on Glama

You can inspect `truenoon-bazi-mcp` on **[Glama MCP Directory](https://glama.ai/mcp/servers/zonzie/truenoon-bazi-mcp)** to:
- Browse all 7 tools, input schemas, and security/quality scores
- Test the server online in your browser using [Glama MCP Inspector](https://glama.ai/mcp/inspector)

---

## License

MIT © [Truenoon](https://truenoon.io)
