//! Agent access: a small MCP server (Streamable HTTP, JSON responses only) on 127.0.0.1,
//! so an AI agent such as Claude Code can ask the app questions.
//!
//! - Off by default; the user turns it on in Settings.
//! - Listens on the loopback interface only, and every request needs the bearer token.
//! - Requests from web pages are refused (Origin check), so a website cannot reach it.
//! - The tools themselves live in the modules (webview). Rust forwards each call to the
//!   webview as an "agent-call" event and waits for the module's answer.
//! - Tools answer from data the app already has; they don't fetch anything.
//! - Its port, name and instructions are the app's (`crate::Config`).

use axum::{
    Router,
    body::Bytes,
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::post,
};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::oneshot;

const CALL_TIMEOUT: Duration = Duration::from_secs(20);
const PROTOCOL_VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

type Reply = Result<Value, String>;

pub struct Agent {
    app: AppHandle,
    port: u16,
    name: &'static str,
    instructions: &'static str,
    token: RwLock<String>,
    /// Tool definitions from the webview: { name, description, inputSchema }.
    tools: RwLock<Vec<Value>>,
    pending: Mutex<HashMap<u64, oneshot::Sender<Reply>>>,
    next_id: AtomicU64,
    server: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
}

impl Agent {
    pub fn port(&self) -> u16 {
        self.port
    }

    pub fn new(app: AppHandle, token: String, config: &crate::Config) -> Self {
        Self {
            app,
            port: config.agent_port,
            name: config.agent_name,
            instructions: config.agent_instructions,
            token: RwLock::new(token),
            tools: RwLock::new(Vec::new()),
            pending: Mutex::new(HashMap::new()),
            next_id: AtomicU64::new(1),
            server: Mutex::new(None),
        }
    }

    pub fn token(&self) -> String {
        self.token.read().unwrap().clone()
    }

    pub fn set_token(&self, token: String) {
        *self.token.write().unwrap() = token;
    }

    pub fn running(&self) -> bool {
        self.server.lock().unwrap().is_some()
    }

    pub fn set_tools(&self, tools: Vec<Value>) {
        *self.tools.write().unwrap() = tools;
    }

    pub async fn start(self: &Arc<Self>) -> Result<(), String> {
        if self.running() {
            return Ok(());
        }
        let port = self.port;
        let listener = tokio::net::TcpListener::bind(("127.0.0.1", port))
            .await
            .map_err(|e| format!("port_in_use:{port}:{e}"))?;
        let router = Router::new()
            .route("/mcp", post(handle).get(no_stream).delete(no_stream))
            .with_state(self.clone());
        let handle = tauri::async_runtime::spawn(async move {
            let _ = axum::serve(listener, router).await;
        });
        *self.server.lock().unwrap() = Some(handle);
        Ok(())
    }

    pub fn stop(&self) {
        if let Some(h) = self.server.lock().unwrap().take() {
            h.abort();
        }
        // Anything still waiting gets an error instead of hanging.
        for (_, tx) in self.pending.lock().unwrap().drain() {
            let _ = tx.send(Err("agent access was turned off".into()));
        }
    }

    /// The webview's answer to an "agent-call" event.
    pub fn resolve(&self, id: u64, reply: Reply) {
        if let Some(tx) = self.pending.lock().unwrap().remove(&id) {
            let _ = tx.send(reply);
        }
    }

    async fn call_tool(&self, name: &str, args: Value) -> Reply {
        let known = self.tools.read().unwrap().iter().any(|t| t["name"] == name);
        if !known {
            return Err(format!("unknown tool: {name}"));
        }
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        self.pending.lock().unwrap().insert(id, tx);
        if let Err(e) = self.app.emit("agent-call", json!({ "id": id, "name": name, "args": args })) {
            self.pending.lock().unwrap().remove(&id);
            return Err(e.to_string());
        }
        match tokio::time::timeout(CALL_TIMEOUT, rx).await {
            Ok(Ok(reply)) => reply,
            Ok(Err(_)) => Err("the app closed the call".into()),
            Err(_) => {
                self.pending.lock().unwrap().remove(&id);
                Err("the app did not answer in time".into())
            }
        }
    }
}

async fn no_stream() -> StatusCode {
    // We answer every POST with plain JSON and never open a server-sent event stream.
    StatusCode::METHOD_NOT_ALLOWED
}

async fn handle(State(agent): State<Arc<Agent>>, headers: HeaderMap, body: Bytes) -> Response {
    if !origin_allowed(&headers) {
        return (StatusCode::FORBIDDEN, "origin not allowed").into_response();
    }
    if !token_ok(&headers, &agent.token()) {
        return (StatusCode::UNAUTHORIZED, "missing or wrong bearer token").into_response();
    }
    let Ok(msg) = serde_json::from_slice::<Value>(&body) else {
        return rpc_error(Value::Null, -32700, "parse error");
    };
    if !msg.is_object() {
        return rpc_error(Value::Null, -32600, "batches are not supported");
    }
    // Notifications (no id) and responses get 202 and no body.
    let Some(id) = msg.get("id").cloned() else {
        return StatusCode::ACCEPTED.into_response();
    };
    let method = msg["method"].as_str().unwrap_or("");
    let params = msg.get("params").cloned().unwrap_or(json!({}));

    let result = match method {
        "initialize" => {
            let asked = params["protocolVersion"].as_str().unwrap_or("");
            let version = PROTOCOL_VERSIONS.iter().find(|v| **v == asked).unwrap_or(&PROTOCOL_VERSIONS[0]);
            json!({
                "protocolVersion": version,
                "capabilities": { "tools": { "listChanged": false } },
                "serverInfo": { "name": agent.name, "version": agent.app.package_info().version.to_string() },
                "instructions": agent.instructions
            })
        }
        "ping" => json!({}),
        "tools/list" => json!({ "tools": *agent.tools.read().unwrap() }),
        "tools/call" => {
            let name = params["name"].as_str().unwrap_or("").to_string();
            let args = params.get("arguments").cloned().unwrap_or(json!({}));
            match agent.call_tool(&name, args).await {
                Ok(v) => json!({
                    "content": [{ "type": "text", "text": serde_json::to_string_pretty(&v).unwrap_or_default() }]
                }),
                Err(e) => json!({ "content": [{ "type": "text", "text": e }], "isError": true }),
            }
        }
        _ => return rpc_error(id, -32601, &format!("method not found: {method}")),
    };
    rpc_ok(id, result)
}

fn rpc_ok(id: Value, result: Value) -> Response {
    json_response(json!({ "jsonrpc": "2.0", "id": id, "result": result }))
}

fn rpc_error(id: Value, code: i64, message: &str) -> Response {
    json_response(json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } }))
}

fn json_response(v: Value) -> Response {
    ([(header::CONTENT_TYPE, "application/json")], v.to_string()).into_response()
}

/// Browsers always send Origin; agents usually don't. Allow none, or a loopback origin.
fn origin_allowed(headers: &HeaderMap) -> bool {
    match headers.get(header::ORIGIN).and_then(|v| v.to_str().ok()) {
        None => true,
        Some(o) => {
            let host = o.split("://").nth(1).unwrap_or("").split(':').next().unwrap_or("");
            host == "127.0.0.1" || host == "localhost"
        }
    }
}

fn token_ok(headers: &HeaderMap, token: &str) -> bool {
    let Some(given) = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
    else {
        return false;
    };
    // Compare in constant time so the token can't be guessed byte by byte.
    given.len() == token.len()
        && !token.is_empty()
        && given.bytes().zip(token.bytes()).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
}

pub fn new_token() -> Result<String, String> {
    let mut bytes = [0u8; 24];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    fn headers(pairs: &[(header::HeaderName, &str)]) -> HeaderMap {
        let mut h = HeaderMap::new();
        for (k, v) in pairs {
            h.insert(k.clone(), HeaderValue::from_str(v).unwrap());
        }
        h
    }

    #[test]
    fn refuses_web_origins() {
        assert!(origin_allowed(&headers(&[])));
        assert!(origin_allowed(&headers(&[(header::ORIGIN, "http://localhost:3000")])));
        assert!(origin_allowed(&headers(&[(header::ORIGIN, "http://127.0.0.1")])));
        assert!(!origin_allowed(&headers(&[(header::ORIGIN, "https://evil.example")])));
        assert!(!origin_allowed(&headers(&[(header::ORIGIN, "http://localhost.evil.example")])));
    }

    #[test]
    fn checks_the_token() {
        assert!(token_ok(&headers(&[(header::AUTHORIZATION, "Bearer abc")]), "abc"));
        assert!(!token_ok(&headers(&[(header::AUTHORIZATION, "Bearer abd")]), "abc"));
        assert!(!token_ok(&headers(&[(header::AUTHORIZATION, "abc")]), "abc"));
        assert!(!token_ok(&headers(&[]), "abc"));
        assert!(!token_ok(&headers(&[(header::AUTHORIZATION, "Bearer ")]), ""));
    }

    #[test]
    fn tokens_are_random_hex() {
        let (a, b) = (new_token().unwrap(), new_token().unwrap());
        assert_eq!(a.len(), 48);
        assert_ne!(a, b);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
    }
}
