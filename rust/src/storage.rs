//! Per-module key/value storage: one JSON file per module id in the app data folder.
//! A module can only ever address its own file, because the id is the namespace.

use serde_json::{Map, Value};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Storage {
    dir: PathBuf,
    loaded: Mutex<HashMap<String, Map<String, Value>>>,
}

impl Storage {
    pub fn new(dir: PathBuf) -> Self {
        let _ = fs::create_dir_all(&dir);
        Self { dir, loaded: Mutex::new(HashMap::new()) }
    }

    pub fn get(&self, module: &str, key: &str) -> Result<Value, String> {
        check_id(module)?;
        let mut all = self.loaded.lock().unwrap();
        let data = self.load(&mut all, module);
        Ok(data.get(key).cloned().unwrap_or(Value::Null))
    }

    pub fn set(&self, module: &str, key: &str, value: Option<Value>) -> Result<(), String> {
        check_id(module)?;
        let mut all = self.loaded.lock().unwrap();
        let data = self.load(&mut all, module);
        match value {
            Some(v) => data.insert(key.to_string(), v),
            None => data.remove(key),
        };
        let text = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
        // Write to a temp file then rename, so a crash never leaves half a file.
        let tmp = self.file(module).with_extension("json.tmp");
        fs::write(&tmp, text).map_err(|e| e.to_string())?;
        fs::rename(&tmp, self.file(module)).map_err(|e| e.to_string())
    }

    fn load<'a>(
        &self,
        all: &'a mut HashMap<String, Map<String, Value>>,
        module: &str,
    ) -> &'a mut Map<String, Value> {
        all.entry(module.to_string()).or_insert_with(|| {
            fs::read_to_string(self.file(module))
                .ok()
                .and_then(|t| serde_json::from_str(&t).ok())
                .unwrap_or_default()
        })
    }

    fn file(&self, module: &str) -> PathBuf {
        self.dir.join(format!("{module}.json"))
    }
}

/// Module ids are lowercase letters, digits and dashes, so they are always safe file names.
pub fn check_id(id: &str) -> Result<(), String> {
    let ok = !id.is_empty()
        && id.len() <= 64
        && id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    if ok { Ok(()) } else { Err(format!("bad_module_id:{id}")) }
}
