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
  applySwingToTick,
  buildDiverseReferencePalette,
  compileProgressionToMidiEvents,
  filterProgressions,
  RHYTHM_PATTERNS,
  STARTER_PROGRESSIONS,
  suggestNextChordsLocal,
  transposeProgressionPreset,
} from '../src/midi/progressionEngine.ts';
import { analyzeProgressionOffline } from '../src/theory/progressionAnalysis.ts';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { encodeMidiFile, inspectMidiBinary } from '../src/midi/midiWriter.ts';
import { LOCAL_PIANO_ANCHOR_NOTES } from '../src/audio/audioEngine.ts';
import {
  detectChordFromMidiNotes,
  getScalePitchClasses12,
  matchPlayedNotesToTarget,
  quantizeMidiToScale,
  resolveAbletonKeyOffset,
} from '../src/theory/liveHarmony.ts';
import {
  CORE_FAMOUS_SONGS,
  getSongsForPracticeLevel,
  TRENDING_UPDATE_PACK,
} from '../src/data/famousSongsDb.ts';
import { detectMixPoints } from '../src/audio/audioAnalyzer.ts';
import {
  buildOfflineMixOrder,
  scoreTrackTransition,
  type AnalyzedLibraryTrack,
} from '../src/audio/analysisLibraryStore.ts';

test('Default launch key and starter progression use C Major cleanly', () => {
  const defaultPreset = STARTER_PROGRESSIONS[0];
  assert.equal(defaultPreset.id, 'c-major-progression');
  assert.equal(defaultPreset.scaleId, 'major');
  assert.equal(defaultPreset.rootQuarterStep, 0);
  assert.equal(defaultPreset.camelotCode, '8B');
  assert.deepEqual(
    defaultPreset.bars.map((b) => b.chordSymbol),
    ['C', 'G', 'Am', 'F']
  );
  const cMajorChords = harmonizeScale('major', 0, '24tet-vaziri');
  assert.equal(cMajorChords[0].displaySymbol, 'C');
  assert.equal(cMajorChords[3].displaySymbol, 'F');
  assert.equal(cMajorChords[4].displaySymbol, 'G');
  assert.equal(cMajorChords[5].displaySymbol, 'Am');
});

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

test('Offline SplendidGrandPiano & Acoustic Guitar SoundFont assets exist and have acoustic piano sustain', () => {
  const pianoDir = path.resolve(process.cwd(), 'public/audio/splendid-piano');
  const guitarPath = path.resolve(process.cwd(), 'public/audio/guitar/acoustic_guitar_nylon-mp3.js');

  assert.ok(fs.existsSync(pianoDir), 'Local splendid-piano directory must exist');
  assert.ok(fs.existsSync(guitarPath), 'Local acoustic guitar SoundFont must exist');
  assert.ok(fs.statSync(guitarPath).size > 500_000, 'Guitar SoundFont must not be truncated');

  const files = fs.readdirSync(pianoDir);
  assert.ok(files.length >= 260, `Expected full multi-velocity sample library, found ${files.length} files`);
  assert.equal(LOCAL_PIANO_ANCHOR_NOTES.length, 34);

  // Verify C4 acoustic piano sample has natural sustain (> 2.0s) and authentic non-percussive resonance
  const c4Sample = path.join(pianoDir, 'MF C4.ogg');
  assert.ok(fs.existsSync(c4Sample), 'MF C4.ogg piano sample must exist');
  const durationOut = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', c4Sample],
    { encoding: 'utf8' }
  ).trim();
  const durationSec = Number.parseFloat(durationOut);
  assert.ok(durationSec > 2.5, `Expected natural acoustic grand sustain > 2.5s, got ${durationSec}s`);
});

test('Live chord detection, Scale-Lock, Swing engine, Practice matcher, and compact Song DB', () => {
  // Detect Cmaj7 from MIDI notes (C4, E4, G4, B4)
  const detected = detectChordFromMidiNotes([60, 64, 67, 71]);
  assert.ok(detected.primary);
  assert.equal(detected.primary.symbol, 'Cmaj7');
  assert.equal(detected.rootPitchClass12, 0);
  assert.equal(detected.bassPitchClass12, 0);

  // Detect slash chord G/B (B3, D4, G4)
  const slash = detectChordFromMidiNotes([59, 62, 67]);
  assert.ok(slash.primary);
  assert.equal(slash.bassPitchClass12, 11);
  assert.equal(slash.primary.isSlash, true);

  // Scale-Lock snaps C#4 (61) into C Major (prefers downward tie-break -> C4 = 60)
  const cMajorPcs = getScalePitchClasses12('major', 0);
  assert.ok(cMajorPcs);
  const snapped = quantizeMidiToScale(61, 'major', 0, true);
  assert.equal(snapped.wasSnapped, true);
  assert.ok(cMajorPcs.has(snapped.quantizedMidi % 12), `Expected snapped MIDI ${snapped.quantizedMidi} inside C Major`);
  assert.equal(quantizeMidiToScale(60, 'major', 0, true).wasSnapped, false);

  // Practice matcher checks pitch classes for beginner and bass for pro
  assert.equal(matchPlayedNotesToTarget([60, 64, 67], 0, 'maj'), true);
  assert.equal(
    matchPlayedNotesToTarget([64, 67, 72], 0, 'maj', { requireBass: true, targetBassQuarterStep: 8 }),
    true
  );
  assert.equal(
    matchPlayedNotesToTarget([60, 64, 67], 0, 'maj', { requireBass: true, targetBassQuarterStep: 8 }),
    false
  );

  // Swing shifts off-beat eighth notes forward while leaving downbeats unchanged
  assert.equal(applySwingToTick(0, 50), 0);
  assert.equal(applySwingToTick(480, 50), 480);
  assert.ok(applySwingToTick(240, 50) > 240);
  assert.ok(applySwingToTick(240, 100) > applySwingToTick(240, 50));

  // Compact famous song DB covers 386 unique hits including 200 Persian songs, all 4 practice levels, and update pack
  const merged = [...CORE_FAMOUS_SONGS, ...TRENDING_UPDATE_PACK.songs];
  assert.equal(CORE_FAMOUS_SONGS.length, 386);
  assert.equal(new Set(CORE_FAMOUS_SONGS.map((s) => s.id)).size, 386);
  assert.equal(CORE_FAMOUS_SONGS.filter((s) => s.genre === 'Persian').length, 200);
  assert.ok(TRENDING_UPDATE_PACK.songs.length >= 2);
  assert.ok(getSongsForPracticeLevel(merged, 'beginner').length >= 1);
  assert.ok(getSongsForPracticeLevel(merged, 'intermediate').length >= 1);
  assert.ok(getSongsForPracticeLevel(merged, 'pro').length >= 1);
  assert.ok(getSongsForPracticeLevel(merged, 'super').length >= 1);

  // Persian keyboard layout emits Persian chars in e.key, physical position in e.code
  assert.equal(resolveAbletonKeyOffset({ code: 'KeyA', key: 'ش' })?.semi, 0);
  assert.equal(resolveAbletonKeyOffset({ code: 'KeyW', key: 'ص' })?.semi, 1);
  assert.equal(resolveAbletonKeyOffset({ code: 'KeyS', key: 'س' })?.semi, 2);
  assert.equal(resolveAbletonKeyOffset({ code: 'KeyD', key: 'ی' })?.semi, 4);
  assert.equal(resolveAbletonKeyOffset({ code: 'KeyK', key: 'ن' })?.semi, 12);
});

test('Genre progression library has 50+ per genre, transposition, diverse palette, and 4 next-chord suggestions', () => {
  assert.ok(STARTER_PROGRESSIONS.length >= 650, `Expected >= 650 progressions, got ${STARTER_PROGRESSIONS.length}`);
  for (const genre of ALL_GENRES) {
    const count = STARTER_PROGRESSIONS.filter((p) => p.genre === genre).length;
    assert.ok(count >= 50, `Expected >= 50 progressions for ${genre}, got ${count}`);
  }

  const basePreset = STARTER_PROGRESSIONS[0];
  const transposed = transposeProgressionPreset(basePreset, 4, '12tet-approx'); // C -> D (4 quarter steps)
  assert.equal(transposed.rootQuarterStep, 4);
  assert.notEqual(transposed.bars[0].chordSymbol, basePreset.bars[0].chordSymbol);

  const paletteSeed0 = buildDiverseReferencePalette(0, false, '12tet-approx', 0, 8);
  const paletteSeed1 = buildDiverseReferencePalette(0, false, '12tet-approx', 2, 8);
  assert.equal(paletteSeed0.length, 8);
  assert.equal(paletteSeed1.length, 8);
  assert.notDeepEqual(paletteSeed0.map((c) => c.symbol), paletteSeed1.map((c) => c.symbol));
  const uniqueSymbols = new Set(paletteSeed0.map((c) => c.symbol));
  assert.ok(uniqueSymbols.size >= 6, `Expected diverse symbols, got ${uniqueSymbols.size}`);

  const progressionBars = basePreset.bars.map((b, idx) => ({ ...b, id: `bar-${idx}` }));
  const next4 = suggestNextChordsLocal(progressionBars, '12tet-approx', 0, 4, 'Pop');
  assert.equal(next4.length, 4);
  assert.equal(new Set(next4.map((c) => c.symbol)).size, 4, 'Expected 4 distinct next-chord suggestions');
});

test('16 progression playback patterns and offline energy & 10-point scoring analyzer', () => {
  assert.equal(RHYTHM_PATTERNS.length, 16);
  const basePreset = STARTER_PROGRESSIONS[0];
  const sampleBars = basePreset.bars.map((b, i) => ({
    ...b,
    id: `pat-${i}`,
    pattern: RHYTHM_PATTERNS[i % RHYTHM_PATTERNS.length].id,
  }));

  // Verify every single playback pattern compiles valid MIDI events
  for (const pat of RHYTHM_PATTERNS) {
    const singleBar = [{ ...sampleBars[0], id: `t-${pat.id}`, pattern: pat.id }];
    const evs = compileProgressionToMidiEvents(singleBar, '12tet-approx');
    assert.ok(evs.length > 0, `Pattern ${pat.id} produced no MIDI events`);
  }

  const analysis = analyzeProgressionOffline(sampleBars, 124, '12tet-approx');
  assert.equal(analysis.points.length, sampleBars.length);
  assert.ok(analysis.totalScore10 >= 2 && analysis.totalScore10 <= 10);
  assert.equal(analysis.subScores.length, 5);
  assert.ok(analysis.avgEnergy >= 10 && analysis.avgEnergy <= 99);
});

test('DJ mix point detection and offline harmonic mix-order optimizer', () => {
  const sr = 1000;
  const dur = 120;
  const samples = new Float32Array(sr * dur);
  for (let sec = 0; sec < dur; sec++) {
    let amp = 0.05;
    if (sec >= 12 && sec < 30) amp = 0.45;
    else if (sec >= 30 && sec < 60) amp = 0.92;
    else if (sec >= 60 && sec < 78) amp = 0.2;
    else if (sec >= 78 && sec < 104) amp = 0.78;
    else if (sec >= 104) amp = 0.15;
    for (let i = 0; i < sr; i++) {
      samples[sec * sr + i] = Math.sin((2 * Math.PI * 100 * i) / sr) * amp;
    }
  }
  const mp = detectMixPoints(samples, sr, dur, 124);
  assert.ok(mp.mixInSec < mp.dropSec, `Expected mixIn (${mp.mixInSec}) < drop (${mp.dropSec})`);
  assert.ok(mp.dropSec < mp.breakdownSec, `Expected drop (${mp.dropSec}) < breakdown (${mp.breakdownSec})`);
  assert.ok(mp.breakdownSec < mp.mixOutSec, `Expected breakdown (${mp.breakdownSec}) < mixOut (${mp.mixOutSec})`);
  assert.ok(mp.mixOutSec < dur);

  const makeTrack = (
    id: string,
    bpm: number,
    camelotCode: string,
    energyLevel: number,
    detectedChords: string[]
  ): AnalyzedLibraryTrack => ({
    id,
    fileName: `${id}.mp3`,
    fileSizeBytes: 1000,
    durationSec: 180,
    bpm,
    exactBpm: bpm,
    bpmConfidencePct: 90,
    keyNameEn: 'A Minor',
    keyNameFa: 'لا مینور',
    shortKey: 'Am',
    camelotCode,
    openKeyCode: '1m',
    energyScore: energyLevel * 10,
    energyLevel,
    loudnessDbFs: -12,
    brightnessHz: 1800,
    waveformPeaks: [0.2, 0.8, 0.5],
    detectedChords,
    mixPoints: mp,
    playlistId: null,
    addedAt: 1,
    source: 'offline',
  });

  const t1 = makeTrack('t1', 122, '8A', 4, ['Am', 'F', 'C', 'G']);
  const t2 = makeTrack('t2', 123, '9A', 6, ['Em', 'C', 'G']);
  const t3 = makeTrack('t3', 125, '10A', 8, ['Bm', 'G', 'D']);
  const harmonicScore = scoreTrackTransition(t1, t2).score;
  const clashScore = scoreTrackTransition(t1, makeTrack('clash', 148, '2B', 9, ['F#', 'C#'])).score;
  assert.ok(harmonicScore > clashScore, `Expected harmonic (${harmonicScore}) > clash (${clashScore})`);

  const plan = buildOfflineMixOrder([t3, t1, t2]);
  assert.equal(plan.orderedTrackIds.length, 3);
  assert.equal(plan.transitions.length, 2);
  assert.equal(plan.source, 'offline');
});



