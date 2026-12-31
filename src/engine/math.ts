// Deterministic math & timing utilities adapted from OMEGA Studio v3.0 cookbook

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep01(x: number): number {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
}

export function easeInOutCubic(x: number): number {
  const u = clamp01(x);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeOutBack(x: number): number {
  const u = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

export function easeOutElastic(x: number): number {
  const u = clamp01(x);
  if (u === 0 || u === 1) return u;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -9 * u) * Math.sin((u * 10 - 0.75) * c4) + 1;
}

export function segmentTime(t: number, start: number, end: number): number {
  return end <= start ? 1 : clamp01((t - start) / (end - start));
}

export function springAt(t: number, frequency = 6, damping = 0.72): number {
  if (t <= 0) return 0;
  const z = Math.max(0.001, Math.min(0.999, damping));
  const w = frequency * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * frequency * t) * (Math.cos(w * t) + ((z * frequency) / w) * Math.sin(w * t));
}

/** Quantize time to stepped Katputli cadence (e.g. 12 fps "on twos" inside 24/30 fps timeline) */
export function quantizeTime(t: number, cadenceFps: number): number {
  if (cadenceFps >= 30) return t;
  return Math.floor(t * cadenceFps) / cadenceFps;
}

/** Compute deterministic talking envelope (used when voice audio isn't generated yet) */
export function syntheticTalkEnvelope(t: number, seed: number): number {
  const w1 = Math.sin(t * 14.5 + seed * 1.7) * 0.5 + 0.5;
  const w2 = Math.sin(t * 23.2 + seed * 3.1) * 0.5 + 0.5;
  const pauseGate = Math.sin(t * 2.4 + seed) > -0.62 ? 1 : 0.12;
  return clamp01((w1 * 0.6 + w2 * 0.4) * pauseGate);
}
