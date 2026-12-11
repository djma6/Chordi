import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Search, X } from 'lucide-react';
import { ALL_SCALES } from '../theory/scales.ts';
import { ALL_CHORD_DEFINITIONS } from '../theory/chords.ts';
import { ALL_GENRES, ALL_MOODS } from '../midi/progressionEngine.ts';
import type {
  ChordCategoryGroup,
  ChordQuality,
  GenreTag,
  MoodTag,
  ScaleTreeGroup,
} from '../theory/types.ts';

interface TheoryTreeNavProps {
  isOpen: boolean;
  activeScaleId: string | null;
  activeChordQuality: ChordQuality;
  selectedMood: MoodTag | 'All';
  selectedGenre: GenreTag | 'All';
  onClose: () => void;
  onSelectScale: (scaleId: string) => void;
  onClearScale: () => void;
  onSelectChordQuality: (quality: ChordQuality) => void;
  onSelectMood: (mood: MoodTag) => void;
  onSelectGenre: (genre: GenreTag) => void;
}

const SCALE_GROUPS: Array<{ id: ScaleTreeGroup; label: string }> = [
  { id: 'major', label: 'Major' },
  { id: 'minor', label: 'Minor (Nat / Harm / Mel)' },
  { id: 'pentatonic-blues', label: 'Pentatonic & Blues' },
  { id: 'church-modes', label: 'Church Modes' },
  { id: 'harmonic-melodic-modes', label: 'Harmonic & Melodic Modes' },
  { id: 'jazz-symmetric', label: 'Jazz, Bebop & Symmetric' },
  { id: 'iranian', label: 'Iranian Dastgahs & Avazes' },
  { id: 'arabic', label: 'Arabic Maqamat' },
  { id: 'world', label: 'World & Exotic' },
];

const CHORD_GROUPS: Array<{ id: ChordCategoryGroup; label: string }> = [
  { id: 'triads', label: 'Triads & Open' },
  { id: 'seventh', label: '7th Chords' },
  { id: 'ninth-extended', label: '9th & Extended' },
  { id: 'altered', label: 'Altered & Jazz' },
  { id: 'persian-microtonal', label: 'Persian & Microtonal' },
];

export const TheoryTreeNav: React.FC<TheoryTreeNavProps> = ({
  isOpen,
  activeScaleId,
  activeChordQuality,
  selectedMood,
  selectedGenre,
  onClose,
  onSelectScale,
  onClearScale,
  onSelectChordQuality,
  onSelectMood,
  onSelectGenre,
}) => {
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
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 top-14 bg-black/55 backdrop-blur-[3px] z-40"
            aria-hidden="true"
          />

          {/* Sliding Liquid Glass Tree Drawer */}
          <motion.aside
            initial={{ x: -330, opacity: 0.5 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -330, opacity: 0.5 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed left-3 top-[68px] bottom-3 w-[310px] z-50 liquid-glass rounded-2xl flex flex-col overflow-hidden"
            aria-label="Music Theory Library Drawer"
          >
            {/* Drawer Header */}
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-100 tracking-tight">
                Theory &amp; Mood Library
              </span>
              <div className="flex items-center gap-1.5">
                {activeScaleId && (
                  <button
                    type="button"
                    onClick={onClearScale}
                    className="px-2 py-1 text-[11px] rounded-md bg-white/5 hover:bg-white/10 text-slate-300 transition-colors"
                  >
                    Clear Scale
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 text-slate-300 hover:text-white transition-colors"
                  aria-label="Close library drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="p-3 border-b border-white/10">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search scales, chords, moods..."
                  className="w-full bg-black/45 border border-white/12 focus:border-[#22FF88]/70 rounded-lg pl-8 pr-8 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none transition-colors"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 text-slate-400 hover:text-slate-100"
                    aria-label="Clear search"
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
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/6 text-slate-100 font-semibold transition-colors"
                >
                  <span>Music Theory · Scales</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                      expandedTop.scales || isSearching ? 'rotate-90 text-[#22FF88]' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.scales || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="overflow-hidden pl-2 space-y-0.5"
                    >
                      {SCALE_GROUPS.map((grp) => {
                        const items = matchedScales.filter((s) => s.treeGroup === grp.id);
                        if (items.length === 0) return null;
                        const subKey = `scale-${grp.id}`;
                        const isOpen = Boolean(expandedSub[subKey]) || isSearching;

                        return (
                          <div key={grp.id}>
                            <button
                              type="button"
                              onClick={() => toggleSub(subKey)}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-white/6 text-slate-300 font-medium transition-colors"
                            >
                              <span className="truncate">{grp.label}</span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <span className="font-mono text-[10px] text-slate-500">{items.length}</span>
                                <ChevronRight
                                  className={`w-3 h-3 text-slate-500 transition-transform duration-150 ${
                                    isOpen ? 'rotate-90 text-[#22FF88]' : ''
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
                                  transition={{ duration: 0.14 }}
                                  className="overflow-hidden pl-2.5 border-l border-white/10 ml-2.5 space-y-0.5 py-0.5"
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
                                        className={`w-full text-left px-2.5 py-1.5 rounded-md transition-all truncate ${
                                          active
                                            ? 'bg-[#22FF88]/18 text-[#22FF88] font-medium shadow-[0_0_12px_rgba(34,255,136,0.18)]'
                                            : 'text-slate-400 hover:text-white hover:bg-white/6'
                                        }`}
                                      >
                                        {sc.name}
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
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/6 text-slate-100 font-semibold transition-colors"
                >
                  <span>Chords</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                      expandedTop.chords || isSearching ? 'rotate-90 text-[#22FF88]' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.chords || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="overflow-hidden pl-2 space-y-0.5"
                    >
                      {CHORD_GROUPS.map((grp) => {
                        const items = matchedChords.filter((c) => c.category === grp.id);
                        if (items.length === 0) return null;
                        const subKey = `chord-${grp.id}`;
                        const isOpen = Boolean(expandedSub[subKey]) || isSearching;

                        return (
                          <div key={grp.id}>
                            <button
                              type="button"
                              onClick={() => toggleSub(subKey)}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-white/6 text-slate-300 font-medium transition-colors"
                            >
                              <span className="truncate">{grp.label}</span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <span className="font-mono text-[10px] text-slate-500">{items.length}</span>
                                <ChevronRight
                                  className={`w-3 h-3 text-slate-500 transition-transform duration-150 ${
                                    isOpen ? 'rotate-90 text-[#22FF88]' : ''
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
                                  transition={{ duration: 0.14 }}
                                  className="overflow-hidden pl-2.5 border-l border-white/10 ml-2.5 space-y-0.5 py-0.5"
                                >
                                  {items.map((ch) => {
                                    const active = ch.quality === activeChordQuality;
                                    return (
                                      <button
                                        key={ch.quality}
                                        type="button"
                                        onClick={() => {
                                          onSelectChordQuality(ch.quality);
                                          onClose();
                                        }}
                                        className={`w-full text-left px-2.5 py-1.5 rounded-md flex items-center justify-between gap-2 transition-all ${
                                          active
                                            ? 'bg-[#22FF88]/18 text-[#22FF88] font-medium'
                                            : 'text-slate-400 hover:text-white hover:bg-white/6'
                                        }`}
                                      >
                                        <span className="truncate">{ch.name}</span>
                                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                          {ch.symbolSuffix || 'maj'}
                                        </span>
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
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/6 text-slate-100 font-semibold transition-colors"
                >
                  <span>Mood</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                      expandedTop.mood || isSearching ? 'rotate-90 text-[#22FF88]' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.mood || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="overflow-hidden pl-3 border-l border-white/10 ml-3 space-y-0.5 py-0.5"
                    >
                      {matchedMoods.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            onSelectMood(m);
                            onClose();
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-md transition-colors ${
                            selectedMood === m
                              ? 'bg-[#22FF88]/18 text-[#22FF88] font-medium'
                              : 'text-slate-400 hover:text-white hover:bg-white/6'
                          }`}
                        >
                          {m}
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
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-white/6 text-slate-100 font-semibold transition-colors"
                >
                  <span>Genre</span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                      expandedTop.genre || isSearching ? 'rotate-90 text-[#22FF88]' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {(expandedTop.genre || isSearching) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="overflow-hidden pl-3 border-l border-white/10 ml-3 space-y-0.5 py-0.5"
                    >
                      {matchedGenres.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => {
                            onSelectGenre(g);
                            onClose();
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-md transition-colors ${
                            selectedGenre === g
                              ? 'bg-[#22FF88]/18 text-[#22FF88] font-medium'
                              : 'text-slate-400 hover:text-white hover:bg-white/6'
                          }`}
                        >
                          {g}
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
