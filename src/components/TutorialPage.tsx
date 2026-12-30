import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  GraduationCap,
  Music,
  Play,
  Volume2,
  Waves,
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine.ts';
import { buildChordVoicing } from '../theory/chords.ts';
import type { InstrumentType, TuningSystem } from '../theory/types.ts';
import { useLanguage } from '../i18n/translations.tsx';
import { useAutoPlayOnClick } from './CompactChordKeyboard.tsx';

interface TutorialPageProps {
  instrument: InstrumentType;
  tuning: TuningSystem;
}

const PROGRESS_STORAGE_KEY = 'chordi_tutorial_completed_v1';

type CategoryId = 'basics' | 'intervals' | 'scales' | 'chords' | 'rhythm';

const TWELVE_NOTES = [
  { midi: 60, name: 'C', fa: 'دو', isBlack: false },
  { midi: 61, name: 'C#/Db', fa: 'دو دیز', isBlack: true },
  { midi: 62, name: 'D', fa: 'ر', isBlack: false },
  { midi: 63, name: 'D#/Eb', fa: 'ر دیز', isBlack: true },
  { midi: 64, name: 'E', fa: 'می', isBlack: false },
  { midi: 65, name: 'F', fa: 'فا', isBlack: false },
  { midi: 66, name: 'F#/Gb', fa: 'فا دیز', isBlack: true },
  { midi: 67, name: 'G', fa: 'سل', isBlack: false },
  { midi: 68, name: 'G#/Ab', fa: 'سل دیز', isBlack: true },
  { midi: 69, name: 'A', fa: 'لا', isBlack: false },
  { midi: 70, name: 'A#/Bb', fa: 'لا دیز', isBlack: true },
  { midi: 71, name: 'B', fa: 'سی', isBlack: false },
];

const INTERVAL_EXAMPLES = [
  { semi: 1, nameFa: 'دوم کوچک (نیم‌پرده)', nameEn: 'Minor 2nd (Half Step)', feelFa: 'تنش و مرموز', feelEn: 'Tense / Suspense', notes: [60, 61] },
  { semi: 2, nameFa: 'دوم بزرگ (یک پرده)', nameEn: 'Major 2nd (Whole Step)', feelFa: 'گام‌برداری طبیعی', feelEn: 'Natural Step', notes: [60, 62] },
  { semi: 3, nameFa: 'سوم کوچک', nameEn: 'Minor 3rd', feelFa: 'غمگین و احساسی', feelEn: 'Sad / Emotional', notes: [60, 63] },
  { semi: 4, nameFa: 'سوم بزرگ', nameEn: 'Major 3rd', feelFa: 'شاد و روشن', feelEn: 'Happy / Bright', notes: [60, 64] },
  { semi: 5, nameFa: 'چهارم درست', nameEn: 'Perfect 4th', feelFa: 'باز و حماسی', feelEn: 'Open / Heroic', notes: [60, 65] },
  { semi: 7, nameFa: 'پنجم درست', nameEn: 'Perfect 5th', feelFa: 'استوار و قدرتمند', feelEn: 'Stable / Strong', notes: [60, 67] },
  { semi: 12, nameFa: 'اکتاو کامل', nameEn: 'Octave', feelFa: 'همان نت، دو برابر فرکانس', feelEn: 'Same note, 2× Hz', notes: [60, 72] },
];

const CATEGORIES: Array<{
  id: CategoryId;
  num: string;
  titleFa: string;
  titleEn: string;
  subFa: string;
  subEn: string;
}> = [
  {
    id: 'basics',
    num: '01',
    titleFa: 'مبانی پایه (صفرِ صفر)',
    titleEn: 'Absolute Basics',
    subFa: 'صوت، تعداد نت‌ها، کیبورد و اکتاو',
    subEn: 'Sound, 12 notes, keyboard & octaves',
  },
  {
    id: 'intervals',
    num: '02',
    titleFa: 'فاصله‌ها (Intervals)',
    titleEn: 'Intervals',
    subFa: 'نیم‌پرده، پرده و حس هر فاصله',
    subEn: 'Half/whole steps & interval feelings',
  },
  {
    id: 'scales',
    num: '03',
    titleFa: 'گام‌ها و دستگاه‌ها',
    titleEn: 'Scales & Dastgahs',
    subFa: 'ماژور، مینور و ربع‌پرده ایرانی',
    subEn: 'Major, minor & quarter-tones',
  },
  {
    id: 'chords',
    num: '04',
    titleFa: 'آکوردها و هارمونی',
    titleEn: 'Chords & Harmony',
    subFa: 'سه‌صدایی، هفتم، معکوس و درجات',
    subEn: 'Triads, 7ths, inversions & roles',
  },
  {
    id: 'rhythm',
    num: '05',
    titleFa: 'ریتم و ساخت پروگرشن',
    titleEn: 'Rhythm & Progressions',
    subFa: 'میزان، کسر میزان و قوس تنش-حل',
    subEn: 'Beats, time sigs & tension-release',
  },
];

export const TutorialPage: React.FC<TutorialPageProps> = ({ instrument, tuning }) => {
  const { lang } = useLanguage();
  const isFa = lang === 'fa';
  const [activeCategory, setActiveCategory] = useState<CategoryId>('basics');
  const [lastPlayedNote, setLastPlayedNote] = useState<number | null>(null);
  const [completed, setCompleted] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const toggleCompleted = (lessonId: string) => {
    setCompleted((prev) => {
      const next = prev.includes(lessonId)
        ? prev.filter((id) => id !== lessonId)
        : [...prev, lessonId];
      try {
        localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const progressPct = useMemo(
    () => Math.round((completed.length / CATEGORIES.length) * 100),
    [completed.length]
  );
  const autoPlayOnClick = useAutoPlayOnClick();

  const playSingleNote = (midi: number, centOffset = 0) => {
    setLastPlayedNote(midi);
    audioEngine.triggerNote(midi, centOffset, instrument, 96, 1.2);
  };

  const playInterval = (a: number, b: number) => {
    audioEngine.triggerNote(a, 0, instrument, 92, 0.85);
    window.setTimeout(() => {
      audioEngine.triggerNote(b, 0, instrument, 96, 1.0);
    }, 360);
    window.setTimeout(() => {
      audioEngine.triggerNote(a, 0, instrument, 88, 1.1);
      audioEngine.triggerNote(b, 0, instrument, 88, 1.1);
    }, 820);
  };

  const playScaleDemo = (semitones: number[], microOffsets?: number[]) => {
    semitones.forEach((s, i) => {
      const cent = microOffsets?.[i] ?? 0;
      window.setTimeout(() => {
        audioEngine.triggerNote(60 + s, cent, instrument, 92, 0.55);
      }, i * 320);
    });
  };

  const playChordDemo = (rootQt: number, quality: 'maj' | 'min' | 'dim' | 'aug' | 'maj7' | 'm7', inv: 0 | 1 | 2 = 0) => {
    const voiced = buildChordVoicing(rootQt, quality, tuning, 4, inv);
    audioEngine.playChord(voiced, instrument, 94, 1.45);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Banner */}
      <section className="liquid-glass rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8]/25 via-[#818CF8]/25 to-[#EC4899]/25 border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-display font-bold brand-gradient-text">
              {isFa ? 'آکادمی آموزش موسیقی (از صفرِ صفر)' : 'Music Theory Academy (From Zero)'}
            </h1>
            <p className="text-xs md:text-sm text-slate-300 leading-relaxed mt-1">
              {isFa
                ? 'آموزش کاملاً تصویری، تعاملی و آفلاین تئوری موسیقی؛ از تعریف صوت و ۱۲ نت روی پیانو تا ساخت آکوردها، دستگاه‌های ایرانی و طراحی پروگرشن‌های حرفه‌ای.'
                : 'Fully offline, visual, and interactive music theory lessons starting from absolute zero — sound, the 12 notes, intervals, scales, chords, and progressions.'}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 min-w-[200px] shrink-0">
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-slate-400">{isFa ? 'پیشرفت شما' : 'Progress'}</span>
            <span className="font-mono font-semibold text-[#38BDF8]" dir="ltr">
              {completed.length} / {CATEGORIES.length} ({progressPct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-black/35 overflow-hidden border border-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] via-[#818CF8] to-[#EC4899] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main Two-Zone Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Category Curriculum Sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3 liquid-glass rounded-3xl p-3.5 flex flex-col gap-2">
          <div className="px-2 py-1 text-xs font-semibold text-slate-400 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#EC4899]" />
            <span>{isFa ? 'فصل‌های آموزشی' : 'Curriculum'}</span>
          </div>
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            const done = completed.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`w-full text-start rounded-2xl p-3 border transition-all flex items-start justify-between gap-2 ${
                  active
                    ? 'bg-gradient-to-r from-[#38BDF8]/18 to-[#EC4899]/14 border-[#38BDF8]/55 neon-glow-subtle'
                    : 'bg-transparent border-transparent hover:bg-white/6 hover:border-white/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#38BDF8]" dir="ltr">
                      {cat.num}
                    </span>
                    <span className="text-xs font-semibold text-slate-100 truncate">
                      {isFa ? cat.titleFa : cat.titleEn}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 truncate">
                    {isFa ? cat.subFa : cat.subEn}
                  </p>
                </div>
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-[#EC4899] shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-500/50 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </aside>

        {/* Interactive Lesson Content Area */}
        <div className="lg:col-span-8 xl:col-span-9 liquid-glass rounded-3xl p-6 flex flex-col gap-6">
          {/* Mark Lesson Complete Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div>
              <h2 className="text-lg font-display font-bold text-slate-100">
                {isFa
                  ? CATEGORIES.find((c) => c.id === activeCategory)?.titleFa
                  : CATEGORIES.find((c) => c.id === activeCategory)?.titleEn}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isFa
                  ? CATEGORIES.find((c) => c.id === activeCategory)?.subFa
                  : CATEGORIES.find((c) => c.id === activeCategory)?.subEn}
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleCompleted(activeCategory)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                completed.includes(activeCategory)
                  ? 'glass-btn-neon'
                  : 'glass-btn text-slate-200'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {completed.includes(activeCategory)
                  ? isFa
                    ? 'یادگرفته شد'
                    : 'Completed'
                  : isFa
                  ? 'علامت به عنوان خوانده‌شده'
                  : 'Mark as Complete'}
              </span>
            </button>
          </div>

          {/* 01. BASICS */}
          {activeCategory === 'basics' && (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="liquid-glass-subtle rounded-2xl p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-[#38BDF8] flex items-center gap-2">
                    <Waves className="w-4 h-4" />
                    {isFa ? '۱. صوت و فرکانس چیست؟' : '1. What is Sound & Frequency?'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isFa
                      ? 'صوت در واقع لرزش مولکول‌های هواست. هرچه این لرزش سریع‌تر باشد (فرکانس یا هرتز بیشتر)، صدا زیرتر است؛ هرچه کندتر باشد، صدا بم‌تر می‌شود. برای مثال نت «لا» میانی پیانو (A4) دقیقاً ۴۴۰ بار در ثانیه می‌لرزد.'
                      : 'Sound is vibrating air. Faster vibrations (higher frequency in Hz) produce higher pitches; slower vibrations produce lower pitches. Concert A (A4) vibrates exactly 440 times per second.'}
                  </p>
                  {/* Sine Wave SVG Comparison */}
                  <div dir="ltr" className="mt-2">
                  <svg viewBox="0 0 320 72" className="w-full h-16">
                    <path
                      d="M 4 36 Q 44 6, 84 36 T 164 36 T 244 36 T 316 36"
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M 4 36 Q 24 12, 44 36 T 84 36 T 124 36 T 164 36 T 204 36 T 244 36 T 284 36 T 316 36"
                      fill="none"
                      stroke="#EC4899"
                      strokeWidth="2"
                      strokeOpacity="0.82"
                    />
                    <text x="12" y="16" fontSize="10" className="fill-[#38BDF8] font-mono">
                      220 Hz (A3 · بم)
                    </text>
                    <text x="180" y="16" fontSize="10" className="fill-[#EC4899] font-mono">
                      440 Hz (A4 · ۲× سریع‌تر)
                    </text>
                  </svg>
                  </div>
                </div>

                <div className="liquid-glass-subtle rounded-2xl p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-[#F472B6] flex items-center gap-2">
                    <Music className="w-4 h-4" />
                    {isFa ? '۲. در کل موسیقی چند نت وجود دارد؟' : '2. How Many Notes Exist?'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isFa
                      ? 'در موسیقی غربی فقط ۱۲ نت منحصربه‌فرد وجود دارد: ۷ نت اصلی یا سفید (دو، ر، می، فا، سل، لا، سی = C D E F G A B) و ۵ نت میانی یا سیاه (دیز # و بمل ♭). تمام پیانوهای دنیا فقط تکرار همین ۱۲ نت در اکتاوهای بم‌تر و زیرتر هستند!'
                      : 'Western music uses only 12 unique notes: 7 natural white notes (C, D, E, F, G, A, B) plus 5 sharp/flat black notes. An entire 88-key piano simply repeats these 12 notes across lower and higher octaves.'}
                  </p>
                  <div className="grid grid-cols-7 gap-1 pt-2 text-center" dir="ltr">
                    {[
                      { e: 'C', f: 'دو' },
                      { e: 'D', f: 'ر' },
                      { e: 'E', f: 'می' },
                      { e: 'F', f: 'فا' },
                      { e: 'G', f: 'سل' },
                      { e: 'A', f: 'لا' },
                      { e: 'B', f: 'سی' },
                    ].map((n) => (
                      <button
                        key={n.e}
                        type="button"
                        onClick={() =>
                          playSingleNote(
                            TWELVE_NOTES.find((x) => x.name === n.e)?.midi ?? 60
                          )
                        }
                        className="glass-btn rounded-xl py-2 flex flex-col items-center gap-0.5 hover:border-[#38BDF8]"
                      >
                        <span className="font-mono text-xs font-bold text-[#38BDF8]">{n.e}</span>
                        <span className="text-[10px] text-slate-400">{n.f}</span>
                        {!autoPlayOnClick && <Volume2 className="w-3 h-3 text-[#38BDF8] mt-0.5" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interactive 12-Note Piano Visual Diagram */}
              <div className="liquid-glass-subtle rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-100">
                    {isFa
                      ? '۳. شکل تعاملی ۱۲ نت یک اکتاو (روی هر کلاویه کلیک کنید تا بشنوید)'
                      : '3. Interactive 12-Note Octave (Click any key to hear it)'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => playScaleDemo([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])}
                    className="glass-btn px-3 py-1.5 rounded-xl text-xs text-[#38BDF8] inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isFa ? 'پخش پشت‌سرهم ۱۲ نت' : 'Play All 12'}
                  </button>
                </div>

                <div className="relative flex w-full max-w-[660px] mx-auto h-40 select-none" dir="ltr">
                  {TWELVE_NOTES.filter((n) => !n.isBlack).map((w) => {
                    const active = lastPlayedNote === w.midi;
                    return (
                      <button
                        key={w.midi}
                        type="button"
                        onClick={() => playSingleNote(w.midi)}
                        className={`flex-1 border border-slate-300 dark:border-slate-700 rounded-b-xl flex flex-col items-center justify-end pb-3 transition-all ${
                          active
                            ? 'bg-gradient-to-b from-[#38BDF8]/30 to-[#38BDF8] text-white'
                            : 'bg-white text-slate-900 hover:bg-sky-50'
                        }`}
                      >
                        <span className="font-mono text-xs font-bold">{w.name}</span>
                        <span className={`text-[10px] ${active ? 'text-white/90' : 'text-slate-500'}`}>
                          {w.fa}
                        </span>
                      </button>
                    );
                  })}

                  {/* Overlay black keys precisely between white keys */}
                  {[
                    { midi: 61, leftPct: 10.5, label: 'C#' },
                    { midi: 63, leftPct: 24.8, label: 'D#' },
                    { midi: 66, leftPct: 53.4, label: 'F#' },
                    { midi: 68, leftPct: 67.6, label: 'G#' },
                    { midi: 70, leftPct: 81.9, label: 'A#' },
                  ].map((b) => {
                    const active = lastPlayedNote === b.midi;
                    return (
                      <button
                        key={b.midi}
                        type="button"
                        onClick={() => playSingleNote(b.midi)}
                        style={{ left: `${b.leftPct}%`, width: '8.4%' }}
                        className={`absolute top-0 h-24 rounded-b-lg border border-slate-800 flex items-end justify-center pb-2 text-[10px] font-mono font-semibold transition-all shadow-lg ${
                          active
                            ? 'bg-gradient-to-b from-[#EC4899] to-[#DB2777] text-white'
                            : 'bg-slate-900 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 02. INTERVALS */}
          {activeCategory === 'intervals' && (
            <div className="flex flex-col gap-5">
              <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
                {isFa
                  ? 'فاصله یعنی مقدار دوری یا نزدیکی دو نت از هم. کوچک‌ترین فاصله در موسیقی غربی «نیم‌پرده» (یک کلاویه بغل‌دست، چه سفید چه سیاه) است و دو نیم‌پرده می‌شود یک «پرده کامل». در موسیقی ایرانی «ربع‌پرده» هم داریم که نصف نیم‌پرده است!'
                  : 'An interval is the distance between two notes. A half-step (semitone) is the distance to the very next key (white or black); two half-steps equal one whole step.'}
              </p>

              {/* Visual Ruler SVG */}
              <div className="liquid-glass-subtle rounded-2xl p-4" dir="ltr">
                <svg viewBox="0 0 600 92" className="w-full h-24">
                  <line x1="40" y1="54" x2="560" y2="54" stroke="#38BDF8" strokeWidth="2.5" strokeOpacity="0.6" />
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((s) => {
                    const x = 40 + (s / 12) * 520;
                    const highlight = s === 0 || s === 4 || s === 7 || s === 12;
                    return (
                      <g key={s}>
                        <line
                          x1={x}
                          y1={highlight ? 40 : 48}
                          x2={x}
                          y2={66}
                          stroke={highlight ? '#EC4899' : '#94a3b8'}
                          strokeWidth={highlight ? 2.5 : 1.5}
                        />
                        <text x={x} y={82} textAnchor="middle" fontSize="10" className="fill-slate-400 font-mono">
                          {s}
                        </text>
                      </g>
                    );
                  })}
                  <path d="M 40 36 Q 126 6, 213 36" fill="none" stroke="#38BDF8" strokeWidth="2" />
                  <text x="126" y="16" textAnchor="middle" fontSize="10" className="fill-[#38BDF8] font-mono">
                    M3 (4 st)
                  </text>
                  <path d="M 40 36 Q 191 -2, 343 36" fill="none" stroke="#EC4899" strokeWidth="2" />
                  <text x="275" y="12" textAnchor="middle" fontSize="10" className="fill-[#EC4899] font-mono">
                    P5 (7 st)
                  </text>
                </svg>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {INTERVAL_EXAMPLES.map((item) => (
                  <button
                    key={item.semi}
                    type="button"
                    onClick={() => playInterval(item.notes[0], item.notes[1])}
                    className="glass-btn rounded-2xl p-3.5 text-start flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-100">
                        {isFa ? item.nameFa : item.nameEn}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {isFa ? item.feelFa : item.feelEn} ·{' '}
                        <span className="font-mono text-[#38BDF8]" dir="ltr">
                          {item.semi} st
                        </span>
                      </div>
                    </div>
                    <Volume2 className="w-4 h-4 text-[#EC4899] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 03. SCALES & DASTGAHS */}
          {activeCategory === 'scales' && (
            <div className="flex flex-col gap-5">
              <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
                {isFa
                  ? 'گام یعنی یک مجموعه منظم از نت‌ها که با فرمول فاصله‌ای ثابت کنار هم چیده می‌شوند تا حس خاصی بسازند. معروف‌ترین فرمول دنیا، گام ماژور (شاد و روشن) است:'
                  : 'A scale is an ordered collection of notes built with a repeating step pattern that defines its mood. The most famous formula is the Major scale:'}
              </p>

              {/* Major Scale W-W-H-W-W-W-H visual diagram */}
              <div className="liquid-glass-subtle rounded-2xl p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#38BDF8]">
                    {isFa ? 'فرمول طلایی گام ماژور (نمونه: دو ماژور C)' : 'Golden Major Scale Formula (C Major)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => playScaleDemo([0, 2, 4, 5, 7, 9, 11, 12])}
                    className="glass-btn-neon px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isFa ? 'شنیدن گام ماژور' : 'Play Major'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-1.5 overflow-x-auto pb-2" dir="ltr">
                  {['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C'].map((n, i, arr) => {
                    const step = ['W', 'W', 'H', 'W', 'W', 'W', 'H'][i];
                    return (
                      <React.Fragment key={i}>
                        <div className="flex flex-col items-center shrink-0">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#38BDF8]/30 to-[#EC4899]/25 border border-[#38BDF8]/50 flex items-center justify-center font-mono text-sm font-bold text-slate-100">
                            {n}
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 mt-1">{i + 1}</span>
                        </div>
                        {i < arr.length - 1 && (
                          <div className="flex flex-col items-center shrink-0 px-0.5">
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
                                step === 'H'
                                  ? 'bg-[#EC4899]/20 text-[#EC4899]'
                                  : 'bg-[#38BDF8]/20 text-[#38BDF8]'
                              }`}
                            >
                              {step === 'H' ? (isFa ? 'نیم' : 'H') : isFa ? 'پرده' : 'W'}
                            </span>
                            <div className="w-6 h-0.5 bg-white/15 mt-1" />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Minor & Persian Quarter-Tone Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="liquid-glass-subtle rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-100">
                      {isFa ? 'گام مینور طبیعی (غمگین و احساسی)' : 'Natural Minor Scale'}
                    </h4>
                    <button
                      type="button"
                      onClick={() => playScaleDemo([0, 2, 3, 5, 7, 8, 10, 12])}
                      className="glass-btn px-2.5 py-1 rounded-lg text-[11px] text-[#38BDF8]"
                    >
                      {isFa ? 'پخش' : 'Play'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {isFa
                      ? 'با پایین آوردن درجه سوم، ششم و هفتم به‌اندازه نیم‌پرده، رنگ شاد ماژور به حال‌وهوای احساسی و تاریک مینور تبدیل می‌شود.'
                      : 'Lowering the 3rd, 6th, and 7th degrees by a half-step transforms bright Major into emotional Minor.'}
                  </p>
                </div>

                <div className="liquid-glass-subtle rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-[#EC4899]">
                      {isFa ? 'ربع‌پرده در دستگاه ایرانی (کرن / سری)' : 'Persian Quarter-Tones (Koron / Sori)'}
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        playScaleDemo([0, 2, 3, 5, 7, 8, 10, 12], [0, -50, 0, 0, 0, -50, 0, 0])
                      }
                      className="glass-btn px-2.5 py-1 rounded-lg text-[11px] text-[#EC4899]"
                    >
                      {isFa ? 'شنیدن شور' : 'Play Shur'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {isFa
                      ? 'در موسیقی اصیل ایرانی، علاوه بر پرده و نیم‌پرده، فاصله «کرن» (ربع‌پرده پایین‌تر از نت) و «سری» (ربع‌پرده بالاتر) وجود دارد که حس دستگاه شور، سه‌گاه و چهارگاه را می‌سازد.'
                      : 'Iranian Radif adds microtonal quarter-tones (Koron −50¢ and Sori +50¢), giving Dastgah-e Shur, Segah, and Chahargah their unmistakable voice.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 04. CHORDS & HARMONY */}
          {activeCategory === 'chords' && (
            <div className="flex flex-col gap-5">
              <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
                {isFa
                  ? 'وقتی سه یا چند نت با فاصله‌های منظم همزمان نواخته شوند، «آکورد» ساخته می‌شود. ساده‌ترین آکورد، سه‌صدایی است که از نوت ریشه + سوم + پنجم تشکیل می‌شود.'
                  : 'Playing three or more notes together forms a chord. Triads stack a Root, 3rd, and 5th above each other.'}
              </p>

              {/* Triad stacking SVG cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { titleFa: 'ماژور (C)', titleEn: 'Major (C)', formula: '0 · 4 · 7 st', feelFa: 'شاد و پایدار', feelEn: 'Bright & Happy', q: 'maj' as const, color: '#38BDF8' },
                  { titleFa: 'مینور (Cm)', titleEn: 'Minor (Cm)', formula: '0 · 3 · 7 st', feelFa: 'غمگین و عمیق', feelEn: 'Sad & Deep', q: 'min' as const, color: '#818CF8' },
                  { titleFa: 'کاسته (Cdim)', titleEn: 'Diminished', formula: '0 · 3 · 6 st', feelFa: 'پرتنش و مرموز', feelEn: 'Tense & Dark', q: 'dim' as const, color: '#EC4899' },
                  { titleFa: 'هفتم ماژور (Cmaj7)', titleEn: 'Major 7th', formula: '0 · 4 · 7 · 11', feelFa: 'رویایی و لوکس', feelEn: 'Dreamy & Lush', q: 'maj7' as const, color: '#F472B6' },
                ].map((c) => (
                  <button
                    key={c.titleEn}
                    type="button"
                    onClick={() => playChordDemo(0, c.q)}
                    className="glass-btn rounded-2xl p-4 flex flex-col gap-2 text-start"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-100">{isFa ? c.titleFa : c.titleEn}</span>
                      <Volume2 className="w-3.5 h-3.5" style={{ color: c.color }} />
                    </div>
                    <svg viewBox="0 0 120 48" className="w-full h-11">
                      <rect x="6" y="34" width="108" height="9" rx="4.5" fill={c.color} fillOpacity="0.9" />
                      <rect x="6" y="20" width="90" height="9" rx="4.5" fill={c.color} fillOpacity="0.62" />
                      <rect x="6" y="6" width="74" height="9" rx="4.5" fill={c.color} fillOpacity="0.38" />
                    </svg>
                    <span className="text-[11px] font-mono text-slate-400" dir="ltr">
                      {c.formula}
                    </span>
                    <span className="text-[11px] text-slate-300">{isFa ? c.feelFa : c.feelEn}</span>
                  </button>
                ))}
              </div>

              <div className="liquid-glass-subtle rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-slate-100">
                    {isFa ? 'معکوس آکوردها (Inversions) چیست؟' : 'What are Chord Inversions?'}
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
                    {isFa
                      ? 'اگر به جای نوت ریشه، یکی دیگر از نت‌های آکورد را پایین‌ترین نت (بیس) قرار دهیم، آکورد همان است ولی جابه‌جایی بین آکوردها بسیار نرم‌تر و زیباتر می‌شود.'
                      : 'Placing the 3rd or 5th in the bass keeps the chord identity intact while dramatically smoothing voice leading.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {([0, 1, 2] as const).map((inv) => (
                    <button
                      key={inv}
                      type="button"
                      onClick={() => playChordDemo(0, 'maj', inv)}
                      className="glass-btn px-3 py-1.5 rounded-xl text-xs font-medium text-[#38BDF8] inline-flex items-center gap-1.5"
                    >
                      {!autoPlayOnClick && <Volume2 className="w-3.5 h-3.5" />}
                      <span>
                        {inv === 0
                          ? isFa
                            ? 'پایه (C)'
                            : 'Root'
                          : inv === 1
                          ? isFa
                            ? 'معکوس ۱ (C/E)'
                            : '1st Inv (C/E)'
                          : isFa
                          ? 'معکوس ۲ (C/G)'
                          : '2nd Inv (C/G)'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 05. RHYTHM & PROGRESSION */}
          {activeCategory === 'rhythm' && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="liquid-glass-subtle rounded-2xl p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-[#38BDF8]">
                    {isFa ? '۱. ضرب و کسر میزان (4/4 در مقابل 6/8)' : '1. Beats & Time Signatures'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isFa
                      ? 'عدد بالای کسر میزان می‌گوید در هر میزان چند ضرب داریم. در ۴/۴ (پاپ و هاوس) چهار ضرب منظم می‌شماریم؛ ضرب اول قوی‌ترین ضرب است.'
                      : 'The top number counts beats per bar. In 4/4 (Pop/House), beat 1 feels strongest.'}
                  </p>
                  <div className="grid grid-cols-4 gap-2 pt-1" dir="ltr">
                    {[1, 2, 3, 4].map((beat) => (
                      <div
                        key={beat}
                        className={`rounded-xl py-3 text-center font-mono text-sm font-bold border ${
                          beat === 1
                            ? 'bg-gradient-to-br from-[#38BDF8]/30 to-[#EC4899]/25 border-[#38BDF8]/60 text-slate-100'
                            : beat === 3
                            ? 'bg-[#38BDF8]/12 border-[#38BDF8]/25 text-slate-200'
                            : 'bg-black/30 border-white/10 text-slate-400'
                        }`}
                      >
                        {beat}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="liquid-glass-subtle rounded-2xl p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-[#EC4899]">
                    {isFa ? '۲. راز یک پروگرشن عالی: استقرار → تنش → حل' : '2. Tension & Release Arc'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isFa
                      ? 'بهترین قطعات موسیقی مثل یک داستان حرکت می‌کنند: از خانه (تونیک I) شروع می‌شوند، با آکورد حرکت (IV یا ii) اوج می‌گیرند، با تنش (V) کشش می‌سازند و دوباره به خانه برمی‌گردند.'
                      : 'Great progressions tell a story: Home (Tonic) → Departure (Predominant) → Tension (Dominant) → Resolution back Home.'}
                  </p>
                  <div dir="ltr">
                  <svg viewBox="0 0 320 68" className="w-full h-16">
                    <defs>
                      <linearGradient id="tut-tension-grad" x1="0" y1="0" x2="320" y2="0" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="50%" stopColor="#818CF8" />
                        <stop offset="100%" stopColor="#EC4899" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 20 50 C 75 50, 95 28, 130 28 C 175 28, 195 10, 230 12 C 265 14, 278 48, 302 48"
                      fill="none"
                      stroke="url(#tut-tension-grad)"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <text x="20" y="64" fontSize="10" className="fill-[#38BDF8] font-mono">I (خانه)</text>
                    <text x="122" y="45" fontSize="10" className="fill-slate-400 font-mono">IV (حرکت)</text>
                    <text x="220" y="28" fontSize="10" className="fill-[#EC4899] font-mono">V (تنش)</text>
                    <text x="285" y="64" fontSize="10" className="fill-[#38BDF8] font-mono">I</text>
                  </svg>
                  </div>
                </div>
              </div>

              <div className="liquid-glass-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-100">
                    {isFa ? 'محبوب‌ترین پروگرشن تاریخ موسیقی (I – V – vi – IV)' : 'Most Famous Progression (I – V – vi – IV)'}
                  </div>
                  <div className="text-[11px] font-mono text-[#38BDF8]" dir="ltr">
                    C  →  G  →  Am  →  F
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const seq: Array<{ r: number; q: 'maj' | 'min' }> = [
                      { r: 0, q: 'maj' },
                      { r: 14, q: 'maj' },
                      { r: 18, q: 'min' },
                      { r: 10, q: 'maj' },
                    ];
                    seq.forEach((item, idx) => {
                      window.setTimeout(() => {
                        playChordDemo(item.r, item.q);
                      }, idx * 720);
                    });
                  }}
                  className="glass-btn-neon px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  {isFa ? 'پخش نمونه C → G → Am → F' : 'Hear C → G → Am → F'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
