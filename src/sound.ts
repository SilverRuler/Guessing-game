class SoundFX {
  private ctx: AudioContext | null = null;
  private countdownAudio: HTMLAudioElement | null = null;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmWanted = false;
  private _muted = false;

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (this.countdownAudio) {
      this.countdownAudio.muted = val;
      if (val) {
        try {
          this.countdownAudio.pause();
        } catch {}
      }
    }
    if (this.bgmAudio) {
      this.bgmAudio.muted = val;
      if (val) {
        try {
          this.bgmAudio.pause();
        } catch {}
      } else if (this.bgmWanted) {
        this.bgmAudio.play().catch(() => {});
      }
    }
  }

  private getCountdownAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.countdownAudio) {
      const a = new Audio('/assets/5sec_count.mp3');
      a.preload = 'auto';
      a.volume = 0.85;
      a.muted = this._muted;
      this.countdownAudio = a;
    }
    return this.countdownAudio;
  }

  private getBgmAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bgmAudio) {
      const a = new Audio('/assets/ggame_bgm.mp3');
      a.preload = 'auto';
      a.loop = true;
      a.volume = 0.42;
      a.muted = this._muted;
      this.bgmAudio = a;
    }
    return this.bgmAudio;
  }

  /** 첫 사용자 클릭/터치 시 브라우저 오디오 자동재생 정책 해제 */
  public unlock() {
    if (typeof window === 'undefined') return;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const cd = this.getCountdownAudio();
    const bgm = this.getBgmAudio();
    if (bgm && this.bgmWanted && !this._muted && bgm.paused) {
      bgm.play().catch(() => {});
    } else if (cd && cd.readyState === 0) {
      try {
        cd.load();
      } catch {}
    }
  }

  public playFiveSecCountdown() {
    this.stopBgm();
    if (this._muted) return;
    const a = this.getCountdownAudio();
    if (!a) return;
    try {
      a.pause();
      a.currentTime = 0;
      a.muted = this._muted;
      a.play().catch(() => {});
    } catch {}
  }

  public stopFiveSecCountdown() {
    if (!this.countdownAudio) return;
    try {
      this.countdownAudio.pause();
      this.countdownAudio.currentTime = 0;
    } catch {}
  }

  public startBgm() {
    this.bgmWanted = true;
    if (this._muted) return;
    const a = this.getBgmAudio();
    if (!a) return;
    try {
      a.muted = this._muted;
      if (a.paused) {
        a.play().catch(() => {});
      }
    } catch {}
  }

  public stopBgm() {
    this.bgmWanted = false;
    if (!this.bgmAudio) return;
    try {
      this.bgmAudio.pause();
      this.bgmAudio.currentTime = 0;
    } catch {}
  }

  public stopAllTracks() {
    this.stopFiveSecCountdown();
    this.stopBgm();
  }

  private ensure(): AudioContext | null {
    if (this._muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
