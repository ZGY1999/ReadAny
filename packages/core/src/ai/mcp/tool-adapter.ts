/**
 * MCP 工具适配器
 * 将 MCP 工具转换为 ReadAny 的 ToolDefinition 格式
 */
import type { ToolDefinition, ToolParameter } from "../tools/tool-types";
import type { MCPClient } from "./client";
import type { MCPToolDefinition, MCPToolResult, MCPContent } from "./types";

function sanitizeToolNamePart(value: string, fallback: string): string {
  const sanitized = value.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/_+/g, "_");
  return (sanitized || fallback).slice(0, 24);
}

/** 将 MCP 工具转换为 ToolDefinition */
export function mcpToolToToolDefinition(
  mcpTool: MCPToolDefinition,
  client: MCPClient,
  serverName: string,
): ToolDefinition {
  const parameters = convertInputSchema(mcpTool.inputSchema);
  const safeServerName = sanitizeToolNamePart(serverName, "server");
  const safeToolName = sanitizeToolNamePart(mcpTool.name, "tool");

  return {
    name: `mcp_${safeServerName}_${safeToolName}`,
    description: `[MCP: ${serverName}] ${mcpTool.description || mcpTool.name}`,
    parameters,
    execute: async (args: Record<string, unknown>) => {
      const result = await client.callTool(mcpTool.name, args);
      return formatMCPResult(result);
    },
  };
}

/** 将 MCP inputSchema 转换为 ToolParameter 格式 */
function convertInputSchema(
  schema?: MCPToolDefinition["inputSchema"],
): Record<string, ToolParameter> {
  if (!schema || !schema.properties) {
    return {};
  }

  const parameters: Record<string, ToolParameter> = {};
  const required = schema.required || [];

  for (const [key, prop] of Object.entries(schema.properties)) {
    const propDef = prop as { type?: string; description?: string; enum?: unknown[] };
    let type: "string" | "number" | "boolean" = "string";

    switch (propDef.type) {
      case "number":
      case "integer":
        type = "number";
        break;
      case "boolean":
        type = "boolean";
        break;
      default:
        type = "string";
    }

    let description = propDef.description || key;
    if (propDef.enum) {
      description += ` (enum: ${propDef.enum.join(", ")})`;
    }

    parameters[key] = {
      type,
      description,
      required: required.includes(key),
    };
  }

  return parameters;
}

/** 格式化 MCP 调用结果 */
function formatMCPResult(result: MCPToolResult): unknown {
  if (result.isError) {
    const errorText = result.content
      .filter((c): c is { type: "text"; text: string } => c.type === "text")
      .map((c) => c.text)
      .join("\n");
    throw new Error(errorText || "MCP tool execution failed");
  }

  // 如果只有一个文本内容，直接返回文本
  if (result.content.length === 1 && result.content[0].type === "text") {
    return result.content[0].text;
  }

  // 多个内容或非文本内容，返回格式化的结果
  return result.content.map(formatContent).join("\n");
}

/** 格式化单个内容 */
function formatContent(content: MCPContent): string {
  switch (content.type) {
    case "text":
      return content.text;
    case "image":
      return `[Image: ${content.mimeType}]`;
    case "resource":
      return content.resource.text || `[Resource: ${content.resource.uri}]`;
    default:
      return "[Unknown content]";
  }
}

/** 批量获取所有 MCP 服务器的工具 */
export async function getMCPTools(
  clients: Map<string, MCPClient>,
): Promise<ToolDefinition[]> {
  const tools: ToolDefinition[] = [];

  for (const [serverId, client] of clients) {
    const status = client.getStatus();
    if (status.state !== "connected" || !status.tools) {
      continue;
    }

    const serverName = client.getDisplayName?.() || serverId;
    for (const mcpTool of status.tools) {
      tools.push(mcpToolToToolDefinition(mcpTool, client, serverName));
    }
  }

  return tools;
}
