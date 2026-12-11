import React, { useMemo } from 'react';
import { FolderTree, Plus, Volume2 } from 'lucide-react';
import { getScaleById, resolveScale } from '../theory/scales.ts';
import {
  ALL_CHORD_DEFINITIONS,
  CHORD_LIBRARY,
  buildChordVoicing,
  formatChordSymbol,
  harmonizeScale,
} from '../theory/chords.ts';
import { SELECTABLE_ROOTS, formatCentsDeviation } from '../theory/tuning.ts';
import type {
  ChordInversion,
  ChordQuality,
  HarmonizedChord,
  InstrumentType,
  TuningSystem,
  VoicedNote,
} from '../theory/types.ts';
import { audioEngine } from '../audio/audioEngine.ts';

interface TheoryExplorerProps {
  scaleId: string | null;
  rootQuarterStep: number;
  tuning: TuningSystem;
  instrument: InstrumentType;
  activeChord: {
    rootQuarterStep: number;
    quality: ChordQuality;
    inversion: ChordInversion;
    bassQuarterStep?: number;
    octave: number;
    label: string;
    notes: VoicedNote[];
  };
  onOpenTreeDrawer: () => void;
  onSelectRoot: (rootQuarterStep: number) => void;
  onClearScale: () => void;
  onSelectCustomChord: (
    rootQuarterStep: number,
    quality: ChordQuality,
    inversion?: ChordInversion,
    bassQuarterStep?: number
  ) => void;
  onAddChordToProgression: (
    rootQuarterStep: number,
    quality: ChordQuality,
    degreeLabel?: string,
    inversion?: ChordInversion,
    bassQuarterStep?: number
  ) => void;
}

export const TheoryExplorer: React.FC<TheoryExplorerProps> = ({
  scaleId,
  rootQuarterStep,
  tuning,
  instrument,
  activeChord,
  onOpenTreeDrawer,
  onSelectRoot,
  onClearScale,
  onSelectCustomChord,
  onAddChordToProgression,
}) => {
  const scale = useMemo(() => (scaleId ? getScaleById(scaleId) : null), [scaleId]);
  const degrees = useMemo(
    () => (scaleId ? resolveScale(scaleId, rootQuarterStep, tuning) : []),
    [scaleId, rootQuarterStep, tuning]
  );
  const harmonized = useMemo(
    () => (scaleId ? harmonizeScale(scaleId, rootQuarterStep, tuning) : []),
    [scaleId, rootQuarterStep, tuning]
  );

  const chordDef = CHORD_LIBRARY[activeChord.quality] ?? CHORD_LIBRARY.maj;
  const displayCustomSymbol = formatChordSymbol(
    activeChord.rootQuarterStep,
    activeChord.quality,
    tuning,
    activeChord.bassQuarterStep
  );

  const handlePlayScale = () => {
    if (degrees.length === 0) return;
    degrees.forEach((deg, idx) => {
      audioEngine.triggerNote(deg.midiNote4, deg.centOffsetFrom12Tet, instrument, 92, 0.5, idx * 0.22);
    });
    const tonicOctave = degrees[0];
    if (tonicOctave) {
      audioEngine.triggerNote(
        tonicOctave.midiNote4 + 12,
        tonicOctave.centOffsetFrom12Tet,
        instrument,
        96,
        0.85,
        degrees.length * 0.22
      );
    }
  };

  const handleAuditionHarmonized = (ch: HarmonizedChord) => {
    const voiced = buildChordVoicing(ch.rootQuarterStep, ch.quality, tuning, activeChord.octave, 0);
    audioEngine.playChord(voiced, instrument, 94, 1.3);
    onSelectCustomChord(ch.rootQuarterStep, ch.quality, 0, undefined);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Scale / Mode Section OR Clean Unselected Prompt */}
      {!scale ? (
        <section className="liquid-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">
              No Scale or Dastgah Selected
            </h2>
            <p className="text-xs text-slate-400">
              Active workspace is set to standalone chord mode (<strong className="text-[#22FF88] font-mono">{displayCustomSymbol}</strong>). Open the sliding Library Drawer whenever you want to explore scales, modes, or Persian Dastgahs.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTreeDrawer}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] text-xs font-semibold transition-all neon-glow-subtle whitespace-nowrap shrink-0"
          >
            <FolderTree className="w-3.5 h-3.5" />
            Open Library Menu
          </button>
        </section>
      ) : (
        <>
          <section className="liquid-glass rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/10">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-baseline gap-3 flex-wrap">
                  <h2 className="text-xl font-semibold text-slate-100">{scale.name}</h2>
                  <span
                    dir="rtl"
                    className="text-base font-medium text-[#22FF88]"
                    style={{ fontFamily: 'var(--font-persian)' }}
                  >
                    {scale.persianName}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {scale.characteristicInterval} · {scale.mood}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label className="sr-only" htmlFor="tonic-select">Tonic Root</label>
                <select
                  id="tonic-select"
                  value={rootQuarterStep}
                  onChange={(e) => onSelectRoot(Number(e.target.value))}
                  className="bg-black/45 border border-white/15 text-slate-100 text-xs font-medium rounded-lg px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22FF88]"
                >
                  {SELECTABLE_ROOTS.map((r) => (
                    <option key={r.quarterStep} value={r.quarterStep}>
                      Key: {r.label} ({r.persianLabel})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handlePlayScale}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] font-semibold text-xs transition-all neon-glow-subtle whitespace-nowrap shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Play Scale
                </button>
                <button
                  type="button"
                  onClick={onClearScale}
                  className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/12 text-slate-300 text-xs transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-xs font-medium text-slate-400">
                    <th className="py-2 pr-3">Deg</th>
                    <th className="py-2 px-3">Note (Enharmonic)</th>
                    <th className="py-2 px-3">Persian</th>
                    <th className="py-2 px-3 text-right">Cents</th>
                    <th className="py-2 px-3 text-right">Offset</th>
                    <th className="py-2 px-3 text-right">Freq (Hz)</th>
                    <th className="py-2 px-3">Function</th>
                    <th className="py-2 pl-3 text-right">Hear</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6 text-sm">
                  {degrees.map((deg) => {
                    const isMicro = Math.abs(deg.centOffsetFrom12Tet) >= 1;
                    return (
                      <tr key={deg.degree} className="hover:bg-white/4 transition-colors">
                        <td className="py-2 pr-3 font-mono tabular-nums text-xs text-slate-400">
                          {deg.degree}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-100">{deg.noteName}</td>
                        <td
                          dir="rtl"
                          className="py-2 px-3 text-sm text-slate-300"
                          style={{ fontFamily: 'var(--font-persian)' }}
                        >
                          {deg.persianNoteName}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-xs text-slate-300">
                          {deg.centsFromRoot}¢
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums text-xs ${
                            isMicro ? 'text-[#22FF88] font-medium' : 'text-slate-500'
                          }`}
                        >
                          {formatCentsDeviation(deg.centOffsetFrom12Tet)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-xs text-slate-300">
                          {deg.freqHz4.toFixed(1)}
                        </td>
                        <td className="py-2 px-3 text-xs">
                          <span
                            className={
                              deg.role === 'tonic-ist'
                                ? 'text-[#22FF88] font-medium'
                                : deg.role === 'shahed'
                                ? 'text-sky-300 font-medium'
                                : deg.role === 'moteghayyer'
                                ? 'text-amber-300'
                                : 'text-slate-400'
                            }
                          >
                            {deg.roleLabel}
                          </span>
                        </td>
                        <td className="py-2 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              audioEngine.triggerNote(deg.midiNote4, deg.centOffsetFrom12Tet, instrument, 96, 0.9)
                            }
                            className="px-2.5 py-1 text-xs font-medium text-slate-200 bg-white/6 hover:bg-white/12 rounded-md transition-colors"
                          >
                            Play
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {scale.gushehs.length > 0 && (
              <div className="mt-5 pt-4 border-t border-white/10">
                <h3 className="text-xs font-semibold text-slate-300 mb-2.5">
                  Gusheh Modulations &amp; Melodic Centers
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {scale.gushehs.map((g) => (
                    <div
                      key={g.name}
                      className="px-3 py-2.5 rounded-xl liquid-glass-subtle flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100">
                          {g.name} <span className="text-slate-400 font-normal">· Deg {g.focusDegree}</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{g.character}</p>
                        {g.alterationNote && (
                          <p className="text-xs text-[#22FF88]/90 mt-0.5">{g.alterationNote}</p>
                        )}
                      </div>
                      <span
                        dir="rtl"
                        className="text-xs text-slate-300 shrink-0"
                        style={{ fontFamily: 'var(--font-persian)' }}
                      >
                        {g.persianName}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="liquid-glass rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">Scale Degree Harmonization</h3>
                <p className="text-xs text-slate-400">
                  Click any degree chord to preview on keyboard/fretboard and hear it on {instrument}
                </p>
              </div>
              <span className="text-xs text-[#22FF88] font-mono tabular-nums">
                {harmonized.length} degrees
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
              {harmonized.map((ch) => {
                const isActive =
                  activeChord.rootQuarterStep === ch.rootQuarterStep &&
                  activeChord.quality === ch.quality;
                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between transition-all ${
                      isActive
                        ? 'bg-[#22FF88]/15 border-[#22FF88] neon-glow-subtle'
                        : 'bg-white/4 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleAuditionHarmonized(ch)}
                      className="text-left w-full focus:outline-none"
                    >
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-xs font-mono text-slate-400">{ch.romanNumeral}</span>
                        <span className="text-[11px] text-slate-500 truncate">{ch.harmonicFunction}</span>
                      </div>
                      <div className="mt-1.5 text-base font-semibold text-slate-100 truncate">
                        {ch.displaySymbol}
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        {ch.notes.map((n) => n.shortName).join(' – ')}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddChordToProgression(ch.rootQuarterStep, ch.quality, ch.romanNumeral)}
                      className="mt-3 w-full inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-medium bg-white/8 hover:bg-[#22FF88]/20 hover:text-[#22FF88] text-slate-200 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Always-Ready Active Chord Explorer */}
      <section className="liquid-glass rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Chord Explorer · <span className="text-[#22FF88] font-mono">{displayCustomSymbol}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{chordDef.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chord Root"
              value={activeChord.rootQuarterStep}
              onChange={(e) =>
                onSelectCustomChord(
                  Number(e.target.value),
                  activeChord.quality,
                  activeChord.inversion,
                  activeChord.bassQuarterStep
                )
              }
              className="bg-black/45 border border-white/15 text-slate-100 text-xs rounded-lg px-2.5 py-2"
            >
              {SELECTABLE_ROOTS.map((r) => (
                <option key={r.quarterStep} value={r.quarterStep}>
                  {r.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Chord Quality"
              value={activeChord.quality}
              onChange={(e) =>
                onSelectCustomChord(
                  activeChord.rootQuarterStep,
                  e.target.value as ChordQuality,
                  activeChord.inversion,
                  activeChord.bassQuarterStep
                )
              }
              className="bg-black/45 border border-white/15 text-slate-100 text-xs rounded-lg px-2.5 py-2"
            >
              {ALL_CHORD_DEFINITIONS.map((def) => (
                <option key={def.quality} value={def.quality}>
                  {def.name} ({def.symbolSuffix || 'maj'})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => audioEngine.playChord(activeChord.notes, instrument, 96, 1.4)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Audition
            </button>
            <button
              type="button"
              onClick={() =>
                onAddChordToProgression(
                  activeChord.rootQuarterStep,
                  activeChord.quality,
                  undefined,
                  activeChord.inversion,
                  activeChord.bassQuarterStep
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] text-xs font-semibold transition-all neon-glow-subtle whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add to Progression
            </button>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
          {activeChord.notes.map((n, i) => (
            <span
              key={`${n.midi}-${i}`}
              className={
                n.isBass
                  ? 'text-[#FF5A1F] font-semibold'
                  : n.isRoot
                  ? 'text-amber-300 font-semibold'
                  : 'text-[#22FF88]'
              }
            >
              {n.isBass ? '[B] ' : n.isRoot ? '[R] ' : ''}
              {n.shortName} ({n.intervalLabel}
              {Math.abs(n.centOffset) >= 1 ? `, ${formatCentsDeviation(n.centOffset)}` : ''})
            </span>
          ))}
        </div>
      </section>
    </div>
  );
};
