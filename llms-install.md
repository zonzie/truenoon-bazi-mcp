# Installing `truenoon-bazi-mcp`

`truenoon-bazi-mcp` is a zero-configuration, offline deterministic MCP server published on npm (`truenoon-bazi-mcp`). It requires **no API keys** and **Node.js >= 18.18**.

## MCP Client Configuration

Add the following entry to your MCP settings JSON (`cline_mcp_settings.json`, `claude_desktop_config.json`, or `.cursor/mcp.json`):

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

## Verification

Call `calculate_true_solar_time` with:
- `birthDate`: `"1992-08-15"`
- `birthTime`: `"09:12"`
- `longitude`: `-0.1276`
- `timeZone`: `"Europe/London"`

Expected output: `time: "08:08"` (`clockQuality: "unique"`).
