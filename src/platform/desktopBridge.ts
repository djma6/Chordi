/**
 * Cross-platform Desktop Bridge (Tauri 2 Native IPC + Web API Fallback).
 *
 * When running inside the Tauri 2 Windows/macOS desktop binary, commands dispatch
 * directly to the Rust backend (`midir` hardware MIDI + native filesystem).
 * When running in a standalone browser preview, it cleanly falls back to
 * Web MIDI API, Blob downloads, and localStorage.
 */

export interface MidiOutputPort {
  id: string;
  index: number;
  name: string;
  source: 'tauri-midir' | 'web-midi';
}

export interface RuntimeEnvironment {
  isTauri: boolean;
  os: 'windows' | 'macos' | 'linux' | 'web';
  arch: string;
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

let activeWebMidiOutput: MIDIOutput | null = null;

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__?.invoke);
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!window.__TAURI_INTERNALS__?.invoke) {
    throw new Error('Tauri IPC runtime unavailable');
  }
  return window.__TAURI_INTERNALS__.invoke<T>(cmd, args);
}

export async function detectRuntimeEnvironment(): Promise<RuntimeEnvironment> {
  if (isTauriRuntime()) {
    try {
      const info = await tauriInvoke<{ os: string; arch: string; tauri: boolean }>('get_runtime_platform');
      const osNorm =
        info.os === 'windows' || info.os === 'macos' || info.os === 'linux' ? info.os : 'windows';
      return { isTauri: true, os: osNorm, arch: info.arch };
    } catch {
      return { isTauri: true, os: 'windows', arch: 'x86_64' };
    }
  }
  return { isTauri: false, os: 'web', arch: 'browser' };
}

export async function listMidiOutputs(): Promise<MidiOutputPort[]> {
  if (isTauriRuntime()) {
    const ports = await tauriInvoke<Array<{ index: number; name: string }>>('list_midi_outputs');
    return ports.map((p) => ({
      id: `tauri-${p.index}`,
      index: p.index,
      name: p.name,
      source: 'tauri-midir',
    }));
  }

  if (typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator) {
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      const ports: MidiOutputPort[] = [];
      let idx = 0;
      access.outputs.forEach((out) => {
        ports.push({
          id: out.id,
          index: idx++,
          name: out.name || `MIDI Out ${idx}`,
          source: 'web-midi',
        });
      });
      return ports;
    } catch {
      return [];
    }
  }
  return [];
}

export async function connectMidiOutput(port: MidiOutputPort): Promise<string> {
  if (isTauriRuntime() && port.source === 'tauri-midir') {
    return tauriInvoke<string>('connect_midi_output', { portIndex: port.index });
  }

  if (typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator) {
    const access = await navigator.requestMIDIAccess({ sysex: false });
    const found = access.outputs.get(port.id);
    if (!found) {
      throw new Error(`MIDI output port "${port.name}" not found`);
    }
    activeWebMidiOutput = found;
    return found.name || port.name;
  }

  throw new Error('No MIDI backend available');
}

export async function disconnectMidiOutput(): Promise<void> {
  activeWebMidiOutput = null;
  if (isTauriRuntime()) {
    await tauriInvoke<void>('disconnect_midi_output');
  }
}

export async function sendRawMidiBytes(bytes: number[]): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await tauriInvoke<void>('send_midi_bytes', { bytes });
      return;
    } catch {
      // Ignore when no port is connected
    }
  }
  if (activeWebMidiOutput) {
    activeWebMidiOutput.send(bytes);
  }
}

export async function exportMidiFile(filename: string, bytes: Uint8Array): Promise<{ method: 'tauri' | 'download'; location: string }> {
  const safeName = filename.endsWith('.mid') ? filename : `${filename}.mid`;

  if (isTauriRuntime()) {
    try {
      const selectedPath = await tauriInvoke<string | null>('plugin:dialog|save', {
        options: {
          defaultPath: safeName,
          filters: [{ name: 'Standard MIDI File', extensions: ['mid', 'midi'] }],
        },
      });
      if (selectedPath) {
        const saved = await tauriInvoke<string>('write_midi_file', {
          path: selectedPath,
          bytes: Array.from(bytes),
        });
        return { method: 'tauri', location: saved };
      }
      // Fallback to DAW staging temp folder if dialog was cancelled or unavailable
      const staged = await tauriInvoke<string>('write_temp_midi_for_daw', {
        filename: safeName,
        bytes: Array.from(bytes),
      });
      return { method: 'tauri', location: staged };
    } catch {
      // Fall through to browser download
    }
  }

  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { method: 'download', location: safeName };
}

export async function stageMidiForDawTemp(filename: string, bytes: Uint8Array): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const safeName = filename.endsWith('.mid') ? filename : `${filename}.mid`;
  return tauriInvoke<string>('write_temp_midi_for_daw', {
    filename: safeName,
    bytes: Array.from(bytes),
  });
}

export function exportJsonProjectDownload(filename: string, jsonText: string): void {
  const safeName = filename.endsWith('.nava.json') ? filename : `${filename}.nava.json`;
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
