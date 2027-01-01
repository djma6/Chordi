import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ChordCategoryGroup,
  DegreeRole,
  GenreTag,
  MoodTag,
  RhythmPatternId,
  ScaleTreeGroup,
  TuningSystem,
} from '../theory/types.ts';

export type AppLanguage = 'fa' | 'en';

const LANG_STORAGE_KEY = 'nava_studio_lang_v1';

export const MOOD_LABELS_FA: Record<MoodTag, string> = {
  Happy: 'شاد',
  Sad: 'غمگین',
  Dark: 'تاریک',
  Emotional: 'احساسی',
  Romantic: 'عاشقانه',
  Energetic: 'پرانرژی',
  Euphoric: 'پرشور و اوج',
  Calm: 'آرام',
  Mysterious: 'مرموز',
  Epic: 'حماسی',
  Tense: 'پرتنش',
};

export const GENRE_LABELS_FA: Record<GenreTag, string> = {
  'Afro House': 'افرو هاوس',
  'Melodic House': 'ملودیک هاوس',
  'Deep House': 'دیپ هاوس',
  'Organic House': 'ارگانیک هاوس',
  'Indie Dance': 'ایندی دنس',
  Techno: 'تکنو',
  'Progressive House': 'پراگرسیو هاوس',
  Trance: 'ترنس',
  Pop: 'پاپ',
  Jazz: 'جز',
  Classical: 'کلاسیک',
  'Persian Traditional': 'سنتی ایرانی',
  'Persian Fusion': 'تلفیقی ایرانی',
};

export const SCALE_GROUP_LABELS: Record<AppLanguage, Record<ScaleTreeGroup, string>> = {
  fa: {
    major: 'ماژور',
    minor: 'مینور (طبیعی / هارمونیک / ملودیک)',
    'pentatonic-blues': 'پنتاتونیک و بلوز',
    'church-modes': 'مدهای کلیسایی',
    'harmonic-melodic-modes': 'مدهای هارمونیک و ملودیک',
    'jazz-symmetric': 'جز، بی‌باپ و متقارن',
    iranian: 'دستگاه‌ها و آوازهای ایرانی',
    arabic: 'مقام‌های عربی',
    world: 'گام‌های ملل و خاص',
  },
  en: {
    major: 'Major',
    minor: 'Minor (Nat / Harm / Mel)',
    'pentatonic-blues': 'Pentatonic & Blues',
    'church-modes': 'Church Modes',
    'harmonic-melodic-modes': 'Harmonic & Melodic Modes',
    'jazz-symmetric': 'Jazz, Bebop & Symmetric',
    iranian: 'Iranian Dastgahs & Avazes',
    arabic: 'Arabic Maqamat',
    world: 'World & Exotic',
  },
};

export const CHORD_GROUP_LABELS: Record<AppLanguage, Record<ChordCategoryGroup, string>> = {
  fa: {
    triads: 'سه‌صدایی و باز',
    seventh: 'آکوردهای هفتم',
    'ninth-extended': 'نهم و گسترده',
    altered: 'آلتره و جاز',
    'persian-microtonal': 'ایرانی و ربع‌پرده',
  },
  en: {
    triads: 'Triads & Open',
    seventh: '7th Chords',
    'ninth-extended': '9th & Extended',
    altered: 'Altered & Jazz',
    'persian-microtonal': 'Persian & Microtonal',
  },
};

export const TUNING_GROUP_LABELS_I18N: Record<
  AppLanguage,
  Record<'standard' | 'iranian' | 'world' | 'custom', string>
> = {
  fa: {
    standard: 'استاندارد و تاریخی اروپا',
    iranian: 'موسیقی ایرانی و محلی',
    world: 'عربی، ترکی و جهانی',
    custom: 'دستی و سفارشی',
  },
  en: {
    standard: 'Standard & Historical',
    iranian: 'Iranian Radif & Regional',
    world: 'Arabic, Turkish & World',
    custom: 'Custom Manual',
  },
};

export const TUNING_OPTIONS_I18N: Record<
  AppLanguage,
  Record<TuningSystem, { label: string; detail: string }>
> = {
  fa: {
    '12tet-approx': { label: 'استاندارد ۱۲ پرده‌ای (12-TET)', detail: 'کوک جهانی و ایمن برای سازهای کلیدی' },
    '24tet-vaziri': { label: 'ربع‌پرده ۲۴ پرده‌ای (وزیری)', detail: 'فواصل دقیق ۵۰ سنتی کرن و سری (سوم و هفتم کرن)' },
    'just-intonation': { label: 'کوک خالص (Just Intonation)', detail: 'نسبت‌های آکوستیک خالص ۵-لیمیت بدون ضربان' },
    pythagorean: { label: 'کوک فیثاغورسی (Pythagorean)', detail: 'مبتنی بر پنجم‌های خالص ۳:۲ باستانی' },
    meantone: { label: 'کوک میان‌تن ربع‌کاما (Meantone)', detail: 'دوره رنسانس با سوم‌های بزرگ بسیار شیرین' },
    'werckmeister-iii': { label: 'ورک‌مایستر ۳ (باروک / باخ)', detail: 'خوش‌کوک کلاسیک برای رپرتوار باخ' },
    'kirnberger-iii': { label: 'کیرن‌برگر ۳ (Kirnberger)', detail: 'تعادل آکوستیک بین فیثاغورسی و خالص' },
    vallotti: { label: 'کوک والوتی (Vallotti)', detail: 'رنگ‌آمیزی متمایز برای هر گام ماژور و مینور' },
    'verdi-432': { label: 'کوک ۴۳۲ هرتز (وردی)', detail: 'لا = ۴۳۲ هرتز (−۳۲ سنت روی همه نت‌ها)' },

    'traditional-farhat': { label: 'وزیری - فرهت (آکوستیک ردیف)', detail: 'فواصل اصیل تئوری دکتر هرمز فرهت' },
    bandari: { label: 'کوک بندری (جنوب ایران)', detail: 'حال‌وهوای نی‌انبان و خلیج فارس (دوم و ششم کرن، سوم خنثی)' },
    shur: { label: 'کوک دستگاه شور', detail: 'دوم کرن (−۶۰ سنت) و حال‌وهوای مرکزی ردیف' },
    dashti: { label: 'کوک دشتی (آواز دشتی)', detail: 'پنجم متغیر کرن (−۶۰ سنت) و حس اصیل آواز دشتی' },
    segah: { label: 'کوک دستگاه سه‌گاه', detail: 'سوم، ششم و هفتم کرن (−۵۵ سنت) اصیل' },
    chahargah: { label: 'کوک دستگاه چهارگاه', detail: 'دوم و ششم کرن (−۶۲ سنت) با اوج باشکوه' },
    homayoun: { label: 'کوک دستگاه همایون', detail: 'دوم کرن کشیده (−۶۵ سنت) با سوم بزرگ درخشان' },
    esfahan: { label: 'کوک آواز بیات اصفهان', detail: 'ششم کرن (−۵۰ سنت) و نت محسوس حساس' },
    mahur: { label: 'کوک دستگاه ماهور', detail: 'ساختار ماژور با لطافت ربع‌پرده‌ای ایرانی' },
    nava: { label: 'کوک دستگاه نوا', detail: 'رنگ متفکرانه با دوم و ششم کرن نرم' },
    kordi: { label: 'کوک کُردی و لری', detail: 'الگوی محلی غرب ایران با سوم خنثی' },
    'azeri-mugham': { label: 'کوک مقام آذری', detail: 'فواصل بیات‌شیراز و مقام‌های قفقاز' },

    'arabic-rast': { label: 'مقام راست (عربی)', detail: 'سوم و هفتم نیم‌بمل (−۵۰ سنت)' },
    'arabic-bayati': { label: 'مقام بیاتی (عربی)', detail: 'دوم و ششم نیم‌بمل (−۵۰ سنت)' },
    'arabic-hijaz': { label: 'مقام حجاز (عربی)', detail: 'دوم افزوده نرم و رنگ شرقی اصیل' },
    'arabic-saba': { label: 'مقام صبا (عربی)', detail: 'دوم نیم‌بمل و چهارم کاسته غمگین' },
    'turkish-53tet': { label: 'کوک ۵۳ کامای ترکی', detail: 'کاماهای دقیق هلدریان موسیقی عثمانی' },
    'indian-shruti': { label: 'کوک ۲۲ شروتی هندی', detail: 'فواصل خالص راگاهای کلاسیک هند' },
    'gamelan-slendro': { label: 'گاملان اسلندرو (اندونزی)', detail: 'کوک پنج‌نتی شبه‌مساوی سنتی جاوه' },
    'gamelan-pelog': { label: 'گاملان پلوگ (اندونزی)', detail: 'کوک هفت‌نتی رنگین‌کمانی جاوه' },
    'harmonic-series': { label: 'سری هارمونیک طبیعی', detail: 'اورتون‌های طبیعی فیزیک صوت' },
    '19tet': { label: 'کوک ۱۹ پرده‌ای (19-TET)', detail: 'تقسیم اکتاوی با سوم‌های بسیار نرم' },
    '31tet': { label: 'کوک ۳۱ پرده‌ای (31-TET)', detail: 'تقسیم دقیق هویگنس برای میان‌تن کامل' },

    custom: { label: 'کوک دستی (انتخاب نت‌های کرن)', detail: 'کلیک کنید تا نت‌های دلخواه را کرن (−۵۰ سنت) کنید' },
  },
  en: {
    '12tet-approx': { label: 'Standard 12-TET', detail: 'Universal equal temperament MIDI tuning' },
    '24tet-vaziri': { label: '24-TET (Vaziri)', detail: 'Exact 50¢ quarter-tones (Koron 3rd/7th)' },
    'just-intonation': { label: 'Just Intonation (5-Limit)', detail: 'Pure beatless harmonic frequency ratios' },
    pythagorean: { label: 'Pythagorean Tuning', detail: 'Built from pure 3:2 perfect fifths' },
    meantone: { label: 'Quarter-Comma Meantone', detail: 'Renaissance tuning with sweet major 3rds' },
    'werckmeister-iii': { label: 'Werckmeister III', detail: 'Classic Baroque well-temperament (Bach)' },
    'kirnberger-iii': { label: 'Kirnberger III', detail: 'Balanced pure & Pythagorean fifths' },
    vallotti: { label: 'Vallotti Well-Temperament', detail: 'Expressive key color across all 12 keys' },
    'verdi-432': { label: 'Verdi A=432 Hz', detail: 'Global −31.8¢ shift relative to A=440 Hz' },

    'traditional-farhat': { label: 'Vaziri-Farhat (Radif)', detail: 'Iranian Radif acoustic intervals' },
    bandari: { label: 'Bandari (Southern Iran)', detail: 'Persian Gulf & Ney-Anban Koron 2nd/6th feel' },
    shur: { label: 'Dastgah-e Shur', detail: 'Signature Koron 2nd (−60¢) central mode' },
    dashti: { label: 'Dashti Tuning', detail: 'Avaz-e Dashti variable Koron 5th (−60¢)' },
    segah: { label: 'Dastgah-e Segah', detail: 'Koron 3rd, 6th & 7th (−55¢) phrasing' },
    chahargah: { label: 'Dastgah-e Chahargah', detail: 'Koron 2nd & 6th (−62¢) heroic inflection' },
    homayoun: { label: 'Dastgah-e Homayoun', detail: 'Deep Koron 2nd (−65¢) with bright major 3rd' },
    esfahan: { label: 'Bayat-e Esfahan', detail: 'Koron 6th (−50¢) & expressive leading tone' },
    mahur: { label: 'Dastgah-e Mahur', detail: 'Iranian major mode subtle inflection' },
    nava: { label: 'Dastgah-e Nava', detail: 'Soft Koron 2nd & 6th contemplative color' },
    kordi: { label: 'Kurdish / Lori Folk', detail: 'Western Iranian folk neutral inflection' },
    'azeri-mugham': { label: 'Azerbaijani Mugham', detail: 'Bayati-Shiraz & Caucasus micro-offsets' },

    'arabic-rast': { label: 'Maqam Rast (Arabic)', detail: 'Half-flat 3rd & 7th (−50¢)' },
    'arabic-bayati': { label: 'Maqam Bayati (Arabic)', detail: 'Half-flat 2nd & 6th (−50¢)' },
    'arabic-hijaz': { label: 'Maqam Hijaz (Arabic)', detail: 'Softened augmented 2nd Oriental color' },
    'arabic-saba': { label: 'Maqam Saba (Arabic)', detail: 'Half-flat 2nd & diminished 4th' },
    'turkish-53tet': { label: 'Turkish 53-TET (Holdrian)', detail: 'Ottoman comma intonation system' },
    'indian-shruti': { label: 'Indian 22-Shruti', detail: 'Classical Raga just micro-intervals' },
    'gamelan-slendro': { label: 'Gamelan Slendro', detail: 'Traditional Javanese near-equidistant scale' },
    'gamelan-pelog': { label: 'Gamelan Pelog', detail: 'Javanese 7-tone resonant tuning' },
    'harmonic-series': { label: 'Harmonic Series', detail: 'Pure physical acoustic overtones' },
    '19tet': { label: '19-TET Equal Division', detail: 'Rich meantone-like 19-step octave' },
    '31tet': { label: '31-TET (Huygens-Fokker)', detail: 'High-precision extended meantone system' },

    custom: { label: 'Custom Manual (Pick Koron)', detail: 'Open window to pick notes to Koron (−50¢)' },
  },
};

export const RHYTHM_PATTERN_LABELS_FA: Record<
  RhythmPatternId,
  { label: string; description: string }
> = {
  block: { label: 'آکورد کشیده', description: 'نگه‌داشتن کامل آکورد در طول میزان' },
  'arp-up': { label: 'آرپژ بالارونده', description: 'آرپژ چنگ صعودی نت‌های آکورد' },
  'arp-down': { label: 'آرپژ پایین‌رونده', description: 'آرپژ چنگ نزولی نت‌های آکورد' },
  'arp-updown': { label: 'آرپژ رفت‌وبرگشتی', description: 'آرپژ نرم صعودی و نزولی موجی' },
  'arp-broken': { label: 'آرپژ آلبرتی کلاسیک', description: 'الگوی بم-زیر-میانی-زیر پیانو کلاسیک' },
  'piano-ballad': { label: 'بالاد پیانو', description: 'بیس عمیق کشیده همراه با ضرب‌های لطیف دست راست' },
  'house-groove': { label: 'ریتم هاوس سنکوپ‌دار', description: 'بیس کوبنده همراه با ضربه‌های سنکوپ آکورد' },
  'bossa-nova': { label: 'بوسانووا', description: 'ریتم گرم و سنکوپ‌دار لاتین و جاز' },
  'jazz-comp': { label: 'همراهی جاز', description: 'ضربه‌گذاری سووینگ و آزاد جاز' },
  'pulsing-8ths': { label: 'پالس چنگ (پاپ و راک)', description: 'ضربه‌های منظم چنگ پرانرژی' },
  'trance-gate': { label: 'برش ریتمیک ترنس', description: 'برش‌های ریتمیک پرانرژی موسیقی الکترونیک' },
  'waltz-3-4': { label: 'والس ۳/۴', description: 'الگوی کلاسیک بیس-آکورد-آکورد' },
  'guitar-strum': { label: 'استرام گیتار', description: 'ضربه آکوستیک رفت و برگشت سیم‌ها' },
  'persian-6-8': { label: 'ریتم ایرانی ۶/۸', description: 'ضرب شش‌وهشت کلاسیک با بیس و آکورد' },
  'reng-2-4': { label: 'رنگ ۲/۴', description: 'ریتم پرانرژی رقص ایرانی ۲/۴' },
  'chahar-mezrab': { label: 'چهارمضراب ایرانی', description: 'الگوی پرشتاب و واخوان‌دار موسیقی ایرانی' },
};

export const ROLE_LABELS_FA: Record<DegreeRole, string> = {
  'tonic-ist': 'نوت ریشه / ایست',
  shahed: 'شاهد',
  ist: 'ایست',
  moteghayyer: 'متغیر',
  leading: 'نت محسوس',
  degree: 'درجه گام',
};

export const TEXT = {
  fa: {
    appName: 'کوردی',
    navTheory: 'تئوری',
    navScales: 'گام‌ها',
    navChordCube: 'مکعب کورد',
    navCamelot: 'چرخه میکس',
    navProgression: 'پروگرشن',
    navLibrary: 'کتابخانه من',
    navLive: 'نوازندگی و تمرین',
    navMidi: 'استودیو',
    navAnalyze: 'آنالیز',
    navTutorial: 'آموزش',
    navGroupTheory: 'تئوری و گام',
    navGroupCompose: 'آهنگسازی',
    navGroupPractice: 'تمرین و آنالیز',
    settingsBtn: 'تنظیمات',
    swingLabel: 'سووینگ',
    exportMidi: 'خروجی میدی',
    tuningSystem: 'سیستم کوک',
    libraryMenu: 'فهرست گام‌ها',
    noScale: 'آزاد (بدون گام)',
    chordPrefix: 'آکورد',
    piano: 'پیانو',
    guitar: 'گیتار',
    pianoAndGuitar: 'پیانو + گیتار',
    play: 'پخش',
    stop: 'توقف',
    bpm: 'سرعت',
    save: 'ذخیره',
    open: 'بازکردن',
    masterVolume: 'صدای اصلی',
    instrumentStage: 'صحنه ساز تعاملی',
    switchLangLabel: 'انگلیسی',
    switchLangTitle: 'تغییر زبان به انگلیسی',
    // Tree drawer
    treeTitle: 'فهرست گام‌ها و آکوردها',
    clearScale: 'حذف گام',
    searchLibraryPlaceholder: 'جستجوی گام، آکورد، حال‌وهوا...',
    treeScales: 'تئوری موسیقی · گام‌ها',
    treeChords: 'آکوردها',
    treeMood: 'حس و حال',
    treeGenre: 'سبک موسیقی',
    // Scale Explorer
    noScaleTitle: 'گام یا دستگاهی انتخاب نشده است',
    noScaleDescScaleTab:
      'یک گام بین‌المللی، مد یا دستگاه ایرانی را از فهرست گام‌ها یا گزینه‌های سریع زیر انتخاب کنید تا نت‌های آن روی کلاویه‌ها نمایش داده شود.',
    noScaleDescTheoryTab:
      'محیط کار در حالت آزاد (استاندارد) قرار دارد. برای مشاهده هارمونی درجات گام، از فهرست گام‌ها یک گام یا دستگاه انتخاب کنید.',
    openLibraryBtn: 'بازکردن فهرست گام‌ها',
    quickLoad: 'انتخاب سریع:',
    keyLabel: 'کلید',
    playScale: 'پخش گام',
    clear: 'پاک کردن',
    visualScaleKeyboard: 'نمایش تصویری گام روی کلاویه‌ها',
    rootTonicLegend: 'نوت ریشه',
    scaleNotesLegend: 'نت‌های گام',
    rootBadge: 'ریشه',
    degCol: 'درجه',
    noteCol: 'نت (مترادف)',
    persianCol: 'نام فارسی',
    centsCol: 'سنت',
    offsetCol: 'انحراف',
    freqCol: 'فرکانس (هرتز)',
    roleCol: 'نقش',
    hearCol: 'شنیدن',
    gushehTitle: 'گوشه‌ها و مراکز ملودیک',
    degPrefix: 'درجه',
    // Theory Explorer
    harmonizationTitle: 'هارمونی درجات گام',
    harmonizationHint: 'روی هر آکورد کلیک کنید تا روی کلاویه‌ها دیده و با ساز انتخابی پخش شود',
    scaleKeyboardBtn: 'کیبورد گام',
    degreesUnit: 'درجه',
    add: 'افزودن',
    chordExplorer: 'کاوشگر آکورد',
    audition: 'شنیدن',
    addToProgression: 'افزودن به پروگرشن',
    // Keyboard & Fretboard
    pianoVisTitle: 'نمایش کلاویه‌ها و نوت بیس',
    bassWord: 'بیس',
    rootWord: 'نوت ریشه',
    chordTonesWord: 'نت‌های آکورد',
    invRoot: 'ریشه',
    inv1: 'معکوس ۱',
    inv2: 'معکوس ۲',
    inv3: 'معکوس ۳',
    bassAuto: 'بیس: خودکار (معکوس)',
    bassSlashPrefix: 'بیس: /',
    octMinus: 'اکتاو −',
    octPlus: 'اکتاو +',
    microtonalKeysBtn: 'کلیدهای ربع‌پرده',
    microtonalTriggers: 'اجرای نت‌های ربع‌پرده:',
    slashLabel: 'اسلش',
    fretboardTitle: 'دسته گیتار ۶ سیم',
    scaleTonesBtn: 'نت‌های گام',
    strum: 'آرپژ',
    strCol: 'سیم',
    openFret: 'آزاد',
    fretsPrefix: 'فرت‌ها (۶→۱):',
    microGuitarNote: 'نت‌های ربع‌پرده کرن و سری با خم‌کردن کوارترتون پخش می‌شوند',
    // Mini progression bar
    stopProgression: 'توقف پروگرشن',
    playProgression: 'پخش پروگرشن',
    miniEmpty1: 'پروگرشن خالی است — روی',
    miniEmpty2: 'کلیک کنید و با کشیدن ترتیب را تغییر دهید.',
    // Progression workspace
    curatedLibraryTitle: 'مرجع آکورد سبک‌ها و حس‌وحال',
    curatedLibrarySub: 'فیلتر بر اساس حس، سبک و سرعت · روی هر آکورد کلیک کنید تا بشنوید و برای افزودن نشانه‌گذاری کنید',
    matchingCount: 'مورد مطابق',
    searchProgressionsPlaceholder: 'جستجوی پروگرشن...',
    moodAll: 'حس: همه',
    genreAll: 'سبک: همه',
    bpmAll: 'سرعت: همه تمپوها',
    bpmSlow: 'آرام (کمتر از ۹۵ ضرب در دقیقه)',
    bpmMid: 'متوسط (۹۵ تا ۱۱۹ ضرب در دقیقه)',
    bpmDance: 'هاوس / دنس (۱۲۰ تا ۱۲۸ ضرب در دقیقه)',
    bpmFast: 'تند / ترنس (+۱۲۹ ضرب در دقیقه)',
    keyAll: 'کلید: همه نت‌ها',
    noMatchPresets: 'الگویی با این فیلترها پیدا نشد. یکی از فیلترها را بازنشانی کنید.',
    stopLoop: 'توقف حلقه',
    playLoop: 'پخش پروگرشن',
    barsUnit: 'میزان',
    beatsUnit: 'ضرب',
    transposeDown: '−۱ نیم‌پرده',
    transposeUp: '+۱ نیم‌پرده',
    newBar: 'میزان جدید',
    emptyTimelineTitle: 'تایم‌لاین پروگرشن خالی است',
    emptyTimelineDesc: 'از کتابخانه بالا یک الگو انتخاب کنید یا از بخش تئوری آکورد اضافه کنید.',
    addFirstBar: 'افزودن اولین میزان آکورد',
    barWord: 'میزان',
    rootLabel: 'نوت ریشه',
    qualityLabel: 'نوع آکورد',
    rhythmPatternLabel: 'الگوی ریتم',
    slashBassLabel: 'بیس اسلش',
    autoLabel: 'خودکار',
    inversionLabel: 'معکوس',
    beatsLabel: 'تعداد ضرب',
    octaveLabel: 'اکتاو',
    motionToBar: 'حرکت به میزان',
    smoothnessMap: { Smooth: 'نرم و پیوسته', Moderate: 'متعادل', Leap: 'پرش زیاد' },
    // Camelot Wheel
    camelotTitle: 'چرخه میکس هارمونیک',
    camelotSub: 'حلقه بیرونی: ماژور · حلقه درونی: مینور',
    snapTo: 'تنظیم روی',
    activeSector: 'بخش فعال',
    bridgeTitle: 'پل کلید موسیقی به چرخه میکس',
    bridgeSub: 'نگاشت مراکز ملودیک و ربع‌پرده‌ای به مختصات میکس هارمونیک',
    syncBtn: 'همگام‌سازی',
    primaryCenter: 'مرکز هارمونیک اصلی',
    secondaryPivot: 'محور مدولاسیون دوم',
    compatibleFrom: 'انتقال‌های سازگار از',
    // MIDI Panel
    pianoRollTitle: 'پیانو رول و ویرایشگر استودیو',
    pianoRollSub: 'آبی و صورتی = ۱۲ پرده استاندارد · نارنجی-قرمز = ربع‌پرده کرن و سری',
    syncFromProgression: 'همگام‌سازی از پروگرشن',
    quantize8: 'کوانتایز ۱/۸',
    humanizeVel: 'انسانی‌سازی شدت',
    pitchHeader: 'بیت/نت',
    beatWord: 'ضرب',
    selectedNote: 'نت انتخاب‌شده:',
    pitchLabel: 'بیت/نت:',
    microtoneLabel: 'ربع‌پرده:',
    velLabel: 'شدت:',
    smfTitle: 'خروجی استاندارد میدی برای نرم‌افزار آهنگسازی',
    microtonalEncoding: 'کدگذاری خم‌کردن ربع‌پرده',
    mpeTitle: 'چندکاناله ربع‌پرده (±۲۰۰ سنت)',
    mpeDesc: 'نت‌های ربع‌پرده را برای سازگاری با نرم‌افزارهای آهنگسازی در کانال‌های ۱ تا ۱۵ جدا می‌کند.',
    singleChTitle: 'تک‌کاناله ۱۲ پرده‌ای',
    singleChDesc: 'خروجی استاندارد کانال ۱ برای پیانوهای ۱۲ پرده و سینتی‌سایزرهای سخت‌افزاری.',
    smfHeader: 'سربرگ فایل',
    tracksNotes: 'تراک / نت',
    pitchBendEvents: 'رویداد خم‌کردن زیروبمی',
    binarySize: 'حجم فایل',
    downloadMidDsk: 'ذخیره فایل میدی در دسکتاپ',
    downloadMidWeb: 'دانلود فایل میدی',
    liveMidiOut: 'خروجی زنده سخت‌افزار و پورت میدی',
    scanPorts: 'جستجوی پورت‌ها',
    connect: 'اتصال',
    disconnect: 'قطع اتصال',
    triggerTestNote: 'پخش نت آزمایشی',
  },
  en: {
    appName: 'Chordi',
    navTheory: 'Theory',
    navScales: 'Scales',
    navChordCube: 'Chord Cube',
    navCamelot: 'Camelot',
    navProgression: 'Progression',
    navLibrary: 'My Library',
    navLive: 'Live & Practice',
    navMidi: 'Studio',
    navAnalyze: 'Analyze',
    navTutorial: 'Academy',
    navGroupTheory: 'Theory',
    navGroupCompose: 'Compose',
    navGroupPractice: 'Practice',
    settingsBtn: 'Settings',
    swingLabel: 'Swing',
    exportMidi: 'Export MIDI',
    tuningSystem: 'TUNING SYSTEM',
    libraryMenu: 'Scales Index',
    noScale: 'Free (No Scale)',
    chordPrefix: 'Chord',
    piano: 'Piano',
    guitar: 'Guitar',
    pianoAndGuitar: 'Piano + Guitar',
    play: 'Play',
    stop: 'Stop',
    bpm: 'BPM',
    save: 'Save',
    open: 'Open',
    masterVolume: 'Master Volume',
    instrumentStage: 'Interactive Instrument Stage',
    switchLangLabel: 'فارسی',
    switchLangTitle: 'Switch interface to Persian',
    treeTitle: 'Scales & Chords Index',
    clearScale: 'Clear Scale',
    searchLibraryPlaceholder: 'Search scales, chords, moods...',
    treeScales: 'Music Theory · Scales',
    treeChords: 'Chords',
    treeMood: 'Mood',
    treeGenre: 'Genre',
    noScaleTitle: 'No Scale or Dastgah Selected',
    noScaleDescScaleTab:
      'Pick any international scale, mode, or Iranian Dastgah from the Scales Index or quick presets below to visualize its notes on the keyboard.',
    noScaleDescTheoryTab:
      'Workspace is in free standard mode. Open the sliding Scales Index whenever you want to explore scales, modes, or Persian Dastgahs.',
    openLibraryBtn: 'Open Scales Index',
    quickLoad: 'Quick Load:',
    keyLabel: 'Key',
    playScale: 'Play Scale',
    clear: 'Clear',
    visualScaleKeyboard: 'Visual Scale Keyboard',
    rootTonicLegend: 'Root / Tonic',
    scaleNotesLegend: 'Scale Notes',
    rootBadge: 'ROOT',
    degCol: 'Deg',
    noteCol: 'Note (Enharmonic)',
    persianCol: 'Persian',
    centsCol: 'Cents',
    offsetCol: 'Offset',
    freqCol: 'Freq (Hz)',
    roleCol: 'Function',
    hearCol: 'Hear',
    gushehTitle: 'Gusheh Modulations & Melodic Centers',
    degPrefix: 'Deg',
    harmonizationTitle: 'Scale Degree Harmonization',
    harmonizationHint: 'Click any degree chord to preview on keyboard/fretboard and hear it',
    scaleKeyboardBtn: 'Scale Keyboard',
    degreesUnit: 'deg',
    add: 'Add',
    chordExplorer: 'Chord Explorer',
    audition: 'Audition',
    addToProgression: 'Add to Progression',
    pianoVisTitle: 'Keyboard & Bass Visualization',
    bassWord: 'Bass',
    rootWord: 'Root',
    chordTonesWord: 'Chord Tones',
    invRoot: 'Root',
    inv1: '1st Inv',
    inv2: '2nd Inv',
    inv3: '3rd Inv',
    bassAuto: 'Bass: Auto (Inversion)',
    bassSlashPrefix: 'Bass: /',
    octMinus: 'Oct −',
    octPlus: 'Oct +',
    microtonalKeysBtn: 'Microtonal Keys',
    microtonalTriggers: 'Microtonal Triggers:',
    slashLabel: 'Slash',
    fretboardTitle: '6-String Fretboard',
    scaleTonesBtn: 'Scale Tones',
    strum: 'Strum',
    strCol: 'Str',
    openFret: 'Open',
    fretsPrefix: 'Frets (6→1):',
    microGuitarNote: '* Microtonal Koron/Sori strings use quarter-tone bend/synthesis',
    stopProgression: 'Stop progression',
    playProgression: 'Play progression',
    miniEmpty1: 'Progression empty — click',
    miniEmpty2: 'to add chords, then drag to reorder.',
    curatedLibraryTitle: 'Style & Mood Chord Palette',
    curatedLibrarySub: 'Filter by Mood, Genre, BPM, and Key · Click any chord to hear it, mark favorites, and add selected chords',
    matchingCount: 'matching',
    searchProgressionsPlaceholder: 'Search progressions...',
    moodAll: 'Mood: All',
    genreAll: 'Genre: All',
    bpmAll: 'BPM: All Tempos',
    bpmSlow: 'Slow (< 95 BPM)',
    bpmMid: 'Mid (95–119 BPM)',
    bpmDance: 'House / Groove (120–128 BPM)',
    bpmFast: 'Peak / Trance (129+ BPM)',
    keyAll: 'Key: All Roots',
    noMatchPresets: 'No progressions match those filters. Reset a filter to view all presets.',
    stopLoop: 'Stop Loop',
    playLoop: 'Play Progression',
    barsUnit: 'bars',
    beatsUnit: 'beats',
    transposeDown: '−1 st',
    transposeUp: '+1 st',
    newBar: 'New Bar',
    emptyTimelineTitle: 'Your Progression Timeline is Empty',
    emptyTimelineDesc:
      'Pick a preset from the library above or add chords from the Theory Explorer or mini progression bar.',
    addFirstBar: 'Add First Chord Bar',
    barWord: 'Bar',
    rootLabel: 'Root',
    qualityLabel: 'Quality',
    rhythmPatternLabel: 'Rhythm Pattern',
    slashBassLabel: 'Slash Bass',
    autoLabel: 'Auto',
    inversionLabel: 'Inversion',
    beatsLabel: 'Beats',
    octaveLabel: 'Octave',
    motionToBar: '→ Bar',
    smoothnessMap: { Smooth: 'Smooth', Moderate: 'Moderate', Leap: 'Leap' },
    camelotTitle: 'Camelot & Open Key Harmonic Wheel',
    camelotSub: 'Outer Ring: Major (B / d) · Inner Ring: Minor (A / m)',
    snapTo: 'Snap to',
    activeSector: 'Active Sector',
    bridgeTitle: 'Harmonic Key to Camelot / Open Key Bridge',
    bridgeSub: 'Maps tonal and microtonal centers onto harmonic mixing coordinates',
    syncBtn: 'Sync',
    primaryCenter: 'Primary Harmonic Center',
    secondaryPivot: 'Secondary Pivot / Modulation',
    compatibleFrom: 'Compatible Transitions from',
    pianoRollTitle: 'Studio Piano Roll & Microtonal Editor',
    pianoRollSub: 'Blue / Pink = Standard 12-TET · Orange-Red = Microtonal Koron/Sori Pitch-Bend',
    syncFromProgression: 'Sync from Progression',
    quantize8: 'Quantize 1/8',
    humanizeVel: 'Humanize Vel',
    pitchHeader: 'Pitch',
    beatWord: 'Beat',
    selectedNote: 'Selected Note:',
    pitchLabel: 'Pitch:',
    microtoneLabel: 'Microtone:',
    velLabel: 'Vel:',
    smfTitle: 'Standard MIDI File (SMF) DAW Export',
    microtonalEncoding: 'Microtonal Pitch-Bend Encoding',
    mpeTitle: 'MPE Multi-Channel Pitch-Bend (±200¢)',
    mpeDesc:
      'Isolates microtonal notes across channels 1–15 for Ableton, Logic, Cubase & Reaper.',
    singleChTitle: 'Single Channel 12-TET',
    singleChDesc: 'Standard channel 1 output for 12-TET pianos & hardware synths.',
    smfHeader: 'SMF Header',
    tracksNotes: 'Tracks / Notes',
    pitchBendEvents: 'Pitch-Bend Events',
    binarySize: 'Binary Size',
    downloadMidDsk: 'Save .MID via Native Desktop Dialog',
    downloadMidWeb: 'Download .MID File for DAW',
    liveMidiOut: 'Live Hardware / DAW MIDI Out',
    scanPorts: 'Scan Ports',
    connect: 'Connect',
    disconnect: 'Disconnect',
    triggerTestNote: 'Trigger Test Note',
  },
} as const;

export type TranslationStrings = (typeof TEXT)[AppLanguage];

interface LanguageContextValue {
  lang: AppLanguage;
  isRtl: boolean;
  t: TranslationStrings;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  moodLabel: (m: MoodTag) => string;
  genreLabel: (g: GenreTag) => string;
  rhythmLabel: (id: RhythmPatternId) => { label: string; description: string } | null;
  roleLabel: (role: DegreeRole, fallback: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    if (typeof window === 'undefined') return 'fa';
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'fa') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'fa';
  });

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
      document.title =
        lang === 'fa'
          ? 'کوردی (Chordi) — تئوری موسیقی، آهنگسازی آکورد و تمرین زنده'
          : 'Chordi — Music Theory, Live MIDI & Chord Studio';
    }
  }, [lang]);

  const value = useMemo<LanguageContextValue>(() => {
    const isRtl = lang === 'fa';
    return {
      lang,
      isRtl,
      t: TEXT[lang],
      setLang: setLangState,
      toggleLang: () => setLangState((cur) => (cur === 'fa' ? 'en' : 'fa')),
      moodLabel: (m) => (lang === 'fa' ? MOOD_LABELS_FA[m] ?? m : m),
      genreLabel: (g) => (lang === 'fa' ? GENRE_LABELS_FA[g] ?? g : g),
      rhythmLabel: (id) => (lang === 'fa' ? RHYTHM_PATTERN_LABELS_FA[id] ?? null : null),
      roleLabel: (role, fallback) => (lang === 'fa' ? ROLE_LABELS_FA[role] ?? fallback : fallback),
    };
  }, [lang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
