// ---------------------------------------------------------------------------
// L'ATELIER DES LUTINS : Synthétiseur audio complet (Web Audio API, 0 asset externe)
// ---------------------------------------------------------------------------

const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0]; // do ré mi sol la
const MUSIC_MELODY = [523.25, 0, 440, 392, 523.25, 0, 587.33, 0, 659.25, 587.33, 0, 523.25, 440, 0, 392, 440];
const MUSIC_BASS = [130.81, 146.83, 110.0, 123.47];
const UNIT = (value: number, fallback: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambience: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastPlay = new Map<string, number>();
  private placeStep = 0;
  private lastPlaceAt = -10;
  private crackleClock = 0;
  private musicNext = 0;
  private musicStep = 0;
  musicVolume = 0.7;
  sfxVolume = 0.85;
  muted = false;
  started = false;

  /** À appeler depuis un geste utilisateur (politique d'autoplay) */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicVolume;
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxVolume;
      this.sfxBus.connect(this.master);
      this.noise = this.makePinkNoise();
      this.startAmbience();
      this.musicNext = this.ctx.currentTime + 0.4;
      this.musicStep = 0;
      this.started = true;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  dispose() {
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.ambience = null;
  }

  /** Volumes Musique et Effets séparés, bornés entre 0 et 1, et sourdine. */
  setVolumes(music: number, sfx: number, muted = this.muted) {
    this.musicVolume = UNIT(music, this.musicVolume);
    this.sfxVolume = UNIT(sfx, this.sfxVolume);
    this.muted = !!muted;
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime;
      this.musicBus?.gain.setTargetAtTime(this.musicVolume, t, 0.04);
      this.sfxBus?.gain.setTargetAtTime(this.sfxVolume, t, 0.04);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, t, 0.04);
    }
  }
  setMuted(m: boolean) {
    this.setVolumes(this.musicVolume, this.sfxVolume, m);
  }
  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // ------------------------------------------------------------- briques
  private makePinkNoise(): AudioBuffer {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return buf;
  }

  private throttle(name: string, minGap: number): boolean {
    if (!this.ctx) return false;
    const now = this.ctx.currentTime;
    const last = this.lastPlay.get(name) ?? -10;
    if (now - last < minGap) return false;
    this.lastPlay.set(name, now);
    return true;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, endFreq?: number) {
    const ctx = this.ctx;
    const dest = this.sfxBus || this.master;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(
    dur: number,
    filter: BiquadFilterType,
    freq: number,
    q: number,
    gain: number,
    delay = 0,
    sweepTo?: number,
    music = false,
  ) {
    const ctx = this.ctx;
    const dest = (music ? this.musicBus : this.sfxBus) || this.master;
    if (!ctx || !dest || !this.noise) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 2);
    src.stop(t + dur + 0.05);
  }

  /** Note de musique planifiée sur le bus Musique (boîte à musique et grelots). */
  private musicTone(freq: number, dur: number, type: OscillatorType, gain: number, at: number) {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(this.musicBus);
    o.start(at);
    o.stop(at + dur + 0.06);
  }

  // ------------------------------------------------------------ ambiance
  private startAmbience() {
    const ctx = this.ctx!;
    this.ambience = ctx.createGain();
    this.ambience.gain.value = 0.55;
    this.ambience.connect(this.musicBus || this.master!);

    // ronronnement mécanique (bruit rose filtré + trémolo lent)
    const mech = ctx.createBufferSource();
    mech.buffer = this.noise;
    mech.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    const mg = ctx.createGain();
    mg.gain.value = 0.32;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 2.1;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.08;
    lfo.connect(lfoGain);
    lfoGain.connect(mg.gain);
    mech.connect(lp);
    lp.connect(mg);
    mg.connect(this.ambience);
    mech.start();
    lfo.start();

    // souffle du feu de cheminée
    const fire = ctx.createBufferSource();
    fire.buffer = this.noise;
    fire.loop = true;
    fire.loopStart = 0.7;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.6;
    const fg = ctx.createGain();
    fg.gain.value = 0.2;
    fire.connect(bp);
    bp.connect(fg);
    fg.connect(this.ambience);
    fire.start(0, 0.7);
  }

  /** Crépitements du feu et mélodie d'hiver planifiée sur le bus Musique. */
  update(dt: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.muted) {
      this.crackleClock -= dt;
      while (this.crackleClock <= 0) {
        this.crackleClock += 0.05 + Math.random() * 0.22;
        this.burst(0.015 + Math.random() * 0.04, 'bandpass', 1400 + Math.random() * 2800, 1.2, 0.05 + Math.random() * 0.09, 0, undefined, true);
      }
    }
    const now = this.ctx.currentTime;
    if (this.musicNext < now - 0.6) this.musicNext = now + 0.08;
    while (this.musicNext < now + 0.35) {
      const step = this.musicStep % 16;
      const at = this.musicNext;
      const freq = MUSIC_MELODY[step];
      if (freq) {
        this.musicTone(freq, 0.6, 'triangle', 0.045, at);
        this.musicTone(freq * 2, 0.34, 'sine', 0.012, at);
      }
      if (step % 4 === 0) this.musicTone(MUSIC_BASS[(step / 4) % MUSIC_BASS.length], 1.25, 'triangle', 0.034, at);
      if (step % 8 === 2) this.musicTone(2093, 0.24, 'sine', 0.011, at);
      this.musicStep += 1;
      this.musicNext += 0.48;
    }
  }

  // ----------------------------------------------------------------- SFX
  /** Notes pentatoniques ascendantes pour les poses consécutives */
  place() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPlaceAt > 1.2) this.placeStep = 0;
    this.lastPlaceAt = now;
    const n = this.placeStep % 15;
    const f = PENTA[n % 5] * Math.pow(2, Math.floor(n / 5));
    this.tone(f, 0.28, 'triangle', 0.22);
    this.tone(f * 2, 0.16, 'sine', 0.05);
    this.placeStep++;
  }
  placeMachine() {
    this.tone(196, 0.12, 'triangle', 0.25);
    this.tone(392, 0.25, 'triangle', 0.2, 0.06);
    this.tone(588, 0.3, 'sine', 0.12, 0.12);
  }
  rotate() {
    this.tone(520, 0.06, 'square', 0.05);
  }
  demolish() {
    this.burst(0.18, 'lowpass', 1800, 0.8, 0.28, 0, 200);
    this.tone(180, 0.2, 'sawtooth', 0.1, 0, 60);
  }
  error() {
    if (!this.throttle('error', 0.12)) return;
    this.tone(120, 0.18, 'square', 0.12);
    this.tone(95, 0.2, 'square', 0.1, 0.08);
  }
  click() {
    this.tone(760, 0.05, 'triangle', 0.12);
  }
  pop() {
    if (!this.throttle('pop', 0.08)) return;
    this.tone(300, 0.1, 'sine', 0.14, 0, 620);
  }
  hammer() {
    if (!this.throttle('hammer', 0.09)) return;
    this.burst(0.06, 'lowpass', 900, 1, 0.22);
    this.tone(150, 0.07, 'triangle', 0.14, 0, 70);
  }
  spray() {
    if (!this.throttle('spray', 0.15)) return;
    this.burst(0.35, 'bandpass', 3400, 0.9, 0.12, 0, 5200);
  }
  press() {
    if (!this.throttle('press', 0.15)) return;
    this.tone(110, 0.16, 'sine', 0.28, 0, 45);
    this.burst(0.22, 'highpass', 3500, 0.7, 0.07, 0.05);
  }
  /** Ressort rapide + carillon de grelots */
  catapult() {
    this.tone(160, 0.16, 'sine', 0.3, 0, 920);
    this.tone(90, 0.1, 'triangle', 0.25);
    const base = 2200 + Math.random() * 400;
    [1, 1.26, 1.5, 1.89, 2.25].forEach((m, i) => {
      this.tone(base * m, 0.38, 'sine', 0.07, 0.12 + i * 0.055);
      this.tone(base * m * 1.5, 0.2, 'triangle', 0.025, 0.12 + i * 0.055);
    });
  }
  coin() {
    this.tone(1318, 0.12, 'sine', 0.2);
    this.tone(1760, 0.3, 'sine', 0.2, 0.08);
    this.tone(2637, 0.4, 'sine', 0.06, 0.1);
  }
  wrong() {
    this.tone(220, 0.22, 'sawtooth', 0.14, 0, 130);
    this.tone(165, 0.3, 'sawtooth', 0.12, 0.12, 90);
  }
  /** Chute dans le vide : léger malus sonore */
  thud() {
    if (!this.throttle('thud', 0.1)) return;
    this.tone(170, 0.22, 'sine', 0.25, 0, 55);
    this.burst(0.12, 'lowpass', 500, 0.8, 0.15);
    this.tone(200, 0.1, 'square', 0.04, 0.16, 140);
  }
  alarm() {
    this.tone(880, 0.12, 'square', 0.1);
    this.tone(660, 0.12, 'square', 0.1, 0.14);
    this.tone(880, 0.12, 'square', 0.1, 0.28);
  }
  wrench() {
    this.tone(1250, 0.07, 'square', 0.08);
    this.tone(930, 0.1, 'triangle', 0.14, 0.05);
    this.burst(0.05, 'highpass', 4000, 1, 0.1);
  }
  repaired() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.17, i * 0.07));
  }
  jam() {
    this.burst(0.3, 'lowpass', 700, 1.5, 0.22, 0, 120);
    this.tone(140, 0.4, 'sawtooth', 0.1, 0.05, 60);
  }
  newOrder() {
    this.tone(988, 0.1, 'sine', 0.13);
    this.tone(1319, 0.2, 'sine', 0.13, 0.09);
  }
  orderFail() {
    this.tone(330, 0.2, 'triangle', 0.16, 0, 250);
    this.tone(247, 0.35, 'triangle', 0.16, 0.14, 150);
  }
  gust() {
    this.burst(2.6, 'bandpass', 500, 0.7, 0.34, 0, 1500);
    this.burst(2.4, 'bandpass', 900, 0.8, 0.2, 1.8, 300);
  }
  frenzy() {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => {
      this.tone(f, 0.3, 'triangle', 0.18, i * 0.09);
      this.tone(f * 2, 0.25, 'sine', 0.05, i * 0.09);
    });
  }
  takeoff() {
    this.burst(4, 'bandpass', 300, 0.6, 0.32, 0, 2600);
    for (let i = 0; i < 14; i++) this.tone(1500 + Math.random() * 2500, 0.4, 'sine', 0.05, i * 0.22);
    [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.14, 0.2 + i * 0.18));
  }
  lose() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.18, i * 0.28));
  }
}
