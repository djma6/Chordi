import { CacheStorage, HttpStorage, Soundfont, SplendidGrandPiano, type Storage } from 'smplr';
import { midiAndCentsToHz } from '../theory/tuning.ts';
import type {
  AudioDriverMode,
  AudioSettings,
  InstrumentType,
  PianoVoiceMode,
  VoicedNote,
} from '../theory/types.ts';

/**
 * Curated multi-octave anchor pitches (MIDI 23..108) stored locally in /public/audio/splendid-piano/
 * across PPP, PP, MP, MF, and FF velocity layers for 100% offline acoustic grand piano playback.
 */
export const LOCAL_PIANO_ANCHOR_NOTES = [
  23, 29, 33, 38, 41, 45, 48, 50, 52, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79,
  81, 83, 86, 89, 91, 93, 96, 101, 105, 108,
];

interface ActiveFallbackVoice {
  stop: (fadeMs?: number) => void;
}

interface LiveHeldVoice {
  stop: (opts?: { time?: number }) => void;
}

function getSafeStorage(): Storage {
  if (typeof caches !== 'undefined') {
    try {
      return new CacheStorage('chordi-samples-v1');
    } catch {
      return HttpStorage;
    }
  }
  return HttpStorage;
}

/**
 * Offline Studio Audio Engine for Chordi:
 * - Acoustic Piano: Multi-velocity sampled Steinway Grand (SplendidGrandPiano)
 * - Acoustic Guitar: Sampled FluidR3_GM Acoustic Nylon Guitar SoundFont
 * - Real Sustain Pedal (CC64 / manual toggle) for live MIDI & Ableton keyboard playing
 * - Configurable Audio Interface / ASIO low-latency profile & output device routing (setSinkId)
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private pianoBus: GainNode | null = null;
  private guitarBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;

  private piano: ReturnType<typeof SplendidGrandPiano> | null = null;
  private pianoReady = false;
  private pianoLoadPromise: Promise<void> | null = null;

  private guitar: ReturnType<typeof Soundfont> | null = null;
  private guitarReady = false;
  private guitarLoadPromise: Promise<void> | null = null;

  private activeFallbackVoices = new Set<ActiveFallbackVoice>();
  private activeChordStops: Array<() => void> = [];
  private liveVoices = new Map<number, LiveHeldVoice>();
  private physicallyHeldNotes = new Set<number>();
  private sustainedNotes = new Set<number>();
  private sustainPedalDown = false;

  private volume = 0.8;
  private reverbMix = 0.28;
  private pianoVoice: PianoVoiceMode = 'grand';
  private currentDriverMode: AudioDriverMode = 'web-low-latency';
  private currentBufferSize: AudioSettings['bufferSize'] = 128;
  private currentSampleRate: AudioSettings['sampleRate'] = 48000;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      const latencyHint: AudioContextLatencyCategory | number =
        this.currentDriverMode === 'asio-desktop' || this.currentDriverMode === 'wasapi-exclusive'
          ? Math.max(0.002, this.currentBufferSize / this.currentSampleRate)
          : 'interactive';

      try {
        this.ctx = new AudioCtx({
          latencyHint,
          sampleRate: this.currentSampleRate,
        });
      } catch {
        this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      }

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 16;
      compressor.ratio.value = 3.0;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.26;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.pianoBus = this.ctx.createGain();
      this.pianoBus.gain.value = 1.0;

      const pianoWarmth = this.ctx.createBiquadFilter();
      pianoWarmth.type = 'lowshelf';
      pianoWarmth.frequency.value = 210;
      pianoWarmth.gain.value = 2.0;

      this.guitarBus = this.ctx.createGain();
      this.guitarBus.gain.value = 0.95;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createStudioImpulse(this.ctx, 2.2, 2.5);

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = this.reverbMix;

      this.pianoBus.connect(pianoWarmth);
      pianoWarmth.connect(this.masterGain);
      this.guitarBus.connect(this.masterGain);

      this.masterGain.connect(compressor);
      this.masterGain.connect(this.reverbSend);
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.initSamplers(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private initSamplers(ctx: AudioContext): void {
    const storage = getSafeStorage();

    if (!this.piano && this.pianoBus) {
      const pianoInst = new SplendidGrandPiano(ctx, {
        baseUrl: '/audio/splendid-piano',
        formats: ['ogg', 'm4a'],
        storage,
        notesToLoad: {
          notes: LOCAL_PIANO_ANCHOR_NOTES,
          velocityRange: [1, 127],
        },
        decayTime: 1.65,
        volume: 114,
        destination: this.pianoBus,
      });
      this.piano = pianoInst;
      this.pianoLoadPromise = pianoInst.load
        .then(() => {
          this.pianoReady = true;
        })
        .catch((err) => {
          console.warn('SplendidGrandPiano sample load warning:', err);
        });
    }

    if (!this.guitar && this.guitarBus) {
      const guitarInst = new Soundfont(ctx, {
        instrumentUrl: '/audio/guitar/acoustic_guitar_nylon-mp3.js',
        loadLoopData: false,
        storage,
        extraGain: 1.35,
        volume: 110,
        destination: this.guitarBus,
      });
      this.guitar = guitarInst;
      this.guitarLoadPromise = guitarInst.load
        .then(() => {
          this.guitarReady = true;
        })
        .catch((err) => {
          console.warn('Acoustic Guitar SoundFont load warning:', err);
        });
    }
  }

  public warmup(): void {
    if (typeof window === 'undefined') return;
    this.ensureContext();
  }

  public isPianoSampleBankReady(): boolean {
    return this.pianoReady;
  }

  public isGuitarSampleBankReady(): boolean {
    return this.guitarReady;
  }

  public setPianoVoice(voice: PianoVoiceMode): void {
    if (this.pianoVoice === voice) return;
    this.stopAll();
    this.pianoVoice = voice;
  }

  public getPianoVoice(): PianoVoiceMode {
    return this.pianoVoice;
  }

  /**
   * Reconfigures audio latency profile / buffer / sample rate metadata.
   * For Web Audio sinks, calculates theoretical buffer latency & recreates context if needed.
   */
  public async configureLatencyProfile(
    driverMode: AudioDriverMode,
    bufferSize: AudioSettings['bufferSize'],
    sampleRate: AudioSettings['sampleRate']
  ): Promise<void> {
    this.currentDriverMode = driverMode;
    this.currentBufferSize = bufferSize;
    this.currentSampleRate = sampleRate;

    if (typeof window === 'undefined') return;
    if (this.ctx) {
      // If sample rate changed, cleanly rebuild context
      const rateChanged = Math.abs(this.ctx.sampleRate - sampleRate) > 100;
      if (rateChanged) {
        try {
          this.stopAll();
          await this.ctx.close();
        } catch {
          // Ignore close errors
        }
        this.ctx = null;
        this.piano = null;
        this.guitar = null;
        this.pianoReady = false;
        this.guitarReady = false;
        this.pianoLoadPromise = null;
        this.guitarLoadPromise = null;
        this.ensureContext();
      }
    }
  }

  public async setAudioOutputDevice(deviceId: string): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const ctx = this.ensureContext() as AudioContext & {
      setSinkId?: (id: string) => Promise<void>;
    };
    if (typeof ctx.setSinkId === 'function') {
      try {
        await ctx.setSinkId(deviceId === 'default' ? '' : deviceId);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  public getLatencyInfo(): {
    baseLatencyMs: number;
    outputLatencyMs: number;
    bufferLatencyMs: number;
    sampleRate: number;
    supportsSinkId: boolean;
  } {
    const bufferLatencyMs = Math.round((this.currentBufferSize / this.currentSampleRate) * 1000 * 10) / 10;
    if (!this.ctx) {
      return {
        baseLatencyMs: bufferLatencyMs,
        outputLatencyMs: bufferLatencyMs,
        bufferLatencyMs,
        sampleRate: this.currentSampleRate,
        supportsSinkId: false,
      };
    }
    const ext = this.ctx as AudioContext & {
      outputLatency?: number;
      setSinkId?: (id: string) => Promise<void>;
    };
    return {
      baseLatencyMs: Math.round((this.ctx.baseLatency ?? 0) * 1000 * 10) / 10,
      outputLatencyMs: Math.round((ext.outputLatency ?? this.ctx.baseLatency ?? 0) * 1000 * 10) / 10,
      bufferLatencyMs,
      sampleRate: this.ctx.sampleRate,
      supportsSinkId: typeof ext.setSinkId === 'function',
    };
  }

  private createStudioImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.64 + white * 0.36;
        data[i] = lp * env * 0.42;
      }
    }
    return impulse;
  }

  public setMasterVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public setReverbMix(val: number): void {
    this.reverbMix = Math.max(0, Math.min(0.65, val));
    if (this.reverbSend && this.ctx) {
      this.reverbSend.gain.setTargetAtTime(this.reverbMix, this.ctx.currentTime, 0.02);
    }
  }

  /**
   * Real damper/sustain pedal control.
   * When pedal releases, any notes no longer physically held fade out naturally.
   */
  public setSustainPedal(isDown: boolean): void {
    this.sustainPedalDown = isDown;
    if (!isDown) {
      const toRelease = Array.from(this.sustainedNotes);
      this.sustainedNotes.clear();
      toRelease.forEach((midi) => {
        if (!this.physicallyHeldNotes.has(midi)) {
          this.stopLiveVoice(midi);
        }
      });
    }
  }

  public isSustainPedalDown(): boolean {
    return this.sustainPedalDown;
  }

  private stopLiveVoice(midi: number): void {
    const voice = this.liveVoices.get(midi);
    if (voice) {
      try {
        voice.stop({ time: this.ctx?.currentTime });
      } catch {
        // Ignore already-ended voices
      }
      this.liveVoices.delete(midi);
    }
  }

  /** Live MIDI / Computer-keyboard Note On honoring sustain pedal */
  public noteOn(
    midi: number,
    centOffset = 0,
    instrument: InstrumentType = 'piano',
    velocity = 96
  ): void {
    if (typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    const clampedMidi = Math.max(21, Math.min(108, Math.round(midi)));
    const clampedVel = Math.max(20, Math.min(127, Math.round(velocity)));

    this.physicallyHeldNotes.add(clampedMidi);
    this.sustainedNotes.delete(clampedMidi);
    this.stopLiveVoice(clampedMidi);

    const holdDur = this.sustainPedalDown ? 6.5 : 4.2;

    if (instrument === 'guitar') {
      if (this.guitar && this.guitarReady) {
        try {
          const stopFn = this.guitar.start({
            note: clampedMidi,
            velocity: clampedVel,
            detune: centOffset,
            duration: holdDur,
            time: ctx.currentTime,
            ampRelease: 0.9,
          });
          if (typeof stopFn === 'function') {
            this.liveVoices.set(clampedMidi, { stop: () => stopFn() });
          }
        } catch {
          const stopFb = this.triggerKarplusGuitar(
            ctx,
            midiAndCentsToHz(clampedMidi, centOffset),
            clampedVel / 127,
            holdDur,
            ctx.currentTime
          );
          this.liveVoices.set(clampedMidi, { stop: stopFb });
        }
      } else {
        const stopFb = this.triggerKarplusGuitar(
          ctx,
          midiAndCentsToHz(clampedMidi, centOffset),
          clampedVel / 127,
          holdDur,
          ctx.currentTime
        );
        this.liveVoices.set(clampedMidi, { stop: stopFb });
      }
      return;
    }

    // Route non-grand piano voices through dedicated expressive engines
    if (this.pianoVoice !== 'grand') {
      const stopCustom = this.triggerPianoVoice(
        ctx,
        this.pianoVoice,
        midiAndCentsToHz(clampedMidi, centOffset),
        clampedVel / 127,
        this.pianoVoice === 'pad_infinite' ? null : holdDur,
        ctx.currentTime
      );
      this.liveVoices.set(clampedMidi, { stop: stopCustom });
      return;
    }

    if (this.piano && this.pianoReady) {
      try {
        const stopFn = this.piano.start({
          note: clampedMidi,
          velocity: clampedVel,
          detune: centOffset,
          duration: holdDur,
          time: ctx.currentTime,
          ampRelease: this.sustainPedalDown ? 2.4 : 0.42,
        });
        if (typeof stopFn === 'function') {
          this.liveVoices.set(clampedMidi, { stop: () => stopFn() });
        }
        return;
      } catch (err) {
        console.warn('Piano sample noteOn fallback:', err);
      }
    }

    // Immediate warm harmonic piano fallback so there is NEVER silence while samples load
    const stopFb = this.triggerWarmPianoFallback(
      ctx,
      midiAndCentsToHz(clampedMidi, centOffset),
      clampedVel / 127,
      holdDur,
      ctx.currentTime
    );
    this.liveVoices.set(clampedMidi, { stop: stopFb });
  }

  /** Live MIDI / Computer-keyboard Note Off honoring sustain pedal */
  public noteOff(midi: number): void {
    const clampedMidi = Math.max(21, Math.min(108, Math.round(midi)));
    this.physicallyHeldNotes.delete(clampedMidi);
    if (this.sustainPedalDown) {
      this.sustainedNotes.add(clampedMidi);
      return;
    }
    this.stopLiveVoice(clampedMidi);
  }

  /** Subtle positive chime when the user nails a chord in Practice Arena */
  public playSuccessChime(): void {
    if (typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const freqs = [880, 1108.73];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      g.gain.setValueAtTime(0.0001, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.055 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.24);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.26);
    });
  }

  public stopActiveChord(): void {
    const stops = this.activeChordStops;
    this.activeChordStops = [];
    for (const stop of stops) {
      try {
        stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
  }

  public stopAll(): void {
    this.stopActiveChord();
    this.physicallyHeldNotes.clear();
    this.sustainedNotes.clear();
    this.liveVoices.clear();
    this.piano?.stop();
    this.guitar?.stop();
    this.activeFallbackVoices.forEach((v) => v.stop(30));
    this.activeFallbackVoices.clear();
  }

  public triggerNote(
    midi: number,
    centOffset = 0,
    instrument: InstrumentType = 'piano',
    velocity = 92,
    durationSec = 1.45,
    delaySec = 0
  ): void {
    if (typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    const clampedMidi = Math.max(21, Math.min(108, Math.round(midi)));
    const clampedVel = Math.max(18, Math.min(127, Math.round(velocity)));

    if (instrument === 'guitar') {
      if (this.guitar && this.guitarReady) {
        const startTime = ctx.currentTime + Math.max(0, delaySec);
        this.guitar.start({
          note: clampedMidi,
          velocity: clampedVel,
          detune: centOffset,
          duration: Math.max(0.75, durationSec),
          time: startTime,
          ampRelease: 0.9,
        });
      } else {
        const freq = midiAndCentsToHz(clampedMidi, centOffset);
        this.triggerKarplusGuitar(ctx, freq, clampedVel / 127, durationSec, ctx.currentTime + Math.max(0, delaySec));
      }
      return;
    }

    const startTime = ctx.currentTime + Math.max(0, delaySec);
    if (this.pianoVoice !== 'grand') {
      const dur = this.pianoVoice === 'pad_infinite' ? Math.max(2.6, durationSec * 1.45) : durationSec;
      this.triggerPianoVoice(
        ctx,
        this.pianoVoice,
        midiAndCentsToHz(clampedMidi, centOffset),
        clampedVel / 127,
        dur,
        startTime
      );
      return;
    }

    if (this.piano && this.pianoReady) {
      try {
        const naturalSustain = Math.max(1.05, this.sustainPedalDown ? durationSec * 1.65 : durationSec);
        this.piano.start({
          note: clampedMidi,
          velocity: clampedVel,
          detune: centOffset,
          duration: naturalSustain,
          time: startTime,
          ampRelease: this.sustainPedalDown ? 2.4 : 1.65,
        });
        return;
      } catch {
        // Fall through to instant fallback
      }
    }
    this.triggerWarmPianoFallback(
      ctx,
      midiAndCentsToHz(clampedMidi, centOffset),
      clampedVel / 127,
      Math.max(0.85, durationSec),
      startTime
    );
  }

  public playChord(
    notes: Array<Pick<VoicedNote, 'midi' | 'centOffset'>>,
    instrument: InstrumentType = 'piano',
    velocity = 92,
    durationSec = 1.8
  ): void {
    if (typeof window === 'undefined' || notes.length === 0) return;
    const ctx = this.ensureContext();
    // Immediately cut off any previously triggered chord so chords never overlap or muddy
    this.stopActiveChord();

    const sorted = [...notes].sort(
      (a, b) => a.midi + a.centOffset / 100 - (b.midi + b.centOffset / 100)
    );

    const newStops: Array<() => void> = [];

    const dispatchChord = () => {
      const baseTime = ctx.currentTime + 0.01;

      if (instrument === 'guitar') {
        sorted.forEach((n, idx) => {
          const strumDelay = idx * 0.024;
          const clampedMidi = Math.max(28, Math.min(96, Math.round(n.midi)));
          const vel = Math.max(45, Math.min(120, Math.round(velocity - (idx === 0 ? 0 : idx * 2))));
          if (this.guitar && this.guitarReady) {
            const stopFn = this.guitar.start({
              note: clampedMidi,
              velocity: vel,
              detune: n.centOffset,
              duration: Math.max(1.0, durationSec),
              time: baseTime + strumDelay,
              ampRelease: 0.95,
            });
            if (typeof stopFn === 'function') {
              newStops.push(() => stopFn(ctx.currentTime));
            }
          } else {
            const freq = midiAndCentsToHz(clampedMidi, n.centOffset);
            this.triggerKarplusGuitar(ctx, freq, vel / 127, durationSec, baseTime + strumDelay);
          }
        });
        this.activeChordStops = newStops;
        return;
      }

      sorted.forEach((n, idx) => {
        const clampedMidi = Math.max(21, Math.min(108, Math.round(n.midi)));
        const isBass = idx === 0;
        const isTop = idx === sorted.length - 1;
        const velocityOffset = isBass ? 4 : isTop ? 2 : -4;
        const voicedVelocity = Math.max(30, Math.min(122, Math.round(velocity + velocityOffset)));
        const microTiming = idx * 0.007;
        const noteSustain = isBass ? Math.max(1.5, durationSec * 1.2) : Math.max(1.2, durationSec);

        if (this.pianoVoice !== 'grand') {
          const customDur =
            this.pianoVoice === 'pad_infinite'
              ? Math.max(3.2, noteSustain * 1.6)
              : this.pianoVoice === 'electric_warm'
              ? Math.max(1.8, noteSustain * 1.15)
              : noteSustain;
          const stopCustom = this.triggerPianoVoice(
            ctx,
            this.pianoVoice,
            midiAndCentsToHz(clampedMidi, n.centOffset),
            voicedVelocity / 127,
            customDur,
            baseTime + microTiming
          );
          if (typeof stopCustom === 'function') {
            newStops.push(() => stopCustom({ time: ctx.currentTime }));
          }
        } else if (this.piano && this.pianoReady) {
          const stopFn = this.piano.start({
            note: clampedMidi,
            velocity: voicedVelocity,
            detune: n.centOffset,
            duration: this.sustainPedalDown ? noteSustain * 1.6 : noteSustain,
            time: baseTime + microTiming,
            ampRelease: this.sustainPedalDown ? 2.5 : 1.75,
          });
          if (typeof stopFn === 'function') {
            newStops.push(() => stopFn(ctx.currentTime));
          }
        } else {
          const stopFb = this.triggerWarmPianoFallback(
            ctx,
            midiAndCentsToHz(clampedMidi, n.centOffset),
            voicedVelocity / 127,
            noteSustain,
            baseTime + microTiming
          );
          if (typeof stopFb === 'function') {
            newStops.push(() => stopFb({ time: ctx.currentTime }));
          }
        }
      });
      this.activeChordStops = newStops;
    };

    dispatchChord();
  }

  /**
   * Zero-latency warm acoustic-style piano fallback used only during initial sample download
   * (or if sample decoding is unavailable), so keyboard presses ALWAYS respond immediately.
   */
  private triggerWarmPianoFallback(
    ctx: AudioContext,
    freq: number,
    velNorm: number,
    durationSec: number,
    startTime: number
  ): (opts?: { time?: number }) => void {
    const dest = this.pianoBus ?? this.masterGain ?? ctx.destination;
    const outGain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(5800, freq * (4.5 + velNorm * 5)), startTime);
    lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.8), startTime + Math.min(1.6, durationSec));
    lp.Q.value = 0.7;

    const partials: Array<{ mult: number; type: OscillatorType; gain: number }> = [
      { mult: 1, type: 'triangle', gain: 0.55 },
      { mult: 2, type: 'sine', gain: 0.24 },
      { mult: 3, type: 'sine', gain: 0.1 },
      { mult: 4, type: 'sine', gain: 0.04 },
    ];

    const peak = Math.max(0.05, Math.min(0.42, velNorm * 0.34));
    const stopTime = startTime + Math.max(0.4, durationSec + 0.35);

    outGain.gain.setValueAtTime(0.0001, startTime);
    outGain.gain.linearRampToValueAtTime(peak, startTime + 0.008);
    outGain.gain.exponentialRampToValueAtTime(peak * 0.42, startTime + 0.28);
    outGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    lp.connect(outGain);
    outGain.connect(dest);

    const oscs: OscillatorNode[] = partials.map((p) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(freq * p.mult, startTime);
      g.gain.value = p.gain;
      osc.connect(g).connect(lp);
      osc.start(startTime);
      osc.stop(stopTime + 0.05);
      return osc;
    });

    const stopFn = (opts?: { time?: number }) => {
      const now = opts?.time ?? ctx.currentTime;
      const release = this.sustainPedalDown ? 0.85 : 0.18;
      try {
        outGain.gain.cancelScheduledValues(now);
        outGain.gain.setValueAtTime(Math.max(0.0001, outGain.gain.value), now);
        outGain.gain.exponentialRampToValueAtTime(0.0001, now + release);
        oscs.forEach((osc) => {
          try {
            osc.stop(now + release + 0.03);
          } catch {
            // Already stopped
          }
        });
      } catch {
        // Ignore
      }
    };

    const voice: ActiveFallbackVoice = {
      stop: () => stopFn(),
    };
    this.activeFallbackVoices.add(voice);
    oscs[0].onended = () => {
      this.activeFallbackVoices.delete(voice);
      try {
        lp.disconnect();
        outGain.disconnect();
      } catch {
        // Ignore
      }
    };
    return stopFn;
  }

  /**
   * Custom Expressive Piano Sound Engines:
   * - 'plucked': Crisp plucked felt/harpsichord piano attack with fast harmonic decay
   * - 'electric_warm': Warm vintage Rhodes/organ drawbar hybrid with subtle rotary warmth
   * - 'pad_infinite': Lush detuned sustained synth pad (holds indefinitely until noteOff / Stop)
   */
  private triggerPianoVoice(
    ctx: AudioContext,
    voiceMode: Exclude<PianoVoiceMode, 'grand'>,
    freq: number,
    velNorm: number,
    durationSec: number | null,
    startTime: number
  ): (opts?: { time?: number }) => void {
    const dest = this.pianoBus ?? this.masterGain ?? ctx.destination;
    const outGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';

    const oscs: OscillatorNode[] = [];
    const lfos: OscillatorNode[] = [];
    let released = false;

    if (voiceMode === 'plucked') {
      const peak = Math.max(0.06, Math.min(0.45, velNorm * 0.36));
      const dur = Math.max(0.45, durationSec ?? 1.2);
      filter.frequency.setValueAtTime(Math.min(7200, freq * 8.5), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.5), startTime + Math.min(0.65, dur));
      filter.Q.value = 1.6;

      outGain.gain.setValueAtTime(0.0001, startTime);
      outGain.gain.linearRampToValueAtTime(peak, startTime + 0.003);
      outGain.gain.exponentialRampToValueAtTime(peak * 0.22, startTime + 0.14);
      outGain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.18);

      const spec: Array<{ type: OscillatorType; mult: number; detune: number; g: number }> = [
        { type: 'sawtooth', mult: 1, detune: -3, g: 0.34 },
        { type: 'triangle', mult: 1, detune: 3, g: 0.45 },
        { type: 'triangle', mult: 2, detune: 0, g: 0.24 },
      ];
      spec.forEach((p) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = p.type;
        osc.frequency.setValueAtTime(freq * p.mult, startTime);
        osc.detune.value = p.detune;
        g.gain.value = p.g;
        osc.connect(g).connect(filter);
        osc.start(startTime);
        osc.stop(startTime + dur + 0.25);
        oscs.push(osc);
      });
    } else if (voiceMode === 'electric_warm') {
      // Warm organ-like vintage electric piano (drawbar harmonics + gentle tremolo)
      const peak = Math.max(0.06, Math.min(0.36, velNorm * 0.28));
      const dur = durationSec;
      filter.frequency.setValueAtTime(Math.min(2800, Math.max(900, freq * 4.2)), startTime);
      filter.Q.value = 0.7;

      const tremoloGain = ctx.createGain();
      tremoloGain.gain.value = 1.0;
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 4.6;
      lfoDepth.gain.value = 0.12;
      lfo.connect(lfoDepth).connect(tremoloGain.gain);
      lfo.start(startTime);
      lfos.push(lfo);

      outGain.gain.setValueAtTime(0.0001, startTime);
      outGain.gain.linearRampToValueAtTime(peak, startTime + 0.018);
      outGain.gain.exponentialRampToValueAtTime(peak * 0.82, startTime + 0.18);
      if (dur !== null) {
        outGain.gain.setValueAtTime(peak * 0.78, startTime + Math.max(0.22, dur * 0.78));
        outGain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.35);
      }

      const drawbars: Array<{ type: OscillatorType; mult: number; detune: number; g: number }> = [
        { type: 'sine', mult: 0.5, detune: 0, g: 0.18 },
        { type: 'sine', mult: 1, detune: -2, g: 0.52 },
        { type: 'triangle', mult: 1, detune: 2, g: 0.22 },
        { type: 'sine', mult: 2, detune: 0, g: 0.2 },
        { type: 'sine', mult: 3, detune: 0, g: 0.08 },
      ];
      drawbars.forEach((d) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = d.type;
        osc.frequency.setValueAtTime(freq * d.mult, startTime);
        osc.detune.value = d.detune;
        g.gain.value = d.g;
        osc.connect(g).connect(filter);
        osc.start(startTime);
        if (dur !== null) osc.stop(startTime + dur + 0.42);
        oscs.push(osc);
      });
      if (dur !== null) lfo.stop(startTime + dur + 0.42);
      filter.connect(tremoloGain).connect(outGain).connect(dest);
    } else {
      // 'pad_infinite': lush warm sustained synth pad that holds smoothly indefinitely until released
      const peak = Math.max(0.05, Math.min(0.28, velNorm * 0.22));
      const dur = durationSec;
      filter.frequency.setValueAtTime(Math.min(1800, Math.max(620, freq * 2.8)), startTime);
      filter.Q.value = 0.9;

      // Slow warm filter breathing LFO
      const flfo = ctx.createOscillator();
      const flfoDepth = ctx.createGain();
      flfo.type = 'sine';
      flfo.frequency.value = 0.28;
      flfoDepth.gain.value = 180;
      flfo.connect(flfoDepth).connect(filter.frequency);
      flfo.start(startTime);
      lfos.push(flfo);

      outGain.gain.setValueAtTime(0.0001, startTime);
      outGain.gain.linearRampToValueAtTime(peak, startTime + 0.16);
      if (dur !== null) {
        outGain.gain.setValueAtTime(peak * 0.94, startTime + Math.max(0.25, dur));
        outGain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 1.15);
      }

      const layers: Array<{ type: OscillatorType; mult: number; detune: number; g: number }> = [
        { type: 'sawtooth', mult: 1, detune: -9, g: 0.2 },
        { type: 'sawtooth', mult: 1, detune: 9, g: 0.2 },
        { type: 'triangle', mult: 1, detune: 0, g: 0.34 },
        { type: 'sine', mult: 0.5, detune: 0, g: 0.22 },
      ];
      layers.forEach((l) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = l.type;
        osc.frequency.setValueAtTime(freq * l.mult, startTime);
        osc.detune.value = l.detune;
        g.gain.value = l.g;
        osc.connect(g).connect(filter);
        osc.start(startTime);
        if (dur !== null) osc.stop(startTime + dur + 1.25);
        oscs.push(osc);
      });
      if (dur !== null) flfo.stop(startTime + dur + 1.25);
    }

    if (voiceMode !== 'electric_warm') {
      filter.connect(outGain).connect(dest);
    }

    const releaseSec = voiceMode === 'pad_infinite' ? 1.05 : voiceMode === 'electric_warm' ? 0.32 : 0.18;

    const stopFn = (opts?: { time?: number }) => {
      if (released) return;
      released = true;
      const now = opts?.time ?? ctx.currentTime;
      try {
        outGain.gain.cancelScheduledValues(now);
        outGain.gain.setValueAtTime(Math.max(0.0001, outGain.gain.value), now);
        outGain.gain.exponentialRampToValueAtTime(0.0001, now + releaseSec);
        oscs.forEach((o) => {
          try {
            o.stop(now + releaseSec + 0.05);
          } catch {
            // Already ended
          }
        });
        lfos.forEach((o) => {
          try {
            o.stop(now + releaseSec + 0.05);
          } catch {
            // Already ended
          }
        });
      } catch {
        // Ignore
      }
    };

    const voice: ActiveFallbackVoice = {
      stop: (fadeMs = 40) => {
        if (released) return;
        released = true;
        const now = ctx.currentTime;
        const sec = Math.max(0.025, fadeMs / 1000);
        try {
          outGain.gain.cancelScheduledValues(now);
          outGain.gain.setValueAtTime(Math.max(0.0001, outGain.gain.value), now);
          outGain.gain.exponentialRampToValueAtTime(0.0001, now + sec);
          oscs.forEach((o) => {
            try {
              o.stop(now + sec + 0.03);
            } catch {
              // Ignore
            }
          });
          lfos.forEach((o) => {
            try {
              o.stop(now + sec + 0.03);
            } catch {
              // Ignore
            }
          });
        } catch {
          // Ignore
        }
      },
    };
    this.activeFallbackVoices.add(voice);
    oscs[0].onended = () => {
      this.activeFallbackVoices.delete(voice);
      try {
        filter.disconnect();
        outGain.disconnect();
      } catch {
        // Ignore
      }
    };
    return stopFn;
  }

  private triggerKarplusGuitar(
    ctx: AudioContext,
    freq: number,
    velNorm: number,
    durationSec: number,
    startTime: number
  ): (opts?: { time?: number }) => void {
    if (!this.guitarBus) return () => {};
    const sr = ctx.sampleRate;
    const totalLen = Math.floor(sr * Math.max(0.7, durationSec + 0.45));
    const buffer = ctx.createBuffer(1, totalLen, sr);
    const out = buffer.getChannelData(0);

    const exactPeriod = sr / Math.max(45, Math.min(2000, freq));
    const intPeriod = Math.floor(exactPeriod);
    const frac = exactPeriod - intPeriod;

    const delayLine = new Float32Array(intPeriod + 2);
    const pickPos = Math.max(2, Math.floor(intPeriod * 0.18));
    const noise = new Float32Array(intPeriod + 2);
    for (let i = 0; i < noise.length; i++) {
      noise[i] = Math.random() * 2 - 1;
    }
    for (let i = 0; i < delayLine.length; i++) {
      const comb = i >= pickPos ? noise[i] - 0.55 * noise[i - pickPos] : noise[i];
      delayLine[i] = comb * velNorm;
    }

    const damping = 0.994 - Math.min(0.006, (freq / 3000) * 0.004);
    const brightness = 0.42 + velNorm * 0.16;
    let ptr = 0;
    let prevSample = 0;

    for (let i = 0; i < totalLen; i++) {
      const nextPtr = (ptr + 1) % intPeriod;
      const nextNextPtr = (ptr + 2) % intPeriod;
      const s0 = delayLine[ptr];
      const s1 = delayLine[nextPtr];
      const s2 = delayLine[nextNextPtr];

      const interp0 = s0 * (1 - frac) + s1 * frac;
      const interp1 = s1 * (1 - frac) + s2 * frac;
      const filtered = damping * (brightness * interp0 + (1 - brightness) * interp1);
      prevSample = prevSample * 0.12 + filtered * 0.88;

      out[i] = prevSample;
      delayLine[ptr] = prevSample;
      ptr = nextPtr;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const bodyBoost = ctx.createBiquadFilter();
    bodyBoost.type = 'peaking';
    bodyBoost.frequency.value = 115;
    bodyBoost.Q.value = 1.6;
    bodyBoost.gain.value = 3.2;

    const voiceGain = ctx.createGain();
    const stopTime = startTime + durationSec + 0.35;
    voiceGain.gain.setValueAtTime(0.36 * velNorm, startTime);
    voiceGain.gain.setValueAtTime(0.32 * velNorm, startTime + durationSec * 0.7);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    src.connect(bodyBoost).connect(voiceGain).connect(this.guitarBus);
    src.start(startTime);
    src.stop(stopTime + 0.02);

    const stopFn = (opts?: { time?: number }) => {
      const now = opts?.time ?? ctx.currentTime;
      const fadeSec = this.sustainPedalDown ? 0.5 : 0.12;
      try {
        voiceGain.gain.cancelScheduledValues(now);
        voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), now);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        src.stop(now + fadeSec + 0.02);
      } catch {
        // Ignore
      }
    };

    const voice: ActiveFallbackVoice = {
      stop: (fadeMs = 30) => {
        const now = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(now);
        voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), now);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeMs / 1000);
      },
    };
    this.activeFallbackVoices.add(voice);
    src.onended = () => this.activeFallbackVoices.delete(voice);
    return stopFn;
  }
}

export const audioEngine = new StudioAudioEngine();
