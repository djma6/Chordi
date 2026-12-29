import { encodeMidiFile } from './midiWriter.ts';
import { getDefaultBeatsForTimeSig, MIDI_PPQ } from './progressionEngine.ts';
import type { MidiNoteEvent, TimeSignature, VoicedNote } from '../theory/types.ts';

function sanitizeMidiFileName(label: string): string {
  const cleaned = label
    .replace(/[#♯]/g, 'sharp')
    .replace(/[♭]/g, 'b')
    .replace(/[½]/g, 'half')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'chord';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Generates a valid 1-bar Standard MIDI File (.mid) for a chord at the given BPM and time signature.
 */
export function buildOneBarChordMidiBytes(
  notes: Array<Pick<VoicedNote, 'midi' | 'centOffset' | 'shortName'>>,
  bpm: number,
  timeSignature: TimeSignature = '4/4',
  chordLabel = 'Chord'
): Uint8Array {
  const beats = getDefaultBeatsForTimeSig(timeSignature);
  const durationTick = Math.max(MIDI_PPQ, Math.round(beats * MIDI_PPQ));

  const events: MidiNoteEvent[] = notes.map((n, idx) => ({
    id: `drag-${idx}-${n.midi}`,
    barId: 'drag',
    midi: Math.max(21, Math.min(108, Math.round(n.midi))),
    centOffset: n.centOffset ?? 0,
    startTick: 0,
    durationTick,
    velocity: idx === 0 ? 96 : 88,
    channel: 0,
    noteLabel: n.shortName ?? String(n.midi),
  }));

  return encodeMidiFile({
    events,
    bpm: Math.max(40, Math.min(240, bpm)),
    timeSignature,
    trackName: `${chordLabel} - Chordi`,
    microtonalMode: notes.some((n) => Math.abs(n.centOffset ?? 0) >= 1)
      ? 'mpe-channels'
      : 'single-channel',
  });
}

/**
 * Triggers a direct 1-bar .mid download for any chord (reliable fallback for Ableton Live / any DAW).
 */
export function downloadOneBarChordMidi(
  notes: Array<Pick<VoicedNote, 'midi' | 'centOffset' | 'shortName'>>,
  bpm: number,
  timeSignature: TimeSignature = '4/4',
  chordLabel = 'Chord'
): string | null {
  if (!notes.length || typeof document === 'undefined') return null;
  const bytes = buildOneBarChordMidiBytes(notes, bpm, timeSignature, chordLabel);
  const safeName = `${sanitizeMidiFileName(chordLabel)}_${Math.round(bpm)}bpm_1bar.mid`;
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return safeName;
}

/**
 * Attaches a 1-bar MIDI file payload using a base64 data URI inside DownloadURL
 * (vastly more reliable than blob: URLs when dragging from Chromium/Edge into Ableton Live, FL Studio, Logic, or Cubase).
 */
export function attachChordMidiDragData(
  e: React.DragEvent,
  notes: Array<Pick<VoicedNote, 'midi' | 'centOffset' | 'shortName'>>,
  bpm: number,
  timeSignature: TimeSignature = '4/4',
  chordLabel = 'Chord'
): void {
  if (!notes.length) return;
  const bytes = buildOneBarChordMidiBytes(notes, bpm, timeSignature, chordLabel);
  const safeName = `${sanitizeMidiFileName(chordLabel)}_${Math.round(bpm)}bpm_1bar.mid`;
  const dataUrl = `data:audio/midi;base64,${bytesToBase64(bytes)}`;

  try {
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('DownloadURL', `audio/midi:${safeName}:${dataUrl}`);
    e.dataTransfer.setData('text/uri-list', dataUrl);
    e.dataTransfer.setData('text/plain', `${chordLabel} (${Math.round(bpm)} BPM, 1 bar)`);
    e.dataTransfer.setData(
      'application/x-chordi-chord',
      JSON.stringify({
        label: chordLabel,
        bpm,
        timeSignature,
        midis: notes.map((n) => n.midi),
      })
    );
  } catch {
    // Some restricted browsers/sandboxes limit custom MIME types
  }
}
