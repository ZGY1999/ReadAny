/**
 * MCP (Model Context Protocol) 类型定义
 * 支持 stdio 和 SSE 两种传输方式
 */

/** MCP 服务器配置 */
export interface MCPServerConfig {
  id: string;
  name: string;
  enabled: boolean;
  transport: MCPTransportType;
  /** stdio 配置 */
  stdio?: MCPStdioConfig;
  /** SSE/HTTP 配置 */
  sse?: MCPSSEConfig;
  /** 环境变量 */
  env?: Record<string, string>;
  /** 工具过滤（可选，为空则使用所有工具） */
  toolFilter?: string[];
  createdAt: number;
  updatedAt: number;
}

export type MCPTransportType = "stdio" | "sse";

/** stdio 传输配置 */
export interface MCPStdioConfig {
  command: string;
  args?: string[];
  cwd?: string;
}

/** SSE/HTTP 传输配置 */
export interface MCPSSEConfig {
  url: string;
  headers?: Record<string, string>;
}

/** MCP 工具定义（从服务器获取） */
export interface MCPToolDefinition {
  name: string;
  description?: string;
  inputSchema?: {
    type: string;
    properties?: Record<string, unknown>;
    required?: string[];
  };
}

/** MCP 工具调用结果 */
export interface MCPToolResult {
  content: MCPContent[];
  isError?: boolean;
}

export type MCPContent =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string }
  | { type: "resource"; resource: { uri: string; text?: string; mimeType?: string } };

/** MCP 客户端状态 */
export type MCPClientState = "disconnected" | "connecting" | "connected" | "error";

/** MCP 服务器状态 */
export interface MCPServerStatus {
  id: string;
  state: MCPClientState;
  error?: string;
  tools?: MCPToolDefinition[];
  lastConnected?: number;
}

/** MCP 请求消息 */
export interface MCPRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

/** MCP 响应消息 */
export interface MCPResponse {
  jsonrpc: "2.0";
  id: number;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

/** MCP 通知消息 */
export interface MCPNotification {
  jsonrpc: "2.0";
  method: string;
  params?: Record<string, unknown>;
}

export type MCPMessage = MCPRequest | MCPResponse | MCPNotification;
