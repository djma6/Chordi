use midir::{MidiOutput, MidiOutputConnection};
use serde::Serialize;
use std::sync::Mutex;
use tauri::State;

#[derive(Default)]
pub struct MidiState {
    pub connection: Option<MidiOutputConnection>,
    pub active_port_name: Option<String>,
}

#[derive(Serialize)]
pub struct MidiPortInfo {
    pub index: usize,
    pub name: String,
}

#[tauri::command]
pub fn list_midi_outputs() -> Result<Vec<MidiPortInfo>, String> {
    let midi_out = MidiOutput::new("Nava Studio MIDI Enum").map_err(|e| e.to_string())?;
    let ports = midi_out.ports();
    let mut result = Vec::with_capacity(ports.len());
    for (index, port) in ports.iter().enumerate() {
        let name = midi_out
            .port_name(port)
            .unwrap_or_else(|_| format!("MIDI Port {}", index));
        result.push(MidiPortInfo { index, name });
    }
    Ok(result)
}

#[tauri::command]
pub fn connect_midi_output(
    port_index: usize,
    state: State<'_, Mutex<MidiState>>,
) -> Result<String, String> {
    let midi_out = MidiOutput::new("Nava Studio MIDI Out").map_err(|e| e.to_string())?;
    let ports = midi_out.ports();
    let port = ports
        .get(port_index)
        .ok_or_else(|| format!("MIDI port index {} out of range", port_index))?;
    let port_name = midi_out
        .port_name(port)
        .unwrap_or_else(|_| format!("MIDI Port {}", port_index));
    let conn = midi_out
        .connect(port, "nava-studio-out")
        .map_err(|e| e.to_string())?;

    let mut guard = state.lock().map_err(|e| e.to_string())?;
    guard.connection = Some(conn);
    guard.active_port_name = Some(port_name.clone());
    Ok(port_name)
}

#[tauri::command]
pub fn send_midi_bytes(
    bytes: Vec<u8>,
    state: State<'_, Mutex<MidiState>>,
) -> Result<(), String> {
    let mut guard = state.lock().map_err(|e| e.to_string())?;
    if let Some(conn) = guard.connection.as_mut() {
        conn.send(&bytes).map_err(|e| e.to_string())?;
        Ok(())
    } else {
        Err("No active MIDI output connection".into())
    }
}

#[tauri::command]
pub fn disconnect_midi_output(state: State<'_, Mutex<MidiState>>) -> Result<(), String> {
    let mut guard = state.lock().map_err(|e| e.to_string())?;
    guard.connection = None;
    guard.active_port_name = None;
    Ok(())
}
