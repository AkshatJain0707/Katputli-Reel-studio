import type { PropId, ReelScene } from '../types.ts';
import { clamp01, easeOutBack, lerp } from './math.ts';

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fitPropText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  maxFont: number,
  minFont: number,
  weight: number | string,
  family: string,
) {
  let size = maxFont;
  while (size > minFont) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    size -= 0.75;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y, maxW);
}

function drawBadgePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg: string,
  border = '#1A1110',
  fontSize = 18,
  maxPillW = 240,
) {
  const label = text.trim().slice(0, 22);
  if (!label) return;
  ctx.save();
  let fs = fontSize;
  ctx.font = `800 ${fs}px "IBM Plex Mono", monospace`;
  while (fs > 11 && ctx.measureText(label).width + 28 > maxPillW) {
    fs -= 0.75;
    ctx.font = `800 ${fs}px "IBM Plex Mono", monospace`;
  }
  const tw = Math.min(maxPillW - 24, ctx.measureText(label).width);
  const pw = Math.min(maxPillW, Math.max(82, tw + 28));
  const ph = Math.max(28, fs + 14);
  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 3.5;
  rr(ctx, x - pw / 2, y - ph / 2, pw, ph, ph / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 0.5, pw - 20);
  ctx.restore();
}

function extractNumbers(scene?: ReelScene): string[] {
  if (!scene) return [];
  const items = scene.infographic?.items?.map((it) => it.value).filter(Boolean) || [];
  if (items.length > 0) return items.slice(0, 4);
  const text = `${scene.popupFact || ''} ${scene.dialogue || ''}`;
  const matches = text.match(/₹\s?[\d,.]+[kKlL]?|[\d,.]+%|\b\d{2,6}\b/g);
  return matches ? matches.slice(0, 4) : [];
}

function pickShortTopicTag(scene?: ReelScene, fallback = 'FACT CHECK'): string {
  const raw = scene?.popupLabel || scene?.popupTitle || fallback;
  return raw.toUpperCase().slice(0, 18);
}

/**
 * Renders SMART, REACTIVE, context-aware educational props that visually explain
 * the scene's actual concept (step-by-step calculator math, X-ray smartphone trap reveal,
 * live coin leak gauge, fine-print magnifier scan, hazard radar, etc.) synced to speech!
 */
export function drawStageProp(
  ctx: CanvasRenderingContext2D,
  prop: PropId | undefined,
  w: number,
  t: number,
  sceneDur: number,
  speaker: 'bantu' | 'babli' | 'both',
  scene?: ReelScene,
  talkEnergy = 0.5,
) {
  if (!prop || prop === 'none') return;

  const enter = easeOutBack(clamp01((t - 0.08) / 0.38));
  const exit = clamp01((sceneDur - t) / 0.25);
  const alpha = Math.min(enter > 0.04 ? 1 : 0, exit);
  if (alpha <= 0.01) return;

  const x = speaker === 'bantu' ? w * 0.78 : speaker === 'babli' ? w * 0.22 : w * 0.5;
  const y = (speaker === 'both' ? 565 : 595) + Math.sin(t * 4.4) * 12;
  const pulse = 1 + Math.max(0, talkEnergy - 0.5) * 0.14;
  const rot = Math.sin(t * 2.8) * 0.075 + (speaker === 'bantu' ? 0.05 : -0.05);

  const nums = extractNumbers(scene);
  const tag = pickShortTopicTag(scene);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y + (1 - enter) * 58);
  ctx.rotate(rot);
  ctx.scale(enter * pulse, enter * pulse);

  // Crisp glowing backdrop halo
  const glow = ctx.createRadialGradient(0, 0, 14, 0, 0, 134);
  glow.addColorStop(0, 'rgba(255, 226, 138, 0.6)');
  glow.addColorStop(1, 'rgba(255, 226, 138, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 134, 0, Math.PI * 2);
  ctx.fill();

  if (prop === 'smartphone') {
    // SMART X-RAY PHONE: Flips from shiny "0% CLAIM" to exposed "HIDDEN COST" breakdown!
    const reveal = clamp01((t - 1.0) / 0.45);
    const scanY = -58 + ((t * 95) % 116);

    ctx.fillStyle = '#18141E';
    rr(ctx, -56, -92, 112, 184, 20);
    ctx.fill();
    ctx.strokeStyle = '#E09F3E';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Screen shifts from dreamy sky blue to alarm crimson as truth exposes!
    ctx.fillStyle = reveal > 0.5 ? '#FEF2F2' : '#E0F2FE';
    rr(ctx, -45, -72, 90, 138, 10);
    ctx.fill();

    ctx.save();
    rr(ctx, -45, -72, 90, 138, 10);
    ctx.clip();

    if (reveal < 0.5) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0369A1';
      fitPropText(ctx, nums[0] || '0%', 0, -34, 78, 25, 13, 900, '"Plus Jakarta Sans", sans-serif');
      ctx.fillStyle = '#0F172A';
      fitPropText(ctx, 'FREE EMI?!', 0, -4, 78, 13.5, 9.5, 800, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#16A34A';
      rr(ctx, -35, 18, 70, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      fitPropText(ctx, 'BUY NOW', 0, 31, 60, 12.5, 9, 800, '"Plus Jakarta Sans", sans-serif');
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#991B1B';
      fitPropText(ctx, 'TRAP FOUND!', 0, -44, 78, 12, 8.5, 900, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#DC2626';
      fitPropText(ctx, nums[nums.length - 1] || '+₹7,500', 0, -14, 78, 20, 11, 900, '"Plus Jakarta Sans", sans-serif');
      ctx.fillStyle = '#3F2E27';
      fitPropText(ctx, 'NO DISC + GST', 0, 14, 78, 10.5, 8, 700, '"IBM Plex Mono", monospace');
      // Warning bar meter
      ctx.fillStyle = '#FCA5A5';
      rr(ctx, -34, 34, 68, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      rr(ctx, -34, 34, 68 * clamp01(reveal), 14, 7);
      ctx.fill();
    }

    // Animated X-Ray Laser Line sweeping across screen!
    ctx.strokeStyle = reveal > 0.5 ? 'rgba(220, 38, 38, 0.72)' : 'rgba(14, 165, 233, 0.78)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-44, scanY);
    ctx.lineTo(44, scanY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(0, 79, 6, 0, Math.PI * 2);
    ctx.fill();
    drawBadgePill(ctx, 0, -106, tag, '#9B2226', '#FFE8A3');
  } else if (prop === 'calculator') {
    // SMART STEP-BY-STEP CALCULATOR: Types the scene's actual equation sequentially onto LCD!
    const steps = nums.length >= 2 ? nums : ['₹56k', '+₹4k', '+3.5k', '₹63.5k'];
    const stepIdx = Math.min(steps.length - 1, Math.floor((t / Math.max(2.2, sceneDur * 0.78)) * steps.length));
    const activeVal = steps[stepIdx] || '63.5k';
    const isFinal = stepIdx === steps.length - 1;

    ctx.fillStyle = '#1E293B';
    rr(ctx, -64, -84, 128, 162, 18);
    ctx.fill();
    ctx.strokeStyle = '#E09F3E';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Solar strip
    ctx.fillStyle = '#475569';
    rr(ctx, -46, -72, 92, 14, 4);
    ctx.fill();

    // Reactive glowing LCD display (turns alarm amber/red on final shocking total!)
    ctx.fillStyle = isFinal ? '#FEE2E2' : '#D1FAE5';
    rr(ctx, -50, -52, 100, 42, 8);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.save();
    rr(ctx, -48, -50, 96, 38, 6);
    ctx.clip();
    ctx.fillStyle = isFinal ? '#991B1B' : '#064E3B';
    ctx.textAlign = 'left';
    fitPropText(ctx, isFinal ? 'TOTAL:' : `STEP ${stepIdx + 1}`, -42, -39, 54, 11.5, 8.5, 800, '"IBM Plex Mono", monospace');
    ctx.textAlign = 'right';
    fitPropText(ctx, activeVal.slice(0, 10), 42, -21, 84, 19, 11, 900, '"IBM Plex Mono", monospace');
    ctx.restore();

    // Animated keypad with pressing highlight button!
    const pressBtn = Math.floor(t * 5.2) % 9;
    const labels = ['7', '8', '9', '4', '5', '6', '+', '%', '='];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c;
        const pressed = idx === pressBtn;
        ctx.fillStyle = idx === 8 ? '#EF476F' : idx >= 6 ? '#F59E0B' : pressed ? '#BAE6FD' : '#F8FAFC';
        rr(ctx, -46 + c * 33, 2 + r * 24 + (pressed ? 2 : 0), 26, 19, 5);
        ctx.fill();
        ctx.fillStyle = idx >= 6 ? '#FFFFFF' : '#0F172A';
        ctx.font = '800 13px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(labels[idx], -46 + c * 33 + 13, 15 + r * 24 + (pressed ? 2 : 0));
      }
    }
    drawBadgePill(ctx, 0, 94, isFinal ? 'CHUNA EXPOSED!' : tag, isFinal ? '#DC2626' : '#1F7A8C', '#FFFFFF');
  } else if (prop === 'rupee_coins') {
    // SMART EXTRA-COST DRAIN: Animated coins dropping from piggy stack into "EXTRA GONE" meter!
    const coins = [
      { cx: -38, cy: 6, r: 30, ph: 0 },
      { cx: 34, cy: 14, r: 28, ph: 1.4 },
      { cx: -4, cy: -34, r: 36, ph: 2.8 },
    ];
    // Flying mini leak coin arcing up & out
    const arcP = (t * 0.9) % 1;
    const leakX = lerp(-4, 52, arcP);
    const leakY = -42 - Math.sin(arcP * Math.PI) * 34;

    coins.forEach((c) => {
      const cy = c.cy + Math.sin(t * 5.6 + c.ph) * 8;
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(c.cx, cy, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(c.cx, cy, c.r - 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#451A03';
      ctx.font = `900 ${Math.round(c.r * 0.95)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('₹', c.cx, cy + 2);
    });

    ctx.save();
    ctx.globalAlpha = 1 - arcP * 0.4;
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(leakX, leakY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#451A03';
    ctx.font = '900 15px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₹', leakX, leakY + 1);
    ctx.restore();

    const coinFact = nums[nums.length - 1] || tag;
    drawBadgePill(ctx, 0, 72, `${tag}: ${coinFact}`, '#9B2226', '#FFE8A3');
  } else if (prop === 'chai_cup') {
    // SMART CHAI-TAPRI WISDOM CUP: Rising steam bubbles carry "?" & "₹" insights + topic coaster!
    ctx.strokeStyle = 'rgba(255,250,240,0.85)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    [-18, 2, 20].forEach((sx, i) => {
      ctx.beginPath();
      ctx.moveTo(sx, -24);
      ctx.quadraticCurveTo(sx + Math.sin(t * 5.2 + i) * 14, -56, sx - Math.cos(t * 4.4 + i) * 10, -84);
      ctx.stroke();
    });
    // Floating thought bubbles in steam!
    const sym = ['₹', '?', '!'][Math.floor(t * 2) % 3];
    ctx.fillStyle = '#FFE066';
    ctx.strokeStyle = '#1A1110';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(28 + Math.sin(t * 3) * 6, -68, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1110';
    ctx.font = '900 20px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sym, 28 + Math.sin(t * 3) * 6, -67);

    // Painted Rajasthani kulhad cup
    ctx.fillStyle = '#C86D3B';
    ctx.strokeStyle = '#3B180C';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(-48, -16);
    ctx.lineTo(48, -16);
    ctx.lineTo(32, 62);
    ctx.lineTo(-32, 62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Decorative folk rim stripe
    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-40, 14);
    ctx.lineTo(40, 14);
    ctx.stroke();
    ctx.fillStyle = '#6F3B1F';
    ctx.beginPath();
    ctx.ellipse(0, -16, 48, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3B180C';
    ctx.stroke();

    drawBadgePill(ctx, 0, 86, tag, '#1F7A8C', '#FFFFFF');
  } else if (prop === 'lightbulb') {
    // SMART EUREKA BULB: Radiating lightning arcs + live AHA insight pill!
    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 1.1;
      const len = 82 + Math.sin(t * 10 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 54, -14 + Math.sin(a) * 54);
      ctx.lineTo(Math.cos(a) * len, -14 + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFF066';
    ctx.strokeStyle = '#3B2314';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -14, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glowing filament!
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.lineTo(-7, -18);
    ctx.lineTo(0, -6);
    ctx.lineTo(7, -18);
    ctx.lineTo(14, 4);
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    rr(ctx, -22, 26, 44, 28, 6);
    ctx.fill();
    ctx.stroke();
    drawBadgePill(ctx, 0, 78, `AHA! ${tag}`, '#16A34A', '#FFFFFF');
  } else if (prop === 'magnifying_glass') {
    // SMART X-RAY MAGNIFIER: Literally zooms & reveals hidden fine print under lens!
    const sweep = Math.sin(t * 2.8) * 14;
    ctx.save();
    ctx.translate(sweep, 0);
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(30, 30);
    ctx.lineTo(76, 76);
    ctx.stroke();

    ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
    ctx.strokeStyle = '#E09F3E';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(-8, -8, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Magnified fine-print secret strictly fitted inside the circular lens!
    ctx.save();
    ctx.beginPath();
    ctx.arc(-8, -8, 50, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#991B1B';
    ctx.textAlign = 'center';
    fitPropText(ctx, 'T&C TRAP!', -8, -19, 82, 15, 10, 900, '"IBM Plex Mono", monospace');
    ctx.fillStyle = '#1D1412';
    fitPropText(ctx, nums[0] || '18% GST!', -8, 7, 88, 19, 11, 900, '"Plus Jakarta Sans", sans-serif');
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(-8, -8, 40, -Math.PI * 0.78, -Math.PI * 0.42);
    ctx.stroke();
    ctx.restore();
    drawBadgePill(ctx, 0, 88, tag, '#1D1412', '#FFE8A3');
  } else if (prop === 'warning_sign') {
    // SMART SCAM RADAR TRIANGLE: Pulsing radar rings + hazard badge!
    const ring = (t * 1.4) % 1;
    ctx.strokeStyle = `rgba(239, 68, 68, ${(1 - ring) * 0.8})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 6, 46 + ring * 52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#1A1110';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(72, 52);
    ctx.lineTo(-72, 52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#DC2626';
    ctx.font = '900 66px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, 34);
    drawBadgePill(ctx, 0, 80, tag, '#DC2626', '#FFFFFF');
  } else if (prop === 'rocket') {
    // SMART GROWTH ROCKET: Thruster flame + rising multiplier pill!
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-18, 44);
    ctx.lineTo(0, 92 + Math.sin(t * 28) * 16);
    ctx.lineTo(18, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F8F9FA';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.quadraticCurveTo(40, -22, 28, 44);
    ctx.lineTo(-28, 44);
    ctx.quadraticCurveTo(-40, -22, 0, -82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-28, 12);
    ctx.lineTo(-56, 48);
    ctx.lineTo(-24, 44);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(28, 12);
    ctx.lineTo(56, 48);
    ctx.lineTo(24, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, -14, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawBadgePill(ctx, 0, -96, nums[nums.length - 1] || tag, '#16A34A', '#FFFFFF');
  } else if (prop === 'atom') {
    // SMART SCIENCE ATOM: Orbiting electrons + topic pill!
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3 + t * 0.9);
      ctx.strokeStyle = i === 0 ? '#38BDF8' : i === 1 ? '#FACC15' : '#F472B6';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 72, 25, 0, 0, Math.PI * 2);
      ctx.stroke();
      const ea = t * 4.5 + i * 2.1;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(Math.cos(ea) * 72, Math.sin(ea) * 25, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    drawBadgePill(ctx, 0, 76, tag, '#1F7A8C', '#FFFFFF');
  } else if (prop === 'onion') {
    // SMART ONION CHEMISTRY: Emits rising green sulfur-gas fumes + comic tear drop!
    for (let i = 0; i < 3; i++) {
      const gp = (t * 0.75 + i * 0.33) % 1;
      ctx.save();
      ctx.globalAlpha = (1 - gp) * 0.85;
      ctx.fillStyle = '#A3E635';
      ctx.beginPath();
      ctx.arc(-18 + i * 18 + Math.sin(gp * 6) * 8, -70 - gp * 44, 10 + gp * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#A855F7';
    ctx.strokeStyle = '#3B0764';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.bezierCurveTo(64, -18, 62, 56, 0, 56);
    ctx.bezierCurveTo(-62, 56, -64, -18, 0, -68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D8B4FE';
    ctx.beginPath();
    ctx.ellipse(-12, 10, 18, 32, -0.2, 0, Math.PI * 2);
    ctx.fill();
    drawBadgePill(ctx, 0, 80, tag, '#6B21A8', '#F3E8FF');
  } else if (prop === 'megaphone') {
    // SMART ROAST MEGAPHONE: Expanding soundwave arcs + savage punch pill!
    for (let i = 1; i <= 3; i++) {
      const sp = (t * 1.6 + i * 0.33) % 1;
      ctx.strokeStyle = `rgba(255, 224, 102, ${(1 - sp) * 0.9})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(46, 0, 22 + sp * 52, -0.55, 0.55);
      ctx.stroke();
    }
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = '#1E1118';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-42, -14);
    ctx.lineTo(44, -52);
    ctx.lineTo(44, 52);
    ctx.lineTo(-42, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    rr(ctx, -56, -18, 22, 36, 6);
    ctx.fill();
    ctx.stroke();
    drawBadgePill(ctx, 0, 76, tag, '#9B2226', '#FFFFFF');
  } else if (prop === 'books') {
    const stack = [
      { y: 24, c: '#EF476F', w: 112 },
      { y: -8, c: '#118AB2', w: 100 },
      { y: -38, c: '#06D6A0', w: 90 },
    ];
    stack.forEach((b, i) => {
      const bob = Math.sin(t * 4 + i * 0.8) * 3;
      ctx.fillStyle = b.c;
      ctx.strokeStyle = '#1B1410';
      ctx.lineWidth = 5;
      rr(ctx, -b.w / 2, b.y + bob, b.w, 30, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF8E8';
      ctx.fillRect(-b.w / 2 + 12, b.y + 8 + bob, b.w - 20, 6);
    });
    drawBadgePill(ctx, 0, 78, tag, '#1D1412', '#FFE8A3');
  } else if (prop === 'crown') {
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-56, 34);
    ctx.lineTo(-66, -28);
    ctx.lineTo(-24, 2);
    ctx.lineTo(0, -50);
    ctx.lineTo(24, 2);
    ctx.lineTo(66, -28);
    ctx.lineTo(56, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    [-30, 0, 30].forEach((rx, i) => {
      ctx.fillStyle = i === 1 ? '#EF476F' : '#06D6A0';
      ctx.beginPath();
      ctx.arc(rx, 16, 9, 0, Math.PI * 2);
      ctx.fill();
    });
    drawBadgePill(ctx, 0, 64, tag, '#78350F', '#FEF3C7');
  }

  ctx.restore();
}
