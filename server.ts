import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const VALID_QUALITIES = new Set([
  'maj', 'min', 'dim', 'aug', 'sus2', 'sus4', '5',
  'maj7', 'm7', '7', 'm7b5', 'dim7', 'mMaj7', '6', 'm6',
  'add9', 'madd9', 'maj9', 'm9', '9', '11', 'm11', '13',
  '7alt', '7b9', '7#9', '7#11', '7b13', 'maj7#11',
  'neutral', 'neutral7', 'quartal', 'koronModal',
]);

const CHORD_SUGGESTION_SCHEMA = {
  type: 'array' as const,
  items: {
    type: 'object' as const,
    properties: {
      symbol: { type: 'string' as const, description: 'Display chord symbol like Fmaj7, G/B, Am9, E7b9' },
      rootQuarterStep: {
        type: 'integer' as const,
        description: 'Root pitch class in 24-TET quarter steps from C (0..23; even numbers are 12-TET semitones: C=0,C#=2,D=4,Eb=6,E=8,F=10,F#=12,G=14,Ab=16,A=18,Bb=20,B=22)',
      },
      quality: {
        type: 'string' as const,
        description: 'One of: maj, min, dim, aug, sus2, sus4, 5, maj7, m7, 7, m7b5, dim7, mMaj7, 6, m6, add9, madd9, maj9, m9, 9, 11, m11, 13, 7alt, 7b9, 7#9, 7#11, 7b13, maj7#11, neutral, neutral7, quartal, koronModal',
      },
      inversion: { type: 'integer' as const, description: '0=root, 1=1st inv, 2=2nd inv, 3=3rd inv' },
      bassQuarterStep: {
        type: 'integer' as const,
        description: 'Optional slash bass in 24-TET quarter steps (0..23), or omit/-1 for normal bass',
      },
      degreeLabel: { type: 'string' as const, description: 'Short Roman numeral or functional label like IVmaj7, V/7, ii9, bVI' },
      reasonFa: { type: 'string' as const, description: 'Very concise Persian reason (max 10 words)' },
      reasonEn: { type: 'string' as const, description: 'Very concise English reason (max 10 words)' },
    },
    required: ['symbol', 'rootQuarterStep', 'quality', 'inversion', 'degreeLabel', 'reasonFa', 'reasonEn'],
  },
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface SuggestChordInput {
  mode?: 'palette' | 'next';
  currentChords?: Array<{ symbol?: string; rootQuarterStep?: number; quality?: string; degreeLabel?: string }>;
  genre?: string;
  mood?: string;
  scaleName?: string | null;
  targetRootLabel?: string;
  targetRootQuarterStep?: number;
  tuning?: string;
  count?: number;
  avoidSymbols?: string[];
}

interface NormalizedSuggestion {
  symbol: string;
  rootQuarterStep: number;
  quality: string;
  inversion: 0 | 1 | 2 | 3;
  bassQuarterStep?: number;
  degreeLabel: string;
  reasonFa: string;
  reasonEn: string;
}

const AUDIO_ANALYSIS_SCHEMA = {
  type: 'object' as const,
  properties: {
    keyRootPc: { type: 'integer' as const, description: '0=C, 1=C#, 2=D, 3=Eb, 4=E, 5=F, 6=F#, 7=G, 8=Ab, 9=A, 10=Bb, 11=B' },
    mode: { type: 'string' as const, description: 'major or minor' },
    bpm: { type: 'number' as const, description: 'Estimated tempo in BPM (60..200)' },
    confidencePct: { type: 'integer' as const, description: 'Confidence percentage 50..99' },
    summaryFa: { type: 'string' as const, description: 'Concise Persian summary of key, groove, mood, and mix character (max 25 words)' },
    summaryEn: { type: 'string' as const, description: 'Concise English summary of key, groove, mood, and mix character (max 25 words)' },
    suggestedChords: {
      type: 'array' as const,
      items: { type: 'string' as const },
      description: '4 to 8 main chord symbols that fit the track',
    },
  },
  required: ['keyRootPc', 'mode', 'bpm', 'confidencePct', 'summaryFa', 'summaryEn', 'suggestedChords'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/suggest-chords', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as SuggestChordInput;
      const mode = body.mode === 'next' ? 'next' : 'palette';
      const count = Math.max(1, Math.min(12, Number(body.count) || (mode === 'next' ? 4 : 8)));
      const genre = typeof body.genre === 'string' && body.genre.trim() ? body.genre.trim().slice(0, 60) : 'Pop';
      const mood = typeof body.mood === 'string' && body.mood.trim() ? body.mood.trim().slice(0, 60) : 'Emotional';
      const scaleName = typeof body.scaleName === 'string' && body.scaleName.trim() ? body.scaleName.trim().slice(0, 60) : 'Free / Open';
      const targetRootLabel = typeof body.targetRootLabel === 'string' && body.targetRootLabel.trim() ? body.targetRootLabel.trim().slice(0, 16) : 'C';
      const targetRootQuarterStep =
        typeof body.targetRootQuarterStep === 'number' && Number.isFinite(body.targetRootQuarterStep)
          ? ((Math.round(body.targetRootQuarterStep) % 24) + 24) % 24
          : 0;
      const tuning = typeof body.tuning === 'string' ? body.tuning.slice(0, 32) : '12tet-approx';

      const currentChords = Array.isArray(body.currentChords)
        ? body.currentChords.slice(-16).map((c) => ({
            symbol: String(c.symbol ?? '').slice(0, 24),
            rootQuarterStep: Number(c.rootQuarterStep ?? 0),
            quality: String(c.quality ?? 'maj').slice(0, 20),
            degreeLabel: c.degreeLabel ? String(c.degreeLabel).slice(0, 20) : '',
          }))
        : [];

      const avoidList = Array.isArray(body.avoidSymbols)
        ? body.avoidSymbols.slice(0, 24).map((s) => String(s).slice(0, 24))
        : [];

      const isMicrotonal = tuning !== '12tet-approx' && /persian|shur|homayun|segah|chahargah|esfahan|arabic|maqam/i.test(`${genre} ${scaleName}`);

      const systemInstruction = [
        'You are a world-class harmony engine for Chordi, a professional music theory & composition workstation.',
        'Return strictly valid JSON array matching the schema.',
        'Use diverse roots across the key (do NOT repeat the same root with minor quality changes).',
        'For Western 12-TET genres use EVEN rootQuarterStep values (C=0,C#=2,D=4,Eb=6,E=8,F=10,F#=12,G=14,Ab=16,A=18,Bb=20,B=22).',
        isMicrotonal
          ? 'You may use odd quarter-tone roots (e.g. E koron=7, B koron=21) and neutral/koronModal qualities when musically authentic.'
          : 'Avoid microtonal qualities (neutral, neutral7, koronModal) for standard Western genres.',
        'Ensure smooth voice leading, rich harmonic variety (triads, 7ths, 9ths, sus, slash inversions, tasteful borrowed chords/secondary dominants).',
        'Keep reasonFa and reasonEn crisp and under 10 words.',
      ].join(' ');

      const prompt =
        mode === 'next'
          ? `Suggest exactly ${count} harmonically compelling NEXT chords to follow this COMPLETE progression: ${
              currentChords.length > 0
                ? currentChords.map((c, i) => `${i + 1}:${c.symbol}`).join(' -> ')
                : '(empty, starting chord)'
            }. Analyze the entire sequence's tonal center, mood, tension-release arc, and last chord voice leading. Genre: ${genre}. Mood: ${mood}. Scale: ${scaleName}. Key center: ${targetRootLabel} (quarterStep=${targetRootQuarterStep}).${
              avoidList.length > 0 ? ` Avoid repeating these symbols: ${avoidList.join(', ')}.` : ''
            } Make the ${count} options genuinely diverse (e.g. one smooth diatonic resolution, one emotional/lift move, one tension/dominant or borrowed chord, one fresh modal/slash voicing).`
          : `Generate a fresh, inspiring palette of exactly ${count} DISTINCT chords in different scale degrees and voicings (not variations of a single root!) centered around key ${targetRootLabel} (quarterStep=${targetRootQuarterStep}). Genre: ${genre}. Mood: ${mood}. Scale: ${scaleName}.${
              avoidList.length > 0 ? ` Avoid repeating: ${avoidList.join(', ')}.` : ''
            } Include a musical mix of tonic, predominant, dominant, mediant/submediant, and color chords suitable for writing a progression in ${genre}.`;

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CHORD_SUGGESTION_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI engine returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as unknown;
      if (!Array.isArray(parsed)) {
        res.status(502).json({ error: 'AI engine returned invalid chord format.' });
        return;
      }

      const suggestions: NormalizedSuggestion[] = [];
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const qualityRaw = String(rec.quality ?? 'maj');
        const quality = VALID_QUALITIES.has(qualityRaw) ? qualityRaw : 'maj';
        let rootQuarterStep = Number(rec.rootQuarterStep);
        if (!Number.isFinite(rootQuarterStep)) continue;
        rootQuarterStep = ((Math.round(rootQuarterStep) % 24) + 24) % 24;
        if (!isMicrotonal && rootQuarterStep % 2 === 1) {
          rootQuarterStep = (rootQuarterStep + 1) % 24;
        }
        const invNum = Number(rec.inversion ?? 0);
        const inversion = (Math.max(0, Math.min(3, Number.isFinite(invNum) ? Math.round(invNum) : 0))) as 0 | 1 | 2 | 3;
        const bassRaw = rec.bassQuarterStep;
        let bassQuarterStep: number | undefined;
        if (typeof bassRaw === 'number' && Number.isFinite(bassRaw) && bassRaw >= 0 && bassRaw < 24) {
          bassQuarterStep = Math.round(bassRaw);
          if (!isMicrotonal && bassQuarterStep % 2 === 1) bassQuarterStep = (bassQuarterStep + 1) % 24;
        }
        suggestions.push({
          symbol: String(rec.symbol ?? 'C').slice(0, 24),
          rootQuarterStep,
          quality,
          inversion,
          bassQuarterStep,
          degreeLabel: String(rec.degreeLabel ?? '').slice(0, 24),
          reasonFa: String(rec.reasonFa ?? '').slice(0, 120),
          reasonEn: String(rec.reasonEn ?? '').slice(0, 120),
        });
      }

      if (suggestions.length === 0) {
        res.status(502).json({ error: 'No valid chord suggestions could be parsed.' });
        return;
      }

      res.json({ suggestions: suggestions.slice(0, count), model: 'gemini-helium' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAuth = /PERMISSION_DENIED|API_KEY_INVALID|not configured/i.test(msg);
      const isQuota = /RESOURCE_EXHAUSTED|429/i.test(msg);
      const status = isAuth ? 403 : isQuota ? 429 : 500;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/analyze-audio', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        fileName?: string;
        durationSec?: number;
        offlineBpm?: number;
        offlineKey?: string;
        chromagram?: number[];
        topKeys?: Array<{ keyNameEn?: string; confidencePct?: number }>;
        energyScore?: number;
        loudnessDbFs?: number;
        brightnessHz?: number;
        detectedChords?: string[];
        audioClipBase64?: string;
        audioClipMime?: string;
      };

      const fileName = String(body.fileName ?? 'track.audio').slice(0, 120);
      const durationSec = Math.max(0, Math.min(540, Number(body.durationSec) || 0));
      const summaryText = [
        `Analyze this music file's exact musical key, scale (major/minor), and tempo (BPM).`,
        `File name: ${fileName}`,
        `Duration: ${durationSec.toFixed(1)}s`,
        `Offline DSP estimated BPM: ${Number(body.offlineBpm) || 120}`,
        `Offline DSP estimated Key: ${String(body.offlineKey ?? 'C Major').slice(0, 40)}`,
        `Top offline candidates: ${JSON.stringify(body.topKeys ?? []).slice(0, 400)}`,
        `12-bin Pitch Class Profile (C..B): ${JSON.stringify(body.chromagram ?? []).slice(0, 200)}`,
        `Detected chord timeline: ${(body.detectedChords ?? []).slice(0, 12).join(' -> ')}`,
        `Energy: ${Number(body.energyScore) || 50}/100, Loudness: ${Number(body.loudnessDbFs) || -14} dBFS, Brightness: ${Number(body.brightnessHz) || 1800} Hz.`,
        `Return verified keyRootPc (0=C..11=B), mode ("major" or "minor"), bpm, confidencePct, suggestedChords, summaryFa (pure Persian, no English words), and summaryEn.`,
      ].join('\n');

      const inputContent: Array<
        | { type: 'text'; text: string }
        | { type: 'audio'; mime_type: string; data: string }
      > = [];

      if (
        typeof body.audioClipBase64 === 'string' &&
        body.audioClipBase64.length > 0 &&
        body.audioClipBase64.length <= 7_500_000
      ) {
        const mime =
          typeof body.audioClipMime === 'string' && /^audio\/(mpeg|mp3|wav|ogg|webm|mp4|flac|x-wav)$/i.test(body.audioClipMime)
            ? body.audioClipMime
            : 'audio/wav';
        inputContent.push({
          type: 'audio',
          mime_type: mime,
          data: body.audioClipBase64,
        });
      }
      inputContent.push({ type: 'text', text: summaryText });

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputContent,
        system_instruction:
          'You are an expert audio mastering & music theory analyst for Chordi. Combine the acoustic features (and audio clip if provided) to determine exact key, major/minor mode, and BPM. Return strictly valid JSON matching the schema. Keep summaryFa in natural Persian without English words.',
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: AUDIO_ANALYSIS_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Online analysis returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        keyRootPc?: number;
        mode?: string;
        bpm?: number;
        confidencePct?: number;
        summaryFa?: string;
        summaryEn?: string;
        suggestedChords?: string[];
      };

      const keyRootPc = ((Math.round(Number(parsed.keyRootPc ?? 0)) % 12) + 12) % 12;
      const mode: 'major' | 'minor' = parsed.mode === 'minor' ? 'minor' : 'major';
      const bpm = Math.max(60, Math.min(200, Math.round(Number(parsed.bpm ?? body.offlineBpm ?? 120))));
      const confidencePct = Math.max(50, Math.min(99, Math.round(Number(parsed.confidencePct ?? 88))));

      res.json({
        analysis: {
          keyRootPc,
          mode,
          bpm,
          confidencePct,
          summaryFa: String(parsed.summaryFa ?? '').slice(0, 260),
          summaryEn: String(parsed.summaryEn ?? '').slice(0, 260),
          suggestedChords: Array.isArray(parsed.suggestedChords)
            ? parsed.suggestedChords.slice(0, 8).map((c) => String(c).slice(0, 16))
            : [],
        },
        model: 'gemini-helium',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAuth = /PERMISSION_DENIED|API_KEY_INVALID|not configured/i.test(msg);
      const isQuota = /RESOURCE_EXHAUSTED|429/i.test(msg);
      const status = isAuth ? 403 : isQuota ? 429 : 500;
      res.status(status).json({ error: msg });
    }
  });

  const MIX_ORDER_SCHEMA = {
    type: 'object' as const,
    properties: {
      orderedTrackIds: {
        type: 'array' as const,
        items: { type: 'string' as const },
        description: 'Exact track IDs from input ordered from warm-up opener to peak/closer',
      },
      overallNoteFa: {
        type: 'string' as const,
        description: 'Concise Persian overview of the DJ set energy & harmonic journey (max 35 words)',
      },
      overallNoteEn: {
        type: 'string' as const,
        description: 'Concise English overview of the DJ set energy & harmonic journey (max 35 words)',
      },
      transitions: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          properties: {
            fromId: { type: 'string' as const },
            toId: { type: 'string' as const },
            score: { type: 'integer' as const, description: 'Compatibility score 0..100' },
            compatibilityLabelFa: { type: 'string' as const, description: 'Short Persian label (2-4 words)' },
            compatibilityLabelEn: { type: 'string' as const, description: 'Short English label (2-4 words)' },
            mixOutSec: { type: 'number' as const, description: 'Recommended mix-out cue in seconds on fromId track' },
            mixInSec: { type: 'number' as const, description: 'Recommended mix-in cue in seconds on toId track' },
            techniqueFa: { type: 'string' as const, description: 'Specific Persian DJ transition tip (EQ/loop/filter/bars, max 25 words)' },
            techniqueEn: { type: 'string' as const, description: 'Specific English DJ transition tip (EQ/loop/filter/bars, max 25 words)' },
            sharedChordsNoteFa: { type: 'string' as const, description: 'Concise Persian note about chord/harmonic compatibility (max 18 words)' },
            sharedChordsNoteEn: { type: 'string' as const, description: 'Concise English note about chord/harmonic compatibility (max 18 words)' },
          },
          required: [
            'fromId',
            'toId',
            'score',
            'compatibilityLabelFa',
            'compatibilityLabelEn',
            'mixOutSec',
            'mixInSec',
            'techniqueFa',
            'techniqueEn',
            'sharedChordsNoteFa',
          ],
        },
      },
    },
    required: ['orderedTrackIds', 'overallNoteFa', 'overallNoteEn', 'transitions'],
  };

  app.post('/api/suggest-mix-order', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        tracks?: Array<{
          id?: string;
          fileName?: string;
          bpm?: number;
          keyNameEn?: string;
          camelotCode?: string;
          openKeyCode?: string;
          energyLevel?: number;
          durationSec?: number;
          detectedChords?: string[];
          mixPoints?: { mixInSec?: number; dropSec?: number; breakdownSec?: number; mixOutSec?: number };
        }>;
      };

      const rawTracks = Array.isArray(body.tracks) ? body.tracks : [];
      if (rawTracks.length < 8 || rawTracks.length > 10) {
        res.status(400).json({
          error: 'Select between 8 and 10 analyzed tracks for AI mix order suggestions.',
        });
        return;
      }

      const tracks = rawTracks.slice(0, 10).map((t) => ({
        id: String(t.id ?? '').slice(0, 80),
        name: String(t.fileName ?? 'track').slice(0, 120),
        bpm: Number(t.bpm) || 120,
        key: String(t.keyNameEn ?? 'C Major').slice(0, 40),
        camelot: String(t.camelotCode ?? '8B').slice(0, 8),
        openKey: String(t.openKeyCode ?? '1d').slice(0, 8),
        energy: Math.max(1, Math.min(10, Number(t.energyLevel) || 5)),
        durationSec: Math.max(1, Number(t.durationSec) || 180),
        chords: Array.isArray(t.detectedChords) ? t.detectedChords.slice(0, 10).map((c) => String(c).slice(0, 16)) : [],
        mixPoints: {
          mixInSec: Math.max(0, Number(t.mixPoints?.mixInSec) || 0),
          dropSec: Math.max(0, Number(t.mixPoints?.dropSec) || 0),
          breakdownSec: Math.max(0, Number(t.mixPoints?.breakdownSec) || 0),
          mixOutSec: Math.max(0, Number(t.mixPoints?.mixOutSec) || Math.max(0, (Number(t.durationSec) || 180) - 20)),
        },
      }));

      const validIds = new Set(tracks.map((t) => t.id));
      const trackById = new Map(tracks.map((t) => [t.id, t]));

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: [
          'You are an elite touring DJ & harmonic mixing director for Chordi (Mixed In Key style).',
          'Order ALL provided tracks into the best possible DJ set sequence considering:',
          '1) Harmonic compatibility on the Camelot wheel (same key, ±1 step, relative A<->B, occasional +2 energy boost).',
          '2) BPM proximity (smooth ramps, ±3–6 BPM preferred, or intentional half/double-time).',
          '3) Energy progression (warm-up -> build -> peak -> tasteful cool-down).',
          '4) Shared/compatible chord progressions between consecutive tracks.',
          '5) Exact cue points: pick optimal mixOutSec (on fromId) and mixInSec (on toId) grounded in each track’s mixPoints and durationSec.',
          'CRITICAL: Include EVERY input track ID EXACTLY ONCE in orderedTrackIds. Do NOT invent IDs.',
          'Return strictly valid JSON matching the schema. Write natural, concise Persian in *Fa fields.',
        ].join(' '),
        input: `Design the optimal DJ mix order and exact transition cue advice for these ${tracks.length} tracks:\n${JSON.stringify(tracks)}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: MIX_ORDER_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI mix planner returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        orderedTrackIds?: unknown[];
        overallNoteFa?: string;
        overallNoteEn?: string;
        transitions?: Array<Record<string, unknown>>;
      };

      const seen = new Set<string>();
      const orderedTrackIds: string[] = [];
      if (Array.isArray(parsed.orderedTrackIds)) {
        for (const idRaw of parsed.orderedTrackIds) {
          const id = String(idRaw ?? '');
          if (validIds.has(id) && !seen.has(id)) {
            seen.add(id);
            orderedTrackIds.push(id);
          }
        }
      }
      // Guarantee every input track appears even if the model omitted one
      for (const t of tracks) {
        if (!seen.has(t.id)) orderedTrackIds.push(t.id);
      }

      const transitions = Array.isArray(parsed.transitions)
        ? parsed.transitions
            .filter((tr) => tr && validIds.has(String(tr.fromId ?? '')) && validIds.has(String(tr.toId ?? '')))
            .map((tr) => {
              const fromTrack = trackById.get(String(tr.fromId));
              const toTrack = trackById.get(String(tr.toId));
              const maxOut = fromTrack ? fromTrack.durationSec : 300;
              const maxIn = toTrack ? toTrack.durationSec : 300;
              return {
                fromId: String(tr.fromId),
                toId: String(tr.toId),
                score: Math.max(0, Math.min(100, Math.round(Number(tr.score) || 75))),
                compatibilityLabelFa: String(tr.compatibilityLabelFa ?? 'هماهنگ').slice(0, 60),
                compatibilityLabelEn: String(tr.compatibilityLabelEn ?? 'Compatible').slice(0, 60),
                mixOutSec: Math.round(Math.max(0, Math.min(maxOut, Number(tr.mixOutSec) || fromTrack?.mixPoints.mixOutSec || 0)) * 10) / 10,
                mixInSec: Math.round(Math.max(0, Math.min(maxIn, Number(tr.mixInSec) || toTrack?.mixPoints.mixInSec || 0)) * 10) / 10,
                techniqueFa: String(tr.techniqueFa ?? '').slice(0, 260),
                techniqueEn: String(tr.techniqueEn ?? '').slice(0, 260),
                sharedChordsNoteFa: String(tr.sharedChordsNoteFa ?? '').slice(0, 200),
                sharedChordsNoteEn: String(tr.sharedChordsNoteEn ?? '').slice(0, 200),
              };
            })
        : [];

      res.json({
        suggestion: {
          orderedTrackIds,
          overallNoteFa: String(parsed.overallNoteFa ?? '').slice(0, 320),
          overallNoteEn: String(parsed.overallNoteEn ?? '').slice(0, 320),
          transitions,
          source: 'ai',
          model: 'gemini-helium',
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAuth = /PERMISSION_DENIED|API_KEY_INVALID|not configured/i.test(msg);
      const isQuota = /RESOURCE_EXHAUSTED|429/i.test(msg);
      const status = isAuth ? 403 : isQuota ? 429 : 500;
      res.status(status).json({ error: msg });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replaceAll(
            'await wsTransport.connect(handlers);',
            '/* HMR WebSocket disabled in preview proxy */ return;'
          )
          .replaceAll(
            'ws.send(JSON.stringify(data));',
            'if (ws?.readyState === 1) ws.send(JSON.stringify(data));'
          );
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Chordi server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Chordi server:', err);
  process.exit(1);
});
