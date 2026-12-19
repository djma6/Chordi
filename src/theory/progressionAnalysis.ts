import { buildChordVoicing } from './chords.ts';
import { normalizeQuarterStep } from './tuning.ts';
import type { ChordQuality, ProgressionBar, RhythmPatternId, TuningSystem } from './types.ts';

export type HarmonicRole = 'tonic' | 'predominant' | 'dominant' | 'color';

export interface AnalyzedBarPoint {
  index: number;
  barId: string;
  symbol: string;
  energy: number; // 0..100
  tension: number; // 0..100
  brightness: number; // 0..100
  role: HarmonicRole;
  roleLabelFa: string;
  roleLabelEn: string;
  motionFromPrev: number; // total quarter-steps voice motion
}

export interface ProgressionSubScore {
  id: 'voiceLeading' | 'energyArc' | 'harmonicBalance' | 'cadence' | 'grooveFit';
  labelFa: string;
  labelEn: string;
  weightPct: number;
  score10: number; // 0..10
  detailFa: string;
  detailEn: string;
}

export interface ProgressionAnalysisResult {
  points: AnalyzedBarPoint[];
  avgEnergy: number; // 0..100
  peakEnergy: number;
  energyRange: number;
  avgTension: number;
  totalScore10: number; // 0.0 .. 10.0
  gradeLabelFa: string;
  gradeLabelEn: string;
  detectedMoodFa: string;
  detectedMoodEn: string;
  arcTypeFa: string;
  arcTypeEn: string;
  subScores: ProgressionSubScore[];
  tipsFa: string[];
  tipsEn: string[];
}

const PATTERN_ENERGY_BASE: Record<RhythmPatternId, number> = {
  block: 28,
  'piano-ballad': 38,
  'arp-broken': 44,
  'arp-up': 52,
  'arp-down': 48,
  'arp-updown': 56,
  'waltz-3-4': 50,
  'bossa-nova': 58,
  'jazz-comp': 60,
  'guitar-strum': 62,
  'persian-6-8': 68,
  'pulsing-8ths': 74,
  'house-groove': 80,
  'reng-2-4': 82,
  'chahar-mezrab': 86,
  'trance-gate': 90,
};

function getQualityTension(q: ChordQuality): number {
  switch (q) {
    case 'maj':
    case '5':
    case '6':
      return 16;
    case 'min':
    case 'm6':
      return 26;
    case 'add9':
    case 'madd9':
    case 'maj7':
    case 'm7':
    case 'sus2':
      return 34;
    case 'maj9':
    case 'm9':
    case 'sus4':
    case 'quartal':
      return 44;
    case '11':
    case 'm11':
    case 'maj7#11':
    case 'neutral':
      return 54;
    case '7':
    case '9':
    case '13':
    case 'neutral7':
    case 'koronModal':
      return 66;
    case 'm7b5':
    case 'mMaj7':
    case 'aug':
      return 76;
    case 'dim':
    case 'dim7':
    case '7b9':
    case '7#9':
    case '7#11':
    case '7b13':
    case '7alt':
      return 88;
    default:
      return 32;
  }
}

function getQualityBrightness(q: ChordQuality): number {
  switch (q) {
    case 'maj':
    case 'maj7':
    case 'maj9':
    case 'add9':
    case '6':
    case 'maj7#11':
    case 'aug':
      return 82;
    case 'sus2':
    case 'sus4':
    case '5':
    case '7':
    case '9':
    case '13':
      return 62;
    case 'neutral':
    case 'neutral7':
    case 'koronModal':
    case 'quartal':
      return 48;
    case 'min':
    case 'm7':
    case 'm9':
    case 'madd9':
    case 'm6':
    case 'm11':
      return 32;
    case 'dim':
    case 'dim7':
    case 'm7b5':
    case 'mMaj7':
    case '7b9':
    case '7alt':
      return 16;
    default:
      return 50;
  }
}

function classifyHarmonicRole(
  barRoot: number,
  barQuality: ChordQuality,
  anchorRoot: number,
  isMinorCenter: boolean
): { role: HarmonicRole; fa: string; en: string } {
  const diff = normalizeQuarterStep(barRoot - anchorRoot);
  // Dominant functions
  if (diff === 14 || diff === 22 || (barQuality === '7' && (diff === 14 || diff === 18 || diff === 4 || diff === 8))) {
    return { role: 'dominant', fa: 'دومینانت (کشش)', en: 'Dominant' };
  }
  if (barQuality === 'dim' || barQuality === 'dim7' || barQuality === '7b9' || barQuality === '7alt') {
    return { role: 'dominant', fa: 'تنش و کشش', en: 'Dominant' };
  }
  // Tonic family
  if (diff === 0 || (!isMinorCenter && diff === 18) || (isMinorCenter && diff === 6)) {
    return { role: 'tonic', fa: 'تونیک (استقرار)', en: 'Tonic' };
  }
  // Predominant family
  if (diff === 4 || diff === 10) {
    return { role: 'predominant', fa: 'ساب‌دامینانت (حرکت)', en: 'Predominant' };
  }
  return { role: 'color', fa: 'رنگ مدال / قرضی', en: 'Modal Color' };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * 100% Offline Music Theory Progression Energy, Tension & 10-Point Scoring Analyzer.
 * Models established harmonic principles: voice-leading economy, tonal tension-release,
 * energy arc dynamics, cadential resolution, and rhythm/BPM coherence.
 */
export function analyzeProgressionOffline(
  bars: ProgressionBar[],
  bpm: number,
  tuning: TuningSystem
): ProgressionAnalysisResult {
  if (bars.length === 0) {
    return {
      points: [],
      avgEnergy: 0,
      peakEnergy: 0,
      energyRange: 0,
      avgTension: 0,
      totalScore10: 0,
      gradeLabelFa: 'در انتظار آکورد',
      gradeLabelEn: 'Waiting for chords',
      detectedMoodFa: '—',
      detectedMoodEn: '—',
      arcTypeFa: '—',
      arcTypeEn: '—',
      subScores: [],
      tipsFa: ['برای شروع تحلیل، چند آکورد به تایم‌لاین پروگرشن اضافه کنید.'],
      tipsEn: ['Add chords to your timeline to begin live offline harmonic analysis.'],
    };
  }

  const anchorRoot = bars[0].rootQuarterStep;
  const firstQ = bars[0].quality;
  const isMinorCenter =
    firstQ === 'min' ||
    firstQ === 'm7' ||
    firstQ === 'm9' ||
    firstQ === 'madd9' ||
    firstQ === 'm6' ||
    firstQ === 'm11' ||
    firstQ === 'mMaj7' ||
    firstQ === 'neutral' ||
    firstQ === 'neutral7';

  const tempoFactor = clamp((bpm - 65) / 110, 0, 1); // 0 @ 65bpm .. 1 @ 175bpm

  const voicings = bars.map((b) =>
    buildChordVoicing(b.rootQuarterStep, b.quality, tuning, 4 + b.octaveShift, b.inversion, b.bassQuarterStep)
  );

  const points: AnalyzedBarPoint[] = bars.map((bar, i) => {
    const tensionBase = getQualityTension(bar.quality);
    const brightBase = getQualityBrightness(bar.quality);
    const patEnergy = PATTERN_ENERGY_BASE[bar.pattern] ?? 50;
    const velFactor = clamp((bar.velocity - 35) / 92, 0, 1); // 0..1
    const octBoost = clamp(bar.octaveShift * 8, -12, 14);
    const roleInfo = classifyHarmonicRole(bar.rootQuarterStep, bar.quality, anchorRoot, isMinorCenter);

    const roleTensionAdj =
      roleInfo.role === 'dominant' ? 14 : roleInfo.role === 'color' ? 8 : roleInfo.role === 'predominant' ? 4 : -6;
    const tension = Math.round(clamp(tensionBase + roleTensionAdj, 8, 98));

    const energyRaw =
      patEnergy * 0.40 +
      tempoFactor * 100 * 0.24 +
      velFactor * 100 * 0.18 +
      tension * 0.18 +
      octBoost;
    const energy = Math.round(clamp(energyRaw, 10, 99));

    let motionFromPrev = 0;
    if (i > 0) {
      const a = voicings[i - 1];
      const b = voicings[i];
      const len = Math.min(a.length, b.length);
      for (let j = 0; j < len; j++) {
        const pa = a[j].midi * 2 + Math.round(a[j].centOffset / 50);
        const pb = b[j].midi * 2 + Math.round(b[j].centOffset / 50);
        motionFromPrev += Math.abs(pb - pa);
      }
    }

    return {
      index: i,
      barId: bar.id,
      symbol: bar.chordSymbol,
      energy,
      tension,
      brightness: brightBase,
      role: roleInfo.role,
      roleLabelFa: roleInfo.fa,
      roleLabelEn: roleInfo.en,
      motionFromPrev,
    };
  });

  // Loop motion from last back to first
  let loopMotion = 0;
  if (bars.length > 1) {
    const a = voicings[voicings.length - 1];
    const b = voicings[0];
    const len = Math.min(a.length, b.length);
    for (let j = 0; j < len; j++) {
      loopMotion += Math.abs(b[j].midi * 2 - a[j].midi * 2);
    }
  }

  const energies = points.map((p) => p.energy);
  const tensions = points.map((p) => p.tension);
  const brightnesses = points.map((p) => p.brightness);

  const avgEnergy = Math.round(energies.reduce((s, v) => s + v, 0) / energies.length);
  const peakEnergy = Math.max(...energies);
  const minEnergy = Math.min(...energies);
  const energyRange = peakEnergy - minEnergy;
  const avgTension = Math.round(tensions.reduce((s, v) => s + v, 0) / tensions.length);
  const avgBright = Math.round(brightnesses.reduce((s, v) => s + v, 0) / brightnesses.length);

  // 1. Voice Leading Score (25%)
  let vlScore = 8.0;
  if (bars.length > 1) {
    const avgMotion =
      (points.slice(1).reduce((s, p) => s + p.motionFromPrev, 0) + loopMotion) / bars.length;
    // Ideal smooth voice leading: 3..10 quarter-steps total across voices
    if (avgMotion <= 10) vlScore = 9.4 - Math.max(0, avgMotion - 4) * 0.14;
    else if (avgMotion <= 18) vlScore = 8.4 - (avgMotion - 10) * 0.22;
    else vlScore = Math.max(3.5, 6.6 - (avgMotion - 18) * 0.18);
  } else {
    vlScore = 6.0;
  }
  vlScore = round1(clamp(vlScore, 2, 10));

  // 2. Energy Arc & Dynamic Contrast Score (20%)
  let arcScore = 5.5;
  let arcTypeFa = 'یکنواخت';
  let arcTypeEn = 'Flat / Steady';
  if (bars.length >= 2) {
    const peakIdx = energies.indexOf(peakEnergy);
    const first = energies[0];
    const last = energies[energies.length - 1];
    if (energyRange >= 12 && peakIdx > 0 && peakIdx < energies.length - 1) {
      arcScore = 9.2;
      arcTypeFa = 'اوج‌گیری و فرود (Arch)';
      arcTypeEn = 'Build & Release Arch';
    } else if (energyRange >= 10 && last > first + 6) {
      arcScore = 8.8;
      arcTypeFa = 'صعودی و پرکشش (Build-up)';
      arcTypeEn = 'Rising Build-up';
    } else if (energyRange >= 10 && first > last + 6) {
      arcScore = 8.2;
      arcTypeFa = 'فرود آرام و احساسی (Release)';
      arcTypeEn = 'Falling Release';
    } else if (energyRange >= 6) {
      arcScore = 7.6;
      arcTypeFa = 'موجی و متعادل (Wave)';
      arcTypeEn = 'Balanced Wave';
    } else {
      arcScore = 6.2;
      arcTypeFa = 'ثابت و هیپنوتیک (Loop)';
      arcTypeEn = 'Hypnotic Flat Loop';
    }
  }
  arcScore = round1(clamp(arcScore, 2, 10));

  // 3. Harmonic Balance & Variety Score (20%)
  const uniqueChords = new Set(bars.map((b) => `${b.rootQuarterStep}:${b.quality}`)).size;
  const uniqueRoles = new Set(points.map((p) => p.role)).size;
  const extendedCount = bars.filter((b) =>
    ['maj7', 'm7', 'maj9', 'm9', 'add9', 'madd9', 'sus2', 'sus4', '7', '9', '11', '13', 'm7b5'].includes(b.quality)
  ).length;
  const extensionRatio = extendedCount / bars.length;

  let harmScore = 4.5;
  harmScore += Math.min(2.2, (uniqueChords / Math.min(bars.length, 4)) * 2.2);
  harmScore += uniqueRoles >= 3 ? 2.1 : uniqueRoles === 2 ? 1.3 : 0.4;
  harmScore += extensionRatio >= 0.25 && extensionRatio <= 0.85 ? 1.1 : extensionRatio > 0 ? 0.6 : 0.2;
  harmScore = round1(clamp(harmScore, 2, 10));

  // 4. Cadence & Loop Resolution Score (15%)
  let cadScore = 6.0;
  if (bars.length >= 2) {
    const lastRole = points[points.length - 1].role;
    const prevRole = points[points.length - 2].role;
    const firstRole = points[0].role;
    const lastRootDiff = normalizeQuarterStep(bars[bars.length - 1].rootQuarterStep - anchorRoot);
    if (lastRole === 'dominant' && firstRole === 'tonic') {
      // Strong turnaround loop V -> I
      cadScore = 9.5;
    } else if (lastRole === 'tonic' && (prevRole === 'dominant' || prevRole === 'predominant')) {
      // Authentic or plagal cadence
      cadScore = 9.3;
    } else if ((lastRootDiff === 20 || lastRootDiff === 10 || lastRootDiff === 16) && firstRole === 'tonic') {
      // Modal cadence bVII -> I, IV -> I, or bVI -> I
      cadScore = 8.7;
    } else if (lastRole === 'predominant' || lastRole === 'color') {
      cadScore = 7.6;
    } else {
      cadScore = 6.8;
    }
  }
  cadScore = round1(clamp(cadScore, 2, 10));

  // 5. Groove, Velocity & Tempo Coherence Score (20%)
  const vels = bars.map((b) => b.velocity);
  const velSpread = Math.max(...vels) - Math.min(...vels);
  const uniquePatterns = new Set(bars.map((b) => b.pattern)).size;
  const hasExtendedBars = bars.length >= 4;
  let grooveScore = 6.6;
  if (hasExtendedBars) grooveScore += 1.0;
  if (velSpread >= 6) grooveScore += 0.9;
  if (uniquePatterns >= 2) grooveScore += 0.8;
  // Bonus when rhythm fits tempo logically
  const fastTempo = bpm >= 120;
  const energeticPatterns = bars.filter((b) =>
    ['house-groove', 'trance-gate', 'pulsing-8ths', 'reng-2-4', 'chahar-mezrab', 'arp-updown'].includes(b.pattern)
  ).length;
  if ((fastTempo && energeticPatterns > 0) || (!fastTempo && energeticPatterns === 0)) {
    grooveScore += 0.7;
  }
  grooveScore = round1(clamp(grooveScore, 2, 10));

  const totalScore10 = round1(
    vlScore * 0.25 + arcScore * 0.20 + harmScore * 0.20 + cadScore * 0.15 + grooveScore * 0.20
  );

  let gradeLabelFa = 'متوسط';
  let gradeLabelEn = 'Solid';
  if (totalScore10 >= 9.0) {
    gradeLabelFa = 'شاهکار و آماده استودیو';
    gradeLabelEn = 'Masterpiece / Hit-Ready';
  } else if (totalScore10 >= 8.0) {
    gradeLabelFa = 'حرفه‌ای و بسیار گوش‌نواز';
    gradeLabelEn = 'Pro & Cohesive';
  } else if (totalScore10 >= 7.0) {
    gradeLabelFa = 'خوب و متعادل';
    gradeLabelEn = 'Strong & Balanced';
  } else if (totalScore10 >= 5.5) {
    gradeLabelFa = 'قابل قبول، نیازمند تنوع';
    gradeLabelEn = 'Developing';
  } else {
    gradeLabelFa = 'نیاز به بازبینی هارمونیک';
    gradeLabelEn = 'Needs Reworking';
  }

  // Offline mood inference
  let detectedMoodFa = 'متعادل و منعطف';
  let detectedMoodEn = 'Balanced';
  if (avgBright >= 65 && avgEnergy >= 68) {
    detectedMoodFa = 'پرشور، شاد و اوج‌گیرنده';
    detectedMoodEn = 'Euphoric & Uplifting';
  } else if (avgBright >= 62 && avgEnergy < 68) {
    detectedMoodFa = 'گرم، عاشقانه و روشن';
    detectedMoodEn = 'Warm & Romantic';
  } else if (avgBright <= 35 && avgTension >= 52) {
    detectedMoodFa = 'تاریک، پرتنش و سینمایی';
    detectedMoodEn = 'Dark & Cinematic';
  } else if (avgBright <= 40 && avgEnergy < 55) {
    detectedMoodFa = 'احساسی، غمگین و عمیق';
    detectedMoodEn = 'Emotional & Melancholic';
  } else if (avgEnergy >= 72) {
    detectedMoodFa = 'پرانرژی و مناسب کلاب';
    detectedMoodEn = 'Energetic & Driving';
  } else if (avgTension >= 48) {
    detectedMoodFa = 'مرموز و معلق';
    detectedMoodEn = 'Mysterious & Suspended';
  }

  const tipsFa: string[] = [];
  const tipsEn: string[] = [];
  if (bars.length < 4) {
    tipsFa.push('اضافه کردن حداقل ۴ میزان باعث شکل‌گیری کامل قوس تنش و حل هارمونیک می‌شود.');
    tipsEn.push('Expand to at least 4 bars to build a complete tension-and-release arc.');
  }
  if (vlScore < 7.5) {
    tipsFa.push('برای حرکت نرم‌تر صداها، روی آکوردهای با پرش زیاد از معکوس ۱ یا ۲ استفاده کنید.');
    tipsEn.push('Try 1st or 2nd inversions on leaping chords for smoother voice leading.');
  }
  if (energyRange < 10 && bars.length >= 3) {
    tipsFa.push('برای زنده شدن نمودار انرژی، شدت (Velocity) یا الگوی ریتم یکی از میزان‌های میانی را تغییر دهید.');
    tipsEn.push('Vary velocity or rhythm pattern on a middle bar to create dynamic peak energy.');
  }
  if (uniqueRoles < 3 && bars.length >= 3) {
    tipsFa.push('افزودن یک آکورد دومینانت یا قرضی پیش از بازگشت به میزان اول، امتیاز پایان‌بندی را بالا می‌برد.');
    tipsEn.push('Add a dominant or borrowed color chord before looping back to strengthen resolution.');
  }
  if (tipsFa.length === 0) {
    tipsFa.push('توازن هارمونیک، انرژی و پیوستگی صداها در سطح استاندارد حرفه‌ای قرار دارد.');
    tipsEn.push('Harmonic balance, dynamic arc, and voice leading are all sitting at a pro level.');
  }

  return {
    points,
    avgEnergy,
    peakEnergy,
    energyRange,
    avgTension,
    totalScore10,
    gradeLabelFa,
    gradeLabelEn,
    detectedMoodFa,
    detectedMoodEn,
    arcTypeFa,
    arcTypeEn,
    subScores: [
      {
        id: 'voiceLeading',
        labelFa: 'روانی اتصال صداها (Voice Leading)',
        labelEn: 'Voice Leading',
        weightPct: 25,
        score10: vlScore,
        detailFa: 'میزان حرکت نیم‌پرده/ربع‌پرده بین آکوردها',
        detailEn: 'Pitch economy across transitions',
      },
      {
        id: 'energyArc',
        labelFa: 'قوس انرژی و دینامیک',
        labelEn: 'Energy Arc',
        weightPct: 20,
        score10: arcScore,
        detailFa: `دامنه انرژی: ${energyRange} واحد (${arcTypeFa})`,
        detailEn: `Range: ${energyRange} (${arcTypeEn})`,
      },
      {
        id: 'harmonicBalance',
        labelFa: 'تنوع و انسجام هارمونیک',
        labelEn: 'Harmonic Balance',
        weightPct: 20,
        score10: harmScore,
        detailFa: `${uniqueChords} آکورد متمایز · ${uniqueRoles} نقش هارمونیک`,
        detailEn: `${uniqueChords} unique chords · ${uniqueRoles} functions`,
      },
      {
        id: 'cadence',
        labelFa: 'قدرت حل و پایان‌بندی',
        labelEn: 'Cadence & Loop',
        weightPct: 15,
        score10: cadScore,
        detailFa: 'کیفیت بازگشت آکورد پایانی به شروع حلقه',
        detailEn: 'Loop turnaround tension resolution',
      },
      {
        id: 'grooveFit',
        labelFa: 'تناسب ریتم و تمپو',
        labelEn: 'Groove & Tempo Fit',
        weightPct: 20,
        score10: grooveScore,
        detailFa: `سرعت ${bpm} BPM · ${uniquePatterns} الگوی ریتم`,
        detailEn: `${bpm} BPM · ${uniquePatterns} pattern(s)`,
      },
    ],
    tipsFa,
    tipsEn,
  };
}
