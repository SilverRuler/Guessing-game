class SoundFX {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.08, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  tick(urgent = false) {
    this.tone(urgent ? 980 : 640, urgent ? 0.09 : 0.05, 'triangle', urgent ? 0.09 : 0.04);
  }

  warning() {
    this.tone(520, 0.14, 'sawtooth', 0.07, 0);
    this.tone(740, 0.18, 'sawtooth', 0.08, 0.16);
  }

  lockIn() {
    this.tone(587.3, 0.09, 'sine', 0.09, 0);
    this.tone(880, 0.16, 'sine', 0.1, 0.08);
  }

  collision() {
    this.tone(240, 0.22, 'sawtooth', 0.09, 0);
    this.tone(180, 0.35, 'sawtooth', 0.09, 0.18);
  }

  eliminated() {
    this.tone(330, 0.15, 'square', 0.07, 0);
    this.tone(220, 0.28, 'square', 0.08, 0.14);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => this.tone(f, 0.22, 'triangle', 0.11, idx * 0.09));
  }
}

export const sfx = new SoundFX();
