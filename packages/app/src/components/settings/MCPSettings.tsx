import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useSettingsStore } from "@/stores/settings-store";
import type { MCPServerConfig } from "@readany/core/types";
import {
  Plus,
  Server,
  Terminal,
  Trash2,
} from "lucide-react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

function createServerId(): string {
  return `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function MCPServerCard({
  server,
  isExpanded,
  onUpdate,
  onRemove,
  onToggleExpand,
}: {
  server: MCPServerConfig;
  isExpanded: boolean;
  onUpdate: (id: string, updates: Partial<MCPServerConfig>) => void;
  onRemove: (id: string) => void;
  onToggleExpand: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className={`rounded-lg border transition-colors ${
        server.enabled
          ? "border-primary/50 bg-primary/5"
          : "border-border bg-muted/30"
      }`}
    >
      {/* Header */}
      <div
        className="flex items-center gap-2 p-3 cursor-pointer hover:bg-muted/50"
        onClick={onToggleExpand}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium truncate">
              {server.name || t("common.unnamed")}
            </span>
            {server.enabled && (
              <span className="text-xs text-primary font-medium shrink-0">✓ Enabled</span>
            )}
          </div>
          <span className="text-xs text-muted-foreground truncate block ml-6">
            {server.transport === "stdio"
              ? `${server.stdio?.command || ""} ${(server.stdio?.args || []).join(" ")}`
              : server.sse?.url || ""}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Switch
            checked={server.enabled}
            onCheckedChange={(checked) => onUpdate(server.id, { enabled: checked })}
            onClick={(e) => e.stopPropagation()}
          />
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(server.id);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
          <span className="text-muted-foreground text-sm">{isExpanded ? "▲" : "▼"}</span>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="p-3 pt-0 space-y-3 border-t border-border/50">
          {/* Name */}
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              {t("settings.mcp_name", "名称")}
            </label>
            <Input
              value={server.name}
              onChange={(e) => onUpdate(server.id, { name: e.target.value })}
              placeholder={t("settings.mcp_namePlaceholder", "例如：我的工具服务器")}
              className="h-8 text-sm"
            />
          </div>

          {/* Transport Type */}
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              {t("settings.mcp_transport", "传输类型")}
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                className={`flex-1 rounded-lg border px-3 py-2 text-left transition-colors ${
                  server.transport === "stdio"
                    ? "border-primary/50 bg-primary/5"
                    : "border-border hover:border-primary/40"
                }`}
                onClick={() => onUpdate(server.id, { transport: "stdio" })}
              >
                <div className="flex items-center gap-2">
                  <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xs font-medium">stdio</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {t("settings.mcp_stdioDesc", "本地进程，通过标准输入输出通信")}
                </p>
              </button>
              <button
                type="button"
                className={`flex-1 rounded-lg border px-3 py-2 text-left transition-colors ${
                  server.transport === "sse"
                    ? "border-primary/50 bg-primary/5"
                    : "border-border hover:border-primary/40"
                }`}
                onClick={() => onUpdate(server.id, { transport: "sse" })}
              >
                <div className="flex items-center gap-2">
                  <Server className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xs font-medium">SSE / HTTP</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {t("settings.mcp_sseDesc", "远程服务器，通过 HTTP SSE 通信")}
                </p>
              </button>
            </div>
          </div>

          {/* stdio Config */}
          {server.transport === "stdio" && (
            <div className="space-y-2">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  {t("settings.mcp_command", "命令")} *
                </label>
                <Input
                  value={server.stdio?.command || ""}
                  onChange={(e) =>
                    onUpdate(server.id, {
                      stdio: { ...server.stdio, command: e.target.value } as MCPServerConfig["stdio"],
                    })
                  }
                  placeholder="npx"
                  className="h-8 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  {t("settings.mcp_args", "参数")}
                </label>
                <Input
                  value={(server.stdio?.args || []).join(" ")}
                  onChange={(e) =>
                    onUpdate(server.id, {
                      stdio: {
                        ...server.stdio,
                        args: e.target.value.split(/\s+/).filter(Boolean),
                      } as MCPServerConfig["stdio"],
                    })
                  }
                  placeholder="-y @modelcontextprotocol/server-filesystem /path/to/dir"
                  className="h-8 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  {t("settings.mcp_cwd", "工作目录")}
                </label>
                <Input
                  value={server.stdio?.cwd || ""}
                  onChange={(e) =>
                    onUpdate(server.id, {
                      stdio: { ...server.stdio, cwd: e.target.value } as MCPServerConfig["stdio"],
                    })
                  }
                  placeholder={t("settings.mcp_cwdPlaceholder", "可选，默认为应用目录")}
                  className="h-8 text-sm"
                />
              </div>
            </div>
          )}

          {/* SSE Config */}
          {server.transport === "sse" && (
            <div className="space-y-2">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  {t("settings.mcp_url", "服务器地址")} *
                </label>
                <Input
                  value={server.sse?.url || ""}
                  onChange={(e) =>
                    onUpdate(server.id, {
                      sse: { ...server.sse, url: e.target.value } as MCPServerConfig["sse"],
                    })
                  }
                  placeholder="http://localhost:3000/sse"
                  className="h-8 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  {t("settings.mcp_headers", "请求头")}
                </label>
                <Input
                  value={Object.entries(server.sse?.headers || {})
                    .map(([k, v]) => `${k}: ${v}`)
                    .join("\n")}
                  onChange={(e) => {
                    const headers: Record<string, string> = {};
                    for (const line of e.target.value.split("\n")) {
                      const [key, ...rest] = line.split(":");
                      if (key?.trim()) {
                        headers[key.trim()] = rest.join(":").trim();
                      }
                    }
                    onUpdate(server.id, {
                      sse: { ...server.sse, headers } as MCPServerConfig["sse"],
                    });
                  }}
                  placeholder="Authorization: Bearer token"
                  className="h-8 text-sm"
                />
              </div>
            </div>
          )}

          {/* Environment Variables */}
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              {t("settings.mcp_env", "环境变量")}
            </label>
            <Input
              value={Object.entries(server.env || {})
                .map(([k, v]) => `${k}=${v}`)
                .join("\n")}
              onChange={(e) => {
                const env: Record<string, string> = {};
                for (const line of e.target.value.split("\n")) {
                  const [key, ...rest] = line.split("=");
                  if (key?.trim()) {
                    env[key.trim()] = rest.join("=").trim();
                  }
                }
                onUpdate(server.id, { env });
              }}
              placeholder="API_KEY=xxx"
              className="h-8 text-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function MCPSettings() {
  const { t } = useTranslation();
  const { aiConfig, updateAIConfig } = useSettingsStore();
  const mcpServers = aiConfig.mcpServers || [];

  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleAddServer = useCallback(() => {
    const newServer: MCPServerConfig = {
      id: createServerId(),
      name: "",
      enabled: true,
      transport: "stdio",
      stdio: { command: "", args: [] },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    updateAIConfig({
      mcpServers: [...mcpServers, newServer],
    });
    setExpandedId(newServer.id);
  }, [mcpServers, updateAIConfig]);

  const handleUpdateServer = useCallback(
    (id: string, updates: Partial<MCPServerConfig>) => {
      updateAIConfig({
        mcpServers: mcpServers.map((s) =>
          s.id === id ? { ...s, ...updates, updatedAt: Date.now() } : s,
        ),
      });
    },
    [mcpServers, updateAIConfig],
  );

  const handleRemoveServer = useCallback(
    (id: string) => {
      updateAIConfig({
        mcpServers: mcpServers.filter((s) => s.id !== id),
      });
    },
    [mcpServers, updateAIConfig],
  );

  return (
    <div className="space-y-6 p-4 pt-3">
      {/* Header */}
      <section className="rounded-lg bg-muted/60 p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-medium text-foreground">
              {t("settings.mcp_title", "MCP 工具服务器")}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t(
                "settings.mcp_desc",
                "连接 MCP 服务器，让 AI 可以调用外部工具和服务",
              )}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1"
            onClick={handleAddServer}
          >
            <Plus className="h-3 w-3" />
            {t("settings.mcp_addServer", "添加服务器")}
          </Button>
        </div>

        <div className="space-y-3">
          {mcpServers.length === 0 && (
            <div className="text-center py-6">
              <Server className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
              <p className="text-xs text-muted-foreground">
                {t("settings.mcp_noServers", "还没有配置 MCP 服务器")}
              </p>
              <p className="text-[11px] text-muted-foreground/70 mt-1">
                {t(
                  "settings.mcp_noServersHint",
                  "点击上方按钮添加一个 MCP 服务器，让 AI 可以调用外部工具",
                )}
              </p>
            </div>
          )}
          {mcpServers.map((server) => (
            <MCPServerCard
              key={server.id}
              server={server}
              isExpanded={expandedId === server.id}
              onUpdate={handleUpdateServer}
              onRemove={handleRemoveServer}
              onToggleExpand={() =>
                setExpandedId(expandedId === server.id ? null : server.id)
              }
            />
          ))}
        </div>
      </section>

      {/* Help Section */}
      <section className="rounded-lg bg-muted/60 p-4">
        <h3 className="text-sm font-medium text-foreground mb-2">
          {t("settings.mcp_help", "使用说明")}
        </h3>
        <div className="space-y-2 text-xs text-muted-foreground">
          <p>
            <strong>{t("settings.mcp_stdioExample", "stdio 示例：")}</strong>
          </p>
          <pre className="bg-background rounded p-2 text-[11px] overflow-x-auto">
{`命令: npx
参数: -y @modelcontextprotocol/server-filesystem /Users/me/documents`}
          </pre>
          <p>
            <strong>{t("settings.mcp_sseExample", "SSE 示例：")}</strong>
          </p>
          <pre className="bg-background rounded p-2 text-[11px] overflow-x-auto">
{`地址: http://localhost:3000/sse`}
          </pre>
          <p className="mt-2">
            {t(
              "settings.mcp_helpText",
              "配置服务器后，AI 助手将自动发现并可以调用服务器提供的工具。你可以在工具列表中看到以 [MCP] 开头的工具。",
            )}
          </p>
        </div>
      </section>
    </div>
  );
}
