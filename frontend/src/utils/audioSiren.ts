/**
 * QuakeSense AI - Synthetic Acoustic Emergency Siren Engine
 * Uses the Web Audio API to generate authentic emergency attention tones,
 * evacuation wails, and P-wave early warning pulses with zero external audio assets.
 */

export type SirenPreset = "eas_dual_tone" | "evacuation_wail" | "p_wave_pulse" | "seismic_sub_bass";

class SyntheticEmergencyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private activeNodes: (AudioNode | number)[] = [];
  private currentPlaying: SirenPreset | null = null;
  private stopTimer: number | null = null;

  private initContext() {
    if (!this.ctx) {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioCtxClass();
      this.masterGain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public isPlaying(): boolean {
    return this.currentPlaying !== null;
  }

  public getCurrentPreset(): SirenPreset | null {
    return this.currentPlaying;
  }

  public stop() {
    if (this.stopTimer) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    if (this.masterGain && this.ctx) {
      // Smooth fade-out to prevent audio clicking
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, this.ctx.currentTime);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.08);
    }

    setTimeout(() => {
      this.activeNodes.forEach((node) => {
        if (typeof node === "number") {
          window.clearInterval(node);
        } else if ("stop" in node && typeof (node as any).stop === "function") {
          try {
            (node as any).stop();
          } catch (e) {
            // Already stopped
          }
        }
      });
      this.activeNodes = [];
      this.currentPlaying = null;
    }, 90);
  }

  public play(preset: SirenPreset, volume: number = 0.5, durationSec: number = 8) {
    this.stop();
    this.initContext();
    if (!this.ctx || !this.masterGain) return;

    this.currentPlaying = preset;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setValueAtTime(0.001, now);
    this.masterGain.gain.exponentialRampToValueAtTime(Math.max(0.01, Math.min(1.0, volume)), now + 0.06);

    switch (preset) {
      case "eas_dual_tone":
        this.playEASDualTone(now);
        break;
      case "evacuation_wail":
        this.playEvacuationWail(now);
        break;
      case "p_wave_pulse":
        this.playPWavePulse(now);
        break;
      case "seismic_sub_bass":
        this.playSeismicSubBass(now);
        break;
    }

    if (durationSec > 0) {
      this.stopTimer = window.setTimeout(() => {
        this.stop();
      }, durationSec * 1000);
    }
  }

  public setVolume(vol: number) {
    if (this.masterGain && this.ctx) {
      const clamped = Math.max(0.0, Math.min(1.0, vol));
      this.masterGain.gain.setValueAtTime(clamped, this.ctx.currentTime);
    }
  }

  /**
   * EAS Dual Tone: 853 Hz and 960 Hz simultaneously.
   * Standard for Emergency Alert System and civil radio/TV emergency broadcasts.
   */
  private playEASDualTone(now: number) {
    if (!this.ctx || !this.masterGain) return;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(853, now);

    osc2.type = "sine";
    osc2.frequency.setValueAtTime(960, now);

    const dualGain = this.ctx.createGain();
    dualGain.gain.setValueAtTime(0.45, now);

    osc1.connect(dualGain);
    osc2.connect(dualGain);
    dualGain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    this.activeNodes.push(osc1, osc2);
  }

  /**
   * Continuous rising & falling frequency wail: 500 Hz to 1200 Hz.
   */
  private playEvacuationWail(now: number) {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(550, now);

    // Filter to soften the harsh sawtooth edge
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1800, now);

    osc.connect(filter);
    filter.connect(this.masterGain);
    osc.start(now);
    this.activeNodes.push(osc);

    // Oscillate pitch every 1.5 seconds
    let rising = true;
    const interval = window.setInterval(() => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (rising) {
        osc.frequency.linearRampToValueAtTime(1150, t + 1.2);
      } else {
        osc.frequency.linearRampToValueAtTime(550, t + 1.2);
      }
      rising = !rising;
    }, 1300);

    this.activeNodes.push(interval);
  }

  /**
   * JMA / EEW style rapid warning beeps (1200 Hz pulse).
   */
  private playPWavePulse(now: number) {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1200, now);

    const pulseGain = this.ctx.createGain();
    pulseGain.gain.setValueAtTime(0.6, now);

    osc.connect(pulseGain);
    pulseGain.connect(this.masterGain);
    osc.start(now);
    this.activeNodes.push(osc);

    // Staccato pulses: 120ms on, 80ms mute
    let onState = true;
    const interval = window.setInterval(() => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      pulseGain.gain.setValueAtTime(onState ? 0.6 : 0.001, t);
      onState = !onState;
    }, 100);

    this.activeNodes.push(interval);
  }

  /**
   * Seismic Sub-Bass (45 Hz fundamental + 90 Hz harmonic) simulating deep crustal rumble.
   */
  private playSeismicSubBass(now: number) {
    if (!this.ctx || !this.masterGain) return;

    const subOsc = this.ctx.createOscillator();
    subOsc.type = "triangle";
    subOsc.frequency.setValueAtTime(45, now);

    const rumbleOsc = this.ctx.createOscillator();
    rumbleOsc.type = "sine";
    rumbleOsc.frequency.setValueAtTime(88, now);

    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.7, now);

    subOsc.connect(rumbleGain);
    rumbleOsc.connect(rumbleGain);
    rumbleGain.connect(this.masterGain);

    subOsc.start(now);
    rumbleOsc.start(now);
    this.activeNodes.push(subOsc, rumbleOsc);
  }
}

export const sirenEngine = new SyntheticEmergencyAudioEngine();
