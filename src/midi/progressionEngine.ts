import { buildChordVoicing, formatChordSymbol } from '../theory/chords.ts';
import type {
  GenreTag,
  MidiNoteEvent,
  MoodTag,
  ProgressionBar,
  RhythmPatternId,
  TimeSignature,
  TuningSystem,
} from '../theory/types.ts';

export const MIDI_PPQ = 480;

export const ALL_MOODS: MoodTag[] = [
  'Happy',
  'Sad',
  'Dark',
  'Emotional',
  'Romantic',
  'Energetic',
  'Euphoric',
  'Calm',
  'Mysterious',
  'Epic',
  'Tense',
];

export const ALL_GENRES: GenreTag[] = [
  'Afro House',
  'Melodic House',
  'Deep House',
  'Organic House',
  'Indie Dance',
  'Techno',
  'Progressive House',
  'Trance',
  'Pop',
  'Jazz',
  'Classical',
  'Persian Traditional',
  'Persian Fusion',
];

export interface ProgressionPreset {
  id: string;
  name: string;
  scaleId: string;
  rootQuarterStep: number;
  bpm: number;
  timeSignature: TimeSignature;
  genre: GenreTag;
  moods: MoodTag[];
  camelotCode: string;
  bars: Omit<ProgressionBar, 'id'>[];
}

export const STARTER_PROGRESSIONS: ProgressionPreset[] = [
  // Persian Traditional & Fusion
  {
    id: 'shur-classic',
    name: 'Shur Classical Cycle',
    scaleId: 'shur',
    rootQuarterStep: 4, // D
    bpm: 86,
    timeSignature: '4/4',
    genre: 'Persian Traditional',
    moods: ['Emotional', 'Calm', 'Mysterious'],
    camelotCode: '7A',
    bars: [
      { chordSymbol: 'Dm', rootQuarterStep: 4, quality: 'min', beats: 4, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'arp-up', degreeLabel: 'i (Ist)' },
      { chordSymbol: 'Gm', rootQuarterStep: 14, quality: 'min', beats: 4, inversion: 1, octaveShift: 0, velocity: 88, pattern: 'arp-up', degreeLabel: 'iv (Shahed)' },
      { chordSymbol: 'Cm', rootQuarterStep: 0, quality: 'min', beats: 4, inversion: 0, octaveShift: 0, velocity: 86, pattern: 'arp-up', degreeLabel: 'vii' },
      { chordSymbol: 'Dsus2', rootQuarterStep: 4, quality: 'sus2', beats: 4, inversion: 0, octaveShift: 0, velocity: 94, pattern: 'block', degreeLabel: 'i (Cadence)' },
    ],
  },
  {
    id: 'esfahan-ballad',
    name: 'Bayat-e Esfahan Poetic Ballad',
    scaleId: 'bayat-e-esfahan',
    rootQuarterStep: 0, // C
    bpm: 78,
    timeSignature: '6/8',
    genre: 'Persian Fusion',
    moods: ['Sad', 'Romantic', 'Emotional'],
    camelotCode: '5A',
    bars: [
      { chordSymbol: 'Cm(add9)', rootQuarterStep: 0, quality: 'madd9', beats: 3, inversion: 0, octaveShift: 0, velocity: 90, pattern: 'persian-6-8', degreeLabel: 'i (Tonic)' },
      { chordSymbol: 'Fm', rootQuarterStep: 10, quality: 'min', beats: 3, inversion: 1, octaveShift: 0, velocity: 86, pattern: 'persian-6-8', degreeLabel: 'iv' },
      { chordSymbol: 'A♭½N', rootQuarterStep: 17, quality: 'neutral', beats: 3, inversion: 0, octaveShift: 0, velocity: 88, pattern: 'persian-6-8', degreeLabel: 'viⁿ (Koron)' },
      { chordSymbol: 'G7', rootQuarterStep: 14, quality: '7', beats: 3, inversion: 1, octaveShift: 0, velocity: 96, pattern: 'persian-6-8', degreeLabel: 'V7 (Leading)' },
    ],
  },
  {
    id: 'homayun-epic',
    name: 'Homayun Dramatic Progression',
    scaleId: 'homayun',
    rootQuarterStep: 14, // G
    bpm: 92,
    timeSignature: '4/4',
    genre: 'Persian Traditional',
    moods: ['Epic', 'Mysterious', 'Tense'],
    camelotCode: '5A',
    bars: [
      { chordSymbol: 'G', rootQuarterStep: 14, quality: 'maj', beats: 4, inversion: 0, octaveShift: 0, velocity: 96, pattern: 'guitar-strum', degreeLabel: 'I (Tonic)' },
      { chordSymbol: 'A♭½(♭½2)', rootQuarterStep: 17, quality: 'koronModal', beats: 4, inversion: 0, octaveShift: 0, velocity: 88, pattern: 'arp-up', degreeLabel: 'iiᵖ (Koron)' },
      { chordSymbol: 'Cm', rootQuarterStep: 0, quality: 'min', beats: 4, inversion: 1, octaveShift: 0, velocity: 90, pattern: 'guitar-strum', degreeLabel: 'iv (Ist)' },
      { chordSymbol: 'Gsus4', rootQuarterStep: 14, quality: 'sus4', beats: 4, inversion: 0, octaveShift: 0, velocity: 95, pattern: 'block', degreeLabel: 'I (Resolve)' },
    ],
  },
  {
    id: 'segah-meditation',
    name: 'Segah Neutral Meditation',
    scaleId: 'segah',
    rootQuarterStep: 7, // E Koron
    bpm: 72,
    timeSignature: '3/4',
    genre: 'Persian Traditional',
    moods: ['Calm', 'Mysterious', 'Sad'],
    camelotCode: '9A',
    bars: [
      { chordSymbol: 'E♭½N', rootQuarterStep: 7, quality: 'neutral', beats: 3, inversion: 0, octaveShift: 0, velocity: 90, pattern: 'arp-up', degreeLabel: 'iⁿ (Tonic)' },
      { chordSymbol: 'Gm', rootQuarterStep: 14, quality: 'min', beats: 3, inversion: 1, octaveShift: 0, velocity: 85, pattern: 'arp-up', degreeLabel: 'iii (Zabol)' },
      { chordSymbol: 'Cm', rootQuarterStep: 0, quality: 'min', beats: 3, inversion: 0, octaveShift: 0, velocity: 88, pattern: 'arp-up', degreeLabel: 'vi (Mokhalef)' },
      { chordSymbol: 'E♭½N7', rootQuarterStep: 7, quality: 'neutral7', beats: 3, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'block', degreeLabel: 'iⁿ7' },
    ],
  },

  // Afro House / Organic House / Deep House / Melodic House / Indie Dance / Techno / Prog / Trance
  {
    id: 'afro-house-dorian',
    name: 'Afro House Sunset Groove',
    scaleId: 'dorian',
    rootQuarterStep: 18, // A
    bpm: 121,
    timeSignature: '4/4',
    genre: 'Afro House',
    moods: ['Energetic', 'Euphoric', 'Mysterious'],
    camelotCode: '8A',
    bars: [
      { chordSymbol: 'Am9', rootQuarterStep: 18, quality: 'm9', beats: 4, inversion: 0, octaveShift: 0, velocity: 96, pattern: 'house-groove', degreeLabel: 'i9' },
      { chordSymbol: 'G/B', rootQuarterStep: 14, bassQuarterStep: 22, quality: 'maj', beats: 4, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'house-groove', degreeLabel: 'VII/3' },
      { chordSymbol: 'Dm7', rootQuarterStep: 4, quality: 'm7', beats: 4, inversion: 1, octaveShift: 0, velocity: 94, pattern: 'house-groove', degreeLabel: 'iv7' },
      { chordSymbol: 'Em7', rootQuarterStep: 8, quality: 'm7', beats: 4, inversion: 1, octaveShift: 0, velocity: 90, pattern: 'house-groove', degreeLabel: 'v7' },
    ],
  },
  {
    id: 'melodic-house-afterlife',
    name: 'Melodic House Skyline',
    scaleId: 'natural-minor',
    rootQuarterStep: 12, // F#
    bpm: 124,
    timeSignature: '4/4',
    genre: 'Melodic House',
    moods: ['Emotional', 'Dark', 'Euphoric'],
    camelotCode: '11A',
    bars: [
      { chordSymbol: 'F♯m(add9)', rootQuarterStep: 12, quality: 'madd9', beats: 4, inversion: 0, octaveShift: 0, velocity: 98, pattern: 'arp-up', degreeLabel: 'i(add9)' },
      { chordSymbol: 'Dmaj7', rootQuarterStep: 4, quality: 'maj7', beats: 4, inversion: 1, octaveShift: 0, velocity: 94, pattern: 'arp-up', degreeLabel: 'VImaj7' },
      { chordSymbol: 'Aadd9', rootQuarterStep: 18, quality: 'add9', beats: 4, inversion: 1, octaveShift: 0, velocity: 95, pattern: 'arp-up', degreeLabel: 'IIIadd9' },
      { chordSymbol: 'E6', rootQuarterStep: 8, quality: '6', beats: 4, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'arp-down', degreeLabel: 'VII6' },
    ],
  },
  {
    id: 'deep-house-velvet',
    name: 'Deep House Late Night',
    scaleId: 'natural-minor',
    rootQuarterStep: 10, // F
    bpm: 120,
    timeSignature: '4/4',
    genre: 'Deep House',
    moods: ['Calm', 'Romantic', 'Mysterious'],
    camelotCode: '4A',
    bars: [
      { chordSymbol: 'Fm9', rootQuarterStep: 10, quality: 'm9', beats: 4, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'house-groove', degreeLabel: 'i9' },
      { chordSymbol: 'D♭maj9', rootQuarterStep: 2, quality: 'maj9', beats: 4, inversion: 1, octaveShift: 0, velocity: 88, pattern: 'house-groove', degreeLabel: 'VImaj9' },
      { chordSymbol: 'B♭m11', rootQuarterStep: 20, quality: 'm11', beats: 4, inversion: 0, octaveShift: 0, velocity: 90, pattern: 'house-groove', degreeLabel: 'iv11' },
      { chordSymbol: 'Cm7', rootQuarterStep: 0, quality: 'm7', beats: 4, inversion: 1, octaveShift: 0, velocity: 86, pattern: 'house-groove', degreeLabel: 'v7' },
    ],
  },
  {
    id: 'organic-house-hijaz',
    name: 'Organic House Desert Mirage',
    scaleId: 'phrygian-dominant',
    rootQuarterStep: 8, // E
    bpm: 118,
    timeSignature: '4/4',
    genre: 'Organic House',
    moods: ['Mysterious', 'Calm', 'Emotional'],
    camelotCode: '9B',
    bars: [
      { chordSymbol: 'Esus2', rootQuarterStep: 8, quality: 'sus2', beats: 4, inversion: 0, octaveShift: 0, velocity: 90, pattern: 'arp-up', degreeLabel: 'Isus2' },
      { chordSymbol: 'Fmaj7', rootQuarterStep: 10, quality: 'maj7', beats: 4, inversion: 1, octaveShift: 0, velocity: 88, pattern: 'arp-up', degreeLabel: 'bIImaj7' },
      { chordSymbol: 'Dm7', rootQuarterStep: 4, quality: 'm7', beats: 4, inversion: 0, octaveShift: 0, velocity: 86, pattern: 'arp-down', degreeLabel: 'bvii7' },
      { chordSymbol: 'E7♭9', rootQuarterStep: 8, quality: '7b9', beats: 4, inversion: 0, octaveShift: 0, velocity: 94, pattern: 'block', degreeLabel: 'I7b9' },
    ],
  },
  {
    id: 'indie-dance-neon',
    name: 'Indie Dance Analog Drive',
    scaleId: 'phrygian',
    rootQuarterStep: 2, // C# / Db
    bpm: 123,
    timeSignature: '4/4',
    genre: 'Indie Dance',
    moods: ['Dark', 'Energetic', 'Tense'],
    camelotCode: '12A',
    bars: [
      { chordSymbol: 'C♯m', rootQuarterStep: 2, quality: 'min', beats: 4, inversion: 0, octaveShift: 0, velocity: 100, pattern: 'house-groove', degreeLabel: 'i' },
      { chordSymbol: 'Dmaj7', rootQuarterStep: 4, quality: 'maj7', beats: 4, inversion: 1, octaveShift: 0, velocity: 95, pattern: 'house-groove', degreeLabel: 'bIImaj7' },
      { chordSymbol: 'Bm7', rootQuarterStep: 22, quality: 'm7', beats: 4, inversion: 0, octaveShift: 0, velocity: 94, pattern: 'house-groove', degreeLabel: 'vii7' },
      { chordSymbol: 'C♯5', rootQuarterStep: 2, quality: '5', beats: 4, inversion: 0, octaveShift: -1, velocity: 104, pattern: 'reng-2-4', degreeLabel: 'i5' },
    ],
  },
  {
    id: 'techno-warehouse',
    name: 'Peak-Time Techno Tension',
    scaleId: 'locrian',
    rootQuarterStep: 14, // G
    bpm: 134,
    timeSignature: '4/4',
    genre: 'Techno',
    moods: ['Dark', 'Tense', 'Energetic'],
    camelotCode: '6A',
    bars: [
      { chordSymbol: 'G5', rootQuarterStep: 14, quality: '5', beats: 4, inversion: 0, octaveShift: -1, velocity: 112, pattern: 'house-groove', degreeLabel: 'i5' },
      { chordSymbol: 'A♭maj7♯11', rootQuarterStep: 16, quality: 'maj7#11', beats: 4, inversion: 0, octaveShift: 0, velocity: 98, pattern: 'house-groove', degreeLabel: 'bIImaj7#11' },
      { chordSymbol: 'G5', rootQuarterStep: 14, quality: '5', beats: 4, inversion: 0, octaveShift: -1, velocity: 110, pattern: 'house-groove', degreeLabel: 'i5' },
      { chordSymbol: 'Fm7♭5', rootQuarterStep: 10, quality: 'm7b5', beats: 4, inversion: 1, octaveShift: 0, velocity: 102, pattern: 'house-groove', degreeLabel: 'viiø7' },
    ],
  },
  {
    id: 'prog-house-lydian',
    name: 'Progressive House Horizon',
    scaleId: 'lydian',
    rootQuarterStep: 10, // F
    bpm: 126,
    timeSignature: '4/4',
    genre: 'Progressive House',
    moods: ['Euphoric', 'Epic', 'Happy'],
    camelotCode: '7B',
    bars: [
      { chordSymbol: 'Fadd9', rootQuarterStep: 10, quality: 'add9', beats: 4, inversion: 0, octaveShift: 0, velocity: 98, pattern: 'house-groove', degreeLabel: 'Iadd9' },
      { chordSymbol: 'G/F', rootQuarterStep: 14, bassQuarterStep: 10, quality: 'maj', beats: 4, inversion: 0, octaveShift: 0, velocity: 95, pattern: 'house-groove', degreeLabel: 'II/I' },
      { chordSymbol: 'Am7', rootQuarterStep: 18, quality: 'm7', beats: 4, inversion: 1, octaveShift: 0, velocity: 94, pattern: 'house-groove', degreeLabel: 'iii7' },
      { chordSymbol: 'Cadd9', rootQuarterStep: 0, quality: 'add9', beats: 4, inversion: 1, octaveShift: 0, velocity: 96, pattern: 'house-groove', degreeLabel: 'Vadd9' },
    ],
  },
  {
    id: 'trance-uplift',
    name: 'Uplifting Trance Anthem',
    scaleId: 'natural-minor',
    rootQuarterStep: 2, // C#m / Dbm
    bpm: 138,
    timeSignature: '4/4',
    genre: 'Trance',
    moods: ['Euphoric', 'Epic', 'Energetic'],
    camelotCode: '12A',
    bars: [
      { chordSymbol: 'C♯m', rootQuarterStep: 2, quality: 'min', beats: 4, inversion: 0, octaveShift: 0, velocity: 102, pattern: 'arp-up', degreeLabel: 'i' },
      { chordSymbol: 'Aadd9', rootQuarterStep: 18, quality: 'add9', beats: 4, inversion: 1, octaveShift: 0, velocity: 100, pattern: 'arp-up', degreeLabel: 'VIadd9' },
      { chordSymbol: 'E', rootQuarterStep: 8, quality: 'maj', beats: 4, inversion: 2, octaveShift: 0, velocity: 104, pattern: 'arp-up', degreeLabel: 'III' },
      { chordSymbol: 'Badd9', rootQuarterStep: 22, quality: 'add9', beats: 4, inversion: 1, octaveShift: 0, velocity: 100, pattern: 'arp-up', degreeLabel: 'VIIadd9' },
    ],
  },
  {
    id: 'pop-golden',
    name: 'Modern Pop Euphoric Hook',
    scaleId: 'major',
    rootQuarterStep: 0, // C
    bpm: 112,
    timeSignature: '4/4',
    genre: 'Pop',
    moods: ['Happy', 'Romantic', 'Energetic'],
    camelotCode: '8B',
    bars: [
      { chordSymbol: 'Cadd9', rootQuarterStep: 0, quality: 'add9', beats: 4, inversion: 0, octaveShift: 0, velocity: 94, pattern: 'guitar-strum', degreeLabel: 'I' },
      { chordSymbol: 'G/B', rootQuarterStep: 14, bassQuarterStep: 22, quality: 'maj', beats: 4, inversion: 0, octaveShift: 0, velocity: 90, pattern: 'guitar-strum', degreeLabel: 'V/7' },
      { chordSymbol: 'Am7', rootQuarterStep: 18, quality: 'm7', beats: 4, inversion: 1, octaveShift: 0, velocity: 92, pattern: 'guitar-strum', degreeLabel: 'vi7' },
      { chordSymbol: 'Fmaj7', rootQuarterStep: 10, quality: 'maj7', beats: 4, inversion: 0, octaveShift: 0, velocity: 94, pattern: 'guitar-strum', degreeLabel: 'IVmaj7' },
    ],
  },
  {
    id: 'jazz-ii-v-i',
    name: 'Jazz Neo-Soul ii–V–I–VI',
    scaleId: 'dorian',
    rootQuarterStep: 4, // D
    bpm: 94,
    timeSignature: '4/4',
    genre: 'Jazz',
    moods: ['Romantic', 'Calm', 'Happy'],
    camelotCode: '8B',
    bars: [
      { chordSymbol: 'Dm9', rootQuarterStep: 4, quality: 'm9', beats: 4, inversion: 0, octaveShift: 0, velocity: 88, pattern: 'block', degreeLabel: 'ii9' },
      { chordSymbol: 'G13', rootQuarterStep: 14, quality: '13', beats: 4, inversion: 1, octaveShift: 0, velocity: 90, pattern: 'block', degreeLabel: 'V13' },
      { chordSymbol: 'Cmaj9', rootQuarterStep: 0, quality: 'maj9', beats: 4, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'block', degreeLabel: 'Imaj9' },
      { chordSymbol: 'A7alt', rootQuarterStep: 18, quality: '7alt', beats: 4, inversion: 1, octaveShift: 0, velocity: 88, pattern: 'block', degreeLabel: 'VI7alt' },
    ],
  },
  {
    id: 'classical-lament',
    name: 'Classical Harmonic Minor Cadence',
    scaleId: 'harmonic-minor',
    rootQuarterStep: 18, // A
    bpm: 76,
    timeSignature: '3/4',
    genre: 'Classical',
    moods: ['Sad', 'Epic', 'Emotional'],
    camelotCode: '8A',
    bars: [
      { chordSymbol: 'Am', rootQuarterStep: 18, quality: 'min', beats: 3, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'arp-up', degreeLabel: 'i' },
      { chordSymbol: 'Dm/F', rootQuarterStep: 4, bassQuarterStep: 10, quality: 'min', beats: 3, inversion: 0, octaveShift: 0, velocity: 88, pattern: 'arp-up', degreeLabel: 'iv6' },
      { chordSymbol: 'E7♭9', rootQuarterStep: 8, quality: '7b9', beats: 3, inversion: 1, octaveShift: 0, velocity: 96, pattern: 'arp-up', degreeLabel: 'V7b9' },
      { chordSymbol: 'Am', rootQuarterStep: 18, quality: 'min', beats: 3, inversion: 0, octaveShift: 0, velocity: 94, pattern: 'block', degreeLabel: 'i' },
    ],
  },
];

export const RHYTHM_PATTERNS: Array<{ id: RhythmPatternId; label: string; description: string }> = [
  { id: 'block', label: 'Block Pad', description: 'Sustained full chord across the bar' },
  { id: 'arp-up', label: 'Arp Ascending', description: '8th-note ascending broken chord' },
  { id: 'arp-down', label: 'Arp Descending', description: '8th-note descending broken chord' },
  { id: 'house-groove', label: 'House Syncopated', description: 'Deep bass + offbeat chord stabs' },
  { id: 'guitar-strum', label: 'Guitar Strum', description: 'Staggered acoustic down/up strum feel' },
  { id: 'persian-6-8', label: 'Persian 6/8', description: 'Classic Iranian Shish-o-Hasht bass + chord pulse' },
  { id: 'reng-2-4', label: 'Reng 2/4', description: 'Energetic Persian dance rhythm' },
];

export function filterProgressions(criteria: {
  mood?: MoodTag | 'All';
  genre?: GenreTag | 'All';
  bpmBand?: 'All' | 'Slow (<95)' | 'Mid (95-119)' | 'Dance (120-128)' | 'Fast (129+)';
  rootQuarterStep?: number | 'All';
  search?: string;
}): ProgressionPreset[] {
  return STARTER_PROGRESSIONS.filter((p) => {
    if (criteria.mood && criteria.mood !== 'All' && !p.moods.includes(criteria.mood)) {
      return false;
    }
    if (criteria.genre && criteria.genre !== 'All' && p.genre !== criteria.genre) {
      return false;
    }
    if (criteria.bpmBand && criteria.bpmBand !== 'All') {
      if (criteria.bpmBand === 'Slow (<95)' && p.bpm >= 95) return false;
      if (criteria.bpmBand === 'Mid (95-119)' && (p.bpm < 95 || p.bpm > 119)) return false;
      if (criteria.bpmBand === 'Dance (120-128)' && (p.bpm < 120 || p.bpm > 128)) return false;
      if (criteria.bpmBand === 'Fast (129+)' && p.bpm < 129) return false;
    }
    if (typeof criteria.rootQuarterStep === 'number' && p.rootQuarterStep !== criteria.rootQuarterStep) {
      return false;
    }
    if (criteria.search && criteria.search.trim().length > 0) {
      const q = criteria.search.trim().toLowerCase();
      const hay = `${p.name} ${p.genre} ${p.moods.join(' ')} ${p.camelotCode}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getDefaultBeatsForTimeSig(sig: TimeSignature): number {
  switch (sig) {
    case '3/4':
      return 3;
    case '6/8':
      return 3;
    case '2/4':
      return 2;
    case '7/8':
      return 3.5;
    case '4/4':
    default:
      return 4;
  }
}

export function compileProgressionToMidiEvents(
  bars: ProgressionBar[],
  tuning: TuningSystem
): MidiNoteEvent[] {
  const events: MidiNoteEvent[] = [];
  let currentTick = 0;

  bars.forEach((bar) => {
    const barTicks = Math.max(MIDI_PPQ / 2, Math.round(bar.beats * MIDI_PPQ));
    const octave = 4 + bar.octaveShift;
    const voiced = buildChordVoicing(
      bar.rootQuarterStep,
      bar.quality,
      tuning,
      octave,
      bar.inversion,
      bar.bassQuarterStep
    );
    if (voiced.length === 0) {
      currentTick += barTicks;
      return;
    }

    const chordLabel = formatChordSymbol(bar.rootQuarterStep, bar.quality, tuning, bar.bassQuarterStep);

    if (bar.pattern === 'block') {
      voiced.forEach((n, idx) => {
        events.push({
          id: `${bar.id}-blk-${idx}-${currentTick}`,
          barId: bar.id,
          midi: n.midi,
          centOffset: n.centOffset,
          startTick: currentTick,
          durationTick: Math.max(120, barTicks - 20),
          velocity: bar.velocity,
          channel: 0,
          noteLabel: `${n.shortName} (${chordLabel})`,
        });
      });
    } else if (bar.pattern === 'arp-up' || bar.pattern === 'arp-down') {
      const seq = bar.pattern === 'arp-up' ? voiced : [...voiced].reverse();
      const stepTick = MIDI_PPQ / 2;
      const steps = Math.max(1, Math.floor(barTicks / stepTick));
      for (let s = 0; s < steps; s++) {
        const note = seq[s % seq.length];
        events.push({
          id: `${bar.id}-arp-${s}-${currentTick}`,
          barId: bar.id,
          midi: note.midi,
          centOffset: note.centOffset,
          startTick: currentTick + s * stepTick,
          durationTick: Math.round(stepTick * 0.92),
          velocity: Math.max(40, Math.min(127, bar.velocity - (s % 2 === 1 ? 10 : 0))),
          channel: 0,
          noteLabel: note.shortName,
        });
      }
    } else if (bar.pattern === 'house-groove') {
      // Bass anchors on 1 & 3; upper chord stabs on 1-and, 2-and, 4
      const sixteenth = MIDI_PPQ / 4;
      const bassNote = voiced[0];
      const upperNotes = voiced.length > 1 ? voiced.slice(1) : voiced;
      const bassHits = [0, MIDI_PPQ * 2].filter((o) => o < barTicks);
      bassHits.forEach((off, bIdx) => {
        events.push({
          id: `${bar.id}-hbass-${bIdx}`,
          barId: bar.id,
          midi: Math.max(32, bassNote.midi - 12),
          centOffset: bassNote.centOffset,
          startTick: currentTick + off,
          durationTick: sixteenth * 5,
          velocity: Math.min(127, bar.velocity + 8),
          channel: 0,
          noteLabel: bassNote.shortName,
        });
      });

      const stabOffsets = [sixteenth * 3, sixteenth * 6, sixteenth * 12, sixteenth * 14].filter(
        (o) => o < barTicks
      );
      stabOffsets.forEach((off, sIdx) => {
        upperNotes.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-hstab-${sIdx}-${nIdx}`,
            barId: bar.id,
            midi: n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + off,
            durationTick: sixteenth * 2,
            velocity: Math.max(48, bar.velocity - (sIdx % 2 === 1 ? 12 : 4)),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      });
    } else if (bar.pattern === 'guitar-strum') {
      const hitOffsets = [0, MIDI_PPQ, Math.round(MIDI_PPQ * 1.5), MIDI_PPQ * 2, Math.round(MIDI_PPQ * 3)].filter(
        (off) => off < barTicks
      );
      hitOffsets.forEach((hitOffset, hIdx) => {
        const nextOffset = hitOffsets[hIdx + 1] ?? barTicks;
        const dur = Math.max(120, nextOffset - hitOffset - 16);
        const upstroke = hIdx % 2 === 1;
        const ordered = upstroke ? [...voiced].reverse() : voiced;
        ordered.forEach((n, nIdx) => {
          const strumTick = hitOffset + nIdx * 14;
          if (strumTick < barTicks) {
            events.push({
              id: `${bar.id}-str-${hIdx}-${nIdx}`,
              barId: bar.id,
              midi: n.midi,
              centOffset: n.centOffset,
              startTick: currentTick + strumTick,
              durationTick: Math.max(90, dur - nIdx * 14),
              velocity: Math.max(45, Math.min(127, bar.velocity - (upstroke ? 12 : 0))),
              channel: 0,
              noteLabel: n.shortName,
            });
          }
        });
      });
    } else if (bar.pattern === 'persian-6-8') {
      const eighth = MIDI_PPQ / 2;
      const pulseOffsets = [0, eighth * 2, eighth * 3, eighth * 4, eighth * 5].filter((o) => o < barTicks);
      pulseOffsets.forEach((off, pIdx) => {
        const isBassHit = pIdx === 0 || pIdx === 2;
        const subset = isBassHit ? [voiced[0]] : voiced;
        subset.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-68-${pIdx}-${nIdx}`,
            barId: bar.id,
            midi: isBassHit ? Math.max(36, n.midi - 12) : n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + off + nIdx * 8,
            durationTick: isBassHit ? eighth * 1.6 : eighth * 0.85,
            velocity: Math.max(45, Math.min(127, isBassHit ? bar.velocity + 6 : bar.velocity - 8)),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      });
    } else if (bar.pattern === 'reng-2-4') {
      const sixteenth = MIDI_PPQ / 4;
      const pattern = [
        { offset: 0, bass: true, dur: sixteenth * 3 },
        { offset: sixteenth * 3, bass: false, dur: sixteenth * 2 },
        { offset: sixteenth * 4, bass: false, dur: sixteenth * 2 },
        { offset: sixteenth * 6, bass: false, dur: sixteenth * 2 },
      ].filter((p) => p.offset < barTicks);

      pattern.forEach((step, sIdx) => {
        const subset = step.bass ? [voiced[0]] : voiced;
        subset.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-reng-${sIdx}-${nIdx}`,
            barId: bar.id,
            midi: step.bass ? Math.max(36, n.midi - 12) : n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + step.offset,
            durationTick: step.dur,
            velocity: Math.max(45, Math.min(127, step.bass ? bar.velocity + 8 : bar.velocity - 6)),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      });
    }

    currentTick += barTicks;
  });

  return events.sort((a, b) => a.startTick - b.startTick || a.midi - b.midi);
}

export function getProgressionTotalTicks(bars: ProgressionBar[]): number {
  return bars.reduce((acc, b) => acc + Math.max(MIDI_PPQ / 2, Math.round(b.beats * MIDI_PPQ)), 0);
}

export function analyzeVoiceLeading(bars: ProgressionBar[], tuning: TuningSystem): Array<{
  fromIndex: number;
  toIndex: number;
  totalQuarterStepMotion: number;
  smoothness: 'Smooth' | 'Moderate' | 'Leap';
}> {
  const transitions: Array<{
    fromIndex: number;
    toIndex: number;
    totalQuarterStepMotion: number;
    smoothness: 'Smooth' | 'Moderate' | 'Leap';
  }> = [];

  for (let i = 0; i < bars.length - 1; i++) {
    const a = buildChordVoicing(
      bars[i].rootQuarterStep,
      bars[i].quality,
      tuning,
      4 + bars[i].octaveShift,
      bars[i].inversion,
      bars[i].bassQuarterStep
    );
    const b = buildChordVoicing(
      bars[i + 1].rootQuarterStep,
      bars[i + 1].quality,
      tuning,
      4 + bars[i + 1].octaveShift,
      bars[i + 1].inversion,
      bars[i + 1].bassQuarterStep
    );
    const len = Math.min(a.length, b.length);
    let motion = 0;
    for (let j = 0; j < len; j++) {
      const pa = a[j].midi * 2 + Math.round(a[j].centOffset / 50);
      const pb = b[j].midi * 2 + Math.round(b[j].centOffset / 50);
      motion += Math.abs(pb - pa);
    }
    const smoothness = motion <= 6 ? 'Smooth' : motion <= 14 ? 'Moderate' : 'Leap';
    transitions.push({ fromIndex: i, toIndex: i + 1, totalQuarterStepMotion: motion, smoothness });
  }
  return transitions;
}
