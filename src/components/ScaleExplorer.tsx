import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FolderTree, Volume2 } from 'lucide-react';
import { getScaleById, resolveScale } from '../theory/scales.ts';
import {
  SELECTABLE_ROOTS,
  formatCentsDeviation,
  normalizePitchClass12,
} from '../theory/tuning.ts';
import type { InstrumentType, ResolvedScaleDegree, TuningSystem } from '../theory/types.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { useLanguage } from '../i18n/translations.tsx';

const PERSIAN_NOTE_12 = ['دو', 'دو دیز', 'ر', 'می بمل', 'می', 'فا', 'فا دیز', 'سل', 'لا بمل', 'لا', 'سی بمل', 'سی'];

const SCALE_DESC_FA: Record<string, { intervals: string; mood: string }> = {
  major: {
    intervals: 'پرده – پرده – نیم‌پرده – پرده – پرده – پرده – نیم‌پرده',
    mood: 'روشن، پایدار، شاد و پایه اصلی موسیقی کلاسیک و پاپ',
  },
  'natural-minor': {
    intervals: 'پرده – نیم‌پرده – پرده – پرده – نیم‌پرده – پرده – پرده',
    mood: 'احساسی، ملایم و پرکاربرد در موسیقی هاوس، پاپ و سینمایی',
  },
  'harmonic-minor': {
    intervals: 'ششم کاسته تا هفتم بزرگ · دارای فاصله دوم افزوده',
    mood: 'دراماتیک، مرموز و پرکشش با حس کلاسیک و شرقی',
  },
  'melodic-minor': {
    intervals: 'سوم کوچک · ششم بزرگ · هفتم بزرگ',
    mood: 'لطیف و پیشرفته، بسیار پرکاربرد در جز و تنظیم‌های مدرن',
  },
  'pentatonic-major': {
    intervals: 'درجات ۱ – ۲ – ۳ – ۵ – ۶ (پنج‌نتی)',
    mood: 'باز، صمیمی، روشن و بسیار ساده برای بداهه‌نوازی',
  },
  'pentatonic-minor': {
    intervals: 'درجات ۱ – ۳بمل – ۴ – ۵ – ۷بمل (پنج‌نتی)',
    mood: 'پرکاربرد در راک، سول، دیپ‌هاوس و بداهه‌نوازی جهانی',
  },
  'blues-minor': {
    intervals: 'پنتاتونیک مینور همراه با نت بلوز (پنجم کاسته)',
    mood: 'گرم، پرحس و مناسب برای ریف‌های احساسی و بلوز',
  },
  'blues-major': {
    intervals: 'پنتاتونیک ماژور همراه با سوم کوچک عبوری',
    mood: 'شاد، سرزنده و مناسب برای ملودی‌های گاسپل و بلوز روشن',
  },
  dorian: {
    intervals: 'مینور با ششم بزرگ متمایز',
    mood: 'متعادل، شیک و بسیار محبوب در فانک، جز و هاوس',
  },
  phrygian: {
    intervals: 'مینور با دوم کوچک (فاصله نیم‌پرده از ریشه)',
    mood: 'تاریک، پرهیجان و با حال‌وهوای اسپانیایی و شرقی',
  },
  lydian: {
    intervals: 'ماژور با چهارم افزوده',
    mood: 'رویایی، روشن، معلق و سینمایی',
  },
  mixolydian: {
    intervals: 'ماژور با هفتم کوچک',
    mood: 'گرم، ریتمیک و پرکاربرد در راک، بلوز و موسیقی تلفیقی',
  },
  locrian: {
    intervals: 'دارای دوم کوچک و پنجم کاسته',
    mood: 'بسیار پرتنش، ناپایدار و مناسب برای پاساژهای خاص',
  },
};

function getLocalizedScaleSummary(scale: {
  id: string;
  characteristicInterval: string;
  mood: string;
  treeGroup: string;
}, isFa: boolean): string {
  if (!isFa) return `${scale.characteristicInterval} · ${scale.mood}`;
  const mapped = SCALE_DESC_FA[scale.id];
  if (mapped) return `${mapped.intervals} · ${mapped.mood}`;
  if (scale.treeGroup === 'iranian') {
    return 'دستگاه / آواز اصیل ایرانی با فواصل ربع‌پرده و مراکز ملودیک ویژه';
  }
  if (scale.treeGroup === 'arabic') {
    return 'مقام موسیقی شرقی و عربی با ساختار فاصله‌ای منحصربه‌فرد';
  }
  if (scale.treeGroup === 'minor') {
    return 'ساختار مینور با حال‌وهوای احساسی و عمیق';
  }
  if (scale.treeGroup === 'major') {
    return 'ساختار ماژور با حال‌وهوای روشن و پایدار';
  }
  return 'گام انتخاب‌شده همراه با نمایش درجات، فواصل و نت‌های کلیدی روی کلاویه‌ها';
}

interface ScaleExplorerProps {
  scaleId: string | null;
  rootQuarterStep: number;
  tuning: TuningSystem;
  instrument: InstrumentType;
  onOpenTreeDrawer: () => void;
  onSelectScale: (scaleId: string) => void;
  onSelectRoot: (rootQuarterStep: number) => void;
  onClearScale: () => void;
}

const WHITE_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
const NOTE_LABELS_12 = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

const QUICK_SCALES = [
  { id: 'major', label: 'Major (Ionian)', labelFa: 'ماژور (آیونین)' },
  { id: 'natural-minor', label: 'Natural Minor', labelFa: 'مینور طبیعی' },
  { id: 'dorian', label: 'Dorian', labelFa: 'دورین' },
  { id: 'shur', label: 'Dastgah-e Shur', labelFa: 'دستگاه شور' },
  { id: 'bayat-e-esfahan', label: 'Bayat-e Esfahan', labelFa: 'بیات اصفهان' },
  { id: 'homayun', label: 'Dastgah-e Homayun', labelFa: 'دستگاه همایون' },
];

export const ScaleExplorer: React.FC<ScaleExplorerProps> = ({
  scaleId,
  rootQuarterStep,
  tuning,
  instrument,
  onOpenTreeDrawer,
  onSelectScale,
  onSelectRoot,
  onClearScale,
}) => {
  const { lang, t, roleLabel } = useLanguage();
  const [pressedKeyMidi, setPressedKeyMidi] = useState<number | null>(null);
  const scalePlayTimersRef = useRef<number[]>([]);

  const scale = useMemo(() => (scaleId ? getScaleById(scaleId) : null), [scaleId]);
  const degrees = useMemo(
    () => (scaleId ? resolveScale(scaleId, rootQuarterStep, tuning) : []),
    [scaleId, rootQuarterStep, tuning]
  );

  useEffect(() => {
    return () => {
      scalePlayTimersRef.current.forEach((id) => window.clearTimeout(id));
      scalePlayTimersRef.current = [];
    };
  }, []);

  // Build 2-octave keyboard C4..B5 (MIDI 60..83) so every root's scale + octave tonic fits visibly
  const startMidi = 60;
  const totalSemitones = 24;

  const whiteKeys = useMemo(() => {
    const list: Array<{ midi: number; pc: number; label: string }> = [];
    for (let i = 0; i < totalSemitones; i++) {
      const midi = startMidi + i;
      const pc = normalizePitchClass12(midi);
      if (WHITE_PCS.has(pc)) {
        const oct = Math.floor(midi / 12) - 1;
        list.push({ midi, pc, label: `${NOTE_LABELS_12[pc]}${oct}` });
      }
    }
    return list;
  }, []);

  const blackKeys = useMemo(() => {
    const list: Array<{ midi: number; pc: number; whiteIndexBefore: number; label: string }> = [];
    let whiteCount = 0;
    for (let i = 0; i < totalSemitones; i++) {
      const midi = startMidi + i;
      const pc = normalizePitchClass12(midi);
      if (WHITE_PCS.has(pc)) {
        whiteCount++;
      } else {
        list.push({
          midi,
          pc,
          whiteIndexBefore: whiteCount - 1,
          label: NOTE_LABELS_12[pc],
        });
      }
    }
    return list;
  }, []);

  // Map pitch-class -> scale degree (preferring tonic degree 1 if duplicated)
  const scaleDegreeByPc = useMemo(() => {
    const map = new Map<number, ResolvedScaleDegree>();
    degrees.forEach((deg) => {
      if (!map.has(deg.pitchClass12) || deg.degree === 1) {
        map.set(deg.pitchClass12, deg);
      }
    });
    return map;
  }, [degrees]);

  const rootDegree = degrees[0];

  const clearScheduledScaleAnimation = () => {
    scalePlayTimersRef.current.forEach((id) => window.clearTimeout(id));
    scalePlayTimersRef.current = [];
  };

  const handlePlayKey = (midi: number, centOffset: number) => {
    setPressedKeyMidi(midi);
    audioEngine.triggerNote(midi, centOffset, instrument, 96, 1.0);
    window.setTimeout(() => setPressedKeyMidi((cur) => (cur === midi ? null : cur)), 240);
  };

  const handlePlayScale = () => {
    if (degrees.length === 0) return;
    clearScheduledScaleAnimation();

    degrees.forEach((deg, idx) => {
      const delayMs = idx * 240;
      audioEngine.triggerNote(deg.midiNote4, deg.centOffsetFrom12Tet, instrument, 92, 0.55, delayMs / 1000);
      const t = window.setTimeout(() => {
        setPressedKeyMidi(deg.midiNote4);
      }, delayMs);
      scalePlayTimersRef.current.push(t);
    });

    if (rootDegree) {
      const octDelayMs = degrees.length * 240;
      const octMidi = rootDegree.midiNote4 + 12;
      audioEngine.triggerNote(
        octMidi,
        rootDegree.centOffsetFrom12Tet,
        instrument,
        96,
        0.95,
        octDelayMs / 1000
      );
      const tOct = window.setTimeout(() => {
        setPressedKeyMidi(octMidi);
      }, octDelayMs);
      const tClear = window.setTimeout(() => {
        setPressedKeyMidi(null);
      }, octDelayMs + 500);
      scalePlayTimersRef.current.push(tOct, tClear);
    }
  };

  if (!scale) {
    return (
      <section className="liquid-glass rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">
              {t.noScaleTitle}
            </h2>
            <p className="text-xs text-slate-400">
              {t.noScaleDescScaleTab}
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
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
          <span className="text-xs text-slate-400 me-1">{t.quickLoad}</span>
          {QUICK_SCALES.map((qs) => (
            <button
              key={qs.id}
              type="button"
              onClick={() => onSelectScale(qs.id)}
              className="px-3 py-1.5 rounded-lg bg-white/6 hover:bg-[#0EA5E9]/18 border border-white/12 hover:border-[#38BDF8]/50 text-xs text-slate-200 hover:text-[#0284C7] dark:text-[#38BDF8] transition-all"
            >
              {lang === 'fa' ? qs.labelFa : qs.label}
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="liquid-glass rounded-2xl p-5 flex flex-col gap-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-white/10">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {(() => {
                const rootPc = normalizePitchClass12(Math.round(rootQuarterStep / 2));
                const isMin =
                  scale.treeGroup === 'minor' ||
                  scale.id.includes('minor') ||
                  scale.id === 'dorian' ||
                  scale.id === 'phrygian' ||
                  scale.id === 'locrian';
                const shortSym = `${NOTE_LABELS_12[rootPc]}${isMin ? 'm' : ''}`;
                const relPc = isMin ? (rootPc + 3) % 12 : (rootPc + 9) % 12;
                const relLabelFa = isMin
                  ? `${NOTE_LABELS_12[relPc]} ماژور / ${PERSIAN_NOTE_12[relPc]} ماژور`
                  : `${NOTE_LABELS_12[relPc]}m / ${PERSIAN_NOTE_12[relPc]} مینور`;
                const relLabelEn = isMin
                  ? `${NOTE_LABELS_12[relPc]} Major`
                  : `${NOTE_LABELS_12[relPc]} Minor`;
                return (
                  <span className="inline-flex items-baseline gap-2.5 flex-wrap">
                    <span>{lang === 'fa' ? scale.persianName : scale.name}</span>
                    <span
                      dir="ltr"
                      className="font-mono text-base font-bold text-[#0369A1] dark:text-[#38BDF8]"
                    >
                      {shortSym}
                    </span>
                    <span className="text-xs font-medium text-[#BE185D] dark:text-[#F472B6]">
                      (
                      {lang === 'fa'
                        ? `مترادف نسبی: ${relLabelFa}`
                        : `Relative: ${relLabelEn}`}
                      )
                    </span>
                  </span>
                );
              })()}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {getLocalizedScaleSummary(scale, lang === 'fa')}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <label className="sr-only" htmlFor="scale-tab-tonic-select">{t.keyLabel}</label>
          <select
            id="scale-tab-tonic-select"
            value={rootQuarterStep}
            onChange={(e) => onSelectRoot(Number(e.target.value))}
            className="bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-slate-100 text-xs font-medium rounded-lg px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0369A1] dark:focus-visible:ring-[#38BDF8]"
          >
            {SELECTABLE_ROOTS.map((r) => (
              <option key={r.quarterStep} value={r.quarterStep}>
                {t.keyLabel}: {r.label} ({r.persianLabel})
              </option>
            ))}
          </select>

          {/* Quick Major / Minor toggle right next to the root note selector */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-black/45 border border-slate-300 dark:border-white/15">
            <button
              type="button"
              onClick={() => onSelectScale('major')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-100 ${
                scaleId === 'major'
                  ? 'bg-gradient-to-r from-[#0369A1] to-[#2563EB] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
              }`}
            >
              {lang === 'fa' ? 'ماژور' : 'Major'}
            </button>
            <button
              type="button"
              onClick={() => onSelectScale('natural-minor')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-100 ${
                scaleId === 'natural-minor' || scaleId === 'harmonic-minor' || scaleId === 'melodic-minor'
                  ? 'bg-gradient-to-r from-[#DB2777] to-[#EC4899] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
              }`}
            >
              {lang === 'fa' ? 'مینور' : 'Minor'}
            </button>
          </div>
          <button
            type="button"
            onClick={handlePlayScale}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0EA5E9] hover:brightness-110 text-white font-semibold text-xs transition-all neon-glow-subtle whitespace-nowrap shrink-0"
          >
            <Volume2 className="w-3.5 h-3.5" />
            {t.playScale}
          </button>
          <button
            type="button"
            onClick={onClearScale}
            className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/8 hover:bg-rose-500/15 border border-slate-300 dark:border-white/15 hover:border-rose-400/60 text-slate-800 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-semibold transition-colors"
          >
            {t.clear}
          </button>
        </div>
      </div>

      {/* Visual Scale Piano Keyboard (Root / Tonic highlighted distinctly from Scale Notes) */}
      <div className="rounded-xl bg-black/40 border border-white/10 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-xs font-semibold text-slate-200 tracking-wide">
              {t.visualScaleKeyboard}
            </h3>
            <span className="text-xs text-slate-400 font-mono" dir="ltr">
              {degrees.map((d) => d.shortName).join(' – ')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#FFB800] shadow-[0_0_8px_rgba(255,184,0,0.65)]" />
              <span>
                {t.rootTonicLegend} (<strong className="text-[#FFD154]">{rootDegree?.shortName ?? 'C'}</strong>)
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0EA5E9] shadow-[0_0_8px_rgba(56,189,248,0.55)]" />
              <span>{t.scaleNotesLegend}</span>
            </span>
          </div>
        </div>

        <div dir="ltr" className="relative h-36 select-none overflow-x-auto rounded-xl p-1 bg-black/55 border border-white/10">
          <div className="relative h-full min-w-[660px]">
            {/* 14 White Keys (C4..B5) */}
            <div className="flex h-full gap-[2px]">
              {whiteKeys.map((wk) => {
                const deg = scaleDegreeByPc.get(wk.pc);
                const isRoot = deg?.degree === 1;
                const isPressed = pressedKeyMidi === wk.midi;
                const cent = deg?.centOffsetFrom12Tet ?? 0;
                const isMicro = Boolean(deg && Math.abs(cent) >= 1);

                let keyClasses =
                  'bg-gradient-to-b from-slate-200 to-slate-300 hover:from-white hover:to-slate-200 border-slate-400/70 text-slate-700';
                if (isPressed) {
                  keyClasses = isRoot
                    ? 'bg-gradient-to-b from-[#FFE074] to-[#FFB800] border-white text-white shadow-[0_0_18px_rgba(255,184,0,0.85)]'
                    : 'bg-gradient-to-b from-[#38BDF8] to-[#EC4899] border-white text-white neon-key-glow';
                } else if (isRoot) {
                  keyClasses =
                    'bg-gradient-to-b from-[#FFD452] to-[#F59E0B] border-[#FFE58F] text-white shadow-[0_0_16px_rgba(245,158,11,0.55)]';
                } else if (deg) {
                  keyClasses =
                    'bg-gradient-to-b from-[#0284C7] via-[#2563EB] to-[#DB2777] border-[#7DD3FC] text-white neon-key-glow';
                }

                return (
                  <button
                    key={wk.midi}
                    type="button"
                    onMouseDown={() => handlePlayKey(wk.midi, cent)}
                    className={`relative flex-1 h-full rounded-b-lg border transition-all flex flex-col justify-end items-center pb-2 ${keyClasses}`}
                    title={deg ? `${deg.noteName} (${t.degPrefix} ${deg.degree})` : wk.label}
                  >
                    {isRoot && (
                      <span className="mb-1 px-1.5 py-0.5 rounded bg-[#050608]/85 text-[#FFD154] text-[9px] font-bold leading-none">
                        {t.rootBadge}
                      </span>
                    )}
                    {!isRoot && deg && (
                      <span className="mb-1 px-1.5 py-0.5 rounded bg-[#050608]/80 text-[#0284C7] dark:text-[#38BDF8] text-[9px] font-mono font-bold leading-none">
                        {deg.degree}
                      </span>
                    )}
                    {isMicro && (
                      <span className="text-[9px] font-mono font-bold leading-none mb-0.5">
                        {cent > 0 ? '♯½' : '♭½'}
                      </span>
                    )}
                    <span className="text-[10px] font-mono font-semibold leading-none">
                      {deg ? deg.shortName : wk.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 10 Black Keys */}
            {blackKeys.map((bk) => {
              const deg = scaleDegreeByPc.get(bk.pc);
              const isRoot = deg?.degree === 1;
              const isPressed = pressedKeyMidi === bk.midi;
              const cent = deg?.centOffsetFrom12Tet ?? 0;
              const isMicro = Boolean(deg && Math.abs(cent) >= 1);
              const leftPct = ((bk.whiteIndexBefore + 0.68) / whiteKeys.length) * 100;
              const widthPct = (0.64 / whiteKeys.length) * 100;

              let blackClasses =
                'bg-gradient-to-b from-[#232936] to-[#0D1017] hover:from-[#2E3647] hover:to-[#151A25] border-white/15 text-slate-300';
              if (isPressed) {
                blackClasses = isRoot
                  ? 'bg-gradient-to-b from-[#FFE074] to-[#FFB800] border-white text-white shadow-[0_0_18px_rgba(255,184,0,0.85)]'
                  : 'bg-gradient-to-b from-[#38BDF8] to-[#EC4899] border-white text-white neon-key-glow';
              } else if (isRoot) {
                blackClasses =
                  'bg-gradient-to-b from-[#FFD452] to-[#F59E0B] border-[#FFE58F] text-white shadow-[0_0_16px_rgba(245,158,11,0.6)]';
              } else if (deg) {
                blackClasses =
                  'bg-gradient-to-b from-[#0369A1] via-[#1D4ED8] to-[#BE185D] border-[#7DD3FC] text-white neon-key-glow';
              }

              return (
                <button
                  key={bk.midi}
                  type="button"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    handlePlayKey(bk.midi, cent);
                  }}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className={`absolute top-0 h-[60%] rounded-b-lg border z-10 flex flex-col justify-end items-center pb-1.5 transition-all ${blackClasses}`}
                  title={deg ? `${deg.noteName} (${t.degPrefix} ${deg.degree})` : bk.label}
                >
                  {isRoot && (
                    <span className="mb-1 px-1 py-0.5 rounded bg-[#050608]/85 text-[#FFD154] text-[8px] font-mono font-bold leading-none">
                      R
                    </span>
                  )}
                  {!isRoot && deg && (
                    <span className="mb-1 px-1 py-0.5 rounded bg-[#050608]/80 text-[#0284C7] dark:text-[#38BDF8] text-[8px] font-mono font-bold leading-none">
                      {deg.degree}
                    </span>
                  )}
                  {isMicro && (
                    <span className="text-[8px] font-mono font-bold leading-none mb-0.5">
                      {cent > 0 ? '♯½' : '♭½'}
                    </span>
                  )}
                  <span className="text-[9px] font-mono font-semibold leading-none">
                    {deg ? deg.shortName : bk.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scale Degree Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="border-b border-white/10 text-xs font-medium text-slate-400">
              <th className="py-2 pe-3">{t.degCol}</th>
              <th className="py-2 px-3">{t.noteCol}</th>
              <th className="py-2 px-3">{t.persianCol}</th>
              <th className="py-2 px-3 text-end">{t.centsCol}</th>
              <th className="py-2 px-3 text-end">{t.offsetCol}</th>
              <th className="py-2 px-3 text-end">{t.freqCol}</th>
              <th className="py-2 px-3">{t.roleCol}</th>
              <th className="py-2 ps-3 text-end">{t.hearCol}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6 text-sm">
            {degrees.map((deg) => {
              const isMicro = Math.abs(deg.centOffsetFrom12Tet) >= 1;
              const isTonic = deg.degree === 1;
              return (
                <tr key={deg.degree} className="hover:bg-white/4 transition-colors">
                  <td className="py-2 pe-3 font-mono tabular-nums text-xs text-slate-400">
                    {deg.degree}
                  </td>
                  <td
                    dir="ltr"
                    className={`py-2 px-3 font-medium ${
                      isTonic ? 'text-[#FFD154]' : 'text-slate-100'
                    }`}
                  >
                    {deg.noteName}
                  </td>
                  <td
                    dir="rtl"
                    className="py-2 px-3 text-sm text-slate-300"
                    style={{ fontFamily: 'var(--font-persian)' }}
                  >
                    {deg.persianNoteName}
                  </td>
                  <td className="py-2 px-3 text-end font-mono tabular-nums text-xs text-slate-300">
                    {deg.centsFromRoot}¢
                  </td>
                  <td
                    dir="ltr"
                    className={`py-2 px-3 text-end font-mono tabular-nums text-xs ${
                      isMicro ? 'text-[#0284C7] dark:text-[#38BDF8] font-medium' : 'text-slate-500'
                    }`}
                  >
                    {formatCentsDeviation(deg.centOffsetFrom12Tet)}
                  </td>
                  <td className="py-2 px-3 text-end font-mono tabular-nums text-xs text-slate-300">
                    {deg.freqHz4.toFixed(1)}
                  </td>
                  <td className="py-2 px-3 text-xs">
                    <span
                      className={
                        isTonic
                          ? 'text-[#FFD154] font-medium'
                          : deg.role === 'shahed'
                          ? 'text-sky-300 font-medium'
                          : deg.role === 'moteghayyer'
                          ? 'text-amber-300'
                          : 'text-[#0284C7] dark:text-[#38BDF8]'
                      }
                    >
                      {roleLabel(deg.role, deg.roleLabel)}
                    </span>
                  </td>
                  <td className="py-2 ps-3 text-end">
                    <button
                      type="button"
                      onClick={() => handlePlayKey(deg.midiNote4, deg.centOffsetFrom12Tet)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 bg-white/6 hover:bg-[#0EA5E9] hover:text-white rounded-md transition-colors"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{t.play}</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Gusheh Modulations */}
      {scale.gushehs.length > 0 && (
        <div className="pt-4 border-t border-white/10">
          <h3 className="text-xs font-semibold text-slate-300 mb-2.5">
            {t.gushehTitle}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {scale.gushehs.map((g) => (
              <div
                key={g.name}
                className="px-3 py-2.5 rounded-xl liquid-glass-subtle flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100">
                    {lang === 'fa' ? g.persianName : g.name}{' '}
                    <span className="text-slate-400 font-normal">
                      · {t.degPrefix} {g.focusDegree}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{g.character}</p>
                  {g.alterationNote && (
                    <p className="text-xs text-[#0284C7] dark:text-[#38BDF8]/90 mt-0.5">{g.alterationNote}</p>
                  )}
                </div>
                <span className="text-xs text-slate-400 shrink-0 font-mono">
                  {lang === 'fa' ? g.name : g.persianName}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
