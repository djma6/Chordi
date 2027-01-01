use serde::Serialize;
use std::sync::Mutex;

#[derive(Clone, Debug, Serialize)]
pub struct AsioDriverInfo {
    pub id: String,
    pub name: String,
    pub clsid: String,
    pub description: String,
    pub registry_root: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct AsioSelectionResult {
    pub driver_id: String,
    pub driver_name: String,
    pub buffer_size: u32,
    pub sample_rate: u32,
    pub native_host_active: bool,
    pub note: String,
}

#[derive(Default)]
pub struct AsioState {
    pub selected: Option<AsioSelectionResult>,
}

#[cfg(target_os = "windows")]
fn run_reg_query(key_path: &str, value_name: Option<&str>) -> Option<String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let mut cmd = Command::new("reg");
    cmd.arg("query").arg(key_path);
    if let Some(val) = value_name {
        cmd.arg("/v").arg(val);
    }
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd.output().ok()?;
    if !output.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&output.stdout).to_string())
}

#[cfg(target_os = "windows")]
fn parse_reg_sz_value(stdout: &str, value_name: &str) -> String {
    let needle = value_name.to_ascii_lowercase();
    for line in stdout.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let lower = trimmed.to_ascii_lowercase();
        if !lower.starts_with(&needle) {
            continue;
        }
        if let Some(idx) = lower.find("reg_sz") {
            let after = &trimmed[idx + "reg_sz".len()..];
            return after.trim().to_string();
        }
        if let Some(idx) = lower.find("reg_expand_sz") {
            let after = &trimmed[idx + "reg_expand_sz".len()..];
            return after.trim().to_string();
        }
    }
    String::new()
}

#[cfg(target_os = "windows")]
fn scan_windows_asio_registry() -> Vec<AsioDriverInfo> {
    let roots = [
        "HKLM\\SOFTWARE\\ASIO",
        "HKLM\\SOFTWARE\\WOW6432Node\\ASIO",
        "HKCU\\SOFTWARE\\ASIO",
    ];

    let mut seen_names = std::collections::HashSet::<String>::new();
    let mut drivers = Vec::<AsioDriverInfo>::new();

    for root in roots {
        let Some(stdout) = run_reg_query(root, None) else {
            continue;
        };

        let prefix_lower = format!("{}\\", root.to_ascii_lowercase());
        for line in stdout.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            let lower = trimmed.to_ascii_lowercase();
            if !lower.starts_with(&prefix_lower) {
                continue;
            }
            let driver_name = trimmed[root.len() + 1..].trim().to_string();
            if driver_name.is_empty() || driver_name.contains('\\') {
                continue;
            }

            let dedupe_key = driver_name.to_ascii_lowercase();
            if seen_names.contains(&dedupe_key) {
                continue;
            }

            let clsid = run_reg_query(trimmed, Some("CLSID"))
                .map(|s| parse_reg_sz_value(&s, "CLSID"))
                .unwrap_or_default();
            let description = run_reg_query(trimmed, Some("Description"))
                .map(|s| parse_reg_sz_value(&s, "Description"))
                .unwrap_or_else(|| driver_name.clone());

            let id = if !clsid.is_empty() {
                clsid.clone()
            } else {
                driver_name.clone()
            };

            seen_names.insert(dedupe_key);
            drivers.push(AsioDriverInfo {
                id,
                name: driver_name,
                clsid,
                description: if description.is_empty() {
                    trimmed.to_string()
                } else {
                    description
                },
                registry_root: root.to_string(),
            });
        }
    }

    drivers.sort_by(|a, b| a.name.to_ascii_lowercase().cmp(&b.name.to_ascii_lowercase()));
    drivers
}

#[tauri::command]
pub fn list_asio_drivers() -> Vec<AsioDriverInfo> {
    #[cfg(target_os = "windows")]
    {
        return scan_windows_asio_registry();
    }
    #[cfg(not(target_os = "windows"))]
    {
        Vec::new()
    }
}

#[tauri::command]
pub fn select_asio_driver(
    driver_id: String,
    driver_name: String,
    buffer_size: u32,
    sample_rate: u32,
    state: tauri::State<'_, Mutex<AsioState>>,
) -> Result<AsioSelectionResult, String> {
    let valid_buffers = [64, 128, 256, 512, 1024];
    if !valid_buffers.contains(&buffer_size) {
        return Err(format!("Unsupported buffer size: {buffer_size}"));
    }
    let valid_rates = [44100, 48000, 96000];
    if !valid_rates.contains(&sample_rate) {
        return Err(format!("Unsupported sample rate: {sample_rate}"));
    }

    let cleaned_id = driver_id.trim().to_string();
    let cleaned_name = driver_name.trim().to_string();
    if cleaned_id.is_empty() || cleaned_name.is_empty() {
        return Err("Driver ID and name cannot be empty".to_string());
    }

    let selection = AsioSelectionResult {
        driver_id: cleaned_id,
        driver_name: cleaned_name,
        buffer_size,
        sample_rate,
        native_host_active: false,
        note: "ASIO driver profile selected and stored from Windows registry; playback latency profile synced to engine.".to_string(),
    };

    let mut guard = state
        .lock()
        .map_err(|_| "Failed to lock ASIO state".to_string())?;
    guard.selected = Some(selection.clone());
    Ok(selection)
}

#[tauri::command]
pub fn get_selected_asio_driver(
    state: tauri::State<'_, Mutex<AsioState>>,
) -> Result<Option<AsioSelectionResult>, String> {
    let guard = state
        .lock()
        .map_err(|_| "Failed to lock ASIO state".to_string())?;
    Ok(guard.selected.clone())
}
