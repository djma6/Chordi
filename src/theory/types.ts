/**
 * Core domain types for Chordi's International & Persian Music Theory Engine.
 */

export type TuningSystem =
  | '12tet-approx'
  | '24tet-vaziri'
  | 'traditional-farhat'
  | 'shur'
  | 'dashti'
  | 'segah'
  | 'chahargah'
  | 'homayoun'
  | 'esfahan'
  | 'mahur'
  | 'nava'
  | 'bandari'
  | 'kordi'
  | 'azeri-mugham'
  | 'arabic-rast'
  | 'arabic-bayati'
  | 'arabic-hijaz'
  | 'arabic-saba'
  | 'turkish-53tet'
  | 'just-intonation'
  | 'pythagorean'
  | 'meantone'
  | 'werckmeister-iii'
  | 'kirnberger-iii'
  | 'vallotti'
  | 'verdi-432'
  | 'indian-shruti'
  | 'gamelan-slendro'
  | 'gamelan-pelog'
  | 'harmonic-series'
  | '19tet'
  | '31tet'
  | 'custom';

export type TuningGroup = 'standard' | 'iranian' | 'world' | 'custom';

export type ScaleCategory =
  | 'major-minor'
  | 'church-modes'
  | 'harmonic-melodic-modes'
  | 'jazz-symmetric'
  | 'dastgah'
  | 'avaz'
  | 'arabic-maqam'
  | 'world-exotic';

export type ScaleTreeGroup =
  | 'major'
  | 'minor'
  | 'pentatonic-blues'
  | 'church-modes'
  | 'harmonic-melodic-modes'
  | 'jazz-symmetric'
  | 'iranian'
  | 'arabic'
  | 'world';

export type DegreeRole =
  | 'tonic-ist'
  | 'shahed'
  | 'ist'
  | 'moteghayyer'
  | 'leading'
  | 'degree';

export type AccidentalKind =
  | 'natural'
  | 'sharp'
  | 'flat'
  | 'sori'
  | 'koron';

export interface ScaleDegreeSpec {
  /** Degree index 1..N */
  degree: number;
  /** Offset from root in 24-TET quarter-tones (0..23) */
  quarterStepsFromRoot: number;
  /** Traditional / Acoustic cent offset from root (0..1199) */
  traditionalCents: number;
  /** Functional role in Persian Radif / Western tonality */
  role: DegreeRole;
  /** Human-readable role label */
  roleLabel: string;
  /** Optional Persian / Arabic role term */
  persianRole?: string;
}

export interface GushehHint {
  name: string;
  persianName: string;
  focusDegree: number;
  alterationNote?: string;
  character: string;
}

export interface ScaleDefinition {
  id: string;
  name: string;
  persianName: string;
  category: ScaleCategory;
  treeGroup: ScaleTreeGroup;
  parentDastgah?: string;
  /** Default tonic in quarter-tone steps from C (e.g., D = 4, G = 14, E koron = 7) */
  defaultRootQuarterStep: number;
  /** Human-readable tonic label (e.g. "D", "C♯ / D♭", "E Koron") */
  defaultRootLabel: string;
  /** Scale degrees from root (5, 6, 7, 8, or 12 degrees) */
  degrees: ScaleDegreeSpec[];
  /** Signature interval formula description */
  characteristicInterval: string;
  /** Expressive mood & cultural context */
  mood: string;
  /** Key gusheh modulations (for Dastgah/Avaz) or modal tensions */
  gushehs: GushehHint[];
}

export interface ResolvedScaleDegree {
  degree: number;
  /** 24-TET quarter-tone pitch class 0..23 */
  quarterStep24: number;
  /** Nearest 12-TET pitch class 0..11 */
  pitchClass12: number;
  /** Microtonal cent deviation from the nearest 12-TET semitone */
  centOffsetFrom12Tet: number;
  /** Total cents above root */
  centsFromRoot: number;
  /** Standard note label with enharmonic support e.g. "C♯ / D♭", "E Koron" */
  noteName: string;
  /** Compact symbol e.g. "C♯", "Ep", "B♭" */
  shortName: string;
  /** Persian / solfège note name */
  persianNoteName: string;
  /** Accidental type */
  accidental: AccidentalKind;
  /** Functional role */
  role: DegreeRole;
  roleLabel: string;
  /** Suggested MIDI note in octave 4 */
  midiNote4: number;
  /** Exact Hz in octave 4 under active tuning */
  freqHz4: number;
}

export type ChordCategoryGroup =
  | 'triads'
  | 'seventh'
  | 'ninth-extended'
  | 'altered'
  | 'persian-microtonal';

export type ChordQuality =
  | 'maj'
  | 'min'
  | 'dim'
  | 'aug'
  | 'sus2'
  | 'sus4'
  | '5'
  | 'maj7'
  | 'm7'
  | '7'
  | 'm7b5'
  | 'dim7'
  | 'mMaj7'
  | '6'
  | 'm6'
  | 'add9'
  | 'madd9'
  | 'maj9'
  | 'm9'
  | '9'
  | '11'
  | 'm11'
  | '13'
  | '7alt'
  | '7b9'
  | '7#9'
  | '7#11'
  | '7b13'
  | 'maj7#11'
  | 'neutral'
  | 'neutral7'
  | 'quartal'
  | 'koronModal';

export interface ChordIntervalSpec {
  /** Quarter-tones from chord root (can exceed 24 for 9th/11th/13th) */
  quarterSteps: number;
  /** Acoustic cents from chord root */
  cents: number;
  intervalLabel: string;
}

export interface ChordDefinition {
  quality: ChordQuality;
  category: ChordCategoryGroup;
  symbolSuffix: string;
  name: string;
  persianName: string;
  isMicrotonal: boolean;
  intervals: ChordIntervalSpec[];
  description: string;
}

export interface VoicedNote {
  midi: number;
  centOffset: number;
  freqHz: number;
  shortName: string;
  persianName: string;
  intervalLabel: string;
  quarterStep24: number;
  isRoot?: boolean;
  isBass?: boolean;
}

export interface HarmonizedChord {
  id: string;
  degree: number;
  romanNumeral: string;
  rootQuarterStep: number;
  rootName: string;
  quality: ChordQuality;
  displaySymbol: string;
  qualityName: string;
  isMicrotonal: boolean;
  /** Compatibility classification within the active Scale / Dastgah */
  harmonicFunction: 'Tonic / Ist' | 'Shahed Center' | 'Cadential' | 'Modal Color' | '12-TET Safe';
  /** Notes in octave 3/4 voicing */
  notes: VoicedNote[];
  /** Suggested 12-TET approximation chord symbol for standard fretted instruments */
  approx12TetSymbol?: string;
}

export type GuitarTuningId = 'standard' | 'drop-d' | 'dadgad' | 'persian-dadgad' | 'setar-c';

export interface GuitarTuningSpec {
  id: GuitarTuningId;
  name: string;
  /** MIDI numbers from low string (6th) to high string (1st) */
  openStringsMidi: [number, number, number, number, number, number];
  labels: [string, string, string, string, string, string];
  description: string;
}

export interface GuitarVoicing {
  id: string;
  label: string;
  tuningId: GuitarTuningId;
  /** Fret numbers from string 6 (low) to string 1 (high); null = muted (X), 0 = open */
  frets: [number | null, number | null, number | null, number | null, number | null, number | null];
  /** Microtonal bend/tuning adjustment in cents per string */
  stringCentOffsets: [number, number, number, number, number, number];
  baseFret: number;
  notes: VoicedNote[];
}

export type InstrumentType = 'piano' | 'guitar';

export type RhythmPatternId =
  | 'block'
  | 'arp-up'
  | 'arp-down'
  | 'arp-updown'
  | 'arp-broken'
  | 'piano-ballad'
  | 'house-groove'
  | 'bossa-nova'
  | 'jazz-comp'
  | 'pulsing-8ths'
  | 'trance-gate'
  | 'waltz-3-4'
  | 'guitar-strum'
  | 'persian-6-8'
  | 'reng-2-4'
  | 'chahar-mezrab';

export type TimeSignature = '4/4' | '3/4' | '6/8' | '2/4' | '7/8';

export type ChordInversion = 0 | 1 | 2 | 3;

export type MoodTag =
  | 'Happy'
  | 'Sad'
  | 'Dark'
  | 'Emotional'
  | 'Romantic'
  | 'Energetic'
  | 'Euphoric'
  | 'Calm'
  | 'Mysterious'
  | 'Epic'
  | 'Tense';

export type GenreTag =
  | 'Afro House'
  | 'Melodic House'
  | 'Deep House'
  | 'Organic House'
  | 'Indie Dance'
  | 'Techno'
  | 'Progressive House'
  | 'Trance'
  | 'Pop'
  | 'Jazz'
  | 'Classical'
  | 'Persian Traditional'
  | 'Persian Fusion';

export interface ProgressionBar {
  id: string;
  chordSymbol: string;
  rootQuarterStep: number;
  quality: ChordQuality;
  /** Optional explicit slash-bass note (quarterStep 0..23) */
  bassQuarterStep?: number;
  /** Length in beats */
  beats: number;
  inversion: ChordInversion;
  octaveShift: number;
  velocity: number;
  pattern: RhythmPatternId;
  degreeLabel?: string;
}

export interface MidiNoteEvent {
  id: string;
  barId: string;
  /** Nearest 12-TET MIDI note 0..127 */
  midi: number;
  /** Microtonal deviation from 12-TET in cents (-100..+100) */
  centOffset: number;
  /** Start time in MIDI ticks (480 PPQ) */
  startTick: number;
  /** Duration in MIDI ticks */
  durationTick: number;
  velocity: number;
  channel: number;
  noteLabel: string;
}

export interface SavedSongProject {
  id: string;
  name: string;
  details: string;
  bpm: number;
  swing: number;
  timeSignature: TimeSignature;
  scaleId: string | null;
  rootQuarterStep: number;
  tuning: TuningSystem;
  instrument: InstrumentType;
  bars: ProgressionBar[];
  createdAt: string;
  updatedAt: string;
}

export type AudioDriverMode = 'web-low-latency' | 'asio-desktop' | 'wasapi-exclusive' | 'coreaudio';

export type PianoVoiceMode = 'grand' | 'plucked' | 'electric_warm' | 'pad_infinite';

export interface AudioSettings {
  driverMode: AudioDriverMode;
  bufferSize: 64 | 128 | 256 | 512 | 1024;
  sampleRate: 44100 | 48000 | 96000;
  outputDeviceId: string;
  asioDriverId?: string;
  asioDriverName?: string;
  preferredMidiInputId: string;
  preferredMidiInputName: string;
  pianoVoice?: PianoVoiceMode;
}

export type PracticeLevel = 'beginner' | 'intermediate' | 'pro' | 'super';

export interface PracticeScoreBreakdown {
  level: PracticeLevel;
  totalScore: number; // 0..100
  accuracyScore: number; // 0..30
  speedScore: number; // 0..25
  streakScore: number; // 0..25
  precisionScore: number; // 0..20
  completedChords: number;
  totalChords: number;
  bestStreak: number;
  avgResponseSec: number;
  songTitle: string;
  completedAt: string;
}

