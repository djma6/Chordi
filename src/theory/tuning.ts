import type { AccidentalKind, TuningGroup, TuningSystem } from './types.ts';

export interface TuningSystemSpec {
  id: TuningSystem;
  group: TuningGroup;
  /** Relative cent offsets from active root for each semitone interval 0..11 */
  relativeOffsets?: readonly number[];
  /** Optional global pitch shift in cents (e.g. Verdi A=432Hz = -31.8¢) */
  globalShiftCents?: number;
}

export const CUSTOM_TUNING_STORAGE_KEY = 'chordi_custom_koron_offsets_v1';

/** Maps pitchClass12 (0=C .. 11=B) to cent offset (typically -50 for Koron, -35 half-koron, +50 Sori, 0 natural). */
let customPitchClassOffsets: Record<number, number> = (() => {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(CUSTOM_TUNING_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const clean: Record<number, number> = {};
          for (const [k, v] of Object.entries(parsed)) {
            const pc = Number(k);
            const c = Number(v);
            if (Number.isInteger(pc) && pc >= 0 && pc <= 11 && Number.isFinite(c) && Math.abs(c) <= 100) {
              if (Math.abs(c) >= 1) clean[pc] = Math.round(c);
            }
          }
          return clean;
        }
      }
    } catch {
      // Ignore storage failures
    }
  }
  // Friendly starter default: E Koron (-50¢) & B Koron (-50¢) so switching to Custom sounds unmistakably microtonal right away
  return { 4: -50, 11: -50 };
})();

export function getCustomTuningOffsets(): Record<number, number> {
  return { ...customPitchClassOffsets };
}

export function setCustomTuningOffsets(offsets: Record<number, number>): void {
  const clean: Record<number, number> = {};
  for (const [k, v] of Object.entries(offsets)) {
    const pc = Number(k);
    const c = Number(v);
    if (Number.isInteger(pc) && pc >= 0 && pc <= 11 && Number.isFinite(c) && Math.abs(c) >= 1) {
      clean[pc] = Math.max(-100, Math.min(100, Math.round(c)));
    }
  }
  customPitchClassOffsets = clean;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CUSTOM_TUNING_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage failures
    }
  }
}

export function getCustomKoronCount(offsets: Record<number, number> = customPitchClassOffsets): number {
  return Object.values(offsets).filter((v) => Math.abs(v) >= 1).length;
}

/**
 * Single source of truth for all 33 supported tuning systems.
 * Relative arrays give cent deviation from 12-TET for intervals [0,1,2,3,4,5,6,7,8,9,10,11] from the active root.
 */
export const TUNING_SYSTEM_CATALOG: readonly TuningSystemSpec[] = [
  // ── Standard & Historical European ──
  { id: '12tet-approx', group: 'standard' },
  { id: '24tet-vaziri', group: 'standard', relativeOffsets: [0, 50, 0, 0, -50, 0, 0, 0, 0, 0, 0, -50] },
  { id: 'just-intonation', group: 'standard', relativeOffsets: [0, 12, 4, 16, -14, -2, -10, 2, 14, -16, 18, -12] },
  { id: 'pythagorean', group: 'standard', relativeOffsets: [0, 14, 4, -6, 8, -2, 12, 2, -8, 6, -4, 10] },
  { id: 'meantone', group: 'standard', relativeOffsets: [0, -24, -7, 10, -14, 3, -21, -3, -27, -10, 7, -17] },
  { id: 'werckmeister-iii', group: 'standard', relativeOffsets: [0, -10, -8, -6, -10, -2, -12, -4, -8, -12, -4, -8] },
  { id: 'kirnberger-iii', group: 'standard', relativeOffsets: [0, -10, -7, -6, -14, -2, -10, -3, -8, -10, -4, -12] },
  { id: 'vallotti', group: 'standard', relativeOffsets: [0, -6, -4, -2, -8, 2, -8, -2, -4, -6, 0, -6] },
  { id: 'verdi-432', group: 'standard', globalShiftCents: -31.8 },

  // ── Iranian Radif & Regional ──
  { id: 'traditional-farhat', group: 'iranian', relativeOffsets: [0, 50, 0, 0, -35, 0, 0, 0, 0, 0, 0, -35] },
  { id: 'bandari', group: 'iranian', relativeOffsets: [0, -50, -50, -40, -50, -2, 0, 2, -50, -45, -15, -45] },
  { id: 'shur', group: 'iranian', relativeOffsets: [0, -60, -60, -12, -50, -2, 0, 2, -18, -50, -14, -50] },
  { id: 'dashti', group: 'iranian', relativeOffsets: [0, 0, 0, -10, -50, 0, 0, -60, -15, 0, -12, -50] },
  { id: 'segah', group: 'iranian', relativeOffsets: [0, 0, -15, -10, -55, -2, 0, 2, -15, -55, -12, -55] },
  { id: 'chahargah', group: 'iranian', relativeOffsets: [0, -62, -55, 10, -48, -2, 0, 2, -62, 12, -10, -48] },
  { id: 'homayoun', group: 'iranian', relativeOffsets: [0, -65, -50, 0, 14, -2, 0, 2, -20, -10, -14, -12] },
  { id: 'esfahan', group: 'iranian', relativeOffsets: [0, 0, 2, -10, -45, -2, 0, 2, -50, -48, -10, 12] },
  { id: 'mahur', group: 'iranian', relativeOffsets: [0, 0, 4, 0, -12, -2, 0, 2, 0, -14, -6, -8] },
  { id: 'nava', group: 'iranian', relativeOffsets: [0, -50, -48, -6, -42, -2, 0, 2, -12, -48, -8, -42] },
  { id: 'kordi', group: 'iranian', relativeOffsets: [0, -45, -15, -12, -42, -2, 0, 2, -16, -20, -12, -42] },
  { id: 'azeri-mugham', group: 'iranian', relativeOffsets: [0, -52, -45, -8, -42, -2, 0, 2, -52, -12, -8, -40] },

  // ── Arabic, Turkish, Microtonal & World ──
  { id: 'arabic-rast', group: 'world', relativeOffsets: [0, 0, 4, -50, -50, -2, 0, 2, 0, -12, -50, -50] },
  { id: 'arabic-bayati', group: 'world', relativeOffsets: [0, -50, -50, -6, -45, -2, 0, 2, -10, -50, -6, -45] },
  { id: 'arabic-hijaz', group: 'world', relativeOffsets: [0, 14, -15, 0, -18, -2, 0, 2, -16, 12, -10, -14] },
  { id: 'arabic-saba', group: 'world', relativeOffsets: [0, -50, -50, -6, -10, -12, 0, 2, -18, -12, -8, -48] },
  { id: 'turkish-53tet', group: 'world', relativeOffsets: [0, -9, 4, -13, -38, -2, 11, 2, -7, 6, -11, -36] },
  { id: 'indian-shruti', group: 'world', relativeOffsets: [0, -10, 4, -6, -14, -2, -10, 2, -8, -16, 18, -12] },
  { id: 'gamelan-slendro', group: 'world', relativeOffsets: [0, 40, 40, -60, 0, -20, 20, 20, -40, 60, -40, 20] },
  { id: 'gamelan-pelog', group: 'world', relativeOffsets: [0, 25, -45, 5, -35, 35, -25, -15, 15, -30, 10, -20] },
  { id: 'harmonic-series', group: 'world', relativeOffsets: [0, 5, 4, 16, -14, -29, -49, 2, 41, -16, -31, -12] },
  { id: '19tet', group: 'world', relativeOffsets: [0, 26, -11, 16, -21, 5, -32, -5, 21, -16, 11, -26] },
  { id: '31tet', group: 'world', relativeOffsets: [0, 16, -7, 10, -13, 3, -19, -3, 13, -10, 7, -16] },

  // ── Custom User Koron Selection ──
  { id: 'custom', group: 'custom' },
];

const TUNING_SPEC_MAP: Record<TuningSystem, TuningSystemSpec> = Object.fromEntries(
  TUNING_SYSTEM_CATALOG.map((spec) => [spec.id, spec])
) as Record<TuningSystem, TuningSystemSpec>;

export const ALL_TUNING_IDS: TuningSystem[] = TUNING_SYSTEM_CATALOG.map((s) => s.id);

export function getTuningSpec(id: TuningSystem): TuningSystemSpec {
  return TUNING_SPEC_MAP[id] ?? TUNING_SPEC_MAP['12tet-approx'];
}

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

  if (tuning === 'custom') {
    const customOff = customPitchClassOffsets[meta.pitchClass12] ?? 0;
    return { midi: baseMidi, centOffset: customOff };
  }

  const spec = getTuningSpec(tuning);
  if (spec.globalShiftCents !== undefined) {
    return { midi: baseMidi, centOffset: spec.globalShiftCents };
  }

  if (tuning === 'dashti') {
    const rootPc = QUARTER_TONE_TABLE[normalizeQuarterStep(rootQuarterStep)].pitchClass12;
    if (customCentsFromRoot !== undefined) {
      let dashtiCents = customCentsFromRoot;
      if (customCentsFromRoot === 700) dashtiCents = 640; // Signature Dashti Koron 5th (Moteghayyer)
      else if (customCentsFromRoot === 400) dashtiCents = 350; // Neutral 3rd
      else if (customCentsFromRoot === 1100) dashtiCents = 1050; // Neutral 7th
      else if (customCentsFromRoot === 300) dashtiCents = 290;
      else if (customCentsFromRoot === 800) dashtiCents = 785;
      else if (customCentsFromRoot === 1000) dashtiCents = 988;

      const rootCentsFromC = QUARTER_TONE_TABLE[normalizeQuarterStep(rootQuarterStep)].quarterStep24 * 50;
      const targetAbsoluteCents = rootCentsFromC + dashtiCents;
      const baseAbsCents = meta.pitchClass12 * 100;
      let diff = targetAbsoluteCents - baseAbsCents;
      while (diff > 600) diff -= 1200;
      while (diff < -600) diff += 1200;
      const centOffset = Math.round(diff * 10) / 10;
      return { midi: baseMidi, centOffset };
    }
    if (meta.isQuarterTone) {
      return { midi: baseMidi, centOffset: meta.centOffsetFrom12Tet };
    }
    const rel = (meta.pitchClass12 - rootPc + 12) % 12;
    const dashtiOffset =
      rel === 7 ? -60 : rel === 4 || rel === 11 ? -50 : rel === 3 ? -10 : rel === 8 ? -15 : rel === 10 ? -12 : 0;
    return { midi: baseMidi, centOffset: dashtiOffset };
  }

  if (tuning !== '24tet-vaziri' && tuning !== 'traditional-farhat' && spec.relativeOffsets) {
    if (meta.isQuarterTone) {
      return { midi: baseMidi, centOffset: meta.centOffsetFrom12Tet };
    }
    const rootPc = QUARTER_TONE_TABLE[normalizeQuarterStep(rootQuarterStep)].pitchClass12;
    const rel = (meta.pitchClass12 - rootPc + 12) % 12;
    return { midi: baseMidi, centOffset: spec.relativeOffsets[rel] ?? 0 };
  }

  return {
    midi: baseMidi,
    centOffset: meta.centOffsetFrom12Tet,
  };
}

/**
 * Shared live microtonal cent-offset lookup so switching Tuning System immediately
 * changes the audible pitch of played notes and chords — even on C Major / free playing.
 */
export function getMicrotonalLiveCentOffset(
  midi: number,
  tuning: TuningSystem,
  rootQuarterStep: number,
  resolvedDegrees?: ReadonlyArray<{ pitchClass12: number; centOffsetFrom12Tet: number }>
): number {
  if (tuning === '12tet-approx') return 0;
  const pc = normalizePitchClass12(midi);

  // Manual Custom Koron mode overrides every note directly by its pitch class (0..11)
  if (tuning === 'custom') {
    return customPitchClassOffsets[pc] ?? 0;
  }

  const spec = getTuningSpec(tuning);
  if (spec.globalShiftCents !== undefined) {
    return spec.globalShiftCents;
  }

  // If the active scale explicitly defines a microtonal offset for this pitch class, honor it first.
  if (resolvedDegrees && resolvedDegrees.length > 0) {
    const deg = resolvedDegrees.find((d) => d.pitchClass12 === pc);
    if (deg && Math.abs(deg.centOffsetFrom12Tet) >= 1) {
      return deg.centOffsetFrom12Tet;
    }
  }

  const rootMeta = getQuarterToneMeta(rootQuarterStep);
  if (rootMeta.isQuarterTone && pc === rootMeta.pitchClass12) {
    return rootMeta.centOffsetFrom12Tet;
  }

  const rel = (pc - rootMeta.pitchClass12 + 12) % 12;
  if (spec.relativeOffsets) {
    return spec.relativeOffsets[rel] ?? 0;
  }
  return 0;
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
