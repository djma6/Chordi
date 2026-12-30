import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkPlus,
  Check,
  Copy,
  Disc3,
  Edit3,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { ALL_CHORD_DEFINITIONS, buildChordVoicing, formatChordSymbol } from '../theory/chords.ts';
import { SELECTABLE_ROOTS, getQuarterToneMeta } from '../theory/tuning.ts';
import { getScaleById } from '../theory/scales.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import type { FamousSongProgression, SongGenre } from '../data/famousSongsDb.ts';
import { CompactChordKeyboard, useAutoPlayOnClick } from './CompactChordKeyboard.tsx';
import { useLanguage } from '../i18n/translations.tsx';
import type {
  ChordInversion,
  ChordQuality,
  InstrumentType,
  ProgressionBar,
  SavedSongProject,
  TimeSignature,
  TuningSystem,
} from '../theory/types.ts';

interface MyLibraryPanelProps {
  songs: SavedSongProject[];
  worldSongs: FamousSongProgression[];
  currentBars: ProgressionBar[];
  currentBpm: number;
  currentSwing: number;
  currentTimeSignature: TimeSignature;
  currentScaleId: string | null;
  currentRootQuarterStep: number;
  currentTuning: TuningSystem;
  currentInstrument: InstrumentType;
  playingSongId: string | null;
  onSaveSong: (song: SavedSongProject) => void;
  onDeleteSong: (id: string) => void;
  onLoadSong: (song: SavedSongProject) => void;
  onPreviewSong: (song: SavedSongProject) => void;
  onStopPreview: () => void;
  onDuplicateSong: (song: SavedSongProject) => void;
  onAuditionChord: (
    rootQuarterStep: number,
    quality: ChordQuality,
    inversion?: ChordInversion,
    bassQuarterStep?: number
  ) => void;
  onAddChordsToProgression: (
    chords: Array<{
      rootQuarterStep: number;
      quality: ChordQuality;
      inversion?: ChordInversion;
      bassQuarterStep?: number;
    }>
  ) => void;
  onUpdateWorldDb: () => Promise<void>;
}

const SONG_GENRES: Array<SongGenre | 'All'> = [
  'All',
  'Pop',
  'Rock',
  'Jazz',
  'Soul',
  'Synth',
  'Electronic',
  'Hip-Hop',
  'Classical',
  'Persian',
];

export const MyLibraryPanel: React.FC<MyLibraryPanelProps> = ({
  songs,
  worldSongs,
  currentBars,
  currentBpm,
  currentSwing,
  currentTimeSignature,
  currentScaleId,
  currentRootQuarterStep,
  currentTuning,
  currentInstrument,
  playingSongId,
  onSaveSong,
  onDeleteSong,
  onLoadSong,
  onPreviewSong,
  onStopPreview,
  onDuplicateSong,
  onAuditionChord,
  onAddChordsToProgression,
  onUpdateWorldDb,
}) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';
  const autoPlayOnClick = useAutoPlayOnClick();

  const [subTab, setSubTab] = useState<'world' | 'mine'>('world');
  const [search, setSearch] = useState('');
  const [worldSearch, setWorldSearch] = useState('');
  const [worldGenre, setWorldGenre] = useState<SongGenre | 'All'>('All');
  const [isUpdatingDb, setIsUpdatingDb] = useState(false);

  // Marked chords across world library
  const [markedMap, setMarkedMap] = useState<
    Map<
      string,
      {
        key: string;
        symbol: string;
        rootQuarterStep: number;
        quality: ChordQuality;
        bassQuarterStep?: number;
      }
    >
  >(new Map());

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [details, setDetails] = useState('');
  const [bpm, setBpm] = useState(currentBpm);
  const [swing, setSwing] = useState(currentSwing);
  const [timeSignature, setTimeSignature] = useState<TimeSignature>(currentTimeSignature);
  const [draftBars, setDraftBars] = useState<ProgressionBar[]>(() =>
    currentBars.map((b) => ({ ...b, id: `draft-${b.id}` }))
  );

  // Quick-add chord builder inside My Library
  const [addRoot, setAddRoot] = useState<number>(0);
  const [addQuality, setAddQuality] = useState<ChordQuality>('maj');
  const [addBeats, setAddBeats] = useState<number>(4);
  const [addInversion, setAddInversion] = useState<ChordInversion>(0);

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter((s) => {
      const chordsText = s.bars.map((b) => b.chordSymbol).join(' ');
      return `${s.name} ${s.details} ${chordsText}`.toLowerCase().includes(q);
    });
  }, [songs, search]);

  const filteredWorldSongs = useMemo(() => {
    const q = worldSearch.trim().toLowerCase();
    return worldSongs.filter((s) => {
      if (worldGenre !== 'All' && s.genre !== worldGenre) return false;
      if (!q) return true;
      return `${s.title} ${s.artist} ${s.genre} ${s.keyLabel}`.toLowerCase().includes(q);
    });
  }, [worldSongs, worldSearch, worldGenre]);

  const resetFormToCurrent = () => {
    setEditingId(null);
    setName('');
    setDetails('');
    setBpm(currentBpm);
    setSwing(currentSwing);
    setTimeSignature(currentTimeSignature);
    setDraftBars(currentBars.map((b, i) => ({ ...b, id: `draft-${Date.now()}-${i}` })));
  };

  const handleEditSong = (song: SavedSongProject) => {
    setSubTab('mine');
    setEditingId(song.id);
    setName(song.name);
    setDetails(song.details);
    setBpm(song.bpm);
    setSwing(song.swing);
    setTimeSignature(song.timeSignature);
    setDraftBars(song.bars.map((b) => ({ ...b })));
  };

  const handleAddChordToDraft = () => {
    const symbol = formatChordSymbol(addRoot, addQuality, currentTuning);
    const bar: ProgressionBar = {
      id: `libbar-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      chordSymbol: symbol,
      rootQuarterStep: addRoot,
      quality: addQuality,
      beats: addBeats,
      inversion: addInversion,
      octaveShift: 0,
      velocity: 92,
      pattern: currentInstrument === 'guitar' ? 'guitar-strum' : 'block',
    };
    setDraftBars((prev) => [...prev, bar]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const existing = editingId ? songs.find((s) => s.id === editingId) : undefined;
    const payload: SavedSongProject = {
      id: existing?.id ?? `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      details: details.trim(),
      bpm: Math.max(40, Math.min(220, bpm)),
      swing: Math.max(0, Math.min(75, swing)),
      timeSignature,
      scaleId: existing ? existing.scaleId : currentScaleId,
      rootQuarterStep: existing ? existing.rootQuarterStep : currentRootQuarterStep,
      tuning: existing ? existing.tuning : currentTuning,
      instrument: existing ? existing.instrument : currentInstrument,
      bars: draftBars.map((b) => ({ ...b })),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    onSaveSong(payload);
    resetFormToCurrent();
  };

  const playChordAudioNow = (
    rootQuarterStep: number,
    quality: ChordQuality,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    const voiced = buildChordVoicing(
      rootQuarterStep,
      quality,
      currentTuning,
      4,
      inversion,
      bassQuarterStep
    );
    audioEngine.playChord(voiced, currentInstrument, 94, 1.25);
  };

  const playChordInstant = (
    rootQuarterStep: number,
    quality: ChordQuality,
    inversion: ChordInversion = 0,
    bassQuarterStep?: number
  ) => {
    if (autoPlayOnClick) {
      playChordAudioNow(rootQuarterStep, quality, inversion, bassQuarterStep);
    }
    onAuditionChord(rootQuarterStep, quality, inversion, bassQuarterStep);
  };

  const toggleMarkChord = (
    key: string,
    symbol: string,
    rootQuarterStep: number,
    quality: ChordQuality,
    bassQuarterStep?: number
  ) => {
    setMarkedMap((prev) => {
      const next = new Map(prev);
      if (next.has(key)) next.delete(key);
      else next.set(key, { key, symbol, rootQuarterStep, quality, bassQuarterStep });
      return next;
    });
  };

  const worldToSavedProject = (s: FamousSongProgression): SavedSongProject => {
    const now = new Date().toISOString();
    return {
      id: `world-${s.id}`,
      name: `${s.title} — ${s.artist}`,
      details: `${s.genre} · Key ${s.keyLabel}`,
      bpm: s.bpm,
      swing: 0,
      timeSignature: '4/4',
      scaleId: s.scaleId,
      rootQuarterStep: s.rootPc * 2,
      tuning: '12tet-approx',
      instrument: currentInstrument,
      bars: s.chords.map((tuple, idx) => {
        const [rPc, q, bPc] = tuple;
        const rQ = rPc * 2;
        const bQ = typeof bPc === 'number' ? bPc * 2 : undefined;
        return {
          id: `${s.id}-b-${idx}`,
          chordSymbol: formatChordSymbol(rQ, q, '12tet-approx', bQ),
          rootQuarterStep: rQ,
          quality: q,
          bassQuarterStep: bQ,
          beats: 4,
          inversion: 0,
          octaveShift: 0,
          velocity: 92,
          pattern: currentInstrument === 'guitar' ? 'guitar-strum' : 'block',
        };
      }),
      createdAt: now,
      updatedAt: now,
    };
  };

  const getScaleLabel = (sId: string | null) => {
    if (!sId) return isFa ? 'آزاد' : 'Free';
    try {
      const sc = getScaleById(sId);
      return isFa ? sc.persianName : sc.name;
    } catch {
      return sId;
    }
  };

  const handleTriggerUpdate = async () => {
    setIsUpdatingDb(true);
    try {
      await onUpdateWorldDb();
    } finally {
      setIsUpdatingDb(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Sub-tab switch */}
      <div className="liquid-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-black/45 p-1 rounded-xl border border-white/12">
          <button
            type="button"
            onClick={() => setSubTab('world')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
              subTab === 'world'
                ? 'bg-[#38BDF8]/22 text-[#38BDF8] neon-glow-subtle'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5" />
            {isFa
              ? `مجموعه ${worldSongs.length} آهنگ محبوب جهان`
              : `${worldSongs.length} Popular World Songs`}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('mine')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
              subTab === 'mine'
                ? 'bg-[#38BDF8]/22 text-[#38BDF8] neon-glow-subtle'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            {isFa ? `قطعات من (${songs.length})` : `My Projects (${songs.length})`}
          </button>
        </div>

        <button
          type="button"
          disabled={isUpdatingDb}
          onClick={() => void handleTriggerUpdate()}
          className="glass-btn px-3 py-1.5 rounded-xl text-xs font-medium text-[#FFD43B] inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingDb ? 'animate-spin' : ''}`} />
          {isUpdatingDb
            ? isFa
              ? 'در حال بروزرسانی...'
              : 'Updating...'
            : isFa
            ? 'آپدیت آکوردها'
            : 'Update Songs'}
        </button>
      </div>

      {/* Sub-tab 1: 200 Popular World Songs */}
      {subTab === 'world' ? (
        <section className="flex flex-col gap-3.5">
          <div className="liquid-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex items-center flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 pointer-events-none" />
              <input
                type="text"
                value={worldSearch}
                onChange={(e) => setWorldSearch(e.target.value)}
                placeholder={
                  isFa
                    ? 'جستجوی نام آهنگ، خواننده یا کلید (مثلاً Adele, Jazz, Googoosh)...'
                    : 'Search song title, artist, or key...'
                }
                className="w-full bg-black/50 border border-white/15 focus:border-[#38BDF8]/70 rounded-xl ps-8 pe-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {SONG_GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setWorldGenre(g)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    worldGenre === g
                      ? 'bg-[#38BDF8]/20 border border-[#38BDF8]/65 text-[#38BDF8] font-medium'
                      : 'bg-white/5 text-slate-400 hover:text-slate-100 border border-white/8'
                  }`}
                >
                  {g === 'All' ? (isFa ? 'همه' : 'All') : g}
                </button>
              ))}
            </div>
          </div>

          {/* Marked Chords Batch Add Bar */}
          {markedMap.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#EC4899]/12 border border-[#EC4899]/45 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[#EC4899] font-semibold">
                  {isFa ? `${markedMap.size} آکورد نشان‌شده:` : `${markedMap.size} marked:`}
                </span>
                {Array.from(markedMap.values()).map((it) => (
                  <div
                    key={it.key}
                    dir="ltr"
                    className="inline-flex items-center gap-0.5 bg-black/45 border border-[#EC4899]/40 rounded-md"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        playChordInstant(it.rootQuarterStep, it.quality, 0, it.bassQuarterStep)
                      }
                      className="font-mono font-semibold text-white px-2 py-0.5 hover:underline"
                    >
                      {it.symbol}
                    </button>
                    {!autoPlayOnClick && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playChordAudioNow(it.rootQuarterStep, it.quality, 0, it.bassQuarterStep);
                        }}
                        className="pe-1.5 ps-0.5 py-0.5 text-slate-300 hover:text-[#38BDF8] transition-colors"
                        title={isFa ? `پخش ${it.symbol}` : `Play ${it.symbol}`}
                        aria-label={isFa ? `پخش ${it.symbol}` : `Play ${it.symbol}`}
                      >
                        <Volume2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMarkedMap(new Map())}
                  className="glass-btn px-2.5 py-1 rounded-lg text-slate-300"
                >
                  {isFa ? 'پاک کردن' : 'Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddChordsToProgression(Array.from(markedMap.values()));
                    setMarkedMap(new Map());
                  }}
                  className="glass-btn-neon px-3 py-1 rounded-lg font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isFa ? 'افزودن به پروگرشن' : 'Add to Progression'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 max-h-[65vh] overflow-y-auto pe-1">
            {filteredWorldSongs.map((s) => {
              const savedObj = worldToSavedProject(s);
              const isPlayingThis = playingSongId === savedObj.id;
              const sections =
                s.sections && s.sections.length > 0
                  ? s.sections
                  : [
                      {
                        labelFa: 'آکوردها',
                        labelEn: 'Chords',
                        startIdx: 0,
                        endIdx: s.chords.length,
                      },
                    ];
              return (
                <article
                  key={s.id}
                  className="liquid-glass rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-100 truncate">{s.title}</h3>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>{s.artist}</span>
                        <span>·</span>
                        <span>{s.genre}</span>
                        <span>·</span>
                        <span className="font-mono text-slate-300" dir="ltr">
                          {s.keyLabel} · {s.bpm} BPM
                        </span>
                        <span>·</span>
                        <span className="text-[#38BDF8]/90 font-medium">
                          {isFa ? `${s.chords.length} آکورد` : `${s.chords.length} chords`}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          isPlayingThis ? onStopPreview() : onPreviewSong(savedObj)
                        }
                        className={`p-1.5 rounded-lg transition-all ${
                          isPlayingThis
                            ? 'bg-rose-500 text-white'
                            : 'glass-btn text-[#38BDF8]'
                        }`}
                        title={isFa ? 'پخش کامل' : 'Play preview'}
                      >
                        {isPlayingThis ? (
                          <Square className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveSong({
                            ...savedObj,
                            id: `saved-${s.id}-${Date.now()}`,
                          });
                        }}
                        className="glass-btn p-1.5 rounded-lg text-slate-300 hover:text-[#EC4899]"
                        title={isFa ? 'ذخیره در قطعات من' : 'Save to My Projects'}
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Full Multi-Section Chord Chips — click = hear sound, bookmark icon = mark for progression */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
                    {sections.map((sec) => {
                      const secChords = s.chords.slice(sec.startIdx, sec.endIdx);
                      if (secChords.length === 0) return null;
                      return (
                        <div key={`${s.id}-${sec.startIdx}`} className="flex flex-col gap-1">
                          <span className="text-[10px] font-semibold text-slate-400 tracking-wide">
                            {isFa ? sec.labelFa : sec.labelEn}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                            {secChords.map((tuple, localIdx) => {
                              const idx = sec.startIdx + localIdx;
                              const [rPc, q, bPc] = tuple;
                              const rQ = rPc * 2;
                              const bQ = typeof bPc === 'number' ? bPc * 2 : undefined;
                              const sym = formatChordSymbol(rQ, q, '12tet-approx', bQ);
                              const markKey = `w-${s.id}-${idx}`;
                              const isMarked = markedMap.has(markKey);

                              return (
                                <div
                                  key={markKey}
                                  className={`inline-flex items-center rounded-lg border text-[11px] font-mono transition-all ${
                                    isMarked
                                      ? 'bg-[#EC4899]/20 border-[#EC4899] text-white'
                                      : 'bg-black/45 border-white/12 text-[#38BDF8] hover:border-[#38BDF8]/60'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => playChordInstant(rQ, q, 0, bQ)}
                                    className="px-2 py-0.5 font-semibold hover:underline"
                                    title={autoPlayOnClick ? (isFa ? 'شنیدن آکورد' : 'Hear chord') : (isFa ? 'انتخاب آکورد' : 'Select chord')}
                                  >
                                    {sym}
                                  </button>
                                  {!autoPlayOnClick && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        playChordAudioNow(rQ, q, 0, bQ);
                                      }}
                                      className="px-1 py-0.5 text-slate-300 hover:text-[#38BDF8] transition-colors"
                                      title={isFa ? `پخش ${sym}` : `Play ${sym}`}
                                      aria-label={isFa ? `پخش ${sym}` : `Play ${sym}`}
                                    >
                                      <Volume2 className="w-3 h-3" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => toggleMarkChord(markKey, sym, rQ, q, bQ)}
                                    className={`pe-1.5 ps-0.5 py-0.5 ${
                                      isMarked ? 'text-[#EC4899]' : 'text-slate-500 hover:text-[#EC4899]'
                                    }`}
                                    title={isFa ? 'نشانه‌گذاری' : 'Mark'}
                                  >
                                    {isMarked ? (
                                      <Check className="w-3 h-3" />
                                    ) : (
                                      <Bookmark className="w-2.5 h-2.5" />
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        /* Sub-tab 2: User's Saved Projects */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Save / Edit Project Form */}
          <section className="xl:col-span-5 liquid-glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/12">
              <div>
                <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <BookmarkPlus className="w-4 h-4 text-[#38BDF8]" />
                  {editingId
                    ? isFa
                      ? 'ویرایش قطعه ذخیره‌شده'
                      : 'Edit Saved Project'
                    : isFa
                    ? 'ثبت آکوردهای قطعه جدید'
                    : 'Save New Project Chords'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isFa
                    ? 'توالی آکورد، سرعت، سووینگ و یادداشت‌های پروژه خودتان را ذخیره کنید'
                    : 'Store chord sequence, BPM, swing, and production notes'}
                </p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetFormToCurrent}
                  className="glass-btn px-2.5 py-1 rounded-lg text-xs text-slate-200"
                >
                  {isFa ? 'جدید' : 'New'}
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 mb-1 font-medium">
                  {isFa ? 'نام قطعه / پروژه' : 'Song / Project Name'}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isFa ? 'مثال: قطعه موزیک من ۱ — بیت پاپ' : 'e.g. Track 1 — Chorus Chords'}
                  className="w-full bg-black/50 border border-white/15 focus:border-[#38BDF8]/75 rounded-xl px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">
                  {isFa ? 'جزئیات و یادداشت‌ها' : 'Details & Notes'}
                </label>
                <textarea
                  rows={3}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder={
                    isFa
                      ? 'یادداشت درباره ملودی، کاپو گیتار، تنظیم، حس و حال یا محل استفاده...'
                      : 'Arrangement cues, guitar capo, mood, or lyric timing...'
                  }
                  className="w-full bg-black/50 border border-white/15 focus:border-[#38BDF8]/75 rounded-xl px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:outline-none resize-y"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="text-slate-400 mb-1 block">{isFa ? 'سرعت (ضرب در دقیقه)' : 'BPM'}</span>
                  <input
                    type="number"
                    min={40}
                    max={220}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value) || 120)}
                    className="w-full bg-black/50 border border-white/15 rounded-xl px-2.5 py-1.5 font-mono tabular-nums text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="text-slate-400 mb-1 block">
                    {isFa ? `سووینگ (${swing}%)` : `Swing (${swing}%)`}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={75}
                    step={1}
                    value={swing}
                    onChange={(e) => setSwing(Number(e.target.value))}
                    className="w-full accent-[#EC4899] mt-1.5"
                  />
                </label>

                <label className="block">
                  <span className="text-slate-400 mb-1 block">{isFa ? 'کسر میزان' : 'Time Sig'}</span>
                  <select
                    value={timeSignature}
                    onChange={(e) => setTimeSignature(e.target.value as TimeSignature)}
                    className="w-full bg-black/50 border border-white/15 rounded-xl px-2 py-1.5 font-mono text-slate-100"
                  >
                    <option value="4/4">4/4</option>
                    <option value="3/4">3/4</option>
                    <option value="6/8">6/8</option>
                    <option value="2/4">2/4</option>
                    <option value="7/8">7/8</option>
                  </select>
                </label>
              </div>

              <div className="p-3 rounded-xl liquid-glass-subtle space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-200 font-medium">
                    {isFa ? 'آکوردهای این قطعه' : 'Chords in this Project'} ({draftBars.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftBars(currentBars.map((b, i) => ({ ...b, id: `sync-${Date.now()}-${i}` })))
                    }
                    className="text-[11px] text-[#EC4899] hover:underline"
                  >
                    {isFa ? 'کپی از پروگرشن فعلی' : 'Pull from Workspace'}
                  </button>
                </div>

                {draftBars.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {draftBars.map((b) => (
                      <div
                        key={b.id}
                        dir="ltr"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/50 border border-white/15 text-xs font-mono text-[#38BDF8]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            playChordInstant(
                              b.rootQuarterStep,
                              b.quality,
                              b.inversion,
                              b.bassQuarterStep
                            )
                          }
                          className="hover:underline"
                        >
                          {b.chordSymbol}
                        </button>
                        {!autoPlayOnClick && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              playChordAudioNow(
                                b.rootQuarterStep,
                                b.quality,
                                b.inversion,
                                b.bassQuarterStep
                              );
                            }}
                            className="p-0.5 text-slate-300 hover:text-[#38BDF8] transition-colors"
                            title={isFa ? `پخش ${b.chordSymbol}` : `Play ${b.chordSymbol}`}
                            aria-label={isFa ? `پخش ${b.chordSymbol}` : `Play ${b.chordSymbol}`}
                          >
                            <Volume2 className="w-3 h-3" />
                          </button>
                        )}
                        <span className="text-[10px] text-slate-400">{b.beats}b</span>
                        <button
                          type="button"
                          onClick={() => setDraftBars((prev) => prev.filter((x) => x.id !== b.id))}
                          className="text-slate-400 hover:text-rose-300"
                          aria-label="Remove chord"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-12 gap-1.5 pt-1">
                  <select
                    value={addRoot}
                    onChange={(e) => setAddRoot(Number(e.target.value))}
                    className="col-span-3 bg-black/50 border border-white/15 rounded-lg px-2 py-1.5 text-slate-100"
                  >
                    {SELECTABLE_ROOTS.map((r) => (
                      <option key={r.quarterStep} value={r.quarterStep}>
                        {r.compactLabel}
                      </option>
                    ))}
                  </select>
                  <select
                    value={addQuality}
                    onChange={(e) => setAddQuality(e.target.value as ChordQuality)}
                    className="col-span-4 bg-black/50 border border-white/15 rounded-lg px-2 py-1.5 text-slate-100"
                  >
                    {ALL_CHORD_DEFINITIONS.map((d) => (
                      <option key={d.quality} value={d.quality}>
                        {d.symbolSuffix || 'Maj'}
                      </option>
                    ))}
                  </select>
                  <select
                    value={addBeats}
                    onChange={(e) => setAddBeats(Number(e.target.value))}
                    className="col-span-2 bg-black/50 border border-white/15 rounded-lg px-1.5 py-1.5 font-mono text-slate-100"
                  >
                    {[1, 2, 3, 4, 6, 8].map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}b
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddChordToDraft}
                    className="col-span-3 glass-btn rounded-lg inline-flex items-center justify-center gap-1 text-[#38BDF8] font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isFa ? 'افزودن' : 'Add'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{isFa ? 'معکوس آکورد جدید:' : 'Inversion:'}</span>
                  <div className="flex gap-1">
                    {([0, 1, 2, 3] as ChordInversion[]).map((inv) => (
                      <button
                        key={inv}
                        type="button"
                        onClick={() => setAddInversion(inv)}
                        className={`px-2 py-0.5 rounded-md text-[10px] ${
                          addInversion === inv
                            ? 'bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/50'
                            : 'bg-black/40 text-slate-400'
                        }`}
                      >
                        {inv === 0 ? (isFa ? 'پایه' : 'Root') : `${inv}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full glass-btn-neon py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
              >
                <BookmarkPlus className="w-4 h-4" />
                {editingId
                  ? isFa
                    ? 'بروزرسانی قطعه در کتابخانه من'
                    : 'Update Project in Library'
                  : isFa
                  ? 'ذخیره در کتابخانه من'
                  : 'Save to My Library'}
              </button>
            </form>
          </section>

          {/* Right: Saved Songs Collection */}
          <section className="xl:col-span-7 flex flex-col gap-4">
            <div className="liquid-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  {isFa ? 'قطعات ذخیره‌شده من' : 'My Saved Projects'}
                </h2>
                <p className="text-xs text-slate-400">
                  {isFa
                    ? `${songs.length} قطعه — کلیک روی هر آکورد برای شنیدن صدا`
                    : `${songs.length} saved project(s) — click any chord to hear it`}
                </p>
              </div>
              <div className="relative flex items-center min-w-[210px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isFa ? 'جستجو در نام، جزئیات یا آکورد...' : 'Search name, notes, or chord...'}
                  className="w-full bg-black/50 border border-white/15 focus:border-[#EC4899]/70 rounded-xl ps-8 pe-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />
              </div>
            </div>

            {filteredSongs.length === 0 ? (
              <div className="liquid-glass rounded-2xl p-10 text-center">
                <p className="text-sm font-semibold text-slate-200">
                  {songs.length === 0
                    ? isFa
                      ? 'هنوز قطعه‌ای در این بخش ذخیره نکرده‌اید'
                      : 'No saved projects yet'
                    : isFa
                    ? 'نتیجه‌ای با این جستجو پیدا نشد'
                    : 'No saved projects match your search'}
                </p>
                <p className="text-xs text-slate-400 mt-1.5">
                  {isFa
                    ? 'می‌توانید از فرم کنار صفحه پروژه بسازید یا از ۲۰۰ آهنگ معروف جهان ذخیره کنید.'
                    : 'Create a project using the form or bookmark songs from the 200 world hits tab.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5">
                {filteredSongs.map((song) => {
                  const isPlayingThis = playingSongId === song.id;
                  const previewNotes = song.bars[0]
                    ? buildChordVoicing(
                        song.bars[0].rootQuarterStep,
                        song.bars[0].quality,
                        song.tuning,
                        4,
                        song.bars[0].inversion,
                        song.bars[0].bassQuarterStep
                      )
                    : [];
                  return (
                    <article
                      key={song.id}
                      className="liquid-glass rounded-2xl p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-slate-100 truncate">
                            {song.name}
                          </h3>
                          <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                            <span>{getScaleLabel(song.scaleId)}</span>
                            <span>·</span>
                            <span dir="ltr">
                              {getQuarterToneMeta(song.rootQuarterStep).shortName}
                            </span>
                            <span>·</span>
                            <span dir="ltr">{song.bpm} BPM</span>
                            <span>·</span>
                            <span>
                              {isFa ? `سووینگ ${song.swing}%` : `Swing ${song.swing}%`}
                            </span>
                            <span>·</span>
                            <span dir="ltr">{song.timeSignature}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => (isPlayingThis ? onStopPreview() : onPreviewSong(song))}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                              isPlayingThis
                                ? 'bg-rose-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.5)]'
                                : 'glass-btn-neon'
                            }`}
                          >
                            {isPlayingThis ? (
                              <Square className="w-3 h-3" />
                            ) : (
                              <Play className="w-3 h-3" />
                            )}
                            {isPlayingThis ? (isFa ? 'توقف' : 'Stop') : isFa ? 'پخش' : 'Play'}
                          </button>

                          <button
                            type="button"
                            onClick={() => onLoadSong(song)}
                            className="glass-btn px-2.5 py-1.5 rounded-xl text-xs text-[#EC4899] inline-flex items-center gap-1"
                            title={isFa ? 'بارگذاری در محیط اصلی' : 'Load into Workspace'}
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            {isFa ? 'بازکردن' : 'Load'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleEditSong(song)}
                            className="glass-btn p-1.5 rounded-xl text-slate-300 hover:text-white"
                            aria-label={isFa ? 'ویرایش' : 'Edit'}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateSong(song)}
                            className="glass-btn p-1.5 rounded-xl text-slate-300 hover:text-white"
                            aria-label={isFa ? 'کپی' : 'Duplicate'}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSong(song.id)}
                            className="glass-btn p-1.5 rounded-xl text-slate-400 hover:text-rose-300"
                            aria-label={isFa ? 'حذف' : 'Delete'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {song.details && (
                        <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                          {song.details}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                        <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                          {song.bars.map((b) => (
                            <div
                              key={b.id}
                              className="inline-flex items-center rounded-md bg-black/45 border border-white/10 hover:border-[#38BDF8]/65"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  playChordInstant(
                                    b.rootQuarterStep,
                                    b.quality,
                                    b.inversion,
                                    b.bassQuarterStep
                                  )
                                }
                                className="text-xs font-mono font-semibold text-[#38BDF8] px-2 py-0.5 hover:underline"
                              >
                                {b.chordSymbol}
                              </button>
                              {!autoPlayOnClick && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    playChordAudioNow(
                                      b.rootQuarterStep,
                                      b.quality,
                                      b.inversion,
                                      b.bassQuarterStep
                                    );
                                  }}
                                  className="pe-1.5 ps-0.5 py-0.5 text-slate-300 hover:text-[#38BDF8] transition-colors"
                                  title={isFa ? `پخش ${b.chordSymbol}` : `Play ${b.chordSymbol}`}
                                  aria-label={isFa ? `پخش ${b.chordSymbol}` : `Play ${b.chordSymbol}`}
                                >
                                  <Volume2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                        {previewNotes.length > 0 && song.bars[0] && (
                          <div className="w-36 shrink-0">
                            <CompactChordKeyboard
                              notes={previewNotes}
                              size="inline"
                              chordLabel={song.bars[0].chordSymbol}
                              onClick={() => audioEngine.playChord(previewNotes, currentInstrument, 94, 1.25)}
                            />
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
