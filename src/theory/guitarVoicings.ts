import type { ChordQuality, GuitarTuningId, GuitarTuningSpec, GuitarVoicing, TuningSystem } from './types.ts';
import { CHORD_LIBRARY } from './chords.ts';
import {
  getQuarterToneMeta,
  midiAndCentsToHz,
  normalizePitchClass12,
  normalizeQuarterStep,
  quarterStepToMidiAndCents,
} from './tuning.ts';

export const GUITAR_TUNINGS: Record<GuitarTuningId, GuitarTuningSpec> = {
  standard: {
    id: 'standard',
    name: 'Standard (E A D G B E)',
    openStringsMidi: [40, 45, 50, 55, 59, 64],
    labels: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
    description: 'Standard 6-string guitar tuning for modern accompaniment & fusion.',
  },
  'drop-d': {
    id: 'drop-d',
    name: 'Drop D (D A D G B E)',
    openStringsMidi: [38, 45, 50, 55, 59, 64],
    labels: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'],
    description: 'Deep D bass resonance ideal for Dastgah-e Shur on D.',
  },
  dadgad: {
    id: 'dadgad',
    name: 'DADGAD (D A D G A D)',
    openStringsMidi: [38, 45, 50, 55, 57, 62],
    labels: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'],
    description: 'Open fifth-and-fourth modal drone tuning—exceptionally natural for Persian Dastgahs.',
  },
  'persian-dadgad': {
    id: 'persian-dadgad',
    name: 'Persian Shur Drone (D A D G A D)',
    openStringsMidi: [38, 45, 50, 55, 57, 62],
    labels: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'],
    description: 'Tuned for Shur & Dashti open-string drone resonance.',
  },
  'setar-c': {
    id: 'setar-c',
    name: 'Setar-Inspired (C G C G C D)',
    openStringsMidi: [36, 43, 48, 55, 60, 62],
    labels: ['C2', 'G2', 'C3', 'G3', 'C4', 'D4'],
    description: 'Mirrors Persian Tar/Setar C-G-C open drone intervals across 6 strings.',
  },
};

/**
 * Algorithmic 6-string guitar chord voicing solver.
 * Finds ergonomic fret shapes across frets 0..12 (up to 3 positions),
 * snapping or flagging microtonal Koron/Sori notes with exact cent-bend offsets.
 */
export function solveGuitarVoicings(
  rootQuarterStep: number,
  quality: ChordQuality,
  tuningId: GuitarTuningId = 'standard',
  tuningSystem: TuningSystem = '24tet-vaziri'
): GuitarVoicing[] {
  const tuningSpec = GUITAR_TUNINGS[tuningId];
  const chordDef = CHORD_LIBRARY[quality] ?? CHORD_LIBRARY.min;
  const normRoot = normalizeQuarterStep(rootQuarterStep);

  const targetNotes = chordDef.intervals.map((iv) => {
    const absQ = normalizeQuarterStep(normRoot + iv.quarterSteps);
    const { centOffset } = quarterStepToMidiAndCents(absQ, 4, tuningSystem, iv.cents, normRoot);
    const meta = getQuarterToneMeta(absQ);
    return {
      pc12: meta.pitchClass12,
      centOffset,
      intervalLabel: iv.intervalLabel,
      shortName: meta.shortName,
      persianName: meta.persianName,
      quarterStep24: absQ,
    };
  });

  const rootPc12 = targetNotes[0].pc12;
  const requiredPcs = new Set(targetNotes.map((t) => t.pc12));

  const windows: Array<{ minFret: number; maxFret: number; label: string }> = [
    { minFret: 0, maxFret: 4, label: 'Open / 1st Position' },
    { minFret: 3, maxFret: 7, label: 'Mid Neck (Pos. III–VII)' },
    { minFret: 7, maxFret: 11, label: 'Upper Neck (Pos. VII–XI)' },
  ];

  const results: GuitarVoicing[] = [];

  for (const win of windows) {
    const frets: [number | null, number | null, number | null, number | null, number | null, number | null] = [
      null, null, null, null, null, null,
    ];
    const stringCentOffsets: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    const matchedTargets: Array<typeof targetNotes[number] & { midi: number }> = [];

    // Choose lowest bass string that can play the root cleanly
    let bassStringIdx = -1;
    for (let s = 0; s <= 2; s++) {
      const openMidi = tuningSpec.openStringsMidi[s];
      for (let f = win.minFret; f <= win.maxFret; f++) {
        if (normalizePitchClass12(openMidi + f) === rootPc12) {
          frets[s] = f;
          bassStringIdx = s;
          const t = targetNotes[0];
          stringCentOffsets[s] = tuningSystem === '12tet-approx' ? 0 : t.centOffset;
          matchedTargets.push({ ...t, midi: openMidi + f });
          break;
        }
      }
      if (bassStringIdx !== -1) break;
    }

    if (bassStringIdx === -1) continue;

    const coveredPcs = new Set<number>([rootPc12]);

    // Fill strings above bassStringIdx
    for (let s = bassStringIdx + 1; s < 6; s++) {
      const openMidi = tuningSpec.openStringsMidi[s];
      // Prefer open string if in chord and window starts at 0, otherwise closest fret in window
      let bestFret: number | null = null;
      let bestTarget: typeof targetNotes[number] | null = null;
      let bestScore = -999;

      for (let f = win.minFret === 0 ? 0 : win.minFret; f <= win.maxFret; f++) {
        if (f > 0 && f < win.minFret) continue;
        const pc = normalizePitchClass12(openMidi + f);
        const match = targetNotes.find((t) => t.pc12 === pc);
        if (!match) continue;

        let score = 0;
        if (!coveredPcs.has(pc)) score += 20;
        if (f === 0) score += 6;
        if (f >= win.minFret && f <= win.minFret + 3) score += 4;
        if (score > bestScore) {
          bestScore = score;
          bestFret = f;
          bestTarget = match;
        }
      }

      if (bestFret !== null && bestTarget) {
        frets[s] = bestFret;
        stringCentOffsets[s] = tuningSystem === '12tet-approx' ? 0 : bestTarget.centOffset;
        coveredPcs.add(bestTarget.pc12);
        matchedTargets.push({ ...bestTarget, midi: openMidi + bestFret });
      }
    }

    // Ensure at least 3 sounding strings and essential chord tones covered
    const soundingCount = frets.filter((f) => f !== null).length;
    if (soundingCount >= 3 && coveredPcs.size >= Math.min(3, requiredPcs.size)) {
      const nonZeroFrets = frets.filter((f): f is number => f !== null && f > 0);
      const baseFret = nonZeroFrets.length > 0 && win.minFret > 0 ? Math.min(...nonZeroFrets) : 1;

      const notes = frets
        .map((f, s) => {
          if (f === null) return null;
          const midi = tuningSpec.openStringsMidi[s] + f;
          const pc = normalizePitchClass12(midi);
          const match = targetNotes.find((t) => t.pc12 === pc) ?? targetNotes[0];
          const cent = stringCentOffsets[s];
          return {
            midi,
            centOffset: cent,
            freqHz: midiAndCentsToHz(midi, cent),
            shortName: match.shortName,
            persianName: match.persianName,
            intervalLabel: match.intervalLabel,
            quarterStep24: match.quarterStep24,
          };
        })
        .filter((n): n is NonNullable<typeof n> => n !== null);

      results.push({
        id: `${tuningId}-${normRoot}-${quality}-${win.minFret}`,
        label: win.label,
        tuningId,
        frets,
        stringCentOffsets,
        baseFret,
        notes,
      });
    }
  }

  return results;
}
