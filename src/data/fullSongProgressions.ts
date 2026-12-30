import type { CompactChordTuple, SongGenre } from './famousSongsDb.ts';

export interface SongSection {
  labelFa: string;
  labelEn: string;
  startIdx: number;
  endIdx: number; // exclusive
}

export interface FullSongChart {
  chords: CompactChordTuple[];
  sections: SongSection[];
}

interface RawSection {
  labelFa: string;
  labelEn: string;
  chords: CompactChordTuple[];
}

function buildChart(rawSections: RawSection[]): FullSongChart {
  const chords: CompactChordTuple[] = [];
  const sections: SongSection[] = [];
  for (const sec of rawSections) {
    if (sec.chords.length === 0) continue;
    const startIdx = chords.length;
    chords.push(...sec.chords);
    sections.push({
      labelFa: sec.labelFa,
      labelEn: sec.labelEn,
      startIdx,
      endIdx: chords.length,
    });
  }
  return { chords, sections };
}

const V = (chords: CompactChordTuple[]): RawSection => ({
  labelFa: 'بخش اول (Verse)',
  labelEn: 'Verse',
  chords,
});
const PC = (chords: CompactChordTuple[]): RawSection => ({
  labelFa: 'پیش‌کر (Pre-Chorus)',
  labelEn: 'Pre-Chorus',
  chords,
});
const CH = (chords: CompactChordTuple[]): RawSection => ({
  labelFa: 'ترجیع‌بند (Chorus)',
  labelEn: 'Chorus',
  chords,
});
const BR = (chords: CompactChordTuple[]): RawSection => ({
  labelFa: 'پل (Bridge)',
  labelEn: 'Bridge',
  chords,
});
const OUT = (chords: CompactChordTuple[]): RawSection => ({
  labelFa: 'پایان (Outro)',
  labelEn: 'Outro',
  chords,
});
const SEC = (labelFa: string, labelEn: string, chords: CompactChordTuple[]): RawSection => ({
  labelFa,
  labelEn,
  chords,
});

/**
 * Hand-authored full multi-section chord charts for iconic Pop, Rock, Jazz,
 * Soul, Electronic, Hip-Hop, Classical, and Persian songs.
 * Pitch classes: C=0 C#=1 D=2 Eb=3 E=4 F=5 F#=6 G=7 Ab=8 A=9 Bb=10 B=11
 */
export const HAND_AUTHORED_FULL_CHARTS: Record<string, FullSongChart> = {
  // ── POP ─────────────────────────────────────────────────────────────────────
  'let-it-be': buildChart([
    V([[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj'], [5, 'maj'], [0, 'maj']]),
    CH([[9, 'min'], [7, 'maj'], [5, 'maj'], [0, 'maj'], [0, 'maj'], [7, 'maj'], [5, 'maj'], [0, 'maj']]),
    OUT([[5, 'maj'], [0, 'maj'], [2, 'min'], [0, 'maj'], [7, 'maj'], [5, 'maj'], [0, 'maj']]),
  ]),
  'someone-like-you': buildChart([
    V([[9, 'maj'], [4, 'maj', 8], [6, 'min'], [2, 'maj'], [9, 'maj'], [4, 'maj', 8], [6, 'min'], [2, 'maj']]),
    PC([[4, 'maj'], [6, 'min'], [2, 'maj'], [4, 'maj'], [6, 'min'], [2, 'maj']]),
    CH([[9, 'maj'], [4, 'maj'], [6, 'min'], [2, 'maj'], [9, 'maj'], [4, 'maj'], [6, 'min'], [2, 'maj']]),
    BR([[4, 'maj'], [6, 'min'], [2, 'maj'], [4, 'maj'], [6, 'min'], [1, 'min'], [2, 'maj'], [4, 'maj']]),
  ]),
  'stay-with-me': buildChart([
    V([[9, 'min'], [5, 'maj'], [0, 'maj'], [0, 'maj'], [9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj']]),
    CH([[9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj'], [0, 'maj']]),
    BR([[9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj'], [0, 'maj']]),
  ]),
  'perfect': buildChart([
    V([[8, 'maj'], [5, 'min'], [1, 'maj'], [3, 'maj'], [8, 'maj'], [5, 'min'], [1, 'maj'], [3, 'maj']]),
    PC([[1, 'maj'], [3, 'maj'], [5, 'min'], [1, 'maj'], [3, 'maj']]),
    CH([[8, 'maj'], [5, 'min'], [1, 'maj'], [3, 'maj'], [8, 'maj'], [5, 'min'], [1, 'maj'], [3, 'maj']]),
    OUT([[5, 'min'], [1, 'maj'], [8, 'maj'], [3, 'maj'], [8, 'maj']]),
  ]),
  'thinking-out-loud': buildChart([
    V([[2, 'maj'], [2, 'maj', 6], [7, 'maj'], [9, 'maj'], [2, 'maj'], [2, 'maj', 6], [7, 'maj'], [9, 'maj']]),
    PC([[4, 'min'], [9, 'maj'], [2, 'maj'], [4, 'min'], [9, 'maj']]),
    CH([[11, 'min'], [9, 'maj'], [7, 'maj'], [2, 'maj', 6], [4, 'min'], [9, 'maj'], [2, 'maj']]),
  ]),
  'shallow': buildChart([
    V([[4, 'min'], [2, 'maj', 6], [7, 'maj'], [0, 'maj'], [7, 'maj'], [2, 'maj']]),
    CH([[9, 'min'], [2, 'maj'], [7, 'maj'], [2, 'maj', 6], [4, 'min'], [9, 'min'], [2, 'maj'], [7, 'maj'], [2, 'maj', 6], [4, 'min']]),
    BR([[11, 'min'], [2, 'maj'], [9, 'maj'], [4, 'min'], [2, 'maj', 6], [7, 'maj']]),
  ]),
  'hello-adele': buildChart([
    V([[5, 'min'], [8, 'maj'], [3, 'maj'], [1, 'maj'], [5, 'min'], [8, 'maj'], [3, 'maj'], [1, 'maj']]),
    PC([[5, 'min'], [3, 'maj'], [0, 'min'], [1, 'maj'], [5, 'min'], [3, 'maj'], [1, 'maj']]),
    CH([[5, 'min'], [1, 'maj'], [8, 'maj'], [3, 'maj'], [5, 'min'], [1, 'maj'], [8, 'maj'], [3, 'maj']]),
    BR([[5, 'min'], [1, 'maj'], [8, 'maj'], [0, 'min'], [1, 'maj'], [3, 'maj']]),
  ]),
  'rolling-in-deep': buildChart([
    V([[0, 'min'], [7, 'maj'], [10, 'maj'], [7, 'maj'], [10, 'maj']]),
    PC([[8, 'maj'], [10, 'maj'], [0, 'min'], [10, 'maj'], [8, 'maj'], [10, 'maj'], [7, 'maj']]),
    CH([[0, 'min'], [10, 'maj'], [8, 'maj'], [10, 'maj'], [0, 'min'], [10, 'maj'], [8, 'maj'], [7, 'maj']]),
  ]),
  'easy-on-me': buildChart([
    V([[5, 'maj'], [2, 'min'], [9, 'min'], [10, 'maj7'], [5, 'maj'], [2, 'min'], [9, 'min'], [10, 'maj7']]),
    CH([[5, 'maj'], [0, 'maj'], [2, 'min'], [10, 'maj7'], [5, 'maj'], [0, 'maj'], [2, 'min'], [10, 'maj']]),
    BR([[10, 'maj'], [5, 'maj'], [0, 'maj'], [2, 'min'], [10, 'maj'], [0, 'maj'], [5, 'maj']]),
  ]),
  'flowers-miley': buildChart([
    V([[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj']]),
    PC([[5, 'maj'], [4, 'min'], [2, 'min'], [4, '7']]),
    CH([[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [5, 'maj'], [4, 'min'], [9, 'min']]),
  ]),
  'set-fire-rain': buildChart([
    V([[2, 'min'], [5, 'maj'], [0, 'maj'], [7, 'min'], [2, 'min'], [5, 'maj'], [0, 'maj'], [10, 'maj']]),
    PC([[10, 'maj'], [0, 'maj'], [2, 'min'], [10, 'maj'], [0, 'maj']]),
    CH([[2, 'min'], [10, 'maj'], [5, 'maj'], [0, 'maj'], [2, 'min'], [10, 'maj'], [5, 'maj'], [0, 'maj']]),
  ]),
  'all-of-me-legend': buildChart([
    V([[5, 'min'], [1, 'maj'], [8, 'maj'], [3, 'maj'], [5, 'min'], [1, 'maj'], [8, 'maj'], [3, 'maj']]),
    PC([[10, 'min'], [8, 'maj'], [3, 'maj'], [10, 'min'], [8, 'maj'], [3, 'maj']]),
    CH([[8, 'maj'], [5, 'min'], [10, 'min'], [1, 'maj'], [3, 'maj'], [8, 'maj'], [5, 'min'], [1, 'maj'], [3, 'maj']]),
  ]),
  'hallelujah': buildChart([
    V([[0, 'maj'], [9, 'min'], [0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj'], [0, 'maj'], [7, 'maj']]),
    PC([[0, 'maj'], [5, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj'], [4, '7'], [9, 'min']]),
    CH([[5, 'maj'], [9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj'], [0, 'maj']]),
  ]),
  'memories-maroon5': buildChart([
    V([[11, 'maj'], [6, 'maj'], [8, 'min'], [3, 'min'], [4, 'maj'], [11, 'maj'], [4, 'maj'], [6, 'maj']]),
    CH([[11, 'maj'], [6, 'maj'], [8, 'min'], [3, 'min'], [4, 'maj'], [11, 'maj'], [4, 'maj'], [6, 'maj']]),
    OUT([[8, 'min'], [4, 'maj'], [11, 'maj'], [6, 'maj'], [11, 'maj']]),
  ]),
  'blank-space': buildChart([
    V([[5, 'maj'], [2, 'min'], [10, 'maj'], [0, 'maj'], [5, 'maj'], [2, 'min'], [10, 'maj'], [0, 'maj']]),
    PC([[2, 'min'], [10, 'maj'], [5, 'maj'], [0, 'maj']]),
    CH([[5, 'maj'], [2, 'min'], [7, 'min'], [10, 'maj'], [0, 'maj'], [5, 'maj']]),
  ]),
  'love-story': buildChart([
    V([[2, 'maj'], [7, 'maj'], [11, 'min'], [9, 'maj'], [2, 'maj'], [7, 'maj'], [11, 'min'], [9, 'maj']]),
    PC([[7, 'maj'], [9, 'maj'], [11, 'min'], [2, 'maj'], [7, 'maj'], [9, 'maj']]),
    CH([[2, 'maj'], [9, 'maj'], [11, 'min'], [7, 'maj'], [2, 'maj'], [9, 'maj'], [11, 'min'], [7, 'maj'], [2, 'maj']]),
  ]),
  'counting-stars': buildChart([
    V([[1, 'min'], [4, 'maj'], [11, 'maj'], [9, 'maj'], [1, 'min'], [4, 'maj'], [11, 'maj'], [9, 'maj']]),
    PC([[4, 'maj'], [11, 'maj'], [9, 'maj'], [4, 'maj'], [11, 'maj'], [9, 'maj']]),
    CH([[1, 'min'], [4, 'maj'], [11, 'maj'], [9, 'maj'], [1, 'min'], [4, 'maj'], [11, 'maj'], [9, 'maj']]),
  ]),
  'take-on-me': buildChart([
    V([[9, 'maj'], [4, 'maj'], [6, 'min'], [2, 'maj'], [9, 'maj'], [4, 'maj'], [6, 'min'], [2, 'maj']]),
    PC([[11, 'min'], [4, 'maj'], [11, 'min'], [4, 'maj'], [9, 'maj'], [6, 'min'], [2, 'maj']]),
    CH([[9, 'maj'], [4, 'maj'], [6, 'min'], [2, 'maj'], [9, 'maj'], [4, 'maj'], [6, 'min'], [2, 'maj']]),
  ]),
  'die-with-smile': buildChart([
    V([[9, 'maj7'], [1, 'm7'], [6, 'm7'], [2, 'maj7'], [9, 'maj7'], [1, 'm7'], [6, 'm7'], [2, 'maj7']]),
    PC([[11, 'm7'], [4, '7'], [9, 'maj7'], [6, 'm7'], [2, 'maj7'], [4, '7']]),
    CH([[9, 'maj7'], [1, 'm7'], [6, 'm7'], [2, 'maj7'], [11, 'm7'], [4, '7'], [9, 'maj7']]),
  ]),

  // ── ROCK ────────────────────────────────────────────────────────────────────
  'hotel-california': buildChart([
    V([[11, 'min'], [6, 'maj'], [9, 'maj'], [4, 'maj'], [7, 'maj'], [2, 'maj'], [4, 'min'], [6, '7']]),
    CH([[7, 'maj'], [2, 'maj'], [6, '7'], [11, 'min'], [7, 'maj'], [2, 'maj'], [4, 'min'], [6, '7']]),
    OUT([[11, 'min'], [6, 'maj'], [9, 'maj'], [4, 'maj'], [7, 'maj'], [2, 'maj'], [4, 'min'], [6, '7'], [11, 'min']]),
  ]),
  'creep': buildChart([
    V([[7, 'maj'], [11, 'maj'], [0, 'maj'], [0, 'min'], [7, 'maj'], [11, 'maj'], [0, 'maj'], [0, 'min']]),
    CH([[7, 'maj'], [11, 'maj'], [0, 'maj'], [0, 'min'], [7, 'maj'], [11, 'maj'], [0, 'maj'], [0, 'min']]),
    OUT([[7, 'maj'], [11, 'maj'], [0, 'maj'], [0, 'min'], [7, 'maj']]),
  ]),
  'karma-police': buildChart([
    V([[9, 'min'], [2, 'maj', 6], [4, 'min'], [7, 'maj'], [9, 'min'], [5, 'maj'], [4, 'min'], [7, 'maj']]),
    CH([[0, 'maj'], [2, 'maj'], [7, 'maj'], [6, 'maj'], [0, 'maj'], [2, 'maj'], [7, 'maj'], [6, 'maj']]),
    BR([[11, 'min'], [2, 'maj'], [7, 'maj'], [2, 'maj'], [7, 'maj'], [2, 'maj'], [4, 'maj']]),
  ]),
  'dont-look-back-anger': buildChart([
    V([[0, 'maj'], [7, 'maj'], [9, 'min'], [4, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj'], [9, 'min']]),
    PC([[5, 'maj'], [5, 'min'], [0, 'maj'], [5, 'maj'], [5, 'min'], [0, 'maj'], [7, 'maj'], [4, 'maj']]),
    CH([[0, 'maj'], [7, 'maj'], [9, 'min'], [4, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj'], [0, 'maj']]),
  ]),
  'wonderwall': buildChart([
    V([[6, 'm7'], [9, 'maj'], [4, 'sus4'], [1, 'sus4'], [6, 'm7'], [9, 'maj'], [4, 'sus4'], [1, 'sus4']]),
    PC([[2, 'maj'], [4, 'maj'], [6, 'm7'], [2, 'maj'], [4, 'maj'], [9, 'maj'], [4, 'maj', 8], [6, 'm7']]),
    CH([[2, 'maj'], [6, 'm7'], [9, 'maj'], [6, 'm7'], [2, 'maj'], [6, 'm7'], [9, 'maj']]),
  ]),
  'stairway-to-heaven': buildChart([
    V([[9, 'min'], [4, 'maj', 8], [0, 'maj', 7], [2, 'maj', 6], [5, 'maj7'], [7, 'maj'], [9, 'min']]),
    PC([[0, 'maj'], [2, 'maj'], [5, 'maj7'], [9, 'min'], [0, 'maj'], [7, 'maj'], [2, 'maj'], [5, 'maj7']]),
    CH([[9, 'min'], [7, 'maj'], [5, 'maj'], [7, 'maj'], [9, 'min'], [7, 'maj'], [5, 'maj'], [9, 'min']]),
  ]),
  'house-rising-sun': buildChart([
    V([[9, 'min'], [0, 'maj'], [2, 'maj'], [5, 'maj'], [9, 'min'], [0, 'maj'], [4, 'maj'], [4, '7']]),
    CH([[9, 'min'], [0, 'maj'], [2, 'maj'], [5, 'maj'], [9, 'min'], [4, '7'], [9, 'min'], [4, '7']]),
  ]),
  'bohemian-rhapsody': buildChart([
    SEC('بخش اول (Ballad)', 'Ballad', [[10, 'maj'], [7, 'min'], [0, 'min'], [5, '7'], [3, 'maj'], [0, 'min'], [5, '7']]),
    SEC('بخش دوم (Mama)', 'Mama Section', [[10, 'maj'], [7, 'min'], [0, 'min'], [5, '7'], [3, 'maj'], [10, 'maj'], [0, 'min'], [5, '7']]),
    SEC('اوج (Resolution)', 'Resolution', [[3, 'maj'], [10, 'maj'], [0, 'min'], [5, 'maj'], [8, 'maj'], [3, 'maj', 7], [5, 'm7'], [10, 'maj']]),
  ]),
  'hey-jude': buildChart([
    V([[5, 'maj'], [0, 'maj'], [0, '7'], [5, 'maj'], [10, 'maj'], [5, 'maj'], [0, 'maj'], [5, 'maj']]),
    BR([[5, '7'], [10, 'maj'], [2, 'min'], [7, 'min'], [0, '7'], [5, 'maj']]),
    OUT([[5, 'maj'], [3, 'maj'], [10, 'maj'], [5, 'maj'], [5, 'maj'], [3, 'maj'], [10, 'maj'], [5, 'maj']]),
  ]),
  'yesterday': buildChart([
    SEC('بخش A', 'A Section', [[5, 'maj'], [4, 'm7'], [9, '7'], [2, 'min'], [2, 'min', 0], [10, 'maj'], [0, '7'], [5, 'maj']]),
    SEC('بخش B (Bridge)', 'Bridge', [[4, 'm7'], [9, '7'], [2, 'min'], [0, 'maj'], [10, 'maj'], [2, 'min'], [7, 'm7'], [0, '7'], [5, 'maj']]),
    OUT([[5, 'maj'], [7, 'maj'], [10, 'maj'], [5, 'maj']]),
  ]),
  'wish-you-were-here': buildChart([
    V([[0, 'maj'], [2, 'maj'], [9, 'min'], [7, 'maj'], [2, 'maj'], [0, 'maj'], [9, 'min'], [7, 'maj']]),
    CH([[0, 'maj'], [2, 'maj'], [9, 'min'], [7, 'maj'], [2, 'maj'], [0, 'maj'], [9, 'min'], [7, 'maj']]),
  ]),
  'comfortably-numb': buildChart([
    V([[11, 'min'], [9, 'maj'], [7, 'maj'], [4, 'min'], [11, 'min'], [9, 'maj'], [7, 'maj'], [4, 'min']]),
    CH([[2, 'maj'], [9, 'maj'], [2, 'maj'], [9, 'maj'], [0, 'maj'], [7, 'maj'], [0, 'maj'], [7, 'maj']]),
  ]),
  'nothing-else-matters': buildChart([
    V([[4, 'min'], [2, 'maj'], [0, 'maj'], [7, 'maj'], [11, '7'], [4, 'min'], [2, 'maj'], [0, 'maj']]),
    CH([[7, 'maj'], [2, 'maj'], [0, 'maj'], [7, 'maj'], [2, 'maj'], [0, 'maj'], [11, '7'], [4, 'min']]),
  ]),
  'basket-case': buildChart([
    V([[3, 'maj'], [10, 'maj'], [0, 'min'], [7, 'min'], [8, 'maj'], [3, 'maj'], [10, 'maj'], [10, 'maj']]),
    CH([[8, 'maj'], [10, 'maj'], [3, 'maj'], [8, 'maj'], [10, 'maj'], [3, 'maj'], [10, 'maj'], [0, 'min']]),
  ]),
  'fix-you': buildChart([
    V([[3, 'maj'], [7, 'min'], [0, 'min'], [10, 'sus4'], [3, 'maj'], [7, 'min'], [0, 'min'], [10, 'sus4']]),
    CH([[8, 'maj'], [10, 'maj'], [3, 'maj'], [8, 'maj'], [10, 'maj'], [3, 'maj'], [7, 'min'], [0, 'min']]),
  ]),
  'scientist': buildChart([
    V([[2, 'm7'], [10, 'maj'], [5, 'maj'], [0, 'sus2'], [2, 'm7'], [10, 'maj'], [5, 'maj'], [0, 'sus2']]),
    CH([[10, 'maj'], [5, 'maj'], [0, 'sus2'], [10, 'maj'], [5, 'maj'], [0, 'sus2'], [2, 'm7'], [10, 'maj'], [5, 'maj']]),
  ]),

  // ── JAZZ STANDARDS (full Real Book forms) ───────────────────────────────────
  'autumn-leaves': buildChart([
    SEC('بخش A1', 'A1', [[9, 'm7'], [2, '7'], [7, 'maj7'], [0, 'maj7'], [6, 'm7b5'], [11, '7'], [4, 'm7']]),
    SEC('بخش A2', 'A2', [[9, 'm7'], [2, '7'], [7, 'maj7'], [0, 'maj7'], [6, 'm7b5'], [11, '7'], [4, 'm7']]),
    SEC('بخش B', 'B', [[6, 'm7b5'], [11, '7'], [4, 'm7'], [9, 'm7'], [2, '7'], [7, 'maj7']]),
    SEC('بخش C (Turnaround)', 'C / Turnaround', [[6, 'm7b5'], [11, '7'], [4, 'm7'], [3, '7'], [2, 'm7'], [1, '7'], [0, 'maj7'], [11, '7'], [4, 'm7']]),
  ]),
  'fly-me-to-the-moon': buildChart([
    SEC('بخش A1', 'A1', [[9, 'm7'], [2, 'm7'], [7, '7'], [0, 'maj7'], [5, 'maj7'], [11, 'm7b5'], [4, '7'], [9, 'm7']]),
    SEC('بخش B', 'B', [[2, 'm7'], [7, '7'], [0, 'maj7'], [9, '7'], [2, 'm7'], [7, '7'], [0, 'maj7'], [4, '7']]),
    SEC('بخش A2 (Ending)', 'A2 / Ending', [[9, 'm7'], [2, 'm7'], [7, '7'], [0, 'maj7'], [5, 'maj7'], [11, 'm7b5'], [4, '7'], [0, 'maj7']]),
  ]),
  'all-of-me': buildChart([
    SEC('بخش A', 'A Section', [[0, 'maj7'], [4, '7'], [9, '7'], [2, 'm7'], [4, '7'], [9, 'm7'], [2, '7'], [7, '7']]),
    SEC('بخش B', 'B Section', [[0, 'maj7'], [4, '7'], [9, '7'], [2, 'm7'], [5, 'maj7'], [5, 'm6'], [0, 'maj7'], [9, '7'], [2, 'm7'], [7, '7'], [0, 'maj7']]),
  ]),
  'blue-bossa': buildChart([
    SEC('بخش A', 'A Section', [[0, 'm7'], [5, 'm7'], [2, 'm7b5'], [7, '7'], [0, 'm7']]),
    SEC('بخش B (Modulation)', 'Modulation (Db)', [[3, 'm7'], [8, '7'], [1, 'maj7'], [2, 'm7b5'], [7, '7'], [0, 'm7'], [7, '7']]),
  ]),
  'giant-steps': buildChart([
    SEC('چرخه اول', 'Cycle 1', [[11, 'maj7'], [2, '7'], [7, 'maj7'], [10, '7'], [3, 'maj7'], [9, 'm7'], [2, '7']]),
    SEC('چرخه دوم', 'Cycle 2', [[7, 'maj7'], [10, '7'], [3, 'maj7'], [6, '7'], [11, 'maj7'], [5, 'm7'], [10, '7']]),
    SEC('چرخه پایان', 'Final Cycle', [[3, 'maj7'], [9, 'm7'], [2, '7'], [7, 'maj7'], [1, 'm7'], [6, '7'], [11, 'maj7']]),
  ]),
  'take-five': buildChart([
    SEC('بخش A', 'A Section', [[3, 'm7'], [10, 'm7'], [3, 'm7'], [10, 'm7'], [3, 'm7'], [10, 'm7'], [3, 'm7'], [10, 'm7']]),
    SEC('بخش B (Bridge)', 'Bridge', [[11, 'maj7'], [4, 'm7b5'], [8, '7'], [1, 'maj7'], [10, 'm7'], [10, '7b9'], [3, 'm7']]),
  ]),
  'misty-garner': buildChart([
    SEC('بخش A', 'A Section', [[3, 'maj9'], [10, 'm7'], [3, '7'], [8, 'maj7'], [8, 'm7'], [1, '7'], [3, 'maj9'], [0, '7b9']]),
    SEC('بخش B (Bridge)', 'Bridge', [[10, 'm7'], [3, '7'], [8, 'maj7'], [9, 'm7'], [2, '7'], [5, 'm7'], [10, '7']]),
    SEC('پایان (Tag)', 'Tag', [[3, 'maj9'], [10, 'm7'], [3, '7'], [8, 'maj7'], [5, 'm7'], [10, '7'], [3, 'maj9']]),
  ]),
  'my-funny-valentine': buildChart([
    SEC('بخش A', 'A Section', [[0, 'min'], [0, 'mMaj7'], [0, 'm7'], [0, 'm6'], [8, 'maj7'], [5, 'm7'], [2, 'm7b5'], [7, '7']]),
    SEC('بخش B', 'B Section', [[3, 'maj7'], [5, 'm7'], [7, 'm7'], [8, 'maj7'], [5, 'm7'], [7, '7'], [0, 'min']]),
  ]),
  'girl-from-ipanema': buildChart([
    SEC('بخش A', 'A Section', [[5, 'maj7'], [7, '7'], [7, 'm7'], [6, '7b9'], [5, 'maj7'], [6, '7b9']]),
    SEC('بخش B (Bridge)', 'Bridge', [[6, 'maj7'], [11, '7'], [6, 'm7'], [2, '7'], [7, 'm7'], [3, '7'], [9, 'm7'], [2, '7b9'], [7, 'm7'], [0, '7']]),
  ]),
  'so-what': buildChart([
    SEC('بخش A (D Dorian)', 'A (D Dorian)', [[2, 'm7'], [2, 'm7'], [2, 'm7'], [2, 'm7'], [2, 'm7'], [2, 'm7'], [2, 'm7'], [2, 'm7']]),
    SEC('بخش B (Eb Dorian)', 'B (Eb Dorian)', [[3, 'm7'], [3, 'm7'], [3, 'm7'], [3, 'm7'], [2, 'm7'], [2, 'm7'], [2, 'm7'], [2, 'm7']]),
  ]),

  // ── SOUL & R&B ──────────────────────────────────────────────────────────────
  'stand-by-me': buildChart([
    V([[0, 'maj'], [0, 'maj'], [9, 'min'], [9, 'min'], [5, 'maj'], [7, 'maj'], [0, 'maj'], [0, 'maj']]),
    CH([[0, 'maj'], [0, 'maj'], [9, 'min'], [9, 'min'], [5, 'maj'], [7, 'maj'], [0, 'maj'], [7, 'maj']]),
  ]),
  'i-will-survive': buildChart([
    V([[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [5, 'maj'], [11, 'm7b5'], [4, 'maj'], [4, '7']]),
    CH([[9, 'm7'], [2, 'm7'], [7, '7'], [0, 'maj7'], [5, 'maj7'], [11, 'm7b5'], [4, 'sus4'], [4, '7']]),
  ]),
  'just-two-of-us': buildChart([
    V([[1, 'maj7'], [0, '7'], [5, 'm7'], [3, 'm7'], [8, '7'], [1, 'maj7'], [0, '7'], [5, 'm7']]),
    CH([[1, 'maj7'], [0, '7'], [5, 'm7'], [8, 'maj', 3], [1, 'maj7'], [0, '7'], [5, 'm7']]),
    BR([[1, 'maj7'], [0, '7'], [11, 'min'], [10, 'min'], [0, '7'], [5, 'm7']]),
  ]),
  'hit-the-road-jack': buildChart([
    V([[9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7'], [9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7']]),
    CH([[9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7'], [9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7']]),
  ]),
  'lean-on-me': buildChart([
    V([[0, 'maj'], [2, 'min'], [4, 'min'], [5, 'maj'], [5, 'maj'], [4, 'min'], [2, 'min'], [0, 'maj']]),
    CH([[0, 'maj'], [2, 'min'], [4, 'min'], [5, 'maj'], [5, 'maj'], [4, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj']]),
  ]),
  'superstition': buildChart([
    V([[3, 'm7'], [3, 'm7'], [3, 'm7'], [3, 'm7']]),
    CH([[10, '7'], [11, '7'], [10, '7'], [9, '7'], [10, '7'], [11, '7'], [10, '7'], [3, 'm7']]),
  ]),

  // ── SYNTH / ELECTRONIC ──────────────────────────────────────────────────────
  'blinding-lights': buildChart([
    V([[5, 'min'], [0, 'min'], [8, 'maj'], [3, 'maj'], [5, 'min'], [0, 'min'], [8, 'maj'], [3, 'maj']]),
    CH([[5, 'min'], [0, 'min'], [8, 'maj'], [3, 'maj'], [5, 'min'], [0, 'min'], [8, 'maj'], [3, 'maj']]),
    OUT([[5, 'min'], [8, 'maj'], [3, 'maj'], [0, 'min'], [5, 'min']]),
  ]),
  'save-your-tears': buildChart([
    V([[0, 'maj'], [9, 'min'], [4, 'min'], [7, 'maj'], [0, 'maj'], [9, 'min'], [4, 'min'], [7, 'maj']]),
    PC([[2, 'min'], [9, 'min'], [5, 'maj'], [7, 'maj']]),
    CH([[0, 'maj'], [9, 'min'], [4, 'min'], [7, 'maj'], [0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']]),
  ]),
  'get-lucky': buildChart([
    V([[11, 'm7'], [2, 'maj7'], [6, 'm7'], [4, 'maj'], [11, 'm7'], [2, 'maj7'], [6, 'm7'], [4, 'maj']]),
    CH([[11, 'm7'], [2, 'maj7'], [6, 'm7'], [4, 'maj'], [11, 'm7'], [2, 'maj7'], [6, 'm7'], [4, 'maj']]),
  ]),
  'faded-walker': buildChart([
    V([[3, 'min'], [11, 'maj'], [6, 'maj'], [1, 'maj'], [3, 'min'], [11, 'maj'], [6, 'maj'], [1, 'maj']]),
    PC([[8, 'min'], [11, 'maj'], [6, 'maj'], [1, 'maj']]),
    CH([[3, 'min'], [11, 'maj'], [6, 'maj'], [1, 'maj'], [3, 'min'], [11, 'maj'], [6, 'maj'], [1, 'maj']]),
  ]),
  'wake-me-up': buildChart([
    V([[11, 'min'], [7, 'maj'], [2, 'maj'], [9, 'maj'], [11, 'min'], [7, 'maj'], [2, 'maj'], [9, 'maj']]),
    CH([[11, 'min'], [7, 'maj'], [2, 'maj'], [6, 'min'], [11, 'min'], [7, 'maj'], [2, 'maj'], [9, 'maj']]),
  ]),

  // ── CLASSICAL ───────────────────────────────────────────────────────────────
  'canon-in-d': buildChart([
    SEC('چرخه اصلی (Theme)', 'Main Theme', [[2, 'maj'], [9, 'maj'], [11, 'min'], [6, 'min'], [7, 'maj'], [2, 'maj'], [7, 'maj'], [9, 'maj']]),
    SEC('واریاسیون (Variation)', 'Variation', [[2, 'maj'], [9, 'maj'], [11, 'min'], [6, 'min'], [7, 'maj'], [2, 'maj'], [4, 'min'], [9, 'maj'], [2, 'maj']]),
  ]),
  'fur-elise': buildChart([
    SEC('بخش A (Main Motif)', 'A (Main)', [[9, 'min'], [4, '7'], [9, 'min'], [0, 'maj'], [7, 'maj'], [4, '7'], [9, 'min']]),
    SEC('بخش B', 'B Section', [[5, 'maj'], [0, 'maj'], [7, 'maj'], [0, 'maj'], [2, 'min'], [4, '7'], [9, 'min']]),
  ]),
  'moonlight-sonata': buildChart([
    SEC('بخش A', 'A Section', [[1, 'min'], [1, 'min', 11], [9, 'maj'], [2, 'maj'], [8, '7'], [1, 'min']]),
    SEC('بخش B', 'B Section', [[4, 'maj'], [11, '7'], [4, 'maj'], [8, 'min'], [1, '7'], [6, 'min'], [8, '7'], [1, 'min']]),
  ]),
  'four-seasons-winter': buildChart([
    SEC('بخش A', 'Allegro A', [[5, 'min'], [10, 'min'], [3, 'maj'], [8, 'maj'], [1, 'maj'], [7, 'dim'], [0, '7'], [5, 'min']]),
    SEC('بخش B', 'Allegro B', [[5, 'min'], [0, '7'], [5, 'min'], [10, 'min'], [0, '7'], [5, 'min']]),
  ]),
  'prelude-c-major': buildChart([
    SEC('بخش A', 'A Section', [[0, 'maj'], [2, 'm7', 0], [7, '7', 11], [0, 'maj'], [9, 'm7', 0], [2, '7'], [7, 'maj'], [0, 'maj7']]),
    SEC('بخش B (Cadence)', 'Cadence', [[9, 'm7'], [2, '7'], [7, 'maj'], [5, 'maj7'], [2, 'm7'], [7, '7'], [0, 'maj']]),
  ]),

  // ── PERSIAN CLASSICS & POP (hand-authored iconic full charts) ───────────────
  'gol-bi-goldoon': buildChart([
    V([[9, 'min'], [7, 'maj'], [5, 'maj'], [4, 'maj'], [9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7']]),
    PC([[2, 'min'], [7, 'maj'], [0, 'maj'], [4, '7']]),
    CH([[9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7'], [9, 'min'], [2, 'min'], [4, '7'], [9, 'min']]),
  ]),
  'makhloogh': buildChart([
    V([[2, 'min'], [0, 'maj'], [10, 'maj'], [9, '7'], [2, 'min'], [0, 'maj'], [10, 'maj'], [9, '7']]),
    PC([[7, 'min'], [0, 'maj'], [5, 'maj'], [9, '7']]),
    CH([[2, 'min'], [7, 'min'], [10, 'maj'], [9, '7'], [2, 'min'], [0, 'maj'], [9, '7'], [2, 'min']]),
  ]),
  'do-panjereh': buildChart([
    V([[4, 'min'], [2, 'maj'], [0, 'maj'], [11, '7'], [4, 'min'], [9, 'min'], [2, 'maj'], [11, '7']]),
    PC([[9, 'min'], [2, 'maj'], [7, 'maj'], [0, 'maj'], [11, '7']]),
    CH([[4, 'min'], [2, 'maj'], [0, 'maj'], [11, '7'], [4, 'min'], [9, 'min'], [11, '7'], [4, 'min']]),
  ]),
  'pol-googoosh': buildChart([
    V([[9, 'min'], [2, 'min'], [7, 'maj'], [4, '7'], [9, 'min'], [2, 'min'], [5, 'maj'], [4, '7']]),
    PC([[0, 'maj'], [7, 'maj'], [2, 'min'], [4, '7']]),
    CH([[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [5, 'maj'], [4, '7'], [9, 'min']]),
  ]),
  'khali-ebi': buildChart([
    V([[9, 'min'], [9, 'min', 7], [5, 'maj'], [4, '7'], [9, 'min'], [9, 'min', 7], [5, 'maj'], [4, '7']]),
    PC([[2, 'min'], [7, 'maj'], [0, 'maj'], [5, 'maj'], [4, '7']]),
    CH([[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [5, 'maj'], [4, '7'], [9, 'min']]),
  ]),
  'goriz-ebi': buildChart([
    V([[4, 'min'], [9, 'min'], [2, 'maj'], [11, '7'], [4, 'min'], [9, 'min'], [0, 'maj'], [11, '7']]),
    PC([[7, 'maj'], [2, 'maj'], [9, 'min'], [11, '7']]),
    CH([[4, 'min'], [0, 'maj'], [2, 'maj'], [11, '7'], [4, 'min'], [9, 'min'], [11, '7'], [4, 'min']]),
  ]),
  'taghdir-shadmehr': buildChart([
    V([[4, 'm9'], [4, 'min', 2], [0, 'maj7'], [9, 'm7'], [11, '7b9'], [4, 'min']]),
    PC([[7, 'maj'], [2, 'maj'], [0, 'maj7'], [9, 'm7'], [11, '7b9']]),
    CH([[4, 'm9'], [9, 'm7'], [2, 'maj'], [7, 'maj'], [0, 'maj7'], [11, '7b9'], [4, 'min']]),
  ]),
  'adat-shadmehr': buildChart([
    V([[9, 'min'], [10, 'maj'], [0, 'maj'], [7, 'min'], [2, 'min']]),
    PC([[10, 'maj'], [0, 'maj'], [5, 'maj'], [9, '7']]),
    CH([[2, 'min'], [10, 'maj'], [0, 'maj'], [7, 'min'], [2, 'min'], [9, '7'], [2, 'min']]),
  ]),
  'entekhab-shadmehr': buildChart([
    V([[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj']]),
    PC([[5, 'maj'], [2, 'min'], [4, 'min'], [7, 'maj']]),
    CH([[9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj'], [2, 'min'], [4, '7'], [9, 'min']]),
  ]),
  'gole-yakh': buildChart([
    V([[4, 'min'], [2, 'maj'], [0, 'maj'], [11, '7'], [4, 'min'], [2, 'maj'], [0, 'maj'], [11, '7']]),
    PC([[9, 'min'], [2, 'maj'], [7, 'maj'], [11, '7']]),
    CH([[4, 'min'], [9, 'min'], [2, 'maj'], [7, 'maj'], [0, 'maj'], [11, '7'], [4, 'min']]),
  ]),
  'jazireh': buildChart([
    V([[9, 'min'], [10, 'maj'], [2, 'min'], [4, '7'], [9, 'min'], [10, 'maj'], [0, 'maj'], [4, '7']]),
    PC([[5, 'maj'], [2, 'min'], [10, 'maj'], [4, '7']]),
    CH([[9, 'min'], [10, 'maj'], [7, 'maj'], [5, 'maj'], [4, '7'], [9, 'min']]),
  ]),
  'ir-gol-e-sangam': buildChart([
    V([[9, 'min'], [5, 'maj'], [7, 'maj'], [4, '7'], [9, 'min'], [5, 'maj'], [7, 'maj'], [4, '7']]),
    PC([[2, 'min'], [9, 'min'], [7, 'maj'], [0, 'maj'], [4, '7']]),
    CH([[9, 'min'], [2, 'min'], [7, 'maj'], [5, 'maj'], [4, '7'], [9, 'min']]),
  ]),
  'ir-soghati': buildChart([
    V([[2, 'min'], [7, 'min'], [0, 'maj'], [9, '7'], [2, 'min'], [7, 'min'], [10, 'maj'], [9, '7']]),
    PC([[5, 'maj'], [0, 'maj'], [7, 'min'], [9, '7']]),
    CH([[2, 'min'], [7, 'min'], [10, 'maj'], [5, 'maj'], [0, 'maj'], [9, '7'], [2, 'min']]),
  ]),
  'ir-booye-gandom': buildChart([
    V([[4, 'min'], [9, 'min'], [0, 'maj'], [11, '7'], [4, 'min'], [9, 'min'], [2, 'maj'], [11, '7']]),
    PC([[7, 'maj'], [2, 'maj'], [0, 'maj'], [11, '7']]),
    CH([[4, 'min'], [9, 'min'], [0, 'maj'], [11, '7'], [4, 'min'], [2, 'maj'], [11, '7'], [4, 'min']]),
  ]),
  'ir-shaghayegh': buildChart([
    V([[9, 'min'], [2, 'min'], [5, 'maj'], [4, '7'], [9, 'min'], [2, 'min'], [7, 'maj'], [4, '7']]),
    PC([[0, 'maj'], [7, 'maj'], [5, 'maj'], [4, '7']]),
    CH([[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [5, 'maj'], [4, '7'], [9, 'min']]),
  ]),
  'ir-chera-rafti': buildChart([
    V([[4, 'min'], [9, 'min'], [0, 'maj'], [11, '7'], [4, 'min'], [2, 'maj'], [0, 'maj'], [11, '7']]),
    PC([[7, 'maj'], [0, 'maj'], [9, 'min'], [11, '7']]),
    CH([[4, 'min'], [9, 'min'], [2, 'maj'], [7, 'maj'], [0, 'maj'], [11, '7'], [4, 'min']]),
  ]),
  'ir-morgh-sahar': buildChart([
    V([[7, 'min'], [0, 'min'], [5, 'maj'], [2, '7'], [7, 'min'], [3, 'maj'], [5, 'maj'], [2, '7']]),
    PC([[10, 'maj'], [5, 'maj'], [0, 'min'], [2, '7']]),
    CH([[7, 'min'], [0, 'min'], [3, 'maj'], [5, 'maj'], [2, '7'], [7, 'min']]),
  ]),
  'ir-jomeh': buildChart([
    V([[9, 'min'], [2, 'min'], [5, 'maj'], [4, '7'], [9, 'min'], [2, 'min'], [5, 'maj'], [4, '7']]),
    PC([[7, 'maj'], [5, 'maj'], [2, 'min'], [4, '7']]),
    CH([[9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7'], [9, 'min'], [2, 'min'], [4, '7'], [9, 'min']]),
  ]),
  'ir-behet-ghol-midam': buildChart([
    V([[7, 'min'], [3, 'maj'], [10, 'maj'], [5, 'maj'], [7, 'min'], [3, 'maj'], [10, 'maj'], [5, 'maj']]),
    PC([[0, 'min'], [3, 'maj'], [10, 'maj'], [5, 'maj']]),
    CH([[7, 'min'], [3, 'maj'], [10, 'maj'], [5, 'maj'], [0, 'min'], [5, 'maj'], [7, 'min']]),
  ]),
  'ir-yeki-hast': buildChart([
    V([[9, 'min'], [5, 'maj'], [7, 'maj'], [4, '7'], [9, 'min'], [5, 'maj'], [7, 'maj'], [4, '7']]),
    PC([[2, 'min'], [7, 'maj'], [0, 'maj'], [4, '7']]),
    CH([[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [5, 'maj'], [4, '7'], [9, 'min']]),
  ]),
  'ir-ashoobam': buildChart([
    V([[4, 'min'], [9, 'min'], [0, 'maj'], [11, '7'], [4, 'min'], [9, 'min'], [0, 'maj'], [11, '7']]),
    PC([[2, 'maj'], [7, 'maj'], [0, 'maj'], [11, '7']]),
    CH([[4, 'min'], [2, 'maj'], [9, 'min'], [0, 'maj'], [11, '7'], [4, 'min']]),
  ]),
  'ir-baroon-chaartaar': buildChart([
    V([[2, 'min'], [10, 'maj'], [0, 'maj'], [7, 'min'], [2, 'min'], [10, 'maj'], [0, 'maj'], [7, 'min']]),
    PC([[5, 'maj'], [0, 'maj'], [10, 'maj'], [7, 'min']]),
    CH([[2, 'min'], [7, 'min'], [10, 'maj'], [0, 'maj'], [2, 'min'], [9, 'min'], [2, 'min']]),
  ]),
};

/** Wrap pitch class safely to 0..11 */
function pc(n: number): number {
  return ((n % 12) + 12) % 12;
}

/**
 * Generates a harmonically authentic, key-exact multi-section chart
 * (Verse / Pre-Chorus / Chorus / Bridge) around a song's verified core chord sequence.
 * Every added chord strictly belongs to the song's exact rootPc + scaleId diatonic family
 * (with authentic raised V7 dominant in harmonic minor / Esfahan / Persian songs).
 */
export function expandCoreLoopToFullChart(
  id: string,
  genre: SongGenre,
  scaleId: string,
  rootPc: number,
  coreChords: CompactChordTuple[]
): FullSongChart {
  const handAuthored = HAND_AUTHORED_FULL_CHARTS[id];
  if (handAuthored) return handAuthored;

  // If the core progression already has >= 9 chords, split cleanly into 2 balanced sections.
  if (coreChords.length >= 9) {
    const mid = Math.ceil(coreChords.length / 2);
    return buildChart([
      SEC('بخش اول (A)', 'Section A', coreChords.slice(0, mid)),
      SEC('بخش دوم (B)', 'Section B', coreChords.slice(mid)),
    ]);
  }

  const r = pc(rootPc);
  const isMinor =
    scaleId.includes('minor') ||
    scaleId === 'dorian' ||
    scaleId === 'phrygian' ||
    scaleId === 'esfahan';
  const isHarmonic = scaleId === 'harmonic-minor' || scaleId === 'esfahan';
  const isJazz = genre === 'Jazz';
  const isPersian = genre === 'Persian';

  // Use seventh voicings for Jazz / complex progressions, clean triads otherwise.
  const usesSevenths =
    isJazz ||
    coreChords.some((c) => c[1].includes('7') || c[1].includes('9') || c[1] === '13');

  let verse: CompactChordTuple[];
  let preChorus: CompactChordTuple[];
  const chorus: CompactChordTuple[] = [...coreChords];
  let bridge: CompactChordTuple[];

  if (isJazz) {
    if (isMinor) {
      verse = [
        [r, 'm7'],
        [pc(r + 5), 'm7'],
        [pc(r + 2), 'm7b5'],
        [pc(r + 7), '7'],
      ];
      preChorus = [
        [pc(r + 3), 'maj7'],
        [pc(r + 8), 'maj7'],
        [pc(r + 2), 'm7b5'],
        [pc(r + 7), '7b9'],
      ];
      bridge = [
        [pc(r + 5), 'm7'],
        [pc(r + 10), '7'],
        [pc(r + 3), 'maj7'],
        [pc(r + 7), '7b9'],
        [r, 'm7'],
      ];
    } else {
      verse = [
        [r, 'maj7'],
        [pc(r + 9), 'm7'],
        [pc(r + 2), 'm7'],
        [pc(r + 7), '7'],
      ];
      preChorus = [
        [pc(r + 5), 'maj7'],
        [pc(r + 4), 'm7'],
        [pc(r + 9), '7'],
        [pc(r + 2), 'm7'],
        [pc(r + 7), '7'],
      ];
      bridge = [
        [pc(r + 2), 'm7'],
        [pc(r + 7), '7'],
        [r, 'maj7'],
        [pc(r + 7), '7'],
        [r, 'maj7'],
      ];
    }
  } else if (isMinor) {
    const domTuple: CompactChordTuple = isHarmonic
      ? [pc(r + 7), '7']
      : scaleId === 'phrygian'
      ? [pc(r + 1), 'maj']
      : [pc(r + 10), 'maj'];

    if (isPersian) {
      // Authentic Iranian pop / classic phrasing: i -> iv -> bIII/bVII -> V7 -> i
      verse = [
        [r, 'min'],
        [pc(r + 5), 'min'],
        [pc(r + 3), 'maj'],
        domTuple,
      ];
      preChorus = [
        [pc(r + 5), 'min'],
        [pc(r + 10), 'maj'],
        [pc(r + 3), 'maj'],
        [pc(r + 8), 'maj'],
        domTuple,
      ];
      bridge = [
        [pc(r + 8), 'maj'],
        [pc(r + 10), 'maj'],
        [pc(r + 5), 'min'],
        domTuple,
        [r, 'min'],
      ];
    } else {
      const m = usesSevenths ? 'm7' : 'min';
      const M = usesSevenths ? 'maj7' : 'maj';
      verse = [
        [r, m],
        [pc(r + 8), M],
        [pc(r + 3), M],
        scaleId === 'dorian' ? [pc(r + 5), 'maj'] : domTuple,
      ];
      preChorus = [
        [pc(r + 5), m],
        [pc(r + 3), M],
        scaleId === 'dorian' ? [pc(r + 10), 'maj'] : [pc(r + 8), M],
        domTuple,
      ];
      bridge = [
        [pc(r + 5), m],
        [pc(r + 10), 'maj'],
        [pc(r + 8), M],
        domTuple,
        [r, m],
      ];
    }
  } else {
    // Major / Mixolydian
    const M = usesSevenths ? 'maj7' : 'maj';
    const m = usesSevenths ? 'm7' : 'min';
    const dom: CompactChordTuple =
      scaleId === 'mixolydian'
        ? [pc(r + 10), 'maj']
        : [pc(r + 7), usesSevenths ? '7' : 'maj'];
    verse = [
      [r, M],
      [pc(r + 5), M],
      [pc(r + 9), m],
      dom,
    ];
    preChorus = [
      [pc(r + 2), m],
      [pc(r + 5), M],
      [pc(r + 9), m],
      dom,
    ];
    bridge = [
      [pc(r + 5), M],
      [pc(r + 9), m],
      [pc(r + 2), m],
      dom,
      [r, M],
    ];
  }

  return buildChart([
    V(verse),
    PC(preChorus),
    CH(chorus),
    BR(bridge),
  ]);
}
