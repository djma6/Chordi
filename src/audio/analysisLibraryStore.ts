import type { MixPoints } from './audioAnalyzer.ts';

export const MAX_ACTIVE_BATCH_SIZE = 10;
export const MIN_MIX_SELECTION_SIZE = 8;
export const MAX_MIX_SELECTION_SIZE = 10;
export const ANALYSIS_LIBRARY_STORAGE_KEY = 'chordi_analysis_library_v1';
const HANDLES_DB_NAME = 'chordi_analysis_handles_v1';
const HANDLES_STORE_NAME = 'file_handles';

export interface AnalyzedLibraryTrack {
  id: string;
  fileName: string;
  title?: string;
  artist?: string;
  coverDataUrl?: string;
  filePathHint?: string;
  fileSizeBytes: number;
  durationSec: number;
  bpm: number;
  exactBpm: number;
  bpmConfidencePct: number;
  keyNameEn: string;
  keyNameFa: string;
  shortKey: string;
  camelotCode: string;
  openKeyCode: string;
  energyScore: number; // 0..100
  energyLevel: number; // 1..10 (Mixed In Key style)
  loudnessDbFs: number;
  brightnessHz: number;
  waveformPeaks: number[];
  detectedChords: string[];
  mixPoints: MixPoints;
  playlistId: string | null;
  addedAt: number;
  source: 'offline' | 'online';
  hasStoredHandle?: boolean;
  /** Optional custom order index after applying an AI or offline mix order */
  mixOrderIndex?: number;
}

export interface AnalysisPlaylist {
  id: string;
  name: string;
  createdAt: number;
}

export interface AnalysisLibrarySnapshot {
  tracks: AnalyzedLibraryTrack[];
  playlists: AnalysisPlaylist[];
}

export interface MixTransitionStep {
  fromId: string;
  toId: string;
  score: number; // 0..100
  compatibilityLabelFa: string;
  compatibilityLabelEn: string;
  mixOutSec: number;
  mixInSec: number;
  techniqueFa: string;
  techniqueEn: string;
  sharedChordsNoteFa: string;
  sharedChordsNoteEn?: string;
}

export interface MixOrderSuggestion {
  orderedTrackIds: string[];
  overallNoteFa: string;
  overallNoteEn: string;
  transitions: MixTransitionStep[];
  source: 'offline' | 'ai';
  model?: string;
}

export function loadAnalysisLibrary(): AnalysisLibrarySnapshot {
  try {
    const raw = window.localStorage.getItem(ANALYSIS_LIBRARY_STORAGE_KEY);
    if (!raw) return { tracks: [], playlists: [] };
    const parsed = JSON.parse(raw) as Partial<AnalysisLibrarySnapshot>;
    return {
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
    };
  } catch {
    return { tracks: [], playlists: [] };
  }
}

export function saveAnalysisLibrary(snapshot: AnalysisLibrarySnapshot): void {
  try {
    window.localStorage.setItem(ANALYSIS_LIBRARY_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function energyScoreToLevel(energyScore: number): number {
  return Math.max(1, Math.min(10, Math.round(energyScore / 10)));
}

/* ─────────────────────────── High-Scale IndexedDB Library (1,000+ tracks) ─────────────────────────── */

const LIBRARY_DB_NAME = 'chordi_analysis_library_db_v2';
const TRACKS_STORE_NAME = 'tracks';
const PLAYLISTS_STORE_NAME = 'playlists';

function openLibraryDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(LIBRARY_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TRACKS_STORE_NAME)) {
          const trackStore = db.createObjectStore(TRACKS_STORE_NAME, { keyPath: 'id' });
          trackStore.createIndex('addedAt', 'addedAt', { unique: false });
          trackStore.createIndex('bpm', 'bpm', { unique: false });
          trackStore.createIndex('camelotCode', 'camelotCode', { unique: false });
        }
        if (!db.objectStoreNames.contains(PLAYLISTS_STORE_NAME)) {
          db.createObjectStore(PLAYLISTS_STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadLibraryFromIdb(): Promise<AnalysisLibrarySnapshot> {
  const db = await openLibraryDb();
  if (!db) return loadAnalysisLibrary();

  const readStore = <T,>(storeName: string): Promise<T[]> =>
    new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });

  let tracks = await readStore<AnalyzedLibraryTrack>(TRACKS_STORE_NAME);
  let playlists = await readStore<AnalysisPlaylist>(PLAYLISTS_STORE_NAME);

  // One-time automatic migration from legacy localStorage key if IndexedDB is empty
  if (tracks.length === 0 && playlists.length === 0) {
    const legacy = loadAnalysisLibrary();
    if (legacy.tracks.length > 0 || legacy.playlists.length > 0) {
      tracks = legacy.tracks;
      playlists = legacy.playlists;
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction([TRACKS_STORE_NAME, PLAYLISTS_STORE_NAME], 'readwrite');
          const tStore = tx.objectStore(TRACKS_STORE_NAME);
          const pStore = tx.objectStore(PLAYLISTS_STORE_NAME);
          legacy.tracks.forEach((t) => tStore.put(t));
          legacy.playlists.forEach((p) => pStore.put(p));
          tx.oncomplete = () => {
            try {
              window.localStorage.removeItem(ANALYSIS_LIBRARY_STORAGE_KEY);
            } catch {
              // Ignore
            }
            resolve();
          };
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  }

  tracks.sort((a, b) => b.addedAt - a.addedAt);
  playlists.sort((a, b) => a.createdAt - b.createdAt);
  return { tracks, playlists };
}

export async function putTrackInIdb(track: AnalyzedLibraryTrack): Promise<void> {
  const db = await openLibraryDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(TRACKS_STORE_NAME, 'readwrite');
      tx.objectStore(TRACKS_STORE_NAME).put(track);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function putTracksBulkInIdb(tracks: AnalyzedLibraryTrack[]): Promise<void> {
  if (tracks.length === 0) return;
  const db = await openLibraryDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(TRACKS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(TRACKS_STORE_NAME);
      for (const t of tracks) store.put(t);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteTrackFromIdb(trackId: string): Promise<void> {
  const db = await openLibraryDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(TRACKS_STORE_NAME, 'readwrite');
      tx.objectStore(TRACKS_STORE_NAME).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function putPlaylistInIdb(playlist: AnalysisPlaylist): Promise<void> {
  const db = await openLibraryDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PLAYLISTS_STORE_NAME, 'readwrite');
      tx.objectStore(PLAYLISTS_STORE_NAME).put(playlist);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deletePlaylistFromIdb(playlistId: string): Promise<void> {
  const db = await openLibraryDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PLAYLISTS_STORE_NAME, 'readwrite');
      tx.objectStore(PLAYLISTS_STORE_NAME).delete(playlistId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/* ─────────────────────────── IndexedDB File Handles ─────────────────────────── */

function openHandlesDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(HANDLES_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(HANDLES_STORE_NAME)) {
          db.createObjectStore(HANDLES_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveTrackFileHandle(trackId: string, handle: FileSystemFileHandle): Promise<boolean> {
  const db = await openHandlesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HANDLES_STORE_NAME, 'readwrite');
      tx.objectStore(HANDLES_STORE_NAME).put(handle, trackId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getTrackFileHandle(trackId: string): Promise<FileSystemFileHandle | null> {
  const db = await openHandlesDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HANDLES_STORE_NAME, 'readonly');
      const req = tx.objectStore(HANDLES_STORE_NAME).get(trackId);
      req.onsuccess = () => resolve((req.result as FileSystemFileHandle | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteTrackFileHandle(trackId: string): Promise<void> {
  const db = await openHandlesDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HANDLES_STORE_NAME, 'readwrite');
      tx.objectStore(HANDLES_STORE_NAME).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function resolveFileFromHandle(handle: FileSystemFileHandle): Promise<File | null> {
  try {
    const permCapable = handle as FileSystemFileHandle & {
      queryPermission?: (desc: { mode: 'read' }) => Promise<PermissionState>;
      requestPermission?: (desc: { mode: 'read' }) => Promise<PermissionState>;
    };
    if (typeof permCapable.queryPermission === 'function') {
      const state = await permCapable.queryPermission({ mode: 'read' });
      if (state !== 'granted' && typeof permCapable.requestPermission === 'function') {
        const next = await permCapable.requestPermission({ mode: 'read' });
        if (next !== 'granted') return null;
      }
    }
    return await handle.getFile();
  } catch {
    return null;
  }
}

/* ─────────────────────────── Harmonic & DJ Mix Scoring ─────────────────────────── */

export function parseCamelot(code: string): { num: number; letter: 'A' | 'B' } | null {
  const match = /^\s*(\d{1,2})\s*([ABab])\s*$/.exec(code);
  if (!match) return null;
  const num = Number(match[1]);
  if (num < 1 || num > 12) return null;
  return { num, letter: match[2].toUpperCase() as 'A' | 'B' };
}

/** Returns exact key + ±1 Camelot neighbors + relative Major/Minor key for harmonic filtering */
export function getCompatibleCamelotCodes(code: string): string[] {
  const parsed = parseCamelot(code);
  if (!parsed) return [code];
  const prev = parsed.num === 1 ? 12 : parsed.num - 1;
  const next = parsed.num === 12 ? 1 : parsed.num + 1;
  const altLetter: 'A' | 'B' = parsed.letter === 'A' ? 'B' : 'A';
  return [
    `${parsed.num}${parsed.letter}`,
    `${prev}${parsed.letter}`,
    `${next}${parsed.letter}`,
    `${parsed.num}${altLetter}`,
  ];
}

function circularWheelDistance(a: number, b: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, 12 - d);
}

function signedWheelStep(fromNum: number, toNum: number): number {
  let diff = (toNum - fromNum + 12) % 12;
  if (diff > 6) diff -= 12;
  return diff;
}

function extractChordRoot(symbol: string): string {
  const m = /^([A-G][#b♯♭]?)/.exec(symbol.trim());
  if (!m) return symbol.trim();
  return m[1].replace('♯', '#').replace('♭', 'b');
}

export function formatTimeMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function scoreTrackTransition(
  from: AnalyzedLibraryTrack,
  to: AnalyzedLibraryTrack
): MixTransitionStep {
  const cFrom = parseCamelot(from.camelotCode);
  const cTo = parseCamelot(to.camelotCode);

  let keyScore = 40;
  let keyLabelFa = 'گام متفاوت';
  let keyLabelEn = 'Key Jump';

  if (cFrom && cTo) {
    const dist = circularWheelDistance(cFrom.num, cTo.num);
    const step = signedWheelStep(cFrom.num, cTo.num);
    const sameLetter = cFrom.letter === cTo.letter;

    if (dist === 0 && sameLetter) {
      keyScore = 98;
      keyLabelFa = 'هم‌گام دقیق';
      keyLabelEn = 'Exact Key Match';
    } else if (dist === 0 && !sameLetter) {
      keyScore = 92;
      keyLabelFa = 'ماژور/مینور نسبی';
      keyLabelEn = 'Relative Key Swap';
    } else if (dist === 1 && sameLetter) {
      keyScore = 94;
      keyLabelFa = step === 1 ? 'هماهنگ (+۱ کاملوت)' : 'هماهنگ (-۱ کاملوت)';
      keyLabelEn = step === 1 ? 'Harmonic (+1 Camelot)' : 'Harmonic (-1 Camelot)';
    } else if (dist === 2 && sameLetter && step === 2) {
      keyScore = 80;
      keyLabelFa = 'افزایش انرژی (+۲ کاملوت)';
      keyLabelEn = 'Energy Boost (+2)';
    } else if (dist === 1 && !sameLetter) {
      keyScore = 74;
      keyLabelFa = 'انتقال مورب ملایم';
      keyLabelEn = 'Diagonal Smooth Shift';
    } else if (dist === 2 && sameLetter && step === -2) {
      keyScore = 66;
      keyLabelFa = 'افت ملایم انرژی (-۲)';
      keyLabelEn = 'Energy Drop (-2)';
    } else if (dist <= 3) {
      keyScore = 52;
      keyLabelFa = 'نیاز به میکس کات/فیلتر';
      keyLabelEn = 'Filter/Cut Transition';
    } else {
      keyScore = 30;
      keyLabelFa = 'تضاد گام (ترنزیشن برش)';
      keyLabelEn = 'Clashing Key (Hard Cut)';
    }
  }

  // BPM compatibility (accounting for half/double time)
  const rawDiff = Math.abs(from.bpm - to.bpm);
  const halfDiff = Math.abs(from.bpm - to.bpm * 2);
  const doubleDiff = Math.abs(from.bpm * 2 - to.bpm);
  const bpmDiff = Math.min(rawDiff, halfDiff, doubleDiff);
  const isHalfDouble = bpmDiff < rawDiff && bpmDiff <= 6;

  let bpmScore = 40;
  if (bpmDiff <= 1.5) bpmScore = 100;
  else if (bpmDiff <= 3.5) bpmScore = 92;
  else if (bpmDiff <= 6) bpmScore = 82;
  else if (bpmDiff <= 10) bpmScore = 65;
  else if (bpmDiff <= 16) bpmScore = 48;
  else bpmScore = 25;

  // Energy flow (gradual lift is favored in DJ sets)
  const energyDiff = to.energyLevel - from.energyLevel;
  let energyScore = 75;
  if (energyDiff >= 0 && energyDiff <= 2) energyScore = 96;
  else if (energyDiff === -1) energyScore = 86;
  else if (energyDiff === 3) energyScore = 78;
  else if (energyDiff >= -2 && energyDiff < -1) energyScore = 70;
  else energyScore = 52;

  // Shared chord roots bonus
  const rootsA = new Set(from.detectedChords.map(extractChordRoot).filter(Boolean));
  const rootsB = new Set(to.detectedChords.map(extractChordRoot).filter(Boolean));
  const sharedRoots: string[] = [];
  rootsA.forEach((r) => {
    if (rootsB.has(r)) sharedRoots.push(r);
  });
  const chordBonus = Math.min(10, sharedRoots.length * 3);

  const totalScore = Math.max(
    18,
    Math.min(99, Math.round(keyScore * 0.45 + bpmScore * 0.35 + energyScore * 0.2 + chordBonus * 0.4))
  );

  let techniqueFa: string;
  let techniqueEn: string;
  if (isHalfDouble) {
    techniqueFa = `تمپوی دو/نصف برابر: روی ${formatTimeMmSs(from.mixPoints.mixOutSec)} لوپ بگیرید و با فیلتر به ${formatTimeMmSs(to.mixPoints.mixInSec)} برش بزنید.`;
    techniqueEn = `Half/double-time blend: loop at ${formatTimeMmSs(from.mixPoints.mixOutSec)} and filter into ${formatTimeMmSs(to.mixPoints.mixInSec)}.`;
  } else if (keyScore >= 90 && bpmDiff <= 4) {
    techniqueFa = `میکس طولانی (۱۶ میزانه): با تعویض نرم بیس از ${formatTimeMmSs(from.mixPoints.mixOutSec)} وارد اینتروی ترک بعدی (${formatTimeMmSs(to.mixPoints.mixInSec)}) شوید.`;
    techniqueEn = `Long 16-bar harmonic blend with EQ bass swap from ${formatTimeMmSs(from.mixPoints.mixOutSec)} into ${formatTimeMmSs(to.mixPoints.mixInSec)}.`;
  } else if (keyScore >= 70 && bpmDiff <= 8) {
    techniqueFa = `میکس ۸ میزانه با تنظیم ملایم تمپو و فیلتر های‌پس روی ترک خروجی قبل از ${formatTimeMmSs(to.mixPoints.dropSec)}.`;
    techniqueEn = `8-bar blend with subtle pitch ride and high-pass filter before ${formatTimeMmSs(to.mixPoints.dropSec)}.`;
  } else {
    techniqueFa = `ترنزیشن کوتاه یا کات روی ضرب: از بریک/ریورب یا اکو‌اوت در ${formatTimeMmSs(from.mixPoints.mixOutSec)} برای ورود تمیز به ${formatTimeMmSs(to.mixPoints.mixInSec)} استفاده کنید.`;
    techniqueEn = `Short echo-out / reverb cut at ${formatTimeMmSs(from.mixPoints.mixOutSec)} into ${formatTimeMmSs(to.mixPoints.mixInSec)}.`;
  }

  const sharedChordsNoteFa =
    sharedRoots.length > 0
      ? `آکوردهای مشترک (${sharedRoots.slice(0, 4).join('، ')}) اتصال ملودیک نرمی می‌سازند.`
      : `تفاوت آکوردی زیاد است؛ در قسمت‌های بدون ملودی/پرکاشنی میکس کنید.`;
  const sharedChordsNoteEn =
    sharedRoots.length > 0
      ? `Shared chord roots (${sharedRoots.slice(0, 4).join(', ')}) allow smooth melodic overlap.`
      : `Distinct chord colors; blend over percussive intro/outro sections.`;

  return {
    fromId: from.id,
    toId: to.id,
    score: totalScore,
    compatibilityLabelFa: keyLabelFa,
    compatibilityLabelEn: keyLabelEn,
    mixOutSec: from.mixPoints.mixOutSec,
    mixInSec: to.mixPoints.mixInSec,
    techniqueFa,
    techniqueEn,
    sharedChordsNoteFa,
    sharedChordsNoteEn,
  };
}

/**
 * Deterministic offline DJ set optimizer: starts near the lowest-energy warm-up track
 * and greedily chains the highest-scoring harmonic + BPM + energy transitions.
 */
export function buildOfflineMixOrder(tracks: AnalyzedLibraryTrack[]): MixOrderSuggestion {
  if (tracks.length <= 1) {
    return {
      orderedTrackIds: tracks.map((t) => t.id),
      overallNoteFa: 'برای پیشنهاد ترتیب میکس حداقل ۲ ترک آنالیز شده لازم است.',
      overallNoteEn: 'At least 2 analyzed tracks are needed to build a mix order.',
      transitions: [],
      source: 'offline',
    };
  }

  // Try starting from each track (slightly favoring lower energy openers) and pick the highest total path score
  let bestOrder: AnalyzedLibraryTrack[] = [...tracks];
  let bestTotalScore = -1;
  let bestTransitions: MixTransitionStep[] = [];

  for (let startIdx = 0; startIdx < tracks.length; startIdx++) {
    const start = tracks[startIdx];
    const remaining = tracks.filter((_, idx) => idx !== startIdx);
    const ordered: AnalyzedLibraryTrack[] = [start];
    const transitions: MixTransitionStep[] = [];
    let scoreSum = Math.max(0, 10 - start.energyLevel) * 2.5; // slight warm-up bonus

    while (remaining.length > 0) {
      const curr = ordered[ordered.length - 1];
      let pickIdx = 0;
      let pickStep = scoreTrackTransition(curr, remaining[0]);
      for (let j = 1; j < remaining.length; j++) {
        const cand = scoreTrackTransition(curr, remaining[j]);
        if (cand.score > pickStep.score) {
          pickStep = cand;
          pickIdx = j;
        }
      }
      ordered.push(remaining[pickIdx]);
      transitions.push(pickStep);
      scoreSum += pickStep.score;
      remaining.splice(pickIdx, 1);
    }

    if (scoreSum > bestTotalScore) {
      bestTotalScore = scoreSum;
      bestOrder = ordered;
      bestTransitions = transitions;
    }
  }

  const avgScore =
    bestTransitions.length > 0
      ? Math.round(bestTransitions.reduce((acc, t) => acc + t.score, 0) / bestTransitions.length)
      : 100;

  return {
    orderedTrackIds: bestOrder.map((t) => t.id),
    overallNoteFa: `مرتب‌سازی آفلاین بر اساس چرخه کاملوت، اختلاف تمپو، روند انرژی و آکوردهای مشترک انجام شد (میانگین هماهنگی: ${avgScore}٪).`,
    overallNoteEn: `Offline sort optimized by Camelot wheel, BPM proximity, energy flow, and shared chords (avg compatibility: ${avgScore}%).`,
    transitions: bestTransitions,
    source: 'offline',
  };
}
