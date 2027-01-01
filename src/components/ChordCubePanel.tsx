import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Download,
  Music,
  Play,
  Plus,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { CHORD_LIBRARY, buildChordVoicing, formatChordSymbol } from '../theory/chords.ts';
import {
  formatCentsDeviation,
  getQuarterToneMeta,
  normalizeQuarterStep,
  quarterStepToMidiAndCents,
} from '../theory/tuning.ts';
import type {
  ChordInversion,
  ChordQuality,
  InstrumentType,
  ResolvedScaleDegree,
  TimeSignature,
  TuningSystem,
  VoicedNote,
} from '../theory/types.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { downloadOneBarChordMidi } from '../midi/chordDragMidi.ts';
import { CompactChordKeyboard, useAutoPlayOnClick } from './CompactChordKeyboard.tsx';
import { useLanguage } from '../i18n/translations.tsx';

interface ChordCubePanelProps {
  rootQuarterStep: number;
  tuning: TuningSystem;
  instrument: InstrumentType;
  bpm: number;
  timeSignature: TimeSignature;
  activeOctave: number;
  scaleDegrees: ResolvedScaleDegree[];
  activeChordQuality: ChordQuality;
  onSelectRoot: (rootQS: number) => void;
  onSelectChord: (
    rootQS: number,
    quality: ChordQuality,
    inversion?: ChordInversion,
    bassQuarterStep?: number
  ) => void;
  onAddChordToProgression: (
    rootQS: number,
    quality: ChordQuality,
    degreeLabel?: string,
    inversion?: ChordInversion,
    bassQuarterStep?: number
  ) => void;
}

interface CubeFaceConfig {
  id: string;
  labelFa: string;
  labelEn: string;
  faceTransform: string;
  viewRx: number;
  viewRy: number;
}

const CHORD_CUBE_FACES: CubeFaceConfig[] = [
  { id: 'triads', labelFa: 'سه‌صدایی', labelEn: 'Triads', faceTransform: 'rotateY(0deg)', viewRx: 0, viewRy: 0 },
  { id: 'sevenths', labelFa: 'هفتم', labelEn: '7ths', faceTransform: 'rotateY(90deg)', viewRx: 0, viewRy: -90 },
  { id: 'extended', labelFa: 'نهم و گسترده', labelEn: 'Extended', faceTransform: 'rotateY(180deg)', viewRx: 0, viewRy: -180 },
  { id: 'altered', labelFa: 'آلتره و جاز', labelEn: 'Altered', faceTransform: 'rotateY(-90deg)', viewRx: 0, viewRy: 90 },
  { id: 'persian', labelFa: 'ایرانی و مدال', labelEn: 'Persian', faceTransform: 'rotateX(90deg)', viewRx: -90, viewRy: 0 },
  { id: 'inversions', labelFa: 'معکوس و بیس', labelEn: 'Inversions', faceTransform: 'rotateX(-90deg)', viewRx: 90, viewRy: 0 },
];

const CHROMATIC_STEPS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const MICROTONAL_STEPS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23];

const CHORD_FACE_QUALITIES: Record<number, ChordQuality[]> = {
  0: ['maj', 'min', 'dim', 'aug', 'sus2', 'sus4', '5'],
  1: ['maj7', 'm7', '7', 'm7b5', 'dim7', 'mMaj7', '6', 'm6'],
  2: ['add9', 'madd9', 'maj9', 'm9', '9', '11', 'm11', '13'],
  3: ['7alt', '7b9', '7#9', '7#11', '7b13', 'maj7#11'],
  4: ['neutral', 'neutral7', 'quartal', 'koronModal', 'sus2', 'min'],
};

const FACE_NORMALS: Array<[number, number, number]> = [
  [0, 0, 1],
  [1, 0, 0],
  [0, 0, -1],
  [-1, 0, 0],
  [0, -1, 0],
  [0, 1, 0],
];

function getFrontMostFaceIndex(rxDeg: number, ryDeg: number): number {
  const rx = (rxDeg * Math.PI) / 180;
  const ry = (ryDeg * Math.PI) / 180;
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);

  let bestIdx = 0;
  let bestZ = -Infinity;

  for (let i = 0; i < FACE_NORMALS.length; i++) {
    const [nx, ny, nz] = FACE_NORMALS[i];
    const z1 = -nx * sinY + nz * cosY;
    const z2 = ny * sinX + z1 * cosX;
    if (z2 > bestZ) {
      bestZ = z2;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export const ChordCubePanel: React.FC<ChordCubePanelProps> = ({
  rootQuarterStep,
  tuning,
  instrument,
  bpm,
  timeSignature,
  activeOctave,
  scaleDegrees,
  activeChordQuality,
  onSelectRoot,
  onSelectChord,
  onAddChordToProgression,
}) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';
  const autoPlayOnClick = useAutoPlayOnClick();

  const [selectedRootQS, setSelectedRootQS] = useState<number>(rootQuarterStep);
  const [showMicroNotes, setShowMicroNotes] = useState<boolean>(false);
  const [selectedChordSpec, setSelectedChordSpec] = useState<{
    quality: ChordQuality;
    inversion: ChordInversion;
    bassQuarterStep?: number;
  }>({
    quality: activeChordQuality,
    inversion: 0,
    bassQuarterStep: undefined,
  });

  // Chord cube orientation
  const [chordActiveFace, setChordActiveFace] = useState<number>(0);
  const [chordRot, setChordRot] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [isDraggingChords, setIsDraggingChords] = useState<boolean>(false);
  const [revealKey, setRevealKey] = useState<number>(0);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    baseRx: number;
    baseRy: number;
    moved: boolean;
  } | null>(null);

  const [cubeSize, setCubeSize] = useState<number>(286);

  useEffect(() => {
    const updateSize = () => {
      setCubeSize(window.innerWidth < 640 ? 248 : 288);
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    setSelectedRootQS(rootQuarterStep);
  }, [rootQuarterStep]);

  const halfZ = cubeSize / 2;

  const scalePcSet = useMemo(
    () => new Set(scaleDegrees.map((d) => normalizeQuarterStep(d.quarterStep24))),
    [scaleDegrees]
  );

  const frontChordFaceIdx = useMemo(
    () => (isDraggingChords ? getFrontMostFaceIndex(chordRot.rx, chordRot.ry) : chordActiveFace),
    [isDraggingChords, chordRot.rx, chordRot.ry, chordActiveFace]
  );

  const previewNotes: VoicedNote[] = useMemo(
    () =>
      buildChordVoicing(
        selectedRootQS,
        selectedChordSpec.quality,
        tuning,
        activeOctave,
        selectedChordSpec.inversion,
        selectedChordSpec.bassQuarterStep
      ),
    [selectedRootQS, selectedChordSpec, tuning, activeOctave]
  );

  const previewSymbol = useMemo(
    () =>
      formatChordSymbol(
        selectedRootQS,
        selectedChordSpec.quality,
        tuning,
        selectedChordSpec.bassQuarterStep
      ),
    [selectedRootQS, selectedChordSpec, tuning]
  );

  const previewDef = CHORD_LIBRARY[selectedChordSpec.quality] ?? CHORD_LIBRARY.maj;
  const rootMeta = getQuarterToneMeta(selectedRootQS);

  const inversionItems = useMemo(() => {
    const q = selectedChordSpec.quality;
    const normRoot = normalizeQuarterStep(selectedRootQS);
    return [
      { id: 'inv-0', label: isFa ? 'حالت پایه' : 'Root Pos', inv: 0 as ChordInversion, bass: undefined as number | undefined },
      { id: 'inv-1', label: isFa ? 'معکوس ۱' : '1st Inv', inv: 1 as ChordInversion, bass: undefined as number | undefined },
      { id: 'inv-2', label: isFa ? 'معکوس ۲' : '2nd Inv', inv: 2 as ChordInversion, bass: undefined as number | undefined },
      { id: 'inv-3', label: isFa ? 'معکوس ۳' : '3rd Inv', inv: 3 as ChordInversion, bass: undefined as number | undefined },
      { id: 'slash-5', label: formatChordSymbol(normRoot, q, tuning, normalizeQuarterStep(normRoot + 14)), inv: 0 as ChordInversion, bass: normalizeQuarterStep(normRoot + 14) },
      { id: 'slash-3', label: formatChordSymbol(normRoot, q, tuning, normalizeQuarterStep(normRoot + 8)), inv: 0 as ChordInversion, bass: normalizeQuarterStep(normRoot + 8) },
      { id: 'slash-b7', label: formatChordSymbol(normRoot, q, tuning, normalizeQuarterStep(normRoot + 20)), inv: 0 as ChordInversion, bass: normalizeQuarterStep(normRoot + 20) },
      { id: 'slash-4', label: formatChordSymbol(normRoot, q, tuning, normalizeQuarterStep(normRoot + 10)), inv: 0 as ChordInversion, bass: normalizeQuarterStep(normRoot + 10) },
    ];
  }, [selectedRootQS, selectedChordSpec.quality, tuning, isFa]);

  const goToChordFace = (idx: number) => {
    const face = CHORD_CUBE_FACES[idx];
    setChordActiveFace(idx);
    setChordRot((prev) => {
      const deltaY = ((((face.viewRy - prev.ry) % 360) + 540) % 360) - 180;
      return { rx: face.viewRx, ry: prev.ry + deltaY };
    });
  };

  const playNoteNow = (qs: number) => {
    const { midi, centOffset } = quarterStepToMidiAndCents(qs, activeOctave, tuning);
    audioEngine.triggerNote(midi, centOffset, instrument, 96, 1.0);
  };

  const playChordNow = (
    quality: ChordQuality,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    const voiced = buildChordVoicing(
      selectedRootQS,
      quality,
      tuning,
      activeOctave,
      inversion,
      bassQuarterStep
    );
    audioEngine.playChord(voiced, instrument, 96, 1.45);
  };

  const handleSelectNote = (qs: number) => {
    setSelectedRootQS(qs);
    onSelectRoot(qs);
    if (autoPlayOnClick) {
      playNoteNow(qs);
    }
    onSelectChord(qs, selectedChordSpec.quality, selectedChordSpec.inversion, selectedChordSpec.bassQuarterStep);
    setChordActiveFace(0);
    setChordRot({ rx: 0, ry: 0 });
    setRevealKey((k) => k + 1);
  };

  const handleSelectChord = (
    quality: ChordQuality,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    setSelectedChordSpec({ quality, inversion, bassQuarterStep });
    if (autoPlayOnClick) {
      playChordNow(quality, inversion, bassQuarterStep);
    }
    onSelectChord(selectedRootQS, quality, inversion, bassQuarterStep);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseRx: chordRot.rx,
      baseRy: chordRot.ry,
      moved: false,
    };
    setIsDraggingChords(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
    setChordRot({
      rx: Math.max(-90, Math.min(90, drag.baseRx - dy * 0.45)),
      ry: drag.baseRy + dx * 0.55,
    });
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    if (!drag) return;
    setIsDraggingChords(false);
    if (drag.moved) {
      goToChordFace(getFrontMostFaceIndex(chordRot.rx, chordRot.ry));
    }
    dragRef.current = null;
  };

  const noteSteps = showMicroNotes ? MICROTONAL_STEPS : CHROMATIC_STEPS;

  return (
    <section className="liquid-glass rounded-2xl p-5 md:p-6 flex flex-col gap-6 overflow-hidden">
      {/* Unified Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-[#EC4899] text-white flex items-center justify-center shadow-md shrink-0">
            <Box className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base md:text-lg font-display font-bold text-slate-900 dark:text-slate-100">
              {isFa ? 'مکعب کورد سه‌بعدی' : '3D Chord Cube'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isFa
                ? 'نت پایه را از جدول نت‌ها انتخاب کنید تا آکوردهای آن روی مکعب نمایش داده شوند.'
                : 'Select a root note from the grid below to explore its chords on the 3D cube.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-bold shadow-sm">
            <Music className="w-3.5 h-3.5 text-[#38BDF8] dark:text-[#DB2777]" />
            <span>{isFa ? 'نت فعال:' : 'Root:'}</span>
            <span className="font-key" dir="ltr">{rootMeta.shortName}</span>
            {isFa && <span className="font-medium opacity-85">({rootMeta.persianName})</span>}
          </span>
          <button
            type="button"
            onClick={() => goToChordFace(0)}
            title={isFa ? 'بازنشانی زاویه مکعب' : 'Reset cube angle'}
            className="p-2 rounded-xl glass-btn text-slate-700 dark:text-slate-300"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* CLEAN GRID VIEW OF ALL 12 NOTES */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
            {isFa ? '۱. انتخاب نت پایه (کلیک برای پخش و نمایش آکوردها)' : '1. Choose Root Note'}
          </span>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-black/40 p-0.5 rounded-xl border border-slate-200 dark:border-white/12 text-[11px]">
            <button
              type="button"
              onClick={() => setShowMicroNotes(false)}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                !showMicroNotes
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isFa ? '۱۲ پرده استاندارد' : '12-TET'}
            </button>
            <button
              type="button"
              onClick={() => setShowMicroNotes(true)}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                showMicroNotes
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isFa ? 'ربع‌پرده ایرانی' : 'Quarter-Tones'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-2" dir="ltr">
          {noteSteps.map((qs) => {
            const meta = getQuarterToneMeta(qs);
            const active = normalizeQuarterStep(qs) === normalizeQuarterStep(selectedRootQS);
            const inActiveScale = scalePcSet.size > 0 && scalePcSet.has(qs);

            return (
              <div
                key={`grid-note-${qs}`}
                className={`relative rounded-2xl flex flex-col items-stretch border-2 transition-all duration-150 ${
                  active
                    ? 'bg-gradient-to-br from-[#0EA5E9] to-[#EC4899] text-white border-white shadow-[0_8px_22px_rgba(236,72,153,0.38)] scale-[1.03]'
                    : meta.isQuarterTone
                    ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/14 dark:hover:bg-amber-500/24 border-amber-300/80 dark:border-amber-400/40 text-amber-950 dark:text-amber-100'
                    : inActiveScale
                    ? 'bg-sky-50 hover:bg-sky-100 dark:bg-[#38BDF8]/14 dark:hover:bg-[#38BDF8]/24 border-sky-400/70 dark:border-[#38BDF8]/50 text-slate-900 dark:text-white'
                    : 'bg-white hover:bg-sky-50 dark:bg-white/6 dark:hover:bg-white/14 border-slate-200 dark:border-white/12 text-slate-900 dark:text-slate-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectNote(qs)}
                  className="w-full py-3 px-2 flex flex-col items-center justify-center gap-1 text-center cursor-pointer active:scale-95 transition-transform"
                >
                  <span className="font-key text-lg sm:text-xl font-extrabold leading-none tracking-tight">
                    {meta.shortName}
                  </span>
                  <span
                    className={`text-[11px] font-semibold leading-tight truncate max-w-full ${
                      active ? 'text-white/95' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isFa ? meta.persianName : meta.isQuarterTone ? '¼ tone' : meta.accidental === 'natural' ? 'nat' : 'acc'}
                  </span>
                </button>
                {!autoPlayOnClick && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playNoteNow(qs);
                    }}
                    title={isFa ? `پخش نت ${meta.shortName}` : `Play ${meta.shortName}`}
                    aria-label={isFa ? `پخش نت ${meta.shortName}` : `Play ${meta.shortName}`}
                    className={`absolute top-1 right-1 p-1 rounded-lg transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/25 hover:bg-white/40 text-white'
                        : 'bg-slate-200/80 hover:bg-[#0EA5E9] hover:text-white dark:bg-white/15 dark:hover:bg-[#38BDF8] dark:hover:text-slate-950 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Volume2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. 3D CHORD CUBE + INTEGRATED LIVE PREVIEW */}
      <div
        key={`chord-stage-${revealKey}`}
        className="cube-reveal-in grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pt-4 border-t border-slate-200 dark:border-white/10"
      >
        {/* Left: 3D Chord Cube */}
        <div className="lg:col-span-6 flex flex-col items-center gap-4">
          <div className="w-full flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {isFa ? '۲. مکعب آکوردهای ' : '2. Chord Cube for '}
              <span className="font-key text-[#DB2777] dark:text-[#F472B6]" dir="ltr">
                {rootMeta.shortName}
              </span>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isFa ? 'برای چرخاندن روی حاشیه بکشید یا وجه را انتخاب کنید' : 'Drag edge to spin or pick a face'}
            </span>
          </div>

          <div
            className="chord-cube-scene w-full flex items-center justify-center rounded-3xl bg-slate-100/80 dark:bg-black/30 border border-slate-200/80 dark:border-white/10 select-none touch-none cursor-grab active:cursor-grabbing"
            style={{ height: cubeSize + 84 }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <div
              className="chord-cube-3d"
              style={{
                width: cubeSize,
                height: cubeSize,
                transform: `translateZ(-${halfZ}px) rotateX(${chordRot.rx}deg) rotateY(${chordRot.ry}deg)`,
                transition: isDraggingChords
                  ? 'none'
                  : 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {CHORD_CUBE_FACES.map((face, fIdx) => {
                const isFront = fIdx === frontChordFaceIdx;
                return (
                  <div
                    key={face.id}
                    className={`chord-cube-face rounded-2xl p-3.5 flex flex-col gap-2.5 bg-white dark:bg-[#11182C] border-2 shadow-xl ${
                      isFront
                        ? 'border-[#EC4899]/75 shadow-[0_0_28px_rgba(236,72,153,0.18)]'
                        : 'border-sky-300/50 dark:border-[#38BDF8]/35 opacity-95'
                    }`}
                    style={{
                      transform: `${face.faceTransform} translateZ(${halfZ}px)`,
                      pointerEvents: isFront && !isDraggingChords ? 'auto' : 'none',
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold pb-1.5 border-b border-slate-200 dark:border-white/10">
                      <span className="text-[#DB2777] dark:text-[#F472B6]">
                        {isFa ? face.labelFa : face.labelEn}
                      </span>
                      <span className="font-key text-[#0369A1] dark:text-[#38BDF8]" dir="ltr">
                        {rootMeta.shortName}
                      </span>
                    </div>

                    {fIdx < 5 ? (
                      <div className="grid grid-cols-2 gap-1.5 flex-1 content-center" dir="ltr">
                        {(CHORD_FACE_QUALITIES[fIdx] ?? []).map((quality) => {
                          const def = CHORD_LIBRARY[quality];
                          const sym = formatChordSymbol(selectedRootQS, quality, tuning);
                          const isSelected =
                            selectedChordSpec.quality === quality &&
                            selectedChordSpec.inversion === 0 &&
                            selectedChordSpec.bassQuarterStep === undefined;
                          const isMajor = quality === 'maj';
                          const isMinor = quality === 'min';
                          const tileCls = isSelected
                            ? isMinor
                              ? 'bg-[#EC4899] text-white border-white shadow-md'
                              : isMajor
                              ? 'bg-[#0EA5E9] text-white border-white shadow-md'
                              : 'bg-gradient-to-br from-[#0EA5E9] to-[#EC4899] text-white border-white shadow-md'
                            : isMajor
                            ? 'bg-sky-100 hover:bg-sky-200 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 border-sky-400/80 dark:border-sky-400/50 text-sky-950 dark:text-sky-100'
                            : isMinor
                            ? 'bg-pink-100 hover:bg-pink-200 dark:bg-pink-500/20 dark:hover:bg-pink-500/30 border-pink-400/80 dark:border-pink-400/50 text-pink-950 dark:text-pink-100'
                            : def.isMicrotonal
                            ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 border-amber-300 dark:border-amber-400/40 text-amber-900 dark:text-amber-200'
                            : 'bg-slate-50 hover:bg-sky-50 dark:bg-white/8 dark:hover:bg-[#38BDF8]/20 border-slate-200 dark:border-white/14 text-slate-900 dark:text-slate-100';

                          return (
                            <div
                              key={`${face.id}-${quality}`}
                              className={`relative rounded-xl border transition-all duration-100 ${tileCls}`}
                            >
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => handleSelectChord(quality, 0, undefined)}
                                className="w-full px-2 py-2 flex flex-col items-center justify-center text-center active:scale-95 cursor-pointer"
                              >
                                <span className="font-key text-xs font-bold leading-tight truncate max-w-full">
                                  {sym}
                                </span>
                                <span
                                  className={`text-[9px] mt-0.5 truncate max-w-full font-semibold ${
                                    isSelected
                                      ? 'text-white/95'
                                      : isMajor
                                      ? 'text-sky-800 dark:text-sky-200'
                                      : isMinor
                                      ? 'text-pink-800 dark:text-pink-200'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {isFa
                                    ? isMajor
                                      ? 'ماژور · شاد'
                                      : isMinor
                                      ? 'مینور · ملایم'
                                      : def.persianName
                                    : def.name.split(' ')[0]}
                                </span>
                              </button>
                              {!autoPlayOnClick && (
                                <button
                                  type="button"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    playChordNow(quality, 0, undefined);
                                  }}
                                  title={isFa ? `پخش ${sym}` : `Play ${sym}`}
                                  aria-label={isFa ? `پخش ${sym}` : `Play ${sym}`}
                                  className={`absolute top-1 right-1 p-0.5 rounded-md cursor-pointer ${
                                    isSelected
                                      ? 'bg-white/25 hover:bg-white/40 text-white'
                                      : 'bg-slate-200/80 hover:bg-[#0EA5E9] hover:text-white dark:bg-white/15 dark:hover:bg-[#38BDF8] dark:hover:text-slate-950 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  <Volume2 className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5 flex-1 content-center" dir="ltr">
                        {inversionItems.map((item) => {
                          const isSelected =
                            selectedChordSpec.inversion === item.inv &&
                            selectedChordSpec.bassQuarterStep === item.bass;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={() => handleSelectChord(selectedChordSpec.quality, item.inv, item.bass)}
                              className={`rounded-xl px-2 py-2.5 border text-center font-key text-[11px] font-semibold transition-all duration-100 active:scale-95 truncate cursor-pointer ${
                                isSelected
                                  ? 'bg-gradient-to-br from-[#0EA5E9] to-[#EC4899] text-white border-white shadow-md'
                                  : 'bg-slate-50 hover:bg-pink-50 dark:bg-white/8 dark:hover:bg-[#EC4899]/20 border-slate-200 dark:border-white/14 text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 6 Chord Face Switch Buttons */}
          <div className="w-full grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {CHORD_CUBE_FACES.map((face, idx) => {
              const active = idx === chordActiveFace;
              return (
                <button
                  key={`face-btn-${face.id}`}
                  type="button"
                  onClick={() => goToChordFace(idx)}
                  className={`py-2 px-1.5 rounded-xl text-[11px] font-semibold border transition-all truncate ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 border-transparent shadow-sm'
                      : 'bg-slate-100 dark:bg-white/6 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-sky-50 dark:hover:bg-white/12'
                  }`}
                >
                  {isFa ? face.labelFa : face.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Integrated Live Preview Panel */}
        <div className="lg:col-span-6 rounded-2xl bg-slate-50 dark:bg-black/35 border border-slate-200 dark:border-white/12 p-5 flex flex-col gap-4 h-full justify-between">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]">
                <Volume2 className="w-4 h-4" />
                {isFa ? 'پیش‌نمایش زنده آکورد' : 'Live Chord Preview'}
              </span>
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-lg bg-pink-100 text-pink-800 dark:bg-pink-500/20 dark:text-pink-300">
                {isFa ? previewDef.persianName : previewDef.name}
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-4xl font-key font-extrabold text-slate-900 dark:text-slate-100" dir="ltr">
                {previewSymbol}
              </span>
              <span className="text-xs font-key text-slate-500 dark:text-slate-400" dir="ltr">
                C{activeOctave} ·{' '}
                {selectedChordSpec.inversion === 0
                  ? isFa
                    ? 'پایه'
                    : 'Root'
                  : `${isFa ? 'معکوس' : 'Inv'} ${selectedChordSpec.inversion}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-key" dir="ltr">
              {previewNotes.map((n, i) => (
                <span
                  key={`${n.midi}-${i}`}
                  className={`px-2.5 py-1 rounded-lg border font-semibold ${
                    n.isBass
                      ? 'bg-orange-50 dark:bg-orange-500/15 border-orange-300 dark:border-orange-400/40 text-orange-700 dark:text-orange-300'
                      : n.isRoot
                      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-200'
                      : 'bg-sky-50 dark:bg-[#38BDF8]/12 border-sky-200 dark:border-[#38BDF8]/30 text-[#0369A1] dark:text-[#38BDF8]'
                  }`}
                >
                  {n.isBass ? '[B] ' : n.isRoot ? '[R] ' : ''}
                  {n.shortName}
                  {Math.abs(n.centOffset) >= 1 ? ` (${formatCentsDeviation(n.centOffset)})` : ''}
                </span>
              ))}
            </div>
          </div>

          <div className="w-full">
            <CompactChordKeyboard
              notes={previewNotes}
              size="card"
              chordLabel={previewSymbol}
              onClick={() => audioEngine.playChord(previewNotes, instrument, 96, 1.45)}
              octaveLabel={`C${activeOctave} · ${isFa ? previewDef.persianName : previewDef.name}`}
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
              {isFa
                ? 'کلاویه پیش‌نمایش را به ابلتون بکشید یا با دکمه زیر فایل میدی ۱ میزانه بگیرید.'
                : 'Drag the preview keyboard to Ableton Live or download the 1-bar .mid file below.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => audioEngine.playChord(previewNotes, instrument, 96, 1.45)}
              className="glass-btn-neon inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold"
            >
              <Play className="w-3.5 h-3.5" />
              {isFa ? 'پخش پیش‌نمایش' : 'Audition'}
            </button>

            <button
              type="button"
              onClick={() => downloadOneBarChordMidi(previewNotes, bpm, timeSignature, previewSymbol)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-sky-50 dark:bg-white/8 dark:hover:bg-[#38BDF8]/18 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-white/15 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
              {isFa ? 'دانلود میدی (۱ میزان)' : 'Download 1-Bar .mid'}
            </button>

            <button
              type="button"
              onClick={() =>
                onAddChordToProgression(
                  selectedRootQS,
                  selectedChordSpec.quality,
                  undefined,
                  selectedChordSpec.inversion,
                  selectedChordSpec.bassQuarterStep
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white hover:brightness-110 transition-all shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              {isFa ? 'افزودن به پروگرشن' : 'Add to Progression'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
