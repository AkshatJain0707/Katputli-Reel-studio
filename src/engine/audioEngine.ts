import type { SfxId, SpeakerId } from '../types.ts';

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private mediaDest: MediaStreamAudioDestinationNode | null = null;

  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private fallbackSpeaking = false;
  private fallbackActiveSpeaker: 'bantu' | 'babli' | null = null;
  private fallbackSessionId = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicDucked = false;
  private entryDuckTimer: number | null = null;

  private voiceVolume = 1.0;
  private sfxVolume = 0.72;
  private musicVolume = 0.22;
  private entryMusicVolume = 0.42;
  private muted = false;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.musicDuckGain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.mediaDest = this.ctx.createMediaStreamDestination();

      // Broadcast Indian comedy vocal chain: crisp retroflex consonants, warm chest tone, subtle courtyard presence
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 88;

      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.value = 235;
      warmth.gain.value = 2.6;

      const nasalPolish = this.ctx.createBiquadFilter();
      nasalPolish.type = 'peaking';
      nasalPolish.frequency.value = 1420;
      nasalPolish.Q.value = 1.6;
      nasalPolish.gain.value = 1.2;

      const presence = this.ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 2950;
      presence.Q.value = 1.1;
      presence.gain.value = 4.0;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -19;
      comp.knee.value = 14;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.003;
      comp.release.value = 0.12;

      // Subtle warm courtyard air slapback (tiny 28ms echo @ 6% wet) so voices live inside the puppet theatre!
      const slapDelay = this.ctx.createDelay(0.1);
      slapDelay.delayTime.value = 0.028;
      const slapFilter = this.ctx.createBiquadFilter();
      slapFilter.type = 'lowpass';
      slapFilter.frequency.value = 2400;
      const slapGain = this.ctx.createGain();
      slapGain.gain.value = 0.065;

      this.voiceGain.connect(hp);
      hp.connect(warmth);
      warmth.connect(nasalPolish);
      nasalPolish.connect(presence);
      presence.connect(comp);
      comp.connect(this.analyser);
      comp.connect(slapDelay);
      slapDelay.connect(slapFilter);
      slapFilter.connect(slapGain);
      slapGain.connect(this.analyser);
      this.analyser.connect(this.masterGain);

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.musicDuckGain);
      this.musicDuckGain.connect(this.masterGain);

      const masterLimiter = this.ctx.createDynamicsCompressor();
      masterLimiter.threshold.value = -1.5;
      masterLimiter.knee.value = 2;
      masterLimiter.ratio.value = 12;
      masterLimiter.attack.value = 0.002;
      masterLimiter.release.value = 0.08;

      this.masterGain.connect(masterLimiter);
      masterLimiter.connect(this.ctx.destination);
      masterLimiter.connect(this.mediaDest);
      this.applyGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public async ensureResumed(): Promise<AudioContext> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore resume failure in restricted environments
      }
    }
    return ctx;
  }

  public getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  public getStream(): MediaStream | null {
    this.ensureContext();
    return this.mediaDest?.stream ?? null;
  }

  public setMix(
    voiceVolume: number,
    sfxVolume: number,
    musicVolume: number,
    muted: boolean,
    entryMusicVolume?: number,
  ): void {
    this.voiceVolume = voiceVolume;
    this.sfxVolume = sfxVolume;
    this.musicVolume = musicVolume;
    if (typeof entryMusicVolume === 'number') {
      this.entryMusicVolume = entryMusicVolume;
    }
    this.muted = muted;
    if (muted && this.fallbackSpeaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      this.fallbackSpeaking = false;
      this.fallbackActiveSpeaker = null;
    }
    this.applyGains();
  }

  public setMusicDucking(ducked: boolean): void {
    this.musicDucked = ducked;
    if (!this.musicDuckGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.setTargetAtTime(ducked ? 0.34 : 1.0, now, ducked ? 0.08 : 0.22);
  }

  public isSpeaking(): boolean {
    return Boolean(this.activeVoiceSource) || this.fallbackSpeaking;
  }

  public getActiveFallbackSpeaker(): 'bantu' | 'babli' | null {
    return this.fallbackSpeaking ? this.fallbackActiveSpeaker : null;
  }

  private applyGains(): void {
    if (!this.masterGain || !this.voiceGain || !this.sfxGain || !this.musicGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.voiceGain.gain.setTargetAtTime(this.voiceVolume, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.04);
    if (this.musicDuckGain) {
      this.musicDuckGain.gain.setTargetAtTime(this.musicDucked ? 0.34 : 1.0, now, 0.08);
    }
  }

  public getVoiceAmplitude(): number {
    if (this.analyser && this.activeVoiceSource) {
      this.analyser.getByteTimeDomainData(this.analyserData);
      let sum = 0;
      for (let i = 0; i < this.analyserData.length; i++) {
        const v = (this.analyserData[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / this.analyserData.length) * 3.1);
    }
    if (this.fallbackSpeaking) {
      const t = performance.now() / 1000;
      // Realistic syllable-burst lip-sync with micro breathing gaps
      const burst = Math.sin(t * 4.4) * 0.5 + 0.5 > 0.16 ? 1 : 0.12;
      const syllable = Math.abs(Math.sin(t * 15.8) * Math.cos(t * 6.3));
      return Math.min(0.98, burst * (0.26 + 0.72 * syllable));
    }
    return 0;
  }

  public stopVoice(): void {
    this.fallbackSessionId++;
    this.fallbackSpeaking = false;
    this.fallbackActiveSpeaker = null;
    this.clearFallbackTimer();
    this.setMusicDucking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speechSynthesis errors
      }
    }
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

  private fallbackTimerId: number | null = null;

  private pickIndianVoice(who: 'bantu' | 'babli'): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      let s = 0;
      const name = v.name.toLowerCase();
      const lang = v.lang.toLowerCase();
      if (/^hi[-_]in/.test(lang)) s += 100;
      else if (/[-_]in\b/.test(lang)) s += 60;
      if (/natural|neural|google हिन्दी|google hindi|online/.test(name)) s += 40;
      if (who === 'babli') {
        if (/swara|kalpana|heera|lekha|neerja|ananya|kavya|google हिन्दी|female|woman|kore|aoede/.test(name)) s += 32;
        if (/madhur|hemant|prabhat|rishi|male|man\b/.test(name)) s -= 18;
      } else {
        if (/madhur|hemant|prabhat|rishi|arjun|male|man\b|puck|fenrir/.test(name)) s += 32;
        if (/swara|kalpana|heera|lekha|neerja|female|woman/.test(name)) s -= 18;
      }
      return s;
    };

    return [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] || null;
  }

  private clearFallbackTimer(): void {
    if (this.fallbackTimerId !== null) {
      window.clearTimeout(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
  }

  /** Converts common Roman Hinglish/Marwadi words & Indian numerals into crisp authentic Devanagari for native hi-IN fluency. */
  private phoneticizeHinglishForSpeech(text: string): string {
    const replacements: Array<[RegExp, string]> = [
      [/₹\s*63,?500/g, 'तिरेसठ हज़ार पाँच सौ रुपये'],
      [/₹\s*68,?000/g, 'अड़सठ हज़ार रुपये'],
      [/₹\s*60,?000/g, 'साठ हज़ार रुपये'],
      [/₹\s*56,?000/g, 'छप्पन हज़ार रुपये'],
      [/₹\s*50,?000/g, 'पचास हज़ार रुपये'],
      [/₹\s*(\d[\d,]*)/g, '$1 रुपये'],
      [/\b63,?500\b/g, 'तिरेसठ हज़ार पाँच सौ'],
      [/\b68,?000\b/g, 'अड़सठ हज़ार'],
      [/\b60,?000\b/g, 'साठ हज़ार'],
      [/\b56,?000\b/g, 'छप्पन हज़ार'],
      [/\b50,?000\b/g, 'पचास हज़ार'],
      [/\b18%/g, 'अठारह परसेंट'],
      [/\b0%/g, 'ज़ीरो परसेंट'],
      [/%/g, ' परसेंट'],
      [/\bPadhaaro sa\b/gi, 'पधारो सा'],
      [/\bKhamma ghani\b/gi, 'खम्मा घणी'],
      [/\bHatt re hero\b/gi, 'हट रे हीरो'],
      [/\bBantu Bhaiyaa\b/gi, 'बंटू भैया'],
      [/\bBabli Bhabi\b/gi, 'बबली भाभी'],
      [/\bAmb(a|e)ni\b/gi, 'अंबानी'],
      [/\bJaipur\b/gi, 'जयपुर'],
      [/\bWhatsApp\b/gi, 'व्हाट्सऐप'],
      [/\bprocessing fee\b/gi, 'प्रोसेसिंग फी'],
      [/\bzero[- ]cost\b/gi, 'ज़ीरो कॉस्ट'],
      [/\binterest\b/gi, 'इंटरेस्ट'],
      [/\bdiscount\b/gi, 'डिस्काउंट'],
      [/\bsixty thousand\b/gi, 'सिक्सटी थाउज़ैंड'],
      [/\bfour thousand\b/gi, 'फोर थाउज़ैंड'],
      [/\bthree thousand\b/gi, 'थ्री थाउज़ैंड'],
      [/\bbuffet\b/gi, 'बुफे'],
      [/\bphone\b/gi, 'फोन'],
      [/\bplate\b/gi, 'प्लेट'],
      [/\bfree\b/gi, 'फ्री'],
      [/\bcash\b/gi, 'कैश'],
      [/\bbank\b/gi, 'बैंक'],
      [/\bbill\b/gi, 'बिल'],
      [/\bfan\b/gi, 'फैन'],
      [/\bgroup\b/gi, 'ग्रुप'],
      [/\bzero\b/gi, 'ज़ीरो'],
      [/\bhero\b/gi, 'हीरो'],
      [/\bsahab\b/gi, 'साहब'],
      [/\bbhaiyaa?\b/gi, 'भैया'],
      [/\bbhaisaab\b/gi, 'भईसाब'],
      [/\bbhabi\b/gi, 'भाभी'],
      [/\bmharo\b/gi, 'म्हारो'],
      [/\btharo\b/gi, 'थारो'],
      [/\bghano\b/gi, 'घणो'],
      [/\bbhaari\b/gi, 'भारी'],
      [/\bchokho\b/gi, 'चोखो'],
      [/\bchuna\b/gi, 'चूना'],
      [/\bsasural\b/gi, 'ससुराल'],
      [/\bmaama ji\b/gi, 'मामा जी'],
      [/\bmaama\b/gi, 'मामा'],
      [/\bphokat\b/gi, 'फोकट'],
      [/\bmohalla\b/gi, 'मोहल्ला'],
      [/\bchashma\b/gi, 'चश्मा'],
      [/\bshaadi\b/gi, 'शादी'],
      [/\bdimaag\b/gi, 'दिमाग'],
      [/\bjugaad\b/gi, 'जुगाड़'],
      [/\bjhol\b/gi, 'झोल'],
      [/\bpopat\b/gi, 'पोपट'],
      [/\bbeizzati\b/gi, 'बेइज़्ज़ती'],
      [/\bbhandara\b/gi, 'भंडारा'],
      [/\btamasha\b/gi, 'तमाशा'],
      [/\bgolmaal\b/gi, 'गोलमाल'],
      [/\bbawaal\b/gi, 'बवाल'],
      [/\bdhamaal\b/gi, 'धमाल'],
      [/\bjhakaas\b/gi, 'झकास'],
      [/\bgajab\b/gi, 'गजब'],
      [/\bwaah\b/gi, 'वाह'],
      [/\bbis rupaye\b/gi, 'बीस रुपये'],
      [/\brupaye\b/gi, 'रुपये'],
      [/\bpaisa\b/gi, 'पैसा'],
      [/\bdo sau\b/gi, 'दो सौ'],
      [/\bpaani\b/gi, 'पानी'],
      [/\bmehenga\b/gi, 'महंगा'],
      [/\bbilkul\b/gi, 'बिल्कुल'],
      [/\bpol khol doon\b/gi, 'पोल खोल दूँ'],
      [/\bnaam hai\b/gi, 'नाम है'],
      [/\basli\b/gi, 'असली'],
      [/\bek kadam aage\b/gi, 'एक कदम आगे'],
      [/\bek minute mein\b/gi, 'एक मिनट में'],
      [/\bpe le aayo\b/gi, 'पे ले आयो'],
      [/\bruk jaa\b/gi, 'रुक जा'],
      [/\blagane de\b/gi, 'लगाने दे'],
      [/\bupar se\b/gi, 'ऊपर से'],
      [/\bkisne laga diya\b/gi, 'किसने लगा दिया'],
      [/\bsuno\b/gi, 'सुनो'],
      [/\bdekho\b/gi, 'देखो'],
      [/\bthik hai\b/gi, 'ठीक है'],
      [/\bagli baar\b/gi, 'अगली बार'],
      [/\bke bina\b/gi, 'के बिना'],
      [/\bpehle iss chai ke\b/gi, 'पहले इस चाय के'],
      [/\bwarna\b/gi, 'वरना'],
      [/\baapka\b/gi, 'आपका'],
      [/\baapke\b/gi, 'आपके'],
      [/\bdaal doongi\b/gi, 'डाल दूँगी'],
      [/\bbaatega\b/gi, 'बाँटेगा'],
      [/\bmera\b/gi, 'मेरा'],
      [/\bmeri\b/gi, 'मेरी'],
      [/\bgayab\b/gi, 'गायब'],
      [/\bmilake\b/gi, 'मिलाके'],
      [/\bho gaya\b/gi, 'हो गया'],
      [/\bmain hoon\b/gi, 'मैं हूँ'],
      [/\bhai\b/gi, 'है'],
      [/\bhain\b/gi, 'हैं'],
      [/\bka\b/gi, 'का'],
      [/\bki\b/gi, 'की'],
      [/\bke\b/gi, 'के'],
      [/\bmein\b/gi, 'में'],
      [/\bse\b/gi, 'से'],
      [/\bpe\b/gi, 'पे'],
      [/\bpar\b/gi, 'पर'],
      [/\baur\b/gi, 'और'],
      [/\bjo\b/gi, 'जो'],
      [/\btoh\b/gi, 'तो'],
      [/\bbhi\b/gi, 'भी'],
      [/\bkya\b/gi, 'क्या'],
      [/\bchai\b/gi, 'चाय'],
      [/\bdo rupaye\b/gi, 'दो रुपये'],
      [/\bpaanch\b/gi, 'पाँच'],
      [/\bchaar\b/gi, 'चार'],
      [/\bsab\b/gi, 'सब'],
      [/\byaar\b/gi, 'यार'],
      [/\bnahi\b/gi, 'नहीं'],
      [/\bna\b/gi, 'ना'],
      [/\bji\b/gi, 'जी'],
      [/\bre\b/gi, 'रे'],
      [/\bsa\b/gi, 'सा'],
      [/\bkyun\b/gi, 'क्यूँ'],
      [/\bkab\b/gi, 'कब'],
      [/\bkaise\b/gi, 'कैसे'],
      [/\bmatlab\b/gi, 'मतलब'],
      [/\barrey\b/gi, 'अरे'],
      [/\barre\b/gi, 'अरे'],
      [/\baye\b/gi, 'अये'],
      [/\bEMI\b/g, 'ई-एम-आई'],
      [/\bGST\b/g, 'जी-एस-टी'],
      [/\bMRP\b/g, 'एम-आर-पी'],
      [/\bCA\b/g, 'सी-ए'],
    ];
    let out = text;
    for (const [pat, rep] of replacements) {
      out = out.replace(pat, rep);
    }
    return out;
  }

  /** Plays a subtle cute cartoon micro-accent on live fallback gasps/laughs so dubbing feels theatrical. */
  private playFallbackAccent(kind: 'laugh' | 'gasp' | 'sigh', who: 'bantu' | 'babli'): void {
    if (this.muted || !this.sfxGain || !this.ctx || this.sfxVolume <= 0.05) return;
    const now = this.ctx.currentTime;
    const out = this.sfxGain;
    if (kind === 'gasp') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(who === 'babli' ? 420 : 280, now);
      osc.frequency.exponentialRampToValueAtTime(who === 'babli' ? 880 : 620, now + 0.11);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (kind === 'laugh') {
      [0, 0.09, 0.18].forEach((off, i) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'triangle';
        const base = (who === 'babli' ? 680 : 410) + i * 55;
        osc.frequency.setValueAtTime(base, now + off);
        osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + off + 0.06);
        g.gain.setValueAtTime(0.065, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.07);
        osc.connect(g);
        g.connect(out);
        osc.start(now + off);
        osc.stop(now + off + 0.075);
      });
    }
  }

  /** Splits one speaker's line into fluent connected Indian comedy phrases with proper breathing & punchline pauses! */
  private buildEmotionalClauses(
    rawLine: string,
    who: 'bantu' | 'babli',
  ): Array<{ spoken: string; pitchMul: number; rateMul: number; pauseAfterMs: number; accent?: 'laugh' | 'gasp' | 'sigh' }> {
    const tokens = rawLine
      .replace(/\s+/g, ' ')
      .trim()
      .split(/(<laugh>|<gasp>|<sigh>|<breath>)/gi)
      .flatMap((chunk) => {
        if (/^<(?:laugh|gasp|sigh|breath)>$/i.test(chunk)) return [chunk];
        // Split cleanly at sentence endings, dramatic ellipses, or em-dashes — NEVER chop short commas!
        const major = chunk
          .split(/(?<=[!?।])\s*|(?<=\.\.\.)\s*|(?<=…)\s*|(?<=—)\s+/)
          .map((s) => s.trim())
          .filter(Boolean);
        return major.flatMap((part) => {
          if (part.length <= 76) return [part];
          // Only split very long clauses at a midpoint comma for natural breath phrasing
          const mid = Math.floor(part.length / 2);
          const commaIdx = part.indexOf(',', mid - 16);
          if (commaIdx > 18 && commaIdx < part.length - 18) {
            return [part.slice(0, commaIdx + 1).trim(), part.slice(commaIdx + 1).trim()];
          }
          return [part];
        });
      });

    const out: Array<{ spoken: string; pitchMul: number; rateMul: number; pauseAfterMs: number; accent?: 'laugh' | 'gasp' | 'sigh' }> = [];
    tokens.forEach((rawTok, idx) => {
      const lower = rawTok.toLowerCase();
      if (lower === '<laugh>') {
        out.push({
          spoken: who === 'babli' ? 'हा-हा-हा!' : 'हा-हा-हा!',
          pitchMul: who === 'babli' ? 1.2 : 1.14,
          rateMul: 1.18,
          pauseAfterMs: 220,
          accent: 'laugh',
        });
        return;
      }
      if (lower === '<gasp>') {
        out.push({
          spoken: who === 'babli' ? 'अरे राम!' : 'अरे बाप रे!',
          pitchMul: 1.22,
          rateMul: 1.14,
          pauseAfterMs: 210,
          accent: 'gasp',
        });
        return;
      }
      if (lower === '<sigh>') {
        out.push({
          spoken: who === 'babli' ? 'हाय रे...' : 'अरे दादा रे...',
          pitchMul: 0.84,
          rateMul: 0.86,
          pauseAfterMs: 360,
          accent: 'sigh',
        });
        return;
      }
      if (lower === '<breath>') {
        if (out.length > 0) out[out.length - 1].pauseAfterMs = Math.max(out[out.length - 1].pauseAfterMs, 250);
        return;
      }

      const spoken = this.phoneticizeHinglishForSpeech(rawTok);
      if (!spoken) return;

      let pitchMul = 1.0;
      let rateMul = 1.0;
      let pauseAfterMs = 130;

      // Fluent Indian chaupal delivery: crisp brisk pacing with tight punchline pauses
      if (/\?!|!\?|चूना|बेइज़्ज़ती|बाप|पोपट|फोकट|ससुराल/.test(spoken)) {
        pitchMul = who === 'babli' ? 1.18 : 1.2;
        rateMul = 1.08;
        pauseAfterMs = 205;
      } else if (/पधारो|अंबानी|हीरो|असली|दिमाग/.test(spoken)) {
        pitchMul = who === 'bantu' ? 0.95 : 1.1;
        rateMul = 1.0;
        pauseAfterMs = 175;
      } else if (/\.\.\.|…|रुको|रुक जा|सोचो|हाय/.test(spoken)) {
        pitchMul = 0.88;
        rateMul = 0.92;
        pauseAfterMs = 295;
      } else if (/—$/.test(rawTok)) {
        pitchMul = 1.04;
        rateMul = 1.0;
        pauseAfterMs = 190;
      } else if (/\?$/.test(spoken)) {
        pitchMul = 1.14;
        rateMul = 1.04;
        pauseAfterMs = 215;
      } else if (/!{2,}/.test(spoken)) {
        pitchMul = 1.16;
        rateMul = 1.09;
        pauseAfterMs = 195;
      } else if (/!$/.test(spoken)) {
        pitchMul = idx % 2 === 0 ? 1.1 : 1.02;
        rateMul = 1.06;
        pauseAfterMs = 165;
      } else {
        pitchMul = idx % 2 === 0 ? 1.04 : 0.97;
        rateMul = 1.02;
        pauseAfterMs = 135;
      }

      out.push({ spoken, pitchMul, rateMul, pauseAfterMs });
    });

    return out;
  }

  /**
   * Infinite live Indian voice engine: acts out lines phrase-by-phrase with fluent connected phrasing,
   * natural comedic pauses, turn-taking coordination, and automatic BG music ducking.
   */
  public speakFallback(rawText: string, speaker: SpeakerId, pitchHint = 1.0): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    if (this.muted || this.voiceVolume <= 0.01) return false;

    const cleanRaw = rawText.replace(/\s+/g, ' ').trim();
    if (!cleanRaw) return false;

    this.stopVoice();
    const sessionId = ++this.fallbackSessionId;

    const segments: Array<{ who: 'bantu' | 'babli'; line: string }> = [];
    if (speaker === 'both') {
      const regex = /(Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:\s*([\s\S]*?)(?=(?:Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:|$)/gi;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(cleanRaw)) !== null) {
        const who: 'bantu' | 'babli' = match[1].toLowerCase().startsWith('babli') ? 'babli' : 'bantu';
        const line = match[2].trim();
        if (line) segments.push({ who, line });
      }
    }
    if (segments.length === 0) {
      segments.push({
        who: speaker === 'babli' ? 'babli' : 'bantu',
        line: cleanRaw.replace(/\b(?:Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:\s*/gi, '').trim(),
      });
    }

    const clauses: Array<{
      who: 'bantu' | 'babli';
      spoken: string;
      pitchMul: number;
      rateMul: number;
      pauseAfterMs: number;
      accent?: 'laugh' | 'gasp' | 'sigh';
    }> = [];
    segments.forEach((seg, sIdx) => {
      const built = this.buildEmotionalClauses(seg.line, seg.who);
      const nextWho = segments[sIdx + 1]?.who;
      built.forEach((c, cIdx) => {
        const isLastInSeg = cIdx === built.length - 1 && sIdx < segments.length - 1;
        // Coordinated comedic turn-taking: crisp 160ms cut-in for Babli roasts, 250ms breath for Bantu replies
        const turnPauseMs = nextWho === 'babli' ? 160 : 250;
        clauses.push({
          who: seg.who,
          ...c,
          pauseAfterMs: isLastInSeg ? turnPauseMs : c.pauseAfterMs,
        });
      });
    });

    if (clauses.length === 0) return false;

    const speakIdx = (idx: number) => {
      if (this.fallbackSessionId !== sessionId || idx >= clauses.length) {
        if (this.fallbackSessionId === sessionId) {
          this.fallbackSpeaking = false;
          this.fallbackActiveSpeaker = null;
          this.setMusicDucking(false);
        }
        return;
      }
      const cl = clauses[idx];
      this.fallbackActiveSpeaker = cl.who;
      this.setMusicDucking(true);
      if (cl.accent === 'gasp' || cl.accent === 'laugh') {
        this.playFallbackAccent(cl.accent, cl.who);
      }
      const utter = new SpeechSynthesisUtterance(cl.spoken);
      const chosen = this.pickIndianVoice(cl.who);
      if (chosen) {
        utter.voice = chosen;
        utter.lang = chosen.lang;
      } else {
        utter.lang = 'hi-IN';
      }
      const basePitch = cl.who === 'babli' ? 1.2 : 0.92;
      const baseRate = cl.who === 'babli' ? 1.13 : 1.08;
      utter.pitch = Math.max(0.6, Math.min(1.82, basePitch * pitchHint * cl.pitchMul));
      utter.rate = Math.max(0.82, Math.min(1.38, baseRate * cl.rateMul));
      utter.volume = this.muted ? 0 : Math.min(1, this.voiceVolume);

      utter.onstart = () => {
        if (this.fallbackSessionId === sessionId) {
          this.fallbackSpeaking = true;
          this.fallbackActiveSpeaker = cl.who;
          this.setMusicDucking(true);
        }
      };
      utter.onend = () => {
        if (this.fallbackSessionId !== sessionId) return;
        if (cl.pauseAfterMs > 25 && idx + 1 < clauses.length) {
          // Gently un-duck during longer dramatic pauses so comedy beats breathe!
          if (cl.pauseAfterMs >= 320) this.setMusicDucking(false);
          this.fallbackSpeaking = false;
          this.clearFallbackTimer();
          this.fallbackTimerId = window.setTimeout(() => {
            this.fallbackTimerId = null;
            speakIdx(idx + 1);
          }, cl.pauseAfterMs);
        } else {
          speakIdx(idx + 1);
        }
      };
      utter.onerror = () => {
        if (this.fallbackSessionId === sessionId) {
          this.fallbackSpeaking = false;
          this.fallbackActiveSpeaker = null;
          this.setMusicDucking(false);
        }
      };

      this.fallbackSpeaking = true;
      window.speechSynthesis.speak(utter);
    };

    speakIdx(0);
    return true;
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

  public playVoiceBuffer(
    buffer: AudioBuffer,
    speaker: SpeakerId,
    playbackRate = 1.0,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    this.stopVoice();
    if (!this.voiceGain) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = Math.max(0.85, Math.min(1.22, playbackRate));

    // Gentle stereo panning matching character stage position
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = speaker === 'bantu' ? -0.24 : speaker === 'babli' ? 0.24 : 0;
      src.connect(panner);
      panner.connect(this.voiceGain);
    } else {
      src.connect(this.voiceGain);
    }

    const startAt = delaySec > 0 ? ctx.currentTime + delaySec : ctx.currentTime;
    if (delaySec <= 0.02) {
      this.setMusicDucking(true);
    } else {
      // Duck music smoothly right before the scheduled voice enters
      if (this.musicDuckGain) {
        const duckAt = Math.max(ctx.currentTime, startAt - 0.06);
        this.musicDuckGain.gain.setTargetAtTime(0.34, duckAt, 0.05);
      }
      this.musicDucked = true;
    }
    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
        this.setMusicDucking(false);
      }
    };
    this.activeVoiceSource = src;
    src.start(startAt);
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

  /**
   * Dedicated festive Rajasthani Entry BG Music (Dholak Keherwa + Ghungroo + warm Tanpura Sa-Pa drone
   * + Algoza/Shehnai royal fanfare) routed through musicDuckGain so it plays big on entry and
   * automatically ducks cleanly underneath dialogue!
   */
  public playEntryBgMusic(who: 'bantu' | 'babli' | 'grand'): void {
    if (this.muted || this.entryMusicVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!this.musicDuckGain) return;

    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(this.entryMusicVolume, now);
    bus.gain.exponentialRampToValueAtTime(this.entryMusicVolume * 0.92, now + 1.35);
    bus.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
    bus.connect(this.musicDuckGain);

    // Keep music un-ducked briefly while the entry groove hits
    this.setMusicDucking(false);
    if (this.entryDuckTimer !== null) {
      window.clearTimeout(this.entryDuckTimer);
      this.entryDuckTimer = null;
    }

    // 1. Warm Tanpura Sa-Pa royal drone bed
    [146.83, 220.0, 293.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      lp.type = 'lowpass';
      lp.frequency.value = 620;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.1, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.25);
      osc.connect(lp);
      lp.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + 2.3);
    });

    // 2. Dholak Keherwa celebratory entry pulse
    const hitDhol = (offset: number, bass: boolean, vol: number, pitch = 1) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = bass ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime((bass ? 162 : 410) * pitch, t);
      osc.frequency.exponentialRampToValueAtTime((bass ? 50 : 170) * pitch, t + (bass ? 0.18 : 0.08));
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (bass ? 0.24 : 0.1));
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + (bass ? 0.26 : 0.11));
    };

    const hits: Array<[number, boolean, number, number]> =
      who === 'babli'
        ? [
            [0.0, false, 0.45, 1.25],
            [0.14, true, 0.62, 1.12],
            [0.28, false, 0.5, 1.32],
            [0.44, true, 0.68, 1.05],
            [0.58, false, 0.48, 1.28],
            [0.74, true, 0.64, 1.14],
            [0.92, false, 0.52, 1.3],
            [1.08, true, 0.78, 1.06],
            [1.36, true, 0.7, 1.08],
            [1.64, false, 0.42, 1.22],
            [1.92, true, 0.55, 1.02],
          ]
        : [
            [0.0, true, 0.82, 0.98],
            [0.16, false, 0.48, 1.02],
            [0.28, false, 0.38, 1.18],
            [0.42, true, 0.68, 0.94],
            [0.58, false, 0.46, 1.08],
            [0.74, true, 0.74, 1.06],
            [0.9, false, 0.48, 1.22],
            [1.06, true, 0.84, 0.96],
            [1.36, false, 0.4, 1.1],
            [1.64, true, 0.6, 0.98],
            [1.94, true, 0.5, 1.0],
          ];
    hits.forEach(([o, b, v, p]) => hitDhol(o, b, v, p));

    // 3. Ghungroo / Manjira festive shimmer
    const chimeTimes = who === 'babli' ? [0.0, 0.1, 0.2, 0.32, 0.44, 0.58, 0.74, 0.92, 1.08, 1.36, 1.64] : [0.0, 0.28, 0.42, 0.74, 1.06, 1.64];
    chimeTimes.forEach((o, i) => {
      const t = now + o;
      [3100 + (i % 3) * 180, 4680 + (i % 2) * 240].forEach((freq, j) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(j === 0 ? 0.13 : 0.07, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(g);
        g.connect(bus);
        osc.start(t);
        osc.stop(t + 0.16);
      });
    });

    // 4. Uplifting Shehnai / Algoza entry melody phrase (Rajasthani Maand / Kesariya feel)
    const melody: Array<[number, number, number]> =
      who === 'babli'
        ? [
            [0.04, 587.33, 0.18],
            [0.2, 659.25, 0.16],
            [0.36, 739.99, 0.2],
            [0.54, 880.0, 0.26],
            [0.8, 739.99, 0.22],
            [1.02, 587.33, 0.46],
          ]
        : who === 'grand'
          ? [
              [0.04, 293.66, 0.18],
              [0.22, 369.99, 0.18],
              [0.4, 440.0, 0.22],
              [0.62, 587.33, 0.3],
              [0.92, 493.88, 0.2],
              [1.1, 587.33, 0.56],
            ]
          : [
              [0.04, 293.66, 0.2],
              [0.24, 329.63, 0.16],
              [0.4, 369.99, 0.22],
              [0.6, 440.0, 0.26],
              [0.84, 493.88, 0.22],
              [1.04, 440.0, 0.2],
              [1.24, 587.33, 0.52],
            ];
    melody.forEach(([o, freq, dur]) => {
      const t = now + o;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = who === 'babli' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      lfo.frequency.value = 6.5;
      lfoG.gain.value = freq * 0.014;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      filt.type = 'bandpass';
      filt.frequency.value = freq * 2.5;
      filt.Q.value = 1.6;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filt);
      filt.connect(g);
      g.connect(bus);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + dur + 0.04);
      lfo.stop(t + dur + 0.04);
    });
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
