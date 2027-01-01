import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AudioWaveform,
  BookOpen,
  Bookmark,
  Box,
  Check,
  ChevronDown,
  Disc3,
  GraduationCap,
  Layers,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Radio,
  Settings,
  Sliders,
  SlidersHorizontal,
  Square,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getScaleById, resolveScale } from './theory/scales.ts';
import { buildChordVoicing, formatChordSymbol } from './theory/chords.ts';
import {
  TUNING_SYSTEM_CATALOG,
  getCustomKoronCount,
  getCustomTuningOffsets,
  getMicrotonalLiveCentOffset,
  getQuarterToneMeta,
  midiAndCentsToHz,
  normalizeQuarterStep,
  setCustomTuningOffsets,
} from './theory/tuning.ts';
import { mapScaleToCamelot } from './theory/camelot.ts';
import {
  detectChordFromMidiNotes,
  quantizeMidiToScale,
  resolveAbletonKeyOffset,
} from './theory/liveHarmony.ts';
import {
  getMergedSongDatabase,
  loadChordDbState,
  saveChordDbState,
  updateSongChordDatabase,
  type ChordDbState,
} from './data/famousSongsDb.ts';
import type {
  AudioSettings,
  ChordInversion,
  ChordQuality,
  GenreTag,
  InstrumentType,
  MidiNoteEvent,
  MoodTag,
  PracticeLevel,
  PracticeScoreBreakdown,
  ProgressionBar,
  SavedSongProject,
  TimeSignature,
  TuningSystem,
} from './theory/types.ts';
import {
  compileProgressionToMidiEvents,
  getDefaultBeatsForTimeSig,
  getProgressionTotalTicks,
  MIDI_PPQ,
  type ProgressionPreset,
} from './midi/progressionEngine.ts';
import { encodeMidiFile, type MicrotonalMidiMode } from './midi/midiWriter.ts';
import { audioEngine } from './audio/audioEngine.ts';
import {
  detectRuntimeEnvironment,
  emitVirtualMidiNote,
  exportJsonProjectDownload,
  exportMidiFile,
  saveBackupFileWithPicker,
  sendRawMidiBytes,
  setMidiInputListener,
  type RuntimeEnvironment,
} from './platform/desktopBridge.ts';
import { TheoryTreeNav } from './components/TheoryTreeNav.tsx';
import { TheoryExplorer } from './components/TheoryExplorer.tsx';
import { ScaleExplorer } from './components/ScaleExplorer.tsx';
import { CamelotWheel } from './components/CamelotWheel.tsx';
import { ProgressionWorkspace } from './components/ProgressionWorkspace.tsx';
import { MyLibraryPanel } from './components/MyLibraryPanel.tsx';
import { LivePracticePanel } from './components/LivePracticePanel.tsx';
import { MidiEditorPanel } from './components/MidiEditorPanel.tsx';
import { PianoKeyboard } from './components/PianoKeyboard.tsx';
import { GuitarFretboard } from './components/GuitarFretboard.tsx';
import { MiniProgressionBar } from './components/MiniProgressionBar.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { BackupReminderToast } from './components/BackupReminderToast.tsx';
import { ChordiLogo } from './components/ChordiLogo.tsx';
import { PageFooterBanner } from './components/PageFooterBanner.tsx';
import { TutorialPage } from './components/TutorialPage.tsx';
import { AudioAnalysisPanel } from './components/AudioAnalysisPanel.tsx';
import { ChordCubePanel } from './components/ChordCubePanel.tsx';
import { PreviewInstrumentProvider } from './components/CompactChordKeyboard.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { CustomTuningModal } from './components/CustomTuningModal.tsx';
import { UserGuideModal } from './components/UserGuideModal.tsx';
import { APP_VERSION_LABEL } from './version.ts';
import { TUNING_GROUP_LABELS_I18N, TUNING_OPTIONS_I18N, useLanguage } from './i18n/translations.tsx';

type WorkspaceTab = 'theory' | 'scales' | 'cube' | 'camelot' | 'progression' | 'library' | 'live' | 'midi' | 'analyze' | 'tutorial';

const THEME_STORAGE_KEY = 'chordi_theme_v1';
const AUTO_PLAY_STORAGE_KEY = 'chordi_auto_play_v1';

const PIANO_ROLL_STORAGE_KEY = 'chordi_piano_roll_v1';
const LIBRARY_STORAGE_KEY = 'chordi_my_library_v1';
const LAST_BACKUP_KEY = 'chordi_last_backup_at_v1';
const BACKUP_PATH_KEY = 'chordi_backup_path_hint_v1';
const PRACTICE_SCORES_KEY = 'chordi_practice_best_scores_v1';

const ONE_HOUR_MS = 60 * 60 * 1000;
const BACKUP_CHECK_INTERVAL_MS = 60 * 1000;

const TUNING_GROUP_ORDER = ['standard', 'iranian', 'world', 'custom'] as const;

const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  driverMode: 'web-low-latency',
  bufferSize: 128,
  sampleRate: 48000,
  outputDeviceId: 'default',
  preferredMidiInputId: '',
  preferredMidiInputName: '',
};

const DEFAULT_BEST_SCORES: Record<PracticeLevel, number> = {
  beginner: 0,
  intermediate: 0,
  pro: 0,
  super: 0,
};

interface PersistedProject {
  scaleId: string | null;
  rootQuarterStep: number;
  tuning: TuningSystem;
  instrument: InstrumentType;
  bpm: number;
  swing: number;
  timeSignature: TimeSignature;
  bars: ProgressionBar[];
}

interface FullBackupPayload {
  app: 'Chordi';
  schemaVersion: 2;
  exportedAt: string;
  project: PersistedProject;
  myLibrary: SavedSongProject[];
  audioSettings: AudioSettings;
  chordDbState: ChordDbState;
  bestScores: Record<PracticeLevel, number>;
}

export default function App() {
  const { lang, t } = useLanguage();
  const isFa = lang === 'fa';

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('theory');
  const [showTreeDrawer, setShowTreeDrawer] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isUserGuideOpen, setIsUserGuideOpen] = useState<boolean>(false);
  const [isTuningMenuOpen, setIsTuningMenuOpen] = useState<boolean>(false);
  const [openNavGroup, setOpenNavGroup] = useState<'harmony' | 'compose' | 'practice' | 'settings' | null>(null);
  const [tuningPopoverPos, setTuningPopoverPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 288,
  });
  const [navPopoverPos, setNavPopoverPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 204,
  });
  const [isFloatingPlayerExpanded, setIsFloatingPlayerExpanded] = useState<boolean>(false);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore
    }
    return 'dark';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  const [autoPlayOnClick, setAutoPlayOnClick] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(AUTO_PLAY_STORAGE_KEY);
      if (saved === 'false') return false;
    } catch {
      // Ignore
    }
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem(AUTO_PLAY_STORAGE_KEY, String(autoPlayOnClick));
    } catch {
      // Ignore
    }
  }, [autoPlayOnClick]);

  // Clean standard startup defaults on every launch (general settings reset; Piano Roll & Library persist)
  const [scaleId, setScaleId] = useState<string | null>(null);
  const [rootQuarterStep, setRootQuarterStep] = useState<number>(0);
  const [scaleLockEnabled, setScaleLockEnabled] = useState<boolean>(false);
  const [tuning, setTuning] = useState<TuningSystem>('12tet-approx');
  const [customTuningOffsets, setCustomTuningOffsetsState] = useState<Record<number, number>>(() =>
    getCustomTuningOffsets()
  );
  const [tuningVersion, setTuningVersion] = useState<number>(0);
  const [isCustomTuningOpen, setIsCustomTuningOpen] = useState<boolean>(false);
  const [tuningSearchQuery, setTuningSearchQuery] = useState<string>('');
  const [instrument, setInstrument] = useState<InstrumentType>('piano');
  const [instrumentDockMode, setInstrumentDockMode] = useState<'piano' | 'guitar' | 'split'>('piano');
  const [showAllMicroKeys, setShowAllMicroKeys] = useState<boolean>(false);

  const [bpm, setBpm] = useState<number>(120);
  const [swing, setSwing] = useState<number>(0);
  const swingRef = useRef<number>(0);
  useEffect(() => {
    swingRef.current = swing;
  }, [swing]);
  const [timeSignature, setTimeSignature] = useState<TimeSignature>('4/4');
  const [bars, setBars] = useState<ProgressionBar[]>([]);
  const [selectedBarId, setSelectedBarId] = useState<string | null>(null);
  const [customMidiEvents, setCustomMidiEvents] = useState<MidiNoteEvent[] | null>(null);
  const [microtonalMode, setMicrotonalMode] = useState<MicrotonalMidiMode>('mpe-channels');

  // My Library
  const [myLibrary, setMyLibrary] = useState<SavedSongProject[]>(() => {
    try {
      const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedSongProject[]) : [];
    } catch {
      return [];
    }
  });
  const [playingSongId, setPlayingSongId] = useState<string | null>(null);

  // Audio / MIDI / DB / Backup State (audio settings reset to default on every launch)
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(DEFAULT_AUDIO_SETTINGS);
  const [connectedMidiInputName, setConnectedMidiInputName] = useState<string | null>(null);
  const [chordDbState, setChordDbState] = useState<ChordDbState>(() => loadChordDbState());
  const [bestScores, setBestScores] = useState<Record<PracticeLevel, number>>(() => {
    try {
      const raw = localStorage.getItem(PRACTICE_SCORES_KEY);
      return raw ? { ...DEFAULT_BEST_SCORES, ...(JSON.parse(raw) as Partial<Record<PracticeLevel, number>>) } : DEFAULT_BEST_SCORES;
    } catch {
      return DEFAULT_BEST_SCORES;
    }
  });

  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LAST_BACKUP_KEY);
    } catch {
      return null;
    }
  });
  const [backupPathHint, setBackupPathHint] = useState<string>(() => {
    try {
      return localStorage.getItem(BACKUP_PATH_KEY) || 'Documents/Chordi Backups';
    } catch {
      return 'Documents/Chordi Backups';
    }
  });
  const [backupReminderMode, setBackupReminderMode] = useState<'none' | 'gentle' | 'mandatory'>('none');

  // Live Play & Ableton Computer Keyboard MIDI State
  const [abletonKeyboardEnabled, setAbletonKeyboardEnabled] = useState<boolean>(true);
  const [abletonBaseOctave, setAbletonBaseOctave] = useState<number>(4);
  const [sustainOn, setSustainOn] = useState<boolean>(false);
  const [liveMidiNotes, setLiveMidiNotes] = useState<number[]>([]);
  const [lastQuantizeNotice, setLastQuantizeNotice] = useState<string | null>(null);

  // Progression Filters
  const [selectedMood, setSelectedMood] = useState<MoodTag | 'All'>('All');
  const [selectedGenre, setSelectedGenre] = useState<GenreTag | 'All'>('All');
  const [selectedBpmBand, setSelectedBpmBand] = useState<
    'All' | 'Slow (<95)' | 'Mid (95-119)' | 'Dance (120-128)' | 'Fast (129+)'
  >('All');
  const [selectedFilterKey, setSelectedFilterKey] = useState<number | 'All'>('All');
  const [progressionSearch, setProgressionSearch] = useState<string>('');

  // Default Launch Key: C Major
  const [chordSelection, setChordSelection] = useState<{
    rootQuarterStep: number;
    quality: ChordQuality;
    inversion: ChordInversion;
    bassQuarterStep?: number;
    octave: number;
  }>({
    rootQuarterStep: 0,
    quality: 'maj',
    inversion: 0,
    bassQuarterStep: undefined,
    octave: 4,
  });

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeBarIndex, setActiveBarIndex] = useState<number | null>(null);
  const [volume, setVolume] = useState<number>(0.8);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [runtimeEnv, setRuntimeEnv] = useState<RuntimeEnvironment>({
    isTauri: false,
    os: 'web',
    arch: 'browser',
  });

  const tuningDropdownRef = useRef<HTMLDivElement | null>(null);
  const tuningButtonRef = useRef<HTMLButtonElement | null>(null);
  const tuningPopoverRef = useRef<HTMLDivElement | null>(null);
  const headerNavRef = useRef<HTMLElement | null>(null);
  const navButtonRefs = useRef<Record<'harmony' | 'compose' | 'practice' | 'settings', HTMLButtonElement | null>>({
    harmony: null,
    compose: null,
    practice: null,
    settings: null,
  });
  const navPopoverRef = useRef<HTMLDivElement | null>(null);
  const scalesSectionRef = useRef<HTMLDivElement | null>(null);
  const theorySectionRef = useRef<HTMLDivElement | null>(null);
  const playbackTimersRef = useRef<number[]>([]);
  const heldKeyToQuantizedRef = useRef<Map<string, number>>(new Map());
  const sessionStartRef = useRef<number>(Date.now());
  const lastBackupDismissedAtRef = useRef<number>(0);
  const hasRestoredPianoRollRef = useRef<boolean>(false);
  const liveClearTimerRef = useRef<number | null>(null);

  const allSongs = useMemo(() => getMergedSongDatabase(chordDbState), [chordDbState]);

  const liveDetection = useMemo(
    () => detectChordFromMidiNotes(liveMidiNotes, tuning),
    [liveMidiNotes, tuning]
  );

  // Reset general settings on every launch while preserving Piano Roll (bars + customMidiEvents) & Library
  useEffect(() => {
    void detectRuntimeEnvironment().then(setRuntimeEnv);
    try {
      const savedRoll = localStorage.getItem(PIANO_ROLL_STORAGE_KEY);
      if (savedRoll) {
        const parsed = JSON.parse(savedRoll) as {
          bars?: ProgressionBar[];
          customMidiEvents?: MidiNoteEvent[] | null;
        };
        if (Array.isArray(parsed.bars)) setBars(parsed.bars);
        if (parsed.customMidiEvents === null || Array.isArray(parsed.customMidiEvents)) {
          setCustomMidiEvents(parsed.customMidiEvents);
        }
      }
    } catch {
      // Ignore corrupt storage
    } finally {
      hasRestoredPianoRollRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hasRestoredPianoRollRef.current) return;
    try {
      localStorage.setItem(
        PIANO_ROLL_STORAGE_KEY,
        JSON.stringify({ bars, customMidiEvents })
      );
    } catch {
      // Ignore quota errors
    }
  }, [bars, customMidiEvents]);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(myLibrary));
    } catch {
      // Ignore quota errors
    }
  }, [myLibrary]);

  useEffect(() => {
    audioEngine.setPianoVoice(audioSettings.pianoVoice ?? 'grand');
  }, [audioSettings]);

  // Track scroll position for Dynamic Island player morphing
  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 44);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PRACTICE_SCORES_KEY, JSON.stringify(bestScores));
    } catch {
      // Ignore quota errors
    }
  }, [bestScores]);

  // Audio unlock on first gesture
  useEffect(() => {
    const unlockAudio = () => {
      audioEngine.warmup();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Backup Reminder Notification Schedule:
  // 1) Deferred until after 1 hour of the app being open (no startup popup)
  // 2) Snoozes for another full hour after user dismisses or opens backup dialog
  // 3) Prompts before exiting the app if there is Piano Roll or Library data not backed up this session
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const backupTime = lastBackupAt ? new Date(lastBackupAt).getTime() : 0;
      const refTime = Math.max(
        sessionStartRef.current,
        backupTime,
        lastBackupDismissedAtRef.current
      );
      if (Date.now() - refTime >= ONE_HOUR_MS) {
        setBackupReminderMode('mandatory');
      }
    }, BACKUP_CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [lastBackupAt]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const hasUserWork = bars.length > 0 || myLibrary.length > 0;
      const backedUpThisSession =
        lastBackupAt ? new Date(lastBackupAt).getTime() >= sessionStartRef.current : false;
      if (hasUserWork && !backedUpThisSession) {
        e.preventDefault();
        e.returnValue = isFa
          ? 'قبل از خروج مطمئن شوید از پروژه و کتابخانه خود پشتیبان گرفته‌اید.'
          : 'Please make sure you have backed up your Piano Roll and Library before exiting.';
        return e.returnValue;
      }
      return undefined;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [bars.length, myLibrary.length, lastBackupAt, isFa]);

  // Compute clamped fixed viewport position for portaled dropdown menus
  const computeDropdownPos = useCallback((anchor: HTMLElement | null, menuWidth: number, alignRight: boolean) => {
    if (!anchor) return { top: 0, left: 0, width: menuWidth };
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const estimatedHeight = 220;
    const clampedWidth = Math.min(menuWidth, vw - 16);
    let left = alignRight ? rect.right - clampedWidth : rect.left;
    left = Math.max(8, Math.min(left, vw - clampedWidth - 8));
    let top = rect.bottom + 6;
    if (top + estimatedHeight > vh - 8 && rect.top > estimatedHeight + 16) {
      top = rect.top - estimatedHeight - 6;
    }
    return { top, left, width: clampedWidth };
  }, []);

  useEffect(() => {
    if (!isTuningMenuOpen) return;
    const update = () => {
      setTuningPopoverPos(computeDropdownPos(tuningButtonRef.current, 292, isFa));
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [isTuningMenuOpen, isFa, computeDropdownPos]);

  useEffect(() => {
    if (!openNavGroup) return;
    const update = () => {
      const btn = navButtonRefs.current[openNavGroup];
      setNavPopoverPos(computeDropdownPos(btn, openNavGroup === 'settings' ? 236 : 208, isFa));
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [openNavGroup, isFa, computeDropdownPos]);

  // Close tuning and header dropdowns on outside click / Escape
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTuning =
        (tuningDropdownRef.current && tuningDropdownRef.current.contains(target)) ||
        (tuningPopoverRef.current && tuningPopoverRef.current.contains(target));
      if (!inTuning) {
        setIsTuningMenuOpen(false);
      }
      const inNav =
        (headerNavRef.current && headerNavRef.current.contains(target)) ||
        (navPopoverRef.current && navPopoverRef.current.contains(target));
      if (!inNav) {
        setOpenNavGroup(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTuningMenuOpen(false);
        setOpenNavGroup(null);
        setIsSettingsOpen(false);
        setIsUserGuideOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const resolvedDegrees = useMemo(
    () => (scaleId ? resolveScale(scaleId, rootQuarterStep, tuning) : []),
    [scaleId, rootQuarterStep, tuning, tuningVersion]
  );

  const activeChord = useMemo(() => {
    const rawNotes = buildChordVoicing(
      chordSelection.rootQuarterStep,
      chordSelection.quality,
      tuning,
      chordSelection.octave,
      chordSelection.inversion,
      chordSelection.bassQuarterStep
    );
    const notes =
      tuning === '12tet-approx'
        ? rawNotes
        : rawNotes.map((n) => {
            if (Math.abs(n.centOffset) >= 1) return n;
            const eff = getMicrotonalLiveCentOffset(n.midi, tuning, rootQuarterStep, resolvedDegrees);
            if (Math.abs(eff) < 1) return n;
            return { ...n, centOffset: eff, freqHz: midiAndCentsToHz(n.midi, eff) };
          });
    const label = formatChordSymbol(
      chordSelection.rootQuarterStep,
      chordSelection.quality,
      tuning,
      chordSelection.bassQuarterStep
    );
    return { ...chordSelection, notes, label };
  }, [chordSelection, tuning, resolvedDegrees, rootQuarterStep, tuningVersion]);

  const activeScale = useMemo(() => (scaleId ? getScaleById(scaleId) : null), [scaleId]);
  const camelotBridge = useMemo(
    () => mapScaleToCamelot(scaleId ?? 'major', scaleId ? rootQuarterStep : chordSelection.rootQuarterStep),
    [scaleId, rootQuarterStep, chordSelection.rootQuarterStep]
  );

  const compiledMidiEvents = useMemo(
    () => compileProgressionToMidiEvents(bars, tuning, swing),
    [bars, tuning, swing, tuningVersion]
  );
  const effectiveMidiEvents = customMidiEvents ?? compiledMidiEvents;

  const showToast = useCallback((msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  // Lookup cent offset for live keyboard/MIDI notes so the Tuning System affects live playing
  const resolveLiveCentOffset = useCallback(
    (midi: number): number =>
      getMicrotonalLiveCentOffset(midi, tuning, rootQuarterStep, resolvedDegrees),
    [tuning, resolvedDegrees, rootQuarterStep, tuningVersion]
  );

  const applyTuningSystem = useCallback(
    (id: TuningSystem, openModalIfCustom = true) => {
      setTuning(id);
      setShowAllMicroKeys(id !== '12tet-approx');
      setBars((prev) =>
        prev.map((b) => ({
          ...b,
          chordSymbol: formatChordSymbol(b.rootQuarterStep, b.quality, id, b.bassQuarterStep),
        }))
      );
      setIsTuningMenuOpen(false);
      setTuningSearchQuery('');

      if (id === 'custom' && openModalIfCustom) {
        setIsCustomTuningOpen(true);
      }

      const opt = TUNING_OPTIONS_I18N[lang][id];
      showToast(
        isFa
          ? `سیستم کوک «${opt.label}» فعال شد${id === '12tet-approx' ? '' : ' — کلیدهای ربع‌پرده نمایش داده شد'}`
          : `Tuning "${opt.label}" active${id === '12tet-approx' ? '' : ' — microtonal keys shown'}`
      );

      if (autoPlayOnClick && !(id === 'custom' && openModalIfCustom)) {
        const rootPc = getQuarterToneMeta(rootQuarterStep).pitchClass12;
        const baseMidi = (chordSelection.octave + 1) * 12 + rootPc;
        const nextDegrees = scaleId ? resolveScale(scaleId, rootQuarterStep, id) : undefined;
        [0, 4, 7].forEach((semi, idx) => {
          const m = baseMidi + semi;
          const cent = getMicrotonalLiveCentOffset(m, id, rootQuarterStep, nextDegrees);
          audioEngine.triggerNote(m, cent, instrument, 90, 0.85, idx * 0.22);
        });
      }
    },
    [lang, isFa, autoPlayOnClick, rootQuarterStep, chordSelection.octave, scaleId, instrument, showToast]
  );

  // Unified live note handlers with Scale-Lock quantization & active Tuning System
  const triggerLiveNoteOn = useCallback(
    (rawMidi: number, velocity = 96, keyToken?: string) => {
      const q = quantizeMidiToScale(rawMidi, scaleId, rootQuarterStep, scaleLockEnabled);
      if (q.wasSnapped) {
        setLastQuantizeNotice(`${q.originalLabel} → ${q.quantizedLabel}`);
        window.setTimeout(() => setLastQuantizeNotice(null), 1600);
      }
      if (keyToken) heldKeyToQuantizedRef.current.set(keyToken, q.quantizedMidi);
      const centOffset = resolveLiveCentOffset(q.quantizedMidi);
      audioEngine.noteOn(q.quantizedMidi, centOffset, instrument, velocity);
      if (!keyToken || !keyToken.startsWith('midi-')) {
        emitVirtualMidiNote('noteon', q.quantizedMidi, velocity);
      }
      setLiveMidiNotes((prev) =>
        prev.includes(q.quantizedMidi) ? prev : [...prev, q.quantizedMidi].sort((a, b) => a - b)
      );
    },
    [instrument, rootQuarterStep, scaleId, scaleLockEnabled, resolveLiveCentOffset]
  );

  const triggerLiveNoteOff = useCallback((rawMidi: number, keyToken?: string) => {
    let targetMidi = rawMidi;
    if (keyToken && heldKeyToQuantizedRef.current.has(keyToken)) {
      targetMidi = heldKeyToQuantizedRef.current.get(keyToken)!;
      heldKeyToQuantizedRef.current.delete(keyToken);
    }
    audioEngine.noteOff(targetMidi);
    if (!keyToken || !keyToken.startsWith('midi-')) {
      emitVirtualMidiNote('noteoff', targetMidi, 0);
    }
    setLiveMidiNotes((prev) => prev.filter((m) => m !== targetMidi));
  }, []);

  const toggleSustainPedal = useCallback(() => {
    setSustainOn((prev) => {
      const next = !prev;
      audioEngine.setSustainPedal(next);
      return next;
    });
  }, []);

  // Hardware MIDI Input listener (notes + CC64 sustain pedal)
  useEffect(() => {
    setMidiInputListener((ev) => {
      if (ev.type === 'noteon' && typeof ev.note === 'number') {
        triggerLiveNoteOn(ev.note, ev.velocity ?? 96, `midi-${ev.note}`);
      } else if (ev.type === 'noteoff' && typeof ev.note === 'number') {
        triggerLiveNoteOff(ev.note, `midi-${ev.note}`);
      } else if (ev.type === 'cc' && ev.ccNumber === 64) {
        const isDown = (ev.ccValue ?? 0) >= 64;
        setSustainOn(isDown);
        audioEngine.setSustainPedal(isDown);
      }
    });
    return () => setMidiInputListener(null);
  }, [triggerLiveNoteOn, triggerLiveNoteOff]);

  // Ableton-style Computer Keyboard MIDI listener (layout-independent via KeyboardEvent.code)
  // Fully disabled inside Studio ('midi') so every shortcut & Spacebar belong strictly to Studio.
  useEffect(() => {
    if (activeTab === 'midi') {
      setSustainOn(false);
      audioEngine.setSustainPedal(false);
      return;
    }

    const isEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const releaseAllKeyboardNotes = () => {
      const tokens = Array.from(heldKeyToQuantizedRef.current.entries()).filter(([tok]) =>
        tok.startsWith('kbd-')
      );
      tokens.forEach(([tok, midi]) => {
        heldKeyToQuantizedRef.current.delete(tok);
        audioEngine.noteOff(midi);
      });
      if (tokens.length > 0) {
        const released = new Set(tokens.map(([, midi]) => midi));
        setLiveMidiNotes((prev) => prev.filter((m) => !released.has(m)));
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!abletonKeyboardEnabled || isEditable(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const code = e.code;
      const lowerKey = e.key.toLowerCase();

      if (code === 'KeyZ' || (!code && lowerKey === 'z')) {
        if (!e.repeat) setAbletonBaseOctave((o) => Math.max(2, o - 1));
        return;
      }
      if (code === 'KeyX' || (!code && lowerKey === 'x')) {
        if (!e.repeat) setAbletonBaseOctave((o) => Math.min(5, o + 1));
        return;
      }
      if (code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (!e.repeat) {
          setSustainOn(true);
          audioEngine.setSustainPedal(true);
        }
        return;
      }

      const mapping = resolveAbletonKeyOffset(e);
      if (mapping) {
        e.preventDefault();
        if (!e.repeat && !heldKeyToQuantizedRef.current.has(mapping.token)) {
          const rawMidi = (abletonBaseOctave + 1) * 12 + mapping.semi;
          triggerLiveNoteOn(rawMidi, 100, mapping.token);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!abletonKeyboardEnabled) return;
      const code = e.code;
      if (code === 'Space' || e.key === ' ') {
        setSustainOn(false);
        audioEngine.setSustainPedal(false);
        return;
      }
      const mapping = resolveAbletonKeyOffset(e);
      if (mapping) {
        const rawMidi = (abletonBaseOctave + 1) * 12 + mapping.semi;
        triggerLiveNoteOff(rawMidi, mapping.token);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAllKeyboardNotes);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAllKeyboardNotes);
      releaseAllKeyboardNotes();
    };
  }, [activeTab, abletonKeyboardEnabled, abletonBaseOctave, triggerLiveNoteOn, triggerLiveNoteOff]);

  const stopPlayback = useCallback(() => {
    playbackTimersRef.current.forEach((id) => window.clearTimeout(id));
    playbackTimersRef.current = [];
    audioEngine.stopAll();
    setIsPlaying(false);
    setPlayingSongId(null);
    setActiveBarIndex(null);
  }, []);

  useEffect(() => {
    return () => stopPlayback();
  }, [stopPlayback]);

  // Stop global player whenever entering Studio so Studio's own transport player takes full control
  useEffect(() => {
    if (activeTab === 'midi') {
      stopPlayback();
    }
  }, [activeTab, stopPlayback]);

  // When navigating to 'scales', smoothly scroll to the Scales section inside the unified Theory & Scales page
  useEffect(() => {
    if (activeTab === 'scales') {
      const tmr = window.setTimeout(() => {
        scalesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return () => window.clearTimeout(tmr);
    }
    return undefined;
  }, [activeTab]);

  const scheduleCycle = useCallback(
    (
      eventsToPlay: MidiNoteEvent[],
      barsSnapshot: ProgressionBar[],
      currentBpm: number,
      currentInstrument: InstrumentType
    ) => {
      const msPerTick = 60_000 / (currentBpm * MIDI_PPQ);
      const totalTicks = getProgressionTotalTicks(barsSnapshot);
      const totalMs = Math.max(400, totalTicks * msPerTick);

      let tickCursor = 0;
      barsSnapshot.forEach((bar, bIdx) => {
        const barStartMs = tickCursor * msPerTick;
        const barTimer = window.setTimeout(() => {
          setActiveBarIndex(bIdx);
          setChordSelection({
            rootQuarterStep: bar.rootQuarterStep,
            quality: bar.quality,
            inversion: bar.inversion,
            bassQuarterStep: bar.bassQuarterStep,
            octave: 4 + bar.octaveShift,
          });
        }, barStartMs);
        playbackTimersRef.current.push(barTimer);
        tickCursor += Math.round(bar.beats * MIDI_PPQ);
      });

      eventsToPlay.forEach((ev) => {
        const baseStartMs = ev.startTick * msPerTick;
        const durSec = Math.max(0.12, (ev.durationTick * msPerTick) / 1000);
        const timer = window.setTimeout(() => {
          // Live swing: read current slider value at trigger time so changes apply immediately!
          const liveSwing = swingRef.current;
          const posInBeat = ev.startTick % MIDI_PPQ;
          const isOffbeat8th = Math.abs(posInBeat - MIDI_PPQ / 2) <= 45;
          const extraSwingMs =
            isOffbeat8th && liveSwing > 0
              ? Math.round((Math.max(0, Math.min(100, liveSwing)) / 100) * (MIDI_PPQ / 4)) * msPerTick
              : 0;

          const fireNote = () => {
            audioEngine.triggerNote(ev.midi, ev.centOffset, currentInstrument, ev.velocity, durSec);
            void sendRawMidiBytes([0x90 | (ev.channel & 0x0f), ev.midi, ev.velocity]);
            const offTimer = window.setTimeout(() => {
              void sendRawMidiBytes([0x80 | (ev.channel & 0x0f), ev.midi, 0]);
            }, durSec * 1000);
            playbackTimersRef.current.push(offTimer);
          };

          if (extraSwingMs > 2) {
            const swungTimer = window.setTimeout(fireNote, extraSwingMs);
            playbackTimersRef.current.push(swungTimer);
          } else {
            fireNote();
          }
        }, baseStartMs);
        playbackTimersRef.current.push(timer);
      });

      const loopTimer = window.setTimeout(() => {
        scheduleCycle(eventsToPlay, barsSnapshot, currentBpm, currentInstrument);
      }, totalMs);
      playbackTimersRef.current.push(loopTimer);
    },
    []
  );

  const togglePlayback = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    if (bars.length === 0) {
      showToast(isFa ? 'حداقل یک میزان آکورد برای پخش اضافه کنید.' : 'Add at least one chord bar to play.');
      return;
    }
    setIsPlaying(true);
    setPlayingSongId(null);
    // Pass straight unswung events when playing progression so swingRef applies live without double-shifting
    const rawEventsForLiveSwing =
      customMidiEvents ?? compileProgressionToMidiEvents(bars, tuning, 0);
    const eventsForLiveSwing =
      tuning === '12tet-approx'
        ? rawEventsForLiveSwing
        : rawEventsForLiveSwing.map((ev) => {
            if (Math.abs(ev.centOffset) >= 1) return ev;
            const eff = resolveLiveCentOffset(ev.midi);
            return Math.abs(eff) >= 1 ? { ...ev, centOffset: eff } : ev;
          });
    scheduleCycle(eventsForLiveSwing, bars, bpm, instrument);
  }, [
    isPlaying,
    stopPlayback,
    bars,
    scheduleCycle,
    customMidiEvents,
    tuning,
    bpm,
    instrument,
    showToast,
    isFa,
    resolveLiveCentOffset,
  ]);

  const handlePreviewSavedSong = (song: SavedSongProject) => {
    stopPlayback();
    if (song.bars.length === 0) return;
    swingRef.current = song.swing;
    const events = compileProgressionToMidiEvents(song.bars, song.tuning, 0);
    setIsPlaying(true);
    setPlayingSongId(song.id);
    scheduleCycle(events, song.bars, song.bpm, song.instrument);
  };

  const handleSelectScale = (nextScaleId: string, useDefaultRoot = true) => {
    setScaleId(nextScaleId);
    const sc = getScaleById(nextScaleId);
    const nextRoot = useDefaultRoot ? sc.defaultRootQuarterStep : rootQuarterStep;
    if (useDefaultRoot) setRootQuarterStep(nextRoot);
    const defaultQuality: ChordQuality =
      sc.id === 'segah' || sc.id === 'maqam-rast'
        ? 'neutral'
        : sc.treeGroup === 'major' || sc.id === 'lydian' || sc.id === 'mixolydian'
        ? 'maj'
        : 'min';
    setChordSelection((prev) => ({
      ...prev,
      rootQuarterStep: nextRoot,
      quality: defaultQuality,
      inversion: 0,
      bassQuarterStep: undefined,
    }));
    setActiveTab('scales');
  };

  const handleAddChordToProgression = (
    chordRoot: number,
    quality: ChordQuality,
    degreeLabel?: string,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    const chordSymbol = formatChordSymbol(chordRoot, quality, tuning, bassQuarterStep);
    const barId = `bar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setBars((prev) => {
      const inheritedOctaveShift = prev.length > 0 ? prev[prev.length - 1].octaveShift : 0;
      const newBar: ProgressionBar = {
        id: barId,
        chordSymbol,
        rootQuarterStep: chordRoot,
        quality,
        bassQuarterStep,
        beats: getDefaultBeatsForTimeSig(timeSignature),
        inversion,
        octaveShift: inheritedOctaveShift,
        velocity: 92,
        pattern: instrument === 'guitar' ? 'guitar-strum' : 'arp-up',
        degreeLabel,
      };
      return [...prev, newBar];
    });
    setSelectedBarId(barId);
    setCustomMidiEvents(null);
    showToast(
      isFa ? `آکورد ${chordSymbol} به پروگرشن اضافه شد` : `Added ${chordSymbol} to progression`
    );
  };

  const handleAddMultipleChordsToProgression = (
    chords: Array<{
      rootQuarterStep: number;
      quality: ChordQuality;
      inversion?: ChordInversion;
      bassQuarterStep?: number;
      degreeLabel?: string;
    }>
  ) => {
    if (chords.length === 0) return;
    const now = Date.now();
    const defaultBeats = getDefaultBeatsForTimeSig(timeSignature);
    const addedIds = chords.map((_, idx) => `bar-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`);
    setBars((prev) => {
      const inheritedOctaveShift = prev.length > 0 ? prev[prev.length - 1].octaveShift : 0;
      const addedBars: ProgressionBar[] = chords.map((ch, idx) => ({
        id: addedIds[idx],
        chordSymbol: formatChordSymbol(
          ch.rootQuarterStep,
          ch.quality,
          tuning,
          ch.bassQuarterStep
        ),
        rootQuarterStep: ch.rootQuarterStep,
        quality: ch.quality,
        bassQuarterStep: ch.bassQuarterStep,
        beats: defaultBeats,
        inversion: ch.inversion ?? 0,
        octaveShift: inheritedOctaveShift,
        velocity: 92,
        pattern: instrument === 'guitar' ? 'guitar-strum' : 'arp-up',
        degreeLabel: ch.degreeLabel,
      }));
      return [...prev, ...addedBars];
    });
    setSelectedBarId(addedIds[addedIds.length - 1] ?? null);
    setCustomMidiEvents(null);
    showToast(
      isFa
        ? `${chords.length} آکورد به پروگرشن اضافه شد`
        : `Added ${chords.length} chord(s) to progression`
    );
  };

  const handleAuditionChord = (
    chordRoot: number,
    quality: ChordQuality,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    const targetOctave = bars.length > 0 ? 4 + bars[bars.length - 1].octaveShift : 4;
    setChordSelection({
      rootQuarterStep: chordRoot,
      quality,
      inversion,
      bassQuarterStep,
      octave: targetOctave,
    });
  };

  const handleReorderBars = (fromIndex: number, toIndex: number) => {
    setBars((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    setCustomMidiEvents(null);
  };

  const handleSelectMiniBar = (bar: ProgressionBar) => {
    setSelectedBarId(bar.id);
    const voiced = buildChordVoicing(
      bar.rootQuarterStep,
      bar.quality,
      tuning,
      4 + bar.octaveShift,
      bar.inversion,
      bar.bassQuarterStep
    );
    setChordSelection({
      rootQuarterStep: bar.rootQuarterStep,
      quality: bar.quality,
      inversion: bar.inversion,
      bassQuarterStep: bar.bassQuarterStep,
      octave: 4 + bar.octaveShift,
    });
    if (autoPlayOnClick) {
      audioEngine.playChord(voiced, instrument, bar.velocity, 1.25);
    }
  };

  const handleLoadPreset = (preset: ProgressionPreset) => {
    stopPlayback();
    setScaleId(preset.scaleId);
    setRootQuarterStep(preset.rootQuarterStep);
    setBpm(preset.bpm);
    setTimeSignature(preset.timeSignature);
    const loadedBars = preset.bars.map((b, i) => ({ ...b, id: `bar-${Date.now()}-${i}` }));
    setBars(loadedBars);
    setSelectedBarId(loadedBars[0]?.id ?? null);
    setCustomMidiEvents(null);
    if (loadedBars[0]) {
      setChordSelection({
        rootQuarterStep: loadedBars[0].rootQuarterStep,
        quality: loadedBars[0].quality,
        inversion: loadedBars[0].inversion,
        bassQuarterStep: loadedBars[0].bassQuarterStep,
        octave: 4 + loadedBars[0].octaveShift,
      });
    }
    showToast(
      isFa
        ? `پروگرشن «${preset.name}» بارگذاری شد (${preset.bpm} ضرب در دقیقه)`
        : `Loaded "${preset.name}" (${preset.genre} · ${preset.bpm} BPM)`
    );
  };

  const handleExportMidi = async () => {
    const scaleLabel = activeScale?.name ?? 'Free Chord';
    const scaleSlug = activeScale?.id ?? 'free-chord';
    const bytes = encodeMidiFile({
      events: effectiveMidiEvents,
      bpm,
      timeSignature,
      trackName: `${scaleLabel} - Chordi`,
      microtonalMode,
    });
    const safeName = `${scaleSlug}_${getQuarterToneMeta(chordSelection.rootQuarterStep).shortName.replace(/[^a-zA-Z0-9]/g, '')}_${bpm}bpm.mid`;
    const result = await exportMidiFile(safeName, bytes);
    showToast(
      result.method === 'tauri'
        ? isFa
          ? `فایل میدی در ${result.location} ذخیره شد`
          : `Saved MIDI to ${result.location}`
        : isFa
        ? `فایل ${result.location} دانلود شد (${bytes.byteLength} بایت)`
        : `Downloaded ${result.location} (${bytes.byteLength} bytes)`
    );
  };

  const handleFullBackup = async (pathHint: string) => {
    const payload: FullBackupPayload = {
      app: 'Chordi',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      project: { scaleId, rootQuarterStep, tuning, instrument, bpm, swing, timeSignature, bars },
      myLibrary,
      audioSettings,
      chordDbState,
      bestScores,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    const res = await saveBackupFileWithPicker(
      `chordi-backup-${dateStamp}`,
      pathHint,
      JSON.stringify(payload, null, 2)
    );
    if (res.cancelled) return;
    const nowIso = new Date().toISOString();
    setLastBackupAt(nowIso);
    try {
      localStorage.setItem(LAST_BACKUP_KEY, nowIso);
    } catch {
      // Ignore
    }
    setBackupReminderMode('none');
    showToast(
      isFa
        ? `پشتیبان کامل در ${res.location} ذخیره شد`
        : `Full backup saved to ${res.location}`
    );
  };

  const handleRestoreBackupFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result)) as Partial<FullBackupPayload & PersistedProject>;
        if (raw.project) {
          const p = raw.project;
          if (p.scaleId !== undefined) setScaleId(p.scaleId);
          if (typeof p.rootQuarterStep === 'number') setRootQuarterStep(p.rootQuarterStep);
          if (p.tuning) setTuning(p.tuning);
          if (p.instrument) setInstrument(p.instrument);
          if (typeof p.bpm === 'number') setBpm(p.bpm);
          if (typeof p.swing === 'number') setSwing(p.swing);
          if (p.timeSignature) setTimeSignature(p.timeSignature);
          if (Array.isArray(p.bars)) setBars(p.bars);
        } else {
          if (raw.scaleId !== undefined) setScaleId(raw.scaleId);
          if (typeof raw.rootQuarterStep === 'number') setRootQuarterStep(raw.rootQuarterStep);
          if (raw.tuning) setTuning(raw.tuning);
          if (raw.instrument) setInstrument(raw.instrument);
          if (typeof raw.bpm === 'number') setBpm(raw.bpm);
          if (typeof raw.swing === 'number') setSwing(raw.swing);
          if (raw.timeSignature) setTimeSignature(raw.timeSignature);
          if (Array.isArray(raw.bars)) setBars(raw.bars);
        }
        if (Array.isArray(raw.myLibrary)) setMyLibrary(raw.myLibrary);
        if (raw.audioSettings) setAudioSettings({ ...DEFAULT_AUDIO_SETTINGS, ...raw.audioSettings });
        if (raw.chordDbState) {
          setChordDbState(raw.chordDbState);
          saveChordDbState(raw.chordDbState);
        }
        if (raw.bestScores) setBestScores({ ...DEFAULT_BEST_SCORES, ...raw.bestScores });
        setCustomMidiEvents(null);
        showToast(isFa ? `بک‌آپ ${file.name} با موفقیت بازیابی شد` : `Restored backup ${file.name}`);
      } catch {
        showToast(isFa ? 'فایل پشتیبان نامعتبر است' : 'Invalid backup JSON file');
      }
    };
    reader.readAsText(file);
  };

  const handleResetDefaults = () => {
    stopPlayback();
    setScaleId(null);
    setRootQuarterStep(0);
    setTuning('12tet-approx');
    setInstrument('piano');
    setBpm(120);
    setSwing(0);
    setTimeSignature('4/4');
    setBars([]);
    setSelectedBarId(null);
    setChordSelection({
      rootQuarterStep: 0,
      quality: 'maj',
      inversion: 0,
      bassQuarterStep: undefined,
      octave: 4,
    });
    setAudioSettings(DEFAULT_AUDIO_SETTINGS);
    setCustomMidiEvents(null);
    showToast(isFa ? 'تنظیمات به حالت استاندارد بازنشانی شد' : 'Reset to standard defaults');
  };

  const handleSaveProjectJson = () => {
    const payload: PersistedProject = {
      scaleId,
      rootQuarterStep,
      tuning,
      instrument,
      bpm,
      swing,
      timeSignature,
      bars,
    };
    exportJsonProjectDownload(`${activeScale?.id ?? 'free-chord'}-session`, JSON.stringify(payload, null, 2));
    showToast(isFa ? 'پروژه آفلاین .chordi.json ذخیره شد' : 'Exported offline .chordi.json project');
  };

  const handleUpdateChordDb = async () => {
    try {
      const res = await updateSongChordDatabase(chordDbState);
      setChordDbState(res.state);
      showToast(
        isFa
          ? `دیتابیس آکوردها بروزرسانی شد (${res.addedCount} آهنگ جدید اضافه شد)`
          : `Song database updated (${res.addedCount} new songs added)`
      );
    } catch (err) {
      showToast(
        isFa
          ? `خطا در بروزرسانی دیتابیس: ${String(err)}`
          : `Database update failed: ${String(err)}`
      );
    }
  };

  const handleSaveSong = (song: SavedSongProject) => {
    setMyLibrary((prev) => {
      const idx = prev.findIndex((s) => s.id === song.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = song;
        return next;
      }
      return [song, ...prev];
    });
    showToast(
      isFa ? `قطعه "${song.name}" در کتابخانه من ذخیره شد` : `Saved "${song.name}" to My Library`
    );
  };

  // Mouse click on piano keyboard respects active tuning & pushes note into chord detector in Live mode
  const handlePlayPianoStageKey = (midi: number, centOffset: number) => {
    const q = quantizeMidiToScale(midi, scaleId, rootQuarterStep, scaleLockEnabled);
    if (q.wasSnapped) {
      setLastQuantizeNotice(`${q.originalLabel} → ${q.quantizedLabel}`);
      window.setTimeout(() => setLastQuantizeNotice(null), 1500);
    }
    const effectiveCent =
      tuning === '12tet-approx'
        ? 0
        : Math.abs(centOffset) >= 1
        ? centOffset
        : resolveLiveCentOffset(q.quantizedMidi);
    if (activeTab === 'live') {
      audioEngine.triggerNote(q.quantizedMidi, effectiveCent, instrument, 96, 1.35);
      setLiveMidiNotes((prev) =>
        prev.includes(q.quantizedMidi) ? prev : [...prev, q.quantizedMidi].sort((a, b) => a - b)
      );
      if (liveClearTimerRef.current) window.clearTimeout(liveClearTimerRef.current);
      liveClearTimerRef.current = window.setTimeout(() => {
        setLiveMidiNotes([]);
      }, sustainOn ? 4000 : 1800);
      return;
    }
    audioEngine.triggerNote(q.quantizedMidi, effectiveCent, instrument, 96, 1.2);
  };

  return (
    <PreviewInstrumentProvider
      instrument={instrument}
      bpm={bpm}
      timeSignature={timeSignature}
      autoPlayOnClick={autoPlayOnClick}
    >
    <div className="min-h-screen flex flex-col">
      {/* Top Bar: Luxury Blue-Pink Liquid Glass Header with Brand Icon, Nav Icons, Studio/Academy & Settings LAST */}
      <header className="chordi-header h-15 border-b px-4 md:px-5 flex items-center justify-between gap-3 sticky top-0 z-50 shadow-[0_10px_32px_rgba(0,0,0,0.16)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.28)]">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('theory');
          }}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
        >
          <ChordiLogo size={32} className="transition-transform group-hover:scale-105" />
          <span className="text-lg font-display font-bold tracking-tight brand-gradient-text">
            {t.appName}
          </span>
        </a>

        <nav
          ref={headerNavRef}
          className="flex items-center gap-1 md:gap-1.5 flex-wrap justify-end"
          aria-label={isFa ? 'ناوبری بخش‌های کاری' : 'Workspace Navigation'}
        >
          {/* Direct Tab: Unified Theory & Scales */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('theory');
              setOpenNavGroup(null);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs md:text-sm font-medium border transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'theory' || activeTab === 'scales'
                ? 'bg-gradient-to-r from-[#38BDF8]/18 to-[#EC4899]/16 border-[#38BDF8]/45 text-[#0369A1] dark:text-sky-300 neon-glow-subtle font-semibold'
                : 'border-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-white/8'
            }`}
          >
            <BookOpen className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'theory' || activeTab === 'scales' ? 'text-[#EC4899]' : ''}`} />
            <span>{isFa ? 'تئوری و گام‌ها' : 'Theory & Scales'}</span>
          </button>

          {(
            [
              {
                group: 'harmony' as const,
                label: isFa ? 'مکعب و چرخه' : 'Cube & Wheel',
                Icon: Box,
                items: [
                  { id: 'cube' as const, label: t.navChordCube, Icon: Box },
                  { id: 'camelot' as const, label: t.navCamelot, Icon: Disc3 },
                ],
              },
              {
                group: 'compose' as const,
                label: t.navGroupCompose,
                Icon: Layers,
                items: [
                  { id: 'progression' as const, label: t.navProgression, Icon: Layers },
                  { id: 'midi' as const, label: t.navMidi, Icon: Sliders },
                  { id: 'library' as const, label: t.navLibrary, Icon: Bookmark },
                ],
              },
              {
                group: 'practice' as const,
                label: t.navGroupPractice,
                Icon: Radio,
                items: [
                  { id: 'live' as const, label: t.navLive, Icon: Radio },
                  { id: 'analyze' as const, label: t.navAnalyze, Icon: AudioWaveform },
                ],
              },
            ]
          ).map(({ group, label, Icon, items }) => {
            const isGroupActive = items.some((it) => it.id === activeTab);
            const isOpen = openNavGroup === group;
            return (
              <div key={group} className="relative">
                <button
                  ref={(el) => {
                    navButtonRefs.current[group] = el;
                  }}
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setIsTuningMenuOpen(false);
                    setOpenNavGroup((cur) => {
                      const next = cur === group ? null : group;
                      if (next) {
                        setNavPopoverPos(computeDropdownPos(navButtonRefs.current[next], 208, isFa));
                      }
                      return next;
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs md:text-sm font-medium border transition-all whitespace-nowrap shrink-0 ${
                    isGroupActive || isOpen
                      ? 'bg-gradient-to-r from-[#38BDF8]/18 to-[#EC4899]/16 border-[#38BDF8]/45 text-[#0369A1] dark:text-sky-300 neon-glow-subtle font-semibold'
                      : 'border-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-white/8'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isGroupActive ? 'text-[#EC4899]' : ''}`} />
                  <span>{label}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-100 ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {typeof document !== 'undefined' &&
                  createPortal(
                    <AnimatePresence>
                      {isOpen && (
                        <motion.div
                          ref={navPopoverRef}
                          role="menu"
                          initial={{ opacity: 0, y: -4, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.98 }}
                          transition={{ duration: 0.08 }}
                          dir={isFa ? 'rtl' : 'ltr'}
                          style={{
                            position: 'fixed',
                            top: navPopoverPos.top,
                            left: navPopoverPos.left,
                            width: navPopoverPos.width,
                            zIndex: 9999,
                          }}
                          className="rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-white/22 p-1.5 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)]"
                        >
                          {items.map(({ id, label: itemLabel, Icon: ItemIcon }) => {
                            const active = activeTab === id;
                            return (
                              <button
                                key={id}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setActiveTab(id);
                                  setOpenNavGroup(null);
                                }}
                                className={`w-full text-start px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                                  active
                                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-bold shadow-sm'
                                    : 'text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10'
                                }`}
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <ItemIcon
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      active ? 'text-[#38BDF8] dark:text-[#DB2777]' : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  />
                                  <span className="truncate">{itemLabel}</span>
                                </span>
                                {active && (
                                  <Check className="w-3.5 h-3.5 shrink-0 text-[#38BDF8] dark:text-[#DB2777]" />
                                )}
                              </button>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>,
                    document.body
                  )}
              </div>
            );
          })}

          {/* Direct Tab: Academy */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('tutorial');
              setOpenNavGroup(null);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs md:text-sm font-medium border transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'tutorial'
                ? 'bg-gradient-to-r from-[#38BDF8]/18 to-[#EC4899]/16 border-[#38BDF8]/45 text-[#0369A1] dark:text-sky-300 neon-glow-subtle font-semibold'
                : 'border-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-white/8'
            }`}
          >
            <GraduationCap className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'tutorial' ? 'text-[#EC4899]' : ''}`} />
            <span>{t.navTutorial}</span>
          </button>

          {/* Settings Dropdown strictly remains the VERY LAST option in the header nav */}
          <div className="relative">
            <button
              ref={(el) => {
                navButtonRefs.current.settings = el;
              }}
              type="button"
              aria-haspopup="menu"
              aria-expanded={openNavGroup === 'settings'}
              onClick={() => {
                setIsTuningMenuOpen(false);
                setOpenNavGroup((cur) => {
                  const next = cur === 'settings' ? null : 'settings';
                  if (next) {
                    setNavPopoverPos(computeDropdownPos(navButtonRefs.current.settings, 232, isFa));
                  }
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs md:text-sm font-medium border transition-all whitespace-nowrap shrink-0 ${
                openNavGroup === 'settings' || isSettingsOpen || isUserGuideOpen
                  ? 'bg-gradient-to-r from-[#38BDF8]/18 to-[#EC4899]/16 border-[#38BDF8]/45 text-[#0369A1] dark:text-sky-300 neon-glow-subtle font-semibold'
                  : 'border-transparent text-slate-700 dark:text-slate-300 hover:text-[#DB2777] dark:hover:text-[#EC4899] hover:bg-slate-200/70 dark:hover:bg-white/8'
              }`}
            >
              <Settings className={`w-3.5 h-3.5 shrink-0 ${openNavGroup === 'settings' || isSettingsOpen || isUserGuideOpen ? 'text-[#EC4899]' : ''}`} />
              <span>{t.settingsBtn}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-100 ${openNavGroup === 'settings' ? 'rotate-180' : ''}`} />
            </button>
            {typeof document !== 'undefined' &&
              createPortal(
                <AnimatePresence>
                  {openNavGroup === 'settings' && (
                    <motion.div
                      ref={navPopoverRef}
                      role="menu"
                      initial={{ opacity: 0, y: -4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.08 }}
                      dir={isFa ? 'rtl' : 'ltr'}
                      style={{
                        position: 'fixed',
                        top: navPopoverPos.top,
                        left: navPopoverPos.left,
                        width: navPopoverPos.width,
                        zIndex: 9999,
                      }}
                      className="rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-white/22 p-1.5 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] space-y-1"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenNavGroup(null);
                          setIsSettingsOpen(true);
                        }}
                        className="w-full text-start px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Settings className="w-3.5 h-3.5 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                          <span className="truncate">{isFa ? 'تنظیمات نرم‌افزار' : 'Settings'}</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenNavGroup(null);
                          setIsUserGuideOpen(true);
                        }}
                        className="w-full text-start px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#DB2777] dark:text-[#EC4899]" />
                          <span className="truncate">{isFa ? 'راهنمای کامل نرم‌افزار' : 'User Guide'}</span>
                        </span>
                        <span
                          dir="ltr"
                          className="shrink-0 px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-500/15 border border-[#0284C7]/30 dark:border-[#38BDF8]/35 font-mono text-[10px] font-bold text-[#0369A1] dark:text-[#38BDF8]"
                        >
                          {APP_VERSION_LABEL}
                        </span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>,
                document.body
              )}
          </div>
        </nav>
      </header>

      {/* Secondary Toolbar: Tuning System on LEFT, Instrument Switch Center, Active Key + Scales Index FAR RIGHT */}
      <div
        dir="ltr"
        className="relative z-40 border-b border-slate-200 dark:border-white/10 bg-white/95 dark:bg-black/45 backdrop-blur-xl px-4 md:px-5 py-2 grid grid-cols-1 md:grid-cols-3 items-center gap-3 shadow-sm dark:shadow-none"
      >
        {/* LEFT Side: Tuning System Dropdown (crisp opaque panel, strong readable typography) */}
        <div ref={tuningDropdownRef} className="relative flex items-center gap-2" dir={isFa ? 'rtl' : 'ltr'}>
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
            {t.tuningSystem}
          </span>
          <button
            ref={tuningButtonRef}
            type="button"
            aria-haspopup="listbox"
            aria-expanded={isTuningMenuOpen}
            aria-label={t.tuningSystem}
            onClick={() => {
              setOpenNavGroup(null);
              setIsTuningMenuOpen((open) => {
                const next = !open;
                if (next) {
                  setTuningPopoverPos(computeDropdownPos(tuningButtonRef.current, 340, isFa));
                }
                return next;
              });
            }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-white/22 hover:border-[#0284C7] dark:hover:border-[#38BDF8] shadow-sm text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap transition-colors duration-100 max-w-[230px]"
          >
            <span className="text-[#0369A1] dark:text-[#38BDF8] font-bold truncate">
              {TUNING_OPTIONS_I18N[lang][tuning].label}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400 transition-transform duration-100 ${
                isTuningMenuOpen ? 'rotate-180 text-[#0284C7] dark:text-[#38BDF8]' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setIsCustomTuningOpen(true)}
            title={isFa ? 'مشاهده و تنظیم کوک روی کلاویه‌های پیانو' : 'Open visual piano tuning lab'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 transition-all ${
              tuning === 'custom'
                ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white shadow-sm'
                : 'glass-btn text-slate-800 dark:text-slate-200 hover:text-[#0369A1] dark:hover:text-[#38BDF8]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isFa ? 'کلاویه کوک' : 'Tuning Keys'}
            </span>
            {tuning === 'custom' && (
              <span className="tabular-nums bg-white/20 px-1.5 rounded-md">
                {getCustomKoronCount(customTuningOffsets)}
              </span>
            )}
          </button>

          {typeof document !== 'undefined' &&
            createPortal(
              <AnimatePresence>
                {isTuningMenuOpen && (
                  <motion.div
                    ref={tuningPopoverRef}
                    role="listbox"
                    initial={{ opacity: 0, y: -4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.1 }}
                    style={{
                      position: 'fixed',
                      top: tuningPopoverPos.top,
                      left: tuningPopoverPos.left,
                      width: tuningPopoverPos.width,
                      zIndex: 9999,
                    }}
                    className="rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-white/22 p-2 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.88)] max-h-[70vh] flex flex-col gap-2"
                    dir={isFa ? 'rtl' : 'ltr'}
                  >
                    <input
                      type="text"
                      value={tuningSearchQuery}
                      onChange={(e) => setTuningSearchQuery(e.target.value)}
                      placeholder={isFa ? 'جستجوی کوک (استاندارد، بندری، دشتی، شور، دستی...)' : 'Search tuning (Standard, Bandari, Dashti, Custom...)'}
                      className="w-full px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-black/45 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:border-[#0EA5E9]"
                    />
                    <div className="overflow-y-auto flex-1 space-y-2 pe-0.5">
                      {TUNING_GROUP_ORDER.map((grp) => {
                        const q = tuningSearchQuery.trim().toLowerCase();
                        const items = TUNING_SYSTEM_CATALOG.filter((spec) => {
                          if (spec.group !== grp) return false;
                          if (!q) return true;
                          const faOpt = TUNING_OPTIONS_I18N.fa[spec.id];
                          const enOpt = TUNING_OPTIONS_I18N.en[spec.id];
                          return (
                            faOpt.label.toLowerCase().includes(q) ||
                            faOpt.detail.toLowerCase().includes(q) ||
                            enOpt.label.toLowerCase().includes(q) ||
                            enOpt.detail.toLowerCase().includes(q) ||
                            spec.id.toLowerCase().includes(q)
                          );
                        });
                        if (items.length === 0) return null;
                        return (
                          <div key={grp} className="space-y-1">
                            <div className="px-2.5 pt-1 text-[10.5px] font-bold text-[#0369A1] dark:text-[#38BDF8]">
                              {TUNING_GROUP_LABELS_I18N[lang][grp]}
                            </div>
                            {items.map((spec) => {
                              const id = spec.id;
                              const opt = TUNING_OPTIONS_I18N[lang][id];
                              const selected = tuning === id;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  onClick={() => applyTuningSystem(id, true)}
                                  className={`w-full text-start px-3 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors duration-75 ${
                                    selected
                                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-bold shadow-sm'
                                      : 'text-slate-900 dark:text-slate-100 hover:bg-sky-50 dark:hover:bg-white/10'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold truncate">
                                      {opt.label}
                                    </div>
                                    <div
                                      className={`text-[10.5px] font-medium truncate mt-0.5 ${
                                        selected
                                          ? 'text-slate-300 dark:text-slate-600'
                                          : 'text-slate-600 dark:text-slate-400'
                                      }`}
                                    >
                                      {opt.detail}
                                    </div>
                                  </div>
                                  {selected && (
                                    <Check className="w-4 h-4 text-[#38BDF8] dark:text-[#DB2777] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>,
              document.body
            )}
        </div>

        {/* Center Instrument Toggle (Switches audio AND all chord previews between Piano Keyboard & Guitar Fretboard) */}
        <div
          className="flex items-center justify-self-center gap-1 bg-slate-100 dark:bg-black/45 p-0.5 rounded-xl border border-slate-300 dark:border-white/15 shadow-sm"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          {(['piano', 'guitar'] as const).map((inst) => (
            <button
              key={inst}
              type="button"
              onClick={() => {
                setInstrument(inst);
                setInstrumentDockMode(inst);
              }}
              className={`px-3.5 py-1 rounded-lg text-xs font-semibold transition-all duration-100 ${
                instrument === inst
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white shadow-sm font-bold'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {inst === 'piano' ? t.piano : t.guitar}
            </button>
          ))}
        </div>

        {/* FAR RIGHT Side: Scales Index Button & Active Scale with short key symbol (swapped order) */}
        <div className="flex items-center justify-end justify-self-end gap-2.5 text-xs w-full md:w-auto" dir={isFa ? 'rtl' : 'ltr'}>
          <button
            type="button"
            onClick={() => setShowTreeDrawer((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all duration-100 whitespace-nowrap font-semibold shrink-0 ${
              showTreeDrawer
                ? 'bg-[#38BDF8]/18 border-[#0284C7]/60 dark:border-[#38BDF8]/65 text-[#0284C7] dark:text-[#38BDF8]'
                : 'glass-btn text-slate-900 dark:text-slate-100'
            }`}
          >
            {showTreeDrawer ? (
              <PanelLeftClose className="w-3.5 h-3.5 text-[#DB2777] dark:text-[#EC4899]" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
            )}
            {t.libraryMenu}
          </button>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 px-2 border-s border-slate-300 dark:border-white/12">
            {activeScale && (
              <span
                dir="ltr"
                className="font-mono font-extrabold text-[11px] px-1.5 py-0.5 rounded-md bg-gradient-to-r from-[#0369A1]/14 to-[#DB2777]/14 border border-[#0369A1]/35 dark:border-[#38BDF8]/40 text-[#0369A1] dark:text-[#38BDF8]"
              >
                {getQuarterToneMeta(rootQuarterStep).shortName}
                {activeScale.treeGroup === 'minor' ||
                activeScale.id.includes('minor') ||
                activeScale.id === 'dorian' ||
                activeScale.id === 'phrygian' ||
                activeScale.id === 'locrian'
                  ? 'm'
                  : ''}
              </span>
            )}
            <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {activeScale ? (isFa ? activeScale.persianName : activeScale.name) : t.noScale}
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono font-semibold text-[#DB2777] dark:text-[#EC4899] whitespace-nowrap" dir="ltr">
              {camelotBridge.primary.camelotCode} / {camelotBridge.primary.openKeyCode}
            </span>
          </div>
        </div>
      </div>

      {/* Non-Overlapping Sticky Player Strip: hidden inside Studio so Studio's own player has exclusive control */}
      {activeTab !== 'midi' && (
      <div className="sticky top-[60px] z-30 pointer-events-none px-4 pt-2 pb-1 h-[54px] flex items-center justify-center">
        <div
          className={`pointer-events-auto flex items-center gap-2 text-xs max-w-[96vw] overflow-x-auto transition-shadow duration-150 ${
            isScrolled
              ? 'dynamic-island-pill rounded-full px-3 py-1.5 shadow-[0_10px_28px_rgba(2,132,199,0.2)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.6)]'
              : 'bg-white/95 dark:bg-[#0D1322]/92 border border-slate-300 dark:border-white/15 backdrop-blur-xl rounded-2xl px-3.5 py-1.5 shadow-sm'
          }`}
        >
          <button
            type="button"
            onClick={togglePlayback}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold whitespace-nowrap transition-colors duration-100 ${
              isPlaying
                ? 'bg-rose-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.5)]'
                : 'glass-btn-neon'
            }`}
          >
            {isPlaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isPlaying ? t.stop : t.play}</span>
          </button>

          <span
            className="font-semibold text-[11px] text-[#0369A1] dark:text-[#38BDF8] tabular-nums whitespace-nowrap px-1"
            dir={isFa ? 'rtl' : 'ltr'}
          >
            {isFa ? `${bpm} ضرب · ${timeSignature}` : `${bpm} BPM · ${timeSignature}`}
          </span>

          {(isFloatingPlayerExpanded || !isScrolled) && (
            <>
              <label className="flex items-center gap-1 text-slate-600 dark:text-slate-400 border-s border-slate-300 dark:border-white/15 ps-2">
                <input
                  type="number"
                  min={40}
                  max={220}
                  value={bpm}
                  onChange={(e) => setBpm(Math.max(40, Math.min(220, Number(e.target.value) || 120)))}
                  className="w-12 bg-slate-50 dark:bg-black/35 border border-slate-300 dark:border-white/14 text-slate-900 dark:text-slate-100 font-mono tabular-nums rounded-lg px-1.5 py-0.5"
                />
              </label>

              <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <span className="hidden sm:inline">{t.swingLabel}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={swing}
                  onChange={(e) => setSwing(Number(e.target.value))}
                  className="w-16 accent-[#EC4899]"
                />
                <span className="font-mono text-[#DB2777] dark:text-[#EC4899] tabular-nums w-8" dir="ltr">
                  {swing}%
                </span>
              </label>

              <select
                aria-label={isFa ? 'کسر میزان' : 'Time Signature'}
                value={timeSignature}
                onChange={(e) => setTimeSignature(e.target.value as TimeSignature)}
                className="bg-white dark:bg-black/35 border border-slate-300 dark:border-white/14 text-slate-900 dark:text-slate-100 font-mono rounded-lg px-1.5 py-0.5"
              >
                <option value="4/4">4/4</option>
                <option value="3/4">3/4</option>
                <option value="6/8">{isFa ? '۶/۸' : '6/8'}</option>
                <option value="2/4">{isFa ? '۲/۴' : '2/4'}</option>
                <option value="7/8">7/8</option>
              </select>

              <label
                className="hidden sm:flex items-center gap-1 text-slate-700 dark:text-slate-300"
                title={t.masterVolume}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    audioEngine.setMasterVolume(v);
                  }}
                  className="w-14 accent-[#38BDF8]"
                />
              </label>
            </>
          )}

          {isScrolled && (
            <button
              type="button"
              onClick={() => setIsFloatingPlayerExpanded((e) => !e)}
              className="p-1 rounded-full text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors duration-100"
              title={
                isFloatingPlayerExpanded
                  ? isFa
                    ? 'جمع کردن پخش‌کننده'
                    : 'Collapse player'
                  : isFa
                  ? 'باز کردن تنظیمات سریع'
                  : 'Expand quick controls'
              }
              aria-label={isFloatingPlayerExpanded ? (isFa ? 'جمع کردن' : 'Collapse player') : isFa ? 'باز کردن' : 'Expand player'}
            >
              {isFloatingPlayerExpanded ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
      )}

      {statusMessage && (
        <div className="bg-[#38BDF8]/16 border-b border-[#38BDF8]/45 backdrop-blur-md px-6 py-2 text-xs text-slate-900 dark:text-sky-100 font-semibold">
          {statusMessage}
        </div>
      )}

      {/* Sliding Liquid Glass Tree Navigation Drawer */}
      <TheoryTreeNav
        isOpen={showTreeDrawer}
        activeScaleId={scaleId}
        activeChordQuality={activeChord.quality}
        activeRootQuarterStep={chordSelection.rootQuarterStep}
        activeInversion={chordSelection.inversion}
        activeOctave={chordSelection.octave}
        tuning={tuning}
        selectedMood={selectedMood}
        selectedGenre={selectedGenre}
        onClose={() => setShowTreeDrawer(false)}
        onSelectScale={(id) => handleSelectScale(id, true)}
        onClearScale={() => setScaleId(null)}
        onSelectChordQuality={(q) => {
          const voiced = buildChordVoicing(
            chordSelection.rootQuarterStep,
            q,
            tuning,
            chordSelection.octave,
            chordSelection.inversion,
            chordSelection.bassQuarterStep
          );
          setChordSelection((prev) => ({ ...prev, quality: q }));
          if (autoPlayOnClick) {
            audioEngine.playChord(voiced, instrument, 96, 1.3);
          }
        }}
        onSelectMood={(m) => {
          setSelectedMood(m);
          setActiveTab('progression');
        }}
        onSelectGenre={(g) => {
          setSelectedGenre(g);
          setActiveTab('progression');
        }}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        audioSettings={audioSettings}
        onUpdateAudioSettings={(patch) => setAudioSettings((prev) => ({ ...prev, ...patch }))}
        connectedMidiInputName={connectedMidiInputName}
        onMidiInputConnected={(name, id) => {
          setConnectedMidiInputName(name);
          setAudioSettings((prev) => ({
            ...prev,
            preferredMidiInputId: id,
            preferredMidiInputName: name ?? '',
          }));
        }}
        runtimeEnv={runtimeEnv}
        lastBackupAt={lastBackupAt}
        backupPathHint={backupPathHint}
        onChangeBackupPathHint={(path) => {
          setBackupPathHint(path);
          try {
            localStorage.setItem(BACKUP_PATH_KEY, path);
          } catch {
            // Ignore
          }
        }}
        onSaveProject={handleSaveProjectJson}
        onLoadProjectFile={handleRestoreBackupFile}
        onTriggerBackup={handleFullBackup}
        onRestoreBackupFile={handleRestoreBackupFile}
        onResetDefaults={handleResetDefaults}
        chordDbState={chordDbState}
        onUpdateChordDb={handleUpdateChordDb}
        theme={theme}
        onChangeTheme={setTheme}
        instrument={instrument}
        autoPlayOnClick={autoPlayOnClick}
        onChangeAutoPlayOnClick={setAutoPlayOnClick}
        onOpenUserGuide={() => {
          setIsSettingsOpen(false);
          setIsUserGuideOpen(true);
        }}
      />

      {/* Complete Searchable User Guide Modal */}
      <UserGuideModal
        isOpen={isUserGuideOpen}
        onClose={() => setIsUserGuideOpen(false)}
      />

      {/* Visual Interactive Piano Tuning Lab & Custom Koron Modal */}
      <CustomTuningModal
        isOpen={isCustomTuningOpen}
        activeTuning={tuning}
        rootQuarterStep={rootQuarterStep}
        initialOffsets={customTuningOffsets}
        instrument={instrument}
        autoPlayOnClick={autoPlayOnClick}
        onClose={() => setIsCustomTuningOpen(false)}
        onSelectTuning={(id) => applyTuningSystem(id, false)}
        onApply={(offsets) => {
          setCustomTuningOffsets(offsets);
          setCustomTuningOffsetsState(offsets);
          setTuning('custom');
          setShowAllMicroKeys(true);
          setTuningVersion((v) => v + 1);
          setBars((prev) =>
            prev.map((b) => ({
              ...b,
              chordSymbol: formatChordSymbol(b.rootQuarterStep, b.quality, 'custom', b.bassQuarterStep),
            }))
          );
          const count = getCustomKoronCount(offsets);
          showToast(
            isFa
              ? `کوک دستی ذخیره شد — ${count} نت با تغییر ربع‌پرده اعمال شد`
              : `Custom tuning saved — ${count} microtonal notes applied`
          );
        }}
      />

      {/* Main Studio Workspace & Interactive Instrument Stage */}
      <main className="relative z-10 flex-1 max-w-[1520px] w-full mx-auto px-4 md:px-6 py-6 flex flex-col gap-6">
        {(activeTab === 'theory' || activeTab === 'scales') && (
          <div className="flex flex-col gap-6">
            {/* Clean unified quick-jump bar between Theory & Scales */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl liquid-glass-subtle">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {isFa ? 'صفحه یکپارچه تئوری، آکوردها و گام‌ها' : 'Unified Theory, Chords & Scales'}
              </span>
              <div className="flex items-center gap-1.5 text-xs flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('theory');
                    theorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold transition-all ${
                    activeTab === 'theory'
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white shadow-sm'
                      : 'glass-btn text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  {t.navTheory}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('scales');
                    scalesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold transition-all ${
                    activeTab === 'scales'
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white shadow-sm'
                      : 'glass-btn text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {t.navScales}
                </button>
              </div>
            </div>

            <div ref={theorySectionRef} id="theory-explorer-section" className="scroll-mt-32">
              <TheoryExplorer
                scaleId={scaleId}
                rootQuarterStep={rootQuarterStep}
                tuning={tuning}
                instrument={instrument}
                activeChord={activeChord}
                onOpenTreeDrawer={() => setShowTreeDrawer(true)}
                onOpenScalesTab={() => {
                  setActiveTab('scales');
                  scalesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                onSelectRoot={(q) => {
                  setRootQuarterStep(q);
                  setChordSelection((prev) => ({ ...prev, rootQuarterStep: q }));
                }}
                onSelectCustomChord={(r, q, inv = 0, bass) =>
                  setChordSelection((prev) => ({
                    ...prev,
                    rootQuarterStep: r,
                    quality: q,
                    inversion: inv,
                    bassQuarterStep: bass,
                  }))
                }
                onAddChordToProgression={handleAddChordToProgression}
              />
            </div>

            <div ref={scalesSectionRef} id="scales-explorer-section" className="scroll-mt-32">
              <ScaleExplorer
                scaleId={scaleId}
                rootQuarterStep={rootQuarterStep}
                tuning={tuning}
                instrument={instrument}
                onOpenTreeDrawer={() => setShowTreeDrawer(true)}
                onSelectScale={(id) => handleSelectScale(id, false)}
                onSelectRoot={(q) => {
                  setRootQuarterStep(q);
                  setChordSelection((prev) => ({ ...prev, rootQuarterStep: q }));
                }}
                onClearScale={() => setScaleId(null)}
              />
            </div>
          </div>
        )}

        {activeTab === 'cube' && (
          <ChordCubePanel
            rootQuarterStep={chordSelection.rootQuarterStep}
            tuning={tuning}
            instrument={instrument}
            bpm={bpm}
            timeSignature={timeSignature}
            activeOctave={chordSelection.octave}
            scaleDegrees={resolvedDegrees}
            activeChordQuality={chordSelection.quality}
            onSelectRoot={(q) => {
              setRootQuarterStep(q);
              setChordSelection((prev) => ({ ...prev, rootQuarterStep: q }));
            }}
            onSelectChord={(r, q, inv = 0, bass) =>
              setChordSelection((prev) => ({
                ...prev,
                rootQuarterStep: r,
                quality: q,
                inversion: inv,
                bassQuarterStep: bass,
              }))
            }
            onAddChordToProgression={handleAddChordToProgression}
          />
        )}

        {activeTab === 'camelot' && (
          <CamelotWheel
            scaleId={scaleId}
            rootQuarterStep={scaleId ? rootQuarterStep : chordSelection.rootQuarterStep}
            tuning={tuning}
            instrument={instrument}
            onJumpToPitchClass={(pc12, isMajor) => {
              setRootQuarterStep(pc12 * 2);
              setChordSelection((prev) => ({
                ...prev,
                rootQuarterStep: pc12 * 2,
                quality: isMajor ? 'maj' : 'min',
              }));
              if (activeScale?.category === 'major-minor') {
                setScaleId(isMajor ? 'major' : 'natural-minor');
              }
              setActiveTab('theory');
              showToast(
                isFa
                  ? `تونیک با ${getQuarterToneMeta(pc12 * 2).persianName} همگام‌سازی شد`
                  : `Synced tonic to ${getQuarterToneMeta(pc12 * 2).fullName}`
              );
            }}
          />
        )}

        {activeTab === 'progression' && (
          <ProgressionWorkspace
            bars={bars}
            activeBarIndex={activeBarIndex}
            isPlaying={isPlaying}
            bpm={bpm}
            swingPct={swing}
            timeSignature={timeSignature}
            tuning={tuning}
            instrument={instrument}
            selectedMood={selectedMood}
            selectedGenre={selectedGenre}
            selectedBpmBand={selectedBpmBand}
            selectedFilterKey={selectedFilterKey}
            progressionSearch={progressionSearch}
            onChangeMood={setSelectedMood}
            onChangeGenre={setSelectedGenre}
            onChangeBpmBand={setSelectedBpmBand}
            onChangeFilterKey={setSelectedFilterKey}
            onChangeProgressionSearch={setProgressionSearch}
            onChangeSwingPct={setSwing}
            onSaveToLibrary={() => setActiveTab('library')}
            onLoadPreset={handleLoadPreset}
            onAddChordDirect={handleAddChordToProgression}
            onAddMultipleChords={handleAddMultipleChordsToProgression}
            onAuditionChord={handleAuditionChord}
            onUpdateBar={(id, patch) => {
              setBars((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
              setCustomMidiEvents(null);
            }}
            onRemoveBar={(id) => {
              setBars((prev) => prev.filter((b) => b.id !== id));
              if (selectedBarId === id) setSelectedBarId(null);
              setCustomMidiEvents(null);
            }}
            onDuplicateBar={(id) => {
              setBars((prev) => {
                const idx = prev.findIndex((b) => b.id === id);
                if (idx === -1) return prev;
                const copy = {
                  ...prev[idx],
                  id: `bar-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                };
                const next = [...prev];
                next.splice(idx + 1, 0, copy);
                return next;
              });
              setCustomMidiEvents(null);
            }}
            onMoveBar={(id, dir) => {
              setBars((prev) => {
                const idx = prev.findIndex((b) => b.id === id);
                const target = idx + dir;
                if (idx === -1 || target < 0 || target >= prev.length) return prev;
                const next = [...prev];
                [next[idx], next[target]] = [next[target], next[idx]];
                return next;
              });
              setCustomMidiEvents(null);
            }}
            onAddBlankBar={() =>
              handleAddChordToProgression(
                chordSelection.rootQuarterStep,
                chordSelection.quality,
                isFa ? 'میزان' : 'Bar',
                chordSelection.inversion,
                chordSelection.bassQuarterStep
              )
            }
            onTogglePlay={togglePlayback}
            onTransposeAll={(delta) => {
              setRootQuarterStep((r) => normalizeQuarterStep(r + delta));
              setChordSelection((prev) => ({
                ...prev,
                rootQuarterStep: normalizeQuarterStep(prev.rootQuarterStep + delta),
                bassQuarterStep:
                  typeof prev.bassQuarterStep === 'number'
                    ? normalizeQuarterStep(prev.bassQuarterStep + delta)
                    : undefined,
              }));
              setBars((prev) =>
                prev.map((b) => {
                  const nextRoot = normalizeQuarterStep(b.rootQuarterStep + delta);
                  const nextBass =
                    typeof b.bassQuarterStep === 'number'
                      ? normalizeQuarterStep(b.bassQuarterStep + delta)
                      : undefined;
                  return {
                    ...b,
                    rootQuarterStep: nextRoot,
                    bassQuarterStep: nextBass,
                    chordSymbol: formatChordSymbol(nextRoot, b.quality, tuning, nextBass),
                  };
                })
              );
              setCustomMidiEvents(null);
            }}
            onPreviewBar={(bar) => {
              const voiced = buildChordVoicing(
                bar.rootQuarterStep,
                bar.quality,
                tuning,
                4 + bar.octaveShift,
                bar.inversion,
                bar.bassQuarterStep
              );
              if (autoPlayOnClick) {
                audioEngine.playChord(voiced, instrument, bar.velocity, 1.3);
              }
              setChordSelection({
                rootQuarterStep: bar.rootQuarterStep,
                quality: bar.quality,
                inversion: bar.inversion,
                bassQuarterStep: bar.bassQuarterStep,
                octave: 4 + bar.octaveShift,
              });
            }}
            onApplyPatternToAll={(pat) => {
              setBars((prev) => prev.map((b) => ({ ...b, pattern: pat })));
              setCustomMidiEvents(null);
            }}
          />
        )}

        {activeTab === 'library' && (
          <MyLibraryPanel
            songs={myLibrary}
            worldSongs={allSongs}
            currentBars={bars}
            currentBpm={bpm}
            currentSwing={swing}
            currentTimeSignature={timeSignature}
            currentScaleId={scaleId}
            currentRootQuarterStep={rootQuarterStep}
            currentTuning={tuning}
            currentInstrument={instrument}
            playingSongId={playingSongId}
            onSaveSong={handleSaveSong}
            onDeleteSong={(id) => {
              setMyLibrary((prev) => prev.filter((s) => s.id !== id));
              if (playingSongId === id) stopPlayback();
            }}
            onLoadSong={(song) => {
              stopPlayback();
              setScaleId(song.scaleId);
              setRootQuarterStep(song.rootQuarterStep);
              setTuning(song.tuning);
              setInstrument(song.instrument);
              setBpm(song.bpm);
              setSwing(song.swing);
              setTimeSignature(song.timeSignature);
              setBars(song.bars.map((b, i) => ({ ...b, id: `loaded-${Date.now()}-${i}` })));
              setCustomMidiEvents(null);
              setActiveTab('progression');
              showToast(isFa ? `قطعه "${song.name}" بارگذاری شد` : `Loaded "${song.name}"`);
            }}
            onPreviewSong={handlePreviewSavedSong}
            onStopPreview={stopPlayback}
            onDuplicateSong={(song) => {
              const now = new Date().toISOString();
              handleSaveSong({
                ...song,
                id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                name: `${song.name} (${isFa ? 'کپی' : 'Copy'})`,
                createdAt: now,
                updatedAt: now,
              });
            }}
            onAuditionChord={handleAuditionChord}
            onAddChordsToProgression={handleAddMultipleChordsToProgression}
            onUpdateWorldDb={handleUpdateChordDb}
          />
        )}

        {activeTab === 'live' && (
          <LivePracticePanel
            tuning={tuning}
            instrument={instrument}
            liveDetection={liveDetection}
            activeMidiNotes={liveMidiNotes}
            lastQuantizeNotice={lastQuantizeNotice}
            abletonKeyboardEnabled={abletonKeyboardEnabled}
            onToggleAbletonKeyboard={() => setAbletonKeyboardEnabled((s) => !s)}
            keyboardOctave={abletonBaseOctave}
            onChangeKeyboardOctave={setAbletonBaseOctave}
            sustainOn={sustainOn}
            onToggleSustain={toggleSustainPedal}
            connectedMidiInputName={connectedMidiInputName}
            allSongs={allSongs}
            bestScores={bestScores}
            onRecordPracticeScore={(score: PracticeScoreBreakdown) => {
              setBestScores((prev) => ({
                ...prev,
                [score.level]: Math.max(prev[score.level] ?? 0, score.totalScore),
              }));
            }}
            onClearHeldNotes={() => setLiveMidiNotes([])}
          />
        )}

        {activeTab === 'midi' && (
          <MidiEditorPanel
            events={effectiveMidiEvents}
            bpm={bpm}
            swingPct={swing}
            timeSignature={timeSignature}
            instrument={instrument}
            runtimeEnv={runtimeEnv}
            microtonalMode={microtonalMode}
            scaleId={scaleId}
            rootQuarterStep={rootQuarterStep}
            tuning={tuning}
            onChangeSwingPct={setSwing}
            onChangeMicrotonalMode={setMicrotonalMode}
            onUpdateEvents={(ev) => setCustomMidiEvents(ev)}
            onRegenerateFromProgression={() => {
              setCustomMidiEvents(null);
              showToast(
                isFa
                  ? 'نت‌های میدی از پروگرشن آکورد همگام‌سازی شدند'
                  : 'MIDI notes resynced from Chord Progression'
              );
            }}
            onExportMidi={handleExportMidi}
          />
        )}

        {activeTab === 'analyze' && (
          <AudioAnalysisPanel
            instrument={instrument}
            onApplyDetectedKey={(rootQS, isMajor, detectedBpm) => {
              setRootQuarterStep(rootQS);
              setScaleId(isMajor ? 'major' : 'natural-minor');
              if (detectedBpm >= 40 && detectedBpm <= 240) {
                setBpm(detectedBpm);
              }
              setChordSelection((prev) => ({
                ...prev,
                rootQuarterStep: rootQS,
                quality: isMajor ? 'maj' : 'min',
              }));
              showToast(
                isFa
                  ? `کلید و سرعت تشخیص‌داده‌شده (${detectedBpm} ضرب) اعمال شد`
                  : `Applied detected key and tempo (${detectedBpm} BPM)`
              );
            }}
            onSendChordsToProgression={(chords) => {
              handleAddMultipleChordsToProgression(
                chords.map((c) => ({
                  rootQuarterStep: c.rootQuarterStep,
                  quality: c.quality,
                }))
              );
              setActiveTab('progression');
            }}
          />
        )}

        {activeTab === 'tutorial' && (
          <TutorialPage instrument={instrument} tuning={tuning} />
        )}

        {/* Contextual Bottom Page Footer Banner (100% single-language pure!) */}
        {activeTab === 'theory' && (
          <PageFooterBanner
            kicker={isFa ? 'کتابخانه آکورد · صفحه‌کلید' : 'CHORD LIBRARY · KEYBED'}
            heading={isFa ? 'آکوردها را ببینید، بشنوید، بسازید' : 'See, Hear & Craft Every Chord'}
            description={
              isFa
                ? 'کلید و گام فعال را از فهرست گام‌ها یا نوار بالایی تنظیم کنید. نوت بیس با رنگ نارنجی-قرمز و نشان بیس روی ساز نمایش داده می‌شود.'
                : 'Adjust your active key and scale anytime. Bass notes glow orange-red with a B label across the synchronized keyboards.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · نوازندگی زنده' : 'NEXT · LIVE PLAY'}
            nextLabel={isFa ? 'رفتن به نوازندگی زنده' : 'Go to Live Play'}
            nextSub={isFa ? 'تمرین و تشخیص آکورد' : 'Chord detection'}
            nextBadge={camelotBridge.primary.camelotCode}
            nextIcon={<Radio className="w-5 h-5" />}
            onNext={() => setActiveTab('live')}
            secondaryLabel={isFa ? 'شروع آموزش از صفر' : 'Start Theory Academy'}
            onSecondary={() => setActiveTab('tutorial')}
          />
        )}
        {activeTab === 'scales' && (
          <PageFooterBanner
            kicker={isFa ? 'گام‌ها و دستگاه‌ها · ربع‌پرده' : 'SCALES & MODES · 24-TET'}
            heading={isFa ? 'هر گام و دستگاهی روی کلاویه‌ها' : 'Visualize Scales & Dastgahs'}
            description={
              isFa
                ? 'از ماژور و مینور تا مدهای کلیسایی، جاز و دستگاه‌های اصیل ایرانی با پشتیبانی دقیق ربع‌پرده.'
                : 'Explore Major, Minor, Church modes, Jazz, and microtonal Iranian Dastgahs with exact cent pitch.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · مکعب کورد' : 'NEXT · CHORD CUBE'}
            nextLabel={isFa ? 'باز کردن مکعب کورد سه‌بعدی' : 'Open 3D Chord Cube'}
            nextSub={isFa ? 'انتخاب نت و آکورد تعاملی' : 'Interactive 3D chords'}
            nextIcon={<Box className="w-5 h-5" />}
            onNext={() => setActiveTab('cube')}
          />
        )}
        {activeTab === 'cube' && (
          <PageFooterBanner
            kicker={isFa ? 'مکعب کورد · تعاملی سه‌بعدی' : 'CHORD CUBE · INTERACTIVE 3D'}
            heading={isFa ? 'آکورد را پیدا کردید؛ حالا بسازید' : 'Found Your Chord — Build the Groove'}
            description={
              isFa
                ? 'آکورد انتخابی را با یک کلیک به پروگرشن اضافه کنید یا مستقیم به‌صورت فایل میدی ۱ میزانه به نرم‌افزار آهنگسازی ببرید.'
                : 'Add your chosen chord straight into Progression or export a 1-bar .mid file directly to Ableton Live.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · پروگرشن' : 'NEXT · PROGRESSION'}
            nextLabel={isFa ? 'رفتن به پروگرشن' : 'Open Progression'}
            nextSub={isFa ? '۶۵۰+ الگو و تحلیل انرژی' : '650+ presets & analysis'}
            nextIcon={<Layers className="w-5 h-5" />}
            onNext={() => setActiveTab('progression')}
            secondaryLabel={isFa ? 'استودیو پیانو رول' : 'Piano Roll Studio'}
            onSecondary={() => setActiveTab('midi')}
          />
        )}
        {activeTab === 'camelot' && (
          <PageFooterBanner
            kicker={isFa ? 'چرخه میکس · ترکیب هارمونیک' : 'CAMELOT WHEEL · HARMONIC MIXING'}
            heading={isFa ? 'کلید را انتخاب کردید؛ حالا آکوردها را بچینید' : 'Key Locked — Now Build Your Sequence'}
            description={
              isFa
                ? 'کلید فعال به استودیو و پروگرشن منتقل می‌شود. آکوردهای هم‌کلید را کنار هم بگذارید و انرژی آن را تا امتیاز ۱۰ تحلیل کنید.'
                : 'Your selected Camelot key syncs across the studio. Sequence compatible chords and score their energy arc.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · استودیو' : 'NEXT · STUDIO'}
            nextLabel={isFa ? 'رفتن به استودیو' : 'Open Studio'}
            nextSub={isFa ? 'پیانو رول و ضبط زنده' : 'Piano roll & live record'}
            nextIcon={<Sliders className="w-5 h-5" />}
            onNext={() => setActiveTab('midi')}
            secondaryLabel={isFa ? 'نواختن زنده' : 'Live Play'}
            onSecondary={() => setActiveTab('live')}
          />
        )}
        {activeTab === 'progression' && (
          <PageFooterBanner
            kicker={isFa ? 'استودیو پروگرشن · تحلیل آفلاین' : 'PROGRESSION STUDIO · OFFLINE ANALYSIS'}
            heading={isFa ? 'پروگرشن را به پیانو رول ببرید' : 'Bring Your Progression into Studio'}
            description={
              isFa
                ? 'با ۱۶ حالت پخش و تحلیل لحظه‌ای انرژی و امتیازدهی کاملاً آفلاین، بهترین توالی را بسازید و در استودیو ویرایش کنید.'
                : 'Shape your sequence with 16 playback grooves and offline energy scoring, then refine individual notes in Studio.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · استودیو' : 'NEXT · STUDIO'}
            nextLabel={isFa ? 'ویرایش در استودیو' : 'Edit in Studio'}
            nextSub={isFa ? 'پیانو رول و خروجی میدی' : 'Piano roll & MIDI export'}
            nextIcon={<Sliders className="w-5 h-5" />}
            onNext={() => setActiveTab('midi')}
            secondaryLabel={isFa ? 'ذخیره در کتابخانه من' : 'Save to My Library'}
            onSecondary={() => setActiveTab('library')}
          />
        )}
        {activeTab === 'library' && (
          <PageFooterBanner
            kicker={isFa ? 'کتابخانه آکورد من · ۲۰۰+ قطعه محبوب' : 'MY CHORD LIBRARY · 200+ HITS'}
            heading={isFa ? 'ایده‌های شخصی و قطعات محبوب دنیا' : 'Your Personal Songs & World Hits'}
            description={
              isFa
                ? 'آهنگ‌های ساخته‌شده خودتان را با سرعت، سووینگ و توضیحات ذخیره کنید یا از کتابخانه آفلاین ۲۰۰ آهنگ الهام بگیرید.'
                : 'Store custom chord projects with BPM, swing, and notes, or audition progressions from the offline 200-hit database.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · پروگرشن' : 'NEXT · PROGRESSION'}
            nextLabel={isFa ? 'بازگشت به پروگرشن' : 'Back to Progression'}
            nextSub={isFa ? 'ساخت و تحلیل توالی' : 'Build & analyze'}
            nextIcon={<Layers className="w-5 h-5" />}
            onNext={() => setActiveTab('progression')}
          />
        )}
        {activeTab === 'live' && (
          <PageFooterBanner
            kicker={isFa ? 'نوازندگی زنده · میدی و صفحه‌کلید' : 'LIVE PLAY · MIDI & KEYBOARD'}
            heading={isFa ? 'هرچه می‌نوازید، آکوردش را ببینید' : 'Play Anything, See Every Chord'}
            description={
              isFa
                ? 'کنترلر میدی یا صفحه‌کلید لپ‌تاپ را بنوازید؛ نام آکورد، نوت بیس و نوت ریشه همان لحظه شناسایی و روی کلاویه‌ها روشن می‌شوند.'
                : 'Play via MIDI controller or laptop keyboard to detect exact chords, inversions, and slash bass in real time.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · چرخه میکس' : 'NEXT · CAMELOT WHEEL'}
            nextLabel={isFa ? 'رفتن به چرخه میکس' : 'Open Camelot Wheel'}
            nextSub={isFa ? 'چرخه میکس هارمونیک' : 'Harmonic transitions'}
            nextIcon={<Disc3 className="w-5 h-5" />}
            onNext={() => setActiveTab('camelot')}
            secondaryLabel={isFa ? 'رفتن به تئوری' : 'Chord Library'}
            onSecondary={() => setActiveTab('theory')}
          />
        )}
        {activeTab === 'midi' && (
          <PageFooterBanner
            kicker={isFa ? 'استودیو · پیانو رول و ضبط' : 'STUDIO · PIANO ROLL & RECORD'}
            heading={isFa ? 'ویرایش دقیق و ضبط بی‌محدودیت' : 'Precision Editing & Unlimited Recording'}
            description={
              isFa
                ? 'با پخش‌کننده مستقل، خط پخش زنده، کوانتایز چنددقته و ضبط نامحدود از صفحه‌کلید لپ‌تاپ و کنترلر، ایده را نهایی کنید.'
                : 'Use the dedicated transport, moving playhead, multi-resolution quantize, and unlimited live MIDI recording.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · آنالیز صوتی' : 'NEXT · AUDIO ANALYSIS'}
            nextLabel={isFa ? 'رفتن به آنالیز فایل' : 'Analyze Audio File'}
            nextSub={isFa ? 'تشخیص کلید، سرعت و آکورد' : 'Key, BPM & chord scan'}
            nextIcon={<AudioWaveform className="w-5 h-5" />}
            onNext={() => setActiveTab('analyze')}
          />
        )}
        {activeTab === 'analyze' && (
          <PageFooterBanner
            kicker={isFa ? 'آنالیز صوتی · آفلاین و آنلاین' : 'AUDIO ANALYSIS · OFFLINE & AI'}
            heading={isFa ? 'فایل‌های صوتی را تحلیل و برچسب‌گذاری کنید' : 'Analyze & Tag Every Audio Track'}
            description={
              isFa
                ? 'گام، سرعت، انرژی و توالی آکورد فایل‌های تا ۹ دقیقه را به‌صورت آفلاین یا آنلاین بسنجید و نتیجه را مستقیم درون توضیحات فایل ذخیره کنید.'
                : 'Detect key, Camelot code, BPM, energy, and chords for files up to 9 minutes and embed the report into file metadata.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · پروگرشن' : 'NEXT · PROGRESSION'}
            nextLabel={isFa ? 'رفتن به پروگرشن' : 'Open Progression'}
            nextSub={isFa ? 'ویرایش آکوردهای استخراج‌شده' : 'Edit extracted chords'}
            nextIcon={<Layers className="w-5 h-5" />}
            onNext={() => setActiveTab('progression')}
            secondaryLabel={isFa ? 'مرور آموزش' : 'Academy'}
            onSecondary={() => setActiveTab('tutorial')}
          />
        )}
        {activeTab === 'tutorial' && (
          <PageFooterBanner
            kicker={isFa ? 'آموزشگاه تئوری موسیقی · آفلاین' : 'MUSIC THEORY ACADEMY · OFFLINE'}
            heading={isFa ? 'برگردید و آکورد تازه‌ای بسازید' : 'Ready to Craft Your Next Chord?'}
            description={
              isFa
                ? 'هر چه آموختید را همین حالا روی کیبورد تعاملی، پروگرشن ۶۵۰+ الگویی و استودیو پیانو رول امتحان کنید.'
                : 'Apply every lesson right away inside the Chord Library, 650+ Progression Studio, and Piano Roll.'
            }
            nextEyebrow={isFa ? 'مرحله بعد · کتابخانه آکورد' : 'NEXT · CHORD LIBRARY'}
            nextLabel={isFa ? 'برگشت به تئوری و آکورد' : 'Back to Theory'}
            nextSub={isFa ? 'شروع آهنگسازی' : 'Start composing'}
            nextIcon={<BookOpen className="w-5 h-5" />}
            onNext={() => setActiveTab('theory')}
          />
        )}

        {/* Persistent Playable Instrument Stage */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-400">{t.instrumentStage}</h2>
            <div className="flex items-center gap-1 bg-white dark:bg-black/45 p-0.5 rounded-xl border border-slate-300 dark:border-white/12 shadow-sm">
              {(
                [
                  { id: 'piano', label: t.piano },
                  { id: 'guitar', label: t.guitar },
                  { id: 'split', label: t.pianoAndGuitar },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setInstrumentDockMode(m.id)}
                  className={`px-2.5 py-1 text-xs rounded-lg transition-all ${
                    instrumentDockMode === m.id
                      ? 'bg-[#38BDF8]/22 text-[#38BDF8] font-medium neon-glow-subtle'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {(instrumentDockMode === 'piano' || instrumentDockMode === 'split') && (
            <>
              <PianoKeyboard
                degrees={resolvedDegrees}
                activeChordNotes={activeChord.notes}
                activeChordLabel={
                  liveDetection.primary ? liveDetection.primary.symbol : activeChord.label
                }
                activeInversion={activeChord.inversion}
                activeBassQuarterStep={activeChord.bassQuarterStep}
                activeOctave={activeChord.octave}
                instrument={instrument}
                showMicrotonalKeys={showAllMicroKeys}
                scaleId={scaleId}
                rootQuarterStep={rootQuarterStep}
                scaleLockEnabled={scaleLockEnabled}
                liveMidiNotes={liveMidiNotes}
                liveBassMidi={liveDetection.bassMidi}
                liveRootPc12={liveDetection.rootPitchClass12}
                abletonKeyboardEnabled={abletonKeyboardEnabled}
                abletonBaseOctave={abletonBaseOctave}
                sustainPedalOn={sustainOn}
                onToggleAbletonKeyboard={() => setAbletonKeyboardEnabled((s) => !s)}
                onToggleMicrotonalKeys={() => setShowAllMicroKeys((s) => !s)}
                onChangeInversion={(inv) =>
                  setChordSelection((prev) => ({ ...prev, inversion: inv }))
                }
                onChangeBassQuarterStep={(bass) =>
                  setChordSelection((prev) => ({ ...prev, bassQuarterStep: bass }))
                }
                onChangeOctave={(oct) =>
                  setChordSelection((prev) => ({ ...prev, octave: oct }))
                }
                onChangeScaleId={(nextId) => setScaleId(nextId)}
                onToggleScaleLock={() => setScaleLockEnabled((s) => !s)}
                onToggleSustainPedal={toggleSustainPedal}
                onPlayLiveKey={handlePlayPianoStageKey}
              />

              {activeTab !== 'midi' && (
              <MiniProgressionBar
                bars={bars}
                activeBarIndex={activeBarIndex}
                selectedBarId={selectedBarId}
                isPlaying={isPlaying}
                tuning={tuning}
                activeChordLabel={activeChord.label}
                onSelectBar={(bar) => handleSelectMiniBar(bar)}
                onPlayBar={(bar) => {
                  const voiced = buildChordVoicing(
                    bar.rootQuarterStep,
                    bar.quality,
                    tuning,
                    4 + bar.octaveShift,
                    bar.inversion,
                    bar.bassQuarterStep
                  );
                  audioEngine.playChord(voiced, instrument, bar.velocity, 1.25);
                }}
                onReorderBars={handleReorderBars}
                onAddActiveChord={() =>
                  handleAddChordToProgression(
                    chordSelection.rootQuarterStep,
                    chordSelection.quality,
                    undefined,
                    chordSelection.inversion,
                    chordSelection.bassQuarterStep
                  )
                }
                onRemoveBar={(id) => {
                  setBars((prev) => prev.filter((b) => b.id !== id));
                  if (selectedBarId === id) setSelectedBarId(null);
                  setCustomMidiEvents(null);
                }}
                onTogglePlay={togglePlayback}
              />
              )}
            </>
          )}

          {(instrumentDockMode === 'guitar' || instrumentDockMode === 'split') && (
            <GuitarFretboard
              degrees={resolvedDegrees}
              activeChordRoot={activeChord.rootQuarterStep}
              activeChordQuality={activeChord.quality}
              activeChordLabel={activeChord.label}
              tuningSystem={tuning}
            />
          )}
        </section>
      </main>

      {/* Small Non-Blocking Corner Backup Reminder (after 1h open & before exit) */}
      <BackupReminderToast
        mode={backupReminderMode}
        onBackupNow={() => {
          lastBackupDismissedAtRef.current = Date.now();
          setBackupReminderMode('none');
          setIsSettingsOpen(true);
        }}
        onDismiss={() => {
          lastBackupDismissedAtRef.current = Date.now();
          setBackupReminderMode('none');
        }}
      />
      <OfflineIndicator />
    </div>
    </PreviewInstrumentProvider>
  );
}
