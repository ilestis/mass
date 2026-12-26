/**
 * Minimal generative Web Audio soundscape for cosmic mergers and launches.
 * Muted by default; initializes lazily on user toggle.
 */
const PENTATONIC_HZ = [
  130.81, 146.83, 164.81, 196.0, 220.0,
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
];

export class CosmicAudio {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.master = null;
    this.droneOsc = null;
    this.droneGain = null;
    this.lastChimeTime = 0;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ensureContext();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      this.master.gain.setTargetAtTime(0.28, this.ctx.currentTime, 0.15);
    } else if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
    }
    return this.enabled;
  }

  ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;
    this.master.connect(this.ctx.destination);

    // Subtle warm cosmic sub-drone
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    filter.connect(this.master);

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.16;
    this.droneGain.connect(filter);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 65.41; // C2
    osc1.connect(this.droneGain);
    osc1.start();

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 98.0; // G2
    osc2.detune.value = 4;
    osc2.connect(this.droneGain);
    osc2.start();

    this.droneOsc = [osc1, osc2];
  }

  playLaunch(mass) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const idx = Math.max(
      0,
      Math.min(
        PENTATONIC_HZ.length - 1,
        Math.round(PENTATONIC_HZ.length - 1 - Math.log10(Math.max(1, mass)) * 3.2),
      ),
    );
    const freq = PENTATONIC_HZ[idx];

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.96, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.09);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playMerger(event) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Rate-limit chimes during dense accretion bursts
    if (now - this.lastChimeTime < 0.065) return;
    this.lastChimeTime = now;

    // Heavier mergers produce deeper, longer resonance
    const logMass = Math.log10(Math.max(0.5, event.mass));
    const idx = Math.max(
      0,
      Math.min(PENTATONIC_HZ.length - 1, Math.round(13 - logMass * 2.9)),
    );
    const baseFreq = PENTATONIC_HZ[idx];
    const duration = Math.min(2.2, 0.45 + logMass * 0.35);
    const amp = Math.min(0.26, 0.08 + Math.min(1, event.relSpeed * 0.08) * 0.14);

    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = event.evolvedTo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);

    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(baseFreq * 1.5, now);

    const hGain = this.ctx.createGain();
    hGain.gain.value = 0.25;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    harmonic.connect(hGain);
    hGain.connect(gain);
    gain.connect(this.master);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + duration + 0.05);
    harmonic.stop(now + duration + 0.05);
  }
}
