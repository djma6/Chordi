import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  Dices,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  ALL_CHORD_DEFINITIONS,
  alignVoicingToReferenceOctave,
  buildChordVoicing,
  formatChordSymbol,
} from '../theory/chords.ts';
import { SELECTABLE_ROOTS, getCompactNoteLabel } from '../theory/tuning.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { CompactChordKeyboard, useAutoPlayOnClick } from './CompactChordKeyboard.tsx';
import { ProgressionAnalyzerCard } from './ProgressionAnalyzerCard.tsx';
import { useLanguage } from '../i18n/translations.tsx';
import type {
  ChordInversion,
  ChordQuality,
  GenreTag,
  InstrumentType,
  MoodTag,
  ProgressionBar,
  RhythmPatternId,
  TimeSignature,
  TuningSystem,
} from '../theory/types.ts';
import {
  ALL_GENRES,
  ALL_MOODS,
  RHYTHM_PATTERNS,
  analyzeVoiceLeading,
  buildDiverseReferencePalette,
  filterProgressions,
  suggestNextChordsLocal,
  transposeProgressionPreset,
  type ProgressionPreset,
  type SuggestedChordOption,
} from '../midi/progressionEngine.ts';

interface MarkedChordItem {
  key: string;
  rootQuarterStep: number;
  quality: ChordQuality;
  inversion: ChordInversion;
  bassQuarterStep?: number;
  symbol: string;
  degreeLabel?: string;
}

interface ProgressionWorkspaceProps {
  bars: ProgressionBar[];
  activeBarIndex: number | null;
  isPlaying: boolean;
  bpm: number;
  swingPct: number;
  timeSignature: TimeSignature;
  tuning: TuningSystem;
  instrument: InstrumentType;
  selectedMood: MoodTag | 'All';
  selectedGenre: GenreTag | 'All';
  selectedBpmBand: 'All' | 'Slow (<95)' | 'Mid (95-119)' | 'Dance (120-128)' | 'Fast (129+)';
  selectedFilterKey: number | 'All';
  progressionSearch: string;
  onChangeMood: (m: MoodTag | 'All') => void;
  onChangeGenre: (g: GenreTag | 'All') => void;
  onChangeBpmBand: (b: 'All' | 'Slow (<95)' | 'Mid (95-119)' | 'Dance (120-128)' | 'Fast (129+)') => void;
  onChangeFilterKey: (k: number | 'All') => void;
  onChangeProgressionSearch: (s: string) => void;
  onChangeSwingPct: (swing: number) => void;
  onSaveToLibrary: () => void;
  onLoadPreset: (preset: ProgressionPreset) => void;
  onAddChordDirect: (
    rootQuarterStep: number,
    quality: ChordQuality,
    degreeLabel?: string,
    inversion?: ChordInversion,
    bassQuarterStep?: number
  ) => void;
  onAddMultipleChords: (chords: MarkedChordItem[]) => void;
  onAuditionChord: (
    rootQuarterStep: number,
    quality: ChordQuality,
    inversion?: ChordInversion,
    bassQuarterStep?: number
  ) => void;
  onUpdateBar: (id: string, patch: Partial<ProgressionBar>) => void;
  onRemoveBar: (id: string) => void;
  onDuplicateBar: (id: string) => void;
  onMoveBar: (id: string, dir: -1 | 1) => void;
  onAddBlankBar: () => void;
  onTogglePlay: () => void;
  onTransposeAll: (quarterStepsDelta: number) => void;
  onPreviewBar: (bar: ProgressionBar) => void;
  onApplyPatternToAll?: (pattern: RhythmPatternId) => void;
}

export const ProgressionWorkspace: React.FC<ProgressionWorkspaceProps> = ({
  bars,
  activeBarIndex,
  isPlaying,
  bpm,
  swingPct,
  timeSignature,
  tuning,
  instrument,
  selectedMood,
  selectedGenre,
  selectedBpmBand,
  selectedFilterKey,
  progressionSearch,
  onChangeMood,
  onChangeGenre,
  onChangeBpmBand,
  onChangeFilterKey,
  onChangeProgressionSearch,
  onChangeSwingPct,
  onSaveToLibrary,
  onLoadPreset,
  onAddChordDirect,
  onAddMultipleChords,
  onAuditionChord,
  onUpdateBar,
  onRemoveBar,
  onDuplicateBar,
  onMoveBar,
  onAddBlankBar,
  onTogglePlay,
  onTransposeAll,
  onPreviewBar,
  onApplyPatternToAll,
}) => {
  const { lang, t, moodLabel, genreLabel, rhythmLabel } = useLanguage();
  const autoPlayOnClick = useAutoPlayOnClick();
  const isFa = lang === 'fa';
  const voiceLeading = useMemo(() => analyzeVoiceLeading(bars, tuning), [bars, tuning]);
  const totalBeats = useMemo(() => bars.reduce((acc, b) => acc + b.beats, 0), [bars]);

  const [inspectedPresetId, setInspectedPresetId] = useState<string | null>(null);
  const [referenceKeyQt, setReferenceKeyQt] = useState<number | 'preset'>('preset');
  const [paletteRerollSeed, setPaletteRerollSeed] = useState<number>(0);
  const [paletteMode, setPaletteMode] = useState<'preset' | 'reroll' | 'ai'>('preset');
  const [aiPaletteChords, setAiPaletteChords] = useState<SuggestedChordOption[]>([]);
  const [aiPaletteLoading, setAiPaletteLoading] = useState<boolean>(false);
  const [aiPaletteError, setAiPaletteError] = useState<string | null>(null);

  const [nextSeed, setNextSeed] = useState<number>(0);
  const [aiNextChords, setAiNextChords] = useState<SuggestedChordOption[] | null>(null);
  const [aiNextLoading, setAiNextLoading] = useState<boolean>(false);
  const [aiNextError, setAiNextError] = useState<string | null>(null);

  const [markedMap, setMarkedMap] = useState<Map<string, MarkedChordItem>>(new Map());
  const [presetLimit, setPresetLimit] = useState<number>(48);

  const filteredPresets = useMemo(
    () =>
      filterProgressions({
        mood: selectedMood,
        genre: selectedGenre,
        bpmBand: selectedBpmBand,
        rootQuarterStep: selectedFilterKey,
        search: progressionSearch,
      }),
    [selectedMood, selectedGenre, selectedBpmBand, selectedFilterKey, progressionSearch]
  );

  const visiblePresets = useMemo(
    () => filteredPresets.slice(0, presetLimit),
    [filteredPresets, presetLimit]
  );

  const rawInspectedPreset = useMemo(
    () =>
      filteredPresets.find((p) => p.id === inspectedPresetId) ??
      filteredPresets[0] ??
      null,
    [filteredPresets, inspectedPresetId]
  );

  // Instant key transposition of inspected preset when user picks a reference key
  const inspectedPreset = useMemo(() => {
    if (!rawInspectedPreset) return null;
    if (referenceKeyQt === 'preset') return rawInspectedPreset;
    return transposeProgressionPreset(rawInspectedPreset, referenceKeyQt, tuning);
  }, [rawInspectedPreset, referenceKeyQt, tuning]);

  const effectiveRefRootQt =
    referenceKeyQt === 'preset' ? (inspectedPreset?.rootQuarterStep ?? 0) : referenceKeyQt;

  const isMinorFeel = useMemo(() => {
    const firstQ = inspectedPreset?.bars[0]?.quality;
    return Boolean(
      firstQ && (firstQ === 'min' || firstQ.startsWith('m') || firstQ === 'dim' || firstQ === 'neutral')
    );
  }, [inspectedPreset]);

  // Clear stale AI next-chord suggestions whenever user's progression changes
  const progressionSignature = useMemo(
    () => bars.map((b) => `${b.rootQuarterStep}:${b.quality}:${b.bassQuarterStep ?? ''}`).join('|'),
    [bars]
  );

  useEffect(() => {
    setAiNextChords(null);
    setAiNextError(null);
  }, [progressionSignature]);

  // Local theory-based next 4 chords (considers ENTIRE progression)
  const localNextSuggestions = useMemo(
    () => suggestNextChordsLocal(bars, tuning, nextSeed, 4, selectedGenre),
    [bars, tuning, nextSeed, selectedGenre]
  );

  const activeNextSuggestions = aiNextChords ?? localNextSuggestions;

  // Build reference palette cards: preset (4 chords + 4 complementary diverse chords = 8!), reroll (8 fresh), or AI (8 Gemini chords)
  const referenceCards: SuggestedChordOption[] = useMemo(() => {
    if (paletteMode === 'ai' && aiPaletteChords.length > 0) {
      return aiPaletteChords;
    }
    if (paletteMode === 'reroll') {
      return buildDiverseReferencePalette(effectiveRefRootQt, isMinorFeel, tuning, paletteRerollSeed, 8);
    }
    const presetBars: SuggestedChordOption[] = (inspectedPreset?.bars ?? []).map((b, i) => ({
      id: `${inspectedPreset?.id ?? 'p'}-${i}-${b.rootQuarterStep}-${b.quality}-${b.bassQuarterStep ?? 'a'}`,
      symbol: formatChordSymbol(b.rootQuarterStep, b.quality, tuning, b.bassQuarterStep),
      rootQuarterStep: b.rootQuarterStep,
      quality: b.quality,
      inversion: b.inversion,
      bassQuarterStep: b.bassQuarterStep,
      degreeLabel: b.degreeLabel ?? '',
      reasonFa: '',
      reasonEn: '',
      source: 'theory',
    }));
    const existingRoots = new Set(presetBars.map((c) => c.rootQuarterStep));
    const extras = buildDiverseReferencePalette(
      effectiveRefRootQt,
      isMinorFeel,
      tuning,
      paletteRerollSeed + 1,
      8
    ).filter((c) => !existingRoots.has(c.rootQuarterStep));
    return [...presetBars, ...extras].slice(0, 8);
  }, [paletteMode, aiPaletteChords, inspectedPreset, effectiveRefRootQt, isMinorFeel, tuning, paletteRerollSeed]);

  const toggleMark = (item: MarkedChordItem) => {
    setMarkedMap((prev) => {
      const next = new Map(prev);
      if (next.has(item.key)) {
        next.delete(item.key);
      } else {
        next.set(item.key, item);
      }
      return next;
    });
  };

  const handleAddMarked = () => {
    const items = Array.from(markedMap.values());
    if (items.length === 0) return;
    onAddMultipleChords(items);
    setMarkedMap(new Map());
  };

  const lastBarOctave = bars.length > 0 ? 4 + bars[bars.length - 1].octaveShift : 4;
  const lastBarRefMidis = useMemo(() => {
    const last = bars[bars.length - 1];
    if (!last) return [] as number[];
    return buildChordVoicing(
      last.rootQuarterStep,
      last.quality,
      tuning,
      4 + last.octaveShift,
      last.inversion,
      last.bassQuarterStep
    ).map((n) => n.midi);
  }, [bars, tuning]);

  const playChordAuditionNow = (
    rootQuarterStep: number,
    quality: ChordQuality,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    const raw = buildChordVoicing(rootQuarterStep, quality, tuning, lastBarOctave, inversion, bassQuarterStep);
    const voiced = lastBarRefMidis.length > 0
      ? alignVoicingToReferenceOctave(raw, lastBarRefMidis, 24, 96)
      : raw;
    audioEngine.playChord(voiced, instrument, 96, 1.3);
  };

  const handlePlayChordSound = (
    rootQuarterStep: number,
    quality: ChordQuality,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    if (autoPlayOnClick) {
      playChordAuditionNow(rootQuarterStep, quality, inversion, bassQuarterStep);
    }
    onAuditionChord(rootQuarterStep, quality, inversion, bassQuarterStep);
  };

  const handleRerollPalette = () => {
    setAiPaletteError(null);
    setPaletteMode('reroll');
    setPaletteRerollSeed((s) => s + 1);
  };

  // 100% offline intelligent chord suggestions (zero internet required; ready for optional online packs in future)
  const handleAskAiPalette = async () => {
    setAiPaletteLoading(true);
    setAiPaletteError(null);
    try {
      const nextSeedVal = paletteRerollSeed + 3;
      setPaletteRerollSeed(nextSeedVal);
      const localFresh = buildDiverseReferencePalette(
        effectiveRefRootQt,
        isMinorFeel,
        tuning,
        nextSeedVal,
        8
      );
      setAiPaletteChords(localFresh);
      setPaletteMode('ai');
    } finally {
      setAiPaletteLoading(false);
    }
  };

  const handleAskAiNext = async () => {
    setAiNextLoading(true);
    setAiNextError(null);
    try {
      const bumped = nextSeed + 1;
      setNextSeed(bumped);
      const nextFresh = suggestNextChordsLocal(bars, tuning, bumped, 4, selectedGenre);
      setAiNextChords(nextFresh);
    } finally {
      setAiNextLoading(false);
    }
  };

  const handleRerollRandomPreset = () => {
    if (filteredPresets.length === 0) return;
    const randIdx = Math.floor(Math.random() * filteredPresets.length);
    setInspectedPresetId(filteredPresets[randIdx].id);
    setPaletteMode('preset');
    setPaletteRerollSeed((s) => s + 1);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Progression Filterable Chord Palette (650+ presets across 13 genres + Key Transpose + Reroll + AI) */}
      <section className="liquid-glass rounded-2xl p-4 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">{t.curatedLibraryTitle}</h2>
            <p className="text-xs text-slate-400">
              {isFa
                ? 'برای هر سبک موسیقی ۵۰ پروگرشن آماده (مجموعاً ۶۵۰+) · با کلیک روی هر آکورد صدایش را بشنوید، نشانه‌گذاری کنید یا کاملاً آفلاین پیشنهاد جدید بگیرید.'
                : '50 ready progressions per genre (650+ total) · Click any chord to hear it, mark to batch-add, or generate fresh diverse chords 100% offline.'}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#38BDF8]">
            {filteredPresets.length} {t.matchingCount}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 pointer-events-none" />
            <input
              type="text"
              value={progressionSearch}
              onChange={(e) => {
                onChangeProgressionSearch(e.target.value);
                setPresetLimit(48);
              }}
              placeholder={t.searchProgressionsPlaceholder}
              className="w-full bg-black/45 border border-white/12 rounded-lg ps-8 pe-3 py-1.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]/60"
            />
          </div>

          <select
            aria-label={t.treeMood}
            value={selectedMood}
            onChange={(e) => {
              onChangeMood(e.target.value as MoodTag | 'All');
              setPresetLimit(48);
            }}
            className="bg-black/45 border border-white/12 text-slate-100 rounded-lg px-2.5 py-1.5"
          >
            <option value="All">{t.moodAll}</option>
            {ALL_MOODS.map((m) => (
              <option key={m} value={m}>
                {moodLabel(m)}
              </option>
            ))}
          </select>

          <select
            aria-label={t.treeGenre}
            value={selectedGenre}
            onChange={(e) => {
              onChangeGenre(e.target.value as GenreTag | 'All');
              setPresetLimit(48);
            }}
            className="bg-black/45 border border-white/12 text-slate-100 rounded-lg px-2.5 py-1.5"
          >
            <option value="All">{t.genreAll}</option>
            {ALL_GENRES.map((g) => (
              <option key={g} value={g}>
                {genreLabel(g)} (50)
              </option>
            ))}
          </select>

          <select
            aria-label={t.bpm}
            value={selectedBpmBand}
            onChange={(e) => {
              onChangeBpmBand(
                e.target.value as 'All' | 'Slow (<95)' | 'Mid (95-119)' | 'Dance (120-128)' | 'Fast (129+)'
              );
              setPresetLimit(48);
            }}
            className="bg-black/45 border border-white/12 text-slate-100 rounded-lg px-2.5 py-1.5"
          >
            <option value="All">{t.bpmAll}</option>
            <option value="Slow (<95)">{t.bpmSlow}</option>
            <option value="Mid (95-119)">{t.bpmMid}</option>
            <option value="Dance (120-128)">{t.bpmDance}</option>
            <option value="Fast (129+)">{t.bpmFast}</option>
          </select>

          <select
            aria-label={t.keyLabel}
            value={selectedFilterKey === 'All' ? 'All' : String(selectedFilterKey)}
            onChange={(e) => {
              onChangeFilterKey(e.target.value === 'All' ? 'All' : Number(e.target.value));
              setPresetLimit(48);
            }}
            className="bg-black/45 border border-white/12 text-slate-100 rounded-lg px-2.5 py-1.5"
          >
            <option value="All">{t.keyAll}</option>
            {SELECTABLE_ROOTS.map((r) => (
              <option key={r.quarterStep} value={r.quarterStep}>
                {t.keyLabel}: {r.compactLabel}
              </option>
            ))}
          </select>
        </div>

        {/* Marked chords action bar */}
        {markedMap.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#EC4899]/12 border border-[#EC4899]/45 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[#EC4899] font-semibold">
                {isFa ? `${markedMap.size} آکورد نشان‌شده:` : `${markedMap.size} marked:`}
              </span>
              {Array.from(markedMap.values()).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    handlePlayChordSound(
                      item.rootQuarterStep,
                      item.quality,
                      item.inversion,
                      item.bassQuarterStep
                    )
                  }
                  dir="ltr"
                  className="font-mono font-semibold text-white bg-black/45 border border-[#EC4899]/40 px-2 py-0.5 rounded-md hover:border-[#38BDF8]"
                >
                  {item.symbol}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMarkedMap(new Map())}
                className="glass-btn px-2.5 py-1 rounded-lg text-slate-300"
              >
                {isFa ? 'پاک کردن نشان‌ها' : 'Clear'}
              </button>
              <button
                type="button"
                onClick={handleAddMarked}
                className="glass-btn-neon px-3 py-1 rounded-lg font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {isFa ? 'افزودن نشان‌شده‌ها به پروگرشن' : 'Add Marked to Progression'}
              </button>
            </div>
          </div>
        )}

        {filteredPresets.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">{t.noMatchPresets}</div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 max-h-48 overflow-y-auto pe-1">
              {visiblePresets.map((p) => {
                const isSelected = rawInspectedPreset?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setInspectedPresetId(p.id);
                      setPaletteMode('preset');
                    }}
                    className={`text-start p-2.5 rounded-xl transition-all flex flex-col justify-between gap-1 border ${
                      isSelected
                        ? 'bg-[#38BDF8]/12 border-[#38BDF8]/70 neon-glow-subtle'
                        : 'liquid-glass-subtle hover:border-[#38BDF8]/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100 truncate">{p.name}</span>
                      <span className="text-[10px] font-mono tabular-nums text-[#38BDF8] shrink-0" dir="ltr">
                        {p.bpm} · {p.camelotCode}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="truncate">
                        {genreLabel(p.genre)} · {p.moods.map(moodLabel).join('، ')}
                      </span>
                      <span className="font-mono text-slate-300 shrink-0" dir="ltr">
                        {p.bars.map((b) => b.chordSymbol).join(' · ')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            {filteredPresets.length > visiblePresets.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setPresetLimit((n) => n + 60)}
                  className="glass-btn px-3 py-1 rounded-lg text-[11px] text-slate-300 hover:text-[#38BDF8]"
                >
                  {isFa
                    ? `نمایش موارد بیشتر (${visiblePresets.length} از ${filteredPresets.length})`
                    : `Show more (${visiblePresets.length} of ${filteredPresets.length})`}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Reference Chord Palette: Key Selector, Reroll, AI Suggest, 8 Diverse Auditionable Cards */}
        <div className="pt-3 border-t border-white/10 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-100">
                {paletteMode === 'ai'
                  ? isFa
                    ? 'پیشنهادهای هوش مصنوعی'
                    : 'AI Suggested Palette'
                  : paletteMode === 'reroll'
                  ? isFa
                    ? 'آکوردهای جدید (ری‌رول)'
                    : 'Rerolled Diverse Chords'
                  : inspectedPreset?.name ?? (isFa ? 'مرجع آکوردها' : 'Chord Reference')}
              </span>
              {paletteMode === 'ai' && (
                <span className="px-1.5 py-0.5 rounded bg-[#EC4899]/18 text-[#EC4899] text-[10px] font-semibold">
                  AI
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Direct Reference Key Selector */}
              <label className="flex items-center gap-1.5 bg-black/45 border border-white/12 rounded-lg px-2 py-1 text-[11px] text-slate-300">
                <span>{isFa ? 'کلید مرجع:' : 'Ref Key:'}</span>
                <select
                  aria-label={isFa ? 'انتخاب کلید مرجع' : 'Select Reference Key'}
                  value={referenceKeyQt === 'preset' ? 'preset' : String(referenceKeyQt)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setReferenceKeyQt(v === 'preset' ? 'preset' : Number(v));
                    if (paletteMode === 'ai') setPaletteMode('preset');
                  }}
                  className="bg-transparent text-[#38BDF8] font-mono font-semibold focus:outline-none"
                >
                  <option value="preset" className="bg-[#0d1117]">
                    {isFa
                      ? `کلید سبک (${getCompactNoteLabel(rawInspectedPreset?.rootQuarterStep ?? 0, true)})`
                      : `Preset (${getCompactNoteLabel(rawInspectedPreset?.rootQuarterStep ?? 0, true)})`}
                  </option>
                  {SELECTABLE_ROOTS.map((r) => (
                    <option key={r.quarterStep} value={r.quarterStep} className="bg-[#0d1117]">
                      {r.compactLabel}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={handleRerollPalette}
                className="glass-btn px-2.5 py-1 rounded-lg text-[11px] text-slate-100 hover:text-[#38BDF8] inline-flex items-center gap-1"
                title={isFa ? 'پیشنهاد ۸ آکورد متنوع جدید در این کلید' : 'Reroll 8 diverse chords in this key'}
              >
                <Dices className="w-3.5 h-3.5 text-[#38BDF8]" />
                {isFa ? 'ری‌رول آکورد' : 'Reroll Chords'}
              </button>

              <button
                type="button"
                onClick={handleRerollRandomPreset}
                className="glass-btn px-2.5 py-1 rounded-lg text-[11px] text-slate-300 hover:text-white inline-flex items-center gap-1"
                title={isFa ? 'انتخاب تصادفی یک پروگرشن دیگر از همین سبک' : 'Pick a random progression from filtered list'}
              >
                {isFa ? 'سبک تصادفی' : 'Random Preset'}
              </button>

              <button
                type="button"
                onClick={() => void handleAskAiPalette()}
                disabled={aiPaletteLoading}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#EC4899]/18 border border-[#EC4899]/55 text-[#EC4899] hover:bg-[#EC4899]/28 disabled:opacity-50 inline-flex items-center gap-1 transition-all"
              >
                <Sparkles className={`w-3.5 h-3.5 ${aiPaletteLoading ? 'animate-spin' : ''}`} />
                {aiPaletteLoading
                  ? isFa
                    ? 'در حال دریافت...'
                    : 'Thinking...'
                  : isFa
                  ? 'پیشنهاد آفلاین'
                  : 'Smart Suggest'}
              </button>

              {inspectedPreset && (
                <button
                  type="button"
                  onClick={() => onLoadPreset(inspectedPreset)}
                  className="glass-btn px-2.5 py-1 rounded-lg text-[11px] text-slate-300 hover:text-white"
                >
                  {isFa ? 'جایگزینی کل پروگرشن' : 'Replace Full Progression'}
                </button>
              )}
            </div>
          </div>

          {aiPaletteError && (
            <div className="text-[11px] text-rose-300 bg-rose-500/12 border border-rose-400/35 rounded-lg px-3 py-1.5">
              {aiPaletteError}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {referenceCards.map((c) => {
              const markKey = `${c.id}-${c.rootQuarterStep}-${c.quality}-${c.bassQuarterStep ?? 'a'}`;
              const isMarked = markedMap.has(markKey);
              const item: MarkedChordItem = {
                key: markKey,
                rootQuarterStep: c.rootQuarterStep,
                quality: c.quality,
                inversion: c.inversion,
                bassQuarterStep: c.bassQuarterStep,
                symbol: c.symbol,
                degreeLabel: c.degreeLabel,
              };
              const rawVoiced = buildChordVoicing(
                c.rootQuarterStep,
                c.quality,
                tuning,
                lastBarOctave,
                c.inversion,
                c.bassQuarterStep
              );
              const voiced = lastBarRefMidis.length > 0
                ? alignVoicingToReferenceOctave(rawVoiced, lastBarRefMidis, 24, 96)
                : rawVoiced;

              return (
                <div
                  key={markKey}
                  className={`rounded-xl p-2 flex flex-col gap-1.5 border transition-all ${
                    isMarked
                      ? 'bg-[#EC4899]/14 border-[#EC4899]/75 cyan-glow-subtle'
                      : c.source === 'ai'
                      ? 'bg-[#EC4899]/[0.06] border-[#EC4899]/35 hover:border-[#EC4899]/75'
                      : 'bg-black/45 border-white/12 hover:border-[#38BDF8]/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        handlePlayChordSound(
                          c.rootQuarterStep,
                          c.quality,
                          c.inversion,
                          c.bassQuarterStep
                        )
                      }
                      dir="ltr"
                      className="text-xs font-key font-bold text-[#38BDF8] hover:underline truncate"
                      title={isFa ? c.reasonFa || 'کلیک برای انتخاب' : c.reasonEn || 'Click to select chord'}
                    >
                      {c.symbol}
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {!autoPlayOnClick && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playChordAuditionNow(
                              c.rootQuarterStep,
                              c.quality,
                              c.inversion,
                              c.bassQuarterStep
                            );
                          }}
                          className="p-0.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-[#0EA5E9] hover:text-white transition-colors"
                          title={isFa ? `پخش ${c.symbol}` : `Play ${c.symbol}`}
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleMark(item)}
                        className={`p-0.5 rounded-md transition-colors ${
                          isMarked
                            ? 'bg-[#EC4899]/25 text-[#EC4899]'
                            : 'text-slate-400 hover:text-[#EC4899] hover:bg-white/10'
                        }`}
                        title={isFa ? 'نشانه‌گذاری' : 'Mark chord'}
                      >
                        {isMarked ? <Check className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>

                  {c.degreeLabel && (
                    <span className="text-[10px] font-mono text-slate-400 truncate" dir="ltr">
                      {c.degreeLabel}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handlePlayChordSound(
                        c.rootQuarterStep,
                        c.quality,
                        c.inversion,
                        c.bassQuarterStep
                      )
                    }
                    className="w-full text-left focus:outline-none"
                  >
                    <CompactChordKeyboard notes={voiced} size="card" />
                  </button>

                  {(c.reasonFa || c.reasonEn) && c.source === 'ai' && (
                    <p className="text-[10px] text-pink-200/80 line-clamp-2 leading-tight">
                      {isFa ? c.reasonFa : c.reasonEn}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onAddChordDirect(
                        c.rootQuarterStep,
                        c.quality,
                        c.degreeLabel,
                        c.inversion,
                        c.bassQuarterStep
                      )
                    }
                    className="glass-btn py-1 rounded-lg text-[10px] font-medium text-slate-200 hover:text-[#38BDF8] inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    {t.add}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Active Progression Transport & Actions */}
      <section className="liquid-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
              isPlaying
                ? 'bg-rose-500 hover:bg-rose-400 text-white shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                : 'bg-[#38BDF8] hover:bg-[#60A5FA] text-white neon-glow-subtle'
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? t.stopLoop : t.playLoop}
          </button>

          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {bars.length} {t.barsUnit} · {totalBeats} {t.beatsUnit} · {bpm} BPM · {timeSignature}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 bg-black/40 border border-white/12 px-2.5 py-1.5 rounded-xl">
            <span>{t.swingLabel}</span>
            <input
              type="range"
              min={0}
              max={75}
              step={1}
              value={swingPct}
              onChange={(e) => onChangeSwingPct(Number(e.target.value))}
              className="w-20 accent-[#EC4899]"
            />
            <span className="font-mono text-[#38BDF8] tabular-nums w-8 text-end" dir="ltr">
              {swingPct}%
            </span>
          </label>

          {bars.length > 0 && onApplyPatternToAll && (
            <label className="flex items-center gap-1.5 text-xs text-slate-300 bg-black/40 border border-white/12 px-2.5 py-1.5 rounded-xl">
              <span className="whitespace-nowrap">{isFa ? 'حالت پخش همه:' : 'Play Mode:'}</span>
              <select
                aria-label={isFa ? 'حالت پخش همه میزان‌ها' : 'Playback mode for all bars'}
                value={bars[0]?.pattern ?? 'block'}
                onChange={(e) => onApplyPatternToAll(e.target.value as RhythmPatternId)}
                className="bg-transparent text-[#EC4899] font-medium focus:outline-none cursor-pointer"
              >
                {RHYTHM_PATTERNS.map((pat) => (
                  <option key={pat.id} value={pat.id} className="bg-slate-900 text-slate-100">
                    {isFa ? rhythmLabel(pat.id)?.label ?? pat.label : pat.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSaveToLibrary}
            className="glass-btn px-3 py-2 rounded-xl text-[#EC4899] text-xs font-medium whitespace-nowrap"
          >
            {isFa ? 'ذخیره در کتابخانه من' : 'Save to My Library'}
          </button>
          <button
            type="button"
            onClick={() => onTransposeAll(-2)}
            className="glass-btn px-2.5 py-2 text-xs font-mono text-slate-200 rounded-xl"
          >
            {t.transposeDown}
          </button>
          <button
            type="button"
            onClick={() => onTransposeAll(2)}
            className="glass-btn px-2.5 py-2 text-xs font-mono text-slate-200 rounded-xl"
          >
            {t.transposeUp}
          </button>
          <button
            type="button"
            onClick={onAddBlankBar}
            className="glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-slate-100 text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.newBar}
          </button>
        </div>
      </section>

      {/* Chord Timeline Grid + Subtle Ghost Next-Chord Suggestions beside Last Bar */}
      {bars.length === 0 ? (
        <section className="liquid-glass rounded-2xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-100">{t.emptyTimelineTitle}</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            {isFa
              ? 'از بخش بالا روی هر آکورد کلیک کنید تا صدایش را بشنوید و با دکمه + یا نشانه‌گذاری به پروگرشن اضافه کنید.'
              : 'Click chords in the palette above to audition them, then use + or Mark to build your custom progression.'}
          </p>
          <button
            type="button"
            onClick={onAddBlankBar}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#38BDF8] hover:bg-[#60A5FA] text-white text-xs font-semibold neon-glow-subtle transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.addFirstBar}
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {bars.map((bar, idx) => {
            const isCurrent = activeBarIndex === idx;
            const displaySym = formatChordSymbol(
              bar.rootQuarterStep,
              bar.quality,
              tuning,
              bar.bassQuarterStep
            );
            const vl = voiceLeading[idx];
            const barNotes = buildChordVoicing(
              bar.rootQuarterStep,
              bar.quality,
              tuning,
              4 + bar.octaveShift,
              bar.inversion,
              bar.bassQuarterStep
            );

            return (
              <div
                key={bar.id}
                className={`rounded-2xl p-4 flex flex-col gap-3 transition-all ${
                  isCurrent
                    ? 'liquid-glass border-[#38BDF8] bg-[#38BDF8]/12 neon-glow-subtle'
                    : 'liquid-glass'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onPreviewBar(bar)}
                      className="text-start group focus:outline-none min-w-0"
                    >
                      <div className="text-xs font-mono tabular-nums text-slate-400">
                        {t.barWord} {idx + 1} {bar.degreeLabel ? `· ${bar.degreeLabel}` : ''}
                      </div>
                      <div className="text-lg font-semibold text-slate-100 group-hover:text-[#38BDF8] transition-colors truncate" dir="ltr">
                        {displaySym}
                      </div>
                    </button>
                    {!autoPlayOnClick && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          audioEngine.playChord(barNotes, instrument, bar.velocity, 1.3);
                        }}
                        title={isFa ? `پخش ${displaySym}` : `Play ${displaySym}`}
                        aria-label={isFa ? `پخش ${displaySym}` : `Play ${displaySym}`}
                        className="p-1.5 rounded-lg bg-slate-200/80 hover:bg-[#0EA5E9] hover:text-white dark:bg-white/10 dark:hover:bg-[#38BDF8] dark:hover:text-slate-950 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveBar(bar.id, -1)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 disabled:opacity-30 text-slate-300"
                      aria-label={isFa ? 'انتقال میزان به قبل' : 'Move bar left'}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === bars.length - 1}
                      onClick={() => onMoveBar(bar.id, 1)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 disabled:opacity-30 text-slate-300"
                      aria-label={isFa ? 'انتقال میزان به بعد' : 'Move bar right'}
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateBar(bar.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 text-slate-300"
                      aria-label={isFa ? 'تکرار میزان' : 'Duplicate bar'}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBar(bar.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/25 text-slate-400 hover:text-rose-300"
                      aria-label={isFa ? 'حذف میزان' : 'Remove bar'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onPreviewBar(bar)}
                  className="w-full text-left focus:outline-none"
                >
                  <CompactChordKeyboard
                    notes={barNotes}
                    size="card"
                    octaveLabel={`C${4 + bar.octaveShift} · ${
                      bar.inversion === 0
                        ? t.invRoot
                        : bar.inversion === 1
                        ? t.inv1
                        : bar.inversion === 2
                        ? t.inv2
                        : t.inv3
                    }`}
                  />
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{t.rootLabel}</label>
                    <select
                      value={bar.rootQuarterStep}
                      onChange={(e) => {
                        const rootQuarterStep = Number(e.target.value);
                        onUpdateBar(bar.id, {
                          rootQuarterStep,
                          chordSymbol: formatChordSymbol(
                            rootQuarterStep,
                            bar.quality,
                            tuning,
                            bar.bassQuarterStep
                          ),
                        });
                      }}
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs rounded-lg px-2 py-1.5"
                    >
                      {SELECTABLE_ROOTS.map((r) => (
                        <option key={r.quarterStep} value={r.quarterStep}>
                          {r.compactLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{t.qualityLabel}</label>
                    <select
                      value={bar.quality}
                      onChange={(e) => {
                        const quality = e.target.value as ChordQuality;
                        onUpdateBar(bar.id, {
                          quality,
                          chordSymbol: formatChordSymbol(
                            bar.rootQuarterStep,
                            quality,
                            tuning,
                            bar.bassQuarterStep
                          ),
                        });
                      }}
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs rounded-lg px-2 py-1.5"
                    >
                      {ALL_CHORD_DEFINITIONS.map((def) => (
                        <option key={def.quality} value={def.quality}>
                          {def.symbolSuffix || 'Maj'} — {def.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{t.rhythmPatternLabel}</label>
                    <select
                      value={bar.pattern}
                      onChange={(e) => onUpdateBar(bar.id, { pattern: e.target.value as RhythmPatternId })}
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs rounded-lg px-2 py-1.5"
                    >
                      {RHYTHM_PATTERNS.map((rp) => (
                        <option key={rp.id} value={rp.id}>
                          {rhythmLabel(rp.id)?.label ?? rp.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{t.slashBassLabel}</label>
                    <select
                      value={typeof bar.bassQuarterStep === 'number' ? bar.bassQuarterStep : 'auto'}
                      onChange={(e) => {
                        const bassQuarterStep =
                          e.target.value === 'auto' ? undefined : Number(e.target.value);
                        onUpdateBar(bar.id, {
                          bassQuarterStep,
                          chordSymbol: formatChordSymbol(
                            bar.rootQuarterStep,
                            bar.quality,
                            tuning,
                            bassQuarterStep
                          ),
                        });
                      }}
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs rounded-lg px-2 py-1.5"
                    >
                      <option value="auto">{t.autoLabel}</option>
                      {SELECTABLE_ROOTS.map((r) => (
                        <option key={r.quarterStep} value={r.quarterStep}>
                          /{r.compactLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{t.inversionLabel}</label>
                    <select
                      value={bar.inversion}
                      onChange={(e) =>
                        onUpdateBar(bar.id, { inversion: Number(e.target.value) as ChordInversion })
                      }
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs rounded-lg px-2 py-1.5"
                    >
                      <option value={0}>{t.invRoot}</option>
                      <option value={1}>{t.inv1}</option>
                      <option value={2}>{t.inv2}</option>
                      <option value={3}>{t.inv3}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{t.beatsLabel}</label>
                    <select
                      value={bar.beats}
                      onChange={(e) => onUpdateBar(bar.id, { beats: Number(e.target.value) })}
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs font-mono rounded-lg px-2 py-1.5"
                    >
                      {[1, 2, 3, 3.5, 4, 6, 8].map((b) => (
                        <option key={b} value={b}>
                          {b}{isFa ? '' : 'b'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">{t.octaveLabel}</label>
                    <select
                      value={bar.octaveShift}
                      onChange={(e) => onUpdateBar(bar.id, { octaveShift: Number(e.target.value) })}
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs font-mono rounded-lg px-2 py-1.5"
                    >
                      <option value={-1}>−1</option>
                      <option value={0}>0</option>
                      <option value={1}>+1</option>
                    </select>
                  </div>
                </div>

                {vl && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                    <span>{t.motionToBar} {idx + 2}</span>
                    <span
                      className={
                        vl.smoothness === 'Smooth'
                          ? 'text-[#38BDF8]'
                          : vl.smoothness === 'Moderate'
                          ? 'text-sky-300'
                          : 'text-amber-300'
                      }
                    >
                      {t.smoothnessMap[vl.smoothness]} ({vl.totalQuarterStepMotion} qt)
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {/* Faint Ghost Next-Chord Suggestion Card Right Beside Last Bar */}
          <div className="rounded-2xl p-3.5 border border-dashed border-white/22 bg-white/[0.025] opacity-75 hover:opacity-100 transition-opacity flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                  <span>{isFa ? 'پیشنهاد آکورد بعدی' : 'Next Chord Suggestions'}</span>
                  {aiNextChords && (
                    <span className="text-[9px] px-1 py-0.5 rounded bg-[#EC4899]/20 text-[#EC4899] font-mono">
                      AI
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {isFa
                    ? `بر اساس کل پروگرشن (${bars.length} میزان)`
                    : `Analyzes full sequence (${bars.length} bars)`}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAiNextChords(null);
                    setAiNextError(null);
                    setNextSeed((s) => s + 1);
                  }}
                  className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-slate-300 hover:text-[#38BDF8]"
                  title={isFa ? 'ری‌رول ۴ پیشنهاد بعدی' : 'Reroll 4 next chords'}
                >
                  <Dices className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleAskAiNext()}
                  disabled={aiNextLoading}
                  className="p-1.5 rounded-lg bg-[#EC4899]/15 hover:bg-[#EC4899]/25 text-[#EC4899] disabled:opacity-50"
                  title={isFa ? 'پیشنهاد آفلاین بر اساس کل پروگرشن' : 'Offline smart suggest next 4 chords'}
                >
                  <Sparkles className={`w-3.5 h-3.5 ${aiNextLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {aiNextError && (
              <div className="text-[10px] text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-lg px-2 py-1">
                {aiNextError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-1.5 flex-1">
              {activeNextSuggestions.slice(0, 4).map((opt) => (
                <div
                  key={opt.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/35 border border-white/10 hover:border-[#38BDF8]/45 transition-all"
                >
                  <button
                    type="button"
                    onClick={() =>
                      handlePlayChordSound(
                        opt.rootQuarterStep,
                        opt.quality,
                        opt.inversion,
                        opt.bassQuarterStep
                      )
                    }
                    className="flex-1 min-w-0 text-start focus:outline-none"
                    title={isFa ? 'کلیک برای شنیدن صدا' : 'Click to hear chord'}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-mono font-bold text-[#38BDF8]" dir="ltr">
                        {opt.symbol}
                      </span>
                      {opt.degreeLabel && (
                        <span className="text-[10px] font-mono text-slate-400" dir="ltr">
                          {opt.degreeLabel}
                        </span>
                      )}
                    </div>
                    {(opt.reasonFa || opt.reasonEn) && (
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {isFa ? opt.reasonFa : opt.reasonEn}
                      </div>
                    )}
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {!autoPlayOnClick && (
                      <button
                        type="button"
                        onClick={() =>
                          playChordAuditionNow(
                            opt.rootQuarterStep,
                            opt.quality,
                            opt.inversion,
                            opt.bassQuarterStep
                          )
                        }
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-[#0EA5E9] text-slate-200 hover:text-white transition-colors"
                        title={isFa ? `پخش ${opt.symbol}` : `Play ${opt.symbol}`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onAddChordDirect(
                          opt.rootQuarterStep,
                          opt.quality,
                          opt.degreeLabel,
                          opt.inversion,
                          opt.bassQuarterStep
                        )
                      }
                      className="p-1.5 rounded-lg bg-[#38BDF8]/15 hover:bg-[#38BDF8]/30 text-[#38BDF8] transition-colors"
                      title={isFa ? 'افزودن بعد از آخرین آکورد' : 'Append to progression'}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Offline Live Energy Curve & 10-Point Scoring Analyzer */}
      <ProgressionAnalyzerCard
        bars={bars}
        bpm={bpm}
        tuning={tuning}
        activeBarIndex={activeBarIndex}
        onSelectBar={onPreviewBar}
      />
    </div>
  );
};
