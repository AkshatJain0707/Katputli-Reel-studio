import type { PropId } from '../types.ts';
import { clamp01, easeOutBack } from './math.ts';

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Renders animated illustrated stage props in the upper-center/side action zone
 * (never obscuring character eyes or captions).
 */
export function drawStageProp(
  ctx: CanvasRenderingContext2D,
  prop: PropId | undefined,
  w: number,
  t: number,
  sceneDur: number,
  speaker: 'bantu' | 'babli' | 'both',
) {
  if (!prop || prop === 'none') return;

  const enter = easeOutBack(clamp01((t - 0.1) / 0.42));
  const exit = clamp01((sceneDur - t) / 0.25);
  const alpha = Math.min(enter > 0.04 ? 1 : 0, exit);
  if (alpha <= 0.01) return;

  const x = speaker === 'bantu' ? w * 0.78 : speaker === 'babli' ? w * 0.22 : w * 0.5;
  const y = (speaker === 'both' ? 565 : 595) + Math.sin(t * 4.2) * 14;
  const rot = Math.sin(t * 2.6) * 0.08 + (speaker === 'bantu' ? 0.06 : -0.06);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y + (1 - enter) * 60);
  ctx.rotate(rot);
  ctx.scale(enter, enter);

  // Soft warm spotlight behind prop for crisp separation from backdrop
  const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 118);
  glow.addColorStop(0, 'rgba(255, 226, 138, 0.52)');
  glow.addColorStop(1, 'rgba(255, 226, 138, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();

  if (prop === 'smartphone') {
    ctx.fillStyle = '#1E1B24';
    rr(ctx, -46, -82, 92, 164, 18);
    ctx.fill();
    ctx.strokeStyle = '#E09F3E';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    rr(ctx, -36, -64, 72, 120, 8);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('0%', 0, -14);
    ctx.font = '700 18px "IBM Plex Mono", monospace';
    ctx.fillText('EMI?', 0, 14);
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(0, 68, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'rupee_coins') {
    const coins = [
      { cx: -32, cy: 14, r: 34, ph: 0 },
      { cx: 30, cy: 22, r: 30, ph: 1.5 },
      { cx: 0, cy: -26, r: 38, ph: 3.1 },
    ];
    coins.forEach((c) => {
      const cy = c.cy + Math.sin(t * 5.2 + c.ph) * 8;
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(c.cx, cy, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(c.cx, cy, c.r - 9, 0, Math.PI * 2);
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.font = `800 ${Math.round(c.r * 0.95)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('₹', c.cx, cy + c.r * 0.32);
    });
  } else if (prop === 'calculator') {
    ctx.fillStyle = '#2B2D42';
    rr(ctx, -56, -72, 112, 144, 16);
    ctx.fill();
    ctx.strokeStyle = '#E09F3E';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#B7E4C7';
    rr(ctx, -42, -56, 84, 34, 6);
    ctx.fill();
    ctx.fillStyle = '#1B4332';
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('63500', 36, -32);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = r === 2 && c === 2 ? '#EF476F' : '#F8F9FA';
        rr(ctx, -40 + c * 29, -8 + r * 24, 22, 18, 4);
        ctx.fill();
      }
    }
  } else if (prop === 'chai_cup') {
    // Rising steam
    ctx.strokeStyle = 'rgba(255,250,240,0.75)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    [-16, 4, 22].forEach((sx, i) => {
      ctx.beginPath();
      ctx.moveTo(sx, -34);
      ctx.quadraticCurveTo(sx + Math.sin(t * 5 + i) * 14, -64, sx - Math.cos(t * 4 + i) * 10, -90);
      ctx.stroke();
    });
    // Kulhad cup
    ctx.fillStyle = '#C86D3B';
    ctx.strokeStyle = '#4A2112';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-46, -24);
    ctx.lineTo(46, -24);
    ctx.lineTo(30, 56);
    ctx.lineTo(-30, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6F3B1F';
    ctx.beginPath();
    ctx.ellipse(0, -24, 46, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (prop === 'lightbulb') {
    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 0.9;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 58, -12 + Math.sin(a) * 58);
      ctx.lineTo(Math.cos(a) * 82, -12 + Math.sin(a) * 82);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFF066';
    ctx.strokeStyle = '#3B2314';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -12, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    rr(ctx, -22, 26, 44, 30, 6);
    ctx.fill();
    ctx.stroke();
  } else if (prop === 'magnifying_glass') {
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(28, 28);
    ctx.lineTo(74, 74);
    ctx.stroke();
    ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.strokeStyle = '#E09F3E';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(-8, -8, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(-8, -8, 32, -Math.PI * 0.78, -Math.PI * 0.4);
    ctx.stroke();
  } else if (prop === 'rocket') {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-18, 46);
    ctx.lineTo(0, 88 + Math.sin(t * 28) * 14);
    ctx.lineTo(18, 46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F8F9FA';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -78);
    ctx.quadraticCurveTo(38, -22, 28, 46);
    ctx.lineTo(-28, 46);
    ctx.quadraticCurveTo(-38, -22, 0, -78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-28, 12);
    ctx.lineTo(-54, 48);
    ctx.lineTo(-24, 46);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(28, 12);
    ctx.lineTo(54, 48);
    ctx.lineTo(24, 46);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, -14, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (prop === 'atom') {
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3 + t * 0.8);
      ctx.strokeStyle = i === 0 ? '#38BDF8' : i === 1 ? '#FACC15' : '#F472B6';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 68, 24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'onion') {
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
    // Tiny cute green sprout
    ctx.strokeStyle = '#4ADE80';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(-14, -84);
    ctx.moveTo(0, -64);
    ctx.lineTo(14, -86);
    ctx.stroke();
  } else if (prop === 'megaphone') {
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
  } else if (prop === 'books') {
    const stack = [
      { y: 24, c: '#EF476F', w: 108 },
      { y: -8, c: '#118AB2', w: 96 },
      { y: -38, c: '#06D6A0', w: 86 },
    ];
    stack.forEach((b) => {
      ctx.fillStyle = b.c;
      ctx.strokeStyle = '#1B1410';
      ctx.lineWidth = 5;
      rr(ctx, -b.w / 2, b.y, b.w, 30, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF8E8';
      ctx.fillRect(-b.w / 2 + 12, b.y + 8, b.w - 20, 6);
    });
  } else if (prop === 'crown') {
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-54, 34);
    ctx.lineTo(-64, -26);
    ctx.lineTo(-24, 2);
    ctx.lineTo(0, -48);
    ctx.lineTo(24, 2);
    ctx.lineTo(64, -26);
    ctx.lineTo(54, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    [-30, 0, 30].forEach((rx, i) => {
      ctx.fillStyle = i === 1 ? '#EF476F' : '#06D6A0';
      ctx.beginPath();
      ctx.arc(rx, 16, 9, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (prop === 'warning_sign') {
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#1A1110';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(66, 52);
    ctx.lineTo(-66, 52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1110';
    ctx.font = '900 68px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, 34);
  }

  ctx.restore();
}
