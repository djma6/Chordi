import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Play, RotateCcw, SlidersHorizontal, Volume2, X } from 'lucide-react';
import { audioEngine } from '../audio/audioEngine.ts';
import {
  TUNING_SYSTEM_CATALOG,
  getQuarterToneMeta,
  getTuningSpec,
} from '../theory/tuning.ts';
import type { InstrumentType, TuningSystem } from '../theory/types.ts';
import {
  TUNING_GROUP_LABELS_I18N,
  TUNING_OPTIONS_I18N,
  useLanguage,
} from '../i18n/translations.tsx';

interface CustomTuningModalProps {
  isOpen: boolean;
  activeTuning: TuningSystem;
  rootQuarterStep: number;
  initialOffsets: Record<number, number>;
  instrument: InstrumentType;
  autoPlayOnClick: boolean;
  onClose: () => void;
  onSelectTuning: (id: TuningSystem) => void;
  onApply: (offsets: Record<number, number>) => void;
}

const TUNING_GROUP_ORDER = ['standard', 'iranian', 'world', 'custom'] as const;

const ROOT_NOTE_OPTIONS = [
  { pc: 0, en: 'C', fa: 'دو' },
  { pc: 1, en: 'C♯/D♭', fa: 'دو دیز / ر بمل' },
  { pc: 2, en: 'D', fa: 'ر' },
  { pc: 3, en: 'E♭', fa: 'می بمل' },
  { pc: 4, en: 'E', fa: 'می' },
  { pc: 5, en: 'F', fa: 'فا' },
  { pc: 6, en: 'F♯/G♭', fa: 'فا دیز / سل بمل' },
  { pc: 7, en: 'G', fa: 'سل' },
  { pc: 8, en: 'A♭', fa: 'لا بمل' },
  { pc: 9, en: 'A', fa: 'لا' },
  { pc: 10, en: 'B♭', fa: 'سی بمل' },
  { pc: 11, en: 'B', fa: 'سی' },
] as const;

const WHITE_KEYS = [
  { pc: 0, en: 'C', fa: 'دو' },
  { pc: 2, en: 'D', fa: 'ر' },
  { pc: 4, en: 'E', fa: 'می' },
  { pc: 5, en: 'F', fa: 'فا' },
  { pc: 7, en: 'G', fa: 'سل' },
  { pc: 9, en: 'A', fa: 'لا' },
  { pc: 11, en: 'B', fa: 'سی' },
] as const;

const BLACK_KEYS = [
  { pc: 1, en: 'C♯', alt: 'D♭', fa: 'دو♯', leftPct: 14.2857 },
  { pc: 3, en: 'D♯', alt: 'E♭', fa: 'می♭', leftPct: 28.5714 },
  { pc: 6, en: 'F♯', alt: 'G♭', fa: 'فا♯', leftPct: 57.1428 },
  { pc: 8, en: 'G♯', alt: 'A♭', fa: 'لا♭', leftPct: 71.4285 },
  { pc: 10, en: 'A♯', alt: 'B♭', fa: 'سی♭', leftPct: 85.7142 },
] as const;

const QUICK_TUNING_CHIPS: Array<{
  id: TuningSystem;
  fa: string;
  en: string;
}> = [
  { id: '12tet-approx', fa: 'استاندارد', en: 'Standard' },
  { id: 'bandari', fa: 'بندری', en: 'Bandari' },
  { id: 'dashti', fa: 'دشتی', en: 'Dashti' },
  { id: 'shur', fa: 'شور', en: 'Shur' },
  { id: 'segah', fa: 'سه‌گاه', en: 'Segah' },
  { id: 'esfahan', fa: 'اصفهان', en: 'Esfahan' },
  { id: 'chahargah', fa: 'چهارگاه', en: 'Chahargah' },
  { id: 'arabic-rast', fa: 'مقام راست', en: 'Rast' },
];

type ClickMode = -50 | -35 | 50;

function computeOffsetsForTuning(
  tuningId: TuningSystem,
  rootPc: number,
  customOffsets: Record<number, number>
): Record<number, number> {
  if (tuningId === '12tet-approx') return {};
  if (tuningId === 'custom') return { ...customOffsets };
  const spec = getTuningSpec(tuningId);
  const result: Record<number, number> = {};
  if (spec.globalShiftCents !== undefined) {
    for (let pc = 0; pc < 12; pc++) {
      result[pc] = Math.round(spec.globalShiftCents * 10) / 10;
    }
    return result;
  }
  if (spec.relativeOffsets) {
    for (let pc = 0; pc < 12; pc++) {
      const rel = (pc - rootPc + 12) % 12;
      const val = spec.relativeOffsets[rel] ?? 0;
      if (Math.abs(val) >= 0.5) {
        result[pc] = Math.round(val * 10) / 10;
      }
    }
  }
  return result;
}

function classifyOffset(offset: number): 'natural' | 'koron' | 'sori' | 'fine-down' | 'fine-up' {
  if (Math.abs(offset) < 0.5) return 'natural';
  if (offset <= -25) return 'koron';
  if (offset >= 25) return 'sori';
  return offset < 0 ? 'fine-down' : 'fine-up';
}

function formatShortBadge(offset: number, isFa: boolean): string {
  if (Math.abs(offset) < 0.5) return isFa ? 'عادی' : '0¢';
  const rounded = Math.round(offset);
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded}¢`;
}

export const CustomTuningModal: React.FC<CustomTuningModalProps> = ({
  isOpen,
  activeTuning,
  rootQuarterStep,
  initialOffsets,
  instrument,
  autoPlayOnClick,
  onClose,
  onSelectTuning,
  onApply,
}) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';

  const initialRootPc = getQuarterToneMeta(rootQuarterStep).pitchClass12;
  const [previewTuningId, setPreviewTuningId] = useState<TuningSystem>(activeTuning);
  const [previewRootPc, setPreviewRootPc] = useState<number>(initialRootPc);
  const [draft, setDraft] = useState<Record<number, number>>(() =>
    computeOffsetsForTuning(activeTuning, initialRootPc, initialOffsets)
  );
  const [isDirtyCustom, setIsDirtyCustom] = useState<boolean>(activeTuning === 'custom');
  const [clickMode, setClickMode] = useState<ClickMode>(-50);
  const [lastPlayedPc, setLastPlayedPc] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      const rPc = getQuarterToneMeta(rootQuarterStep).pitchClass12;
      setPreviewTuningId(activeTuning);
      setPreviewRootPc(rPc);
      setDraft(computeOffsetsForTuning(activeTuning, rPc, initialOffsets));
      setIsDirtyCustom(activeTuning === 'custom');
    }
  }, [isOpen, activeTuning, rootQuarterStep, initialOffsets]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const auditionNote = useCallback(
    (pc: number, offset: number) => {
      audioEngine.triggerNote(60 + pc, offset, instrument, 96, 1.0);
      setLastPlayedPc(pc);
      window.setTimeout(() => {
        setLastPlayedPc((cur) => (cur === pc ? null : cur));
      }, 320);
    },
    [instrument]
  );

  const handleLoadTuningPreset = (nextId: TuningSystem, playSample = true) => {
    setPreviewTuningId(nextId);
    const computed = computeOffsetsForTuning(nextId, previewRootPc, initialOffsets);
    setDraft(computed);
    setIsDirtyCustom(nextId === 'custom');

    if (playSample && autoPlayOnClick) {
      [0, 2, 4, 5, 7, 9, 11, 12].forEach((semi, idx) => {
        const pc = (previewRootPc + semi) % 12;
        const c = computed[pc] ?? 0;
        audioEngine.triggerNote(60 + previewRootPc + semi, c, instrument, 86, 0.45, idx * 0.16);
      });
    }
  };

  const handleChangeRootPc = (nextRootPc: number) => {
    setPreviewRootPc(nextRootPc);
    if (previewTuningId !== 'custom') {
      const computed = computeOffsetsForTuning(previewTuningId, nextRootPc, initialOffsets);
      setDraft(computed);
    }
  };

  const togglePitchClass = (pc: number) => {
    setDraft((prev) => {
      const current = prev[pc] ?? 0;
      const next = { ...prev };
      const nextOffset = Math.round(current) === clickMode ? 0 : clickMode;
      if (nextOffset === 0) {
        delete next[pc];
      } else {
        next[pc] = nextOffset;
      }
      if (autoPlayOnClick) {
        auditionNote(pc, nextOffset);
      }
      return next;
    });
    setPreviewTuningId('custom');
    setIsDirtyCustom(true);
  };

  const handlePreviewScale = () => {
    const scaleOffsets = [0, 2, 4, 5, 7, 9, 11, 12];
    scaleOffsets.forEach((semi, idx) => {
      const pc = (previewRootPc + semi) % 12;
      const cent = draft[pc] ?? 0;
      audioEngine.triggerNote(60 + previewRootPc + semi, cent, instrument, 92, 0.55, idx * 0.22);
    });
  };

  const tunedCount = useMemo(
    () => Object.values(draft).filter((v) => Math.abs(v) >= 0.5).length,
    [draft]
  );

  const activeSpecMeta = TUNING_OPTIONS_I18N[lang][previewTuningId];

  const handleApplyAndClose = () => {
    if (isDirtyCustom || previewTuningId === 'custom') {
      onApply(draft);
    } else {
      onSelectTuning(previewTuningId);
    }
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-md"
          onClick={onClose}
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white/97 dark:bg-[#0B1120]/96 border border-slate-200 dark:border-white/15 p-5 md:p-6 shadow-[0_28px_80px_-16px_rgba(15,23,42,0.55)] dark:shadow-[0_28px_80px_-16px_rgba(0,0,0,0.88)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0EA5E9] via-[#6366F1] to-[#EC4899] text-white flex items-center justify-center shadow-md shrink-0">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg md:text-xl font-display font-bold text-slate-900 dark:text-slate-100">
                    {isFa
                      ? 'آزمایشگاه کوک روی کلاویه‌ها (دستی و آموزشی)'
                      : 'Interactive Piano Tuning Lab (Custom & Presets)'}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {isFa
                      ? 'هر کوکی را از منو انتخاب کنید تا تغییرات روی کلاویه‌ها را ببینید، یا مستقیم روی هر کلاویه کلیک کنید تا کرن / سری شود.'
                      : 'Pick any tuning from the menu to inspect its offsets on the keys, or click keys directly to tune them Koron/Sori.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="w-9 h-9 rounded-xl glass-btn flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-rose-500 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* In-modal Tuning Selector Menu + Root Note */}
            <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-3.5 mb-4 flex flex-col gap-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <label className="md:col-span-8 flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-[#0369A1] dark:text-[#38BDF8]">
                    {isFa ? 'انتخاب سیستم کوک (برای مشاهده روی کلاویه‌ها و یادگیری)' : 'Select Tuning System (Inspect on Piano Keys)'}
                  </span>
                  <select
                    value={previewTuningId}
                    onChange={(e) => handleLoadTuningPreset(e.target.value as TuningSystem, true)}
                    className="w-full rounded-xl px-3 py-2 text-xs font-semibold bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-white/18 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0EA5E9]"
                  >
                    {TUNING_GROUP_ORDER.map((grp) => {
                      const items = TUNING_SYSTEM_CATALOG.filter((s) => s.group === grp);
                      return (
                        <optgroup key={grp} label={TUNING_GROUP_LABELS_I18N[lang][grp]}>
                          {items.map((spec) => {
                            const opt = TUNING_OPTIONS_I18N[lang][spec.id];
                            return (
                              <option key={spec.id} value={spec.id}>
                                {opt.label}
                              </option>
                            );
                          })}
                        </optgroup>
                      );
                    })}
                  </select>
                </label>

                <label className="md:col-span-4 flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {isFa ? 'نت پایه (شاهد)' : 'Reference Root'}
                  </span>
                  <select
                    value={previewRootPc}
                    onChange={(e) => handleChangeRootPc(Number(e.target.value))}
                    className="w-full rounded-xl px-3 py-2 text-xs font-semibold bg-white dark:bg-[#0F172A] border border-slate-300 dark:border-white/18 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0EA5E9]"
                  >
                    {ROOT_NOTE_OPTIONS.map((r) => (
                      <option key={r.pc} value={r.pc}>
                        {isFa ? `${r.fa} (${r.en})` : `${r.en} (${r.fa})`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-600 dark:text-slate-300">
                  <strong className="text-slate-900 dark:text-white">{activeSpecMeta.label}:</strong>{' '}
                  {activeSpecMeta.detail}
                </span>
                <span className="font-semibold text-[#DB2777] dark:text-[#F472B6] tabular-nums shrink-0">
                  {isFa ? `${tunedCount} نت تغییریافته` : `${tunedCount} altered notes`}
                </span>
              </div>

              {/* Popular one-click quick buttons */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/80 dark:border-white/10">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 me-1">
                  {isFa ? 'دسترسی سریع:' : 'Quick compare:'}
                </span>
                {QUICK_TUNING_CHIPS.map((chip) => {
                  const selected = previewTuningId === chip.id && !isDirtyCustom;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => handleLoadTuningPreset(chip.id, true)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                        selected
                          ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white border-transparent shadow-sm'
                          : 'bg-white dark:bg-white/6 border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-200 hover:border-[#38BDF8]/60'
                      }`}
                    >
                      {isFa ? chip.fa : chip.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Click Mode Selector + Visual Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 me-1">
                  {isFa ? 'با کلیک روی کلاویه:' : 'Click applies:'}
                </span>
                {(
                  [
                    {
                      val: -50 as ClickMode,
                      fa: 'کرن (−۵۰¢)',
                      en: 'Koron (−50¢)',
                      activeCls: 'bg-[#0EA5E9] text-white border-[#0EA5E9] shadow-sm',
                    },
                    {
                      val: -35 as ClickMode,
                      fa: 'نیم‌کرن (−۳۵¢)',
                      en: 'Half-Koron (−35¢)',
                      activeCls: 'bg-cyan-600 text-white border-cyan-600 shadow-sm',
                    },
                    {
                      val: 50 as ClickMode,
                      fa: 'سری (+۵۰¢)',
                      en: 'Sori (+50¢)',
                      activeCls: 'bg-[#EC4899] text-white border-[#EC4899] shadow-sm',
                    },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.val}
                    type="button"
                    onClick={() => setClickMode(mode.val)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap cursor-pointer ${
                      clickMode === mode.val
                        ? mode.activeCls
                        : 'glass-btn text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isFa ? mode.fa : mode.en}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0EA5E9]" />
                  {isFa ? 'کرن (پایین‌تر)' : 'Koron (Lower)'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#EC4899]" />
                  {isFa ? 'سری (بالاتر)' : 'Sori (Higher)'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-400" />
                  {isFa ? 'تغییر ظریف تاریخی' : 'Fine shift'}
                </span>
              </div>
            </div>

            {/* Interactive 1-Octave Visual Piano Keyboard */}
            <div
              dir="ltr"
              className="relative w-full rounded-2xl p-3 bg-slate-900 dark:bg-black/70 border border-slate-300 dark:border-white/15 shadow-inner mb-5 select-none overflow-x-auto"
            >
              <div className="relative min-w-[520px] h-[230px] sm:h-[256px] flex">
                {/* 7 White Keys */}
                {WHITE_KEYS.map((wk, idx) => {
                  const offset = draft[wk.pc] ?? 0;
                  const kind = classifyOffset(offset);
                  const isRoot = wk.pc === previewRootPc;
                  const isFlash = lastPlayedPc === wk.pc;

                  const keyColorClass =
                    kind === 'koron'
                      ? 'bg-gradient-to-b from-sky-100 via-sky-200 to-sky-300 border-sky-500 text-sky-950'
                      : kind === 'sori'
                      ? 'bg-gradient-to-b from-pink-100 via-pink-200 to-pink-300 border-pink-500 text-pink-950'
                      : kind === 'fine-down' || kind === 'fine-up'
                      ? 'bg-gradient-to-b from-indigo-50 via-indigo-100 to-indigo-200 border-indigo-400 text-indigo-950'
                      : 'bg-gradient-to-b from-white via-slate-50 to-slate-100 border-slate-300 text-slate-900 hover:from-sky-50';

                  return (
                    <div
                      key={`wk-${wk.pc}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => togglePitchClass(wk.pc)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          togglePitchClass(wk.pc);
                        }
                      }}
                      className={`relative flex-1 h-full border flex flex-col items-center justify-end pb-3 px-1 transition-all cursor-pointer ${
                        idx === 0 ? 'rounded-s-xl' : ''
                      } ${idx === WHITE_KEYS.length - 1 ? 'rounded-e-xl' : ''} ${keyColorClass} ${
                        isFlash ? 'brightness-95 scale-[0.985]' : ''
                      }`}
                    >
                      {isRoot && (
                        <span className="absolute bottom-[98px] px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-slate-900 text-white shadow-sm">
                          {isFa ? 'پایه' : 'ROOT'}
                        </span>
                      )}

                      {/* Offset Pill */}
                      <span
                        className={`mb-2 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums shadow-xs ${
                          kind === 'koron'
                            ? 'bg-[#0284C7] text-white'
                            : kind === 'sori'
                            ? 'bg-[#DB2777] text-white'
                            : kind === 'fine-down' || kind === 'fine-up'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200/90 text-slate-600'
                        }`}
                      >
                        {formatShortBadge(offset, isFa)}
                      </span>

                      {/* Note Names */}
                      <span className="font-key text-lg sm:text-xl font-extrabold leading-none">
                        {wk.en}
                      </span>
                      <span className="text-[11px] font-semibold opacity-80 mt-0.5">
                        {wk.fa}
                      </span>

                      {/* Audition Speaker Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          auditionNote(wk.pc, offset);
                        }}
                        title={isFa ? `شنیدن نت ${wk.fa}` : `Play ${wk.en}`}
                        aria-label={isFa ? `شنیدن نت ${wk.fa}` : `Play ${wk.en}`}
                        className="mt-2 w-7 h-7 rounded-lg bg-slate-900/10 hover:bg-[#0EA5E9] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}

                {/* 5 Raised Black Keys */}
                {BLACK_KEYS.map((bk) => {
                  const offset = draft[bk.pc] ?? 0;
                  const kind = classifyOffset(offset);
                  const isRoot = bk.pc === previewRootPc;
                  const isFlash = lastPlayedPc === bk.pc;

                  const bkCls =
                    kind === 'koron'
                      ? 'bg-gradient-to-b from-sky-500 to-sky-700 border-sky-300 text-white shadow-[0_6px_16px_rgba(14,165,233,0.55)]'
                      : kind === 'sori'
                      ? 'bg-gradient-to-b from-pink-500 to-pink-700 border-pink-300 text-white shadow-[0_6px_16px_rgba(236,72,153,0.55)]'
                      : kind === 'fine-down' || kind === 'fine-up'
                      ? 'bg-gradient-to-b from-indigo-500 to-indigo-800 border-indigo-300 text-white'
                      : 'bg-gradient-to-b from-slate-700 via-slate-900 to-black border-slate-600 text-slate-100 hover:from-slate-600';

                  return (
                    <div
                      key={`bk-${bk.pc}`}
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePitchClass(bk.pc);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          togglePitchClass(bk.pc);
                        }
                      }}
                      style={{
                        left: `${bk.leftPct}%`,
                        width: '9.4%',
                        transform: 'translateX(-50%)',
                      }}
                      className={`absolute top-0 h-[57%] z-20 rounded-b-xl border-x border-b flex flex-col items-center justify-end pb-2 px-0.5 transition-all cursor-pointer shadow-xl ${bkCls} ${
                        isFlash ? 'scale-[0.97]' : ''
                      }`}
                    >
                      {isRoot && (
                        <span className="absolute top-1.5 px-1 py-0.5 rounded text-[8px] font-bold bg-white text-slate-950">
                          R
                        </span>
                      )}

                      <span
                        className={`mb-1 px-1 py-0.5 rounded text-[9px] font-mono font-bold tabular-nums leading-none ${
                          kind === 'natural'
                            ? 'bg-white/12 text-slate-300'
                            : 'bg-black/30 text-white'
                        }`}
                      >
                        {formatShortBadge(offset, isFa)}
                      </span>

                      <span className="font-key text-xs font-extrabold leading-tight">
                        {bk.en}
                      </span>
                      <span className="text-[9px] opacity-80 leading-tight">
                        {bk.alt} · {bk.fa}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          auditionNote(bk.pc, offset);
                        }}
                        title={isFa ? `شنیدن نت ${bk.fa}` : `Play ${bk.en}`}
                        aria-label={isFa ? `شنیدن نت ${bk.fa}` : `Play ${bk.en}`}
                        className="mt-1 w-5 h-5 rounded-md bg-white/18 hover:bg-white hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePreviewScale}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl glass-btn text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-[#0EA5E9]" />
                  {isFa ? 'پخش نمونه گام' : 'Preview scale'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft({});
                    setPreviewTuningId('12tet-approx');
                    setIsDirtyCustom(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold glass-btn text-rose-600 dark:text-rose-300 hover:border-rose-400/60 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {isFa ? 'بازگشت به استاندارد' : 'Reset to Standard'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl glass-btn text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleApplyAndClose}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl glass-btn-neon text-xs font-bold cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {isDirtyCustom || previewTuningId === 'custom'
                    ? isFa
                      ? 'ذخیره و اعمال کوک دستی'
                      : 'Apply custom tuning'
                    : isFa
                    ? `اعمال کوک «${activeSpecMeta.label}»`
                    : `Apply ${activeSpecMeta.label}`}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
