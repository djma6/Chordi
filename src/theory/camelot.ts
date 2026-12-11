import { getScaleById, resolveScale } from './scales.ts';
import { getQuarterToneMeta, normalizePitchClass12, normalizeQuarterStep } from './tuning.ts';

export type CamelotMode = 'A' | 'B';

export interface CamelotSector {
  camelotNumber: number; // 1..12
  mode: CamelotMode;
  camelotCode: string; // e.g. "8A"
  openKeyCode: string; // e.g. "1m"
  keyName: string; // e.g. "A Minor"
  shortKey: string; // e.g. "Am"
  rootPitchClass12: number; // 0..11
  hueColor: string;
}

export interface HarmonicTransition {
  label: string;
  relationship: string;
  camelotCode: string;
  openKeyCode: string;
  shortKey: string;
  energyDelta: 'Neutral' | 'Smooth' | '+1 Boost' | '-1 Cool' | '+2 Lift' | 'Mood Shift';
}

export interface DastgahCamelotBridge {
  primary: CamelotSector;
  secondaryPivot: CamelotSector | null;
  microtonalNote: string;
  compatibleTargets: HarmonicTransition[];
}

const CAMELOT_MINOR_KEYS: Array<{ num: number; pc: number; name: string; short: string; color: string }> = [
  { num: 1, pc: 8, name: 'A♭ Minor', short: 'A♭m', color: '#14b8a6' },
  { num: 2, pc: 3, name: 'E♭ Minor', short: 'E♭m', color: '#06b6d4' },
  { num: 3, pc: 10, name: 'B♭ Minor', short: 'B♭m', color: '#0ea5e9' },
  { num: 4, pc: 5, name: 'F Minor', short: 'Fm', color: '#3b82f6' },
  { num: 5, pc: 0, name: 'C Minor', short: 'Cm', color: '#6366f1' },
  { num: 6, pc: 7, name: 'G Minor', short: 'Gm', color: '#8b5cf6' },
  { num: 7, pc: 2, name: 'D Minor', short: 'Dm', color: '#a855f7' },
  { num: 8, pc: 9, name: 'A Minor', short: 'Am', color: '#ec4899' },
  { num: 9, pc: 4, name: 'E Minor', short: 'Em', color: '#f43f5e' },
  { num: 10, pc: 11, name: 'B Minor', short: 'Bm', color: '#f97316' },
  { num: 11, pc: 6, name: 'F♯ Minor', short: 'F♯m', color: '#eab308' },
  { num: 12, pc: 1, name: 'C♯ Minor', short: 'C♯m', color: '#84cc16' },
];

const CAMELOT_MAJOR_KEYS: Array<{ num: number; pc: number; name: string; short: string; color: string }> = [
  { num: 1, pc: 11, name: 'B Major', short: 'B', color: '#14b8a6' },
  { num: 2, pc: 6, name: 'F♯ Major', short: 'F♯', color: '#06b6d4' },
  { num: 3, pc: 1, name: 'D♭ Major', short: 'D♭', color: '#0ea5e9' },
  { num: 4, pc: 8, name: 'A♭ Major', short: 'A♭', color: '#3b82f6' },
  { num: 5, pc: 3, name: 'E♭ Major', short: 'E♭', color: '#6366f1' },
  { num: 6, pc: 10, name: 'B♭ Major', short: 'B♭', color: '#8b5cf6' },
  { num: 7, pc: 5, name: 'F Major', short: 'F', color: '#a855f7' },
  { num: 8, pc: 0, name: 'C Major', short: 'C', color: '#ec4899' },
  { num: 9, pc: 7, name: 'G Major', short: 'G', color: '#f43f5e' },
  { num: 10, pc: 2, name: 'D Major', short: 'D', color: '#f97316' },
  { num: 11, pc: 9, name: 'A Major', short: 'A', color: '#eab308' },
  { num: 12, pc: 4, name: 'E Major', short: 'E', color: '#84cc16' },
];

export function camelotToOpenKeyNumber(camelotNumber: number): number {
  return ((camelotNumber - 8 + 12) % 12) + 1;
}

export const CAMELOT_WHEEL_SECTORS: CamelotSector[] = [
  ...CAMELOT_MINOR_KEYS.map((k) => {
    const okNum = camelotToOpenKeyNumber(k.num);
    return {
      camelotNumber: k.num,
      mode: 'A' as const,
      camelotCode: `${k.num}A`,
      openKeyCode: `${okNum}m`,
      keyName: k.name,
      shortKey: k.short,
      rootPitchClass12: k.pc,
      hueColor: k.color,
    };
  }),
  ...CAMELOT_MAJOR_KEYS.map((k) => {
    const okNum = camelotToOpenKeyNumber(k.num);
    return {
      camelotNumber: k.num,
      mode: 'B' as const,
      camelotCode: `${k.num}B`,
      openKeyCode: `${okNum}d`,
      keyName: k.name,
      shortKey: k.short,
      rootPitchClass12: k.pc,
      hueColor: k.color,
    };
  }),
];

export function getCamelotSector(camelotNumber: number, mode: CamelotMode): CamelotSector {
  const norm = ((camelotNumber - 1 + 12) % 12) + 1;
  return (
    CAMELOT_WHEEL_SECTORS.find((s) => s.camelotNumber === norm && s.mode === mode) ??
    CAMELOT_WHEEL_SECTORS[0]
  );
}

export function findCamelotByPitchClass(pitchClass12: number, mode: CamelotMode): CamelotSector {
  const pc = normalizePitchClass12(pitchClass12);
  return (
    CAMELOT_WHEEL_SECTORS.find((s) => s.rootPitchClass12 === pc && s.mode === mode) ??
    CAMELOT_WHEEL_SECTORS[0]
  );
}

export function findCamelotByCode(code: string): CamelotSector | undefined {
  const clean = code.trim().toUpperCase();
  return CAMELOT_WHEEL_SECTORS.find(
    (s) => s.camelotCode === clean || s.openKeyCode.toUpperCase() === clean
  );
}

export function getCompatibleTransitions(sector: CamelotSector): HarmonicTransition[] {
  const n = sector.camelotNumber;
  const m = sector.mode;
  const opp: CamelotMode = m === 'A' ? 'B' : 'A';

  const same = sector;
  const rel = getCamelotSector(n, opp);
  const plus1 = getCamelotSector(n + 1, m);
  const minus1 = getCamelotSector(n - 1, m);
  const plus2 = getCamelotSector(n + 2, m);
  const moodShift = getCamelotSector(m === 'A' ? n + 3 : n - 3, opp);

  return [
    {
      label: 'Same Key Lock',
      relationship: '0 steps · Identical harmonic center',
      camelotCode: same.camelotCode,
      openKeyCode: same.openKeyCode,
      shortKey: same.shortKey,
      energyDelta: 'Neutral',
    },
    {
      label: 'Relative Maj/Min',
      relationship: 'A ↔ B · Shared diatonic pitches',
      camelotCode: rel.camelotCode,
      openKeyCode: rel.openKeyCode,
      shortKey: rel.shortKey,
      energyDelta: 'Smooth',
    },
    {
      label: 'Dominant Lift (+1)',
      relationship: '+5th clockwise · Brightens energy',
      camelotCode: plus1.camelotCode,
      openKeyCode: plus1.openKeyCode,
      shortKey: plus1.shortKey,
      energyDelta: '+1 Boost',
    },
    {
      label: 'Subdominant Drop (-1)',
      relationship: '+4th counter-clockwise · Deepens mood',
      camelotCode: minus1.camelotCode,
      openKeyCode: minus1.openKeyCode,
      shortKey: minus1.shortKey,
      energyDelta: '-1 Cool',
    },
    {
      label: 'Double Step (+2)',
      relationship: '+Whole tone · High-impact lift',
      camelotCode: plus2.camelotCode,
      openKeyCode: plus2.openKeyCode,
      shortKey: plus2.shortKey,
      energyDelta: '+2 Lift',
    },
    {
      label: 'Parallel / Modal Pivot',
      relationship: '±3 diagonal · Parallel minor/major color',
      camelotCode: moodShift.camelotCode,
      openKeyCode: moodShift.openKeyCode,
      shortKey: moodShift.shortKey,
      energyDelta: 'Mood Shift',
    },
  ];
}

/**
 * Bridge a Persian Dastgah / Avaz or Western Scale on any root into Camelot & Open Key coordinates.
 */
export function mapScaleToCamelot(scaleId: string, rootQuarterStep: number): DastgahCamelotBridge {
  const scale = getScaleById(scaleId);
  const normRoot = normalizeQuarterStep(rootQuarterStep);
  const rootMeta = getQuarterToneMeta(normRoot);
  const pc = rootMeta.pitchClass12;

  const resolved = resolveScale(scaleId, normRoot, '24tet-vaziri');
  const thirdQuarter = resolved[2]?.quarterStep24 !== undefined
    ? (resolved[2].quarterStep24 - normRoot + 24) % 24
    : 6;

  const isMajorLike = thirdQuarter >= 8;
  let primary = findCamelotByPitchClass(pc, isMajorLike ? 'B' : 'A');
  let secondaryPivot: CamelotSector | null = null;
  let microtonalNote = '';

  if (scale.id === 'homayun' || scale.id === 'phrygian-dominant') {
    // G Homayun shares pitch gravity with C Minor (4th degree above G = +5 semitones)
    const parentMinorPc = normalizePitchClass12(pc + 5);
    primary = findCamelotByPitchClass(parentMinorPc, 'A');
    secondaryPivot = findCamelotByPitchClass(pc, 'B');
    microtonalNote = `${scale.name} on ${rootMeta.fullName} resolves naturally like the 5th mode of ${primary.shortKey}, with ${resolved[1]?.shortName} as its microtonal inflection.`;
  } else if (scale.id === 'chahargah' || scale.id === 'double-harmonic') {
    primary = findCamelotByPitchClass(pc, 'B');
    secondaryPivot = findCamelotByPitchClass(normalizePitchClass12(pc + 5), 'A');
    microtonalNote = `Symmetric major-3rd architecture around ${rootMeta.fullName}; shares 4th-degree tension with ${secondaryPivot.shortKey} (${secondaryPivot.camelotCode}).`;
  } else if (scale.id === 'segah') {
    primary = findCamelotByPitchClass(pc, 'A');
    secondaryPivot = findCamelotByPitchClass(normalizePitchClass12(pc + 3), 'B');
    microtonalNote = `Segah features a 350¢ Neutral 3rd (${resolved[2]?.shortName}); blends smoothly with ${primary.shortKey} (${primary.camelotCode}) or relative ${secondaryPivot.shortKey} (${secondaryPivot.camelotCode}) when avoiding fixed 12-TET 3rds.`;
  } else if (scale.id === 'shur' || scale.id === 'nava') {
    primary = findCamelotByPitchClass(pc, 'A');
    // 4th degree Shahed pivot (e.g. D Shur -> G minor / F major)
    secondaryPivot = findCamelotByPitchClass(normalizePitchClass12(pc + 3), 'B');
    microtonalNote = `${scale.name} on ${rootMeta.fullName} aligns with ${primary.shortKey} (${primary.camelotCode} / ${primary.openKeyCode}); watch the ${resolved[1]?.shortName} Koron 2nd against Western 12-TET pads.`;
  } else if (scale.id === 'bayat-e-tork' || scale.id === 'mixolydian') {
    primary = findCamelotByPitchClass(pc, 'B');
    secondaryPivot = getCamelotSector(primary.camelotNumber - 1, 'B');
    microtonalNote = `Mixolydian-bright major center on ${rootMeta.fullName} with a ${resolved[6]?.shortName} 7th—smoothly connects to ${secondaryPivot.camelotCode} (${secondaryPivot.shortKey}).`;
  } else if (scale.id === 'bayat-e-esfahan' || scale.id === 'harmonic-minor') {
    primary = findCamelotByPitchClass(pc, 'A');
    secondaryPivot = findCamelotByPitchClass(normalizePitchClass12(pc + 8), 'B');
    microtonalNote = `Minor center (${primary.camelotCode} / ${primary.openKeyCode}) with raised leading tone (${resolved[6]?.shortName}) and ${resolved[5]?.shortName} 6th.`;
  } else {
    secondaryPivot = getCamelotSector(primary.camelotNumber, primary.mode === 'A' ? 'B' : 'A');
    microtonalNote = `Mapped to ${primary.keyName} (${primary.camelotCode} / Open Key ${primary.openKeyCode}).`;
  }

  return {
    primary,
    secondaryPivot,
    microtonalNote,
    compatibleTargets: getCompatibleTransitions(primary),
  };
}
