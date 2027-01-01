use std::sync::Mutex;

mod audio;
mod midi;
mod project_store;

use audio::AsioState;
use midi::MidiState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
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
