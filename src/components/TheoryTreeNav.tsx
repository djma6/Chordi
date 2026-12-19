import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Search, X } from 'lucide-react';
import { ALL_SCALES } from '../theory/scales.ts';
import { ALL_CHORD_DEFINITIONS, buildChordVoicing, formatChordSymbol } from '../theory/chords.ts';
import { ALL_GENRES, ALL_MOODS } from '../midi/progressionEngine.ts';
import { CompactChordKeyboard } from './CompactChordKeyboard.tsx';
import {
  CHORD_GROUP_LABELS,
  SCALE_GROUP_LABELS,
  useLanguage,
} from '../i18n/translations.tsx';
import type {
  ChordCategoryGroup,
  ChordInversion,
  ChordQuality,
  GenreTag,
  MoodTag,
  ScaleTreeGroup,
  TuningSystem,
} from '../theory/types.ts';

interface TheoryTreeNavProps {
  isOpen: boolean;
  activeScaleId: string | null;
  activeChordQuality: ChordQuality;
  activeRootQuarterStep?: number;
  activeInversion?: ChordInversion;
  activeOctave?: number;
  tuning?: TuningSystem;
  selectedMood: MoodTag | 'All';
  selectedGenre: GenreTag | 'All';
  onClose: () => void;
  onSelectScale: (scaleId: string) => void;
  onClearScale: () => void;
  onSelectChordQuality: (quality: ChordQuality) => void;
  onSelectMood: (mood: MoodTag) => void;
  onSelectGenre: (genre: GenreTag) => void;
}

const SCALE_GROUP_ORDER: ScaleTreeGroup[] = [
  'major',
  'minor',
  'pentatonic-blues',
  'church-modes',
  'harmonic-melodic-modes',
  'jazz-symmetric',
  'iranian',
  'arabic',
  'world',
];

const CHORD_GROUP_ORDER: ChordCategoryGroup[] = [
  'triads',
  'seventh',
  'ninth-extended',
  'altered',
  'persian-microtonal',
];

export const TheoryTreeNav: React.FC<TheoryTreeNavProps> = ({
  isOpen,
  activeScaleId,
  activeChordQuality,
  activeRootQuarterStep = 0,
  activeInversion = 0,
  activeOctave = 4,
  tuning = '24tet-vaziri',
  selectedMood,
  selectedGenre,
  onClose,
  onSelectScale,
  onClearScale,
  onSelectChordQuality,
  onSelectMood,
  onSelectGenre,
}) => {
  const { lang, isRtl, t, moodLabel, genreLabel } = useLanguage();
  const [search, setSearch] = useState<string>('');
  const [expandedTop, setExpandedTop] = useState<Record<string, boolean>>({
    scales: true,
    chords: false,
    mood: false,
    genre: false,
  });
  const [expandedSub, setExpandedSub] = useState<Record<string, boolean>>({
    'scale-major': true,
    'chord-triads': true,
  });

  const q = search.trim().toLowerCase();
  const isSearching = q.length > 0;

  const toggleTop = (key: string) => {
    setExpandedTop((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSub = (key: string) => {
    setExpandedSub((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const matchedScales = useMemo(() => {
    if (!isSearching) return ALL_SCALES;
    return ALL_SCALES.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.persianName.includes(q) ||
        s.mood.toLowerCase().includes(q)
    );
  }, [isSearching, q]);

  const matchedChords = useMemo(() => {
    if (!isSearching) return ALL_CHORD_DEFINITIONS;
    return ALL_CHORD_DEFINITIONS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.symbolSuffix.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [isSearching, q]);

  const matchedMoods = useMemo(
    () => (isSearching ? ALL_MOODS.filter((m) => m.toLowerCase().includes(q)) : ALL_MOODS),
    [isSearching, q]
  );

  const matchedGenres = useMemo(
    () => (isSearching ? ALL_GENRES.filter((g) => g.toLowerCase().includes(q)) : ALL_GENRES),
    [isSearching, q]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Translucent Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.09 }}
            onClick={onClose}
            className="fixed inset-0 top-14 bg-slate-900/35 dark:bg-black/55 backdrop-blur-[2px] z-[65]"
            aria-hidden="true"
          />

          {/* Sliding Liquid Glass Tree Drawer */}
          <motion.aside
            initial={{ x: isRtl ? 320 : -320, opacity: 0.7 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: isRtl ? 320 : -320, opacity: 0.7 }}
            transition={{ duration: 0.11, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed ${isRtl ? 'right-3' : 'left-3'} top-[68px] bottom-3 w-[310px] z-[70] bg-white/97 dark:bg-[#0B1120]/96 border border-slate-200 dark:border-white/15 shadow-2xl rounded-2xl flex flex-col overflow-hidden backdrop-blur-xl`}
            aria-label={t.treeTitle}
          >
            {/* Drawer Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
                {t.treeTitle}
              </span>
              <div className="flex items-center gap-1.5">
                {activeScaleId && (
                  <button
                    type="button"
                    onClick={onClearScale}
                    className="px-2 py-1 text-[11px] rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-white/6 dark:hover:bg-white/12 text-slate-700 dark:text-slate-300 transition-colors duration-100"
                  >
                    {t.clearScale}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/6 dark:hover:bg-white/12 text-slate-700 dark:text-slate-300 transition-colors duration-100"
                  aria-label={lang === 'fa' ? 'بستن' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="p-3 border-b border-slate-200 dark:border-white/10">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.searchLibraryPlaceholder}
                  className="w-full bg-slate-50 dark:bg-black/45 border border-slate-300 dark:border-white/12 focus:border-[#0284C7] dark:focus:border-[#38BDF8] rounded-lg ps-8 pe-8 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none transition-colors duration-100"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute end-2.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                    aria-label={lang === 'fa' ? 'پاک کردن جستجو' : 'Clear search'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Expandable Tree Items */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1 text-xs">
              {/* Music Theory -> Scales */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleTop('scales')}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/6 text-slate-900 dark:text-slate-100 font-semibold transition-colors duration-100"
                >
                  <span>{t.treeScales}</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-100 ${
                      expandedTop.scales || isSearching ? 'rotate-90 text-[#0284C7] dark:text-[#38BDF8]' : isRtl ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.scales || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.08, ease: 'easeOut' }}
                      className="overflow-hidden ps-2 space-y-0.5"
                    >
                      {SCALE_GROUP_ORDER.map((groupId) => {
                        const groupLabel = SCALE_GROUP_LABELS[lang][groupId];
                        const items = matchedScales.filter((s) => s.treeGroup === groupId);
                        if (items.length === 0) return null;
                        const subKey = `scale-${groupId}`;
                        const isOpen = Boolean(expandedSub[subKey]) || isSearching;

                        return (
                          <div key={groupId}>
                            <button
                              type="button"
                              onClick={() => toggleSub(subKey)}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-white/6 text-slate-700 dark:text-slate-300 font-medium transition-colors duration-100"
                            >
                              <span className="truncate">{groupLabel}</span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <span className="font-mono text-[10px] text-slate-500">{items.length}</span>
                                <ChevronRight
                                  className={`w-3 h-3 text-slate-500 transition-transform duration-100 ${
                                    isOpen ? 'rotate-90 text-[#0284C7] dark:text-[#38BDF8]' : isRtl ? 'rotate-180' : ''
                                  }`}
                                />
                              </span>
                            </button>

                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.08 }}
                                  className="overflow-hidden ps-2.5 border-s border-slate-200 dark:border-white/10 ms-2.5 space-y-0.5 py-0.5"
                                >
                                  {items.map((sc) => {
                                    const active = sc.id === activeScaleId;
                                    return (
                                      <button
                                        key={sc.id}
                                        type="button"
                                        onClick={() => {
                                          onSelectScale(sc.id);
                                          onClose();
                                        }}
                                        className={`w-full text-start px-2.5 py-1.5 rounded-md transition-all duration-100 truncate ${
                                          active
                                            ? 'bg-gradient-to-r from-[#0284C7]/14 to-[#EC4899]/12 dark:from-[#38BDF8]/20 dark:to-[#EC4899]/15 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/6'
                                        }`}
                                      >
                                        {lang === 'fa' ? sc.persianName : sc.name}
                                      </button>
                                    );
                                  })}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Chords */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleTop('chords')}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/6 text-slate-900 dark:text-slate-100 font-semibold transition-colors duration-100"
                >
                  <span>{t.treeChords}</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-100 ${
                      expandedTop.chords || isSearching ? 'rotate-90 text-[#0284C7] dark:text-[#38BDF8]' : isRtl ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.chords || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.08, ease: 'easeOut' }}
                      className="overflow-hidden ps-2 space-y-0.5"
                    >
                      {CHORD_GROUP_ORDER.map((groupId) => {
                        const groupLabel = CHORD_GROUP_LABELS[lang][groupId];
                        const items = matchedChords.filter((c) => c.category === groupId);
                        if (items.length === 0) return null;
                        const subKey = `chord-${groupId}`;
                        const isOpen = Boolean(expandedSub[subKey]) || isSearching;

                        return (
                          <div key={groupId}>
                            <button
                              type="button"
                              onClick={() => toggleSub(subKey)}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-white/6 text-slate-700 dark:text-slate-300 font-medium transition-colors duration-100"
                            >
                              <span className="truncate">{groupLabel}</span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <span className="font-mono text-[10px] text-slate-500">{items.length}</span>
                                <ChevronRight
                                  className={`w-3 h-3 text-slate-500 transition-transform duration-100 ${
                                    isOpen ? 'rotate-90 text-[#0284C7] dark:text-[#38BDF8]' : isRtl ? 'rotate-180' : ''
                                  }`}
                                />
                              </span>
                            </button>

                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.08 }}
                                  className="overflow-hidden ps-2.5 border-s border-slate-200 dark:border-white/10 ms-2.5 space-y-0.5 py-0.5"
                                >
                                  {items.map((ch) => {
                                    const active = ch.quality === activeChordQuality;
                                    const previewInv = active ? activeInversion : 0;
                                    const previewNotes = buildChordVoicing(
                                      activeRootQuarterStep,
                                      ch.quality,
                                      tuning,
                                      activeOctave,
                                      previewInv
                                    );
                                    const chordSymbol = formatChordSymbol(
                                      activeRootQuarterStep,
                                      ch.quality,
                                      tuning
                                    );
                                    return (
                                      <button
                                        key={ch.quality}
                                        type="button"
                                        onClick={() => {
                                          onSelectChordQuality(ch.quality);
                                          onClose();
                                        }}
                                        className={`w-full text-start px-2.5 py-2 rounded-md flex flex-col gap-1.5 transition-all duration-100 ${
                                          active
                                            ? 'bg-gradient-to-r from-[#0284C7]/14 to-[#EC4899]/12 dark:from-[#38BDF8]/20 dark:to-[#EC4899]/15 text-[#0284C7] dark:text-[#38BDF8] font-semibold border border-[#0284C7]/35 dark:border-[#38BDF8]/40'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/6 border border-transparent'
                                        }`}
                                      >
                                        <div className="w-full flex items-center justify-between gap-2">
                                          <span className="truncate">
                                            {lang === 'fa' ? ch.persianName : ch.name}
                                          </span>
                                          <span className="font-mono text-[10px] text-slate-700 dark:text-slate-300 shrink-0" dir="ltr">
                                            {chordSymbol}
                                          </span>
                                        </div>
                                        <CompactChordKeyboard notes={previewNotes} size="inline" />
                                      </button>
                                    );
                                  })}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Mood */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleTop('mood')}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/6 text-slate-900 dark:text-slate-100 font-semibold transition-colors duration-100"
                >
                  <span>{t.treeMood}</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-100 ${
                      expandedTop.mood || isSearching ? 'rotate-90 text-[#0284C7] dark:text-[#38BDF8]' : isRtl ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.mood || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.08, ease: 'easeOut' }}
                      className="overflow-hidden ps-3 border-s border-slate-200 dark:border-white/10 ms-3 space-y-0.5 py-0.5"
                    >
                      {matchedMoods.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            onSelectMood(m);
                            onClose();
                          }}
                          className={`w-full text-start px-2.5 py-1.5 rounded-md transition-colors duration-100 ${
                            selectedMood === m
                              ? 'bg-gradient-to-r from-[#0284C7]/14 to-[#EC4899]/12 dark:from-[#38BDF8]/20 dark:to-[#EC4899]/15 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/6'
                          }`}
                        >
                          {moodLabel(m)}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Genre */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleTop('genre')}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/6 text-slate-900 dark:text-slate-100 font-semibold transition-colors duration-100"
                >
                  <span>{t.treeGenre}</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-100 ${
                      expandedTop.genre || isSearching ? 'rotate-90 text-[#0284C7] dark:text-[#38BDF8]' : isRtl ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.genre || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.08, ease: 'easeOut' }}
                      className="overflow-hidden ps-3 border-s border-slate-200 dark:border-white/10 ms-3 space-y-0.5 py-0.5"
                    >
                      {matchedGenres.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => {
                            onSelectGenre(g);
                            onClose();
                          }}
                          className={`w-full text-start px-2.5 py-1.5 rounded-md transition-colors duration-100 ${
                            selectedGenre === g
                              ? 'bg-gradient-to-r from-[#0284C7]/14 to-[#EC4899]/12 dark:from-[#38BDF8]/20 dark:to-[#EC4899]/15 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/6'
                          }`}
                        >
                          {genreLabel(g)}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
