/**
 * Cross-platform Desktop Bridge for Chordi (Tauri 2 Native IPC + Web API Fallback).
 * Handles hardware MIDI Output, hardware MIDI Input (controllers), Audio Output devices,
 * native MIDI exports, and user-chosen backup file locations.
 */

export interface MidiOutputPort {
  id: string;
  index: number;
  name: string;
  source: 'tauri-midir' | 'web-midi';
}

export interface MidiInputPort {
  id: string;
  index: number;
  name: string;
  manufacturer?: string;
  source: 'tauri-midir' | 'web-midi';
}

export interface MidiInputMessageEvent {
  type: 'noteon' | 'noteoff' | 'cc';
  note?: number;
  velocity?: number;
  ccNumber?: number;
  ccValue?: number;
  channel: number;
}

export interface AudioOutputDevice {
  deviceId: string;
  label: string;
}

export interface AsioDriverInfo {
  id: string;
  name: string;
  clsid: string;
  description: string;
  registryRoot: string;
}

export interface AsioSelectionResult {
  driverId: string;
  driverName: string;
  bufferSize: number;
  sampleRate: number;
  nativeHostActive: boolean;
  note: string;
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
    showSaveFilePicker?: (opts?: {
      suggestedName?: string;
      types?: Array<{ description?: string; accept: Record<string, string[]> }>;
    }) => Promise<{
      name: string;
      createWritable: () => Promise<{
        write: (data: string) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  }
}

let activeWebMidiOutput: MIDIOutput | null = null;
let activeWebMidiInput: MIDIInput | null = null;
let midiInputHandler: ((ev: MidiInputMessageEvent) => void) | null = null;
const midiInputSubscribers = new Set<(ev: MidiInputMessageEvent) => void>();

function dispatchMidiInputEvent(ev: MidiInputMessageEvent): void {
  if (midiInputHandler) midiInputHandler(ev);
  midiInputSubscribers.forEach((cb) => cb(ev));
}

export function addMidiInputListener(cb: (ev: MidiInputMessageEvent) => void): () => void {
  midiInputSubscribers.add(cb);
  return () => {
    midiInputSubscribers.delete(cb);
  };
}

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

export async function listMidiInputs(): Promise<MidiInputPort[]> {
  if (typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator) {
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      const ports: MidiInputPort[] = [];
      let idx = 0;
      access.inputs.forEach((inp) => {
        ports.push({
          id: inp.id,
          index: idx++,
          name: inp.name || `MIDI Controller ${idx}`,
          manufacturer: inp.manufacturer || undefined,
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

export function setMidiInputListener(cb: ((ev: MidiInputMessageEvent) => void) | null): void {
  midiInputHandler = cb;
}

export function emitVirtualMidiNote(
  type: 'noteon' | 'noteoff',
  note: number,
  velocity = 96
): void {
  midiInputSubscribers.forEach((cb) => cb({ type, note, velocity, channel: 0 }));
}

export async function connectMidiInput(port: MidiInputPort): Promise<string> {
  if (activeWebMidiInput) {
    activeWebMidiInput.onmidimessage = null;
    activeWebMidiInput = null;
  }

  if (typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator) {
    const access = await navigator.requestMIDIAccess({ sysex: false });
    const found = access.inputs.get(port.id);
    if (!found) {
      throw new Error(`MIDI input "${port.name}" not found`);
    }
    found.onmidimessage = (event: MIDIMessageEvent) => {
      if (!event.data || event.data.length < 2) return;
      const status = event.data[0];
      const cmd = status & 0xf0;
      const channel = status & 0x0f;
      const data1 = event.data[1];
      const data2 = event.data.length > 2 ? event.data[2] : 0;

      if (cmd === 0x90 && data2 > 0) {
        dispatchMidiInputEvent({ type: 'noteon', note: data1, velocity: data2, channel });
      } else if (cmd === 0x80 || (cmd === 0x90 && data2 === 0)) {
        dispatchMidiInputEvent({ type: 'noteoff', note: data1, velocity: 0, channel });
      } else if (cmd === 0xb0) {
        dispatchMidiInputEvent({ type: 'cc', ccNumber: data1, ccValue: data2, channel });
      }
    };
    activeWebMidiInput = found;
    return found.name || port.name;
  }

  throw new Error('Web MIDI input unavailable in this browser');
}

export async function disconnectMidiInput(): Promise<void> {
  if (activeWebMidiInput) {
    activeWebMidiInput.onmidimessage = null;
    activeWebMidiInput = null;
  }
}

export async function listAudioOutputDevices(): Promise<AudioOutputDevice[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [{ deviceId: 'default', label: 'System Default Audio Output' }];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    if (outputs.length === 0) {
      return [{ deviceId: 'default', label: 'System Default Audio Output' }];
    }
    return outputs.map((d, idx) => ({
      deviceId: d.deviceId || 'default',
      label: d.label || `Audio Output ${idx + 1}`,
    }));
  } catch {
    return [{ deviceId: 'default', label: 'System Default Audio Output' }];
  }
}

export async function listAsioDrivers(): Promise<AsioDriverInfo[]> {
  if (!isTauriRuntime()) return [];
  try {
    const raw = await tauriInvoke<
      Array<{
        id: string;
        name: string;
        clsid: string;
        description: string;
        registry_root: string;
      }>
    >('list_asio_drivers');
    return raw.map((d) => ({
      id: d.id,
      name: d.name,
      clsid: d.clsid,
      description: d.description,
      registryRoot: d.registry_root,
    }));
  } catch {
    return [];
  }
}

export async function selectAsioDriver(
  driverId: string,
  driverName: string,
  bufferSize: 64 | 128 | 256 | 512 | 1024,
  sampleRate: 44100 | 48000 | 96000
): Promise<AsioSelectionResult | null> {
  if (!isTauriRuntime()) return null;
  const raw = await tauriInvoke<{
    driver_id: string;
    driver_name: string;
    buffer_size: number;
    sample_rate: number;
    native_host_active: boolean;
    note: string;
  }>('select_asio_driver', {
    driverId,
    driverName,
    bufferSize,
    sampleRate,
  });
  return {
    driverId: raw.driver_id,
    driverName: raw.driver_name,
    bufferSize: raw.buffer_size,
    sampleRate: raw.sample_rate,
    nativeHostActive: raw.native_host_active,
    note: raw.note,
  };
}

export async function getSelectedAsioDriver(): Promise<AsioSelectionResult | null> {
  if (!isTauriRuntime()) return null;
  try {
    const raw = await tauriInvoke<{
      driver_id: string;
      driver_name: string;
      buffer_size: number;
      sample_rate: number;
      native_host_active: boolean;
      note: string;
    } | null>('get_selected_asio_driver');
    if (!raw) return null;
    return {
      driverId: raw.driver_id,
      driverName: raw.driver_name,
      bufferSize: raw.buffer_size,
      sampleRate: raw.sample_rate,
      nativeHostActive: raw.native_host_active,
      note: raw.note,
    };
  } catch {
    return null;
  }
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

export async function exportMidiFile(
  filename: string,
  bytes: Uint8Array
): Promise<{ method: 'tauri' | 'download'; location: string }> {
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

export async function saveBackupFileWithPicker(
  suggestedName: string,
  targetPathHint: string,
  jsonText: string
): Promise<{ cancelled: boolean; location: string; method: 'tauri' | 'picker' | 'download' }> {
  const safeName = suggestedName.endsWith('.chordi-backup.json')
    ? suggestedName
    : `${suggestedName}.chordi-backup.json`;

  if (isTauriRuntime()) {
    try {
      const defaultPath = targetPathHint ? `${targetPathHint.replace(/[\\/]+$/, '')}/${safeName}` : safeName;
      const selectedPath = await tauriInvoke<string | null>('plugin:dialog|save', {
        options: {
          defaultPath,
          filters: [{ name: 'Chordi Backup', extensions: ['json'] }],
        },
      });
      if (!selectedPath) {
        return { cancelled: true, location: '', method: 'tauri' };
      }
      const bytes = Array.from(new TextEncoder().encode(jsonText));
      await tauriInvoke<string>('write_midi_file', { path: selectedPath, bytes });
      return { cancelled: false, location: selectedPath, method: 'tauri' };
    } catch {
      // Fall through to browser picker/download
    }
  }

  if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: safeName,
        types: [{ description: 'Chordi Backup (.json)', accept: { 'application/json': ['.json'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(jsonText);
      await writable.close();
      const loc = targetPathHint ? `${targetPathHint}/${handle.name}` : handle.name;
      return { cancelled: false, location: loc, method: 'picker' };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return { cancelled: true, location: '', method: 'picker' };
      }
      // Otherwise fall back to download
    }
  }

  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return {
    cancelled: false,
    location: targetPathHint ? `${targetPathHint}/${safeName}` : safeName,
    method: 'download',
  };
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
  const safeName = filename.endsWith('.chordi.json') ? filename : `${filename}.chordi.json`;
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
