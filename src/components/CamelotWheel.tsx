import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, Volume2 } from 'lucide-react';
import {
  CAMELOT_WHEEL_SECTORS,
  getCamelotSector,
  getCompatibleTransitions,
  mapScaleToCamelot,
  type CamelotSector,
} from '../theory/camelot.ts';
import { buildChordVoicing } from '../theory/chords.ts';
import { getScaleById } from '../theory/scales.ts';
import type { InstrumentType, TuningSystem } from '../theory/types.ts';
import { audioEngine } from '../audio/audioEngine.ts';

interface CamelotWheelProps {
  scaleId: string | null;
  rootQuarterStep: number;
  tuning: TuningSystem;
  instrument: InstrumentType;
  onJumpToPitchClass: (pitchClass12: number, isMajor: boolean) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeAnnularSector(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number
): string {
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, endAngle);
  const p3 = polarToCartesian(cx, cy, innerR, endAngle);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const CamelotWheel: React.FC<CamelotWheelProps> = ({
  scaleId,
  rootQuarterStep,
  tuning,
  instrument,
  onJumpToPitchClass,
}) => {
  const effectiveScaleId = scaleId ?? 'major';
  const bridge = useMemo(
    () => mapScaleToCamelot(effectiveScaleId, rootQuarterStep),
    [effectiveScaleId, rootQuarterStep]
  );

  const [selectedSector, setSelectedSector] = useState<CamelotSector>(bridge.primary);
  const activeSector = selectedSector;
  const transitions = useMemo(() => getCompatibleTransitions(activeSector), [activeSector]);
  const compatibleCodes = useMemo(
    () => new Set(transitions.map((t) => t.camelotCode)),
    [transitions]
  );
  const activeScale = useMemo(() => (scaleId ? getScaleById(scaleId) : null), [scaleId]);

  const handleSelectSector = (sector: CamelotSector) => {
    setSelectedSector(sector);
    const voicing = buildChordVoicing(
      sector.rootPitchClass12 * 2,
      sector.mode === 'B' ? 'maj' : 'min',
      tuning,
      4,
      0
    );
    audioEngine.playChord(voicing, instrument, 90, 1.1);
  };

  const cx = 220;
  const cy = 220;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <section className="xl:col-span-6 liquid-glass rounded-2xl p-5 flex flex-col items-center">
        <div className="w-full flex items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Camelot &amp; Open Key Harmonic Wheel</h2>
            <p className="text-xs text-slate-400">Outer Ring: Major (B / d) · Inner Ring: Minor (A / m)</p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedSector(bridge.primary)}
            className="px-3 py-1.5 text-xs font-medium bg-white/6 hover:bg-white/12 text-[#22FF88] rounded-lg transition-colors whitespace-nowrap"
          >
            Snap to {activeScale ? activeScale.name.replace('Dastgah-e ', '').replace('Avaz-e ', '') : 'C'} ({bridge.primary.camelotCode})
          </button>
        </div>

        <div className="mt-4 w-full max-w-[430px] aspect-square">
          <svg viewBox="0 0 440 440" className="w-full h-full select-none" role="img" aria-label="Camelot and Open Key Wheel">
            {Array.from({ length: 12 }, (_, idx) => {
              const num = idx + 1;
              const startAngle = idx * 30 - 15 + 30;
              const endAngle = startAngle + 30;
              const midAngle = (startAngle + endAngle) / 2;

              const minorSec = getCamelotSector(num, 'A');
              const majorSec = getCamelotSector(num, 'B');

              const isMinorSelected = activeSector.camelotCode === minorSec.camelotCode;
              const isMajorSelected = activeSector.camelotCode === majorSec.camelotCode;
              const isMinorCompat = compatibleCodes.has(minorSec.camelotCode);
              const isMajorCompat = compatibleCodes.has(majorSec.camelotCode);
              const isDastgahPrimary =
                bridge.primary.camelotCode === minorSec.camelotCode ||
                bridge.primary.camelotCode === majorSec.camelotCode;

              const outerLabelPos = polarToCartesian(cx, cy, 168, midAngle);
              const innerLabelPos = polarToCartesian(cx, cy, 106, midAngle);

              return (
                <g key={num}>
                  <g onClick={() => handleSelectSector(majorSec)} className="cursor-pointer">
                    <path
                      d={describeAnnularSector(cx, cy, 136, 202, startAngle + 0.8, endAngle - 0.8)}
                      fill={
                        isMajorSelected
                          ? '#22FF88'
                          : isMajorCompat
                          ? 'rgba(34, 255, 136, 0.14)'
                          : 'rgba(255, 255, 255, 0.04)'
                      }
                      stroke={
                        isMajorSelected
                          ? '#8EFFC4'
                          : isMajorCompat
                          ? '#22FF88'
                          : 'rgba(255, 255, 255, 0.12)'
                      }
                      strokeWidth={isMajorSelected ? 2 : isMajorCompat ? 1.2 : 1}
                    />
                    <text
                      x={outerLabelPos.x}
                      y={outerLabelPos.y - 6}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isMajorSelected ? '#050608' : '#f8fafc'}
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {majorSec.camelotCode} · {majorSec.openKeyCode}
                    </text>
                    <text
                      x={outerLabelPos.x}
                      y={outerLabelPos.y + 9}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isMajorSelected ? '#050608' : '#9ca3af'}
                      fontSize="10"
                      fontWeight="600"
                    >
                      {majorSec.shortKey}
                    </text>
                  </g>

                  <g onClick={() => handleSelectSector(minorSec)} className="cursor-pointer">
                    <path
                      d={describeAnnularSector(cx, cy, 74, 134, startAngle + 0.8, endAngle - 0.8)}
                      fill={
                        isMinorSelected
                          ? '#22FF88'
                          : isMinorCompat
                          ? 'rgba(34, 255, 136, 0.12)'
                          : 'rgba(255, 255, 255, 0.025)'
                      }
                      stroke={
                        isMinorSelected
                          ? '#8EFFC4'
                          : isMinorCompat
                          ? '#22FF88'
                          : 'rgba(255, 255, 255, 0.1)'
                      }
                      strokeWidth={isMinorSelected ? 2 : isMinorCompat ? 1.2 : 1}
                    />
                    <text
                      x={innerLabelPos.x}
                      y={innerLabelPos.y - 5}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isMinorSelected ? '#050608' : '#f8fafc'}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {minorSec.camelotCode} · {minorSec.openKeyCode}
                    </text>
                    <text
                      x={innerLabelPos.x}
                      y={innerLabelPos.y + 8}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={isMinorSelected ? '#050608' : '#9ca3af'}
                      fontSize="9.5"
                      fontWeight="600"
                    >
                      {minorSec.shortKey}
                    </text>
                  </g>

                  {isDastgahPrimary && (
                    <circle
                      cx={polarToCartesian(cx, cy, 208, midAngle).x}
                      cy={polarToCartesian(cx, cy, 208, midAngle).y}
                      r="3.5"
                      fill="#22FF88"
                    />
                  )}
                </g>
              );
            })}

            <circle cx={cx} cy={cy} r="66" fill="rgba(5, 6, 8, 0.85)" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
            <text x={cx} y={cy - 18} textAnchor="middle" fill="#9ca3af" fontSize="10" fontWeight="500">
              Active Sector
            </text>
            <text
              x={cx}
              y={cy + 2}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="18"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {activeSector.camelotCode} / {activeSector.openKeyCode}
            </text>
            <text x={cx} y={cy + 22} textAnchor="middle" fill="#22FF88" fontSize="12" fontWeight="600">
              {activeSector.keyName}
            </text>
          </svg>
        </div>
      </section>

      <div className="xl:col-span-6 flex flex-col gap-5">
        <section className="liquid-glass rounded-2xl p-5">
          <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-white/10">
            <div>
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#22FF88]" />
                Harmonic Key to Camelot / Open Key Bridge
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Maps tonal and microtonal centers onto harmonic mixing coordinates
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onJumpToPitchClass(activeSector.rootPitchClass12, activeSector.mode === 'B')
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22FF88] hover:bg-[#52FFA2] text-[#050608] text-xs font-semibold transition-all neon-glow-subtle whitespace-nowrap shrink-0"
            >
              Sync {activeSector.shortKey}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl liquid-glass-subtle">
              <div className="text-xs text-slate-400">Primary Harmonic Center</div>
              <div className="mt-1 text-lg font-semibold text-slate-100 font-mono tabular-nums">
                {bridge.primary.camelotCode} · {bridge.primary.openKeyCode} · {bridge.primary.shortKey}
              </div>
              <div className="text-xs text-slate-400 mt-1">{bridge.primary.keyName}</div>
            </div>
            {bridge.secondaryPivot && (
              <div className="p-3.5 rounded-xl liquid-glass-subtle">
                <div className="text-xs text-slate-400">Secondary Pivot / Modulation</div>
                <div className="mt-1 text-lg font-semibold text-[#22FF88] font-mono tabular-nums">
                  {bridge.secondaryPivot.camelotCode} · {bridge.secondaryPivot.openKeyCode} · {bridge.secondaryPivot.shortKey}
                </div>
                <div className="text-xs text-slate-400 mt-1">{bridge.secondaryPivot.keyName}</div>
              </div>
            )}
          </div>

          <p className="mt-3.5 text-xs text-slate-300 leading-relaxed">
            {bridge.microtonalNote}
          </p>
        </section>

        <section className="liquid-glass rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-100 pb-3 border-b border-white/10">
            Compatible Transitions from {activeSector.camelotCode} ({activeSector.shortKey})
          </h3>
          <div className="mt-3 divide-y divide-white/8">
            {transitions.map((t) => {
              const target = CAMELOT_WHEEL_SECTORS.find((s) => s.camelotCode === t.camelotCode)!;
              return (
                <div key={t.label} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">{t.label}</div>
                    <div className="text-xs text-slate-400 truncate">{t.relationship}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono tabular-nums text-[#22FF88] font-semibold">
                      {t.camelotCode} / {t.openKeyCode}
                    </span>
                    <span className="text-xs font-medium text-slate-200 w-10 text-right">
                      {t.shortKey}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectSector(target)}
                      className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-slate-200 transition-colors"
                      aria-label={`Audition ${t.shortKey}`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
