import type {
  AudioMixSettings,
  CameraShotId,
  ReelProject,
  ReelScene,
  TransitionId,
} from '../types.ts';
import { drawBackdrop } from './backdrops.ts';
import { resolveLiveExpressions } from './dialogueExpression.ts';
import { drawExpressionFx } from './expressions.ts';
import { drawEducationalInfographic } from './infographics.ts';
import { drawStageProp } from './props.ts';
import { blendSkeletalPose, solveSkeletalPose } from './skeletalPose.ts';
import { drawSkeletalPuppet } from './skeletalPuppet.ts';
import {
  clamp01,
  easeInOutCubic,
  easeOutBack,
  lerp,
  mulberry32,
  quantizeTime,
  syntheticTalkEnvelope,
} from './math.ts';

const conceptImgCache = new Map<string, HTMLImageElement>();
let vignetteCache: { w: number; h: number; canvas: HTMLCanvasElement } | null = null;
function getVignetteCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (vignetteCache && vignetteCache.w === w && vignetteCache.h === h) {
    return vignetteCache.canvas;
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const vctx = c.getContext('2d');
  if (!vctx) return null;
  const vig = vctx.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, h * 0.68);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(10, 6, 8, 0.44)');
  vctx.fillStyle = vig;
  vctx.fillRect(0, 0, w, h);
  vignetteCache = { w, h, canvas: c };
  return c;
}

function imgCacheKey(img: HTMLImageElement | null): string {
  if (!img || !img.complete || img.naturalWidth <= 0) return '';
  const s = img.src || '';
  return `${s.length}:${s.slice(-24)}`;
}

const backdropCache = new Map<string, HTMLCanvasElement>();
function getCachedBackdropCanvas(
  scene: ReelScene,
  w: number,
  h: number,
  seed: number,
  customBgImg: HTMLImageElement | null,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${scene.backdrop}|${w}x${h}|${seed}|${scene.customBackdrop?.enabled ? JSON.stringify({ ...scene.customBackdrop, customImageUrl: '' }) : '0'}|${imgCacheKey(customBgImg)}`;
  const hit = backdropCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const bctx = c.getContext('2d');
  if (!bctx) return null;
  drawBackdrop(bctx, scene.backdrop, w, h, 0.8, 0, seed, scene.customBackdrop, customBgImg);
  if (backdropCache.size > 16) {
    const first = backdropCache.keys().next().value;
    if (first !== undefined) backdropCache.delete(first);
  }
  backdropCache.set(key, c);
  return c;
}

const INFO_CACHE_TOP = 120;
const INFO_CACHE_H = 980;
const infographicCache = new Map<string, HTMLCanvasElement>();
function getCachedInfographicCanvas(
  scene: ReelScene,
  w: number,
  placement: 'top' | 'left' | 'right',
  sceneDur: number,
  conceptImg: HTMLImageElement | null,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const infoKey = scene.infographic ? JSON.stringify({ ...scene.infographic, imageUrl: '' }) : '0';
  const key = `${scene.id}|${placement}|${w}|${scene.popupTitle}|${scene.popupFact}|${infoKey}|${imgCacheKey(conceptImg)}`;
  const hit = infographicCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = INFO_CACHE_H;
  const ictx = c.getContext('2d');
  if (!ictx) return null;
  ictx.translate(0, -INFO_CACHE_TOP);
  // Render settled board (past 0.55s entrance pop, zero float offset)
  drawEducationalInfographic(ictx, scene, w, Math.max(1.2, Math.min(sceneDur * 0.5, 2.0)), Math.max(4, sceneDur), conceptImg, placement);
  if (infographicCache.size > 24) {
    const first = infographicCache.keys().next().value;
    if (first !== undefined) infographicCache.delete(first);
  }
  infographicCache.set(key, c);
  return c;
}
function getConceptImage(url?: string): HTMLImageElement | null {
  if (!url) return null;
  let img = conceptImgCache.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    conceptImgCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export interface StageAssets {
  bantuImg: HTMLImageElement | null;
  babliImg: HTMLImageElement | null;
}

export interface RenderFrameInput {
  ctx: CanvasRenderingContext2D;
  project: ReelProject;
  sceneIndex: number;
  sceneLocalTime: number;
  globalTime: number;
  idleTime?: number;
  voiceAmplitude: number;
  isPlaying: boolean;
  entryLeadInSec?: number;
  activeFallbackSpeaker?: 'bantu' | 'babli' | null;
  exportSmooth?: boolean;
  assets: StageAssets;
  mix: AudioMixSettings;
}

function drawImpactDust(
  ctx: CanvasRenderingContext2D,
  x: number,
  floorY: number,
  t: number,
  active: boolean,
) {
  if (!active) return;
  const p = (t % 1.1) / 1.1;
  if (p > 0.65) return;
  const u = p / 0.65;
  const fade = Math.sin(clamp01(u / 0.2) * (Math.PI / 2)) * Math.pow(1 - u, 1.45);
  ctx.save();
  ctx.fillStyle = `rgba(255, 232, 185, ${(0.44 * fade).toFixed(3)})`;
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 3; i++) {
      const dx = side * (60 + u * (110 + i * 38));
      const dy = -u * (22 + i * 16);
      const r = (18 + i * 8) * (1 - u * 0.45);
      ctx.beginPath();
      ctx.arc(x + dx, floorY + 12 + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.restore();
}

function drawSlideSkidStreaks(
  ctx: CanvasRenderingContext2D,
  x: number,
  floorY: number,
  fromSide: -1 | 1,
  t: number,
) {
  if (t >= 0.92) return;
  const fade = Math.max(0, 1 - t / 0.92);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const len = (95 + i * 32) * fade;
    const sx = x + fromSide * (50 + i * 18);
    const sy = floorY - 26 - (i % 3) * 18;
    ctx.strokeStyle = i % 2 === 0 ? `rgba(255, 224, 102, ${0.72 * fade})` : `rgba(255, 255, 255, ${0.58 * fade})`;
    ctx.lineWidth = Math.max(2, 6 - (i % 3) * 1.4);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + fromSide * len, sy);
    ctx.stroke();
  }
  ctx.restore();
}

function computeCamera(
  shot: CameraShotId,
  t: number,
  dur: number,
  scene: ReelScene,
): { zoom: number; panX: number; panY: number; rot: number; speedLines: number } {
  const u = clamp01(t / Math.max(0.1, dur));
  const ease = easeInOutCubic(u);
  const punch = easeOutBack(clamp01(t / 0.34));

  let shakeX = 0;
  let shakeY = 0;
  if (scene.sfx !== 'none' && t < 0.32 && (scene.energy === 'hyper' || scene.sfx === 'dhol_hit' || scene.sfx === 'record_scratch')) {
    const env = Math.exp(-t * 9.5) * easeInOutCubic(clamp01(t / 0.045));
    shakeX = Math.sin(t * 28) * 6.5 * env;
    shakeY = Math.cos(t * 24) * 4.5 * env;
  }

  switch (shot) {
    case 'close_bantu':
      return {
        zoom: lerp(1.03, 1.12, ease),
        panX: lerp(20, 46, ease) + shakeX,
        panY: lerp(8, 22, ease) + shakeY,
        rot: 0,
        speedLines: 0,
      };
    case 'close_babli':
      return {
        zoom: lerp(1.03, 1.12, ease),
        panX: lerp(-20, -46, ease) + shakeX,
        panY: lerp(8, 22, ease) + shakeY,
        rot: 0,
        speedLines: 0,
      };
    case 'dutch_zoom':
      return {
        zoom: lerp(1.0, 1.09, punch),
        panX: shakeX,
        panY: 16 + shakeY,
        rot: (scene.speaker === 'babli' ? 0.028 : -0.028) * easeOutBack(clamp01(t / 0.42)),
        speedLines: 0,
      };
    case 'pan_reveal':
      return {
        zoom: 1.05,
        panX: lerp(42, -42, ease) + shakeX,
        panY: 10 + shakeY,
        rot: 0,
        speedLines: 0,
      };
    case 'dramatic_push':
      return {
        zoom: lerp(1.0, 1.15, ease),
        panX: shakeX,
        panY: lerp(0, 26, ease) + shakeY,
        rot: 0,
        speedLines: 0,
      };
    case 'whip_pan':
      return {
        zoom: lerp(1.1, 1.02, ease),
        panX: (1 - punch) * (scene.speaker === 'babli' ? 165 : -165) + shakeX,
        panY: 12 + shakeY,
        rot: (1 - punch) * (scene.speaker === 'babli' ? -0.042 : 0.042),
        speedLines: t < 0.42 ? Math.sin(clamp01(t / 0.42) * Math.PI) * 0.48 : 0,
      };
    case 'medium':
      return { zoom: 1.02 + ease * 0.035, panX: shakeX, panY: 8 + shakeY, rot: 0, speedLines: 0 };
    case 'wide':
    default:
      return { zoom: 0.99 + ease * 0.025, panX: shakeX, panY: shakeY, rot: 0, speedLines: 0 };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawPuppetStrings(
  ctx: CanvasRenderingContext2D,
  anchors: Array<{ x: number; y: number }>,
  topRailY: number,
  sway = 0,
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.56)';
  ctx.lineWidth = 2.6;
  anchors.forEach((pt, idx) => {
    const midY = (topRailY + pt.y) * 0.52;
    const bowX = pt.x - sway * (idx === 0 ? 18 : 28);
    ctx.beginPath();
    ctx.moveTo(pt.x, topRailY);
    ctx.quadraticCurveTo(bowX, midY, pt.x, pt.y);
    ctx.stroke();
    ctx.fillStyle = '#E09F3E';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawConfettiBurst(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  seed: number,
) {
  const rnd = mulberry32(seed);
  const colors = ['#FFD166', '#EF476F', '#06D6A0', '#38BDF8', '#FFFFFF', '#FF9F1C'];
  ctx.save();
  for (let i = 0; i < 48; i++) {
    const bx = rnd() * w;
    const startY = -80 - rnd() * 240;
    const speed = 190 + rnd() * 240;
    const sway = Math.sin(t * (2.2 + rnd() * 2.5) + i) * 42;
    const y = (startY + t * speed) % (h + 120);
    const x = bx + sway;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * (2 + rnd() * 4) + i);
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-10, -5, 20, 10);
    ctx.restore();
  }
  ctx.restore();
}

function drawFinalShowdownEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
  t: number,
) {
  ctx.save();

  // 1. Crossing dual theatrical spotlights (Saffron Gold for Bantu & Electric Rose for Babli)
  const sweepL = Math.sin(t * 1.9) * 140;
  const sweepR = -Math.sin(t * 1.9 + 0.8) * 140;

  const drawBeam = (ox: number, tx: number, colorStart: string) => {
    const grad = ctx.createLinearGradient(ox, 0, tx, floorY + 60);
    grad.addColorStop(0, colorStart);
    grad.addColorStop(0.7, colorStart.replace(/[\d.]+\)$/, '0.16)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(ox - 45, -40);
    ctx.lineTo(ox + 45, -40);
    ctx.lineTo(tx + 240, floorY + 60);
    ctx.lineTo(tx - 240, floorY + 60);
    ctx.closePath();
    ctx.fill();
  };

  drawBeam(110, w * 0.34 + sweepL, 'rgba(255, 209, 102, 0.34)');
  drawBeam(w - 110, w * 0.66 + sweepR, 'rgba(255, 93, 143, 0.34)');

  // 2. Repeating Katputli celebratory sky firework bursts
  const bursts = [
    { cx: 190, cy: 290, offset: 0, color: '#FFD166' },
    { cx: w - 190, cy: 330, offset: 0.42, color: '#FF5D8F' },
    { cx: w * 0.5, cy: 245, offset: 0.72, color: '#38BDF8' },
  ];
  bursts.forEach((b) => {
    const p = (t * 0.85 + b.offset) % 1;
    const alpha = p < 0.75 ? Math.sin((p / 0.75) * Math.PI) : 0;
    if (alpha <= 0.04) return;
    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    ctx.translate(b.cx, b.cy);
    const rays = 12;
    for (let r = 0; r < rays; r++) {
      const a = (r / rays) * Math.PI * 2 + b.offset;
      const d0 = 18 + p * 42;
      const d1 = 26 + p * 112;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = Math.max(2, (1 - p) * 6.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * d0, Math.sin(a) * d0);
      ctx.lineTo(Math.cos(a) * d1, Math.sin(a) * d1);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d1, Math.sin(a) * d1, Math.max(2, (1 - p) * 5.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // 3. Rising stage golden embers & celebratory bokeh sparkles
  for (let i = 0; i < 24; i++) {
    const px = 90 + ((i * 193) % (w - 180)) + Math.sin(t * 2.4 + i) * 26;
    const py = floorY - (((t * (95 + (i % 4) * 28) + i * 77) % (h * 0.65)));
    const r = 4 + (i % 3) * 3;
    const alpha = 0.25 + 0.45 * Math.sin(t * 5 + i);
    ctx.fillStyle = i % 2 === 0 ? `rgba(255, 224, 102, ${alpha})` : `rgba(255, 117, 160, ${alpha})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Flashing theatre stage footlights along the floor rim
  const bulbColors = ['#FFD166', '#FF5D8F', '#38BDF8'];
  for (let i = 0; i < 9; i++) {
    const bx = 120 + i * ((w - 240) / 8);
    const by = floorY + 34;
    const pulse = 0.55 + 0.45 * Math.sin(t * 9 + i * 0.85);
    const c = bulbColors[i % bulbColors.length];
    const halo = ctx.createRadialGradient(bx, by, 2, bx, by, 38 * pulse);
    halo.addColorStop(0, c);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(bx, by, 38 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.arc(bx, by, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawShowdownStageClash(
  ctx: CanvasRenderingContext2D,
  w: number,
  floorY: number,
  t: number,
  winner: 'bantu' | 'babli',
  bantuAnchorX: number,
  bantuHeadY: number,
  babliAnchorX: number,
  babliHeadY: number,
) {
  ctx.save();
  const midX = w / 2;
  const midY = floorY - 340;
  const pulse = 1 + Math.sin(t * 11) * 0.08;

  // 1. Center Comedy Clash lightning arc between Bantu & Babli
  const sparkGlow = ctx.createRadialGradient(midX, midY, 8, midX, midY, 130 * pulse);
  sparkGlow.addColorStop(0, 'rgba(255, 232, 120, 0.72)');
  sparkGlow.addColorStop(0.5, 'rgba(255, 93, 143, 0.34)');
  sparkGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = sparkGlow;
  ctx.beginPath();
  ctx.arc(midX, midY, 130 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FFE066';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let arm = -1; arm <= 1; arm += 2) {
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(midX + arm * 52, midY - 22 + Math.sin(t * 24 + arm) * 14);
    ctx.lineTo(midX + arm * 98, midY + 14 + Math.cos(t * 22) * 12);
    ctx.lineTo(midX + arm * 142, midY - 12);
    ctx.stroke();
  }

  // Spiky mini "VS!" medallion at the center clash
  ctx.save();
  ctx.translate(midX, midY);
  ctx.rotate(Math.sin(t * 6) * 0.12);
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 + t * 1.4;
    const r = i % 2 === 0 ? 48 : 30;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#FF3B6B';
  ctx.fill();
  ctx.strokeStyle = '#1A1110';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.font = '900 24px "Fraunces", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFE8A3';
  ctx.fillText('VS!', 0, 2);
  ctx.restore();

  // 2. Bouncy Golden Winner Crown floating over winner puppet
  const winX = winner === 'babli' ? babliAnchorX : bantuAnchorX;
  const winY = (winner === 'babli' ? babliHeadY : bantuHeadY) - 66 + Math.sin(t * 6.8) * 10;
  ctx.save();
  ctx.translate(winX, winY);
  ctx.rotate(Math.sin(t * 4.2) * 0.08);
  ctx.fillStyle = '#FFD166';
  ctx.strokeStyle = '#241410';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-36, 18);
  ctx.lineTo(-42, -16);
  ctx.lineTo(-16, 2);
  ctx.lineTo(0, -26);
  ctx.lineTo(16, 2);
  ctx.lineTo(42, -16);
  ctx.lineTo(36, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  [
    [-42, -16, '#FF5D8F'],
    [0, -26, '#38BDF8'],
    [42, -16, '#16A34A'],
  ].forEach(([jx, jy, jc]) => {
    ctx.fillStyle = jc as string;
    ctx.beginPath();
    ctx.arc(jx as number, jy as number, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();

  // 3. Orbiting comic dizzy/laugh stars over the roasted/humbled puppet
  const loserX = winner === 'babli' ? bantuAnchorX : babliAnchorX;
  const loserY = (winner === 'babli' ? bantuHeadY : babliHeadY) - 48;
  for (let s = 0; s < 3; s++) {
    const a = t * 4.6 + (s * Math.PI * 2) / 3;
    const sx = loserX + Math.cos(a) * 52;
    const sy = loserY + Math.sin(a) * 16;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t * 5 + s);
    ctx.fillStyle = '#FFE066';
    ctx.strokeStyle = '#241410';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const sa = (k * Math.PI) / 5;
      const sr = k % 2 === 0 ? 11 : 5;
      const x = Math.cos(sa) * sr;
      const y = Math.sin(sa) * sr;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawComicStamp(
  ctx: CanvasRenderingContext2D,
  stamp: string | undefined,
  w: number,
  t: number,
  sceneDur: number,
  speaker: 'bantu' | 'babli' | 'both',
) {
  const label = stamp?.trim();
  if (!label) return;
  const endAt = Math.min(2.4, Math.max(0.7, sceneDur - 0.14));
  if (t < 0.08 || t > endAt) return;
  const pop = easeOutBack(clamp01((t - 0.08) / 0.3));
  const fadeIn = easeInOutCubic(clamp01((t - 0.08) / 0.18));
  const fadeOut = easeInOutCubic(clamp01((endAt - t) / 0.36));
  const fade = Math.min(fadeIn, fadeOut);
  const cx = speaker === 'babli' ? w * 0.8 : speaker === 'bantu' ? w * 0.2 : w * 0.5;
  const cy = 415 + Math.sin(t * 6.5) * 4.5;

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(cx, cy);
  ctx.rotate((speaker === 'babli' ? -0.18 : 0.16) + Math.sin(t * 9) * 0.028);
  ctx.scale(lerp(0.72, 1.05, pop), lerp(0.72, 1.05, pop));

  // Offset comic drop shadow
  const spikes = 14;
  ctx.save();
  ctx.translate(7, 8);
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i * Math.PI) / spikes;
    const rx = i % 2 === 0 ? 142 : 98;
    const ry = i % 2 === 0 ? 78 : 50;
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();
  ctx.restore();

  // Starburst comic polygon
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i * Math.PI) / spikes;
    const rx = i % 2 === 0 ? 142 : 98;
    const ry = i % 2 === 0 ? 78 : 50;
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = speaker === 'babli' ? '#FF3B6B' : '#FFC300';
  ctx.fill();
  ctx.strokeStyle = '#1A1110';
  ctx.lineWidth = 7.5;
  ctx.stroke();

  ctx.font = '900 38px "Fraunces", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = speaker === 'babli' ? '#FFFFFF' : '#1A1110';
  ctx.fillText(label.toUpperCase().slice(0, 10), 0, 2);
  ctx.restore();
}

function drawTransitionOverlay(
  ctx: CanvasRenderingContext2D,
  transition: TransitionId | undefined,
  w: number,
  h: number,
  t: number,
) {
  const dur = 0.55;
  if (!transition || transition === 'cut' || t >= dur) return;
  const p = clamp01(t / dur);
  const e = easeInOutCubic(p);
  ctx.save();

  if (transition === 'whip_flash') {
    // Silky bell-curve golden glow (never slams white on frame 0!)
    const flash = Math.sin(p * Math.PI) * 0.48;
    ctx.fillStyle = `rgba(255, 240, 200, ${flash.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  } else if (transition === 'iris_wipe') {
    // Soft feathered radial iris reveal
    const maxR = Math.hypot(w, h) * 0.68;
    const r = lerp(40, maxR, e);
    const feather = 180;
    const grad = ctx.createRadialGradient(w / 2, h * 0.48, Math.max(1, r - feather), w / 2, h * 0.48, r + feather * 0.4);
    grad.addColorStop(0, 'rgba(17, 16, 19, 0)');
    grad.addColorStop(1, `rgba(17, 16, 19, ${(1 - e * 0.85).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (transition === 'gold_shimmer') {
    const x = lerp(-w * 0.55, w * 1.55, e);
    const grad = ctx.createLinearGradient(x - 320, 0, x + 320, 0);
    grad.addColorStop(0, 'rgba(224,159,62,0)');
    grad.addColorStop(0.5, `rgba(255,228,150,${(0.58 * Math.sin(p * Math.PI)).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(224,159,62,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (transition === 'curtain_slash') {
    const gap = lerp(0, w * 0.62, e);
    const edgeAlpha = 1 - Math.pow(e, 2.2);
    ctx.globalAlpha = edgeAlpha;
    const leftW = Math.max(0, w / 2 - gap);
    if (leftW > 0) {
      const lGrad = ctx.createLinearGradient(0, 0, leftW + 40, 0);
      lGrad.addColorStop(0, '#5A0E19');
      lGrad.addColorStop(0.86, '#7A1624');
      lGrad.addColorStop(1, 'rgba(255, 209, 102, 0.85)');
      ctx.fillStyle = lGrad;
      ctx.fillRect(0, 0, leftW, h);

      const rGrad = ctx.createLinearGradient(w - leftW - 40, 0, w, 0);
      rGrad.addColorStop(0, 'rgba(255, 209, 102, 0.85)');
      rGrad.addColorStop(0.14, '#7A1624');
      rGrad.addColorStop(1, '#5A0E19');
      ctx.fillStyle = rGrad;
      ctx.fillRect(w / 2 + gap, 0, leftW, h);
    }
  }

  ctx.restore();
}

function drawSafeZoneOverlay(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  const topSafe = h * 0.14;
  const bottomSafe = h * 0.25;
  const rightRail = w * 0.14;

  ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
  ctx.fillRect(0, 0, w, topSafe);
  ctx.fillRect(0, h - bottomSafe, w, bottomSafe);
  ctx.fillRect(w - rightRail, topSafe, rightRail, h - topSafe - bottomSafe);

  ctx.strokeStyle = 'rgba(252, 165, 165, 0.8)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(0, topSafe);
  ctx.lineTo(w, topSafe);
  ctx.moveTo(0, h - bottomSafe);
  ctx.lineTo(w, h - bottomSafe);
  ctx.moveTo(w - rightRail, topSafe);
  ctx.lineTo(w - rightRail, h - bottomSafe);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '600 24px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(254, 226, 226, 0.9)';
  ctx.fillText('TOP UI ZONE (14%)', 30, 56);
  ctx.fillText('CAPTION / REELS UI ZONE (25%)', 30, h - bottomSafe + 48);
  ctx.restore();
}

function drawEducationalPopup(
  ctx: CanvasRenderingContext2D,
  scene: ReelScene,
  w: number,
  sceneLocalTime: number,
  sceneDur: number,
) {
  if (!scene.popupTitle && !scene.popupFact) return;
  const inAnim = easeOutBack(clamp01((sceneLocalTime - 0.14) / 0.44));
  const inFade = easeInOutCubic(clamp01((sceneLocalTime - 0.12) / 0.28));
  const outFade = easeInOutCubic(clamp01((sceneDur - sceneLocalTime) / 0.34));
  const alpha = Math.min(inFade, outFade);
  if (alpha <= 0.01) return;

  const cardW = 860;
  const cardH = 190;
  const cx = w / 2;
  const cy = 370;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy - (1 - inAnim) * 32 + (1 - outFade) * 18);
  const sc = lerp(0.88, 1.0, inAnim) * lerp(0.95, 1.0, outFade);
  ctx.scale(sc, sc);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  drawRoundedRect(ctx, -cardW / 2 + 10, -cardH / 2 + 12, cardW, cardH, 26);
  ctx.fill();

  const grad = ctx.createLinearGradient(0, -cardH / 2, 0, cardH / 2);
  grad.addColorStop(0, '#FFF8E8');
  grad.addColorStop(1, '#F3E3C3');
  ctx.fillStyle = grad;
  drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 26);
  ctx.fill();

  ctx.strokeStyle = '#9B2226';
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.strokeStyle = '#E09F3E';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, -cardW / 2 + 12, -cardH / 2 + 12, cardW - 24, cardH - 24, 18);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = '700 24px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#9B2226';
  ctx.fillText((scene.popupLabel || 'Fact').toUpperCase(), 0, -48);

  ctx.font = '700 46px "Fraunces", serif';
  ctx.fillStyle = '#1D1412';
  ctx.fillText(scene.popupTitle, 0, 4, cardW - 84);

  ctx.font = '600 27px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#3F2E27';
  const lines = wrapTextLines(ctx, scene.popupFact, cardW - 96).slice(0, 2);
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, 0, 46 + idx * 32, cardW - 90);
  });

  ctx.restore();
}

function drawIntroHookBanner(
  ctx: CanvasRenderingContext2D,
  title: string,
  w: number,
  t: number,
  hasTallBoard = false,
) {
  if (t > 1.9) return;
  const inAnim = easeOutBack(clamp01(t / 0.42));
  const inFade = easeInOutCubic(clamp01(t / 0.26));
  const outFade = easeInOutCubic(clamp01((1.9 - t) / 0.42));
  ctx.save();
  ctx.globalAlpha = Math.min(inFade, outFade);
  ctx.translate(w / 2, (hasTallBoard ? 168 : 210) - (1 - inFade) * 20 - (1 - outFade) * 16);
  ctx.scale(lerp(0.88, 1, inAnim), lerp(0.88, 1, inAnim));

  const bw = 820;
  const bh = 66;
  ctx.fillStyle = '#9B2226';
  drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 14);
  ctx.fill();
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.font = '700 30px "Fraunces", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFF8E8';
  ctx.fillText(title, 0, 2, bw - 48);
  ctx.restore();
}

function drawEndCardStamp(
  ctx: CanvasRenderingContext2D,
  w: number,
  t: number,
  sceneDur: number,
) {
  const remain = sceneDur - t;
  if (remain > 2.4) return;
  const enter = easeOutBack(clamp01((2.4 - remain) / 0.42));
  const fadeIn = easeInOutCubic(clamp01((2.4 - remain) / 0.3));
  ctx.save();
  ctx.globalAlpha = fadeIn;
  ctx.translate(w / 2, 1456 + (1 - fadeIn) * 22);
  ctx.scale(lerp(0.86, 1, enter), lerp(0.86, 1, enter));

  const bw = 680;
  const bh = 62;
  ctx.fillStyle = '#9B2226';
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 4.5;
  drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 31);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 26px "Fraunces", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFE8A3';
  ctx.fillText('Follow Bantu Babli ki Kaksha!', 0, 2, bw - 56);
  ctx.restore();
}

function drawTalkArcs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: -1 | 1,
  talkEnergy: number,
  animT: number,
  isHyper: boolean,
) {
  const masterFade = easeInOutCubic(clamp01((talkEnergy - 0.2) / 0.26));
  if (masterFade <= 0.01) return;
  ctx.save();
  const baseColor = side === -1 ? '255, 209, 102' : '255, 117, 143';
  const dir = -side; // arc points inward toward the other puppet
  const rings = talkEnergy > 0.72 || isHyper ? 3 : 2;
  const pulse = Math.sin(animT * (isHyper ? 22 : 16));
  ctx.lineCap = 'round';
  for (let i = 1; i <= rings; i++) {
    const bounce = Math.sin(animT * 18 - i * 0.9) * 5.5;
    const r = 32 + i * 24 + talkEnergy * 20 + bounce;
    const span = 0.52 + talkEnergy * 0.16 + (isHyper ? 0.08 : 0);
    const startA = dir > 0 ? -span : Math.PI - span;
    const endA = dir > 0 ? span : Math.PI + span;
    const alpha = Math.max(0, (0.88 - i * 0.16) * (0.78 + 0.22 * pulse) * masterFade);
    ctx.strokeStyle = `rgba(${baseColor}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(3, 7.5 - i * 1.3 + (isHyper ? 1.2 : 0));
    ctx.beginPath();
    ctx.arc(x, y, r, startA, endA);
    ctx.stroke();
  }
  // Tiny comic syllable sparks on loud vocal peaks
  if (talkEnergy > 0.66) {
    const sparkAlpha = Math.min(1, (talkEnergy - 0.62) * 2.2);
    ctx.strokeStyle = `rgba(255, 245, 200, ${sparkAlpha.toFixed(2)})`;
    ctx.lineWidth = 4;
    for (let s = -1; s <= 1; s++) {
      const a = (dir > 0 ? 0 : Math.PI) + s * 0.62 + Math.sin(animT * 22 + s) * 0.08;
      const r0 = 104 + talkEnergy * 18;
      const r1 = r0 + 18 + (isHyper ? 10 : 0);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBeatPopSparks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  beatAge: number,
  who: 'bantu' | 'babli',
  isHyper: boolean,
) {
  const windowDur = isHyper ? 0.38 : 0.28;
  if (beatAge < 0 || beatAge > windowDur) return;
  const p = beatAge / windowDur;
  const easeOut = 1 - Math.pow(1 - p, 3);
  const alpha = Math.pow(1 - p, 1.45);
  const count = isHyper ? 10 : 7;
  const baseR = (isHyper ? 115 : 88) + easeOut * (isHyper ? 118 : 84);
  const color = who === 'bantu' ? `rgba(255, 224, 102, ${alpha.toFixed(2)})` : `rgba(255, 132, 178, ${alpha.toFixed(2)})`;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (who === 'bantu' ? 0.25 : -0.25) + p * 0.22;
    const len = (isHyper ? 34 : 24) * (1 - p * 0.38);
    ctx.strokeStyle = i % 2 === 0 ? color : `rgba(255, 250, 232, ${(alpha * 0.9).toFixed(2)})`;
    ctx.lineWidth = (isHyper ? 7 : 5) * (1 - p * 0.45);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (baseR - len * 0.4), Math.sin(a) * (baseR - len * 0.4));
    ctx.lineTo(Math.cos(a) * (baseR + len), Math.sin(a) * (baseR + len));
    ctx.stroke();

    // Small 4-point comic diamond twinkle on alternating spokes
    if (i % 2 === 0) {
      const sx = Math.cos(a + 0.18) * (baseR + len * 0.3);
      const sy = Math.sin(a + 0.18) * (baseR + len * 0.3);
      const sr = (isHyper ? 12 : 8.5) * (1 - p * 0.55);
      ctx.fillStyle = `rgba(255, 248, 214, ${(alpha * 0.95).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.lineTo(sx + sr * 0.35, sy - sr * 0.35);
      ctx.lineTo(sx + sr, sy);
      ctx.lineTo(sx + sr * 0.35, sy + sr * 0.35);
      ctx.lineTo(sx, sy + sr);
      ctx.lineTo(sx - sr * 0.35, sy + sr * 0.35);
      ctx.lineTo(sx - sr, sy);
      ctx.lineTo(sx - sr * 0.35, sy - sr * 0.35);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

interface CachedCaptionLayout {
  fontSize: number;
  lineH: number;
  boxH: number;
  boxY: number;
  spaceWidth: number;
  lines: Array<{
    startX: number;
    words: Array<{ text: string; w: number; xOffset: number; idx: number }>;
  }>;
}

const captionLayoutCache = new Map<string, CachedCaptionLayout>();

function getCaptionLayout(
  ctx: CanvasRenderingContext2D,
  cleanText: string,
  w: number,
  maxW: number,
): CachedCaptionLayout {
  const cached = captionLayoutCache.get(cleanText);
  if (cached) return cached;

  let fontSize = 42;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  let wrapped = wrapTextLines(ctx, cleanText, maxW - 56);
  if (wrapped.length > 3) {
    fontSize = 35;
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    wrapped = wrapTextLines(ctx, cleanText, maxW - 52);
  }
  wrapped = wrapped.slice(0, 4);
  const lineH = Math.round(fontSize * 1.32);
  const boxH = wrapped.length * lineH + 70;
  const boxY = 1405 - boxH;
  const spaceWidth = ctx.measureText(' ').width;

  let globalWordIdx = 0;
  const lines = wrapped.map((line) => {
    const lineWords = line.split(/\s+/);
    const totalW = ctx.measureText(line).width;
    const startX = w / 2 - totalW / 2;
    let xOff = 0;
    const measuredWords = lineWords.map((lw) => {
      const ww = ctx.measureText(lw).width;
      const entry = { text: lw, w: ww, xOffset: xOff, idx: globalWordIdx };
      xOff += ww + spaceWidth;
      globalWordIdx++;
      return entry;
    });
    return { startX, words: measuredWords };
  });

  const layout: CachedCaptionLayout = { fontSize, lineH, boxH, boxY, spaceWidth, lines };
  if (captionLayoutCache.size > 48) {
    const firstKey = captionLayoutCache.keys().next().value;
    if (firstKey !== undefined) captionLayoutCache.delete(firstKey);
  }
  captionLayoutCache.set(cleanText, layout);
  return layout;
}

function drawKineticCaption(
  ctx: CanvasRenderingContext2D,
  scene: ReelScene,
  w: number,
  sceneLocalTime: number,
  sceneDur: number,
  liveCaptionText?: string,
  activeSpeakerOverride?: 'bantu' | 'babli',
  beatProgressOverride?: number,
) {
  const rawCaption = liveCaptionText ?? (scene.dialogue || scene.captionText || '');
  const cleanText = rawCaption
    .replace(/<[^>]+>/g, '')
    .replace(/\b(?:Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanText) return;

  const capIn = easeInOutCubic(clamp01(sceneLocalTime / 0.24));
  const capOut = easeInOutCubic(clamp01((sceneDur - sceneLocalTime) / 0.24));
  const capAlpha = Math.min(capIn, capOut);
  if (capAlpha <= 0.01) return;

  const displaySpeaker = activeSpeakerOverride ?? scene.speaker;
  const speakerLabel =
    displaySpeaker === 'bantu'
      ? 'Bantu Bhaiyaa'
      : displaySpeaker === 'babli'
        ? 'Babli Bhabi'
        : 'Bantu & Babli';

  const speakerAccent = displaySpeaker === 'babli' ? '#FF5D8F' : displaySpeaker === 'bantu' ? '#FFB703' : '#38BDF8';

  ctx.save();
  ctx.globalAlpha = capAlpha;
  ctx.translate(0, (1 - capIn) * 16 - (1 - capOut) * 10);
  ctx.textAlign = 'center';
  const maxW = 900;
  const layout = getCaptionLayout(ctx, cleanText, w, maxW);
  const { fontSize, lineH, boxH, boxY, lines } = layout;

  const totalWords = lines.reduce((acc, l) => acc + l.words.length, 0);
  const progress =
    typeof beatProgressOverride === 'number'
      ? clamp01(beatProgressOverride)
      : clamp01(sceneLocalTime / Math.max(0.2, sceneDur * 0.94));
  const activeIdx = Math.min(Math.max(0, totalWords - 1), Math.floor(progress * totalWords));

  ctx.fillStyle = 'rgba(15, 11, 14, 0.87)';
  drawRoundedRect(ctx, (w - maxW) / 2, boxY, maxW, boxH, 24);
  ctx.fill();
  ctx.strokeStyle = speakerAccent;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = speakerAccent;
  ctx.fillText(speakerLabel, w / 2, boxY + 34);

  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'left';
  lines.forEach((line, lineIdx) => {
    const baselineY = boxY + 46 + fontSize + lineIdx * lineH;
    line.words.forEach((lw) => {
      const cursorX = line.startX + lw.xOffset;
      const isHighlighted = lw.idx === activeIdx;
      const isSpoken = lw.idx <= activeIdx;

      if (isHighlighted) {
        ctx.fillStyle = speakerAccent;
        drawRoundedRect(ctx, cursorX - 7, baselineY - fontSize + 2, lw.w + 14, fontSize + 10, 10);
        ctx.fill();
        ctx.fillStyle = '#141013';
      } else {
        ctx.fillStyle = isSpoken ? '#FFFFFF' : 'rgba(245, 241, 235, 0.68)';
      }

      ctx.fillText(lw.text, cursorX, baselineY);
    });
  });

  ctx.restore();
}

function drawSpeedLines(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, t: number) {
  if (amount <= 0.02) return;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.strokeStyle = `rgba(255, 243, 196, ${amount * 0.42})`;
  ctx.lineWidth = 6;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + t * 1.45;
    const pulse = Math.sin(t * 9 + i * 1.7) * 28;
    const r0 = 360 + (i % 3) * 80 + pulse;
    const r1 = 1280;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderFrame(input: RenderFrameInput): void {
  const { ctx, project, sceneIndex, sceneLocalTime, globalTime, voiceAmplitude, assets, mix } = input;
  const w = project.width;
  const h = project.height;
  const scene = project.scenes[Math.max(0, Math.min(sceneIndex, project.scenes.length - 1))];
  if (!scene) return;

  const sceneDur = Math.max(0.5, scene.audioDurationSec || scene.durationSec);
  // Use live idleTime while paused so puppets breathe, blink, glance & act alive immediately!
  const clockT = input.isPlaying ? sceneLocalTime : (input.idleTime ?? sceneLocalTime);
  const globalClockT = input.isPlaying ? globalTime : (input.idleTime ?? globalTime);
  const animT = input.exportSmooth ? clockT : quantizeTime(clockT, project.cadenceFps);
  const globalAnimT = input.exportSmooth ? globalClockT : quantizeTime(globalClockT, project.cadenceFps);

  const cam = computeCamera(scene.cameraShot, sceneLocalTime, sceneDur, scene);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (!input.exportSmooth) {
    ctx.imageSmoothingQuality = 'high';
  }

  // 1. Painted Rajasthani backdrop (cached offscreen during export for blazing speed!)
  const customBgImg = scene.customBackdrop?.enabled
    ? getConceptImage(scene.customBackdrop.customImageUrl)
    : null;
  const cachedBg = input.exportSmooth
    ? getCachedBackdropCanvas(scene, w, h, project.seed, customBgImg)
    : null;
  if (cachedBg) {
    ctx.drawImage(cachedBg, 0, 0);
  } else {
    ctx.clearRect(0, 0, w, h);
    drawBackdrop(
      ctx,
      scene.backdrop,
      w,
      h,
      globalAnimT,
      cam.panX,
      project.seed,
      scene.customBackdrop,
      customBgImg,
    );
  }

  // Sync expression beats & lip movement cleanly AFTER any entry BG music lead-in!
  const leadIn = input.isPlaying ? Math.max(0, input.entryLeadInSec ?? 0) : 0;
  const inEntryMusicIntro = input.isPlaying && leadIn > 0.05 && sceneLocalTime < leadIn;
  const speechClock = input.isPlaying ? Math.max(0, sceneLocalTime - leadIn) : clockT % sceneDur;
  const speechDur = Math.max(0.4, sceneDur - leadIn);

  // Resolve live dialogue-to-expression beat BEFORE camera transform so camera reacts dynamically to hyper beats!
  const dualFirstHalf = speechClock < speechDur * 0.5;
  const fallbackSpeaker: 'bantu' | 'babli' =
    scene.speaker === 'babli'
      ? 'babli'
      : scene.speaker === 'bantu'
        ? 'bantu'
        : input.activeFallbackSpeaker || (dualFirstHalf ? 'bantu' : 'babli');
  const liveBeat = resolveLiveExpressions(
    scene,
    speechClock,
    speechDur,
    fallbackSpeaker,
  );
  const bantuActive = liveBeat.speaker === 'bantu';
  const babliActive = liveBeat.speaker === 'babli';

  const talkEnergy = inEntryMusicIntro
    ? 0.06
    : voiceAmplitude > 0.02
      ? clamp01(voiceAmplitude * 2.4)
      : input.isPlaying
        ? syntheticTalkEnvelope(speechClock, sceneIndex + project.seed)
        : 0.22 + (0.5 + 0.5 * Math.sin(clockT * 6.0)) * 0.55;

  const isHyperBeat = liveBeat.energy === 'hyper';
  const beatAge = liveBeat.activeBeat
    ? Math.max(0, ((input.isPlaying ? sceneLocalTime : clockT % sceneDur) - liveBeat.activeBeat.startRatio * sceneDur))
    : sceneLocalTime;
  const beatPunch = isHyperBeat
    ? Math.exp(-beatAge * 5.2) * easeInOutCubic(clamp01(beatAge / 0.06))
    : liveBeat.energy === 'normal'
      ? Math.exp(-beatAge * 6.0) * easeInOutCubic(clamp01(beatAge / 0.06)) * 0.42
      : 0;
  const voiceBoom = input.isPlaying ? Math.max(0, talkEnergy - 0.68) / 0.32 : 0;
  const dynShakeX = isHyperBeat ? Math.sin(animT * 28) * (5.2 * beatPunch) : 0;
  const dynShakeY = isHyperBeat ? Math.cos(animT * 24) * (3.8 * beatPunch) : 0;
  const dynZoom = cam.zoom * (1 + beatPunch * 0.048 + voiceBoom * 0.02);
  const dynRot = cam.rot + voiceBoom * (bantuActive ? -0.006 : 0.006);

  // 2. Final Showdown theatre beams, fireworks & confetti celebration bursts!
  const isFinalShowdown =
    sceneIndex === project.scenes.length - 1 ||
    (scene.action === 'victory_dance' && scene.speaker === 'both');

  if (isFinalShowdown) {
    drawFinalShowdownEffect(ctx, w, h, 1228, globalAnimT);
  }

  if (
    isFinalShowdown ||
    scene.action === 'victory_dance' ||
    scene.sfx === 'tada' ||
    (isHyperBeat && (liveBeat.speakerExpr === 'mindblown' || liveBeat.speakerExpr === 'rofl'))
  ) {
    drawConfettiBurst(ctx, w, h, globalAnimT, project.seed + sceneIndex * 17);
  }

  // 3. Camera space transform (steady & cinematic, never chaotic!)
  ctx.save();
  ctx.translate(w / 2 + cam.panX + dynShakeX, h / 2 + cam.panY + dynShakeY);
  ctx.rotate(dynRot);
  ctx.scale(dynZoom, dynZoom);
  ctx.translate(-w / 2, -h / 2);

  const cw = 540;
  const ch = 590;
  const floorY = 1228;
  // Single-speaker stage: hide the silent next character so the explanation gets HUGE clean space!
  const isSingleSpeaker = scene.speaker === 'bantu' || scene.speaker === 'babli';
  const bantuBaseX = isSingleSpeaker ? 248 : 288;
  const babliBaseX = isSingleSpeaker ? 832 : 792;

  const bantuExpr = bantuActive ? liveBeat.speakerExpr : liveBeat.listenerExpr;
  const babliExpr = babliActive ? liveBeat.speakerExpr : liveBeat.listenerExpr;

  const bantuPoseRaw = solveSkeletalPose(
    'bantu',
    bantuActive ? liveBeat.action : scene.action,
    bantuExpr,
    animT,
    sceneDur,
    bantuActive,
    bantuActive ? talkEnergy : 0,
    liveBeat.energy,
    beatAge,
  );
  const babliPoseRaw = solveSkeletalPose(
    'babli',
    babliActive ? liveBeat.action : scene.action,
    babliExpr,
    animT,
    sceneDur,
    babliActive,
    babliActive ? talkEnergy : 0,
    liveBeat.energy,
    beatAge,
  );

  // Smoothly cross-blend poses across dialogue beat boundaries & 1.75s action handoffs (zero 1-frame snaps!)
  let bantuPose = bantuPoseRaw;
  let babliPose = babliPoseRaw;
  if (liveBeat.transitionBlend < 0.999) {
    const prevBantuActive = liveBeat.prevSpeaker === 'bantu';
    const prevBabliActive = liveBeat.prevSpeaker === 'babli';
    const prevBantuExpr = prevBantuActive ? liveBeat.prevSpeakerExpr : liveBeat.prevListenerExpr;
    const prevBabliExpr = prevBabliActive ? liveBeat.prevSpeakerExpr : liveBeat.prevListenerExpr;
    const prevBantuPose = solveSkeletalPose(
      'bantu',
      prevBantuActive ? liveBeat.prevAction : scene.action,
      prevBantuExpr,
      animT,
      sceneDur,
      prevBantuActive,
      prevBantuActive ? talkEnergy : 0,
      liveBeat.prevEnergy,
      0.5,
    );
    const prevBabliPose = solveSkeletalPose(
      'babli',
      prevBabliActive ? liveBeat.prevAction : scene.action,
      prevBabliExpr,
      animT,
      sceneDur,
      prevBabliActive,
      prevBabliActive ? talkEnergy : 0,
      liveBeat.prevEnergy,
      0.5,
    );
    bantuPose = blendSkeletalPose(prevBantuPose, bantuPoseRaw, liveBeat.transitionBlend);
    babliPose = blendSkeletalPose(prevBabliPose, babliPoseRaw, liveBeat.transitionBlend);
  }

  // Only draw the speaker on single-speaker scenes; draw both on duet scenes!
  const drawOrder: Array<'bantu' | 'babli'> =
    scene.speaker === 'bantu'
      ? ['bantu']
      : scene.speaker === 'babli'
        ? ['babli']
        : babliActive && !bantuActive
          ? ['bantu', 'babli']
          : ['babli', 'bantu'];

  const renderPuppet = (who: 'bantu' | 'babli') => {
    const isActive = who === 'bantu' ? bantuActive : babliActive;
    const pose = who === 'bantu' ? bantuPose : babliPose;
    const baseX = who === 'bantu' ? bantuBaseX : babliBaseX;
    const expr = who === 'bantu' ? bantuExpr : babliExpr;
    const stageScale = isSingleSpeaker ? 1.24 : isActive ? 1.14 : 1.0;

    const px = baseX + pose.rootX;
    const py = floorY + pose.rootY;

    // Grounded contact shadow reacts dynamically to jumps & dances
    ctx.save();
    const shadowScale = clamp01(1 + (pose.rootY + pose.hipY) / 420);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.44 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(px + pose.hipX * 0.5, floorY + 20, 148 * shadowScale * stageScale, 28 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Comic dust puff burst on dynamic entrances, jumps, dances & roast stomps
    const isDynamicEntrance =
      (liveBeat.action === 'slide_in' && animT < 0.92) ||
      (liveBeat.action === 'pop_in' && animT > 0.32 && animT < 0.94) ||
      (liveBeat.action === 'wave_greet' && animT < 0.78);
    if (
      isActive &&
      (isDynamicEntrance ||
        liveBeat.action === 'shock_jump' ||
        liveBeat.action === 'victory_dance' ||
        (liveBeat.energy === 'hyper' && (liveBeat.action === 'roast_shake' || liveBeat.action === 'pop_in')))
    ) {
      drawImpactDust(ctx, px, floorY, animT, true);
    }
    if (isActive && liveBeat.action === 'slide_in' && animT < 0.92) {
      drawSlideSkidStreaks(ctx, px, floorY, who === 'bantu' ? -1 : 1, animT);
    }

    // Spotlight rim + roast shockwave halo + spiky comic action burst behind active speaker
    if (isActive) {
      const spot = ctx.createRadialGradient(px, py - 330, 30, px, py - 330, isHyperBeat ? 440 : 370);
      spot.addColorStop(
        0,
        isHyperBeat && (expr === 'angry_roast' || liveBeat.action === 'roast_shake')
          ? 'rgba(255, 84, 54, 0.68)'
          : who === 'bantu'
            ? 'rgba(255, 198, 92, 0.52)'
            : 'rgba(255, 108, 160, 0.52)',
      );
      spot.addColorStop(1, 'rgba(255, 198, 92, 0)');
      ctx.fillStyle = spot;
      ctx.beginPath();
      ctx.arc(px, py - 330, isHyperBeat ? 440 : 370, 0, Math.PI * 2);
      ctx.fill();

      const showBurst =
        isHyperBeat ||
        liveBeat.action === 'roast_shake' ||
        liveBeat.action === 'shock_jump' ||
        liveBeat.action === 'victory_dance' ||
        (liveBeat.action === 'slide_in' && animT < 0.95);
      if (showBurst) {
        ctx.save();
        ctx.translate(px, py - 310);
        ctx.rotate(animT * (isHyperBeat ? 1.8 : 0.9));
        const rayCount = isHyperBeat ? 14 : 10;
        ctx.fillStyle =
          expr === 'angry_roast' || liveBeat.action === 'roast_shake'
            ? 'rgba(255, 110, 64, 0.22)'
            : 'rgba(255, 224, 102, 0.22)';
        for (let r = 0; r < rayCount; r++) {
          const a0 = (r / rayCount) * Math.PI * 2;
          const len = 290 + Math.sin(animT * 10 + r * 1.7) * 44;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a0 - 0.08) * len, Math.sin(a0 - 0.08) * len);
          ctx.lineTo(Math.cos(a0 + 0.08) * len, Math.sin(a0 + 0.08) * len);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      if (isHyperBeat && (expr === 'angry_roast' || expr === 'mindblown' || expr === 'shocked' || liveBeat.action === 'roast_shake')) {
        const ring = (animT * 2.2) % 1;
        ctx.save();
        ctx.strokeStyle =
          expr === 'angry_roast' || liveBeat.action === 'roast_shake'
            ? `rgba(255, 107, 53, ${(1 - ring) * 0.72})`
            : `rgba(255, 224, 102, ${(1 - ring) * 0.68})`;
        ctx.lineWidth = 10 * (1 - ring * 0.6);
        ctx.beginPath();
        ctx.arc(px, py - 320, 150 + ring * 260, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Single crisp cartoon afterimage smear echo during live playback (skipped in exportSmooth for 2x speed!)
    if (!input.exportSmooth && pose.smearStrength > 0.08) {
      const sAmt = Math.min(1, pose.smearStrength);
      ctx.save();
      ctx.globalAlpha = sAmt * 0.3;
      ctx.translate(-pose.smearDirX * 1.0, -pose.smearDirY * 1.0);
      drawSkeletalPuppet(ctx, who, pose, baseX, floorY, stageScale, animT, true);
      ctx.restore();
    }

    // Render full hierarchical articulated Katputli skeletal character with smooth speaker focus pop!
    const wasActive = who === 'bantu' ? liveBeat.prevSpeaker === 'bantu' : liveBeat.prevSpeaker === 'babli';
    const curPop = isActive ? 1 + beatPunch * 0.032 : 0.985;
    const prevPop = wasActive ? 1.0 : 0.985;
    const focusPop = lerp(prevPop, curPop, easeInOutCubic(liveBeat.transitionBlend));
    const pivotX = baseX + pose.rootX;
    ctx.save();
    if (!isActive || liveBeat.transitionBlend < 0.999) {
      ctx.globalAlpha = lerp(wasActive ? 1 : 0.94, isActive ? 1 : 0.94, easeInOutCubic(liveBeat.transitionBlend));
    }
    ctx.translate(pivotX, floorY);
    ctx.scale(focusPop, focusPop);
    ctx.translate(-pivotX, -floorY);
    const rawAnchors = drawSkeletalPuppet(ctx, who, pose, baseX, floorY, stageScale, animT);
    ctx.restore();
    const scalePt = (p: { x: number; y: number }) => ({
      x: pivotX + (p.x - pivotX) * focusPop,
      y: floorY + (p.y - floorY) * focusPop,
    });
    const anchors = {
      crown: scalePt(rawAnchors.crown),
      wristL: scalePt(rawAnchors.wristL),
      wristR: scalePt(rawAnchors.wristR),
      mouth: scalePt(rawAnchors.mouth),
    };

    // Katputli wooden rail strings glued directly to real moving crown & wrists with subtle whip lag!
    if (mix.showStrings) {
      drawPuppetStrings(ctx, [anchors.crown, anchors.wristL, anchors.wristR], -120, pose.torsoRot + pose.hipRot);
    }

    // Dynamic talking vocal arcs emerging right from moving mouth!
    if (isActive && input.isPlaying) {
      drawTalkArcs(ctx, anchors.mouth.x, anchors.mouth.y, who === 'bantu' ? -1 : 1, talkEnergy, animT, isHyperBeat);
    }

    // Comic beat-change spark burst right when a fresh expression or punchline hits!
    if (isActive && beatAge < 0.38) {
      drawBeatPopSparks(ctx, anchors.crown.x, anchors.crown.y + 110, beatAge, who, isHyperBeat);
    }

    // Comic expression FX bursts anchored cleanly above the moving head, shades & turban plume!
    ctx.save();
    ctx.translate(anchors.crown.x, anchors.crown.y + ch * 0.91 - 18);
    ctx.rotate(pose.headRot * 0.45);
    drawExpressionFx(ctx, expr, cw, ch, globalAnimT, isActive, liveBeat.energy);
    ctx.restore();
  };

  drawOrder.forEach(renderPuppet);
  if (isFinalShowdown && !isSingleSpeaker) {
    const winner: 'bantu' | 'babli' = liveBeat.speaker === 'bantu' && sceneLocalTime < sceneDur * 0.42 ? 'bantu' : 'babli';
    drawShowdownStageClash(
      ctx,
      w,
      floorY,
      globalAnimT,
      winner,
      bantuBaseX + bantuPose.rootX,
      floorY + bantuPose.rootY - 460,
      babliBaseX + babliPose.rootX,
      floorY + babliPose.rootY - 460,
    );
  }
  ctx.restore(); // exit camera space

  // 4. Crisp comic speed lines on whip pans, slide_in entries, or peak hyper punches!
  const slideBurst = liveBeat.action === 'slide_in' && animT < 0.68 ? (1 - animT / 0.68) * 0.44 : 0;
  const liveSpeedLines = Math.max(cam.speedLines, slideBurst, isHyperBeat ? beatPunch * 0.72 : 0);
  drawSpeedLines(ctx, w, h, liveSpeedLines, globalAnimT);

  // 5. Educational infographic board — BIG vertical side showcase when 1 character speaks!
  const boardPlacement: 'top' | 'left' | 'right' =
    scene.speaker === 'bantu' ? 'right' : scene.speaker === 'babli' ? 'left' : 'top';
  const hasRichBoard = Boolean(scene.infographic && scene.infographic.layout !== 'card');
  if (sceneIndex === 0 && project.showIntroHook !== false) {
    drawIntroHookBanner(ctx, project.title, w, sceneLocalTime, true);
  }
  const conceptImg = getConceptImage(scene.infographic?.imageUrl);
  if (boardPlacement !== 'top' || hasRichBoard) {
    const canUseCachedBoard =
      input.exportSmooth &&
      sceneLocalTime > 0.65 &&
      sceneLocalTime < sceneDur - 0.35;
    const cachedBoard = canUseCachedBoard
      ? getCachedInfographicCanvas(scene, w, boardPlacement, sceneDur, conceptImg)
      : null;
    if (cachedBoard) {
      ctx.drawImage(cachedBoard, 0, INFO_CACHE_TOP + Math.sin(sceneLocalTime * 2.1) * 2.5);
    } else {
      drawEducationalInfographic(
        ctx,
        scene,
        w,
        input.isPlaying ? sceneLocalTime : Math.max(1.2, clockT % sceneDur),
        sceneDur,
        conceptImg,
        boardPlacement,
      );
    }
  } else {
    drawEducationalPopup(ctx, scene, w, sceneLocalTime, sceneDur);
  }

  // 6. Smart context-aware explanatory stage prop perched cleanly centered ABOVE the side board!
  ctx.save();
  if (boardPlacement !== 'top') {
    const targetX = boardPlacement === 'right' ? 738 : 342;
    const origX = liveBeat.speaker === 'bantu' ? w * 0.78 : w * 0.22;
    ctx.translate(targetX - origX * 0.84, 242 - 595 * 0.84);
    ctx.scale(0.84, 0.84);
  } else if (hasRichBoard) {
    ctx.translate(0, 74);
  }
  drawStageProp(ctx, scene.prop, w, animT, sceneDur, liveBeat.speaker, scene, talkEnergy);
  ctx.restore();
  drawComicStamp(ctx, scene.comicStamp, w, sceneLocalTime, sceneDur, scene.speaker);

  // 7. Kinetic safe-zone captions strictly synced to spoken dialogue (waits during entry music walk-in!)
  if (mix.showCaptions && !inEntryMusicIntro) {
    const rawProgress = clamp01(speechClock / Math.max(0.2, speechDur));
    const beatProgress =
      scene.speaker === 'both' && liveBeat.activeBeat
        ? (rawProgress - liveBeat.activeBeat.startRatio) /
          Math.max(0.05, liveBeat.activeBeat.endRatio - liveBeat.activeBeat.startRatio)
        : undefined;
    drawKineticCaption(
      ctx,
      scene,
      w,
      speechClock,
      speechDur,
      liveBeat.activeCaptionText,
      scene.speaker === 'both' ? liveBeat.speaker : undefined,
      beatProgress,
    );
  }

  // 8. End card loop line on final scene
  if (sceneIndex === project.scenes.length - 1 && project.showEndCard !== false) {
    drawEndCardStamp(ctx, w, sceneLocalTime, sceneDur);
  }

  // 9. Theatre vignette (cached offscreen canvas for fast frame rendering)
  const vigCanvas = getVignetteCanvas(w, h);
  if (vigCanvas) {
    ctx.drawImage(vigCanvas, 0, 0);
  } else {
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, h * 0.68);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(10, 6, 8, 0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  // 10. Scene entrance transition wipe
  drawTransitionOverlay(ctx, scene.transition, w, h, sceneLocalTime);

  // 11. Optional safe-zone guide
  if (mix.showSafeZone) {
    drawSafeZoneOverlay(ctx, w, h);
  }

  ctx.restore();
}

/**
 * Generates a high-resolution PNG Storyboard Contact Sheet inspired by OMEGA Studio's contact_sheet.py.
 */
export function renderContactSheet(
  project: ReelProject,
  assets: StageAssets,
  mix: AudioMixSettings,
): HTMLCanvasElement {
  const cols = 3;
  const rows = Math.max(1, Math.ceil(project.scenes.length / cols));
  const thumbW = 360;
  const thumbH = 640;
  const pad = 28;
  const headerH = 110;
  const sheet = document.createElement('canvas');
  sheet.width = cols * thumbW + (cols + 1) * pad;
  sheet.height = headerH + rows * (thumbH + 54) + pad;

  const sctx = sheet.getContext('2d')!;
  sctx.fillStyle = '#111013';
  sctx.fillRect(0, 0, sheet.width, sheet.height);

  sctx.font = '700 40px "Fraunces", serif';
  sctx.fillStyle = '#F5F1EB';
  sctx.fillText(project.title, pad, 56);
  sctx.font = '500 20px "IBM Plex Mono", monospace';
  sctx.fillStyle = '#E09F3E';
  const totalSec = project.scenes.reduce((acc, s) => acc + (s.audioDurationSec || s.durationSec), 0);
  sctx.fillText(`${project.scenes.length} scenes · ${totalSec.toFixed(1)}s · 1080×1920 · ${project.cadenceFps} fps`, pad, 90);

  const offscreen = document.createElement('canvas');
  offscreen.width = project.width;
  offscreen.height = project.height;
  const octx = offscreen.getContext('2d')!;

  let gTime = 0;
  project.scenes.forEach((sc, idx) => {
    const dur = Math.max(0.5, sc.audioDurationSec || sc.durationSec);
    renderFrame({
      ctx: octx,
      project,
      sceneIndex: idx,
      sceneLocalTime: Math.min(dur * 0.42, 1.4),
      globalTime: gTime + Math.min(dur * 0.42, 1.4),
      voiceAmplitude: 0.45,
      isPlaying: true,
      assets,
      mix: { ...mix, showSafeZone: false },
    });

    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const dx = pad + col * (thumbW + pad);
    const dy = headerH + row * (thumbH + 54);
    sctx.drawImage(offscreen, dx, dy, thumbW, thumbH);
    sctx.strokeStyle = 'rgba(255,255,255,0.16)';
    sctx.lineWidth = 2;
    sctx.strokeRect(dx, dy, thumbW, thumbH);

    sctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    sctx.fillStyle = '#F5F1EB';
    sctx.fillText(`${String(idx + 1).padStart(2, '0')} · ${sc.speaker} · ${sc.backdrop}`, dx, dy + thumbH + 26);
    sctx.font = '400 15px "IBM Plex Mono", monospace';
    sctx.fillStyle = '#A3998E';
    sctx.fillText(`${sc.expression} / ${sc.action} (${dur.toFixed(1)}s)`, dx, dy + thumbH + 46);

    gTime += dur;
  });

  return sheet;
}
