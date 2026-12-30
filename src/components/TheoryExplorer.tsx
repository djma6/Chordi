import React, { useMemo } from 'react';
import { FolderTree, Keyboard, Plus, Volume2 } from 'lucide-react';
import { getScaleById } from '../theory/scales.ts';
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
import { CompactChordKeyboard, useAutoPlayOnClick } from './CompactChordKeyboard.tsx';
import { useLanguage } from '../i18n/translations.tsx';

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
  onOpenScalesTab: () => void;
  onSelectRoot: (rootQuarterStep: number) => void;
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
  onOpenScalesTab,
  onSelectRoot,
  onSelectCustomChord,
  onAddChordToProgression,
}) => {
  const { lang, t } = useLanguage();
  const autoPlayOnClick = useAutoPlayOnClick();
  const scale = useMemo(() => (scaleId ? getScaleById(scaleId) : null), [scaleId]);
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

  const playHarmonizedNow = (ch: HarmonizedChord) => {
    const voiced = buildChordVoicing(ch.rootQuarterStep, ch.quality, tuning, activeChord.octave, 0);
    audioEngine.playChord(voiced, instrument, 94, 1.3);
  };

  const handleAuditionHarmonized = (ch: HarmonizedChord) => {
    if (autoPlayOnClick) {
      playHarmonizedNow(ch);
    }
    onSelectCustomChord(ch.rootQuarterStep, ch.quality, 0, undefined);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Scale / Mode Section OR Clean Unselected Prompt */}
      {!scale ? (
        <section className="liquid-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">
              {t.noScaleTitle}
            </h2>
            <p className="text-xs text-slate-400">
              {t.noScaleDescTheoryTab} (<strong className="text-[#0284C7] dark:text-[#38BDF8] font-mono" dir="ltr">{displayCustomSymbol}</strong>)
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTreeDrawer}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0EA5E9] hover:brightness-110 text-white text-xs font-semibold transition-all neon-glow-subtle whitespace-nowrap shrink-0"
          >
            <FolderTree className="w-3.5 h-3.5" />
            {t.openLibraryBtn}
          </button>
        </section>
      ) : (
        <section className="liquid-glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                {t.harmonizationTitle} · <span className="text-[#0284C7] dark:text-[#38BDF8]">{lang === 'fa' ? scale.persianName : scale.name}</span>
              </h3>
              <p className="text-xs text-slate-400">
                {t.harmonizationHint} ({instrument === 'piano' ? t.piano : t.guitar})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="harm-tonic-select">{t.keyLabel}</label>
              <select
                id="harm-tonic-select"
                value={rootQuarterStep}
                onChange={(e) => onSelectRoot(Number(e.target.value))}
                className="bg-black/45 border border-white/15 text-slate-100 text-xs font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
              >
                {SELECTABLE_ROOTS.map((r) => (
                  <option key={r.quarterStep} value={r.quarterStep}>
                    {t.keyLabel}: {r.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onOpenScalesTab}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-[#0EA5E9]/18 border border-white/12 hover:border-[#38BDF8]/50 text-xs text-slate-200 hover:text-[#0284C7] dark:text-[#38BDF8] transition-all whitespace-nowrap"
              >
                <Keyboard className="w-3.5 h-3.5" />
                {t.scaleKeyboardBtn} ({harmonized.length} {t.degreesUnit})
              </button>
            </div>
          </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
              {harmonized.map((ch) => {
                const isActive =
                  activeChord.rootQuarterStep === ch.rootQuarterStep &&
                  activeChord.quality === ch.quality;
                const previewNotes = isActive
                  ? activeChord.notes
                  : buildChordVoicing(ch.rootQuarterStep, ch.quality, tuning, activeChord.octave, 0);
                const previewMeta = isActive
                  ? `C${activeChord.octave} · ${
                      activeChord.inversion === 0
                        ? t.invRoot
                        : activeChord.inversion === 1
                        ? t.inv1
                        : activeChord.inversion === 2
                        ? t.inv2
                        : t.inv3
                    }${typeof activeChord.bassQuarterStep === 'number' ? ' · /B' : ''}`
                  : `C${activeChord.octave} · ${t.invRoot}`;

                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between transition-all ${
                      isActive
                        ? 'bg-[#0EA5E9]/15 border-[#38BDF8] neon-glow-subtle'
                        : 'bg-white/4 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleAuditionHarmonized(ch)}
                      className="text-start w-full focus:outline-none"
                    >
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-xs font-mono text-slate-400" dir="ltr">{ch.romanNumeral}</span>
                        <span className="text-[11px] text-slate-500 truncate">{ch.harmonicFunction}</span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-1.5">
                        <div className="text-base font-key font-semibold text-slate-100 truncate" dir="ltr">
                          {ch.displaySymbol}
                        </div>
                        {!autoPlayOnClick && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              playHarmonizedNow(ch);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                playHarmonizedNow(ch);
                              }
                            }}
                            title={lang === 'fa' ? `پخش ${ch.displaySymbol}` : `Play ${ch.displaySymbol}`}
                            className="p-1.5 rounded-lg bg-slate-200/80 hover:bg-[#0EA5E9] hover:text-white dark:bg-white/12 dark:hover:bg-[#38BDF8] dark:hover:text-slate-950 text-slate-700 dark:text-slate-200 shrink-0 transition-colors cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5" dir="ltr">
                        {previewNotes.map((n) => n.shortName).join(' – ')}
                      </div>
                    </button>
                    <CompactChordKeyboard
                      notes={previewNotes}
                      size="card"
                      octaveLabel={previewMeta}
                      chordLabel={ch.displaySymbol}
                      className="mt-2.5"
                      onClick={() => handleAuditionHarmonized(ch)}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onAddChordToProgression(
                          ch.rootQuarterStep,
                          ch.quality,
                          ch.romanNumeral,
                          isActive ? activeChord.inversion : 0,
                          isActive ? activeChord.bassQuarterStep : undefined
                        )
                      }
                      className="mt-2.5 w-full inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-xs font-medium bg-white/8 hover:bg-[#0EA5E9]/20 hover:text-[#0284C7] dark:text-[#38BDF8] text-slate-200 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      {t.add}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
      )}

      {/* Always-Ready Active Chord Explorer */}
      <section className="liquid-glass rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              {t.chordExplorer} · <span className="text-[#0284C7] dark:text-[#38BDF8] font-mono" dir="ltr">{displayCustomSymbol}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{chordDef.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t.rootLabel}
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
              aria-label={t.qualityLabel}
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
              {t.audition}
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0EA5E9] hover:brightness-110 text-white text-xs font-semibold transition-all neon-glow-subtle whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addToProgression}
            </button>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums" dir="ltr">
            {activeChord.notes.map((n, i) => (
              <span
                key={`${n.midi}-${i}`}
                className={
                  n.isBass
                    ? 'text-[#FF5A1F] font-semibold'
                    : n.isRoot
                    ? 'text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                    : 'text-[#0284C7] dark:text-[#38BDF8]'
                }
              >
                {n.isBass ? '[B] ' : n.isRoot ? '[R] ' : ''}
                {n.shortName} ({n.intervalLabel}
                {Math.abs(n.centOffset) >= 1 ? `, ${formatCentsDeviation(n.centOffset)}` : ''})
              </span>
            ))}
          </div>

          <div className="w-full sm:w-52 shrink-0">
            <CompactChordKeyboard
              notes={activeChord.notes}
              size="card"
              chordLabel={displayCustomSymbol}
              onClick={() => audioEngine.playChord(activeChord.notes, instrument, 96, 1.4)}
              octaveLabel={`C${activeChord.octave} · ${
                activeChord.inversion === 0
                  ? t.invRoot
                  : activeChord.inversion === 1
                  ? t.inv1
                  : activeChord.inversion === 2
                  ? t.inv2
                  : t.inv3
              }${typeof activeChord.bassQuarterStep === 'number' ? ` · ${t.slashLabel}` : ''}`}
            />
          </div>
        </div>
      </section>
    </div>
  );
};
