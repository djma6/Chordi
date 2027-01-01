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

                const isMajorChord = ch.quality === 'maj' || ch.quality === 'maj7' || ch.quality === 'maj9';
                const isMinorChord = ch.quality === 'min' || ch.quality === 'm7' || ch.quality === 'm9';
                const chordCardStyle = isActive
                  ? isMinorChord
                    ? 'bg-pink-500/16 border-[#EC4899] shadow-[0_0_18px_rgba(236,72,153,0.28)]'
                    : 'bg-[#0EA5E9]/16 border-[#38BDF8] neon-glow-subtle'
                  : isMajorChord
                  ? 'bg-sky-50/70 dark:bg-sky-500/[0.08] border-sky-300/70 dark:border-sky-400/35 hover:border-sky-500'
                  : isMinorChord
                  ? 'bg-pink-50/70 dark:bg-pink-500/[0.08] border-pink-300/70 dark:border-pink-400/35 hover:border-pink-500'
                  : 'bg-white/4 border-white/10 hover:border-white/25';

                const chordQualityBadge = isMajorChord ? (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-500/25 dark:text-sky-200 border border-sky-300/70 dark:border-sky-400/40 shrink-0">
                    {lang === 'fa' ? 'ماژور' : 'MAJ'}
                  </span>
                ) : isMinorChord ? (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-pink-100 text-pink-800 dark:bg-pink-500/25 dark:text-pink-200 border border-pink-300/70 dark:border-pink-400/40 shrink-0">
                    {lang === 'fa' ? 'مینور' : 'MIN'}
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200 shrink-0">
                    {ch.quality}
                  </span>
                );

                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between transition-all ${chordCardStyle}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleAuditionHarmonized(ch)}
                      className="text-start w-full focus:outline-none"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400" dir="ltr">
                          {ch.romanNumeral}
                        </span>
                        {chordQualityBadge}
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
              className="bg-black/45 border border-white/15 text-slate-100 text-xs font-semibold rounded-lg px-2.5 py-2"
            >
              <optgroup label={lang === 'fa' ? 'آکوردهای استاندارد (پیشنهادی برای مبتدی‌ها)' : 'Standard Chords (Major & Minor)'}>
                {ALL_CHORD_DEFINITIONS.filter((d) => d.quality === 'maj' || d.quality === 'min').map((def) => (
                  <option key={def.quality} value={def.quality}>
                    {lang === 'fa'
                      ? `${def.persianName} (${def.quality === 'maj' ? 'شاد و روشن · Major' : 'ملایم و غمگین · Minor'})`
                      : `${def.name} (${def.quality === 'maj' ? 'Bright' : 'Soft'})`}
                  </option>
                ))}
              </optgroup>
              <optgroup label={lang === 'fa' ? 'سه‌صدایی‌های دیگر (کاسته، افزوده، معلق)' : 'Other Triads & Suspended'}>
                {ALL_CHORD_DEFINITIONS.filter((d) => d.category === 'triads' && d.quality !== 'maj' && d.quality !== 'min').map((def) => (
                  <option key={def.quality} value={def.quality}>
                    {lang === 'fa' ? `${def.persianName} (${def.symbolSuffix})` : `${def.name} (${def.symbolSuffix})`}
                  </option>
                ))}
              </optgroup>
              <optgroup label={lang === 'fa' ? 'آکوردهای هفتم (7th)' : '7th Chords'}>
                {ALL_CHORD_DEFINITIONS.filter((d) => d.category === 'seventh').map((def) => (
                  <option key={def.quality} value={def.quality}>
                    {lang === 'fa' ? `${def.persianName} (${def.symbolSuffix})` : `${def.name} (${def.symbolSuffix})`}
                  </option>
                ))}
              </optgroup>
              <optgroup label={lang === 'fa' ? 'آکوردهای گسترده (9th / 11th / 13th)' : 'Extended Chords'}>
                {ALL_CHORD_DEFINITIONS.filter((d) => d.category === 'ninth-extended').map((def) => (
                  <option key={def.quality} value={def.quality}>
                    {lang === 'fa' ? `${def.persianName} (${def.symbolSuffix})` : `${def.name} (${def.symbolSuffix})`}
                  </option>
                ))}
              </optgroup>
              <optgroup label={lang === 'fa' ? 'آلترد و جاز' : 'Altered & Jazz'}>
                {ALL_CHORD_DEFINITIONS.filter((d) => d.category === 'altered').map((def) => (
                  <option key={def.quality} value={def.quality}>
                    {lang === 'fa' ? `${def.persianName} (${def.symbolSuffix})` : `${def.name} (${def.symbolSuffix})`}
                  </option>
                ))}
              </optgroup>
              <optgroup label={lang === 'fa' ? 'ایرانی و ربع‌پرده‌ای' : 'Persian & Microtonal'}>
                {ALL_CHORD_DEFINITIONS.filter((d) => d.category === 'persian-microtonal').map((def) => (
                  <option key={def.quality} value={def.quality}>
                    {lang === 'fa' ? `${def.persianName} (${def.symbolSuffix})` : `${def.name} (${def.symbolSuffix})`}
                  </option>
                ))}
              </optgroup>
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

        {/* Beginner-Friendly Quick Standard Chord Buttons */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'انتخاب سریع استاندارد:' : 'Standard quick pick:'}
          </span>
          {(
            [
              {
                q: 'maj' as ChordQuality,
                fa: 'ماژور (شاد و روشن)',
                en: 'Major (Bright)',
                activeCls: 'bg-[#0EA5E9] text-white border-[#0EA5E9] shadow-[0_0_16px_rgba(14,165,233,0.45)]',
                idleCls: 'bg-sky-50 text-sky-900 border-sky-300 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/40 hover:border-sky-400',
              },
              {
                q: 'min' as ChordQuality,
                fa: 'مینور (ملایم و غمگین)',
                en: 'Minor (Soft)',
                activeCls: 'bg-[#EC4899] text-white border-[#EC4899] shadow-[0_0_16px_rgba(236,72,153,0.45)]',
                idleCls: 'bg-pink-50 text-pink-900 border-pink-300 dark:bg-pink-500/15 dark:text-pink-200 dark:border-pink-400/40 hover:border-pink-400',
              },
              {
                q: 'sus2' as ChordQuality,
                fa: 'معلق ۲ (sus2)',
                en: 'sus2',
                activeCls: 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent',
                idleCls: 'bg-white/60 dark:bg-white/6 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/12',
              },
              {
                q: 'sus4' as ChordQuality,
                fa: 'معلق ۴ (sus4)',
                en: 'sus4',
                activeCls: 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent',
                idleCls: 'bg-white/60 dark:bg-white/6 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/12',
              },
              {
                q: 'dim' as ChordQuality,
                fa: 'کاسته (dim)',
                en: 'dim',
                activeCls: 'bg-amber-600 text-white border-amber-500',
                idleCls: 'bg-white/60 dark:bg-white/6 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/12',
              },
              {
                q: 'maj7' as ChordQuality,
                fa: 'ماژور ۷',
                en: 'maj7',
                activeCls: 'bg-sky-700 text-white border-sky-500',
                idleCls: 'bg-white/60 dark:bg-white/6 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/12',
              },
              {
                q: 'm7' as ChordQuality,
                fa: 'مینور ۷',
                en: 'm7',
                activeCls: 'bg-pink-700 text-white border-pink-500',
                idleCls: 'bg-white/60 dark:bg-white/6 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/12',
              },
            ] as const
          ).map((item) => {
            const isSel = activeChord.quality === item.q;
            return (
              <button
                key={item.q}
                type="button"
                onClick={() => {
                  onSelectCustomChord(
                    activeChord.rootQuarterStep,
                    item.q,
                    activeChord.inversion,
                    activeChord.bassQuarterStep
                  );
                  if (autoPlayOnClick) {
                    const voiced = buildChordVoicing(
                      activeChord.rootQuarterStep,
                      item.q,
                      tuning,
                      activeChord.octave,
                      activeChord.inversion,
                      activeChord.bassQuarterStep
                    );
                    audioEngine.playChord(voiced, instrument, 96, 1.3);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  isSel ? item.activeCls : item.idleCls
                }`}
              >
                {lang === 'fa' ? item.fa : item.en}
              </button>
            );
          })}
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
