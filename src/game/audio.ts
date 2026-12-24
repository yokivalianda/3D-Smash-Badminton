import type { ShotType } from './types';

export class BadmintonAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    } catch {
      this.ctx = null;
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ensureReady(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  playShot(shot: ShotType, intensity = 1): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const t = ctx.currentTime;

    // 1. String bed pop (pitched triangle/sine ping with rapid pitch drop)
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    let baseFreq = 320;
    let endFreq = 115;
    let dur = 0.085;
    let vol = 0.24 * intensity;

    if (shot === 'smash') {
      baseFreq = 560;
      endFreq = 78;
      dur = 0.14;
      vol = 0.36 * intensity;
      osc.type = 'sawtooth';
    } else if (shot === 'drop') {
      baseFreq = 260;
      endFreq = 130;
      dur = 0.055;
      vol = 0.13 * intensity;
      osc.type = 'triangle';
    } else if (shot === 'clear') {
      baseFreq = 410;
      endFreq = 155;
      dur = 0.11;
      vol = 0.26 * intensity;
      osc.type = 'triangle';
    } else if (shot === 'serve') {
      baseFreq = 290;
      endFreq = 125;
      dur = 0.08;
      vol = 0.19;
      osc.type = 'sine';
    } else {
      osc.type = 'triangle';
    }

    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);

    oscGain.gain.setValueAtTime(0.001, t);
    oscGain.gain.linearRampToValueAtTime(vol, t + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(shot === 'smash' ? 1400 : 950, t);
    filter.Q.setValueAtTime(shot === 'smash' ? 1.2 : 1.8, t);

    osc.connect(filter);
    filter.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);

    // 2. Crisp racket snap transient + feather rush noise
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = shot === 'drop' ? 'bandpass' : 'highpass';
      hp.frequency.setValueAtTime(
        shot === 'smash' ? 1800 : shot === 'drop' ? 1400 : 2200,
        t,
      );

      const nGain = ctx.createGain();
      const nDur = shot === 'smash' ? 0.17 : shot === 'drop' ? 0.045 : 0.075;
      const nVol = shot === 'smash' ? 0.34 : shot === 'drop' ? 0.08 : 0.16;
      nGain.gain.setValueAtTime(nVol * intensity, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + nDur);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + nDur + 0.02);
    }

    // 3. Smash sub-boom punch
    if (shot === 'smash') {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(145, t);
      sub.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      subGain.gain.setValueAtTime(0.32, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(t);
      sub.stop(t + 0.22);
    }
  }

  playNetHit(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.14);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  playFloorBounce(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.06);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  playJump(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, t);
    bp.frequency.exponentialRampToValueAtTime(1200, t + 0.11);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.15);
  }

  playShoeSqueak(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startF = 1950 + Math.random() * 450;
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(startF * 0.72, t + 0.06);
    gain.gain.setValueAtTime(0.025, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  playPoint(playerWon: boolean): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const t = ctx.currentTime;

    const notes = playerWon ? [523.25, 659.25, 783.99] : [330, 261.63];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.075;
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(playerWon ? 0.13 : 0.1, st + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.3);
    });

    // Subtle stadium applause/cheer swell on player points
    if (playerWon && this.noiseBuffer) {
      const crowd = ctx.createBufferSource();
      crowd.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920, t);
      bp.Q.setValueAtTime(0.7, t);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.001, t);
      cGain.gain.linearRampToValueAtTime(0.09, t + 0.18);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
      crowd.connect(bp);
      bp.connect(cGain);
      cGain.connect(ctx.destination);
      crowd.start(t);
      crowd.stop(t + 1.1);
    }
  }

  playMatchEnd(playerWon: boolean): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const t = ctx.currentTime;
    const seq = playerWon
      ? [523.25, 659.25, 783.99, 1046.5]
      : [392, 349.23, 311.13, 261.63];
    seq.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = playerWon ? 'triangle' : 'sine';
      const st = t + idx * 0.12;
      osc.frequency.setValueAtTime(f, st);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.16, st + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.52);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.55);
    });
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
