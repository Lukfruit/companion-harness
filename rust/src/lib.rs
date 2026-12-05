//! The harness's native core (docs/harness.md): storage, notifications, the debug log and agent
//! access, for every app. An app's `run()`:
//!
//! ```ignore
//! companion_core::builder()
//!     .setup(|app| { companion_core::setup(app, &CONFIG)?; /* the app's own state */ Ok(()) })
//!     .invoke_handler(companion_core::handler![my_command])
//!     .run(tauri::generate_context!())
//! ```

pub mod agent;
pub mod commands;
pub mod debuglog;
pub mod storage;

use agent::Agent;
use serde_json::json;
use std::sync::Arc;
use storage::Storage;
use tauri::Manager;

/// What makes one app differ from another, natively.
pub struct Config {
    /// The agent server's port (on 127.0.0.1). Each app its own, so they can run side by side.
    pub agent_port: u16,
    /// Its name for agents (MCP `serverInfo`), e.g. "gw2-companion".
    pub agent_name: &'static str,
    /// What agents are told about the app and its tools.
    pub agent_instructions: &'static str,
}

/// Keys the Rust core keeps in the core's storage file (an app may keep its own there too).
pub const CORE: &str = "core";
pub(crate) const AGENT_ENABLED: &str = "agentEnabled";
pub(crate) const AGENT_TOKEN: &str = "agentToken";

/// A Tauri builder with the core's plugins (notifications; links, limited by the app's capability file).
pub fn builder() -> tauri::Builder<tauri::Wry> {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
}

/// The core's state: the debug log, storage and the agent server. Call it first in the app's setup.
pub fn setup(app: &mut tauri::App, config: &Config) -> Result<(), Box<dyn std::error::Error>> {
    debuglog::init(app.path().app_log_dir()?);
    let store = Storage::new(app.path().app_data_dir()?.join("storage"));

    let token = match store.get(CORE, AGENT_TOKEN)?.as_str() {
        Some(t) if !t.is_empty() => t.to_string(),
        _ => {
            let t = agent::new_token()?;
            store.set(CORE, AGENT_TOKEN, Some(json!(t)))?;
            t
        }
    };
    let agent = Arc::new(Agent::new(app.handle().clone(), token, config));
    if store.get(CORE, AGENT_ENABLED)?.as_bool() == Some(true) {
        let agent = agent.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = agent.start().await {
                eprintln!("[agent] could not start: {e}");
            }
        });
    }

    app.manage(store);
    app.manage(agent);
    Ok(())
}

/// The core's commands plus the app's: `.invoke_handler(companion_core::handler![a, b])`.
#[macro_export]
macro_rules! handler {
    ($($cmd:path),* $(,)?) => {
        ::tauri::generate_handler![
            $crate::commands::storage_get,
            $crate::commands::storage_set,
            $crate::commands::notify,
            $crate::commands::agent_status,
            $crate::commands::agent_enable,
            $crate::commands::agent_rotate_token,
            $crate::commands::agent_set_tools,
            $crate::commands::agent_result,
            $crate::commands::debug_log,
            $crate::commands::debug_log_path,
            $($cmd),*
        ]
    };
}
