import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getSkills } from "@/lib/db/database";
import { useSettingsStore } from "@/stores/settings-store";
import { getMCPManager } from "@readany/core/ai/mcp";
import { builtinSkills } from "@readany/core/ai/skills/builtin-skills";
import {
  DEFAULT_ENABLED_TOOL_GROUPS,
  DEFAULT_NOTEBOOKLM_NOTE_PROMPT,
  DEFAULT_TOOL_CONTEXT_CONFIG,
  getDefaultToolMetadata,
  getToolMetadata,
  type ToolMetadata,
} from "@readany/core/ai/tools";
import { cn } from "@readany/core/utils";
import type { AIToolGroupId, AIToolOverride, Skill } from "@readany/core/types";
import { AlertTriangle, RefreshCw, RotateCcw, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const GROUP_LABELS: Record<AIToolGroupId, string> = {
  "reading-context": "阅读上下文",
  "content-rag": "书籍内容 / RAG",
  analysis: "分析增强",
  annotations: "笔记 / 高亮 / 引用",
  library: "书库管理",
  outputs: "输出工具",
  skills: "技能",
  mcp: "MCP",
};

const GROUP_DESCRIPTIONS: Record<AIToolGroupId, string> = {
  "reading-context": "当前章节、选中文本、周围上下文和阅读进度。",
  "content-rag": "书籍内容检索、目录和章节上下文，是准确解读的主链路。",
  analysis: "摘要、概念、论证、金句和章节对比等增强能力。",
  annotations: "读取笔记、高亮，并为书籍内容回答注册可点击引用。",
  library: "跨书查询、阅读统计、标签和书库组织。",
  outputs: "思维导图等结构化输出。",
  skills: "内置和自定义技能。",
  mcp: "NotebookLM 等外部 MCP 工具，默认只在明确触发时启用。",
};

const GROUP_ORDER: AIToolGroupId[] = [
  "reading-context",
  "content-rag",
  "annotations",
  "analysis",
  "library",
  "outputs",
  "skills",
  "mcp",
];

const CORE_GROUPS = new Set<AIToolGroupId>(["reading-context", "content-rag", "annotations"]);

function mergeOverride(
  overrides: Record<string, AIToolOverride> | undefined,
  name: string,
  patch: AIToolOverride,
): Record<string, AIToolOverride> {
  return {
    ...(overrides ?? {}),
    [name]: {
      ...(overrides?.[name] ?? {}),
      ...patch,
    },
  };
}

function removeOverride(
  overrides: Record<string, AIToolOverride> | undefined,
  name: string,
): Record<string, AIToolOverride> {
  const next = { ...(overrides ?? {}) };
  delete next[name];
  return next;
}

function ToolRow({
  tool,
  override,
  onUpdate,
  onReset,
}: {
  tool: ToolMetadata;
  override?: AIToolOverride;
  onUpdate: (patch: AIToolOverride) => void;
  onReset: () => void;
}) {
  const enabled = override?.enabled !== false;
  const description = override?.description ?? tool.description;
  const usagePrompt = override?.usagePrompt ?? tool.usagePrompt;
  const isCustomized =
    override !== undefined &&
    (override.enabled !== undefined ||
      override.description !== undefined ||
      override.usagePrompt !== undefined);

  const handleToggle = (checked: boolean) => {
    if (!checked && tool.core) {
      const ok = window.confirm(
        "这是核心阅读工具。关闭后可能削弱基于书籍内容检索、引用和防剧透的能力，确定要关闭吗？",
      );
      if (!ok) return;
    }
    onUpdate({ enabled: checked });
  };

  return (
    <div className="rounded-lg border border-border bg-background p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-medium text-foreground">{tool.name}</span>
            {tool.core && (
              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">
                核心
              </span>
            )}
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[11px]",
                tool.dangerLevel === "confirm"
                  ? "bg-amber-500/10 text-amber-700"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {tool.dangerLevel === "confirm" ? "需确认" : "安全"}
            </span>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {tool.source}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{tool.availability}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Switch checked={enabled} onCheckedChange={handleToggle} />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onReset}
            disabled={!isCustomized}
            title="恢复这个工具的默认设置"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {tool.core && isCustomized && (
        <div className="mt-3 flex gap-2 rounded-md border border-amber-500/20 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>核心工具的自定义说明不会覆盖系统级阅读规则，但过度改写仍可能影响回答质量。</span>
        </div>
      )}

      <div className="mt-3 grid gap-3">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">默认说明 / 自定义说明</label>
          <Textarea
            value={description}
            onChange={(event) => onUpdate({ description: event.target.value })}
            className="min-h-[68px] resize-y text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">使用说明 / 提示词</label>
          <Textarea
            value={usagePrompt}
            onChange={(event) => onUpdate({ usagePrompt: event.target.value })}
            className="min-h-[68px] resize-y text-xs"
          />
        </div>
      </div>
    </div>
  );
}

export function AIToolsSettings() {
  const aiConfig = useSettingsStore((state) => state.aiConfig);
  const updateAIConfig = useSettingsStore((state) => state.updateAIConfig);
  const [mcpTools, setMcpTools] = useState<ToolMetadata[]>([]);
  const [skillTools, setSkillTools] = useState<ToolMetadata[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadSkillTools() {
      try {
        const dbSkills = await getSkills();
        const mergedBuiltins = builtinSkills.map((builtin) => {
          const dbSkill = dbSkills.find((skill) => skill.id === builtin.id);
          return dbSkill ? { ...builtin, ...dbSkill, builtIn: true } : builtin;
        });
        const customSkills = dbSkills.filter((skill) => !skill.builtIn);
        const skills: Skill[] = [...mergedBuiltins, ...customSkills];
        if (cancelled) return;
        setSkillTools(
          skills.map((skill) => ({
            name: skill.id,
            group: "skills",
            source: "skill",
            description: skill.description,
            usagePrompt: skill.prompt,
            dangerLevel: "safe",
            availability: skill.enabled
              ? "Skill is enabled and can be registered as a tool."
              : "Skill is disabled in the Skills page.",
          })),
        );
      } catch (error) {
        console.warn("[AIToolsSettings] Failed to load skills:", error);
        if (!cancelled) {
          setSkillTools(
            builtinSkills.map((skill) => ({
              name: skill.id,
              group: "skills",
              source: "skill",
              description: skill.description,
              usagePrompt: skill.prompt,
              dangerLevel: "safe",
              availability: skill.enabled
                ? "Skill is enabled and can be registered as a tool."
                : "Skill is disabled in the Skills page.",
            })),
          );
        }
      }
    }

    loadSkillTools();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const manager = getMCPManager();
    if (!manager) return;

    const readTools = () => {
      const tools = manager
        .getStatuses()
        .flatMap((status) => manager.getServerTools(status.id))
        .map((tool) => getToolMetadata(tool.name, tool.description));
      setMcpTools(tools);
    };

    readTools();
    return manager.onStatusChange(readTools);
  }, []);

  const groups = {
    ...DEFAULT_ENABLED_TOOL_GROUPS,
    ...(aiConfig.enabledToolGroups ?? {}),
  };
  const overrides = aiConfig.toolOverrides ?? {};

  const toolsByGroup = useMemo(() => {
    const allTools = [...getDefaultToolMetadata(), ...skillTools, ...mcpTools];
    const grouped = new Map<AIToolGroupId, ToolMetadata[]>();
    for (const tool of allTools) {
      const tools = grouped.get(tool.group) ?? [];
      if (!tools.some((existing) => existing.name === tool.name)) {
        tools.push(tool);
      }
      grouped.set(tool.group, tools);
    }
    return grouped;
  }, [mcpTools, skillTools]);

  const updateGroup = (group: AIToolGroupId, enabled: boolean) => {
    if (!enabled && CORE_GROUPS.has(group)) {
      const ok = window.confirm(
        "这是核心阅读工具组。关闭后可能影响书籍内容检索、引用和防剧透，确定要关闭吗？",
      );
      if (!ok) return;
    }
    updateAIConfig({
      enabledToolGroups: {
        ...groups,
        [group]: enabled,
      },
    });
  };

  const updateTool = (toolName: string, patch: AIToolOverride) => {
    updateAIConfig({
      toolOverrides: mergeOverride(overrides, toolName, patch),
    });
  };

  const resetTool = (toolName: string) => {
    updateAIConfig({
      toolOverrides: removeOverride(overrides, toolName),
    });
  };

  const resetGroup = (group: AIToolGroupId) => {
    const nextOverrides = { ...overrides };
    for (const tool of toolsByGroup.get(group) ?? []) {
      delete nextOverrides[tool.name];
    }
    updateAIConfig({
      enabledToolGroups: {
        ...groups,
        [group]: DEFAULT_ENABLED_TOOL_GROUPS[group],
      },
      toolOverrides: nextOverrides,
    });
  };

  const restoreSafeDefaults = () => {
    updateAIConfig({
      ...DEFAULT_TOOL_CONTEXT_CONFIG,
      enabledToolGroups: { ...DEFAULT_ENABLED_TOOL_GROUPS },
      toolOverrides: {},
    });
  };

  return (
    <div className="space-y-5 p-5">
      <section className="rounded-lg border border-border bg-muted/20 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-foreground">AI 上下文与工具路由</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              默认保持读书问答轻量；NotebookLM 等 MCP 只在明确触发时进入模型上下文。
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" onClick={restoreSafeDefaults}>
              <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
              安全推荐配置
            </Button>
            <Button variant="ghost" size="sm" onClick={restoreSafeDefaults}>
              全部恢复默认
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">上下文模式</label>
            <Select
              value={aiConfig.toolContextMode ?? DEFAULT_TOOL_CONTEXT_CONFIG.toolContextMode}
              onValueChange={(value) =>
                updateAIConfig({ toolContextMode: value as "focused" | "all" })
              }
            >
              <SelectTrigger className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="focused">聚焦</SelectItem>
                <SelectItem value="all">全部工具</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-muted-foreground">MCP 激活策略</label>
            <Select
              value={
                aiConfig.mcpActivationPolicy ?? DEFAULT_TOOL_CONTEXT_CONFIG.mcpActivationPolicy
              }
              onValueChange={(value) =>
                updateAIConfig({ mcpActivationPolicy: value as "explicit" | "always" })
              }
            >
              <SelectTrigger className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="explicit">明确提到才启用</SelectItem>
                <SelectItem value="always">始终启用 MCP</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
            <div>
              <p className="text-xs font-medium">高风险工具二次确认</p>
              <p className="text-[11px] text-muted-foreground">删除、分享、下载、批量和同步类操作。</p>
            </div>
            <Switch
              checked={aiConfig.dangerousToolConfirmation !== false}
              onCheckedChange={(checked) =>
                updateAIConfig({ dangerousToolConfirmation: checked })
              }
            />
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-muted/20 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-foreground">NotebookLM 笔记风格</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              保存到 NotebookLM 时会从最近对话提炼知识点，结构由 AI 根据内容自适应。
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => updateAIConfig({ notebookLmNotePrompt: DEFAULT_NOTEBOOKLM_NOTE_PROMPT })}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            恢复默认
          </Button>
        </div>
        <Textarea
          value={aiConfig.notebookLmNotePrompt ?? DEFAULT_NOTEBOOKLM_NOTE_PROMPT}
          onChange={(event) => updateAIConfig({ notebookLmNotePrompt: event.target.value })}
          className="mt-3 min-h-[96px] resize-y text-xs"
        />
      </section>

      {GROUP_ORDER.map((group) => {
        const tools = toolsByGroup.get(group) ?? [];
        return (
          <section key={group} className="rounded-lg border border-border bg-muted/20 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-medium text-foreground">{GROUP_LABELS[group]}</h2>
                  {CORE_GROUPS.has(group) && (
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">
                      保护链路
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{GROUP_DESCRIPTIONS[group]}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Switch
                  checked={groups[group] !== false}
                  onCheckedChange={(checked) => updateGroup(group, checked)}
                />
                <Button variant="ghost" size="sm" onClick={() => resetGroup(group)}>
                  恢复组默认
                </Button>
              </div>
            </div>

            {tools.length === 0 ? (
              <p className="mt-4 rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                还没有运行时工具。MCP 工具会在服务器连接并列出工具后显示。
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {tools.map((tool) => (
                  <ToolRow
                    key={tool.name}
                    tool={tool}
                    override={overrides[tool.name]}
                    onUpdate={(patch) => updateTool(tool.name, patch)}
                    onReset={() => resetTool(tool.name)}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
