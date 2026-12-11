import test from 'node:test';
import assert from 'node:assert/strict';
import {
  centsToMidiPitchBend,
  midiAndCentsToHz,
  quarterStepToMidiAndCents,
  SELECTABLE_ROOTS,
} from '../src/theory/tuning.ts';
import { PERSIAN_DASTGAHS } from '../src/theory/dastgahs.ts';
import { ALL_SCALES, resolveScale } from '../src/theory/scales.ts';
import { ALL_CHORD_DEFINITIONS, buildChordVoicing, harmonizeScale } from '../src/theory/chords.ts';
import { solveGuitarVoicings } from '../src/theory/guitarVoicings.ts';
import {
  camelotToOpenKeyNumber,
  findCamelotByCode,
  getCompatibleTransitions,
  mapScaleToCamelot,
} from '../src/theory/camelot.ts';
import {
  ALL_GENRES,
  ALL_MOODS,
  compileProgressionToMidiEvents,
  filterProgressions,
  STARTER_PROGRESSIONS,
} from '../src/midi/progressionEngine.ts';
import { encodeMidiFile, inspectMidiBinary } from '../src/midi/midiWriter.ts';

test('Tuning, all 12 chromatic roots, enharmonics, and microtonal MIDI Pitch Bend', () => {
  const chromaticPcs = new Set(
    SELECTABLE_ROOTS.filter((r) => !r.isMicrotonal).map((r) => r.quarterStep / 2)
  );
  assert.equal(chromaticPcs.size, 12);

  assert.equal(Math.round(midiAndCentsToHz(69, 0) * 100) / 100, 440.0);
  assert.ok(Math.abs(midiAndCentsToHz(69, 100) - 466.1637) < 0.01);

  assert.equal(centsToMidiPitchBend(0, 200), 8192);
  assert.equal(centsToMidiPitchBend(-50, 200), 6144);
  assert.equal(centsToMidiPitchBend(50, 200), 10240);

  const eKoron = quarterStepToMidiAndCents(7, 4, '24tet-vaziri');
  assert.equal(eKoron.midi, 64);
  assert.equal(eKoron.centOffset, -50);
});

test('Complete international & Persian/Arabic scale database resolves cleanly', () => {
  // 7 Iranian Dastgahs + 5 Avazes + 4 Arabic Maqamat = 16
  assert.equal(PERSIAN_DASTGAHS.length, 16);
  assert.ok(ALL_SCALES.length >= 35);

  // Pentatonic Minor (5 notes)
  const aMinPent = resolveScale('pentatonic-minor', 18, '12tet-approx');
  assert.equal(aMinPent.length, 5);

  // Bebop Dominant (8 notes)
  const gBebop = resolveScale('bebop-dominant', 14, '12tet-approx');
  assert.equal(gBebop.length, 8);

  // Chromatic (12 notes)
  const chrom = resolveScale('chromatic', 0, '12tet-approx');
  assert.equal(chrom.length, 12);

  // Dastgah-e Shur on D
  const shur = resolveScale('shur', 4, '24tet-vaziri');
  assert.equal(shur.length, 7);
  assert.equal(shur[1].centOffsetFrom12Tet, -50);

  // Dastgah-e Segah on E Koron
  const segah = resolveScale('segah', 7, '24tet-vaziri');
  assert.equal(segah[0].shortName, 'E♭½');
  assert.equal(segah[4].shortName, 'B♭½');
  assert.equal(segah[4].centsFromRoot, 700);
});

test('Extended chords, inversions, and slash-bass tag Bass (isBass) and Root (isRoot) accurately', () => {
  assert.ok(ALL_CHORD_DEFINITIONS.length >= 30);

  // Root position Cmaj7: Bass == Root (C4 = MIDI 60)
  const cmaj7Root = buildChordVoicing(0, 'maj7', '12tet-approx', 4, 0);
  assert.equal(cmaj7Root[0].midi, 60);
  assert.equal(cmaj7Root[0].isBass, true);
  assert.equal(cmaj7Root[0].isRoot, true);

  // 1st Inversion Cmaj7: E4 (64) becomes Bass, C5 (72) remains Root
  const cmaj7Inv1 = buildChordVoicing(0, 'maj7', '12tet-approx', 4, 1);
  assert.equal(cmaj7Inv1[0].midi, 64);
  assert.equal(cmaj7Inv1[0].isBass, true);
  assert.equal(cmaj7Inv1[0].isRoot, false);
  const raisedRoot = cmaj7Inv1.find((n) => n.isRoot);
  assert.equal(raisedRoot?.midi, 72);

  // Slash chord G/B (G=14, Bass B=22): Bass is B3 (59), Root is G4 (67)
  const gOverB = buildChordVoicing(14, 'maj', '12tet-approx', 4, 0, 22);
  assert.equal(gOverB[0].midi, 59);
  assert.equal(gOverB[0].isBass, true);
  assert.equal(gOverB[0].isRoot, false);

  const guitarShapes = solveGuitarVoicings(4, 'min', 'dadgad', '24tet-vaziri');
  assert.ok(guitarShapes.length >= 1);

  const segahChords = harmonizeScale('segah', 7, '24tet-vaziri');
  assert.equal(segahChords[0].quality, 'neutral');
});

test('Mood and Genre progression filtering covers all requested categories', () => {
  assert.equal(ALL_MOODS.length, 11);
  assert.equal(ALL_GENRES.length, 13);

  const afro = filterProgressions({ genre: 'Afro House' });
  assert.ok(afro.length >= 1);

  const darkDance = filterProgressions({ mood: 'Dark', bpmBand: 'Dance (120-128)' });
  assert.ok(darkDance.length >= 1);

  const fastPeak = filterProgressions({ bpmBand: 'Fast (129+)' });
  assert.ok(fastPeak.some((p) => p.genre === 'Techno' || p.genre === 'Trance'));
});

test('Camelot & Open Key wheel mappings and SMF Format 1 MIDI binary output are valid', () => {
  assert.equal(camelotToOpenKeyNumber(8), 1);
  assert.equal(camelotToOpenKeyNumber(7), 12);

  const eightA = findCamelotByCode('8A');
  assert.equal(eightA?.shortKey, 'Am');
  assert.equal(eightA?.openKeyCode, '1m');

  const transitions = getCompatibleTransitions(eightA!);
  assert.equal(transitions.length, 6);

  const shurBridge = mapScaleToCamelot('shur', 4);
  assert.equal(shurBridge.primary.camelotCode, '7A');

  const esfahanPreset = STARTER_PROGRESSIONS.find((p) => p.id === 'esfahan-ballad')!;
  const bars = esfahanPreset.bars.map((b, i) => ({ ...b, id: `b-${i}` }));
  const events = compileProgressionToMidiEvents(bars, '24tet-vaziri');
  const smfBytes = encodeMidiFile({
    events,
    bpm: esfahanPreset.bpm,
    timeSignature: esfahanPreset.timeSignature,
    microtonalMode: 'mpe-channels',
  });

  const summary = inspectMidiBinary(smfBytes);
  assert.equal(summary.validHeader, true);
  assert.equal(summary.format, 1);
  assert.equal(summary.trackCount, 2);
  assert.equal(summary.ppq, 480);
  assert.equal(summary.noteOnCount, events.length);
  assert.ok(summary.pitchBendCount > 0);
});
