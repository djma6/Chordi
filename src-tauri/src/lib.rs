use std::sync::Mutex;

mod audio;
mod midi;
mod project_store;

use audio::AsioState;
use midi::MidiState;

#[cfg(target_os = "windows")]
fn purge_stale_webview_caches_on_version_change(app: &tauri::App) {
    use std::fs;
    use tauri::Manager;

    let current_ver = env!("CARGO_PKG_VERSION");
    let Ok(local_data_dir) = app.path().app_local_data_dir() else {
        return;
    };
    let _ = fs::create_dir_all(&local_data_dir);

    let marker_path = local_data_dir.join("chordi_webview_cache_ver.txt");
    let saved_ver = fs::read_to_string(&marker_path).unwrap_or_default();
    if saved_ver.trim() == current_ver {
        return;
    }

    // Clear only WebView2 Service Worker / HTTP / Code caches — NEVER touch Local Storage
    let webview_default = local_data_dir.join("EBWebView").join("Default");
    let dirs_to_clear = [
        webview_default.join("Service Worker"),
        webview_default.join("Cache"),
        webview_default.join("Code Cache"),
    ];
    for dir in dirs_to_clear {
        if dir.exists() {
            let _ = fs::remove_dir_all(&dir);
        }
    }

    let _ = fs::write(&marker_path, current_ver);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            #[cfg(target_os = "windows")]
            purge_stale_webview_caches_on_version_change(app);
            Ok(())
        })
        .manage(Mutex::new(MidiState::default()))
        .manage(Mutex::new(AsioState::default()))
        .invoke_handler(tauri::generate_handler![
            audio::list_asio_drivers,
            audio::select_asio_driver,
            audio::get_selected_asio_driver,
            midi::list_midi_outputs,
            midi::connect_midi_output,
            midi::send_midi_bytes,
            midi::disconnect_midi_output,
            project_store::write_midi_file,
            project_store::write_temp_midi_for_daw,
            project_store::save_project_json,
            project_store::load_project_json,
            project_store::get_runtime_platform
        ])
        .run(tauri::generate_context!())
        .expect("error while running Chordi Tauri application");
}
