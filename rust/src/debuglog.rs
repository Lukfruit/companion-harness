//! A plain-text log file for finding out why something hung or failed: panics, and lines the
//! webview sends (slow or failed calls, uncaught errors). Never a key.
//!
//! Location: the app's log folder (macOS: ~/Library/Logs/<app identifier>/companion.log). An
//! app's own native code adds its lines with `companion_core::debuglog::log`.
//! When it passes 2 MB it is renamed to companion.old.log and a new one is started.

use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_BYTES: u64 = 2 * 1024 * 1024;

struct Log {
    path: PathBuf,
    file: Option<File>,
}

static LOG: OnceLock<Mutex<Log>> = OnceLock::new();

/// Opens the log in `dir`, and logs panics to it from now on.
pub fn init(dir: PathBuf) {
    let _ = fs::create_dir_all(&dir);
    let path = dir.join("companion.log");
    let file = OpenOptions::new().create(true).append(true).open(&path).ok();
    let _ = LOG.set(Mutex::new(Log { path, file }));
    let default = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        log(&format!("PANIC {info}"));
        default(info);
    }));
    log("---- app started ----");
}

pub fn path() -> Option<PathBuf> {
    LOG.get().map(|l| l.lock().unwrap_or_else(|e| e.into_inner()).path.clone())
}

pub fn log(line: &str) {
    let Some(lock) = LOG.get() else { return };
    // A panic while logging must not poison the log for good.
    let mut l = lock.lock().unwrap_or_else(|e| e.into_inner());
    if l.file.as_ref().and_then(|f| f.metadata().ok()).is_some_and(|m| m.len() > MAX_BYTES) {
        let old = l.path.with_file_name("companion.old.log");
        let _ = fs::rename(&l.path, old);
        l.file = OpenOptions::new().create(true).append(true).open(&l.path).ok();
    }
    if let Some(f) = l.file.as_mut() {
        let _ = writeln!(f, "{} {}", stamp(), line.replace('\n', " | "));
    }
}

/// "2026-12-04 13:05:09.123Z"
fn stamp() -> String {
    let ms = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0);
    let (secs, milli) = (ms.div_euclid(1000), ms.rem_euclid(1000));
    let (days, rem) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
    // Civil date from days since 1970-01-01 (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}.{milli:03}Z", rem / 3600, rem % 3600 / 60, rem % 60)
}
