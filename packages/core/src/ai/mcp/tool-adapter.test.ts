import { describe, expect, it, vi } from "vitest";
import { getMCPTools } from "./tool-adapter";
import type { MCPClient } from "./client";

describe("MCP tool adapter", () => {
  it("uses the configured server name when exposing MCP tools", async () => {
    const client = {
      getDisplayName: () => "NotebookLM",
      getStatus: () => ({
        id: "mcp-1777800726860-uhgp",
        state: "connected",
        tools: [
          {
            name: "notebook_list",
            description: "List all notebooks.",
            inputSchema: {
              type: "object",
              properties: {
                max_results: {
                  type: "integer",
                  description: "Maximum number of notebooks to return",
                },
              },
            },
          },
        ],
      }),
      callTool: vi.fn(),
    } as unknown as MCPClient;

    const tools = await getMCPTools(new Map([["mcp-1777800726860-uhgp", client]]));

    expect(tools).toHaveLength(1);
    expect(tools[0].name).toBe("mcp_NotebookLM_notebook_list");
    expect(tools[0].description).toContain("[MCP: NotebookLM]");
  });
});
