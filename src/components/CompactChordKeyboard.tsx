import React, { createContext, useContext, useMemo } from 'react';
import { normalizePitchClass12 } from '../theory/tuning.ts';
import type { InstrumentType, TimeSignature, VoicedNote } from '../theory/types.ts';
import { attachChordMidiDragData } from '../midi/chordDragMidi.ts';

interface PreviewStudioContextValue {
  instrument: InstrumentType;
  bpm: number;
  timeSignature: TimeSignature;
  autoPlayOnClick: boolean;
}

/**
 * Shared visual instrument + transport + auto-play context so every compact chord preview card
 * automatically switches between Miniature Piano Keyboard and Miniature Guitar Fretboard,
 * supports dragging a 1-bar MIDI file, and respects the Settings auto-play toggle.
 */
const PreviewInstrumentContext = createContext<PreviewStudioContextValue>({
  instrument: 'piano',
  bpm: 120,
  timeSignature: '4/4',
  autoPlayOnClick: true,
});

export const PreviewInstrumentProvider: React.FC<{
  instrument: InstrumentType;
  bpm?: number;
  timeSignature?: TimeSignature;
  autoPlayOnClick?: boolean;
  children: React.ReactNode;
}> = ({ instrument, bpm = 120, timeSignature = '4/4', autoPlayOnClick = true, children }) => (
  <PreviewInstrumentContext.Provider value={{ instrument, bpm, timeSignature, autoPlayOnClick }}>
    {children}
  </PreviewInstrumentContext.Provider>
);

export function usePreviewInstrument(): InstrumentType {
  return useContext(PreviewInstrumentContext).instrument;
}

export function usePreviewTransport(): { bpm: number; timeSignature: TimeSignature } {
  const ctx = useContext(PreviewInstrumentContext);
  return { bpm: ctx.bpm, timeSignature: ctx.timeSignature };
}

export function useAutoPlayOnClick(): boolean {
  return useContext(PreviewInstrumentContext).autoPlayOnClick;
}

interface CompactChordKeyboardProps {
  notes: VoicedNote[];
  size?: 'card' | 'inline';
  octaveLabel?: string;
  chordLabel?: string;
  className?: string;
  /** Optional explicit override; otherwise follows global active Piano / Guitar mode */
  instrumentOverride?: InstrumentType;
  /** Optional click handler so clicking the chord diagram directly plays or selects it */
  onClick?: () => void;
}

const WHITE_KEY_PCS = [
  { pc: 0, label: 'C' },
  { pc: 2, label: 'D' },
  { pc: 4, label: 'E' },
  { pc: 5, label: 'F' },
  { pc: 7, label: 'G' },
  { pc: 9, label: 'A' },
  { pc: 11, label: 'B' },
];

const BLACK_KEY_PCS = [
  { pc: 1, whiteIndexBefore: 0 },
  { pc: 3, whiteIndexBefore: 1 },
  { pc: 6, whiteIndexBefore: 3 },
  { pc: 8, whiteIndexBefore: 4 },
  { pc: 10, whiteIndexBefore: 5 },
];

// Standard 6-string guitar open MIDI pitches (low E2 to high E4)
const GUITAR_OPEN_STRINGS = [40, 45, 50, 55, 59, 64];

/**
 * Compact 6-string x 5-fret SVG guitar chord diagram preview.
 * Finds playable chord-tone frettings on frets 0..5 with Bass marked orange-red ("B").
 */
const CompactGuitarFretboard: React.FC<{
  notes: VoicedNote[];
  size: 'card' | 'inline';
  octaveLabel?: string;
  chordLabel?: string;
  className?: string;
  onClick?: () => void;
}> = ({ notes, size, octaveLabel, chordLabel, className = '', onClick }) => {
  const isInline = size === 'inline';
  const { bpm, timeSignature } = usePreviewTransport();
  const dragLabel = chordLabel ?? notes.map((n) => n.shortName).join('-');

  const chordPcs = useMemo(() => {
    const set = new Set<number>();
    notes.forEach((n) => set.add(normalizePitchClass12(n.midi)));
    return set;
  }, [notes]);

  const bassPc = useMemo(() => {
    const explicit = notes.find((n) => n.isBass);
    return normalizePitchClass12((explicit ?? notes[0])?.midi ?? 0);
  }, [notes]);

  // Compute one fret position per string (lowest matching fret 0..5, prioritizing bass on low strings)
  const stringMarks = useMemo(() => {
    return GUITAR_OPEN_STRINGS.map((openMidi, sIdx) => {
      const openPc = normalizePitchClass12(openMidi);
      // Prefer exact open string or fret 1..4 for clean playable box shape
      let foundFret: number | null = null;
      let isBass = false;
      for (let fret = 0; fret <= 5; fret++) {
        const pc = (openPc + fret) % 12;
        if (chordPcs.has(pc)) {
          // On low strings 0..2, try to match bass pitch class if within 0..4
          if (sIdx <= 2 && pc === bassPc && fret <= 4) {
            foundFret = fret;
            isBass = true;
            break;
          }
          if (foundFret === null && fret <= 4) {
            foundFret = fret;
            isBass = pc === bassPc && sIdx <= 2;
          }
        }
      }
      return { sIdx, fret: foundFret, isBass };
    });
  }, [chordPcs, bassPc]);

  const w = isInline ? 96 : 132;
  const h = isInline ? 30 : 48;
  const padX = isInline ? 10 : 14;
  const padTop = isInline ? 6 : 10;
  const padBot = isInline ? 4 : 6;
  const fretCount = 4;
  const gridW = w - padX * 2;
  const gridH = h - padTop - padBot;

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onClick();
              }
            }
          : undefined
      }
      className={`w-full select-none ${
        onClick ? 'cursor-pointer hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-md transition-all' : 'cursor-grab'
      } active:cursor-grabbing ${className}`}
      dir="ltr"
      draggable={notes.length > 0}
      onDragStart={(e) => {
        e.stopPropagation();
        attachChordMidiDragData(e, notes, bpm, timeSignature, dragLabel);
      }}
      title={
        onClick
          ? `${dragLabel} — Click to play / Drag to DAW (1 bar @ ${bpm} BPM)`
          : `${dragLabel} — Drag to DAW (1 bar @ ${bpm} BPM)`
      }
    >
      <div
        className={`relative w-full ${isInline ? 'h-7' : 'h-11'} rounded-md bg-slate-100 dark:bg-slate-900/90 border border-slate-300 dark:border-white/15 flex items-center justify-center overflow-hidden px-1`}
        aria-hidden="true"
      >
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full">
          {/* Nut & Frets (vertical lines = frets, horizontal lines = 6 strings) */}
          <line
            x1={padX}
            y1={padTop}
            x2={padX}
            y2={padTop + gridH}
            stroke="currentColor"
            className="text-slate-600 dark:text-slate-300"
            strokeWidth="2.2"
          />
          {Array.from({ length: fretCount }, (_, f) => {
            const x = padX + ((f + 1) / fretCount) * gridW;
            return (
              <line
                key={f}
                x1={x}
                y1={padTop}
                x2={x}
                y2={padTop + gridH}
                stroke="currentColor"
                className="text-slate-300 dark:text-white/20"
                strokeWidth="1"
              />
            );
          })}

          {/* 6 Strings (top = high E, bottom = low E) */}
          {GUITAR_OPEN_STRINGS.map((_, sIdx) => {
            const y = padTop + ((5 - sIdx) / 5) * gridH;
            return (
              <line
                key={sIdx}
                x1={padX}
                y1={y}
                x2={padX + gridW}
                y2={y}
                stroke="currentColor"
                className="text-slate-400 dark:text-white/30"
                strokeWidth={0.7 + (5 - sIdx) * 0.08}
              />
            );
          })}

          {/* Fretted / Open / Muted Markers */}
          {stringMarks.map((mark) => {
            const y = padTop + ((5 - mark.sIdx) / 5) * gridH;
            if (mark.fret === null) {
              return (
                <text
                  key={mark.sIdx}
                  x={padX - 6}
                  y={y + 2.5}
                  textAnchor="middle"
                  fontSize={isInline ? '5.5' : '6.5'}
                  className="fill-slate-400 dark:fill-slate-500 font-mono"
                >
                  ×
                </text>
              );
            }
            if (mark.fret === 0) {
              return (
                <circle
                  key={mark.sIdx}
                  cx={padX - 5.5}
                  cy={y}
                  r={isInline ? 2.1 : 2.6}
                  fill="none"
                  stroke={mark.isBass ? '#FF5A1F' : '#0EA5E9'}
                  strokeWidth="1.4"
                />
              );
            }
            const clampedFret = Math.min(fretCount, mark.fret);
            const x = padX + ((clampedFret - 0.5) / fretCount) * gridW;
            return (
              <g key={mark.sIdx}>
                <circle
                  cx={x}
                  cy={y}
                  r={isInline ? 2.8 : 3.7}
                  fill={mark.isBass ? '#FF5A1F' : '#3B82F6'}
                  stroke={mark.isBass ? '#FFD1C1' : '#F472B6'}
                  strokeWidth={isInline ? 0.6 : 0.9}
                />
                {mark.isBass && !isInline && (
                  <text
                    x={x}
                    y={y + 1.8}
                    textAnchor="middle"
                    fontSize="4.6"
                    fontWeight="bold"
                    fill="#ffffff"
                    className="font-mono"
                  >
                    B
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {octaveLabel && !isInline && (
        <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>{octaveLabel}</span>
          <span>
            {notes[0] ? `B: ${notes[0].shortName}${Math.floor(notes[0].midi / 12) - 1}` : ''}
          </span>
        </div>
      )}
    </div>
  );
};

/**
 * Miniature chord preview that automatically renders either:
 * - 1-octave Piano Keyboard (when Piano mode is active)
 * - 6-string Guitar Fretboard (when Guitar mode is active)
 * Colors match Chordi's luxury Blue/Pink theme with orange-red Bass ("B").
 */
export const CompactChordKeyboard: React.FC<CompactChordKeyboardProps> = ({
  notes,
  size = 'card',
  octaveLabel,
  chordLabel,
  className = '',
  instrumentOverride,
  onClick,
}) => {
  const ctxInstrument = usePreviewInstrument();
  const { bpm, timeSignature } = usePreviewTransport();
  const activeInstrument = instrumentOverride ?? ctxInstrument;
  const dragLabel = chordLabel ?? notes.map((n) => n.shortName).join('-');

  const pcStatusMap = useMemo(() => {
    const map = new Map<number, { isBass: boolean; isRoot: boolean; midi: number }>();
    notes.forEach((n, idx) => {
      const pc = normalizePitchClass12(n.midi);
      const isBass = Boolean(n.isBass || idx === 0);
      const isRoot = Boolean(n.isRoot);
      const prev = map.get(pc);
      if (!prev || isBass) {
        map.set(pc, {
          isBass: Boolean(prev?.isBass || isBass),
          isRoot: Boolean(prev?.isRoot || isRoot),
          midi: n.midi,
        });
      }
    });
    return map;
  }, [notes]);

  if (activeInstrument === 'guitar') {
    return (
      <CompactGuitarFretboard
        notes={notes}
        size={size}
        octaveLabel={octaveLabel}
        chordLabel={dragLabel}
        className={className}
        onClick={onClick}
      />
    );
  }

  const isInline = size === 'inline';
  const heightClass = isInline ? 'h-7' : 'h-11';

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onClick();
              }
            }
          : undefined
      }
      className={`w-full select-none ${
        onClick ? 'cursor-pointer hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-md transition-all' : 'cursor-grab'
      } active:cursor-grabbing ${className}`}
      dir="ltr"
      draggable={notes.length > 0}
      onDragStart={(e) => {
        e.stopPropagation();
        attachChordMidiDragData(e, notes, bpm, timeSignature, dragLabel);
      }}
      title={
        onClick
          ? `${dragLabel} — Click to play / Drag to DAW (1 bar @ ${bpm} BPM)`
          : `${dragLabel} — Drag to DAW (1 bar @ ${bpm} BPM)`
      }
    >
      <div
        className={`relative w-full ${heightClass} rounded-md bg-slate-200 dark:bg-black/60 border border-slate-300 dark:border-white/12 p-[2px] overflow-hidden`}
        aria-hidden="true"
      >
        {/* 7 White Keys */}
        <div className="flex h-full gap-[1.5px]">
          {WHITE_KEY_PCS.map((wk) => {
            const hit = pcStatusMap.get(wk.pc);
            const isBass = Boolean(hit?.isBass);
            const isChordTone = Boolean(hit);

            let keyClass =
              'bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-700';
            if (isBass) {
              keyClass =
                'bg-gradient-to-b from-[#FF8457] to-[#FF4D12] border-[#FF9E7A] text-white shadow-[0_0_10px_rgba(255,90,31,0.55)]';
            } else if (isChordTone) {
              keyClass =
                'bg-gradient-to-b from-[#38BDF8] to-[#EC4899] border-[#7DD3FC] text-white shadow-[0_0_10px_rgba(56,189,248,0.45)]';
            }

            return (
              <div
                key={wk.pc}
                className={`relative flex-1 h-full rounded-b-[3px] border flex flex-col justify-end items-center ${
                  isInline ? 'pb-[1px]' : 'pb-[3px]'
                } transition-colors ${keyClass}`}
              >
                {isBass ? (
                  <span
                    className={`font-mono font-extrabold leading-none ${
                      isInline ? 'text-[8px]' : 'text-[9px]'
                    } text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]`}
                  >
                    B
                  </span>
                ) : isChordTone ? (
                  <span
                    className={`rounded-full bg-white/95 ${
                      isInline ? 'w-1 h-1 mb-[1px]' : 'w-1.5 h-1.5 mb-[1px]'
                    }`}
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        {/* 5 Black Keys */}
        {BLACK_KEY_PCS.map((bk) => {
          const hit = pcStatusMap.get(bk.pc);
          const isBass = Boolean(hit?.isBass);
          const isChordTone = Boolean(hit);
          const leftPct = ((bk.whiteIndexBefore + 0.67) / 7) * 100;
          const widthPct = (0.64 / 7) * 100;

          let blackClass = 'bg-gradient-to-b from-[#1E293B] to-[#0F172A] border-slate-700';
          if (isBass) {
            blackClass =
              'bg-gradient-to-b from-[#FF8457] to-[#FF4D12] border-[#FF9E7A] shadow-[0_0_10px_rgba(255,90,31,0.6)]';
          } else if (isChordTone) {
            blackClass =
              'bg-gradient-to-b from-[#38BDF8] to-[#EC4899] border-[#F9A8D4] shadow-[0_0_10px_rgba(236,72,153,0.5)]';
          }

          return (
            <div
              key={bk.pc}
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              className={`absolute top-[2px] h-[58%] rounded-b-[3px] border z-10 flex flex-col justify-end items-center ${
                isInline ? 'pb-[1px]' : 'pb-[2px]'
              } transition-colors ${blackClass}`}
            >
              {isBass ? (
                <span
                  className={`font-mono font-extrabold leading-none ${
                    isInline ? 'text-[7px]' : 'text-[8px]'
                  } text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.75)]`}
                >
                  B
                </span>
              ) : isChordTone ? (
                <span className="w-1 h-1 rounded-full bg-white/95" />
              ) : null}
            </div>
          );
        })}
      </div>

      {octaveLabel && !isInline && (
        <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>{octaveLabel}</span>
          <span>
            {notes[0] ? `B: ${notes[0].shortName}${Math.floor(notes[0].midi / 12) - 1}` : ''}
          </span>
        </div>
      )}
    </div>
  );
};
