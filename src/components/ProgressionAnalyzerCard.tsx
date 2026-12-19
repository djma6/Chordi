import React, { useMemo } from 'react';
import { Activity, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import { analyzeProgressionOffline } from '../theory/progressionAnalysis.ts';
import type { ProgressionBar, TuningSystem } from '../theory/types.ts';
import { useLanguage } from '../i18n/translations.tsx';

interface ProgressionAnalyzerCardProps {
  bars: ProgressionBar[];
  bpm: number;
  tuning: TuningSystem;
  activeBarIndex: number | null;
  onSelectBar?: (bar: ProgressionBar) => void;
}

export const ProgressionAnalyzerCard: React.FC<ProgressionAnalyzerCardProps> = ({
  bars,
  bpm,
  tuning,
  activeBarIndex,
  onSelectBar,
}) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';

  const analysis = useMemo(
    () => analyzeProgressionOffline(bars, bpm, tuning),
    [bars, bpm, tuning]
  );

  // SVG chart dimensions
  const width = 620;
  const height = 180;
  const padX = 36;
  const padTop = 22;
  const padBot = 30;
  const chartW = width - padX * 2;
  const chartH = height - padTop - padBot;

  const mapPoint = (idx: number, count: number, value: number) => {
    const x = count <= 1 ? padX + chartW / 2 : padX + (idx / (count - 1)) * chartW;
    const y = padTop + chartH - (value / 100) * chartH;
    return { x, y };
  };

  const buildPath = (values: number[]) => {
    if (values.length === 0) return '';
    if (values.length === 1) {
      const p = mapPoint(0, 1, values[0]);
      return `M ${padX} ${p.y} L ${width - padX} ${p.y}`;
    }
    const pts = values.map((v, i) => mapPoint(i, values.length, v));
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const energyValues = analysis.points.map((p) => p.energy);
  const tensionValues = analysis.points.map((p) => p.tension);
  const energyLine = buildPath(energyValues);
  const tensionLine = buildPath(tensionValues);
  const energyArea = useMemo(() => {
    if (energyValues.length === 0) return '';
    if (energyValues.length === 1) {
      const p = mapPoint(0, 1, energyValues[0]);
      return `M ${padX} ${p.y} L ${width - padX} ${p.y} L ${width - padX} ${padTop + chartH} L ${padX} ${padTop + chartH} Z`;
    }
    const first = mapPoint(0, energyValues.length, energyValues[0]);
    const last = mapPoint(energyValues.length - 1, energyValues.length, energyValues[energyValues.length - 1]);
    return `${energyLine} L ${last.x} ${padTop + chartH} L ${first.x} ${padTop + chartH} Z`;
  }, [energyLine, energyValues]);

  // Score ring math
  const r = 42;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - analysis.totalScore10 / 10);

  return (
    <section className="liquid-glass rounded-3xl p-5 flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#38BDF8]/25 to-[#EC4899]/25 border border-[#38BDF8]/35 flex items-center justify-center text-[#38BDF8]">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              {isFa ? 'تحلیل لحظه‌ای انرژی و امتیازدهی پروگرشن' : 'Live Progression Energy & Score Analysis'}
            </h3>
            <p className="text-xs text-slate-400">
              {isFa
                ? 'محاسبه کاملاً آفلاین بر پایه الگوهای جهانی هارمونی، قوس انرژی و پیوستگی صداها'
                : '100% offline music-theory scoring using voice-leading, tension-release & energy-arc models'}
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 px-2.5 py-1 rounded-lg bg-black/35 border border-white/10">
          <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>{isFa ? 'موتور تحلیلی آفلاین' : 'Offline Analysis Engine'}</span>
        </div>
      </div>

      {bars.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 py-10 px-4 text-center text-xs text-slate-400">
          {isFa
            ? 'چند آکورد به تایم‌لاین بالا اضافه کنید تا نمودار لحظه‌ای انرژی، تنش هارمونیک و امتیاز از ۱۰ محاسبه شود.'
            : 'Add chords to the timeline above to generate the live energy curve, tension map, and score out of 10.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Left/Main: Energy & Tension Area Chart */}
          <div className="xl:col-span-8 liquid-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
                  <span className="w-3 h-0.5 rounded-full bg-gradient-to-r from-[#38BDF8] to-[#EC4899]" />
                  {isFa ? 'انرژی' : 'Energy'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <span className="w-3 h-0.5 rounded-full bg-[#F472B6]/80 border-t border-dashed border-[#F472B6]" />
                  {isFa ? 'تنش هارمونیک' : 'Harmonic Tension'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-slate-400">
                <span>
                  {isFa ? 'میانگین انرژی:' : 'Avg Energy:'}{' '}
                  <strong className="text-[#38BDF8] font-mono">{analysis.avgEnergy}</strong>
                </span>
                <span>·</span>
                <span>
                  {isFa ? 'اوج:' : 'Peak:'}{' '}
                  <strong className="text-[#EC4899] font-mono">{analysis.peakEnergy}</strong>
                </span>
                <span>·</span>
                <span className="text-slate-200">
                  {isFa ? analysis.detectedMoodFa : analysis.detectedMoodEn}
                </span>
              </div>
            </div>

            <div className="w-full overflow-x-auto" dir="ltr">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-[185px] min-w-[440px]"
                role="img"
                aria-label={isFa ? 'نمودار انرژی و تنش پروگرشن' : 'Progression energy and tension chart'}
              >
                <defs>
                  <linearGradient id="chordi-energy-line" x1="0" y1="0" x2={width} y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="52%" stopColor="#818CF8" />
                    <stop offset="100%" stopColor="#EC4899" />
                  </linearGradient>
                  <linearGradient id="chordi-energy-area" x1="0" y1={padTop} x2="0" y2={padTop + chartH} gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
                    <stop offset="55%" stopColor="#EC4899" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#EC4899" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid Lines */}
                {[25, 50, 75, 100].map((val) => {
                  const y = padTop + chartH - (val / 100) * chartH;
                  return (
                    <g key={val}>
                      <line
                        x1={padX}
                        y1={y}
                        x2={width - padX}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.09"
                        strokeDasharray="3 4"
                      />
                      <text
                        x={padX - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="10"
                        className="fill-slate-400 font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Energy Area & Curve */}
                <path d={energyArea} fill="url(#chordi-energy-area)" />
                <path
                  d={energyLine}
                  fill="none"
                  stroke="url(#chordi-energy-line)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />

                {/* Tension Dashed Curve */}
                <path
                  d={tensionLine}
                  fill="none"
                  stroke="#F472B6"
                  strokeOpacity="0.72"
                  strokeWidth="1.8"
                  strokeDasharray="5 4"
                />

                {/* Active Bar Playhead Highlight + Interactive Data Points */}
                {analysis.points.map((pt, i) => {
                  const ep = mapPoint(i, analysis.points.length, pt.energy);
                  const tp = mapPoint(i, analysis.points.length, pt.tension);
                  const isActive = activeBarIndex === i;
                  return (
                    <g
                      key={pt.barId}
                      onClick={() => onSelectBar?.(bars[i])}
                      className="cursor-pointer"
                    >
                      {isActive && (
                        <line
                          x1={ep.x}
                          y1={padTop}
                          x2={ep.x}
                          y2={padTop + chartH}
                          stroke="#38BDF8"
                          strokeWidth="2"
                          strokeOpacity="0.55"
                        />
                      )}
                      <circle
                        cx={tp.x}
                        cy={tp.y}
                        r={isActive ? 4 : 2.8}
                        fill="#F472B6"
                        fillOpacity="0.85"
                      />
                      <circle
                        cx={ep.x}
                        cy={ep.y}
                        r={isActive ? 6.5 : 4.5}
                        fill={isActive ? '#EC4899' : '#38BDF8'}
                        stroke="#ffffff"
                        strokeWidth={isActive ? 2 : 1.5}
                      />
                      <text
                        x={ep.x}
                        y={ep.y - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        className={isActive ? 'fill-[#EC4899] font-mono' : 'fill-slate-300 font-mono'}
                      >
                        {pt.energy}
                      </text>
                      <text
                        x={ep.x}
                        y={height - 10}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="600"
                        className={isActive ? 'fill-[#38BDF8] font-mono' : 'fill-slate-400 font-mono'}
                      >
                        {pt.symbol}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Per-bar harmonic role strip */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
              {analysis.points.map((pt, i) => (
                <button
                  key={`${pt.barId}-role`}
                  type="button"
                  onClick={() => onSelectBar?.(bars[i])}
                  className={`px-2.5 py-1 rounded-lg text-[11px] border transition-all inline-flex items-center gap-1.5 ${
                    activeBarIndex === i
                      ? 'bg-[#38BDF8]/20 border-[#38BDF8]/60 text-[#38BDF8]'
                      : 'bg-black/30 border-white/10 text-slate-300 hover:border-[#EC4899]/50'
                  }`}
                >
                  <span className="font-mono font-semibold" dir="ltr">
                    {pt.symbol}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span>{isFa ? pt.roleLabelFa : pt.roleLabelEn}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Right: 10-Point Score Ring + Breakdown */}
          <div className="xl:col-span-4 liquid-glass-subtle rounded-2xl p-4 flex flex-col justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-24 h-24 -rotate-90">
                  <defs>
                    <linearGradient id="chordi-score-grad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#38BDF8" />
                      <stop offset="55%" stopColor="#818CF8" />
                      <stop offset="100%" stopColor="#EC4899" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.1"
                    strokeWidth="8"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke="url(#chordi-score-grad)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                    style={{ transition: 'stroke-dashoffset 0.45s cubic-bezier(0.16, 1, 0.3, 1)' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
                  <span className="text-2xl font-mono font-bold brand-gradient-text" dir="ltr">
                    {analysis.totalScore10.toFixed(1)}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400" dir="ltr">
                    / 10
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[#38BDF8] inline-flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {isFa ? analysis.arcTypeFa : analysis.arcTypeEn}
                </span>
                <div className="text-sm font-semibold text-slate-100 leading-snug">
                  {isFa ? analysis.gradeLabelFa : analysis.gradeLabelEn}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isFa
                    ? `حالت غالب: ${analysis.detectedMoodFa}`
                    : `Mood: ${analysis.detectedMoodEn}`}
                </div>
              </div>
            </div>

            {/* 5 Weighted Criteria Bars */}
            <div className="flex flex-col gap-2.5">
              {analysis.subScores.map((s) => (
                <div key={s.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-300 truncate">
                      {isFa ? s.labelFa : s.labelEn}
                    </span>
                    <span className="font-mono text-slate-200 tabular-nums shrink-0" dir="ltr">
                      {s.score10.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/35 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] via-[#818CF8] to-[#EC4899] transition-all duration-300"
                      style={{ width: `${s.score10 * 10}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Actionable Offline Tips */}
            <div className="pt-2.5 border-t border-white/10 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F472B6]">
                <Sparkles className="w-3 h-3" />
                <span>{isFa ? 'پیشنهاد ارتقای امتیاز' : 'Tips to elevate score'}</span>
              </div>
              {(isFa ? analysis.tipsFa : analysis.tipsEn).slice(0, 2).map((tip, idx) => (
                <p key={idx} className="text-[11px] text-slate-400 leading-relaxed">
                  {tip}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
