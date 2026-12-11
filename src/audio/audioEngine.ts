import { midiAndCentsToHz } from '../theory/tuning.ts';
import type { InstrumentType, VoicedNote } from '../theory/types.ts';

interface ActiveVoice {
  stop: (fadeMs?: number) => void;
}

/**
 * Offline Web Audio Synthesizer for Piano & Acoustic Guitar
 * with sub-cent microtonal frequency accuracy (no external samples required).
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private activeVoices = new Set<ActiveVoice>();
  private volume = 0.78;
  private reverbMix = 0.24;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.22;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createStudioImpulse(this.ctx, 1.65, 2.8);

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = this.reverbMix;

      this.masterGain.connect(compressor);
      this.masterGain.connect(this.reverbSend);
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(compressor);
      compressor.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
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
        // Subtle warm room damping
        lp = lp * 0.58 + white * 0.42;
        data[i] = lp * env * 0.45;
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

  public stopAll(): void {
    this.activeVoices.forEach((v) => v.stop(30));
    this.activeVoices.clear();
  }

  public triggerNote(
    midi: number,
    centOffset = 0,
    instrument: InstrumentType = 'piano',
    velocity = 96,
    durationSec = 1.1,
    delaySec = 0
  ): void {
    if (typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const freq = midiAndCentsToHz(midi, centOffset);
    const velNorm = Math.max(0.1, Math.min(1, velocity / 127));
    const startTime = ctx.currentTime + Math.max(0, delaySec);

    if (instrument === 'guitar') {
      this.triggerKarplusGuitar(ctx, freq, velNorm, durationSec, startTime);
    } else {
      this.triggerPianoVoice(ctx, freq, velNorm, durationSec, startTime);
    }
  }

  public playChord(
    notes: Array<Pick<VoicedNote, 'midi' | 'centOffset'>>,
    instrument: InstrumentType = 'piano',
    velocity = 94,
    durationSec = 1.4
  ): void {
    const sorted = [...notes].sort((a, b) => a.midi + a.centOffset / 100 - (b.midi + b.centOffset / 100));
    sorted.forEach((n, idx) => {
      const strumDelay = instrument === 'guitar' ? idx * 0.024 : idx * 0.008;
      this.triggerNote(n.midi, n.centOffset, instrument, velocity, durationSec, strumDelay);
    });
  }

  private triggerPianoVoice(
    ctx: AudioContext,
    freq: number,
    velNorm: number,
    durationSec: number,
    startTime: number
  ): void {
    if (!this.masterGain) return;
    const voiceGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const brightness = 1600 + velNorm * 3800;
    filter.frequency.setValueAtTime(brightness, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.2), startTime + Math.max(0.45, durationSec));
    filter.Q.value = 0.7;

    // Multi-harmonic piano synthesis (fundamental + 2nd + 3rd + subtle detuned unison)
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0012, startTime);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3.003, startTime);

    const g1 = ctx.createGain();
    g1.gain.value = 0.72;
    const g2 = ctx.createGain();
    g2.gain.value = 0.28 * velNorm;
    const g3 = ctx.createGain();
    g3.gain.value = 0.11 * velNorm;

    // Hammer attack transient
    const hammerOsc = ctx.createOscillator();
    hammerOsc.type = 'sine';
    hammerOsc.frequency.setValueAtTime(Math.min(4800, freq * 5.2), startTime);
    const hammerGain = ctx.createGain();
    hammerGain.gain.setValueAtTime(0.14 * velNorm, startTime);
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.028);

    const peakGain = 0.24 * velNorm;
    const stopTime = startTime + durationSec + 0.35;

    voiceGain.gain.setValueAtTime(0.0001, startTime);
    voiceGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.006);
    voiceGain.gain.exponentialRampToValueAtTime(peakGain * 0.42, startTime + 0.22);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    osc1.connect(g1).connect(filter);
    osc2.connect(g2).connect(filter);
    osc3.connect(g3).connect(filter);
    hammerOsc.connect(hammerGain).connect(filter);
    filter.connect(voiceGain).connect(this.masterGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    hammerOsc.start(startTime);
    hammerOsc.stop(startTime + 0.035);

    osc1.stop(stopTime + 0.02);
    osc2.stop(stopTime + 0.02);
    osc3.stop(stopTime + 0.02);

    const voice: ActiveVoice = {
      stop: (fadeMs = 30) => {
        const now = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(now);
        voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), now);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeMs / 1000);
      },
    };
    this.activeVoices.add(voice);
    osc1.onended = () => this.activeVoices.delete(voice);
  }

  /**
   * Karplus-Strong fractional-delay waveguide synthesis for acoustic/nylon guitar
   * with sub-cent microtonal pitch accuracy and wooden body resonance EQ.
   */
  private triggerKarplusGuitar(
    ctx: AudioContext,
    freq: number,
    velNorm: number,
    durationSec: number,
    startTime: number
  ): void {
    if (!this.masterGain) return;
    const sr = ctx.sampleRate;
    const totalLen = Math.floor(sr * Math.max(0.6, durationSec + 0.4));
    const buffer = ctx.createBuffer(1, totalLen, sr);
    const out = buffer.getChannelData(0);

    const exactPeriod = sr / Math.max(45, Math.min(2000, freq));
    const intPeriod = Math.floor(exactPeriod);
    const frac = exactPeriod - intPeriod;

    // Pick-position comb-filtered excitation burst (gives nylon/acoustic warmth)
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

    // One-pole low-pass + fractional delay interpolation inside string loop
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

      // Fractional linear interpolation for exact microtonal cents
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

    // Acoustic guitar body resonance filter (~115 Hz wood air + warm lowpass)
    const bodyBoost = ctx.createBiquadFilter();
    bodyBoost.type = 'peaking';
    bodyBoost.frequency.value = 115;
    bodyBoost.Q.value = 1.6;
    bodyBoost.gain.value = 3.2;

    const voiceGain = ctx.createGain();
    const stopTime = startTime + durationSec + 0.35;
    voiceGain.gain.setValueAtTime(0.38 * velNorm, startTime);
    voiceGain.gain.setValueAtTime(0.34 * velNorm, startTime + durationSec * 0.7);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    src.connect(bodyBoost).connect(voiceGain).connect(this.masterGain);
    src.start(startTime);
    src.stop(stopTime + 0.02);

    const voice: ActiveVoice = {
      stop: (fadeMs = 30) => {
        const now = ctx.currentTime;
        voiceGain.gain.cancelScheduledValues(now);
        voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), now);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeMs / 1000);
      },
    };
    this.activeVoices.add(voice);
    src.onended = () => this.activeVoices.delete(voice);
  }
}

export const audioEngine = new StudioAudioEngine();
