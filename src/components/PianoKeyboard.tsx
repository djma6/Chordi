import React, { useMemo, useState } from 'react';
import { Download, Keyboard, Lock, Unlock, Volume2 } from 'lucide-react';
import {
  QUARTER_TONE_TABLE,
  SELECTABLE_ROOTS,
  getCompactNoteLabel,
  getQuarterToneMeta,
  normalizePitchClass12,
} from '../theory/tuning.ts';
import { ALL_SCALES } from '../theory/scales.ts';
import { getAbletonKeyLabelForOffset } from '../theory/liveHarmony.ts';
import type {
  ChordInversion,
  InstrumentType,
  ResolvedScaleDegree,
  VoicedNote,
} from '../theory/types.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { useLanguage } from '../i18n/translations.tsx';
import { attachChordMidiDragData, downloadOneBarChordMidi } from '../midi/chordDragMidi.ts';
import { usePreviewTransport } from './CompactChordKeyboard.tsx';

interface PianoKeyboardProps {
  degrees: ResolvedScaleDegree[];
  activeChordNotes: VoicedNote[];
  activeChordLabel: string;
  activeInversion: ChordInversion;
  activeBassQuarterStep?: number;
  activeOctave: number;
  instrument: InstrumentType;
  showMicrotonalKeys: boolean;
  scaleId: string | null;
  rootQuarterStep: number;
  scaleLockEnabled: boolean;
  liveMidiNotes?: number[];
  liveBassMidi?: number | null;
  liveRootPc12?: number | null;
  abletonKeyboardEnabled?: boolean;
  abletonBaseOctave?: number;
  sustainPedalOn?: boolean;
  onToggleMicrotonalKeys: () => void;
  onChangeInversion: (inv: ChordInversion) => void;
  onChangeBassQuarterStep: (bass?: number) => void;
  onChangeOctave: (oct: number) => void;
  onChangeScaleId?: (id: string | null) => void;
  onToggleScaleLock?: () => void;
  onToggleSustainPedal?: () => void;
  onToggleAbletonKeyboard?: () => void;
  onPlayLiveKey?: (midi: number, centOffset: number) => void;
}

const WHITE_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
const NOTE_LABELS_12 = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  degrees,
  activeChordNotes,
  activeChordLabel,
  activeInversion,
  activeBassQuarterStep,
  activeOctave,
  instrument,
  showMicrotonalKeys,
  scaleId,
  scaleLockEnabled,
  liveMidiNotes = [],
  liveBassMidi = null,
  liveRootPc12 = null,
  abletonKeyboardEnabled = false,
  abletonBaseOctave = 4,
  sustainPedalOn = false,
  onToggleMicrotonalKeys,
  onChangeInversion,
  onChangeBassQuarterStep,
  onChangeOctave,
  onChangeScaleId,
  onToggleScaleLock,
  onToggleSustainPedal,
  onToggleAbletonKeyboard,
  onPlayLiveKey,
}) => {
  const { t, lang } = useLanguage();
  const { bpm, timeSignature } = usePreviewTransport();
  const [pressedMidi, setPressedMidi] = useState<string | null>(null);
  const isFa = lang === 'fa';

  const viewStartOctave = Math.max(1, Math.min(4, activeOctave - 1));
  const startMidi = (viewStartOctave + 1) * 12;
  const totalSemitones = 36;

  const scaleDegreeMap = useMemo(() => {
    const map = new Map<number, ResolvedScaleDegree>();
    degrees.forEach((d) => map.set(d.pitchClass12, d));
    return map;
  }, [degrees]);

  const hasActiveScale = Boolean(scaleId && degrees.length > 0);
  const liveMidiSet = useMemo(() => new Set(liveMidiNotes), [liveMidiNotes]);

  const microtonalQuarterSteps = useMemo(() => {
    if (showMicrotonalKeys) {
      return QUARTER_TONE_TABLE.filter((q) => q.isQuarterTone);
    }
    return degrees
      .filter((d) => Math.abs(d.centOffsetFrom12Tet) >= 1)
      .map((d) => getQuarterToneMeta(d.quarterStep24));
  }, [degrees, showMicrotonalKeys]);

  const chordNoteMap = useMemo(() => {
    const map = new Map<number, VoicedNote>();
    activeChordNotes.forEach((n) => {
      const existing = map.get(n.midi);
      if (!existing || n.isBass || n.isRoot) {
        map.set(n.midi, n);
      }
    });
    return map;
  }, [activeChordNotes]);

  const bassNote = useMemo(
    () => activeChordNotes.find((n) => n.isBass) ?? activeChordNotes[0],
    [activeChordNotes]
  );
  const rootNote = useMemo(() => activeChordNotes.find((n) => n.isRoot), [activeChordNotes]);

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
  }, [startMidi]);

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
  }, [startMidi]);

  const playKey = (midi: number, centOffset: number, keyId: string) => {
    setPressedMidi(keyId);
    if (onPlayLiveKey) {
      onPlayLiveKey(midi, centOffset);
    } else {
      audioEngine.triggerNote(midi, centOffset, instrument, 96, 1.15);
    }
    window.setTimeout(() => setPressedMidi((cur) => (cur === keyId ? null : cur)), 220);
  };

  const abletonBaseMidi = (abletonBaseOctave + 1) * 12;

  return (
    <div className="liquid-glass rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-100">{t.pianoVisTitle}</h3>
          <div className="inline-flex items-center gap-1">
            <span
              draggable={activeChordNotes.length > 0}
              onDragStart={(e) => attachChordMidiDragData(e, activeChordNotes, bpm, timeSignature, activeChordLabel)}
              title={
                isFa
                  ? `${activeChordLabel} — برای انتقال به نرم‌افزار آهنگسازی (۱ میزان با سرعت ${bpm}) بکشید`
                  : `${activeChordLabel} — Drag to DAW (1 bar @ ${bpm} BPM)`
              }
              className="text-xs font-mono text-[#0369A1] dark:text-[#38BDF8] font-semibold px-2 py-0.5 rounded-md bg-sky-50 dark:bg-[#38BDF8]/12 border border-[#0369A1]/30 dark:border-[#38BDF8]/35 cursor-grab active:cursor-grabbing select-none"
              dir="ltr"
            >
              {activeChordLabel}
            </span>
            {activeChordNotes.length > 0 && (
              <button
                type="button"
                onClick={() => downloadOneBarChordMidi(activeChordNotes, bpm, timeSignature, activeChordLabel)}
                title={isFa ? 'دانلود فایل میدی ۱ میزانه این آکورد (مناسب ابلتون)' : 'Download 1-bar .mid file for DAW'}
                aria-label={isFa ? 'دانلود میدی آکورد' : 'Download chord MIDI'}
                className="p-1 rounded-md bg-slate-100 hover:bg-sky-100 dark:bg-white/8 dark:hover:bg-[#38BDF8]/20 text-slate-600 hover:text-[#0369A1] dark:text-slate-300 dark:hover:text-[#38BDF8] border border-slate-300/70 dark:border-white/15 transition-colors"
              >
                <Download className="w-3 h-3" />
              </button>
            )}
          </div>
          {liveMidiNotes.length > 0 && (
            <span className="text-xs font-mono text-[#EC4899] tabular-nums" dir="ltr">
              ● {liveMidiNotes.map((m) => `${NOTE_LABELS_12[normalizePitchClass12(m)]}${Math.floor(m / 12) - 1}`).join(' ')}
            </span>
          )}
          <span className="text-xs text-slate-400">
            <strong className="text-[#FF6A2B]">B</strong> {t.bassWord}
            {bassNote ? ` (${bassNote.shortName})` : ''}
            <span className="mx-1.5 text-slate-600">·</span>
            <strong className="text-[#FFD43B]">R</strong> {t.rootWord}
            {rootNote ? ` (${rootNote.shortName})` : ''}
            <span className="mx-1.5 text-slate-600">·</span>
            <strong className="text-[#38BDF8]">●</strong> {t.chordTonesWord}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Compact Scale Selector Dropdown + Scale-Lock Effect */}
          {onChangeScaleId && (
            <div className="flex items-center gap-1 bg-white dark:bg-black/45 p-0.5 rounded-xl border border-slate-300 dark:border-white/15 shadow-sm">
              <select
                aria-label={isFa ? 'انتخاب گام روی کیبورد' : 'Select Scale Overlay'}
                value={scaleId ?? ''}
                onChange={(e) => onChangeScaleId(e.target.value || null)}
                className="bg-white dark:bg-transparent text-slate-900 dark:text-slate-100 text-xs font-medium rounded-lg px-2 py-1 focus:outline-none max-w-[175px]"
              >
                <option value="" className="bg-white text-slate-900 dark:bg-[#0D1322] dark:text-slate-100">
                  {isFa ? 'گام: آزاد (همه نت‌ها)' : 'Scale: Off (All)'}
                </option>
                {ALL_SCALES.map((sc) => (
                  <option
                    key={sc.id}
                    value={sc.id}
                    className="bg-white text-slate-900 dark:bg-[#0D1322] dark:text-slate-100"
                  >
                    {isFa ? sc.persianName : sc.name}
                  </option>
                ))}
              </select>

              {onToggleScaleLock && (
                <button
                  type="button"
                  disabled={!scaleId}
                  onClick={onToggleScaleLock}
                  title={
                    isFa
                      ? 'قفل گام: نت‌های خارج از گام هنگام نواختن زنده خودکار اصلاح می‌شوند'
                      : 'Scale Lock: snaps out-of-scale live notes into the selected scale'
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-all duration-100 disabled:opacity-35 ${
                    scaleLockEnabled && scaleId
                      ? 'bg-[#EC4899]/18 text-[#DB2777] dark:text-[#F472B6] font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {scaleLockEnabled && scaleId ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <Unlock className="w-3 h-3" />
                  )}
                  <span className="hidden sm:inline">{isFa ? 'قفل گام' : 'Lock'}</span>
                </button>
              )}
            </div>
          )}

          {/* Laptop Keyboard Toggle */}
          {onToggleAbletonKeyboard && (
            <button
              type="button"
              onClick={onToggleAbletonKeyboard}
              title={
                isFa
                  ? 'نواختن با صفحه‌کلید لپ‌تاپ در تمام زبان‌ها فعال است'
                  : 'Play with laptop keyboard (A S D F G H J K L) — works in all keyboard layouts'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border transition-all duration-100 whitespace-nowrap ${
                abletonKeyboardEnabled
                  ? 'bg-[#38BDF8]/18 border-[#0284C7]/60 dark:border-[#38BDF8]/65 text-[#0284C7] dark:text-[#38BDF8] neon-glow-subtle font-semibold'
                  : 'glass-btn text-slate-700 dark:text-slate-300'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isFa ? `صفحه‌کلید (اکتاو ${abletonBaseOctave})` : `Keys (C${abletonBaseOctave})`}
              </span>
            </button>
          )}

          {/* Manual Sustain Pedal button */}
          {onToggleSustainPedal && (
            <button
              type="button"
              onClick={onToggleSustainPedal}
              className={`px-2.5 py-1 rounded-xl border transition-all duration-100 whitespace-nowrap ${
                sustainPedalOn
                  ? 'bg-[#EC4899]/18 border-[#EC4899] text-[#DB2777] dark:text-[#F472B6] pink-glow-subtle font-semibold'
                  : 'glass-btn text-slate-700 dark:text-slate-300'
              }`}
            >
              {isFa ? 'پدال' : 'Pedal'}
            </button>
          )}

          <div className="flex items-center gap-0.5 bg-white dark:bg-black/45 p-0.5 rounded-xl border border-slate-300 dark:border-white/12 shadow-sm">
            {([0, 1, 2, 3] as ChordInversion[]).map((inv) => (
              <button
                key={inv}
                type="button"
                onClick={() => onChangeInversion(inv)}
                className={`px-2 py-1 rounded-lg transition-all duration-100 whitespace-nowrap ${
                  activeInversion === inv
                    ? 'bg-gradient-to-r from-[#0284C7]/15 to-[#EC4899]/15 dark:from-[#38BDF8]/22 dark:to-[#EC4899]/18 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {inv === 0 ? t.invRoot : inv === 1 ? t.inv1 : inv === 2 ? t.inv2 : t.inv3}
              </button>
            ))}
          </div>

          <select
            aria-label={t.slashBassLabel}
            value={typeof activeBassQuarterStep === 'number' ? activeBassQuarterStep : 'auto'}
            onChange={(e) =>
              onChangeBassQuarterStep(e.target.value === 'auto' ? undefined : Number(e.target.value))
            }
            className="bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-slate-100 text-xs font-medium rounded-xl px-2.5 py-1 shadow-sm focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8]"
          >
            <option value="auto" className="bg-white text-slate-900 dark:bg-[#0D1322] dark:text-slate-100">
              {t.bassAuto}
            </option>
            {SELECTABLE_ROOTS.map((r) => (
              <option
                key={r.quarterStep}
                value={r.quarterStep}
                className="bg-white text-slate-900 dark:bg-[#0D1322] dark:text-slate-100"
              >
                {t.bassSlashPrefix}
                {getCompactNoteLabel(r.quarterStep, true)}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-white dark:bg-black/45 px-1.5 py-0.5 rounded-xl border border-slate-300 dark:border-white/12 shadow-sm">
            <button
              type="button"
              onClick={() => onChangeOctave(Math.max(2, activeOctave - 1))}
              className="px-1.5 py-0.5 text-slate-700 dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-[#38BDF8]"
            >
              {t.octMinus}
            </button>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold px-1" dir="ltr">
              C{activeOctave}
            </span>
            <button
              type="button"
              onClick={() => onChangeOctave(Math.min(5, activeOctave + 1))}
              className="px-1.5 py-0.5 text-slate-700 dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-[#38BDF8]"
            >
              {t.octPlus}
            </button>
          </div>

          <button
            type="button"
            onClick={() => audioEngine.playChord(activeChordNotes, instrument, 96, 1.3)}
            className="glass-btn-neon inline-flex items-center gap-1 px-3 py-1 rounded-xl font-semibold whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" />
            {t.play}
          </button>

          <button
            type="button"
            onClick={onToggleMicrotonalKeys}
            className={`px-2.5 py-1 rounded-xl border transition-colors duration-100 whitespace-nowrap ${
              showMicrotonalKeys
                ? 'bg-[#38BDF8]/18 border-[#0284C7]/60 dark:border-[#38BDF8]/65 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                : 'glass-btn text-slate-700 dark:text-slate-300'
            }`}
          >
            {t.microtonalKeysBtn}
          </button>
        </div>
      </div>

      {microtonalQuarterSteps.length > 0 && (
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-600 dark:text-slate-400 me-1">{t.microtonalTriggers}</span>
          {microtonalQuarterSteps.map((q) => {
            const midi = activeOctave * 12 + 12 + q.pitchClass12;
            const keyId = `micro-${q.quarterStep24}`;
            const isPressed = pressedMidi === keyId;
            return (
              <button
                key={keyId}
                type="button"
                onClick={() => playKey(midi, q.centOffsetFrom12Tet, keyId)}
                className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md border transition-all duration-75 ${
                  isPressed
                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white border-transparent neon-glow-subtle'
                    : 'bg-sky-50 dark:bg-white/6 hover:bg-sky-100 dark:hover:bg-white/12 text-[#0284C7] dark:text-[#38BDF8] border-sky-300 dark:border-[#38BDF8]/35'
                }`}
              >
                {isFa ? q.persianName : q.shortName} ({q.centOffsetFrom12Tet > 0 ? '+50¢' : '-50¢'})
              </button>
            );
          })}
        </div>
      )}

      {/* Luxury Blue & Pink 3-Octave Piano Keyboard Bed */}
      <div
        dir="ltr"
        className="relative h-44 select-none overflow-x-auto rounded-2xl p-1.5 bg-slate-200/90 dark:bg-black/60 border border-slate-300 dark:border-white/12 shadow-inner"
      >
        <div className="relative h-full min-w-[820px]">
          <div className="flex h-full gap-[2px]">
            {whiteKeys.map((wk) => {
              const deg = scaleDegreeMap.get(wk.pc);
              const inScale = !hasActiveScale || Boolean(deg);
              const chordNote = liveMidiSet.size > 0 ? undefined : chordNoteMap.get(wk.midi);
              const isLiveHeld = liveMidiSet.has(wk.midi);
              const isLiveBass = isLiveHeld && liveBassMidi === wk.midi;
              const isLiveRoot = isLiveHeld && liveRootPc12 === wk.pc;

              const keyId = `w-${wk.midi}`;
              const isPressed = pressedMidi === keyId;
              const isBass = isLiveBass || Boolean(chordNote?.isBass);
              const isRoot = isLiveRoot || Boolean(chordNote?.isRoot);
              const isActiveTone = isLiveHeld || Boolean(chordNote);
              const cent = chordNote?.centOffset ?? deg?.centOffsetFrom12Tet ?? 0;
              const isMicro = Math.abs(cent) >= 1;
              const abletonKey = abletonKeyboardEnabled
                ? getAbletonKeyLabelForOffset(wk.midi - abletonBaseMidi)
                : null;

              let keyClasses =
                'bg-gradient-to-b from-white to-slate-100 hover:from-white hover:to-sky-50 border-slate-300/90 text-slate-800';
              if (!inScale && !isActiveTone && !isPressed) {
                keyClasses =
                  'bg-gradient-to-b from-slate-200/80 to-slate-300/80 dark:from-[#262B36] dark:to-[#181C24] border-slate-300 dark:border-white/10 text-slate-500 opacity-60';
              } else if (isPressed) {
                keyClasses =
                  'bg-gradient-to-b from-[#38BDF8] to-[#EC4899] border-white text-white neon-key-glow';
              } else if (isBass) {
                keyClasses =
                  'bg-gradient-to-b from-[#FF8C5A] to-[#EA580C] border-[#FDBA74] text-white bass-glow-subtle';
              } else if (isRoot && !isBass) {
                keyClasses =
                  'bg-gradient-to-b from-[#FDE047] to-[#F59E0B] border-[#FEF08A] text-[#0B0802] root-glow-subtle';
              } else if (isActiveTone) {
                keyClasses =
                  'bg-gradient-to-b from-[#38BDF8] via-[#3B82F6] to-[#EC4899] border-[#BAE6FD] text-white neon-key-glow';
              } else if (deg && hasActiveScale) {
                keyClasses =
                  'bg-gradient-to-b from-[#E0F2FE] to-[#FCE7F3] dark:from-[#16304B] dark:to-[#2C1838] border-[#7DD3FC] dark:border-[#38BDF8]/55 text-[#0F172A] dark:text-sky-100';
              }

              return (
                <button
                  key={wk.midi}
                  type="button"
                  onMouseDown={() => playKey(wk.midi, cent, keyId)}
                  onMouseUp={() => setPressedMidi((cur) => (cur === keyId ? null : cur))}
                  onMouseLeave={() => setPressedMidi((cur) => (cur === keyId ? null : cur))}
                  className={`relative flex-1 h-full rounded-b-lg border transition-all duration-75 flex flex-col justify-end items-center pb-2 ${
                    isPressed || isLiveHeld ? 'translate-y-[2px] brightness-110' : ''
                  } ${keyClasses}`}
                >
                  {abletonKey && (
                    <span
                      className={`mb-auto mt-1.5 text-[10px] font-mono font-bold px-1 rounded leading-tight ${
                        isLiveHeld || isPressed
                          ? 'bg-black/75 text-[#38BDF8]'
                          : inScale
                          ? 'bg-slate-900/12 dark:bg-white/15 text-slate-800 dark:text-slate-100'
                          : 'text-slate-400/75'
                      }`}
                    >
                      {abletonKey}
                    </span>
                  )}
                  {isBass && (
                    <span className="mb-1 px-1.5 py-0.5 rounded bg-black/80 text-[#FDBA74] text-[10px] font-mono font-bold leading-none border border-[#FDBA74]/45">
                      B{isRoot ? '·R' : ''}
                    </span>
                  )}
                  {!isBass && isRoot && (
                    <span className="mb-1 px-1.5 py-0.5 rounded bg-black/80 text-[#FDE047] text-[10px] font-mono font-bold leading-none border border-[#FDE047]/45">
                      R
                    </span>
                  )}
                  {isMicro && inScale && (
                    <span className="text-[9px] font-mono font-bold opacity-85 mb-0.5">
                      {cent > 0 ? '♯½' : '♭½'}
                    </span>
                  )}
                  <span className="text-[10px] font-mono font-semibold">{wk.label}</span>
                </button>
              );
            })}
          </div>

          {blackKeys.map((bk) => {
            const deg = scaleDegreeMap.get(bk.pc);
            const inScale = !hasActiveScale || Boolean(deg);
            const chordNote = liveMidiSet.size > 0 ? undefined : chordNoteMap.get(bk.midi);
            const isLiveHeld = liveMidiSet.has(bk.midi);
            const isLiveBass = isLiveHeld && liveBassMidi === bk.midi;
            const isLiveRoot = isLiveHeld && liveRootPc12 === bk.pc;

            const keyId = `b-${bk.midi}`;
            const isPressed = pressedMidi === keyId;
            const isBass = isLiveBass || Boolean(chordNote?.isBass);
            const isRoot = isLiveRoot || Boolean(chordNote?.isRoot);
            const isActiveTone = isLiveHeld || Boolean(chordNote);
            const cent = chordNote?.centOffset ?? deg?.centOffsetFrom12Tet ?? 0;
            const leftPct = ((bk.whiteIndexBefore + 0.68) / whiteKeys.length) * 100;
            const widthPct = (0.64 / whiteKeys.length) * 100;
            const abletonKey = abletonKeyboardEnabled
              ? getAbletonKeyLabelForOffset(bk.midi - abletonBaseMidi)
              : null;

            let blackClasses =
              'bg-gradient-to-b from-[#334155] to-[#0F172A] hover:from-[#475569] hover:to-[#1E293B] border-slate-700 dark:border-white/15 text-slate-200';
            if (!inScale && !isActiveTone && !isPressed) {
              blackClasses =
                'bg-gradient-to-b from-[#64748B]/75 to-[#334155]/75 dark:from-[#1A1D24] dark:to-[#111318] border-slate-500/40 dark:border-white/8 text-slate-300 dark:text-slate-600 opacity-55';
            } else if (isPressed) {
              blackClasses =
                'bg-gradient-to-b from-[#38BDF8] to-[#EC4899] border-white text-white neon-key-glow';
            } else if (isBass) {
              blackClasses =
                'bg-gradient-to-b from-[#FF8C5A] to-[#EA580C] border-[#FDBA74] text-white bass-glow-subtle';
            } else if (isRoot && !isBass) {
              blackClasses =
                'bg-gradient-to-b from-[#FDE047] to-[#F59E0B] border-[#FEF08A] text-[#0B0802] root-glow-subtle';
            } else if (isActiveTone) {
              blackClasses =
                'bg-gradient-to-b from-[#38BDF8] via-[#3B82F6] to-[#EC4899] border-[#BAE6FD] text-white neon-key-glow';
            } else if (deg && hasActiveScale) {
              blackClasses =
                'bg-gradient-to-b from-[#0369A1] to-[#831843] border-[#38BDF8]/70 text-white';
            }

            return (
              <button
                key={bk.midi}
                type="button"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  playKey(bk.midi, cent, keyId);
                }}
                onMouseUp={() => setPressedMidi((cur) => (cur === keyId ? null : cur))}
                onMouseLeave={() => setPressedMidi((cur) => (cur === keyId ? null : cur))}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className={`absolute top-0 h-[62%] rounded-b-lg border z-10 flex flex-col justify-end items-center pb-1.5 transition-all duration-75 ${
                  isPressed || isLiveHeld ? 'translate-y-[2px] brightness-110' : ''
                } ${blackClasses}`}
              >
                {abletonKey && (
                  <span
                    className={`mb-auto mt-1 text-[9px] font-mono font-bold px-1 rounded leading-tight ${
                      isLiveHeld || isPressed ? 'bg-black/80 text-[#38BDF8]' : 'text-white/80'
                    }`}
                  >
                    {abletonKey}
                  </span>
                )}
                {isBass && (
                  <span className="mb-1 px-1 py-0.5 rounded bg-black/80 text-[#FDBA74] text-[9px] font-mono font-bold leading-none">
                    B{isRoot ? '·R' : ''}
                  </span>
                )}
                {!isBass && isRoot && (
                  <span className="mb-1 px-1 py-0.5 rounded bg-black/80 text-[#FDE047] text-[9px] font-mono font-bold leading-none">
                    R
                  </span>
                )}
                <span className="text-[9px] font-mono font-semibold leading-none">{bk.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
