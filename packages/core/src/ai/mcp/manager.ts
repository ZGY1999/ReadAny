/**
 * MCP 管理器
 * 负责管理多个 MCP 客户端的生命周期
 */
import type { ToolDefinition } from "../tools/tool-types";
import { MCPClient, type IMCPPlatformService, createMCPClient } from "./client";
import { getMCPTools, mcpToolToToolDefinition } from "./tool-adapter";
import type { MCPServerConfig, MCPServerStatus } from "./types";

/** MCP 管理器配置 */
export interface MCPManagerConfig {
  servers: MCPServerConfig[];
}

/** MCP 管理器 */
export class MCPManager {
  private clients = new Map<string, MCPClient>();
  private platform: IMCPPlatformService;
  private statusListeners: Array<(statuses: MCPServerStatus[]) => void> = [];

  constructor(platform: IMCPPlatformService) {
    this.platform = platform;
  }

  /** 获取所有服务器状态 */
  getStatuses(): MCPServerStatus[] {
    return Array.from(this.clients.values()).map((client) => client.getStatus());
  }

  /** 监听状态变化 */
  onStatusChange(listener: (statuses: MCPServerStatus[]) => void): () => void {
    this.statusListeners.push(listener);
    return () => {
      this.statusListeners = this.statusListeners.filter((l) => l !== listener);
    };
  }

  private notifyStatusChange() {
    const statuses = this.getStatuses();
    for (const listener of this.statusListeners) {
      listener(statuses);
    }
  }

  /** 同步服务器配置 */
  async syncServers(configs: MCPServerConfig[]): Promise<void> {
    const configMap = new Map(configs.map((c) => [c.id, c]));
    const currentIds = new Set(this.clients.keys());

    // 断开不再存在或禁用的服务器
    for (const id of currentIds) {
      const config = configMap.get(id);
      if (!config || !config.enabled) {
        await this.disconnectServer(id);
      }
    }

    // 连接新启用的服务器
    for (const config of configs) {
      if (config.enabled && !this.clients.has(config.id)) {
        await this.connectServer(config);
      }
    }
  }

  /** 连接到单个服务器 */
  async connectServer(config: MCPServerConfig): Promise<void> {
    if (this.clients.has(config.id)) {
      console.warn(`[MCP] Server already connected: ${config.id}`);
      return;
    }

    const client = createMCPClient(config, this.platform);

    // 监听状态变化
    client.onStatusChange(() => {
      this.notifyStatusChange();
    });

    this.clients.set(config.id, client);

    try {
      await client.connect();
    } catch (error) {
      console.error(`[MCP] Failed to connect to ${config.name}:`, error);
      // 保留客户端实例，状态已经是 error
    }
  }

  /** 断开单个服务器 */
  async disconnectServer(serverId: string): Promise<void> {
    const client = this.clients.get(serverId);
    if (client) {
      await client.disconnect();
      this.clients.delete(serverId);
      this.notifyStatusChange();
    }
  }

  /** 获取所有可用工具 */
  async getTools(): Promise<ToolDefinition[]> {
    return getMCPTools(this.clients);
  }

  /** 获取指定服务器的工具 */
  getServerTools(serverId: string): ToolDefinition[] {
    const client = this.clients.get(serverId);
    if (!client) {
      return [];
    }

    const status = client.getStatus();
    if (status.state !== "connected" || !status.tools) {
      return [];
    }

    const serverName = client.getDisplayName();
    return status.tools.map((tool) => mcpToolToToolDefinition(tool, client, serverName));
  }

  /** 断开所有连接 */
  async disconnectAll(): Promise<void> {
    const disconnectPromises = Array.from(this.clients.values()).map((client) =>
      client.disconnect(),
    );
    await Promise.all(disconnectPromises);
    this.clients.clear();
    this.notifyStatusChange();
  }

  /** 重新连接服务器 */
  async reconnectServer(serverId: string): Promise<void> {
    await this.disconnectServer(serverId);
    // 配置应该从外部重新提供
  }

  /** 获取客户端实例 */
  getClient(serverId: string): MCPClient | undefined {
    return this.clients.get(serverId);
  }
}

/** 全局 MCP 管理器实例 */
let globalManager: MCPManager | null = null;

/** 获取全局 MCP 管理器 */
export function getMCPManager(): MCPManager | null {
  return globalManager;
}

/** 初始化全局 MCP 管理器 */
export function initMCPManager(platform: IMCPPlatformService): MCPManager {
  if (!globalManager) {
    globalManager = new MCPManager(platform);
  }
  return globalManager;
}

/** 销毁全局 MCP 管理器 */
export async function destroyMCPManager(): Promise<void> {
  if (globalManager) {
    await globalManager.disconnectAll();
    globalManager = null;
  }
}
