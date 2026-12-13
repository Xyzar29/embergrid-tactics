// WebAudio sound effects, synthesised in code: no audio files, no network.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.1, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(t0);
  }

  select() { this.tone(660, 0.07, "triangle", 0.06); }
  moveStep() { this.tone(220 + Math.random() * 60, 0.06, "triangle", 0.045); }
  swing() { this.noise(0.12, 0.07); this.tone(320, 0.12, "sawtooth", 0.04, 120); }
  shoot() { this.noise(0.08, 0.1); this.tone(900, 0.14, "square", 0.05, 240); }
  hit() { this.noise(0.16, 0.16); this.tone(140, 0.18, "sawtooth", 0.1, 60); }
  crit() { this.hit(); this.tone(1180, 0.22, "triangle", 0.12, 1760, 0.03); }
  miss() { this.tone(520, 0.16, "sine", 0.07, 300); }
  nova() { this.noise(0.5, 0.22); this.tone(90, 0.55, "sawtooth", 0.16, 40); this.tone(440, 0.4, "triangle", 0.08, 110, 0.05); }
  heal() { this.tone(523, 0.18, "sine", 0.09); this.tone(659, 0.2, "sine", 0.09, null, 0.1); this.tone(784, 0.3, "sine", 0.1, null, 0.2); }
  shield() { this.tone(392, 0.2, "triangle", 0.1, 587); }
  death() { this.tone(300, 0.5, "sawtooth", 0.1, 55); this.noise(0.35, 0.12, 0.05); }
  turnChime(heroTurn) {
    if (heroTurn) { this.tone(659, 0.14, "triangle", 0.09); this.tone(880, 0.22, "triangle", 0.1, null, 0.11); }
    else { this.tone(196, 0.25, "triangle", 0.1); this.tone(147, 0.35, "triangle", 0.1, null, 0.13); }
  }
  victory() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, "triangle", 0.12, null, i * 0.15)); }
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.42, "triangle", 0.11, null, i * 0.19)); }
}
