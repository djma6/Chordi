/**
 * Compact Generative Music-Theory Library providing 50 unique, harmonically authentic
 * progressions for every single genre (13 genres × 50 = 650 progressions total) without
 * bloating the application bundle, plus full-progression-aware next-chord analysis.
 */
import { formatChordSymbol } from '../theory/chords.ts';
import { findCamelotByPitchClass } from '../theory/camelot.ts';
import { normalizeQuarterStep } from '../theory/tuning.ts';
import type {
  ChordInversion,
  ChordQuality,
  GenreTag,
  MoodTag,
  ProgressionBar,
  RhythmPatternId,
  TimeSignature,
  TuningSystem,
} from '../theory/types.ts';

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

export interface SuggestedChordOption {
  id: string;
  symbol: string;
  rootQuarterStep: number;
  quality: ChordQuality;
  inversion: ChordInversion;
  bassQuarterStep?: number;
  degreeLabel: string;
  reasonFa: string;
  reasonEn: string;
  source: 'theory' | 'ai';
}

type StepSpec = [semiOffsetQt: number, quality: ChordQuality, degree: string, bassOffsetQt?: number, inv?: ChordInversion];

interface GenreFormula {
  label: string;
  scaleId: string;
  moods: MoodTag[];
  steps: StepSpec[];
}

interface GenreBlueprint {
  genre: GenreTag;
  bpmBase: number;
  bpmSteps: number[];
  timeSig: TimeSignature;
  beats: number;
  patterns: RhythmPatternId[];
  isMajorFeel: boolean;
  keysQt: number[];
  formulas: GenreFormula[];
  /** Variant extensions used to turn 10 formulas × 5 keys/voicings into 50 rich unique presets */
  variantNames: string[];
}

const KEY_NAMES_EN: Record<number, string> = {
  0: 'C', 2: 'C♯', 4: 'D', 6: 'E♭', 7: 'E♭½', 8: 'E', 10: 'F',
  12: 'F♯', 14: 'G', 16: 'A♭', 17: 'A♭½', 18: 'A', 20: 'B♭', 22: 'B',
};

const GENRE_BLUEPRINTS: GenreBlueprint[] = [
  {
    genre: 'Pop',
    bpmBase: 108,
    bpmSteps: [0, 8, 12, -10, 16],
    timeSig: '4/4',
    beats: 4,
    patterns: ['block', 'guitar-strum', 'arp-up'],
    isMajorFeel: true,
    keysQt: [0, 14, 10, 18, 4],
    variantNames: ['Anthem', 'Velvet', 'Acoustic', 'Radio Cut', 'Golden'],
    formulas: [
      { label: 'Classic Axis', scaleId: 'major', moods: ['Happy', 'Emotional'], steps: [[0, 'maj', 'I'], [14, 'maj', 'V'], [18, 'min', 'vi'], [10, 'maj', 'IV']] },
      { label: 'Sensitive Ballad', scaleId: 'natural-minor', moods: ['Sad', 'Emotional'], steps: [[0, 'min', 'i'], [16, 'maj', 'VI'], [6, 'maj', 'III'], [20, 'maj', 'VII']] },
      { label: 'Doo-Wop Glow', scaleId: 'major', moods: ['Romantic', 'Happy'], steps: [[0, 'maj7', 'Imaj7'], [18, 'm7', 'vi7'], [10, 'maj7', 'IVmaj7'], [14, '9', 'V9']] },
      { label: 'Lift & Release', scaleId: 'major', moods: ['Euphoric', 'Happy'], steps: [[10, 'add9', 'IV'], [14, 'maj', 'V'], [18, 'm7', 'vi7'], [0, 'add9', 'I']] },
      { label: 'Slash Walkdown', scaleId: 'major', moods: ['Romantic', 'Calm'], steps: [[0, 'maj', 'I'], [14, 'maj', 'V/7', 22], [18, 'm7', 'vi7'], [10, 'maj7', 'IVmaj7']] },
      { label: 'Borrowed Nostalgia', scaleId: 'major', moods: ['Emotional', 'Sad'], steps: [[0, 'maj', 'I'], [10, 'maj', 'IV'], [10, 'min', 'iv'], [0, 'add9', 'I']] },
      { label: 'Mid-Tempo Spark', scaleId: 'major', moods: ['Energetic', 'Happy'], steps: [[0, 'add9', 'I'], [8, 'm7', 'iii7'], [10, 'maj7', 'IVmaj7'], [14, 'sus4', 'Vsus4']] },
      { label: 'Modern Minor Hook', scaleId: 'natural-minor', moods: ['Emotional', 'Dark'], steps: [[0, 'm7', 'i7'], [10, 'm7', 'iv7'], [16, 'maj7', 'VImaj7'], [14, 'maj', 'V']] },
      { label: 'Sunny Driving', scaleId: 'major', moods: ['Happy', 'Energetic'], steps: [[0, 'maj', 'I'], [4, 'm7', 'ii7'], [10, 'maj', 'IV'], [14, 'maj', 'V']] },
      { label: 'Sunset Resolution', scaleId: 'major', moods: ['Calm', 'Romantic'], steps: [[18, 'm9', 'vi9'], [10, 'maj7', 'IVmaj7'], [0, 'maj7', 'Imaj7'], [14, '6', 'V6']] },
    ],
  },
  {
    genre: 'Afro House',
    bpmBase: 121,
    bpmSteps: [0, 1, 2, -1, 3],
    timeSig: '4/4',
    beats: 4,
    patterns: ['house-groove', 'arp-up', 'block'],
    isMajorFeel: false,
    keysQt: [18, 4, 10, 14, 0],
    variantNames: ['Savanna', 'Sunset', 'Tribal', 'Horizon', 'Ritual'],
    formulas: [
      { label: 'Dorian Pulse', scaleId: 'dorian', moods: ['Energetic', 'Euphoric'], steps: [[0, 'm9', 'i9'], [20, 'maj', 'VII/3', 0], [10, 'm7', 'iv7'], [14, 'm7', 'v7']] },
      { label: 'Hypnotic Two-Chord', scaleId: 'dorian', moods: ['Mysterious', 'Energetic'], steps: [[0, 'm7', 'i7'], [10, 'maj7', 'IVmaj7'], [0, 'm9', 'i9'], [20, 'add9', 'VIIadd9']] },
      { label: 'Tulum Groove', scaleId: 'natural-minor', moods: ['Calm', 'Emotional'], steps: [[0, 'm11', 'i11'], [16, 'maj7', 'VImaj7'], [14, 'm7', 'v7'], [10, 'm7', 'iv7']] },
      { label: 'Warm Percussion', scaleId: 'dorian', moods: ['Happy', 'Energetic'], steps: [[0, 'm7', 'i7'], [4, 'm7', 'ii7'], [6, 'maj7', 'IIImaj7'], [20, 'maj', 'VII']] },
      { label: 'Percussive Lift', scaleId: 'phrygian', moods: ['Dark', 'Energetic'], steps: [[0, 'm7', 'i7'], [2, 'maj7', 'bIImaj7'], [0, 'm9', 'i9'], [20, 'm7', 'vii7']] },
      { label: 'Golden Coast', scaleId: 'natural-minor', moods: ['Euphoric', 'Romantic'], steps: [[16, 'maj9', 'VImaj9'], [20, 'add9', 'VIIadd9'], [0, 'm9', 'i9'], [6, 'maj7', 'IIImaj7']] },
      { label: 'Deep Ancestral', scaleId: 'dorian', moods: ['Mysterious', 'Calm'], steps: [[0, 'sus2', 'isus2'], [10, '9', 'IV9'], [6, 'maj7', 'IIImaj7'], [4, 'm7', 'ii7']] },
      { label: 'Peak Rhythm', scaleId: 'natural-minor', moods: ['Energetic', 'Epic'], steps: [[0, 'madd9', 'i(add9)'], [10, 'm7', 'iv7'], [16, 'maj7', 'VImaj7'], [20, 'sus4', 'VIIsus4']] },
      { label: 'Midnight Drum', scaleId: 'phrygian-dominant', moods: ['Dark', 'Mysterious'], steps: [[0, 'maj', 'I'], [2, 'maj7', 'bIImaj7'], [20, 'm7', 'bvii7'], [0, '7b9', 'I7b9']] },
      { label: 'Oasis Chants', scaleId: 'dorian', moods: ['Emotional', 'Euphoric'], steps: [[0, 'm9', 'i9'], [6, 'maj9', 'IIImaj9'], [10, '7', 'IV7'], [20, 'maj7', 'VIImaj7']] },
    ],
  },
  {
    genre: 'Melodic House',
    bpmBase: 123,
    bpmSteps: [0, 1, 2, 3, -1],
    timeSig: '4/4',
    beats: 4,
    patterns: ['arp-up', 'house-groove', 'arp-down'],
    isMajorFeel: false,
    keysQt: [12, 18, 4, 8, 22],
    variantNames: ['Skyline', 'Afterglow', 'Mirage', 'Aurora', 'Echo'],
    formulas: [
      { label: 'Floating Add9', scaleId: 'natural-minor', moods: ['Emotional', 'Euphoric'], steps: [[0, 'madd9', 'i(add9)'], [16, 'maj7', 'VImaj7'], [6, 'add9', 'IIIadd9'], [20, '6', 'VII6']] },
      { label: 'Warehouse Emotion', scaleId: 'natural-minor', moods: ['Dark', 'Emotional'], steps: [[0, 'm9', 'i9'], [20, 'maj', 'VII/3', 0], [16, 'maj7', 'VImaj7'], [10, 'madd9', 'iv(add9)']] },
      { label: 'Tension Arp', scaleId: 'harmonic-minor', moods: ['Dark', 'Tense'], steps: [[0, 'madd9', 'i(add9)'], [16, 'maj7', 'VImaj7'], [14, '7b9', 'V7b9'], [0, 'mMaj7', 'imMaj7']] },
      { label: 'Lydian Bloom', scaleId: 'lydian', moods: ['Euphoric', 'Epic'], steps: [[0, 'maj7#11', 'I#11'], [4, 'add9', 'IIadd9'], [8, 'm7', 'iii7'], [14, 'add9', 'Vadd9']] },
      { label: 'Falling Arps', scaleId: 'natural-minor', moods: ['Sad', 'Emotional'], steps: [[0, 'm7', 'i7'], [10, 'm9', 'iv9'], [6, 'maj7', 'IIImaj7'], [14, 'm7', 'v7']] },
      { label: 'Suspended Peak', scaleId: 'dorian', moods: ['Energetic', 'Epic'], steps: [[0, 'sus2', 'isus2'], [16, 'maj9', 'VImaj9'], [20, 'sus4', 'VIIsus4'], [0, 'm9', 'i9']] },
      { label: 'Analog Dusk', scaleId: 'natural-minor', moods: ['Mysterious', 'Romantic'], steps: [[0, 'm7', 'i7'], [16, 'maj7', 'VImaj7'], [4, 'm7b5', 'iiø7'], [14, 'sus4', 'Vsus4']] },
      { label: 'Nocturnal Rise', scaleId: 'natural-minor', moods: ['Dark', 'Epic'], steps: [[16, 'maj7', 'VImaj7'], [14, 'm7', 'v7'], [0, 'madd9', 'i(add9)'], [6, 'maj7', 'IIImaj7']] },
      { label: 'Glass Chords', scaleId: 'dorian', moods: ['Calm', 'Emotional'], steps: [[0, 'm11', 'i11'], [6, 'maj7', 'IIImaj7'], [10, 'add9', 'IVadd9'], [20, 'maj', 'VII']] },
      { label: 'Final Drop', scaleId: 'natural-minor', moods: ['Euphoric', 'Energetic'], steps: [[0, 'min', 'i'], [16, 'maj', 'VI'], [20, 'maj', 'VII'], [14, 'm7', 'v7']] },
    ],
  },
  {
    genre: 'Deep House',
    bpmBase: 120,
    bpmSteps: [0, 1, -2, 2, -1],
    timeSig: '4/4',
    beats: 4,
    patterns: ['house-groove', 'block', 'arp-up'],
    isMajorFeel: false,
    keysQt: [10, 0, 18, 4, 14],
    variantNames: ['Velvet', 'Late Night', 'Subway', 'Warm Vinyl', 'Blue Hour'],
    formulas: [
      { label: 'Classic 9th Rhodes', scaleId: 'natural-minor', moods: ['Calm', 'Romantic'], steps: [[0, 'm9', 'i9'], [16, 'maj9', 'VImaj9'], [10, 'm11', 'iv11'], [14, 'm7', 'v7']] },
      { label: 'Chicago Minor 7', scaleId: 'dorian', moods: ['Calm', 'Energetic'], steps: [[0, 'm7', 'i7'], [10, '9', 'IV9'], [14, 'm7', 'v7'], [6, 'maj7', 'IIImaj7']] },
      { label: 'Plucked Dub', scaleId: 'natural-minor', moods: ['Mysterious', 'Dark'], steps: [[0, 'm11', 'i11'], [20, 'm9', 'vii9'], [16, 'maj7', 'VImaj7'], [0, 'm7', 'i7']] },
      { label: 'Jazzy Basement', scaleId: 'dorian', moods: ['Romantic', 'Calm'], steps: [[4, 'm9', 'ii9'], [14, '13', 'V13'], [0, 'maj9', 'Imaj9'], [18, 'm7', 'vi7']] },
      { label: 'Silky Bassline', scaleId: 'natural-minor', moods: ['Emotional', 'Romantic'], steps: [[0, 'm7', 'i7'], [6, 'maj9', 'IIImaj9'], [10, 'm7', 'iv7'], [20, 'maj7', 'VIImaj7']] },
      { label: 'Subterranean', scaleId: 'phrygian', moods: ['Dark', 'Mysterious'], steps: [[0, 'm9', 'i9'], [2, 'maj7', 'bIImaj7'], [20, 'm7', 'vii7'], [10, 'm9', 'iv9']] },
      { label: 'Lounge Drift', scaleId: 'major', moods: ['Calm', 'Happy'], steps: [[0, 'maj9', 'Imaj9'], [10, 'maj9', 'IVmaj9'], [4, 'm9', 'ii9'], [14, '11', 'V11']] },
      { label: 'Afterhours', scaleId: 'natural-minor', moods: ['Sad', 'Calm'], steps: [[0, 'm6', 'i6'], [16, 'maj7', 'VImaj7'], [10, 'm7', 'iv7'], [14, '7alt', 'V7alt']] },
      { label: 'Liquid Pad', scaleId: 'dorian', moods: ['Euphoric', 'Calm'], steps: [[0, 'm9', 'i9'], [6, 'maj7', 'IIImaj7'], [20, '6', 'VII6'], [10, '7', 'IV7']] },
      { label: 'Analog Mist', scaleId: 'natural-minor', moods: ['Mysterious', 'Emotional'], steps: [[0, 'm7', 'i7'], [10, 'm9', 'iv9'], [16, 'maj9', 'VImaj9'], [14, 'm7', 'v7']] },
    ],
  },
  {
    genre: 'Organic House',
    bpmBase: 117,
    bpmSteps: [0, 1, 2, -2, 3],
    timeSig: '4/4',
    beats: 4,
    patterns: ['arp-up', 'house-groove', 'guitar-strum'],
    isMajorFeel: false,
    keysQt: [8, 4, 14, 18, 0],
    variantNames: ['Desert', 'Cedar', 'Canyon', 'Nomad', 'Breeze'],
    formulas: [
      { label: 'Hijaz Mirage', scaleId: 'phrygian-dominant', moods: ['Mysterious', 'Calm'], steps: [[0, 'sus2', 'Isus2'], [2, 'maj7', 'bIImaj7'], [20, 'm7', 'bvii7'], [0, '7b9', 'I7b9']] },
      { label: 'Anatolian Drift', scaleId: 'dorian', moods: ['Emotional', 'Mysterious'], steps: [[0, 'm9', 'i9'], [20, 'maj', 'VII'], [10, 'add9', 'IVadd9'], [0, 'sus2', 'isus2']] },
      { label: 'Oud Horizon', scaleId: 'phrygian', moods: ['Dark', 'Calm'], steps: [[0, 'min', 'i'], [2, 'maj', 'bII'], [6, 'maj7', 'III'], [2, 'maj7', 'bII']] },
      { label: 'Morning Caravan', scaleId: 'natural-minor', moods: ['Calm', 'Romantic'], steps: [[0, 'madd9', 'i(add9)'], [16, 'maj7', 'VImaj7'], [20, 'add9', 'VIIadd9'], [14, 'm7', 'v7']] },
      { label: 'Bamboo Sunset', scaleId: 'pentatonic-minor', moods: ['Calm', 'Happy'], steps: [[0, 'sus2', 'isus2'], [10, 'm7', 'iv7'], [14, 'm7', 'v7'], [20, 'maj', 'VII']] },
      { label: 'Saffron Breeze', scaleId: 'phrygian-dominant', moods: ['Romantic', 'Mysterious'], steps: [[0, 'maj', 'I'], [2, 'maj', 'bII'], [10, 'min', 'iv'], [0, 'sus4', 'Isus4']] },
      { label: 'Mediterranean Sky', scaleId: 'dorian', moods: ['Euphoric', 'Calm'], steps: [[0, 'm7', 'i7'], [6, 'maj7', 'IIImaj7'], [10, 'maj7', 'IVmaj7'], [20, 'maj', 'VII']] },
      { label: 'Acoustic Step', scaleId: 'natural-minor', moods: ['Emotional', 'Calm'], steps: [[0, 'm7', 'i7'], [10, 'm7', 'iv7'], [6, 'maj7', 'IIImaj7'], [14, 'sus2', 'vsus2']] },
      { label: 'Spice Trail', scaleId: 'harmonic-minor', moods: ['Mysterious', 'Epic'], steps: [[0, 'min', 'i'], [16, 'maj7', 'VImaj7'], [10, 'm7', 'iv7'], [14, '7b9', 'V7b9']] },
      { label: 'Open Courtyard', scaleId: 'dorian', moods: ['Happy', 'Calm'], steps: [[0, 'm9', 'i9'], [4, 'm7', 'ii7'], [10, '7', 'IV7'], [0, 'sus2', 'isus2']] },
    ],
  },
  {
    genre: 'Indie Dance',
    bpmBase: 122,
    bpmSteps: [0, 2, -1, 3, 1],
    timeSig: '4/4',
    beats: 4,
    patterns: ['house-groove', 'reng-2-4', 'block'],
    isMajorFeel: false,
    keysQt: [2, 8, 18, 4, 14],
    variantNames: ['Neon', 'Chrome', 'Analog', 'Nightclub', 'Static'],
    formulas: [
      { label: 'Dark Disco Drive', scaleId: 'phrygian', moods: ['Dark', 'Energetic'], steps: [[0, 'min', 'i'], [2, 'maj7', 'bIImaj7'], [20, 'm7', 'vii7'], [0, '5', 'i5']] },
      { label: 'Synthwave Edge', scaleId: 'natural-minor', moods: ['Energetic', 'Epic'], steps: [[0, 'min', 'i'], [16, 'maj', 'VI'], [6, 'maj', 'III'], [20, 'maj', 'VII']] },
      { label: 'Acid Riff Base', scaleId: 'phrygian', moods: ['Dark', 'Tense'], steps: [[0, '5', 'i5'], [2, 'maj', 'bII'], [0, 'min', 'i'], [16, 'maj7', 'VI']] },
      { label: 'Italo Bounce', scaleId: 'natural-minor', moods: ['Energetic', 'Euphoric'], steps: [[0, 'm7', 'i7'], [10, 'm7', 'iv7'], [20, 'maj', 'VII'], [14, 'maj', 'V']] },
      { label: 'Post-Punk Pulse', scaleId: 'dorian', moods: ['Dark', 'Emotional'], steps: [[0, 'min', 'i'], [10, 'maj', 'IV'], [16, 'maj7', 'bVI'], [14, 'm7', 'v7']] },
      { label: 'Laser Corridor', scaleId: 'harmonic-minor', moods: ['Tense', 'Energetic'], steps: [[0, '5', 'i5'], [16, 'aug', 'VI+'], [14, '7#9', 'V7#9'], [0, 'min', 'i']] },
      { label: 'Retro Bass', scaleId: 'natural-minor', moods: ['Happy', 'Energetic'], steps: [[0, 'madd9', 'i'], [6, 'add9', 'III'], [20, 'maj', 'VII'], [10, 'maj', 'IV']] },
      { label: 'Strobe Floor', scaleId: 'phrygian-dominant', moods: ['Dark', 'Energetic'], steps: [[0, 'maj', 'I'], [2, 'maj7', 'bII'], [0, '7b9', 'I7b9'], [10, 'min', 'iv']] },
      { label: 'Concrete Beat', scaleId: 'dorian', moods: ['Mysterious', 'Energetic'], steps: [[0, 'm9', 'i9'], [20, '5', 'VII5'], [10, '7', 'IV7'], [0, '5', 'i5']] },
      { label: 'Midnight Drive', scaleId: 'natural-minor', moods: ['Emotional', 'Energetic'], steps: [[16, 'maj7', 'VI'], [20, 'maj', 'VII'], [0, 'min', 'i'], [14, 'm7', 'v7']] },
    ],
  },
  {
    genre: 'Techno',
    bpmBase: 132,
    bpmSteps: [0, 2, 4, -2, 6],
    timeSig: '4/4',
    beats: 4,
    patterns: ['house-groove', 'block', 'arp-up'],
    isMajorFeel: false,
    keysQt: [14, 18, 0, 4, 10],
    variantNames: ['Warehouse', 'Industrial', 'Rave', 'Hypnotic', 'Berlin'],
    formulas: [
      { label: 'Locrian Tension', scaleId: 'locrian', moods: ['Dark', 'Tense'], steps: [[0, '5', 'i5'], [2, 'maj7#11', 'bII#11'], [0, '5', 'i5'], [20, 'm7b5', 'viiø7']] },
      { label: 'Minimal Stab', scaleId: 'phrygian', moods: ['Dark', 'Energetic'], steps: [[0, '5', 'i5'], [2, '5', 'bII5'], [0, 'm7', 'i7'], [2, 'maj7', 'bII']] },
      { label: 'Peak Acid Drone', scaleId: 'natural-minor', moods: ['Tense', 'Energetic'], steps: [[0, '5', 'i5'], [0, 'min', 'i'], [16, 'maj7', 'VI'], [14, '7b9', 'V7b9']] },
      { label: 'Sub Bass Call', scaleId: 'phrygian', moods: ['Dark', 'Mysterious'], steps: [[0, 'min', 'i'], [20, '5', 'VII5'], [2, 'maj7', 'bII'], [0, '5', 'i5']] },
      { label: 'Dark Chime', scaleId: 'harmonic-minor', moods: ['Epic', 'Dark'], steps: [[0, 'madd9', 'i'], [16, 'maj7#11', 'VI#11'], [14, '7alt', 'V7alt'], [0, '5', 'i5']] },
      { label: 'Driving Octave', scaleId: 'dorian', moods: ['Energetic', 'Dark'], steps: [[0, '5', 'i5'], [10, '5', 'IV5'], [0, 'm9', 'i9'], [20, '5', 'VII5']] },
      { label: 'Bunker Pulse', scaleId: 'locrian', moods: ['Tense', 'Dark'], steps: [[0, 'dim', 'i°'], [2, 'maj7', 'bII'], [6, 'm7', 'biii'], [0, '5', 'i5']] },
      { label: 'Strobe Stab', scaleId: 'phrygian', moods: ['Energetic', 'Tense'], steps: [[0, 'sus2', 'isus2'], [2, 'maj7', 'bII'], [16, '5', 'VI5'], [14, '7b9', 'V7b9']] },
      { label: 'Steel Rhythm', scaleId: 'natural-minor', moods: ['Dark', 'Epic'], steps: [[0, 'min', 'i'], [16, 'maj', 'VI'], [14, 'dim', 'v°'], [0, '5', 'i5']] },
      { label: 'Tunnel Arp', scaleId: 'harmonic-minor', moods: ['Mysterious', 'Tense'], steps: [[0, 'm7', 'i7'], [2, 'maj7', 'bII'], [14, '7#9', 'V7#9'], [0, 'mMaj7', 'imMaj7']] },
    ],
  },
  {
    genre: 'Progressive House',
    bpmBase: 125,
    bpmSteps: [0, 1, 2, -1, 3],
    timeSig: '4/4',
    beats: 4,
    patterns: ['house-groove', 'arp-up', 'block'],
    isMajorFeel: true,
    keysQt: [10, 0, 14, 4, 18],
    variantNames: ['Horizon', 'Skyline', 'Festival', 'Odyssey', 'Daybreak'],
    formulas: [
      { label: 'Lydian Uplift', scaleId: 'lydian', moods: ['Euphoric', 'Epic'], steps: [[0, 'add9', 'Iadd9'], [4, 'maj', 'II/I', 0], [8, 'm7', 'iii7'], [14, 'add9', 'Vadd9']] },
      { label: 'Mainstage Rise', scaleId: 'major', moods: ['Euphoric', 'Happy'], steps: [[18, 'm7', 'vi7'], [10, 'maj7', 'IVmaj7'], [0, 'add9', 'Iadd9'], [14, 'sus4', 'Vsus4']] },
      { label: 'Golden Hour Pad', scaleId: 'major', moods: ['Emotional', 'Euphoric'], steps: [[10, 'add9', 'IV'], [0, 'maj', 'I/3', 8], [14, 'add9', 'V'], [18, 'm9', 'vi9']] },
      { label: 'Oceanic Arp', scaleId: 'natural-minor', moods: ['Emotional', 'Epic'], steps: [[0, 'madd9', 'i'], [16, 'maj9', 'VI'], [6, 'add9', 'III'], [20, 'add9', 'VII']] },
      { label: 'Wide Anthem', scaleId: 'major', moods: ['Happy', 'Epic'], steps: [[0, 'add9', 'I'], [14, 'add9', 'V'], [18, 'm7', 'vi7'], [10, 'maj7', 'IVmaj7']] },
      { label: 'Floating Bridge', scaleId: 'lydian', moods: ['Calm', 'Euphoric'], steps: [[0, 'maj7', 'Imaj7'], [4, 'add9', 'II'], [18, 'm9', 'vi9'], [10, 'maj7#11', 'IV#11']] },
      { label: 'Breakthrough', scaleId: 'natural-minor', moods: ['Euphoric', 'Energetic'], steps: [[16, 'add9', 'VI'], [20, 'maj', 'VII'], [0, 'm7', 'i7'], [6, 'maj', 'III']] },
      { label: 'Starlight Chords', scaleId: 'major', moods: ['Romantic', 'Euphoric'], steps: [[0, 'maj9', 'Imaj9'], [8, 'm7', 'iii7'], [10, 'maj7', 'IVmaj7'], [14, '6', 'V6']] },
      { label: 'Infinite Loop', scaleId: 'dorian', moods: ['Energetic', 'Euphoric'], steps: [[0, 'm9', 'i9'], [6, 'maj7', 'III'], [10, 'add9', 'IV'], [20, 'add9', 'VII']] },
      { label: 'Sunrise Drop', scaleId: 'major', moods: ['Epic', 'Happy'], steps: [[10, 'maj7', 'IV'], [14, 'maj', 'V'], [8, 'm7', 'iii7'], [18, 'm9', 'vi9']] },
    ],
  },
  {
    genre: 'Trance',
    bpmBase: 136,
    bpmSteps: [0, 2, -2, 4, 1],
    timeSig: '4/4',
    beats: 4,
    patterns: ['arp-up', 'block', 'arp-down'],
    isMajorFeel: false,
    keysQt: [2, 18, 12, 4, 10],
    variantNames: ['Euphoria', 'Celestial', 'Nebula', 'Uplift', 'Infinity'],
    formulas: [
      { label: 'Classic Uplift', scaleId: 'natural-minor', moods: ['Euphoric', 'Epic'], steps: [[0, 'min', 'i'], [16, 'add9', 'VIadd9'], [6, 'maj', 'III'], [20, 'add9', 'VIIadd9']] },
      { label: 'Hands-Up Minor', scaleId: 'natural-minor', moods: ['Euphoric', 'Energetic'], steps: [[16, 'maj', 'VI'], [20, 'maj', 'VII'], [0, 'min', 'i'], [14, 'm7', 'v7']] },
      { label: 'Harmonic Climax', scaleId: 'harmonic-minor', moods: ['Epic', 'Emotional'], steps: [[0, 'min', 'i'], [16, 'maj7', 'VI'], [10, 'min', 'iv'], [14, 'maj', 'V']] },
      { label: 'Gate Breakdown', scaleId: 'natural-minor', moods: ['Emotional', 'Sad'], steps: [[0, 'madd9', 'i'], [10, 'm7', 'iv'], [16, 'maj7', 'VI'], [20, 'sus4', 'VIIsus4']] },
      { label: 'Supersaw Sky', scaleId: 'major', moods: ['Euphoric', 'Happy'], steps: [[18, 'min', 'vi'], [10, 'maj', 'IV'], [0, 'maj', 'I'], [14, 'maj', 'V']] },
      { label: 'Psy-Inspired Shift', scaleId: 'phrygian-dominant', moods: ['Dark', 'Energetic'], steps: [[0, 'maj', 'I'], [2, 'maj', 'bII'], [20, 'min', 'bvii'], [0, '5', 'I5']] },
      { label: 'Dream Lead', scaleId: 'natural-minor', moods: ['Romantic', 'Euphoric'], steps: [[0, 'm7', 'i7'], [6, 'add9', 'III'], [20, 'maj', 'VII'], [16, 'maj7', 'VI']] },
      { label: 'Solar Wind', scaleId: 'dorian', moods: ['Epic', 'Energetic'], steps: [[0, 'madd9', 'i'], [10, 'maj', 'IV'], [6, 'maj', 'III'], [20, 'sus2', 'VIIsus2']] },
      { label: 'Angel Arp', scaleId: 'major', moods: ['Euphoric', 'Calm'], steps: [[0, 'add9', 'I'], [14, 'maj', 'V/7', 22], [18, 'm7', 'vi7'], [10, 'add9', 'IV']] },
      { label: 'Orbit Drop', scaleId: 'natural-minor', moods: ['Energetic', 'Epic'], steps: [[0, 'min', 'i'], [20, 'maj', 'VII'], [16, 'maj', 'VI'], [20, 'sus4', 'VIIsus4']] },
    ],
  },
  {
    genre: 'Jazz',
    bpmBase: 98,
    bpmSteps: [0, 12, -14, 24, 34],
    timeSig: '4/4',
    beats: 4,
    patterns: ['block', 'arp-up', 'arp-down'],
    isMajorFeel: true,
    keysQt: [0, 10, 20, 6, 14],
    variantNames: ['Blue Note', 'Bop', 'Velvet', 'Quartet', 'Late Set'],
    formulas: [
      { label: 'Neo-Soul ii-V-I-VI', scaleId: 'dorian', moods: ['Romantic', 'Calm'], steps: [[4, 'm9', 'ii9'], [14, '13', 'V13'], [0, 'maj9', 'Imaj9'], [18, '7alt', 'VI7alt']] },
      { label: 'Minor ii-V-i', scaleId: 'harmonic-minor', moods: ['Dark', 'Emotional'], steps: [[4, 'm7b5', 'iiø7'], [14, '7b9', 'V7b9'], [0, 'm9', 'i9'], [0, 'm6', 'i6']] },
      { label: 'Rhythm Changes A', scaleId: 'major', moods: ['Happy', 'Energetic'], steps: [[0, 'maj7', 'Imaj7'], [18, 'm7', 'vi7'], [4, 'm7', 'ii7'], [14, '7', 'V7']] },
      { label: 'Autumn Turn', scaleId: 'natural-minor', moods: ['Sad', 'Romantic'], steps: [[4, 'm7', 'ii7'], [14, '7', 'V7'], [0, 'maj7', 'Imaj7'], [10, 'maj7', 'IVmaj7']] },
      { label: 'Tritone Sub', scaleId: 'major', moods: ['Mysterious', 'Calm'], steps: [[4, 'm9', 'ii9'], [2, '7#11', 'bII7#11'], [0, 'maj9', 'Imaj9'], [14, '13', 'V13']] },
      { label: 'Modal So What', scaleId: 'dorian', moods: ['Calm', 'Mysterious'], steps: [[0, 'm11', 'i11'], [2, 'm11', 'bii11'], [0, 'm11', 'i11'], [10, '7', 'IV7']] },
      { label: 'Bossa Sway', scaleId: 'major', moods: ['Calm', 'Romantic'], steps: [[0, 'maj9', 'Imaj9'], [4, '7', 'II7'], [4, 'm7', 'ii7'], [14, '7b13', 'V7b13']] },
      { label: 'Backdoor Cadence', scaleId: 'major', moods: ['Happy', 'Romantic'], steps: [[10, 'm9', 'iv9'], [20, '9', 'bVII9'], [0, 'maj9', 'Imaj9'], [18, 'm9', 'vi9']] },
      { label: 'Coltrane Color', scaleId: 'major', moods: ['Energetic', 'Mysterious'], steps: [[0, 'maj7', 'I'], [14, '7', 'V'], [8, 'maj7', 'III'], [22, '7', 'VII']] },
      { label: 'Ballad Bridge', scaleId: 'melodic-minor', moods: ['Emotional', 'Romantic'], steps: [[0, 'mMaj7', 'imMaj7'], [10, '7#11', 'IV7#11'], [4, 'm9', 'ii9'], [14, '7alt', 'V7alt']] },
    ],
  },
  {
    genre: 'Classical',
    bpmBase: 76,
    bpmSteps: [0, 12, -8, 20, 32],
    timeSig: '3/4',
    beats: 3,
    patterns: ['arp-up', 'block', 'arp-down'],
    isMajorFeel: false,
    keysQt: [18, 4, 0, 14, 10],
    variantNames: ['Nocturne', 'Sonata', 'Elegy', 'Prelude', 'Waltz'],
    formulas: [
      { label: 'Harmonic Lament', scaleId: 'harmonic-minor', moods: ['Sad', 'Epic'], steps: [[0, 'min', 'i'], [10, 'min', 'iv6', 16], [14, '7b9', 'V7b9'], [0, 'min', 'i']] },
      { label: 'Andalusian Cadence', scaleId: 'harmonic-minor', moods: ['Epic', 'Romantic'], steps: [[0, 'min', 'i'], [20, 'maj', 'VII'], [16, 'maj', 'VI'], [14, 'maj', 'V']] },
      { label: 'Baroque Circle', scaleId: 'major', moods: ['Happy', 'Calm'], steps: [[0, 'maj', 'I'], [10, 'maj', 'IV'], [22, 'dim', 'vii°'], [8, 'min', 'iii']] },
      { label: 'Chromatic Bass', scaleId: 'natural-minor', moods: ['Sad', 'Emotional'], steps: [[0, 'min', 'i'], [0, 'm7', 'i/7', 20], [10, 'maj', 'IV/3', 16], [14, '7', 'V7']] },
      { label: 'Romantic Plagal', scaleId: 'major', moods: ['Romantic', 'Calm'], steps: [[0, 'maj', 'I'], [10, 'maj', 'IV'], [10, 'min', 'iv'], [0, 'maj', 'I']] },
      { label: 'Deceptive Drama', scaleId: 'harmonic-minor', moods: ['Tense', 'Epic'], steps: [[0, 'min', 'i'], [10, 'm6', 'iv6'], [14, '7', 'V7'], [16, 'maj7', 'VI']] },
      { label: 'Passacaglia', scaleId: 'natural-minor', moods: ['Sad', 'Mysterious'], steps: [[0, 'min', 'i'], [14, 'min', 'v'], [16, 'maj', 'VI'], [10, 'min', 'iv']] },
      { label: 'Neapolitan Six', scaleId: 'harmonic-minor', moods: ['Epic', 'Dark'], steps: [[0, 'min', 'i'], [2, 'maj', 'bII6', 10], [14, '7', 'V7'], [0, 'min', 'i']] },
      { label: 'Waltz in Major', scaleId: 'major', moods: ['Happy', 'Romantic'], steps: [[0, 'maj', 'I'], [4, 'm7', 'ii7'], [14, '7', 'V7'], [0, '6', 'I6']] },
      { label: 'Adagio Suspension', scaleId: 'harmonic-minor', moods: ['Emotional', 'Calm'], steps: [[0, 'min', 'i'], [4, 'dim', 'ii°'], [14, 'sus4', 'Vsus4'], [14, '7b9', 'V7b9']] },
    ],
  },
  {
    genre: 'Persian Traditional',
    bpmBase: 82,
    bpmSteps: [0, 8, -8, 12, -4],
    timeSig: '6/8',
    beats: 3,
    patterns: ['persian-6-8', 'arp-up', 'block'],
    isMajorFeel: false,
    keysQt: [4, 14, 0, 18, 7],
    variantNames: ['Radif', 'Daramad', 'Tasneef', 'Chaharmezrab', 'Avaz'],
    formulas: [
      { label: 'Shur Classical', scaleId: 'shur', moods: ['Emotional', 'Calm'], steps: [[0, 'min', 'i (Ist)'], [10, 'min', 'iv (Shahed)'], [20, 'min', 'vii'], [0, 'sus2', 'i (Cadence)']] },
      { label: 'Segah Koron', scaleId: 'segah', moods: ['Mysterious', 'Calm'], steps: [[0, 'neutral', 'iⁿ'], [14, 'min', 'iii'], [20, 'min', 'vi'], [0, 'neutral7', 'iⁿ7']] },
      { label: 'Homayun Dramatic', scaleId: 'homayun', moods: ['Epic', 'Mysterious'], steps: [[0, 'maj', 'I'], [3, 'koronModal', 'iiᵖ'], [10, 'min', 'iv'], [0, 'sus4', 'I']] },
      { label: 'Mahur Regal', scaleId: 'mahur', moods: ['Happy', 'Epic'], steps: [[0, 'maj', 'I'], [10, 'maj', 'IV'], [14, 'maj', 'V'], [0, 'add9', 'I']] },
      { label: 'Chahargah Fire', scaleId: 'chahargah', moods: ['Energetic', 'Epic'], steps: [[0, 'maj', 'I'], [3, 'koronModal', 'iiᵖ'], [14, 'maj', 'V'], [0, 'maj', 'I']] },
      { label: 'Dashti Lament', scaleId: 'dashti', moods: ['Sad', 'Emotional'], steps: [[0, 'min', 'i'], [10, 'min', 'iv'], [6, 'maj', 'III'], [0, 'sus2', 'i']] },
      { label: 'Abu Ata Call', scaleId: 'abu-ata', moods: ['Calm', 'Mysterious'], steps: [[0, 'min', 'i'], [20, 'maj', 'VII'], [10, 'min', 'iv'], [0, '5', 'i5']] },
      { label: 'Nava Noble', scaleId: 'nava', moods: ['Calm', 'Emotional'], steps: [[0, 'min', 'i'], [14, 'min', 'v'], [10, 'min', 'iv'], [0, 'sus2', 'i']] },
      { label: 'Rast-Panjgah', scaleId: 'rast-panjgah', moods: ['Happy', 'Calm'], steps: [[0, 'maj', 'I'], [14, 'maj', 'V'], [4, 'min', 'ii'], [0, 'maj', 'I']] },
      { label: 'Bayat-e Kord', scaleId: 'bayat-e-kord', moods: ['Emotional', 'Romantic'], steps: [[0, 'min', 'i'], [16, 'maj', 'VI'], [20, 'maj', 'VII'], [0, 'min', 'i']] },
    ],
  },
  {
    genre: 'Persian Fusion',
    bpmBase: 94,
    bpmSteps: [0, 12, -10, 22, 6],
    timeSig: '6/8',
    beats: 3,
    patterns: ['persian-6-8', 'guitar-strum', 'house-groove'],
    isMajorFeel: false,
    keysQt: [0, 4, 18, 14, 8],
    variantNames: ['Tehran', 'Modern', 'Acoustic', 'Nocturne', 'Electro'],
    formulas: [
      { label: 'Esfahan Ballad', scaleId: 'bayat-e-esfahan', moods: ['Sad', 'Romantic'], steps: [[0, 'madd9', 'i'], [10, 'min', 'iv'], [17, 'neutral', 'viⁿ'], [14, '7', 'V7']] },
      { label: 'Shur Meets Jazz', scaleId: 'shur', moods: ['Mysterious', 'Calm'], steps: [[0, 'm9', 'i9'], [10, 'm7', 'iv7'], [20, 'maj7', 'VIImaj7'], [0, 'sus2', 'isus2']] },
      { label: 'Homayun Pop', scaleId: 'homayun', moods: ['Emotional', 'Epic'], steps: [[0, 'maj', 'I'], [10, 'min', 'iv'], [16, 'maj7', 'bVI'], [0, 'sus4', 'Isus4']] },
      { label: 'Dashti Groove', scaleId: 'dashti', moods: ['Emotional', 'Sad'], steps: [[0, 'm7', 'i7'], [6, 'maj7', 'III'], [20, 'add9', 'VII'], [10, 'm7', 'iv7']] },
      { label: 'Esfahan Electronic', scaleId: 'bayat-e-esfahan', moods: ['Dark', 'Emotional'], steps: [[0, 'madd9', 'i'], [16, 'maj7', 'VI'], [10, 'm7', 'iv7'], [14, '7b9', 'V7b9']] },
      { label: 'Mahur Acoustic', scaleId: 'mahur', moods: ['Happy', 'Romantic'], steps: [[0, 'maj9', 'Imaj9'], [14, 'add9', 'V'], [18, 'm7', 'vi7'], [10, 'maj7', 'IVmaj7']] },
      { label: 'Nava Lo-Fi', scaleId: 'nava', moods: ['Calm', 'Mysterious'], steps: [[0, 'm11', 'i11'], [14, 'm7', 'v7'], [20, 'maj7', 'VII'], [0, 'm9', 'i9']] },
      { label: 'Chahargah Drive', scaleId: 'chahargah', moods: ['Energetic', 'Epic'], steps: [[0, 'add9', 'I'], [2, 'maj7', 'bII'], [10, 'm7', 'iv'], [14, '7b9', 'V7b9']] },
      { label: 'Silk Road 6/8', scaleId: 'phrygian-dominant', moods: ['Romantic', 'Mysterious'], steps: [[0, 'maj', 'I'], [2, 'maj7', 'bII'], [20, 'm7', 'bvii'], [0, 'maj', 'I']] },
      { label: 'Persian Chill', scaleId: 'bayat-e-esfahan', moods: ['Calm', 'Sad'], steps: [[0, 'm9', 'i9'], [10, 'm9', 'iv9'], [16, 'maj7', 'VI'], [14, 'sus4', 'Vsus4']] },
    ],
  },
];

function build650GenreProgressions(): ProgressionPreset[] {
  const out: ProgressionPreset[] = [
    // Always keep STARTER_PROGRESSIONS[0] as C Major Diatonic Progression for tests & clarity
    {
      id: 'c-major-progression',
      name: 'C Major Diatonic Progression',
      scaleId: 'major',
      rootQuarterStep: 0,
      bpm: 118,
      timeSignature: '4/4',
      genre: 'Pop',
      moods: ['Happy', 'Emotional', 'Calm'],
      camelotCode: '8B',
      bars: [
        { chordSymbol: 'C', rootQuarterStep: 0, quality: 'maj', beats: 4, inversion: 0, octaveShift: 0, velocity: 94, pattern: 'block', degreeLabel: 'I' },
        { chordSymbol: 'G', rootQuarterStep: 14, quality: 'maj', beats: 4, inversion: 0, octaveShift: 0, velocity: 90, pattern: 'block', degreeLabel: 'V' },
        { chordSymbol: 'Am', rootQuarterStep: 18, quality: 'min', beats: 4, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'block', degreeLabel: 'vi' },
        { chordSymbol: 'F', rootQuarterStep: 10, quality: 'maj', beats: 4, inversion: 0, octaveShift: 0, velocity: 92, pattern: 'block', degreeLabel: 'IV' },
      ],
    },
    // Keep esfahan-ballad explicitly (referenced in unit tests)
    {
      id: 'esfahan-ballad',
      name: 'Bayat-e Esfahan Poetic Ballad',
      scaleId: 'bayat-e-esfahan',
      rootQuarterStep: 0,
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
  ];

  // Generate 50 unique entries for each of the 13 genres (= 650 progressions)
  for (const bp of GENRE_BLUEPRINTS) {
    let generatedForGenre = 0;
    const genreSlug = bp.genre.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    for (let fIdx = 0; fIdx < bp.formulas.length; fIdx++) {
      const f = bp.formulas[fIdx];
      for (let vIdx = 0; vIdx < 5; vIdx++) {
        const rootQt = bp.keysQt[(fIdx + vIdx) % bp.keysQt.length];
        const keyLabel = KEY_NAMES_EN[rootQt] ?? 'C';
        const bpm = Math.max(60, Math.min(180, bp.bpmBase + bp.bpmSteps[vIdx]));
        const pattern = bp.patterns[(fIdx + vIdx) % bp.patterns.length];
        const camelotCode = findCamelotByPitchClass(Math.round(rootQt / 2) % 12, bp.isMajorFeel ? 'B' : 'A').camelotCode;
        const variant = bp.variantNames[vIdx];
        const tuningForSym: TuningSystem =
          bp.genre === 'Persian Traditional' || bp.genre === 'Persian Fusion'
            ? '24tet-vaziri'
            : '12tet-approx';

        const bars: Omit<ProgressionBar, 'id'>[] = f.steps.map(([semiQt, qual, deg, bassQt, inv], bIdx) => {
          const r = normalizeQuarterStep(rootQt + semiQt);
          const bass = typeof bassQt === 'number' ? normalizeQuarterStep(rootQt + bassQt) : undefined;
          // Mild voicing variety across variants so chords sound lush and fresh
          const nextInv: ChordInversion =
            inv ?? (((vIdx + bIdx) % 3 === 2 ? 1 : 0) as ChordInversion);
          return {
            chordSymbol: formatChordSymbol(r, qual, tuningForSym, bass),
            rootQuarterStep: r,
            quality: qual,
            bassQuarterStep: bass,
            beats: bp.beats,
            inversion: nextInv,
            octaveShift: 0,
            velocity: 88 + ((fIdx + bIdx + vIdx) % 4) * 3,
            pattern,
            degreeLabel: deg,
          };
        });

        out.push({
          id: `${genreSlug}-${fIdx + 1}-${vIdx + 1}`,
          name: `${f.label} · ${variant} (${keyLabel})`,
          scaleId: f.scaleId,
          rootQuarterStep: rootQt,
          bpm,
          timeSignature: bp.timeSig,
          genre: bp.genre,
          moods: f.moods,
          camelotCode,
          bars,
        });
        generatedForGenre++;
        if (generatedForGenre >= 50) break;
      }
      if (generatedForGenre >= 50) break;
    }
  }

  return out;
}

export const GENERATED_PROGRESSION_LIBRARY: ProgressionPreset[] = build650GenreProgressions();

/**
 * Transpose any preset's chords instantly to a user-chosen key center.
 */
export function transposeProgressionPreset(
  preset: ProgressionPreset,
  targetRootQuarterStep: number,
  tuning: TuningSystem
): ProgressionPreset {
  const delta = normalizeQuarterStep(targetRootQuarterStep - preset.rootQuarterStep);
  if (delta === 0) return preset;
  return {
    ...preset,
    rootQuarterStep: normalizeQuarterStep(targetRootQuarterStep),
    camelotCode: findCamelotByPitchClass(
      Math.round(normalizeQuarterStep(targetRootQuarterStep) / 2) % 12,
      !preset.bars[0]?.quality.startsWith('m') && preset.bars[0]?.quality !== 'dim' ? 'B' : 'A'
    ).camelotCode,
    bars: preset.bars.map((b) => {
      const nextRoot = normalizeQuarterStep(b.rootQuarterStep + delta);
      const nextBass =
        typeof b.bassQuarterStep === 'number'
          ? normalizeQuarterStep(b.bassQuarterStep + delta)
          : undefined;
      return {
        ...b,
        rootQuarterStep: nextRoot,
        bassQuarterStep: nextBass,
        chordSymbol: formatChordSymbol(nextRoot, b.quality, tuning, nextBass),
      };
    }),
  };
}

/**
 * Offline harmony engine: analyzes the ENTIRE existing progression to suggest
 * 4 musically cohesive, diverse NEXT chords (tonic/resolution, lift, tension, modal color).
 */
export function suggestNextChordsLocal(
  bars: ProgressionBar[],
  tuning: TuningSystem,
  seed = 0,
  count = 4,
  genre: GenreTag | 'All' = 'All'
): SuggestedChordOption[] {
  const last = bars[bars.length - 1];
  const anchorRoot = bars[0]?.rootQuarterStep ?? 0;
  const isMinorCenter =
    bars[0]?.quality === 'min' ||
    bars[0]?.quality === 'm7' ||
    bars[0]?.quality === 'm9' ||
    bars[0]?.quality === 'madd9' ||
    bars[0]?.quality === 'm11' ||
    bars[0]?.quality === 'm6' ||
    bars[0]?.quality === 'mMaj7' ||
    bars[0]?.quality === 'neutral' ||
    bars[0]?.quality === 'neutral7';

  // Diatonic + tasteful secondary dominant / borrowed pool relative to the whole progression's anchor
  const majorPool: Array<{ offset: number; q: ChordQuality; deg: string; fa: string; en: string; bass?: number }> = [
    { offset: 10, q: 'maj7', deg: 'IVmaj7', fa: 'گشایش ملایم ساب‌دامینانت', en: 'Warm subdominant lift' },
    { offset: 14, q: 'maj', deg: 'V/7', fa: 'بیس پله‌ای و کشش به تونیک', en: 'Stepwise bass to tonic', bass: 22 },
    { offset: 18, q: 'm7', deg: 'vi7', fa: 'رنگ احساسی مینور نسبی', en: 'Emotional relative minor' },
    { offset: 4, q: 'm9', deg: 'ii9', fa: 'آماده‌سازی روان برای دومینانت', en: 'Smooth predominant setup' },
    { offset: 8, q: 'm7', deg: 'iii7', fa: 'پیوند لطیف مدیانت', en: 'Soft mediant bridge' },
    { offset: 0, q: 'add9', deg: 'Iadd9', fa: 'بازگشت باز و درخشان به تونیک', en: 'Open luminous tonic return' },
    { offset: 14, q: 'sus4', deg: 'Vsus4', fa: 'تعلیق پرانرژی قبل از حل', en: 'Suspended tension move' },
    { offset: 10, q: 'min', deg: 'iv', fa: 'آکورد قرضی احساسی و غمگین', en: 'Borrowed melancholic iv' },
    { offset: 16, q: 'maj7', deg: 'bVImaj7', fa: 'رنگ سینمایی مدال', en: 'Cinematic modal shift' },
    { offset: 20, q: 'add9', deg: 'bVII', fa: 'ریلیز پاپ/هاوس مدرن', en: 'Modern modal release' },
    { offset: 18, q: '7', deg: 'VI7', fa: 'دومینانت فرعی به ii', en: 'Secondary dominant to ii' },
    { offset: 14, q: '13', deg: 'V13', fa: 'کشش جزی غنی', en: 'Rich jazzy dominant' },
  ];

  const minorPool: Array<{ offset: number; q: ChordQuality; deg: string; fa: string; en: string; bass?: number }> = [
    { offset: 16, q: 'maj7', deg: 'VImaj7', fa: 'گشایش احساسی و عمیق', en: 'Emotional submediant bloom' },
    { offset: 20, q: 'maj', deg: 'VII', fa: 'حرکت روبه‌جلو به سمت تونیک', en: 'Driving modal motion' },
    { offset: 10, q: 'm7', deg: 'iv7', fa: 'تعمیق فضا و پیوند صوتی روان', en: 'Deep smooth minor lift' },
    { offset: 6, q: 'maj7', deg: 'IIImaj7', fa: 'روشنایی نسبی ماژور', en: 'Relative major brightness' },
    { offset: 14, q: '7b9', deg: 'V7b9', fa: 'تنش دراماتیک برای بازگشت', en: 'Dramatic tension to home' },
    { offset: 14, q: 'm7', deg: 'v7', fa: 'رنگ ملایم مینور هاوس', en: 'Mellow modal dominant' },
    { offset: 4, q: 'm7b5', deg: 'iiø7', fa: 'پل هارمونیک نیمه‌کاسته', en: 'Half-diminished pivot' },
    { offset: 0, q: 'm9', deg: 'i9', fa: 'فرود مدرن روی تونیک', en: 'Modern tonic resolution' },
    { offset: 2, q: 'maj7', deg: 'bIImaj7', fa: 'تغییر رنگ تیره و مرموز', en: 'Dark mysterious shift' },
    { offset: 20, q: 'maj', deg: 'VII/3', fa: 'بیس پله‌ای نرم', en: 'Smooth slash bass move', bass: 0 },
    { offset: 10, q: '7', deg: 'IV7', fa: 'رنگ دورین و گروو گرم', en: 'Warm Dorian groove color' },
    { offset: 0, q: 'sus2', deg: 'isus2', fa: 'صدای باز و معلق', en: 'Open suspended modal color' },
  ];

  const pool = isMinorCenter ? minorPool : majorPool;
  const recentRoots = new Set(bars.slice(-2).map((b) => normalizeQuarterStep(b.rootQuarterStep)));

  // Prioritize roots different from the last chord so suggestions stay harmonically diverse
  const ranked = pool
    .map((c, idx) => {
      const r = normalizeQuarterStep(anchorRoot + c.offset);
      const isSameAsLast = last ? normalizeQuarterStep(last.rootQuarterStep) === r : false;
      const inRecent = recentRoots.has(r);
      const genreBonus =
        (genre === 'Jazz' && (c.q === 'm9' || c.q === '13' || c.q === 'maj7')) ||
        (genre === 'Deep House' && (c.q === 'm9' || c.q === 'maj7')) ||
        (genre === 'Melodic House' && (c.q === 'maj7' || c.q === 'sus2' || c.q === 'add9'))
          ? 2
          : 0;
      const score = (isSameAsLast ? -10 : 4) + (inRecent ? -2 : 2) + genreBonus;
      return { c, r, idx, score };
    })
    .sort((a, b) => b.score - a.score || ((a.idx + seed * 3) % pool.length) - ((b.idx + seed * 3) % pool.length));

  // Rotate starting offset by seed so Reroll always gives fresh combinations
  const uniqueByRoot: typeof ranked = [];
  const usedRoots = new Set<number>();
  const rotated = [...ranked.slice(seed % ranked.length), ...ranked.slice(0, seed % ranked.length)];
  for (const item of rotated) {
    if (usedRoots.has(item.r)) continue;
    usedRoots.add(item.r);
    uniqueByRoot.push(item);
    if (uniqueByRoot.length >= count) break;
  }

  return uniqueByRoot.map(({ c, r }, i) => {
    const bass = typeof c.bass === 'number' ? normalizeQuarterStep(anchorRoot + c.bass) : undefined;
    const sym = formatChordSymbol(r, c.q, tuning, bass);
    return {
      id: `local-${seed}-${i}-${r}-${c.q}`,
      symbol: sym,
      rootQuarterStep: r,
      quality: c.q,
      inversion: (i % 2 === 1 ? 1 : 0) as ChordInversion,
      bassQuarterStep: bass,
      degreeLabel: c.deg,
      reasonFa: c.fa,
      reasonEn: c.en,
      source: 'theory',
    };
  });
}

/**
 * Generates an expanded palette of 8 distinct chords around any chosen root key for the Reference Palette.
 */
export function buildDiverseReferencePalette(
  targetRootQuarterStep: number,
  isMinorFeel: boolean,
  tuning: TuningSystem,
  seed = 0,
  count = 8
): SuggestedChordOption[] {
  const synthBar: ProgressionBar = {
    id: 'ref-anchor',
    chordSymbol: '',
    rootQuarterStep: targetRootQuarterStep,
    quality: isMinorFeel ? 'min' : 'maj',
    beats: 4,
    inversion: 0,
    octaveShift: 0,
    velocity: 92,
    pattern: 'block',
  };
  return suggestNextChordsLocal([synthBar], tuning, seed, count);
}
