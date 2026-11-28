export class Soundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private radioGain: GainNode | null = null;

  muted = false;
  volume = 0.65;
  private unlocked = false;
  private stepTimer = 0;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // 1. 60 Hz Fluorescent / CRT Hum
      const humOsc = ctx.createOscillator();
      humOsc.type = 'sawtooth';
      humOsc.frequency.value = 60;
      const humFilter = ctx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 180;
      const humGain = ctx.createGain();
      humGain.gain.value = 0.035;
      humOsc.connect(humFilter).connect(humGain).connect(master);
      humOsc.start();
      this.humGain = humGain;

      // 2. Rain Patter & Wind Ambiance (filtered noise buffer)
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        // Soft pink-ish rain texture
        data[i] = (lastOut + 0.06 * white) / 1.06;
        lastOut = data[i]!;
      }
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 950;
      rainFilter.Q.value = 0.55;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.14;
      rainSrc.connect(rainFilter).connect(rainGain).connect(master);
      rainSrc.start();
      this.rainGain = rainGain;

      // 3. Lo-Fi Muffled KXRN 1170 AM Radio Music Loop
      const radioFilter = ctx.createBiquadFilter();
      radioFilter.type = 'bandpass';
      radioFilter.frequency.value = 720;
      radioFilter.Q.value = 1.1;

      const radioGain = ctx.createGain();
      radioGain.gain.value = 0.06;
      radioFilter.connect(radioGain).connect(master);
      this.radioGain = radioGain;

      // Gentle 1977 late-night chords (Am7 - Fmaj7 - Dm7 - E7)
      const chords = [
        [220, 261.63, 329.63],
        [174.61, 220, 261.63],
        [146.83, 220, 261.63],
        [164.81, 207.65, 246.94],
      ];
      let chordIdx = 0;
      const playChord = (): void => {
        if (!this.ctx || !this.radioGain) return;
        const now = this.ctx.currentTime;
        const notes = chords[chordIdx % chords.length]!;
        chordIdx++;
        for (const freq of notes) {
          const osc = this.ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.18, now + 0.35);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
          osc.connect(g).connect(radioFilter);
          osc.start(now);
          osc.stop(now + 2.9);
        }
      };
      playChord();
      window.setInterval(playChord, 2900);

      this.unlocked = true;
    } catch {
      // Web Audio unavailable
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  updateEnvironment(weather: 'rain' | 'clear', powerOutage: boolean): void {
    if (!this.ctx || !this.rainGain || !this.humGain || !this.radioGain) return;
    const now = this.ctx.currentTime;
    this.rainGain.gain.setTargetAtTime(weather === 'rain' ? 0.16 : 0.04, now, 0.3);
    this.humGain.gain.setTargetAtTime(powerOutage ? 0.002 : 0.035, now, 0.1);
    this.radioGain.gain.setTargetAtTime(powerOutage ? 0.025 : 0.06, now, 0.15);
  }

  playDoorChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [880, 698.46];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      const t = now + idx * 0.14;
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  playClickCue(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playStaticSpike(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(620, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  updateFootsteps(dt: number, isMoving: boolean): void {
    if (!isMoving || !this.ctx || !this.masterGain || this.muted) {
      this.stepTimer = 0.2;
      return;
    }
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) {
      this.stepTimer = 0.44;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.07);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  }
}
