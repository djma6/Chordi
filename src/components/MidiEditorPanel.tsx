import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  Download,
  Keyboard,
  Magnet,
  Music2,
  Pause,
  Play,
  Plug,
  Redo2,
  RefreshCw,
  Repeat,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  InstrumentType,
  MidiNoteEvent,
  ProgressionBar,
  TimeSignature,
  TuningSystem,
} from '../theory/types.ts';
import { applySwingToTick, MIDI_PPQ } from '../midi/progressionEngine.ts';
import { encodeMidiFile, inspectMidiBinary, type MicrotonalMidiMode } from '../midi/midiWriter.ts';
import { getQuarterToneMeta, normalizePitchClass12, SELECTABLE_ROOTS } from '../theory/tuning.ts';
import { detectChordFromMidiNotes, getScalePitchClasses12 } from '../theory/liveHarmony.ts';
import {
  alignVoicingToReferenceOctave,
  buildChordVoicing,
  formatChordSymbol,
  getReferenceOctaveFromMidis,
} from '../theory/chords.ts';
import { ALL_SCALES, getScaleById } from '../theory/scales.ts';
import { suggestNextChordsLocal, type SuggestedChordOption } from '../midi/genreLibrary.ts';
import { fetchAiChordSuggestions } from '../api/aiChordApi.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { useAutoPlayOnClick } from './CompactChordKeyboard.tsx';
import {
  addMidiInputListener,
  connectMidiOutput,
  disconnectMidiOutput,
  listMidiOutputs,
  sendRawMidiBytes,
  type MidiOutputPort,
  type RuntimeEnvironment,
} from '../platform/desktopBridge.ts';
import { useLanguage } from '../i18n/translations.tsx';

interface MidiEditorPanelProps {
  events: MidiNoteEvent[];
  bpm: number;
  swingPct?: number;
  timeSignature: TimeSignature;
  instrument: InstrumentType;
  runtimeEnv: RuntimeEnvironment;
  microtonalMode: MicrotonalMidiMode;
  scaleId?: string | null;
  rootQuarterStep?: number;
  tuning?: TuningSystem;
  onChangeSwingPct?: (swing: number) => void;
  onChangeMicrotonalMode: (mode: MicrotonalMidiMode) => void;
  onUpdateEvents: (events: MidiNoteEvent[]) => void;
  onRegenerateFromProgression: () => void;
  onExportMidi: () => Promise<void>;
}

const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

type QuantizeOptionId = '1/4' | '1/8' | '1/16' | '1/32' | '1/8T' | '1/16T';

const QUANTIZE_OPTIONS: Array<{ id: QuantizeOptionId; label: string; labelFa: string; ticks: number }> = [
  { id: '1/4', label: '1/4', labelFa: '۱/۴', ticks: MIDI_PPQ },
  { id: '1/8', label: '1/8', labelFa: '۱/۸', ticks: MIDI_PPQ / 2 },
  { id: '1/16', label: '1/16', labelFa: '۱/۱۶', ticks: MIDI_PPQ / 4 },
  { id: '1/32', label: '1/32', labelFa: '۱/۳۲', ticks: MIDI_PPQ / 8 },
  { id: '1/8T', label: '1/8T', labelFa: '۱/۸ سه‌گانه', ticks: Math.round(MIDI_PPQ / 3) },
  { id: '1/16T', label: '1/16T', labelFa: '۱/۱۶ سه‌گانه', ticks: Math.round(MIDI_PPQ / 6) },
];

function formatMidiPitch(midi: number, centOffset: number): string {
  const oct = Math.floor(midi / 12) - 1;
  const pc = normalizePitchClass12(midi);
  const micro = Math.abs(centOffset) >= 1 ? (centOffset > 0 ? '♯½' : '♭½') : '';
  return `${NOTE_NAMES[pc]}${micro}${oct}`;
}

function formatTimeSec(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  const wholeSec = Math.floor(rem);
  const tenths = Math.floor((rem - wholeSec) * 10);
  return `${String(mins).padStart(2, '0')}:${String(wholeSec).padStart(2, '0')}.${tenths}`;
}

interface DragState {
  mode: 'move' | 'resize';
  anchorId: string;
  startX: number;
  startY: number;
  origins: Map<string, { startTick: number; durationTick: number; midi: number }>;
  moved: boolean;
  lastAuditionMidi: number;
}

interface MarqueeState {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  active: boolean;
  additive: boolean;
  baseSelection: Set<string>;
}

interface RecordingNoteHold {
  midi: number;
  velocity: number;
  startTick: number;
  tempId: string;
}

export const MidiEditorPanel: React.FC<MidiEditorPanelProps> = ({
  events,
  bpm,
  swingPct = 0,
  timeSignature,
  instrument,
  runtimeEnv,
  microtonalMode,
  scaleId = null,
  rootQuarterStep = 0,
  tuning = '12tet-approx',
  onChangeSwingPct,
  onChangeMicrotonalMode,
  onUpdateEvents,
  onRegenerateFromProgression,
  onExportMidi,
}) => {
  const { lang, t } = useLanguage();
  const autoPlayOnClick = useAutoPlayOnClick();
  const isFa = lang === 'fa';

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() =>
    events[0]?.id ? new Set([events[0].id]) : new Set()
  );
  const [quantizeId, setQuantizeId] = useState<QuantizeOptionId>('1/8');
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [rollSwing, setRollSwing] = useState<number>(swingPct);
  const [marquee, setMarquee] = useState<MarqueeState | null>(null);

  // Local Scale Highlight selector + Ableton-style Scale-Only Fold mode
  const [guideScaleId, setGuideScaleId] = useState<string>(scaleId ?? 'follow');
  const [guideRootQS, setGuideRootQS] = useState<number>(rootQuarterStep);
  const [scaleOnlyFold, setScaleOnlyFold] = useState<boolean>(false);
  const [octaveRange, setOctaveRange] = useState<'auto' | 2 | 3 | 4 | 5>('auto');
  useEffect(() => {
    setGuideRootQS(rootQuarterStep);
  }, [rootQuarterStep]);

  // FL Studio mouse navigation (middle-drag or Space+drag pan, Ctrl/Alt/Shift wheel)
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const spaceHeldRef = useRef<boolean>(false);
  const spacePanUsedRef = useRef<boolean>(false);
  const togglePlayRef = useRef<() => void>(() => {});
  const panDragRef = useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null);
  const velocityScrollRef = useRef<HTMLDivElement | null>(null);

  // Shift + Right-click AI chord suggestion menu
  const [chordMenu, setChordMenu] = useState<{
    x: number;
    y: number;
    targetTick: number;
    suggestions: SuggestedChordOption[];
    loadingOnline: boolean;
    error: string | null;
    seed: number;
    sourceLabel: 'offline' | 'online';
  } | null>(null);
  const velDragRef = useRef<{ noteId: string; topY: number; height: number } | null>(null);

  const [midiPorts, setMidiPorts] = useState<MidiOutputPort[]>([]);
  const [connectedPortName, setConnectedPortName] = useState<string | null>(null);
  const [portStatusMsg, setPortStatusMsg] = useState<string | null>(null);

  // Dedicated Piano Roll Transport State
  const [rollPlaying, setRollPlaying] = useState<boolean>(false);
  const [rollRecording, setRollRecording] = useState<boolean>(false);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(true);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(false);
  const [overdubEnabled, setOverdubEnabled] = useState<boolean>(true);
  const [playheadTick, setPlayheadTick] = useState<number>(0);
  const [rollBpm, setRollBpm] = useState<number>(bpm);
  const [activeNoteIds, setActiveNoteIds] = useState<Set<string>>(new Set());
  const [liveHeldNotes, setLiveHeldNotes] = useState<RecordingNoteHold[]>([]);

  // Undo / Redo History, Shortcuts Popover, Zoom, Length (bars), and Resizable Window/Velocity Heights
  const [undoStack, setUndoStack] = useState<MidiNoteEvent[][]>([]);
  const undoStackRef = useRef<MidiNoteEvent[][]>([]);
  const [redoStack, setRedoStack] = useState<MidiNoteEvent[][]>([]);
  const redoStackRef = useRef<MidiNoteEvent[][]>([]);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState<boolean>(false);
  const shortcutsContainerRef = useRef<HTMLDivElement | null>(null);
  const [zoomX, setZoomX] = useState<number>(1); // 0.35 .. 3.0
  const [rowHeight, setRowHeight] = useState<number>(22); // 14 .. 36
  const [rollBarsLength, setRollBarsLength] = useState<number>(4); // user-configurable MIDI length in bars (1..512)
  const [rollViewportHeight, setRollViewportHeight] = useState<number>(440); // resizable piano roll height
  const [velocityHeight, setVelocityHeight] = useState<number>(88); // resizable velocity lane height

  const panelResizeRef = useRef<{ target: 'roll' | 'velocity'; startY: number; startH: number } | null>(null);

  const pushUndoSnapshot = useCallback((snapshot?: MidiNoteEvent[]) => {
    const snap = (snapshot ?? eventsRef.current).map((n) => ({ ...n }));
    setUndoStack((prev) => {
      const next = [...prev.slice(-39), snap];
      undoStackRef.current = next;
      return next;
    });
    redoStackRef.current = [];
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const prevSnapshot = stack[stack.length - 1];
    const nextUndo = stack.slice(0, -1);
    const currentSnapshot = eventsRef.current.map((n) => ({ ...n }));
    undoStackRef.current = nextUndo;
    setUndoStack(nextUndo);
    setRedoStack((prev) => {
      const nextRedo = [...prev.slice(-39), currentSnapshot];
      redoStackRef.current = nextRedo;
      return nextRedo;
    });
    onUpdateEvents(prevSnapshot);
  }, [onUpdateEvents]);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const nextSnapshot = stack[stack.length - 1];
    const nextRedo = stack.slice(0, -1);
    const currentSnapshot = eventsRef.current.map((n) => ({ ...n }));
    redoStackRef.current = nextRedo;
    setRedoStack(nextRedo);
    setUndoStack((prev) => {
      const nextUndo = [...prev.slice(-39), currentSnapshot];
      undoStackRef.current = nextUndo;
      return nextUndo;
    });
    onUpdateEvents(nextSnapshot);
  }, [onUpdateEvents]);

  useEffect(() => {
    if (!showShortcutsHelp) return;
    const onPointerDown = (e: MouseEvent) => {
      if (shortcutsContainerRef.current && !shortcutsContainerRef.current.contains(e.target as Node)) {
        setShowShortcutsHelp(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showShortcutsHelp]);

  // Global pointer drag listeners for resizing Piano Roll viewport and Velocity lane
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pan = panDragRef.current;
      if (pan && scrollContainerRef.current) {
        scrollContainerRef.current.scrollLeft = Math.max(0, pan.scrollLeft - (e.clientX - pan.startX));
        scrollContainerRef.current.scrollTop = Math.max(0, pan.scrollTop - (e.clientY - pan.startY));
        return;
      }
      const r = panelResizeRef.current;
      if (!r) return;
      const dy = e.clientY - r.startY;
      if (r.target === 'roll') {
        setRollViewportHeight(Math.max(220, Math.min(860, Math.round(r.startH + dy))));
      } else {
        // Dragging splitter up increases velocity height; down shrinks it
        setVelocityHeight(Math.max(52, Math.min(260, Math.round(r.startH - dy))));
      }
    };
    const onUp = () => {
      panelResizeRef.current = null;
      if (panDragRef.current) {
        panDragRef.current = null;
        setIsPanning(false);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const marqueeRef = useRef<MarqueeState | null>(null);
  const suppressClickRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const playStartWallRef = useRef<number>(0);
  const playStartTickRef = useRef<number>(0);
  const prevTickRef = useRef<number>(0);
  const lastMetroBeatRef = useRef<number>(-1);
  const eventsRef = useRef<MidiNoteEvent[]>(events);
  const rollBpmRef = useRef<number>(rollBpm);
  const rollSwingRef = useRef<number>(rollSwing);
  const loopRef = useRef<boolean>(loopEnabled);
  const metroRef = useRef<boolean>(metronomeOn);
  const instrumentRef = useRef<InstrumentType>(instrument);
  const recordingRef = useRef<boolean>(false);
  const recOriginWallRef = useRef<number>(0);
  const recOriginTickRef = useRef<number>(0);
  const recHoldsRef = useRef<Map<number, RecordingNoteHold>>(new Map());
  const metroCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    eventsRef.current = events;
  }, [events]);

  useEffect(() => {
    setRollBpm(bpm);
  }, [bpm]);

  useEffect(() => {
    setRollSwing(swingPct);
  }, [swingPct]);

  useEffect(() => {
    rollBpmRef.current = rollBpm;
  }, [rollBpm]);

  useEffect(() => {
    rollSwingRef.current = rollSwing;
  }, [rollSwing]);

  useEffect(() => {
    loopRef.current = loopEnabled;
  }, [loopEnabled]);

  useEffect(() => {
    metroRef.current = metronomeOn;
  }, [metronomeOn]);

  useEffect(() => {
    instrumentRef.current = instrument;
  }, [instrument]);

  useEffect(() => {
    recordingRef.current = rollRecording;
  }, [rollRecording]);

  const beatsPerBar = useMemo(() => {
    if (timeSignature === '3/4') return 3;
    if (timeSignature === '2/4') return 2;
    if (timeSignature === '6/8') return 3;
    if (timeSignature === '7/8') return 3.5;
    return 4;
  }, [timeSignature]);

  const barTicks = Math.max(MIDI_PPQ, Math.round(beatsPerBar * MIDI_PPQ));

  const quantizeTicks = useMemo(
    () => QUANTIZE_OPTIONS.find((q) => q.id === quantizeId)?.ticks ?? 240,
    [quantizeId]
  );

  const effectiveScaleId =
    guideScaleId === 'off' ? null : guideScaleId === 'follow' ? scaleId : guideScaleId;
  const effectiveRootQS = guideScaleId === 'follow' ? rootQuarterStep : guideRootQS;

  const scalePcs = useMemo(
    () => getScalePitchClasses12(effectiveScaleId, effectiveRootQS),
    [effectiveScaleId, effectiveRootQS]
  );
  const rootPc12 = normalizePitchClass12(Math.round(effectiveRootQS / 2));

  const guideScaleObj = useMemo(
    () => (effectiveScaleId ? getScaleById(effectiveScaleId) : null),
    [effectiveScaleId]
  );

  // Extract harmonic progression context directly from existing notes in the Piano Roll
  const extractProgressionFromEvents = useCallback((): ProgressionBar[] => {
    const groups = new Map<number, MidiNoteEvent[]>();
    for (const ev of eventsRef.current) {
      const bucket = Math.floor(ev.startTick / barTicks);
      const arr = groups.get(bucket) ?? [];
      arr.push(ev);
      groups.set(bucket, arr);
    }
    const keys = Array.from(groups.keys()).sort((a, b) => a - b);
    const derived: ProgressionBar[] = [];
    for (const k of keys) {
      const notes = groups.get(k)!;
      const midis = notes.map((n) => n.midi);
      const det = detectChordFromMidiNotes(midis, tuning);
      if (det.primary) {
        derived.push({
          id: `roll-bar-${k}`,
          chordSymbol: det.primary.symbol,
          rootQuarterStep: det.primary.rootPitchClass12 * 2,
          quality: det.primary.quality,
          bassQuarterStep: det.primary.isSlash ? det.primary.bassPitchClass12 * 2 : undefined,
          beats: beatsPerBar,
          inversion: 0,
          octaveShift: getReferenceOctaveFromMidis(midis, 4) - 4,
          velocity: 92,
          pattern: 'block',
        });
      }
    }
    if (derived.length === 0) {
      // Seed anchor from the chosen scale guide so suggestions stay inside the scale
      const isMinScale = guideScaleObj?.treeGroup === 'minor' || guideScaleObj?.id.includes('minor');
      derived.push({
        id: 'roll-anchor',
        chordSymbol: formatChordSymbol(effectiveRootQS, isMinScale ? 'min' : 'maj', tuning),
        rootQuarterStep: effectiveRootQS,
        quality: isMinScale ? 'min' : 'maj',
        beats: beatsPerBar,
        inversion: 0,
        octaveShift: 0,
        velocity: 92,
        pattern: 'block',
      });
    }
    return derived;
  }, [barTicks, beatsPerBar, effectiveRootQS, guideScaleObj, tuning]);

  const buildLocalChordSuggestions = useCallback(
    (seed: number): SuggestedChordOption[] => {
      const contextBars = extractProgressionFromEvents();
      const raw = suggestNextChordsLocal(contextBars, tuning, seed, 8, 'All');
      if (!scalePcs || scalePcs.size === 0) return raw.slice(0, 4);
      const inScale = raw.filter((s) =>
        scalePcs.has(normalizePitchClass12(Math.round(s.rootQuarterStep / 2)))
      );
      return (inScale.length >= 4 ? inScale : [...inScale, ...raw.filter((s) => !inScale.includes(s))]).slice(0, 4);
    },
    [extractProgressionFromEvents, scalePcs, tuning]
  );

  const handleGridContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-note-id]')) return;
    e.preventDefault();
    // Only Shift + Right-Click on empty grid opens the 4 Smart AI Chords suggestion menu
    if (!e.shiftKey) return;
    const el = gridRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width - 1, e.clientX - rect.left));
    const rawTick = relX / pxPerTick;
    const targetTick = snapEnabled
      ? Math.floor(rawTick / quantizeTicks) * quantizeTicks
      : Math.max(0, Math.round(rawTick));
    const menuWidth = 280;
    const menuHeight = 290;
    const x = Math.min(window.innerWidth - menuWidth - 12, Math.max(12, e.clientX));
    const y = Math.min(window.innerHeight - menuHeight - 12, Math.max(12, e.clientY));
    const seed = Math.floor(Math.random() * 100);
    setChordMenu({
      x,
      y,
      targetTick,
      suggestions: buildLocalChordSuggestions(seed),
      loadingOnline: false,
      error: null,
      seed,
      sourceLabel: 'offline',
    });
  };

  const handleRefreshChordMenuOnline = async () => {
    if (!chordMenu) return;
    setChordMenu((prev) => (prev ? { ...prev, loadingOnline: true, error: null } : null));
    try {
      const contextBars = extractProgressionFromEvents();
      const online = await fetchAiChordSuggestions({
        mode: 'next',
        currentBars: contextBars,
        genre: 'Pop',
        mood: 'Emotional',
        scaleName: guideScaleObj?.name ?? 'C Major',
        targetRootLabel: getQuarterToneMeta(effectiveRootQS).shortName,
        targetRootQuarterStep: effectiveRootQS,
        tuning,
        count: 4,
        avoidSymbols: chordMenu.suggestions.map((s) => s.symbol),
      });
      setChordMenu((prev) =>
        prev
          ? {
              ...prev,
              suggestions: online.slice(0, 4),
              loadingOnline: false,
              sourceLabel: 'online',
              error: null,
            }
          : null
      );
    } catch (err) {
      setChordMenu((prev) =>
        prev
          ? {
              ...prev,
              loadingOnline: false,
              error: isFa
                ? 'سرویس آنلاین در دسترس نیست؛ از پیشنهادهای هوشمند آفلاین استفاده کنید.'
                : err instanceof Error
                ? err.message
                : 'Online AI unavailable.',
            }
          : null
      );
    }
  };

  const getReferenceMidisForTick = useCallback(
    (targetTick: number): number[] => {
      const all = eventsRef.current;
      if (all.length === 0) return [];
      // Prefer the chord cluster immediately preceding targetTick
      const prior = all.filter((ev) => ev.startTick < targetTick);
      if (prior.length > 0) {
        const lastStart = Math.max(...prior.map((ev) => ev.startTick));
        const cluster = prior.filter((ev) => Math.abs(ev.startTick - lastStart) <= Math.max(MIDI_PPQ / 2, barTicks * 0.4));
        if (cluster.length > 0) return cluster.map((ev) => ev.midi);
        return prior.slice(-4).map((ev) => ev.midi);
      }
      // Fallback: nearest existing chord cluster anywhere in the Piano Roll
      const firstStart = Math.min(...all.map((ev) => ev.startTick));
      const nearest = all.filter((ev) => Math.abs(ev.startTick - firstStart) <= Math.max(MIDI_PPQ / 2, barTicks * 0.4));
      return (nearest.length > 0 ? nearest : all.slice(0, 4)).map((ev) => ev.midi);
    },
    [barTicks]
  );

  const handleInsertSuggestedChord = (option: SuggestedChordOption, startTick: number) => {
    const refMidis = getReferenceMidisForTick(startTick);
    const refOctave = getReferenceOctaveFromMidis(refMidis, 4);
    const rawVoiced = buildChordVoicing(
      option.rootQuarterStep,
      option.quality,
      tuning,
      refOctave,
      option.inversion,
      option.bassQuarterStep
    );
    const voiced = refMidis.length > 0
      ? alignVoicingToReferenceOctave(rawVoiced, refMidis, 24, 96)
      : rawVoiced;
    const dur = Math.max(MIDI_PPQ, Math.round(beatsPerBar * MIDI_PPQ * 0.5));
    const newNotes: MidiNoteEvent[] = voiced.map((n, idx) => ({
      id: `ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      barId: 'ai-chord',
      midi: Math.max(24, Math.min(96, n.midi)),
      centOffset: n.centOffset,
      startTick,
      durationTick: dur,
      velocity: idx === 0 ? 98 : 88,
      channel: 0,
      noteLabel: formatMidiPitch(n.midi, n.centOffset),
    }));
    const merged = [...eventsRef.current, ...newNotes].sort(
      (a, b) => a.startTick - b.startTick || a.midi - b.midi
    );
    pushUndoSnapshot();
    onUpdateEvents(merged);
    setSelectedIds(new Set(newNotes.map((n) => n.id)));
    if (autoPlayOnClick) {
      audioEngine.playChord(voiced, instrument, 92, 1.1);
    }
    setChordMenu(null);
  };

  const primarySelectedId = useMemo(() => {
    for (const id of selectedIds) {
      if (events.some((e) => e.id === id)) return id;
    }
    return null;
  }, [selectedIds, events]);

  const selectedNote = useMemo(
    () => (primarySelectedId ? events.find((e) => e.id === primarySelectedId) ?? null : null),
    [events, primarySelectedId]
  );

  const selectedCount = useMemo(
    () => events.filter((e) => selectedIds.has(e.id)).length,
    [events, selectedIds]
  );

  // Keyboard shortcuts: Ctrl+Z Undo, Ctrl+Shift+Z / Ctrl+Y Redo (Persian-layout safe via e.code), Delete/Backspace, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      const isMod = e.ctrlKey || e.metaKey;
      const isZ = key === 'z' || e.code === 'KeyZ';
      const isY = key === 'y' || e.code === 'KeyY';

      if (isMod && !e.altKey && isZ) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (isMod && !e.altKey && !e.shiftKey && isY) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.size > 0) {
        e.preventDefault();
        pushUndoSnapshot();
        const filtered = eventsRef.current.filter((n) => !selectedIds.has(n.id));
        onUpdateEvents(filtered);
        setSelectedIds(new Set());
      } else if (e.key === 'Escape') {
        if (showShortcutsHelp) setShowShortcutsHelp(false);
        else if (chordMenu) setChordMenu(null);
        else if (selectedIds.size > 0) setSelectedIds(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIds, chordMenu, showShortcutsHelp, onUpdateEvents, handleUndo, handleRedo, pushUndoSnapshot]);

  const midiBinarySummary = useMemo(() => {
    const bytes = encodeMidiFile({ events, bpm: rollBpm, timeSignature, microtonalMode });
    return inspectMidiBinary(bytes);
  }, [events, rollBpm, timeSignature, microtonalMode]);

  // Track Space key: tap toggles Studio Play/Pause; hold + left-drag pans viewport (FL Studio style)
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.isContentEditable)
      );
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        if (isEditable(e.target)) return;
        e.preventDefault();
        if (!e.repeat) {
          spaceHeldRef.current = true;
          spacePanUsedRef.current = false;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        if (isEditable(e.target)) {
          spaceHeldRef.current = false;
          spacePanUsedRef.current = false;
          return;
        }
        e.preventDefault();
        const usedForPan = spacePanUsedRef.current;
        spaceHeldRef.current = false;
        spacePanUsedRef.current = false;
        if (!usedForPan) {
          togglePlayRef.current();
        }
      }
    };
    const onBlur = () => {
      spaceHeldRef.current = false;
      spacePanUsedRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // FL Studio mouse wheel zoom/scroll: Ctrl+Wheel = X zoom, Alt+Wheel = Y zoom, Shift+Wheel = X scroll
  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        setZoomX((z) => Math.max(0.35, Math.min(3.0, Math.round(z * factor * 100) / 100)));
      } else if (e.altKey) {
        e.preventDefault();
        const step = e.deltaY < 0 ? 2 : -2;
        setRowHeight((h) => Math.max(14, Math.min(36, h + step)));
      } else if (e.shiftKey) {
        e.preventDefault();
        scroller.scrollLeft = Math.max(0, scroller.scrollLeft + (e.deltaY !== 0 ? e.deltaY : e.deltaX));
      }
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, []);

  const { minMidi, maxMidi, totalTicks } = useMemo(() => {
    const BASE_MIN = 36; // C2 — always visible so placing notes never collapses the keyboard
    const BASE_MAX = 84; // C6
    let min = BASE_MIN;
    let max = BASE_MAX;
    let noteMin = 127;
    let noteMax = 0;
    const configuredTicks = Math.max(barTicks, rollBarsLength * barTicks);
    let endMax = configuredTicks;
    for (const e of events) {
      if (e.midi < noteMin) noteMin = e.midi;
      if (e.midi > noteMax) noteMax = e.midi;
      if (e.startTick + e.durationTick > endMax) endMax = e.startTick + e.durationTick;
    }
    for (const h of liveHeldNotes) {
      if (h.midi < noteMin) noteMin = h.midi;
      if (h.midi > noteMax) noteMax = h.midi;
    }
    if (noteMin <= noteMax) {
      min = Math.min(BASE_MIN, noteMin);
      max = Math.max(BASE_MAX, noteMax);
    }
    if (rollRecording) {
      endMax = Math.max(endMax, playheadTick + MIDI_PPQ * 8);
    } else {
      endMax = Math.max(endMax, playheadTick + MIDI_PPQ * 2);
    }

    if (octaveRange !== 'auto') {
      const span = octaveRange * 12;
      const halfSpan = Math.floor(span / 2);
      const rMin = Math.max(12, Math.min(96 - span, 60 - halfSpan));
      const rMax = Math.min(108, rMin + span);
      return {
        minMidi: noteMin <= noteMax ? Math.min(rMin, noteMin - 1) : rMin,
        maxMidi: noteMin <= noteMax ? Math.max(rMax, noteMax + 1) : rMax,
        totalTicks: Math.max(configuredTicks, endMax),
      };
    }

    return {
      minMidi: Math.max(24, min === BASE_MIN ? BASE_MIN : min - 2),
      maxMidi: Math.min(96, max === BASE_MAX ? BASE_MAX : max + 2),
      totalTicks: Math.max(configuredTicks, endMax),
    };
  }, [events, liveHeldNotes, rollRecording, playheadTick, barTicks, rollBarsLength, octaveRange]);

  const pitchRows = useMemo(() => {
    const rows: number[] = [];
    const activeMidis = new Set(events.map((e) => e.midi));
    liveHeldNotes.forEach((h) => activeMidis.add(h.midi));
    for (let m = maxMidi; m >= minMidi; m--) {
      if (scaleOnlyFold && scalePcs && scalePcs.size > 0) {
        const pc = normalizePitchClass12(m);
        if (!scalePcs.has(pc) && !activeMidis.has(m)) continue;
      }
      rows.push(m);
    }
    return rows.length > 0 ? rows : [60];
  }, [minMidi, maxMidi, scaleOnlyFold, scalePcs, events, liveHeldNotes]);

  const pitchRowIndexMap = useMemo(() => {
    const map = new Map<number, number>();
    pitchRows.forEach((m, idx) => map.set(m, idx));
    return map;
  }, [pitchRows]);

  // Live sounding/held MIDI pitches for lighting up the side piano keys
  const activeKeyMidis = useMemo(() => {
    const set = new Set<number>();
    if (activeNoteIds.size > 0) {
      for (const ev of events) {
        if (activeNoteIds.has(ev.id)) set.add(ev.midi);
      }
    }
    for (const h of liveHeldNotes) set.add(h.midi);
    return set;
  }, [activeNoteIds, events, liveHeldNotes]);

  // Center Piano Roll vertically on Middle C (C4) once on mount so users start right in the chord octave
  const hasCenteredRollRef = useRef<boolean>(false);
  useEffect(() => {
    if (hasCenteredRollRef.current) return;
    const scroller = scrollContainerRef.current;
    const c4Idx = pitchRowIndexMap.get(60);
    if (!scroller || c4Idx === undefined) return;
    const targetTop = Math.max(0, c4Idx * rowHeight - scroller.clientHeight * 0.45);
    scroller.scrollTop = targetTop;
    hasCenteredRollRef.current = true;
  }, [pitchRowIndexMap, rowHeight]);

  const totalBeats = Math.ceil(totalTicks / MIDI_PPQ);
  const effectiveTicks = totalBeats * MIDI_PPQ;
  const pxPerBeat = Math.round(68 * zoomX);
  const gridWidthPx = Math.max(480, totalBeats * pxPerBeat);
  const pxPerTick = gridWidthPx / effectiveTicks;
  const totalDurationSec = (effectiveTicks / MIDI_PPQ) * (60 / rollBpm);

  const playMetronomeClick = useCallback((isDownbeat: boolean) => {
    try {
      if (!metroCtxRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        metroCtxRef.current = new AudioCtx();
      }
      const ctx = metroCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = isDownbeat ? 1180 : 820;
      gain.gain.setValueAtTime(isDownbeat ? 0.2 : 0.11, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {
      // Ignore audio click failures
    }
  }, []);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const finalizeRecording = useCallback(() => {
    const nowWall = performance.now();
    const ticksPerMs = (rollBpmRef.current * MIDI_PPQ) / 60_000;
    const endTick = recOriginTickRef.current + (nowWall - recOriginWallRef.current) * ticksPerMs;
    const holds = Array.from(recHoldsRef.current.values());
    if (holds.length > 0) {
      const finalized: MidiNoteEvent[] = holds.map((h) => ({
        id: h.tempId,
        barId: 'recorded',
        midi: h.midi,
        centOffset: 0,
        startTick: Math.max(0, Math.round(h.startTick)),
        durationTick: Math.max(60, Math.round(endTick - h.startTick)),
        velocity: h.velocity,
        channel: 0,
        noteLabel: formatMidiPitch(h.midi, 0),
      }));
      pushUndoSnapshot();
      const merged = [...eventsRef.current, ...finalized].sort(
        (a, b) => a.startTick - b.startTick || a.midi - b.midi
      );
      eventsRef.current = merged;
      onUpdateEvents(merged);
    }
    recHoldsRef.current.clear();
    setLiveHeldNotes([]);
    setRollRecording(false);
    recordingRef.current = false;
  }, [onUpdateEvents, pushUndoSnapshot]);

  const stopRoll = useCallback(() => {
    stopRaf();
    if (recordingRef.current) {
      finalizeRecording();
    }
    setRollPlaying(false);
    setActiveNoteIds(new Set());
    audioEngine.stopAll();
    setPlayheadTick(0);
    prevTickRef.current = 0;
    playStartTickRef.current = 0;
    lastMetroBeatRef.current = -1;
  }, [finalizeRecording, stopRaf]);

  const pauseRoll = useCallback(() => {
    stopRaf();
    if (recordingRef.current) {
      finalizeRecording();
    }
    setRollPlaying(false);
    setActiveNoteIds(new Set());
    audioEngine.stopAll();
    playStartTickRef.current = prevTickRef.current;
  }, [finalizeRecording, stopRaf]);

  // Smooth playback loop with live Swing timing
  useEffect(() => {
    if (!rollPlaying && !rollRecording) return;

    const stepFrame = (now: number) => {
      const ticksPerMs = (rollBpmRef.current * MIDI_PPQ) / 60_000;
      let curTick = playStartTickRef.current + (now - playStartWallRef.current) * ticksPerMs;

      if (!recordingRef.current) {
        const list = eventsRef.current;
        const contentEnd =
          list.length > 0
            ? Math.max(MIDI_PPQ * 4, ...list.map((e) => e.startTick + e.durationTick))
            : MIDI_PPQ * 8;
        const roundedLoopEnd = Math.ceil(contentEnd / MIDI_PPQ) * MIDI_PPQ;

        if (curTick >= roundedLoopEnd) {
          if (loopRef.current) {
            curTick = curTick % roundedLoopEnd;
            playStartWallRef.current = now;
            playStartTickRef.current = curTick;
            prevTickRef.current = -1;
            lastMetroBeatRef.current = -1;
          } else {
            stopRoll();
            return;
          }
        }
      }

      const prevTick = prevTickRef.current;

      const curBeat = Math.floor(curTick / MIDI_PPQ);
      if (metroRef.current && curBeat !== lastMetroBeatRef.current && curBeat >= 0) {
        lastMetroBeatRef.current = curBeat;
        const isDownbeat = Math.round(curBeat % beatsPerBar) === 0;
        playMetronomeClick(isDownbeat);
      }

      if (rollPlaying) {
        const list = eventsRef.current;
        const playingIds = new Set<string>();
        const msPerTick = 60_000 / (rollBpmRef.current * MIDI_PPQ);
        const swingVal = rollSwingRef.current;
        for (const ev of list) {
          const barIndex = Math.floor(ev.startTick / barTicks);
          const barStart = barIndex * barTicks;
          const swungStart =
            swingVal > 0
              ? barStart + applySwingToTick(ev.startTick - barStart, swingVal)
              : ev.startTick;
          if (swungStart > prevTick && swungStart <= curTick) {
            const durSec = Math.max(0.08, (ev.durationTick * msPerTick) / 1000);
            audioEngine.triggerNote(ev.midi, ev.centOffset, instrumentRef.current, ev.velocity, durSec);
            void sendRawMidiBytes([0x90 | (ev.channel & 0x0f), ev.midi, ev.velocity]);
            window.setTimeout(() => {
              void sendRawMidiBytes([0x80 | (ev.channel & 0x0f), ev.midi, 0]);
            }, durSec * 1000);
          }
          if (curTick >= swungStart && curTick < swungStart + ev.durationTick) {
            playingIds.add(ev.id);
          }
        }
        setActiveNoteIds(playingIds);
      }

      prevTickRef.current = curTick;
      setPlayheadTick(curTick);

      const scroller = scrollContainerRef.current;
      if (scroller) {
        const playheadX = 64 + (curTick / MIDI_PPQ) * pxPerBeat;
        const viewRight = scroller.scrollLeft + scroller.clientWidth - 90;
        if (playheadX > viewRight || playheadX < scroller.scrollLeft) {
          scroller.scrollLeft = Math.max(0, playheadX - scroller.clientWidth * 0.25);
        }
      }

      rafRef.current = requestAnimationFrame(stepFrame);
    };

    rafRef.current = requestAnimationFrame(stepFrame);
    return () => stopRaf();
  }, [rollPlaying, rollRecording, beatsPerBar, barTicks, playMetronomeClick, stopRaf, stopRoll]);

  useEffect(() => {
    return () => stopRaf();
  }, [stopRaf]);

  // Unlimited live recording subscriber
  useEffect(() => {
    const unsub = addMidiInputListener((ev) => {
      if (!recordingRef.current || typeof ev.note !== 'number') return;
      const nowWall = performance.now();
      const ticksPerMs = (rollBpmRef.current * MIDI_PPQ) / 60_000;
      const curTick = Math.max(
        0,
        recOriginTickRef.current + (nowWall - recOriginWallRef.current) * ticksPerMs
      );

      if (ev.type === 'noteon') {
        if (recHoldsRef.current.has(ev.note)) return;
        const hold: RecordingNoteHold = {
          midi: ev.note,
          velocity: Math.max(25, Math.min(127, ev.velocity ?? 96)),
          startTick: curTick,
          tempId: `rec-${Date.now()}-${ev.note}-${Math.random().toString(36).slice(2, 5)}`,
        };
        recHoldsRef.current.set(ev.note, hold);
        setLiveHeldNotes(Array.from(recHoldsRef.current.values()));
      } else if (ev.type === 'noteoff') {
        const hold = recHoldsRef.current.get(ev.note);
        if (!hold) return;
        recHoldsRef.current.delete(ev.note);
        setLiveHeldNotes(Array.from(recHoldsRef.current.values()));
        const finished: MidiNoteEvent = {
          id: hold.tempId,
          barId: 'recorded',
          midi: hold.midi,
          centOffset: 0,
          startTick: Math.round(hold.startTick),
          durationTick: Math.max(60, Math.round(curTick - hold.startTick)),
          velocity: hold.velocity,
          channel: 0,
          noteLabel: formatMidiPitch(hold.midi, 0),
        };
        pushUndoSnapshot();
        const nextEvents = [...eventsRef.current, finished].sort(
          (a, b) => a.startTick - b.startTick || a.midi - b.midi
        );
        eventsRef.current = nextEvents;
        onUpdateEvents(nextEvents);
      }
    });
    return unsub;
  }, [onUpdateEvents, pushUndoSnapshot]);

  const handleTogglePlay = useCallback(() => {
    if (rollRecording) {
      stopRoll();
      return;
    }
    if (rollPlaying) {
      pauseRoll();
      return;
    }
    playStartWallRef.current = performance.now();
    playStartTickRef.current = playheadTick;
    prevTickRef.current = playheadTick - 1;
    lastMetroBeatRef.current = -1;
    setRollPlaying(true);
  }, [rollRecording, rollPlaying, playheadTick, stopRoll, pauseRoll]);

  useEffect(() => {
    togglePlayRef.current = handleTogglePlay;
  }, [handleTogglePlay]);

  const handleToggleRecord = () => {
    if (rollRecording) {
      stopRoll();
      return;
    }
    if (!overdubEnabled) {
      if (eventsRef.current.length > 0) pushUndoSnapshot();
      eventsRef.current = [];
      onUpdateEvents([]);
      setPlayheadTick(0);
      playStartTickRef.current = 0;
    }
    const startTick = overdubEnabled ? playheadTick : 0;
    const nowWall = performance.now();
    recOriginWallRef.current = nowWall;
    recOriginTickRef.current = startTick;
    playStartWallRef.current = nowWall;
    playStartTickRef.current = startTick;
    prevTickRef.current = startTick - 1;
    lastMetroBeatRef.current = -1;
    recHoldsRef.current.clear();
    setLiveHeldNotes([]);
    recordingRef.current = true;
    setRollRecording(true);
    setRollPlaying(true);
  };

  const handleSeekRuler = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const rawTick = relX / pxPerTick;
    const targetTick = snapEnabled
      ? Math.max(0, Math.round(rawTick / quantizeTicks) * quantizeTicks)
      : Math.max(0, Math.round(rawTick));
    setPlayheadTick(targetTick);
    prevTickRef.current = targetTick - 1;
    playStartTickRef.current = targetTick;
    playStartWallRef.current = performance.now();
    lastMetroBeatRef.current = -1;
    if (rollRecording) {
      recOriginTickRef.current = targetTick;
      recOriginWallRef.current = performance.now();
    }
  };

  const handlePatchSelected = (patch: Partial<MidiNoteEvent>) => {
    const targets = selectedIds.size > 0 ? selectedIds : selectedNote ? new Set([selectedNote.id]) : new Set<string>();
    if (targets.size === 0) return;
    pushUndoSnapshot();
    onUpdateEvents(
      events.map((e) => {
        if (!targets.has(e.id)) return e;
        const next = { ...e, ...patch };
        next.noteLabel = formatMidiPitch(next.midi, next.centOffset);
        return next;
      })
    );
  };

  const handleShiftPitchSelected = (delta: number) => {
    if (selectedIds.size === 0) return;
    pushUndoSnapshot();
    onUpdateEvents(
      events.map((e) => {
        if (!selectedIds.has(e.id)) return e;
        const nextMidi = Math.max(24, Math.min(96, e.midi + delta));
        return { ...e, midi: nextMidi, noteLabel: formatMidiPitch(nextMidi, e.centOffset) };
      })
    );
  };

  const handleDeleteNote = (id: string) => {
    pushUndoSnapshot();
    const idsToRemove = selectedIds.has(id) && selectedIds.size > 1 ? selectedIds : new Set([id]);
    const filtered = events.filter((e) => !idsToRemove.has(e.id));
    onUpdateEvents(filtered);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      idsToRemove.forEach((rid) => next.delete(rid));
      return next;
    });
  };

  const handleApplyQuantize = () => {
    pushUndoSnapshot();
    const grid = quantizeTicks;
    const onlySelected = selectedIds.size > 1;
    onUpdateEvents(
      events.map((e) => {
        if (onlySelected && !selectedIds.has(e.id)) return e;
        return {
          ...e,
          startTick: Math.max(0, Math.round(e.startTick / grid) * grid),
          durationTick: Math.max(60, Math.round(e.durationTick / grid) * grid),
        };
      })
    );
  };

  const handleHumanizeVelocity = () => {
    pushUndoSnapshot();
    const onlySelected = selectedIds.size > 1;
    onUpdateEvents(
      events.map((e, idx) => {
        if (onlySelected && !selectedIds.has(e.id)) return e;
        const offset = ((idx * 17) % 15) - 7;
        return {
          ...e,
          velocity: Math.max(40, Math.min(127, e.velocity + offset)),
        };
      })
    );
  };

  const handleClearRoll = () => {
    stopRoll();
    if (eventsRef.current.length > 0) pushUndoSnapshot();
    onUpdateEvents([]);
    setSelectedIds(new Set());
  };

  const handleScanPorts = async () => {
    try {
      const ports = await listMidiOutputs();
      setMidiPorts(ports);
      setPortStatusMsg(
        ports.length > 0
          ? isFa
            ? `${ports.length} پورت خروجی میدی پیدا شد.`
            : `Found ${ports.length} MIDI output port(s).`
          : isFa
          ? 'پورت سخت‌افزاری یا مجازی میدی یافت نشد.'
          : 'No hardware/virtual MIDI ports detected (install loopMIDI on Windows or IAC Driver on macOS to route live to DAWs).'
      );
    } catch (err) {
      setPortStatusMsg(
        isFa ? `جستجوی پورت در دسترس نیست: ${String(err)}` : `MIDI scan unavailable: ${String(err)}`
      );
    }
  };

  const handleConnectPort = async (port: MidiOutputPort) => {
    try {
      const name = await connectMidiOutput(port);
      setConnectedPortName(name);
      setPortStatusMsg(isFa ? `متصل به ${name}` : `Connected to ${name}.`);
    } catch (err) {
      setPortStatusMsg(isFa ? `اتصال ناموفق: ${String(err)}` : `Connection failed: ${String(err)}`);
    }
  };

  const handleDisconnect = async () => {
    await disconnectMidiOutput();
    setConnectedPortName(null);
    setPortStatusMsg(isFa ? 'اتصال خروجی میدی قطع شد.' : 'Disconnected MIDI output.');
  };

  const handleSendTestMidi = async () => {
    const note = selectedNote?.midi ?? 62;
    audioEngine.triggerNote(note, selectedNote?.centOffset ?? 0, instrument, 96, 0.7);
    await sendRawMidiBytes([0x90, note, 96]);
    window.setTimeout(() => {
      void sendRawMidiBytes([0x80, note, 0]);
    }, 450);
  };

  // Grid Panning (middle-drag / Space+drag), Marquee Selection & Click-to-Insert
  const handleGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // FL Studio middle-mouse drag OR Space + left-drag pans viewport
    if ((e.button === 1 || (e.button === 0 && spaceHeldRef.current)) && scrollContainerRef.current) {
      e.preventDefault();
      if (e.button === 0 && spaceHeldRef.current) {
        spacePanUsedRef.current = true;
      }
      panDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: scrollContainerRef.current.scrollLeft,
        scrollTop: scrollContainerRef.current.scrollTop,
      };
      setIsPanning(true);
      return;
    }
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-note-id]')) return;
    const el = gridRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    el.setPointerCapture(e.pointerId);
    const state: MarqueeState = {
      startX: x,
      startY: y,
      curX: x,
      curY: y,
      active: false,
      additive: e.shiftKey,
      baseSelection: e.shiftKey ? new Set(selectedIds) : new Set(),
    };
    marqueeRef.current = state;
    setMarquee(state);
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const m = marqueeRef.current;
    if (!m) return;
    const el = gridRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const moved = Math.abs(x - m.startX) > 6 || Math.abs(y - m.startY) > 6;
    const next: MarqueeState = { ...m, curX: x, curY: y, active: m.active || moved };
    marqueeRef.current = next;
    setMarquee(next);

    if (next.active) {
      const leftPx = Math.min(next.startX, next.curX);
      const rightPx = Math.max(next.startX, next.curX);
      const topPx = Math.min(next.startY, next.curY);
      const botPx = Math.max(next.startY, next.curY);
      const hits = new Set(next.baseSelection);
      for (const ev of eventsRef.current) {
        const rowIdx = pitchRowIndexMap.get(ev.midi);
        if (rowIdx === undefined) continue;
        const noteTop = rowIdx * rowHeight + 2;
        const noteBot = noteTop + rowHeight - 4;
        const noteLeft = ev.startTick * pxPerTick;
        const noteRight = (ev.startTick + ev.durationTick) * pxPerTick;
        if (noteRight >= leftPx && noteLeft <= rightPx && noteBot >= topPx && noteTop <= botPx) {
          hits.add(ev.id);
        }
      }
      setSelectedIds(hits);
    }
  };

  const handleGridPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const m = marqueeRef.current;
    if (!m) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (m.active) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 40);
    }
    marqueeRef.current = null;
    setMarquee(null);
  };

  const handleGridClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current || spaceHeldRef.current) return;
    if ((e.target as HTMLElement).closest('[data-note-id]')) return;
    const el = gridRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width - 1, e.clientX - rect.left));
    const relY = Math.max(0, Math.min(rect.height - 1, e.clientY - rect.top));
    const rowIdx = Math.max(0, Math.min(pitchRows.length - 1, Math.floor(relY / rowHeight)));
    const midi = pitchRows[rowIdx] ?? 60;
    const rawTick = relX / pxPerTick;
    const startTick = snapEnabled
      ? Math.floor(rawTick / quantizeTicks) * quantizeTicks
      : Math.max(0, Math.round(rawTick));

    const newNote: MidiNoteEvent = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      barId: 'manual',
      midi,
      centOffset: 0,
      startTick,
      durationTick: Math.max(120, quantizeTicks),
      velocity: 92,
      channel: 0,
      noteLabel: formatMidiPitch(midi, 0),
    };
    pushUndoSnapshot();
    onUpdateEvents([...events, newNote]);
    setSelectedIds(new Set([newNote.id]));
    audioEngine.triggerNote(midi, 0, instrument, 92, 0.45);
  };

  const handleNotePointerDown = (
    e: React.PointerEvent<HTMLElement>,
    ev: MidiNoteEvent,
    mode: 'move' | 'resize'
  ) => {
    if (e.button === 2) return;
    e.stopPropagation();

    let nextSelection: Set<string>;
    if (e.shiftKey) {
      nextSelection = new Set(selectedIds);
      if (nextSelection.has(ev.id)) {
        nextSelection.delete(ev.id);
      } else {
        nextSelection.add(ev.id);
      }
      setSelectedIds(nextSelection);
      if (!nextSelection.has(ev.id)) return;
    } else if (selectedIds.has(ev.id)) {
      nextSelection = new Set(selectedIds);
    } else {
      nextSelection = new Set([ev.id]);
      setSelectedIds(nextSelection);
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const origins = new Map<string, { startTick: number; durationTick: number; midi: number }>();
    for (const item of events) {
      if (nextSelection.has(item.id)) {
        origins.set(item.id, {
          startTick: item.startTick,
          durationTick: item.durationTick,
          midi: item.midi,
        });
      }
    }

    pushUndoSnapshot();
    dragRef.current = {
      mode,
      anchorId: ev.id,
      startX: e.clientX,
      startY: e.clientY,
      origins,
      moved: false,
      lastAuditionMidi: ev.midi,
    };
    audioEngine.triggerNote(ev.midi, ev.centOffset, instrument, ev.velocity, 0.4);
  };

  const handleNotePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
    if (!drag.moved) return;

    const anchorOrigin = drag.origins.get(drag.anchorId);
    if (!anchorOrigin) return;

    if (drag.mode === 'move') {
      const rawDeltaTicks = dx / pxPerTick;
      const deltaTicks = snapEnabled
        ? Math.round((anchorOrigin.startTick + rawDeltaTicks) / quantizeTicks) * quantizeTicks -
          anchorOrigin.startTick
        : Math.round(rawDeltaTicks);
      const deltaRows = Math.round(dy / rowHeight);
      const anchorNextMidi = Math.max(24, Math.min(96, anchorOrigin.midi - deltaRows));
      if (anchorNextMidi !== drag.lastAuditionMidi) {
        drag.lastAuditionMidi = anchorNextMidi;
        audioEngine.triggerNote(anchorNextMidi, 0, instrument, 84, 0.28);
      }

      onUpdateEvents(
        events.map((n) => {
          const orig = drag.origins.get(n.id);
          if (!orig) return n;
          const nextStart = Math.max(0, orig.startTick + deltaTicks);
          const nextMidi = Math.max(24, Math.min(96, orig.midi - deltaRows));
          return {
            ...n,
            startTick: nextStart,
            midi: nextMidi,
            noteLabel: formatMidiPitch(nextMidi, n.centOffset),
          };
        })
      );
    } else {
      const rawDeltaTicks = dx / pxPerTick;
      const targetAnchorDur = snapEnabled
        ? Math.round((anchorOrigin.durationTick + rawDeltaTicks) / quantizeTicks) * quantizeTicks
        : Math.round(anchorOrigin.durationTick + rawDeltaTicks);
      const durDelta = targetAnchorDur - anchorOrigin.durationTick;

      onUpdateEvents(
        events.map((n) => {
          const orig = drag.origins.get(n.id);
          if (!orig) return n;
          return { ...n, durationTick: Math.max(60, orig.durationTick + durDelta) };
        })
      );
    }
  };

  const handleNotePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      dragRef.current = null;
    }
  };

  const curBar = Math.floor(playheadTick / barTicks) + 1;
  const remAfterBar = playheadTick % barTicks;
  const curBeat = Math.floor(remAfterBar / MIDI_PPQ) + 1;
  const curSubTick = Math.floor(remAfterBar % MIDI_PPQ);
  const elapsedSec = (playheadTick / MIDI_PPQ) * (60 / rollBpm);
  const playheadLeftPct = Math.min(100, (playheadTick / effectiveTicks) * 100);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <section className="xl:col-span-8 liquid-glass rounded-2xl p-5 flex flex-col gap-3.5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.pianoRollTitle}
            </h2>
            <div ref={shortcutsContainerRef} className="relative">
              <button
                type="button"
                aria-expanded={showShortcutsHelp}
                aria-haspopup="dialog"
                onClick={() => setShowShortcutsHelp((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all ${
                  showShortcutsHelp
                    ? 'bg-gradient-to-r from-[#0EA5E9]/20 to-[#EC4899]/18 border-[#0284C7]/55 dark:border-[#38BDF8]/55 text-[#0369A1] dark:text-[#38BDF8]'
                    : 'bg-slate-100/90 dark:bg-white/6 border-slate-300 dark:border-white/14 text-slate-700 dark:text-slate-300 hover:border-[#0284C7]/45 dark:hover:border-[#38BDF8]/45 hover:text-[#0369A1] dark:hover:text-[#38BDF8]'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5 shrink-0" />
                <span>{isFa ? 'راهنمای شورتکات‌ها' : 'Shortcuts'}</span>
              </button>

              {showShortcutsHelp && (
                <div
                  role="dialog"
                  aria-label={isFa ? 'راهنمای شورتکات‌های پیانو رول' : 'Piano Roll Shortcuts Guide'}
                  dir={isFa ? 'rtl' : 'ltr'}
                  className={`absolute top-full mt-2 z-50 w-[310px] sm:w-[340px] rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-white/22 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] p-3.5 space-y-2.5 text-xs ${
                    isFa ? 'right-0' : 'left-0'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-white/12">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
                      <Keyboard className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                      <span>{isFa ? 'شورتکات‌های استودیو و پیانو رول' : 'Studio & Piano Roll Shortcuts'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowShortcutsHelp(false)}
                      className="p-1 rounded-lg hover:bg-slate-200/80 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400"
                      aria-label={isFa ? 'بستن' : 'Close'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5 text-[11px]">
                    {(
                      [
                        { keys: 'Ctrl + Z', fa: 'بازگردانی آخرین تغییر (Undo)', en: 'Undo last edit' },
                        { keys: 'Ctrl + Shift + Z', fa: 'انجام مجدد تغییر (Redo)', en: 'Redo undone edit' },
                        { keys: 'Ctrl + Y', fa: 'جایگزین Redo', en: 'Alternate Redo' },
                        { keys: 'Space', fa: 'پخش / مکث استودیو', en: 'Play / Pause Studio' },
                        { keys: 'Delete / Backspace', fa: 'حذف نت‌های انتخاب‌شده', en: 'Delete selected notes' },
                        { keys: isFa ? 'کلیک راست روی نت' : 'Right-click note', fa: 'حذف سریع نت', en: 'Quick delete note' },
                        { keys: isFa ? 'Shift + کلیک راست' : 'Shift + Right-click', fa: 'پیشنهاد ۴ آکورد هوشمند', en: '4 Smart AI chords' },
                        { keys: isFa ? 'Space + درگ / کلیک وسط' : 'Space + Drag / Mid', fa: 'جابه‌جایی صفحه پیانو رول', en: 'Pan Piano Roll grid' },
                        { keys: 'Ctrl + Wheel', fa: 'زوم افقی زمان', en: 'Zoom timeline horizontally' },
                        { keys: 'Alt + Wheel', fa: 'زوم عمودی ارتفاع نت‌ها', en: 'Zoom note row height' },
                        { keys: 'Shift + Wheel', fa: 'اسکرول افقی', en: 'Horizontal scroll' },
                        { keys: 'Esc', fa: 'لغو انتخاب و بستن منوها', en: 'Clear selection & close menus' },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.keys}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/8"
                      >
                        <span className="text-slate-700 dark:text-slate-300 leading-snug">
                          {isFa ? item.fa : item.en}
                        </span>
                        <kbd
                          dir="ltr"
                          className="shrink-0 px-1.5 py-0.5 rounded bg-white dark:bg-black/60 border border-slate-300 dark:border-white/18 font-mono text-[10px] font-bold text-[#0369A1] dark:text-[#38BDF8]"
                        >
                          {item.keys}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedCount > 1 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-2.5 py-1.5 rounded-lg bg-[#38BDF8]/15 border border-[#0284C7]/40 dark:border-[#38BDF8]/50 text-[#0284C7] dark:text-[#38BDF8] text-xs font-semibold"
              >
                {isFa ? `${selectedCount} نت انتخاب شده · لغو` : `${selectedCount} selected · Clear`}
              </button>
            )}
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title={isFa ? 'بازگردانی آخرین تغییر (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
              className="glass-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-800 dark:text-slate-200 text-xs font-medium disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{isFa ? 'بازگردانی' : 'Undo'}</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title={isFa ? 'انجام مجدد تغییر (Ctrl+Shift+Z)' : 'Redo (Ctrl+Shift+Z / Ctrl+Y)'}
              className="glass-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-800 dark:text-slate-200 text-xs font-medium disabled:opacity-40"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span>{isFa ? 'تکرار' : 'Redo'}</span>
            </button>
            <button
              type="button"
              onClick={onRegenerateFromProgression}
              className="glass-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-800 dark:text-slate-200 text-xs font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t.syncFromProgression}
            </button>
            <button
              type="button"
              onClick={handleClearRoll}
              className="px-2.5 py-1.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/22 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-medium"
            >
              {isFa ? 'پاک کردن' : 'Clear'}
            </button>
          </div>
        </div>

        {/* Transport, Snap, Swing & Quantize Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-100/95 dark:bg-black/50 border border-slate-300 dark:border-white/12 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all duration-100 ${
                rollPlaying && !rollRecording
                  ? 'glass-btn-neon'
                  : 'glass-btn text-[#0284C7] dark:text-[#38BDF8]'
              }`}
            >
              {rollPlaying && !rollRecording ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {rollPlaying && !rollRecording
                ? isFa
                  ? 'مکث'
                  : 'Pause'
                : isFa
                ? 'پخش'
                : 'Play'}
            </button>

            <button
              type="button"
              onClick={stopRoll}
              className="glass-btn p-1.5 rounded-lg text-slate-800 dark:text-slate-200"
              title={isFa ? 'توقف و بازگشت به ابتدا' : 'Stop & reset'}
            >
              <Square className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleToggleRecord}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all duration-100 ${
                rollRecording
                  ? 'bg-rose-600 text-white shadow-[0_0_18px_rgba(225,29,72,0.7)] animate-pulse'
                  : 'bg-rose-500/15 border border-rose-500/45 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25'
              }`}
              title={isFa ? 'ضبط نامحدود تا زدن توقف' : 'Unlimited recording until Stop'}
            >
              <Circle className="w-3 h-3 fill-current" />
              {rollRecording ? (isFa ? 'در حال ضبط...' : 'REC') : isFa ? 'ضبط' : 'Record'}
            </button>

            <button
              type="button"
              onClick={() => setLoopEnabled((v) => !v)}
              className={`p-1.5 rounded-lg border transition-colors duration-100 ${
                loopEnabled
                  ? 'bg-[#EC4899]/18 border-[#DB2777]/50 dark:border-[#EC4899]/55 text-[#DB2777] dark:text-[#EC4899]'
                  : 'bg-white dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-600 dark:text-slate-400'
              }`}
              title={isFa ? 'تکرار حلقه' : 'Toggle Loop'}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMetronomeOn((v) => !v)}
              className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors duration-100 ${
                metronomeOn
                  ? 'bg-amber-400/25 border-amber-500/60 text-amber-800 dark:text-amber-300'
                  : 'bg-white dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-400'
              }`}
              title={isFa ? 'مترونوم هنگام پخش و ضبط' : 'Toggle Metronome Click'}
            >
              {isFa ? 'مترونوم' : 'Click'}
            </button>

            <button
              type="button"
              onClick={() => setOverdubEnabled((v) => !v)}
              className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors duration-100 ${
                overdubEnabled
                  ? 'bg-[#38BDF8]/18 border-[#0284C7]/50 dark:border-[#38BDF8]/45 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                  : 'bg-white dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-400'
              }`}
              title={isFa ? 'ضبط روی نت‌های قبلی' : 'Overdub onto existing notes'}
            >
              {isFa ? 'اورداب' : 'Overdub'}
            </button>

            {/* Snap to Grid Toggle Button (آهن ربا) */}
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all duration-100 ${
                snapEnabled
                  ? 'bg-gradient-to-r from-[#0284C7]/18 to-[#EC4899]/16 border-[#0369A1]/60 dark:border-[#38BDF8]/55 text-[#0369A1] dark:text-[#38BDF8]'
                  : 'bg-white dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-600 dark:text-slate-400'
              }`}
              title={
                isFa
                  ? 'روشن یا خاموش کردن حالت آهن ربا برای چسبیدن نت‌ها'
                  : 'Toggle Snap to Grid for placing, moving, and resizing notes'
              }
            >
              <Magnet className="w-3 h-3" />
              <span>{isFa ? (snapEnabled ? 'آهن ربا: روشن' : 'آهن ربا: خاموش') : snapEnabled ? 'Snap: ON' : 'Snap: OFF'}</span>
            </button>
          </div>

          {/* Scale Highlight Guide Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Music2 className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {isFa ? 'گام راهنما:' : 'Scale Guide:'}
            </span>
            <select
              aria-label={isFa ? 'انتخاب گام راهنما' : 'Select scale guide'}
              value={guideScaleId}
              onChange={(e) => setGuideScaleId(e.target.value)}
              className="bg-white dark:bg-black/60 border border-slate-300 dark:border-white/15 text-[#0369A1] dark:text-[#38BDF8] font-semibold rounded-lg px-2 py-1 text-[11px] max-w-[155px]"
            >
              <option value="follow">{isFa ? 'پیروی از گام فعال' : 'Follow Active'}</option>
              <option value="off">{isFa ? 'خاموش (بدون هایلایت)' : 'Off'}</option>
              {ALL_SCALES.map((s) => (
                <option key={s.id} value={s.id}>
                  {isFa ? s.persianName : s.name}
                </option>
              ))}
            </select>
            {guideScaleId !== 'follow' && guideScaleId !== 'off' && (
              <select
                aria-label={isFa ? 'نوت ریشه گام راهنما' : 'Scale guide root'}
                value={guideRootQS}
                onChange={(e) => setGuideRootQS(Number(e.target.value))}
                className="bg-white dark:bg-black/60 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-slate-100 font-semibold rounded-lg px-1.5 py-1 text-[11px]"
              >
                {SELECTABLE_ROOTS.map((r) => (
                  <option key={r.quarterStep} value={r.quarterStep}>
                    {isFa ? `${r.label} (${r.persianLabel})` : r.label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setScaleOnlyFold((v) => !v)}
              disabled={!scalePcs || scalePcs.size === 0}
              title={
                isFa
                  ? 'مخفی کردن ردیف نت‌های خارج از گام (شبیه Fold در Ableton)'
                  : 'Hide out-of-scale rows (Ableton Fold mode)'
              }
              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                scaleOnlyFold && scalePcs && scalePcs.size > 0
                  ? 'bg-purple-600 border-purple-700 text-white shadow-sm'
                  : 'bg-white dark:bg-white/5 border-slate-300 dark:border-white/12 text-slate-700 dark:text-slate-300 hover:border-purple-400'
              }`}
            >
              {isFa ? 'فقط گام' : 'Fold'}
            </button>
          </div>

          {/* Live Coordinates, Tempo & Swing */}
          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
            <div
              dir="ltr"
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-black/70 border border-slate-300 dark:border-white/15 text-[#0284C7] dark:text-[#38BDF8] font-bold tracking-wider"
            >
              {String(curBar).padStart(2, '0')} : {String(curBeat).padStart(2, '0')} :{' '}
              {String(curSubTick).padStart(3, '0')}
            </div>
            <div
              dir="ltr"
              className={`px-2 py-1 rounded-lg border text-[11px] ${
                rollRecording
                  ? 'bg-rose-500/20 border-rose-500/50 text-rose-700 dark:text-rose-200 font-semibold'
                  : 'bg-white dark:bg-black/60 border-slate-300 dark:border-white/12 text-slate-800 dark:text-slate-300'
              }`}
            >
              {formatTimeSec(elapsedSec)}
            </div>
            <label className="flex items-center gap-1 text-[11px] text-slate-700 dark:text-slate-300 font-sans">
              <span>{isFa ? 'سرعت' : 'BPM'}</span>
              <input
                type="number"
                min={40}
                max={240}
                value={rollBpm}
                onChange={(e) => setRollBpm(Math.max(40, Math.min(240, Number(e.target.value) || 120)))}
                className="w-12 bg-white dark:bg-black/60 border border-slate-300 dark:border-white/15 rounded px-1.5 py-0.5 text-slate-900 dark:text-slate-100 font-mono"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 font-sans">
              <span>{isFa ? 'سووینگ' : 'Swing'}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={rollSwing}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setRollSwing(val);
                  rollSwingRef.current = val;
                  onChangeSwingPct?.(val);
                }}
                className="w-16 accent-[#EC4899]"
              />
              <span className="font-mono font-semibold text-[#DB2777] dark:text-[#F472B6] w-9 text-end">
                {rollSwing}%
              </span>
            </label>
          </div>

          {/* Multi-Resolution Quantize Control */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-700 dark:text-slate-400">
              {isFa ? 'کوانتایز:' : 'Quantize:'}
            </span>
            <select
              aria-label={isFa ? 'انتخاب دقت کوانتایز' : 'Quantize resolution'}
              value={quantizeId}
              onChange={(e) => setQuantizeId(e.target.value as QuantizeOptionId)}
              className="bg-white dark:bg-black/60 border border-slate-300 dark:border-white/15 text-[#DB2777] dark:text-[#F472B6] font-semibold rounded-lg px-2 py-1 text-[11px]"
            >
              {QUANTIZE_OPTIONS.map((q) => (
                <option
                  key={q.id}
                  value={q.id}
                  className="bg-white text-slate-900 dark:bg-[#0D1322] dark:text-slate-100"
                >
                  {isFa ? q.labelFa : q.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleApplyQuantize}
              className="px-2.5 py-1 rounded-lg bg-[#EC4899]/18 hover:bg-[#EC4899]/28 border border-[#DB2777]/45 dark:border-[#EC4899]/50 text-[#DB2777] dark:text-[#F472B6] text-[11px] font-semibold"
            >
              {isFa ? 'اعمال' : 'Apply'}
            </button>
            <button
              type="button"
              onClick={handleHumanizeVelocity}
              className="glass-btn px-2 py-1 rounded-lg text-slate-800 dark:text-slate-200 text-[11px]"
            >
              {t.humanizeVel}
            </button>
          </div>

          {/* Zoom, Octave Range & Extended MIDI Length Controls */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 dark:border-white/10 pt-2 w-full justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  {isFa ? 'مدت:' : 'Length:'}
                </span>
                <select
                  aria-label={isFa ? 'مدت پیانو رول بر حسب میزان' : 'MIDI length in bars'}
                  value={[1, 2, 4, 8, 12, 16, 24, 32, 64, 128, 256].includes(rollBarsLength) ? rollBarsLength : 'custom'}
                  onChange={(e) => {
                    if (e.target.value !== 'custom') setRollBarsLength(Number(e.target.value));
                  }}
                  className="bg-white dark:bg-black/60 border border-slate-300 dark:border-white/15 text-[#0369A1] dark:text-[#38BDF8] font-semibold rounded-lg px-2 py-0.5 text-[11px]"
                >
                  {[1, 2, 4, 8, 12, 16, 24, 32, 64, 128, 256].map((b) => (
                    <option key={b} value={b} className="bg-white text-slate-900 dark:bg-[#0D1322] dark:text-slate-100">
                      {isFa ? `${b} میزان` : `${b} bars`}
                    </option>
                  ))}
                  {![1, 2, 4, 8, 12, 16, 24, 32, 64, 128, 256].includes(rollBarsLength) && (
                    <option value="custom">{isFa ? `${rollBarsLength} میزان` : `${rollBarsLength} bars`}</option>
                  )}
                </select>
                <input
                  type="number"
                  min={1}
                  max={512}
                  aria-label={isFa ? 'تعداد دلخواه میزان' : 'Custom bars'}
                  value={rollBarsLength}
                  onChange={(e) => setRollBarsLength(Math.max(1, Math.min(512, Number(e.target.value) || 4)))}
                  className="w-14 bg-white dark:bg-black/60 border border-slate-300 dark:border-white/15 rounded-lg px-1.5 py-0.5 font-mono text-[11px] text-slate-900 dark:text-slate-100"
                />
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums" dir="ltr">
                  ({formatTimeSec(totalDurationSec)})
                </span>
              </div>

              <label className="flex items-center gap-1 text-[11px] text-slate-700 dark:text-slate-300">
                <span className="font-semibold">{isFa ? 'اکتاو:' : 'Oct:'}</span>
                <select
                  aria-label={isFa ? 'محدوده اکتاو نمایشی' : 'Visible octave range'}
                  value={octaveRange}
                  onChange={(e) => {
                    const v = e.target.value;
                    setOctaveRange(v === 'auto' ? 'auto' : (Number(v) as 2 | 3 | 4 | 5));
                  }}
                  className="bg-white dark:bg-black/60 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-slate-100 font-semibold rounded-lg px-1.5 py-0.5 text-[11px]"
                >
                  <option value="auto">{isFa ? 'خودکار' : 'Auto'}</option>
                  <option value={2}>{isFa ? '۲ اکتاو' : '2 oct'}</option>
                  <option value={3}>{isFa ? '۳ اکتاو' : '3 oct'}</option>
                  <option value={4}>{isFa ? '۴ اکتاو' : '4 oct'}</option>
                  <option value={5}>{isFa ? '۵ اکتاو' : '5 oct'}</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoomX((z) => Math.max(0.35, Math.round((z - 0.15) * 100) / 100))}
                  className="glass-btn p-1 rounded-md text-slate-700 dark:text-slate-200"
                  title={isFa ? 'کوچک‌نمایی افقی' : 'Zoom out'}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  aria-label={isFa ? 'زوم افقی' : 'Horizontal zoom'}
                  min={0.35}
                  max={3.0}
                  step={0.05}
                  value={zoomX}
                  onChange={(e) => setZoomX(Number(e.target.value))}
                  className="w-20 accent-[#0369A1] dark:accent-[#38BDF8]"
                />
                <button
                  type="button"
                  onClick={() => setZoomX((z) => Math.min(3.0, Math.round((z + 0.15) * 100) / 100))}
                  className="glass-btn p-1 rounded-md text-slate-700 dark:text-slate-200"
                  title={isFa ? 'بزرگ‌نمایی افقی' : 'Zoom in'}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400 w-9 text-end" dir="ltr">
                  {Math.round(zoomX * 100)}%
                </span>
              </div>

              <label className="flex items-center gap-1 text-[10px] text-slate-600 dark:text-slate-400">
                <span>{isFa ? 'ارتفاع نت:' : 'Row:'}</span>
                <input
                  type="range"
                  min={16}
                  max={34}
                  step={1}
                  value={rowHeight}
                  onChange={(e) => setRowHeight(Number(e.target.value))}
                  className="w-14 accent-[#DB2777] dark:accent-[#EC4899]"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Interactive Piano Roll Grid (Resizable Viewport + High Contrast in BOTH Light & Dark Modes) */}
        <div className="border border-slate-300 dark:border-white/15 rounded-xl bg-white dark:bg-[#090D16] shadow-inner overflow-hidden flex flex-col">
        <div
          ref={scrollContainerRef}
          dir="ltr"
          onScroll={(e) => {
            if (velocityScrollRef.current) {
              velocityScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
            }
          }}
          style={{ height: `${rollViewportHeight}px` }}
          className={`overflow-auto ${isPanning ? 'cursor-grabbing' : ''}`}
        >
          <div className="flex" style={{ width: `${gridWidthPx + 88}px` }}>
            {/* Sticky Realistic Piano Keybed Column */}
            <div className="w-[88px] shrink-0 border-r-2 border-slate-400/80 dark:border-slate-600/80 bg-slate-200 dark:bg-[#0B101B] sticky left-0 z-30 shadow-[4px_0_12px_rgba(15,23,42,0.12)] dark:shadow-[4px_0_14px_rgba(0,0,0,0.45)]">
              <div className="h-6 border-b border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-[#0E1422] text-[10px] font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-center">
                {t.pitchHeader}
              </div>
              {pitchRows.map((m) => {
                const pc = normalizePitchClass12(m);
                const oct = Math.floor(m / 12) - 1;
                const isBlack = [1, 3, 6, 8, 10].includes(pc);
                const inScale = scalePcs ? scalePcs.has(pc) : false;
                const isRoot = scalePcs ? pc === rootPc12 : false;
                const isC = pc === 0;
                const isActiveKey = activeKeyMidis.has(m);
                const noteName = `${NOTE_NAMES[pc]}${oct}`;

                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => audioEngine.triggerNote(m, 0, instrument, 94, 0.5)}
                    style={{ height: `${rowHeight}px` }}
                    className={`relative w-full overflow-hidden flex items-center text-[10px] font-mono tabular-nums select-none transition-all duration-75 ${
                      isC
                        ? 'border-b-2 border-slate-400 dark:border-slate-500'
                        : 'border-b border-slate-300/90 dark:border-slate-400/45'
                    } ${
                      isActiveKey
                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white font-bold'
                        : isRoot
                        ? 'bg-gradient-to-r from-purple-700 to-purple-600 text-white font-bold'
                        : inScale && !isBlack
                        ? 'bg-gradient-to-r from-purple-400 to-purple-500 text-white font-semibold'
                        : isBlack
                        ? 'bg-gradient-to-r from-[#F1F5F9] to-[#CBD5E1] text-white'
                        : 'bg-gradient-to-r from-white via-slate-50 to-[#DCE3EC] hover:from-sky-50 hover:to-sky-100 text-slate-900'
                    }`}
                  >
                    {/* Sculpted 3D Black Key Cap */}
                    {isBlack && (
                      <span
                        className={`h-full w-[64%] rounded-r-[4px] border-r border-y flex items-center justify-between px-1.5 shadow-[2px_1px_4px_rgba(0,0,0,0.45)] transition-colors ${
                          isActiveKey
                            ? 'bg-gradient-to-r from-[#0284C7] to-[#EC4899] border-white/60 text-white'
                            : isRoot
                            ? 'bg-gradient-to-r from-purple-800 to-purple-600 border-purple-300/70 text-white'
                            : inScale
                            ? 'bg-gradient-to-r from-purple-600 to-purple-500 border-purple-200/70 text-white'
                            : 'bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#334155] border-[#475569] text-white hover:from-[#1E293B] hover:to-[#475569]'
                        }`}
                      >
                        <span className="font-bold leading-none tracking-tight text-white">
                          {noteName}
                        </span>
                      </span>
                    )}

                    {/* White Key Label + subtle MIDI number on right lip */}
                    {!isBlack && (
                      <span className="w-full h-full flex items-center justify-between px-1.5">
                        <span
                          className={`leading-none ${
                            isActiveKey || isRoot || inScale
                              ? 'text-white font-bold'
                              : isC
                              ? 'text-[#0369A1] font-extrabold'
                              : 'text-slate-900 font-semibold'
                          }`}
                        >
                          {noteName}
                        </span>
                        <span
                          className={`text-[9px] leading-none ${
                            isActiveKey || isRoot || inScale
                              ? 'text-white/85'
                              : 'text-slate-500'
                          }`}
                        >
                          {m}
                        </span>
                      </span>
                    )}

                    {/* Subtle white trough & MIDI number beside black key */}
                    {isBlack && (
                      <span
                        className={`flex-1 text-right pr-1 text-[8px] leading-none ${
                          isActiveKey || isRoot ? 'text-white/85' : 'text-slate-600'
                        }`}
                      >
                        {m}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Grid & Seekable Ruler */}
            <div className="relative flex-1">
              {/* Seekable Beat Ruler */}
              <div
                onClick={handleSeekRuler}
                className="h-6 border-b border-slate-300 dark:border-white/15 flex bg-slate-100 dark:bg-[#0F1524] cursor-pointer relative select-none"
                title={isFa ? 'کلیک برای جابجایی نوار پخش' : 'Click to seek playhead'}
              >
                {Array.from({ length: totalBeats }, (_, b) => (
                  <div
                    key={b}
                    style={{ width: `${gridWidthPx / totalBeats}px` }}
                    className={`border-r text-[10px] font-mono tabular-nums px-1.5 flex items-center shrink-0 ${
                      b % Math.round(beatsPerBar) === 0
                        ? 'border-slate-400 dark:border-white/30 text-[#0284C7] dark:text-[#38BDF8] font-bold'
                        : 'border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    {b % Math.round(beatsPerBar) === 0
                      ? `${Math.floor(b / Math.round(beatsPerBar)) + 1}.1`
                      : `${(b % Math.round(beatsPerBar)) + 1}`}
                  </div>
                ))}

                <div
                  style={{ left: `${playheadLeftPct}%` }}
                  className={`absolute top-0 bottom-0 w-0.5 pointer-events-none z-30 ${
                    rollRecording ? 'bg-rose-600' : 'bg-[#0284C7] dark:bg-[#38BDF8]'
                  }`}
                >
                  <div
                    className={`-ml-1.5 w-3 h-2.5 rounded-b-sm ${
                      rollRecording ? 'bg-rose-600' : 'bg-[#0284C7] dark:bg-[#38BDF8]'
                    }`}
                  />
                </div>
              </div>

              {/* Note Grid Canvas with Marquee Box Selection & Right-Click AI Chords */}
              <div
                ref={gridRef}
                onPointerDown={handleGridPointerDown}
                onPointerMove={handleGridPointerMove}
                onPointerUp={handleGridPointerUp}
                onPointerCancel={handleGridPointerUp}
                onClick={handleGridClick}
                onContextMenu={handleGridContextMenu}
                className="relative cursor-crosshair select-none touch-none"
                style={{ height: `${pitchRows.length * rowHeight}px` }}
              >
                {/* Horizontal Pitch Rows (crisp borders in Light & Dark) */}
                {pitchRows.map((m, rIdx) => {
                  const pc = normalizePitchClass12(m);
                  const isBlack = [1, 3, 6, 8, 10].includes(pc);
                  const inScale = scalePcs ? scalePcs.has(pc) : false;
                  const isRoot = scalePcs ? pc === rootPc12 : false;
                  const isC = pc === 0;
                  return (
                    <div
                      key={m}
                      style={{ top: `${rIdx * rowHeight}px`, height: `${rowHeight}px` }}
                      className={`absolute inset-x-0 border-b ${
                        isC
                          ? 'border-slate-400/75 dark:border-white/18'
                          : 'border-slate-200 dark:border-white/[0.07]'
                      } ${
                        isRoot
                          ? 'bg-purple-300/75 dark:bg-purple-500/38'
                          : inScale
                          ? 'bg-purple-200/60 dark:bg-purple-400/22'
                          : isBlack
                          ? 'bg-slate-200/75 dark:bg-[#0B101B]'
                          : 'bg-white dark:bg-[#101726]'
                      }`}
                    />
                  );
                })}

                {/* Crisp Vertical Bar / Beat / Subdivision Lines */}
                {Array.from({ length: totalBeats * 2 }, (_, halfBeat) => {
                  const isWholeBeat = halfBeat % 2 === 0;
                  const isBar = halfBeat % (Math.round(beatsPerBar) * 2) === 0;
                  return (
                    <div
                      key={halfBeat}
                      style={{ left: `${(halfBeat / (totalBeats * 2)) * 100}%` }}
                      className={`absolute inset-y-0 border-l pointer-events-none ${
                        isBar
                          ? 'border-slate-500/80 dark:border-white/32'
                          : isWholeBeat
                          ? 'border-slate-300 dark:border-white/14'
                          : 'border-slate-200/90 dark:border-white/[0.05]'
                      }`}
                    />
                  );
                })}

                {/* Marquee Box Multi-Selection Overlay */}
                {marquee && marquee.active && (
                  <div
                    style={{
                      left: `${Math.min(marquee.startX, marquee.curX)}px`,
                      top: `${Math.min(marquee.startY, marquee.curY)}px`,
                      width: `${Math.abs(marquee.curX - marquee.startX)}px`,
                      height: `${Math.abs(marquee.curY - marquee.startY)}px`,
                    }}
                    className="absolute pointer-events-none z-40 rounded border border-[#0284C7] dark:border-[#38BDF8] bg-[#38BDF8]/20 shadow-[0_0_12px_rgba(56,189,248,0.4)]"
                  />
                )}

                {/* Luxury Blue -> Pink MIDI Notes (crisp white text on both Light & Dark!) */}
                {events.map((ev) => {
                  const rowIdx = pitchRowIndexMap.get(ev.midi);
                  if (rowIdx === undefined) return null;
                  const leftPct = (ev.startTick / effectiveTicks) * 100;
                  const widthPct = Math.max(0.85, (ev.durationTick / effectiveTicks) * 100);
                  const isSelected = selectedIds.has(ev.id);
                  const isSounding = activeNoteIds.has(ev.id);
                  const isMicro = Math.abs(ev.centOffset) >= 1;

                  return (
                    <div
                      key={ev.id}
                      data-note-id={ev.id}
                      role="button"
                      tabIndex={0}
                      onPointerDown={(e) => handleNotePointerDown(e, ev, 'move')}
                      onPointerMove={handleNotePointerMove}
                      onPointerUp={handleNotePointerUp}
                      onPointerCancel={handleNotePointerUp}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleDeleteNote(ev.id);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDeleteNote(ev.id);
                      }}
                      style={{
                        top: `${rowIdx * rowHeight + 2}px`,
                        height: `${rowHeight - 4}px`,
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                      }}
                      className={`group absolute rounded px-1.5 pr-2 text-[10px] font-mono text-left flex items-center cursor-grab active:cursor-grabbing touch-none transition-shadow ${
                        isSelected
                          ? 'ring-2 ring-slate-900 dark:ring-white z-20'
                          : 'z-10'
                      } ${
                        isSounding
                          ? 'bg-gradient-to-r from-[#EC4899] to-[#F43F5E] text-white font-bold shadow-[0_0_18px_rgba(236,72,153,0.75)]'
                          : isMicro
                          ? 'bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white font-bold shadow-sm'
                          : 'bg-gradient-to-r from-[#0284C7] via-[#2563EB] to-[#DB2777] text-white font-bold shadow-sm'
                      }`}
                      title={`${ev.noteLabel} · ${t.velLabel} ${ev.velocity}`}
                    >
                      <span className="truncate pointer-events-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]">
                        {formatMidiPitch(ev.midi, ev.centOffset)}
                      </span>
                      <span
                        data-note-id={ev.id}
                        onPointerDown={(e) => handleNotePointerDown(e, ev, 'resize')}
                        onPointerMove={handleNotePointerMove}
                        onPointerUp={handleNotePointerUp}
                        onPointerCancel={handleNotePointerUp}
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-r hover:bg-white/40 transition-colors"
                      />
                    </div>
                  );
                })}

                {/* Live Recording Notes */}
                {rollRecording &&
                  liveHeldNotes.map((h) => {
                    const rowIdx = pitchRowIndexMap.get(h.midi);
                    if (rowIdx === undefined) return null;
                    const leftPct = (h.startTick / effectiveTicks) * 100;
                    const durTicks = Math.max(80, playheadTick - h.startTick);
                    const widthPct = Math.max(0.8, (durTicks / effectiveTicks) * 100);
                    return (
                      <div
                        key={h.tempId}
                        style={{
                          top: `${rowIdx * rowHeight + 2}px`,
                          height: `${rowHeight - 4}px`,
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                        }}
                        className="absolute rounded px-1 text-[10px] font-mono bg-gradient-to-r from-rose-500 to-amber-500 text-white font-bold shadow-md z-20 pointer-events-none"
                      >
                        {formatMidiPitch(h.midi, 0)}
                      </div>
                    );
                  })}

                {/* Moving Vertical Playhead */}
                <div
                  style={{ left: `${playheadLeftPct}%` }}
                  className={`absolute inset-y-0 w-[2px] pointer-events-none z-30 ${
                    rollRecording
                      ? 'bg-rose-600 shadow-[0_0_10px_rgba(244,63,94,0.85)]'
                      : 'bg-[#0284C7] dark:bg-[#38BDF8] shadow-[0_0_10px_rgba(56,189,248,0.85)]'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Resize Handle for Piano Roll Grid Height (cleanly above Velocity Lane) */}
        <div
          onPointerDown={(e) => {
            e.preventDefault();
            panelResizeRef.current = {
              target: 'roll',
              startY: e.clientY,
              startH: rollViewportHeight,
            };
          }}
          title={isFa ? 'بکشید تا ارتفاع پنجره پیانو رول تغییر کند' : 'Drag to resize piano roll grid height'}
          className="h-3 bg-slate-100 dark:bg-[#0E1422] hover:bg-purple-100 dark:hover:bg-purple-500/25 border-t border-slate-300 dark:border-white/15 cursor-ns-resize flex items-center justify-center gap-1 select-none transition-colors shrink-0"
        >
          <span className="w-12 h-1 rounded-full bg-slate-400 dark:bg-white/30" />
        </div>

        {/* Standalone Resizable Velocity Lane Splitter (zero overlap with grid viewport) */}
        <div
          onPointerDown={(e) => {
            e.preventDefault();
            panelResizeRef.current = {
              target: 'velocity',
              startY: e.clientY,
              startH: velocityHeight,
            };
          }}
          title={isFa ? 'بکشید تا ارتفاع بخش ولاسیتی تغییر کند' : 'Drag to resize velocity lane height'}
          className="h-2.5 border-t border-slate-300 dark:border-white/20 bg-slate-200/90 dark:bg-[#131B2E] hover:bg-purple-200 dark:hover:bg-purple-500/35 cursor-ns-resize flex items-center justify-center select-none transition-colors shrink-0"
        >
          <span className="w-10 h-0.5 rounded-full bg-slate-500/70 dark:bg-white/40" />
        </div>

        {/* Standalone Synced Velocity Lane (sits cleanly BELOW the grid viewport) */}
        <div dir="ltr" className="flex shrink-0 bg-slate-50 dark:bg-[#0B101C]">
          <div className="w-[88px] shrink-0 border-r-2 border-slate-400/80 dark:border-slate-600/80 bg-slate-100 dark:bg-[#0E1422] flex flex-col items-center justify-center text-[9px] font-mono font-bold text-slate-600 dark:text-slate-400 select-none">
            <span>VEL</span>
            {selectedNote && (
              <span className="text-[#0369A1] dark:text-[#38BDF8] mt-0.5">{selectedNote.velocity}</span>
            )}
          </div>
          <div
            ref={velocityScrollRef}
            onScroll={(e) => {
              if (scrollContainerRef.current && Math.abs(scrollContainerRef.current.scrollLeft - e.currentTarget.scrollLeft) > 1) {
                scrollContainerRef.current.scrollLeft = e.currentTarget.scrollLeft;
              }
            }}
            className="flex-1 overflow-x-auto overflow-y-hidden"
          >
            <div
              style={{ width: `${gridWidthPx}px`, height: `${velocityHeight}px` }}
              className="relative bg-slate-50 dark:bg-[#0B101C] select-none"
              onPointerMove={(e) => {
                const d = velDragRef.current;
                if (!d) return;
                const ratio = 1 - Math.max(0, Math.min(1, (e.clientY - d.topY) / d.height));
                const nextVel = Math.max(1, Math.min(127, Math.round(1 + ratio * 126)));
                onUpdateEvents(
                  eventsRef.current.map((n) => (n.id === d.noteId ? { ...n, velocity: nextVel } : n))
                );
              }}
              onPointerUp={() => {
                velDragRef.current = null;
              }}
              onPointerLeave={() => {
                velDragRef.current = null;
              }}
            >
              {/* Guide lines at 100%, 66%, 33% */}
              <div className="absolute inset-x-0 top-1/3 border-t border-dashed border-slate-300/70 dark:border-white/10 pointer-events-none" />
              <div className="absolute inset-x-0 top-2/3 border-t border-dashed border-slate-300/70 dark:border-white/10 pointer-events-none" />
              {Array.from({ length: totalBeats }, (_, b) => (
                <div
                  key={b}
                  style={{ left: `${(b / totalBeats) * 100}%` }}
                  className={`absolute inset-y-0 border-l pointer-events-none ${
                    b % Math.round(beatsPerBar) === 0
                      ? 'border-slate-400/70 dark:border-white/22'
                      : 'border-slate-200/80 dark:border-white/[0.06]'
                  }`}
                />
              ))}
              {events.map((ev) => {
                const leftPct = (ev.startTick / effectiveTicks) * 100;
                const hPct = Math.max(8, Math.round((ev.velocity / 127) * 100));
                const isSelected = selectedIds.has(ev.id);
                return (
                  <div
                    key={`vel-${ev.id}`}
                    role="slider"
                    aria-label={`${ev.noteLabel} velocity`}
                    aria-valuemin={1}
                    aria-valuemax={127}
                    aria-valuenow={ev.velocity}
                    style={{ left: `${leftPct}%` }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      pushUndoSnapshot();
                      const laneRect = e.currentTarget.parentElement?.getBoundingClientRect();
                      if (!laneRect) return;
                      velDragRef.current = {
                        noteId: ev.id,
                        topY: laneRect.top + 4,
                        height: laneRect.height - 8,
                      };
                      setSelectedIds(new Set([ev.id]));
                      const ratio = 1 - Math.max(0, Math.min(1, (e.clientY - (laneRect.top + 4)) / (laneRect.height - 8)));
                      const nextVel = Math.max(1, Math.min(127, Math.round(1 + ratio * 126)));
                      onUpdateEvents(
                        eventsRef.current.map((n) => (n.id === ev.id ? { ...n, velocity: nextVel } : n))
                      );
                    }}
                    title={`${ev.noteLabel} · ${t.velLabel} ${ev.velocity}`}
                    className="absolute bottom-1 top-1 w-2.5 -ml-1 flex flex-col justify-end cursor-ns-resize group"
                  >
                    <div
                      style={{ height: `${hPct}%` }}
                      className={`w-1.5 mx-auto rounded-t-full transition-colors ${
                        isSelected
                          ? 'bg-gradient-to-t from-[#0369A1] to-[#EC4899] ring-1 ring-slate-900 dark:ring-white'
                          : 'bg-gradient-to-t from-[#0284C7] to-[#DB2777] opacity-80 group-hover:opacity-100'
                      }`}
                    />
                  </div>
                );
              })}
              <span className="sr-only">Velocity Lane</span>
            </div>
          </div>
        </div>

        {/* Bottom Velocity Caption Row */}
        <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100/90 dark:bg-[#0E1422] border-t border-slate-300 dark:border-white/12 text-[10px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
          <span>{isFa ? 'نوار شدت (ولاسیتی) — هر میله را بالا یا پایین بکشید' : 'Velocity Lane — drag any bar up/down (1–127)'}</span>
          {selectedNote && (
            <span className="font-mono text-[#0369A1] dark:text-[#38BDF8]">
              {selectedNote.noteLabel}: {selectedNote.velocity}
            </span>
          )}
        </div>
        </div>

        {/* Right-Click AI Chord Suggestion Menu */}
        {chordMenu && (
          <>
            <div
              className="fixed inset-0 z-[95]"
              onClick={() => setChordMenu(null)}
              onContextMenu={(e) => {
                e.preventDefault();
                setChordMenu(null);
              }}
            />
            <div
              style={{ left: chordMenu.x, top: chordMenu.y }}
              dir={isFa ? 'rtl' : 'ltr'}
              className="fixed z-[100] w-72 rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-300 dark:border-white/22 shadow-2xl p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-white/12">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#BE185D] dark:text-[#EC4899]" />
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {isFa ? '۴ آکورد پیشنهادی هوشمند' : '4 Smart AI Chords'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setChordMenu(null)}
                  className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1">
                {chordMenu.suggestions.map((opt) => (
                  <div
                    key={opt.id}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#0369A1] dark:hover:border-[#38BDF8] bg-slate-50 dark:bg-white/[0.04] hover:bg-sky-50 dark:hover:bg-[#38BDF8]/12 transition-colors flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleInsertSuggestedChord(opt, chordMenu.targetTick)}
                      className="flex-1 min-w-0 text-start flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs text-[#0369A1] dark:text-[#38BDF8]" dir="ltr">
                            {opt.symbol}
                          </span>
                          {opt.degreeLabel && (
                            <span className="text-[10px] font-mono text-[#BE185D] dark:text-[#F472B6]" dir="ltr">
                              {opt.degreeLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                          {isFa ? opt.reasonFa : opt.reasonEn}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                        {isFa ? '+ درج' : '+ Add'}
                      </span>
                    </button>
                    {!autoPlayOnClick && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const refMidis = getReferenceMidisForTick(chordMenu.targetTick);
                          const refOctave = getReferenceOctaveFromMidis(refMidis, 4);
                          const raw = buildChordVoicing(
                            opt.rootQuarterStep,
                            opt.quality,
                            tuning,
                            refOctave,
                            opt.inversion,
                            opt.bassQuarterStep
                          );
                          const aligned = refMidis.length > 0 ? alignVoicingToReferenceOctave(raw, refMidis) : raw;
                          audioEngine.playChord(aligned, instrument, 92, 1.1);
                        }}
                        title={isFa ? `پخش ${opt.symbol}` : `Play ${opt.symbol}`}
                        aria-label={isFa ? `پخش ${opt.symbol}` : `Play ${opt.symbol}`}
                        className="p-1.5 rounded-lg bg-slate-200/80 hover:bg-[#0EA5E9] hover:text-white dark:bg-white/10 dark:hover:bg-[#38BDF8] dark:hover:text-slate-950 text-slate-700 dark:text-slate-200 shrink-0 transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {chordMenu.error && (
                <p className="text-[10px] text-rose-600 dark:text-rose-300 leading-relaxed px-1">
                  {chordMenu.error}
                </p>
              )}

              <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200 dark:border-white/12">
                <button
                  type="button"
                  onClick={() => {
                    const nextSeed = chordMenu.seed + 1;
                    setChordMenu({
                      ...chordMenu,
                      seed: nextSeed,
                      suggestions: buildLocalChordSuggestions(nextSeed),
                      sourceLabel: 'offline',
                      error: null,
                    });
                  }}
                  className="flex-1 glass-btn px-2 py-1.5 rounded-lg text-[10px] font-semibold text-slate-800 dark:text-slate-200"
                >
                  {isFa ? 'پیشنهاد تازه (آفلاین)' : 'Reroll (Offline)'}
                </button>
                <button
                  type="button"
                  disabled={chordMenu.loadingOnline}
                  onClick={() => void handleRefreshChordMenuOnline()}
                  className="flex-1 glass-btn-neon px-2 py-1.5 rounded-lg text-[10px] font-semibold disabled:opacity-60"
                >
                  {chordMenu.loadingOnline
                    ? isFa
                      ? 'در حال تحلیل...'
                      : 'Thinking...'
                    : isFa
                    ? 'هوش مصنوعی آنلاین'
                    : 'Online AI'}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Selected Note(s) Quick Inspector */}
        {selectedNote && (
          <div className="p-3.5 rounded-xl liquid-glass-subtle flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Sliders className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
              <div className="text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  {selectedCount > 1
                    ? isFa
                      ? `${selectedCount} نت انتخاب شده:`
                      : `${selectedCount} notes selected:`
                    : `${t.selectedNote} `}
                </span>
                <strong className="text-slate-900 dark:text-slate-100 font-mono" dir="ltr">
                  {formatMidiPitch(selectedNote.midi, selectedNote.centOffset)}
                </strong>
                <span className="text-slate-600 dark:text-slate-400 ms-2 font-mono">
                  {getQuarterToneMeta(normalizePitchClass12(selectedNote.midi) * 2).persianName}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1">
                <span className="text-slate-600 dark:text-slate-400">{t.pitchLabel}</span>
                <button
                  type="button"
                  onClick={() => handleShiftPitchSelected(-1)}
                  className="glass-btn px-2 py-1 rounded font-mono text-slate-900 dark:text-slate-100"
                >
                  −1
                </button>
                <button
                  type="button"
                  onClick={() => handleShiftPitchSelected(1)}
                  className="glass-btn px-2 py-1 rounded font-mono text-slate-900 dark:text-slate-100"
                >
                  +1
                </button>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-slate-600 dark:text-slate-400">{t.microtoneLabel}</span>
                {[-50, 0, 50].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handlePatchSelected({ centOffset: c })}
                    dir="ltr"
                    className={`px-2 py-1 rounded font-mono ${
                      Math.round(selectedNote.centOffset) === c
                        ? 'glass-btn-neon font-semibold'
                        : 'glass-btn text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {c > 0 ? `+${c}¢` : `${c}¢`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 dark:text-slate-400">{t.velLabel}</span>
                <input
                  type="number"
                  min={1}
                  max={127}
                  value={selectedNote.velocity}
                  onChange={(e) =>
                    handlePatchSelected({
                      velocity: Math.max(1, Math.min(127, Number(e.target.value) || 80)),
                    })
                  }
                  className="w-14 bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 rounded px-2 py-1 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <button
                type="button"
                onClick={() => handleDeleteNote(selectedNote.id)}
                className="p-1.5 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-700 dark:text-rose-300"
                aria-label={isFa ? 'حذف نت‌های انتخاب‌شده' : 'Delete selected note(s)'}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Right Column: File Export & Live Output */}
      <div className="xl:col-span-4 flex flex-col gap-5">
        <section className="liquid-glass rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-200 dark:border-white/10">
            {t.smfTitle}
          </h3>

          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                {t.microtonalEncoding}
              </label>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeMicrotonalMode('mpe-channels')}
                  className={`text-start p-2.5 rounded-xl border text-xs transition-all duration-100 ${
                    microtonalMode === 'mpe-channels'
                      ? 'bg-gradient-to-r from-[#38BDF8]/16 to-[#EC4899]/14 border-[#0284C7]/55 dark:border-[#38BDF8]/65 text-slate-900 dark:text-slate-100'
                      : 'bg-white dark:bg-black/35 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="font-semibold">{t.mpeTitle}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.mpeDesc}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMicrotonalMode('single-channel')}
                  className={`text-start p-2.5 rounded-xl border text-xs transition-all duration-100 ${
                    microtonalMode === 'single-channel'
                      ? 'bg-gradient-to-r from-[#38BDF8]/16 to-[#EC4899]/14 border-[#0284C7]/55 dark:border-[#38BDF8]/65 text-slate-900 dark:text-slate-100'
                      : 'bg-white dark:bg-black/35 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="font-semibold">{t.singleChTitle}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {t.singleChDesc}
                  </div>
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl liquid-glass-subtle text-xs font-mono tabular-nums space-y-1 text-slate-700 dark:text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-500 font-sans">{t.smfHeader}</span>
                <span dir={isFa ? 'rtl' : 'ltr'}>
                  {midiBinarySummary.validHeader
                    ? isFa
                      ? `فرمت ${midiBinarySummary.format} · ${midiBinarySummary.ppq} تیک`
                      : `Format ${midiBinarySummary.format} · ${midiBinarySummary.ppq} PPQ`
                    : isFa
                    ? 'نامعتبر'
                    : 'Invalid'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-sans">{t.tracksNotes}</span>
                <span>
                  {midiBinarySummary.trackCount} / {midiBinarySummary.noteOnCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-sans">{t.pitchBendEvents}</span>
                <span className="text-[#0284C7] dark:text-[#38BDF8] font-semibold">
                  {midiBinarySummary.pitchBendCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-sans">{t.binarySize}</span>
                <span>{isFa ? `${midiBinarySummary.byteLength} بایت` : `${midiBinarySummary.byteLength} B`}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void onExportMidi()}
              className="glass-btn-neon w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold"
            >
              <Download className="w-4 h-4" />
              {runtimeEnv.isTauri ? t.downloadMidDsk : t.downloadMidWeb}
            </button>
          </div>
        </section>

        <section className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Plug className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                {t.liveMidiOut}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {runtimeEnv.isTauri
                  ? isFa
                    ? 'درایور مستقیم دسکتاپ'
                    : `Native Rust midir (${runtimeEnv.os})`
                  : isFa
                  ? 'خروجی مستقیم مرورگر و دسکتاپ'
                  : 'Web MIDI API (Tauri Desktop)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleScanPorts()}
              className="glass-btn px-2.5 py-1.5 rounded-lg text-slate-800 dark:text-slate-200 text-xs font-medium"
            >
              {t.scanPorts}
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {portStatusMsg ??
              (isFa
                ? 'برای یافتن خروجی‌های سیستم یا پورت‌های مجازی نرم‌افزار آهنگسازی جستجو کنید.'
                : 'Scan to discover Windows/macOS MIDI outputs or DAW virtual ports.')}
          </p>

          {midiPorts.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {midiPorts.map((p) => {
                const isConnected = connectedPortName === p.name;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg liquid-glass-subtle text-xs"
                  >
                    <span className="truncate text-slate-800 dark:text-slate-200">{p.name}</span>
                    {isConnected ? (
                      <button
                        type="button"
                        onClick={() => void handleDisconnect()}
                        className="px-2 py-1 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 shrink-0"
                      >
                        {t.disconnect}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleConnectPort(p)}
                        className="px-2 py-1 rounded bg-[#38BDF8]/18 text-[#0284C7] dark:text-[#38BDF8] font-medium shrink-0"
                      >
                        {t.connect}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleSendTestMidi()}
            className="glass-btn mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-slate-800 dark:text-slate-200 text-xs font-medium"
          >
            <Volume2 className="w-3.5 h-3.5" />
            {t.triggerTestNote}
          </button>
        </section>
      </div>
    </div>
  );
};
