import type { AIConfig, AIToolGroupId } from "../../types";
import type { ToolDefinition } from "./tool-types";

export type ToolSource = "builtin" | "skill" | "mcp";
export type ToolDangerLevel = "safe" | "confirm";

export interface ToolMetadata {
  name: string;
  group: AIToolGroupId;
  source: ToolSource;
  description: string;
  usagePrompt: string;
  core?: boolean;
  dangerLevel: ToolDangerLevel;
  availability: string;
}

export interface ToolRoutingResult {
  enabledTools: ToolDefinition[];
  disabledTools: ToolDefinition[];
  enabledGroups: AIToolGroupId[];
  activationReason: "default" | "explicit_mcp_request";
  requiresConfirmation: boolean;
  promptAdditions: string[];
}

export const DEFAULT_NOTEBOOKLM_NOTE_PROMPT =
  "When saving reading insights to NotebookLM, synthesize the recent conversation into a clean learning note. Choose the structure that best fits the content instead of using a fixed template. Use clear headings, short paragraphs, concise bullets, and no Markdown tables.";

export const DEFAULT_ENABLED_TOOL_GROUPS: Record<AIToolGroupId, boolean> = {
  "reading-context": true,
  "content-rag": true,
  analysis: true,
  annotations: true,
  library: true,
  outputs: true,
  skills: true,
  mcp: true,
};

export const DEFAULT_TOOL_CONTEXT_CONFIG = {
  toolContextMode: "focused" as const,
  mcpActivationPolicy: "explicit" as const,
  dangerousToolConfirmation: true,
  enabledToolGroups: DEFAULT_ENABLED_TOOL_GROUPS,
  toolOverrides: {},
  notebookLmNotePrompt: DEFAULT_NOTEBOOKLM_NOTE_PROMPT,
};

const BUILTIN_TOOL_METADATA: Record<string, Omit<ToolMetadata, "name">> = {
  getCurrentChapter: {
    group: "reading-context",
    source: "builtin",
    description: "Get the current chapter title, index, and reading position.",
    usagePrompt: "Use when the answer depends on where the reader currently is.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires an open book.",
  },
  getSelection: {
    group: "reading-context",
    source: "builtin",
    description: "Get the text the user has currently selected.",
    usagePrompt: "Use when the user asks about selected text or says this passage.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires an open book.",
  },
  getReadingProgress: {
    group: "reading-context",
    source: "builtin",
    description: "Get overall reading progress and current location.",
    usagePrompt: "Use for progress-aware and spoiler-safe answers.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires an open book.",
  },
  getRecentHighlights: {
    group: "reading-context",
    source: "builtin",
    description: "Get recent highlights and annotations.",
    usagePrompt: "Use when the user asks about recent notes, highlights, or recurring ideas.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires an open book.",
  },
  getSurroundingContext: {
    group: "reading-context",
    source: "builtin",
    description: "Get text visible around the current reading position.",
    usagePrompt: "Use for questions about the current page or nearby context.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires an open book.",
  },
  ragSearch: {
    group: "content-rag",
    source: "builtin",
    description: "Search across book content with semantic or keyword matching.",
    usagePrompt: "Use for book-content questions that need evidence from the text.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires vectorized book content.",
  },
  ragToc: {
    group: "content-rag",
    source: "builtin",
    description: "Get the book table of contents with chapter indices.",
    usagePrompt: "Use to understand book structure before chapter-level work.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires vectorized book content.",
  },
  ragContext: {
    group: "content-rag",
    source: "builtin",
    description: "Get content around a chapter position.",
    usagePrompt: "Use when a chapter or nearby section needs direct context.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires vectorized book content.",
  },
  addCitation: {
    group: "annotations",
    source: "builtin",
    description: "Register a citation with CFI for precise navigation.",
    usagePrompt: "Use for factual claims about book content that need clickable citations.",
    core: true,
    dangerLevel: "safe",
    availability: "Requires an open book.",
  },
  getAnnotations: {
    group: "annotations",
    source: "builtin",
    description: "Get highlights and notes for the current book.",
    usagePrompt: "Use when the user asks about their highlights or notes.",
    dangerLevel: "safe",
    availability: "Requires an open book.",
  },
  summarize: {
    group: "analysis",
    source: "builtin",
    description: "Generate a summary of a chapter or book.",
    usagePrompt: "Use when the user requests a summary.",
    dangerLevel: "safe",
    availability: "Requires vectorized book content.",
  },
  extractEntities: {
    group: "analysis",
    source: "builtin",
    description: "Extract characters, places, concepts, or terms.",
    usagePrompt: "Use when the user asks what concepts or entities appear in the text.",
    dangerLevel: "safe",
    availability: "Requires vectorized book content.",
  },
  analyzeArguments: {
    group: "analysis",
    source: "builtin",
    description: "Analyze arguments, evidence, and reasoning.",
    usagePrompt: "Use for logic, thesis, evidence, and argument-structure questions.",
    dangerLevel: "safe",
    availability: "Requires vectorized book content.",
  },
  findQuotes: {
    group: "analysis",
    source: "builtin",
    description: "Find notable quotes and passages.",
    usagePrompt: "Use when the user wants memorable lines or supporting passages.",
    dangerLevel: "safe",
    availability: "Requires vectorized book content.",
  },
  compareSections: {
    group: "analysis",
    source: "builtin",
    description: "Compare two chapters or sections.",
    usagePrompt: "Use when the user asks for comparisons across sections.",
    dangerLevel: "safe",
    availability: "Requires vectorized book content.",
  },
  listBooks: {
    group: "library",
    source: "builtin",
    description: "List books in the library.",
    usagePrompt: "Use when the user asks about their local book library.",
    dangerLevel: "safe",
    availability: "Always available.",
  },
  searchAllHighlights: {
    group: "library",
    source: "builtin",
    description: "Search highlights across all books.",
    usagePrompt: "Use for cross-book highlight queries.",
    dangerLevel: "safe",
    availability: "Always available.",
  },
  searchAllNotes: {
    group: "library",
    source: "builtin",
    description: "Search notes across all books.",
    usagePrompt: "Use for cross-book note queries.",
    dangerLevel: "safe",
    availability: "Always available.",
  },
  getReadingStats: {
    group: "library",
    source: "builtin",
    description: "Get reading statistics.",
    usagePrompt: "Use when the user asks about reading activity.",
    dangerLevel: "safe",
    availability: "Always available.",
  },
  classifyBooks: {
    group: "library",
    source: "builtin",
    description: "Classify books by tags or categories.",
    usagePrompt: "Use for organizing books.",
    dangerLevel: "safe",
    availability: "Always available.",
  },
  tagBooks: {
    group: "library",
    source: "builtin",
    description: "Assign tags to books.",
    usagePrompt: "Use only when the user asks to tag books.",
    dangerLevel: "confirm",
    availability: "Always available.",
  },
  manageBookTags: {
    group: "library",
    source: "builtin",
    description: "Create, rename, delete, or set book tags.",
    usagePrompt: "Use only when the user asks to manage tags.",
    dangerLevel: "confirm",
    availability: "Always available.",
  },
  getSkills: {
    group: "skills",
    source: "builtin",
    description: "Query available skills for guidance.",
    usagePrompt: "Use when a task may match a configured skill.",
    dangerLevel: "safe",
    availability: "Always available.",
  },
  mindmap: {
    group: "outputs",
    source: "builtin",
    description: "Generate an interactive mindmap visualization.",
    usagePrompt: "Use when the user asks for a mindmap or structured visual map.",
    dangerLevel: "safe",
    availability: "Always available.",
  },
};

const NOTEBOOKLM_TRIGGER_RE =
  /notebook\s*lm|notebooklm|notebooks?|google\s*笔记|保存到\s*notebook|记到\s*notebook|笔记本列表/i;
const NOTEBOOKLM_SAVE_RE =
  /保存到\s*notebook|记到\s*notebook|notebook\s*lm.*(保存|笔记|note)|notebooklm.*(保存|笔记|note)/i;
const CONFIRM_RE = /确认|同意|yes|confirmed|执行吧|继续/i;
const DANGEROUS_MCP_RE =
  /(delete|share|batch|download|export|studio_create|studio_delete|source_delete|source_sync_drive)/i;
const DANGEROUS_MCP_INTENT_RE =
  /删除|移除|公开|分享|共享|批量|下载|导出|同步|drive|studio|delete|remove|share|batch|download|export|sync/i;

export function getDefaultToolMetadata(): ToolMetadata[] {
  return Object.entries(BUILTIN_TOOL_METADATA).map(([name, metadata]) => ({
    name,
    ...metadata,
  }));
}

export function getToolMetadata(name: string, fallbackDescription = ""): ToolMetadata {
  const builtin = BUILTIN_TOOL_METADATA[name];
  if (builtin) return { name, ...builtin };
  if (name.startsWith("mcp_")) {
    return {
      name,
      group: "mcp",
      source: "mcp",
      description: fallbackDescription || name,
      usagePrompt: "Use only when the user explicitly asks for this MCP server or tool.",
      dangerLevel: DANGEROUS_MCP_RE.test(name) ? "confirm" : "safe",
      availability: "Requires a connected MCP server.",
    };
  }
  return {
    name,
    group: "skills",
    source: "skill",
    description: fallbackDescription || name,
    usagePrompt: "Use when the user's task matches this skill.",
    dangerLevel: "safe",
    availability: "Requires the skill to be enabled.",
  };
}

export function routeToolsForTurn(options: {
  userInput: string;
  aiConfig: AIConfig;
  tools: ToolDefinition[];
}): ToolRoutingResult {
  const enabledGroups = {
    ...DEFAULT_ENABLED_TOOL_GROUPS,
    ...(options.aiConfig.enabledToolGroups ?? {}),
  };
  const overrides = options.aiConfig.toolOverrides ?? {};
  const mcpExplicitlyRequested =
    options.aiConfig.mcpActivationPolicy === "always" ||
    options.aiConfig.toolContextMode === "all" ||
    NOTEBOOKLM_TRIGGER_RE.test(options.userInput);
  const confirmed = CONFIRM_RE.test(options.userInput);
  const dangerousMcpRequested = DANGEROUS_MCP_INTENT_RE.test(options.userInput);
  const promptAdditions: string[] = [];
  const enabledTools: ToolDefinition[] = [];
  const disabledTools: ToolDefinition[] = [];
  let requiresConfirmation = false;

  for (const tool of options.tools) {
    const metadata = getToolMetadata(tool.name, tool.description);
    const override = overrides[tool.name];
    const groupEnabled = enabledGroups[metadata.group] !== false;
    const overrideEnabled = override?.enabled !== false;
    const mcpAllowed = metadata.source !== "mcp" || mcpExplicitlyRequested;
    const dangerousMcpTool = metadata.source === "mcp" && metadata.dangerLevel === "confirm";
    const dangerousBlocked =
      dangerousMcpTool &&
      (!dangerousMcpRequested ||
        (options.aiConfig.dangerousToolConfirmation !== false && !confirmed));

    if (dangerousBlocked && mcpExplicitlyRequested && dangerousMcpRequested) {
      requiresConfirmation = true;
    }

    if (!groupEnabled || !overrideEnabled || !mcpAllowed || dangerousBlocked) {
      disabledTools.push(tool);
      continue;
    }

    const routedTool = override?.description
      ? { ...tool, description: override.description }
      : tool;
    enabledTools.push(routedTool);

    if (override?.usagePrompt) {
      promptAdditions.push(`### Tool Guidance: ${tool.name}\n${override.usagePrompt}`);
    }
  }

  if (mcpExplicitlyRequested) {
    const mcpTools = enabledTools.filter((tool) => tool.name.startsWith("mcp_"));
    if (mcpTools.length > 0) {
      promptAdditions.push(
        [
          "## Connected MCP Tools",
          "The user explicitly requested NotebookLM or another MCP capability in this turn. You may use the enabled MCP tools below.",
          ...mcpTools.map((tool) => `- **${tool.name}**: ${tool.description}`),
        ].join("\n"),
      );
    }
  }

  if (NOTEBOOKLM_SAVE_RE.test(options.userInput)) {
    promptAdditions.push(options.aiConfig.notebookLmNotePrompt || DEFAULT_NOTEBOOKLM_NOTE_PROMPT);
  }

  if (requiresConfirmation) {
    promptAdditions.push(
      "The user requested a high-impact NotebookLM action. Ask for explicit confirmation before calling delete, share, batch, download, export, studio, or sync tools.",
    );
  }

  return {
    enabledTools,
    disabledTools,
    enabledGroups: Object.entries(enabledGroups)
      .filter(([, enabled]) => enabled)
      .map(([group]) => group as AIToolGroupId),
    activationReason: mcpExplicitlyRequested ? "explicit_mcp_request" : "default",
    requiresConfirmation,
    promptAdditions,
  };
}
