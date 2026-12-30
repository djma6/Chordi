import React, { useState } from 'react';
import { GripVertical, Play, Plus, Square, Volume2, X } from 'lucide-react';
import { formatChordSymbol } from '../theory/chords.ts';
import type { ProgressionBar, TuningSystem } from '../theory/types.ts';
import { useAutoPlayOnClick } from './CompactChordKeyboard.tsx';
import { useLanguage } from '../i18n/translations.tsx';

interface MiniProgressionBarProps {
  bars: ProgressionBar[];
  activeBarIndex: number | null;
  selectedBarId: string | null;
  isPlaying: boolean;
  tuning: TuningSystem;
  activeChordLabel: string;
  onSelectBar: (bar: ProgressionBar, index: number) => void;
  onPlayBar?: (bar: ProgressionBar) => void;
  onReorderBars: (fromIndex: number, toIndex: number) => void;
  onAddActiveChord: () => void;
  onRemoveBar: (id: string) => void;
  onTogglePlay: () => void;
}

export const MiniProgressionBar: React.FC<MiniProgressionBarProps> = ({
  bars,
  activeBarIndex,
  selectedBarId,
  isPlaying,
  tuning,
  activeChordLabel,
  onSelectBar,
  onPlayBar,
  onReorderBars,
  onAddActiveChord,
  onRemoveBar,
  onTogglePlay,
}) => {
  const { lang, t } = useLanguage();
  const autoPlayOnClick = useAutoPlayOnClick();
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  return (
    <div className="liquid-glass rounded-xl px-4 py-3 flex items-center gap-3 overflow-x-auto">
      {/* Compact Controls */}
      <div className="flex items-center gap-2 shrink-0 pe-3 border-e border-white/10">
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={bars.length === 0}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all disabled:opacity-35 ${
            isPlaying
              ? 'bg-rose-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.5)]'
              : 'bg-[#0EA5E9] text-white hover:brightness-110 neon-glow-subtle'
          }`}
          aria-label={isPlaying ? t.stopProgression : t.playProgression}
        >
          {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onAddActiveChord}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-[#0EA5E9]/15 border border-white/15 hover:border-[#38BDF8]/60 text-xs font-medium text-slate-100 hover:text-[#0284C7] dark:text-[#38BDF8] transition-all whitespace-nowrap"
          title={`${t.add} ${activeChordLabel}`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span dir="ltr">{activeChordLabel}</span>
        </button>
      </div>

      {/* Compact Chord Name Slots (Click & Drag) */}
      {bars.length === 0 ? (
        <div className="text-xs text-slate-400 flex items-center gap-2 py-1">
          <span>{t.miniEmpty1}</span>
          <span className="font-mono text-[#0284C7] dark:text-[#38BDF8]" dir="ltr">+ {activeChordLabel}</span>
          <span>{t.miniEmpty2}</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {bars.map((bar, idx) => {
            const label = formatChordSymbol(
              bar.rootQuarterStep,
              bar.quality,
              tuning,
              bar.bassQuarterStep
            );
            const isActivePlay = activeBarIndex === idx;
            const isSelected = selectedBarId === bar.id;
            const isDropTarget = overIdx === idx && dragIdx !== null && dragIdx !== idx;

            return (
              <div
                key={bar.id}
                draggable
                onDragStart={(e) => {
                  setDragIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', String(idx));
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (overIdx !== idx) setOverIdx(idx);
                }}
                onDragLeave={() => {
                  if (overIdx === idx) setOverIdx(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = dragIdx ?? Number(e.dataTransfer.getData('text/plain'));
                  if (!Number.isNaN(from) && from !== idx) {
                    onReorderBars(from, idx);
                  }
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                className={`group relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-grab active:cursor-grabbing select-none transition-all shrink-0 ${
                  isActivePlay
                    ? 'bg-[#0EA5E9] border-[#7DD3FC] text-white font-bold neon-glow-subtle'
                    : isSelected
                    ? 'bg-[#0EA5E9]/15 border-[#38BDF8]/70 text-[#0284C7] dark:text-[#38BDF8] shadow-[0_0_12px_rgba(56,189,248,0.22)]'
                    : isDropTarget
                    ? 'bg-sky-500/20 border-sky-400 text-white scale-[1.03]'
                    : 'bg-white/5 hover:bg-white/10 border-white/12 text-slate-100'
                } ${dragIdx === idx ? 'opacity-45' : 'opacity-100'}`}
              >
                <GripVertical className="w-3 h-3 opacity-45 shrink-0" />
                <button
                  type="button"
                  onClick={() => onSelectBar(bar, idx)}
                  className="text-sm font-mono font-semibold tracking-tight focus:outline-none"
                >
                  {label}
                </button>
                {!autoPlayOnClick && onPlayBar && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayBar(bar);
                    }}
                    title={lang === 'fa' ? `پخش ${label}` : `Play ${label}`}
                    aria-label={lang === 'fa' ? `پخش ${label}` : `Play ${label}`}
                    className={`p-0.5 rounded transition-colors ${
                      isActivePlay
                        ? 'hover:bg-black/20 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-[#0EA5E9] hover:text-white'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveBar(bar.id);
                  }}
                  className={`ml-0.5 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity ${
                    isActivePlay
                      ? 'hover:bg-black/20 text-white'
                      : 'hover:bg-rose-500/25 text-slate-400 hover:text-rose-300'
                  }`}
                  aria-label={lang === 'fa' ? `حذف ${label}` : `Remove ${label}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
