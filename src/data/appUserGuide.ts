import { APP_VERSION } from '../version.ts';

export interface GuideBullet {
  titleFa: string;
  titleEn: string;
  bodyFa: string;
  bodyEn: string;
  shortcut?: string;
}

export interface GuideSection {
  id: string;
  icon:
    | 'sparkles'
    | 'book'
    | 'piano'
    | 'cube'
    | 'layers'
    | 'sliders'
    | 'radio'
    | 'bookmark'
    | 'waveform'
    | 'harddrive';
  titleFa: string;
  titleEn: string;
  summaryFa: string;
  summaryEn: string;
  items: GuideBullet[];
}

export interface ChangelogEntry {
  version: string;
  date: string;
  titleFa: string;
  titleEn: string;
  changesFa: string[];
  changesEn: string[];
}

export const USER_GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'getting-started',
    icon: 'sparkles',
    titleFa: 'شروع سریع و تنظیمات پایه',
    titleEn: 'Quick Start & Core Preferences',
    summaryFa: 'آشنایی با محیط کاربری، پوسته، زبان و نحوه کنترل پخش صدا.',
    summaryEn: 'Overview of the workspace, theme, language, and audio audition controls.',
    items: [
      {
        titleFa: 'حالت استاندارد در اولویت',
        titleEn: 'Standard Options First',
        bodyFa: 'در تمام منوها (سیستم کوک، درایور صدا و نوع آکورد)، گزینه استاندارد به‌عنوان اولین انتخاب قرار دارد تا کاربران مبتدی دچار سردرگمی نشوند.',
        bodyEn: 'Every dropdown (tuning, audio driver, chord quality) puts the standard option first so beginners can start immediately.',
      },
      {
        titleFa: 'پوسته تاریک/روشن و زبان دوگانه',
        titleEn: 'Dark/Light Theme & Bilingual UI',
        bodyFa: 'از منوی تنظیمات می‌توانید بین فارسی (RTL) و انگلیسی (LTR) و پوسته تاریک یا روشن جابه‌جا شوید.',
        bodyEn: 'Switch between Persian (RTL) and English (LTR) plus dark and light themes inside Settings.',
      },
      {
        titleFa: 'پخش خودکار هنگام کلیک',
        titleEn: 'Auto-Play on Click Toggle',
        bodyFa: 'اگر پخش خودکار را خاموش کنید، کلیک فقط نت یا آکورد را انتخاب می‌کند و کنار آن دکمه اسپیکر برای شنیدن دستی ظاهر می‌شود.',
        bodyEn: 'When auto-play is off, clicking only selects and a speaker icon button appears beside each note and chord for manual playback.',
      },
    ],
  },
  {
    id: 'theory-scales',
    icon: 'book',
    titleFa: 'تئوری، گام‌ها و کاوشگر آکورد',
    titleEn: 'Theory, Scales & Chord Explorer',
    summaryFa: 'یادگیری بصری گام‌های بین‌المللی، دستگاه‌های ایرانی و آکوردهای ماژور و مینور.',
    summaryEn: 'Explore international scales, Persian dastgahs, and color-coded chords.',
    items: [
      {
        titleFa: 'تفکیک رنگی ماژور و مینور',
        titleEn: 'Clear Major & Minor Color Coding',
        bodyFa: 'برای یادگیری سریع‌تر افراد مبتدی، آکوردهای استاندارد ماژور با رنگ آبی و آکوردهای مینور با رنگ صورتی متمایز شده‌اند و نوار انتخاب سریع دارند.',
        bodyEn: 'Standard Major chords are highlighted in sky-blue and Minor chords in pink-rose, with a quick-pick strip above advanced qualities.',
      },
      {
        titleFa: 'کاوشگر سه‌سطحی گام و دستگاه',
        titleEn: '3-Level Scale & Dastgah Navigation',
        bodyFa: 'از منوی درختی می‌توانید گام‌های ماژور، مینور، مودهای کلیسایی، جاز، دستگاه‌های موسیقی ایرانی، مقام‌های عربی و گام‌های جهانی را انتخاب و بررسی کنید.',
        bodyEn: 'Browse Major, Minor, Church modes, Jazz/Symmetric, Persian Dastgah/Avaz, Arabic Maqams, and world scales.',
      },
      {
        titleFa: 'پخش آکورد و نت‌ها',
        titleEn: 'Direct Chord & Scale Playback',
        bodyFa: 'با کلیک روی کارت آکورد یا تصویر پیانو/گیتار آکورد، صدای آن را در کوک فعال بشنوید (یا در حالت دستی روی آیکون اسپیکر بزنید).',
        bodyEn: 'Click any chord card or mini keyboard/fretboard diagram to audition it in the active tuning (or use its speaker icon when auto-play is off).',
      },
    ],
  },
  {
    id: 'tuning-lab',
    icon: 'piano',
    titleFa: '۳۳ سیستم کوک و کلاویه کوک دستی',
    titleEn: '33 Tuning Systems & Interactive Tuning Lab',
    summaryFa: 'آزمایش کوک‌های ایرانی (شور، دشتی، بندری، چهارگاه...)، جهانی و ساخت کوک دلخواه روی کلاویه.',
    summaryEn: 'Compare 33 Persian, world, and historical tunings or craft custom koron/sori offsets on a live piano.',
    items: [
      {
        titleFa: 'انتخاب سیستم کوک از نوار بالا',
        titleEn: 'Top Toolbar Tuning Selector',
        bodyFa: 'اولین گزینه کوک ۱۲ پرده استاندارد (12-TET) است؛ همچنین کوک ۲۴ ربع‌پرده وزیری، دشتی، بندری، شور، سه‌گاه، چهارگاه، همایون، اصفهان، ماهور، نوا، کُردی، آذری، عربی، ترکی و تاریخی در دسترس هستند.',
        bodyEn: 'Standard 12-TET appears first, followed by 24-TET Vaziri, Dashti, Bandari, Shur, Segah, Chahargah, Homayoun, Esfahan, Mahur, Nava, Kordi, Azeri, Arabic, Turkish, and historical temperaments.',
      },
      {
        titleFa: 'کلاویه تعاملی کوک (مخصوص آموزش)',
        titleEn: 'Visual Piano Tuning Lab',
        bodyFa: 'با دکمه «کلاویه کوک» کنار منوی کوک، یک کیبورد یک‌اکتاو کامل باز می‌شود که نام فارسی و انگلیسی نت و مقدار تغییر هر کلاویه (بر حسب سنت) را نشان می‌دهد.',
        bodyEn: 'Click the Piano Tuning button beside the tuning dropdown to see every key with English/Persian note names and exact cent offsets.',
      },
      {
        titleFa: 'ساخت کوک دستی (کرن و سُری)',
        titleEn: 'Custom Manual Koron/Sori Tuning',
        bodyFa: 'در کلاویه کوک می‌توانید روی هر کلاویه بزنید تا نت کرن یا سُری شود و همزمان کوک‌های آماده را مقایسه و روی کل استودیو اعمال کنید.',
        bodyEn: 'Click keys to toggle microtonal koron/sori adjustments, compare presets live inside the modal, and apply the custom tuning studio-wide.',
      },
    ],
  },
  {
    id: 'cube-camelot',
    icon: 'cube',
    titleFa: 'مکعب سه‌بعدی آکورد و چرخه کملوت',
    titleEn: '3D Chord Cube & Camelot Wheel',
    summaryFa: 'ابزارهای بصری برای درک رابطه هارمونیک بین آکوردها و مدولاسیون.',
    summaryEn: 'Visual tools for exploring harmonic proximity, key matching, and smooth modulation.',
    items: [
      {
        titleFa: 'مکعب آکورد',
        titleEn: '3D Chord Cube',
        bodyFa: 'آکوردهای همسایه و نزدیک را در فضای سه‌بعدی ببینید، بچرخانید و با کلیک صدا و رنگ احساسی هر آکورد را مقایسه کنید.',
        bodyEn: 'Rotate and inspect neighboring chords in 3D space to feel harmonic tension and substitution options.',
      },
      {
        titleFa: 'چرخه کملوت (Camelot Wheel)',
        titleEn: 'Camelot Wheel',
        bodyFa: 'برای دی‌جی‌ها و آهنگسازان: کلیدهای سازگار برای میکس، ترنسپوز و انتقال نرم بین گام‌های ماژور و مینور نسبی را سریع پیدا کنید.',
        bodyEn: 'Quickly find compatible keys for DJ mixing, harmonic transitions, and relative major/minor modulations.',
      },
    ],
  },
  {
    id: 'progression',
    icon: 'layers',
    titleFa: 'استودیوی توالی آکورد',
    titleEn: 'Progression Studio',
    summaryFa: 'ساخت، ویرایش، تحلیل انرژی و گرفتن پیشنهاد آکورد به‌صورت آفلاین و هوشمند.',
    summaryEn: 'Compose, arrange, analyze energy curves, and explore chord suggestions.',
    items: [
      {
        titleFa: 'قالب‌های سبک و حال‌وهوا',
        titleEn: 'Genre & Mood Presets',
        bodyFa: 'صدها الگوی آماده در سبک‌های پاپ، هاوس، ملودیک، جاز، کلاسیک و تلفیقی ایرانی برای شروع سریع آهنگسازی.',
        bodyEn: 'Jumpstart songs with curated progressions across Pop, House, Jazz, Classical, and Persian Fusion moods.',
      },
      {
        titleFa: 'پیشنهاد آکورد بعدی و امتیازدهی هارمونی',
        titleEn: 'Next Chord Suggestions & Harmony Score',
        bodyFa: 'هر میزان را می‌توانید با معکوس (Inversion)، اکتاو، شدت صدا (Velocity) و ریتم دلخواه تنظیم کنید و امتیاز پیوستگی آکوردها را ببینید.',
        bodyEn: 'Customize inversion, octave shift, velocity, and rhythm pattern per bar while reviewing energy flow and harmony scores.',
      },
    ],
  },
  {
    id: 'piano-roll',
    icon: 'sliders',
    titleFa: 'پیانو رول استودیو و شورتکات‌ها',
    titleEn: 'Piano Roll Studio & Shortcuts',
    summaryFa: 'ویرایش حرفه‌ای نت‌های میدی، ضبط زنده، کوانتایز، سووینگ، ولاسیتی و خروجی استاندارد SMF.',
    summaryEn: 'Edit MIDI notes, record live takes, quantize, adjust velocity, and export microtonal SMF files.',
    items: [
      {
        titleFa: 'بازگردانی و تکرار (Undo / Redo)',
        titleEn: 'Undo & Redo (Layout-Safe)',
        bodyFa: 'در استودیو و پیانو رول با شورتکات‌های استاندارد می‌توانید تغییرات را برگردانید یا دوباره اعمال کنید؛ حتی وقتی زبان کیبورد فارسی است هم کار می‌کنند.',
        bodyEn: 'Undo and redo edits cleanly inside Studio & Piano Roll; works even when your OS keyboard is set to Persian.',
        shortcut: 'Ctrl + Z / Ctrl + Shift + Z',
      },
      {
        titleFa: 'پخش و ضبط زنده (نامحدود)',
        titleEn: 'Playback, Spacebar & Unlimited Recording',
        bodyFa: 'کلید Space پخش و مکث را کنترل می‌کند. با دکمه Record و فعال/غیرفعال کردن Overdub می‌توانید روی نت‌های قبلی ضبط کنید.',
        bodyEn: 'Press Space to Play/Pause. Use Record with optional Overdub to capture live MIDI takes until you press Stop.',
        shortcut: 'Space',
      },
      {
        titleFa: 'منوی راهنمای شورتکات‌ها کنار تایتل',
        titleEn: 'Compact Shortcuts Popover',
        bodyFa: 'دکمه «راهنمای شورتکات‌ها» در سمت چپ عنوان پیانو رول تمام میانبرهای زوم، جابه‌جایی، حذف، انتخاب و ۴ آکورد هوشمند را یکجا نمایش می‌دهد.',
        bodyEn: 'Click the Shortcuts button beside the Piano Roll title to view every zoom, pan, delete, and AI-chord shortcut cleanly.',
        shortcut: 'Shift + Right-click',
      },
      {
        titleFa: 'آهن‌ربا، گام راهنما و نوار ولاسیتی',
        titleEn: 'Snap, Scale Guide Fold & Velocity Lane',
        bodyFa: 'حالت آهن‌ربا (Snap)، هایلایت گام (Scale Guide)، مخفی‌سازی نت‌های خارج از گام (Fold) و ویرایش کشیدنی ولاسیتی در پایین صفحه قرار دارند.',
        bodyEn: 'Toggle Snap-to-grid, highlight or fold out-of-scale rows, and drag bars in the synced Velocity lane below.',
      },
      {
        titleFa: 'خروجی فایل MIDI میکروتونال',
        titleEn: 'Microtonal MIDI Export (.mid)',
        bodyFa: 'پشتیبانی از خروجی استاندارد MPE چندکاناله و تک‌کاناله برای حفظ دقیق نت‌های ربع‌پرده (کرن و سُری) در نرم‌افزارهای آهنگسازی.',
        bodyEn: 'Export Standard MIDI files with MPE multi-channel or single-channel Pitch Bend encoding to preserve quarter-tones in any DAW.',
      },
    ],
  },
  {
    id: 'live-midi',
    icon: 'radio',
    titleFa: 'اجرای زنده، میدی کنترلر و کیبورد لپ‌تاپ',
    titleEn: 'Live Practice, MIDI Controllers & Laptop Keyboard',
    summaryFa: 'تمرین تعاملی آکوردها با کنترلر USB MIDI یا صفحه‌کلید کامپیوتر.',
    summaryEn: 'Practice chords interactively using a USB MIDI controller or laptop keys.',
    items: [
      {
        titleFa: 'اتصال میدی کنترلر',
        titleEn: 'USB MIDI Controller Input',
        bodyFa: 'از بخش تنظیمات روی «جستجوی دستگاه‌ها» بزنید و کنترلر خود را متصل کنید تا نت‌های نواخته‌شده به‌صورت زنده در تشخیص آکورد و ضبط پیانو رول ثبت شوند.',
        bodyEn: 'Scan and connect your USB MIDI keyboard in Settings to drive live chord detection and Piano Roll recording.',
      },
      {
        titleFa: 'تشخیص زنده و تمرین سطح‌بندی‌شده',
        titleEn: 'Live Detection & Scoring Levels',
        bodyFa: 'آکوردهای گرفته‌شده لحظه‌ای تشخیص داده می‌شوند و تمرین‌ها در ۴ سطح مبتدی تا سوپر امتیازدهی می‌شوند.',
        bodyEn: 'Chords are recognized in real time with scored practice tiers from Beginner up to Super.',
      },
    ],
  },
  {
    id: 'library',
    icon: 'bookmark',
    titleFa: 'کتابخانه من و بانک آهنگ‌ها',
    titleEn: 'My Library & Full-Chord Song Database',
    summaryFa: 'ذخیره پروژه‌های شخصی و مرور صدها آهنگ معروف با توالی آکورد کامل.',
    summaryEn: 'Save personal projects and study hundreds of famous songs with full chord progressions.',
    items: [
      {
        titleFa: 'بانک آهنگ‌های معروف با آکوردهای کامل',
        titleEn: 'Famous Songs With Complete Progressions',
        bodyFa: 'بخش‌های ورس، پیش‌کروس، کروس و بریج آهنگ‌های محبوب ایرانی و خارجی با آکوردهای کامل قابل پخش و ارسال به استودیو هستند.',
        bodyEn: 'Study complete song progressions across Pop, Rock, Jazz, Electronic, Classical, and Persian hits, ready to load into Studio.',
      },
      {
        titleFa: 'به‌روزرسانی کتابخانه',
        titleEn: 'Database Refresh',
        bodyFa: 'در تنظیمات می‌توانید نسخه فعلی و حجم بانک آهنگ‌ها را ببینید و با یک کلیک بسته‌های جدید را بررسی کنید.',
        bodyEn: 'Check database version and size inside Settings and trigger catalog updates in one click.',
      },
    ],
  },
  {
    id: 'analyze',
    icon: 'waveform',
    titleFa: 'تحلیل صوتی فایل',
    titleEn: 'Audio Key & Chord Analysis',
    summaryFa: 'تشخیص تقریبی گام، تمپو و آکوردها از فایل صوتی به‌صورت محلی.',
    summaryEn: 'Locally estimate key, BPM, and chord movement from audio files.',
    items: [
      {
        titleFa: 'پردازش آفلاین روی دستگاه',
        titleEn: 'On-Device Processing',
        bodyFa: 'فایل‌های صوتی بدون ارسال به سرور روی دستگاه شما تحلیل می‌شوند و نتیجه قابل انتقال به استودیو است.',
        bodyEn: 'Audio files are analyzed locally in your app and can be sent straight into your progression workspace.',
      },
    ],
  },
  {
    id: 'audio-asio-backup',
    icon: 'harddrive',
    titleFa: 'کارت صدا، ASIO، پشتیبان‌گیری و نسخه دسکتاپ',
    titleEn: 'Audio Interface, ASIO, Backup & Desktop App',
    summaryFa: 'مدیریت درایورهای ASIO کارت صدای اکسترنال، تنظیم بافر، پشتیبان‌گیری کامل و آپدیت نسخه‌ها.',
    summaryEn: 'Configure external audio interfaces, ASIO driver selection, buffer latency, backups, and versioned installers.',
    items: [
      {
        titleFa: 'اسکن و انتخاب درایورهای ASIO نصب‌شده',
        titleEn: 'Installed ASIO Driver Detection',
        bodyFa: 'در نسخه نصبی دسکتاپ ویندوز (EXE)، بخش تنظیمات تمام درایورهای ASIO نصب‌شده روی سیستم (Focusrite، Steinberg، ASIO4ALL، RME و...) را از رجیستری ویندوز اسکن می‌کند تا پروفایل کم‌تأخیر با بافر دلخواه ذخیره شود. در نسخه مرورگر، انتخاب خروجی استاندارد وب فعال است.',
        bodyEn: 'In the Windows desktop installer, Settings scans all installed ASIO drivers from the Windows registry (Focusrite, Steinberg, ASIO4ALL, RME, etc.) and syncs your chosen buffer/sample-rate profile. Note: browsers only expose Web Audio output devices.',
      },
      {
        titleFa: 'نکته فنی درباره میزبانی مستقیم ASIO DLL',
        titleEn: 'Direct Steinberg ASIO DLL Note',
        bodyFa: 'فهرست‌بندی و ذخیره درایور ASIO بدون وابستگی اضافی فعال است. اجرای مستقیم کالبک صوتی با فایل‌های اختصاصی Steinberg ASIO SDK نیازمند کامپایل اختصاصی با لایسنس Steinberg است.',
        bodyEn: 'Registry enumeration and latency profile routing work out of the box. Direct native Steinberg ASIO DLL callback hosting requires building with Steinberg’s licensed ASIO SDK.',
      },
      {
        titleFa: 'پشتیبان‌گیری و ذخیره پروژه',
        titleEn: 'Full Backup & Project JSON',
        bodyFa: 'از بخش پشتیبان‌گیری می‌توانید تمام تنظیمات، کارت صدا، توالی فعلی، کتابخانه من و امتیازها را در یک فایل JSON ذخیره یا بازیابی کنید.',
        bodyEn: 'Export or restore all settings, audio config, workspace bars, library songs, and practice scores as a single JSON backup.',
      },
      {
        titleFa: 'به‌روزرسانی خودکار راهنما هنگام انتشار',
        titleEn: 'Release Documentation Convention',
        bodyFa: `نسخه فعلی نرم‌افزار ${APP_VERSION} است. با هر تغییر و نسخه جدید، بخش «تاریخچه نسخه‌ها» و فایل USER_GUIDE.md به‌صورت هماهنگ به‌روزرسانی می‌شوند.`,
        bodyEn: `Current release is ${APP_VERSION}. Every future update appends its notes here and in USER_GUIDE.md alongside the installer version.`,
      },
    ],
  },
];

export const USER_GUIDE_CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.0.1',
    date: '2026',
    titleFa: 'نسخه ۱.۰.۱ — درایور ASIO، Redo، شورتکات‌ها و راهنمای کامل',
    titleEn: 'Version 1.0.1 — ASIO Detection, Redo, Shortcuts Popover & Full Manual',
    changesFa: [
      'افزودن اسکن و انتخاب درایورهای ASIO نصب‌شده روی ویندوز در نسخه دسکتاپ (Settings → کارت صدا و درایور کم‌تأخیر).',
      'افزودن Redo کامل (Ctrl+Shift+Z و Ctrl+Y) در کنار Undo (Ctrl+Z) با پشتیبانی از کیبورد فارسی و ذخیره تاریخچه در ویرایش و ضبط.',
      'انتقال راهنمای شورتکات‌های پیانو رول به یک دکمه جمع‌وجور در سمت چپ عنوان پیانو رول.',
      'ایجاد راهنمای کامل دوزبانه درون منوی کشویی تنظیمات به همراه فایل USER_GUIDE.md و تاریخچه نسخه‌ها.',
      'هماهنگی نسخه 1.0.1 در رابط کاربری، تنظیمات، خروجی ستاپ ویندوز و گیت‌هاب اکشن.',
      'حفظ تم اصلی آبی-صورتی، ۳۳ سیستم کوک (با کلاویه کوک دستی و ترتیب استاندارد در ابتدا)، تفکیک رنگی ماژور/مینور و بانک کامل آکورد آهنگ‌ها.',
    ],
    changesEn: [
      'Added Windows installed ASIO driver scanning and selection in desktop builds (Settings → Audio Interface & ASIO).',
      'Added full Redo stack (Ctrl+Shift+Z / Ctrl+Y) alongside Undo (Ctrl+Z) with Persian-layout support via physical key codes and missing recording/edit snapshots.',
      'Moved Piano Roll shortcut hints into a clean popover button on the left side of the Piano Roll title.',
      'Added a searchable bilingual User Guide inside the Settings header dropdown plus root USER_GUIDE.md with changelog.',
      'Unified version 1.0.1 across app UI, desktop configs, setup installer metadata, and GitHub Actions.',
      'Kept the original Blue-Pink Liquid Glass theme, 33 tunings with visual Piano Tuning Lab, standard-first menus, color-coded Major/Minor chords, and full song progressions.',
    ],
  },
];
