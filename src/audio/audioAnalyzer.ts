import { mapScaleToCamelot } from '../theory/camelot.ts';
import type { ChordQuality } from '../theory/types.ts';

export const MAX_AUDIO_ANALYSIS_SECONDS = 540; // Strictly 9 minutes (9 * 60)

const NOTE_NAMES_12 = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PERSIAN_NOTE_NAMES_12 = ['دو', 'دو دیز', 'ر', 'می بمل', 'می', 'فا', 'فا دیز', 'سل', 'لا بمل', 'لا', 'سی بمل', 'سی'];

// Krumhansl-Schmuckler tonal key profiles (empirically derived)
const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

// Temperley tonal key profiles (pop/modern music optimized)
const TEMP_MAJOR = [5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0];
const TEMP_MINOR = [5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 1.5, 4.0];

export interface KeyCandidate {
  rootPc: number;
  mode: 'major' | 'minor';
  keyNameEn: string;
  keyNameFa: string;
  shortKey: string;
  camelotCode: string;
  openKeyCode: string;
  confidencePct: number;
  score: number;
}

export interface DetectedAudioChord {
  timeSec: number;
  rootPc: number;
  quality: ChordQuality;
  symbol: string;
}

export interface AudioAnalysisResult {
  fileName: string;
  fileSizeBytes: number;
  durationSec: number;
  sampleRate: number;
  channels: number;
  bpm: number;
  exactBpm: number;
  bpmConfidencePct: number;
  altBpm: number | null;
  primaryKey: KeyCandidate;
  topKeys: KeyCandidate[];
  chromagram: number[]; // 12 normalized values (0..1) C..B
  energyScore: number; // 0..100
  loudnessDbFs: number; // RMS dBFS
  brightnessHz: number;
  waveformPeaks: number[]; // 120 normalized peaks
  detectedChords: DetectedAudioChord[];
  descriptionEn: string;
  descriptionFa: string;
  source: 'offline' | 'online';
  onlineNotes?: string;
}

function rotateArray(arr: number[], shift: number): number[] {
  const n = arr.length;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    out[i] = arr[(i - shift + n) % n];
  }
  return out;
}

function pearsonCorrelation(x: number[], y: number[]): number {
  const n = x.length;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += x[i];
    sumY += y[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  return denom > 1e-12 ? num / denom : 0;
}

function goertzelPower(frame: Float32Array, sampleRate: number, freqHz: number): number {
  const n = frame.length;
  const w = (2 * Math.PI * freqHz) / sampleRate;
  const coeff = 2 * Math.cos(w);
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    s0 = frame[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2) / (n * n);
}

/**
 * Pure DSP multi-octave Pitch Class Chromagram (C2..B5 = 48 musical frequencies).
 * Uses Hann-windowed frames, silence rejection, log compression, and separate bass tracking.
 */
export function computeChromagramFromSamples(
  samples: Float32Array,
  sampleRate: number,
  maxFrames = 72
): { chromagram: number[]; bassChroma: number[] } {
  const frameLen = Math.min(4096, Math.max(1024, Math.pow(2, Math.round(Math.log2(sampleRate * 0.085)))));
  const hann = new Float32Array(frameLen);
  for (let i = 0; i < frameLen; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (frameLen - 1)));
  }

  const totalPossible = Math.max(1, Math.floor((samples.length - frameLen) / (frameLen / 2)));
  const strideFrames = Math.max(1, Math.floor(totalPossible / maxFrames));
  const chroma = new Float64Array(12);
  const bass = new Float64Array(12);
  const frame = new Float32Array(frameLen);

  // Precompute MIDI frequencies C2 (36) .. B5 (83)
  const midiFreqs: Array<{ pc: number; freq: number; isBass: boolean; weight: number }> = [];
  for (let m = 36; m <= 83; m++) {
    const pc = ((m % 12) + 12) % 12;
    const freq = 440 * Math.pow(2, (m - 69) / 12);
    if (freq < sampleRate * 0.42) {
      const oct = Math.floor(m / 12) - 1;
      const weight = oct === 3 || oct === 4 ? 1.15 : oct === 2 ? 0.95 : 0.72;
      midiFreqs.push({ pc, freq, isBass: oct === 2, weight });
    }
  }

  let usedFrames = 0;
  for (let f = 0; f < totalPossible && usedFrames < maxFrames; f += strideFrames) {
    const offset = f * (frameLen >> 1);
    if (offset + frameLen > samples.length) break;

    let energy = 0;
    for (let i = 0; i < frameLen; i++) {
      const s = samples[offset + i];
      energy += s * s;
      frame[i] = s * hann[i];
    }
    const rms = Math.sqrt(energy / frameLen);
    if (rms < 0.008) continue; // Skip silent regions

    const local = new Float64Array(12);
    for (const mf of midiFreqs) {
      const pwr = goertzelPower(frame, sampleRate, mf.freq) * mf.weight;
      const mag = Math.log1p(pwr * 18000);
      local[mf.pc] += mag;
      if (mf.isBass) bass[mf.pc] += mag;
    }

    // Mild local normalization so loud sections don't overwhelm quieter harmonic passages
    let maxLocal = 0;
    for (let i = 0; i < 12; i++) if (local[i] > maxLocal) maxLocal = local[i];
    if (maxLocal > 1e-6) {
      for (let i = 0; i < 12; i++) chroma[i] += local[i] / maxLocal;
      usedFrames++;
    }
  }

  const maxC = Math.max(...Array.from(chroma), 1e-9);
  const maxB = Math.max(...Array.from(bass), 1e-9);
  return {
    chromagram: Array.from(chroma, (v) => Math.round((v / maxC) * 1000) / 1000),
    bassChroma: Array.from(bass, (v) => v / maxB),
  };
}

/**
 * Ensemble Krumhansl-Schmuckler + Temperley + Bass-Register Key Detector.
 */
export function estimateKeyFromChromagram(
  chromagram: number[],
  bassChroma?: number[]
): { primary: KeyCandidate; topKeys: KeyCandidate[] } {
  const candidates: KeyCandidate[] = [];

  for (let rootPc = 0; rootPc < 12; rootPc++) {
    const majKS = pearsonCorrelation(chromagram, rotateArray(KS_MAJOR, rootPc));
    const majTemp = pearsonCorrelation(chromagram, rotateArray(TEMP_MAJOR, rootPc));
    const minKS = pearsonCorrelation(chromagram, rotateArray(KS_MINOR, rootPc));
    const minTemp = pearsonCorrelation(chromagram, rotateArray(TEMP_MINOR, rootPc));

    const bassBoost = bassChroma ? bassChroma[rootPc] * 0.08 : 0;

    const majorScore = majKS * 0.48 + majTemp * 0.44 + bassBoost;
    const minorScore = minKS * 0.48 + minTemp * 0.44 + bassBoost;

    const majCamelot = mapScaleToCamelot('major', rootPc * 2).primary;
    const minCamelot = mapScaleToCamelot('natural-minor', rootPc * 2).primary;

    candidates.push({
      rootPc,
      mode: 'major',
      keyNameEn: `${NOTE_NAMES_12[rootPc]} Major`,
      keyNameFa: `${PERSIAN_NOTE_NAMES_12[rootPc]} ماژور`,
      shortKey: NOTE_NAMES_12[rootPc],
      camelotCode: majCamelot.camelotCode,
      openKeyCode: majCamelot.openKeyCode,
      confidencePct: 0,
      score: majorScore,
    });

    candidates.push({
      rootPc,
      mode: 'minor',
      keyNameEn: `${NOTE_NAMES_12[rootPc]} Minor`,
      keyNameFa: `${PERSIAN_NOTE_NAMES_12[rootPc]} مینور`,
      shortKey: `${NOTE_NAMES_12[rootPc]}m`,
      camelotCode: minCamelot.camelotCode,
      openKeyCode: minCamelot.openKeyCode,
      confidencePct: 0,
      score: minorScore,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const topScore = candidates[0]?.score ?? 0;
  const secondScore = candidates[1]?.score ?? 0;
  const margin = Math.max(0, topScore - secondScore);

  const normalized = candidates.map((c, idx) => {
    const rawConf = Math.max(0, Math.min(1, (c.score + 0.1) / 1.05));
    const pct =
      idx === 0
        ? Math.min(99, Math.max(52, Math.round(rawConf * 82 + margin * 95)))
        : Math.max(12, Math.min(94, Math.round(rawConf * 78)));
    return { ...c, confidencePct: pct };
  });

  return {
    primary: normalized[0],
    topKeys: normalized.slice(0, 3),
  };
}

/**
 * Multi-window onset-energy autocorrelation Tempo (BPM) estimator with octave disambiguation.
 */
export function estimateBpmFromSamples(
  samples: Float32Array,
  sampleRate: number
): { bpm: number; exactBpm: number; confidencePct: number; altBpm: number | null } {
  const hop = Math.max(256, Math.round(sampleRate * 0.016)); // ~16ms hop
  const win = hop * 2;
  const numFrames = Math.floor((samples.length - win) / hop);
  if (numFrames < 60) {
    return { bpm: 120, exactBpm: 120, confidencePct: 30, altBpm: null };
  }

  // Analyze up to 75 seconds from the most energetic middle section for accuracy & speed
  const maxFrames = Math.min(numFrames, Math.floor((75 * sampleRate) / hop));
  const startFrame = Math.max(0, Math.floor((numFrames - maxFrames) * 0.35));

  const env = new Float32Array(maxFrames);
  let prevEnergy = 0;
  let prevLp = 0;
  let prevLpEnergy = 0;

  for (let i = 0; i < maxFrames; i++) {
    const offset = (startFrame + i) * hop;
    let eFull = 0;
    let eLow = 0;
    for (let j = 0; j < win; j++) {
      const s = samples[offset + j];
      eFull += s * s;
      // Simple one-pole lowpass (~220Hz kick emphasis)
      prevLp = prevLp * 0.94 + s * 0.06;
      eLow += prevLp * prevLp;
    }
    const rmsFull = Math.sqrt(eFull / win);
    const rmsLow = Math.sqrt(eLow / win);
    const diffFull = Math.max(0, rmsFull - prevEnergy);
    const diffLow = Math.max(0, rmsLow - prevLpEnergy);
    prevEnergy = rmsFull;
    prevLpEnergy = rmsLow;
    env[i] = diffFull * 0.55 + diffLow * 1.45;
  }

  // Subtract local mean to sharpen rhythmic peaks
  let meanEnv = 0;
  for (let i = 0; i < env.length; i++) meanEnv += env[i];
  meanEnv /= env.length;
  for (let i = 0; i < env.length; i++) env[i] = Math.max(0, env[i] - meanEnv * 0.75);

  const envRate = sampleRate / hop;
  const minBpm = 62;
  const maxBpm = 192;
  const minLag = Math.max(2, Math.floor((envRate * 60) / maxBpm));
  const maxLag = Math.min(Math.floor(env.length * 0.5), Math.ceil((envRate * 60) / minBpm));

  let bestScore = -1;
  let bestLag = Math.round((envRate * 60) / 120);
  const scores = new Map<number, number>();

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < env.length - lag; i++) {
      sum += env[i] * env[i + lag];
      count++;
    }
    // Slight harmonic reinforcement from double-lag
    const lag2 = lag * 2;
    if (lag2 < env.length - 10) {
      let sum2 = 0;
      const c2 = env.length - lag2;
      for (let i = 0; i < c2; i++) sum2 += env[i] * env[i + lag2];
      sum = sum / Math.max(1, count) + (sum2 / Math.max(1, c2)) * 0.45;
    } else {
      sum = sum / Math.max(1, count);
    }

    const candBpm = (envRate * 60) / lag;
    // Gentle Gaussian tempo prior centered around 120 BPM
    const prior = Math.exp(-Math.pow((Math.log2(candBpm / 120)) / 0.52, 2));
    const weighted = sum * (0.55 + 0.45 * prior);
    scores.set(lag, weighted);
    if (weighted > bestScore) {
      bestScore = weighted;
      bestLag = lag;
    }
  }

  // Parabolic interpolation around bestLag for sub-frame BPM accuracy
  const sPrev = scores.get(bestLag - 1) ?? bestScore;
  const sNext = scores.get(bestLag + 1) ?? bestScore;
  const denom = sPrev - 2 * bestScore + sNext;
  const refinedLag = Math.abs(denom) > 1e-12 ? bestLag + 0.5 * ((sPrev - sNext) / denom) : bestLag;

  const exactBpm = Math.max(60, Math.min(200, Math.round(((envRate * 60) / refinedLag) * 10) / 10));
  const roundedBpm = Math.round(exactBpm);

  // Average score for confidence calculation
  let avgScore = 0;
  scores.forEach((v) => {
    avgScore += v;
  });
  avgScore /= Math.max(1, scores.size);
  const ratio = avgScore > 1e-12 ? bestScore / avgScore : 1;
  const confidencePct = Math.max(38, Math.min(98, Math.round(35 + (ratio - 1) * 26)));

  const altBpm = roundedBpm < 92 ? roundedBpm * 2 : roundedBpm > 158 ? Math.round(roundedBpm / 2) : null;

  return {
    bpm: roundedBpm,
    exactBpm,
    confidencePct,
    altBpm,
  };
}

/**
 * Estimates a clean simplified chord sequence across the track using segmented chroma matching.
 */
export function detectChordTimelineFromSamples(
  samples: Float32Array,
  sampleRate: number,
  segments = 16
): DetectedAudioChord[] {
  const segLen = Math.floor(samples.length / segments);
  if (segLen < sampleRate * 0.4) return [];

  const chords: DetectedAudioChord[] = [];
  let lastSymbol = '';

  for (let s = 0; s < segments; s++) {
    const slice = samples.subarray(s * segLen, (s + 1) * segLen);
    const { chromagram } = computeChromagramFromSamples(slice, sampleRate, 6);
    let bestSym = '';
    let bestScore = -1;
    let bestRoot = 0;
    let bestQ: ChordQuality = 'maj';

    for (let r = 0; r < 12; r++) {
      const majScore =
        chromagram[r] * 1.1 + chromagram[(r + 4) % 12] * 0.95 + chromagram[(r + 7) % 12] * 0.85;
      const minScore =
        chromagram[r] * 1.1 + chromagram[(r + 3) % 12] * 0.95 + chromagram[(r + 7) % 12] * 0.85;
      if (majScore > bestScore) {
        bestScore = majScore;
        bestRoot = r;
        bestQ = 'maj';
        bestSym = NOTE_NAMES_12[r];
      }
      if (minScore > bestScore) {
        bestScore = minScore;
        bestRoot = r;
        bestQ = 'min';
        bestSym = `${NOTE_NAMES_12[r]}m`;
      }
    }

    if (bestScore > 0.6 && bestSym !== lastSymbol) {
      lastSymbol = bestSym;
      chords.push({
        timeSec: Math.round(((s * segLen) / sampleRate) * 10) / 10,
        rootPc: bestRoot,
        quality: bestQ,
        symbol: bestSym,
      });
    }
  }
  return chords.slice(0, 12);
}

export function buildAnalysisDescription(result: Omit<AudioAnalysisResult, 'descriptionEn' | 'descriptionFa'>): {
  descriptionEn: string;
  descriptionFa: string;
} {
  const chordLine =
    result.detectedChords.length > 0
      ? result.detectedChords.map((c) => c.symbol).join(' -> ')
      : '—';

  const descriptionEn = [
    `Analyzed by Chordi (${result.source === 'online' ? 'Online AI' : 'Offline DSP'})`,
    `Key: ${result.primaryKey.keyNameEn} (${result.primaryKey.camelotCode} / ${result.primaryKey.openKeyCode}) — ${result.primaryKey.confidencePct}% confidence`,
    `Tempo: ${result.bpm} BPM (${result.exactBpm} exact)`,
    `Energy: ${result.energyScore}/100 | Loudness: ${result.loudnessDbFs} dBFS | Brightness: ${result.brightnessHz} Hz`,
    `Detected Chords: ${chordLine}`,
  ].join(' | ');

  const descriptionFa = [
    `تحلیل شده توسط کوردی (${result.source === 'online' ? 'هوش مصنوعی آنلاین' : 'موتور آفلاین'})`,
    `گام اصلی: ${result.primaryKey.keyNameFa} (${result.primaryKey.camelotCode} / ${result.primaryKey.openKeyCode}) — اطمینان ${result.primaryKey.confidencePct}%`,
    `سرعت: ${result.bpm} ضرب در دقیقه`,
    `انرژی: ${result.energyScore}/100 | بلندی: ${result.loudnessDbFs} دسی‌بل | روشنایی: ${result.brightnessHz} هرتز`,
    `آکوردهای شناسایی‌شده: ${chordLine}`,
  ].join(' | ');

  return { descriptionEn, descriptionFa };
}

/**
 * Full offline audio file analyzer (browser Web Audio API).
 * Strictly enforces MAX_AUDIO_ANALYSIS_SECONDS = 540 (9 minutes).
 */
export async function analyzeAudioFileOffline(
  file: File,
  onProgress?: (pct: number, stage: string) => void
): Promise<AudioAnalysisResult> {
  onProgress?.(10, 'decoding');
  const arrayBuffer = await file.arrayBuffer();

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    void ctx.close().catch(() => {});
  }

  if (decoded.duration > MAX_AUDIO_ANALYSIS_SECONDS) {
    throw new Error('DURATION_EXCEEDED');
  }

  onProgress?.(32, 'mixing');
  // Downmix stereo/multi-channel to mono Float32Array
  const length = decoded.length;
  const numCh = decoded.numberOfChannels;
  const mono = new Float32Array(length);
  for (let ch = 0; ch < numCh; ch++) {
    const data = decoded.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      mono[i] += data[i] / numCh;
    }
  }

  // Loudness RMS, Waveform Peaks (120 bars), & Spectral Brightness proxy (ZCR)
  const bars = 120;
  const blockSize = Math.max(1, Math.floor(length / bars));
  const peaks: number[] = [];
  let sumSq = 0;
  let zcrCount = 0;
  for (let b = 0; b < bars; b++) {
    const start = b * blockSize;
    const end = Math.min(length, start + blockSize);
    let maxAbs = 0;
    for (let i = start; i < end; i++) {
      const s = mono[i];
      const abs = Math.abs(s);
      if (abs > maxAbs) maxAbs = abs;
      sumSq += s * s;
      if (i > start && (mono[i - 1] >= 0) !== (s >= 0)) zcrCount++;
    }
    peaks.push(Math.round(maxAbs * 1000) / 1000);
  }
  const rms = Math.sqrt(sumSq / Math.max(1, length));
  const loudnessDbFs = Math.round(20 * Math.log10(Math.max(rms, 1e-6)) * 10) / 10;
  const brightnessHz = Math.round(((zcrCount / Math.max(1, length)) * decoded.sampleRate) / 2);
  const energyScore = Math.max(8, Math.min(99, Math.round((loudnessDbFs + 34) * 3.1)));

  onProgress?.(58, 'tempo');
  const tempo = estimateBpmFromSamples(mono, decoded.sampleRate);

  onProgress?.(78, 'key');
  const { chromagram, bassChroma } = computeChromagramFromSamples(mono, decoded.sampleRate, 80);
  const keyResult = estimateKeyFromChromagram(chromagram, bassChroma);

  onProgress?.(92, 'chords');
  const detectedChords = detectChordTimelineFromSamples(mono, decoded.sampleRate, 16);

  onProgress?.(100, 'done');

  const partial: Omit<AudioAnalysisResult, 'descriptionEn' | 'descriptionFa'> = {
    fileName: file.name,
    fileSizeBytes: file.size,
    durationSec: Math.round(decoded.duration * 10) / 10,
    sampleRate: decoded.sampleRate,
    channels: decoded.numberOfChannels,
    bpm: tempo.bpm,
    exactBpm: tempo.exactBpm,
    bpmConfidencePct: tempo.confidencePct,
    altBpm: tempo.altBpm,
    primaryKey: keyResult.primary,
    topKeys: keyResult.topKeys,
    chromagram,
    energyScore,
    loudnessDbFs,
    brightnessHz,
    waveformPeaks: peaks,
    detectedChords,
    source: 'offline',
  };

  const { descriptionEn, descriptionFa } = buildAnalysisDescription(partial);
  return { ...partial, descriptionEn, descriptionFa };
}
