/**
 * MCP 客户端实现
 * 支持 stdio 和 SSE 两种传输方式
 */
import type {
  MCPServerConfig,
  MCPToolDefinition,
  MCPToolResult,
  MCPRequest,
  MCPResponse,
  MCPNotification,
  MCPClientState,
  MCPServerStatus,
} from "./types";

/** 平台服务接口（用于文件系统和进程操作） */
export interface IMCPPlatformService {
  /** 启动子进程（stdio 模式） */
  spawnProcess(
    command: string,
    args: string[],
    options?: { cwd?: string; env?: Record<string, string> },
  ): Promise<IMCPProcess>;
  /** 创建 WebSocket 连接（SSE 模式） */
  createWebSocket(url: string, headers?: Record<string, string>): Promise<IMCPWebSocket>;
  /** HTTP 请求（SSE 模式初始化） */
  fetch(url: string, options?: RequestInit): Promise<Response>;
}

export interface IMCPProcess {
  stdin: {
    write(data: string): Promise<void>;
  };
  stdout: {
    onMessage(handler: (data: string) => void): void;
    offMessage(handler: (data: string) => void): void;
  };
  stderr: {
    onMessage(handler: (data: string) => void): void;
  };
  close(): Promise<void>;
  onExit(handler: (code: number) => void): void;
}

export interface IMCPWebSocket {
  send(data: string): void;
  onMessage(handler: (data: string) => void): void;
  onClose(handler: () => void): void;
  onError(handler: (error: unknown) => void): void;
  close(): void;
}

/** MCP 客户端 */
export class MCPClient {
  private config: MCPServerConfig;
  private platform: IMCPPlatformService;
  private state: MCPClientState = "disconnected";
  private requestId = 0;
  private pendingRequests = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (reason: unknown) => void }
  >();
  private process: IMCPProcess | null = null;
  private ws: IMCPWebSocket | null = null;
  private tools: MCPToolDefinition[] = [];
  private stateListeners: Array<(status: MCPServerStatus) => void> = [];

  constructor(config: MCPServerConfig, platform: IMCPPlatformService) {
    this.config = config;
    this.platform = platform;
  }

  getDisplayName(): string {
    return this.config.name || this.config.id;
  }

  /** 获取服务器状态 */
  getStatus(): MCPServerStatus {
    return {
      id: this.config.id,
      state: this.state,
      tools: this.tools,
    };
  }

  /** 监听状态变化 */
  onStatusChange(listener: (status: MCPServerStatus) => void): () => void {
    this.stateListeners.push(listener);
    return () => {
      this.stateListeners = this.stateListeners.filter((l) => l !== listener);
    };
  }

  private notifyStateChange() {
    const status = this.getStatus();
    for (const listener of this.stateListeners) {
      listener(status);
    }
  }

  private setState(state: MCPClientState, _error?: string) {
    this.state = state;
    this.notifyStateChange();
  }

  /** 连接到 MCP 服务器 */
  async connect(): Promise<void> {
    if (this.state === "connected" || this.state === "connecting") {
      return;
    }

    this.setState("connecting");

    try {
      if (this.config.transport === "stdio" && this.config.stdio) {
        await this.connectStdio();
      } else if (this.config.transport === "sse" && this.config.sse) {
        await this.connectSSE();
      } else {
        throw new Error(`Invalid transport config for ${this.config.name}`);
      }

      // 初始化：获取工具列表
      await this.initialize();
      this.setState("connected");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.setState("error", message);
      throw error;
    }
  }

  /** 断开连接 */
  async disconnect(): Promise<void> {
    try {
      if (this.process) {
        await this.process.close();
        this.process = null;
      }
      if (this.ws) {
        this.ws.close();
        this.ws = null;
      }
    } catch {
      // 忽略关闭错误
    } finally {
      this.tools = [];
      this.pendingRequests.clear();
      this.setState("disconnected");
    }
  }

  /** stdio 连接 */
  private async connectStdio(): Promise<void> {
    const { command, args = [], cwd } = this.config.stdio!;
    this.process = await this.platform.spawnProcess(command, args, {
      cwd,
      env: this.config.env,
    });

    // 监听 stdout 消息
    this.process.stdout.onMessage((data) => {
      this.handleMessage(data);
    });

    // 监听进程退出
    this.process.onExit((code) => {
      console.warn(`[MCP] Process exited with code ${code}`);
      this.setState("disconnected");
    });

    // stderr 用于调试
    this.process.stderr.onMessage((data) => {
      console.debug(`[MCP stderr] ${data}`);
    });
  }

  /** SSE 连接 */
  private async connectSSE(): Promise<void> {
    const { url, headers } = this.config.sse!;

    // MCP SSE 协议：先 GET /sse 获取事件流，然后 POST 消息到返回的 endpoint
    const response = await this.platform.fetch(url, {
      headers: {
        Accept: "text/event-stream",
        ...headers,
      },
    });

    if (!response.ok) {
      throw new Error(`SSE connection failed: ${response.status}`);
    }

    // 解析 SSE 流获取消息端点
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("Failed to get SSE reader");
    }

    const decoder = new TextDecoder();
    let messageEndpoint = "";

    // 读取第一个事件获取 endpoint
    const { value } = await reader.read();
    if (value) {
      const text = decoder.decode(value);
      const match = text.match(/data:\s*(.*)/);
      if (match) {
        messageEndpoint = match[1].trim();
      }
    }

    if (!messageEndpoint) {
      throw new Error("Failed to get message endpoint from SSE");
    }

    // 保存 fetch 函数用于发送消息
    const originalFetch = this.platform.fetch;
    const endpointUrl = new URL(messageEndpoint, url).toString();

    // 创建 WebSocket 或使用 POST 发送消息
    // MCP SSE 协议使用 POST 发送请求
    this.ws = {
      send: async (data: string) => {
        try {
          await originalFetch(endpointUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...headers,
            },
            body: data,
          });
        } catch (error) {
          console.error("[MCP] Failed to send message:", error);
        }
      },
      onMessage: () => {},
      onClose: () => {},
      onError: () => {},
      close: () => reader.cancel(),
    };

    // 监听 SSE 事件
    const processStream = async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value);
          // 解析 SSE 事件
          const lines = text.split("\n");
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (data) {
                this.handleMessage(data);
              }
            }
          }
        }
      } catch (error) {
        console.error("[MCP] SSE stream error:", error);
      }
    };

    processStream();
  }

  /** 初始化：发送 initialize 请求并获取工具列表 */
  private async initialize(): Promise<void> {
    // 发送 initialize 请求
    await this.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {
        tools: {},
      },
      clientInfo: {
        name: "ReadAny",
        version: "1.0.0",
      },
    });

    // 发送 initialized 通知
    this.notify("notifications/initialized", {});

    // 获取工具列表
    const toolsResult = (await this.request("tools/list", {})) as {
      tools: MCPToolDefinition[];
    };
    this.tools = toolsResult.tools || [];

    // 过滤工具（如果配置了过滤器）
    if (this.config.toolFilter && this.config.toolFilter.length > 0) {
      this.tools = this.tools.filter((t) => this.config.toolFilter!.includes(t.name));
    }
  }

  /** 获取可用工具列表 */
  getTools(): MCPToolDefinition[] {
    return this.tools;
  }

  /** 调用工具 */
  async callTool(name: string, args: Record<string, unknown>): Promise<MCPToolResult> {
    if (this.state !== "connected") {
      throw new Error(`MCP client not connected: ${this.config.name}`);
    }

    const result = (await this.request("tools/call", {
      name,
      arguments: args,
    })) as MCPToolResult;

    return result;
  }

  /** 发送请求并等待响应 */
  private async request(method: string, params?: Record<string, unknown>): Promise<unknown> {
    const id = ++this.requestId;
    const request: MCPRequest = {
      jsonrpc: "2.0",
      id,
      method,
      params,
    };

    return new Promise((resolve, reject) => {
      this.pendingRequests.set(id, { resolve, reject });

      const message = JSON.stringify(request);

      if (this.config.transport === "stdio" && this.process) {
        this.process.stdin.write(message + "\n");
      } else if (this.ws) {
        this.ws.send(message);
      } else {
        this.pendingRequests.delete(id);
        reject(new Error("No transport available"));
        return;
      }

      // 超时处理
      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id);
          reject(new Error(`Request timeout: ${method}`));
        }
      }, 30000);
    });
  }

  /** 发送通知（无需响应） */
  private notify(method: string, params?: Record<string, unknown>): void {
    const notification: MCPNotification = {
      jsonrpc: "2.0",
      method,
      params,
    };

    const message = JSON.stringify(notification);

    if (this.config.transport === "stdio" && this.process) {
      this.process.stdin.write(message + "\n");
    } else if (this.ws) {
      this.ws.send(message);
    }
  }

  /** 处理接收到的消息 */
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data) as MCPResponse | MCPNotification;

      // 响应消息
      if ("id" in message && message.id) {
        const pending = this.pendingRequests.get(message.id);
        if (pending) {
          this.pendingRequests.delete(message.id);
          if (message.error) {
            pending.reject(new Error(message.error.message));
          } else {
            pending.resolve(message.result);
          }
        }
      }
      // 通知消息
      else if ("method" in message) {
        this.handleNotification(message as MCPNotification);
      }
    } catch (error) {
      console.error("[MCP] Failed to parse message:", error);
    }
  }

  /** 处理通知消息 */
  private handleNotification(notification: MCPNotification): void {
    // 可以处理服务器推送的通知，如工具列表变化等
    console.debug(`[MCP] Notification: ${notification.method}`, notification.params);
  }
}

/** 创建 MCP 客户端 */
export function createMCPClient(
  config: MCPServerConfig,
  platform: IMCPPlatformService,
): MCPClient {
  return new MCPClient(config, platform);
}
