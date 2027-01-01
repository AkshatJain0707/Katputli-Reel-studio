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

/**
 * Sets ctx.font to the largest size in [minFont, maxFont] that fits `text` within `maxW`.
 * Prevents squished horizontal scaling and prevents text from ever overflowing a card/pill.
 */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxFont: number,
  minFont: number,
  weight: number | string,
  family: string,
): number {
  let size = maxFont;
  while (size > minFont) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    size -= 1;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  maxFont: number,
  minFont: number,
  weight: number | string,
  family: string,
  baseline: CanvasTextBaseline = 'middle',
): void {
  const safeMaxW = Math.max(12, maxW);
  fitText(ctx, text, safeMaxW, maxFont, minFont, weight, family);
  const prevBaseline = ctx.textBaseline;
  ctx.textBaseline = baseline;
  ctx.fillText(text, x, y, safeMaxW);
  ctx.textBaseline = prevBaseline;
}

function drawOperatorSeal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  symbol: string,
  radius = 19,
): void {
  ctx.save();
  ctx.fillStyle = '#FFE8A3';
  ctx.strokeStyle = '#9B2226';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#9B2226';
  ctx.font = `900 ${Math.round(radius * 1.2)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, x, y + 1);
  ctx.restore();
}

/** Wraps text into at most `maxLines` lines while stepping down font size if needed so all lines fit cleanly. */
function fitWrappedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  maxLines: number,
  maxFont: number,
  minFont: number,
  weight: number | string,
  family: string,
): { lines: string[]; fontSize: number } {
  let size = maxFont;
  while (size >= minFont) {
    ctx.font = `${weight} ${size}px ${family}`;
    const lines = wrapTextLines(ctx, text, maxW);
    if (lines.length <= maxLines) {
      return { lines, fontSize: size };
    }
    size -= 1.5;
  }
  ctx.font = `${weight} ${minFont}px ${family}`;
  const lines = wrapTextLines(ctx, text, maxW);
  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    const last = trimmed[maxLines - 1];
    trimmed[maxLines - 1] = last.length > 3 ? `${last.replace(/[.,;:\s]+$/, '')}…` : last;
    return { lines: trimmed, fontSize: minFont };
  }
  return { lines, fontSize: minFont };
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

function drawStepMiniIcon(
  ctx: CanvasRenderingContext2D,
  idx: number,
  isLast: boolean,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (isLast) {
    // Golden trophy / victory check shield
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.45);
    ctx.lineTo(r * 0.56, -r * 0.45);
    ctx.lineTo(r * 0.42, r * 0.14);
    ctx.lineTo(0, r * 0.55);
    ctx.lineTo(-r * 0.42, r * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#14532D';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, -r * 0.02);
    ctx.lineTo(-r * 0.04, r * 0.2);
    ctx.lineTo(r * 0.28, -r * 0.2);
    ctx.stroke();
  } else if (idx === 0) {
    // Glowing Rupee coin badge
    drawCoin(ctx, 0, 0, r * 0.68, '₹');
  } else {
    // Warning / fee percentage spark badge
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.58);
    ctx.lineTo(r * 0.56, r * 0.44);
    ctx.lineTo(-r * 0.56, r * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9B2226';
    ctx.font = `900 ${Math.round(r * 0.72)}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('%', 0, r * 0.14);
  }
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

  // Clip all diagram artwork safely inside the warm inset frame
  rr(ctx, -boxW / 2 + 4, -boxH / 2 + 4, boxW - 8, boxH - 8, 15);
  ctx.clip();

  // Scale inner drawing cleanly to fit either tall side-board or wide top-board!
  const drawScale = isTall ? Math.min(boxW / 480, boxH / 356) : Math.min(boxW / 700, boxH / 168);
  ctx.scale(drawScale, drawScale);

  if (theme === 'emi_leak') {
    const pulse = Math.sin(t * 3.6) * 3;
    if (isTall) {
      // Clean non-overlapping stacked story: Phone at top -> Leak pipe + 3 crisp side pills -> Vault box at bottom
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.8;
      rr(ctx, -124, -162, 248, 92, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      rr(ctx, -110, -150, 220, 68, 10);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.textAlign = 'center';
      drawFittedText(ctx, '0% EMI PHONE', 0, -130, 198, 24, 15, 900, '"Plus Jakarta Sans", sans-serif');
      drawFittedText(ctx, 'Tag: ₹60,000', 0, -101, 194, 19, 13, 700, '"IBM Plex Mono", monospace');

      // Leaking pipe strictly centered
      drawArrow(ctx, 0, -64, 0, 38, '#DC2626', 11);
      // Falling animated rupee coins along pipe
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.72 + i * 0.33) % 1;
        const ry = lerp(-56, 30, p);
        const rx = Math.sin(p * Math.PI * 2 + i) * 14;
        drawCoin(ctx, rx, ry, 13);
      }

      // 3 crisp non-overlapping leak pills kept comfortably inside the frame border
      const leakSteps = [
        { lbl: '1. Lost Disc.', x: -124, y: -34 },
        { lbl: '2. Proc. Fee', x: 124, y: -12 },
        { lbl: '3. +18% GST', x: -124, y: 12 },
      ];
      const litLeak = Math.floor(t * 1.15) % leakSteps.length;
      leakSteps.forEach((st, idx) => {
        const active = idx === litLeak;
        const pw = 166;
        const ph = 34;
        ctx.fillStyle = active ? '#DC2626' : '#FFFDF5';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.8;
        rr(ctx, st.x - pw / 2, st.y - ph / 2, pw, ph, 17);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = active ? '#FFFFFF' : '#9B2226';
        ctx.textAlign = 'center';
        drawFittedText(ctx, st.lbl, st.x, st.y + 0.5, pw - 22, 15.5, 11.5, 800, '"IBM Plex Mono", monospace');
      });

      // Sneaky bank vault box at bottom with generous horizontal & vertical padding!
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      rr(ctx, -206, 54 + pulse * 0.4, 412, 108, 18);
      ctx.fill();
      ctx.fillStyle = '#9B2226';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.6;
      rr(ctx, -210, 48 + pulse * 0.4, 420, 108, 18);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFE8A3';
      drawFittedText(ctx, 'BANK HIDDEN POCKET', 0, 74 + pulse * 0.4, 378, 19, 13, 800, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#FFFFFF';
      drawFittedText(ctx, 'Lost Discount + Fee + 18% GST', 0, 104 + pulse * 0.4, 378, 21, 13.5, 800, '"Plus Jakarta Sans", sans-serif');
      ctx.fillStyle = '#FDE047';
      drawFittedText(ctx, '= ₹7,500 EXTRA GONE!', 0, 134 + pulse * 0.4, 378, 18.5, 13, 800, '"IBM Plex Mono", monospace');
    } else {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      rr(ctx, -290, -64, 174, 128, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      rr(ctx, -276, -50, 146, 98, 8);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.textAlign = 'center';
      drawFittedText(ctx, '0%', -203, -6, 128, 34, 22, 900, '"Plus Jakarta Sans", sans-serif');
      drawFittedText(ctx, 'EMI TAG', -203, 28, 128, 20, 14, 700, '"IBM Plex Mono", monospace');

      drawArrow(ctx, -106, 0, 68, 0, '#DC2626', 10);
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.8 + i * 0.33) % 1;
        drawCoin(ctx, lerp(-96, 62, p), -6 - Math.sin(p * Math.PI) * 28, 16);
      }

      ctx.fillStyle = '#9B2226';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      rr(ctx, 82, -58 + pulse * 0.3, 226, 116, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE8A3';
      drawFittedText(ctx, 'HIDDEN FEES', 195, -22 + pulse * 0.3, 200, 21, 14, 800, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#FFFFFF';
      drawFittedText(ctx, 'Lost Discount', 195, 10 + pulse * 0.3, 200, 20, 13, 700, '"Plus Jakarta Sans", sans-serif');
      drawFittedText(ctx, '+ Fee + 18% GST', 195, 38 + pulse * 0.3, 200, 19, 13, 700, '"Plus Jakarta Sans", sans-serif');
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
  } else if (theme === 'fan_sweat') {
    const gap = isTall ? 118 : 196;
    // Spinning ceiling/pedestal fan on left
    ctx.save();
    ctx.translate(-gap, -6);
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (let b = 0; b < 3; b++) {
      ctx.save();
      ctx.rotate(t * 7.5 + (b * Math.PI * 2) / 3);
      ctx.fillStyle = '#38BDF8';
      rr(ctx, -10, -64, 20, 48, 10);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    // Swirling cool airflow ribbons
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const yOff = -30 + i * 30;
      const slide = ((t * 110 + i * 42) % 120) - 55;
      ctx.beginPath();
      ctx.moveTo(slide - 34, yOff);
      ctx.quadraticCurveTo(slide, yOff - 12, slide + 34, yOff);
      ctx.stroke();
    }
    // Evaporating sweat drops -> cool smile face on right!
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(gap, 4, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(gap - 15, -8, 5.5, 0, Math.PI * 2);
    ctx.arc(gap + 15, -8, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gap, 6, 22, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0369A1';
    drawFittedText(ctx, 'EVAPORATION COOLING', 0, 86, isTall ? 380 : 520, 18, 13, 800, '"IBM Plex Mono", monospace');
  } else if (theme === 'process_cycle') {
    const nodes = [
      { ang: -Math.PI / 2, lbl: 'STEP 1', c: '#1F7A8C' },
      { ang: Math.PI / 6, lbl: 'STEP 2', c: '#E09F3E' },
      { ang: (Math.PI * 5) / 6, lbl: 'STEP 3', c: '#16A34A' },
    ];
    const rad = isTall ? 92 : 56;
    ctx.strokeStyle = '#9B2226';
    ctx.lineWidth = 5;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -t * 38;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    nodes.forEach((n, idx) => {
      const nx = Math.cos(n.ang) * rad;
      const ny = Math.sin(n.ang) * rad;
      const pulse = Math.floor(t * 1.4) % 3 === idx ? 1.1 : 1;
      ctx.save();
      ctx.translate(nx, ny);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = n.c;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, n.lbl, 0, 1, 56, 15, 11, 900, '"IBM Plex Mono", monospace');
      ctx.restore();
    });
  } else if (theme === 'magnify_fact') {
    // Bold magnifying glass zooming into a crisp highlighted proof document!
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    rr(ctx, -148, -74, 210, 148, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    rr(ctx, -124, -44, 154, 14, 7);
    ctx.fill();
    rr(ctx, -124, -14, 128, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    rr(ctx, -124, 18, 162, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    drawFittedText(ctx, 'FINE PRINT', -43, 37, 146, 16, 12, 800, '"IBM Plex Mono", monospace');

    const mx = 74 + Math.sin(t * 2.4) * 14;
    const my = -8 + Math.cos(t * 2.0) * 8;
    ctx.strokeStyle = '#9B2226';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx + 34, my + 34);
    ctx.lineTo(mx + 82, my + 82);
    ctx.stroke();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(mx, my, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    drawFittedText(ctx, 'FACT!', mx, my + 7, 86, 22, 15, 900, '"IBM Plex Mono", monospace');
  } else if (theme === 'spicy_milk') {
    ctx.textAlign = 'center';
    if (isTall) {
      // Stacked clean cards with zero overlap!
      const bw = 392;
      const bh = 112;
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      rr(ctx, -bw / 2, -138, bw, bh, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      drawFittedText(ctx, '💧 WATER', 0, -100, bw - 36, 26, 17, 900, '"Plus Jakarta Sans", sans-serif');
      drawFittedText(ctx, 'Spreads Spicy Oil ❌', 0, -60, bw - 36, 20, 13.5, 700, '"Plus Jakarta Sans", sans-serif');

      ctx.fillStyle = '#16A34A';
      rr(ctx, -bw / 2, 26, bw, bh, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      drawFittedText(ctx, '🥛 MILK', 0, 64, bw - 36, 26, 17, 900, '"Plus Jakarta Sans", sans-serif');
      drawFittedText(ctx, 'Washes Capsaicin Away ✅', 0, 104, bw - 36, 20, 13.5, 700, '"Plus Jakarta Sans", sans-serif');

      ctx.fillStyle = '#1D1412';
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, 31 + Math.sin(t * 5.5) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE8A3';
      drawFittedText(ctx, 'VS', 0, 1, 50, 20, 14, 900, '"IBM Plex Mono", monospace');
    } else {
      const gap = 212;
      const bw = 224;
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      rr(ctx, -gap - bw / 2, -58, bw, 116, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      drawFittedText(ctx, 'WATER', -gap, -18, bw - 24, 24, 15, 800, '"Plus Jakarta Sans", sans-serif');
      drawFittedText(ctx, 'Spreads Oil ❌', -gap, 20, bw - 24, 17, 12, 700, '"Plus Jakarta Sans", sans-serif');

      ctx.fillStyle = '#16A34A';
      rr(ctx, gap - bw / 2, -58, bw, 116, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      drawFittedText(ctx, 'MILK', gap, -18, bw - 24, 24, 15, 800, '"Plus Jakarta Sans", sans-serif');
      drawFittedText(ctx, 'Washes Capsaicin ✅', gap, 20, bw - 22, 16.5, 11.5, 700, '"Plus Jakarta Sans", sans-serif');

      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, 0, 31 + Math.sin(t * 6) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFDF5';
      drawFittedText(ctx, 'BURN', 0, 1, 52, 15, 11, 800, '"IBM Plex Mono", monospace');
    }
  } else if (theme === 'percent_pie') {
    const pct = 0.28 + 0.04 * Math.sin(t * 1.8);
    const pctLabel = `${Math.round(pct * 100)}%`;
    if (isTall) {
      // Modern donut chart with crisp center readout + balanced stacked legend pills!
      const pieY = -44;
      const outerR = 82;
      const innerR = 46;
      ctx.fillStyle = '#1F7A8C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, pieY, outerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(0, pieY);
      ctx.arc(0, pieY, outerR, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF8E7';
      ctx.beginPath();
      ctx.arc(0, pieY, innerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#991B1B';
      drawFittedText(ctx, pctLabel, 0, pieY - 6, 72, 28, 18, 900, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#5C4338';
      drawFittedText(ctx, 'HIDDEN', 0, pieY + 18, 68, 13, 10, 800, '"IBM Plex Mono", monospace');

      // Two tidy legend pills underneath
      [
        { y: 74, bg: '#DC2626', fg: '#FFFFFF', text: 'Hidden Slice: Fee + Interest + GST' },
        { y: 124, bg: '#1F7A8C', fg: '#FFFFFF', text: 'Actual Base Price of Item' },
      ].forEach((leg) => {
        ctx.fillStyle = leg.bg;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        rr(ctx, -196, leg.y - 20, 392, 40, 20);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = leg.fg;
        drawFittedText(ctx, leg.text, 0, leg.y + 0.5, 360, 17, 12, 800, '"Plus Jakarta Sans", sans-serif');
      });
    } else {
      const pieX = -196;
      ctx.fillStyle = '#1F7A8C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(pieX, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(pieX, 0);
      ctx.arc(pieX, 0, 56, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF8E7';
      ctx.beginPath();
      ctx.arc(pieX, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#991B1B';
      drawFittedText(ctx, pctLabel, pieX, 1, 50, 17, 12, 900, '"IBM Plex Mono", monospace');

      const pillX = 68;
      const pillW = 340;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 3.5;
      rr(ctx, pillX - pillW / 2, -40, pillW, 80, 16);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1D1412';
      drawFittedText(ctx, 'Hidden Slice Revealed', pillX, -13, pillW - 32, 23, 14, 800, '"Plus Jakarta Sans", sans-serif');
      ctx.fillStyle = '#9B2226';
      drawFittedText(ctx, 'Fee + Interest + 18% GST', pillX, 17, pillW - 32, 18, 12, 700, '"IBM Plex Mono", monospace');
    }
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
      // Glossy bevel stripe on left edge of bar
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      rr(ctx, bx + 6, (isTall ? 88 : 52) - bh + 6, 12, Math.max(8, bh - 12), 5);
      ctx.fill();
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

  const inAnim = easeOutBack(clamp01((sceneLocalTime - 0.08) / 0.42));
  const inFade = clamp01((sceneLocalTime - 0.05) / 0.24);
  const outFade = clamp01((sceneDur - sceneLocalTime) / 0.28);
  const alpha = Math.min(inFade * inFade * (3 - 2 * inFade), outFade * outFade * (3 - 2 * outFade));
  if (alpha <= 0.01) return;

  const isSide = placement !== 'top';
  const cardW = isSide ? 576 : layout !== 'card' ? 912 : 856;
  const cardH = isSide ? 672 : layout === 'image' ? 356 : layout !== 'card' ? 316 : 196;
  const cx = placement === 'right' ? 738 : placement === 'left' ? 342 : w / 2;
  const cy = (isSide ? 714 : 346) + Math.sin(sceneLocalTime * 2.1) * 3.0;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx + (isSide ? (1 - inAnim) * (placement === 'right' ? 54 : -54) : 0), cy - (isSide ? 0 : (1 - inAnim) * 28));
  const sc = lerp(0.9, 1.0, inAnim);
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

  // Clip ALL inner content cleanly inside the gilded parchment frame so NOTHING can ever spill out!
  ctx.save();
  rr(ctx, -cardW / 2 + 16, -cardH / 2 + 16, cardW - 32, cardH - 32, 18);
  ctx.clip();

  // Subtle decorative warm cream header wash
  ctx.fillStyle = 'rgba(224, 159, 62, 0.09)';
  ctx.fillRect(-cardW / 2, -cardH / 2, cardW, isSide ? 128 : 96);

  // Top kicker badge + bold headline (strictly bounded inside cardW with crisp vertical centering!)
  const headerY = -cardH / 2 + (isSide ? 48 : 38);
  ctx.textAlign = 'center';
  const kickerText = (scene.popupLabel || 'CONCEPT').toUpperCase();
  const kickerMaxW = cardW - 104;
  fitText(ctx, kickerText, kickerMaxW - 30, isSide ? 18 : 16.5, 12.5, 800, '"IBM Plex Mono", monospace');
  const kw = Math.min(kickerMaxW, Math.max(138, ctx.measureText(kickerText).width + 38));
  ctx.fillStyle = '#9B2226';
  rr(ctx, -kw / 2, headerY - 16, kw, 32, 16);
  ctx.fill();
  ctx.fillStyle = '#FFE8A3';
  drawFittedText(ctx, kickerText, 0, headerY + 0.5, kw - 24, isSide ? 17.5 : 16, 12, 800, '"IBM Plex Mono", monospace');

  ctx.fillStyle = '#1D1412';
  const titleMaxLines = isSide ? 2 : 1;
  const { lines: titleLines, fontSize: titleFontSize } = fitWrappedLines(
    ctx,
    scene.popupTitle || 'Key Concept',
    cardW - 88,
    titleMaxLines,
    isSide ? 35 : 32,
    isSide ? 21 : 20,
    800,
    '"Fraunces", serif',
  );
  const titleLineGap = titleFontSize * 1.14;
  const titleStartY = headerY + 42 + (titleLines.length > 1 ? 0 : 4);
  ctx.textBaseline = 'middle';
  titleLines.forEach((ln, idx) => {
    ctx.fillText(ln, 0, titleStartY + idx * titleLineGap, cardW - 84);
  });

  // Thin decorative gold divider under headline
  const dividerY = titleStartY + Math.max(0, titleLines.length - 1) * titleLineGap + titleFontSize * 0.58 + 8;
  ctx.strokeStyle = 'rgba(224, 159, 62, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-cardW / 2 + 44, dividerY);
  ctx.lineTo(cardW / 2 - 44, dividerY);
  ctx.stroke();

  const bodyTop = dividerY + 14;
  const footerH = isSide && scene.popupFact ? 82 : 0;
  const bodyBottom = cardH / 2 - (footerH ? footerH + 34 : 26);
  const bodyH = Math.max(96, bodyBottom - bodyTop);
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
    const baseline = bodyBottom - 54;
    const maxBarH = Math.max(60, baseline - bodyTop - 74);

    // Subtle background chart horizontal guide ticks
    ctx.strokeStyle = 'rgba(155, 34, 38, 0.12)';
    ctx.lineWidth = 2;
    [0.33, 0.66, 1.0].forEach((lvl) => {
      const gy = baseline - maxBarH * lvl;
      ctx.beginPath();
      ctx.moveTo(-innerW / 2, gy);
      ctx.lineTo(innerW / 2, gy);
      ctx.stroke();
    });

    ctx.strokeStyle = '#9E8C76';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-innerW / 2, baseline);
    ctx.lineTo(innerW / 2, baseline);
    ctx.stroke();

    const minVal = Math.min(...items.map((it) => it.numericValue ?? (parseFloat(it.value.replace(/[^0-9.]/g, '')) || 10)));

    items.forEach((it, i) => {
      const val = it.numericValue ?? (parseFloat(it.value.replace(/[^0-9.]/g, '')) || 10);
      const rawT = clamp01((sceneLocalTime - 0.14 - i * 0.14) / 0.48);
      const grow = easeOutBack(rawT);
      const isPeak = val === maxVal;
      const isBest = val === minVal && items.length >= 2;
      const bh = Math.max(20, (val / maxVal) * maxBarH * grow);
      const bx = -innerW / 2 + i * slotW + (slotW - barW) / 2;
      const by = baseline - bh;

      // Drop shadow behind bar
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      rr(ctx, bx + 5, by + 5, barW, bh, 12);
      ctx.fill();

      const barBase = it.accent || (isPeak ? '#DC2626' : '#1F7A8C');
      ctx.fillStyle = barBase;
      ctx.strokeStyle = INK;
      ctx.lineWidth = isPeak ? 4.5 : 3.8;
      rr(ctx, bx, by, barW, bh, 12);
      ctx.fill();
      ctx.stroke();

      // Glossy 3D highlight sheen on bar left edge
      if (bh > 28) {
        ctx.fillStyle = 'rgba(255,255,255,0.24)';
        rr(ctx, bx + 7, by + 7, Math.max(8, barW * 0.16), bh - 14, 5);
        ctx.fill();
      }

      // Crisp non-overlapping value pill directly above bar top
      const valY = by - 20;
      const valPillW = Math.min(slotW - 10, Math.max(66, barW + 10));
      ctx.fillStyle = isPeak ? '#FEE2E2' : '#FFFFFF';
      ctx.strokeStyle = isPeak ? '#DC2626' : 'rgba(36, 20, 16, 0.35)';
      ctx.lineWidth = 2.2;
      rr(ctx, bx + barW / 2 - valPillW / 2, valY - 14, valPillW, 28, 14);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = isPeak ? '#991B1B' : '#1D1412';
      drawFittedText(ctx, it.value, bx + barW / 2, valY + 0.5, valPillW - 12, isSide ? 19 : 17, 11.5, 800, '"IBM Plex Mono", monospace');

      // Tag badge sits cleanly ABOVE the value pill with zero collision!
      if ((isPeak || isBest) && grow > 0.72) {
        const tagY = valY - 30 + Math.sin(sceneLocalTime * 5 + i) * 2;
        const badgeW = Math.min(slotW - 8, 92);
        ctx.fillStyle = isPeak ? '#DC2626' : '#16A34A';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.4;
        rr(ctx, bx + barW / 2 - badgeW / 2, tagY - 11, badgeW, 22, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        drawFittedText(ctx, isPeak ? 'HIGHEST!' : 'SAVE ★', bx + barW / 2, tagY + 0.5, badgeW - 10, 11.5, 9, 800, '"IBM Plex Mono", monospace');
      }

      // Wrapped 2-line bottom category label so long text never squishes!
      ctx.fillStyle = '#3F2E27';
      const lblFit = fitWrappedLines(ctx, it.label, slotW - 10, 2, isSide ? 18 : 16, 11.5, 700, '"Plus Jakarta Sans", sans-serif');
      const lGap = lblFit.fontSize * 1.15;
      ctx.textBaseline = 'middle';
      lblFit.lines.forEach((ln, li) => {
        ctx.fillText(ln, bx + barW / 2, baseline + 20 + li * lGap, slotW - 8);
      });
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
      ctx.save();
      rr(ctx, -boxW / 2 + 8, -boxH / 2 + 8, boxW - 16, boxH - 16, 14);
      ctx.clip();
      ctx.fillStyle = '#991B1B';
      drawFittedText(ctx, `❌ ${info?.leftTitle || 'MYTH'}`, 0, -boxH / 2 + 38, boxW - 40, 23, 15, 800, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#1D1412';
      const lFit = fitWrappedLines(ctx, info?.leftText || scene.popupFact, boxW - 52, 2, 27, 17, 700, '"Plus Jakarta Sans", sans-serif');
      const lGap = lFit.fontSize * 1.24;
      const lStart = 12 - ((lFit.lines.length - 1) * lGap) / 2;
      lFit.lines.forEach((ln, idx) => {
        ctx.fillText(ln, 0, lStart + idx * lGap, boxW - 44);
      });
      ctx.restore();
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
      ctx.save();
      rr(ctx, -boxW / 2 + 8, -boxH / 2 + 8, boxW - 16, boxH - 16, 14);
      ctx.clip();
      ctx.fillStyle = '#166534';
      drawFittedText(ctx, `✅ ${info?.rightTitle || 'REALITY'}`, 0, -boxH / 2 + 38, boxW - 40, 23, 15, 800, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#1D1412';
      const rFit = fitWrappedLines(ctx, info?.rightText || scene.popupFact, boxW - 52, 2, 27, 17, 700, '"Plus Jakarta Sans", sans-serif');
      const rGap = rFit.fontSize * 1.24;
      const rStart = 12 - ((rFit.lines.length - 1) * rGap) / 2;
      rFit.lines.forEach((ln, idx) => {
        ctx.fillText(ln, 0, rStart + idx * rGap, boxW - 44);
      });
      ctx.restore();
      ctx.restore();

      // Center VS seal
      ctx.fillStyle = '#1D1412';
      ctx.strokeStyle = '#E09F3E';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, bodyTop + boxH + 29, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE8A3';
      drawFittedText(ctx, 'VS', 0, bodyTop + boxH + 30, 44, 21, 14, 900, '"IBM Plex Mono", monospace');
    } else {
      const colW = (cardW - 110) / 2;
      const colH = bodyH - 14;
      const topY = bodyTop + 8;
      ctx.fillStyle = '#FEE2E2';
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 4.5;
      rr(ctx, -colW - 16, topY, colW, colH, 18);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      rr(ctx, -colW - 8, topY + 6, colW - 16, colH - 12, 12);
      ctx.clip();
      ctx.fillStyle = '#991B1B';
      drawFittedText(ctx, `❌ ${info?.leftTitle || 'MYTH'}`, -colW / 2 - 16, topY + 34, colW - 32, 21, 14, 800, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#1D1412';
      const lFit = fitWrappedLines(ctx, info?.leftText || scene.popupFact, colW - 40, 2, 23, 15, 700, '"Plus Jakarta Sans", sans-serif');
      const lGap = lFit.fontSize * 1.24;
      const lStart = topY + colH * 0.6 - ((lFit.lines.length - 1) * lGap) / 2;
      lFit.lines.forEach((ln, idx) => {
        ctx.fillText(ln, -colW / 2 - 16, lStart + idx * lGap, colW - 36);
      });
      ctx.restore();

      ctx.fillStyle = '#DCFCE7';
      ctx.strokeStyle = '#16A34A';
      rr(ctx, 16, topY, colW, colH, 18);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      rr(ctx, 24, topY + 6, colW - 16, colH - 12, 12);
      ctx.clip();
      ctx.fillStyle = '#166534';
      drawFittedText(ctx, `✅ ${info?.rightTitle || 'REALITY'}`, colW / 2 + 16, topY + 34, colW - 32, 21, 14, 800, '"IBM Plex Mono", monospace');
      ctx.fillStyle = '#1D1412';
      const rFit = fitWrappedLines(ctx, info?.rightText || scene.popupFact, colW - 40, 2, 23, 15, 700, '"Plus Jakarta Sans", sans-serif');
      const rGap = rFit.fontSize * 1.24;
      const rStart = topY + colH * 0.6 - ((rFit.lines.length - 1) * rGap) / 2;
      rFit.lines.forEach((ln, idx) => {
        ctx.fillText(ln, colW / 2 + 16, rStart + idx * rGap, colW - 36);
      });
      ctx.restore();
    }
  } else if (layout === 'steps' && info?.items && info.items.length > 0) {
    const steps = info.items.slice(0, 4);
    const activeStep = Math.floor(sceneLocalTime * 1.05) % steps.length;
    if (isSide) {
      const gap = 28;
      const stepH = (bodyH - gap * (steps.length - 1)) / steps.length;
      const stepW = cardW - 76;
      steps.forEach((st, i) => {
        const pop = easeOutBack(clamp01((sceneLocalTime - 0.12 - i * 0.14) / 0.34));
        const sy = bodyTop + i * (stepH + gap) + stepH / 2;
        const isLit = i === activeStep;
        const isLast = i === steps.length - 1;
        ctx.save();
        ctx.translate(0, sy);
        ctx.scale(pop * (isLit ? 1.03 : 1), pop * (isLit ? 1.03 : 1));
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        rr(ctx, -stepW / 2 + 5, -stepH / 2 + 6, stepW, stepH, 18);
        ctx.fill();

        ctx.fillStyle = isLit ? '#FEF08A' : isLast ? '#DCFCE7' : '#FFFFFF';
        ctx.strokeStyle = isLit ? '#9B2226' : INK;
        ctx.lineWidth = isLit ? 5.5 : 3.8;
        rr(ctx, -stepW / 2, -stepH / 2, stepW, stepH, 18);
        ctx.fill();
        ctx.stroke();

        // Strict inner clip inside step card so text can NEVER spill outside
        ctx.save();
        rr(ctx, -stepW / 2 + 6, -stepH / 2 + 6, stepW - 12, stepH - 12, 14);
        ctx.clip();

        // Rich illustrated icon circle instead of plain number
        ctx.fillStyle = st.accent || '#9B2226';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-stepW / 2 + 44, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawStepMiniIcon(ctx, i, isLast, -stepW / 2 + 44, 0, 20);

        const textStartX = -stepW / 2 + 86;
        const textMaxW = stepW - 108;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#1D1412';
        drawFittedText(ctx, st.label, textStartX, -stepH * 0.16, textMaxW, 24, 14, 800, '"Plus Jakarta Sans", sans-serif');
        ctx.fillStyle = '#9B2226';
        drawFittedText(ctx, st.value, textStartX, stepH * 0.2, textMaxW, 19, 12.5, 700, '"IBM Plex Mono", monospace');
        ctx.restore();

        if (isLast) {
          ctx.fillStyle = '#16A34A';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.4;
          rr(ctx, stepW / 2 - 118, -stepH / 2 - 14, 108, 24, 12);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.fillStyle = '#FFFFFF';
          drawFittedText(ctx, 'PRO RULE ★', stepW / 2 - 64, -stepH / 2 - 2, 96, 12, 9.5, 800, '"IBM Plex Mono", monospace');
        }
        ctx.restore();

        if (i < steps.length - 1) {
          drawArrow(ctx, 0, sy + stepH / 2 + 3, 0, sy + stepH / 2 + gap - 5, '#E09F3E', 5);
        }
      });
    } else {
      const gap = 34;
      const stepW = (cardW - 92 - gap * (steps.length - 1)) / steps.length;
      const stepH = bodyH - 34;
      const startX = -cardW / 2 + 46;
      steps.forEach((st, i) => {
        const pop = easeOutBack(clamp01((sceneLocalTime - 0.1 - i * 0.14) / 0.32));
        const sx = startX + i * (stepW + gap);
        const cxCard = sx + stepW / 2;
        const isLit = i === activeStep;
        const isLast = i === steps.length - 1;

        ctx.save();
        ctx.translate(cxCard, bodyCy);
        ctx.scale(pop * (isLit ? 1.04 : 1), pop * (isLit ? 1.04 : 1));

        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        rr(ctx, -stepW / 2 + 5, -stepH / 2 + 6, stepW, stepH, 16);
        ctx.fill();

        ctx.fillStyle = isLit ? '#FEF08A' : isLast ? '#DCFCE7' : '#FFFFFF';
        ctx.strokeStyle = isLit ? '#9B2226' : INK;
        ctx.lineWidth = isLit ? 5 : 4;
        rr(ctx, -stepW / 2, -stepH / 2, stepW, stepH, 16);
        ctx.fill();
        ctx.stroke();

        // Top gloss bar
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        rr(ctx, -stepW / 2 + 8, -stepH / 2 + 6, stepW - 16, 10, 5);
        ctx.fill();

        // Sculpted icon seal + strict text clipping inside step card
        ctx.save();
        rr(ctx, -stepW / 2 + 6, -stepH / 2 + 6, stepW - 12, stepH - 12, 12);
        ctx.clip();

        ctx.fillStyle = st.accent || '#9B2226';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -stepH / 2 + 30, 19, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawStepMiniIcon(ctx, i, isLast, 0, -stepH / 2 + 30, 15);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#1D1412';
        drawFittedText(ctx, st.label, 0, 14, stepW - 22, 19, 12, 800, '"Plus Jakarta Sans", sans-serif');
        ctx.fillStyle = '#9B2226';
        drawFittedText(ctx, st.value, 0, 40, stepW - 22, 16, 11, 700, '"IBM Plex Mono", monospace');
        ctx.restore();

        if (isLast) {
          ctx.fillStyle = '#16A34A';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.4;
          rr(ctx, -44, -stepH / 2 - 14, 88, 22, 11);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.fillStyle = '#FFFFFF';
          drawFittedText(ctx, 'WIN ★', 0, -stepH / 2 - 3, 76, 11.5, 9.5, 800, '"IBM Plex Mono", monospace');
        }
        ctx.restore();

        // Animated glowing connector arrow between top cards
        if (i < steps.length - 1) {
          const ax1 = sx + stepW + 4;
          const ax2 = sx + stepW + gap - 6;
          drawArrow(ctx, ax1, bodyCy, ax2, bodyCy, isLit ? '#DC2626' : '#E09F3E', 5);
        }
      });
    }
  } else if (layout === 'formula' && info?.items && info.items.length > 0) {
    const parts = info.items.slice(0, 4);
    if (isSide) {
      const gap = 28;
      const rowH = (bodyH - gap * (parts.length - 1)) / parts.length;
      const rowW = cardW - 92;
      const activeFormulaIdx = Math.min(parts.length - 1, Math.floor((sceneLocalTime / Math.max(2.0, sceneDur * 0.78)) * parts.length));
      parts.forEach((p, i) => {
        const isTotal = i === parts.length - 1;
        const isLit = i === activeFormulaIdx;
        const py = bodyTop + i * (rowH + gap) + rowH / 2;
        const pop = easeOutBack(clamp01((sceneLocalTime - 0.1 - i * 0.14) / 0.32));
        ctx.save();
        ctx.translate(0, py);
        ctx.scale(pop * (isLit ? 1.03 : 1), pop * (isLit ? 1.03 : 1));
        ctx.fillStyle = isTotal ? '#9B2226' : isLit ? '#FEF08A' : '#FFFFFF';
        ctx.strokeStyle = isLit ? '#E09F3E' : INK;
        ctx.lineWidth = isLit ? 5.5 : 4;
        rr(ctx, -rowW / 2, -rowH / 2, rowW, rowH, 16);
        ctx.fill();
        ctx.stroke();

        ctx.save();
        rr(ctx, -rowW / 2 + 6, -rowH / 2 + 6, rowW - 12, rowH - 12, 12);
        ctx.clip();
        ctx.textAlign = 'left';
        ctx.fillStyle = isTotal ? '#FFFFFF' : '#3F2E27';
        drawFittedText(ctx, p.label, -rowW / 2 + 22, 0.5, rowW * 0.49, 23, 14, 700, '"Plus Jakarta Sans", sans-serif');

        ctx.textAlign = 'right';
        ctx.fillStyle = isTotal ? '#FFE8A3' : '#9B2226';
        drawFittedText(ctx, p.value, rowW / 2 - 22, 0.5, rowW * 0.36, 28, 16, 900, '"IBM Plex Mono", monospace');
        ctx.restore();
        ctx.restore();

        if (i < parts.length - 1) {
          drawOperatorSeal(ctx, 0, py + rowH / 2 + gap / 2, i === parts.length - 2 ? '=' : '+', 15);
        }
      });
    } else {
      const gap = 36;
      const pillW = (cardW - 96 - gap * (parts.length - 1)) / parts.length;
      const pillH = bodyH - 36;
      const startX = -cardW / 2 + 48;
      parts.forEach((p, i) => {
        const isTotal = i === parts.length - 1;
        const px = startX + i * (pillW + gap);
        ctx.fillStyle = isTotal ? '#9B2226' : '#FFFFFF';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        rr(ctx, px, bodyCy - pillH / 2, pillW, pillH, 16);
        ctx.fill();
        ctx.stroke();
        ctx.save();
        rr(ctx, px + 6, bodyCy - pillH / 2 + 6, pillW - 12, pillH - 12, 12);
        ctx.clip();
        ctx.textAlign = 'center';
        ctx.fillStyle = isTotal ? '#FFE8A3' : '#9B2226';
        drawFittedText(ctx, p.value, px + pillW / 2, bodyCy - 12, pillW - 22, 24, 14, 800, '"IBM Plex Mono", monospace');
        ctx.fillStyle = isTotal ? '#FFFFFF' : '#3F2E27';
        drawFittedText(ctx, p.label, px + pillW / 2, bodyCy + 19, pillW - 20, 16, 11.5, 700, '"Plus Jakarta Sans", sans-serif');
        ctx.restore();
        if (i < parts.length - 1) {
          drawOperatorSeal(ctx, px + pillW + gap / 2, bodyCy, i === parts.length - 2 ? '=' : '+', 16);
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
    ctx.fillStyle = '#3F2E27';
    const cFit = fitWrappedLines(
      ctx,
      scene.popupFact || '',
      cardW - 88,
      isSide ? 4 : 2,
      isSide ? 30 : 25,
      16,
      700,
      '"Plus Jakarta Sans", sans-serif',
    );
    const cGap = cFit.fontSize * 1.28;
    const cStart = bodyCy - ((cFit.lines.length - 1) * cGap) / 2;
    cFit.lines.forEach((ln, idx) => {
      ctx.fillText(ln, 0, cStart + idx * cGap, cardW - 80);
    });
  }

  // Bottom takeaway footer strip on roomy side boards — generous padding, accent bar & zero clipping!
  if (isSide && scene.popupFact) {
    const fX = -cardW / 2 + 30;
    const fW = cardW - 60;
    const fH = 82;
    const fY = cardH / 2 - fH - 22;
    ctx.fillStyle = 'rgba(155, 34, 38, 0.08)';
    ctx.strokeStyle = 'rgba(155, 34, 38, 0.2)';
    ctx.lineWidth = 2;
    rr(ctx, fX, fY, fW, fH, 16);
    ctx.fill();
    ctx.stroke();
    // Crisp crimson left accent bar
    ctx.fillStyle = '#9B2226';
    rr(ctx, fX, fY, 8, fH, 4);
    ctx.fill();
    ctx.save();
    rr(ctx, fX + 12, fY + 6, fW - 20, fH - 12, 10);
    ctx.clip();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3F2E27';
    const fFit = fitWrappedLines(ctx, scene.popupFact, fW - 44, 2, 19.5, 13.5, 700, '"Plus Jakarta Sans", sans-serif');
    const fGap = fFit.fontSize * 1.24;
    const fStart = fY + fH / 2 - ((fFit.lines.length - 1) * fGap) / 2;
    fFit.lines.forEach((ln, idx) => {
      ctx.fillText(ln, 4, fStart + idx * fGap, fW - 38);
    });
    ctx.restore();
  }

  ctx.restore(); // close unbreakable inner board clip
  ctx.restore();
}
