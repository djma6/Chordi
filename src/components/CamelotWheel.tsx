import React, { useEffect, useMemo, useState } from 'react';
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
import { useLanguage } from '../i18n/translations.tsx';
import { useAutoPlayOnClick } from './CompactChordKeyboard.tsx';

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

const CAMELOT_HOUR_COLORS: Record<number, string> = {
  1: '#0284C7',  // Deep Cyan / Azure
  2: '#0EA5E9',  // Vivid Sky Blue
  3: '#2563EB',  // Royal Blue
  4: '#4F46E5',  // Deep Indigo
  5: '#CA8A04',  // Rich Gold
  6: '#D97706',  // Deep Amber
  7: '#EA580C',  // Burnt Orange
  8: '#E11D48',  // Crimson Rose
  9: '#DB2777',  // Deep Magenta / Pink
  10: '#9333EA', // Royal Purple
  11: '#6D28D9', // Violet
  12: '#1D4ED8', // Cobalt Blue
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const CamelotWheel: React.FC<CamelotWheelProps> = ({
  scaleId,
  rootQuarterStep,
  tuning,
  instrument,
  onJumpToPitchClass,
}) => {
  const { lang, t } = useLanguage();
  const effectiveScaleId = scaleId ?? 'major';
  const bridge = useMemo(
    () => mapScaleToCamelot(effectiveScaleId, rootQuarterStep),
    [effectiveScaleId, rootQuarterStep]
  );

  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const el = document.documentElement;
    const update = () => setIsDark(el.classList.contains('dark'));
    update();
    const obs = new MutationObserver(update);
    obs.observe(el, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const [selectedSector, setSelectedSector] = useState<CamelotSector>(bridge.primary);
  const activeSector = selectedSector;
  const activeHex = CAMELOT_HOUR_COLORS[activeSector.camelotNumber] ?? '#0284C7';
  const transitions = useMemo(() => getCompatibleTransitions(activeSector), [activeSector]);
  const compatibleCodes = useMemo(
    () => new Set(transitions.map((t) => t.camelotCode)),
    [transitions]
  );
  const activeScale = useMemo(() => (scaleId ? getScaleById(scaleId) : null), [scaleId]);

  const autoPlayOnClick = useAutoPlayOnClick();

  const playSectorChordNow = (sector: CamelotSector) => {
    const voicing = buildChordVoicing(
      sector.rootPitchClass12 * 2,
      sector.mode === 'B' ? 'maj' : 'min',
      tuning,
      4,
      0
    );
    audioEngine.playChord(voicing, instrument, 90, 1.1);
  };

  const handleSelectSector = (sector: CamelotSector) => {
    setSelectedSector(sector);
    if (autoPlayOnClick) {
      playSectorChordNow(sector);
    }
  };

  const cx = 220;
  const cy = 220;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <section className="xl:col-span-6 liquid-glass rounded-2xl p-5 flex flex-col items-center">
        <div className="w-full flex items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">{t.camelotTitle}</h2>
            <p className="text-xs text-slate-400">{t.camelotSub}</p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedSector(bridge.primary)}
            className="px-3 py-1.5 text-xs font-medium bg-white/6 hover:bg-white/12 text-[#0284C7] dark:text-[#38BDF8] rounded-lg transition-colors whitespace-nowrap"
          >
            {t.snapTo}{' '}
            {activeScale
              ? lang === 'fa'
                ? activeScale.persianName
                : activeScale.name.replace('Dastgah-e ', '').replace('Avaz-e ', '')
              : 'C'}{' '}
            ({bridge.primary.camelotCode})
          </button>
        </div>

        <div className="mt-4 w-full max-w-[430px] aspect-square" dir="ltr">
          <svg
            viewBox="0 0 440 440"
            className="w-full h-full select-none"
            role="img"
            aria-label={t.camelotTitle}
          >
            <defs>
              <filter id="camelot-active-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <radialGradient id="camelot-center-glass" cx="50%" cy="35%" r="65%">
                {isDark ? (
                  <>
                    <stop offset="0%" stopColor="rgba(255,255,255,0.14)" />
                    <stop offset="55%" stopColor="rgba(12,16,24,0.88)" />
                    <stop offset="100%" stopColor="rgba(5,7,11,0.96)" />
                  </>
                ) : (
                  <>
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="68%" stopColor="#F1F5F9" />
                    <stop offset="100%" stopColor="#E2E8F0" />
                  </>
                )}
              </radialGradient>
            </defs>

            {Array.from({ length: 12 }, (_, idx) => {
              const num = idx + 1;
              const hex = CAMELOT_HOUR_COLORS[num] ?? '#0284C7';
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

              const majorFill = isMajorSelected
                ? hexToRgba(hex, isDark ? 0.94 : 0.96)
                : isMajorCompat
                ? hexToRgba(hex, isDark ? 0.44 : 0.56)
                : hexToRgba(hex, isDark ? 0.24 : 0.28);
              const majorStroke = isMajorSelected
                ? isDark ? '#FFFFFF' : '#0F172A'
                : isMajorCompat
                ? hexToRgba(hex, 0.98)
                : hexToRgba(hex, isDark ? 0.5 : 0.72);

              const minorFill = isMinorSelected
                ? hexToRgba(hex, isDark ? 0.9 : 0.94)
                : isMinorCompat
                ? hexToRgba(hex, isDark ? 0.36 : 0.48)
                : hexToRgba(hex, isDark ? 0.16 : 0.2);
              const minorStroke = isMinorSelected
                ? isDark ? '#FFFFFF' : '#0F172A'
                : isMinorCompat
                ? hexToRgba(hex, 0.95)
                : hexToRgba(hex, isDark ? 0.4 : 0.62);

              const majorTextMain = isMajorSelected
                ? '#FFFFFF'
                : isDark
                ? '#F8FAFC'
                : '#0F172A';
              const majorTextSub = isMajorSelected
                ? 'rgba(255,255,255,0.92)'
                : isDark
                ? 'rgba(241,245,249,0.82)'
                : '#1E293B';
              const minorTextMain = isMinorSelected
                ? '#FFFFFF'
                : isDark
                ? '#F8FAFC'
                : '#0F172A';
              const minorTextSub = isMinorSelected
                ? 'rgba(255,255,255,0.92)'
                : isDark
                ? 'rgba(226,232,240,0.8)'
                : '#1E293B';

              return (
                <g key={num}>
                  <g
                    onClick={() => handleSelectSector(majorSec)}
                    className="cursor-pointer transition-opacity hover:opacity-95"
                    filter={isMajorSelected ? 'url(#camelot-active-glow)' : undefined}
                  >
                    <path
                      d={describeAnnularSector(cx, cy, 136, 202, startAngle + 0.9, endAngle - 0.9)}
                      fill={majorFill}
                      stroke={majorStroke}
                      strokeWidth={isMajorSelected ? 2.2 : isMajorCompat ? 1.5 : 0.9}
                    />
                    <text
                      x={outerLabelPos.x}
                      y={outerLabelPos.y - 6}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={majorTextMain}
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
                      fill={majorTextSub}
                      fontSize="10"
                      fontWeight="600"
                    >
                      {majorSec.shortKey}
                    </text>
                  </g>

                  <g
                    onClick={() => handleSelectSector(minorSec)}
                    className="cursor-pointer transition-opacity hover:opacity-95"
                    filter={isMinorSelected ? 'url(#camelot-active-glow)' : undefined}
                  >
                    <path
                      d={describeAnnularSector(cx, cy, 74, 134, startAngle + 0.9, endAngle - 0.9)}
                      fill={minorFill}
                      stroke={minorStroke}
                      strokeWidth={isMinorSelected ? 2.2 : isMinorCompat ? 1.5 : 0.9}
                    />
                    <text
                      x={innerLabelPos.x}
                      y={innerLabelPos.y - 5}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={minorTextMain}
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
                      fill={minorTextSub}
                      fontSize="9.5"
                      fontWeight="600"
                    >
                      {minorSec.shortKey}
                    </text>
                  </g>

                  {isDastgahPrimary && (
                    <circle
                      cx={polarToCartesian(cx, cy, 209, midAngle).x}
                      cy={polarToCartesian(cx, cy, 209, midAngle).y}
                      r="4"
                      fill={hex}
                      stroke="#FFFFFF"
                      strokeWidth="1"
                    />
                  )}
                </g>
              );
            })}

            <circle
              cx={cx}
              cy={cy}
              r="66"
              fill="url(#camelot-center-glass)"
              stroke={hexToRgba(activeHex, isDark ? 0.78 : 0.95)}
              strokeWidth={isDark ? '2' : '2.5'}
            />
            <text
              x={cx}
              y={cy - 18}
              textAnchor="middle"
              fill={isDark ? '#CBD5E1' : '#334155'}
              fontSize="10"
              fontWeight="600"
            >
              {t.activeSector}
            </text>
            <text
              x={cx}
              y={cy + 2}
              textAnchor="middle"
              fill={isDark ? '#FFFFFF' : '#0F172A'}
              fontSize="18"
              fontWeight="800"
              fontFamily="JetBrains Mono, monospace"
            >
              {activeSector.camelotCode} / {activeSector.openKeyCode}
            </text>
            <text x={cx} y={cy + 22} textAnchor="middle" fill={activeHex} fontSize="12" fontWeight="800">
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
                <Compass className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                {t.bridgeTitle}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {t.bridgeSub}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!autoPlayOnClick && (
                <button
                  type="button"
                  onClick={() => playSectorChordNow(activeSector)}
                  title={lang === 'fa' ? `پخش آکورد ${activeSector.shortKey}` : `Play ${activeSector.shortKey}`}
                  className="p-1.5 rounded-lg bg-slate-200/80 hover:bg-[#0EA5E9] hover:text-white dark:bg-white/12 dark:hover:bg-[#38BDF8] dark:hover:text-slate-950 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onJumpToPitchClass(activeSector.rootPitchClass12, activeSector.mode === 'B')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0EA5E9] hover:brightness-110 text-white text-xs font-semibold transition-all neon-glow-subtle whitespace-nowrap"
              >
                {t.syncBtn} {activeSector.shortKey}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl liquid-glass-subtle">
              <div className="text-xs text-slate-400">{t.primaryCenter}</div>
              <div className="mt-1 text-lg font-semibold text-slate-100 font-mono tabular-nums" dir="ltr">
                {bridge.primary.camelotCode} · {bridge.primary.openKeyCode} · {bridge.primary.shortKey}
              </div>
              <div className="text-xs text-slate-400 mt-1">{bridge.primary.keyName}</div>
            </div>
            {bridge.secondaryPivot && (
              <div className="p-3.5 rounded-xl liquid-glass-subtle">
                <div className="text-xs text-slate-400">{t.secondaryPivot}</div>
                <div className="mt-1 text-lg font-semibold text-[#0284C7] dark:text-[#38BDF8] font-mono tabular-nums" dir="ltr">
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
            {t.compatibleFrom} {activeSector.camelotCode} ({activeSector.shortKey})
          </h3>
          <div className="mt-3 divide-y divide-white/8">
            {transitions.map((tr) => {
              const target = CAMELOT_WHEEL_SECTORS.find((s) => s.camelotCode === tr.camelotCode)!;
              return (
                <div key={tr.label} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100">{tr.label}</div>
                    <div className="text-xs text-slate-400 truncate">{tr.relationship}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono tabular-nums text-[#0284C7] dark:text-[#38BDF8] font-semibold" dir="ltr">
                      {tr.camelotCode} / {tr.openKeyCode}
                    </span>
                    <span className="text-xs font-medium text-slate-200 w-10 text-end" dir="ltr">
                      {tr.shortKey}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectSector(target)}
                      className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-slate-200 transition-colors"
                      aria-label={lang === 'fa' ? `پخش آزمایشی ${tr.shortKey}` : `Audition ${tr.shortKey}`}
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
