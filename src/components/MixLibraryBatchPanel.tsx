import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUpDown,
  AudioWaveform,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Disc3,
  FolderPlus,
  Link2,
  ListMusic,
  Loader2,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  analyzeAudioFileOffline,
  MAX_AUDIO_ANALYSIS_SECONDS,
} from '../audio/audioAnalyzer.ts';
import {
  extractTrackMetadataFromAudioFile,
  parseArtistTitleFromFilename,
} from '../audio/audioMetadataWriter.ts';
import {
  buildOfflineMixOrder,
  deletePlaylistFromIdb,
  deleteTrackFileHandle,
  deleteTrackFromIdb,
  energyScoreToLevel,
  formatTimeMmSs,
  getCompatibleCamelotCodes,
  getTrackFileHandle,
  loadLibraryFromIdb,
  MAX_ACTIVE_BATCH_SIZE,
  MAX_MIX_SELECTION_SIZE,
  MIN_MIX_SELECTION_SIZE,
  parseCamelot,
  putPlaylistInIdb,
  putTrackInIdb,
  putTracksBulkInIdb,
  resolveFileFromHandle,
  saveTrackFileHandle,
  type AnalysisPlaylist,
  type AnalyzedLibraryTrack,
  type MixOrderSuggestion,
} from '../audio/analysisLibraryStore.ts';
import { CAMELOT_WHEEL_SECTORS } from '../theory/camelot.ts';
import { useLanguage } from '../i18n/translations.tsx';

interface MixLibraryBatchPanelProps {
  onOpenInSingleAnalyzer?: (file: File) => void;
}

interface BatchQueueItem {
  id: string;
  fileName: string;
  file: File;
  handle?: FileSystemFileHandle;
  playlistId: string | null;
  status: 'queued' | 'analyzing' | 'done' | 'error';
  progressPct: number;
  stage: string;
  error?: string;
}

type SortField = 'order' | 'addedAt' | 'title' | 'artist' | 'bpm' | 'camelot' | 'energy' | 'durationSec';

// Exact match to CAMELOT_WHEEL_SECTORS hueColor palette (src/theory/camelot.ts)
const CAMELOT_COLORS: Record<number, string> = {
  1: 'bg-[#14b8a6]/20 text-[#0f766e] dark:text-[#5eead4] border-[#14b8a6]/45',
  2: 'bg-[#06b6d4]/20 text-[#0e7490] dark:text-[#67e8f9] border-[#06b6d4]/45',
  3: 'bg-[#0ea5e9]/20 text-[#0369a1] dark:text-[#7dd3fc] border-[#0ea5e9]/45',
  4: 'bg-[#3b82f6]/20 text-[#1d4ed8] dark:text-[#93c5fd] border-[#3b82f6]/45',
  5: 'bg-[#6366f1]/20 text-[#4338ca] dark:text-[#a5b4fc] border-[#6366f1]/45',
  6: 'bg-[#8b5cf6]/20 text-[#6d28d9] dark:text-[#c4b5fd] border-[#8b5cf6]/45',
  7: 'bg-[#a855f7]/20 text-[#7e22ce] dark:text-[#d8b4fe] border-[#a855f7]/45',
  8: 'bg-[#ec4899]/20 text-[#be185d] dark:text-[#f9a8d4] border-[#ec4899]/45',
  9: 'bg-[#f43f5e]/20 text-[#be123c] dark:text-[#fda4af] border-[#f43f5e]/45',
  10: 'bg-[#f97316]/20 text-[#c2410c] dark:text-[#fdba74] border-[#f97316]/45',
  11: 'bg-[#eab308]/20 text-[#a16207] dark:text-[#fde047] border-[#eab308]/45',
  12: 'bg-[#84cc16]/20 text-[#4d7c0f] dark:text-[#bef264] border-[#84cc16]/45',
};

const CAMELOT_HEX: Record<number, string> = {
  1: '#14b8a6',
  2: '#06b6d4',
  3: '#0ea5e9',
  4: '#3b82f6',
  5: '#6366f1',
  6: '#8b5cf6',
  7: '#a855f7',
  8: '#ec4899',
  9: '#f43f5e',
  10: '#f97316',
  11: '#eab308',
  12: '#84cc16',
};

function getCamelotBadgeClass(code: string): string {
  const parsed = parseCamelot(code);
  if (!parsed) return 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-white/20';
  return CAMELOT_COLORS[parsed.num] || 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/40';
}

function getCamelotHex(code: string): string {
  const parsed = parseCamelot(code);
  return parsed ? CAMELOT_HEX[parsed.num] || '#38bdf8' : '#64748b';
}

function getEnergyBarColor(level: number): string {
  if (level >= 8) return 'bg-gradient-to-r from-rose-500 to-pink-500';
  if (level >= 6) return 'bg-gradient-to-r from-amber-500 to-orange-500';
  if (level >= 4) return 'bg-gradient-to-r from-sky-500 to-blue-500';
  return 'bg-gradient-to-r from-emerald-500 to-teal-500';
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getDisplayTitle(track: AnalyzedLibraryTrack): string {
  if (track.title && track.title.trim()) return track.title.trim();
  return parseArtistTitleFromFilename(track.fileName).title;
}

function getDisplayArtist(track: AnalyzedLibraryTrack): string {
  if (track.artist !== undefined) return track.artist.trim();
  return parseArtistTitleFromFilename(track.fileName).artist;
}

const KEY_FILTER_OPTIONS = [...CAMELOT_WHEEL_SECTORS].sort(
  (a, b) => a.camelotNumber - b.camelotNumber || a.mode.localeCompare(b.mode)
);

export const MixLibraryBatchPanel: React.FC<MixLibraryBatchPanelProps> = ({
  onOpenInSingleAnalyzer,
}) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';

  // High-scale IndexedDB persistent library state (1,000+ tracks supported)
  const [tracks, setTracks] = useState<AnalyzedLibraryTrack[]>([]);
  const [playlists, setPlaylists] = useState<AnalysisPlaylist[]>([]);
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  // Dedicated Search & Filters (Text, Key, BPM Range)
  const [searchQuery, setSearchQuery] = useState('');
  const [keyFilter, setKeyFilter] = useState<string>('ALL');
  const [includeCompatibleKeys, setIncludeCompatibleKeys] = useState<boolean>(false);
  const [camelotPickerOpen, setCamelotPickerOpen] = useState(false);
  const [camelotPopoverPos, setCamelotPopoverPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 348,
  });
  const camelotPickerRef = useRef<HTMLDivElement | null>(null);
  const camelotTriggerRef = useRef<HTMLButtonElement | null>(null);
  const camelotPopoverRef = useRef<HTMLDivElement | null>(null);
  const [bpmMin, setBpmMin] = useState<string>('');
  const [bpmMax, setBpmMax] = useState<string>('');

  const updateCamelotPopoverPosition = useCallback(() => {
    const btn = camelotTriggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = Math.min(348, Math.max(296, window.innerWidth - 16));
    const popHeight = 390;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top =
      spaceBelow >= popHeight || rect.top < popHeight
        ? Math.max(8, Math.min(window.innerHeight - 120, rect.bottom + 6))
        : Math.max(8, rect.top - popHeight - 6);
    const preferredLeft = isFa ? rect.right - popWidth : rect.left;
    const left = Math.max(8, Math.min(window.innerWidth - popWidth - 8, preferredLeft));
    setCamelotPopoverPos({ top, left, width: popWidth });
  }, [isFa]);

  // Close custom Camelot color picker on outside click & keep anchored on scroll/resize
  useEffect(() => {
    if (!camelotPickerOpen) return;
    updateCamelotPopoverPosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        camelotPickerRef.current &&
        !camelotPickerRef.current.contains(target) &&
        (!camelotPopoverRef.current || !camelotPopoverRef.current.contains(target))
      ) {
        setCamelotPickerOpen(false);
      }
    };
    const handleReposition = () => updateCamelotPopoverPosition();
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [camelotPickerOpen, updateCamelotPopoverPosition]);

  // Sorting & Pagination (smooth performance for 1,000+ tracks)
  const [sortField, setSortField] = useState<SortField>('addedAt');
  const [sortAsc, setSortAsc] = useState(false);
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Inline Artist / Title Editor
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editTitleDraft, setEditTitleDraft] = useState('');
  const [editArtistDraft, setEditArtistDraft] = useState('');

  // Batch queue (max 10 active tracks)
  const [queue, setQueue] = useState<BatchQueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'info' | 'warn' | 'error'; text: string } | null>(null);
  const isProcessingQueueRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const relinkInputRef = useRef<HTMLInputElement | null>(null);
  const relinkTargetIdRef = useRef<string | null>(null);

  // In-session live File cache
  const fileCacheRef = useRef<Map<string, File>>(new Map());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playerUrlRef = useRef<string | null>(null);

  // Built-in DJ player state
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.88);

  // Mix order selection & suggestion (strictly 8–10 selected tracks from library)
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [mixSuggestion, setMixSuggestion] = useState<MixOrderSuggestion | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Load full library from IndexedDB (auto-migrates legacy localStorage once)
  useEffect(() => {
    let active = true;
    void loadLibraryFromIdb().then((snap) => {
      if (!active) return;
      setTracks(snap.tracks);
      setPlaylists(snap.playlists);
      setLibraryLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Reset to page 1 whenever filters or playlist change
  useEffect(() => {
    setCurrentPage(1);
  }, [activePlaylistId, searchQuery, keyFilter, includeCompatibleKeys, bpmMin, bpmMax, sortField, sortAsc, pageSize]);

  // Cleanup audio object URL on unmount
  useEffect(() => {
    return () => {
      if (playerUrlRef.current) {
        URL.revokeObjectURL(playerUrlRef.current);
        playerUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const activeQueueCount = useMemo(
    () => queue.filter((q) => q.status === 'queued' || q.status === 'analyzing').length,
    [queue]
  );

  const stageLabel = useCallback(
    (stage: string) => {
      if (isFa) {
        switch (stage) {
          case 'queued':
            return 'در صف انتظار';
          case 'decoding':
            return 'رمزگشایی فایل...';
          case 'mixing':
            return 'تحلیل انرژی و شکل موج...';
          case 'tempo':
            return 'تشخیص تمپو (BPM)...';
          case 'key':
            return 'تشخیص گام و کاملوت...';
          case 'chords':
            return 'استخراج آکوردها، کاور و نقاط میکس...';
          case 'done':
            return 'تکمیل شد';
          default:
            return stage;
        }
      }
      switch (stage) {
        case 'queued':
          return 'Queued';
        case 'decoding':
          return 'Decoding...';
        case 'mixing':
          return 'Measuring energy...';
        case 'tempo':
          return 'Detecting BPM...';
        case 'key':
          return 'Detecting key...';
        case 'chords':
          return 'Finding chords, art & cues...';
        case 'done':
          return 'Done';
        default:
          return stage;
      }
    },
    [isFa]
  );

  // Sequential queue processor
  useEffect(() => {
    if (isProcessingQueueRef.current) return;
    const nextItem = queue.find((q) => q.status === 'queued');
    if (!nextItem) return;

    isProcessingQueueRef.current = true;
    const runNext = async () => {
      setQueue((prev) =>
        prev.map((item) =>
          item.id === nextItem.id
            ? { ...item, status: 'analyzing', progressPct: 4, stage: 'decoding' }
            : item
        )
      );

      try {
        const metaPromise = extractTrackMetadataFromAudioFile(nextItem.file);
        const res = await analyzeAudioFileOffline(nextItem.file, (pct, stage) => {
          setQueue((prev) =>
            prev.map((item) =>
              item.id === nextItem.id ? { ...item, progressPct: pct, stage } : item
            )
          );
        });
        const meta = await metaPromise;

        const trackId = createId('trk');
        fileCacheRef.current.set(trackId, nextItem.file);
        let hasStoredHandle = false;
        if (nextItem.handle) {
          hasStoredHandle = await saveTrackFileHandle(trackId, nextItem.handle);
        }

        const filePathHint = (nextItem.file as File & { path?: string }).path;
        const newTrack: AnalyzedLibraryTrack = {
          id: trackId,
          fileName: nextItem.file.name,
          title: meta.title,
          artist: meta.artist,
          coverDataUrl: meta.coverDataUrl,
          filePathHint: typeof filePathHint === 'string' ? filePathHint : undefined,
          fileSizeBytes: nextItem.file.size,
          durationSec: res.durationSec,
          bpm: res.bpm,
          exactBpm: res.exactBpm,
          bpmConfidencePct: res.bpmConfidencePct,
          keyNameEn: res.primaryKey.keyNameEn,
          keyNameFa: res.primaryKey.keyNameFa,
          shortKey: res.primaryKey.shortKey,
          camelotCode: res.primaryKey.camelotCode,
          openKeyCode: res.primaryKey.openKeyCode,
          energyScore: res.energyScore,
          energyLevel: energyScoreToLevel(res.energyScore),
          loudnessDbFs: res.loudnessDbFs,
          brightnessHz: res.brightnessHz,
          waveformPeaks: res.waveformPeaks,
          detectedChords: res.detectedChords.map((c) => c.symbol),
          mixPoints: res.mixPoints,
          playlistId: nextItem.playlistId,
          addedAt: Date.now(),
          source: 'offline',
          hasStoredHandle,
        };

        await putTrackInIdb(newTrack);
        setTracks((prev) => [newTrack, ...prev]);
        setQueue((prev) =>
          prev.map((item) =>
            item.id === nextItem.id
              ? { ...item, status: 'done', progressPct: 100, stage: 'done' }
              : item
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const friendly =
          msg === 'DURATION_EXCEEDED'
            ? isFa
              ? `بیشتر از ${MAX_AUDIO_ANALYSIS_SECONDS / 60} دقیقه`
              : `Exceeds ${MAX_AUDIO_ANALYSIS_SECONDS / 60}:00 limit`
            : isFa
            ? 'خطا در خواندن فایل صوتی'
            : `Decode error: ${msg}`;
        setQueue((prev) =>
          prev.map((item) =>
            item.id === nextItem.id
              ? { ...item, status: 'error', progressPct: 0, stage: 'error', error: friendly }
              : item
          )
        );
      } finally {
        isProcessingQueueRef.current = false;
      }
    };

    void runNext();
  }, [queue, isFa]);

  const enqueueEntries = useCallback(
    (entries: Array<{ file: File; handle?: FileSystemFileHandle }>) => {
      const audioOnly = entries.filter(
        ({ file }) =>
          file.type.startsWith('audio/') ||
          /\.(mp3|wav|m4a|ogg|flac|aac|webm|aiff)$/i.test(file.name)
      );
      if (audioOnly.length === 0) {
        setNotice({
          kind: 'warn',
          text: isFa
            ? 'فقط فایل‌های صوتی معتبر (MP3، WAV، M4A، FLAC، OGG) پذیرفته می‌شوند.'
            : 'Please select valid audio files (MP3, WAV, M4A, FLAC, OGG).',
        });
        return;
      }

      const remainingSlots = Math.max(0, MAX_ACTIVE_BATCH_SIZE - activeQueueCount);
      if (remainingSlots === 0) {
        setNotice({
          kind: 'warn',
          text: isFa
            ? `صف آنالیز پر است! حداکثر ${MAX_ACTIVE_BATCH_SIZE} موزیک همزمان آنالیز می‌شود؛ لطفاً صبر کنید تا این دسته تمام شود.`
            : `Queue is full (${MAX_ACTIVE_BATCH_SIZE} max at a time). Wait for the current batch to finish.`,
        });
        return;
      }

      const accepted = audioOnly.slice(0, remainingSlots);
      const skipped = audioOnly.length - accepted.length;

      const newItems: BatchQueueItem[] = accepted.map(({ file, handle }) => ({
        id: createId('q'),
        fileName: file.name,
        file,
        handle,
        playlistId: activePlaylistId,
        status: 'queued',
        progressPct: 0,
        stage: 'queued',
      }));

      setQueue((prev) => [...prev, ...newItems]);

      if (skipped > 0) {
        setNotice({
          kind: 'warn',
          text: isFa
            ? `فقط ${accepted.length} فایل به صف اضافه شد. در هر مرحله حداکثر ${MAX_ACTIVE_BATCH_SIZE} موزیک آنالیز می‌شود؛ بعد از اتمام، ${skipped} فایل باقی‌مانده را اضافه کنید.`
            : `Added ${accepted.length} track(s). Max ${MAX_ACTIVE_BATCH_SIZE} per batch; add the remaining ${skipped} after completion.`,
        });
      } else {
        setNotice({
          kind: 'info',
          text: isFa
            ? `${accepted.length} موزیک به صف آنالیز اضافه شد و در لایبرری ذخیره می‌شود.`
            : `Queued ${accepted.length} track(s) for sequential analysis.`,
        });
      }
    },
    [activeQueueCount, activePlaylistId, isFa]
  );

  const handleBrowseClick = async () => {
    const picker = (window as Window & {
      showOpenFilePicker?: (opts?: {
        multiple?: boolean;
        types?: Array<{ description?: string; accept: Record<string, string[]> }>;
      }) => Promise<FileSystemFileHandle[]>;
    }).showOpenFilePicker;

    if (typeof picker === 'function') {
      try {
        const handles = await picker({
          multiple: true,
          types: [
            {
              description: 'Audio Files',
              accept: {
                'audio/*': ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac', '.webm', '.aiff'],
              },
            },
          ],
        });
        const entries: Array<{ file: File; handle?: FileSystemFileHandle }> = [];
        for (const handle of handles) {
          const file = await handle.getFile();
          entries.push({ file, handle });
        }
        enqueueEntries(entries);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    fileInputRef.current?.click();
  };

  const resolveTrackFile = async (track: AnalyzedLibraryTrack): Promise<File | null> => {
    const cached = fileCacheRef.current.get(track.id);
    if (cached) return cached;

    const handle = await getTrackFileHandle(track.id);
    if (handle) {
      const file = await resolveFileFromHandle(handle);
      if (file) {
        fileCacheRef.current.set(track.id, file);
        return file;
      }
    }
    return null;
  };

  const playTrack = async (track: AnalyzedLibraryTrack, seekToSec?: number) => {
    const el = audioRef.current;
    if (!el) return;

    if (playingTrackId === track.id && seekToSec === undefined) {
      if (isPlaying) {
        el.pause();
        setIsPlaying(false);
      } else {
        void el.play().then(() => setIsPlaying(true)).catch(() => {});
      }
      return;
    }

    if (playingTrackId === track.id && seekToSec !== undefined) {
      el.currentTime = Math.max(0, Math.min(el.duration || track.durationSec, seekToSec));
      setCurrentTime(el.currentTime);
      void el.play().then(() => setIsPlaying(true)).catch(() => {});
      return;
    }

    const file = await resolveTrackFile(track);
    if (!file) {
      relinkTargetIdRef.current = track.id;
      setNotice({
        kind: 'warn',
        text: isFa
          ? `برای پخش «${getDisplayTitle(track)}» پس از باز کردن مجدد مرورگر، یک‌بار فایل اصلی را متصل کنید.`
          : `Re-link "${getDisplayTitle(track)}" once to play it after reloading.`,
      });
      return;
    }

    if (playerUrlRef.current) URL.revokeObjectURL(playerUrlRef.current);
    const url = URL.createObjectURL(file);
    playerUrlRef.current = url;
    el.src = url;
    el.volume = volume;
    setPlayingTrackId(track.id);
    setDuration(track.durationSec);
    setCurrentTime(seekToSec ?? 0);

    const startPlay = () => {
      if (seekToSec !== undefined) {
        el.currentTime = Math.max(0, Math.min(el.duration || track.durationSec, seekToSec));
      }
      void el.play().then(() => setIsPlaying(true)).catch(() => {});
    };

    if (el.readyState >= 1) {
      startPlay();
    } else {
      el.onloadedmetadata = () => {
        setDuration(el.duration || track.durationSec);
        startPlay();
        el.onloadedmetadata = null;
      };
      el.load();
    }
  };

  const handleRelinkChosen = async (file: File | undefined) => {
    const targetId = relinkTargetIdRef.current;
    if (!file || !targetId) return;
    fileCacheRef.current.set(targetId, file);
    const track = tracks.find((t) => t.id === targetId);
    relinkTargetIdRef.current = null;
    if (track) {
      setNotice({
        kind: 'info',
        text: isFa ? `فایل «${getDisplayTitle(track)}» دوباره متصل شد.` : `Re-linked "${getDisplayTitle(track)}".`,
      });
      await playTrack(track);
    }
  };

  const triggerRelinkPicker = async (track: AnalyzedLibraryTrack) => {
    const picker = (window as Window & {
      showOpenFilePicker?: (opts?: {
        multiple?: boolean;
        types?: Array<{ description?: string; accept: Record<string, string[]> }>;
      }) => Promise<FileSystemFileHandle[]>;
    }).showOpenFilePicker;

    if (typeof picker === 'function') {
      try {
        const [handle] = await picker({
          multiple: false,
          types: [
            {
              description: 'Audio File',
              accept: {
                'audio/*': ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac', '.webm', '.aiff'],
              },
            },
          ],
        });
        if (handle) {
          const file = await handle.getFile();
          const saved = await saveTrackFileHandle(track.id, handle);
          fileCacheRef.current.set(track.id, file);
          const updated: AnalyzedLibraryTrack = { ...track, hasStoredHandle: saved };
          await putTrackInIdb(updated);
          setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
          setNotice({
            kind: 'info',
            text: isFa ? `فایل «${getDisplayTitle(track)}» متصل و ذخیره شد.` : `Re-linked & saved "${getDisplayTitle(track)}".`,
          });
          await playTrack(updated);
          return;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    relinkTargetIdRef.current = track.id;
    relinkInputRef.current?.click();
  };

  const handleDeleteTrack = (trackId: string) => {
    if (playingTrackId === trackId) {
      audioRef.current?.pause();
      setIsPlaying(false);
      setPlayingTrackId(null);
    }
    fileCacheRef.current.delete(trackId);
    void deleteTrackFileHandle(trackId);
    void deleteTrackFromIdb(trackId);
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
    setSelectedTrackIds((prev) => prev.filter((id) => id !== trackId));
    setMixSuggestion(null);
  };

  const startEditTrack = (track: AnalyzedLibraryTrack) => {
    setEditingTrackId(track.id);
    setEditTitleDraft(getDisplayTitle(track));
    setEditArtistDraft(getDisplayArtist(track));
  };

  const saveEditTrack = async (track: AnalyzedLibraryTrack) => {
    const updated: AnalyzedLibraryTrack = {
      ...track,
      title: editTitleDraft.trim() || getDisplayTitle(track),
      artist: editArtistDraft.trim(),
    };
    await putTrackInIdb(updated);
    setTracks((prev) => prev.map((t) => (t.id === track.id ? updated : t)));
    setEditingTrackId(null);
  };

  const handleCreatePlaylist = () => {
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const pl: AnalysisPlaylist = {
      id: createId('pl'),
      name: trimmed.slice(0, 48),
      createdAt: Date.now(),
    };
    void putPlaylistInIdb(pl);
    setPlaylists((prev) => [...prev, pl]);
    setActivePlaylistId(pl.id);
    setNewPlaylistName('');
    setCreatingPlaylist(false);
  };

  const handleDeletePlaylist = (plId: string) => {
    void deletePlaylistFromIdb(plId);
    setPlaylists((prev) => prev.filter((p) => p.id !== plId));
    const affected: AnalyzedLibraryTrack[] = [];
    setTracks((prev) =>
      prev.map((t) => {
        if (t.playlistId === plId) {
          const upd = { ...t, playlistId: null };
          affected.push(upd);
          return upd;
        }
        return t;
      })
    );
    if (affected.length > 0) void putTracksBulkInIdb(affected);
    if (activePlaylistId === plId) setActivePlaylistId(null);
  };

  const handleOpenInSingle = async (track: AnalyzedLibraryTrack) => {
    if (!onOpenInSingleAnalyzer) return;
    const file = await resolveTrackFile(track);
    if (!file) {
      await triggerRelinkPicker(track);
      return;
    }
    onOpenInSingleAnalyzer(file);
  };

  // Dedicated filter checks (Text, Key / Harmonic Neighbors, BPM Range)
  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    keyFilter !== 'ALL' ||
    bpmMin.trim() !== '' ||
    bpmMax.trim() !== '';

  const resetAllFilters = () => {
    setSearchQuery('');
    setKeyFilter('ALL');
    setIncludeCompatibleKeys(false);
    setBpmMin('');
    setBpmMax('');
  };

  const scopedTracks = useMemo(() => {
    const inPlaylist =
      activePlaylistId === null
        ? tracks
        : tracks.filter((t) => t.playlistId === activePlaylistId);

    const allowedKeys =
      keyFilter === 'ALL'
        ? null
        : new Set(
            includeCompatibleKeys
              ? getCompatibleCamelotCodes(keyFilter)
              : [keyFilter]
          );

    const minNum = bpmMin.trim() === '' ? null : Number(bpmMin);
    const maxNum = bpmMax.trim() === '' ? null : Number(bpmMax);
    const validMin = minNum !== null && Number.isFinite(minNum) ? minNum : null;
    const validMax = maxNum !== null && Number.isFinite(maxNum) ? maxNum : null;

    const q = searchQuery.trim().toLowerCase();

    const filtered = inPlaylist.filter((t) => {
      if (allowedKeys && !allowedKeys.has(t.camelotCode.toUpperCase())) return false;
      if (validMin !== null && t.exactBpm < validMin) return false;
      if (validMax !== null && t.exactBpm > validMax) return false;
      if (q) {
        const title = getDisplayTitle(t).toLowerCase();
        const artist = getDisplayArtist(t).toLowerCase();
        const hay =
          title.includes(q) ||
          artist.includes(q) ||
          t.fileName.toLowerCase().includes(q) ||
          t.detectedChords.some((c) => c.toLowerCase().includes(q));
        if (!hay) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'order') {
        cmp = (a.mixOrderIndex ?? 999999) - (b.mixOrderIndex ?? 999999);
      } else if (sortField === 'title') {
        cmp = getDisplayTitle(a).localeCompare(getDisplayTitle(b));
      } else if (sortField === 'artist') {
        cmp = getDisplayArtist(a).localeCompare(getDisplayArtist(b));
      } else if (sortField === 'bpm') {
        cmp = a.exactBpm - b.exactBpm;
      } else if (sortField === 'camelot') {
        const ca = parseCamelot(a.camelotCode);
        const cb = parseCamelot(b.camelotCode);
        cmp = (ca?.num ?? 99) - (cb?.num ?? 99) || (ca?.letter ?? 'Z').localeCompare(cb?.letter ?? 'Z');
      } else if (sortField === 'energy') {
        cmp = a.energyLevel - b.energyLevel;
      } else if (sortField === 'durationSec') {
        cmp = a.durationSec - b.durationSec;
      } else {
        cmp = a.addedAt - b.addedAt;
      }
      return sortAsc ? cmp : -cmp;
    });

    return sorted;
  }, [tracks, activePlaylistId, keyFilter, includeCompatibleKeys, bpmMin, bpmMax, searchQuery, sortField, sortAsc]);

  // Pagination slice (keeps DOM blazing fast even with 1,000–5,000+ tracks)
  const totalPages = Math.max(1, Math.ceil(scopedTracks.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIdx = (safePage - 1) * pageSize;
  const pagedTracks = useMemo(
    () => scopedTracks.slice(pageStartIdx, pageStartIdx + pageSize),
    [scopedTracks, pageStartIdx, pageSize]
  );

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(
        field === 'order' ||
          field === 'camelot' ||
          field === 'title' ||
          field === 'artist' ||
          field === 'bpm'
      );
    }
  };

  // Selection across ALL pages & filters (strictly 8–10 tracks for smart mix)
  const trackById = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const selectedTrackIdSet = useMemo(() => new Set(selectedTrackIds), [selectedTrackIds]);
  const selectedTracks = useMemo(
    () =>
      selectedTrackIds
        .map((id) => trackById.get(id))
        .filter((t): t is AnalyzedLibraryTrack => Boolean(t)),
    [selectedTrackIds, trackById]
  );
  const isMixSelectionValid =
    selectedTracks.length >= MIN_MIX_SELECTION_SIZE &&
    selectedTracks.length <= MAX_MIX_SELECTION_SIZE;

  const toggleTrackSelection = (trackId: string) => {
    setSelectedTrackIds((prev) => {
      if (prev.includes(trackId)) {
        return prev.filter((id) => id !== trackId);
      }
      if (prev.length >= MAX_MIX_SELECTION_SIZE) {
        setNotice({
          kind: 'warn',
          text: isFa
            ? `برای دقت بهتر، حداکثر ${MAX_MIX_SELECTION_SIZE} ترک قابل انتخاب برای پیشنهاد میکس است. ابتدا یکی را حذف کنید.`
            : `Maximum ${MAX_MIX_SELECTION_SIZE} tracks can be selected for a mix suggestion.`,
        });
        return prev;
      }
      return [...prev, trackId];
    });
  };

  const handleQuickSelectFromView = () => {
    const picks = scopedTracks.slice(0, MAX_MIX_SELECTION_SIZE).map((t) => t.id);
    setSelectedTrackIds(picks);
    if (picks.length < MIN_MIX_SELECTION_SIZE) {
      setNotice({
        kind: 'warn',
        text: isFa
          ? `فقط ${picks.length} ترک در این نما هست. برای پیشنهاد میکس حداقل ${MIN_MIX_SELECTION_SIZE} ترک لازم است.`
          : `Only ${picks.length} tracks in view. At least ${MIN_MIX_SELECTION_SIZE} required.`,
      });
    } else {
      setNotice({
        kind: 'info',
        text: isFa
          ? `${picks.length} ترک انتخاب شد. حالا می‌توانید ترتیب میکس آفلاین یا هوش مصنوعی را دریافت کنید.`
          : `Selected ${picks.length} tracks. Ready to generate a mix order.`,
      });
    }
  };

  const handleRunOfflineMixOrder = () => {
    if (!isMixSelectionValid) {
      setNotice({
        kind: 'warn',
        text: isFa
          ? `لطفاً بین ${MIN_MIX_SELECTION_SIZE} تا ${MAX_MIX_SELECTION_SIZE} ترک از لایبرری انتخاب کنید (فعلی: ${selectedTracks.length}).`
          : `Select between ${MIN_MIX_SELECTION_SIZE} and ${MAX_MIX_SELECTION_SIZE} tracks (currently ${selectedTracks.length}).`,
      });
      return;
    }
    const suggestion = buildOfflineMixOrder(selectedTracks);
    setMixSuggestion(suggestion);
    setNotice({
      kind: 'info',
      text: isFa
        ? `ترتیب میکس برای ${selectedTracks.length} ترک انتخاب‌شده بر اساس کاملوت، تمپو، انرژی و آکوردها محاسبه شد.`
        : `Computed offline harmonic mix order for ${selectedTracks.length} selected tracks.`,
    });
  };

  const handleRunAiMixOrder = async () => {
    if (!isMixSelectionValid) {
      setNotice({
        kind: 'warn',
        text: isFa
          ? `لطفاً بین ${MIN_MIX_SELECTION_SIZE} تا ${MAX_MIX_SELECTION_SIZE} ترک از لایبرری انتخاب کنید (فعلی: ${selectedTracks.length}).`
          : `Select between ${MIN_MIX_SELECTION_SIZE} and ${MAX_MIX_SELECTION_SIZE} tracks (currently ${selectedTracks.length}).`,
      });
      return;
    }
    setAiLoading(true);
    setNotice(null);
    try {
      const resp = await fetch('/api/suggest-mix-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tracks: selectedTracks.map((t) => ({
            id: t.id,
            fileName: `${getDisplayArtist(t) ? `${getDisplayArtist(t)} - ` : ''}${getDisplayTitle(t)}`,
            bpm: t.bpm,
            keyNameEn: t.keyNameEn,
            camelotCode: t.camelotCode,
            openKeyCode: t.openKeyCode,
            energyLevel: t.energyLevel,
            durationSec: t.durationSec,
            detectedChords: t.detectedChords,
            mixPoints: t.mixPoints,
          })),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        suggestion?: MixOrderSuggestion;
        error?: string;
      };
      if (!resp.ok || !data.suggestion) {
        throw new Error(data.error || `HTTP ${resp.status}`);
      }
      setMixSuggestion({ ...data.suggestion, source: 'ai' });
      setNotice({
        kind: 'info',
        text: isFa
          ? `پیشنهاد ترتیب میکس و نقاط ترنزیشن برای ${selectedTracks.length} ترک انتخاب‌شده توسط هوش مصنوعی آماده شد.`
          : `AI mix order and transition advice generated for ${selectedTracks.length} tracks.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setNotice({
        kind: 'error',
        text: isFa
          ? `خطا در ارتباط با هوش مصنوعی (${msg}). می‌توانید از دکمه «مرتب‌سازی هوشمند آفلاین» نیز استفاده کنید.`
          : `AI mix planner error: ${msg}. You can also use offline harmonic sort.`,
      });
    } finally {
      setAiLoading(false);
    }
  };

  const applyMixOrderToLibrary = () => {
    if (!mixSuggestion) return;
    const rankMap = new Map<string, number>();
    mixSuggestion.orderedTrackIds.forEach((id, idx) => rankMap.set(id, idx + 1));
    const changed: AnalyzedLibraryTrack[] = [];
    setTracks((prev) =>
      prev.map((t) => {
        const nextIdx = rankMap.has(t.id) ? rankMap.get(t.id) : undefined;
        if (t.mixOrderIndex !== nextIdx) {
          const upd = { ...t, mixOrderIndex: nextIdx };
          changed.push(upd);
          return upd;
        }
        return t;
      })
    );
    if (changed.length > 0) void putTracksBulkInIdb(changed);
    setSortField('order');
    setSortAsc(true);
    setCurrentPage(1);
    setNotice({
      kind: 'info',
      text: isFa
        ? 'ترتیب پیشنهادی روی ترک‌های انتخاب‌شده در بالای جدول اعمال شد.'
        : 'Applied mix order to selected tracks at the top of the table.',
    });
  };

  const playingTrack = playingTrackId ? trackById.get(playingTrackId) ?? null : null;

  return (
    <div className="flex flex-col gap-5">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => setIsPlaying(false)}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm,.aiff"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).map((file) => ({ file }));
          enqueueEntries(files);
          e.target.value = '';
        }}
      />
      <input
        ref={relinkInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm,.aiff"
        className="hidden"
        onChange={(e) => {
          void handleRelinkChosen(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Upload Dropzone & Playlist Header */}
      <section className="liquid-glass rounded-3xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ListMusic className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8]" />
              {isFa ? 'لایبرری و صف آنالیز حرفه‌ای (ظرفیت بیش از ۱٬۰۰۰ ترک)' : 'High-Scale DJ Library & Batch Queue (1,000+ Tracks)'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isFa
                ? `هر بار حداکثر ${MAX_ACTIVE_BATCH_SIZE} ترک وارد صف کنید تا گام، سرعت، کاور، آرتیست، آکورد و نقاط میکس در حافظه داخلی مرورگر ذخیره شود.`
                : `Queue up to ${MAX_ACTIVE_BATCH_SIZE} tracks at a time. Artwork, artist, BPM, key, chords, and mix cues are stored in IndexedDB for 1,000+ tracks.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-white/15">
              {isFa ? `کل لایبرری: ${tracks.length}` : `Library: ${tracks.length}`}
            </span>
            <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-100 dark:bg-[#38BDF8]/15 text-[#0369A1] dark:text-[#38BDF8] border border-sky-300 dark:border-[#38BDF8]/35">
              {isFa
                ? `صف فعال: ${activeQueueCount} / ${MAX_ACTIVE_BATCH_SIZE}`
                : `Queue: ${activeQueueCount} / ${MAX_ACTIVE_BATCH_SIZE}`}
            </span>
            <button
              type="button"
              onClick={() => void handleBrowseClick()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#0369A1] to-[#2563EB] hover:opacity-95 shadow-sm transition-all cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزودن ترک‌ها (تا ۱۰)' : 'Add Tracks (Max 10)'}</span>
            </button>
          </div>
        </div>

        {/* Drag & Drop Strip */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = Array.from(e.dataTransfer.files ?? []).map((file) => ({ file }));
            enqueueEntries(dropped);
          }}
          onClick={() => void handleBrowseClick()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') void handleBrowseClick();
          }}
          className={`rounded-2xl border-2 border-dashed px-5 py-4 text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-[#0369A1] dark:border-[#38BDF8] bg-sky-100/80 dark:bg-[#38BDF8]/15'
              : 'border-slate-300 dark:border-white/20 bg-white/50 dark:bg-black/30 hover:border-[#0369A1] dark:hover:border-[#38BDF8]/70'
          }`}
        >
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-700 dark:text-slate-300 font-medium">
            <Plus className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
            <span>
              {isFa
                ? 'فایل‌های صوتی را اینجا رها کنید یا کلیک کنید (در هر نوبت حداکثر ۱۰ ترک برای آنالیز)'
                : 'Drop audio files here or click to browse (max 10 tracks per active batch)'}
            </span>
          </div>
        </div>

        {/* Notice banner */}
        {notice && (
          <div
            className={`flex items-start justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs border ${
              notice.kind === 'error'
                ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200'
                : notice.kind === 'warn'
                ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                : 'bg-sky-50 dark:bg-sky-500/15 border-sky-300 dark:border-sky-500/40 text-sky-900 dark:text-sky-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.kind === 'error' || notice.kind === 'warn' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Batch Queue List */}
        {queue.length > 0 && (
          <div className="rounded-2xl bg-slate-50/90 dark:bg-black/40 border border-slate-200 dark:border-white/10 p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>
                {isFa ? 'وضعیت صف آنالیز' : 'Analysis Queue Progress'} ({queue.filter((q) => q.status === 'done').length}/{queue.length})
              </span>
              {activeQueueCount === 0 && (
                <button
                  type="button"
                  onClick={() => setQueue([])}
                  className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  {isFa ? 'پاک کردن گزارش صف' : 'Clear Completed'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
              {queue.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 px-3 py-2 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                      {item.fileName}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0 text-[11px]">
                      {item.status === 'analyzing' && (
                        <Loader2 className="w-3 h-3 animate-spin text-[#0369A1] dark:text-[#38BDF8]" />
                      )}
                      {item.status === 'done' && (
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      )}
                      {item.status === 'error' && (
                        <AlertTriangle className="w-3 h-3 text-rose-500" />
                      )}
                      <span
                        className={
                          item.status === 'error'
                            ? 'text-rose-600 dark:text-rose-300'
                            : item.status === 'done'
                            ? 'text-emerald-600 dark:text-emerald-300'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {item.status === 'error' ? item.error : stageLabel(item.stage)}
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        item.status === 'done'
                          ? 'bg-emerald-500'
                          : item.status === 'error'
                          ? 'bg-rose-500'
                          : 'bg-gradient-to-r from-[#0369A1] to-[#EC4899]'
                      }`}
                      style={{ width: `${item.progressPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Playlists / Sets Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/80 dark:border-white/10">
          <button
            type="button"
            onClick={() => setActivePlaylistId(null)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activePlaylistId === null
                ? 'bg-[#0369A1] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15'
            }`}
          >
            {isFa ? `همه ترک‌ها (${tracks.length})` : `All Tracks (${tracks.length})`}
          </button>

          {playlists.map((pl) => {
            const count = tracks.filter((t) => t.playlistId === pl.id).length;
            const active = activePlaylistId === pl.id;
            return (
              <div
                key={pl.id}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#2563EB] to-[#DB2777] text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActivePlaylistId(pl.id)}
                  className="cursor-pointer"
                >
                  {pl.name} ({count})
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePlaylist(pl.id)}
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                  title={isFa ? 'حذف لیست' : 'Delete playlist'}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {creatingPlaylist ? (
            <div className="inline-flex items-center gap-1.5">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreatePlaylist();
                  if (e.key === 'Escape') setCreatingPlaylist(false);
                }}
                placeholder={isFa ? 'نام لیست پخش...' : 'Set / playlist name...'}
                autoFocus
                className="px-2.5 py-1 rounded-xl text-xs bg-white dark:bg-black/50 border border-slate-300 dark:border-white/20 text-slate-900 dark:text-slate-100 outline-none focus:border-[#0369A1]"
              />
              <button
                type="button"
                onClick={handleCreatePlaylist}
                className="px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-600 text-white cursor-pointer"
              >
                {isFa ? 'ساخت' : 'Add'}
              </button>
              <button
                type="button"
                onClick={() => setCreatingPlaylist(false)}
                className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreatingPlaylist(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border border-dashed border-slate-400 dark:border-white/25 text-slate-600 dark:text-slate-300 hover:border-[#0369A1] hover:text-[#0369A1] dark:hover:text-[#38BDF8] cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>{isFa ? 'لیست جدید' : 'New Set'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Dedicated Filters + Table + Pagination */}
      <section className="liquid-glass rounded-3xl p-4 md:p-5 flex flex-col gap-4">
        {/* 3 Separate Filter Controls: Text, Key, BPM Range */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Text Search (Title / Artist / Chords) */}
          <div className="md:col-span-4 flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {isFa ? 'جستجو (نام ترک، آرتیست یا آکورد)' : 'Search (Title, Artist, Chord)'}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isFa ? 'مثلاً نام خواننده یا ترک...' : 'e.g. Artist or track title...'}
                className="w-full ps-9 pe-3 py-2 rounded-xl text-xs bg-white/85 dark:bg-black/45 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-slate-100 outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
              />
            </div>
          </div>

          {/* Separate Color-Coded Camelot Key Filter Popover */}
          <div className="md:col-span-4 flex flex-col gap-1" ref={camelotPickerRef}>
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {isFa ? 'جستجو بر اساس گام (رنگ‌های دایره کاملوت)' : 'Filter by Key (Camelot Wheel Colors)'}
            </label>
            <div className="flex items-center gap-1.5 relative">
              {(() => {
                const activeSector = keyFilter !== 'ALL' ? KEY_FILTER_OPTIONS.find((k) => k.camelotCode === keyFilter) : null;
                const compatibleSet =
                  keyFilter !== 'ALL' && includeCompatibleKeys
                    ? new Set(getCompatibleCamelotCodes(keyFilter))
                    : null;
                const minorSectors = KEY_FILTER_OPTIONS.filter((k) => k.mode === 'A');
                const majorSectors = KEY_FILTER_OPTIONS.filter((k) => k.mode === 'B');

                return (
                  <>
                    <button
                      ref={camelotTriggerRef}
                      type="button"
                      onClick={() => {
                        if (!camelotPickerOpen) updateCamelotPopoverPosition();
                        setCamelotPickerOpen((open) => !open);
                      }}
                      className="flex-1 flex items-center justify-between gap-2 px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs bg-white/90 dark:bg-black/50 border border-slate-300 dark:border-white/15 hover:border-[#0369A1] dark:hover:border-[#38BDF8] transition-colors cursor-pointer"
                    >
                      {activeSector ? (
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="font-key font-bold text-[11px] text-white px-2 py-0.5 rounded-lg shadow-xs shrink-0"
                            style={{ backgroundColor: activeSector.hueColor }}
                          >
                            {activeSector.camelotCode}
                          </span>
                          <span className="font-key font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {activeSector.shortKey}
                          </span>
                          <span className="font-key text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                            ({activeSector.openKeyCode})
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-700 dark:text-slate-200 font-medium">
                          {isFa ? 'همه گام‌ها' : 'All Keys'}
                        </span>
                      )}
                      <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${camelotPickerOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {camelotPickerOpen &&
                      typeof document !== 'undefined' &&
                      createPortal(
                      <div
                        ref={camelotPopoverRef}
                        style={{
                          position: 'fixed',
                          top: camelotPopoverPos.top,
                          left: camelotPopoverPos.left,
                          width: camelotPopoverPos.width,
                          zIndex: 9999,
                        }}
                        className="rounded-2xl p-3 bg-white/98 dark:bg-[#0c1222]/98 backdrop-blur-xl border border-slate-300 dark:border-white/15 shadow-2xl"
                        dir={isFa ? 'rtl' : 'ltr'}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setKeyFilter('ALL');
                              setCamelotPickerOpen(false);
                            }}
                            className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              keyFilter === 'ALL'
                                ? 'bg-[#0369A1] text-white border-[#0369A1]'
                                : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/15 hover:border-[#0369A1]'
                            }`}
                          >
                            {isFa ? 'همه گام‌ها (All Keys)' : 'All Keys'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCamelotPickerOpen(false)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                            aria-label="Close"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400 px-1 mb-1">
                          <span className="text-center font-key">{isFa ? 'مینور (A)' : 'Minor (A)'}</span>
                          <span className="text-center font-key">{isFa ? 'ماژور (B)' : 'Major (B)'}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 max-h-[310px] overflow-y-auto pe-0.5">
                          <div className="flex flex-col gap-1">
                            {minorSectors.map((k) => {
                              const selected = keyFilter === k.camelotCode;
                              const isNeighbor = !selected && Boolean(compatibleSet?.has(k.camelotCode));
                              return (
                                <button
                                  key={k.camelotCode}
                                  type="button"
                                  onClick={() => {
                                    setKeyFilter(k.camelotCode);
                                    setCamelotPickerOpen(false);
                                  }}
                                  className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl border text-start transition-all cursor-pointer ${
                                    selected
                                      ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white font-bold'
                                      : isNeighbor
                                      ? 'ring-1 ring-[#38BDF8] font-semibold'
                                      : 'hover:brightness-105'
                                  }`}
                                  style={{
                                    backgroundColor: selected ? k.hueColor : `${k.hueColor}22`,
                                    borderColor: selected ? k.hueColor : `${k.hueColor}66`,
                                  }}
                                >
                                  <span
                                    className="font-key font-bold text-[11px] px-1.5 py-0.5 rounded-md min-w-[30px] text-center"
                                    style={{
                                      backgroundColor: selected ? 'rgba(255,255,255,0.25)' : k.hueColor,
                                      color: '#ffffff',
                                    }}
                                  >
                                    {k.camelotCode}
                                  </span>
                                  <span
                                    className={`font-key text-[12px] font-bold flex-1 text-center ${
                                      selected ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                                    }`}
                                  >
                                    {k.shortKey}
                                  </span>
                                  <span
                                    className={`font-key text-[10px] font-semibold ${
                                      selected ? 'text-white/90' : 'text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {k.openKeyCode}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex flex-col gap-1">
                            {majorSectors.map((k) => {
                              const selected = keyFilter === k.camelotCode;
                              const isNeighbor = !selected && Boolean(compatibleSet?.has(k.camelotCode));
                              return (
                                <button
                                  key={k.camelotCode}
                                  type="button"
                                  onClick={() => {
                                    setKeyFilter(k.camelotCode);
                                    setCamelotPickerOpen(false);
                                  }}
                                  className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl border text-start transition-all cursor-pointer ${
                                    selected
                                      ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white font-bold'
                                      : isNeighbor
                                      ? 'ring-1 ring-[#38BDF8] font-semibold'
                                      : 'hover:brightness-105'
                                  }`}
                                  style={{
                                    backgroundColor: selected ? k.hueColor : `${k.hueColor}22`,
                                    borderColor: selected ? k.hueColor : `${k.hueColor}66`,
                                  }}
                                >
                                  <span
                                    className="font-key font-bold text-[11px] px-1.5 py-0.5 rounded-md min-w-[30px] text-center"
                                    style={{
                                      backgroundColor: selected ? 'rgba(255,255,255,0.25)' : k.hueColor,
                                      color: '#ffffff',
                                    }}
                                  >
                                    {k.camelotCode}
                                  </span>
                                  <span
                                    className={`font-key text-[12px] font-bold flex-1 text-center ${
                                      selected ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                                    }`}
                                  >
                                    {k.shortKey}
                                  </span>
                                  <span
                                    className={`font-key text-[10px] font-semibold ${
                                      selected ? 'text-white/90' : 'text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {k.openKeyCode}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}
                  </>
                );
              })()}

              <button
                type="button"
                disabled={keyFilter === 'ALL'}
                onClick={() => setIncludeCompatibleKeys((prev) => !prev)}
                className={`px-2.5 py-2 min-h-[36px] rounded-xl text-[11px] font-semibold border whitespace-nowrap transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  includeCompatibleKeys && keyFilter !== 'ALL'
                    ? 'text-white border-transparent shadow-xs'
                    : 'bg-white/75 dark:bg-black/40 border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-[#0369A1]'
                }`}
                style={
                  includeCompatibleKeys && keyFilter !== 'ALL'
                    ? { backgroundColor: getCamelotHex(keyFilter) }
                    : undefined
                }
                title={isFa ? 'نمایش هم‌گام‌های هماهنگ (±۱ و نسبی)' : 'Include ±1 & relative harmonic keys'}
              >
                {isFa ? 'هم‌گام ±۱' : '±1 Harm.'}
              </button>
            </div>
          </div>

          {/* Separate BPM Range Filter */}
          <div className="md:col-span-3 flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {isFa ? 'محدوده سرعت (BPM)' : 'BPM Range'}
            </label>
            <div className="flex items-center gap-1.5" dir="ltr">
              <input
                type="number"
                min={40}
                max={240}
                value={bpmMin}
                onChange={(e) => setBpmMin(e.target.value)}
                placeholder={isFa ? 'از (مثلاً 120)' : 'Min'}
                className="w-full px-2.5 py-2 rounded-xl text-xs font-mono text-center bg-white/85 dark:bg-black/45 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-slate-100 outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
              />
              <span className="text-slate-400 text-xs font-bold">–</span>
              <input
                type="number"
                min={40}
                max={240}
                value={bpmMax}
                onChange={(e) => setBpmMax(e.target.value)}
                placeholder={isFa ? 'تا (مثلاً 128)' : 'Max'}
                className="w-full px-2.5 py-2 rounded-xl text-xs font-mono text-center bg-white/85 dark:bg-black/45 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-slate-100 outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
              />
            </div>
          </div>

          {/* Reset Filters */}
          <div className="md:col-span-1 flex justify-end">
            <button
              type="button"
              disabled={!hasActiveFilters}
              onClick={resetAllFilters}
              className="w-full md:w-auto inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-white/15 bg-white/70 dark:bg-black/40 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              title={isFa ? 'پاک کردن همه فیلترها' : 'Reset all filters'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mix Set Selection Bar (8 to 10 tracks selected across ALL filters & pages) */}
        <div className="flex flex-col gap-2.5 rounded-2xl px-3.5 py-3 bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-xl font-bold border ${
                  isMixSelectionValid
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                }`}
              >
                {isFa
                  ? `انتخاب برای میکس: ${selectedTracks.length} / ${MAX_MIX_SELECTION_SIZE}`
                  : `Selected for Mix: ${selectedTracks.length} / ${MAX_MIX_SELECTION_SIZE}`}
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-300">
                {isMixSelectionValid
                  ? isFa
                    ? 'آماده است — پیشنهاد ترتیب میکس دقیق را دریافت کنید.'
                    : 'Ready — generate an offline or AI mix order.'
                  : isFa
                  ? `از میان لایبرری ${MIN_MIX_SELECTION_SIZE} تا ${MAX_MIX_SELECTION_SIZE} ترک انتخاب کنید (${Math.max(0, MIN_MIX_SELECTION_SIZE - selectedTracks.length)} ترک دیگر).`
                  : `Pick ${MIN_MIX_SELECTION_SIZE}–${MAX_MIX_SELECTION_SIZE} tracks from your library (${Math.max(0, MIN_MIX_SELECTION_SIZE - selectedTracks.length)} more).`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedTracks.length === 0 && scopedTracks.length >= MIN_MIX_SELECTION_SIZE && (
                <button
                  type="button"
                  onClick={handleQuickSelectFromView}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-white dark:bg-black/40 border border-slate-300 dark:border-white/20 text-slate-700 dark:text-slate-200 hover:border-[#0369A1] cursor-pointer"
                >
                  {isFa ? `انتخاب سریع تا ۱۰ ترک` : 'Quick-select 10'}
                </button>
              )}
              {selectedTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTrackIds([])}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                >
                  {isFa ? 'پاک کردن انتخاب' : 'Clear'}
                </button>
              )}
              <button
                type="button"
                onClick={handleRunOfflineMixOrder}
                disabled={!isMixSelectionValid}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-[#0369A1]/40 dark:border-[#38BDF8]/40 bg-sky-50 dark:bg-[#38BDF8]/15 text-[#0369A1] dark:text-[#38BDF8] hover:bg-sky-100 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'مرتب‌سازی آفلاین' : 'Offline Sort'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRunAiMixOrder()}
                disabled={!isMixSelectionValid || aiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#2563EB] via-[#9333EA] to-[#DB2777] hover:opacity-95 shadow-sm disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
              >
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{aiLoading ? (isFa ? 'در حال محاسبه...' : 'Planning...') : isFa ? 'پیشنهاد میکس با هوش مصنوعی' : 'AI Mix Order'}</span>
              </button>
            </div>
          </div>

          {/* Persistent Selected Track Chips (visible even when switching filters/pages) */}
          {selectedTracks.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/80 dark:border-white/10">
              {selectedTracks.map((st, idx) => (
                <span
                  key={st.id}
                  className="inline-flex items-center gap-1.5 ps-2 pe-1.5 py-0.5 rounded-lg bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 text-[11px] max-w-[200px]"
                >
                  <span className="font-mono font-bold text-[#0369A1] dark:text-[#38BDF8]">{idx + 1}.</span>
                  <span className="truncate text-slate-800 dark:text-slate-100">{getDisplayTitle(st)}</span>
                  <span className="font-mono text-[10px] text-slate-500">{st.camelotCode}</span>
                  <button
                    type="button"
                    onClick={() => toggleTrackSelection(st.id)}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    aria-label="Remove"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Library Table */}
        {!libraryLoaded ? (
          <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isFa ? 'در حال بارگذاری لایبرری...' : 'Loading library...'}</span>
          </div>
        ) : scopedTracks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/40 dark:bg-black/25 py-12 text-center flex flex-col items-center gap-2">
            <Disc3 className="w-9 h-9 text-slate-400" />
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {tracks.length === 0
                ? isFa
                  ? 'هنوز ترکی در لایبرری ذخیره نشده است'
                  : 'No tracks in your library yet'
                : isFa
                ? 'هیچ ترکی با این فیلترها پیدا نشد'
                : 'No tracks match these filters'}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0369A1] text-white cursor-pointer"
              >
                {isFa ? 'نمایش همه ترک‌ها' : 'Reset Filters'}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-black/35">
              <table className="w-full text-xs text-start border-collapse">
                <thead>
                  <tr className="bg-slate-100/90 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-white/10 whitespace-nowrap">
                    <th className="py-2.5 px-2 text-center w-9" title={isFa ? 'انتخاب برای میکس (۸ تا ۱۰ ترک)' : 'Select for mix (8–10 tracks)'}>
                      <input
                        type="checkbox"
                        checked={
                          selectedTracks.length > 0 &&
                          scopedTracks.slice(0, MAX_MIX_SELECTION_SIZE).every((t) => selectedTrackIdSet.has(t.id))
                        }
                        onChange={() => {
                          if (selectedTracks.length > 0) setSelectedTrackIds([]);
                          else handleQuickSelectFromView();
                        }}
                        className="w-3.5 h-3.5 accent-[#2563EB] cursor-pointer"
                        aria-label={isFa ? 'انتخاب سریع یا لغو انتخاب' : 'Quick select or clear'}
                      />
                    </th>
                    <th className="py-2.5 px-2 text-center w-11"></th>
                    <th className="py-2.5 px-2 text-center w-9">
                      <button type="button" onClick={() => toggleSort('order')} className="cursor-pointer hover:text-[#0369A1] font-semibold">
                        #
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-center w-12">{isFa ? 'کاور' : 'Art'}</th>
                    <th className="py-2.5 px-3 text-start">
                      <button type="button" onClick={() => toggleSort('title')} className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:text-[#0369A1]">
                        {isFa ? 'نام ترک' : 'Title'}
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-start">
                      <button type="button" onClick={() => toggleSort('artist')} className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:text-[#0369A1]">
                        {isFa ? 'آرتیست' : 'Artist'}
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-center">
                      <button type="button" onClick={() => toggleSort('bpm')} className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:text-[#0369A1]">
                        {isFa ? 'سرعت' : 'BPM'}
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-center">
                      <button type="button" onClick={() => toggleSort('camelot')} className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:text-[#0369A1]">
                        {isFa ? 'گام' : 'Key'}
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-center">
                      <button type="button" onClick={() => toggleSort('energy')} className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:text-[#0369A1]">
                        {isFa ? 'انرژی' : 'Energy'}
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-start hidden xl:table-cell">{isFa ? 'آکوردها' : 'Chords'}</th>
                    <th className="py-2.5 px-2 text-center">
                      <button type="button" onClick={() => toggleSort('durationSec')} className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:text-[#0369A1]">
                        {isFa ? 'مدت' : 'Time'}
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-center">{isFa ? 'نقاط میکس' : 'Mix Cues'}</th>
                    <th className="py-2.5 px-2 text-center">{isFa ? 'عملیات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedTracks.map((track) => {
                    const isCurrent = playingTrackId === track.id;
                    const isTrackPlaying = isCurrent && isPlaying;
                    const isSelected = selectedTrackIdSet.has(track.id);
                    const selectionDisabled = !isSelected && selectedTracks.length >= MAX_MIX_SELECTION_SIZE;
                    const hasCachedFile = fileCacheRef.current.has(track.id);
                    const displayTitle = getDisplayTitle(track);
                    const displayArtist = getDisplayArtist(track);
                    const isEditing = editingTrackId === track.id;

                    return (
                      <tr
                        key={track.id}
                        className={`border-b border-slate-200/70 dark:border-white/5 transition-colors ${
                          isCurrent
                            ? 'bg-sky-100/75 dark:bg-[#38BDF8]/20'
                            : isSelected
                            ? 'bg-purple-50/75 dark:bg-purple-500/10'
                            : 'hover:bg-slate-100/60 dark:hover:bg-white/5'
                        }`}
                      >
                        <td className="py-2 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={selectionDisabled}
                            onChange={() => toggleTrackSelection(track.id)}
                            className="w-4 h-4 accent-[#2563EB] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                            aria-label={isFa ? `انتخاب ${displayTitle}` : `Select ${displayTitle}`}
                          />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => void playTrack(track)}
                            className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-all cursor-pointer ${
                              isTrackPlaying
                                ? 'bg-[#0369A1] text-white shadow-sm'
                                : 'bg-slate-200/80 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-[#0369A1] hover:text-white'
                            }`}
                            title={isTrackPlaying ? (isFa ? 'توقف' : 'Pause') : isFa ? 'پخش ترک' : 'Play'}
                          >
                            {isTrackPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ms-0.5" />}
                          </button>
                        </td>
                        <td className="py-2 px-2 text-center font-mono text-slate-500 dark:text-slate-400">
                          {track.mixOrderIndex ?? '—'}
                        </td>
                        {/* Cover Art */}
                        <td className="py-2 px-2 text-center">
                          {track.coverDataUrl ? (
                            <img
                              src={track.coverDataUrl}
                              alt=""
                              loading="lazy"
                              className="w-9 h-9 rounded-lg object-cover mx-auto border border-slate-300/60 dark:border-white/15 shadow-sm"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg mx-auto bg-gradient-to-br from-[#0369A1]/20 to-[#EC4899]/20 border border-slate-300/60 dark:border-white/10 flex items-center justify-center">
                              <Music className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                            </div>
                          )}
                        </td>
                        {/* Title */}
                        <td className="py-2 px-3">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editTitleDraft}
                              onChange={(e) => setEditTitleDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void saveEditTrack(track);
                                if (e.key === 'Escape') setEditingTrackId(null);
                              }}
                              className="w-full min-w-[140px] px-2 py-1 rounded-lg bg-white dark:bg-black/60 border border-[#0369A1] text-xs outline-none"
                              autoFocus
                            />
                          ) : (
                            <>
                              <div
                                className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[180px] md:max-w-[220px]"
                                title={track.filePathHint || track.fileName}
                              >
                                {displayTitle}
                              </div>
                              {!hasCachedFile && !track.hasStoredHandle && (
                                <button
                                  type="button"
                                  onClick={() => void triggerRelinkPicker(track)}
                                  className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 dark:text-amber-300 hover:underline cursor-pointer mt-0.5"
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  <span>{isFa ? 'اتصال مجدد فایل' : 'Re-link'}</span>
                                </button>
                              )}
                            </>
                          )}
                        </td>
                        {/* Artist */}
                        <td className="py-2 px-3">
                          {isEditing ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={editArtistDraft}
                                onChange={(e) => setEditArtistDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void saveEditTrack(track);
                                  if (e.key === 'Escape') setEditingTrackId(null);
                                }}
                                placeholder={isFa ? 'نام آرتیست' : 'Artist'}
                                className="w-full min-w-[110px] px-2 py-1 rounded-lg bg-white dark:bg-black/60 border border-[#0369A1] text-xs outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void saveEditTrack(track)}
                                className="p-1 rounded-lg bg-emerald-600 text-white cursor-pointer"
                                title={isFa ? 'ذخیره' : 'Save'}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-700 dark:text-slate-300 truncate block max-w-[140px]">
                              {displayArtist || '—'}
                            </span>
                          )}
                        </td>
                        {/* BPM */}
                        <td className="py-2 px-2 text-center font-key font-bold text-slate-900 dark:text-slate-100">
                          {track.exactBpm}
                        </td>
                        {/* Key / Camelot / Open Key */}
                        <td className="py-2 px-2 text-center">
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className={`px-2 py-0.5 rounded-lg border font-key font-bold text-[11.5px] ${getCamelotBadgeClass(track.camelotCode)}`}>
                              {track.camelotCode}
                            </span>
                            <span className="font-key text-[10.5px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {track.shortKey} · {track.openKeyCode}
                            </span>
                          </div>
                        </td>
                        {/* Energy */}
                        <td className="py-2 px-2 text-center">
                          <div className="inline-flex flex-col items-center gap-1 min-w-[48px]">
                            <span className="font-bold text-slate-800 dark:text-slate-100">{track.energyLevel}/10</span>
                            <div className="w-11 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                              <div
                                className={`h-full ${getEnergyBarColor(track.energyLevel)}`}
                                style={{ width: `${track.energyLevel * 10}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        {/* Chords */}
                        <td className="py-2 px-3 hidden xl:table-cell">
                          <div className="flex flex-wrap gap-1 max-w-[145px]">
                            {track.detectedChords.slice(0, 3).map((ch, idx) => (
                              <span
                                key={`${track.id}_${ch}_${idx}`}
                                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[10px] font-mono text-slate-700 dark:text-slate-200"
                              >
                                {ch}
                              </span>
                            ))}
                          </div>
                        </td>
                        {/* Duration */}
                        <td className="py-2 px-2 text-center font-mono text-slate-600 dark:text-slate-300">
                          {formatTimeMmSs(track.durationSec)}
                        </td>
                        {/* Mix Cues */}
                        <td className="py-2 px-2 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void playTrack(track, track.mixPoints.mixInSec)}
                              className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-mono text-[10px] hover:bg-emerald-500/25 cursor-pointer"
                            >
                              IN {formatTimeMmSs(track.mixPoints.mixInSec)}
                            </button>
                            <button
                              type="button"
                              onClick={() => void playTrack(track, track.mixPoints.mixOutSec)}
                              className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-mono text-[10px] hover:bg-rose-500/25 cursor-pointer"
                            >
                              OUT {formatTimeMmSs(track.mixPoints.mixOutSec)}
                            </button>
                          </div>
                        </td>
                        {/* Actions */}
                        <td className="py-2 px-2 text-center">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => (isEditing ? setEditingTrackId(null) : startEditTrack(track))}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              title={isFa ? 'ویرایش نام و آرتیست' : 'Edit title & artist'}
                            >
                              {isEditing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                            </button>
                            {onOpenInSingleAnalyzer && (
                              <button
                                type="button"
                                onClick={() => void handleOpenInSingle(track)}
                                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-sky-100 dark:hover:bg-[#38BDF8]/20 hover:text-[#0369A1] dark:hover:text-[#38BDF8] cursor-pointer"
                                title={isFa ? 'باز کردن در آنالیز تکی' : 'Single analyzer'}
                              >
                                <AudioWaveform className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteTrack(track.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-100 dark:hover:bg-rose-500/20 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
                              title={isFa ? 'حذف' : 'Delete'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar (scales cleanly to 1,000–5,000+ tracks) */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <span>
                  {isFa
                    ? `نمایش ${pageStartIdx + 1} تا ${Math.min(scopedTracks.length, pageStartIdx + pageSize)} از ${scopedTracks.length} ترک`
                    : `Showing ${pageStartIdx + 1}–${Math.min(scopedTracks.length, pageStartIdx + pageSize)} of ${scopedTracks.length}`}
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-black/40 border border-slate-300 dark:border-white/15 text-xs outline-none cursor-pointer"
                >
                  <option value={25}>25 / {isFa ? 'صفحه' : 'page'}</option>
                  <option value={50}>50 / {isFa ? 'صفحه' : 'page'}</option>
                  <option value={100}>100 / {isFa ? 'صفحه' : 'page'}</option>
                </select>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-black/40 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Prev"
                  >
                    {isFa ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </button>
                  <span className="px-2.5 font-mono font-semibold">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-black/40 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Next"
                  >
                    {isFa ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Built-in DJ Cue Player */}
      {playingTrack && (
        <section className="liquid-glass rounded-3xl p-4 border border-[#0369A1]/30 dark:border-[#38BDF8]/35 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {playingTrack.coverDataUrl ? (
                <img
                  src={playingTrack.coverDataUrl}
                  alt=""
                  className="w-11 h-11 rounded-xl object-cover shrink-0 border border-slate-300/60 dark:border-white/15"
                />
              ) : null}
              <button
                type="button"
                onClick={() => void playTrack(playingTrack)}
                className="w-10 h-10 shrink-0 rounded-full bg-gradient-to-br from-[#0369A1] to-[#2563EB] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ms-0.5" />}
              </button>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {getDisplayTitle(playingTrack)}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  {getDisplayArtist(playingTrack) && <span>{getDisplayArtist(playingTrack)} •</span>}
                  <span className={`px-1.5 py-0.5 rounded border font-key font-bold text-[10.5px] ${getCamelotBadgeClass(playingTrack.camelotCode)}`}>
                    {playingTrack.camelotCode}
                  </span>
                  <span className="font-key font-semibold">{playingTrack.exactBpm} BPM</span>
                  <span className="font-mono">
                    • {formatTimeMmSs(currentTime)} / {formatTimeMmSs(duration || playingTrack.durationSec)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void playTrack(playingTrack, playingTrack.mixPoints.mixInSec)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 cursor-pointer"
              >
                IN {formatTimeMmSs(playingTrack.mixPoints.mixInSec)}
              </button>
              <button
                type="button"
                onClick={() => void playTrack(playingTrack, playingTrack.mixPoints.dropSec)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/35 hover:bg-sky-500/25 cursor-pointer"
              >
                DROP {formatTimeMmSs(playingTrack.mixPoints.dropSec)}
              </button>
              <button
                type="button"
                onClick={() => void playTrack(playingTrack, playingTrack.mixPoints.breakdownSec)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 hover:bg-amber-500/25 cursor-pointer"
              >
                BRK {formatTimeMmSs(playingTrack.mixPoints.breakdownSec)}
              </button>
              <button
                type="button"
                onClick={() => void playTrack(playingTrack, playingTrack.mixPoints.mixOutSec)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35 hover:bg-rose-500/25 cursor-pointer"
              >
                OUT {formatTimeMmSs(playingTrack.mixPoints.mixOutSec)}
              </button>

              <div className="hidden sm:flex items-center gap-1.5 ms-2">
                <Volume2 className="w-3.5 h-3.5 text-slate-500" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="w-16 accent-[#0369A1]"
                />
              </div>
            </div>
          </div>

          <div
            className="relative h-14 rounded-xl bg-slate-100 dark:bg-black/50 border border-slate-200 dark:border-white/10 overflow-hidden cursor-pointer flex items-center px-1 gap-[2px]"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
              const targetSec = ratio * (duration || playingTrack.durationSec);
              void playTrack(playingTrack, targetSec);
            }}
            dir="ltr"
          >
            {playingTrack.waveformPeaks.map((peak, idx) => {
              const barRatio = idx / Math.max(1, playingTrack.waveformPeaks.length - 1);
              const playRatio = currentTime / Math.max(1, duration || playingTrack.durationSec);
              const played = barRatio <= playRatio;
              return (
                <div
                  key={idx}
                  className={`flex-1 rounded-full transition-colors ${
                    played
                      ? 'bg-gradient-to-t from-[#0369A1] to-[#EC4899]'
                      : 'bg-slate-400/45 dark:bg-white/20'
                  }`}
                  style={{ height: `${Math.max(12, Math.min(96, Math.round(peak * 96)))}%` }}
                />
              );
            })}

            {[
              { sec: playingTrack.mixPoints.mixInSec, color: 'bg-emerald-500', label: 'IN' },
              { sec: playingTrack.mixPoints.dropSec, color: 'bg-sky-500', label: 'DRP' },
              { sec: playingTrack.mixPoints.breakdownSec, color: 'bg-amber-500', label: 'BRK' },
              { sec: playingTrack.mixPoints.mixOutSec, color: 'bg-rose-500', label: 'OUT' },
            ].map((pin) => {
              const pct = (pin.sec / Math.max(1, duration || playingTrack.durationSec)) * 100;
              return (
                <div
                  key={pin.label}
                  className={`absolute top-0 bottom-0 w-0.5 ${pin.color} pointer-events-none`}
                  style={{ left: `${Math.max(1, Math.min(99, pct))}%` }}
                >
                  <span className={`absolute top-0.5 -translate-x-1/2 px-1 py-[1px] rounded text-[8px] font-bold text-white ${pin.color}`}>
                    {pin.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mix Order & Transition Advice Card */}
      {mixSuggestion && (
        <section className="liquid-glass rounded-3xl p-5 flex flex-col gap-4 border border-purple-400/35">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                {mixSuggestion.source === 'ai' ? (
                  <Sparkles className="w-4 h-4 text-[#DB2777]" />
                ) : (
                  <Wand2 className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                )}
                {mixSuggestion.source === 'ai'
                  ? isFa
                    ? 'ترتیب میکس پیشنهادی هوش مصنوعی'
                    : 'AI Recommended DJ Mix Order'
                  : isFa
                  ? 'ترتیب میکس هماهنگ (محاسبه آفلاین)'
                  : 'Harmonic Mix Order (Offline DSP)'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isFa ? mixSuggestion.overallNoteFa : mixSuggestion.overallNoteEn}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={applyMixOrderToLibrary}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm cursor-pointer"
              >
                {isFa ? 'اعمال این ترتیب روی لیست' : 'Apply Order to Library'}
              </button>
              <button
                type="button"
                onClick={() => setMixSuggestion(null)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {mixSuggestion.orderedTrackIds.map((id, idx) => {
              const track = trackById.get(id);
              if (!track) return null;
              const nextId = mixSuggestion.orderedTrackIds[idx + 1];
              const step = nextId
                ? mixSuggestion.transitions.find((tr) => tr.fromId === id && tr.toId === nextId)
                : undefined;

              return (
                <React.Fragment key={id}>
                  <div className="rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#0369A1] to-[#DB2777] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      {track.coverDataUrl && (
                        <img src={track.coverDataUrl} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                          {getDisplayTitle(track)}
                          {getDisplayArtist(track) ? (
                            <span className="font-normal text-slate-500 dark:text-slate-400"> — {getDisplayArtist(track)}</span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                          <span className={`px-1.5 py-0.5 rounded border font-key font-bold text-[10.5px] ${getCamelotBadgeClass(track.camelotCode)}`}>
                            {track.camelotCode}
                          </span>
                          <span className="font-key font-semibold">{track.exactBpm} BPM</span>
                          <span className="font-key">• {track.shortKey}</span>
                          <span>• {isFa ? `انرژی ${track.energyLevel}/۱۰` : `E${track.energyLevel}`}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void playTrack(track, track.mixPoints.mixInSec)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-white/10 hover:bg-[#0369A1] hover:text-white transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>{isFa ? 'پخش از IN' : 'Cue IN'}</span>
                    </button>
                  </div>

                  {step && (
                    <div className="mx-4 md:mx-8 my-0.5 rounded-xl bg-sky-50/80 dark:bg-[#0369A1]/15 border border-sky-200 dark:border-[#38BDF8]/30 px-3 py-2 flex flex-col gap-1 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold text-[#0369A1] dark:text-[#38BDF8]">
                          <ArrowDown className="w-3.5 h-3.5" />
                          <span>{isFa ? step.compatibilityLabelFa : step.compatibilityLabelEn}</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-black/40 border border-sky-300 dark:border-[#38BDF8]/40 font-mono text-[10px]">
                            {step.score}%
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[10px]">
                          <button
                            type="button"
                            onClick={() => void playTrack(track, step.mixOutSec)}
                            className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 cursor-pointer hover:bg-rose-500/25"
                          >
                            OUT {formatTimeMmSs(step.mixOutSec)}
                          </button>
                          <span>→</span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextTrk = trackById.get(step.toId);
                              if (nextTrk) void playTrack(nextTrk, step.mixInSec);
                            }}
                            className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-pointer hover:bg-emerald-500/25"
                          >
                            IN {formatTimeMmSs(step.mixInSec)}
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-700 dark:text-slate-200">
                        {isFa ? step.techniqueFa : step.techniqueEn}
                      </p>
                      {(isFa ? step.sharedChordsNoteFa : step.sharedChordsNoteEn) && (
                        <p className="text-slate-500 dark:text-slate-400 text-[10px]">
                          {isFa ? step.sharedChordsNoteFa : step.sharedChordsNoteEn}
                        </p>
                      )}
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
