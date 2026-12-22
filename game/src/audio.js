// Tiny WebAudio synth: engine hum, countdown beeps, pickups, boosts, fanfare.
// Everything is generated — no audio files, no network.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.engine = null; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const osc = this.ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 55;
    const sub = this.ctx.createOscillator(); sub.type = 'square'; sub.frequency.value = 28;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    osc.connect(filt); sub.connect(filt); filt.connect(gain); gain.connect(this.master);
    osc.start(); sub.start();
    this.engine = { osc, sub, filt, gain };
  }
  setEngine(speedRatio, boosting) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const f = 52 + Math.abs(speedRatio) * 165 + (boosting ? 42 : 0);
    this.engine.osc.frequency.setTargetAtTime(f, t, 0.05);
    this.engine.sub.frequency.setTargetAtTime(f / 2, t, 0.05);
    this.engine.filt.frequency.setTargetAtTime(380 + Math.abs(speedRatio) * 900, t, 0.08);
    this.engine.gain.gain.setTargetAtTime(this.muted ? 0 : 0.045 + Math.abs(speedRatio) * 0.05, t, 0.09);
  }
  tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  beep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.16); }
  pickup() { this.tone(660, 0.12, 'sine', 0.2); this.tone(990, 0.16, 'sine', 0.2, null, 0.08); }
  boost() { this.tone(240, 0.55, 'sawtooth', 0.14, 980); }
  spin() { this.tone(700, 0.5, 'triangle', 0.2, 140); }
  thud() { this.tone(90, 0.16, 'sine', 0.3, 45); }
  shield() { this.tone(520, 0.3, 'sine', 0.16, 780); }
  rocket() { this.tone(300, 0.4, 'sawtooth', 0.1, 1400); }
  lap() { this.tone(784, 0.14, 'square', 0.13); this.tone(1046, 0.22, 'square', 0.13, null, 0.13); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.22, null, i * 0.16)); }
  toggleMute() { this.muted = !this.muted; if (this.engine) this.setEngine(0, false); return this.muted; }
}
