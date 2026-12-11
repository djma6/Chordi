import React, { useMemo, useState } from 'react';
import { Download, Plug, RefreshCw, Sliders, Trash2, Volume2 } from 'lucide-react';
import type { InstrumentType, MidiNoteEvent, TimeSignature } from '../theory/types.ts';
import { MIDI_PPQ } from '../midi/progressionEngine.ts';
import { encodeMidiFile, inspectMidiBinary, type MicrotonalMidiMode } from '../midi/midiWriter.ts';
import { getQuarterToneMeta, normalizePitchClass12 } from '../theory/tuning.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import {
  connectMidiOutput,
  disconnectMidiOutput,
  listMidiOutputs,
  sendRawMidiBytes,
  type MidiOutputPort,
  type RuntimeEnvironment,
} from '../platform/desktopBridge.ts';

interface MidiEditorPanelProps {
  events: MidiNoteEvent[];
  bpm: number;
  timeSignature: TimeSignature;
  instrument: InstrumentType;
  runtimeEnv: RuntimeEnvironment;
  microtonalMode: MicrotonalMidiMode;
  onChangeMicrotonalMode: (mode: MicrotonalMidiMode) => void;
  onUpdateEvents: (events: MidiNoteEvent[]) => void;
  onRegenerateFromProgression: () => void;
  onExportMidi: () => Promise<void>;
}

const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

function formatMidiPitch(midi: number, centOffset: number): string {
  const oct = Math.floor(midi / 12) - 1;
  const pc = normalizePitchClass12(midi);
  const micro = Math.abs(centOffset) >= 1 ? (centOffset > 0 ? '♯½' : '♭½') : '';
  return `${NOTE_NAMES[pc]}${micro}${oct}`;
}

export const MidiEditorPanel: React.FC<MidiEditorPanelProps> = ({
  events,
  bpm,
  timeSignature,
  instrument,
  runtimeEnv,
  microtonalMode,
  onChangeMicrotonalMode,
  onUpdateEvents,
  onRegenerateFromProgression,
  onExportMidi,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(events[0]?.id ?? null);
  const [midiPorts, setMidiPorts] = useState<MidiOutputPort[]>([]);
  const [connectedPortName, setConnectedPortName] = useState<string | null>(null);
  const [portStatusMsg, setPortStatusMsg] = useState<string>('Scan to discover Windows/macOS MIDI outputs or DAW virtual ports.');

  const selectedNote = useMemo(
    () => events.find((e) => e.id === selectedId) ?? events[0] ?? null,
    [events, selectedId]
  );

  const midiBinarySummary = useMemo(() => {
    const bytes = encodeMidiFile({ events, bpm, timeSignature, microtonalMode });
    return inspectMidiBinary(bytes);
  }, [events, bpm, timeSignature, microtonalMode]);

  const { minMidi, maxMidi, totalTicks } = useMemo(() => {
    if (events.length === 0) {
      return { minMidi: 48, maxMidi: 76, totalTicks: MIDI_PPQ * 8 };
    }
    let min = 127;
    let max = 0;
    let endMax = MIDI_PPQ * 4;
    for (const e of events) {
      if (e.midi < min) min = e.midi;
      if (e.midi > max) max = e.midi;
      if (e.startTick + e.durationTick > endMax) endMax = e.startTick + e.durationTick;
    }
    return {
      minMidi: Math.max(24, min - 3),
      maxMidi: Math.min(96, max + 3),
      totalTicks: Math.max(MIDI_PPQ * 4, endMax),
    };
  }, [events]);

  const pitchRows = useMemo(() => {
    const rows: number[] = [];
    for (let m = maxMidi; m >= minMidi; m--) rows.push(m);
    return rows;
  }, [minMidi, maxMidi]);

  const handlePatchNote = (id: string, patch: Partial<MidiNoteEvent>) => {
    onUpdateEvents(
      events.map((e) => {
        if (e.id !== id) return e;
        const next = { ...e, ...patch };
        next.noteLabel = formatMidiPitch(next.midi, next.centOffset);
        return next;
      })
    );
  };

  const handleDeleteNote = (id: string) => {
    const filtered = events.filter((e) => e.id !== id);
    onUpdateEvents(filtered);
    if (selectedId === id) {
      setSelectedId(filtered[0]?.id ?? null);
    }
  };

  const handleQuantizeEighths = () => {
    const grid = MIDI_PPQ / 2;
    onUpdateEvents(
      events.map((e) => ({
        ...e,
        startTick: Math.round(e.startTick / grid) * grid,
        durationTick: Math.max(120, Math.round(e.durationTick / grid) * grid),
      }))
    );
  };

  const handleHumanizeVelocity = () => {
    onUpdateEvents(
      events.map((e, idx) => {
        const offset = ((idx * 17) % 15) - 7;
        return {
          ...e,
          velocity: Math.max(40, Math.min(127, e.velocity + offset)),
        };
      })
    );
  };

  const handleScanPorts = async () => {
    try {
      const ports = await listMidiOutputs();
      setMidiPorts(ports);
      setPortStatusMsg(
        ports.length > 0
          ? `Found ${ports.length} MIDI output port(s).`
          : 'No hardware/virtual MIDI ports detected (install loopMIDI on Windows or IAC Driver on macOS to route live to DAWs).'
      );
    } catch (err) {
      setPortStatusMsg(`MIDI scan unavailable: ${String(err)}`);
    }
  };

  const handleConnectPort = async (port: MidiOutputPort) => {
    try {
      const name = await connectMidiOutput(port);
      setConnectedPortName(name);
      setPortStatusMsg(`Connected to ${name}.`);
    } catch (err) {
      setPortStatusMsg(`Connection failed: ${String(err)}`);
    }
  };

  const handleDisconnect = async () => {
    await disconnectMidiOutput();
    setConnectedPortName(null);
    setPortStatusMsg('Disconnected MIDI output.');
  };

  const handleSendTestMidi = async () => {
    const note = selectedNote?.midi ?? 62;
    audioEngine.triggerNote(note, selectedNote?.centOffset ?? 0, instrument, 96, 0.7);
    await sendRawMidiBytes([0x90, note, 96]);
    window.setTimeout(() => {
      void sendRawMidiBytes([0x80, note, 0]);
    }, 450);
  };

  const totalBeats = Math.ceil(totalTicks / MIDI_PPQ);
  const gridWidthPx = Math.max(720, totalBeats * 68);
  const rowHeight = 20;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <section className="xl:col-span-8 liquid-glass rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Piano Roll &amp; Microtonal MIDI Editor</h2>
            <p className="text-xs text-slate-400">
              Neon Green = Standard 12-TET · Orange-Red = Microtonal Koron/Sori Pitch-Bend
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRegenerateFromProgression}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-slate-200 text-xs font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync from Progression
            </button>
            <button
              type="button"
              onClick={handleQuantizeEighths}
              className="px-2.5 py-1.5 rounded-lg bg-black/40 hover:bg-white/10 border border-white/12 text-slate-200 text-xs"
            >
              Quantize 1/8
            </button>
            <button
              type="button"
              onClick={handleHumanizeVelocity}
              className="px-2.5 py-1.5 rounded-lg bg-black/40 hover:bg-white/10 border border-white/12 text-slate-200 text-xs"
            >
              Humanize Vel
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-white/12 rounded-xl bg-black/45">
          <div className="flex" style={{ width: `${gridWidthPx + 64}px` }}>
            <div className="w-16 shrink-0 border-r border-white/10 bg-black/50">
              <div className="h-6 border-b border-white/10 text-[10px] font-mono text-slate-500 flex items-center justify-center">
                Pitch
              </div>
              {pitchRows.map((m) => {
                const pc = normalizePitchClass12(m);
                const isC = pc === 0;
                const oct = Math.floor(m / 12) - 1;
                return (
                  <div
                    key={m}
                    style={{ height: `${rowHeight}px` }}
                    className={`px-2 text-[10px] font-mono tabular-nums flex items-center justify-between border-b border-white/5 ${
                      isC ? 'text-[#22FF88] font-semibold bg-[#22FF88]/8' : 'text-slate-400'
                    }`}
                  >
                    <span>{NOTE_NAMES[pc]}{oct}</span>
                    <span className="text-slate-600">{m}</span>
                  </div>
                );
              })}
            </div>

            <div className="relative flex-1">
              <div className="h-6 border-b border-white/10 flex bg-black/50">
                {Array.from({ length: totalBeats }, (_, b) => (
                  <div
                    key={b}
                    style={{ width: `${gridWidthPx / totalBeats}px` }}
                    className="border-r border-white/8 text-[10px] font-mono tabular-nums text-slate-400 px-1.5 flex items-center"
                  >
                    Beat {b + 1}
                  </div>
                ))}
              </div>

              <div className="relative" style={{ height: `${pitchRows.length * rowHeight}px` }}>
                {pitchRows.map((m, rIdx) => {
                  const isBlack = [1, 3, 6, 8, 10].includes(normalizePitchClass12(m));
                  return (
                    <div
                      key={m}
                      style={{ top: `${rIdx * rowHeight}px`, height: `${rowHeight}px` }}
                      className={`absolute inset-x-0 border-b border-white/5 ${
                        isBlack ? 'bg-black/50' : 'bg-white/[0.02]'
                      }`}
                    />
                  );
                })}

                {Array.from({ length: totalBeats }, (_, b) => (
                  <div
                    key={b}
                    style={{ left: `${(b / totalBeats) * 100}%` }}
                    className={`absolute inset-y-0 border-l ${
                      b % 4 === 0 ? 'border-white/18' : 'border-white/6'
                    }`}
                  />
                ))}

                {events.map((ev) => {
                  const rowIdx = maxMidi - ev.midi;
                  if (rowIdx < 0 || rowIdx >= pitchRows.length) return null;
                  const leftPct = (ev.startTick / totalTicks) * 100;
                  const widthPct = Math.max(0.8, (ev.durationTick / totalTicks) * 100);
                  const isSelected = selectedNote?.id === ev.id;
                  const isMicro = Math.abs(ev.centOffset) >= 1;

                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(ev.id);
                        audioEngine.triggerNote(ev.midi, ev.centOffset, instrument, ev.velocity, 0.7);
                      }}
                      style={{
                        top: `${rowIdx * rowHeight + 2}px`,
                        height: `${rowHeight - 4}px`,
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                      }}
                      className={`absolute rounded px-1 text-[10px] font-mono text-left truncate transition-transform ${
                        isSelected ? 'ring-2 ring-white z-20' : 'z-10'
                      } ${
                        isMicro
                          ? 'bg-gradient-to-b from-[#FF7A45] to-[#FF4A0A] text-white font-semibold shadow-[0_0_12px_rgba(255,90,31,0.45)]'
                          : 'bg-gradient-to-b from-[#66FFAE] to-[#22FF88] text-[#050608] font-semibold shadow-[0_0_12px_rgba(34,255,136,0.4)]'
                      }`}
                      title={`${ev.noteLabel} · Vel ${ev.velocity} · ${ev.centOffset}¢`}
                    >
                      {formatMidiPitch(ev.midi, ev.centOffset)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {selectedNote && (
          <div className="p-3.5 rounded-xl liquid-glass-subtle flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Sliders className="w-4 h-4 text-[#22FF88]" />
              <div className="text-xs">
                <span className="text-slate-400">Selected Note: </span>
                <strong className="text-slate-100 font-mono">
                  {formatMidiPitch(selectedNote.midi, selectedNote.centOffset)} (MIDI {selectedNote.midi})
                </strong>
                <span className="text-slate-400 ml-2 font-mono">
                  {getQuarterToneMeta(normalizePitchClass12(selectedNote.midi) * 2).persianName}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1">
                <span className="text-slate-400">Pitch:</span>
                <button
                  type="button"
                  onClick={() => handlePatchNote(selectedNote.id, { midi: Math.max(24, selectedNote.midi - 1) })}
                  className="px-2 py-1 bg-white/8 hover:bg-white/15 rounded font-mono"
                >
                  −1
                </button>
                <button
                  type="button"
                  onClick={() => handlePatchNote(selectedNote.id, { midi: Math.min(96, selectedNote.midi + 1) })}
                  className="px-2 py-1 bg-white/8 hover:bg-white/15 rounded font-mono"
                >
                  +1
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-slate-400">Microtone:</span>
                {[-50, 0, 50].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handlePatchNote(selectedNote.id, { centOffset: c })}
                    className={`px-2 py-1 rounded font-mono ${
                      Math.round(selectedNote.centOffset) === c
                        ? 'bg-[#22FF88] text-[#050608] font-semibold neon-glow-subtle'
                        : 'bg-white/8 text-slate-300'
                    }`}
                  >
                    {c > 0 ? `+${c}¢` : `${c}¢`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Vel:</span>
                <input
                  type="number"
                  min={1}
                  max={127}
                  value={selectedNote.velocity}
                  onChange={(e) =>
                    handlePatchNote(selectedNote.id, {
                      velocity: Math.max(1, Math.min(127, Number(e.target.value) || 80)),
                    })
                  }
                  className="w-14 bg-black/45 border border-white/15 rounded px-2 py-1 font-mono tabular-nums"
                />
              </div>

              <button
                type="button"
                onClick={() => handleDeleteNote(selectedNote.id)}
                className="p-1.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-300"
                aria-label="Delete selected note"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="xl:col-span-4 flex flex-col gap-5">
        <section className="liquid-glass rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-100 pb-3 border-b border-white/10">
            Standard MIDI File (SMF) DAW Export
          </h3>

          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Microtonal Pitch-Bend Encoding</label>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeMicrotonalMode('mpe-channels')}
                  className={`text-left p-2.5 rounded-xl border text-xs transition-all ${
                    microtonalMode === 'mpe-channels'
                      ? 'bg-[#22FF88]/12 border-[#22FF88]/65 text-slate-100 shadow-[0_0_12px_rgba(34,255,136,0.16)]'
                      : 'bg-black/35 border-white/10 text-slate-400'
                  }`}
                >
                  <div className="font-semibold">MPE Multi-Channel Pitch-Bend (±200¢)</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Isolates microtonal notes across channels 1–15 for Ableton, Logic, Cubase &amp; Reaper.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMicrotonalMode('single-channel')}
                  className={`text-left p-2.5 rounded-xl border text-xs transition-all ${
                    microtonalMode === 'single-channel'
                      ? 'bg-[#22FF88]/12 border-[#22FF88]/65 text-slate-100 shadow-[0_0_12px_rgba(34,255,136,0.16)]'
                      : 'bg-black/35 border-white/10 text-slate-400'
                  }`}
                >
                  <div className="font-semibold">Single Channel 12-TET</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Standard channel 1 output for 12-TET pianos &amp; hardware synths.
                  </div>
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl liquid-glass-subtle text-xs font-mono tabular-nums space-y-1 text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-500">SMF Header</span>
                <span>{midiBinarySummary.validHeader ? `Format ${midiBinarySummary.format} · ${midiBinarySummary.ppq} PPQ` : 'Invalid'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tracks / Notes</span>
                <span>{midiBinarySummary.trackCount} tracks · {midiBinarySummary.noteOnCount} notes</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pitch-Bend Events</span>
                <span className="text-[#22FF88]">{midiBinarySummary.pitchBendCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Binary Size</span>
                <span>{midiBinarySummary.byteLength} bytes</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void onExportMidi()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] text-xs font-semibold transition-all neon-glow-subtle"
            >
              <Download className="w-4 h-4" />
              {runtimeEnv.isTauri ? 'Save .MID via Native Desktop Dialog' : 'Download .MID File for DAW'}
            </button>
          </div>
        </section>

        <section className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                <Plug className="w-4 h-4 text-[#22FF88]" />
                Live Hardware / DAW MIDI Out
              </h3>
              <p className="text-xs text-slate-400">
                {runtimeEnv.isTauri
                  ? `Native Rust midir (${runtimeEnv.os})`
                  : 'Web MIDI API (Desktop Tauri uses native midir)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleScanPorts()}
              className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-slate-200 text-xs font-medium"
            >
              Scan Ports
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-400 leading-relaxed">{portStatusMsg}</p>

          {midiPorts.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {midiPorts.map((p) => {
                const isConnected = connectedPortName === p.name;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg liquid-glass-subtle text-xs"
                  >
                    <span className="truncate text-slate-200">{p.name}</span>
                    {isConnected ? (
                      <button
                        type="button"
                        onClick={() => void handleDisconnect()}
                        className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 shrink-0"
                      >
                        Disconnect
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleConnectPort(p)}
                        className="px-2 py-1 rounded bg-[#22FF88]/15 text-[#22FF88] hover:bg-[#22FF88]/25 shrink-0"
                      >
                        Connect
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleSendTestMidi()}
            className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-slate-200 text-xs font-medium"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Trigger Test Note
          </button>
        </section>
      </div>
    </div>
  );
};
