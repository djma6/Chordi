import type { SuggestedChordOption } from '../midi/progressionEngine.ts';
import type { ChordInversion, ChordQuality, ProgressionBar, TuningSystem } from '../theory/types.ts';
import { formatChordSymbol } from '../theory/chords.ts';

export interface AiSuggestRequest {
  mode: 'palette' | 'next';
  currentBars: ProgressionBar[];
  genre: string;
  mood: string;
  scaleName: string | null;
  targetRootLabel: string;
  targetRootQuarterStep: number;
  tuning: TuningSystem;
  count: number;
  avoidSymbols?: string[];
}

export async function fetchAiChordSuggestions(
  req: AiSuggestRequest
): Promise<SuggestedChordOption[]> {
  const response = await fetch('/api/suggest-chords', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: req.mode,
      currentChords: req.currentBars.map((b) => ({
        symbol: formatChordSymbol(b.rootQuarterStep, b.quality, req.tuning, b.bassQuarterStep),
        rootQuarterStep: b.rootQuarterStep,
        quality: b.quality,
        degreeLabel: b.degreeLabel,
      })),
      genre: req.genre,
      mood: req.mood,
      scaleName: req.scaleName,
      targetRootLabel: req.targetRootLabel,
      targetRootQuarterStep: req.targetRootQuarterStep,
      tuning: req.tuning,
      count: req.count,
      avoidSymbols: req.avoidSymbols ?? [],
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    suggestions?: Array<{
      symbol: string;
      rootQuarterStep: number;
      quality: string;
      inversion: number;
      bassQuarterStep?: number;
      degreeLabel: string;
      reasonFa: string;
      reasonEn: string;
    }>;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `AI suggestion failed (${response.status})`);
  }

  const list = data.suggestions ?? [];
  return list.map((item, idx) => {
    const quality = item.quality as ChordQuality;
    const inversion = Math.max(0, Math.min(3, item.inversion || 0)) as ChordInversion;
    const sym = formatChordSymbol(
      item.rootQuarterStep,
      quality,
      req.tuning,
      item.bassQuarterStep
    );
    return {
      id: `ai-${Date.now()}-${idx}-${item.rootQuarterStep}-${quality}`,
      symbol: sym || item.symbol,
      rootQuarterStep: item.rootQuarterStep,
      quality,
      inversion,
      bassQuarterStep: item.bassQuarterStep,
      degreeLabel: item.degreeLabel || '',
      reasonFa: item.reasonFa || '',
      reasonEn: item.reasonEn || '',
      source: 'ai',
    };
  });
}
