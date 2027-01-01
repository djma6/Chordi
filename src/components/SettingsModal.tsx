import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Database,
  Download,
  FolderOpen,
  Globe,
  HardDrive,
  Heart,
  Languages,
  Moon,
  Music,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Usb,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { audioEngine } from '../audio/audioEngine.ts';
import {
  connectMidiInput,
  disconnectMidiInput,
  listAsioDrivers,
  listAudioOutputDevices,
  listMidiInputs,
  selectAsioDriver,
  type AsioDriverInfo,
  type AudioOutputDevice,
  type MidiInputPort,
  type RuntimeEnvironment,
} from '../platform/desktopBridge.ts';
import type { ChordDbState } from '../data/famousSongsDb.ts';
import { getApproximateDbBytes, getMergedSongDatabase } from '../data/famousSongsDb.ts';
import type { AudioDriverMode, AudioSettings, InstrumentType, PianoVoiceMode } from '../theory/types.ts';
import { buildChordVoicing } from '../theory/chords.ts';
import { useLanguage } from '../i18n/translations.tsx';
import { APP_VERSION, APP_VERSION_LABEL } from '../version.ts';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  audioSettings: AudioSettings;
  onUpdateAudioSettings: (patch: Partial<AudioSettings>) => void;
  connectedMidiInputName: string | null;
  onMidiInputConnected: (name: string | null, id: string) => void;
  runtimeEnv: RuntimeEnvironment;
  lastBackupAt: string | null;
  backupPathHint: string;
  onChangeBackupPathHint: (path: string) => void;
  onSaveProject: () => void;
  onLoadProjectFile: (file: File) => void;
  onTriggerBackup: (pathHint: string) => Promise<void>;
  onRestoreBackupFile: (file: File) => void;
  onResetDefaults: () => void;
  chordDbState: ChordDbState;
  onUpdateChordDb: () => Promise<void>;
  theme: 'dark' | 'light';
  onChangeTheme: (theme: 'dark' | 'light') => void;
  instrument: InstrumentType;
  autoPlayOnClick: boolean;
  onChangeAutoPlayOnClick: (enabled: boolean) => void;
  onOpenUserGuide?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  audioSettings,
  onUpdateAudioSettings,
  connectedMidiInputName,
  onMidiInputConnected,
  runtimeEnv,
  lastBackupAt,
  backupPathHint,
  onChangeBackupPathHint,
  onSaveProject,
  onLoadProjectFile,
  onTriggerBackup,
  onRestoreBackupFile,
  onResetDefaults,
  chordDbState,
  onUpdateChordDb,
  theme,
  onChangeTheme,
  instrument,
  autoPlayOnClick,
  onChangeAutoPlayOnClick,
  onOpenUserGuide,
}) => {
  const { lang, setLang } = useLanguage();
  const isFa = lang === 'fa';
  const [midiInputs, setMidiInputs] = useState<MidiInputPort[]>([]);
  const [midiMsg, setMidiMsg] = useState<string | null>(null);
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputDevice[]>([]);
  const [asioDrivers, setAsioDrivers] = useState<AsioDriverInfo[]>([]);
  const [asioScanning, setAsioScanning] = useState(false);
  const [asioStatusMsg, setAsioStatusMsg] = useState<string | null>(null);
  const [latencyInfo, setLatencyInfo] = useState(() => audioEngine.getLatencyInfo());
  const [isUpdatingDb, setIsUpdatingDb] = useState(false);
  const [showBackupPathPrompt, setShowBackupPathPrompt] = useState(false);
  const [pathDraft, setPathDraft] = useState(backupPathHint || 'Documents/Chordi Backups');

  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPathDraft(backupPathHint || 'Documents/Chordi Backups');
    setLatencyInfo(audioEngine.getLatencyInfo());
    void listAudioOutputDevices().then(setAudioOutputs);
    void listMidiInputs().then(setMidiInputs);
    if (runtimeEnv.isTauri) {
      void listAsioDrivers().then(setAsioDrivers);
    }
  }, [isOpen, backupPathHint, runtimeEnv.isTauri]);

  const totalSongs = getMergedSongDatabase(chordDbState).length;
  const dbSizeKb = (getApproximateDbBytes(chordDbState) / 1024).toFixed(1);

  const handleScanMidi = async () => {
    const ports = await listMidiInputs();
    setMidiInputs(ports);
    setMidiMsg(
      ports.length > 0
        ? isFa
          ? `${ports.length} میدی کنترلر شناسایی شد.`
          : `Detected ${ports.length} MIDI controller(s).`
        : isFa
        ? 'هیچ میدی کنترلری متصل نیست. کابل اتصال را بررسی کنید یا دوباره اسکن نمایید.'
        : 'No MIDI controllers detected. Check USB connection and scan again.'
    );
  };

  const handleConnectMidi = async (port: MidiInputPort) => {
    try {
      const name = await connectMidiInput(port);
      onMidiInputConnected(name, port.id);
      setMidiMsg(isFa ? `متصل به ${name}` : `Connected to ${name}`);
    } catch (err) {
      setMidiMsg(isFa ? `خطا در اتصال: ${String(err)}` : `Failed: ${String(err)}`);
    }
  };

  const handleDisconnectMidi = async () => {
    await disconnectMidiInput();
    onMidiInputConnected(null, '');
    setMidiMsg(isFa ? 'اتصال میدی کنترلر قطع شد.' : 'Disconnected MIDI controller.');
  };

  const handleChangeLatency = async (patch: Partial<AudioSettings>) => {
    const next = { ...audioSettings, ...patch };
    onUpdateAudioSettings(patch);
    await audioEngine.configureLatencyProfile(next.driverMode, next.bufferSize, next.sampleRate);
    if (patch.outputDeviceId) {
      await audioEngine.setAudioOutputDevice(patch.outputDeviceId);
    }
    if (next.driverMode === 'asio-desktop' && next.asioDriverId && next.asioDriverName && runtimeEnv.isTauri) {
      try {
        await selectAsioDriver(next.asioDriverId, next.asioDriverName, next.bufferSize, next.sampleRate);
      } catch {
        // Ignore transient IPC failure
      }
    }
    setLatencyInfo(audioEngine.getLatencyInfo());
  };

  const handleScanAsioDrivers = async () => {
    setAsioScanning(true);
    try {
      const outputs = await listAudioOutputDevices();
      setAudioOutputs(outputs);
      if (!runtimeEnv.isTauri) {
        setAsioStatusMsg(
          isFa
            ? 'در نسخه مرورگر، دسترسی مستقیم به رجیستری ASIO وجود ندارد؛ برای شناسایی و انتخاب تمام درایورهای ASIO نصب‌شده (Focusrite، Steinberg، ASIO4ALL و...) از نسخه دسکتاپ ویندوز استفاده کنید.'
            : 'Browsers cannot query Windows ASIO drivers directly. Use the Windows desktop installer to detect and select installed ASIO drivers.'
        );
        return;
      }
      const drivers = await listAsioDrivers();
      setAsioDrivers(drivers);
      setAsioStatusMsg(
        drivers.length > 0
          ? isFa
            ? `${drivers.length} درایور ASIO روی سیستم شناسایی شد.`
            : `Found ${drivers.length} installed ASIO driver(s).`
          : isFa
          ? 'هیچ درایور ASIO روی سیستم پیدا نشد. درایور کارت صدای اکسترنال یا ASIO4ALL را نصب و دوباره اسکن کنید.'
          : 'No ASIO drivers found in Windows registry. Install your interface driver or ASIO4ALL and scan again.'
      );
    } finally {
      setAsioScanning(false);
    }
  };

  const handleSelectAsioDriver = async (driverId: string) => {
    if (!driverId) {
      onUpdateAudioSettings({ asioDriverId: '', asioDriverName: '' });
      setAsioStatusMsg(isFa ? 'درایور ASIO انتخابی پاک شد.' : 'Cleared ASIO driver selection.');
      return;
    }
    const found = asioDrivers.find((d) => d.id === driverId);
    const driverName = found?.name ?? driverId;
    const patch: Partial<AudioSettings> = {
      driverMode: 'asio-desktop',
      asioDriverId: driverId,
      asioDriverName: driverName,
    };
    onUpdateAudioSettings(patch);
    await audioEngine.configureLatencyProfile('asio-desktop', audioSettings.bufferSize, audioSettings.sampleRate);
    if (runtimeEnv.isTauri) {
      try {
        const res = await selectAsioDriver(
          driverId,
          driverName,
          audioSettings.bufferSize,
          audioSettings.sampleRate
        );
        setAsioStatusMsg(
          res
            ? isFa
              ? `پروفایل ASIO برای «${res.driverName}» با بافر ${res.bufferSize} ذخیره و تنظیم کم‌تأخیر اعمال شد.`
              : `Saved ASIO profile for "${res.driverName}" (buffer ${res.bufferSize}) and synced low-latency mode.`
            : null
        );
      } catch (err) {
        setAsioStatusMsg(isFa ? `خطا در انتخاب درایور: ${String(err)}` : `Driver error: ${String(err)}`);
      }
    }
    setLatencyInfo(audioEngine.getLatencyInfo());
  };

  const handleConfirmBackup = async () => {
    const cleaned = pathDraft.trim() || 'Documents/Chordi Backups';
    onChangeBackupPathHint(cleaned);
    setShowBackupPathPrompt(false);
    await onTriggerBackup(cleaned);
  };

  const handleUpdateDb = async () => {
    setIsUpdatingDb(true);
    try {
      await onUpdateChordDb();
    } finally {
      setIsUpdatingDb(false);
    }
  };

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
            className="fixed inset-0 bg-slate-900/40 dark:bg-black/70 backdrop-blur-sm z-[80]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={isFa ? 'تنظیمات کوردی' : 'Chordi Settings'}
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.09, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[880px] md:max-h-[88vh] overflow-y-auto z-[90] bg-white/97 dark:bg-[#0B1120]/96 border border-slate-200 dark:border-white/15 shadow-2xl rounded-3xl p-6 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/12">
              <div className="flex items-center gap-2.5">
                <Sliders className="w-5 h-5 text-[#0284C7] dark:text-[#38BDF8]" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {isFa ? 'تنظیمات استودیو کوردی' : 'Chordi Studio Settings'}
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
                      ? 'زبان، ذخیره و بارگذاری پروژه، کنترلر میدی، کارت صدا، پشتیبان‌گیری و بانک آهنگ‌ها'
                      : 'Language, Project Save/Load, MIDI controller, Audio Interface & ASIO, Backup, Song DB'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onOpenUserGuide && (
                  <button
                    type="button"
                    onClick={onOpenUserGuide}
                    className="glass-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isFa ? 'راهنمای کامل' : 'User Guide'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="glass-btn p-2 rounded-xl text-slate-700 dark:text-slate-300"
                  aria-label={isFa ? 'بستن' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* 1. Language & Project Files */}
              <section className="liquid-glass-subtle rounded-2xl p-4 flex flex-col gap-3 md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Languages className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isFa ? 'زبان رابط کاربری' : 'Interface Language'}
                    </span>
                    <div className="flex items-center gap-1 bg-white dark:bg-black/45 p-0.5 rounded-xl border border-slate-300 dark:border-white/12">
                      <button
                        type="button"
                        onClick={() => setLang('fa')}
                        className={`px-3 py-1 rounded-lg text-xs font-medium transition-all duration-100 ${
                          lang === 'fa'
                            ? 'bg-[#38BDF8]/20 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        فارسی
                      </button>
                      <button
                        type="button"
                        onClick={() => setLang('en')}
                        className={`px-3 py-1 rounded-lg text-xs font-medium transition-all duration-100 ${
                          lang === 'en'
                            ? 'bg-[#38BDF8]/20 text-[#0284C7] dark:text-[#38BDF8] font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        English
                      </button>
                    </div>
                  </div>

                  {/* Theme Switch (Light / Dark) — strictly inside Settings */}
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isFa ? 'پوسته' : 'Theme'}
                    </span>
                    <div className="flex items-center gap-1 bg-white dark:bg-black/45 p-0.5 rounded-xl border border-slate-300 dark:border-white/12">
                      <button
                        type="button"
                        onClick={() => onChangeTheme('dark')}
                        className={`px-3 py-1 rounded-lg text-xs font-medium transition-all duration-100 inline-flex items-center gap-1.5 ${
                          theme === 'dark'
                            ? 'bg-gradient-to-r from-[#38BDF8]/25 to-[#EC4899]/25 text-white font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <Moon className="w-3.5 h-3.5" />
                        <span>{isFa ? 'تاریک' : 'Dark'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeTheme('light')}
                        className={`px-3 py-1 rounded-lg text-xs font-medium transition-all duration-100 inline-flex items-center gap-1.5 ${
                          theme === 'light'
                            ? 'bg-gradient-to-r from-[#38BDF8]/22 to-[#EC4899]/22 text-slate-900 font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>{isFa ? 'روشن' : 'Light'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onSaveProject}
                      className="glass-btn px-3 py-1.5 rounded-xl text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5 font-medium"
                    >
                      <Save className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
                      {isFa ? 'ذخیره پروژه' : 'Save Project'}
                    </button>
                    <button
                      type="button"
                      onClick={() => projectInputRef.current?.click()}
                      className="glass-btn px-3 py-1.5 rounded-xl text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5 font-medium"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#DB2777] dark:text-[#EC4899]" />
                      {isFa ? 'بازکردن پروژه' : 'Load Project'}
                    </button>
                    <input
                      ref={projectInputRef}
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onLoadProjectFile(file);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>
                {/* Auto-play on click toggle */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-200 dark:border-white/10">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Volume2 className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {isFa ? 'پخش خودکار نت‌ها و آکوردها هنگام کلیک' : 'Auto-play notes & chords on click'}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        {isFa
                          ? 'اگر خاموش باشد، کلیک فقط انتخاب می‌کند و کنار هر نت یا آکورد دکمه پخش (آیکون اسپیکر) نمایش داده می‌شود.'
                          : 'When off, clicking only selects and a speaker icon button appears beside each note and chord for manual playback.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoPlayOnClick}
                    onClick={() => onChangeAutoPlayOnClick(!autoPlayOnClick)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                      autoPlayOnClick
                        ? 'bg-gradient-to-r from-[#0EA5E9] to-[#EC4899] border-transparent'
                        : 'bg-slate-300 dark:bg-white/15 border-slate-400/50 dark:border-white/20'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        autoPlayOnClick
                          ? isFa
                            ? '-translate-x-6'
                            : 'translate-x-6'
                          : isFa
                          ? '-translate-x-1'
                          : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-200 dark:border-white/10">
                  {isFa
                    ? 'تمام کتابخانه آکوردها، تحلیل انرژی و امتیازدهی توالی، آموزش تصویری و پیشنهاد آکوردها به‌صورت صددرصد آفلاین روی دستگاه اجرا می‌شوند و نیازی به اینترنت ندارند.'
                    : 'All progression presets, energy analysis, 10-point scoring, theory lessons, and chord suggestions run 100% offline inside the app library.'}
                </p>
              </section>

              {/* Piano Voice Selector — strictly visible in Piano mode ONLY (hidden in Guitar mode) */}
              {instrument === 'piano' && (
                <section className="liquid-glass-subtle rounded-2xl p-4 flex flex-col gap-3 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Music className="w-4 h-4 text-[#0369A1] dark:text-[#38BDF8]" />
                      {isFa ? 'نوع صدای پیانو' : 'Piano Sound Engine'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const voicing = buildChordVoicing(0, 'maj7', '12tet-approx', 4, 0);
                        audioEngine.playChord(voicing, 'piano', 92, 1.8);
                      }}
                      className="glass-btn px-3 py-1 rounded-lg text-[11px] font-semibold text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {isFa ? 'شنیدن نمونه' : 'Preview Sound'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {(
                      [
                        {
                          id: 'grand' as PianoVoiceMode,
                          titleFa: 'پیانو آکوستیک',
                          descFa: 'صدای واقعی و طبیعی گرند پیانو',
                          titleEn: 'Acoustic Grand',
                          descEn: 'Sampled natural grand piano',
                        },
                        {
                          id: 'plucked' as PianoVoiceMode,
                          titleFa: 'پیانو پلاکد',
                          descFa: 'ضربه شفاف و کوتاه با حس زخمه‌ای',
                          titleEn: 'Plucked Piano',
                          descEn: 'Crisp plucked attack & fast decay',
                        },
                        {
                          id: 'electric_warm' as PianoVoiceMode,
                          titleFa: 'پیانو الکتریک گرم',
                          descFa: 'صدای گرم و ارگان‌مانند با عمق ملایم',
                          titleEn: 'Warm Electric Organ',
                          descEn: 'Warm organ-piano drawbar tone',
                        },
                        {
                          id: 'pad_infinite' as PianoVoiceMode,
                          titleFa: 'سینت کشیده بی‌نهایت',
                          descFa: 'ادامه‌دار و بی‌وقفه تا رها کردن کلید',
                          titleEn: 'Infinite Synth Pad',
                          descEn: 'Smooth infinite sustain until release',
                        },
                      ]
                    ).map((opt) => {
                      const active = (audioSettings.pianoVoice ?? 'grand') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            audioEngine.setPianoVoice(opt.id);
                            onUpdateAudioSettings({ pianoVoice: opt.id });
                          }}
                          className={`text-start p-3 rounded-xl border transition-all duration-100 ${
                            active
                              ? 'bg-gradient-to-br from-[#0284C7]/18 to-[#EC4899]/16 border-[#0369A1] dark:border-[#38BDF8] shadow-sm'
                              : 'bg-white dark:bg-black/40 border-slate-200 dark:border-white/10 hover:border-[#0369A1]/50'
                          }`}
                        >
                          <div className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                            {isFa ? opt.titleFa : opt.titleEn}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-snug">
                            {isFa ? opt.descFa : opt.descEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 2. MIDI Controller */}
              <section className="liquid-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Usb className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                    {isFa ? 'کنترلر میدی (ورودی زنده)' : 'MIDI Controller Input'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => void handleScanMidi()}
                    className="glass-btn px-2.5 py-1 rounded-lg text-[11px] text-slate-800 dark:text-slate-200"
                  >
                    {isFa ? 'جستجوی دستگاه‌ها' : 'Scan Devices'}
                  </button>
                </div>

                <p className="text-slate-600 dark:text-slate-400">
                  {connectedMidiInputName
                    ? isFa
                      ? `دستگاه متصل: ${connectedMidiInputName}`
                      : `Connected: ${connectedMidiInputName}`
                    : isFa
                    ? 'هیچ کنترلری فعال نیست. می‌توانید از صفحه‌کلید لپ‌تاپ هم استفاده کنید.'
                    : 'No controller active. Laptop keyboard MIDI is always supported.'}
                </p>

                {midiMsg && <p className="text-[#DB2777] dark:text-[#EC4899]">{midiMsg}</p>}

                <div className="space-y-1.5">
                  {midiInputs.map((port) => {
                    const active = connectedMidiInputName === port.name;
                    return (
                      <div
                        key={port.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-black/45 border border-slate-200 dark:border-white/10"
                      >
                        <span className="truncate text-slate-800 dark:text-slate-200">{port.name}</span>
                        {active ? (
                          <button
                            type="button"
                            onClick={() => void handleDisconnectMidi()}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 shrink-0"
                          >
                            {isFa ? 'قطع اتصال' : 'Disconnect'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleConnectMidi(port)}
                            className="glass-btn-neon px-2.5 py-1 rounded-lg shrink-0 font-semibold"
                          >
                            {isFa ? 'اتصال' : 'Connect'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 3. Audio Interface & Low-Latency Driver */}
              <section className="liquid-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[#DB2777] dark:text-[#EC4899]" />
                  {isFa ? 'کارت صدا و درایور کم‌تأخیر' : 'Audio Interface & ASIO'}
                </h3>

                <label className="block">
                  <span className="text-slate-600 dark:text-slate-400 mb-1 block">
                    {isFa ? 'حالت درایور صدا' : 'Audio Driver Mode'}
                  </span>
                  <select
                    value={audioSettings.driverMode}
                    onChange={(e) =>
                      void handleChangeLatency({ driverMode: e.target.value as AudioDriverMode })
                    }
                    className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/15 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-slate-100"
                  >
                    <option value="web-low-latency">
                      {isFa ? 'صدای تعاملی کم‌تأخیر مرورگر (استاندارد)' : 'Web Audio Interactive (Standard)'}
                    </option>
                    <option value="asio-desktop">
                      {isFa ? 'درایور کم‌تأخیر حرفه‌ای (دسکتاپ)' : 'ASIO Low-Latency (Desktop)'}
                    </option>
                    <option value="wasapi-exclusive">
                      {isFa ? 'خروجی انحصاری ویندوز' : 'WASAPI Exclusive (Windows)'}
                    </option>
                    <option value="coreaudio">
                      {isFa ? 'صدای هسته سیستم‌عامل مک' : 'CoreAudio (macOS)'}
                    </option>
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-slate-600 dark:text-slate-400 mb-1 block">
                      {isFa ? 'اندازه بافر (نمونه)' : 'Buffer Size'}
                    </span>
                    <select
                      value={audioSettings.bufferSize}
                      onChange={(e) =>
                        void handleChangeLatency({
                          bufferSize: Number(e.target.value) as AudioSettings['bufferSize'],
                        })
                      }
                      className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/15 rounded-xl px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                    >
                      {[64, 128, 256, 512, 1024].map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-600 dark:text-slate-400 mb-1 block">
                      {isFa ? 'نرخ نمونه‌برداری' : 'Sample Rate'}
                    </span>
                    <select
                      value={audioSettings.sampleRate}
                      onChange={(e) =>
                        void handleChangeLatency({
                          sampleRate: Number(e.target.value) as AudioSettings['sampleRate'],
                        })
                      }
                      className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/15 rounded-xl px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                    >
                      <option value={44100}>{isFa ? '۴۴.۱ کیلوهرتز' : '44.1 kHz'}</option>
                      <option value={48000}>{isFa ? '۴۸ کیلوهرتز' : '48 kHz'}</option>
                      <option value={96000}>{isFa ? '۹۶ کیلوهرتز' : '96 kHz'}</option>
                    </select>
                  </label>
                </div>

                {/* Installed System ASIO Driver Detection & Selection */}
                <div className="rounded-xl bg-white/80 dark:bg-black/40 border border-slate-200 dark:border-white/12 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      {isFa ? 'درایور ASIO کارت صدای سیستم' : 'Installed System ASIO Driver'}
                    </span>
                    <button
                      type="button"
                      disabled={asioScanning}
                      onClick={() => void handleScanAsioDrivers()}
                      className="glass-btn px-2 py-1 rounded-lg text-[10px] font-semibold text-[#0369A1] dark:text-[#38BDF8] inline-flex items-center gap-1 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${asioScanning ? 'animate-spin' : ''}`} />
                      <span>{isFa ? 'اسکن درایورها' : 'Scan ASIO'}</span>
                    </button>
                  </div>

                  {runtimeEnv.isTauri ? (
                    <>
                      <select
                        aria-label={isFa ? 'انتخاب درایور ASIO نصب‌شده روی سیستم' : 'Select installed ASIO driver'}
                        value={audioSettings.asioDriverId ?? ''}
                        onChange={(e) => void handleSelectAsioDriver(e.target.value)}
                        className="w-full bg-white dark:bg-black/55 border border-slate-300 dark:border-white/15 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-slate-100 text-xs"
                      >
                        <option value="">
                          {isFa
                            ? asioDrivers.length > 0
                              ? '— انتخاب درایور ASIO کارت صدا —'
                              : 'درایور ASIO شناسایی نشد (اسکن کنید)'
                            : asioDrivers.length > 0
                            ? '— Select an installed ASIO driver —'
                            : 'No ASIO drivers found (click Scan)'}
                        </option>
                        {asioDrivers.map((drv) => (
                          <option key={drv.id} value={drv.id} title={drv.clsid || drv.description}>
                            {drv.name}
                          </option>
                        ))}
                      </select>
                      {audioSettings.asioDriverName && (
                        <p className="text-[10px] text-[#0369A1] dark:text-[#38BDF8] font-medium">
                          {isFa
                            ? `درایور انتخاب‌شده: ${audioSettings.asioDriverName}`
                            : `Selected driver: ${audioSettings.asioDriverName}`}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {isFa
                          ? 'تمام درایورهای ASIO نصب‌شده در رجیستری ویندوز (Focusrite، Steinberg، ASIO4ALL، RME و...) اینجا نمایش داده می‌شوند و پروفایل بافر کم‌تأخیر با انتخاب شما هماهنگ می‌شود. برای اتصال مستقیم باینری ASIO DLL نیاز به کامپایل همراه با Steinberg ASIO SDK است.'
                          : 'Lists all ASIO drivers registered on Windows (Focusrite, Steinberg, ASIO4ALL, RME, etc.) and syncs the low-latency buffer profile. Direct Steinberg ASIO DLL audio callback hosting requires compiling with the proprietary ASIO SDK.'}
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      {isFa
                        ? 'اسکن و انتخاب مستقیم درایورهای ASIO نصب‌شده روی کارت صدای اکسترنال در نسخه نصبی دسکتاپ ویندوز فعال می‌شود. در مرورگر می‌توانید خروجی کارت صدا را از منوی پایین انتخاب کنید.'
                        : 'Scanning installed Windows ASIO drivers activates in the native desktop installer. In a browser, choose your interface output below.'}
                    </p>
                  )}

                  {asioStatusMsg && (
                    <p className="text-[11px] text-[#DB2777] dark:text-[#F472B6] leading-relaxed">
                      {asioStatusMsg}
                    </p>
                  )}
                </div>

                <label className="block">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-slate-600 dark:text-slate-400">
                      {isFa ? 'خروجی کارت صدا' : 'Audio Output Device'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void listAudioOutputDevices().then(setAudioOutputs)}
                      className="text-[10px] text-[#0369A1] dark:text-[#38BDF8] hover:underline inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>{isFa ? 'به‌روزرسانی لیست' : 'Refresh'}</span>
                    </button>
                  </div>
                  <select
                    value={audioSettings.outputDeviceId}
                    onChange={(e) =>
                      void handleChangeLatency({ outputDeviceId: e.target.value })
                    }
                    className="w-full bg-white dark:bg-black/50 border border-slate-300 dark:border-white/15 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-slate-100"
                  >
                    <option value="default">
                      {isFa ? 'خروجی پیش‌فرض سیستم' : 'System Default Output'}
                    </option>
                    {audioOutputs.map((dev) => (
                      <option key={dev.deviceId} value={dev.deviceId}>
                        {dev.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 pt-1 tabular-nums">
                  <span>{isFa ? 'تأخیر بافر تخمینی:' : 'Buffer Latency:'}</span>
                  <span className="font-mono text-[#0284C7] dark:text-[#38BDF8] font-semibold" dir={isFa ? 'rtl' : 'ltr'}>
                    {isFa
                      ? `${latencyInfo.bufferLatencyMs} میلی‌ثانیه (${latencyInfo.sampleRate / 1000} کیلوهرتز)`
                      : `${latencyInfo.bufferLatencyMs} ms (${latencyInfo.sampleRate / 1000} kHz)`}
                  </span>
                </div>
              </section>

              {/* 4. Full Backup & Restore */}
              <section className="liquid-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Download className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
                  {isFa ? 'پشتیبان‌گیری و بازیابی کامل' : 'Full Backup & Restore'}
                </h3>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  {isFa
                    ? 'شامل تمام تنظیمات، کارت صدا، توالی فعلی، کتابخانه من، امتیاز تمرین‌ها و بانک آهنگ‌ها.'
                    : 'Saves all settings, audio config, workspace progression, My Library songs, practice scores, and song DB.'}
                </p>

                <div className="text-[11px] text-slate-700 dark:text-slate-300 tabular-nums">
                  {isFa ? 'آخرین نسخه پشتیبان:' : 'Last backup:'}{' '}
                  <span className="text-[#DB2777] dark:text-[#EC4899] font-medium">
                    {lastBackupAt
                      ? new Date(lastBackupAt).toLocaleString(isFa ? 'fa-IR' : 'en-US')
                      : isFa
                      ? 'هنوز گرفته نشده'
                      : 'Not taken yet'}
                  </span>
                </div>

                {showBackupPathPrompt ? (
                  <div className="p-3 rounded-xl bg-sky-50 dark:bg-black/55 border border-[#0284C7]/40 dark:border-[#38BDF8]/40 space-y-2.5">
                    <label className="block">
                      <span className="text-[#0284C7] dark:text-[#38BDF8] font-medium block mb-1">
                        {isFa
                          ? 'آدرس یا پوشه محل ذخیره فایل پشتیبان را وارد کنید:'
                          : 'Enter destination folder / path for your backup:'}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={pathDraft}
                        onChange={(e) => setPathDraft(e.target.value)}
                        placeholder={isFa ? 'مسیر پوشه دلخواه' : 'D:/Backups/Chordi'}
                        className="w-full bg-white dark:bg-black/60 border border-slate-300 dark:border-white/20 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowBackupPathPrompt(false)}
                        className="glass-btn px-3 py-1.5 rounded-lg"
                      >
                        {isFa ? 'انصراف' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmBackup()}
                        className="glass-btn-neon px-3 py-1.5 rounded-lg font-semibold"
                      >
                        {isFa ? 'تأیید و پشتیبان‌گیری' : 'Confirm & Backup'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBackupPathPrompt(true)}
                      className="glass-btn-neon px-3.5 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isFa ? 'پشتیبان‌گیری کامل' : 'Create Backup'}
                    </button>
                    <button
                      type="button"
                      onClick={() => restoreInputRef.current?.click()}
                      className="glass-btn px-3 py-2 rounded-xl inline-flex items-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      {isFa ? 'بازیابی پشتیبان' : 'Restore Backup'}
                    </button>
                    <button
                      type="button"
                      onClick={onResetDefaults}
                      className="glass-btn px-3 py-2 rounded-xl text-rose-600 dark:text-rose-300 inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {isFa ? 'بازنشانی' : 'Reset'}
                    </button>
                    <input
                      ref={restoreInputRef}
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onRestoreBackupFile(file);
                        e.target.value = '';
                      }}
                    />
                  </div>
                )}
              </section>

              {/* 5. Internal Famous Songs Chord Database Update */}
              <section className="liquid-glass-subtle rounded-2xl p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Database className="w-4 h-4 text-amber-500 dark:text-[#FFD43B]" />
                    {isFa ? 'به‌روزرسانی بانک آکوردهای محبوب' : 'World Song Chords Database'}
                  </h3>

                  <div className="text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-x-2 tabular-nums">
                    <span>{isFa ? `${totalSongs} آهنگ معروف` : `${totalSongs} famous songs`}</span>
                    <span>·</span>
                    <span>{isFa ? `${dbSizeKb} کیلوبایت` : `${dbSizeKb} KB`}</span>
                    <span>·</span>
                    <span>{isFa ? `نسخه ${chordDbState.version}` : chordDbState.version}</span>
                  </div>

                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {isFa
                      ? 'این بانک شامل آکوردهای پاپ، راک، جاز، هیپ‌هاپ، الکترونیک، کلاسیک و ایرانی است و با یک کلیک به‌صورت خودکار به‌روزرسانی می‌شود.'
                      : 'Includes Pop, Rock, Jazz, Hip-Hop, Electronic, Classical, and Persian hits. Updates silently from internal curated catalogs.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isUpdatingDb}
                  onClick={() => void handleUpdateDb()}
                  className="glass-btn px-3.5 py-2.5 rounded-xl text-amber-700 dark:text-[#FFD43B] font-semibold inline-flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingDb ? 'animate-spin' : ''}`} />
                  {isUpdatingDb
                    ? isFa
                      ? 'در حال بررسی و به‌روزرسانی...'
                      : 'Updating library...'
                    : isFa
                    ? 'بررسی و دریافت آکوردهای جدید'
                    : 'Update Song Chord Library'}
                </button>
              </section>

              {/* 6. About Chordi / درباره کوردی */}
              <section className="md:col-span-2 rounded-2xl p-5 md:p-6 bg-gradient-to-br from-[#0284C7]/12 via-white/90 to-[#EC4899]/12 dark:from-[#0EA5E9]/14 dark:via-[#0D1322]/90 dark:to-[#EC4899]/14 border border-[#0369A1]/30 dark:border-[#38BDF8]/30 shadow-sm flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/12">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0284C7] via-[#2563EB] to-[#EC4899] text-white flex items-center justify-center shadow-md">
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                        {isFa ? 'درباره کوردی' : 'About Chordi'}
                      </h3>
                      <p className="text-[11px] font-medium text-[#0369A1] dark:text-[#38BDF8]">
                        {isFa
                          ? 'اثر مسیح نظری با نام هنری DJMA6'
                          : 'Created by Masih Nazari (DJMA6)'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      dir={isFa ? 'rtl' : 'ltr'}
                      className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-500/15 border border-[#0284C7]/35 dark:border-[#38BDF8]/45 text-[11px] font-bold text-[#0369A1] dark:text-[#38BDF8] tabular-nums"
                    >
                      {isFa ? (
                        <>
                          نسخه <bdi dir="ltr" className="font-mono">{APP_VERSION}</bdi>
                        </>
                      ) : (
                        <span className="font-mono">Version {APP_VERSION}</span>
                      )}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-white/80 dark:bg-black/45 border border-[#DB2777]/35 dark:border-[#EC4899]/40 text-[11px] font-bold text-[#BE185D] dark:text-[#F472B6] inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{isFa ? 'رایگان و دارای حق نشر' : 'Free · Copyright Protected'}</span>
                    </span>
                  </div>
                </div>

                {isFa ? (
                  <div className="space-y-3 text-[13px] leading-7 text-slate-800 dark:text-slate-200">
                    <p>
                      سلام رفیق موزیسین! <strong className="text-[#0369A1] dark:text-[#38BDF8]">کوردی</strong> حاصل حدود <strong className="text-slate-900 dark:text-white">یک سال</strong> برنامه‌ریزی، طراحی، آزمون‌وخطا و شب‌زنده‌داریه؛ ساخته شده توسط <strong className="text-[#BE185D] dark:text-[#F472B6]">مسیح نظری (DJMA6)</strong> همراه با یک تیم همدل و حرفه‌ای متشکل از <strong className="text-slate-900 dark:text-white">تیم گرافیک، تیم صدا و اساتید تئوری موسیقی</strong>.
                    </p>
                    <p>
                      هدف ما خیلی ساده‌ست: برای تازه‌کارها مسیر یادگیری آکورد و گام رو از همون قدم اول شفاف، لذت‌بخش و بی‌دردسر کنیم؛ و برای حرفه‌ای‌ها هم دستیاری همیشه آماده باشه که با پیشنهادهای هوشمند و تازه، ایده‌های جدید بسازن و کارهای موندگار خلق کنن.
                    </p>
                    <p>
                      این پروژه فعلاً به‌صورت کاملاً <strong className="text-[#0369A1] dark:text-[#38BDF8]">رایگان</strong> در اختیار شماست و همه حقوق مادی و معنوی اون طبق <strong className="text-slate-900 dark:text-white">قانون کپی‌رایت</strong> محفوظه تا از هرگونه سوءاستفاده غیرمجاز جلوگیری بشه. خیالتون راحت، آپدیت‌های آینده هم در راهه تا باگ‌ها برطرف بشه و قابلیت‌های هیجان‌انگیز جدید به کوردی اضافه شه!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 text-[13px] leading-relaxed text-slate-800 dark:text-slate-200">
                    <p>
                      Hey music maker! <strong className="text-[#0369A1] dark:text-[#38BDF8]">Chordi</strong> is the result of roughly <strong className="text-slate-900 dark:text-white">one full year</strong> of planning, crafting, and refining — created by <strong className="text-[#BE185D] dark:text-[#F472B6]">Masih Nazari (DJMA6)</strong> alongside a dedicated <strong className="text-slate-900 dark:text-white">graphics team, sound design team, and music theory instructors</strong>.
                    </p>
                    <p>
                      Our mission is simple: take away the early frustration of learning chords and scales for beginners, while giving pros an inspiring creative partner packed with smart chord suggestions for fresh tracks.
                    </p>
                    <p>
                      Chordi is currently <strong className="text-[#0369A1] dark:text-[#38BDF8]">free</strong> for everyone and protected by <strong className="text-slate-900 dark:text-white">copyright</strong> against unauthorized misuse. Future updates are already on the way to polish bugs and bring exciting new features.
                    </p>
                  </div>
                )}

                {/* Website & Social Links (all ID: DJMA6) */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <a
                    href="https://DJMA6.COM"
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#2563EB] text-white text-xs font-bold shadow-sm hover:brightness-110 transition-all"
                  >
                    <Globe className="w-4 h-4" />
                    <span>DJMA6.COM</span>
                  </a>

                  <a
                    href="https://instagram.com/DJMA6"
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-r from-[#E1306C]/15 to-[#F77737]/15 hover:from-[#E1306C]/25 hover:to-[#F77737]/25 border border-[#E1306C]/40 text-[#BE185D] dark:text-[#F472B6] text-xs font-bold transition-all"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                    </svg>
                    <span>Instagram · @DJMA6</span>
                  </a>

                  <a
                    href="https://t.me/DJMA6"
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0088CC]/14 hover:bg-[#0088CC]/24 border border-[#0088CC]/40 text-[#0369A1] dark:text-[#38BDF8] text-xs font-bold transition-all"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M21.9 4.6a1.1 1.1 0 0 0-1.15-.18L3.1 11.3a1.05 1.05 0 0 0 .06 1.98l4.4 1.4 1.7 5.3a.9.9 0 0 0 1.48.38l2.5-2.3 4.6 3.38a1.1 1.1 0 0 0 1.72-.66L22.3 5.75a1.1 1.1 0 0 0-.4-1.15ZM8.6 14.1l9.2-5.75-7.4 6.8-.3 3.2-1.5-4.25Z" />
                    </svg>
                    <span>Telegram · @DJMA6</span>
                  </a>

                  <a
                    href="https://youtube.com/@DJMA6"
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/12 hover:bg-rose-500/22 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold transition-all"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.25 3.6-6.25 3.6Z" />
                    </svg>
                    <span>YouTube · @DJMA6</span>
                  </a>
                </div>

                {/* Heartfelt Closing Sign-Off */}
                <div className="pt-3 border-t border-slate-200 dark:border-white/12 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                    <Heart className="w-4 h-4 text-[#EC4899] fill-[#EC4899] shrink-0" />
                    <span>
                      {isFa
                        ? 'با تمام عشق و آرزوی درخشش شما در دنیای موسیقی — مسیح نظری، مدیر تیم MA6 Soft'
                        : 'Crafted with all our love for your musical growth — Masih Nazari, Director of MA6 Soft'}
                    </span>
                  </div>
                  <span dir="ltr" className="font-mono text-[11px] font-extrabold tracking-widest bg-gradient-to-r from-[#0284C7] to-[#EC4899] bg-clip-text text-transparent">
                    MA6 Soft · © DJMA6 · {APP_VERSION_LABEL}
                  </span>
                </div>
              </section>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
