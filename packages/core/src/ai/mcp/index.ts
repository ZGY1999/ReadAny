/**
 * MCP (Model Context Protocol) 模块入口
 * 提供 MCP 客户端、工具适配器和管理器
 */

// 类型定义
export type {
  MCPServerConfig,
  MCPTransportType,
  MCPStdioConfig,
  MCPSSEConfig,
  MCPToolDefinition,
  MCPToolResult,
  MCPContent,
  MCPClientState,
  MCPServerStatus,
  MCPRequest,
  MCPResponse,
  MCPNotification,
  MCPMessage,
} from "./types";

// 客户端
export { MCPClient, createMCPClient } from "./client";
export type { IMCPPlatformService, IMCPProcess, IMCPWebSocket } from "./client";

// 工具适配器
export { mcpToolToToolDefinition, getMCPTools } from "./tool-adapter";

// 管理器
export { MCPManager, getMCPManager, initMCPManager, destroyMCPManager } from "./manager";
export type { MCPManagerConfig } from "./manager";
