import React, { useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import {
  QUARTER_TONE_TABLE,
  SELECTABLE_ROOTS,
  getCompactNoteLabel,
  getQuarterToneMeta,
  normalizePitchClass12,
} from '../theory/tuning.ts';
import type {
  ChordInversion,
  InstrumentType,
  ResolvedScaleDegree,
  VoicedNote,
} from '../theory/types.ts';
import { audioEngine } from '../audio/audioEngine.ts';

interface PianoKeyboardProps {
  degrees: ResolvedScaleDegree[];
  activeChordNotes: VoicedNote[];
  activeChordLabel: string;
  activeInversion: ChordInversion;
  activeBassQuarterStep?: number;
  activeOctave: number;
  instrument: InstrumentType;
  showMicrotonalKeys: boolean;
  onToggleMicrotonalKeys: () => void;
  onChangeInversion: (inv: ChordInversion) => void;
  onChangeBassQuarterStep: (bass?: number) => void;
  onChangeOctave: (oct: number) => void;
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
  onToggleMicrotonalKeys,
  onChangeInversion,
  onChangeBassQuarterStep,
  onChangeOctave,
}) => {
  const [pressedMidi, setPressedMidi] = useState<string | null>(null);

  const viewStartOctave = Math.max(1, Math.min(4, activeOctave - 1));
  const startMidi = (viewStartOctave + 1) * 12;
  const totalSemitones = 36;

  const scaleDegreeMap = useMemo(() => {
    const map = new Map<number, ResolvedScaleDegree>();
    degrees.forEach((d) => map.set(d.pitchClass12, d));
    return map;
  }, [degrees]);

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

  const bassNote = useMemo(() => activeChordNotes.find((n) => n.isBass) ?? activeChordNotes[0], [activeChordNotes]);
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
    audioEngine.triggerNote(midi, centOffset, instrument, 96, 1.0);
    window.setTimeout(() => setPressedMidi((cur) => (cur === keyId ? null : cur)), 220);
  };

  return (
    <div className="liquid-glass rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-100">Keyboard &amp; Bass Visualization</h3>
          <span className="text-xs font-mono text-[#22FF88] font-semibold">
            {activeChordLabel}
          </span>
          <span className="text-xs text-slate-400">
            <strong className="text-[#FF5A1F]">B</strong> Bass{bassNote ? ` (${bassNote.shortName})` : ''}
            <span className="mx-1.5 text-slate-600">·</span>
            <strong className="text-amber-300">R</strong> Root{rootNote ? ` (${rootNote.shortName})` : ''}
            <span className="mx-1.5 text-slate-600">·</span>
            <strong className="text-[#22FF88]">●</strong> Chord Tones
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-0.5 bg-black/45 p-0.5 rounded-lg border border-white/12">
            {([0, 1, 2, 3] as ChordInversion[]).map((inv) => (
              <button
                key={inv}
                type="button"
                onClick={() => onChangeInversion(inv)}
                className={`px-2.5 py-1 rounded-md transition-all whitespace-nowrap ${
                  activeInversion === inv
                    ? 'bg-[#22FF88]/20 text-[#22FF88] font-medium shadow-[0_0_10px_rgba(34,255,136,0.2)]'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {inv === 0 ? 'Root' : inv === 1 ? '1st Inv' : inv === 2 ? '2nd Inv' : '3rd Inv'}
              </button>
            ))}
          </div>

          <select
            aria-label="Custom Bass Note"
            value={typeof activeBassQuarterStep === 'number' ? activeBassQuarterStep : 'auto'}
            onChange={(e) =>
              onChangeBassQuarterStep(e.target.value === 'auto' ? undefined : Number(e.target.value))
            }
            className="bg-black/45 border border-white/15 text-slate-200 text-xs rounded-lg px-2.5 py-1"
          >
            <option value="auto">Bass: Auto (Inversion)</option>
            {SELECTABLE_ROOTS.map((r) => (
              <option key={r.quarterStep} value={r.quarterStep}>
                Bass: /{getCompactNoteLabel(r.quarterStep, true)}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-black/45 px-1.5 py-0.5 rounded-lg border border-white/12">
            <button
              type="button"
              onClick={() => onChangeOctave(Math.max(2, activeOctave - 1))}
              className="px-1.5 py-0.5 text-slate-300 hover:text-[#22FF88]"
            >
              Oct −
            </button>
            <span className="font-mono tabular-nums text-slate-100 px-1">C{activeOctave}</span>
            <button
              type="button"
              onClick={() => onChangeOctave(Math.min(5, activeOctave + 1))}
              className="px-1.5 py-0.5 text-slate-300 hover:text-[#22FF88]"
            >
              Oct +
            </button>
          </div>

          <button
            type="button"
            onClick={() => audioEngine.playChord(activeChordNotes, instrument, 96, 1.3)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] font-semibold transition-all neon-glow-subtle whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Play
          </button>

          <button
            type="button"
            onClick={onToggleMicrotonalKeys}
            className={`px-2.5 py-1 rounded-lg border transition-colors whitespace-nowrap ${
              showMicrotonalKeys
                ? 'bg-[#22FF88]/18 border-[#22FF88]/60 text-[#22FF88]'
                : 'bg-black/45 border-white/12 text-slate-400 hover:text-slate-100'
            }`}
          >
            24-TET
          </button>
        </div>
      </div>

      {microtonalQuarterSteps.length > 0 && (
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 mr-1">Microtonal Triggers:</span>
          {microtonalQuarterSteps.map((q) => {
            const midi = activeOctave * 12 + 12 + q.pitchClass12;
            const keyId = `micro-${q.quarterStep24}`;
            const isPressed = pressedMidi === keyId;
            return (
              <button
                key={keyId}
                type="button"
                onClick={() => playKey(midi, q.centOffsetFrom12Tet, keyId)}
                className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md border transition-all ${
                  isPressed
                    ? 'bg-[#22FF88] text-[#050608] border-[#22FF88] neon-glow-subtle'
                    : 'bg-white/6 hover:bg-white/12 text-[#22FF88] border-[#22FF88]/35'
                }`}
              >
                {q.shortName} ({q.centOffsetFrom12Tet > 0 ? '+50¢' : '-50¢'})
              </button>
            );
          })}
        </div>
      )}

      {/* Glossy 3-Octave Piano Keyboard Bed */}
      <div className="relative h-40 select-none overflow-x-auto rounded-xl p-1 bg-black/50 border border-white/10">
        <div className="relative h-full min-w-[820px]">
          <div className="flex h-full gap-[2px]">
            {whiteKeys.map((wk) => {
              const deg = scaleDegreeMap.get(wk.pc);
              const chordNote = chordNoteMap.get(wk.midi);
              const keyId = `w-${wk.midi}`;
              const isPressed = pressedMidi === keyId;
              const isBass = Boolean(chordNote?.isBass);
              const isRoot = Boolean(chordNote?.isRoot);
              const cent = chordNote?.centOffset ?? deg?.centOffsetFrom12Tet ?? 0;
              const isMicro = Math.abs(cent) >= 1;

              let keyClasses =
                'bg-gradient-to-b from-slate-100 to-slate-300 hover:from-white hover:to-slate-200 border-slate-400/70 text-slate-800';
              if (isPressed) {
                keyClasses =
                  'bg-gradient-to-b from-[#6EFFB3] to-[#22FF88] border-[#8EFFC4] text-[#050608] neon-key-glow';
              } else if (isBass) {
                keyClasses =
                  'bg-gradient-to-b from-[#FF8457] to-[#FF4D12] border-[#FF9E7A] text-white bass-glow-subtle';
              } else if (isRoot) {
                keyClasses =
                  'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-200 text-[#050608] root-glow-subtle';
              } else if (chordNote) {
                keyClasses =
                  'bg-gradient-to-b from-[#6EFFB3] to-[#1CE876] border-[#7DFFB8] text-[#050608] neon-key-glow';
              } else if (deg) {
                keyClasses =
                  'bg-gradient-to-b from-[#ECFFF4] to-[#C8F5DC] border-[#78D8A3] text-[#0B2216]';
              }

              return (
                <button
                  key={wk.midi}
                  type="button"
                  onMouseDown={() => playKey(wk.midi, cent, keyId)}
                  className={`relative flex-1 h-full rounded-b-lg border transition-all flex flex-col justify-end items-center pb-2 ${keyClasses}`}
                >
                  {isBass && (
                    <span className="mb-1 px-1.5 py-0.5 rounded bg-black/75 text-[#FF8559] text-[10px] font-mono font-bold leading-none border border-[#FF8559]/40">
                      B{isRoot ? '·R' : ''}
                    </span>
                  )}
                  {!isBass && isRoot && (
                    <span className="mb-1 px-1.5 py-0.5 rounded bg-black/75 text-amber-300 text-[10px] font-mono font-bold leading-none border border-amber-300/40">
                      R
                    </span>
                  )}
                  {isMicro && (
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
            const chordNote = chordNoteMap.get(bk.midi);
            const keyId = `b-${bk.midi}`;
            const isPressed = pressedMidi === keyId;
            const isBass = Boolean(chordNote?.isBass);
            const isRoot = Boolean(chordNote?.isRoot);
            const cent = chordNote?.centOffset ?? deg?.centOffsetFrom12Tet ?? 0;
            const leftPct = ((bk.whiteIndexBefore + 0.68) / whiteKeys.length) * 100;
            const widthPct = (0.64 / whiteKeys.length) * 100;

            let blackClasses =
              'bg-gradient-to-b from-[#232936] to-[#0D1017] hover:from-[#2D3546] hover:to-[#151A25] border-white/15 text-slate-300';
            if (isPressed) {
              blackClasses =
                'bg-gradient-to-b from-[#6EFFB3] to-[#22FF88] border-[#9CFFD0] text-[#050608] neon-key-glow';
            } else if (isBass) {
              blackClasses =
                'bg-gradient-to-b from-[#FF8457] to-[#FF4D12] border-[#FF9E7A] text-white bass-glow-subtle';
            } else if (isRoot) {
              blackClasses =
                'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-200 text-[#050608] root-glow-subtle';
            } else if (chordNote) {
              blackClasses =
                'bg-gradient-to-b from-[#6EFFB3] to-[#1CE876] border-[#8EFFC4] text-[#050608] neon-key-glow';
            } else if (deg) {
              blackClasses =
                'bg-gradient-to-b from-[#1E3B2B] to-[#102218] border-[#22FF88]/45 text-[#8EF5BC]';
            }

            return (
              <button
                key={bk.midi}
                type="button"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  playKey(bk.midi, cent, keyId);
                }}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className={`absolute top-0 h-[62%] rounded-b-lg border z-10 flex flex-col justify-end items-center pb-1.5 transition-all ${blackClasses}`}
              >
                {isBass && (
                  <span className="mb-1 px-1 py-0.5 rounded bg-black/80 text-[#FF8559] text-[9px] font-mono font-bold leading-none">
                    B{isRoot ? '·R' : ''}
                  </span>
                )}
                {!isBass && isRoot && (
                  <span className="mb-1 px-1 py-0.5 rounded bg-black/80 text-amber-300 text-[9px] font-mono font-bold leading-none">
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
