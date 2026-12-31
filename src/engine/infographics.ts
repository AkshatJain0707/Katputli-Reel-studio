import type { DiagramTheme, ReelScene } from '../types.ts';
import { clamp01, easeOutBack, lerp } from './math.ts';

const INK = '#241410';

export type InfographicPlacement = 'top' | 'left' | 'right';

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function rr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, sym = '₹') {
  ctx.save();
  ctx.fillStyle = '#F59E0B';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2.5, r * 0.14);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = Math.max(1.8, r * 0.1);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#3B1E08';
  ctx.font = `900 ${Math.round(r * 1.05)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sym, x, y + 1);
  ctx.restore();
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 8,
) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  const head = width * 2.1;
  ctx.beginPath();
  ctx.moveTo(x2 + Math.cos(ang) * head * 0.4, y2 + Math.sin(ang) * head * 0.4);
  ctx.lineTo(x2 - Math.cos(ang - 0.55) * head, y2 - Math.sin(ang - 0.55) * head);
  ctx.lineTo(x2 - Math.cos(ang + 0.55) * head, y2 - Math.sin(ang + 0.55) * head);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Rich, large, charming hand-illustrated educational diagrams that shine in BOTH
 * side showcase boards (single speaker) and compact top boards (duet)!
 */
function drawDiagramArtwork(
  ctx: CanvasRenderingContext2D,
  theme: DiagramTheme,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  t: number,
  isTall: boolean,
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Warm illustrated slate/parchment inset
  const bg = ctx.createLinearGradient(0, -boxH / 2, 0, boxH / 2);
  bg.addColorStop(0, '#FFF8E7');
  bg.addColorStop(1, '#F7E7C4');
  ctx.fillStyle = bg;
  ctx.strokeStyle = 'rgba(155, 34, 38, 0.24)';
  ctx.lineWidth = 3;
  rr(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 18);
  ctx.fill();
  ctx.stroke();

  // Scale inner drawing cleanly to fit either tall side-board or wide top-board!
  const drawScale = isTall ? Math.min(boxW / 470, boxH / 340) : Math.min(boxW / 680, boxH / 160);
  ctx.scale(drawScale, drawScale);

  if (theme === 'emi_leak') {
    const pulse = Math.sin(t * 3.6) * 4;
    if (isTall) {
      // Stacked visual story: "0% EMI Phone" at top -> animated rupee leak pipe -> "Sneaky Bank Fees" vault at bottom!
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      rr(ctx, -108, -148, 216, 108, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      rr(ctx, -92, -134, 184, 80, 10);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.textAlign = 'center';
      ctx.font = '900 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('0% EMI PHONE', 0, -98);
      ctx.font = '700 22px "IBM Plex Mono", monospace';
      ctx.fillText('Tag: ₹60,000', 0, -68);

      // Leaking pipe downward
      drawArrow(ctx, 0, -32, 0, 34, '#DC2626', 11);
      // Falling animated rupee coins along pipe
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.72 + i * 0.33) % 1;
        const ry = lerp(-24, 34, p);
        const rx = Math.sin(p * Math.PI * 2 + i) * 34;
        drawCoin(ctx, rx, ry, 18);
      }

      // Sneaky bank vault box at bottom!
      ctx.fillStyle = '#9B2226';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      rr(ctx, -172, 46 + pulse * 0.4, 344, 104, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE8A3';
      ctx.font = '800 22px "IBM Plex Mono", monospace';
      ctx.fillText('BANK HIDDEN POCKET', 0, 78 + pulse * 0.4);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Lost Discount + Fee + 18% GST', 0, 114 + pulse * 0.4);
      ctx.fillStyle = '#FDE047';
      ctx.font = '800 20px "IBM Plex Mono", monospace';
      ctx.fillText('= ₹7,500 EXTRA GONE!', 0, 138 + pulse * 0.4);
    } else {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      rr(ctx, -260, -64, 148, 128, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      rr(ctx, -246, -50, 120, 88, 8);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = '900 32px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('0%', -186, -8);
      ctx.font = '700 20px "IBM Plex Mono", monospace';
      ctx.fillText('EMI', -186, 22);

      drawArrow(ctx, -104, 0, 68, 0, '#DC2626', 10);
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.8 + i * 0.33) % 1;
        drawCoin(ctx, lerp(-96, 62, p), -6 - Math.sin(p * Math.PI) * 28, 17);
      }

      ctx.fillStyle = '#9B2226';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      rr(ctx, 84, -56 + pulse * 0.3, 200, 112, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE8A3';
      ctx.font = '800 22px "IBM Plex Mono", monospace';
      ctx.fillText('HIDDEN FEES', 184, -22 + pulse * 0.3);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Lost Disc.', 184, 8 + pulse * 0.3);
      ctx.fillText('+ 18% GST', 184, 34 + pulse * 0.3);
    }
  } else if (theme === 'compound_snowball') {
    const items = [
      { x: isTall ? -140 : -210, r: isTall ? 28 : 22, lbl: 'Year 1', val: '₹100' },
      { x: 0, r: isTall ? 46 : 36, lbl: 'Year 5', val: '₹180' },
      { x: isTall ? 140 : 210, r: isTall ? 68 : 52, lbl: 'Year 15', val: '₹620' },
    ];
    ctx.strokeStyle = '#9B2226';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(items[0].x - 30, 56);
    ctx.quadraticCurveTo(0, 18, items[2].x + 28, -90);
    ctx.stroke();
    items.forEach((it, i) => {
      const grow = easeOutBack(clamp01((t - i * 0.16) / 0.45));
      const cyOff = 62 - it.r * grow * 0.9;
      ctx.save();
      ctx.translate(it.x, cyOff);
      ctx.scale(grow, grow);
      ctx.fillStyle = i === 2 ? '#16A34A' : '#E09F3E';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, it.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 ${Math.round(it.r * 0.65)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('₹', 0, 2);
      ctx.restore();
      ctx.fillStyle = '#1D1412';
      ctx.font = '800 21px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(it.val, it.x, cyOff - it.r * grow - 16);
      ctx.fillStyle = '#5C4338';
      ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(it.lbl, it.x, 96);
    });
  } else if (theme === 'onion_gas') {
    const ox = isTall ? -128 : -200;
    const ex = isTall ? 128 : 200;
    // Cut purple onion with layered rings
    ctx.fillStyle = '#9333EA';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(ox, 12, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F3E8FF';
    ctx.beginPath();
    ctx.arc(ox, 12, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D8B4FE';
    ctx.beginPath();
    ctx.arc(ox, 12, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1D1412';
    ctx.textAlign = 'center';
    ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Cut Onion', ox, 92);

    // Floating gas molecules
    for (let i = 0; i < 4; i++) {
      const p = (t * 0.55 + i * 0.25) % 1;
      const gx = lerp(ox + 60, ex - 60, p);
      const gy = -24 + Math.sin(p * Math.PI * 2 + i) * 32;
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(gx, gy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Teary cartoon eye
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(ex, 6, 58, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(ex - 4, 6, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 10, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    const ty = 36 + ((t * 48) % 34);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(ex + 22, ty, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1D1412';
    ctx.fillText('Tears Flow!', ex, 92);
  } else if (theme === 'wifi_waves') {
    const rx = isTall ? -148 : -220;
    const px = isTall ? 148 : 220;
    // Router
    ctx.fillStyle = '#0F172A';
    rr(ctx, rx - 42, -6, 84, 52, 10);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(rx - 18, -6);
    ctx.lineTo(rx - 18, -42);
    ctx.moveTo(rx + 18, -6);
    ctx.lineTo(rx + 18, -42);
    ctx.stroke();
    for (let i = 1; i <= 4; i++) {
      const r = 34 + i * 42 + ((t * 45) % 42);
      ctx.globalAlpha = Math.max(0.18, 1 - r / 260);
      ctx.beginPath();
      ctx.arc(rx + 28, 12, r, -0.52, 0.52);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Brick wall
    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    rr(ctx, -22, -64, 44, 128, 6);
    ctx.fill();
    ctx.stroke();
    // Phone
    ctx.fillStyle = '#1E293B';
    rr(ctx, px - 34, -48, 68, 98, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4ADE80';
    ctx.font = '800 20px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OK!', px, 6);
  } else if (theme === 'spicy_milk') {
    const gap = isTall ? 116 : 190;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#DC2626';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    rr(ctx, -gap - 74, -56, 148, 112, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('WATER', -gap, -16);
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Spreads Oil ❌', -gap, 22);

    ctx.fillStyle = '#16A34A';
    rr(ctx, gap - 74, -56, 148, 112, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MILK', gap, -16);
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Washes Capsaicin ✅', gap, 22);

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(0, 0, 34 + Math.sin(t * 6) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF5';
    ctx.font = '800 18px "IBM Plex Mono", monospace';
    ctx.fillText('BURN', 0, 6);
  } else if (theme === 'percent_pie') {
    const pct = 0.25 + 0.05 * Math.sin(t * 1.8);
    ctx.fillStyle = '#1F7A8C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-84, 0, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(-84, 0);
    ctx.arc(-84, 0, 62, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1D1412';
    ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Hidden Slice', -2, -12);
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#9B2226';
    ctx.fillText('Fee + Interest + GST', -2, 24);
  } else {
    const bars = [0.35, 0.55, 0.78, 0.96];
    const startX = isTall ? -148 : -190;
    const stepX = isTall ? 98 : 112;
    bars.forEach((h, i) => {
      const bh = h * (isTall ? 150 : 96) * easeOutBack(clamp01((t - i * 0.1) / 0.4));
      const bx = startX + i * stepX - 30;
      ctx.fillStyle = i === 3 ? '#DC2626' : '#1F7A8C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      rr(ctx, bx, (isTall ? 88 : 52) - bh, 64, bh, 10);
      ctx.fill();
      ctx.stroke();
    });
    drawArrow(ctx, startX - 24, isTall ? 40 : 22, startX + stepX * 3 + 22, isTall ? -86 : -48, '#E09F3E', 7);
  }

  ctx.restore();
}

/**
 * Draws the editorial Educational Infographic & Concept Visual Board!
 * - Single-speaker scenes (`placement: 'left' | 'right'`): BIG, spacious vertical teaching board
 *   occupying the entire opposite half of the screen so explanations shine!
 * - Duet scenes (`placement: 'top'`): Clean wide header board perched high above both puppets!
 */
export function drawEducationalInfographic(
  ctx: CanvasRenderingContext2D,
  scene: ReelScene,
  w: number,
  sceneLocalTime: number,
  sceneDur: number,
  conceptImage: HTMLImageElement | null,
  placement: InfographicPlacement = 'top',
): void {
  const info = scene.infographic;
  const layout = info?.layout || 'card';
  if (!scene.popupTitle && !scene.popupFact && layout === 'card') return;

  const inAnim = easeOutBack(clamp01((sceneLocalTime - 0.1) / 0.36));
  const outAnim = clamp01((sceneDur - sceneLocalTime) / 0.22);
  const alpha = clamp01(Math.min(inAnim > 0.04 ? 1 : 0, outAnim));
  if (alpha <= 0.01) return;

  const isSide = placement !== 'top';
  const cardW = isSide ? 576 : layout !== 'card' ? 904 : 840;
  const cardH = isSide ? 684 : layout === 'image' ? 350 : layout !== 'card' ? 306 : 190;
  const cx = placement === 'right' ? 738 : placement === 'left' ? 342 : w / 2;
  const cy = (isSide ? 678 : 346) + Math.sin(sceneLocalTime * 2.1) * 3.5;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx + (isSide ? (1 - inAnim) * (placement === 'right' ? 60 : -60) : 0), cy - (isSide ? 0 : (1 - inAnim) * 32));
  const sc = lerp(0.88, 1.0, inAnim);
  ctx.scale(sc, sc);

  // Clean shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
  rr(ctx, -cardW / 2 + 10, -cardH / 2 + 14, cardW, cardH, 30);
  ctx.fill();

  // Warm parchment surface
  const grad = ctx.createLinearGradient(0, -cardH / 2, 0, cardH / 2);
  grad.addColorStop(0, '#FFFEF9');
  grad.addColorStop(1, '#F3E3C3');
  ctx.fillStyle = grad;
  rr(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 30);
  ctx.fill();

  // Speech/callout pointer pointing gently toward the active speaker!
  if (isSide) {
    const dir = placement === 'right' ? -1 : 1;
    ctx.fillStyle = '#FFF9EA';
    ctx.strokeStyle = '#9B2226';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(dir * cardW / 2, 110);
    ctx.lineTo(dir * (cardW / 2 + 34), 144);
    ctx.lineTo(dir * cardW / 2, 168);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cover inner seam line cleanly
    ctx.fillStyle = '#F7EBD1';
    ctx.fillRect(dir === -1 ? -cardW / 2 - 2 : cardW / 2 - 12, 108, 14, 62);
  }

  // Crimson & gold Rajasthani theatre border
  ctx.strokeStyle = '#9B2226';
  ctx.lineWidth = 7;
  rr(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 30);
  ctx.stroke();
  ctx.strokeStyle = '#E09F3E';
  ctx.lineWidth = 3;
  rr(ctx, -cardW / 2 + 12, -cardH / 2 + 12, cardW - 24, cardH - 24, 22);
  ctx.stroke();

  // Corner brass rivets
  [
    [-cardW / 2 + 28, -cardH / 2 + 28],
    [cardW / 2 - 28, -cardH / 2 + 28],
    [-cardW / 2 + 28, cardH / 2 - 28],
    [cardW / 2 - 28, cardH / 2 - 28],
  ].forEach(([rx, ry]) => {
    ctx.fillStyle = '#E09F3E';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Top kicker badge + bold headline
  const headerY = -cardH / 2 + (isSide ? 54 : 42);
  ctx.textAlign = 'center';
  const kickerText = (scene.popupLabel || 'CONCEPT').toUpperCase();
  ctx.font = `800 ${isSide ? 22 : 19}px "IBM Plex Mono", monospace`;
  const kw = Math.max(140, ctx.measureText(kickerText).width + 38);
  ctx.fillStyle = '#9B2226';
  rr(ctx, -kw / 2, headerY - 22, kw, 32, 8);
  ctx.fill();
  ctx.fillStyle = '#FFE8A3';
  ctx.fillText(kickerText, 0, headerY + 1);

  ctx.font = `800 ${isSide ? 42 : 38}px "Fraunces", serif`;
  ctx.fillStyle = '#1D1412';
  const titleLines = wrapTextLines(ctx, scene.popupTitle || 'Key Concept', cardW - 76).slice(0, isSide ? 2 : 1);
  titleLines.forEach((ln, idx) => {
    ctx.fillText(ln, 0, headerY + 46 + idx * 44, cardW - 72);
  });

  const bodyTop = headerY + 46 + titleLines.length * (isSide ? 42 : 24) + 12;
  const bodyBottom = cardH / 2 - (isSide ? 92 : 28);
  const bodyH = Math.max(100, bodyBottom - bodyTop);
  const bodyCy = (bodyTop + bodyBottom) / 2;

  if (layout === 'image' && conceptImage && conceptImage.complete && conceptImage.naturalWidth > 0) {
    const imgW = cardW - 72;
    const imgH = bodyH - 20;
    ctx.save();
    rr(ctx, -imgW / 2, bodyTop, imgW, imgH, 16);
    ctx.clip();
    const kb = 1 + clamp01(sceneLocalTime / Math.max(1, sceneDur)) * 0.06;
    const srcRatio = conceptImage.naturalWidth / conceptImage.naturalHeight;
    const dstRatio = imgW / imgH;
    let dw = imgW * kb;
    let dh = imgH * kb;
    if (srcRatio > dstRatio) {
      dh = imgH * kb;
      dw = dh * srcRatio;
    } else {
      dw = imgW * kb;
      dh = dw / srcRatio;
    }
    ctx.drawImage(conceptImage, -dw / 2, bodyTop + imgH / 2 - dh / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    rr(ctx, -imgW / 2, bodyTop, imgW, imgH, 16);
    ctx.stroke();
  } else if (layout === 'stat_bars' && info?.items && info.items.length > 0) {
    const items = info.items.slice(0, 4);
    const maxVal = Math.max(
      1,
      ...items.map((it) => it.numericValue ?? (parseFloat(it.value.replace(/[^0-9.]/g, '')) || 10)),
    );
    const innerW = cardW - 96;
    const slotW = innerW / items.length;
    const barW = Math.min(118, slotW * 0.64);
    const baseline = bodyBottom - 44;
    const maxBarH = bodyH - 96;

    ctx.strokeStyle = '#9E8C76';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-innerW / 2, baseline);
    ctx.lineTo(innerW / 2, baseline);
    ctx.stroke();

    items.forEach((it, i) => {
      const val = it.numericValue ?? (parseFloat(it.value.replace(/[^0-9.]/g, '')) || 10);
      const rawT = clamp01((sceneLocalTime - 0.14 - i * 0.14) / 0.48);
      const grow = easeOutBack(rawT);
      const isPeak = val === maxVal;
      const bh = Math.max(20, (val / maxVal) * maxBarH * grow);
      const bx = -innerW / 2 + i * slotW + (slotW - barW) / 2;
      const by = baseline - bh;

      ctx.fillStyle = it.accent || (isPeak ? '#DC2626' : '#1F7A8C');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      rr(ctx, bx, by, barW, bh, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = `800 ${isSide ? 28 : 24}px "IBM Plex Mono", monospace`;
      ctx.fillStyle = isPeak ? '#991B1B' : '#1D1412';
      ctx.fillText(it.value, bx + barW / 2, by - 14, slotW - 10);

      ctx.font = `700 ${isSide ? 24 : 21}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = '#3F2E27';
      ctx.fillText(it.label, bx + barW / 2, baseline + 32, slotW - 8);
    });
  } else if (layout === 'comparison') {
    if (isSide) {
      // Stacked bold myth-vs-reality cards — super readable on mobile!
      const boxW = cardW - 76;
      const boxH = (bodyH - 58) / 2;
      const lIn = easeOutBack(clamp01((sceneLocalTime - 0.12) / 0.34));
      const rIn = easeOutBack(clamp01((sceneLocalTime - 0.28) / 0.34));

      // Top card (Myth / Dream)
      ctx.save();
      ctx.translate(0, bodyTop + boxH / 2);
      ctx.scale(lIn, lIn);
      ctx.fillStyle = '#FEE2E2';
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 4.5;
      rr(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 20);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 26px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#991B1B';
      ctx.fillText(`❌ ${info?.leftTitle || 'MYTH'}`, 0, -boxH / 2 + 42, boxW - 30);
      ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#1D1412';
      wrapTextLines(ctx, info?.leftText || scene.popupFact, boxW - 48).slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(ln, 0, 8 + idx * 38, boxW - 40);
      });
      ctx.restore();

      // Bottom card (Truth / Reality)
      ctx.save();
      ctx.translate(0, bodyTop + boxH + 58 + boxH / 2);
      ctx.scale(rIn, rIn);
      ctx.fillStyle = '#DCFCE7';
      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = 4.5;
      rr(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 20);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 26px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#166534';
      ctx.fillText(`✅ ${info?.rightTitle || 'REALITY'}`, 0, -boxH / 2 + 42, boxW - 30);
      ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#1D1412';
      wrapTextLines(ctx, info?.rightText || scene.popupFact, boxW - 48).slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(ln, 0, 8 + idx * 38, boxW - 40);
      });
      ctx.restore();

      // Center VS seal
      ctx.fillStyle = '#1D1412';
      ctx.strokeStyle = '#E09F3E';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, bodyTop + boxH + 29, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 23px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#FFE8A3';
      ctx.fillText('VS', 0, bodyTop + boxH + 36);
    } else {
      const colW = (cardW - 110) / 2;
      const colH = bodyH - 18;
      ctx.fillStyle = '#FEE2E2';
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 4.5;
      rr(ctx, -colW - 16, bodyTop + 8, colW, colH, 18);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 23px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#991B1B';
      ctx.fillText(`❌ ${info?.leftTitle || 'MYTH'}`, -colW / 2 - 16, bodyTop + 44, colW - 24);
      ctx.font = '700 25px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#1D1412';
      wrapTextLines(ctx, info?.leftText || scene.popupFact, colW - 36).slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(ln, -colW / 2 - 16, bodyTop + 88 + idx * 30, colW - 32);
      });

      ctx.fillStyle = '#DCFCE7';
      ctx.strokeStyle = '#16A34A';
      rr(ctx, 16, bodyTop + 8, colW, colH, 18);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 23px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#166534';
      ctx.fillText(`✅ ${info?.rightTitle || 'REALITY'}`, colW / 2 + 16, bodyTop + 44, colW - 24);
      ctx.font = '700 25px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#1D1412';
      wrapTextLines(ctx, info?.rightText || scene.popupFact, colW - 36).slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(ln, colW / 2 + 16, bodyTop + 88 + idx * 30, colW - 32);
      });
    }
  } else if (layout === 'steps' && info?.items && info.items.length > 0) {
    const steps = info.items.slice(0, 4);
    if (isSide) {
      const gap = 24;
      const stepH = (bodyH - gap * (steps.length - 1)) / steps.length;
      const stepW = cardW - 76;
      const activeStep = Math.floor(sceneLocalTime * 0.9) % steps.length;
      steps.forEach((st, i) => {
        const pop = easeOutBack(clamp01((sceneLocalTime - 0.12 - i * 0.14) / 0.34));
        const sy = bodyTop + i * (stepH + gap) + stepH / 2;
        const isLit = i === activeStep;
        ctx.save();
        ctx.translate(0, sy);
        ctx.scale(pop, pop);
        ctx.fillStyle = isLit ? '#FEF08A' : i === steps.length - 1 ? '#DCFCE7' : '#FFFFFF';
        ctx.strokeStyle = isLit ? '#9B2226' : INK;
        ctx.lineWidth = isLit ? 5 : 3.8;
        rr(ctx, -stepW / 2, -stepH / 2, stepW, stepH, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = st.accent || '#9B2226';
        ctx.beginPath();
        ctx.arc(-stepW / 2 + 44, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '800 26px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(i + 1), -stepW / 2 + 44, 9);

        ctx.textAlign = 'left';
        ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#1D1412';
        ctx.fillText(st.label, -stepW / 2 + 90, -4, stepW - 110);
        ctx.font = '700 22px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#9B2226';
        ctx.fillText(st.value, -stepW / 2 + 90, 28, stepW - 110);
        ctx.restore();
      });
    } else {
      const gap = 28;
      const stepW = (cardW - 92 - gap * (steps.length - 1)) / steps.length;
      const stepH = bodyH - 34;
      const startX = -cardW / 2 + 46;
      steps.forEach((st, i) => {
        const sx = startX + i * (stepW + gap);
        ctx.fillStyle = i === steps.length - 1 ? '#DCFCE7' : '#FFFFFF';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        rr(ctx, sx, bodyCy - stepH / 2, stepW, stepH, 16);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = st.accent || '#9B2226';
        ctx.beginPath();
        ctx.arc(sx + stepW / 2, bodyCy - stepH / 2 + 24, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '800 20px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(i + 1), sx + stepW / 2, bodyCy - stepH / 2 + 31);
        ctx.font = '800 21px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#1D1412';
        ctx.fillText(st.label, sx + stepW / 2, bodyCy + 8, stepW - 18);
        ctx.font = '700 18px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#9B2226';
        ctx.fillText(st.value, sx + stepW / 2, bodyCy + 36, stepW - 16);
      });
    }
  } else if (layout === 'formula' && info?.items && info.items.length > 0) {
    const parts = info.items.slice(0, 4);
    if (isSide) {
      const gap = 28;
      const rowH = (bodyH - gap * (parts.length - 1)) / parts.length;
      const rowW = cardW - 92;
      parts.forEach((p, i) => {
        const isTotal = i === parts.length - 1;
        const py = bodyTop + i * (rowH + gap) + rowH / 2;
        const pop = easeOutBack(clamp01((sceneLocalTime - 0.1 - i * 0.14) / 0.32));
        ctx.save();
        ctx.translate(0, py);
        ctx.scale(pop, pop);
        ctx.fillStyle = isTotal ? '#9B2226' : '#FFFFFF';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        rr(ctx, -rowW / 2, -rowH / 2, rowW, rowH, 16);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = isTotal ? '#FFFFFF' : '#3F2E27';
        ctx.fillText(p.label, -rowW / 2 + 28, 8, rowW * 0.56);

        ctx.textAlign = 'right';
        ctx.font = '900 32px "IBM Plex Mono", monospace';
        ctx.fillStyle = isTotal ? '#FFE8A3' : '#9B2226';
        ctx.fillText(p.value, rowW / 2 - 28, 10, rowW * 0.38);
        ctx.restore();

        if (i < parts.length - 1) {
          ctx.textAlign = 'center';
          ctx.font = '900 30px "Plus Jakarta Sans", sans-serif';
          ctx.fillStyle = '#9B2226';
          ctx.fillText(i === parts.length - 2 ? '=' : '+', 0, py + rowH / 2 + gap / 2 + 10);
        }
      });
    } else {
      const gap = 34;
      const pillW = (cardW - 92 - gap * (parts.length - 1)) / parts.length;
      const pillH = bodyH - 42;
      const startX = -cardW / 2 + 46;
      parts.forEach((p, i) => {
        const isTotal = i === parts.length - 1;
        const px = startX + i * (pillW + gap);
        ctx.fillStyle = isTotal ? '#9B2226' : '#FFFFFF';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        rr(ctx, px, bodyCy - pillH / 2, pillW, pillH, 16);
        ctx.fill();
        ctx.stroke();
        ctx.font = '800 28px "IBM Plex Mono", monospace';
        ctx.fillStyle = isTotal ? '#FFE8A3' : '#9B2226';
        ctx.fillText(p.value, px + pillW / 2, bodyCy - 4, pillW - 18);
        ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = isTotal ? '#FFFFFF' : '#3F2E27';
        ctx.fillText(p.label, px + pillW / 2, bodyCy + 26, pillW - 16);
        if (i < parts.length - 1) {
          ctx.font = '900 38px "Plus Jakarta Sans", sans-serif';
          ctx.fillStyle = '#9B2226';
          ctx.fillText(i === parts.length - 2 ? '=' : '+', px + pillW + gap / 2, bodyCy + 10);
        }
      });
    }
  } else if (layout === 'diagram') {
    drawDiagramArtwork(
      ctx,
      info?.diagramTheme || 'emi_leak',
      0,
      bodyCy,
      cardW - 64,
      bodyH - 12,
      sceneLocalTime,
      isSide,
    );
  } else {
    ctx.font = `700 ${isSide ? 32 : 27}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = '#3F2E27';
    wrapTextLines(ctx, scene.popupFact || '', cardW - 84).slice(0, isSide ? 4 : 2).forEach((ln, idx) => {
      ctx.fillText(ln, 0, bodyCy - (isSide ? 40 : 12) + idx * (isSide ? 42 : 32), cardW - 76);
    });
  }

  // Bottom takeaway footer strip on roomy side boards!
  if (isSide && scene.popupFact) {
    ctx.fillStyle = 'rgba(155, 34, 38, 0.08)';
    rr(ctx, -cardW / 2 + 28, cardH / 2 - 80, cardW - 56, 56, 14);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#3F2E27';
    wrapTextLines(ctx, scene.popupFact, cardW - 84).slice(0, 1).forEach((ln) => {
      ctx.fillText(ln, 0, cardH / 2 - 44, cardW - 76);
    });
  }

  ctx.restore();
}
