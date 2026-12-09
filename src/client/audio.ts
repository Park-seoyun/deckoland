// Tiny synthesized sound effects. Audio starts muted and only runs after the player turns it on.
export class Sound {
  enabled = false;
  private ctx: AudioContext | null = null;

  /** Returns true when sound is now on. Throws when the browser has no audio context. */
  toggle(): boolean {
    const Context =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    this.ctx ??= new Context();
    this.enabled = !this.enabled;
    if (this.enabled) this.ctx.resume().catch(() => {});
    return this.enabled;
  }

  beep(hz = 0, duration = 0.045): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    o.type = 'sine';
    o.frequency.setValueAtTime(hz || 140, now);
    o.frequency.exponentialRampToValueAtTime((hz || 140) * 0.64, now + duration);
    g.gain.setValueAtTime(0.041, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    o.connect(g).connect(this.ctx.destination);
    o.start(now);
    o.stop(now + duration + 0.02);
  }
}
