import React, { useMemo, useState } from 'react';
import {
  AudioWaveform,
  Bookmark,
  BookOpen,
  Box,
  HardDrive,
  History,
  Layers,
  Piano,
  Radio,
  Search,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  USER_GUIDE_CHANGELOG,
  USER_GUIDE_SECTIONS,
  type GuideSection,
} from '../data/appUserGuide.ts';
import { useLanguage } from '../i18n/translations.tsx';
import { APP_VERSION_LABEL } from '../version.ts';

interface UserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const renderSectionIcon = (icon: GuideSection['icon']) => {
  const cls = 'w-4 h-4 shrink-0';
  switch (icon) {
    case 'sparkles':
      return <Sparkles className={`${cls} text-[#0284C7] dark:text-[#38BDF8]`} />;
    case 'book':
      return <BookOpen className={`${cls} text-[#0284C7] dark:text-[#38BDF8]`} />;
    case 'piano':
      return <Piano className={`${cls} text-[#DB2777] dark:text-[#EC4899]`} />;
    case 'cube':
      return <Box className={`${cls} text-purple-600 dark:text-purple-400`} />;
    case 'layers':
      return <Layers className={`${cls} text-[#0284C7] dark:text-[#38BDF8]`} />;
    case 'sliders':
      return <Sliders className={`${cls} text-[#DB2777] dark:text-[#EC4899]`} />;
    case 'radio':
      return <Radio className={`${cls} text-emerald-600 dark:text-emerald-400`} />;
    case 'bookmark':
      return <Bookmark className={`${cls} text-amber-600 dark:text-amber-400`} />;
    case 'waveform':
      return <AudioWaveform className={`${cls} text-indigo-600 dark:text-indigo-400`} />;
    case 'harddrive':
      return <HardDrive className={`${cls} text-[#DB2777] dark:text-[#EC4899]`} />;
  }
};

export const UserGuideModal: React.FC<UserGuideModalProps> = ({ isOpen, onClose }) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';
  const [query, setQuery] = useState('');
  const [activeView, setActiveView] = useState<'all' | 'changelog' | string>('all');

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return USER_GUIDE_SECTIONS.filter((sec) => {
      if (activeView !== 'all' && activeView !== 'changelog' && sec.id !== activeView) {
        return false;
      }
      if (!q) return true;
      const inHeader =
        sec.titleFa.toLowerCase().includes(q) ||
        sec.titleEn.toLowerCase().includes(q) ||
        sec.summaryFa.toLowerCase().includes(q) ||
        sec.summaryEn.toLowerCase().includes(q);
      if (inHeader) return true;
      return sec.items.some(
        (it) =>
          it.titleFa.toLowerCase().includes(q) ||
          it.titleEn.toLowerCase().includes(q) ||
          it.bodyFa.toLowerCase().includes(q) ||
          it.bodyEn.toLowerCase().includes(q) ||
          (it.shortcut ?? '').toLowerCase().includes(q)
      );
    });
  }, [query, activeView]);

  const filteredChangelog = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return USER_GUIDE_CHANGELOG;
    return USER_GUIDE_CHANGELOG.filter(
      (entry) =>
        entry.version.toLowerCase().includes(q) ||
        entry.titleFa.toLowerCase().includes(q) ||
        entry.titleEn.toLowerCase().includes(q) ||
        entry.changesFa.some((c) => c.toLowerCase().includes(q)) ||
        entry.changesEn.some((c) => c.toLowerCase().includes(q))
    );
  }, [query]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.08 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/45 dark:bg-black/72 backdrop-blur-sm z-[85]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={isFa ? 'راهنمای کامل نرم‌افزار کوردی' : 'Chordi Complete User Guide'}
            dir={isFa ? 'rtl' : 'ltr'}
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.09, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[920px] md:max-h-[88vh] flex flex-col z-[95] bg-white/97 dark:bg-[#0B1120]/96 border border-slate-200 dark:border-white/15 shadow-2xl rounded-3xl overflow-hidden backdrop-blur-xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-white/12 bg-gradient-to-r from-[#0EA5E9]/8 via-transparent to-[#EC4899]/8 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0284C7] via-[#2563EB] to-[#EC4899] text-white flex items-center justify-center shadow-sm">
                  <BookOpen className="w-4 h-4" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {isFa ? 'راهنمای کامل نرم‌افزار کوردی' : 'Chordi Complete User Guide'}
                    </h2>
                    <span
                      dir="ltr"
                      className="px-2 py-0.5 rounded-lg bg-gradient-to-r from-[#0EA5E9]/16 to-[#EC4899]/16 border border-[#0284C7]/35 dark:border-[#38BDF8]/40 text-[11px] font-mono font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums"
                    >
                      {APP_VERSION_LABEL}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {isFa
                      ? 'آموزش گام‌به‌گام تمام بخش‌ها، شورتکات‌ها، سیستم‌های کوک، ASIO و تاریخچه نسخه‌ها'
                      : 'Complete reference for every module, shortcuts, tunings, ASIO setup, and release changelog'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="glass-btn p-2 rounded-xl text-slate-700 dark:text-slate-300"
                aria-label={isFa ? 'بستن' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search & Section Filter Bar */}
            <div className="px-6 py-3 border-b border-slate-200 dark:border-white/10 space-y-2.5 shrink-0 bg-slate-50/70 dark:bg-black/25">
              <div className="relative">
                <Search
                  className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${
                    isFa ? 'right-3' : 'left-3'
                  }`}
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isFa
                      ? 'جستجو در راهنما (مثلاً ASIO، شورتکات، کوک دستی، Ctrl+Z، پیانو رول...)'
                      : 'Search guide (e.g. ASIO, Ctrl+Z, tuning, shortcuts, MIDI...)'
                  }
                  className={`w-full py-2 rounded-xl bg-white dark:bg-black/50 border border-slate-300 dark:border-white/15 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0EA5E9]/45 ${
                    isFa ? 'pr-9 pl-3' : 'pl-9 pr-3'
                  }`}
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setActiveView('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                    activeView === 'all'
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white border-transparent'
                      : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-[#0EA5E9]/50'
                  }`}
                >
                  {isFa ? 'همه بخش‌ها' : 'All Sections'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('changelog')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors inline-flex items-center gap-1 ${
                    activeView === 'changelog'
                      ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white border-transparent'
                      : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-[#EC4899]/50'
                  }`}
                >
                  <History className="w-3 h-3" />
                  <span>{isFa ? 'تاریخچه نسخه‌ها' : 'Changelog'}</span>
                </button>
                {USER_GUIDE_SECTIONS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveView(sec.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap border transition-colors ${
                      activeView === sec.id
                        ? 'bg-[#0EA5E9]/16 border-[#0284C7]/50 dark:border-[#38BDF8]/50 text-[#0369A1] dark:text-[#38BDF8] font-semibold'
                        : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {isFa ? sec.titleFa : sec.titleEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {activeView !== 'changelog' &&
                filteredSections.map((sec) => (
                  <section
                    key={sec.id}
                    className="rounded-2xl bg-slate-50/85 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-2.5 pb-2 border-b border-slate-200/80 dark:border-white/8">
                      <div className="mt-0.5">{renderSectionIcon(sec.icon)}</div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {isFa ? sec.titleFa : sec.titleEn}
                        </h3>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          {isFa ? sec.summaryFa : sec.summaryEn}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {sec.items.map((item, idx) => (
                        <div
                          key={`${sec.id}-${idx}`}
                          className="rounded-xl bg-white dark:bg-black/35 border border-slate-200/80 dark:border-white/10 p-3 space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {isFa ? item.titleFa : item.titleEn}
                            </h4>
                            {item.shortcut && (
                              <kbd
                                dir="ltr"
                                className="shrink-0 px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-500/15 border border-[#0284C7]/35 dark:border-[#38BDF8]/35 font-mono text-[10px] font-bold text-[#0369A1] dark:text-[#38BDF8]"
                              >
                                {item.shortcut}
                              </kbd>
                            )}
                          </div>
                          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                            {isFa ? item.bodyFa : item.bodyEn}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}

              {(activeView === 'changelog' || activeView === 'all') &&
                filteredChangelog.length > 0 && (
                  <section className="rounded-2xl bg-gradient-to-br from-[#0EA5E9]/8 via-white to-[#EC4899]/8 dark:from-[#0EA5E9]/10 dark:via-[#0D1322] dark:to-[#EC4899]/10 border border-[#0284C7]/28 dark:border-[#38BDF8]/28 p-4 space-y-3">
                    <div className="flex items-center gap-2 pb-2 border-b border-slate-200/80 dark:border-white/10">
                      <History className="w-4 h-4 text-[#DB2777] dark:text-[#EC4899]" />
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {isFa ? 'تاریخچه نسخه‌ها و تغییرات' : 'Version History & Changelog'}
                      </h3>
                    </div>

                    {filteredChangelog.map((entry) => (
                      <div key={entry.version} className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            dir="ltr"
                            className="px-2 py-0.5 rounded-lg bg-[#0EA5E9]/18 text-[#0369A1] dark:text-[#38BDF8] font-mono text-xs font-bold"
                          >
                            v{entry.version}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {isFa ? entry.titleFa : entry.titleEn}
                          </span>
                        </div>
                        <ul className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed list-disc ps-5">
                          {(isFa ? entry.changesFa : entry.changesEn).map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </section>
                )}

              {activeView !== 'changelog' &&
                filteredSections.length === 0 &&
                filteredChangelog.length === 0 && (
                  <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    {isFa
                      ? 'موردی مطابق جستجوی شما پیدا نشد.'
                      : 'No guide sections matched your search.'}
                  </div>
                )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
