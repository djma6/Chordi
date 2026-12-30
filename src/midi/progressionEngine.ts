import {
  alignVoicingToReferenceOctave,
  buildChordVoicing,
  formatChordSymbol,
} from '../theory/chords.ts';
import {
  GENERATED_PROGRESSION_LIBRARY,
  buildDiverseReferencePalette,
  suggestNextChordsLocal,
  transposeProgressionPreset,
  type ProgressionPreset,
  type SuggestedChordOption,
} from './genreLibrary.ts';
import type {
  GenreTag,
  MidiNoteEvent,
  MoodTag,
  ProgressionBar,
  RhythmPatternId,
  TimeSignature,
  TuningSystem,
} from '../theory/types.ts';

export {
  buildDiverseReferencePalette,
  suggestNextChordsLocal,
  transposeProgressionPreset,
  type ProgressionPreset,
  type SuggestedChordOption,
};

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

export const STARTER_PROGRESSIONS: ProgressionPreset[] = GENERATED_PROGRESSION_LIBRARY;

export const RHYTHM_PATTERNS: Array<{ id: RhythmPatternId; label: string; description: string }> = [
  { id: 'block', label: 'Block Pad', description: 'Sustained full chord across the bar' },
  { id: 'arp-up', label: 'Arp Ascending', description: '8th-note ascending broken chord' },
  { id: 'arp-down', label: 'Arp Descending', description: '8th-note descending broken chord' },
  { id: 'arp-updown', label: 'Arp Up-Down', description: 'Smooth 8th-note wave ascending & returning' },
  { id: 'arp-broken', label: 'Alberti Broken', description: 'Classical low-high-mid-high arpeggio pattern' },
  { id: 'piano-ballad', label: 'Piano Ballad', description: 'Warm left-hand bass + lyrical right-hand pulse' },
  { id: 'house-groove', label: 'House Syncopated', description: 'Deep bass + offbeat chord stabs' },
  { id: 'bossa-nova', label: 'Bossa Nova', description: 'Warm Latin syncopated clave feel' },
  { id: 'jazz-comp', label: 'Jazz Comping', description: 'Swung Charleston-style chord comping' },
  { id: 'pulsing-8ths', label: 'Pulsing 8ths', description: 'Driving pop/rock eighth-note bed' },
  { id: 'trance-gate', label: 'Trance Gate 16th', description: 'Euphoric gated 16th-note rhythmic chops' },
  { id: 'waltz-3-4', label: 'Waltz 3/4', description: 'Classic bass-chord-chord dance pulse' },
  { id: 'guitar-strum', label: 'Guitar Strum', description: 'Staggered acoustic down/up strum feel' },
  { id: 'persian-6-8', label: 'Persian 6/8', description: 'Classic Iranian Shish-o-Hasht bass + chord pulse' },
  { id: 'reng-2-4', label: 'Reng 2/4', description: 'Energetic Persian dance rhythm' },
  { id: 'chahar-mezrab', label: 'Chahar-Mezrab', description: 'Fast hypnotic Iranian rhythmic ostinato' },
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

/**
 * Applies musical swing timing to offbeat 8th-note grid positions.
 * swingPct = 0..100 (0 = straight, 50 = light shuffle, 66 = triplet swing, 100 = heavy dotted shuffle).
 */
export function applySwingToTick(tickInBar: number, swingPct: number): number {
  const clamped = Math.max(0, Math.min(100, swingPct));
  if (clamped <= 0) return tickInBar;
  const eighth = MIDI_PPQ / 2;
  const beatIdx = Math.floor(tickInBar / MIDI_PPQ);
  const posInBeat = tickInBar - beatIdx * MIDI_PPQ;
  // Detect offbeat 8th notes (around 240 ticks inside a 480-PPQ quarter note)
  if (Math.abs(posInBeat - eighth) <= 45) {
    const maxShift = MIDI_PPQ / 4; // 120 ticks at 100% (80 ticks ≈ exact triplet swing around 67%)
    const shift = Math.round((clamped / 100) * maxShift);
    return tickInBar + shift;
  }
  return tickInBar;
}

export function compileProgressionToMidiEvents(
  bars: ProgressionBar[],
  tuning: TuningSystem,
  swingPct = 0
): MidiNoteEvent[] {
  const events: MidiNoteEvent[] = [];
  let currentTick = 0;

  let prevBarOctaveShift: number | null = null;
  let prevVoicedMidis: number[] = [];

  bars.forEach((bar) => {
    const barTicks = Math.max(MIDI_PPQ / 2, Math.round(bar.beats * MIDI_PPQ));
    const octave = 4 + bar.octaveShift;
    const rawVoiced = buildChordVoicing(
      bar.rootQuarterStep,
      bar.quality,
      tuning,
      octave,
      bar.inversion,
      bar.bassQuarterStep
    );
    if (rawVoiced.length === 0) {
      currentTick += barTicks;
      return;
    }
    const voiced =
      prevBarOctaveShift !== null &&
      bar.octaveShift === prevBarOctaveShift &&
      prevVoicedMidis.length > 0 &&
      typeof bar.bassQuarterStep !== 'number'
        ? alignVoicingToReferenceOctave(rawVoiced, prevVoicedMidis, 24, 96)
        : rawVoiced;
    prevBarOctaveShift = bar.octaveShift;
    prevVoicedMidis = voiced.map((n) => n.midi);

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
    } else if (bar.pattern === 'arp-updown') {
      const revInner = voiced.length > 2 ? [...voiced].slice(1, -1).reverse() : [];
      const seq = [...voiced, ...revInner];
      const stepTick = MIDI_PPQ / 2;
      const steps = Math.max(1, Math.floor(barTicks / stepTick));
      for (let s = 0; s < steps; s++) {
        const note = seq[s % seq.length];
        events.push({
          id: `${bar.id}-arpud-${s}-${currentTick}`,
          barId: bar.id,
          midi: note.midi,
          centOffset: note.centOffset,
          startTick: currentTick + s * stepTick,
          durationTick: Math.round(stepTick * 0.94),
          velocity: Math.max(40, Math.min(127, bar.velocity - (s % 2 === 1 ? 8 : 0))),
          channel: 0,
          noteLabel: note.shortName,
        });
      }
    } else if (bar.pattern === 'arp-broken') {
      // Alberti bass style: low, high, mid, high
      const low = voiced[0];
      const high = voiced[voiced.length - 1];
      const mid = voiced[Math.floor((voiced.length - 1) / 2)] ?? low;
      const seq = [low, high, mid, high];
      const stepTick = MIDI_PPQ / 2;
      const steps = Math.max(1, Math.floor(barTicks / stepTick));
      for (let s = 0; s < steps; s++) {
        const note = seq[s % seq.length];
        events.push({
          id: `${bar.id}-alberti-${s}-${currentTick}`,
          barId: bar.id,
          midi: note.midi,
          centOffset: note.centOffset,
          startTick: currentTick + s * stepTick,
          durationTick: Math.round(stepTick * 0.95),
          velocity: Math.max(42, Math.min(127, bar.velocity - (s % 4 === 0 ? 0 : 12))),
          channel: 0,
          noteLabel: note.shortName,
        });
      }
    } else if (bar.pattern === 'piano-ballad') {
      // Left-hand sustained octave bass + warm lyrical chord pulses
      const bass = voiced[0];
      const upper = voiced.length > 1 ? voiced.slice(1) : voiced;
      events.push({
        id: `${bar.id}-bal-bass`,
        barId: bar.id,
        midi: Math.max(36, bass.midi - 12),
        centOffset: bass.centOffset,
        startTick: currentTick,
        durationTick: Math.max(180, barTicks - 24),
        velocity: Math.min(127, bar.velocity + 4),
        channel: 0,
        noteLabel: bass.shortName,
      });
      const hitTicks = [0, MIDI_PPQ, MIDI_PPQ * 2, MIDI_PPQ * 3].filter((t) => t < barTicks);
      hitTicks.forEach((off, hIdx) => {
        upper.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-bal-${hIdx}-${nIdx}`,
            barId: bar.id,
            midi: n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + off + (hIdx === 0 ? nIdx * 10 : 0),
            durationTick: Math.round(MIDI_PPQ * 0.92),
            velocity: Math.max(42, bar.velocity - (hIdx === 0 ? 6 : 14)),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      });
    } else if (bar.pattern === 'bossa-nova') {
      const eighth = MIDI_PPQ / 2;
      const bass = voiced[0];
      const upper = voiced.length > 1 ? voiced.slice(1) : voiced;
      [0, MIDI_PPQ * 2].filter((o) => o < barTicks).forEach((off, idx) => {
        events.push({
          id: `${bar.id}-bossa-b-${idx}`,
          barId: bar.id,
          midi: Math.max(36, bass.midi - 12),
          centOffset: bass.centOffset,
          startTick: currentTick + off,
          durationTick: eighth * 3,
          velocity: Math.min(127, bar.velocity + 2),
          channel: 0,
          noteLabel: bass.shortName,
        });
      });
      [0, eighth * 3, eighth * 6].filter((o) => o < barTicks).forEach((off, hIdx) => {
        upper.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-bossa-c-${hIdx}-${nIdx}`,
            barId: bar.id,
            midi: n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + off,
            durationTick: Math.round(eighth * 1.4),
            velocity: Math.max(44, bar.velocity - (hIdx === 1 ? 4 : 10)),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      });
    } else if (bar.pattern === 'jazz-comp') {
      const eighth = MIDI_PPQ / 2;
      const hits = [
        { off: 0, dur: eighth * 2.1, v: bar.velocity - 2 },
        { off: eighth * 3, dur: eighth * 1.4, v: bar.velocity - 12 },
        { off: eighth * 6, dur: eighth * 1.5, v: bar.velocity - 8 },
      ].filter((h) => h.off < barTicks);
      hits.forEach((h, hIdx) => {
        voiced.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-jazz-${hIdx}-${nIdx}`,
            barId: bar.id,
            midi: n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + h.off + nIdx * 6,
            durationTick: Math.round(h.dur),
            velocity: Math.max(42, Math.min(127, h.v)),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      });
    } else if (bar.pattern === 'pulsing-8ths') {
      const eighth = MIDI_PPQ / 2;
      const steps = Math.max(1, Math.floor(barTicks / eighth));
      for (let s = 0; s < steps; s++) {
        voiced.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-p8-${s}-${nIdx}`,
            barId: bar.id,
            midi: n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + s * eighth,
            durationTick: Math.round(eighth * 0.72),
            velocity: Math.max(42, Math.min(127, bar.velocity - (s % 2 === 0 ? 0 : 14))),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      }
    } else if (bar.pattern === 'trance-gate') {
      const sixteenth = MIDI_PPQ / 4;
      const gatePattern = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0];
      const steps = Math.max(1, Math.floor(barTicks / sixteenth));
      for (let s = 0; s < steps; s++) {
        if (!gatePattern[s % gatePattern.length]) continue;
        voiced.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-tg-${s}-${nIdx}`,
            barId: bar.id,
            midi: n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + s * sixteenth,
            durationTick: Math.round(sixteenth * 0.65),
            velocity: Math.max(48, Math.min(127, bar.velocity + (s % 4 === 0 ? 8 : -6))),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      }
    } else if (bar.pattern === 'waltz-3-4') {
      const bass = voiced[0];
      const upper = voiced.length > 1 ? voiced.slice(1) : voiced;
      const beatCount = Math.max(1, Math.floor(barTicks / MIDI_PPQ));
      for (let bIdx = 0; bIdx < beatCount; bIdx++) {
        const isDownbeat = bIdx % 3 === 0;
        const subset = isDownbeat ? [bass] : upper;
        subset.forEach((n, nIdx) => {
          events.push({
            id: `${bar.id}-wlz-${bIdx}-${nIdx}`,
            barId: bar.id,
            midi: isDownbeat ? Math.max(36, n.midi - 12) : n.midi,
            centOffset: n.centOffset,
            startTick: currentTick + bIdx * MIDI_PPQ,
            durationTick: Math.round(MIDI_PPQ * 0.85),
            velocity: Math.max(44, Math.min(127, isDownbeat ? bar.velocity + 6 : bar.velocity - 14)),
            channel: 0,
            noteLabel: n.shortName,
          });
        });
      }
    } else if (bar.pattern === 'chahar-mezrab') {
      const sixteenth = MIDI_PPQ / 4;
      const steps = Math.max(1, Math.floor(barTicks / sixteenth));
      const rootNote = voiced[0];
      for (let s = 0; s < steps; s++) {
        const isPedal = s % 2 === 1;
        const note = isPedal ? rootNote : voiced[(Math.floor(s / 2)) % voiced.length];
        events.push({
          id: `${bar.id}-cm-${s}`,
          barId: bar.id,
          midi: note.midi,
          centOffset: note.centOffset,
          startTick: currentTick + s * sixteenth,
          durationTick: Math.round(sixteenth * 0.84),
          velocity: Math.max(44, Math.min(127, isPedal ? bar.velocity - 18 : bar.velocity + 6)),
          channel: 0,
          noteLabel: note.shortName,
        });
      }
    }

    currentTick += barTicks;
  });

  if (swingPct > 0) {
    // Re-apply subtle musical swing to offbeat 8th-note positions
    const barStarts = new Map<string, number>();
    let c = 0;
    bars.forEach((b) => {
      barStarts.set(b.id, c);
      c += Math.max(MIDI_PPQ / 2, Math.round(b.beats * MIDI_PPQ));
    });
    for (const ev of events) {
      const start = barStarts.get(ev.barId) ?? 0;
      const rel = ev.startTick - start;
      ev.startTick = start + applySwingToTick(rel, swingPct);
    }
  }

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
