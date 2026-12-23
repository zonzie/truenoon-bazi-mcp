#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createTruenoonBaziMcpServer } from "./server.js";

async function main() {
  const server = createTruenoonBaziMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[truenoon-bazi-mcp] Fatal startup error:", err);
  process.exit(1);
});
