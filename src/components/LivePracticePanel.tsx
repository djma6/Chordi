import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Keyboard,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipForward,
  Square,
  Trophy,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  analyzeAudioFileOffline,
  type AudioAnalysisResult,
} from '../audio/audioAnalyzer.ts';
import { buildChordVoicing, CHORD_LIBRARY, formatChordSymbol } from '../theory/chords.ts';
import {
  matchPlayedNotesToTarget,
  type DetectedChordResult,
} from '../theory/liveHarmony.ts';
import {
  getSongsForPracticeLevel,
  type FamousSongProgression,
} from '../data/famousSongsDb.ts';
import { COMPACT_NOTE_12 } from '../theory/tuning.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { CompactChordKeyboard } from './CompactChordKeyboard.tsx';
import { useLanguage } from '../i18n/translations.tsx';
import type {
  InstrumentType,
  PracticeLevel,
  PracticeScoreBreakdown,
  TuningSystem,
} from '../theory/types.ts';

interface LivePracticePanelProps {
  tuning: TuningSystem;
  instrument: InstrumentType;
  liveDetection: DetectedChordResult;
  activeMidiNotes: number[];
  lastQuantizeNotice: string | null;
  abletonKeyboardEnabled: boolean;
  onToggleAbletonKeyboard: () => void;
  keyboardOctave: number;
  onChangeKeyboardOctave: (oct: number) => void;
  sustainOn: boolean;
  onToggleSustain: () => void;
  connectedMidiInputName: string | null;
  allSongs: FamousSongProgression[];
  bestScores: Record<PracticeLevel, number>;
  onRecordPracticeScore: (score: PracticeScoreBreakdown) => void;
  onClearHeldNotes: () => void;
}

interface PracticeTargetItem {
  rootPc: number;
  quality: FamousSongProgression['chords'][number][1];
  bassPc?: number;
  symbol: string;
  songTitle: string;
}

const LEVEL_META: Record<
  PracticeLevel,
  { fa: string; en: string; count: number; defaultSec: number; descFa: string; descEn: string }
> = {
  beginner: {
    fa: 'مبتدی',
    en: 'Beginner',
    count: 6,
    defaultSec: 0,
    descFa: 'با پیش‌نمایش کامل. تا آکورد درست نواخته نشود، آکورد بعدی نشان داده نمی‌شود.',
    descEn: 'Full keyboard preview. Next chord stays hidden until played correctly.',
  },
  intermediate: {
    fa: 'متوسط',
    en: 'Intermediate',
    count: 8,
    defaultSec: 4.5,
    descFa: 'سرعت نمایش آکورد بعدی قابل تنظیم است و در پایان امتیاز از ۱۰۰ محاسبه می‌شود.',
    descEn: 'Adjustable reveal speed with a 100-point breakdown at the end.',
  },
  pro: {
    fa: 'حرفه‌ای',
    en: 'Pro',
    count: 10,
    defaultSec: 3.4,
    descFa: 'توالی‌های پیچیده جز/پاپ و بررسی نوت بیس اسلش‌کوردها با امتیازدهی دقیق.',
    descEn: 'Complex jazz & extended progressions with slash-bass precision scoring.',
  },
  super: {
    fa: 'سوپر',
    en: 'Super',
    count: 10,
    defaultSec: 2.3,
    descFa: 'فقط نام اختصاری آکورد، بدون پیش‌نمایش، سرعت بالا و تعداد باقی‌مانده مخفی!',
    descEn: 'Abbreviation only, no preview, high speed, remaining chord count hidden.',
  },
};

function buildPracticeQueue(
  songs: FamousSongProgression[],
  level: PracticeLevel
): { queue: PracticeTargetItem[]; primaryTitle: string } {
  const pool = getSongsForPracticeLevel(songs, level);
  const targetCount = LEVEL_META[level].count;
  if (pool.length === 0) return { queue: [], primaryTitle: '' };

  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const queue: PracticeTargetItem[] = [];
  const primaryTitle = `${shuffled[0].title} — ${shuffled[0].artist}`;

  for (const song of shuffled) {
    for (const tuple of song.chords) {
      const [rootPc, quality, bassPc] = tuple;
      const rootQ = rootPc * 2;
      const bassQ = typeof bassPc === 'number' ? bassPc * 2 : undefined;
      queue.push({
        rootPc,
        quality,
        bassPc,
        symbol: formatChordSymbol(rootQ, quality, '12tet-approx', bassQ),
        songTitle: `${song.title} — ${song.artist}`,
      });
      if (queue.length >= targetCount) break;
    }
    if (queue.length >= targetCount) break;
  }

  return { queue, primaryTitle };
}

export const LivePracticePanel: React.FC<LivePracticePanelProps> = ({
  tuning,
  instrument,
  liveDetection,
  activeMidiNotes,
  lastQuantizeNotice,
  abletonKeyboardEnabled,
  onToggleAbletonKeyboard,
  keyboardOctave,
  onChangeKeyboardOctave,
  sustainOn,
  onToggleSustain,
  connectedMidiInputName,
  allSongs,
  bestScores,
  onRecordPracticeScore,
  onClearHeldNotes,
}) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';

  const [level, setLevel] = useState<PracticeLevel>('beginner');
  const [intervalSec, setIntervalSec] = useState<number>(4.5);
  const [isRunning, setIsRunning] = useState(false);
  const [queue, setQueue] = useState<PracticeTargetItem[]>([]);
  const [songLabel, setSongLabel] = useState('');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [nextVisible, setNextVisible] = useState(false);
  const [hitFlash, setHitFlash] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [firstTryHits, setFirstTryHits] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [responseTimes, setResponseTimes] = useState<number[]>([]);
  const [missedSymbols, setMissedSymbols] = useState<string[]>([]);
  const [result, setResult] = useState<PracticeScoreBreakdown | null>(null);
  const [timeLeftSec, setTimeLeftSec] = useState<number>(0);

  const chordStartRef = useRef<number>(Date.now());
  const chordMissFlagRef = useRef<boolean>(false);
  const lockedAdvanceRef = useRef<boolean>(false);

  // Backing Track Audio Player with Waveform, Auto-Analysis (BPM/Key) & A-B Region Loop
  const [backingName, setBackingName] = useState<string | null>(null);
  const [backingPlaying, setBackingPlaying] = useState<boolean>(false);
  const [backingLoop, setBackingLoop] = useState<boolean>(true);
  const [backingVolume, setBackingVolume] = useState<number>(0.65);
  const [backingTime, setBackingTime] = useState<number>(0);
  const [backingDuration, setBackingDuration] = useState<number>(0);
  const [backingAnalyzing, setBackingAnalyzing] = useState<boolean>(false);
  const [backingAnalysis, setBackingAnalysis] = useState<AudioAnalysisResult | null>(null);
  const [backingError, setBackingError] = useState<string | null>(null);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [loopEnd, setLoopEnd] = useState<number | null>(null);
  const [loopActive, setLoopActive] = useState<boolean>(false);
  const backingAudioRef = useRef<HTMLAudioElement | null>(null);
  const backingUrlRef = useRef<string | null>(null);
  const backingInputRef = useRef<HTMLInputElement | null>(null);
  const waveRef = useRef<HTMLDivElement | null>(null);
  const waveDragRef = useRef<{ startSec: number; curSec: number; dragged: boolean } | null>(null);
  const backingLoadTokenRef = useRef<number>(0);
  const loopBoundsRef = useRef<{ start: number | null; end: number | null; active: boolean }>({
    start: null,
    end: null,
    active: false,
  });

  useEffect(() => {
    loopBoundsRef.current = { start: loopStart, end: loopEnd, active: loopActive };
  }, [loopStart, loopEnd, loopActive]);

  useEffect(() => {
    return () => {
      if (backingUrlRef.current) URL.revokeObjectURL(backingUrlRef.current);
    };
  }, []);

  // Tight requestAnimationFrame A-B region loop enforcer while backing track plays
  useEffect(() => {
    if (!backingPlaying) return;
    let rafId = 0;
    const tick = () => {
      const el = backingAudioRef.current;
      if (el && !el.paused) {
        const cur = el.currentTime;
        const { start, end, active } = loopBoundsRef.current;
        if (active && start !== null && end !== null && end > start + 0.15 && cur >= end) {
          el.currentTime = start;
          setBackingTime(start);
        } else {
          setBackingTime(cur);
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [backingPlaying]);

  const handleLoadBackingTrack = (file: File | undefined) => {
    if (!file) return;
    const token = ++backingLoadTokenRef.current;
    if (backingUrlRef.current) URL.revokeObjectURL(backingUrlRef.current);
    const url = URL.createObjectURL(file);
    backingUrlRef.current = url;
    setBackingName(file.name);
    setBackingPlaying(false);
    setBackingTime(0);
    setBackingDuration(0);
    setBackingAnalysis(null);
    setBackingError(null);
    setLoopStart(null);
    setLoopEnd(null);
    setLoopActive(false);
    if (backingAudioRef.current) {
      backingAudioRef.current.src = url;
      backingAudioRef.current.volume = backingVolume;
      backingAudioRef.current.loop = backingLoop;
      backingAudioRef.current.load();
    }
    setBackingAnalyzing(true);
    void analyzeAudioFileOffline(file)
      .then((res) => {
        if (backingLoadTokenRef.current !== token) return;
        setBackingAnalysis(res);
        setBackingAnalyzing(false);
      })
      .catch((err) => {
        if (backingLoadTokenRef.current !== token) return;
        const msg = err instanceof Error ? err.message : '';
        setBackingAnalyzing(false);
        setBackingError(
          msg === 'DURATION_EXCEEDED'
            ? isFa
              ? 'مدت فایل بیشتر از ۹ دقیقه است؛ پخش فعال است اما تحلیل خودکار انجام نشد.'
              : 'File exceeds 9:00; playback works without auto-analysis.'
            : isFa
            ? 'تحلیل خودکار این فایل صوتی ممکن نشد.'
            : 'Could not auto-analyze this audio file.'
        );
      });
  };

  const handleClearBackingTrack = () => {
    backingLoadTokenRef.current++;
    if (backingAudioRef.current) {
      backingAudioRef.current.pause();
      backingAudioRef.current.removeAttribute('src');
      backingAudioRef.current.load();
    }
    if (backingUrlRef.current) {
      URL.revokeObjectURL(backingUrlRef.current);
      backingUrlRef.current = null;
    }
    setBackingName(null);
    setBackingPlaying(false);
    setBackingTime(0);
    setBackingDuration(0);
    setBackingAnalysis(null);
    setBackingAnalyzing(false);
    setBackingError(null);
    setLoopStart(null);
    setLoopEnd(null);
    setLoopActive(false);
  };

  const handleClearLoopRegion = () => {
    setLoopStart(null);
    setLoopEnd(null);
    setLoopActive(false);
  };

  const fmtAudioTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const secFromPointer = (clientX: number): number => {
    const el = waveRef.current;
    if (!el || backingDuration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return ratio * backingDuration;
  };

  const currentTarget = isRunning ? queue[currentIdx] ?? null : null;
  const upcomingTarget =
    isRunning && level !== 'beginner' && nextVisible ? queue[currentIdx + 1] ?? null : null;

  const finishSession = useCallback(
    (
      finalCompleted: number,
      finalFirstTry: number,
      finalBestStreak: number,
      finalTimes: number[],
      finalQueue: PracticeTargetItem[],
      finalTitle: string
    ) => {
      setIsRunning(false);
      const total = Math.max(1, finalQueue.length);
      const accRatio = finalCompleted / total;
      const accuracyScore = Math.round(accRatio * 30);

      const avgSec =
        finalTimes.length > 0
          ? finalTimes.reduce((a, b) => a + b, 0) / finalTimes.length
          : 6;
      const parSec = level === 'super' ? 1.8 : level === 'pro' ? 2.8 : level === 'intermediate' ? 3.5 : 5;
      const speedRatio = Math.max(0, Math.min(1, parSec / Math.max(0.6, avgSec)));
      const speedScore = Math.round(speedRatio * 25);

      const streakScore = Math.round(Math.min(1, finalBestStreak / total) * 25);
      const precisionScore = Math.round((finalFirstTry / total) * 20);
      const totalScore = Math.max(0, Math.min(100, accuracyScore + speedScore + streakScore + precisionScore));

      const breakdown: PracticeScoreBreakdown = {
        level,
        totalScore,
        accuracyScore,
        speedScore,
        streakScore,
        precisionScore,
        completedChords: finalCompleted,
        totalChords: total,
        bestStreak: finalBestStreak,
        avgResponseSec: Math.round(avgSec * 10) / 10,
        songTitle: finalTitle,
        completedAt: new Date().toISOString(),
      };
      setResult(breakdown);
      onRecordPracticeScore(breakdown);
    },
    [level, onRecordPracticeScore]
  );

  const startPractice = (selectedLevel: PracticeLevel = level) => {
    const built = buildPracticeQueue(allSongs, selectedLevel);
    setLevel(selectedLevel);
    setQueue(built.queue);
    setSongLabel(built.primaryTitle);
    setCurrentIdx(0);
    setCompletedCount(0);
    setFirstTryHits(0);
    setStreak(0);
    setBestStreak(0);
    setResponseTimes([]);
    setMissedSymbols([]);
    setResult(null);
    setHitFlash(false);
    setNextVisible(selectedLevel !== 'beginner');
    const sec =
      selectedLevel === 'intermediate'
        ? intervalSec
        : selectedLevel === 'pro'
        ? LEVEL_META.pro.defaultSec
        : selectedLevel === 'super'
        ? LEVEL_META.super.defaultSec
        : 0;
    setTimeLeftSec(sec);
    chordStartRef.current = Date.now();
    chordMissFlagRef.current = false;
    lockedAdvanceRef.current = false;
    setIsRunning(true);
    onClearHeldNotes();
  };

  const advanceToNext = useCallback(
    (wasSuccess: boolean) => {
      if (lockedAdvanceRef.current) return;
      lockedAdvanceRef.current = true;

      const elapsedSec = Math.max(0.2, (Date.now() - chordStartRef.current) / 1000);
      const nextCompleted = wasSuccess ? completedCount + 1 : completedCount;
      const nextFirstTry =
        wasSuccess && !chordMissFlagRef.current ? firstTryHits + 1 : firstTryHits;
      const nextStreak = wasSuccess ? streak + 1 : 0;
      const nextBestStreak = Math.max(bestStreak, nextStreak);
      const nextTimes = wasSuccess ? [...responseTimes, elapsedSec] : responseTimes;
      const curTarget = queue[currentIdx];

      if (wasSuccess) {
        setHitFlash(true);
        audioEngine.playSuccessChime();
        setCompletedCount(nextCompleted);
        setFirstTryHits(nextFirstTry);
        setStreak(nextStreak);
        setBestStreak(nextBestStreak);
        setResponseTimes(nextTimes);
      } else {
        setStreak(0);
        if (curTarget) setMissedSymbols((prev) => [...prev, curTarget.symbol]);
      }

      const delayMs = wasSuccess ? 260 : 120;
      window.setTimeout(() => {
        const nextIndex = currentIdx + 1;
        setHitFlash(false);
        lockedAdvanceRef.current = false;
        if (nextIndex >= queue.length) {
          finishSession(nextCompleted, nextFirstTry, nextBestStreak, nextTimes, queue, songLabel);
          return;
        }
        setCurrentIdx(nextIndex);
        chordStartRef.current = Date.now();
        chordMissFlagRef.current = false;
        const nextDur =
          level === 'intermediate'
            ? intervalSec
            : level === 'pro'
            ? LEVEL_META.pro.defaultSec
            : level === 'super'
            ? LEVEL_META.super.defaultSec
            : 0;
        setTimeLeftSec(nextDur);
      }, delayMs);
    },
    [
      bestStreak,
      completedCount,
      currentIdx,
      finishSession,
      firstTryHits,
      intervalSec,
      level,
      queue,
      responseTimes,
      songLabel,
      streak,
    ]
  );

  // Check incoming MIDI / Ableton keyboard notes against current Practice Target
  useEffect(() => {
    if (!isRunning || !currentTarget || lockedAdvanceRef.current) return;
    if (activeMidiNotes.length < 2) return;

    const matched = matchPlayedNotesToTarget(
      activeMidiNotes,
      currentTarget.rootPc * 2,
      currentTarget.quality,
      {
        requireBass: level === 'pro' && typeof currentTarget.bassPc === 'number',
        targetBassQuarterStep:
          typeof currentTarget.bassPc === 'number' ? currentTarget.bassPc * 2 : undefined,
      }
    );

    if (matched) {
      advanceToNext(true);
    } else if (activeMidiNotes.length >= 3) {
      chordMissFlagRef.current = true;
    }
  }, [activeMidiNotes, advanceToNext, currentTarget, isRunning, level]);

  // Countdown timer for Intermediate / Pro / Super levels
  useEffect(() => {
    if (!isRunning || level === 'beginner') return;
    const tick = window.setInterval(() => {
      setTimeLeftSec((prev) => {
        const next = Math.max(0, Math.round((prev - 0.1) * 10) / 10);
        if (next <= 0) {
          advanceToNext(false);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(tick);
  }, [isRunning, level, currentIdx, advanceToNext]);

  const targetVoicing = useMemo(() => {
    if (!currentTarget) return [];
    return buildChordVoicing(
      currentTarget.rootPc * 2,
      currentTarget.quality,
      tuning,
      4,
      0,
      typeof currentTarget.bassPc === 'number' ? currentTarget.bassPc * 2 : undefined
    );
  }, [currentTarget, tuning]);

  const activeNoteLabels = useMemo(() => {
    return liveDetection.activeMidiNotes.map((m) => {
      const pc = ((m % 12) + 12) % 12;
      const oct = Math.floor(m / 12) - 1;
      return `${COMPACT_NOTE_12[pc]}${oct}`;
    });
  }, [liveDetection.activeMidiNotes]);

  const maxTimerSec =
    level === 'intermediate'
      ? intervalSec
      : level === 'pro'
      ? LEVEL_META.pro.defaultSec
      : LEVEL_META.super.defaultSec;

  return (
    <div className="flex flex-col gap-5">
      {/* Backing Audio Track Waveform Player with Auto Analysis & A–B Region Loop */}
      <section className="liquid-glass rounded-2xl px-4 py-3.5 flex flex-col gap-3 text-xs">
        <audio
          ref={backingAudioRef}
          className="hidden"
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            const cur = el.currentTime;
            if (
              loopActive &&
              loopStart !== null &&
              loopEnd !== null &&
              loopEnd > loopStart + 0.15 &&
              cur >= loopEnd
            ) {
              el.currentTime = loopStart;
              setBackingTime(loopStart);
              return;
            }
            setBackingTime(cur);
          }}
          onLoadedMetadata={(e) => setBackingDuration(e.currentTarget.duration || 0)}
          onEnded={() => {
            if (loopActive && loopStart !== null && backingAudioRef.current) {
              backingAudioRef.current.currentTime = loopStart;
              void backingAudioRef.current.play().catch(() => setBackingPlaying(false));
              return;
            }
            if (!backingLoop) setBackingPlaying(false);
          }}
        />
        <input
          ref={backingInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            handleLoadBackingTrack(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {/* Top Row: Track Name, Auto-Detected BPM/Key Badges & Transport */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <Music2 className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                {backingName
                  ? backingName
                  : isFa
                  ? 'پخش موزیک همراه برای تمرین زنده'
                  : 'Backing Audio Track for Practice'}
              </div>
              {!backingName && (
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isFa
                    ? 'فایل صوتی را انتخاب کنید تا شکل موج، تمپو، گام و حلقه تکرار A–B فعال شود'
                    : 'Load any audio track to view its waveform, auto-detected BPM/Key, and A–B region loop'}
                </div>
              )}
            </div>

            {backingAnalyzing && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-100 dark:bg-[#38BDF8]/15 border border-[#0369A1]/35 dark:border-[#38BDF8]/40 text-[#0369A1] dark:text-[#38BDF8] font-semibold">
                <Activity className="w-3.5 h-3.5 animate-pulse" />
                <span>{isFa ? 'در حال تحلیل...' : 'Analyzing...'}</span>
              </span>
            )}

            {backingAnalysis && (
              <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                <span
                  dir="ltr"
                  className="px-2.5 py-1 rounded-lg bg-pink-100 dark:bg-[#EC4899]/18 border border-[#BE185D]/35 dark:border-[#EC4899]/45 text-[#BE185D] dark:text-[#F472B6] font-mono font-bold"
                >
                  {backingAnalysis.bpm} BPM
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-sky-100 dark:bg-[#38BDF8]/18 border border-[#0369A1]/35 dark:border-[#38BDF8]/45 text-[#0369A1] dark:text-[#38BDF8] font-bold">
                  {isFa
                    ? backingAnalysis.primaryKey.keyNameFa
                    : backingAnalysis.primaryKey.keyNameEn}
                </span>
                <span
                  dir="ltr"
                  className="px-2 py-1 rounded-lg bg-purple-100 dark:bg-purple-500/20 border border-purple-500/35 text-purple-800 dark:text-purple-200 font-mono font-bold"
                >
                  {backingAnalysis.primaryKey.camelotCode} / {backingAnalysis.primaryKey.openKeyCode}
                </span>
              </div>
            )}
          </div>

          {backingName ? (
            <div className="flex flex-wrap items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  const el = backingAudioRef.current;
                  if (!el) return;
                  if (backingPlaying) {
                    el.pause();
                    setBackingPlaying(false);
                  } else {
                    if (
                      loopActive &&
                      loopStart !== null &&
                      loopEnd !== null &&
                      (el.currentTime < loopStart || el.currentTime >= loopEnd)
                    ) {
                      el.currentTime = loopStart;
                    }
                    void el.play().then(() => setBackingPlaying(true)).catch(() => setBackingPlaying(false));
                  }
                }}
                className="glass-btn-neon px-3 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1"
              >
                {backingPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{backingPlaying ? (isFa ? 'مکث' : 'Pause') : isFa ? 'پخش' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = backingAudioRef.current;
                  const target = loopActive && loopStart !== null ? loopStart : 0;
                  if (el) {
                    el.pause();
                    el.currentTime = target;
                  }
                  setBackingPlaying(false);
                  setBackingTime(target);
                }}
                className="glass-btn p-1.5 rounded-xl text-slate-700 dark:text-slate-200"
                title={isFa ? 'توقف و بازگشت به ابتدا' : 'Stop'}
              >
                <Square className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !backingLoop;
                  setBackingLoop(next);
                  if (backingAudioRef.current) backingAudioRef.current.loop = next;
                }}
                className={`p-1.5 rounded-xl border ${
                  backingLoop
                    ? 'bg-[#EC4899]/18 border-[#DB2777]/50 text-[#DB2777] dark:text-[#F472B6]'
                    : 'glass-btn text-slate-600 dark:text-slate-400'
                }`}
                title={isFa ? 'تکرار خودکار کل آهنگ' : 'Loop full track'}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
              <label className="flex items-center gap-1 text-slate-600 dark:text-slate-400" title={isFa ? 'ولوم موزیک همراه' : 'Backing volume'}>
                <Volume2 className="w-3.5 h-3.5" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={backingVolume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setBackingVolume(v);
                    if (backingAudioRef.current) backingAudioRef.current.volume = v;
                  }}
                  className="w-16 accent-[#EC4899]"
                />
              </label>
              <button
                type="button"
                onClick={() => backingInputRef.current?.click()}
                className="glass-btn px-2.5 py-1.5 rounded-xl font-semibold text-slate-700 dark:text-slate-200"
              >
                {isFa ? 'تعویض' : 'Change'}
              </button>
              <button
                type="button"
                onClick={handleClearBackingTrack}
                className="p-1.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300"
                title={isFa ? 'حذف موزیک' : 'Remove track'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => backingInputRef.current?.click()}
              className="glass-btn-neon px-3.5 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isFa ? 'انتخاب فایل صوتی' : 'Choose Audio File'}</span>
            </button>
          )}
        </div>

        {/* Interactive Waveform & A–B Region Loop Bar */}
        {backingName && (
          <div className="space-y-2">
            {backingError && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300">{backingError}</div>
            )}

            <div
              ref={waveRef}
              dir="ltr"
              onPointerDown={(e) => {
                if (e.button !== 0 || backingDuration <= 0) return;
                const sec = secFromPointer(e.clientX);
                e.currentTarget.setPointerCapture(e.pointerId);
                waveDragRef.current = { startSec: sec, curSec: sec, dragged: false };
              }}
              onPointerMove={(e) => {
                const d = waveDragRef.current;
                if (!d) return;
                const sec = secFromPointer(e.clientX);
                if (Math.abs(sec - d.startSec) > Math.max(0.35, backingDuration * 0.006)) {
                  d.dragged = true;
                  d.curSec = sec;
                  const a = Math.min(d.startSec, d.curSec);
                  const b = Math.max(d.startSec, d.curSec);
                  setLoopStart(a);
                  setLoopEnd(b);
                  setLoopActive(true);
                }
              }}
              onPointerUp={(e) => {
                const d = waveDragRef.current;
                if (!d) return;
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // Ignore
                }
                if (!d.dragged) {
                  setBackingTime(d.startSec);
                  if (backingAudioRef.current) backingAudioRef.current.currentTime = d.startSec;
                }
                waveDragRef.current = null;
              }}
              onPointerCancel={() => {
                waveDragRef.current = null;
              }}
              className="relative h-16 flex items-center gap-[2px] cursor-crosshair select-none touch-none px-1 rounded-xl bg-slate-100/95 dark:bg-black/50 border border-slate-300 dark:border-white/15 overflow-hidden"
              title={
                isFa
                  ? 'کلیک برای جابه‌جایی · بکشید تا محدوده لوپ A–B انتخاب شود'
                  : 'Click to seek · Drag across waveform to set an A–B loop region'
              }
            >
              {/* Highlighted A–B Loop Overlay */}
              {loopActive &&
                loopStart !== null &&
                loopEnd !== null &&
                backingDuration > 0 &&
                loopEnd > loopStart && (
                  <div
                    style={{
                      left: `${(loopStart / backingDuration) * 100}%`,
                      width: `${((loopEnd - loopStart) / backingDuration) * 100}%`,
                    }}
                    className="absolute inset-y-0 bg-gradient-to-r from-[#0369A1]/22 via-[#EC4899]/24 to-[#0369A1]/22 border-x-2 border-[#DB2777] dark:border-[#F472B6] pointer-events-none z-10"
                  />
                )}

              {/* Waveform Bars */}
              {(backingAnalysis?.waveformPeaks?.length
                ? backingAnalysis.waveformPeaks
                : Array.from({ length: 84 }, (_, i) => 0.16 + 0.12 * Math.abs(Math.sin(i * 0.45)))
              ).map((p, idx, arr) => {
                const pos = idx / arr.length;
                const progress = backingDuration > 0 ? backingTime / backingDuration : 0;
                const passed = pos <= progress;
                return (
                  <div
                    key={idx}
                    style={{ height: `${Math.max(10, Math.round(p * 94))}%` }}
                    className={`flex-1 rounded-full transition-colors ${
                      passed
                        ? 'bg-gradient-to-t from-[#0369A1] to-[#EC4899]'
                        : 'bg-slate-400/55 dark:bg-white/25'
                    }`}
                  />
                );
              })}

              {/* Moving Playhead Line */}
              {backingDuration > 0 && (
                <div
                  style={{ left: `${Math.min(100, (backingTime / backingDuration) * 100)}%` }}
                  className="absolute inset-y-0 w-0.5 bg-[#0369A1] dark:bg-[#38BDF8] shadow-[0_0_8px_rgba(56,189,248,0.85)] pointer-events-none z-20"
                />
              )}
            </div>

            {/* Time Readout & A–B Region Loop Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 font-mono text-slate-700 dark:text-slate-300 tabular-nums" dir="ltr">
                <span>{fmtAudioTime(backingTime)}</span>
                <span className="opacity-50">/</span>
                <span>{fmtAudioTime(backingDuration)}</span>
                {loopActive && loopStart !== null && loopEnd !== null && (
                  <span className="px-2 py-0.5 rounded-md bg-[#EC4899]/15 text-[#BE185D] dark:text-[#F472B6] font-semibold">
                    A {fmtAudioTime(loopStart)} → B {fmtAudioTime(loopEnd)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const t = backingAudioRef.current?.currentTime ?? backingTime;
                    setLoopStart(t);
                    if (loopEnd !== null && loopEnd > t + 0.15) setLoopActive(true);
                  }}
                  className={`px-2 py-1 rounded-lg border font-semibold ${
                    loopStart !== null
                      ? 'bg-sky-100 dark:bg-[#38BDF8]/18 border-[#0369A1]/45 dark:border-[#38BDF8]/50 text-[#0369A1] dark:text-[#38BDF8]'
                      : 'glass-btn text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isFa ? 'نقطه A' : 'Set A'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const t = backingAudioRef.current?.currentTime ?? backingTime;
                    const a = loopStart ?? 0;
                    if (t > a + 0.15) {
                      setLoopStart(a);
                      setLoopEnd(t);
                      setLoopActive(true);
                    }
                  }}
                  className={`px-2 py-1 rounded-lg border font-semibold ${
                    loopEnd !== null
                      ? 'bg-pink-100 dark:bg-[#EC4899]/18 border-[#BE185D]/45 dark:border-[#EC4899]/50 text-[#BE185D] dark:text-[#F472B6]'
                      : 'glass-btn text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isFa ? 'نقطه B' : 'Set B'}
                </button>
                {(loopStart !== null || loopEnd !== null || loopActive) && (
                  <button
                    type="button"
                    onClick={() => setLoopActive((v) => !v)}
                    disabled={loopStart === null || loopEnd === null}
                    className={`px-2 py-1 rounded-lg border font-semibold disabled:opacity-40 ${
                      loopActive
                        ? 'bg-[#DB2777] text-white border-[#DB2777]'
                        : 'glass-btn text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {loopActive
                      ? isFa
                        ? 'لوپ محدوده: روشن'
                        : 'Loop: ON'
                      : isFa
                      ? 'لوپ محدوده: خاموش'
                      : 'Loop: OFF'}
                  </button>
                )}
                {(loopStart !== null || loopEnd !== null) && (
                  <button
                    type="button"
                    onClick={handleClearLoopRegion}
                    className="px-2 py-1 rounded-lg bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-semibold"
                  >
                    {isFa ? 'حذف لوپ' : 'Clear Loop'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      {/* Left: Live MIDI Chord Detector & Ableton Keyboard Controls */}
      <section className="xl:col-span-5 liquid-glass rounded-2xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/12">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {isFa ? 'تشخیص زنده آکورد (میدی / صفحه‌کلید)' : 'Live Chord Detector'}
              </h2>
              <p className="text-xs text-slate-400">
                {connectedMidiInputName
                  ? isFa
                    ? `متصل به ${connectedMidiInputName}`
                    : `Input: ${connectedMidiInputName}`
                  : isFa
                  ? 'آماده دریافت از کیبورد کامپیوتر یا میدی کنترلر'
                  : 'Listening to computer keyboard or MIDI controller'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleSustain}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                sustainOn
                  ? 'bg-[#EC4899]/25 border border-[#EC4899] text-[#EC4899] cyan-glow-subtle'
                  : 'glass-btn text-slate-300'
              }`}
            >
              {isFa
                ? sustainOn
                  ? 'پدال ساستین: روشن'
                  : 'پدال ساستین: خاموش'
                : sustainOn
                ? 'Sustain Pedal: ON'
                : 'Sustain Pedal: OFF'}
            </button>
          </div>

          {/* Detected Chord Readout (locked dimensions — never jumps or resizes while playing) */}
          <div className="rounded-2xl bg-slate-100/90 dark:bg-black/50 border border-slate-300 dark:border-white/12 px-5 py-4 text-center h-[196px] flex flex-col items-center justify-center overflow-hidden">
            {liveDetection.primary ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1">
                <div
                  dir="ltr"
                  className="h-[46px] flex items-center justify-center text-4xl font-display font-bold tracking-tight text-[#0369A1] dark:text-[#38BDF8] drop-shadow-[0_0_24px_rgba(56,189,248,0.45)] truncate max-w-full"
                >
                  {liveDetection.primary.symbol}
                </div>
                <div className="h-[22px] flex items-center justify-center text-xs text-slate-700 dark:text-slate-300 truncate max-w-full">
                  {isFa ? liveDetection.primary.persianName : liveDetection.primary.name}
                </div>
                <div className="h-[22px] flex items-center justify-center text-[11px] text-slate-600 dark:text-slate-400 gap-2 tabular-nums">
                  <span>
                    <strong className="text-[#FF6A2B]">B</strong>{' '}
                    <span dir="ltr">{COMPACT_NOTE_12[liveDetection.primary.bassPitchClass12]}</span>
                  </span>
                  <span>·</span>
                  <span>
                    <strong className="text-[#D97706] dark:text-[#FFD43B]">R</strong>{' '}
                    <span dir="ltr">{COMPACT_NOTE_12[liveDetection.primary.rootPitchClass12]}</span>
                  </span>
                </div>
                <div className="h-[20px] flex items-center justify-center text-[11px] text-slate-500 truncate max-w-full" dir="ltr">
                  {liveDetection.alternates.length > 0
                    ? `${isFa ? 'همچنین: ' : 'Also: '}${liveDetection.alternates.map((a) => a.symbol).join(' · ')}`
                    : '\u00A0'}
                </div>
              </div>
            ) : liveDetection.singleNoteLabel ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1">
                <div dir="ltr" className="h-[46px] flex items-center justify-center text-3xl font-mono font-bold text-[#D97706] dark:text-[#FFD43B]">
                  {liveDetection.singleNoteLabel}
                </div>
                <div className="h-[22px] flex items-center justify-center text-xs text-slate-600 dark:text-slate-400">
                  {isFa
                    ? 'نت تکی — یک یا دو نت دیگر برای تشکیل آکورد بگیرید'
                    : 'Single note — add more notes to detect a chord'}
                </div>
                <div className="h-[42px]" aria-hidden="true" />
              </div>
            ) : (
              <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-xs">
                {isFa
                  ? 'چند کلید را روی میدی کنترلر، کیبورد کامپیوتر (A S D F G H J) یا پیانوی پایین فشار دهید تا نام آکورد، نوت ریشه و بیس بلافاصله نمایش داده شود.'
                  : 'Play keys on your MIDI controller, computer keyboard (A S D F G H J), or piano below to detect chord, root, and bass.'}
              </div>
            )}
          </div>

          {/* Active Notes & Scale-Lock Feedback (fixed row height so layout never shifts) */}
          <div className="h-[34px] flex items-center justify-between gap-2 text-xs overflow-hidden">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0" dir="ltr">
              {activeNoteLabels.length > 0 ? (
                activeNoteLabels.map((lbl, i) => (
                  <span
                    key={`${lbl}-${i}`}
                    className="font-mono font-semibold text-slate-900 dark:text-slate-100 bg-slate-200/80 dark:bg-white/8 px-2 py-0.5 rounded-md border border-slate-300 dark:border-white/12 shrink-0"
                  >
                    {lbl}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  {isFa ? 'نت فعالی فشرده نشده' : 'No active notes'}
                </span>
              )}
            </div>
            <span className="text-[11px] font-mono text-[#DB2777] dark:text-[#EC4899] shrink-0 whitespace-nowrap" dir="ltr">
              {lastQuantizeNotice ? `Scale Lock: ${lastQuantizeNotice}` : ''}
            </span>
          </div>
        </div>

        {/* Ableton-Style Computer Keyboard MIDI Controls */}
        <div className="pt-3 border-t border-white/10 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleAbletonKeyboard}
              className={`px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 font-medium ${
                abletonKeyboardEnabled
                  ? 'bg-[#38BDF8]/20 border border-[#38BDF8]/65 text-[#38BDF8]'
                  : 'glass-btn text-slate-300'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              {isFa
                ? abletonKeyboardEnabled
                  ? 'کیبورد کامپیوتر (Ableton): روشن'
                  : 'کیبورد کامپیوتر: خاموش'
                : abletonKeyboardEnabled
                ? 'Computer MIDI (Ableton): ON'
                : 'Computer MIDI: OFF'}
            </button>

            <div className="flex items-center gap-1.5 bg-black/45 px-2 py-1 rounded-xl border border-white/12">
              <button
                type="button"
                onClick={() => onChangeKeyboardOctave(Math.max(2, keyboardOctave - 1))}
                className="px-1.5 text-slate-300 hover:text-[#38BDF8] font-mono"
              >
                Z −
              </button>
              <span className="font-mono text-[#38BDF8]" dir="ltr">
                C{keyboardOctave}
              </span>
              <button
                type="button"
                onClick={() => onChangeKeyboardOctave(Math.min(5, keyboardOctave + 1))}
                className="px-1.5 text-slate-300 hover:text-[#38BDF8] font-mono"
              >
                X +
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed" dir="ltr">
            White: A S D F G H J K L ; &nbsp;·&nbsp; Black: W E T Y U O P &nbsp;·&nbsp; Pedal: Space
          </p>
        </div>
      </section>

      {/* Right: 4-Level Famous-Songs Chord Practice Arena */}
      <section className="xl:col-span-7 liquid-glass rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/12">
          <div>
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#FFD43B]" />
              {isFa ? 'تمرین چهارسطحی آکورد (آهنگ‌های معروف)' : '4-Level Famous Songs Chord Practice'}
            </h2>
            <p className="text-xs text-slate-400">
              {isFa ? LEVEL_META[level].descFa : LEVEL_META[level].descEn}
            </p>
          </div>
          {bestScores[level] > 0 && (
            <span className="text-xs font-mono text-[#FFD43B] tabular-nums">
              {isFa ? 'بهترین امتیاز:' : 'Best:'} {bestScores[level]}/100
            </span>
          )}
        </div>

        {/* Level Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {(['beginner', 'intermediate', 'pro', 'super'] as PracticeLevel[]).map((lvl) => {
            const active = level === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setLevel(lvl);
                  setIsRunning(false);
                  setResult(null);
                }}
                className={`py-2 px-3 rounded-xl font-semibold transition-all whitespace-nowrap ${
                  active
                    ? lvl === 'super'
                      ? 'bg-[#FF6A2B]/25 border border-[#FF6A2B] text-[#FF8F60] bass-glow-subtle'
                      : 'bg-[#38BDF8]/20 border border-[#38BDF8]/80 text-[#38BDF8] neon-glow-subtle'
                    : 'glass-btn text-slate-300'
                }`}
              >
                {isFa ? LEVEL_META[lvl].fa : LEVEL_META[lvl].en}
              </button>
            );
          })}
        </div>

        {/* Intermediate Reveal Speed Slider */}
        {level === 'intermediate' && !isRunning && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl liquid-glass-subtle text-xs">
            <span className="text-slate-300">
              {isFa ? 'سرعت نمایش و تغییر آکورد بعدی:' : 'Chord advance / reveal speed:'}
            </span>
            <div className="flex items-center gap-2.5">
              <input
                type="range"
                min={2}
                max={8}
                step={0.5}
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value))}
                className="w-32 accent-[#EC4899]"
              />
              <span className="font-mono text-[#EC4899] tabular-nums w-10 text-end" dir="ltr">
                {intervalSec}s
              </span>
            </div>
          </div>
        )}

        {/* Active Practice Stage */}
        {isRunning && currentTarget ? (
          <div
            className={`flex-1 rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
              hitFlash
                ? 'bg-[#38BDF8]/18 border-[#38BDF8] shadow-[0_0_32px_rgba(56,189,248,0.45)]'
                : 'bg-black/45 border-white/12'
            }`}
          >
            {/* Top info bar — HIDE remaining count in SUPER mode */}
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="truncate">{currentTarget.songTitle}</span>
              <div className="flex items-center gap-3 shrink-0 tabular-nums font-mono">
                {level !== 'super' && (
                  <span>
                    {currentIdx + 1} / {queue.length}
                  </span>
                )}
                <span className="text-[#FFD43B]">
                  {isFa ? 'زنجیره:' : 'Streak:'} {streak}
                </span>
              </div>
            </div>

            {/* Timer bar for Intermediate / Pro / Super */}
            {level !== 'beginner' && (
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    timeLeftSec < 1
                      ? 'bg-[#FF6A2B]'
                      : level === 'super'
                      ? 'bg-[#FFD43B]'
                      : 'bg-[#EC4899]'
                  }`}
                  style={{ width: `${Math.min(100, (timeLeftSec / maxTimerSec) * 100)}%` }}
                />
              </div>
            )}

            {/* Target Chord Display */}
            <div className="flex flex-col items-center justify-center py-2 text-center">
              <div
                dir="ltr"
                className={`font-display font-bold tracking-tight ${
                  level === 'super'
                    ? 'text-6xl text-[#FFD43B] drop-shadow-[0_0_26px_rgba(255,212,59,0.55)]'
                    : 'text-5xl text-white drop-shadow-[0_0_22px_rgba(56,189,248,0.4)]'
                }`}
              >
                {currentTarget.symbol}
              </div>

              {level !== 'super' && (
                <div className="text-xs text-slate-400 mt-1">
                  {isFa
                    ? CHORD_LIBRARY[currentTarget.quality]?.persianName
                    : CHORD_LIBRARY[currentTarget.quality]?.name}
                </div>
              )}

              {/* Preview Keyboard — HIDDEN in Super level! */}
              {level !== 'super' && (
                <div className="w-full max-w-[300px] mt-4">
                  <CompactChordKeyboard notes={targetVoicing} size="card" />
                </div>
              )}

              {/* Upcoming Chord — HIDDEN in Beginner until played correctly! */}
              {upcomingTarget && (
                <div className="mt-3 text-xs text-slate-400">
                  {isFa ? 'آکورد بعدی:' : 'Next:'}{' '}
                  <strong className="font-mono text-[#EC4899]" dir="ltr">
                    {upcomingTarget.symbol}
                  </strong>
                </div>
              )}
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10 text-xs">
              <div className="flex items-center gap-2">
                {level !== 'super' && (
                  <button
                    type="button"
                    onClick={() => audioEngine.playChord(targetVoicing, instrument, 96, 1.4)}
                    className="glass-btn px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-[#38BDF8]"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {isFa ? 'شنیدن مرجع' : 'Hear Chord'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => advanceToNext(false)}
                  className="glass-btn px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-slate-300"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  {isFa ? 'رد کردن' : 'Skip'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsRunning(false)}
                className="glass-btn px-3 py-1.5 rounded-xl text-rose-300"
              >
                {isFa ? 'پایان' : 'Stop'}
              </button>
            </div>
          </div>
        ) : result ? (
          /* End-of-Session 100-Point Score Breakdown */
          <div className="flex-1 rounded-2xl bg-black/50 border border-[#38BDF8]/40 p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-100">
                  {isFa ? 'کارنامه تمرین' : 'Practice Score Report'}
                </h3>
                <p className="text-xs text-slate-400">
                  {isFa ? LEVEL_META[result.level].fa : LEVEL_META[result.level].en} · {result.songTitle}
                </p>
              </div>
              <div className="text-3xl font-display font-bold text-[#38BDF8] tabular-nums" dir="ltr">
                {result.totalScore} / 100
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="p-3 rounded-xl liquid-glass-subtle">
                <div className="text-slate-400">{isFa ? 'دقت نت‌ها' : 'Accuracy'}</div>
                <div className="text-lg font-mono font-bold text-[#38BDF8] mt-1" dir="ltr">
                  {result.accuracyScore} / 30
                </div>
              </div>
              <div className="p-3 rounded-xl liquid-glass-subtle">
                <div className="text-slate-400">{isFa ? 'سرعت واکنش' : 'Speed'}</div>
                <div className="text-lg font-mono font-bold text-[#EC4899] mt-1" dir="ltr">
                  {result.speedScore} / 25
                </div>
              </div>
              <div className="p-3 rounded-xl liquid-glass-subtle">
                <div className="text-slate-400">{isFa ? 'پیوستگی' : 'Streak Flow'}</div>
                <div className="text-lg font-mono font-bold text-[#FFD43B] mt-1" dir="ltr">
                  {result.streakScore} / 25
                </div>
              </div>
              <div className="p-3 rounded-xl liquid-glass-subtle">
                <div className="text-slate-400">{isFa ? 'دقت بار اول' : 'First-Try'}</div>
                <div className="text-lg font-mono font-bold text-slate-100 mt-1" dir="ltr">
                  {result.precisionScore} / 20
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-300 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
              <span>
                {isFa ? 'تعداد صحیح:' : 'Completed:'} {result.completedChords}/{result.totalChords}
              </span>
              <span>·</span>
              <span>
                {isFa ? 'میانگین زمان:' : 'Avg time:'} <span dir="ltr">{result.avgResponseSec}s</span>
              </span>
              <span>·</span>
              <span>
                {isFa ? 'بهترین زنجیره:' : 'Best streak:'} {result.bestStreak}
              </span>
            </div>

            {missedSymbols.length > 0 && (
              <div className="text-xs text-rose-300/90">
                {isFa ? 'آکوردهای نیازمند تمرین بیشتر:' : 'Review these chords:'}{' '}
                <span className="font-mono" dir="ltr">
                  {Array.from(new Set(missedSymbols)).join(' · ')}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => startPractice(result.level)}
              className="glass-btn-neon py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              {isFa ? 'شروع تمرین جدید' : 'Play Another Round'}
            </button>
          </div>
        ) : (
          /* Ready State */
          <div className="flex-1 rounded-2xl bg-black/40 border border-white/10 p-8 flex flex-col items-center justify-center text-center gap-4">
            <div className="text-sm font-semibold text-slate-200">
              {isFa
                ? `${allSongs.length} آهنگ معروف در دیتابیس فشرده آماده تمرین هستند`
                : `${allSongs.length} famous song progressions ready for practice`}
            </div>
            <p className="text-xs text-slate-400 max-w-md leading-relaxed">
              {isFa
                ? 'آکوردها به‌صورت تصادفی از توالی‌های هم‌خانواده و ملودیک انتخاب می‌شوند. با میدی کنترلر، کیبورد کامپیوتر یا کلیک روی پیانو می‌توانید بنوازید.'
                : 'Melodic progressions are sampled randomly so every run feels musical. Play with MIDI controller, computer keyboard, or on-screen keys.'}
            </p>
            <button
              type="button"
              onClick={() => startPractice(level)}
              className="glass-btn-neon py-2.5 px-6 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4" />
              {isFa ? `شروع تمرین (${LEVEL_META[level].fa})` : `Start ${LEVEL_META[level].en} Practice`}
            </button>
          </div>
        )}
      </section>
    </div>
    </div>
  );
};
