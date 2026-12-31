import type { SfxId, SpeakerId } from '../types.ts';

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private mediaDest: MediaStreamAudioDestinationNode | null = null;

  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private voiceVolume = 1.0;
  private sfxVolume = 0.72;
  private musicVolume = 0.16;
  private muted = false;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.mediaDest = this.ctx.createMediaStreamDestination();

      this.voiceGain.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);

      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.mediaDest);
      this.applyGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getStream(): MediaStream | null {
    this.ensureContext();
    return this.mediaDest?.stream ?? null;
  }

  public setMix(voiceVolume: number, sfxVolume: number, musicVolume: number, muted: boolean): void {
    this.voiceVolume = voiceVolume;
    this.sfxVolume = sfxVolume;
    this.musicVolume = musicVolume;
    this.muted = muted;
    this.applyGains();
  }

  private applyGains(): void {
    if (!this.masterGain || !this.voiceGain || !this.sfxGain || !this.musicGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.voiceGain.gain.setTargetAtTime(this.voiceVolume, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.04);
  }

  public getVoiceAmplitude(): number {
    if (!this.analyser || !this.activeVoiceSource) return 0;
    this.analyser.getByteTimeDomainData(this.analyserData);
    let sum = 0;
    for (let i = 0; i < this.analyserData.length; i++) {
      const v = (this.analyserData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / this.analyserData.length) * 3.1);
  }

  public stopVoice(): void {
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
        this.activeVoiceSource.disconnect();
      } catch {
        // already stopped
      }
      this.activeVoiceSource = null;
    }
  }

  public async decodeBase64Audio(base64: string): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return await ctx.decodeAudioData(bytes.buffer.slice(0));
  }

  public playVoiceBuffer(buffer: AudioBuffer, speaker: SpeakerId, playbackRate = 1.0): void {
    const ctx = this.ensureContext();
    this.stopVoice();
    if (!this.voiceGain) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = Math.max(0.85, Math.min(1.2, playbackRate));

    // Gentle stereo panning matching character stage position
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = speaker === 'bantu' ? -0.24 : speaker === 'babli' ? 0.24 : 0;
      src.connect(panner);
      panner.connect(this.voiceGain);
    } else {
      src.connect(this.voiceGain);
    }

    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
      }
    };
    this.activeVoiceSource = src;
    src.start();
  }

  public playSfx(sfx: SfxId, speaker: SpeakerId = 'both'): void {
    if (sfx === 'none') return;
    const ctx = this.ensureContext();
    if (!this.sfxGain) return;

    const now = ctx.currentTime;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = speaker === 'bantu' ? -0.35 : speaker === 'babli' ? 0.35 : 0;
      pan.connect(this.sfxGain);
    }
    const out: AudioNode = pan ?? this.sfxGain;

    if (sfx === 'dhol_hit') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.28);
      gain.gain.setValueAtTime(0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.35);
      return;
    }

    if (sfx === 'boing') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.2);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.32);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.45);
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.5);
      return;
    }

    if (sfx === 'record_scratch') {
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.26), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.24);
      filter.Q.value = 3.2;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start(now);
      return;
    }

    if (sfx === 'whoosh') {
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin((i / data.length) * Math.PI), 1.6);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.29);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      return;
    }

    if (sfx === 'pop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.12);
      return;
    }

    if (sfx === 'bell_ding') {
      [880, 1760].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(idx === 0 ? 0.4 : 0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.65);
      });
      return;
    }

    if (sfx === 'gasp_sting') {
      [392, 466.16, 554.37].forEach((f) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1400;
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.45);
      });
      return;
    }

    if (sfx === 'drumroll') {
      for (let i = 0; i < 10; i++) {
        const t = now + i * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(140 + i * 8, t);
        osc.frequency.exponentialRampToValueAtTime(75, t + 0.038);
        gain.gain.setValueAtTime(0.28 + i * 0.03, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.042);
      }
      return;
    }

    if (sfx === 'tada') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        const t = now + idx * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.26, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.58);
      });
      return;
    }

    if (sfx === 'coin_jingle') {
      [1318.5, 1760, 2093, 2637].forEach((f, idx) => {
        const t = now + idx * 0.055;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.3);
      });
      return;
    }

    if (sfx === 'rimshot') {
      // Classic ba-dum-tss comedy timing!
      const notes = [
        { t: 0, f: 185, end: 110, type: 'triangle' as OscillatorType, dur: 0.1 },
        { t: 0.14, f: 140, end: 72, type: 'sine' as OscillatorType, dur: 0.13 },
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.f, now + n.t);
        osc.frequency.exponentialRampToValueAtTime(n.end, now + n.t + n.dur);
        gain.gain.setValueAtTime(0.55, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.dur + 0.02);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.dur + 0.04);
      });
      // Cymbal "tss"
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.28), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.1));
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32, now + 0.28);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
      noise.connect(hp);
      hp.connect(g);
      g.connect(out);
      noise.start(now + 0.28);
      return;
    }

    if (sfx === 'horn_honk') {
      [0, 0.16].forEach((offset) => {
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc2.type = 'square';
        osc.frequency.setValueAtTime(360, now + offset);
        osc2.frequency.setValueAtTime(368, now + offset);
        filter.type = 'bandpass';
        filter.frequency.value = 920;
        filter.Q.value = 2.5;
        gain.gain.setValueAtTime(0.28, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
        osc.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        osc.start(now + offset);
        osc2.start(now + offset);
        osc.stop(now + offset + 0.14);
        osc2.stop(now + offset + 0.14);
      });
    }
  }

  /**
   * Plays an unmistakable typical Rajasthani folk entry beat & melody flourish (~1.85s)
   * when Bantu Bhaiyaa or Babli Bhabi makes their grand swag entrance!
   */
  public playRajasthaniEntry(who: 'bantu' | 'babli'): void {
    const ctx = this.ensureContext();
    if (!this.sfxGain) return;

    const now = ctx.currentTime;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = who === 'bantu' ? -0.18 : 0.18;
      pan.connect(this.sfxGain);
    }
    const out: AudioNode = pan ?? this.sfxGain;

    // 1. Dholak Keherwa-inspired energetic entry roll (dha-ge-na-ti-na-ka-dhi-na)
    const playDhol = (offset: number, bass: boolean, vol: number, pitch = 1) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = bass ? 'sine' : 'triangle';
      const f0 = (bass ? 168 : 420) * pitch;
      const f1 = (bass ? 52 : 175) * pitch;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + (bass ? 0.18 : 0.08));
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (bass ? 0.24 : 0.1));
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + (bass ? 0.25 : 0.11));
    };

    // 2. Ghungroo / Manjira brass shimmer
    const playManjira = (offset: number, vol = 0.14, brightness = 1) => {
      const t = now + offset;
      [2950 * brightness, 4420 * brightness].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(i === 0 ? vol : vol * 0.55, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    };

    // 3. Rajasthani folk reed / algoza-style melody line (Maand / Desh flavor)
    const playFolkNote = (offset: number, freq: number, dur: number, vol: number, vibrato = true) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = who === 'bantu' ? 'sawtooth' : 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq * 2, t);

      if (vibrato) {
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = who === 'bantu' ? 6.2 : 7.4;
        lfoG.gain.value = freq * 0.015;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + dur + 0.05);
      }

      filter.type = 'bandpass';
      filter.frequency.value = who === 'bantu' ? freq * 2.4 : freq * 3.1;
      filter.Q.value = who === 'bantu' ? 1.8 : 1.4;

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + dur + 0.03);
      osc2.stop(t + dur + 0.03);
    };

    if (who === 'bantu') {
      // Heroic Marwadi dholak swagger beat + Sa-Re-Ga-Pa-Dha-Pa Maand fanfare!
      const dholHits: Array<[number, boolean, number, number]> = [
        [0.0, true, 0.72, 1.0],
        [0.14, false, 0.42, 1.0],
        [0.24, false, 0.34, 1.15],
        [0.36, true, 0.56, 0.94],
        [0.52, false, 0.44, 1.05],
        [0.64, true, 0.62, 1.08],
        [0.76, false, 0.46, 1.2],
        [0.88, true, 0.66, 0.98],
        [1.06, false, 0.4, 1.08],
        [1.18, true, 0.78, 1.0],
        [1.3, false, 0.38, 1.25],
        [1.46, true, 0.85, 0.95], // Final royal thump!
      ];
      dholHits.forEach(([o, b, v, p]) => playDhol(o, b, v, p));
      [0.0, 0.36, 0.64, 0.88, 1.18, 1.46].forEach((o) => playManjira(o, 0.13, 0.95));

      // Iconic cheerful D-major-ish Rajasthani Maand motif (Sa-Re-Ga-Pa-Dha-Pa-Ga-Sa)
      playFolkNote(0.06, 293.66, 0.19, 0.24); // D4 (Sa)
      playFolkNote(0.24, 329.63, 0.16, 0.24); // E4 (Re)
      playFolkNote(0.39, 369.99, 0.2, 0.26); // F#4 (Ga)
      playFolkNote(0.58, 440.0, 0.26, 0.3); // A4 (Pa)
      playFolkNote(0.84, 493.88, 0.24, 0.32); // B4 (Dha)
      playFolkNote(1.08, 440.0, 0.22, 0.28); // A4 (Pa)
      playFolkNote(1.28, 369.99, 0.18, 0.26); // F#4 (Ga)
      playFolkNote(1.46, 293.66, 0.48, 0.34); // D4 (Sa swag hold!)
    } else {
      // Sparkling Babli Bhabi ghungroo cascade + upbeat folk teasing riff!
      [0.0, 0.08, 0.16, 0.24, 0.34, 0.44, 0.56, 0.72, 0.92, 1.12, 1.32, 1.48].forEach((o, idx) => {
        playManjira(o, 0.12 + (idx % 2) * 0.05, 1.18 + (idx % 3) * 0.08);
      });
      const dholHits: Array<[number, boolean, number, number]> = [
        [0.0, false, 0.42, 1.25],
        [0.18, true, 0.56, 1.1],
        [0.36, false, 0.48, 1.3],
        [0.52, true, 0.62, 1.05],
        [0.68, false, 0.45, 1.28],
        [0.84, true, 0.58, 1.15],
        [1.04, false, 0.5, 1.32],
        [1.24, true, 0.68, 1.08],
        [1.46, true, 0.74, 1.12],
      ];
      dholHits.forEach(([o, b, v, p]) => playDhol(o, b, v, p));

      // Sassy bright upper-octave folk flourish (Sa'-Dha-Pa-Ga-Pa-Dha-Sa'!)
      playFolkNote(0.05, 587.33, 0.16, 0.22); // D5
      playFolkNote(0.21, 493.88, 0.15, 0.22); // B4
      playFolkNote(0.36, 440.0, 0.18, 0.24); // A4
      playFolkNote(0.54, 493.88, 0.16, 0.24); // B4
      playFolkNote(0.7, 587.33, 0.24, 0.28); // D5
      playFolkNote(0.94, 659.25, 0.2, 0.28); // E5
      playFolkNote(1.14, 739.99, 0.24, 0.3); // F#5
      playFolkNote(1.38, 587.33, 0.46, 0.32); // D5 sparkle hold!
    }
  }

  public startFolkGroove(): void {
    if (this.musicTimer !== null) return;
    const ctx = this.ensureContext();
    if (!this.musicGain) return;
    this.musicStep = 0;

    // Gentle upbeat 16-step Rajasthani dholak + manjira + subtle folk pluck groove!
    const melodySeq = [293.66, 0, 369.99, 0, 440.0, 0, 493.88, 440.0, 369.99, 0, 329.63, 0, 293.66, 0, 440.0, 0];
    const tick = () => {
      if (!this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const step = this.musicStep % 16;

      // Dholak baya bass (authentic swinging Keherwa pulse)
      if (step === 0 || step === 6 || step === 8 || step === 14) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(step === 0 || step === 8 ? 132 : 112, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.15);
        g.gain.setValueAtTime(step === 0 ? 0.5 : 0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.2);
      }

      // Dholak daya crisp wooden rim chaap
      if (step === 2 || step === 4 || step === 7 || step === 10 || step === 12 || step === 15) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(step === 4 || step === 12 ? 430 : 350, now);
        osc.frequency.exponentialRampToValueAtTime(165, now + 0.06);
        g.gain.setValueAtTime(step === 4 || step === 12 ? 0.26 : 0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.085);
      }

      // Soft manjira twinkle on offbeats
      if (step === 2 || step === 6 || step === 10 || step === 14) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(step === 6 || step === 14 ? 3600 : 2960, now);
        g.gain.setValueAtTime(0.055, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.1);
      }

      // Soft background folk kamayacha/plucked drone riff
      const mFreq = melodySeq[step];
      if (mFreq > 0) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(mFreq, now);
        filt.type = 'lowpass';
        filt.frequency.value = 1150;
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.24);
      }

      this.musicStep++;
    };

    tick();
    this.musicTimer = window.setInterval(tick, 185);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  public stopFolkGroove(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.stopVoice();
    this.stopFolkGroove();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
