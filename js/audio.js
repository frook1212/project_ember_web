// Procedural Web Audio SFX Synthesizer (zero external audio files needed, mobile-unlock safe)

class EmberAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type = "triangle", vol = 0.12, endFreq = null, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    }
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.1, lpFreq = 1200) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = lpFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  swing(heavy = false) {
    this.noise(heavy ? 0.16 : 0.09, heavy ? 0.14 : 0.08, heavy ? 700 : 1600);
    this.tone(heavy ? 180 : 320, heavy ? 0.14 : 0.08, "sawtooth", 0.06, heavy ? 70 : 140);
  }

  hit(crit = false) {
    this.noise(0.07, crit ? 0.16 : 0.1, crit ? 2200 : 1100);
    this.tone(crit ? 420 : 190, 0.09, "square", crit ? 0.12 : 0.08, 65);
  }

  parry() {
    this.tone(880, 0.22, "triangle", 0.16, 1320);
    this.tone(1320, 0.26, "sine", 0.12, 1760, 0.03);
  }

  roll() {
    this.noise(0.14, 0.08, 900);
    this.tone(240, 0.12, "sine", 0.06, 110);
  }

  cast(elem = "fire") {
    if (elem === "ice") {
      this.tone(760, 0.14, "sine", 0.1, 1180);
      this.noise(0.08, 0.06, 3200);
    } else if (elem === "shock") {
      this.tone(620, 0.12, "sawtooth", 0.09, 220);
      this.noise(0.09, 0.09, 2800);
    } else {
      this.noise(0.16, 0.12, 850);
      this.tone(260, 0.18, "sawtooth", 0.08, 95);
    }
  }

  note(sym) {
    const map = { "△": 523.25, "□": 659.25, "○": 783.99 };
    const f = map[sym] || 587.33;
    this.tone(f, 0.22, "triangle", 0.13, f * 1.01);
  }

  reaction() {
    this.tone(520, 0.18, "sawtooth", 0.12, 140);
    this.tone(980, 0.22, "triangle", 0.11, 1480, 0.04);
    this.noise(0.18, 0.14, 1500);
  }

  levelUp() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      this.tone(f, 0.22, "triangle", 0.11, f, idx * 0.07);
    });
  }

  hurt() {
    this.tone(150, 0.16, "sawtooth", 0.14, 55);
    this.noise(0.1, 0.12, 650);
  }

  uiClick() {
    this.tone(640, 0.05, "triangle", 0.07, 820);
  }
}

export const audio = new EmberAudio();
