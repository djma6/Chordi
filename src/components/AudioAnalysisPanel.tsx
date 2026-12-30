import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  CheckCircle2,
  Copy,
  Download,
  FileAudio,
  Globe,
  HardDrive,
  ListMusic,
  Pause,
  Play,
  Sparkles,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import { MixLibraryBatchPanel } from './MixLibraryBatchPanel.tsx';
import {
  analyzeAudioFileOffline,
  buildAnalysisDescription,
  MAX_AUDIO_ANALYSIS_SECONDS,
  type AudioAnalysisResult,
} from '../audio/audioAnalyzer.ts';
import {
  extractCoverArtFromAudioFile,
  writeAudioDescriptionAndDownload,
} from '../audio/audioMetadataWriter.ts';
import { mapScaleToCamelot } from '../theory/camelot.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { useLanguage } from '../i18n/translations.tsx';
import type { ChordQuality, InstrumentType } from '../theory/types.ts';

interface AudioAnalysisPanelProps {
  instrument: InstrumentType;
  onApplyDetectedKey: (rootQuarterStep: number, isMajor: boolean, bpm: number) => void;
  onSendChordsToProgression: (chords: Array<{ rootQuarterStep: number; quality: ChordQuality; label: string }>) => void;
}

const NOTE_LABELS_12 = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const PERSIAN_NOTE_NAMES_12 = ['دو', 'دو دیز', 'ر', 'می بمل', 'می', 'فا', 'فا دیز', 'سل', 'لا بمل', 'لا', 'سی بمل', 'سی'];

function formatDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const AudioAnalysisPanel: React.FC<AudioAnalysisPanelProps> = ({
  instrument,
  onApplyDetectedKey,
  onSendChordsToProgression,
}) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';

  const [viewTab, setViewTab] = useState<'batch' | 'single'>('batch');
  const [mode, setMode] = useState<'offline' | 'online'>('offline');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [stageText, setStageText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AudioAnalysisResult | null>(null);
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Smart File Rename options
  const [renameEnabled, setRenameEnabled] = useState<boolean>(true);
  const [renameKeyFormat, setRenameKeyFormat] = useState<
    'open-key' | 'camelot' | 'short' | 'full' | 'persian' | 'none'
  >('open-key');
  const [renameOrder, setRenameOrder] = useState<
    'tempo-key-name' | 'key-tempo-name' | 'name-key-tempo' | 'name-tempo-key' | 'key-name' | 'tempo-name'
  >('key-tempo-name');
  const [renameSeparator, setRenameSeparator] = useState<' - ' | '_' | ' ' | ' | '>(' - ');
  const [renameBaseDraft, setRenameBaseDraft] = useState<string>('');

  // Audio preview playback & embedded cover art
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const coverArtUrlRef = useRef<string | null>(null);
  const [coverArtUrl, setCoverArtUrl] = useState<string | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      if (coverArtUrlRef.current) URL.revokeObjectURL(coverArtUrlRef.current);
    };
  }, []);

  const loadPreviewAudio = (file: File) => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    const url = URL.createObjectURL(file);
    audioUrlRef.current = url;
    if (audioRef.current) {
      audioRef.current.src = url;
      audioRef.current.load();
    }
    setIsPreviewPlaying(false);
    setPreviewProgress(0);
  };

  const stageLabel = (stage: string) => {
    if (isFa) {
      switch (stage) {
        case 'decoding':
          return 'در حال رمزگشایی فایل صوتی...';
        case 'mixing':
          return 'در حال بررسی شکل موج و انرژی...';
        case 'tempo':
          return 'در حال محاسبه دقیق سرعت (تمپو)...';
        case 'key':
          return 'در حال تشخیص گام و تونالیته...';
        case 'chords':
          return 'در حال استخراج آکوردهای غالب...';
        case 'online':
          return 'در حال تایید با هوش مصنوعی آنلاین...';
        default:
          return 'تحلیل کامل شد';
      }
    }
    switch (stage) {
      case 'decoding':
        return 'Decoding audio file...';
      case 'mixing':
        return 'Measuring waveform & loudness...';
      case 'tempo':
        return 'Computing precision tempo (BPM)...';
      case 'key':
        return 'Detecting musical key & scale...';
      case 'chords':
        return 'Extracting dominant chords...';
      case 'online':
        return 'Verifying with online AI...';
      default:
        return 'Analysis complete';
    }
  };

  const runAnalysis = async (file: File, targetMode: 'offline' | 'online') => {
    setSelectedFile(file);
    setErrorMsg(null);
    setStatusNotice(null);
    setResult(null);
    setAnalyzing(true);
    setProgressPct(5);
    setStageText(stageLabel('decoding'));
    loadPreviewAudio(file);
    if (coverArtUrlRef.current) {
      URL.revokeObjectURL(coverArtUrlRef.current);
      coverArtUrlRef.current = null;
    }
    setCoverArtUrl(null);
    void extractCoverArtFromAudioFile(file).then((artUrl) => {
      if (artUrl) {
        if (coverArtUrlRef.current) URL.revokeObjectURL(coverArtUrlRef.current);
        coverArtUrlRef.current = artUrl;
        setCoverArtUrl(artUrl);
      }
    });

    try {
      const offline = await analyzeAudioFileOffline(file, (pct, stage) => {
        setProgressPct(targetMode === 'online' ? Math.round(pct * 0.78) : pct);
        setStageText(stageLabel(stage));
      });

      let finalResult: AudioAnalysisResult = offline;

      if (targetMode === 'online') {
        setStageText(stageLabel('online'));
        setProgressPct(85);
        try {
          const resp = await fetch('/api/analyze-audio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: file.name,
              durationSec: offline.durationSec,
              offlineBpm: offline.bpm,
              offlineKey: offline.primaryKey.keyNameEn,
              chromagram: offline.chromagram,
              topKeys: offline.topKeys.map((k) => ({
                keyNameEn: k.keyNameEn,
                confidencePct: k.confidencePct,
              })),
              energyScore: offline.energyScore,
              loudnessDbFs: offline.loudnessDbFs,
              brightnessHz: offline.brightnessHz,
              detectedChords: offline.detectedChords.map((c) => c.symbol),
            }),
          });
          const data = (await resp.json().catch(() => ({}))) as {
            analysis?: {
              keyRootPc: number;
              mode: 'major' | 'minor';
              bpm: number;
              confidencePct: number;
              summaryFa: string;
              summaryEn: string;
              suggestedChords: string[];
            };
            error?: string;
          };

          if (!resp.ok || !data.analysis) {
            throw new Error(data.error || `HTTP ${resp.status}`);
          }

          const ai = data.analysis;
          const camelot = mapScaleToCamelot(
            ai.mode === 'major' ? 'major' : 'natural-minor',
            ai.keyRootPc * 2
          ).primary;
          const mergedKey = {
            rootPc: ai.keyRootPc,
            mode: ai.mode,
            keyNameEn: `${NOTE_LABELS_12[ai.keyRootPc]} ${ai.mode === 'major' ? 'Major' : 'Minor'}`,
            keyNameFa: `${PERSIAN_NOTE_NAMES_12[ai.keyRootPc]} ${ai.mode === 'major' ? 'ماژور' : 'مینور'}`,
            shortKey: `${NOTE_LABELS_12[ai.keyRootPc]}${ai.mode === 'minor' ? 'm' : ''}`,
            camelotCode: camelot.camelotCode,
            openKeyCode: camelot.openKeyCode,
            confidencePct: ai.confidencePct,
            score: 1,
          };

          const partial = {
            ...offline,
            bpm: ai.bpm,
            exactBpm: ai.bpm,
            bpmConfidencePct: ai.confidencePct,
            primaryKey: mergedKey,
            source: 'online' as const,
            onlineNotes: isFa ? ai.summaryFa : ai.summaryEn,
          };
          const desc = buildAnalysisDescription(partial);
          finalResult = {
            ...partial,
            descriptionEn: ai.summaryEn ? `${desc.descriptionEn} | Note: ${ai.summaryEn}` : desc.descriptionEn,
            descriptionFa: ai.summaryFa ? `${desc.descriptionFa} | توضیح: ${ai.summaryFa}` : desc.descriptionFa,
          };
        } catch (onlineErr) {
          setStatusNotice(
            isFa
              ? 'تحلیل آنلاین در دسترس نبود؛ نتیجه دقیق موتور آفلاین نمایش داده شد.'
              : `Online AI unavailable (${onlineErr instanceof Error ? onlineErr.message : 'error'}). Showing offline DSP analysis.`
          );
        }
      }

      setProgressPct(100);
      setStageText(stageLabel('done'));
      setResult(finalResult);
      // Always default File Description Metadata to DJ-readable English (Rekordbox / Traktor / Serato)
      setDescriptionDraft(finalResult.descriptionEn);
      const dot = file.name.lastIndexOf('.');
      setRenameBaseDraft(dot > 0 ? file.name.slice(0, dot) : file.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'DURATION_EXCEEDED') {
        setErrorMsg(
          isFa
            ? 'طول این فایل صوتی بیشتر از ۹ دقیقه است. لطفاً فایلی کوتاه‌تر از ۹ دقیقه انتخاب کنید.'
            : `Audio duration exceeds the ${MAX_AUDIO_ANALYSIS_SECONDS / 60}:00 limit. Please choose a file under 9 minutes.`
        );
      } else {
        setErrorMsg(
          isFa
            ? 'خواندن این فایل صوتی ممکن نشد. فرمت‌های صوتی استاندارد را امتحان کنید.'
            : `Could not decode audio file: ${msg}`
        );
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChosen = (file: File | undefined) => {
    if (!file) return;
    void runAnalysis(file, mode);
  };

  const buildRenamedBaseName = (): string => {
    if (!selectedFile || !result) return '';
    const dot = selectedFile.name.lastIndexOf('.');
    const origBase = dot > 0 ? selectedFile.name.slice(0, dot) : selectedFile.name;
    const trackName = (renameBaseDraft.trim() || origBase).replace(/[<>:"/\\|?*]+/g, ' ').trim();
    const bpmToken = `${Math.round(result.bpm)}BPM`;
    const keyToken =
      renameKeyFormat === 'open-key'
        ? result.primaryKey.openKeyCode
        : renameKeyFormat === 'camelot'
        ? result.primaryKey.camelotCode
        : renameKeyFormat === 'short'
        ? result.primaryKey.shortKey
        : renameKeyFormat === 'full'
        ? result.primaryKey.keyNameEn
        : renameKeyFormat === 'persian'
        ? result.primaryKey.keyNameFa
        : '';

    const parts: string[] = [];
    if (renameOrder === 'tempo-key-name') {
      parts.push(bpmToken, keyToken, trackName);
    } else if (renameOrder === 'key-tempo-name') {
      parts.push(keyToken, bpmToken, trackName);
    } else if (renameOrder === 'name-key-tempo') {
      parts.push(trackName, keyToken, bpmToken);
    } else if (renameOrder === 'name-tempo-key') {
      parts.push(trackName, bpmToken, keyToken);
    } else if (renameOrder === 'key-name') {
      parts.push(keyToken, trackName);
    } else {
      parts.push(bpmToken, trackName);
    }
    return parts.filter(Boolean).join(renameSeparator);
  };

  const renamedPreviewExt = (() => {
    if (!selectedFile) return '.mp3';
    const dot = selectedFile.name.lastIndexOf('.');
    return dot > 0 ? selectedFile.name.slice(dot) : '.mp3';
  })();
  const renamedPreviewFull = renameEnabled && result ? `${buildRenamedBaseName()}${renamedPreviewExt}` : selectedFile?.name ?? '';

  const handleSaveWithDescription = async () => {
    if (!selectedFile || !result) return;
    const text = descriptionDraft.trim() || (isFa ? result.descriptionFa : result.descriptionEn);
    const customBase = renameEnabled ? buildRenamedBaseName() : undefined;
    const out = await writeAudioDescriptionAndDownload(
      selectedFile,
      text,
      result.bpm,
      result.primaryKey.shortKey,
      customBase
    );
    if (out.mode === 'wav-embedded' || out.mode === 'mp3-embedded') {
      setStatusNotice(
        isFa
          ? `اطلاعات آنالیز داخل بخش توضیحات فایل ${out.outputName} ثبت و دانلود شد.`
          : `Analysis written directly into Description metadata of ${out.outputName}.`
      );
    } else {
      setStatusNotice(
        isFa
          ? `برای حفظ کیفیت این فرمت، فایل توضیحات (${out.outputName}) همراه با گزارش کامل دانلود شد.`
          : `Downloaded companion Description report (${out.outputName}) to preserve container integrity.`
      );
    }
  };

  const handleCopyDescription = async () => {
    try {
      await navigator.clipboard.writeText(descriptionDraft);
      setStatusNotice(isFa ? 'متن توضیحات کپی شد.' : 'Description copied to clipboard.');
    } catch {
      // Ignore clipboard failure
    }
  };

  const togglePreviewPlay = () => {
    const el = audioRef.current;
    if (!el || !selectedFile) return;
    if (isPreviewPlaying) {
      el.pause();
      setIsPreviewPlaying(false);
    } else {
      void el.play().then(() => setIsPreviewPlaying(true)).catch(() => {});
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration > 0) setPreviewProgress(el.currentTime / el.duration);
        }}
        onEnded={() => {
          setIsPreviewPlaying(false);
          setPreviewProgress(0);
        }}
        className="hidden"
      />

      {/* Top View Switcher: Batch Library (Mixed In Key style) vs Single-Track Analyzer */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl liquid-glass w-fit">
        <button
          type="button"
          onClick={() => setViewTab('batch')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            viewTab === 'batch'
              ? 'bg-gradient-to-r from-[#0369A1] to-[#2563EB] text-white shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
          }`}
        >
          <ListMusic className="w-4 h-4" />
          <span>{isFa ? 'صف آنالیز و لایبرری (تا ۱۰ ترک)' : 'Batch Queue & Library (Max 10)'}</span>
        </button>
        <button
          type="button"
          onClick={() => setViewTab('single')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            viewTab === 'single'
              ? 'bg-gradient-to-r from-[#2563EB] to-[#DB2777] text-white shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
          }`}
        >
          <AudioWaveform className="w-4 h-4" />
          <span>{isFa ? 'آنالیز دقیق تکی' : 'Single Track Analyzer'}</span>
        </button>
      </div>

      {viewTab === 'batch' && (
        <MixLibraryBatchPanel
          onOpenInSingleAnalyzer={(file) => {
            setViewTab('single');
            void runAnalysis(file, mode);
          }}
        />
      )}

      {viewTab === 'single' && (
        <>
          {/* Top Upload & Mode Switcher Card */}
          <section className="liquid-glass rounded-3xl p-5 md:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AudioWaveform className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8]" />
              {isFa ? 'آنالیز دقیق گام و سرعت فایل صوتی' : 'Audio Key & Tempo Analyzer'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isFa
                ? 'فایل موسیقی زیر ۹ دقیقه را بارگذاری کنید تا گام اصلی، تمپو، چرخه میکس، انرژی و آکوردها دقیق محاسبه و در توضیحات فایل ثبت شود.'
                : 'Drop any audio file under 9:00 to extract exact Key, BPM, Camelot code, Energy, and Chords — and embed them into file Description metadata.'}
            </p>
          </div>

          {/* Offline vs Online Analysis Mode Switch */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-black/50 border border-slate-300 dark:border-white/15">
            <button
              type="button"
              onClick={() => setMode('offline')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-100 ${
                mode === 'offline'
                  ? 'bg-gradient-to-r from-[#0369A1] to-[#2563EB] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5" />
              <span>{isFa ? 'آنالیز آفلاین' : 'Offline DSP'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('online')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-100 ${
                mode === 'online'
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#DB2777] text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/10'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isFa ? 'آنالیز آنلاین' : 'Online AI'}</span>
            </button>
          </div>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFileChosen(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          className={`relative cursor-pointer rounded-2xl border-2 border-dashed p-7 text-center transition-all duration-150 ${
            isDragging
              ? 'border-[#0369A1] dark:border-[#38BDF8] bg-sky-100/70 dark:bg-[#38BDF8]/15'
              : 'border-slate-300 dark:border-white/20 bg-white/60 dark:bg-black/35 hover:border-[#0369A1] dark:hover:border-[#38BDF8]/70'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm"
            className="hidden"
            onChange={(e) => {
              handleFileChosen(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="flex flex-col items-center gap-2">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0284C7]/18 to-[#EC4899]/18 border border-[#0369A1]/30 dark:border-[#38BDF8]/40 flex items-center justify-center">
              <Upload className="w-5 h-5 text-[#0369A1] dark:text-[#38BDF8]" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selectedFile
                ? selectedFile.name
                : isFa
                ? 'فایل موسیقی را اینجا رها کنید یا کلیک کنید'
                : 'Drop an audio file here or click to browse'}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {isFa
                ? 'حداکثر مدت مجاز: ۹ دقیقه · بدون نیاز به آپلود در حالت آفلاین'
                : 'Maximum duration: 9:00 · 100% private local analysis in Offline mode'}
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        {analyzing && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-[#0369A1] dark:text-[#38BDF8]">
              <span className="inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 animate-pulse" />
                {stageText}
              </span>
              <span className="font-mono tabular-nums">{progressPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full bg-gradient-to-r from-[#0369A1] via-[#2563EB] to-[#EC4899] transition-all duration-150"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/12 border border-rose-500/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusNotice && !errorMsg && (
          <div className="rounded-xl bg-sky-50 dark:bg-[#38BDF8]/12 border border-[#0369A1]/40 dark:border-[#38BDF8]/40 px-4 py-2.5 text-xs text-[#0369A1] dark:text-sky-200 flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}
      </section>

      {/* Results Dashboard */}
      {result && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Primary Metrics & Waveform */}
          <section className="xl:col-span-8 liquid-glass rounded-3xl p-5 flex flex-col gap-5">
            {/* Key KPI Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="liquid-glass-subtle rounded-2xl p-4">
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isFa ? 'گام اصلی' : 'Primary Key'}
                </div>
                <div className="mt-1 text-xl font-extrabold text-[#0369A1] dark:text-[#38BDF8]">
                  {isFa ? result.primaryKey.keyNameFa : result.primaryKey.keyNameEn}
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 mt-0.5">
                  {isFa
                    ? `اطمینان ${result.primaryKey.confidencePct}%`
                    : `${result.primaryKey.confidencePct}% confidence`}
                </div>
              </div>

              <div className="liquid-glass-subtle rounded-2xl p-4">
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isFa ? 'سرعت (تمپو)' : 'Tempo'}
                </div>
                <div className="mt-1 text-xl font-extrabold text-[#BE185D] dark:text-[#F472B6] font-mono tabular-nums" dir="ltr">
                  {result.bpm} <span className="text-xs font-semibold">{isFa ? '' : 'BPM'}</span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                  {isFa
                    ? `دقیق: ${result.exactBpm} · اطمینان ${result.bpmConfidencePct}%`
                    : `Exact ${result.exactBpm} · ${result.bpmConfidencePct}%`}
                </div>
              </div>

              <div className="liquid-glass-subtle rounded-2xl p-4">
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isFa ? 'چرخه میکس' : 'Camelot / Open'}
                </div>
                <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-slate-100 font-mono" dir="ltr">
                  {result.primaryKey.camelotCode} / {result.primaryKey.openKeyCode}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  {result.source === 'online'
                    ? isFa ? 'تاییدشده آنلاین' : 'Online AI Verified'
                    : isFa ? 'موتور دقیق آفلاین' : 'Offline DSP'}
                </div>
              </div>

              <div className="liquid-glass-subtle rounded-2xl p-4">
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isFa ? 'انرژی و مدت' : 'Energy & Length'}
                </div>
                <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums" dir="ltr">
                  {result.energyScore}/100
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                  {formatDuration(result.durationSec)} · {result.loudnessDbFs}{' '}
                  {isFa ? 'دسی‌بل' : 'dBFS'}
                </div>
              </div>
            </div>

            {/* Waveform & Audio Preview Player */}
            <div className="liquid-glass-subtle rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {coverArtUrl && (
                    <img
                      src={coverArtUrl}
                      alt={result.fileName}
                      className="w-14 h-14 rounded-xl object-cover border border-slate-300 dark:border-white/20 shadow-md shrink-0"
                    />
                  )}
                  <button
                    type="button"
                    onClick={togglePreviewPlay}
                    className="glass-btn-neon p-2.5 rounded-full shrink-0"
                    aria-label={isPreviewPlaying ? (isFa ? 'مکث' : 'Pause') : isFa ? 'پخش' : 'Play'}
                  >
                    {isPreviewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                      <FileAudio className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8] shrink-0" />
                      <span className="truncate">{result.fileName}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      {isFa
                        ? `نرخ نمونه‌برداری ${Math.round(result.sampleRate / 1000)} کیلوهرتز · روشنایی ${result.brightnessHz} هرتز`
                        : `${Math.round(result.sampleRate / 1000)} kHz · Brightness ${result.brightnessHz} Hz`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onApplyDetectedKey(
                      result.primaryKey.rootPc * 2,
                      result.primaryKey.mode === 'major',
                      result.bpm
                    )
                  }
                  className="glass-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] shrink-0"
                >
                  {isFa ? 'اعمال گام و سرعت به استودیو' : 'Sync Key & BPM'}
                </button>
              </div>

              {/* Clickable Waveform Bars */}
              <div
                dir="ltr"
                onClick={(e) => {
                  const el = audioRef.current;
                  if (!el || !el.duration) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  el.currentTime = ratio * el.duration;
                  setPreviewProgress(ratio);
                }}
                className="h-16 flex items-center gap-[2px] cursor-pointer px-1 rounded-xl bg-slate-100/90 dark:bg-black/45 border border-slate-200 dark:border-white/10"
              >
                {result.waveformPeaks.map((p, idx) => {
                  const pos = idx / result.waveformPeaks.length;
                  const passed = pos <= previewProgress;
                  return (
                    <div
                      key={idx}
                      style={{ height: `${Math.max(10, Math.round(p * 96))}%` }}
                      className={`flex-1 rounded-full transition-colors ${
                        passed
                          ? 'bg-gradient-to-t from-[#0369A1] to-[#EC4899]'
                          : 'bg-slate-400/55 dark:bg-white/25'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Interactive 12-Bin Pitch Class Chromagram */}
            <div className="liquid-glass-subtle rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {isFa ? 'طیف انرژی ۱۲ نت (کلیک برای شنیدن)' : '12-Bin Pitch Class Profile (click to audition)'}
                </h3>
                <span className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isFa ? 'پررنگ‌ترین نت‌ها ستون اصلی گام هستند' : 'Strongest bins define tonal center'}
                </span>
              </div>
              <div dir="ltr" className="grid grid-cols-12 gap-1.5 items-end h-28 pt-2">
                {result.chromagram.map((val, pc) => {
                  const isTonic = pc === result.primaryKey.rootPc;
                  return (
                    <button
                      key={pc}
                      type="button"
                      onClick={() => audioEngine.triggerNote(60 + pc, 0, instrument, 96, 0.9)}
                      className="flex flex-col items-center gap-1 h-full justify-end group"
                      title={`${NOTE_LABELS_12[pc]}: ${Math.round(val * 100)}%`}
                    >
                      <div className="w-full flex-1 flex items-end bg-slate-200/70 dark:bg-white/[0.05] rounded-lg overflow-hidden">
                        <div
                          style={{ height: `${Math.max(6, Math.round(val * 100))}%` }}
                          className={`w-full rounded-t-md transition-all group-hover:brightness-110 ${
                            isTonic
                              ? 'bg-gradient-to-t from-[#BE185D] to-[#F472B6]'
                              : 'bg-gradient-to-t from-[#0369A1] to-[#38BDF8]'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          isTonic ? 'text-[#BE185D] dark:text-[#F472B6]' : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {NOTE_LABELS_12[pc]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detected Chords Sequence */}
            {result.detectedChords.length > 0 && (
              <div className="liquid-glass-subtle rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {isFa ? 'آکوردهای شناسایی‌شده در طول قطعه' : 'Detected Chord Sequence'}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      onSendChordsToProgression(
                        result.detectedChords.map((c) => ({
                          rootQuarterStep: c.rootPc * 2,
                          quality: c.quality,
                          label: c.symbol,
                        }))
                      )
                    }
                    className="glass-btn-neon px-3 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    {isFa ? 'ارسال به پروگرشن' : 'Send to Progression'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2" dir="ltr">
                  {result.detectedChords.map((c, idx) => (
                    <span
                      key={`${c.symbol}-${idx}`}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 text-xs font-mono font-bold text-[#0369A1] dark:text-[#38BDF8]"
                    >
                      {c.symbol}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right Column: Top Candidates & Description Metadata Writer */}
          <div className="xl:col-span-4 flex flex-col gap-5">
            <section className="liquid-glass rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 pb-2 border-b border-slate-200 dark:border-white/10">
                {isFa ? '۳ گام احتمالی برتر' : 'Top 3 Key Candidates'}
              </h3>
              <div className="space-y-2">
                {result.topKeys.map((k, idx) => (
                  <button
                    key={`${k.rootPc}-${k.mode}`}
                    type="button"
                    onClick={() => onApplyDetectedKey(k.rootPc * 2, k.mode === 'major', result.bpm)}
                    className={`w-full text-start px-3 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                      idx === 0
                        ? 'bg-sky-50 dark:bg-[#38BDF8]/12 border-[#0369A1] dark:border-[#38BDF8]/65'
                        : 'bg-white dark:bg-black/35 border-slate-200 dark:border-white/10 hover:border-[#0369A1]/50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {isFa ? k.keyNameFa : k.keyNameEn}
                      </div>
                      <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400" dir="ltr">
                        {k.camelotCode} / {k.openKeyCode}
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-[#BE185D] dark:text-[#F472B6]">
                      {k.confidencePct}%
                    </span>
                  </button>
                ))}
              </div>
              {result.onlineNotes && (
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-200 dark:border-white/10">
                  {result.onlineNotes}
                </p>
              )}
            </section>

            {/* Smart Rename Pattern Builder */}
            <section className="liquid-glass rounded-3xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-white/10">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isFa ? 'تغییر نام هوشمند فایل' : 'Smart File Rename'}
                </h3>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={renameEnabled}
                    onChange={(e) => setRenameEnabled(e.target.checked)}
                    className="accent-[#0369A1] dark:accent-[#38BDF8]"
                  />
                  <span>{isFa ? 'فعال' : 'Enable'}</span>
                </label>
              </div>

              {renameEnabled && (
                <div className="space-y-2.5 text-xs">
                  {/* One-click Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { labelFa: 'اوپن‌کی + تمپو', labelEn: 'Open Key + BPM', k: 'open-key', o: 'key-tempo-name', s: ' - ' },
                        { labelFa: 'تمپو اول', labelEn: 'BPM First', k: 'camelot', o: 'tempo-key-name', s: ' - ' },
                        { labelFa: 'نام + نت گام', labelEn: 'Name + Note', k: 'short', o: 'name-key-tempo', s: ' - ' },
                        { labelFa: 'خط تیره زیری', labelEn: 'Underscore', k: 'open-key', o: 'tempo-key-name', s: '_' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.labelEn}
                        type="button"
                        onClick={() => {
                          setRenameKeyFormat(p.k);
                          setRenameOrder(p.o);
                          setRenameSeparator(p.s);
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/8 hover:bg-sky-100 dark:hover:bg-[#38BDF8]/18 border border-slate-300 dark:border-white/12 text-[10px] font-semibold text-slate-800 dark:text-slate-200"
                      >
                        {isFa ? p.labelFa : p.labelEn}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                        {isFa ? 'قالب نمایش گام' : 'Key Format'}
                      </span>
                      <select
                        value={renameKeyFormat}
                        onChange={(e) => setRenameKeyFormat(e.target.value as typeof renameKeyFormat)}
                        className="w-full rounded-lg bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 px-2 py-1.5 text-[11px] text-slate-900 dark:text-slate-100"
                      >
                        <option value="open-key">{isFa ? `اوپن‌کی (${result.primaryKey.openKeyCode})` : `Open Key (${result.primaryKey.openKeyCode})`}</option>
                        <option value="camelot">{isFa ? `کملوت (${result.primaryKey.camelotCode})` : `Camelot (${result.primaryKey.camelotCode})`}</option>
                        <option value="short">{isFa ? `نام کوتاه نت (${result.primaryKey.shortKey})` : `Note (${result.primaryKey.shortKey})`}</option>
                        <option value="full">{isFa ? `نام کامل (${result.primaryKey.keyNameEn})` : `Full (${result.primaryKey.keyNameEn})`}</option>
                        <option value="persian">{isFa ? `فارسی (${result.primaryKey.keyNameFa})` : `Persian (${result.primaryKey.keyNameFa})`}</option>
                        <option value="none">{isFa ? 'بدون گام' : 'No Key'}</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                        {isFa ? 'جداکننده' : 'Separator'}
                      </span>
                      <select
                        value={renameSeparator}
                        onChange={(e) => setRenameSeparator(e.target.value as typeof renameSeparator)}
                        className="w-full rounded-lg bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 px-2 py-1.5 text-[11px] text-slate-900 dark:text-slate-100 font-mono"
                      >
                        <option value=" - ">« - »</option>
                        <option value="_">« _ »</option>
                        <option value=" ">{isFa ? 'فاصله' : 'Space'}</option>
                        <option value=" | ">« | »</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                      {isFa ? 'ترتیب قرارگیری در اسم فایل' : 'Naming Order'}
                    </span>
                    <select
                      value={renameOrder}
                      onChange={(e) => setRenameOrder(e.target.value as typeof renameOrder)}
                      className="w-full rounded-lg bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 px-2 py-1.5 text-[11px] text-slate-900 dark:text-slate-100"
                    >
                      <option value="key-tempo-name">{isFa ? 'گام ← تمپو ← نام فایل' : 'Key → BPM → Name'}</option>
                      <option value="tempo-key-name">{isFa ? 'تمپو ← گام ← نام فایل' : 'BPM → Key → Name'}</option>
                      <option value="name-key-tempo">{isFa ? 'نام فایل ← گام ← تمپو' : 'Name → Key → BPM'}</option>
                      <option value="name-tempo-key">{isFa ? 'نام فایل ← تمپو ← گام' : 'Name → BPM → Key'}</option>
                      <option value="key-name">{isFa ? 'فقط گام ← نام فایل' : 'Key → Name'}</option>
                      <option value="tempo-name">{isFa ? 'فقط تمپو ← نام فایل' : 'BPM → Name'}</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                      {isFa ? 'نام پایه فایل' : 'Track Base Name'}
                    </span>
                    <input
                      type="text"
                      value={renameBaseDraft}
                      onChange={(e) => setRenameBaseDraft(e.target.value)}
                      className="w-full rounded-lg bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-slate-100"
                    />
                  </label>

                  <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-[#38BDF8]/10 border border-[#0369A1]/30 dark:border-[#38BDF8]/35">
                    <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                      {isFa ? 'پیش‌نمایش نام جدید فایل:' : 'New Filename Preview:'}
                    </div>
                    <div
                      dir="ltr"
                      className="text-[11px] font-mono font-bold text-[#0369A1] dark:text-[#38BDF8] break-all"
                    >
                      {renamedPreviewFull}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Embed Analysis directly into File Description Metadata */}
            <section className="liquid-glass rounded-3xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-white/10">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isFa ? 'ثبت در توضیحات فایل' : 'File Description Metadata'}
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCopyDescription()}
                  className="glass-btn p-1.5 rounded-lg text-slate-700 dark:text-slate-300"
                  title={isFa ? 'کپی متن' : 'Copy text'}
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                rows={5}
                dir="ltr"
                value={descriptionDraft}
                onChange={(e) => setDescriptionDraft(e.target.value)}
                className="w-full rounded-xl bg-white dark:bg-black/45 border border-slate-300 dark:border-white/15 p-3 text-xs font-mono text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-[#0369A1] dark:focus:border-[#38BDF8]"
              />
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {isFa
                  ? 'قالب انگلیسی استاندارد و سازگار با نرم‌افزارهای دی‌جی (Rekordbox، Traktor و Serato)'
                  : 'Standard English DJ-compatible format for Rekordbox, Traktor, and Serato.'}
              </p>
              <button
                type="button"
                onClick={() => void handleSaveWithDescription()}
                className="glass-btn-neon w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                {isFa
                  ? renameEnabled
                    ? 'تغییر نام، ثبت توضیحات و دانلود'
                    : 'ذخیره توضیحات و دانلود فایل'
                  : renameEnabled
                  ? 'Rename, Write Tag & Download'
                  : 'Write Description & Download'}
              </button>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {isFa
                  ? 'در فایل‌های صوتی استاندارد، اطلاعات گام و سرعت مستقیماً داخل بخش توضیحات فایل ذخیره می‌شود.'
                  : 'Embeds Description, BPM, and Key directly inside WAV (INFO/ICMT) and MP3 (ID3v2.3 UTF-16) metadata.'}
              </p>
            </section>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
