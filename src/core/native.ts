// Thin typed wrappers over the core's Rust commands. Only the core calls these; modules reach
// them through ctx. A pack's own commands (GW2's API, key, market) go through its PackCore.invoke.

import { invoke } from "@tauri-apps/api/core";
import type { Json } from "@companion/sdk";

export interface AgentStatus {
  enabled: boolean;
  url: string;
  token: string;
}

export interface AgentToolDef {
  name: string;
  description: string;
  inputSchema: Json;
}

export const native = {
  storageGet: <T = Json>(module: string, key: string) => invoke<T | null>("storage_get", { module, key }),
  storageSet: (module: string, key: string, value: Json | null) =>
    invoke<void>("storage_set", { module, key, value }),
  notify: (title: string, body: string) => invoke<void>("notify", { title, body }),
  agentStatus: () => invoke<AgentStatus>("agent_status"),
  agentEnable: (enabled: boolean) => invoke<AgentStatus>("agent_enable", { enabled }),
  agentRotateToken: () => invoke<AgentStatus>("agent_rotate_token"),
  agentSetTools: (tools: AgentToolDef[]) => invoke<void>("agent_set_tools", { tools }),
  agentResult: (id: number, ok: boolean, value: Json) => invoke<void>("agent_result", { id, ok, value }),
};
