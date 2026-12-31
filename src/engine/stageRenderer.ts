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
import { solveSkeletalPose } from './skeletalPose.ts';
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
  ctx.save();
  ctx.fillStyle = `rgba(255, 232, 185, ${0.46 * (1 - u)})`;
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

function computeCamera(
  shot: CameraShotId,
  t: number,
  dur: number,
  scene: ReelScene,
): { zoom: number; panX: number; panY: number; rot: number; speedLines: number } {
  const u = clamp01(t / Math.max(0.1, dur));
  const ease = easeInOutCubic(u);
  const punch = easeOutBack(clamp01(t / 0.38));

  let shakeX = 0;
  let shakeY = 0;
  if (scene.sfx !== 'none' && t < 0.22 && (scene.energy === 'hyper' || scene.sfx === 'dhol_hit' || scene.sfx === 'record_scratch')) {
    const decay = 1 - t / 0.22;
    shakeX = Math.sin(t * 46) * 7 * decay;
    shakeY = Math.cos(t * 38) * 5 * decay;
  }

  switch (shot) {
    case 'close_bantu':
      return {
        zoom: lerp(1.02, 1.1, ease),
        panX: lerp(18, 42, ease) + shakeX,
        panY: lerp(8, 22, ease) + shakeY,
        rot: 0,
        speedLines: 0,
      };
    case 'close_babli':
      return {
        zoom: lerp(1.02, 1.1, ease),
        panX: lerp(-18, -42, ease) + shakeX,
        panY: lerp(8, 22, ease) + shakeY,
        rot: 0,
        speedLines: 0,
      };
    case 'dutch_zoom':
      return {
        zoom: lerp(1.0, 1.07, punch),
        panX: shakeX,
        panY: 16 + shakeY,
        rot: (scene.speaker === 'babli' ? 0.02 : -0.02) * easeOutBack(clamp01(t / 0.4)),
        speedLines: 0,
      };
    case 'pan_reveal':
      return {
        zoom: 1.04,
        panX: lerp(38, -38, ease) + shakeX,
        panY: 10 + shakeY,
        rot: 0,
        speedLines: 0,
      };
    case 'dramatic_push':
      return {
        zoom: lerp(1.0, 1.12, ease),
        panX: shakeX,
        panY: lerp(0, 24, ease) + shakeY,
        rot: 0,
        speedLines: 0,
      };
    case 'whip_pan':
      return {
        zoom: lerp(1.08, 1.02, ease),
        panX: (1 - punch) * (scene.speaker === 'babli' ? 140 : -140) + shakeX,
        panY: 12 + shakeY,
        rot: (1 - punch) * (scene.speaker === 'babli' ? -0.035 : 0.035),
        speedLines: t < 0.28 ? (1 - t / 0.28) * 0.45 : 0,
      };
    case 'medium':
      return { zoom: 1.02 + ease * 0.03, panX: shakeX, panY: 8 + shakeY, rot: 0, speedLines: 0 };
    case 'wide':
    default:
      return { zoom: 0.99 + ease * 0.02, panX: shakeX, panY: shakeY, rot: 0, speedLines: 0 };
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
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.56)';
  ctx.lineWidth = 2.6;
  anchors.forEach((pt) => {
    ctx.beginPath();
    ctx.moveTo(pt.x, topRailY);
    ctx.lineTo(pt.x, pt.y);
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
  if (t < 0.08 || t > Math.min(2.1, sceneDur - 0.2)) return;
  const pop = easeOutBack(clamp01((t - 0.08) / 0.24));
  const fade = clamp01((Math.min(2.4, sceneDur - 0.2) - t) / 0.26);
  const cx = speaker === 'babli' ? w * 0.8 : speaker === 'bantu' ? w * 0.2 : w * 0.5;
  const cy = 415 + Math.sin(t * 7.5) * 5;

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(cx, cy);
  ctx.rotate((speaker === 'babli' ? -0.18 : 0.16) + Math.sin(t * 14) * 0.035);
  ctx.scale(pop * 1.06, pop * 1.06);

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
  if (!transition || transition === 'cut' || t >= 0.42) return;
  const p = clamp01(t / 0.42);
  ctx.save();

  if (transition === 'whip_flash') {
    ctx.fillStyle = `rgba(255, 244, 214, ${(1 - p) * 0.72})`;
    ctx.fillRect(0, 0, w, h);
  } else if (transition === 'iris_wipe') {
    const maxR = Math.hypot(w, h) * 0.62;
    const r = lerp(24, maxR, easeInOutCubic(p));
    ctx.fillStyle = '#111013';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(w / 2, h * 0.48, r, 0, Math.PI * 2, true);
    ctx.fill();
  } else if (transition === 'gold_shimmer') {
    const x = lerp(-w * 0.5, w * 1.4, easeInOutCubic(p));
    const grad = ctx.createLinearGradient(x - 220, 0, x + 220, 0);
    grad.addColorStop(0, 'rgba(224,159,62,0)');
    grad.addColorStop(0.5, `rgba(255,228,150,${0.7 * (1 - p * 0.5)})`);
    grad.addColorStop(1, 'rgba(224,159,62,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (transition === 'curtain_slash') {
    const gap = lerp(0, w * 0.58, easeInOutCubic(p));
    ctx.fillStyle = '#6E1420';
    ctx.fillRect(0, 0, w / 2 - gap, h);
    ctx.fillRect(w / 2 + gap, 0, w / 2 - gap, h);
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
  const inAnim = easeOutBack(clamp01((sceneLocalTime - 0.18) / 0.4));
  const outAnim = clamp01((sceneDur - sceneLocalTime) / 0.25);
  const alpha = clamp01(Math.min(inAnim > 0.05 ? 1 : 0, outAnim));
  if (alpha <= 0.01) return;

  const cardW = 860;
  const cardH = 190;
  const cx = w / 2;
  const cy = 370;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy - (1 - inAnim) * 40);
  const sc = lerp(0.84, 1.0, inAnim);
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
  if (t > 1.8) return;
  const inAnim = easeOutBack(clamp01(t / 0.35));
  const outAnim = clamp01((1.8 - t) / 0.32);
  ctx.save();
  ctx.globalAlpha = Math.min(1, outAnim);
  ctx.translate(w / 2, hasTallBoard ? 168 : 210);
  ctx.scale(lerp(0.85, 1, inAnim), lerp(0.85, 1, inAnim));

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
  if (remain > 1.8) return;
  const enter = easeOutBack(clamp01((1.8 - remain) / 0.32));
  ctx.save();
  ctx.translate(w / 2, 1445);
  ctx.scale(enter, enter);
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFE8A3';
  ctx.fillText('Next Episode Coming Soon · Bantu & Babli', 0, 0);
  ctx.restore();
}

function drawTalkArcs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  side: -1 | 1,
  talkEnergy: number,
) {
  if (talkEnergy < 0.38) return;
  ctx.save();
  ctx.strokeStyle = side === -1 ? 'rgba(255, 209, 102, 0.72)' : 'rgba(255, 117, 143, 0.72)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  const dir = -side; // arc points inward toward the other puppet
  for (let i = 1; i <= 2; i++) {
    const r = 34 + i * 24 + talkEnergy * 18;
    const startA = dir > 0 ? -0.55 : Math.PI - 0.55;
    const endA = dir > 0 ? 0.55 : Math.PI + 0.55;
    ctx.beginPath();
    ctx.arc(x, y, r, startA, endA);
    ctx.stroke();
  }
  ctx.restore();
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

  const words = cleanText.split(/\s+/);
  const progress =
    typeof beatProgressOverride === 'number'
      ? clamp01(beatProgressOverride)
      : clamp01(sceneLocalTime / Math.max(0.2, sceneDur * 0.94));
  const activeIdx = Math.min(words.length - 1, Math.floor(progress * words.length));

  const displaySpeaker = activeSpeakerOverride ?? scene.speaker;
  const speakerLabel =
    displaySpeaker === 'bantu'
      ? 'Bantu Bhaiyaa'
      : displaySpeaker === 'babli'
        ? 'Babli Bhabi'
        : 'Bantu & Babli';

  const speakerAccent = displaySpeaker === 'babli' ? '#FF5D8F' : displaySpeaker === 'bantu' ? '#FFB703' : '#38BDF8';

  ctx.save();
  ctx.textAlign = 'center';
  const maxW = 900;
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
  let globalWordIdx = 0;
  wrapped.forEach((line, lineIdx) => {
    const lineWords = line.split(/\s+/);
    const totalW = ctx.measureText(line).width;
    let cursorX = w / 2 - totalW / 2;
    const baselineY = boxY + 46 + fontSize + lineIdx * lineH;

    lineWords.forEach((lw) => {
      const ww = ctx.measureText(lw).width;
      const isHighlighted = globalWordIdx === activeIdx;
      const isSpoken = globalWordIdx <= activeIdx;

      if (isHighlighted) {
        ctx.fillStyle = speakerAccent;
        drawRoundedRect(ctx, cursorX - 7, baselineY - fontSize + 2, ww + 14, fontSize + 10, 10);
        ctx.fill();
        ctx.fillStyle = '#141013';
      } else {
        ctx.fillStyle = isSpoken ? '#FFFFFF' : 'rgba(245, 241, 235, 0.68)';
      }

      ctx.fillText(lw, cursorX, baselineY);
      cursorX += ww + ctx.measureText(' ').width;
      globalWordIdx++;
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
    const a = (i / 24) * Math.PI * 2 + Math.floor(t * 24) * 0.13;
    const r0 = 360 + (i % 3) * 80;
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
  const animT = quantizeTime(clockT, project.cadenceFps);
  const globalAnimT = quantizeTime(globalClockT, project.cadenceFps);

  const cam = computeCamera(scene.cameraShot, sceneLocalTime, sceneDur, scene);

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // 1. Painted Rajasthani backdrop
  drawBackdrop(ctx, scene.backdrop, w, h, globalAnimT, cam.panX, project.seed);

  // Resolve live dialogue-to-expression beat BEFORE camera transform so camera reacts dynamically to hyper beats!
  const dualFirstHalf = (input.isPlaying ? sceneLocalTime : clockT % sceneDur) < sceneDur * 0.5;
  const fallbackSpeaker: 'bantu' | 'babli' =
    scene.speaker === 'babli' ? 'babli' : scene.speaker === 'bantu' ? 'bantu' : dualFirstHalf ? 'bantu' : 'babli';
  const liveBeat = resolveLiveExpressions(
    scene,
    input.isPlaying ? sceneLocalTime : clockT % sceneDur,
    sceneDur,
    fallbackSpeaker,
  );
  const bantuActive = liveBeat.speaker === 'bantu';
  const babliActive = liveBeat.speaker === 'babli';

  const isHyperBeat = liveBeat.energy === 'hyper';
  const beatAge = liveBeat.activeBeat
    ? Math.max(0, ((input.isPlaying ? sceneLocalTime : clockT % sceneDur) - liveBeat.activeBeat.startRatio * sceneDur))
    : sceneLocalTime;
  const beatPunch = isHyperBeat ? Math.max(0, 1 - beatAge / 0.28) : 0;
  const dynShakeX = isHyperBeat ? Math.sin(animT * 42) * (5.5 * beatPunch) : 0;
  const dynShakeY = isHyperBeat ? Math.cos(animT * 36) * (4.0 * beatPunch) : 0;
  const dynZoom = cam.zoom * (1 + beatPunch * 0.045);

  // 2. Confetti celebration burst for victory/tada/entry celebrate beats
  if (
    scene.action === 'victory_dance' ||
    scene.sfx === 'tada' ||
    (isHyperBeat && (liveBeat.speakerExpr === 'mindblown' || liveBeat.speakerExpr === 'rofl'))
  ) {
    drawConfettiBurst(ctx, w, h, globalAnimT, project.seed + sceneIndex * 17);
  }

  // 3. Camera space transform (steady & cinematic, never chaotic!)
  ctx.save();
  ctx.translate(w / 2 + cam.panX + dynShakeX, h / 2 + cam.panY + dynShakeY);
  ctx.rotate(cam.rot);
  ctx.scale(dynZoom, dynZoom);
  ctx.translate(-w / 2, -h / 2);

  const talkEnergy =
    voiceAmplitude > 0.02
      ? clamp01(voiceAmplitude * 2.4)
      : input.isPlaying
        ? syntheticTalkEnvelope(sceneLocalTime, sceneIndex + project.seed)
        : 0.22 + (0.5 + 0.5 * Math.sin(clockT * 6.0)) * 0.55;

  const cw = 540;
  const ch = 590;
  const floorY = 1228;
  // Single-speaker stage: hide the silent next character so the explanation gets HUGE clean space!
  const isSingleSpeaker = scene.speaker === 'bantu' || scene.speaker === 'babli';
  const bantuBaseX = isSingleSpeaker ? 248 : 288;
  const babliBaseX = isSingleSpeaker ? 832 : 792;

  const bantuExpr = bantuActive ? liveBeat.speakerExpr : liveBeat.listenerExpr;
  const babliExpr = babliActive ? liveBeat.speakerExpr : liveBeat.listenerExpr;

  const bantuPose = solveSkeletalPose(
    'bantu',
    bantuActive ? liveBeat.action : scene.action,
    bantuExpr,
    animT,
    sceneDur,
    bantuActive,
    bantuActive ? talkEnergy : 0,
    liveBeat.energy,
  );
  const babliPose = solveSkeletalPose(
    'babli',
    babliActive ? liveBeat.action : scene.action,
    babliExpr,
    animT,
    sceneDur,
    babliActive,
    babliActive ? talkEnergy : 0,
    liveBeat.energy,
  );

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

    // Comic dust puff burst only on hyper jumps/dances/pop-ins
    if (
      isActive &&
      liveBeat.energy === 'hyper' &&
      (liveBeat.action === 'shock_jump' || liveBeat.action === 'victory_dance' || liveBeat.action === 'pop_in')
    ) {
      drawImpactDust(ctx, px, floorY, animT, true);
    }

    // Spotlight rim + roast shockwave halo behind active speaker
    if (isActive) {
      const spot = ctx.createRadialGradient(px, py - 330, 30, px, py - 330, isHyperBeat ? 420 : 360);
      spot.addColorStop(
        0,
        isHyperBeat && (expr === 'angry_roast' || liveBeat.action === 'roast_shake')
          ? 'rgba(255, 84, 54, 0.62)'
          : who === 'bantu'
            ? 'rgba(255, 198, 92, 0.48)'
            : 'rgba(255, 108, 160, 0.48)',
      );
      spot.addColorStop(1, 'rgba(255, 198, 92, 0)');
      ctx.fillStyle = spot;
      ctx.beginPath();
      ctx.arc(px, py - 330, isHyperBeat ? 420 : 360, 0, Math.PI * 2);
      ctx.fill();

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

    // High-velocity cartoon afterimage smear echo during wild jumps, spins, slides & roasts!
    if (pose.smearStrength > 0.08) {
      const sAmt = Math.min(1, pose.smearStrength);
      ctx.save();
      ctx.globalAlpha = sAmt * 0.24;
      ctx.translate(-pose.smearDirX * 1.45, -pose.smearDirY * 1.45);
      drawSkeletalPuppet(ctx, who, pose, baseX, floorY, stageScale, animT, true);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = sAmt * 0.36;
      ctx.translate(-pose.smearDirX * 0.72, -pose.smearDirY * 0.72);
      drawSkeletalPuppet(ctx, who, pose, baseX, floorY, stageScale, animT, true);
      ctx.restore();
    }

    // Render full hierarchical articulated Katputli skeletal character!
    ctx.save();
    if (!isActive) ctx.globalAlpha = 0.94;
    const anchors = drawSkeletalPuppet(ctx, who, pose, baseX, floorY, stageScale, animT);
    ctx.restore();

    // Katputli wooden rail strings glued directly to real moving crown & wrists!
    if (mix.showStrings) {
      drawPuppetStrings(ctx, [anchors.crown, anchors.wristL, anchors.wristR], -120);
    }

    // Dynamic talking vocal arcs emerging right from moving mouth!
    if (isActive && input.isPlaying) {
      drawTalkArcs(ctx, anchors.mouth.x, anchors.mouth.y, who === 'bantu' ? -1 : 1, talkEnergy);
    }

    // Comic expression FX bursts anchored squarely above the moving head!
    ctx.save();
    ctx.translate(anchors.crown.x, anchors.crown.y + ch * 0.95);
    ctx.rotate(pose.headRot * 0.55);
    drawExpressionFx(ctx, expr, cw, ch, globalAnimT, isActive, liveBeat.energy);
    ctx.restore();
  };

  drawOrder.forEach(renderPuppet);
  ctx.restore(); // exit camera space

  // 4. Subtle speed lines ONLY on crisp whip pans or peak hyper moments
  const liveSpeedLines = isHyperBeat ? Math.max(cam.speedLines, beatPunch * 0.65) : 0;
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
    drawEducationalInfographic(
      ctx,
      scene,
      w,
      input.isPlaying ? sceneLocalTime : Math.max(1.2, clockT % sceneDur),
      sceneDur,
      conceptImg,
      boardPlacement,
    );
  } else {
    drawEducationalPopup(ctx, scene, w, sceneLocalTime, sceneDur);
  }

  // 6. Animated stage prop perched cleanly centered ABOVE the side board (zero text/face overlap!)
  ctx.save();
  if (boardPlacement !== 'top') {
    const targetX = boardPlacement === 'right' ? 738 : 342;
    const origX = liveBeat.speaker === 'bantu' ? w * 0.78 : w * 0.22;
    ctx.translate(targetX - origX * 0.78, 250 - 595 * 0.78);
    ctx.scale(0.78, 0.78);
  } else if (hasRichBoard) {
    ctx.translate(0, 74);
  }
  drawStageProp(ctx, scene.prop, w, animT, sceneDur, liveBeat.speaker);
  ctx.restore();
  drawComicStamp(ctx, scene.comicStamp, w, sceneLocalTime, sceneDur, scene.speaker);

  // 7. Kinetic safe-zone captions strictly matched to active spoken line
  if (mix.showCaptions) {
    const captionClock = input.isPlaying ? sceneLocalTime : clockT % sceneDur;
    const rawProgress = clamp01(captionClock / Math.max(0.2, sceneDur));
    const beatProgress =
      scene.speaker === 'both' && liveBeat.activeBeat
        ? (rawProgress - liveBeat.activeBeat.startRatio) /
          Math.max(0.05, liveBeat.activeBeat.endRatio - liveBeat.activeBeat.startRatio)
        : undefined;
    drawKineticCaption(
      ctx,
      scene,
      w,
      sceneLocalTime,
      sceneDur,
      liveBeat.activeCaptionText,
      scene.speaker === 'both' ? liveBeat.speaker : undefined,
      beatProgress,
    );
  }

  // 8. End card loop line on final scene
  if (sceneIndex === project.scenes.length - 1 && project.showEndCard !== false) {
    drawEndCardStamp(ctx, w, sceneLocalTime, sceneDur);
  }

  // 9. Theatre vignette
  const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, h * 0.68);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(10, 6, 8, 0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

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
