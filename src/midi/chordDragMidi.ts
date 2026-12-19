import { encodeMidiFile } from './midiWriter.ts';
import { getDefaultBeatsForTimeSig, MIDI_PPQ } from './progressionEngine.ts';
import type { MidiNoteEvent, TimeSignature, VoicedNote } from '../theory/types.ts';

function sanitizeMidiFileName(label: string): string {
  const cleaned = label
    .replace(/[#♯]/g, 'sharp')
    .replace(/[♭]/g, 'b')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'chord';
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
 * Attaches a 1-bar MIDI file payload to a native HTML5 DragEvent so desktop users
 * can drag any displayed chord straight into FL Studio, Ableton Live, Logic, or Cubase.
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
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'audio/midi' });
  const blobUrl = URL.createObjectURL(blob);
  const safeName = `${sanitizeMidiFileName(chordLabel)}_${Math.round(bpm)}bpm_1bar.mid`;

  // Chromium / Electron / Desktop Drag-out to external DAWs
  e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setData('DownloadURL', `audio/midi:${safeName}:${blobUrl}`);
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

  // Clean up object URL after drag completes
  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 15_000);
}
