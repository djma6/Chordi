import type { AccidentalKind, TuningSystem } from './types.ts';

export interface QuarterTonePitchMeta {
  quarterStep24: number;
  pitchClass12: number;
  centOffsetFrom12Tet: number;
  shortName: string;
  enharmonicName: string;
  fullName: string;
  persianName: string;
  accidental: AccidentalKind;
  isQuarterTone: boolean;
}

/**
 * Complete 24-TET chromatic-microtonal spelling table (C = 0 .. B sori = 23)
 * with full 12-TET enharmonic equivalents (C♯ / D♭, D♯ / E♭, F♯ / G♭, G♯ / A♭, A♯ / B♭).
 */
export const QUARTER_TONE_TABLE: QuarterTonePitchMeta[] = [
  { quarterStep24: 0, pitchClass12: 0, centOffsetFrom12Tet: 0, shortName: 'C', enharmonicName: 'C (B♯)', fullName: 'C', persianName: 'دو', accidental: 'natural', isQuarterTone: false },
  { quarterStep24: 1, pitchClass12: 0, centOffsetFrom12Tet: 50, shortName: 'C♯½', enharmonicName: 'C Sori', fullName: 'C Sori', persianName: 'دو سری', accidental: 'sori', isQuarterTone: true },
  { quarterStep24: 2, pitchClass12: 1, centOffsetFrom12Tet: 0, shortName: 'C♯/D♭', enharmonicName: 'C♯ / D♭', fullName: 'C♯ / D♭', persianName: 'دو دیز / ر بمل', accidental: 'sharp', isQuarterTone: false },
  { quarterStep24: 3, pitchClass12: 2, centOffsetFrom12Tet: -50, shortName: 'D♭½', enharmonicName: 'D Koron', fullName: 'D Koron', persianName: 'ر کرن', accidental: 'koron', isQuarterTone: true },
  { quarterStep24: 4, pitchClass12: 2, centOffsetFrom12Tet: 0, shortName: 'D', enharmonicName: 'D', fullName: 'D', persianName: 'ر', accidental: 'natural', isQuarterTone: false },
  { quarterStep24: 5, pitchClass12: 2, centOffsetFrom12Tet: 50, shortName: 'D♯½', enharmonicName: 'D Sori', fullName: 'D Sori', persianName: 'ر سری', accidental: 'sori', isQuarterTone: true },
  { quarterStep24: 6, pitchClass12: 3, centOffsetFrom12Tet: 0, shortName: 'D♯/E♭', enharmonicName: 'D♯ / E♭', fullName: 'D♯ / E♭', persianName: 'ر دیز / می بمل', accidental: 'flat', isQuarterTone: false },
  { quarterStep24: 7, pitchClass12: 4, centOffsetFrom12Tet: -50, shortName: 'E♭½', enharmonicName: 'E Koron', fullName: 'E Koron', persianName: 'می کرن', accidental: 'koron', isQuarterTone: true },
  { quarterStep24: 8, pitchClass12: 4, centOffsetFrom12Tet: 0, shortName: 'E', enharmonicName: 'E (F♭)', fullName: 'E', persianName: 'می', accidental: 'natural', isQuarterTone: false },
  { quarterStep24: 9, pitchClass12: 5, centOffsetFrom12Tet: -50, shortName: 'F♭½', enharmonicName: 'F Koron', fullName: 'F Koron', persianName: 'فا کرن', accidental: 'koron', isQuarterTone: true },
  { quarterStep24: 10, pitchClass12: 5, centOffsetFrom12Tet: 0, shortName: 'F', enharmonicName: 'F (E♯)', fullName: 'F', persianName: 'فا', accidental: 'natural', isQuarterTone: false },
  { quarterStep24: 11, pitchClass12: 5, centOffsetFrom12Tet: 50, shortName: 'F♯½', enharmonicName: 'F Sori', fullName: 'F Sori', persianName: 'فا سری', accidental: 'sori', isQuarterTone: true },
  { quarterStep24: 12, pitchClass12: 6, centOffsetFrom12Tet: 0, shortName: 'F♯/G♭', enharmonicName: 'F♯ / G♭', fullName: 'F♯ / G♭', persianName: 'فا دیز / سل بمل', accidental: 'sharp', isQuarterTone: false },
  { quarterStep24: 13, pitchClass12: 7, centOffsetFrom12Tet: -50, shortName: 'G♭½', enharmonicName: 'G Koron', fullName: 'G Koron', persianName: 'سل کرن', accidental: 'koron', isQuarterTone: true },
  { quarterStep24: 14, pitchClass12: 7, centOffsetFrom12Tet: 0, shortName: 'G', enharmonicName: 'G', fullName: 'G', persianName: 'سل', accidental: 'natural', isQuarterTone: false },
  { quarterStep24: 15, pitchClass12: 7, centOffsetFrom12Tet: 50, shortName: 'G♯½', enharmonicName: 'G Sori', fullName: 'G Sori', persianName: 'سل سری', accidental: 'sori', isQuarterTone: true },
  { quarterStep24: 16, pitchClass12: 8, centOffsetFrom12Tet: 0, shortName: 'G♯/A♭', enharmonicName: 'G♯ / A♭', fullName: 'G♯ / A♭', persianName: 'سل دیز / لا بمل', accidental: 'flat', isQuarterTone: false },
  { quarterStep24: 17, pitchClass12: 9, centOffsetFrom12Tet: -50, shortName: 'A♭½', enharmonicName: 'A Koron', fullName: 'A Koron', persianName: 'لا کرن', accidental: 'koron', isQuarterTone: true },
  { quarterStep24: 18, pitchClass12: 9, centOffsetFrom12Tet: 0, shortName: 'A', enharmonicName: 'A', fullName: 'A', persianName: 'لا', accidental: 'natural', isQuarterTone: false },
  { quarterStep24: 19, pitchClass12: 9, centOffsetFrom12Tet: 50, shortName: 'A♯½', enharmonicName: 'A Sori', fullName: 'A Sori', persianName: 'لا سری', accidental: 'sori', isQuarterTone: true },
  { quarterStep24: 20, pitchClass12: 10, centOffsetFrom12Tet: 0, shortName: 'A♯/B♭', enharmonicName: 'A♯ / B♭', fullName: 'A♯ / B♭', persianName: 'لا دیز / سی بمل', accidental: 'flat', isQuarterTone: false },
  { quarterStep24: 21, pitchClass12: 11, centOffsetFrom12Tet: -50, shortName: 'B♭½', enharmonicName: 'B Koron', fullName: 'B Koron', persianName: 'سی کرن', accidental: 'koron', isQuarterTone: true },
  { quarterStep24: 22, pitchClass12: 11, centOffsetFrom12Tet: 0, shortName: 'B', enharmonicName: 'B (C♭)', fullName: 'B', persianName: 'سی', accidental: 'natural', isQuarterTone: false },
  { quarterStep24: 23, pitchClass12: 11, centOffsetFrom12Tet: 50, shortName: 'B♯½', enharmonicName: 'B Sori', fullName: 'B Sori', persianName: 'سی سری', accidental: 'sori', isQuarterTone: true },
];

export const COMPACT_NOTE_12: Record<number, string> = {
  0: 'C',
  1: 'C♯',
  2: 'D',
  3: 'E♭',
  4: 'E',
  5: 'F',
  6: 'F♯',
  7: 'G',
  8: 'A♭',
  9: 'A',
  10: 'B♭',
  11: 'B',
};

export function normalizeQuarterStep(step: number): number {
  return ((step % 24) + 24) % 24;
}

export function normalizePitchClass12(pc: number): number {
  return ((pc % 12) + 12) % 12;
}

export function getQuarterToneMeta(quarterStep: number): QuarterTonePitchMeta {
  return QUARTER_TONE_TABLE[normalizeQuarterStep(quarterStep)];
}

/**
 * Compact display symbol for chord names (e.g. "C♯" or "E♭", "E♭½" for Koron).
 * When showEnharmonic is true, returns "C♯/D♭" etc.
 */
export function getCompactNoteLabel(quarterStep: number, showEnharmonic = false): string {
  const meta = getQuarterToneMeta(quarterStep);
  if (meta.isQuarterTone) return meta.shortName;
  return showEnharmonic ? meta.shortName : COMPACT_NOTE_12[meta.pitchClass12];
}

/**
 * Compute exact frequency in Hz from a 12-TET MIDI note number + microtonal cent offset.
 */
export function midiAndCentsToHz(midi: number, centOffset = 0, a4Hz = 440): number {
  const semitoneOffset = midi - 69 + centOffset / 100;
  return a4Hz * Math.pow(2, semitoneOffset / 12);
}

/**
 * Convert a quarter-step (0..23) + octave (default 4 = C4/MIDI 60) into nearest 12-TET MIDI + cent offset.
 */
export function quarterStepToMidiAndCents(
  quarterStepFromC: number,
  octave = 4,
  tuning: TuningSystem = '24tet-vaziri',
  customCentsFromRoot?: number,
  rootQuarterStep = 0
): { midi: number; centOffset: number } {
  const normalized = normalizeQuarterStep(quarterStepFromC);
  const meta = QUARTER_TONE_TABLE[normalized];
  const baseMidi = (octave + 1) * 12 + meta.pitchClass12;

  if (tuning === '12tet-approx') {
    return { midi: baseMidi, centOffset: 0 };
  }

  if (tuning === 'traditional-farhat' && customCentsFromRoot !== undefined) {
    const rootCentsFromC = QUARTER_TONE_TABLE[normalizeQuarterStep(rootQuarterStep)].quarterStep24 * 50;
    const targetAbsoluteCents = rootCentsFromC + customCentsFromRoot;
    const nearest12TetSemi = Math.round(targetAbsoluteCents / 100);
    const centOffset = Math.round((targetAbsoluteCents - nearest12TetSemi * 100) * 10) / 10;
    const midi = (octave + 1) * 12 + nearest12TetSemi;
    return { midi, centOffset };
  }

  return {
    midi: baseMidi,
    centOffset: meta.centOffsetFrom12Tet,
  };
}

/**
 * Convert cent offset (-200..+200) to 14-bit MIDI Pitch Bend value (0..16383, center 8192).
 */
export function centsToMidiPitchBend(centOffset: number, bendRangeCents = 200): number {
  const clamped = Math.max(-bendRangeCents, Math.min(bendRangeCents, centOffset));
  const normalized = clamped / bendRangeCents;
  const value = Math.round(8192 + normalized * 8191);
  return Math.max(0, Math.min(16383, value));
}

export function formatCentsDeviation(cents: number): string {
  if (Math.abs(cents) < 0.5) return '0¢';
  return `${cents > 0 ? '+' : ''}${Math.round(cents)}¢`;
}

/** All 12 chromatic roots with enharmonic equivalents + Persian microtonal tonics */
export const SELECTABLE_ROOTS: Array<{
  quarterStep: number;
  label: string;
  compactLabel: string;
  persianLabel: string;
  isMicrotonal: boolean;
}> = [
  { quarterStep: 0, label: 'C (B♯)', compactLabel: 'C', persianLabel: 'دو', isMicrotonal: false },
  { quarterStep: 2, label: 'C♯ / D♭', compactLabel: 'C♯ / D♭', persianLabel: 'دو دیز / ر بمل', isMicrotonal: false },
  { quarterStep: 3, label: 'D Koron (D♭½)', compactLabel: 'D♭½', persianLabel: 'ر کرن', isMicrotonal: true },
  { quarterStep: 4, label: 'D', compactLabel: 'D', persianLabel: 'ر', isMicrotonal: false },
  { quarterStep: 6, label: 'D♯ / E♭', compactLabel: 'D♯ / E♭', persianLabel: 'ر دیز / می بمل', isMicrotonal: false },
  { quarterStep: 7, label: 'E Koron (E♭½)', compactLabel: 'E♭½', persianLabel: 'می کرن', isMicrotonal: true },
  { quarterStep: 8, label: 'E (F♭)', compactLabel: 'E', persianLabel: 'می', isMicrotonal: false },
  { quarterStep: 10, label: 'F (E♯)', compactLabel: 'F', persianLabel: 'فا', isMicrotonal: false },
  { quarterStep: 12, label: 'F♯ / G♭', compactLabel: 'F♯ / G♭', persianLabel: 'فا دیز / سل بمل', isMicrotonal: false },
  { quarterStep: 13, label: 'G Koron (G♭½)', compactLabel: 'G♭½', persianLabel: 'سل کرن', isMicrotonal: true },
  { quarterStep: 14, label: 'G', compactLabel: 'G', persianLabel: 'سل', isMicrotonal: false },
  { quarterStep: 16, label: 'G♯ / A♭', compactLabel: 'G♯ / A♭', persianLabel: 'سل دیز / لا بمل', isMicrotonal: false },
  { quarterStep: 17, label: 'A Koron (A♭½)', compactLabel: 'A♭½', persianLabel: 'لا کرن', isMicrotonal: true },
  { quarterStep: 18, label: 'A', compactLabel: 'A', persianLabel: 'لا', isMicrotonal: false },
  { quarterStep: 20, label: 'A♯ / B♭', compactLabel: 'A♯ / B♭', persianLabel: 'لا دیز / سی بمل', isMicrotonal: false },
  { quarterStep: 21, label: 'B Koron (B♭½)', compactLabel: 'B♭½', persianLabel: 'سی کرن', isMicrotonal: true },
  { quarterStep: 22, label: 'B (C♭)', compactLabel: 'B', persianLabel: 'سی', isMicrotonal: false },
];
