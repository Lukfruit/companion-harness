//! The core's commands (registered by `handler!`).

use crate::agent::{self, Agent};
use crate::debuglog;
use crate::storage::Storage;
use crate::{AGENT_ENABLED, AGENT_TOKEN, CORE};
use serde::Serialize;
use serde_json::{Value, json};
use std::sync::Arc;
use tauri::State;
use tauri_plugin_notification::NotificationExt;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentStatus {
    enabled: bool,
    url: String,
    token: String,
}

#[tauri::command]
pub fn storage_get(store: State<'_, Storage>, module: String, key: String) -> Result<Value, String> {
    store.get(&module, &key)
}

#[tauri::command]
pub fn storage_set(
    store: State<'_, Storage>,
    module: String,
    key: String,
    value: Option<Value>,
) -> Result<(), String> {
    store.set(&module, &key, value)
}

#[tauri::command]
pub fn notify(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| e.to_string())
}

// ---- agent access ----

fn agent_status_of(agent: &Agent) -> AgentStatus {
    AgentStatus {
        enabled: agent.running(),
        url: format!("http://127.0.0.1:{}/mcp", agent.port()),
        token: agent.token(),
    }
}

#[tauri::command]
pub fn agent_status(agent: State<'_, Arc<Agent>>) -> AgentStatus {
    agent_status_of(&agent)
}

#[tauri::command]
pub async fn agent_enable(
    agent: State<'_, Arc<Agent>>,
    store: State<'_, Storage>,
    enabled: bool,
) -> Result<AgentStatus, String> {
    if enabled {
        agent.start().await?;
    } else {
        agent.stop();
    }
    store.set(CORE, AGENT_ENABLED, Some(json!(enabled)))?;
    Ok(agent_status_of(&agent))
}

#[tauri::command]
pub fn agent_rotate_token(agent: State<'_, Arc<Agent>>, store: State<'_, Storage>) -> Result<AgentStatus, String> {
    let token = agent::new_token()?;
    store.set(CORE, AGENT_TOKEN, Some(json!(token)))?;
    agent.set_token(token);
    Ok(agent_status_of(&agent))
}

/// The webview publishes the current tool list whenever modules add or remove tools.
#[tauri::command]
pub fn agent_set_tools(agent: State<'_, Arc<Agent>>, tools: Vec<Value>) {
    agent.set_tools(tools);
}

/// Lines from the webview for the debug log (slow or failed calls, uncaught errors).
#[tauri::command]
pub fn debug_log(lines: Vec<String>) {
    for l in lines {
        debuglog::log(&format!("[web] {}", l.chars().take(2000).collect::<String>()));
    }
}

/// Where the debug log is, for Settings.
#[tauri::command]
pub fn debug_log_path() -> Option<String> {
    debuglog::path().map(|p| p.display().to_string())
}

/// The webview's answer to an "agent-call" event.
#[tauri::command]
pub fn agent_result(agent: State<'_, Arc<Agent>>, id: u64, ok: bool, value: Value) {
    let reply = if ok { Ok(value) } else { Err(value.as_str().unwrap_or("tool failed").to_string()) };
    agent.resolve(id, reply);
}

