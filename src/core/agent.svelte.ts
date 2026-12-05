// Agent tools: modules register tools here; the list is published to the Rust MCP server,
// which forwards each call back here as an "agent-call" event.

import { listen } from "@tauri-apps/api/event";
import type { AgentTool, Json } from "@companion/sdk";
import { setup } from "./setup";
import { native, type AgentStatus, type AgentToolDef } from "./native";

const NAME = /^[a-z0-9_]{1,40}$/;

interface Registered {
  owner: string;
  tool: AgentTool;
}

const tools = new Map<string, Registered>();

export const agent = $state({
  status: { enabled: false, url: "", token: "" } as AgentStatus,
  /** Tool names currently offered, for the Settings page. */
  names: [] as string[],
});

/** Agents see "<module id with _ for ->__<tool name>", e.g. "research_notes__next_batch". */
export function fullName(owner: string, name: string): string {
  return `${owner.replaceAll("-", "_")}__${name}`;
}

export function registerTool(owner: string, tool: AgentTool): () => void {
  if (!NAME.test(tool.name)) throw new Error(`agent tool names use a-z, 0-9 and _: "${tool.name}"`);
  const name = fullName(owner, tool.name);
  tools.set(name, { owner, tool });
  publish();
  return () => {
    if (tools.get(name)?.tool === tool) {
      tools.delete(name);
      publish();
    }
  };
}

// Publish once per burst of changes (modules register several tools in a row).
let queued = false;
function publish(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const defs: AgentToolDef[] = [...tools].map(([name, r]) => ({
      name,
      description: r.tool.description,
      inputSchema: (r.tool.input ?? { type: "object", properties: {} }) as Json,
    }));
    agent.names = defs.map((d) => d.name).sort();
    native.agentSetTools(defs).catch((e) => console.error("[agent] publish", e));
  });
}

export async function startAgentBridge(): Promise<void> {
  agent.status = await native.agentStatus();
  await listen<{ id: number; name: string; args: Record<string, Json> }>("agent-call", async ({ payload }) => {
    const r = tools.get(payload.name);
    try {
      if (!r) throw new Error(`unknown tool ${payload.name}`);
      const value = await r.tool.run(payload.args ?? {});
      await native.agentResult(payload.id, true, (value ?? null) as Json);
    } catch (err) {
      await native.agentResult(payload.id, false, String(err instanceof Error ? err.message : err));
    }
  });
}

export async function setAgentEnabled(enabled: boolean): Promise<void> {
  agent.status = await native.agentEnable(enabled);
}

export async function rotateAgentToken(): Promise<void> {
  agent.status = await native.agentRotateToken();
}

export function claudeCommand(status: AgentStatus): string {
  return `claude mcp add --transport http ${setup.agent.name} ${status.url} --header "Authorization: Bearer ${status.token}"`;
}
