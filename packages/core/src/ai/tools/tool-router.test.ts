import { describe, expect, it } from "vitest";
import type { AIConfig } from "../../types";
import type { ToolDefinition } from "./tool-types";
import {
  DEFAULT_NOTEBOOKLM_NOTE_PROMPT,
  DEFAULT_TOOL_CONTEXT_CONFIG,
  routeToolsForTurn,
} from "./tool-router";

function makeTool(name: string, description = `${name} description`): ToolDefinition {
  return {
    name,
    description,
    parameters: {
      query: {
        type: "string",
        description: "Search query",
        required: false,
      },
    },
    execute: async () => null,
  };
}

function makeConfig(overrides: Partial<AIConfig> = {}): AIConfig {
  return {
    endpoints: [],
    activeEndpointId: "",
    activeModel: "",
    temperature: 0.7,
    maxTokens: 4096,
    slidingWindowSize: 8,
    ...DEFAULT_TOOL_CONTEXT_CONFIG,
    ...overrides,
  };
}

describe("routeToolsForTurn", () => {
  it("keeps NotebookLM MCP out of normal reading questions", () => {
    const result = routeToolsForTurn({
      userInput: "这段关于成长股回报的论证是什么意思？",
      aiConfig: makeConfig(),
      tools: [
        makeTool("ragSearch"),
        makeTool("getCurrentChapter"),
        makeTool("mcp_NotebookLM_notebook_list"),
      ],
    });

    expect(result.enabledTools.map((tool) => tool.name)).toContain("ragSearch");
    expect(result.enabledTools.map((tool) => tool.name)).toContain("getCurrentChapter");
    expect(result.enabledTools.map((tool) => tool.name)).not.toContain(
      "mcp_NotebookLM_notebook_list",
    );
    expect(result.disabledTools.map((tool) => tool.name)).toContain(
      "mcp_NotebookLM_notebook_list",
    );
    expect(result.promptAdditions.join("\n")).not.toContain("Connected MCP Tools");
  });

  it("enables NotebookLM MCP only when explicitly requested", () => {
    const result = routeToolsForTurn({
      userInput: "把刚才学到的知识点保存到 NotebookLM",
      aiConfig: makeConfig(),
      tools: [
        makeTool("ragSearch"),
        makeTool("mcp_NotebookLM_notebook_list"),
        makeTool("mcp_NotebookLM_note"),
      ],
    });

    expect(result.enabledTools.map((tool) => tool.name)).toContain(
      "mcp_NotebookLM_notebook_list",
    );
    expect(result.activationReason).toBe("explicit_mcp_request");
    expect(result.promptAdditions.join("\n")).toContain("NotebookLM");
    expect(result.promptAdditions.join("\n")).toContain(DEFAULT_NOTEBOOKLM_NOTE_PROMPT);
    expect(DEFAULT_NOTEBOOKLM_NOTE_PROMPT).not.toContain("| 公式 |");
  });

  it("applies editable tool prompts without changing schema or execution", async () => {
    const execute = async () => "ok";
    const result = routeToolsForTurn({
      userInput: "解释这个概念",
      aiConfig: makeConfig({
        toolOverrides: {
          ragSearch: {
            description: "Use this only for precise book evidence.",
            usagePrompt: "Prefer narrow queries and cite the returned passages.",
          },
        },
      }),
      tools: [
        {
          ...makeTool("ragSearch"),
          execute,
        },
      ],
    });

    const routedTool = result.enabledTools[0];
    expect(routedTool.description).toBe("Use this only for precise book evidence.");
    expect(routedTool.parameters).toHaveProperty("query");
    expect(await routedTool.execute({})).toBe("ok");
    expect(result.promptAdditions.join("\n")).toContain("Prefer narrow queries");
  });

  it("requires confirmation before exposing dangerous NotebookLM tools", () => {
    const result = routeToolsForTurn({
      userInput: "删除 NotebookLM 里的这个 notebook",
      aiConfig: makeConfig(),
      tools: [
        makeTool("mcp_NotebookLM_notebook_delete"),
        makeTool("mcp_NotebookLM_notebook_list"),
      ],
    });

    expect(result.requiresConfirmation).toBe(true);
    expect(result.enabledTools.map((tool) => tool.name)).not.toContain(
      "mcp_NotebookLM_notebook_delete",
    );
    expect(result.enabledTools.map((tool) => tool.name)).toContain(
      "mcp_NotebookLM_notebook_list",
    );
  });

  it("does not ask for confirmation on safe NotebookLM requests when dangerous tools exist", () => {
    const result = routeToolsForTurn({
      userInput: "列出 NotebookLM notebooks",
      aiConfig: makeConfig(),
      tools: [
        makeTool("mcp_NotebookLM_notebook_delete"),
        makeTool("mcp_NotebookLM_notebook_list"),
      ],
    });

    expect(result.requiresConfirmation).toBe(false);
    expect(result.enabledTools.map((tool) => tool.name)).toContain(
      "mcp_NotebookLM_notebook_list",
    );
    expect(result.enabledTools.map((tool) => tool.name)).not.toContain(
      "mcp_NotebookLM_notebook_delete",
    );
    expect(result.promptAdditions.join("\n")).not.toContain("high-impact");
  });

  it("exposes dangerous NotebookLM tools after explicit dangerous intent is confirmed", () => {
    const result = routeToolsForTurn({
      userInput: "确认删除 NotebookLM 里的这个 notebook",
      aiConfig: makeConfig(),
      tools: [makeTool("mcp_NotebookLM_notebook_delete")],
    });

    expect(result.requiresConfirmation).toBe(false);
    expect(result.enabledTools.map((tool) => tool.name)).toContain(
      "mcp_NotebookLM_notebook_delete",
    );
  });
});
