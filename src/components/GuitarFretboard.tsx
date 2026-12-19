import React, { useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { GUITAR_TUNINGS, solveGuitarVoicings } from '../theory/guitarVoicings.ts';
import { normalizePitchClass12 } from '../theory/tuning.ts';
import type {
  ChordQuality,
  GuitarTuningId,
  ResolvedScaleDegree,
  TuningSystem,
} from '../theory/types.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { useLanguage } from '../i18n/translations.tsx';

interface GuitarFretboardProps {
  degrees: ResolvedScaleDegree[];
  activeChordRoot: number;
  activeChordQuality: ChordQuality;
  activeChordLabel: string;
  tuningSystem: TuningSystem;
}

const FRET_COUNT = 12;
const INLAY_FRETS = new Set([3, 5, 7, 9, 12]);

export const GuitarFretboard: React.FC<GuitarFretboardProps> = ({
  degrees,
  activeChordRoot,
  activeChordQuality,
  activeChordLabel,
  tuningSystem,
}) => {
  const { t, lang } = useLanguage();
  const [guitarTuning, setGuitarTuning] = useState<GuitarTuningId>('standard');
  const [voicingIndex, setVoicingIndex] = useState<number>(0);
  const [showScaleOverlay, setShowScaleOverlay] = useState<boolean>(true);

  const tuningSpec = GUITAR_TUNINGS[guitarTuning];
  const voicings = useMemo(
    () => solveGuitarVoicings(activeChordRoot, activeChordQuality, guitarTuning, tuningSystem),
    [activeChordRoot, activeChordQuality, guitarTuning, tuningSystem]
  );

  const activeVoicing = voicings[voicingIndex % Math.max(1, voicings.length)] ?? null;
  const lowestSoundingString = useMemo(() => {
    if (!activeVoicing) return -1;
    return activeVoicing.frets.findIndex((f) => f !== null);
  }, [activeVoicing]);

  const scalePcMap = useMemo(() => {
    const map = new Map<number, ResolvedScaleDegree>();
    degrees.forEach((d) => map.set(d.pitchClass12, d));
    return map;
  }, [degrees]);

  const handleStrumChord = () => {
    if (activeVoicing && activeVoicing.notes.length > 0) {
      audioEngine.playChord(activeVoicing.notes, 'guitar', 96, 1.5);
    }
  };

  const stringsDisplayOrder = [5, 4, 3, 2, 1, 0];

  return (
    <div className="liquid-glass rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-100">{t.fretboardTitle}</h3>
          <span className="text-xs font-mono text-[#0284C7] dark:text-[#38BDF8] font-semibold" dir="ltr">
            {activeChordLabel}
          </span>
          <span className="text-xs text-slate-400">{tuningSpec.description}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t.fretboardTitle}
            value={guitarTuning}
            onChange={(e) => {
              setGuitarTuning(e.target.value as GuitarTuningId);
              setVoicingIndex(0);
            }}
            className="bg-black/45 border border-white/12 text-slate-100 text-xs rounded-lg px-2.5 py-1.5 backdrop-blur-md"
          >
            {Object.values(GUITAR_TUNINGS).map((gt) => (
              <option key={gt.id} value={gt.id}>
                {gt.name}
              </option>
            ))}
          </select>

          {voicings.length > 1 && (
            <div className="flex items-center gap-1 bg-black/45 p-0.5 rounded-lg border border-white/10">
              {voicings.map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVoicingIndex(idx)}
                  className={`px-2 py-1 text-xs rounded-md transition-all ${
                    idx === voicingIndex % voicings.length
                      ? 'bg-[#0EA5E9]/20 text-[#0284C7] dark:text-[#38BDF8] font-medium shadow-[0_0_10px_rgba(56,189,248,0.2)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lang === 'fa' ? `حالت ${idx + 1}` : `Pos ${idx + 1}`}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowScaleOverlay((s) => !s)}
            className={`px-2.5 py-1 text-xs rounded-lg border transition-all ${
              showScaleOverlay
                ? 'bg-[#0EA5E9]/15 border-[#38BDF8]/60 text-[#0284C7] dark:text-[#38BDF8] shadow-[0_0_10px_rgba(56,189,248,0.18)]'
                : 'bg-black/40 border-white/12 text-slate-300'
            }`}
          >
            {t.scaleTonesBtn}
          </button>

          <button
            type="button"
            onClick={handleStrumChord}
            disabled={!activeVoicing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0EA5E9] hover:brightness-110 disabled:opacity-40 text-white text-xs font-semibold transition-all neon-glow-subtle whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" />
            {t.strum}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto" dir="ltr">
        <div className="min-w-[760px] liquid-glass-subtle rounded-xl p-3">
          <div className="grid grid-cols-[56px_repeat(13,minmax(0,1fr))] items-center mb-1.5 text-[11px] font-mono tabular-nums text-slate-500">
            <div className="text-center">{t.strCol}</div>
            {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => (
              <div
                key={fret}
                className={`text-center ${INLAY_FRETS.has(fret) ? 'text-[#0284C7] dark:text-[#38BDF8]/90 font-semibold' : ''}`}
              >
                {fret === 0 ? t.openFret : fret}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {stringsDisplayOrder.map((stringIdx) => {
              const openMidi = tuningSpec.openStringsMidi[stringIdx];
              const stringLabel = tuningSpec.labels[stringIdx];
              const assignedFret = activeVoicing ? activeVoicing.frets[stringIdx] : null;
              const stringCent = activeVoicing ? activeVoicing.stringCentOffsets[stringIdx] : 0;
              const isBassString = stringIdx === lowestSoundingString;

              return (
                <div
                  key={stringIdx}
                  className="grid grid-cols-[56px_repeat(13,minmax(0,1fr))] items-center relative"
                >
                  <div className="flex items-center justify-between pr-2 text-xs font-mono tabular-nums">
                    <span className="text-slate-400">{stringLabel}</span>
                    <span
                      className={
                        assignedFret === null
                          ? 'text-slate-600'
                          : assignedFret === 0
                          ? 'text-[#0284C7] dark:text-[#38BDF8] font-bold'
                          : 'text-slate-500'
                      }
                    >
                      {assignedFret === null ? '×' : assignedFret === 0 ? '○' : ''}
                    </span>
                  </div>

                  {Array.from({ length: FRET_COUNT + 1 }, (_, fret) => {
                    const midi = openMidi + fret;
                    const pc = normalizePitchClass12(midi);
                    const scaleDeg = scalePcMap.get(pc);
                    const isChordDot = assignedFret === fret;
                    const cent = isChordDot ? stringCent : scaleDeg?.centOffsetFrom12Tet ?? 0;
                    const hasMicro = Math.abs(cent) >= 1;

                    return (
                      <button
                        key={fret}
                        type="button"
                        onClick={() => audioEngine.triggerNote(midi, cent, 'guitar', 98, 1.3)}
                        className={`relative h-7 flex items-center justify-center border-r ${
                          fret === 0 ? 'border-r-2 border-r-slate-300/70 bg-white/5' : 'border-r-white/10'
                        } hover:bg-white/10 transition-colors`}
                      >
                        <span
                          className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-slate-500/55 pointer-events-none"
                          style={{ height: `${1 + (5 - stringIdx) * 0.35}px` }}
                        />

                        {isChordDot ? (
                          <span
                            className={`relative z-10 w-6 h-6 rounded-full font-mono text-[10px] font-bold flex items-center justify-center ${
                              isBassString
                                ? 'bg-gradient-to-b from-[#FF7A45] to-[#FF4A0A] text-white bass-glow-subtle'
                                : 'bg-gradient-to-b from-[#38BDF8] to-[#EC4899] text-white neon-glow-subtle'
                            }`}
                          >
                            {isBassString ? 'B' : hasMicro ? `${scaleDeg?.shortName ?? '♪'}*` : scaleDeg?.shortName.slice(0, 2) ?? '●'}
                          </span>
                        ) : showScaleOverlay && scaleDeg ? (
                          <span
                            className={`relative z-10 w-5 h-5 rounded-full text-[9px] font-mono font-semibold flex items-center justify-center border backdrop-blur-md ${
                              scaleDeg.role === 'tonic-ist'
                                ? 'bg-[#FF5A1F]/25 border-[#FF5A1F] text-[#FF946E]'
                                : scaleDeg.role === 'shahed'
                                ? 'bg-[#0EA5E9]/20 border-[#38BDF8]/70 text-[#0284C7] dark:text-[#38BDF8]'
                                : 'bg-black/50 border-white/20 text-slate-200'
                            }`}
                          >
                            {scaleDeg.shortName.slice(0, 2)}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {activeVoicing && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
          <span dir="ltr">
            {t.fretsPrefix} {activeVoicing.frets.map((f) => (f === null ? 'X' : f)).join(' · ')}
          </span>
          {activeVoicing.stringCentOffsets.some((c) => Math.abs(c) >= 1) && (
            <span className="text-[#0284C7] dark:text-[#38BDF8]">
              * {t.microGuitarNote} ({activeVoicing.stringCentOffsets.filter((c) => c !== 0)[0]}¢)
            </span>
          )}
        </div>
      )}
    </div>
  );
};
