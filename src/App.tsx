import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FolderOpen, PanelLeftClose, PanelLeftOpen, Play, Save, Square, Volume2 } from 'lucide-react';
import { getScaleById, resolveScale } from './theory/scales.ts';
import { buildChordVoicing, formatChordSymbol } from './theory/chords.ts';
import { getQuarterToneMeta, normalizeQuarterStep } from './theory/tuning.ts';
import { mapScaleToCamelot } from './theory/camelot.ts';
import type {
  ChordInversion,
  ChordQuality,
  GenreTag,
  InstrumentType,
  MidiNoteEvent,
  MoodTag,
  ProgressionBar,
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
  exportJsonProjectDownload,
  exportMidiFile,
  sendRawMidiBytes,
  type RuntimeEnvironment,
} from './platform/desktopBridge.ts';
import { TheoryTreeNav } from './components/TheoryTreeNav.tsx';
import { TheoryExplorer } from './components/TheoryExplorer.tsx';
import { CamelotWheel } from './components/CamelotWheel.tsx';
import { ProgressionWorkspace } from './components/ProgressionWorkspace.tsx';
import { MidiEditorPanel } from './components/MidiEditorPanel.tsx';
import { PianoKeyboard } from './components/PianoKeyboard.tsx';
import { GuitarFretboard } from './components/GuitarFretboard.tsx';
import { MiniProgressionBar } from './components/MiniProgressionBar.tsx';

type WorkspaceTab = 'theory' | 'camelot' | 'progression' | 'midi';

const STORAGE_KEY = 'nava_studio_offline_project_v3';

interface PersistedProject {
  scaleId: string | null;
  rootQuarterStep: number;
  tuning: TuningSystem;
  instrument: InstrumentType;
  bpm: number;
  timeSignature: TimeSignature;
  bars: ProgressionBar[];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('theory');
  const [showTreeDrawer, setShowTreeDrawer] = useState<boolean>(false);
  const [scaleId, setScaleId] = useState<string | null>(null);
  const [rootQuarterStep, setRootQuarterStep] = useState<number>(0);
  const [tuning, setTuning] = useState<TuningSystem>('24tet-vaziri');
  const [instrument, setInstrument] = useState<InstrumentType>('piano');
  const [instrumentDockMode, setInstrumentDockMode] = useState<'piano' | 'guitar' | 'split'>('piano');
  const [showAllMicroKeys, setShowAllMicroKeys] = useState<boolean>(false);

  const [bpm, setBpm] = useState<number>(120);
  const [timeSignature, setTimeSignature] = useState<TimeSignature>('4/4');
  const [bars, setBars] = useState<ProgressionBar[]>([]);
  const [selectedBarId, setSelectedBarId] = useState<string | null>(null);
  const [customMidiEvents, setCustomMidiEvents] = useState<MidiNoteEvent[] | null>(null);
  const [microtonalMode, setMicrotonalMode] = useState<MicrotonalMidiMode>('mpe-channels');

  // Progression Filters (linked to Mood / Genre tree navigation)
  const [selectedMood, setSelectedMood] = useState<MoodTag | 'All'>('All');
  const [selectedGenre, setSelectedGenre] = useState<GenreTag | 'All'>('All');
  const [selectedBpmBand, setSelectedBpmBand] = useState<
    'All' | 'Slow (<95)' | 'Mid (95-119)' | 'Dance (120-128)' | 'Fast (129+)'
  >('All');
  const [selectedFilterKey, setSelectedFilterKey] = useState<number | 'All'>('All');
  const [progressionSearch, setProgressionSearch] = useState<string>('');

  // Initial Clean State: C Major chord with no active scale/dastgah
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
  const [volume, setVolume] = useState<number>(0.78);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [runtimeEnv, setRuntimeEnv] = useState<RuntimeEnvironment>({
    isTauri: false,
    os: 'web',
    arch: 'browser',
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const playbackTimersRef = useRef<number[]>([]);

  useEffect(() => {
    void detectRuntimeEnvironment().then(setRuntimeEnv);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PersistedProject>;
        if (parsed.scaleId !== undefined) setScaleId(parsed.scaleId);
        if (typeof parsed.rootQuarterStep === 'number') setRootQuarterStep(parsed.rootQuarterStep);
        if (parsed.tuning) setTuning(parsed.tuning);
        if (parsed.instrument) setInstrument(parsed.instrument);
        if (typeof parsed.bpm === 'number') setBpm(parsed.bpm);
        if (parsed.timeSignature) setTimeSignature(parsed.timeSignature);
        if (Array.isArray(parsed.bars)) setBars(parsed.bars);
      }
    } catch {
      // Ignore corrupt local storage
    }
  }, []);

  useEffect(() => {
    const payload: PersistedProject = {
      scaleId,
      rootQuarterStep,
      tuning,
      instrument,
      bpm,
      timeSignature,
      bars,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [scaleId, rootQuarterStep, tuning, instrument, bpm, timeSignature, bars]);

  const activeChord = useMemo(() => {
    const notes = buildChordVoicing(
      chordSelection.rootQuarterStep,
      chordSelection.quality,
      tuning,
      chordSelection.octave,
      chordSelection.inversion,
      chordSelection.bassQuarterStep
    );
    const label = formatChordSymbol(
      chordSelection.rootQuarterStep,
      chordSelection.quality,
      tuning,
      chordSelection.bassQuarterStep
    );
    return { ...chordSelection, notes, label };
  }, [chordSelection, tuning]);

  const resolvedDegrees = useMemo(
    () => (scaleId ? resolveScale(scaleId, rootQuarterStep, tuning) : []),
    [scaleId, rootQuarterStep, tuning]
  );

  const activeScale = useMemo(() => (scaleId ? getScaleById(scaleId) : null), [scaleId]);
  const camelotBridge = useMemo(
    () => mapScaleToCamelot(scaleId ?? 'major', scaleId ? rootQuarterStep : chordSelection.rootQuarterStep),
    [scaleId, rootQuarterStep, chordSelection.rootQuarterStep]
  );

  const compiledMidiEvents = useMemo(
    () => compileProgressionToMidiEvents(bars, tuning),
    [bars, tuning]
  );

  const effectiveMidiEvents = customMidiEvents ?? compiledMidiEvents;

  const showToast = useCallback((msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const stopPlayback = useCallback(() => {
    playbackTimersRef.current.forEach((id) => window.clearTimeout(id));
    playbackTimersRef.current = [];
    audioEngine.stopAll();
    setIsPlaying(false);
    setActiveBarIndex(null);
  }, []);

  useEffect(() => {
    return () => stopPlayback();
  }, [stopPlayback]);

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
        const startMs = ev.startTick * msPerTick;
        const durSec = Math.max(0.12, (ev.durationTick * msPerTick) / 1000);
        const timer = window.setTimeout(() => {
          audioEngine.triggerNote(ev.midi, ev.centOffset, currentInstrument, ev.velocity, durSec);
          void sendRawMidiBytes([0x90 | (ev.channel & 0x0f), ev.midi, ev.velocity]);
          const offTimer = window.setTimeout(() => {
            void sendRawMidiBytes([0x80 | (ev.channel & 0x0f), ev.midi, 0]);
          }, durSec * 1000);
          playbackTimersRef.current.push(offTimer);
        }, startMs);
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
      showToast('Add at least one chord bar to play.');
      return;
    }
    setIsPlaying(true);
    scheduleCycle(effectiveMidiEvents, bars, bpm, instrument);
  }, [isPlaying, stopPlayback, bars, scheduleCycle, effectiveMidiEvents, bpm, instrument, showToast]);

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
    setActiveTab('theory');
  };

  const handleAddChordToProgression = (
    chordRoot: number,
    quality: ChordQuality,
    degreeLabel?: string,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    const newBar: ProgressionBar = {
      id: `bar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      chordSymbol: formatChordSymbol(chordRoot, quality, tuning, bassQuarterStep),
      rootQuarterStep: chordRoot,
      quality,
      bassQuarterStep,
      beats: getDefaultBeatsForTimeSig(timeSignature),
      inversion,
      octaveShift: 0,
      velocity: 92,
      pattern: instrument === 'guitar' ? 'guitar-strum' : 'arp-up',
      degreeLabel,
    };
    setBars((prev) => [...prev, newBar]);
    setSelectedBarId(newBar.id);
    setCustomMidiEvents(null);
    showToast(`Added ${newBar.chordSymbol} to progression`);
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
    audioEngine.playChord(voiced, instrument, bar.velocity, 1.25);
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
    showToast(`Loaded "${preset.name}" (${preset.genre} · ${preset.bpm} BPM)`);
  };

  const handleExportMidi = async () => {
    const scaleLabel = activeScale?.name ?? 'Free Chord';
    const scaleSlug = activeScale?.id ?? 'free-chord';
    const bytes = encodeMidiFile({
      events: effectiveMidiEvents,
      bpm,
      timeSignature,
      trackName: `${scaleLabel} - Nava Studio`,
      microtonalMode,
    });
    const safeName = `${scaleSlug}_${getQuarterToneMeta(chordSelection.rootQuarterStep).shortName.replace(/[^a-zA-Z0-9]/g, '')}_${bpm}bpm.mid`;
    const result = await exportMidiFile(safeName, bytes);
    showToast(
      result.method === 'tauri'
        ? `Saved MIDI to ${result.location}`
        : `Downloaded ${result.location} (${bytes.byteLength} bytes)`
    );
  };

  const handleSaveProjectJson = () => {
    const payload: PersistedProject = {
      scaleId,
      rootQuarterStep,
      tuning,
      instrument,
      bpm,
      timeSignature,
      bars,
    };
    exportJsonProjectDownload(`${activeScale?.id ?? 'free-chord'}-session`, JSON.stringify(payload, null, 2));
    showToast('Exported offline .nava.json project');
  };

  const handleImportProjectJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<PersistedProject>;
        if (parsed.scaleId !== undefined) setScaleId(parsed.scaleId);
        if (typeof parsed.rootQuarterStep === 'number') setRootQuarterStep(parsed.rootQuarterStep);
        if (parsed.tuning) setTuning(parsed.tuning);
        if (parsed.instrument) setInstrument(parsed.instrument);
        if (typeof parsed.bpm === 'number') setBpm(parsed.bpm);
        if (parsed.timeSignature) setTimeSignature(parsed.timeSignature);
        if (Array.isArray(parsed.bars)) setBars(parsed.bars);
        setCustomMidiEvents(null);
        showToast(`Loaded project ${file.name}`);
      } catch {
        showToast('Invalid .nava.json project file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="min-h-screen text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 clean Liquid Glass zones separated by gap-8 */}
      <header className="h-14 border-b border-white/10 bg-black/50 backdrop-blur-2xl px-6 flex items-center justify-between gap-8 sticky top-0 z-30 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('theory');
          }}
          className="text-lg font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 flex items-center gap-2"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#22FF88] neon-glow-subtle" />
          Nava Studio
        </a>

        <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Workspace Navigation">
          {(
            [
              { id: 'theory', label: 'Theory & Chords' },
              { id: 'camelot', label: 'Camelot Wheel' },
              { id: 'progression', label: 'Progression' },
              { id: 'midi', label: 'MIDI & DAW' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 text-sm font-medium border-b-2 transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-[#22FF88] text-[#22FF88] drop-shadow-[0_0_10px_rgba(34,255,136,0.45)]'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => void handleExportMidi()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] text-xs font-semibold transition-all neon-glow-subtle whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export MIDI
          </button>
        </div>
      </header>

      {/* Studio Transport & Tuning Toolbar (Liquid Glass) */}
      <div className="border-b border-white/8 bg-black/35 backdrop-blur-xl px-6 py-2.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => setShowTreeDrawer((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all ${
              showTreeDrawer
                ? 'bg-[#22FF88]/18 border-[#22FF88]/65 text-[#22FF88] shadow-[0_0_14px_rgba(34,255,136,0.22)]'
                : 'bg-white/6 hover:bg-white/12 border-white/12 text-slate-200'
            }`}
            title="Open Sliding Theory Library Menu"
          >
            {showTreeDrawer ? (
              <PanelLeftClose className="w-3.5 h-3.5 text-[#22FF88]" />
            ) : (
              <PanelLeftOpen className="w-3.5 h-3.5 text-[#22FF88]" />
            )}
            Library Menu
          </button>

          <div className="flex items-center gap-2 pr-3 border-r border-white/10">
            <span className="font-semibold text-slate-100">
              {activeScale ? activeScale.name : 'No Scale'}
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-mono text-[#22FF88]">
              {activeScale
                ? getQuarterToneMeta(rootQuarterStep).fullName
                : `Chord: ${activeChord.label}`}
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-mono text-slate-300">
              {camelotBridge.primary.camelotCode} / {camelotBridge.primary.openKeyCode}
            </span>
          </div>

          <div className="flex items-center gap-1 bg-black/45 p-0.5 rounded-lg border border-white/10">
            {(
              [
                { id: '24tet-vaziri', label: '24-TET Vaziri' },
                { id: 'traditional-farhat', label: 'Farhat Acoustic' },
                { id: '12tet-approx', label: '12-TET Safe' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTuning(t.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                  tuning === t.id
                    ? 'bg-[#22FF88]/20 text-[#22FF88] shadow-[0_0_10px_rgba(34,255,136,0.18)]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-black/45 p-0.5 rounded-lg border border-white/10">
            {(['piano', 'guitar'] as const).map((inst) => (
              <button
                key={inst}
                type="button"
                onClick={() => {
                  setInstrument(inst);
                  setInstrumentDockMode(inst);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-all ${
                  instrument === inst
                    ? 'bg-[#22FF88]/20 text-[#22FF88] shadow-[0_0_10px_rgba(34,255,136,0.18)]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {inst}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={togglePlayback}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all whitespace-nowrap ${
              isPlaying
                ? 'bg-rose-500 text-white hover:bg-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                : 'bg-[#22FF88]/15 text-[#22FF88] hover:bg-[#22FF88]/25 border border-[#22FF88]/50'
            }`}
          >
            {isPlaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {isPlaying ? 'Stop' : 'Play'}
          </button>

          <label className="flex items-center gap-1.5 text-slate-400">
            <span>BPM</span>
            <input
              type="number"
              min={40}
              max={220}
              value={bpm}
              onChange={(e) => setBpm(Math.max(40, Math.min(220, Number(e.target.value) || 120)))}
              className="w-14 bg-black/45 border border-white/12 text-slate-100 font-mono tabular-nums rounded-lg px-2 py-1"
            />
          </label>

          <select
            aria-label="Time Signature"
            value={timeSignature}
            onChange={(e) => setTimeSignature(e.target.value as TimeSignature)}
            className="bg-black/45 border border-white/12 text-slate-100 font-mono rounded-lg px-2 py-1"
          >
            <option value="4/4">4/4</option>
            <option value="3/4">3/4</option>
            <option value="6/8">6/8 (Shirazi)</option>
            <option value="2/4">2/4 (Reng)</option>
            <option value="7/8">7/8</option>
          </select>

          <label className="flex items-center gap-1.5 text-slate-400" title="Master Volume">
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
              className="w-16 accent-[#22FF88]"
            />
          </label>

          <div className="flex items-center gap-1.5 pl-2 border-l border-white/10">
            <button
              type="button"
              onClick={handleSaveProjectJson}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 border border-white/12 text-slate-300"
              title="Export .nava.json project offline"
            >
              <Save className="w-3 h-3" />
              Save
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 border border-white/12 text-slate-300"
              title="Open .nava.json project"
            >
              <FolderOpen className="w-3 h-3" />
              Open
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImportProjectJson}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className="bg-[#22FF88]/15 border-b border-[#22FF88]/40 backdrop-blur-md px-6 py-2 text-xs text-[#22FF88] font-medium">
          {statusMessage}
        </div>
      )}

      {/* Sliding Liquid Glass Tree Navigation Drawer (Closed by Default) */}
      <TheoryTreeNav
        isOpen={showTreeDrawer}
        activeScaleId={scaleId}
        activeChordQuality={activeChord.quality}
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
          audioEngine.playChord(voiced, instrument, 96, 1.3);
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

      {/* Main Studio Workspace & Instrument Stage */}
      <main className="flex-1 max-w-[1560px] w-full mx-auto px-6 py-6 flex flex-col gap-6">
        {activeTab === 'theory' && (
          <TheoryExplorer
            scaleId={scaleId}
            rootQuarterStep={rootQuarterStep}
            tuning={tuning}
            instrument={instrument}
            activeChord={activeChord}
            onOpenTreeDrawer={() => setShowTreeDrawer(true)}
            onSelectRoot={(q) => {
              setRootQuarterStep(q);
              setChordSelection((prev) => ({ ...prev, rootQuarterStep: q }));
            }}
            onClearScale={() => setScaleId(null)}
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
              showToast(`Synced tonic to ${getQuarterToneMeta(pc12 * 2).fullName}`);
            }}
          />
        )}

        {activeTab === 'progression' && (
          <ProgressionWorkspace
            bars={bars}
            activeBarIndex={activeBarIndex}
            isPlaying={isPlaying}
            bpm={bpm}
            timeSignature={timeSignature}
            tuning={tuning}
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
            onLoadPreset={handleLoadPreset}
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
                'Bar',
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
              audioEngine.playChord(voiced, instrument, bar.velocity, 1.3);
              setChordSelection({
                rootQuarterStep: bar.rootQuarterStep,
                quality: bar.quality,
                inversion: bar.inversion,
                bassQuarterStep: bar.bassQuarterStep,
                octave: 4 + bar.octaveShift,
              });
            }}
          />
        )}

        {activeTab === 'midi' && (
          <MidiEditorPanel
            events={effectiveMidiEvents}
            bpm={bpm}
            timeSignature={timeSignature}
            instrument={instrument}
            runtimeEnv={runtimeEnv}
            microtonalMode={microtonalMode}
            onChangeMicrotonalMode={setMicrotonalMode}
            onUpdateEvents={(ev) => setCustomMidiEvents(ev)}
            onRegenerateFromProgression={() => {
              setCustomMidiEvents(null);
              showToast('MIDI notes resynced from Chord Progression');
            }}
            onExportMidi={handleExportMidi}
          />
        )}

        {/* Persistent Playable Instrument Stage */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-400">
              Interactive Instrument Stage
            </h2>
            <div className="flex items-center gap-1 bg-black/45 p-0.5 rounded-lg border border-white/10">
              {(
                [
                  { id: 'piano', label: 'Piano' },
                  { id: 'guitar', label: 'Guitar' },
                  { id: 'split', label: 'Piano + Guitar' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setInstrumentDockMode(m.id)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-all ${
                    instrumentDockMode === m.id
                      ? 'bg-[#22FF88]/20 text-[#22FF88] font-medium shadow-[0_0_10px_rgba(34,255,136,0.18)]'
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
                activeChordLabel={activeChord.label}
                activeInversion={activeChord.inversion}
                activeBassQuarterStep={activeChord.bassQuarterStep}
                activeOctave={activeChord.octave}
                instrument={instrument}
                showMicrotonalKeys={showAllMicroKeys}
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
              />

              <MiniProgressionBar
                bars={bars}
                activeBarIndex={activeBarIndex}
                selectedBarId={selectedBarId}
                isPlaying={isPlaying}
                tuning={tuning}
                activeChordLabel={activeChord.label}
                onSelectBar={(bar) => handleSelectMiniBar(bar)}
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
    </div>
  );
}
