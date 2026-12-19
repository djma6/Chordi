import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLanguage } from '../i18n/translations.tsx';

interface PageFooterBannerProps {
  kicker: string;
  heading: string;
  description: string;
  nextLabel: string;
  nextEyebrow: string;
  nextSub?: string;
  nextIcon: React.ReactNode;
  nextBadge?: string;
  onNext: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/**
 * Reusable Liquid Glass bottom-of-page navigation footer inspired by the studio reference layout.
 * Uses pure CSS glass + gradients + crisp SVG icons (no external images).
 */
export const PageFooterBanner: React.FC<PageFooterBannerProps> = ({
  kicker,
  heading,
  description,
  nextLabel,
  nextEyebrow,
  nextSub,
  nextIcon,
  nextBadge,
  onNext,
  secondaryLabel,
  onSecondary,
}) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';
  const DirArrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <footer className="chordi-footer-banner rounded-3xl px-6 py-6 md:px-8 md:py-7 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-6">
      {/* Main editorial side */}
      <div className="flex flex-col gap-2 max-w-2xl">
        <span
          className={`text-[11px] font-medium text-slate-600 dark:text-slate-400 ${
            isFa ? '' : 'font-mono tracking-[0.14em] uppercase'
          }`}
          dir={isFa ? 'rtl' : 'ltr'}
        >
          {kicker}
        </span>
        <h3 className="text-xl md:text-2xl font-display font-bold brand-gradient-text text-balance leading-snug">
          {heading}
        </h3>
        <p className="text-xs md:text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-xl">
          {description}
        </p>
        {secondaryLabel && onSecondary && (
          <div className="pt-1">
            <button
              type="button"
              onClick={onSecondary}
              className="text-xs font-medium text-[#0284C7] dark:text-[#38BDF8] hover:text-[#DB2777] dark:hover:text-[#F472B6] transition-colors inline-flex items-center gap-1"
            >
              <span>{isFa ? `← ${secondaryLabel}` : `→ ${secondaryLabel}`}</span>
            </button>
          </div>
        )}
      </div>

      {/* Recessed Next-Step Action Card */}
      <button
        type="button"
        onClick={onNext}
        className="glass-btn rounded-2xl px-5 py-4 flex items-center justify-between gap-4 min-w-[235px] md:min-w-[265px] text-start group cursor-pointer shrink-0"
      >
        <div className="flex flex-col gap-0.5 min-w-0">
          <span
            className={`text-[10px] font-medium text-slate-600 dark:text-slate-400 ${
              isFa ? '' : 'font-mono tracking-[0.12em] uppercase'
            }`}
            dir={isFa ? 'rtl' : 'ltr'}
          >
            {nextEyebrow}
          </span>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#0284C7] dark:group-hover:text-[#38BDF8] transition-colors truncate">
            {nextLabel}
          </span>
          {nextSub && (
            <span className="text-[11px] text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
              <span>{nextSub}</span>
              <DirArrow className="w-3 h-3 transition-transform group-hover:-translate-x-0.5" />
            </span>
          )}
        </div>

        {nextBadge ? (
          <div
            dir="ltr"
            className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#38BDF8] via-[#8B5CF6] to-[#EC4899] text-white font-mono text-sm font-bold flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(236,72,153,0.45)]"
          >
            {nextBadge}
          </div>
        ) : (
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#38BDF8]/20 to-[#EC4899]/20 border border-[#38BDF8]/35 text-[#38BDF8] group-hover:text-[#F472B6] transition-colors flex items-center justify-center shrink-0">
            {nextIcon}
          </div>
        )}
      </button>
    </footer>
  );
};
