/**
 * Tauri MCP 平台服务实现
 * 提供 MCP 客户端所需的进程和 WebSocket 操作
 */
import type { IMCPPlatformService, IMCPProcess, IMCPWebSocket } from "@readany/core/ai/mcp";

/** 通过 Tauri invoke 调用 Rust 后端启动进程 */
async function spawnProcessViaRust(
  command: string,
  args: string[],
  options?: { cwd?: string; env?: Record<string, string> },
): Promise<IMCPProcess> {
  const { invoke } = await import("@tauri-apps/api/core");

  // 使用 Tauri 的 invoke 来启动进程
  // 需要在 Rust 后端实现 mcp_spawn_process 命令
  const processId = await invoke<string>("mcp_spawn_process", {
    command,
    args,
    cwd: options?.cwd || null,
    env: options?.env || null,
  });

  let stdoutHandler: ((data: string) => void) | null = null;
  let stderrHandler: ((data: string) => void) | null = null;
  let exitHandler: ((code: number) => void) | null = null;

  // 监听进程输出事件
  const { listen } = await import("@tauri-apps/api/event");

  const unlistenStdout = await listen<string>(`mcp-process-${processId}-stdout`, (event) => {
    stdoutHandler?.(event.payload);
  });

  const unlistenStderr = await listen<string>(`mcp-process-${processId}-stderr`, (event) => {
    stderrHandler?.(event.payload);
  });

  const unlistenExit = await listen<number>(`mcp-process-${processId}-exit`, (event) => {
    exitHandler?.(event.payload);
    unlistenStdout();
    unlistenStderr();
    unlistenExit();
  });

  return {
    stdin: {
      async write(data: string) {
        await invoke("mcp_process_write", { processId, data });
      },
    },
    stdout: {
      onMessage(handler: (data: string) => void) {
        stdoutHandler = handler;
      },
      offMessage(_handler: (data: string) => void) {
        stdoutHandler = null;
      },
    },
    stderr: {
      onMessage(handler: (data: string) => void) {
        stderrHandler = handler;
      },
    },
    async close() {
      try {
        await invoke("mcp_process_kill", { processId });
      } catch {
        // 忽略关闭错误
      }
      unlistenStdout();
      unlistenStderr();
      unlistenExit();
    },
    onExit(handler: (code: number) => void) {
      exitHandler = handler;
    },
  };
}

export class TauriMCPPlatformService implements IMCPPlatformService {
  /** 启动子进程（stdio 模式） */
  async spawnProcess(
    command: string,
    args: string[],
    options?: { cwd?: string; env?: Record<string, string> },
  ): Promise<IMCPProcess> {
    return spawnProcessViaRust(command, args, options);
  }

  /** 创建 WebSocket 连接（SSE 模式） */
  async createWebSocket(url: string, headers?: Record<string, string>): Promise<IMCPWebSocket> {
    // 使用 Tauri 的 WebSocket 插件
    const WebSocketModule = await import("@tauri-apps/plugin-websocket");
    const ws = await WebSocketModule.default.connect(url, {
      headers: headers || {},
    });

    let messageHandler: ((data: string) => void) | null = null;
    let closeHandler: (() => void) | null = null;
    let errorHandler: ((error: unknown) => void) | null = null;

    ws.addListener((msg: any) => {
      if (typeof msg === "string") {
        messageHandler?.(msg);
      } else if (msg && typeof msg === "object") {
        if ("data" in msg) {
          messageHandler?.(msg.data);
        } else if (msg.type === "Close") {
          closeHandler?.();
        } else if (msg.type === "Error") {
          errorHandler?.(msg.data);
        }
      }
    });

    return {
      send(data: string) {
        ws.send(data);
      },
      onMessage(handler: (data: string) => void) {
        messageHandler = handler;
      },
      onClose(handler: () => void) {
        closeHandler = handler;
      },
      onError(handler: (error: unknown) => void) {
        errorHandler = handler;
      },
      close() {
        ws.disconnect();
      },
    };
  }

  /** HTTP 请求（SSE 模式初始化） */
  async fetch(url: string, options?: RequestInit): Promise<Response> {
    const tauriFetch = (await import("@tauri-apps/plugin-http")).fetch;
    return tauriFetch(url, options as any);
  }
}

/** 创建 MCP 平台服务实例 */
export function createMCPPlatformService(): IMCPPlatformService {
  return new TauriMCPPlatformService();
}
