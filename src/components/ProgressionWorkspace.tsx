import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Play,
  Plus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { ALL_CHORD_DEFINITIONS, formatChordSymbol } from '../theory/chords.ts';
import { SELECTABLE_ROOTS, getCompactNoteLabel } from '../theory/tuning.ts';
import type {
  ChordInversion,
  ChordQuality,
  GenreTag,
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
  filterProgressions,
  type ProgressionPreset,
} from '../midi/progressionEngine.ts';

interface ProgressionWorkspaceProps {
  bars: ProgressionBar[];
  activeBarIndex: number | null;
  isPlaying: boolean;
  bpm: number;
  timeSignature: TimeSignature;
  tuning: TuningSystem;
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
  onLoadPreset: (preset: ProgressionPreset) => void;
  onUpdateBar: (id: string, patch: Partial<ProgressionBar>) => void;
  onRemoveBar: (id: string) => void;
  onDuplicateBar: (id: string) => void;
  onMoveBar: (id: string, dir: -1 | 1) => void;
  onAddBlankBar: () => void;
  onTogglePlay: () => void;
  onTransposeAll: (quarterStepsDelta: number) => void;
  onPreviewBar: (bar: ProgressionBar) => void;
}

export const ProgressionWorkspace: React.FC<ProgressionWorkspaceProps> = ({
  bars,
  activeBarIndex,
  isPlaying,
  bpm,
  timeSignature,
  tuning,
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
  onLoadPreset,
  onUpdateBar,
  onRemoveBar,
  onDuplicateBar,
  onMoveBar,
  onAddBlankBar,
  onTogglePlay,
  onTransposeAll,
  onPreviewBar,
}) => {
  const voiceLeading = useMemo(() => analyzeVoiceLeading(bars, tuning), [bars, tuning]);
  const totalBeats = useMemo(() => bars.reduce((acc, b) => acc + b.beats, 0), [bars]);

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

  return (
    <div className="flex flex-col gap-5">
      {/* Progression Filterable Library (Mood, Genre, BPM, Key) */}
      <section className="liquid-glass rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Curated Progression Library</h2>
            <p className="text-xs text-slate-400">
              Filter by Mood, Genre, BPM, and Key · Click any progression to load &amp; audition
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#22FF88]">
            {filteredPresets.length} matching
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={progressionSearch}
              onChange={(e) => onChangeProgressionSearch(e.target.value)}
              placeholder="Search progressions..."
              className="w-full bg-black/45 border border-white/12 rounded-lg px-8 py-1.5 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#22FF88]/60"
            />
          </div>

          <select
            aria-label="Filter by Mood"
            value={selectedMood}
            onChange={(e) => onChangeMood(e.target.value as MoodTag | 'All')}
            className="bg-black/45 border border-white/12 text-slate-100 rounded-lg px-2.5 py-1.5"
          >
            <option value="All">Mood: All</option>
            {ALL_MOODS.map((m) => (
              <option key={m} value={m}>
                Mood: {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Genre"
            value={selectedGenre}
            onChange={(e) => onChangeGenre(e.target.value as GenreTag | 'All')}
            className="bg-black/45 border border-white/12 text-slate-100 rounded-lg px-2.5 py-1.5"
          >
            <option value="All">Genre: All</option>
            {ALL_GENRES.map((g) => (
              <option key={g} value={g}>
                Genre: {g}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by BPM"
            value={selectedBpmBand}
            onChange={(e) =>
              onChangeBpmBand(
                e.target.value as 'All' | 'Slow (<95)' | 'Mid (95-119)' | 'Dance (120-128)' | 'Fast (129+)'
              )
            }
            className="bg-black/45 border border-white/12 text-slate-100 rounded-lg px-2.5 py-1.5"
          >
            <option value="All">BPM: All Tempos</option>
            <option value="Slow (<95)">Slow (&lt; 95 BPM)</option>
            <option value="Mid (95-119)">Mid (95–119 BPM)</option>
            <option value="Dance (120-128)">House / Groove (120–128 BPM)</option>
            <option value="Fast (129+)">Peak / Trance (129+ BPM)</option>
          </select>

          <select
            aria-label="Filter by Key"
            value={selectedFilterKey === 'All' ? 'All' : String(selectedFilterKey)}
            onChange={(e) =>
              onChangeFilterKey(e.target.value === 'All' ? 'All' : Number(e.target.value))
            }
            className="bg-black/45 border border-white/12 text-slate-100 rounded-lg px-2.5 py-1.5"
          >
            <option value="All">Key: All Roots</option>
            {SELECTABLE_ROOTS.map((r) => (
              <option key={r.quarterStep} value={r.quarterStep}>
                Key: {r.compactLabel}
              </option>
            ))}
          </select>
        </div>

        {filteredPresets.length === 0 ? (
          <div className="mt-4 py-6 text-center text-xs text-slate-400">
            No progressions match those filters. Reset a filter to view all presets.
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
            {filteredPresets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onLoadPreset(p)}
                className="text-left p-3 rounded-xl liquid-glass-subtle hover:border-[#22FF88]/65 hover:bg-[#22FF88]/10 transition-all flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 truncate">{p.name}</span>
                  <span className="text-[11px] font-mono tabular-nums text-[#22FF88] shrink-0">
                    {p.bpm} BPM · {p.camelotCode}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {p.genre} · {p.moods.join(', ')} · Key {getCompactNoteLabel(p.rootQuarterStep, true)}
                </div>
              </button>
            ))}
          </div>
        )}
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
                : 'bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] neon-glow-subtle'
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Stop Loop' : 'Play Progression'}
          </button>

          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {bars.length} bars · {totalBeats} beats · {bpm} BPM · {timeSignature}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onTransposeAll(-2)}
            className="px-2.5 py-2 text-xs font-mono bg-white/5 hover:bg-white/10 border border-white/12 text-slate-200 rounded-lg transition-colors"
            title="Transpose down 1 semitone"
          >
            −1 st
          </button>
          <button
            type="button"
            onClick={() => onTransposeAll(2)}
            className="px-2.5 py-2 text-xs font-mono bg-white/5 hover:bg-white/10 border border-white/12 text-slate-200 rounded-lg transition-colors"
            title="Transpose up 1 semitone"
          >
            +1 st
          </button>
          <button
            type="button"
            onClick={onAddBlankBar}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Bar
          </button>
        </div>
      </section>

      {/* Chord Timeline Grid */}
      {bars.length === 0 ? (
        <section className="liquid-glass rounded-2xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-100">Your Progression Timeline is Empty</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            Pick a preset from the library above or add chords from the Theory Explorer or mini progression bar.
          </p>
          <button
            type="button"
            onClick={onAddBlankBar}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] text-xs font-semibold neon-glow-subtle transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            Add First Chord Bar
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

            return (
              <div
                key={bar.id}
                className={`rounded-2xl p-4 flex flex-col gap-3 transition-all ${
                  isCurrent
                    ? 'liquid-glass border-[#22FF88] bg-[#22FF88]/12 neon-glow-subtle'
                    : 'liquid-glass'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <button
                    type="button"
                    onClick={() => onPreviewBar(bar)}
                    className="text-left group focus:outline-none"
                  >
                    <div className="text-xs font-mono tabular-nums text-slate-400">
                      Bar {idx + 1} {bar.degreeLabel ? `· ${bar.degreeLabel}` : ''}
                    </div>
                    <div className="text-lg font-semibold text-slate-100 group-hover:text-[#22FF88] transition-colors">
                      {displaySym}
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveBar(bar.id, -1)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 disabled:opacity-30 text-slate-300"
                      aria-label="Move bar left"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === bars.length - 1}
                      onClick={() => onMoveBar(bar.id, 1)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 disabled:opacity-30 text-slate-300"
                      aria-label="Move bar right"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateBar(bar.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 text-slate-300"
                      aria-label="Duplicate bar"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBar(bar.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/25 text-slate-400 hover:text-rose-300"
                      aria-label="Remove bar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Chord Root & Quality */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Root</label>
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
                    <label className="block text-[11px] text-slate-400 mb-1">Quality</label>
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

                {/* Pattern & Slash Bass */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Rhythm Pattern</label>
                    <select
                      value={bar.pattern}
                      onChange={(e) => onUpdateBar(bar.id, { pattern: e.target.value as RhythmPatternId })}
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs rounded-lg px-2 py-1.5"
                    >
                      {RHYTHM_PATTERNS.map((rp) => (
                        <option key={rp.id} value={rp.id}>
                          {rp.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Slash Bass</label>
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
                      <option value="auto">Auto</option>
                      {SELECTABLE_ROOTS.map((r) => (
                        <option key={r.quarterStep} value={r.quarterStep}>
                          /{r.compactLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Inversion, Beats & Octave */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Inversion</label>
                    <select
                      value={bar.inversion}
                      onChange={(e) =>
                        onUpdateBar(bar.id, { inversion: Number(e.target.value) as ChordInversion })
                      }
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs rounded-lg px-2 py-1.5"
                    >
                      <option value={0}>Root</option>
                      <option value={1}>1st Inv</option>
                      <option value={2}>2nd Inv</option>
                      <option value={3}>3rd Inv</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Beats</label>
                    <select
                      value={bar.beats}
                      onChange={(e) => onUpdateBar(bar.id, { beats: Number(e.target.value) })}
                      className="w-full bg-black/45 border border-white/12 text-slate-100 text-xs font-mono rounded-lg px-2 py-1.5"
                    >
                      {[1, 2, 3, 3.5, 4, 6, 8].map((b) => (
                        <option key={b} value={b}>
                          {b}b
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Octave</label>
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
                    <span>→ Bar {idx + 2} Motion</span>
                    <span
                      className={
                        vl.smoothness === 'Smooth'
                          ? 'text-[#22FF88]'
                          : vl.smoothness === 'Moderate'
                          ? 'text-sky-300'
                          : 'text-amber-300'
                      }
                    >
                      {vl.smoothness} ({vl.totalQuarterStepMotion} qt)
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
