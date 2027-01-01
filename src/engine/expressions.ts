import type { ExpressionId } from '../types.ts';

function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rot: number,
  fill: string,
  stroke?: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}

function drawSweatDrop(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.bezierCurveTo(18, -2, 18, 22, 0, 22);
  ctx.bezierCurveTo(-18, 22, -18, -2, 0, -24);
  ctx.closePath();
  ctx.fillStyle = '#56CCF2';
  ctx.fill();
  ctx.strokeStyle = '#1D3557';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-5, 6, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Renders vibrant animated comic expression overlays in local character space.
 * Coordinates are relative to the drawn character rectangle (cw x ch) centered at (0, -ch*0.5).
 */
export function drawExpressionFx(
  ctx: CanvasRenderingContext2D,
  expression: ExpressionId,
  cw: number,
  ch: number,
  t: number,
  isActive: boolean,
  energy: 'calm' | 'normal' | 'hyper' = 'normal',
) {
  const eScale = energy === 'hyper' ? 1.24 : energy === 'calm' ? 0.62 : 0.96;
  const intensity = (isActive ? 1 : 0.7) * (energy === 'calm' ? 0.65 : 1);
  const crownY = -ch * 0.96;
  const foreheadY = -ch * 0.78;
  const eyeY = -ch * 0.7;
  const bounce = Math.sin(t * (energy === 'hyper' ? 11.5 : 7.2)) * (energy === 'hyper' ? 14 : 8);

  ctx.save();
  ctx.globalAlpha = intensity;

  if (expression === 'shocked') {
    // Expanding shock rings on hyper!
    if (energy === 'hyper') {
      const rp = (t * 2.4) % 1;
      ctx.strokeStyle = `rgba(255, 224, 102, ${(1 - rp) * 0.75})`;
      ctx.lineWidth = 7 * (1 - rp * 0.5);
      ctx.beginPath();
      ctx.arc(0, eyeY, cw * (0.28 + rp * 0.42), 0, Math.PI * 2);
      ctx.stroke();
    }
    // Bold shock bolts around head
    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = 9 * eScale;
    ctx.lineCap = 'round';
    const bolts = energy === 'hyper' ? 8 : 6;
    for (let i = 0; i < bolts; i++) {
      const angle = -Math.PI * 0.92 + (i / (bolts - 1)) * Math.PI * 0.84;
      const pulse = Math.sin(t * 18 + i) * 20 * eScale;
      const r0 = cw * 0.32;
      const r1 = cw * 0.52 * (energy === 'hyper' ? 1.12 : 1) + pulse;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * r0, eyeY + Math.sin(angle) * r0 * 0.9);
      ctx.lineTo(Math.cos(angle) * r1, eyeY + Math.sin(angle) * r1 * 0.9);
      ctx.stroke();
    }
    drawSweatDrop(ctx, cw * 0.26, foreheadY + (t * 42) % 38, 1.15 * eScale);
    drawSweatDrop(ctx, -cw * 0.25, foreheadY - 6 + ((t * 36 + 18) % 34), 0.85 * eScale);
    ctx.save();
    ctx.translate(cw * 0.32, crownY + 34 + bounce * 0.7);
    const popS = 1 + Math.sin(t * 22) * (energy === 'hyper' ? 0.18 : 0.07);
    ctx.scale(popS * eScale, popS * eScale);
    ctx.rotate(0.14 + Math.sin(t * 18) * 0.06);
    ctx.font = '900 102px "Fraunces", serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FF4D4D';
    ctx.strokeStyle = '#1A1110';
    ctx.lineWidth = 11;
    ctx.strokeText('!!', 0, 0);
    ctx.fillText('!!', 0, 0);
    ctx.restore();

    if (energy !== 'calm') {
      ctx.save();
      ctx.translate(-cw * 0.34, crownY + 62 - bounce * 0.5);
      ctx.rotate(-0.18);
      ctx.font = '900 38px "Fraunces", serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1A1110';
      ctx.lineWidth = 8;
      ctx.strokeText('ARRE?!', 0, 0);
      ctx.fillStyle = '#FFE066';
      ctx.fillText('ARRE?!', 0, 0);
      ctx.restore();
    }
  } else if (expression === 'confused') {
    ctx.textAlign = 'center';
    const symbols = [
      { txt: '?', x: -cw * 0.3, y: crownY + 14, rot: -0.26, color: '#FFD166', size: 88 },
      { txt: '?!', x: cw * 0.32, y: crownY + 42, rot: 0.24, color: '#FF9F1C', size: 84 },
      { txt: '?', x: 0, y: crownY - 22, rot: 0.08, color: '#FFF3C4', size: 70 },
    ];
    symbols.forEach((s, i) => {
      ctx.save();
      const orbit = energy === 'hyper' ? Math.sin(t * 4.5 + i * 2.1) * 28 : 0;
      ctx.translate(s.x + orbit, s.y + Math.sin(t * 5.8 + i * 1.4) * 16 * eScale);
      ctx.rotate(s.rot + Math.sin(t * 4 + i) * 0.22);
      ctx.font = `900 ${Math.round(s.size * eScale)}px "Fraunces", serif`;
      ctx.strokeStyle = '#2A1810';
      ctx.lineWidth = 10;
      ctx.strokeText(s.txt, 0, 0);
      ctx.fillStyle = s.color;
      ctx.fillText(s.txt, 0, 0);
      ctx.restore();
    });
    // Dizzy orbiting cartoon stars above head!
    for (let d = 0; d < 3; d++) {
      const da = t * 5.2 + (d * Math.PI * 2) / 3;
      drawStar(ctx, Math.cos(da) * cw * 0.24, crownY + 8 + Math.sin(da) * 14, 15 * eScale, 6, t * 4 + d, '#FFE066', '#2A1810');
    }
  } else if (expression === 'rofl') {
    // Pressurized comic laugh tears spraying left/right
    const tearPhase = (t * (energy === 'hyper' ? 3.8 : 2.6)) % 1;
    const drops = energy === 'hyper' ? 3 : 2;
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(side * cw * 0.19, eyeY + 14);
      for (let j = 0; j < drops; j++) {
        const p = (tearPhase + j / drops) % 1;
        const tx = side * (16 + p * 118 * eScale);
        const ty = -28 + p * p * 130 * eScale;
        ctx.fillStyle = '#4CC9F0';
        ctx.strokeStyle = '#14213D';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 14 * eScale, 9 * eScale, side * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });
    if (energy !== 'calm') {
      // Bouncing comic "HAHA!" / "LOL!" pops!
      ['HAHA!', 'HEHE!', 'LOL!'].forEach((word, i) => {
        const p = (t * (energy === 'hyper' ? 2.6 : 1.8) + i * 0.34) % 1;
        const lane = i === 0 ? -1 : i === 1 ? 1 : -0.25;
        ctx.save();
        ctx.globalAlpha = intensity * (1 - p * 0.68);
        ctx.translate(lane * (cw * 0.35 + p * 42), crownY + 46 - p * 82);
        ctx.rotate((i % 2 === 0 ? -0.22 : 0.22) + Math.sin(t * 14) * 0.08);
        ctx.font = `900 ${energy === 'hyper' ? 46 : 36}px "Fraunces", serif`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#1A1110';
        ctx.lineWidth = 8;
        ctx.strokeText(word, 0, 0);
        ctx.fillStyle = i === 0 ? '#FFD166' : i === 1 ? '#FF758F' : '#38BDF8';
        ctx.fillText(word, 0, 0);
        ctx.restore();
      });
    }
    drawStar(ctx, -cw * 0.36, crownY + 76, 30 * eScale, 10, t * 3.2, '#FFD166', '#2A1810');
    drawStar(ctx, cw * 0.36, crownY + 54, 26 * eScale, 9, -t * 3.6, '#FF758F', '#2A1810');
  } else if (expression === 'eureka') {
    const bx = cw * 0.02;
    const by = crownY - 26 + Math.sin(t * 5.2) * 10;
    const glow = ctx.createRadialGradient(bx, by, 10, bx, by, 145 * eScale);
    glow.addColorStop(0, 'rgba(255, 232, 95, 0.96)');
    glow.addColorStop(0.5, 'rgba(255, 190, 11, 0.42)');
    glow.addColorStop(1, 'rgba(255, 190, 11, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, 145 * eScale, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + t * 1.1;
      const rOut = 76 + (i % 2) * 20 + Math.sin(t * 10 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * 50, by + Math.sin(a) * 50);
      ctx.lineTo(bx + Math.cos(a) * rOut, by + Math.sin(a) * rOut);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFF07C';
    ctx.strokeStyle = '#2B1B0E';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(bx, by, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(bx - 16, by + 32, 32, 22);
    ctx.strokeRect(bx - 16, by + 32, 32, 22);
  } else if (expression === 'angry_roast') {
    // Roaring cartoon roast flames behind head on hyper!
    if (energy === 'hyper') {
      for (let i = 0; i < 5; i++) {
        const fx = -cw * 0.28 + i * (cw * 0.14);
        const fh = 68 + Math.sin(t * 18 + i * 1.7) * 24;
        const grad = ctx.createLinearGradient(fx, crownY + 80, fx, crownY + 80 - fh);
        grad.addColorStop(0, 'rgba(220, 38, 38, 0.92)');
        grad.addColorStop(0.55, 'rgba(249, 115, 22, 0.85)');
        grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(fx - 26, crownY + 82);
        ctx.quadraticCurveTo(fx + Math.sin(t * 22 + i) * 18, crownY + 82 - fh, fx + 26, crownY + 82);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Pressure-cooker steam jets from both sides
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 4; i++) {
        const p = (t * 2.9 + i * 0.25) % 1;
        const sx = side * (cw * 0.26 + p * 116 * eScale);
        const sy = eyeY - p * 54 * eScale;
        ctx.fillStyle = `rgba(255, 240, 235, ${0.9 * (1 - p)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, (16 + p * 32) * eScale, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    // Throbbing anime vein pop mark cleanly framed outside crown
    ctx.save();
    ctx.translate(cw * 0.28, crownY + 42);
    const sc = (0.94 + Math.sin(t * 22) * 0.2) * eScale;
    ctx.scale(sc, sc);
    ctx.strokeStyle = '#EF233C';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    [
      [-20, -6, -6, -6, -6, -20],
      [20, -6, 6, -6, 6, -20],
      [-20, 6, -6, 6, -6, 20],
      [20, 6, 6, 6, 6, 20],
    ].forEach(([x1, y1, x2, y2, x3, y3]) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(x2, y2, x3, y3);
      ctx.stroke();
    });
    ctx.restore();
    if (energy !== 'calm') {
      ctx.save();
      ctx.translate(-cw * 0.34, crownY + 46 + bounce * 0.6);
      ctx.rotate(-0.18 + Math.sin(t * 15) * 0.06);
      ctx.font = '900 40px "Fraunces", serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1A1110';
      ctx.lineWidth = 8;
      ctx.strokeText('BURN!', 0, 0);
      ctx.fillStyle = '#FF6B35';
      ctx.fillText('BURN!', 0, 0);
      ctx.restore();
    }
  } else if (expression === 'mindblown') {
    const colors = ['#FFD166', '#EF476F', '#06D6A0', '#4CC9F0', '#FFFFFF', '#FF9F1C'];
    const count = energy === 'hyper' ? 18 : 12;
    for (let i = 0; i < count; i++) {
      const p = (t * 1.9 + i / count) % 1;
      const a = -Math.PI * 0.96 + (i / (count - 1)) * Math.PI * 0.92;
      const dist = cw * 0.14 + p * cw * 0.56 * eScale;
      const px = Math.cos(a) * dist;
      const py = crownY + 42 + Math.sin(a) * dist * 0.78;
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = intensity * (1 - p * 0.8);
      drawStar(ctx, px, py, (24 + (i % 3) * 6) * (1 - p * 0.3), 8, t * 5.2 + i, colors[i % colors.length], '#1A1110');
    }
  } else if (expression === 'dramatic_cry') {
    const cy = crownY - 12;
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(-36, cy, 34, 0, Math.PI * 2);
    ctx.arc(0, cy - 18, 44, 0, Math.PI * 2);
    ctx.arc(38, cy, 32, 0, Math.PI * 2);
    ctx.fill();
    // Flickering tiny lightning bolt under cloud
    if (Math.sin(t * 17) > 0.35) {
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(4, cy + 12);
      ctx.lineTo(-10, cy + 38);
      ctx.lineTo(8, cy + 38);
      ctx.lineTo(-6, cy + 66);
      ctx.stroke();
    }
    [-1, 1].forEach((side) => {
      const grad = ctx.createLinearGradient(0, eyeY + 10, 0, eyeY + 158 * eScale);
      grad.addColorStop(0, 'rgba(76, 201, 240, 0.92)');
      grad.addColorStop(1, 'rgba(76, 201, 240, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(side * cw * 0.11 - 14, eyeY + 12, 28, 132 * eScale + Math.sin(t * 18 + side) * 18);
    });
  } else if (expression === 'starry_eyes' || expression === 'shy_smug' || expression === 'mischievous') {
    drawStar(ctx, -cw * 0.3, crownY + 90, (28 + Math.sin(t * 7.5) * 7) * eScale, 9, t * 2.1, '#FFD166', '#2B1B0E');
    drawStar(ctx, cw * 0.33, crownY + 38, (22 + Math.cos(t * 6.5) * 6) * eScale, 7, -t * 2.6, '#FFF3C4', '#2B1B0E');
    if (expression === 'shy_smug' || energy === 'hyper') {
      drawStar(ctx, cw * 0.25, eyeY - 44, 20 * eScale, 6, t * 3.4, '#FFFFFF', '#2B1B0E');
    }
    if (energy !== 'calm') {
      ctx.save();
      ctx.translate(cw * 0.32, crownY + 78 + Math.sin(t * 8) * 6);
      ctx.rotate(0.16);
      ctx.font = '900 32px "Fraunces", serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#1A1110';
      ctx.lineWidth = 7.5;
      const badge = expression === 'starry_eyes' ? 'WAH!' : 'OHO!';
      ctx.strokeText(badge, 0, 0);
      ctx.fillStyle = expression === 'starry_eyes' ? '#4CC9F0' : '#FFD166';
      ctx.fillText(badge, 0, 0);
      ctx.restore();
    }
  } else if (expression === 'side_eye') {
    drawSweatDrop(ctx, -cw * 0.24, foreheadY + 10 + Math.sin(t * 3.2) * 5, 0.95);
    ctx.strokeStyle = 'rgba(255, 243, 196, 0.85)';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(cw * 0.14, eyeY);
    ctx.lineTo(cw * 0.48, eyeY);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (expression === 'scheming') {
    drawStar(ctx, cw * 0.28, foreheadY - 8, 26 * eScale, 7, t * 3.8, '#FF9F1C', '#20110B');
    drawStar(ctx, -cw * 0.26, crownY + 70, 20 * eScale, 6, -t * 3.1, '#FFE066', '#20110B');
  }

  ctx.restore();
}
