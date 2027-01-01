import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Search, Volume2, X } from 'lucide-react';
import { ALL_SCALES } from '../theory/scales.ts';
import { ALL_CHORD_DEFINITIONS, buildChordVoicing, formatChordSymbol } from '../theory/chords.ts';
import { ALL_GENRES, ALL_MOODS } from '../midi/progressionEngine.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import {
  CompactChordKeyboard,
  useAutoPlayOnClick,
  usePreviewInstrument,
} from './CompactChordKeyboard.tsx';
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

type ScaleFlavor = 'major' | 'minor' | 'oriental' | 'symmetric';
type ScaleFlavorFilter = 'all' | 'major' | 'minor' | 'oriental';

function classifyScaleFlavor(sc: (typeof ALL_SCALES)[number]): ScaleFlavor {
  if (sc.treeGroup === 'iranian' || sc.treeGroup === 'arabic') return 'oriental';
  if (sc.treeGroup === 'major') return 'major';
  if (sc.treeGroup === 'minor') return 'minor';

  const id = sc.id.toLowerCase();
  const majorIds = new Set([
    'pentatonic-major',
    'blues-major',
    'lydian',
    'mixolydian',
    'lydian-dominant',
    'lydian-augmented',
    'mixolydian-b6',
    'bebop-major',
    'bebop-dominant',
    'double-harmonic',
    'phrygian-dominant',
  ]);
  const minorIds = new Set([
    'pentatonic-minor',
    'blues-minor',
    'dorian',
    'phrygian',
    'locrian',
    'ukrainian-dorian',
    'altered-scale',
    'locrian-nat2',
    'hungarian-minor',
    'neapolitan-minor',
    'hirajoshi',
  ]);
  if (majorIds.has(id)) return 'major';
  if (minorIds.has(id)) return 'minor';
  if (id.includes('major') || id.includes('lydian') || id.includes('mixolydian')) return 'major';
  if (id.includes('minor') || id.includes('dorian') || id.includes('phrygian') || id.includes('locrian')) return 'minor';
  return 'symmetric';
}

const FLAVOR_SORT_ORDER: Record<ScaleFlavor, number> = {
  major: 0,
  minor: 1,
  oriental: 2,
  symmetric: 3,
};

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
  const autoPlayOnClick = useAutoPlayOnClick();
  const previewInstrument = usePreviewInstrument();
  const [search, setSearch] = useState<string>('');
  const [flavorFilter, setFlavorFilter] = useState<ScaleFlavorFilter>('all');
  const [expandedTop, setExpandedTop] = useState<Record<string, boolean>>({
    scales: true,
    chords: false,
    mood: false,
    genre: false,
  });
  const [expandedSub, setExpandedSub] = useState<Record<string, boolean>>({
    'scale-major': true,
    'scale-minor': true,
    'chord-triads': true,
  });

  const q = search.trim().toLowerCase();
  const isSearching = q.length > 0 || flavorFilter !== 'all';

  const toggleTop = (key: string) => {
    setExpandedTop((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSub = (key: string) => {
    setExpandedSub((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const matchedScales = useMemo(() => {
    let base = ALL_SCALES;
    if (flavorFilter !== 'all') {
      base = base.filter((s) => classifyScaleFlavor(s) === flavorFilter);
    }
    if (q.length > 0) {
      base = base.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.persianName.includes(q) ||
          s.mood.toLowerCase().includes(q)
      );
    }
    return [...base].sort((a, b) => FLAVOR_SORT_ORDER[classifyScaleFlavor(a)] - FLAVOR_SORT_ORDER[classifyScaleFlavor(b)]);
  }, [flavorFilter, q]);

  const matchedChords = useMemo(() => {
    if (!q.length) return ALL_CHORD_DEFINITIONS;
    return ALL_CHORD_DEFINITIONS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.symbolSuffix.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [q]);

  const matchedMoods = useMemo(
    () => (q.length ? ALL_MOODS.filter((m) => m.toLowerCase().includes(q)) : ALL_MOODS),
    [q]
  );

  const matchedGenres = useMemo(
    () => (q.length ? ALL_GENRES.filter((g) => g.toLowerCase().includes(q)) : ALL_GENRES),
    [q]
  );

  const renderFlavorBadge = (sc: (typeof ALL_SCALES)[number]) => {
    const flavor = classifyScaleFlavor(sc);
    if (flavor === 'major') {
      return (
        <span className="shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300 border border-sky-300/60 dark:border-sky-400/30">
          {lang === 'fa' ? 'ماژور' : 'MAJ'}
        </span>
      );
    }
    if (flavor === 'minor') {
      return (
        <span className="shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-pink-100 text-pink-800 dark:bg-pink-500/20 dark:text-pink-300 border border-pink-300/60 dark:border-pink-400/30">
          {lang === 'fa' ? 'مینور' : 'MIN'}
        </span>
      );
    }
    if (flavor === 'oriental') {
      return (
        <span className="shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-300/60 dark:border-amber-400/30">
          {lang === 'fa' ? 'شرقی' : 'MAQ'}
        </span>
      );
    }
    return (
      <span className="shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300">
        {lang === 'fa' ? 'خاص' : 'SYM'}
      </span>
    );
  };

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
              <div className="mt-2.5 grid grid-cols-4 gap-1" role="tablist" aria-label={lang === 'fa' ? 'فیلتر نوع گام' : 'Scale flavor filter'}>
                {(
                  [
                    { id: 'all', labelFa: 'همه', labelEn: 'All' },
                    { id: 'major', labelFa: 'ماژور', labelEn: 'Maj' },
                    { id: 'minor', labelFa: 'مینور', labelEn: 'Min' },
                    { id: 'oriental', labelFa: 'شرقی', labelEn: 'East' },
                  ] as const
                ).map((tab) => {
                  const active = flavorFilter === tab.id;
                  const activeClass =
                    tab.id === 'major'
                      ? 'bg-sky-500 text-white border-sky-500'
                      : tab.id === 'minor'
                      ? 'bg-pink-500 text-white border-pink-500'
                      : tab.id === 'oriental'
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] text-white border-transparent';
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFlavorFilter(tab.id)}
                      className={`py-1 px-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                        active
                          ? activeClass
                          : 'bg-slate-100 dark:bg-white/6 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/12'
                      }`}
                    >
                      {lang === 'fa' ? tab.labelFa : tab.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Expandable Tree Items */}
            <div className="flex-1 overflow-y-auto p-2.5 pe-3 space-y-1 text-xs">
              {/* Music Theory -> Scales */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleTop('scales')}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/6 text-slate-900 dark:text-slate-100 font-semibold transition-colors duration-100"
                >
                  <span>{t.treeScales}</span>
                  <span className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-500">{matchedScales.length}</span>
                    <ChevronRight
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-100 ${
                        expandedTop.scales || isSearching ? 'rotate-90 text-[#0284C7] dark:text-[#38BDF8]' : isRtl ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.scales || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.08, ease: 'easeOut' }}
                      className="overflow-hidden ps-1.5 space-y-1"
                    >
                      {SCALE_GROUP_ORDER.map((groupId) => {
                        const groupLabel = SCALE_GROUP_LABELS[lang][groupId];
                        const items = matchedScales.filter((s) => s.treeGroup === groupId);
                        if (items.length === 0) return null;
                        const subKey = `scale-${groupId}`;
                        const isOpen = Boolean(expandedSub[subKey]) || isSearching;
                        const headerTint =
                          groupId === 'major'
                            ? 'text-sky-700 dark:text-sky-300'
                            : groupId === 'minor'
                            ? 'text-pink-700 dark:text-pink-300'
                            : groupId === 'iranian' || groupId === 'arabic'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-700 dark:text-slate-300';

                        return (
                          <div key={groupId}>
                            <button
                              type="button"
                              onClick={() => toggleSub(subKey)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-white/6 font-semibold transition-colors duration-100 ${headerTint}`}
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
                                  className="overflow-hidden ps-2 border-s-2 border-slate-200 dark:border-white/10 ms-2.5 space-y-0.5 py-1"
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
                                        className={`w-full text-start px-2 py-1.5 rounded-md flex items-center justify-between gap-2 transition-all duration-100 ${
                                          active
                                            ? 'bg-gradient-to-r from-[#0284C7]/14 to-[#EC4899]/12 dark:from-[#38BDF8]/20 dark:to-[#EC4899]/15 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                                            : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/6'
                                        }`}
                                      >
                                        <span className="truncate">
                                          {lang === 'fa' ? sc.persianName : sc.name}
                                        </span>
                                        {renderFlavorBadge(sc)}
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
                                    const isStdMajor = ch.quality === 'maj';
                                    const isStdMinor = ch.quality === 'min';
                                    const cardStyle = active
                                      ? isStdMinor
                                        ? 'bg-pink-500/18 text-pink-700 dark:text-pink-200 font-semibold border border-[#EC4899]/60'
                                        : 'bg-gradient-to-r from-[#0284C7]/14 to-[#EC4899]/12 dark:from-[#38BDF8]/20 dark:to-[#EC4899]/15 text-[#0284C7] dark:text-[#38BDF8] font-semibold border border-[#0284C7]/35 dark:border-[#38BDF8]/40'
                                      : isStdMajor
                                      ? 'bg-sky-50/90 dark:bg-sky-500/12 text-sky-900 dark:text-sky-200 border border-sky-300/70 dark:border-sky-400/35 hover:border-sky-500'
                                      : isStdMinor
                                      ? 'bg-pink-50/90 dark:bg-pink-500/12 text-pink-900 dark:text-pink-200 border border-pink-300/70 dark:border-pink-400/35 hover:border-pink-500'
                                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/6 border border-transparent';

                                    return (
                                      <div
                                        key={ch.quality}
                                        className={`w-full text-start px-2.5 py-2 rounded-md flex flex-col gap-1.5 transition-all duration-100 ${cardStyle}`}
                                      >
                                        <div className="w-full flex items-center justify-between gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              onSelectChordQuality(ch.quality);
                                              onClose();
                                            }}
                                            className="flex-1 min-w-0 flex items-center justify-between gap-1.5 text-start focus:outline-none"
                                          >
                                            <span className="inline-flex items-center gap-1.5 min-w-0 truncate font-semibold">
                                              <span className="truncate">
                                                {lang === 'fa' ? ch.persianName : ch.name}
                                              </span>
                                              {isStdMajor && (
                                                <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-200/90 text-sky-900 dark:bg-sky-500/30 dark:text-sky-100">
                                                  {lang === 'fa' ? 'استاندارد · شاد' : 'STD'}
                                                </span>
                                              )}
                                              {isStdMinor && (
                                                <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded bg-pink-200/90 text-pink-900 dark:bg-pink-500/30 dark:text-pink-100">
                                                  {lang === 'fa' ? 'استاندارد · ملایم' : 'STD'}
                                                </span>
                                              )}
                                            </span>
                                            <span className="font-mono text-[10px] text-slate-700 dark:text-slate-300 shrink-0" dir="ltr">
                                              {chordSymbol}
                                            </span>
                                          </button>
                                          {!autoPlayOnClick && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                audioEngine.playChord(previewNotes, previewInstrument, 96, 1.3);
                                              }}
                                              title={lang === 'fa' ? `پخش ${chordSymbol}` : `Play ${chordSymbol}`}
                                              aria-label={lang === 'fa' ? `پخش ${chordSymbol}` : `Play ${chordSymbol}`}
                                              className="p-1 rounded-md bg-slate-200/80 hover:bg-[#0EA5E9] hover:text-white dark:bg-white/12 dark:hover:bg-[#38BDF8] dark:hover:text-slate-950 text-slate-700 dark:text-slate-200 shrink-0 transition-colors"
                                            >
                                              <Volume2 className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                        <CompactChordKeyboard
                                          notes={previewNotes}
                                          size="inline"
                                          chordLabel={chordSymbol}
                                          onClick={() => {
                                            if (!autoPlayOnClick) {
                                              onSelectChordQuality(ch.quality);
                                              return;
                                            }
                                            onSelectChordQuality(ch.quality);
                                            onClose();
                                          }}
                                        />
                                      </div>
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
