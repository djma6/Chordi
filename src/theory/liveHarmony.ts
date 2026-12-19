import { CHORD_LIBRARY } from './chords.ts';
import { getScaleById } from './scales.ts';
import {
  COMPACT_NOTE_12,
  getQuarterToneMeta,
  normalizePitchClass12,
  normalizeQuarterStep,
} from './tuning.ts';
import type { ChordQuality, TuningSystem } from './types.ts';

export interface DetectedChordCandidate {
  symbol: string;
  name: string;
  persianName: string;
  rootPitchClass12: number;
  bassPitchClass12: number;
  quality: ChordQuality;
  isSlash: boolean;
  confidence: number;
  matchedPitchClasses: number[];
}

export interface DetectedChordResult {
  activeMidiNotes: number[];
  bassMidi: number | null;
  bassPitchClass12: number | null;
  rootPitchClass12: number | null;
  primary: DetectedChordCandidate | null;
  alternates: DetectedChordCandidate[];
  singleNoteLabel: string | null;
}

/**
 * Ableton Live-style computer keyboard MIDI mapping (home row C4..F5 + sharp keys).
 * Uses physical KeyboardEvent.code as primary lookup so it works identically in
 * Persian, English, and every OS keyboard layout!
 * Lower octave: Z/X shift octave, Space toggles sustain pedal.
 */
export const ABLETON_KEY_TO_OFFSET: Record<string, { semi: number; label: string }> = {
  a: { semi: 0, label: 'A' },   // C
  w: { semi: 1, label: 'W' },   // C#
  s: { semi: 2, label: 'S' },   // D
  e: { semi: 3, label: 'E' },   // D#
  d: { semi: 4, label: 'D' },   // E
  f: { semi: 5, label: 'F' },   // F
  t: { semi: 6, label: 'T' },   // F#
  g: { semi: 7, label: 'G' },   // G
  y: { semi: 8, label: 'Y' },   // G#
  h: { semi: 9, label: 'H' },   // A
  u: { semi: 10, label: 'U' },  // A#
  j: { semi: 11, label: 'J' },  // B
  k: { semi: 12, label: 'K' },  // C+1
  o: { semi: 13, label: 'O' },  // C#+1
  l: { semi: 14, label: 'L' },  // D+1
  p: { semi: 15, label: 'P' },  // D#+1
  ';': { semi: 16, label: ';' }, // E+1
  "'": { semi: 17, label: "'" }, // F+1
};

export const ABLETON_CODE_TO_OFFSET: Record<string, { semi: number; label: string }> = {
  KeyA: ABLETON_KEY_TO_OFFSET.a,
  KeyW: ABLETON_KEY_TO_OFFSET.w,
  KeyS: ABLETON_KEY_TO_OFFSET.s,
  KeyE: ABLETON_KEY_TO_OFFSET.e,
  KeyD: ABLETON_KEY_TO_OFFSET.d,
  KeyF: ABLETON_KEY_TO_OFFSET.f,
  KeyT: ABLETON_KEY_TO_OFFSET.t,
  KeyG: ABLETON_KEY_TO_OFFSET.g,
  KeyY: ABLETON_KEY_TO_OFFSET.y,
  KeyH: ABLETON_KEY_TO_OFFSET.h,
  KeyU: ABLETON_KEY_TO_OFFSET.u,
  KeyJ: ABLETON_KEY_TO_OFFSET.j,
  KeyK: ABLETON_KEY_TO_OFFSET.k,
  KeyO: ABLETON_KEY_TO_OFFSET.o,
  KeyL: ABLETON_KEY_TO_OFFSET.l,
  KeyP: ABLETON_KEY_TO_OFFSET.p,
  Semicolon: ABLETON_KEY_TO_OFFSET[';'],
  Quote: ABLETON_KEY_TO_OFFSET["'"],
};

/**
 * Resolves a physical keypress to a semitone offset regardless of active OS keyboard language
 * (e.g. Persian "ش" still has event.code === "KeyA" -> C).
 */
export function resolveAbletonKeyOffset(e: {
  code?: string;
  key?: string;
}): { semi: number; label: string; token: string } | null {
  if (e.code && ABLETON_CODE_TO_OFFSET[e.code]) {
    const m = ABLETON_CODE_TO_OFFSET[e.code];
    return { ...m, token: `kbd-${e.code}` };
  }
  const lower = (e.key ?? '').toLowerCase();
  if (ABLETON_KEY_TO_OFFSET[lower]) {
    const m = ABLETON_KEY_TO_OFFSET[lower];
    return { ...m, token: `kbd-${lower}` };
  }
  return null;
}

const OFFSET_TO_KEY_LABEL: Record<number, string> = Object.fromEntries(
  Object.entries(ABLETON_KEY_TO_OFFSET).map(([k, v]) => [v.semi, v.label])
);

export function getAbletonKeyLabelForOffset(semitonesFromBase: number): string | null {
  return OFFSET_TO_KEY_LABEL[semitonesFromBase] ?? null;
}

/**
 * Returns the set of 12-TET pitch classes (0..11) allowed in the given scale & root.
 * Returns null if scaleId is null (all chromatic notes allowed).
 */
export function getScalePitchClasses12(
  scaleId: string | null,
  rootQuarterStep: number
): Set<number> | null {
  if (!scaleId) return null;
  try {
    const scale = getScaleById(scaleId);
    const set = new Set<number>();
    const rootPc = getQuarterToneMeta(normalizeQuarterStep(rootQuarterStep)).pitchClass12;
    for (const deg of scale.degrees) {
      const semi = Math.round(deg.quarterStepsFromRoot / 2);
      set.add(normalizePitchClass12(rootPc + semi));
    }
    return set;
  } catch {
    return null;
  }
}

export interface ScaleQuantizeResult {
  originalMidi: number;
  quantizedMidi: number;
  wasSnapped: boolean;
  originalLabel: string;
  quantizedLabel: string;
}

/**
 * MIDI Scale-Lock effect: snaps any incoming MIDI note outside the active scale
 * to the nearest valid scale pitch (preferring downward resolution on ties).
 */
export function quantizeMidiToScale(
  midi: number,
  scaleId: string | null,
  rootQuarterStep: number,
  enabled = true
): ScaleQuantizeResult {
  const clamped = Math.max(21, Math.min(108, Math.round(midi)));
  const origPc = normalizePitchClass12(clamped);
  const origOct = Math.floor(clamped / 12) - 1;
  const origLabel = `${COMPACT_NOTE_12[origPc]}${origOct}`;

  if (!enabled || !scaleId) {
    return {
      originalMidi: clamped,
      quantizedMidi: clamped,
      wasSnapped: false,
      originalLabel: origLabel,
      quantizedLabel: origLabel,
    };
  }

  const allowed = getScalePitchClasses12(scaleId, rootQuarterStep);
  if (!allowed || allowed.size === 0 || allowed.has(origPc)) {
    return {
      originalMidi: clamped,
      quantizedMidi: clamped,
      wasSnapped: false,
      originalLabel: origLabel,
      quantizedLabel: origLabel,
    };
  }

  let bestMidi = clamped;
  for (let delta = 1; delta <= 6; delta++) {
    const down = clamped - delta;
    if (down >= 21 && allowed.has(normalizePitchClass12(down))) {
      bestMidi = down;
      break;
    }
    const up = clamped + delta;
    if (up <= 108 && allowed.has(normalizePitchClass12(up))) {
      bestMidi = up;
      break;
    }
  }

  const qPc = normalizePitchClass12(bestMidi);
  const qOct = Math.floor(bestMidi / 12) - 1;
  return {
    originalMidi: clamped,
    quantizedMidi: bestMidi,
    wasSnapped: bestMidi !== clamped,
    originalLabel: origLabel,
    quantizedLabel: `${COMPACT_NOTE_12[qPc]}${qOct}`,
  };
}

/**
 * Compact 12-TET interval templates used for fast, accurate real-time chord detection.
 */
const DETECTION_QUALITIES: ChordQuality[] = [
  'maj',
  'min',
  'dim',
  'aug',
  'sus2',
  'sus4',
  '5',
  'maj7',
  'm7',
  '7',
  'm7b5',
  'dim7',
  'mMaj7',
  '6',
  'm6',
  'add9',
  'madd9',
  'maj9',
  'm9',
  '9',
  'm11',
  '11',
  '13',
  '7b9',
  '7#9',
  '7#11',
  '7b13',
  'maj7#11',
];

function getQualityTemplatePcs(quality: ChordQuality): number[] {
  const def = CHORD_LIBRARY[quality];
  if (!def) return [];
  const unique = new Set<number>();
  for (const iv of def.intervals) {
    unique.add(normalizePitchClass12(Math.round(iv.quarterSteps / 2)));
  }
  return Array.from(unique);
}

/**
 * Detects chord name, root note, bass note (including slash chords & inversions),
 * and alternate interpretations from a set of active MIDI note numbers.
 */
export function detectChordFromMidiNotes(
  midiNotes: number[],
  tuning: TuningSystem = '12tet-approx'
): DetectedChordResult {
  const sorted = Array.from(new Set(midiNotes.map((n) => Math.round(n)))).sort((a, b) => a - b);

  if (sorted.length === 0) {
    return {
      activeMidiNotes: [],
      bassMidi: null,
      bassPitchClass12: null,
      rootPitchClass12: null,
      primary: null,
      alternates: [],
      singleNoteLabel: null,
    };
  }

  const bassMidi = sorted[0];
  const bassPc = normalizePitchClass12(bassMidi);
  const uniquePcs = Array.from(new Set(sorted.map((n) => normalizePitchClass12(n))));

  if (uniquePcs.length === 1) {
    const oct = Math.floor(bassMidi / 12) - 1;
    return {
      activeMidiNotes: sorted,
      bassMidi,
      bassPitchClass12: bassPc,
      rootPitchClass12: bassPc,
      primary: null,
      alternates: [],
      singleNoteLabel: `${COMPACT_NOTE_12[bassPc]}${oct}`,
    };
  }

  const candidates: DetectedChordCandidate[] = [];
  const pcSet = new Set(uniquePcs);

  for (const rootPc of uniquePcs) {
    const relativePcs = new Set(uniquePcs.map((pc) => normalizePitchClass12(pc - rootPc)));

    for (const quality of DETECTION_QUALITIES) {
      const def = CHORD_LIBRARY[quality];
      const tpl = getQualityTemplatePcs(quality);
      if (tpl.length === 0) continue;

      let matched = 0;
      for (const tPc of tpl) {
        if (relativePcs.has(tPc)) matched++;
      }

      // Skip poor matches
      if (uniquePcs.length === 2) {
        // Only allow power fifths on 2-note input
        if (quality !== '5' || matched < 2) continue;
      } else {
        if (matched < Math.min(3, tpl.length)) continue;
      }

      const missing = tpl.length - matched;
      const extra = relativePcs.size - matched;

      // Require exact root + high overlap; disallow huge extras
      if (missing > 1 || extra > 1) continue;
      if (missing > 0 && tpl.length <= 3) continue; // Exact match required for triads

      const isSlash = rootPc !== bassPc;
      let score = matched * 20 - missing * 14 - extra * 10;

      // Prefer root position when bass matches root
      if (!isSlash) score += 8;
      // Prefer simpler exact chord definitions
      if (missing === 0 && extra === 0) score += 16;
      // Slightly prefer standard triads / 7ths over ambiguous extensions
      if (['maj', 'min', 'maj7', 'm7', '7', 'dim', 'aug', 'sus4', 'sus2'].includes(quality)) {
        score += 4;
      }
      // Slight preference if chord quality fits microtonal context flag unused here
      if (tuning !== '12tet-approx' && def.isMicrotonal) score -= 2;

      const rootName = COMPACT_NOTE_12[rootPc];
      const bassName = COMPACT_NOTE_12[bassPc];
      const symbol = isSlash
        ? `${rootName}${def.symbolSuffix}/${bassName}`
        : `${rootName}${def.symbolSuffix}`;

      candidates.push({
        symbol,
        name: def.name,
        persianName: def.persianName,
        rootPitchClass12: rootPc,
        bassPitchClass12: bassPc,
        quality,
        isSlash,
        confidence: Math.max(0, Math.min(100, score)),
        matchedPitchClasses: tpl.map((tPc) => normalizePitchClass12(rootPc + tPc)).filter((pc) => pcSet.has(pc)),
      });
    }
  }

  candidates.sort((a, b) => b.confidence - a.confidence);

  // Deduplicate identical symbols
  const seen = new Set<string>();
  const uniqueCandidates = candidates.filter((c) => {
    if (seen.has(c.symbol)) return false;
    seen.add(c.symbol);
    return true;
  });

  const primary = uniqueCandidates[0] ?? null;
  return {
    activeMidiNotes: sorted,
    bassMidi,
    bassPitchClass12: bassPc,
    rootPitchClass12: primary?.rootPitchClass12 ?? bassPc,
    primary,
    alternates: uniqueCandidates.slice(1, 4),
    singleNoteLabel: null,
  };
}

/**
 * Checks if played MIDI notes satisfy a target chord for Practice Mode.
 * Supports flexible octave/inversion for beginner/intermediate, and optional slash-bass check for pro/super.
 */
export function matchPlayedNotesToTarget(
  playedMidiNotes: number[],
  targetRootQuarterStep: number,
  targetQuality: ChordQuality,
  options?: {
    requireBass?: boolean;
    targetBassQuarterStep?: number;
  }
): boolean {
  const uniquePlayed = Array.from(new Set(playedMidiNotes.map((n) => Math.round(n)))).sort((a, b) => a - b);
  if (uniquePlayed.length === 0) return false;

  const targetRootPc = getQuarterToneMeta(normalizeQuarterStep(targetRootQuarterStep)).pitchClass12;
  const requiredPcs = getQualityTemplatePcs(targetQuality).map((semi) =>
    normalizePitchClass12(targetRootPc + semi)
  );
  const playedPcs = new Set(uniquePlayed.map((m) => normalizePitchClass12(m)));

  // For big 9/11/13/altered chords (5+ notes), accept if root + 3rd/7th/characteristic tones match (min 4 pcs)
  if (requiredPcs.length >= 5) {
    const hits = requiredPcs.filter((pc) => playedPcs.has(pc)).length;
    if (hits < 4 || !playedPcs.has(targetRootPc)) return false;
  } else {
    for (const req of requiredPcs) {
      if (!playedPcs.has(req)) return false;
    }
  }

  // Avoid accidental mash-all-keys cheating (at most 1 extra non-chord pitch class allowed)
  const reqSet = new Set(requiredPcs);
  let extras = 0;
  for (const pc of playedPcs) {
    if (!reqSet.has(pc)) extras++;
  }
  if (extras > 1) return false;

  if (options?.requireBass && typeof options.targetBassQuarterStep === 'number') {
    const expectedBassPc = getQuarterToneMeta(normalizeQuarterStep(options.targetBassQuarterStep)).pitchClass12;
    const actualBassPc = normalizePitchClass12(uniquePlayed[0]);
    if (actualBassPc !== expectedBassPc) return false;
  }

  return true;
}
