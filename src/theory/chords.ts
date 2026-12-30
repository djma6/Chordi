import type {
  ChordDefinition,
  ChordInversion,
  ChordQuality,
  HarmonizedChord,
  ResolvedScaleDegree,
  TuningSystem,
  VoicedNote,
} from './types.ts';
import { resolveScale } from './scales.ts';
import {
  getCompactNoteLabel,
  getQuarterToneMeta,
  midiAndCentsToHz,
  normalizeQuarterStep,
  quarterStepToMidiAndCents,
} from './tuning.ts';

export const CHORD_LIBRARY: Record<ChordQuality, ChordDefinition> = {
  // 1. Triads & Open
  maj: {
    quality: 'maj',
    category: 'triads',
    symbolSuffix: '',
    name: 'Major Triad',
    persianName: 'آکورد ماژور',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
    ],
    description: 'Bright consonance; foundational major triad.',
  },
  min: {
    quality: 'min',
    category: 'triads',
    symbolSuffix: 'm',
    name: 'Minor Triad',
    persianName: 'آکورد مینور',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
    ],
    description: 'Warm minor triad; essential in House, Pop, Classical, and Shur.',
  },
  dim: {
    quality: 'dim',
    category: 'triads',
    symbolSuffix: 'dim',
    name: 'Diminished Triad',
    persianName: 'آکورد کاسته',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 12, cents: 600, intervalLabel: 'b5' },
    ],
    description: 'Tight tritone tension resolving upward to tonic.',
  },
  aug: {
    quality: 'aug',
    category: 'triads',
    symbolSuffix: 'aug',
    name: 'Augmented Triad',
    persianName: 'آکورد افزوده',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 16, cents: 800, intervalLabel: '#5' },
    ],
    description: 'Symmetrical color triad for dramatic transitions.',
  },
  sus2: {
    quality: 'sus2',
    category: 'triads',
    symbolSuffix: 'sus2',
    name: 'Suspended 2nd',
    persianName: 'ساسپندد ۲',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 4, cents: 200, intervalLabel: '2' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
    ],
    description: 'Open modal voicing without 3rd—ideal for Melodic House & microtonal melodies.',
  },
  sus4: {
    quality: 'sus4',
    category: 'triads',
    symbolSuffix: 'sus4',
    name: 'Suspended 4th',
    persianName: 'ساسپندد ۴',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 10, cents: 500, intervalLabel: '4' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
    ],
    description: 'Suspended tension craving resolution to 3rd.',
  },
  '5': {
    quality: '5',
    category: 'triads',
    symbolSuffix: '5',
    name: 'Power / Open Fifth',
    persianName: 'واخوان پنجم',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 24, cents: 1200, intervalLabel: '8' },
    ],
    description: 'Open fifth drone spacing for Techno basslines & Tar/Setar vakhon.',
  },

  // 2. 7th Chords
  maj7: {
    quality: 'maj7',
    category: 'seventh',
    symbolSuffix: 'maj7',
    name: 'Major 7th',
    persianName: 'ماژور ۷',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 22, cents: 1100, intervalLabel: '7' },
    ],
    description: 'Lush, dreamy major 7th for Deep House, Jazz, and Neo-Soul.',
  },
  m7: {
    quality: 'm7',
    category: 'seventh',
    symbolSuffix: 'm7',
    name: 'Minor 7th',
    persianName: 'مینور ۷',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
    ],
    description: 'Signature Deep House, Afro House, and Jazz Dorian minor chord.',
  },
  '7': {
    quality: '7',
    category: 'seventh',
    symbolSuffix: '7',
    name: 'Dominant 7th',
    persianName: 'دومینانت ۷',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
    ],
    description: 'Strong cadential drive in Classical, Jazz, Blues, and Homayun.',
  },
  m7b5: {
    quality: 'm7b5',
    category: 'seventh',
    symbolSuffix: 'm7♭5',
    name: 'Half-Diminished 7th',
    persianName: 'نیمه‌کاسته ۷',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 12, cents: 600, intervalLabel: 'b5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
    ],
    description: 'Essential iiø7 minor turnaround chord in Jazz & cinematic ballads.',
  },
  dim7: {
    quality: 'dim7',
    category: 'seventh',
    symbolSuffix: 'dim7',
    name: 'Diminished 7th',
    persianName: 'کاسته ۷',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 12, cents: 600, intervalLabel: 'b5' },
      { quarterSteps: 18, cents: 900, intervalLabel: 'bb7' },
    ],
    description: 'Symmetrical passing & dramatic leading-tone chord.',
  },
  mMaj7: {
    quality: 'mMaj7',
    category: 'seventh',
    symbolSuffix: 'm(maj7)',
    name: 'Minor-Major 7th',
    persianName: 'مینور ماژور ۷',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 22, cents: 1100, intervalLabel: '7' },
    ],
    description: 'Mysterious noir/espionage & Melodic Minor tonic sonority.',
  },
  '6': {
    quality: '6',
    category: 'seventh',
    symbolSuffix: '6',
    name: 'Major 6th',
    persianName: 'ماژور ۶',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 18, cents: 900, intervalLabel: '6' },
    ],
    description: 'Warm vintage jazz & nostalgic major tonic.',
  },
  m6: {
    quality: 'm6',
    category: 'seventh',
    symbolSuffix: 'm6',
    name: 'Minor 6th',
    persianName: 'مینور ۶',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 18, cents: 900, intervalLabel: '6' },
    ],
    description: 'Dorian / film-noir minor tonic color.',
  },

  // 3. 9th & Extended Chords
  add9: {
    quality: 'add9',
    category: 'ninth-extended',
    symbolSuffix: 'add9',
    name: 'Major Add9',
    persianName: 'ماژور اد۹',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
    ],
    description: 'Euphoric Pop, Trance, and Progressive House open major voicing.',
  },
  madd9: {
    quality: 'madd9',
    category: 'ninth-extended',
    symbolSuffix: 'm(add9)',
    name: 'Minor Add9',
    persianName: 'مینور اد۹',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
    ],
    description: 'Emotional Melodic House & Esfahan minor color.',
  },
  maj9: {
    quality: 'maj9',
    category: 'ninth-extended',
    symbolSuffix: 'maj9',
    name: 'Major 9th',
    persianName: 'ماژور ۹',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 22, cents: 1100, intervalLabel: '7' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
    ],
    description: 'Lush floating jazz & Deep House pad chord.',
  },
  m9: {
    quality: 'm9',
    category: 'ninth-extended',
    symbolSuffix: 'm9',
    name: 'Minor 9th',
    persianName: 'مینور ۹',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
    ],
    description: 'Signature Deep House, Afro House & Neo-Soul minor extension.',
  },
  '9': {
    quality: '9',
    category: 'ninth-extended',
    symbolSuffix: '9',
    name: 'Dominant 9th',
    persianName: 'دومینانت ۹',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
    ],
    description: 'Funky, soulful Mixolydian dominant 9th.',
  },
  '11': {
    quality: '11',
    category: 'ninth-extended',
    symbolSuffix: '11',
    name: 'Dominant 11th',
    persianName: 'دومینانت ۱۱',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
      { quarterSteps: 34, cents: 1700, intervalLabel: '11' },
    ],
    description: 'Suspended gospel-jazz & Organic House polychord feel.',
  },
  m11: {
    quality: 'm11',
    category: 'ninth-extended',
    symbolSuffix: 'm11',
    name: 'Minor 11th',
    persianName: 'مینور ۱۱',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 6, cents: 300, intervalLabel: 'b3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 34, cents: 1700, intervalLabel: '11' },
    ],
    description: 'Wide atmospheric Deep/Organic House & modern Jazz minor chord.',
  },
  '13': {
    quality: '13',
    category: 'ninth-extended',
    symbolSuffix: '13',
    name: 'Dominant 13th',
    persianName: 'دومینانت ۱۳',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
      { quarterSteps: 42, cents: 2100, intervalLabel: '13' },
    ],
    description: 'Big-band & Neo-Soul rich dominant voicing.',
  },

  // 4. Altered & Jazz Tensions
  '7alt': {
    quality: '7alt',
    category: 'altered',
    symbolSuffix: '7alt',
    name: 'Altered Dominant (7♯9♭13)',
    persianName: 'دومینانت آلتره',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 30, cents: 1500, intervalLabel: '#9' },
      { quarterSteps: 40, cents: 2000, intervalLabel: 'b13' },
    ],
    description: 'Super-Locrian jazz dominant with #9 and b13 tensions.',
  },
  '7b9': {
    quality: '7b9',
    category: 'altered',
    symbolSuffix: '7♭9',
    name: 'Dominant 7♭9',
    persianName: 'دومینانت ۷ بمل ۹',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 26, cents: 1300, intervalLabel: 'b9' },
    ],
    description: 'Phrygian Dominant / Harmonic Minor V7 tension chord.',
  },
  '7#9': {
    quality: '7#9',
    category: 'altered',
    symbolSuffix: '7♯9',
    name: 'Dominant 7♯9 (Hendrix)',
    persianName: 'دومینانت ۷ دیز ۹',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 30, cents: 1500, intervalLabel: '#9' },
    ],
    description: 'Punchy blues-funk & jazz-rock dominant.',
  },
  '7#11': {
    quality: '7#11',
    category: 'altered',
    symbolSuffix: '7♯11',
    name: 'Lydian Dominant 7♯11',
    persianName: 'دومینانت ۷ دیز ۱۱',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 36, cents: 1800, intervalLabel: '#11' },
    ],
    description: 'Bright Lydian Dominant tritone-substitution chord.',
  },
  '7b13': {
    quality: '7b13',
    category: 'altered',
    symbolSuffix: '7♭13',
    name: 'Dominant 7♭13',
    persianName: 'دومینانت ۷ بمل ۱۳',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
      { quarterSteps: 40, cents: 2000, intervalLabel: 'b13' },
    ],
    description: 'Mixolydian ♭6 soulful jazz cadence.',
  },
  'maj7#11': {
    quality: 'maj7#11',
    category: 'altered',
    symbolSuffix: 'maj7♯11',
    name: 'Lydian Major 7♯11',
    persianName: 'ماژور ۷ دیز ۱۱',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 8, cents: 400, intervalLabel: '3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 22, cents: 1100, intervalLabel: '7' },
      { quarterSteps: 36, cents: 1800, intervalLabel: '#11' },
    ],
    description: 'Radiant Lydian cinema & modern jazz tonic.',
  },

  // 5. Persian & Microtonal
  neutral: {
    quality: 'neutral',
    category: 'persian-microtonal',
    symbolSuffix: 'N',
    name: 'Persian Neutral Triad',
    persianName: 'آکورد خنثی',
    isMicrotonal: true,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 7, cents: 350, intervalLabel: 'n3 (350¢)' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
    ],
    description: 'Signature Persian microtonal triad featuring the 350¢ Neutral 3rd.',
  },
  neutral7: {
    quality: 'neutral7',
    category: 'persian-microtonal',
    symbolSuffix: 'N7',
    name: 'Persian Neutral 7th',
    persianName: 'آکورد خنثی ۷',
    isMicrotonal: true,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 7, cents: 350, intervalLabel: 'n3' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
      { quarterSteps: 21, cents: 1050, intervalLabel: 'n7' },
    ],
    description: 'Authentic Segah / Rast stacked neutral 3rds.',
  },
  quartal: {
    quality: 'quartal',
    category: 'persian-microtonal',
    symbolSuffix: '4th',
    name: 'Quartal (Chahar-Mezrab)',
    persianName: 'آکورد چهارم‌محور',
    isMicrotonal: false,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 10, cents: 500, intervalLabel: '4' },
      { quarterSteps: 20, cents: 1000, intervalLabel: 'b7' },
      { quarterSteps: 28, cents: 1400, intervalLabel: '9' },
    ],
    description: 'Modern Persian piano quartal harmony avoiding third-clash.',
  },
  koronModal: {
    quality: 'koronModal',
    category: 'persian-microtonal',
    symbolSuffix: '(♭½2)',
    name: 'Koron-2nd Modal',
    persianName: 'آکورد کرن‌دار',
    isMicrotonal: true,
    intervals: [
      { quarterSteps: 0, cents: 0, intervalLabel: '1' },
      { quarterSteps: 3, cents: 150, intervalLabel: '♭½2 (150¢)' },
      { quarterSteps: 10, cents: 500, intervalLabel: '4' },
      { quarterSteps: 14, cents: 700, intervalLabel: '5' },
    ],
    description: 'Captures the iconic Koron 2nd gravity against the 4th/5th axis.',
  },
};

export const ALL_CHORD_DEFINITIONS: ChordDefinition[] = Object.values(CHORD_LIBRARY);

/**
 * Build a complete chord voicing with explicit Root (`isRoot`) and Bass (`isBass`) markers,
 * supporting inversions (Root, 1st, 2nd, 3rd) and optional slash-bass overrides.
 */
export function buildChordVoicing(
  rootQuarterStep: number,
  quality: ChordQuality,
  tuning: TuningSystem = '24tet-vaziri',
  octave = 4,
  inversion: ChordInversion = 0,
  bassQuarterStep?: number
): VoicedNote[] {
  const def = CHORD_LIBRARY[quality] ?? CHORD_LIBRARY.min;
  const normRoot = normalizeQuarterStep(rootQuarterStep);

  const rawNotes: VoicedNote[] = def.intervals.map((iv, idx) => {
    const absQuarter = normalizeQuarterStep(normRoot + iv.quarterSteps);
    const octaveShift = Math.floor((normRoot + iv.quarterSteps) / 24);
    const meta = getQuarterToneMeta(absQuarter);
    const effectiveOctave = octave + octaveShift;

    const { midi, centOffset } = quarterStepToMidiAndCents(
      absQuarter,
      effectiveOctave,
      tuning,
      iv.cents,
      normRoot
    );

    return {
      midi,
      centOffset,
      freqHz: midiAndCentsToHz(midi, centOffset),
      shortName: tuning === '12tet-approx' ? getQuarterToneMeta(meta.pitchClass12 * 2).shortName : meta.shortName,
      persianName: meta.persianName,
      intervalLabel: iv.intervalLabel,
      quarterStep24: absQuarter,
      isRoot: idx === 0,
      isBass: false,
    };
  });

  // Apply inversion by raising lowest N chord tones by +12 semitones
  const clampedInv = Math.min(inversion, Math.max(0, rawNotes.length - 1));
  const rotated = rawNotes.map((n, idx) => {
    if (idx < clampedInv) {
      const raisedMidi = n.midi + 12;
      return {
        ...n,
        midi: raisedMidi,
        freqHz: midiAndCentsToHz(raisedMidi, n.centOffset),
      };
    }
    return n;
  });

  // If explicit slash bass differs from root, prepend dedicated bass note one octave below
  if (typeof bassQuarterStep === 'number' && normalizeQuarterStep(bassQuarterStep) !== normRoot) {
    const normBass = normalizeQuarterStep(bassQuarterStep);
    const bassMeta = getQuarterToneMeta(normBass);
    const { midi, centOffset } = quarterStepToMidiAndCents(normBass, Math.max(2, octave - 1), tuning);
    rotated.unshift({
      midi,
      centOffset,
      freqHz: midiAndCentsToHz(midi, centOffset),
      shortName: tuning === '12tet-approx' ? getQuarterToneMeta(bassMeta.pitchClass12 * 2).shortName : bassMeta.shortName,
      persianName: bassMeta.persianName,
      intervalLabel: 'Bass',
      quarterStep24: normBass,
      isRoot: false,
      isBass: true,
    });
  }

  const sorted = rotated.sort((a, b) => a.midi + a.centOffset / 100 - (b.midi + b.centOffset / 100));
  if (sorted.length > 0) {
    sorted.forEach((n, i) => {
      n.isBass = i === 0;
    });
  }
  return sorted;
}

/**
 * Derive a clean integer octave (2..6) from a set of MIDI note numbers,
 * favoring the chord's center register.
 */
export function getReferenceOctaveFromMidis(midis: number[], fallbackOctave = 4): number {
  if (midis.length === 0) return fallbackOctave;
  const sorted = [...midis].sort((a, b) => a - b);
  const center = sorted.reduce((acc, m) => acc + m, 0) / sorted.length;
  return Math.max(2, Math.min(6, Math.floor(center / 12) - 1));
}

/**
 * Align a chord voicing to the exact octave range of a previous chord's MIDI notes
 * by shifting the whole chord by octaves (±12) and gently folding outer tones
 * so suggested chords never jump abruptly into another octave.
 */
export function alignVoicingToReferenceOctave(
  notes: VoicedNote[],
  refMidis: number[],
  minMidi = 24,
  maxMidi = 96
): VoicedNote[] {
  if (notes.length === 0 || refMidis.length === 0) return notes;

  const refSorted = [...refMidis].sort((a, b) => a - b);
  const refCenter = refSorted.reduce((acc, m) => acc + m, 0) / refSorted.length;

  const notesCenter = notes.reduce((acc, n) => acc + n.midi, 0) / notes.length;
  // Choose whole-octave shift (±12) that places chord center closest to the previous chord
  let shiftOctaves = Math.round((refCenter - notesCenter) / 12);
  let shiftSemis = shiftOctaves * 12;

  // Guard against pushing notes outside playable piano-roll range
  const rawMin = Math.min(...notes.map((n) => n.midi));
  const rawMax = Math.max(...notes.map((n) => n.midi));
  while (rawMin + shiftSemis < minMidi && shiftSemis < 48) shiftSemis += 12;
  while (rawMax + shiftSemis > maxMidi && shiftSemis > -48) shiftSemis -= 12;

  // Keep chord tightly wrapped inside the previous chord's octave window (±8 semitones around center)
  const lowBound = Math.max(minMidi, Math.floor(refCenter - 8));
  const highBound = Math.min(maxMidi, Math.ceil(refCenter + 8));

  const adjusted = notes.map((n) => {
    let m = n.midi + shiftSemis;
    // Only fold non-bass tones if they sit well outside the previous chord's octave band
    if (!n.isBass) {
      while (m > highBound && m - 12 >= minMidi) m -= 12;
      while (m < lowBound && m + 12 <= maxMidi) m += 12;
    }
    const clampedMidi = Math.max(minMidi, Math.min(maxMidi, m));
    return {
      ...n,
      midi: clampedMidi,
      freqHz: midiAndCentsToHz(clampedMidi, n.centOffset),
    };
  });

  const sorted = adjusted.sort((a, b) => a.midi + a.centOffset / 100 - (b.midi + b.centOffset / 100));
  if (sorted.length > 0) {
    sorted.forEach((n, i) => {
      n.isBass = i === 0;
    });
  }
  return sorted;
}

function classifyTriadFromDegrees(
  degrees: ResolvedScaleDegree[],
  degIndex: number,
  tuning: TuningSystem
): { quality: ChordQuality; approx12Tet: string } {
  const len = degrees.length;
  if (len < 5) return { quality: '5', approx12Tet: '5' };

  const root = degrees[degIndex];
  // For 7-note scales, pick 3rd (+2) and 5th (+4); for pentatonic/hexatonic/8+/12-tone, search nearest third & fifth intervals
  let qThird = 6;
  let qFifth = 14;

  if (len === 7) {
    const third = degrees[(degIndex + 2) % len];
    const fifth = degrees[(degIndex + 4) % len];
    qThird = (third.quarterStep24 - root.quarterStep24 + 24) % 24;
    qFifth = (fifth.quarterStep24 - root.quarterStep24 + 24) % 24;
  } else {
    const intervals = degrees.map((d) => (d.quarterStep24 - root.quarterStep24 + 24) % 24);
    const found3 = intervals.find((q) => q >= 6 && q <= 9);
    const found5 = intervals.find((q) => q >= 12 && q <= 16);
    qThird = found3 ?? 10;
    qFifth = found5 ?? 14;
  }

  if (tuning !== '12tet-approx') {
    if (qThird === 7 && (qFifth === 14 || qFifth === 13)) {
      return { quality: 'neutral', approx12Tet: 'sus4' };
    }
    if (qThird === 5 || qThird === 9) {
      return { quality: 'quartal', approx12Tet: 'sus4' };
    }
    if (qFifth !== 14 && qFifth !== 12 && qFifth !== 16) {
      return { quality: 'koronModal', approx12Tet: 'm7♭5' };
    }
  }

  if (qThird === 8 && qFifth === 14) return { quality: 'maj', approx12Tet: '' };
  if (qThird === 6 && qFifth === 14) return { quality: 'min', approx12Tet: 'm' };
  if (qThird === 6 && qFifth === 12) return { quality: 'dim', approx12Tet: 'dim' };
  if (qThird === 8 && qFifth === 16) return { quality: 'aug', approx12Tet: 'aug' };
  if (qThird >= 7 && qFifth === 14) return { quality: 'maj', approx12Tet: '' };
  if (qThird <= 6 && qFifth === 14) return { quality: 'min', approx12Tet: 'm' };
  return { quality: 'sus4', approx12Tet: 'sus4' };
}

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];

/**
 * Harmonize every degree of any International or Persian/Arabic scale.
 */
export function harmonizeScale(
  scaleId: string,
  rootQuarterStep: number,
  tuning: TuningSystem = '24tet-vaziri'
): HarmonizedChord[] {
  const resolved = resolveScale(scaleId, rootQuarterStep, tuning);

  return resolved.map((deg, idx) => {
    const { quality, approx12Tet } = classifyTriadFromDegrees(resolved, idx, tuning);
    const def = CHORD_LIBRARY[quality];
    const romanBase =
      quality === 'maj' || quality === 'aug' || quality === 'maj7' || quality === '7'
        ? ROMAN_UPPER[idx] ?? `${idx + 1}`
        : ROMAN_LOWER[idx] ?? `${idx + 1}`;
    const romanNumeral =
      quality === 'dim'
        ? `${romanBase}°`
        : quality === 'neutral'
        ? `${ROMAN_LOWER[idx]}ⁿ`
        : quality === 'koronModal'
        ? `${ROMAN_LOWER[idx]}ᵖ`
        : romanBase;

    const notes = buildChordVoicing(deg.quarterStep24, quality, tuning, 4, 0);
    const compactRoot = getCompactNoteLabel(deg.quarterStep24, false);
    const displaySymbol = `${compactRoot}${def.symbolSuffix}`;
    const root12Compact = getCompactNoteLabel(deg.pitchClass12 * 2, false);

    let harmonicFunction: HarmonizedChord['harmonicFunction'] = '12-TET Safe';
    if (deg.degree === 1) harmonicFunction = 'Tonic / Ist';
    else if (deg.role === 'shahed') harmonicFunction = 'Shahed Center';
    else if (deg.degree === 4 || deg.degree === 5 || deg.role === 'leading') harmonicFunction = 'Cadential';
    else if (def.isMicrotonal || getQuarterToneMeta(deg.quarterStep24).isQuarterTone) {
      harmonicFunction = 'Modal Color';
    }

    return {
      id: `${scaleId}-deg-${deg.degree}-${quality}`,
      degree: deg.degree,
      romanNumeral,
      rootQuarterStep: deg.quarterStep24,
      rootName: compactRoot,
      quality,
      displaySymbol,
      qualityName: def.name,
      isMicrotonal: def.isMicrotonal || getQuarterToneMeta(deg.quarterStep24).isQuarterTone,
      harmonicFunction,
      notes,
      approx12TetSymbol: `${root12Compact}${approx12Tet}`,
    };
  });
}

export function formatChordSymbol(
  rootQuarterStep: number,
  quality: ChordQuality,
  tuning: TuningSystem,
  bassQuarterStep?: number
): string {
  const rootMeta = getQuarterToneMeta(rootQuarterStep);
  const rootName =
    tuning === '12tet-approx'
      ? getCompactNoteLabel(rootMeta.pitchClass12 * 2, false)
      : getCompactNoteLabel(rootQuarterStep, false);
  const base = `${rootName}${CHORD_LIBRARY[quality]?.symbolSuffix ?? ''}`;
  if (typeof bassQuarterStep === 'number' && normalizeQuarterStep(bassQuarterStep) !== normalizeQuarterStep(rootQuarterStep)) {
    const bassMeta = getQuarterToneMeta(bassQuarterStep);
    const bassName =
      tuning === '12tet-approx'
        ? getCompactNoteLabel(bassMeta.pitchClass12 * 2, false)
        : getCompactNoteLabel(bassQuarterStep, false);
    return `${base}/${bassName}`;
  }
  return base;
}
