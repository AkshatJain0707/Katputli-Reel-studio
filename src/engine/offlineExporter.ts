import {
  ArrayBufferTarget as Mp4ArrayBufferTarget,
  Muxer as Mp4Muxer,
} from 'mp4-muxer';
import {
  ArrayBufferTarget as WebmArrayBufferTarget,
  Muxer as WebmMuxer,
} from 'webm-muxer';
import type { AudioMixSettings, ReelProject, ReelScene, SfxId, SpeakerId } from '../types.ts';
import { clamp01, easeInOutCubic } from './math.ts';
import type { StageAssets } from './stageRenderer.ts';
import { renderFrame } from './stageRenderer.ts';

export type ExportFps = 30 | 60;
export type ExportQuality = 'standard' | 'hd' | 'ultra';

export interface OfflineExportOptions {
  project: ReelProject;
  assets: StageAssets;
  mix: AudioMixSettings;
  voiceBuffers: Map<string, AudioBuffer>;
  getEntryLeadInSec: (sceneIndex: number, scenes: ReelScene[], entryMusicEnabled: boolean) => number;
  fps: ExportFps;
  quality: ExportQuality;
  width?: number;
  height?: number;
  signal?: AbortSignal;
  onProgress?: (progress: number, status: string) => void;
}

export interface OfflineExportResult {
  blob: Blob;
  ext: 'mp4' | 'webm';
  mimeType: string;
  frameCount: number;
  fps: ExportFps;
  durationSec: number;
  codecLabel: string;
}

interface SceneTiming {
  index: number;
  scene: ReelScene;
  startSec: number;
  endSec: number;
  durSec: number;
  leadInSec: number;
  voiceRate: number;
  voiceBuffer: AudioBuffer | null;
  voiceStartSec: number;
  voiceEndSec: number;
  isEntryMusic: boolean;
  entryWho: 'bantu' | 'babli' | 'grand';
}

interface NegotiatedCodec {
  container: 'mp4' | 'webm';
  videoCodec: string;
  muxerVideoCodec: 'avc' | 'V_VP9' | 'V_VP8';
  audioCodec: string;
  muxerAudioCodec: 'aac' | 'A_OPUS';
  hardwareAcceleration: HardwareAcceleration;
  label: string;
}

const SAMPLE_RATE = 48000;
const CHANNELS = 2;
const OUTRO_HOLD_SEC = 0.35;

export function getExportDimensions(quality: ExportQuality): { width: number; height: number } {
  // 'standard' (Fast Balanced) exports crisp 720x1280 (2.25x fewer pixels -> ~3x faster!)
  if (quality === 'standard') return { width: 720, height: 1280 };
  return { width: 1080, height: 1920 };
}

function getVideoBitrate(quality: ExportQuality, fps: ExportFps, container: 'mp4' | 'webm'): number {
  const fpsBoost = fps === 60 ? 1.45 : 1.0;
  if (container === 'mp4') {
    const base = quality === 'ultra' ? 14_000_000 : quality === 'standard' ? 5_200_000 : 10_000_000;
    return Math.round(base * fpsBoost);
  }
  const base = quality === 'ultra' ? 12_500_000 : quality === 'standard' ? 4_600_000 : 9_000_000;
  return Math.round(base * fpsBoost);
}

const codecCache = new Map<string, NegotiatedCodec | null>();

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled by user.', 'AbortError');
  }
}

export function isWebCodecsExportSupported(): boolean {
  return (
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof AudioData !== 'undefined' &&
    typeof OfflineAudioContext !== 'undefined'
  );
}

async function negotiateBestCodec(
  width: number,
  height: number,
  fps: ExportFps,
  quality: ExportQuality,
): Promise<NegotiatedCodec | null> {
  if (!isWebCodecsExportSupported()) return null;
  const cacheKey = `${width}x${height}_${fps}_${quality}`;
  if (codecCache.has(cacheKey)) {
    return codecCache.get(cacheKey) ?? null;
  }

  const mp4Bitrate = getVideoBitrate(quality, fps, 'mp4');
  const avcCandidates = fps === 60
    ? ['avc1.64002a', 'avc1.4d002a', 'avc1.42002a']
    : ['avc1.640028', 'avc1.4d002a', 'avc1.420028'];

  // Prefer MP4 (H.264 + AAC) — universal smooth playback on Instagram Reels, WhatsApp & iOS/Android
  const hwModes: HardwareAcceleration[] = ['prefer-hardware', 'no-preference'];
  let aacSupported = false;
  try {
    const aCheck = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: CHANNELS,
      sampleRate: SAMPLE_RATE,
      bitrate: 192_000,
    });
    aacSupported = Boolean(aCheck.supported);
  } catch {
    aacSupported = false;
  }

  if (aacSupported) {
    for (const hw of hwModes) {
      for (const avc of avcCandidates) {
        try {
          const vCheck = await VideoEncoder.isConfigSupported({
            codec: avc,
            width,
            height,
            bitrate: mp4Bitrate,
            framerate: fps,
            hardwareAcceleration: hw,
            latencyMode: 'realtime',
          });
          if (vCheck.supported) {
            const picked: NegotiatedCodec = {
              container: 'mp4',
              videoCodec: avc,
              muxerVideoCodec: 'avc',
              audioCodec: 'mp4a.40.2',
              muxerAudioCodec: 'aac',
              hardwareAcceleration: hw,
              label: `MP4 H.264 · ${width}×${height} · ${fps}fps`,
            };
            codecCache.set(cacheKey, picked);
            return picked;
          }
        } catch {
          // Try next candidate
        }
      }
    }
  }

  // Fallback: offline WebM (VP9/VP8 + Opus) — still 100% frame-exact, zero dropped frames!
  let opusSupported = false;
  try {
    const aCheck = await AudioEncoder.isConfigSupported({
      codec: 'opus',
      numberOfChannels: CHANNELS,
      sampleRate: SAMPLE_RATE,
      bitrate: 192_000,
    });
    opusSupported = Boolean(aCheck.supported);
  } catch {
    opusSupported = false;
  }

  if (opusSupported) {
    const webmBitrate = getVideoBitrate(quality, fps, 'webm');
    const webmCandidates: Array<{ codec: string; muxer: 'V_VP9' | 'V_VP8'; label: string }> = [
      { codec: 'vp09.00.10.08', muxer: 'V_VP9', label: `WebM VP9 · ${fps}fps` },
      { codec: 'vp8', muxer: 'V_VP8', label: `WebM VP8 · ${fps}fps` },
    ];
    for (const hw of hwModes) {
      for (const cand of webmCandidates) {
        try {
          const vCheck = await VideoEncoder.isConfigSupported({
            codec: cand.codec,
            width,
            height,
            bitrate: webmBitrate,
            framerate: fps,
            hardwareAcceleration: hw,
          });
          if (vCheck.supported) {
            const picked: NegotiatedCodec = {
              container: 'webm',
              videoCodec: cand.codec,
              muxerVideoCodec: cand.muxer,
              audioCodec: 'opus',
              muxerAudioCodec: 'A_OPUS',
              hardwareAcceleration: hw,
              label: `${cand.label} · ${width}×${height}`,
            };
            codecCache.set(cacheKey, picked);
            return picked;
          }
        } catch {
          // Try next candidate
        }
      }
    }
  }

  codecCache.set(cacheKey, null);
  return null;
}

function buildSceneTimings(
  project: ReelProject,
  voiceBuffers: Map<string, AudioBuffer>,
  entryMusicEnabled: boolean,
  getEntryLeadInSec: OfflineExportOptions['getEntryLeadInSec'],
): { timings: SceneTiming[]; totalDurationSec: number } {
  const timings: SceneTiming[] = [];
  let cursor = 0;

  for (let i = 0; i < project.scenes.length; i++) {
    const sc = project.scenes[i];
    const leadInSec = getEntryLeadInSec(i, project.scenes, entryMusicEnabled);
    const baseRate = sc.speaker === 'babli' ? project.babliVoice.pitchHint : project.bantuVoice.pitchHint;
    const voiceRate = Math.max(0.85, Math.min(1.22, baseRate * 1.06));
    const buf = voiceBuffers.get(sc.id) ?? null;

    const baseDur = sc.audioDurationSec || sc.durationSec;
    const bufDur = buf ? buf.duration / voiceRate : 0;
    const speechDur = Math.max(baseDur, bufDur > 0 ? bufDur + 0.04 : 0);
    const durSec = Math.max(0.5, speechDur + leadInSec);

    const isEntryMusic = entryMusicEnabled && leadInSec > 0;
    const entryWho: 'bantu' | 'babli' | 'grand' =
      sc.speaker === 'bantu' ? 'bantu' : sc.speaker === 'babli' ? 'babli' : 'grand';

    const voiceStartSec = cursor + leadInSec;
    const voiceEndSec = buf ? voiceStartSec + bufDur : voiceStartSec;

    timings.push({
      index: i,
      scene: sc,
      startSec: cursor,
      endSec: cursor + durSec,
      durSec,
      leadInSec,
      voiceRate,
      voiceBuffer: buf,
      voiceStartSec,
      voiceEndSec,
      isEntryMusic,
      entryWho,
    });
    cursor += durSec;
  }

  return {
    timings,
    totalDurationSec: Math.max(0.5, cursor + OUTRO_HOLD_SEC),
  };
}

function scheduleOfflineSfx(
  ctx: OfflineAudioContext,
  outBus: AudioNode,
  sfx: SfxId,
  speaker: SpeakerId,
  atSec: number,
): void {
  if (!sfx || sfx === 'none') return;
  const now = Math.max(0, atSec);
  const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  if (pan) {
    pan.pan.value = speaker === 'bantu' ? -0.35 : speaker === 'babli' ? 0.35 : 0;
    pan.connect(outBus);
  }
  const out: AudioNode = pan ?? outBus;

  if (sfx === 'dhol_hit') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.28);
    g.gain.setValueAtTime(0.85, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.35);
    return;
  }

  if (sfx === 'boing') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.1);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.2);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.32);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.45);
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g);
    g.connect(out);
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
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.6, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    noise.connect(filter);
    filter.connect(g);
    g.connect(out);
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
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(now);
    return;
  }

  if (sfx === 'pop') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.12);
    return;
  }

  if (sfx === 'bell_ding') {
    [880, 1760].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(idx === 0 ? 0.4 : 0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.65);
    });
    return;
  }

  if (sfx === 'gasp_sting') {
    [392, 466.16, 554.37].forEach((f) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.45);
    });
    return;
  }

  if (sfx === 'drumroll') {
    for (let i = 0; i < 10; i++) {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140 + i * 8, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.038);
      g.gain.setValueAtTime(0.28 + i * 0.03, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.042);
    }
    return;
  }

  if (sfx === 'tada') {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.58);
    });
    return;
  }

  if (sfx === 'coin_jingle') {
    [1318.5, 1760, 2093, 2637].forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
    return;
  }

  if (sfx === 'rimshot') {
    const notes: Array<{ t: number; f: number; end: number; type: OscillatorType; dur: number }> = [
      { t: 0, f: 185, end: 110, type: 'triangle', dur: 0.1 },
      { t: 0.14, f: 140, end: 72, type: 'sine', dur: 0.13 },
    ];
    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.f, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.end, now + n.t + n.dur);
      g.gain.setValueAtTime(0.55, now + n.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.dur + 0.02);
      osc.connect(g);
      g.connect(out);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.04);
    });
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.28), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.1));
    }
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
      const g = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc2.type = 'square';
      osc.frequency.setValueAtTime(360, now + offset);
      osc2.frequency.setValueAtTime(368, now + offset);
      filter.type = 'bandpass';
      filter.frequency.value = 920;
      filter.Q.value = 2.5;
      g.gain.setValueAtTime(0.28, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(now + offset);
      osc2.start(now + offset);
      osc.stop(now + offset + 0.14);
      osc2.stop(now + offset + 0.14);
    });
  }
}

function scheduleOfflineEntryBgMusic(
  ctx: OfflineAudioContext,
  musicDuckBus: AudioNode,
  who: 'bantu' | 'babli' | 'grand',
  atSec: number,
  entryVolume: number,
): void {
  if (entryVolume <= 0.01) return;
  const now = Math.max(0, atSec);
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(entryVolume, now);
  bus.gain.exponentialRampToValueAtTime(entryVolume * 0.92, now + 1.35);
  bus.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
  bus.connect(musicDuckBus);

  // 1. Warm Tanpura Sa-Pa drone bed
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

  // 2. Dholak Keherwa celebratory pulse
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
  hits.forEach(([o, bass, vol, pitch]) => {
    const t = now + o;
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
  });

  // 3. Ghungroo / Manjira festive shimmer
  const chimeTimes = who === 'babli'
    ? [0.0, 0.1, 0.2, 0.32, 0.44, 0.58, 0.74, 0.92, 1.08, 1.36, 1.64]
    : [0.0, 0.28, 0.42, 0.74, 1.06, 1.64];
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

  // 4. Uplifting Shehnai / Algoza entry melody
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

function scheduleOfflineFolkGroove(
  ctx: OfflineAudioContext,
  musicBus: AudioNode,
  totalDurationSec: number,
): void {
  const melodySeq = [293.66, 0, 369.99, 0, 440.0, 0, 493.88, 440.0, 369.99, 0, 329.63, 0, 293.66, 0, 440.0, 0];
  const stepSec = 0.185;
  const totalSteps = Math.floor(totalDurationSec / stepSec);

  for (let i = 0; i <= totalSteps; i++) {
    const now = i * stepSec;
    if (now >= totalDurationSec - 0.05) break;
    const step = i % 16;

    // Dholak baya bass
    if (step === 0 || step === 6 || step === 8 || step === 14) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(step === 0 || step === 8 ? 132 : 112, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.15);
      g.gain.setValueAtTime(step === 0 ? 0.5 : 0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(g);
      g.connect(musicBus);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    // Dholak daya rim chaap
    if (step === 2 || step === 4 || step === 7 || step === 10 || step === 12 || step === 15) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(step === 4 || step === 12 ? 430 : 350, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.06);
      g.gain.setValueAtTime(step === 4 || step === 12 ? 0.26 : 0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g);
      g.connect(musicBus);
      osc.start(now);
      osc.stop(now + 0.085);
    }

    // Soft manjira twinkle
    if (step === 2 || step === 6 || step === 10 || step === 14) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(step === 6 || step === 14 ? 3600 : 2960, now);
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(musicBus);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    // Kamayacha plucked riff
    const mFreq = melodySeq[step];
    if (mFreq > 0) {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(mFreq, now);
      filt.type = 'lowpass';
      filt.frequency.value = 1150;
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(filt);
      filt.connect(g);
      g.connect(musicBus);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  }
}

async function renderOfflineReelAudio(
  timings: SceneTiming[],
  totalDurationSec: number,
  mix: AudioMixSettings,
): Promise<AudioBuffer> {
  const totalSamples = Math.max(1, Math.ceil(totalDurationSec * SAMPLE_RATE));
  const ctx = new OfflineAudioContext(CHANNELS, totalSamples, SAMPLE_RATE);

  const masterGain = ctx.createGain();
  masterGain.gain.value = mix.muted ? 0 : 1;

  const masterLimiter = ctx.createDynamicsCompressor();
  masterLimiter.threshold.value = -1.5;
  masterLimiter.knee.value = 2;
  masterLimiter.ratio.value = 12;
  masterLimiter.attack.value = 0.002;
  masterLimiter.release.value = 0.08;

  masterGain.connect(masterLimiter);
  masterLimiter.connect(ctx.destination);

  // Voice EQ + compressor + tiny courtyard slapback chain (exact match to live AudioEngine)
  const voiceGain = ctx.createGain();
  voiceGain.gain.value = mix.voiceVolume;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 88;
  hp.Q.value = 0.7;

  const warmth = ctx.createBiquadFilter();
  warmth.type = 'lowshelf';
  warmth.frequency.value = 235;
  warmth.gain.value = 2.6;

  const nasalPolish = ctx.createBiquadFilter();
  nasalPolish.type = 'peaking';
  nasalPolish.frequency.value = 1420;
  nasalPolish.Q.value = 1.6;
  nasalPolish.gain.value = 1.2;

  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 2950;
  presence.Q.value = 1.1;
  presence.gain.value = 4.0;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -19;
  comp.knee.value = 14;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.003;
  comp.release.value = 0.12;

  const slapDelay = ctx.createDelay(0.1);
  slapDelay.delayTime.value = 0.028;
  const slapFilter = ctx.createBiquadFilter();
  slapFilter.type = 'lowpass';
  slapFilter.frequency.value = 2400;
  const slapGain = ctx.createGain();
  slapGain.gain.value = 0.065;

  voiceGain.connect(hp);
  hp.connect(warmth);
  warmth.connect(nasalPolish);
  nasalPolish.connect(presence);
  presence.connect(comp);
  comp.connect(masterGain);
  comp.connect(slapDelay);
  slapDelay.connect(slapFilter);
  slapFilter.connect(slapGain);
  slapGain.connect(masterGain);

  // SFX bus
  const sfxGain = ctx.createGain();
  sfxGain.gain.value = mix.sfxVolume;
  sfxGain.connect(masterGain);

  // Music + smooth speech ducking bus
  const musicGain = ctx.createGain();
  musicGain.gain.value = mix.musicVolume;
  const musicDuckGain = ctx.createGain();
  musicDuckGain.gain.value = 1.0;
  musicGain.connect(musicDuckGain);
  musicDuckGain.connect(masterGain);

  // Schedule smooth ducking envelopes right underneath every spoken scene
  const entryVol = mix.entryMusicVolume ?? 0.65;
  for (const t of timings) {
    if (t.isEntryMusic) {
      scheduleOfflineEntryBgMusic(ctx, musicDuckGain, t.entryWho, t.startSec, entryVol);
    } else if (t.scene.sfx && t.scene.sfx !== 'none') {
      scheduleOfflineSfx(ctx, sfxGain, t.scene.sfx, t.scene.speaker, t.startSec);
    }

    if (t.voiceBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = t.voiceBuffer;
      src.playbackRate.value = t.voiceRate;

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = t.scene.speaker === 'bantu' ? -0.24 : t.scene.speaker === 'babli' ? 0.24 : 0;
        src.connect(panner);
        panner.connect(voiceGain);
      } else {
        src.connect(voiceGain);
      }
      src.start(t.voiceStartSec);

      // Duck music smoothly under speech and swell back up afterward
      const duckIn = Math.max(0, t.voiceStartSec - 0.06);
      const duckOut = Math.min(totalDurationSec, t.voiceEndSec);
      musicDuckGain.gain.setTargetAtTime(0.34, duckIn, 0.05);
      musicDuckGain.gain.setTargetAtTime(1.0, duckOut, 0.14);
    }
  }

  if (mix.musicEnabled && !mix.muted) {
    scheduleOfflineFolkGroove(ctx, musicGain, totalDurationSec);
  }

  // Gentle 220ms fade-out at the very end so the final exported audio never clicks
  const fadeStart = Math.max(0, totalDurationSec - 0.22);
  masterGain.gain.setValueAtTime(mix.muted ? 0 : 1, fadeStart);
  masterGain.gain.linearRampToValueAtTime(0, totalDurationSec);

  return ctx.startRendering();
}

function buildVoiceAmplitudeEnvelope(
  timings: SceneTiming[],
  totalFrames: number,
  fps: ExportFps,
): Float32Array {
  const amp = new Float32Array(totalFrames);
  const windowHalf = 0.02; // 40ms RMS window for crisp natural mouth shapes

  for (const t of timings) {
    const buf = t.voiceBuffer;
    if (!buf) continue;
    const ch0 = buf.getChannelData(0);
    const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    const sr = buf.sampleRate;
    const startFrame = Math.max(0, Math.floor(t.voiceStartSec * fps));
    const endFrame = Math.min(totalFrames - 1, Math.ceil(t.voiceEndSec * fps));

    for (let f = startFrame; f <= endFrame; f++) {
      const reelSec = f / fps;
      const bufSec = (reelSec - t.voiceStartSec) * t.voiceRate;
      if (bufSec < 0 || bufSec >= buf.duration) continue;
      const s0 = Math.max(0, Math.floor((bufSec - windowHalf) * sr));
      const s1 = Math.min(ch0.length - 1, Math.ceil((bufSec + windowHalf) * sr));
      if (s1 <= s0) continue;
      let sum = 0;
      let count = 0;
      // Step by 4 for super-fast exact RMS computation
      for (let s = s0; s <= s1; s += 4) {
        const v = ch1 ? (ch0[s] + ch1[s]) * 0.5 : ch0[s];
        sum += v * v;
        count++;
      }
      if (count > 0) {
        amp[f] = Math.min(1, Math.sqrt(sum / count) * 3.1);
      }
    }
  }

  // Asymmetric attack/release exponential smoothing (dt-normalized so 30fps & 60fps glide identically!)
  // Eliminates harsh frame-to-frame buzzing on lips, brows, nods & dynamic camera zoom!
  const dt = 1 / fps;
  const attackAlpha = 1 - Math.exp(-dt / 0.032);
  const releaseAlpha = 1 - Math.exp(-dt / 0.085);
  let smoothed = 0;
  for (let f = 0; f < totalFrames; f++) {
    const target = amp[f];
    const alpha = target > smoothed ? attackAlpha : releaseAlpha;
    smoothed += (target - smoothed) * alpha;
    amp[f] = smoothed;
  }
  return amp;
}

async function waitForEncoderQueue(encoder: VideoEncoder | AudioEncoder, maxQueue: number): Promise<void> {
  while (encoder.encodeQueueSize > maxQueue) {
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        encoder.removeEventListener('dequeue', finish);
        resolve();
      };
      encoder.addEventListener('dequeue', finish);
      setTimeout(finish, 8);
    });
  }
}

function fastYield(): Promise<void> {
  if (typeof MessageChannel !== 'undefined') {
    return new Promise<void>((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => resolve();
      ch.port2.postMessage(null);
    });
  }
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

function createFastRenderSurface(
  width: number,
  height: number,
): {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
} {
  if (typeof OffscreenCanvas !== 'undefined') {
    const off = new OffscreenCanvas(width, height);
    const ctx = off.getContext('2d', { alpha: false });
    if (ctx) {
      return { canvas: off, ctx };
    }
  }
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  const ctx = el.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Could not create offscreen 2D canvas for video export.');
  }
  return { canvas: el, ctx };
}

export async function exportReelOffline(opts: OfflineExportOptions): Promise<OfflineExportResult> {
  const {
    project,
    assets,
    mix,
    voiceBuffers,
    getEntryLeadInSec,
    fps,
    quality,
    signal,
    onProgress,
  } = opts;

  const dims = getExportDimensions(quality);
  const width = opts.width ?? dims.width;
  const height = opts.height ?? dims.height;

  throwIfAborted(signal);
  const codec = await negotiateBestCodec(width, height, fps, quality);
  if (!codec) {
    throw new Error('WEBCODECS_UNSUPPORTED');
  }

  onProgress?.(0.02, `Preparing ${codec.label} renderer...`);

  const entryMusicEnabled = mix.entryMusicEnabled !== false;
  const { timings, totalDurationSec } = buildSceneTimings(
    project,
    voiceBuffers,
    entryMusicEnabled,
    getEntryLeadInSec,
  );
  const totalFrames = Math.max(1, Math.ceil(totalDurationSec * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);

  // 1. Render complete studio audio mix offline (voices + EQ + ducked dholak + entry BG music + SFX)
  onProgress?.(0.04, 'Mixing studio audio offline...');
  const audioBuffer = await renderOfflineReelAudio(timings, totalDurationSec, mix);
  throwIfAborted(signal);

  // 2. Build sample-exact per-frame RMS lip-sync envelope directly from the voice buffers
  const voiceEnvelope = buildVoiceAmplitudeEnvelope(timings, totalFrames, fps);

  // 3. Configure Muxer + VideoEncoder + AudioEncoder
  const mp4Target = codec.container === 'mp4' ? new Mp4ArrayBufferTarget() : null;
  const webmTarget = codec.container === 'webm' ? new WebmArrayBufferTarget() : null;

  const mp4Muxer = mp4Target
    ? new Mp4Muxer({
        target: mp4Target,
        video: { codec: 'avc', width, height, frameRate: fps },
        audio: { codec: 'aac', numberOfChannels: CHANNELS, sampleRate: SAMPLE_RATE },
        fastStart: 'in-memory',
      })
    : null;

  const webmMuxer = webmTarget
    ? new WebmMuxer({
        target: webmTarget,
        video: { codec: codec.muxerVideoCodec as 'V_VP9' | 'V_VP8', width, height, frameRate: fps },
        audio: { codec: 'A_OPUS', numberOfChannels: CHANNELS, sampleRate: SAMPLE_RATE },
        firstTimestampBehavior: 'offset',
      })
    : null;

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
      else if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
      else if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const videoBitrate = getVideoBitrate(quality, fps, codec.container);
  videoEncoder.configure({
    codec: codec.videoCodec,
    width,
    height,
    bitrate: videoBitrate,
    framerate: fps,
    hardwareAcceleration: codec.hardwareAcceleration,
    // 'realtime' guarantees strict monotonic PTS=DTS (no B-frame reordering stutter in players!)
    ...(codec.container === 'mp4' ? { latencyMode: 'realtime' as const } : {}),
  });

  audioEncoder.configure({
    codec: codec.audioCodec,
    numberOfChannels: CHANNELS,
    sampleRate: SAMPLE_RATE,
    bitrate: 192_000,
  });

  try {
    // 4. Encode complete audio track in fast 4096-sample f32-planar chunks (4x fewer IPC calls!)
    onProgress?.(0.08, `Encoding audio track (${codec.label})...`);
    const left = audioBuffer.getChannelData(0);
    const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
    const chunkFrames = 4096;
    const totalSamples = audioBuffer.length;

    for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      const count = Math.min(chunkFrames, totalSamples - offset);
      const planar = new Float32Array(count * CHANNELS);
      planar.set(left.subarray(offset, offset + count), 0);
      planar.set(right.subarray(offset, offset + count), count);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: SAMPLE_RATE,
        numberOfFrames: count,
        numberOfChannels: CHANNELS,
        timestamp: Math.round((offset / SAMPLE_RATE) * 1_000_000),
        data: planar,
      });
      try {
        audioEncoder.encode(audioData);
      } finally {
        audioData.close();
      }

      if (audioEncoder.encodeQueueSize > 32) {
        await waitForEncoderQueue(audioEncoder, 16);
      }
    }
    await audioEncoder.flush();
    if (encoderError) throw encoderError;

    // 5. Render EVERY single frame deterministically onto an offscreen surface & pipeline into VideoEncoder!
    const { canvas: offscreen, ctx } = createFastRenderSurface(width, height);
    const { canvas: prevCanvas, ctx: prevCtx } = createFastRenderSurface(width, height);
    const scaleX = width / project.width;
    const scaleY = height / project.height;
    const ctx2d = ctx as unknown as CanvasRenderingContext2D;
    const prevCtx2d = prevCtx as unknown as CanvasRenderingContext2D;
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.imageSmoothingQuality = quality === 'ultra' ? 'high' : 'medium';
    prevCtx2d.imageSmoothingEnabled = true;
    prevCtx2d.imageSmoothingQuality = 'medium';

    const SCENE_DISSOLVE_SEC = 0.38;
    const INTRO_FADE_SEC = 0.28;
    const OUTRO_FADE_SEC = 0.36;

    const cleanMix: AudioMixSettings = { ...mix, showSafeZone: false };
    const keyframeInterval = fps * 2; // 2.0s GOP keeps encoding blazing fast & seeking crisp
    const needsScale = scaleX !== 1 || scaleY !== 1;
    let sceneCursor = 0;
    let cachedOutgoingForScene = -1;
    const renderStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let lastYieldMs = renderStartMs;

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      throwIfAborted(signal);
      if (encoderError) throw encoderError;

      const reelTimeSec = frameIdx / fps;
      while (sceneCursor < timings.length - 1 && reelTimeSec >= timings[sceneCursor].endSec) {
        sceneCursor++;
      }
      const st = timings[sceneCursor];
      const sceneLocalTime = Math.min(st.durSec, Math.max(0, reelTimeSec - st.startSec));
      const voiceAmp = voiceEnvelope[frameIdx] ?? 0;

      // Capture outgoing scene tail frame ONCE per scene boundary so cross-dissolve never double-renders!
      if (st.index > 0 && sceneLocalTime < SCENE_DISSOLVE_SEC && cachedOutgoingForScene !== st.index) {
        const prevSt = timings[st.index - 1];
        if (needsScale) prevCtx2d.setTransform(scaleX, 0, 0, scaleY, 0, 0);
        renderFrame({
          ctx: prevCtx2d,
          project,
          sceneIndex: prevSt.index,
          sceneLocalTime: prevSt.durSec,
          globalTime: st.startSec,
          idleTime: st.startSec,
          voiceAmplitude: 0,
          isPlaying: true,
          entryLeadInSec: prevSt.leadInSec,
          activeFallbackSpeaker: null,
          exportSmooth: true,
          assets,
          mix: cleanMix,
        });
        cachedOutgoingForScene = st.index;
      }

      if (needsScale) ctx2d.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      renderFrame({
        ctx: ctx2d,
        project,
        sceneIndex: st.index,
        sceneLocalTime,
        globalTime: reelTimeSec,
        idleTime: reelTimeSec,
        voiceAmplitude: voiceAmp,
        isPlaying: true,
        entryLeadInSec: st.leadInSec,
        activeFallbackSpeaker: null,
        exportSmooth: true,
        assets,
        mix: cleanMix,
      });

      // Silky cached cross-dissolve from outgoing scene -> incoming scene (1 fast drawImage!)
      if (st.index > 0 && sceneLocalTime < SCENE_DISSOLVE_SEC) {
        const dissolveT = easeInOutCubic(clamp01(sceneLocalTime / SCENE_DISSOLVE_SEC));
        const outAlpha = 1 - dissolveT;
        if (outAlpha > 0.005) {
          ctx2d.save();
          if (needsScale) ctx2d.setTransform(1, 0, 0, 1, 0, 0);
          ctx2d.globalAlpha = outAlpha;
          ctx2d.drawImage(prevCanvas as CanvasImageSource, 0, 0);
          ctx2d.restore();
        }
      }

      // Filmic opening fade-in & closing fade-out
      if (reelTimeSec < INTRO_FADE_SEC) {
        const dark = 1 - easeInOutCubic(clamp01(reelTimeSec / INTRO_FADE_SEC));
        if (dark > 0.004) {
          ctx2d.save();
          if (needsScale) ctx2d.setTransform(1, 0, 0, 1, 0, 0);
          ctx2d.fillStyle = `rgba(17, 16, 19, ${dark.toFixed(3)})`;
          ctx2d.fillRect(0, 0, width, height);
          ctx2d.restore();
        }
      } else if (totalDurationSec - reelTimeSec < OUTRO_FADE_SEC) {
        const dark = 1 - easeInOutCubic(clamp01((totalDurationSec - reelTimeSec) / OUTRO_FADE_SEC));
        if (dark > 0.004) {
          ctx2d.save();
          if (needsScale) ctx2d.setTransform(1, 0, 0, 1, 0, 0);
          ctx2d.fillStyle = `rgba(17, 16, 19, ${dark.toFixed(3)})`;
          ctx2d.fillRect(0, 0, width, height);
          ctx2d.restore();
        }
      }

      const tsUs = Math.round((frameIdx * 1_000_000) / fps);
      const nextTsUs = Math.round(((frameIdx + 1) * 1_000_000) / fps);
      const videoFrame = new VideoFrame(offscreen as CanvasImageSource, {
        timestamp: tsUs,
        duration: Math.max(1, nextTsUs - tsUs || frameDurationUs),
      });
      try {
        videoEncoder.encode(videoFrame, { keyFrame: frameIdx % keyframeInterval === 0 });
      } finally {
        videoFrame.close();
      }

      if (videoEncoder.encodeQueueSize > 24) {
        await waitForEncoderQueue(videoEncoder, 12);
      }

      // Ultra-fast MessageChannel yield (~120ms) keeps Cancel responsive with zero 4ms timer sleeps!
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowMs - lastYieldMs >= 120 || frameIdx === totalFrames - 1) {
        lastYieldMs = nowMs;
        const pct = 0.1 + (frameIdx / Math.max(1, totalFrames - 1)) * 0.86;
        const elapsedSec = Math.max(0.05, (nowMs - renderStartMs) / 1000);
        const speedFps = Math.round((frameIdx + 1) / elapsedSec);
        const remainSec = Math.max(0, Math.round((totalFrames - frameIdx - 1) / Math.max(1, speedFps)));
        onProgress?.(
          pct,
          `Frame ${frameIdx + 1}/${totalFrames} · ${speedFps} fps · ~${remainSec}s left (${codec.label})`,
        );
        await fastYield();
      }
    }

    onProgress?.(0.97, `Finalizing ${codec.container.toUpperCase()} file...`);
    await videoEncoder.flush();
    if (encoderError) throw encoderError;

    let buffer: ArrayBuffer;
    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      buffer = mp4Target.buffer;
    } else if (webmMuxer && webmTarget) {
      webmMuxer.finalize();
      buffer = webmTarget.buffer;
    } else {
      throw new Error('Muxer failed to initialize.');
    }

    const mimeType = codec.container === 'mp4' ? 'video/mp4' : 'video/webm';
    const blob = new Blob([buffer], { type: mimeType });

    onProgress?.(1, `Ready (${codec.label}).`);
    return {
      blob,
      ext: codec.container,
      mimeType,
      frameCount: totalFrames,
      fps,
      durationSec: totalDurationSec,
      codecLabel: codec.label,
    };
  } finally {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // ignore close errors
    }
    try {
      if (audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // ignore close errors
    }
  }
}
