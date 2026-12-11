import { centsToMidiPitchBend } from '../theory/tuning.ts';
import type { MidiNoteEvent, TimeSignature } from '../theory/types.ts';
import { MIDI_PPQ } from './progressionEngine.ts';

export type MicrotonalMidiMode = 'mpe-channels' | 'single-channel';

interface RawMidiEvent {
  tick: number;
  priority: number; // lower emits first at identical tick (e.g. pitch-bend before note-on)
  bytes: number[];
}

function encodeVarLen(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function uint32BE(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function uint16BE(n: number): number[] {
  return [(n >>> 8) & 0xff, n & 0xff];
}

function asciiBytes(text: string): number[] {
  return Array.from(text).map((c) => c.charCodeAt(0) & 0x7f);
}

function parseTimeSignature(sig: TimeSignature): { num: number; denomPow: number } {
  switch (sig) {
    case '3/4':
      return { num: 3, denomPow: 2 };
    case '6/8':
      return { num: 6, denomPow: 3 };
    case '2/4':
      return { num: 2, denomPow: 2 };
    case '7/8':
      return { num: 7, denomPow: 3 };
    case '4/4':
    default:
      return { num: 4, denomPow: 2 };
  }
}

function buildTrackChunk(events: RawMidiEvent[]): number[] {
  const sorted = [...events].sort((a, b) => a.tick - b.tick || a.priority - b.priority);
  const data: number[] = [];
  let prevTick = 0;

  for (const ev of sorted) {
    const delta = Math.max(0, ev.tick - prevTick);
    prevTick = ev.tick;
    data.push(...encodeVarLen(delta), ...ev.bytes);
  }

  // End of track meta event
  data.push(0x00, 0xff, 0x2f, 0x00);

  return [...asciiBytes('MTrk'), ...uint32BE(data.length), ...data];
}

/**
 * Encode a complete IEEE Standard MIDI File (SMF Format 1) with:
 * - Track 0: Tempo, Time Signature, Track Name
 * - Track 1: Note On/Off + Microtonal 14-bit Pitch-Bend messages (for Persian Koron/Sori accuracy)
 */
export function encodeMidiFile(options: {
  events: MidiNoteEvent[];
  bpm: number;
  timeSignature: TimeSignature;
  trackName?: string;
  microtonalMode?: MicrotonalMidiMode;
}): Uint8Array {
  const {
    events,
    bpm,
    timeSignature,
    trackName = 'Nava Studio Persian Harmony',
    microtonalMode = 'mpe-channels',
  } = options;

  const ppq = MIDI_PPQ;
  const clampedBpm = Math.max(30, Math.min(260, bpm));
  const usPerQuarter = Math.round(60_000_000 / clampedBpm);
  const { num, denomPow } = parseTimeSignature(timeSignature);

  // Track 0: Tempo & Meter Meta Track
  const metaEvents: RawMidiEvent[] = [
    {
      tick: 0,
      priority: 0,
      bytes: [0xff, 0x03, Math.min(64, trackName.length), ...asciiBytes(trackName.slice(0, 64))],
    },
    {
      tick: 0,
      priority: 1,
      bytes: [
        0xff,
        0x51,
        0x03,
        (usPerQuarter >> 16) & 0xff,
        (usPerQuarter >> 8) & 0xff,
        usPerQuarter & 0xff,
      ],
    },
    {
      tick: 0,
      priority: 2,
      bytes: [0xff, 0x58, 0x04, num, denomPow, 24, 8],
    },
  ];

  // Track 1: Musical Note & Microtonal Pitch-Bend Events
  const noteEvents: RawMidiEvent[] = [
    {
      tick: 0,
      priority: 0,
      bytes: [0xff, 0x03, 12, ...asciiBytes('PersianNotes')],
    },
  ];

  // Track channel-busy state for polyphonic MPE-style microtonal pitch-bend isolation (channels 1..15)
  const channelBusyUntil = new Array<number>(16).fill(0);

  const orderedNotes = [...events].sort((a, b) => a.startTick - b.startTick || a.midi - b.midi);

  for (const ev of orderedNotes) {
    const start = Math.max(0, Math.round(ev.startTick));
    const end = Math.max(start + 30, start + Math.round(ev.durationTick));
    const noteNum = Math.max(0, Math.min(127, Math.round(ev.midi)));
    const vel = Math.max(1, Math.min(127, Math.round(ev.velocity)));

    let channel = 0;
    if (microtonalMode === 'mpe-channels') {
      if (Math.abs(ev.centOffset) < 1) {
        // Non-microtonal notes safely share channel 0 (0-bend)
        channel = 0;
      } else {
        // Allocate free microtonal channel 1..15 so Koron/Sori bend doesn't affect neutral 12-TET notes
        let chosen = 1;
        let earliestFree = Infinity;
        for (let ch = 1; ch <= 15; ch++) {
          if (channelBusyUntil[ch] <= start) {
            chosen = ch;
            break;
          }
          if (channelBusyUntil[ch] < earliestFree) {
            earliestFree = channelBusyUntil[ch];
            chosen = ch;
          }
        }
        channel = chosen;
        channelBusyUntil[channel] = end;

        const bend14 = centsToMidiPitchBend(ev.centOffset, 200);
        const lsb = bend14 & 0x7f;
        const msb = (bend14 >> 7) & 0x7f;
        noteEvents.push({
          tick: start,
          priority: 1,
          bytes: [0xe0 | channel, lsb, msb],
        });
      }
    }

    noteEvents.push({
      tick: start,
      priority: 2,
      bytes: [0x90 | channel, noteNum, vel],
    });
    noteEvents.push({
      tick: end,
      priority: 3,
      bytes: [0x80 | channel, noteNum, 0x00],
    });
  }

  const header = [
    ...asciiBytes('MThd'),
    ...uint32BE(6),
    ...uint16BE(1), // SMF Format 1
    ...uint16BE(2), // 2 Tracks
    ...uint16BE(ppq),
  ];

  const track0 = buildTrackChunk(metaEvents);
  const track1 = buildTrackChunk(noteEvents);

  return new Uint8Array([...header, ...track0, ...track1]);
}

export interface ParsedMidiSummary {
  validHeader: boolean;
  format: number;
  trackCount: number;
  ppq: number;
  noteOnCount: number;
  pitchBendCount: number;
  byteLength: number;
}

/**
 * Lightweight binary SMF verifier used by tests and DAW export inspector.
 */
export function inspectMidiBinary(bytes: Uint8Array): ParsedMidiSummary {
  if (bytes.length < 14) {
    return {
      validHeader: false,
      format: 0,
      trackCount: 0,
      ppq: 0,
      noteOnCount: 0,
      pitchBendCount: 0,
      byteLength: bytes.length,
    };
  }
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const format = (bytes[8] << 8) | bytes[9];
  const trackCount = (bytes[10] << 8) | bytes[11];
  const ppq = (bytes[12] << 8) | bytes[13];

  let noteOnCount = 0;
  let pitchBendCount = 0;
  for (let i = 14; i < bytes.length - 2; i++) {
    const status = bytes[i];
    if ((status & 0xf0) === 0x90 && bytes[i + 2] > 0) {
      noteOnCount++;
    } else if ((status & 0xf0) === 0xe0) {
      pitchBendCount++;
    }
  }

  return {
    validHeader: magic === 'MThd',
    format,
    trackCount,
    ppq,
    noteOnCount,
    pitchBendCount,
    byteLength: bytes.length,
  };
}
