import { describe, expect, it } from "vitest";
import { appendRuntimeToolContext } from "./reading-agent";
import type { ToolDefinition } from "../tools/tool-types";

describe("appendRuntimeToolContext", () => {
  it("adds connected MCP tools to the system prompt", () => {
    const tools: ToolDefinition[] = [
      {
        name: "listBooks",
        description: "List books",
        parameters: {},
        execute: async () => null,
      },
      {
        name: "mcp_NotebookLM_notebook_list",
        description: "[MCP: NotebookLM] List all notebooks.",
        parameters: {},
        execute: async () => null,
      },
    ];

    const prompt = appendRuntimeToolContext("base prompt", tools);

    expect(prompt).toContain("Connected MCP Tools");
    expect(prompt).toContain("mcp_NotebookLM_notebook_list");
    expect(prompt).toContain("NotebookLM");
    expect(prompt).not.toContain("listBooks");
  });
});
