import type { HandPose, LimbJoint, PuppetWho, SkeletalFace, SkeletalPose } from './skeletalPose.ts';

const INK = '#22120E';
const SKIN_LIGHT = '#FFE5B8';
const SKIN_MID = '#F7BE74';
const SKIN_DARK = '#DC8E42';

export interface PuppetAnchors {
  crown: { x: number; y: number };
  wristL: { x: number; y: number };
  wristR: { x: number; y: number };
  mouth: { x: number; y: number };
}

interface M2D {
  x: number;
  y: number;
  r: number;
}
function stepTransform(m: M2D, dx: number, dy: number, rot = 0): M2D {
  const c = Math.cos(m.r);
  const s = Math.sin(m.r);
  return {
    x: m.x + dx * c - dy * s,
    y: m.y + dx * s + dy * c,
    r: m.r + rot,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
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

function drawBandhaniDots(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  color = '#FFF2B8',
  r = 3.3,
) {
  ctx.save();
  ctx.fillStyle = color;
  pts.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawMirrorWork(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.save();
  ctx.fillStyle = '#E8F4FF';
  ctx.strokeStyle = '#C9962B';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTassel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  swing: number,
  len = 28,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(clamp(swing, -0.68, 0.68));
  ctx.strokeStyle = '#D89B2D';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, len * 0.52);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, len * 0.36);
  ctx.quadraticCurveTo(-9, len * 0.72, -8, len);
  ctx.quadraticCurveTo(0, len + 4, 8, len);
  ctx.quadraticCurveTo(9, len * 0.72, 0, len * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFD166';
  ctx.beginPath();
  ctx.arc(0, len * 0.38, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Expressive sculpted cartoon hands with distinct silhouettes for wave, point, shrug, whisper, hip, etc. */
function drawCartoonHand(
  ctx: CanvasRenderingContext2D,
  pose: HandPose,
  side: -1 | 1,
  t: number,
) {
  ctx.save();
  ctx.scale(side, 1);

  const skinGrad = ctx.createRadialGradient(-4, 6, 3, 0, 10, 28);
  skinGrad.addColorStop(0, SKIN_LIGHT);
  skinGrad.addColorStop(0.75, SKIN_MID);
  skinGrad.addColorStop(1, SKIN_DARK);

  ctx.fillStyle = skinGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const finger = (x: number, y: number, w: number, h: number, rot = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    rr(ctx, -w / 2, 0, w, h, w / 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  if (pose === 'wave') {
    // Big friendly splayed joyful cartoon waving hand + motion wave curves!
    const spread = Math.sin(t * 14) * 0.08;
    ctx.save();
    ctx.rotate(0.14 + spread);
    finger(-16, -20, 9.2, 27, -0.44);
    finger(-6, -28, 9.4, 34, -0.18);
    finger(5, -30, 9.4, 35, 0.05);
    finger(15, -23, 8.8, 28, 0.28);
    finger(-21, 5, 9.2, 22, -0.92);
    rr(ctx, -17, 2, 34, 25, 12);
    ctx.fill();
    ctx.stroke();
    // Cute palm crease
    ctx.strokeStyle = 'rgba(150, 72, 28, 0.48)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(1, 16, 10, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();

    // Crisp cartoon wave lines around the waving hand!
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 4.2;
    for (let i = 0; i < 2; i++) {
      const r = 34 + i * 11;
      const pulse = Math.sin(t * 14 + i) * 0.14;
      ctx.beginPath();
      ctx.arc(0, -4, r, -Math.PI * 0.72 + pulse, -Math.PI * 0.34 + pulse);
      ctx.stroke();
    }
  } else if (pose === 'thumbs_up') {
    finger(-12, -28, 13.5, 32, -0.2);
    rr(ctx, -16, 2, 32, 28, 12);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      rr(ctx, -12 + i * 9.8, 11, 9.8, 16, 4.5);
      ctx.fill();
      ctx.stroke();
    }
  } else if (pose === 'peace') {
    finger(-8, -32, 10.5, 36, -0.26);
    finger(8, -30, 10.5, 34, 0.24);
    rr(ctx, -15, 3, 30, 24, 11);
    ctx.fill();
    ctx.stroke();
  } else if (pose === 'point') {
    // Exaggerated cartoon pointing index finger!
    finger(9, -40, 11, 44, 0.14);
    finger(-17, 4, 8.6, 18, -0.58);
    rr(ctx, -15, 2, 30, 25, 11);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10, 11);
    ctx.lineTo(4, 11);
    ctx.moveTo(-9, 18);
    ctx.lineTo(4, 18);
    ctx.stroke();
  } else if (pose === 'fist') {
    rr(ctx, -18, 1, 36, 27, 13);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-10, 10);
    ctx.lineTo(11, 10);
    ctx.moveTo(-6, 10);
    ctx.lineTo(-6, 24);
    ctx.moveTo(4, 10);
    ctx.lineTo(4, 24);
    ctx.stroke();
  } else if (pose === 'shrug') {
    // Comical wide upturned palm shrug
    ctx.save();
    ctx.rotate(-0.35);
    finger(-15, -18, 8.8, 22, -0.45);
    finger(-5, -24, 8.8, 27, -0.15);
    finger(5, -25, 8.8, 27, 0.12);
    finger(15, -19, 8.2, 22, 0.36);
    rr(ctx, -17, 1, 34, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (pose === 'hip') {
    // Confident sassy wrist bent onto waist
    ctx.save();
    ctx.rotate(0.28);
    rr(ctx, -16, 2, 32, 25, 12);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-9, 12);
    ctx.lineTo(9, 12);
    ctx.stroke();
    ctx.restore();
  } else if (pose === 'whisper') {
    // Cupped secret gossip palm
    ctx.save();
    ctx.rotate(-0.12);
    rr(ctx, -14, -14, 28, 38, 14);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150, 72, 28, 0.45)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-4, -8);
    ctx.lineTo(-4, 14);
    ctx.moveTo(4, -9);
    ctx.lineTo(4, 14);
    ctx.stroke();
    ctx.restore();
  } else if (pose === 'palm_stop' || pose === 'open') {
    finger(-14, -20, 8.8, 25, -0.3);
    finger(-5.5, -27, 8.8, 31, -0.1);
    finger(4, -29, 8.8, 32, 0.05);
    finger(13, -22, 8.2, 26, 0.22);
    finger(-19, 6, 8.6, 20, -0.82);
    rr(ctx, -16, 2, 32, 24, 11);
    ctx.fill();
    ctx.stroke();
  } else {
    finger(-9, -15, 8.5, 22, -0.08);
    finger(0, -18, 8.5, 24, 0);
    finger(9, -15, 8.5, 21, 0.09);
    rr(ctx, -15, 2, 30, 22, 11);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Smooth tapered animated cartoon arm with warm highlights & lively bangles/cuffs */
function drawCartoonArm(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  joint: LimbJoint,
  handPose: HandPose,
  side: -1 | 1,
  t: number,
) {
  const upperLen = 68;
  const lowerLen = 62;

  ctx.save();
  ctx.rotate(joint.upper);

  const sleeveGrad = ctx.createLinearGradient(-18, 0, 18, 0);
  if (who === 'bantu') {
    sleeveGrad.addColorStop(0, '#FFF9EB');
    sleeveGrad.addColorStop(0.65, '#F8E4C0');
    sleeveGrad.addColorStop(1, '#DBC090');
  } else {
    sleeveGrad.addColorStop(0, '#FF5C99');
    sleeveGrad.addColorStop(0.65, '#E4256E');
    sleeveGrad.addColorStop(1, '#B31350');
  }

  ctx.fillStyle = sleeveGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-19, -4);
  ctx.quadraticCurveTo(-23, upperLen * 0.45, -16, who === 'bantu' ? upperLen + 4 : upperLen * 0.54);
  ctx.lineTo(16, who === 'bantu' ? upperLen + 4 : upperLen * 0.54);
  ctx.quadraticCurveTo(23, upperLen * 0.45, 19, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (who === 'babli') {
    ctx.fillStyle = '#FFD166';
    rr(ctx, -18, upperLen * 0.48, 36, 9.5, 4);
    ctx.fill();
    ctx.stroke();

    const armGrad = ctx.createLinearGradient(-12, 0, 12, 0);
    armGrad.addColorStop(0, SKIN_LIGHT);
    armGrad.addColorStop(0.7, SKIN_MID);
    armGrad.addColorStop(1, SKIN_DARK);
    ctx.fillStyle = armGrad;
    rr(ctx, -12, upperLen * 0.56, 24, upperLen * 0.5, 12);
    ctx.fill();
    ctx.stroke();
  }

  ctx.translate(0, upperLen);
  ctx.rotate(joint.lower);

  const foreGrad = ctx.createLinearGradient(-14, 0, 14, 0);
  if (who === 'bantu') {
    foreGrad.addColorStop(0, '#FFF8E8');
    foreGrad.addColorStop(0.68, '#F6E0B8');
    foreGrad.addColorStop(1, '#D8BC8B');
    ctx.fillStyle = foreGrad;
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.lineTo(16, -6);
    ctx.lineTo(13, lowerLen - 14);
    ctx.lineTo(-13, lowerLen - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = SKIN_MID;
    rr(ctx, -11, lowerLen - 18, 22, 20, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#C92836';
    rr(ctx, -14, lowerLen - 22, 28, 9.5, 4);
    ctx.fill();
    ctx.stroke();
  } else {
    foreGrad.addColorStop(0, SKIN_LIGHT);
    foreGrad.addColorStop(0.7, SKIN_MID);
    foreGrad.addColorStop(1, SKIN_DARK);
    ctx.fillStyle = foreGrad;
    ctx.beginPath();
    ctx.moveTo(-12.5, -8);
    ctx.lineTo(12.5, -8);
    ctx.lineTo(10.5, lowerLen);
    ctx.lineTo(-10.5, lowerLen);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const bangleColors = ['#06D6A0', '#FFD166', '#EF476F', '#38BDF8'];
    bangleColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.lineWidth = 2.6;
      rr(ctx, -13.5, lowerLen - 27 + i * 5.8, 27, 5.6, 3);
      ctx.fill();
      ctx.stroke();
    });
  }

  ctx.translate(0, lowerLen);
  ctx.rotate(joint.end);
  ctx.translate(0, 4);
  ctx.scale(1, -1);
  drawCartoonHand(ctx, handPose, side, t);

  ctx.restore();
}

/** Expressive cartoon leg with pleated dhoti / payal & extra-curled Rajasthani comedy mojari! */
function drawCartoonLeg(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  joint: LimbJoint,
  side: -1 | 1,
) {
  const thighLen = who === 'bantu' ? 72 : 76;
  const shinLen = who === 'bantu' ? 68 : 74;

  ctx.save();
  ctx.rotate(joint.upper);

  if (who === 'bantu') {
    const dGrad = ctx.createLinearGradient(-23, 0, 23, 0);
    dGrad.addColorStop(0, '#FFF8E8');
    dGrad.addColorStop(0.72, '#F7E4C1');
    dGrad.addColorStop(1, '#DCC298');
    ctx.fillStyle = dGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-23, -4);
    ctx.quadraticCurveTo(-28, thighLen * 0.5, -18, thighLen + 6);
    ctx.lineTo(18, thighLen + 6);
    ctx.quadraticCurveTo(28, thighLen * 0.5, 23, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#C92836';
    ctx.fillRect(-17, thighLen - 10, 34, 7);
  } else {
    ctx.fillStyle = SKIN_MID;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    rr(ctx, -14, 0, 28, thighLen, 13);
    ctx.fill();
    ctx.stroke();
  }

  ctx.translate(0, thighLen);
  ctx.rotate(joint.lower);

  if (who === 'bantu') {
    ctx.fillStyle = '#F7E4C1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(14, -4);
    ctx.lineTo(11, shinLen);
    ctx.lineTo(-11, shinLen);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = SKIN_MID;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-11, -4);
    ctx.lineTo(11, -4);
    ctx.lineTo(9, shinLen);
    ctx.lineTo(-9, shinLen);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-10, shinLen - 8);
    ctx.quadraticCurveTo(0, shinLen - 2, 10, shinLen - 8);
    ctx.stroke();
    [-6, 0, 6].forEach((px) => {
      ctx.fillStyle = '#FFD166';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, shinLen - 3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }

  // Extra-curled Rajasthani comedy mojari jutti!
  ctx.translate(0, shinLen);
  ctx.rotate(joint.end);
  ctx.scale(side, 1);
  ctx.fillStyle = who === 'bantu' ? '#C92030' : '#D61F69';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-15, -5);
  ctx.lineTo(13, -5);
  ctx.quadraticCurveTo(38, 0, 36, -22);
  ctx.quadraticCurveTo(44, 12, 16, 17);
  ctx.lineTo(-17, 17);
  ctx.quadraticCurveTo(-22, 6, -15, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFD166';
  ctx.beginPath();
  ctx.ellipse(9, 5, 7.5, 4, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * High-craft expressive cartoon eyes with generous Disney/Pixar catchlights,
 * Bantu's oversized funny comedy spectacles, and Babli's lush kajal lashes!
 */
function drawWorldClassEyes(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  face: SkeletalFace,
  t: number,
) {
  const isBantu = who === 'bantu';
  const eyeY = isBantu ? -12 : -8;
  const eyeSpacing = isBantu ? 30 : 28;
  const baseRx = isBantu ? 21 : 23;
  const baseRy = isBantu ? 22 : 24.5;
  const shiftX = clamp(face.faceShiftX, -10, 10);
  const gPop = clamp(face.glassesPop, 0, 0.52);

  const specs = [
    { x: -eyeSpacing + shiftX, y: eyeY, open: face.eyeOpenL, size: face.eyeSizeL, isRight: false },
    { x: eyeSpacing + shiftX, y: eyeY, open: face.eyeOpenR, size: face.eyeSizeR, isRight: true },
  ];

  // Soft cream-tinted lens backdrop behind Bantu's round comedy specs (subtle bounce, stays aligned with eyes!)
  if (isBantu) {
    ctx.save();
    ctx.translate(0, -gPop * 10);
    ctx.rotate(clamp(face.glassesTilt, -0.16, 0.16));
    specs.forEach((e) => {
      ctx.fillStyle = 'rgba(255, 253, 242, 0.28)';
      ctx.beginPath();
      ctx.arc(e.x, e.y, 28, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  specs.forEach((e) => {
    ctx.save();
    ctx.translate(e.x, e.y);

    // Strictly clamped eye growth so it NEVER collides or breaks out of face!
    const safeSize = clamp(e.size, 0.86, isBantu ? 1.15 : 1.2);
    const rx = baseRx * safeSize;
    const effOpen = clamp(e.open * (1 - face.blink), 0.08, 1.16);
    const ry = baseRy * safeSize * effOpen;

    if (face.eyeMode === 'happy_arc' || (face.eyeMode === 'wink_r' && e.isRight)) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = isBantu ? 6.6 : 5.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 6, rx * 0.82, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      if (!isBantu) {
        const dir = e.isRight ? 1 : -1;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(dir * rx * 0.68, -1);
        ctx.lineTo(dir * rx * 1.02, -10);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (face.eyeMode === 'cry_squeeze') {
      // Animated Niagara-falls cartoon tear streams!
      if (face.cryTears > 0.1) {
        const streamAmt = clamp(face.cryTears, 0, 1);
        ctx.save();
        ctx.fillStyle = 'rgba(72, 187, 255, 0.88)';
        ctx.strokeStyle = '#1D4ED8';
        ctx.lineWidth = 2.6;
        const dir = e.isRight ? 1 : -1;
        const wave = Math.sin(t * 14 + (e.isRight ? 1.4 : 0)) * 3.5;
        ctx.beginPath();
        ctx.moveTo(dir * 2, 4);
        ctx.quadraticCurveTo(dir * 16 + wave, 26, dir * 13 + wave, 58 * streamAmt);
        ctx.quadraticCurveTo(dir * 4, 62 * streamAmt, dir * -2, 54 * streamAmt);
        ctx.quadraticCurveTo(dir * 3 + wave * 0.4, 24, dir * -4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Flying tear drops
        for (let i = 0; i < 2; i++) {
          const dp = (t * 2.8 + i * 0.5) % 1;
          ctx.beginPath();
          ctx.arc(dir * (18 + dp * 16), 8 + dp * 44, 4.2 * (1 - dp * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (!e.isRight) {
        ctx.moveTo(-14, -10);
        ctx.lineTo(12, 0);
        ctx.lineTo(-14, 10);
      } else {
        ctx.moveTo(14, -10);
        ctx.lineTo(-12, 0);
        ctx.lineTo(14, 10);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Soft upper eyelid skin depth
    ctx.fillStyle = 'rgba(175, 88, 34, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, -1.5, rx + 2.5, ry + 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sclera clipped!
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFEFA';
    ctx.fill();
    ctx.clip();

    if (face.eyeMode === 'spiral') {
      ctx.save();
      ctx.fillStyle = '#FFF7D6';
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
      ctx.strokeStyle = 'rgba(239, 35, 60, 0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, rx * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.rotate(t * 13 * (e.isRight ? -1 : 1));
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      for (let i = 0; i < 19; i++) {
        const a = i * 0.65;
        const r = i * 1.15;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
      ctx.restore();
    } else if (face.eyeMode === 'star') {
      ctx.save();
      ctx.rotate(t * 5.2 * (e.isRight ? -1 : 1));
      ctx.fillStyle = '#FFB703';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? rx * 0.78 : rx * 0.34;
        const a = (i * Math.PI) / 5;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(0, 0, rx * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (face.eyeMode === 'fire') {
      const f = Math.sin(t * 24 + (e.isRight ? 1.5 : 0)) * 5.5;
      ctx.fillStyle = '#3B080C';
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
      // Outer orange-red blaze
      ctx.fillStyle = '#EF233C';
      ctx.beginPath();
      ctx.moveTo(-16, 16);
      ctx.quadraticCurveTo(-4, -24 + f, 0, -25 + f * 0.8);
      ctx.quadraticCurveTo(6, -18 - f * 0.4, 16, 16);
      ctx.closePath();
      ctx.fill();
      // Mid golden flame
      ctx.fillStyle = '#FFB703';
      ctx.beginPath();
      ctx.moveTo(-11, 16);
      ctx.quadraticCurveTo(0, -18 - f * 0.5, 11, 16);
      ctx.closePath();
      ctx.fill();
      // White-hot center glint
      ctx.fillStyle = '#FFFDE8';
      ctx.beginPath();
      ctx.moveTo(-5.5, 15);
      ctx.quadraticCurveTo(0, -5 + f * 0.35, 5.5, 15);
      ctx.closePath();
      ctx.fill();
    } else {
      let px = clamp(face.pupilX, -1, 1) * rx * 0.34;
      let py = clamp(face.pupilY, -1, 1) * baseRy * 0.25;
      if (face.eyeMode === 'goofy_cross') {
        const cross = e.isRight ? -1 : 1;
        px = cross * rx * (0.42 + Math.sin(t * 7.5 + (e.isRight ? 1.5 : 0)) * 0.09);
        py = (e.isRight ? 0.2 : -0.2) * baseRy * 0.36 + Math.cos(t * 8.2) * 2.2;
      }

      if (face.eyeMode === 'shock_pin') {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, rx * 0.68, 0, Math.PI * 2);
        ctx.stroke();
      }

      const irisR = face.eyeMode === 'shock_pin' ? rx * 0.32 : rx * 0.58;
      const irisGrad = ctx.createRadialGradient(px, py - irisR * 0.2, irisR * 0.1, px, py, irisR);
      if (isBantu) {
        irisGrad.addColorStop(0, '#6B3B1B');
        irisGrad.addColorStop(0.65, '#3E2210');
        irisGrad.addColorStop(1, '#1F0F06');
      } else {
        irisGrad.addColorStop(0, '#7B3852');
        irisGrad.addColorStop(0.62, '#3E1A2D');
        irisGrad.addColorStop(1, '#1D0A14');
      }
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(px, py, irisR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#100705';
      ctx.beginPath();
      ctx.arc(px, py, irisR * 0.54, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px - irisR * 0.32, py - irisR * 0.32, Math.max(2.5, irisR * 0.36), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + irisR * 0.32, py + irisR * 0.28, Math.max(1.4, irisR * 0.17), 0, Math.PI * 2);
      ctx.fill();
      // Living twinkling 4-point specular glint on happy/smug eyes!
      if (face.smileLift > 0.5 && face.eyeMode !== 'shock_pin') {
        const sp = 2.6 + Math.abs(Math.sin(t * 8 + (e.isRight ? 1.2 : 0))) * 1.4;
        const gx = px + irisR * 0.26;
        const gy = py - irisR * 0.34;
        ctx.fillStyle = '#FFFDF5';
        ctx.beginPath();
        ctx.moveTo(gx, gy - sp);
        ctx.lineTo(gx + sp * 0.32, gy - sp * 0.32);
        ctx.lineTo(gx + sp, gy);
        ctx.lineTo(gx + sp * 0.32, gy + sp * 0.32);
        ctx.lineTo(gx, gy + sp);
        ctx.lineTo(gx - sp * 0.32, gy + sp * 0.32);
        ctx.lineTo(gx - sp, gy);
        ctx.lineTo(gx - sp * 0.32, gy - sp * 0.32);
        ctx.closePath();
        ctx.fill();
      }
    }

    if (face.eyeMode === 'side_eye' || face.eyeMode === 'smug_half') {
      ctx.fillStyle = SKIN_MID;
      ctx.beginPath();
      ctx.moveTo(-rx - 2, -ry - 2);
      ctx.lineTo(rx + 2, -ry - 2);
      ctx.lineTo(rx + 2, -ry * 0.28);
      ctx.quadraticCurveTo(0, -ry * 0.14, -rx - 2, -ry * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(-rx, -ry * 0.28);
      ctx.quadraticCurveTo(0, -ry * 0.14, rx, -ry * 0.28);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = isBantu ? 3.8 : 4.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (!isBantu && effOpen > 0.25) {
      const dir = e.isRight ? 1 : -1;
      ctx.strokeStyle = '#180B0C';
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rx + 0.5, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();

      // Dramatic winged kajal flick + lush lashes!
      ctx.lineWidth = 3.4;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(dir * rx * (0.58 + i * 0.13), -ry * (0.72 - i * 0.18));
        ctx.lineTo(dir * rx * (1.02 + i * 0.18), -ry * (1.12 - i * 0.19));
        ctx.stroke();
      }
    }

    // Pixar-style Duchenne lower-lid cheek push-up curve for warm joyful/smug smiles!
    if (
      face.smileLift > 0.35 &&
      effOpen > 0.25 &&
      face.eyeMode !== 'shock_pin' &&
      face.eyeMode !== 'spiral'
    ) {
      const lift = clamp(face.smileLift, 0, 1);
      ctx.strokeStyle = isBantu ? 'rgba(130, 58, 22, 0.55)' : 'rgba(148, 52, 74, 0.52)';
      ctx.lineWidth = isBantu ? 3.0 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.72, ry * (0.98 + lift * 0.06));
      ctx.quadraticCurveTo(0, ry * (0.64 - lift * 0.14), rx * 0.72, ry * (0.98 + lift * 0.06));
      ctx.stroke();
    }

    ctx.restore();
  });

  // Bantu's oversized round comedy spectacles (bounded cleanly around eyes so eyes are always readable!)
  if (isBantu) {
    ctx.save();
    ctx.translate(0, -gPop * 10);
    ctx.rotate(clamp(face.glassesTilt, -0.16, 0.16));
    ctx.strokeStyle = '#3B1E10';
    ctx.lineWidth = 6.2;
    specs.forEach((e, idx) => {
      // Sweeping Bollywood/Anime smug comic lens flash!
      if (face.lensGlint > 0.2) {
        const flashPhase = (t * 1.45 + idx * 0.08) % 1;
        if (flashPhase < 0.45) {
          const gp = flashPhase / 0.45;
          ctx.save();
          ctx.beginPath();
          ctx.arc(e.x, e.y, 26, 0, Math.PI * 2);
          ctx.clip();
          const gx = e.x - 36 + gp * 72;
          ctx.fillStyle = `rgba(255, 255, 255, ${face.lensGlint * Math.sin(gp * Math.PI) * 0.85})`;
          ctx.beginPath();
          ctx.moveTo(gx - 8, e.y - 30);
          ctx.lineTo(gx + 10, e.y - 30);
          ctx.lineTo(gx - 4, e.y + 30);
          ctx.lineTo(gx - 22, e.y + 30);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.beginPath();
      ctx.arc(e.x, e.y, 28.5, 0, Math.PI * 2);
      ctx.stroke();
      // Glossy glass gleam
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 22.5, -Math.PI * 0.84, -Math.PI * 0.52);
      ctx.stroke();
      ctx.strokeStyle = '#3B1E10';
      ctx.lineWidth = 6.6;
    });
    ctx.beginPath();
    ctx.moveTo(shiftX - 2, eyeY - 1);
    ctx.quadraticCurveTo(shiftX, eyeY - 5, shiftX + 2, eyeY - 1);
    ctx.stroke();
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(-eyeSpacing - 28.5 + shiftX, eyeY - 3);
    ctx.lineTo(-70, eyeY - 7);
    ctx.moveTo(eyeSpacing + 28.5 + shiftX, eyeY - 3);
    ctx.lineTo(70, eyeY - 7);
    ctx.stroke();
    ctx.restore();
  }

  // Laugh squint crow's-feet wrinkles & tiny flying Bollywood wink-heart!
  if (face.laughSquint > 0.35) {
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 58, 22, 0.58)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    [-1, 1].forEach((side) => {
      const ex = side * (eyeSpacing + 24) + shiftX;
      ctx.beginPath();
      ctx.moveTo(ex, eyeY - 2);
      ctx.lineTo(ex + side * 8, eyeY - 7);
      ctx.moveTo(ex, eyeY + 5);
      ctx.lineTo(ex + side * 8, eyeY + 9);
      ctx.stroke();
    });
    ctx.restore();
  }
  if (face.winkHeart > 0.4) {
    const hp = (t * 2.2) % 1;
    const hx = eyeSpacing + 30 + shiftX + hp * 24;
    const hy = eyeY - 10 - hp * 36;
    const hs = (0.65 + Math.sin(hp * Math.PI) * 0.45) * (isBantu ? 0.95 : 1.18);
    ctx.save();
    ctx.globalAlpha = 1 - hp * 0.85;
    ctx.translate(hx, hy);
    ctx.scale(hs, hs);
    ctx.rotate(Math.sin(t * 10) * 0.25);
    ctx.fillStyle = isBantu ? '#FF9F1C' : '#FF3B6B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-13, -3, -11, -14, 0, -6);
    ctx.bezierCurveTo(11, -14, 13, -3, 0, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Bold tapered calligraphic comedy eyebrows framed cleanly above spectacles/eyes (never hitting turban/tikka!)
  const browBaseY = isBantu ? -43 : -41;
  [
    { x: -eyeSpacing + shiftX, lift: clamp(face.browLiftL, -0.45, 0.72), tilt: clamp(face.browTiltL, -0.45, 0.45), isRight: false },
    { x: eyeSpacing + shiftX, lift: clamp(face.browLiftR, -0.45, 0.72), tilt: clamp(face.browTiltR, -0.45, 0.45), isRight: true },
  ].forEach((b) => {
    const innerDir = b.isRight ? -1 : 1;
    const archPeak = isBantu ? -11.5 - Math.max(0, b.lift) * 6 : -13.5 - Math.max(0, b.lift) * 6;
    const thickIn = isBantu ? 6.4 : 4.2;
    const thickOut = isBantu ? 2.4 : 1.4;
    ctx.save();
    ctx.translate(b.x, browBaseY - b.lift * 8 - gPop * 2.5);
    ctx.rotate(b.tilt);
    ctx.fillStyle = '#1E110C';
    ctx.beginPath();
    // Upper edge from inner (thick) to outer (tapered tip)
    ctx.moveTo(innerDir * -19, 3 - thickIn);
    ctx.quadraticCurveTo(0, archPeak - (isBantu ? 3.2 : 2.1), innerDir * 20, 4 - thickOut);
    // Tapered outer end curving smoothly down
    ctx.quadraticCurveTo(innerDir * 23, 5.5, innerDir * 19, 5 + thickOut * 0.65);
    // Lower edge back to rounded thick inner head
    ctx.quadraticCurveTo(0, archPeak + (isBantu ? 4.4 : 2.6), innerDir * -19, 4 + thickIn * 0.65);
    ctx.quadraticCurveTo(innerDir * -24, 2, innerDir * -19, 3 - thickIn);
    ctx.closePath();
    ctx.fill();
    // Subtle warm brow highlight stroke for sculpted depth
    ctx.strokeStyle = 'rgba(255, 228, 196, 0.24)';
    ctx.lineWidth = isBantu ? 1.8 : 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(innerDir * -11, -1.5);
    ctx.quadraticCurveTo(0, archPeak + 0.5, innerDir * 10, 0.5);
    ctx.stroke();
    ctx.restore();
  });
}

/**
 * Hilariously expressive cartoon mouth + Bantu's spring-loaded curled Marwadi moustache!
 */
function drawWorldClassMouth(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  face: SkeletalFace,
  t: number,
) {
  const isBantu = who === 'bantu';
  const mouthY = isBantu ? 50 : 42;
  const shiftX = clamp(face.faceShiftX, -10, 10) * 0.9;
  ctx.save();
  ctx.translate(shiftX, mouthY);

  const openAmt = clamp(face.mouthOpen, 0, 1);
  // Strict chin-safe vertical mouth bounds: big funny width & squash, NEVER pokes below chin!
  const openH = isBantu ? 10 + openAmt * 18.5 : 9 + openAmt * 17.5;
  const maxBottom = isBantu ? 21.5 : 22.5;

  if (face.mouthShape === 'closed_smile') {
    if (!isBantu) {
      ctx.fillStyle = '#E0466A';
      ctx.beginPath();
      ctx.moveTo(-19, -1);
      ctx.quadraticCurveTo(0, 14, 19, -1);
      ctx.quadraticCurveTo(0, 4, -19, -1);
      ctx.closePath();
      ctx.fill();
      // Subtle glossy lower-lip highlight
      ctx.strokeStyle = 'rgba(255, 224, 232, 0.72)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, 6.2);
      ctx.quadraticCurveTo(0, 8.2, 6, 6.2);
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBantu ? 4.6 : 4.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(isBantu ? -22 : -20, -2);
    ctx.quadraticCurveTo(0, 12, isBantu ? 22 : 20, -2);
    ctx.stroke();
    // Joyful corner smile dimples
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(isBantu ? -25 : -23, -4);
    ctx.lineTo(isBantu ? -21 : -19, 1);
    ctx.moveTo(isBantu ? 25 : 23, -4);
    ctx.lineTo(isBantu ? 21 : 19, 1);
    ctx.stroke();
    if (isBantu) {
      // Expressive subtle chin dimple curve under Bantu's grin
      ctx.strokeStyle = 'rgba(130, 58, 22, 0.34)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-8, 12);
      ctx.quadraticCurveTo(0, 15, 8, 12);
      ctx.stroke();
    }
  } else if (face.mouthShape === 'smirk') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBantu ? 4.6 : 4.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-20, 3);
    ctx.quadraticCurveTo(4, 11, 25, -7);
    ctx.stroke();
    // Cheeky lifted corner dimple tick!
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(22, -11);
    ctx.lineTo(28, -5);
    ctx.stroke();
    if (!isBantu) {
      ctx.strokeStyle = '#E0466A';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-10, 6);
      ctx.quadraticCurveTo(4, 11, 15, 4);
      ctx.stroke();
    }
  } else if (face.mouthShape === 'cry_wail') {
    const wobble = Math.sin(t * 28) * 1.4;
    const cryTop = Math.max(-13, -openH * 0.44 - wobble * 0.5);
    const cryBot = Math.min(maxBottom, openH * 0.72 + wobble * 0.5);
    ctx.fillStyle = '#56111A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-29, cryBot * 0.68 + wobble * 0.4);
    ctx.quadraticCurveTo(0, cryTop, 29, cryBot * 0.68 - wobble * 0.4);
    ctx.quadraticCurveTo(0, cryBot, -29, cryBot * 0.68 + wobble * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(-16, cryTop + 3, 32, 6.5);
    // Quivering melodramatic lower chin wave (safely inside chin)
    ctx.strokeStyle = 'rgba(130, 58, 22, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9, Math.min(maxBottom + 2, cryBot + 3.5));
    ctx.quadraticCurveTo(0, Math.min(maxBottom + 4, cryBot + 5.5 + wobble * 0.4), 9, Math.min(maxBottom + 2, cryBot + 3.5));
    ctx.stroke();
  } else {
    ctx.save();
    ctx.beginPath();
    if (face.mouthShape === 'gasp' || face.mouthShape === 'talk_o') {
      const rx = face.mouthShape === 'gasp' ? 21 : 14.5;
      const ry = Math.min(maxBottom - 2, openH * 0.64);
      ctx.ellipse(0, 2, rx, ry, 0, 0, Math.PI * 2);
    } else if (face.mouthShape === 'angry_yell') {
      const rj = Math.sin(t * 32) * 1.1;
      const yellTop = Math.max(-13, -openH * 0.46);
      const yellBot = Math.min(maxBottom, openH * 0.72);
      ctx.moveTo(-32, yellBot * 0.56 + rj);
      ctx.quadraticCurveTo(0, yellTop, 32, yellBot * 0.56 - rj);
      ctx.quadraticCurveTo(0, yellBot, -32, yellBot * 0.56 + rj);
    } else if (face.mouthShape === 'talk_e') {
      rr(ctx, -24, -6, 48, Math.min(maxBottom + 4, Math.max(12, openH * 0.58)), 9);
    } else {
      const w = face.mouthShape === 'laugh_wide' ? 35 : 26;
      const bot = Math.min(maxBottom, openH * 0.84);
      ctx.moveTo(-w, -7);
      ctx.quadraticCurveTo(0, -2, w, -7);
      ctx.bezierCurveTo(w * 0.92, bot, -w * 0.92, bot, -w, -7);
    }
    ctx.closePath();
    ctx.fillStyle = '#56111A';
    ctx.fill();

    ctx.save();
    ctx.clip();
    if (face.mouthShape === 'angry_yell') {
      // Fierce upper + lower gleaming shout teeth!
      ctx.fillStyle = '#FFFDF9';
      ctx.fillRect(-26, -12, 52, 8.5);
      ctx.fillRect(-22, Math.min(maxBottom - 7, openH * 0.34), 44, 7.5);
    } else if (face.mouthShape === 'gasp') {
      // Hilarious tiny trembling uvula in wide-open shocked gasp!
      ctx.fillStyle = '#FF758F';
      ctx.beginPath();
      ctx.arc(Math.sin(t * 24) * 1.4, -openH * 0.38, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (face.mouthShape !== 'talk_o') {
      ctx.fillStyle = '#FFFDF9';
      rr(ctx, -22, -8, 44, 12.5, 4);
      ctx.fill();
      if (isBantu && (face.mouthShape === 'laugh_wide' || face.mouthShape === 'grin')) {
        // Adorable funny Bantu comedy tooth gap!
        ctx.fillStyle = '#56111A';
        ctx.fillRect(-2.5, -7, 5, 11);
      }
    }
    ctx.fillStyle = '#F05D78';
    ctx.beginPath();
    ctx.ellipse(0, openH * 0.58, 18, openH * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = isBantu ? INK : '#A82647';
    ctx.lineWidth = isBantu ? 4.2 : 4.8;
    ctx.stroke();
    ctx.restore();

    if (face.mouthShape === 'laugh_wide' && face.tongueOut > 0.55) {
      const wag = Math.sin(t * 10) * 2.2;
      ctx.save();
      ctx.translate(3 + wag * 0.4, openH * 0.34);
      ctx.fillStyle = '#F25C76';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 3, 9.2, 7.6, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#C9284D';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(0, 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Bantu's gloriously curled spring-loaded Marwadi handlebar moustache (clears wide shouts/cries!)
  if (isBantu) {
    const curl = clamp(face.mustacheCurl, 0, 0.95);
    const openLift = (face.mouthShape === 'angry_yell' || face.mouthShape === 'cry_wail' || face.mouthShape === 'gasp') ? openAmt * 4.2 : openAmt * 1.8;
    const bounce = clamp(face.mustacheBounce, 0, 1) * 3.0 + openLift;
    const sadDroop = face.mouthShape === 'cry_wail' ? 0.28 : 0;
    ctx.save();
    ctx.translate(0, -21 - bounce);
    const mGrad = ctx.createLinearGradient(0, -14, 0, 12);
    mGrad.addColorStop(0, '#321D12');
    mGrad.addColorStop(1, '#180D07');
    ctx.fillStyle = mGrad;
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(-bounce * 0.018 - curl * 0.06 + sadDroop);
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.bezierCurveTo(16, -15 - curl * 4, 38 + curl * 6, -9 - curl * 11, 52 + curl * 9, -24 - curl * 10);
      ctx.bezierCurveTo(56 + curl * 8, -4 - curl * 4, 26, 11, 0, 5);
      ctx.closePath();
      ctx.fill();
      // Spiraling royal moustache tip curl!
      ctx.strokeStyle = '#180D07';
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(47 + curl * 8, -22 - curl * 8, 6.2, -0.3, Math.PI * 1.45);
      ctx.stroke();
      // Subtle gleam along moustache crest
      ctx.strokeStyle = 'rgba(255, 224, 180, 0.28)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(6, -3);
      ctx.quadraticCurveTo(24, -10, 39, -14);
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  } else {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-19, 17, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Readable comic facial accents: forehead frown creases, cute blush hatch lines,
 * pulsing anime anger vein, and crisp shock ticks!
 */
function drawComicFaceAccents(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  face: SkeletalFace,
  t: number,
) {
  const isBantu = who === 'bantu';
  const shiftX = clamp(face.faceShiftX, -11, 11) * 0.85;

  // Forehead worry / anger crease lines framed cleanly between brows
  if (face.browCrease > 0.25) {
    const a = clamp(face.browCrease, 0, 1);
    ctx.save();
    ctx.globalAlpha = a * 0.72;
    ctx.strokeStyle = isBantu ? '#5D2B16' : '#7A243B';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    const cy = isBantu ? -36 : -35;
    [-5.5, 5.5].forEach((ox, idx) => {
      ctx.beginPath();
      ctx.moveTo(shiftX + ox, cy - 8);
      ctx.quadraticCurveTo(shiftX + ox + (idx === 0 ? -1.8 : 1.8), cy - 1, shiftX + ox, cy + 5);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Hilarious puffed-up cheek arcs during shouts, laughs & shocked gasps!
  if (face.cheekPuff > 0.42) {
    const pAmt = clamp((face.cheekPuff - 0.4) / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = pAmt * 0.45;
    ctx.strokeStyle = isBantu ? '#7B341E' : '#9D174D';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    [-1, 1].forEach((side) => {
      const px = side * (isBantu ? 49 : 44) + shiftX * 0.55;
      const py = isBantu ? 30 : 28;
      ctx.beginPath();
      ctx.arc(px, py, 9 + pAmt * 3, side === 1 ? -0.95 : Math.PI - 0.95, side === 1 ? 0.95 : Math.PI + 0.95);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Secondary bouncing mini panic sweat drop when super stressed/shocked!
  if (face.sweatBead > 0.78) {
    const dropPhase = (t * 3.4) % 1;
    const sx = isBantu ? -58 : 54;
    const sy = -36 + dropPhase * 22;
    ctx.save();
    ctx.globalAlpha = (1 - dropPhase * 0.7) * 0.95;
    ctx.translate(sx, sy);
    ctx.fillStyle = '#7CE0FF';
    ctx.strokeStyle = '#1D3557';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.bezierCurveTo(4.5, 0, 4.5, 6.5, 0, 6.5);
    ctx.bezierCurveTo(-4.5, 6.5, -4.5, 0, 0, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Cute diagonal blush hatch lines on cheeks during ROFL / shy / starry beats
  if (face.cheekLines > 0.25) {
    const a = clamp(face.cheekLines, 0, 1);
    ctx.save();
    ctx.globalAlpha = a * 0.72;
    ctx.strokeStyle = '#E63963';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    [-1, 1].forEach((side) => {
      const cx = side * (isBantu ? 44 : 39) + shiftX * 0.6;
      const cy = isBantu ? 24 : 21;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 7 - 2.5, cy + 5);
        ctx.lineTo(cx + i * 7 + 3.5, cy - 5);
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  // Classic pulsing comic anger vein on upper temple!
  if (face.angerVein > 0.25) {
    const pulse = 1 + Math.sin(t * 22) * 0.16;
    const vx = isBantu ? 52 : 48;
    const vy = isBantu ? -48 : -44;
    ctx.save();
    ctx.globalAlpha = clamp(face.angerVein, 0, 1);
    ctx.translate(vx, vy);
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const drawCross = () => {
      [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((ang) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(4, 12);
        ctx.quadraticCurveTo(3, 3, 12, 4);
        ctx.stroke();
        ctx.restore();
      });
    };
    drawCross();
    ctx.strokeStyle = '#EF233C';
    ctx.lineWidth = 3.2;
    drawCross();
    ctx.restore();
  }

  // Crisp comic shock ticks bursting beside head on shocked / mindblown beats!
  if (face.shockLines > 0.25) {
    const a = clamp(face.shockLines, 0, 1);
    const wiggle = Math.sin(t * 26) * 3;
    ctx.save();
    ctx.globalAlpha = a * 0.92;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.6;
    ctx.lineCap = 'round';
    const drawTicks = () => {
      [-1, 1].forEach((side) => {
        [-38, -14, 12].forEach((dy, idx) => {
          const sx = side * (72 + wiggle * (idx % 2 === 0 ? 1 : -1));
          const sy = dy;
          const len = idx === 1 ? 20 : 15;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + side * len, sy + dy * 0.16);
          ctx.stroke();
        });
      });
    };
    drawTicks();
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 3.4;
    drawTicks();
    ctx.restore();
  }
}

/** Bantu Bhaiyaa's hilarious comedy caricature head — huge bulbous nose, big glasses, jauntily tilted royal Safa! */
function drawBantuHead(ctx: CanvasRenderingContext2D, pose: SkeletalPose, t: number) {
  const face = pose.face;

  // Flowing turban tail (turra) whipping dynamically behind left shoulder
  ctx.fillStyle = '#E09F3E';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(-66, -46);
  ctx.quadraticCurveTo(-104, -10, -88 + pose.tasselSwing * 18, 46);
  ctx.quadraticCurveTo(-68, 30, -60, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dark sideburns
  ctx.fillStyle = '#24140D';
  [-63, 63].forEach((hx) => {
    ctx.beginPath();
    ctx.ellipse(hx, -16, 12, 22, hx < 0 ? 0.16 : -0.16, 0, Math.PI * 2);
    ctx.fill();
  });

  // Big expressive comedy ears that wiggle/flap & stay clear of puffed-up cheeks!
  const shiftX = clamp(face.faceShiftX, -11, 11);
  const earFlap = clamp(pose.earWiggle, -0.35, 0.35);
  const jowlPuff = clamp(face.cheekPuff, 0, 1);
  [-69 - jowlPuff * 5, 69 + jowlPuff * 5].forEach((ex) => {
    const dir = ex < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(ex - shiftX * 0.22, 6);
    ctx.rotate(dir * (0.14 + earFlap));
    ctx.fillStyle = SKIN_MID;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = SKIN_DARK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 8, dir < 0 ? Math.PI * 0.4 : -Math.PI * 0.6, dir < 0 ? Math.PI * 1.4 : Math.PI * 0.6);
    ctx.stroke();
    ctx.restore();
  });

  // Pear-shaped squishy jowly comedian face (cheekPuff inflates cheeks comically!)
  const jowl = 70 + jowlPuff * 9;
  const faceGrad = ctx.createRadialGradient(-16, -24, 14, 0, 10, 90);
  faceGrad.addColorStop(0, SKIN_LIGHT);
  faceGrad.addColorStop(0.68, SKIN_MID);
  faceGrad.addColorStop(1, SKIN_DARK);
  ctx.fillStyle = faceGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.moveTo(-58, -32);
  ctx.bezierCurveTo(-jowl - 6, 20, -60, 68, 0, 79);
  ctx.bezierCurveTo(60, 68, jowl + 6, 20, 58, -32);
  ctx.bezierCurveTo(54, -74, -54, -74, -58, -32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Funny uncle double-chin dimple line (jiggles when talking or laughing!)
  ctx.strokeStyle = 'rgba(160, 84, 34, 0.5)';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(shiftX * 0.55, 68 + Math.sin(t * 14) * face.mouthOpen * 2.5, 19 + face.cheekPuff * 4, 0.18, Math.PI - 0.18);
  ctx.stroke();

  // Animated cheek giggle crease lines for lively Pixar warmth
  if (face.mouthOpen > 0.35 || face.cheekPuff > 0.4) {
    ctx.strokeStyle = 'rgba(180, 92, 42, 0.34)';
    ctx.lineWidth = 2.4;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.arc(side * 38 + shiftX * 0.6, 26, 13, side < 0 ? 0.5 : Math.PI - 1.2, side < 0 ? 1.2 : Math.PI - 0.5);
      ctx.stroke();
    });
  }

  // Warm rim highlight along left face contour
  ctx.strokeStyle = 'rgba(255, 248, 224, 0.5)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(-18, 6, 46, Math.PI * 0.72, Math.PI * 1.15);
  ctx.stroke();

  // Rosy warm comedy cheeks
  const blushAmt = clamp(face.cheekBlush + face.cheekPuff * 0.3, 0.32, 0.92);
  [-42, 42].forEach((cx) => {
    const g = ctx.createRadialGradient(cx, 22, 3, cx, 22, 22);
    g.addColorStop(0, `rgba(244, 96, 96, ${blushAmt * 0.46})`);
    g.addColorStop(1, 'rgba(244, 96, 96, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 22, 22, 0, Math.PI * 2);
    ctx.fill();
  });

  if (face.cheekHeat > 0.15) {
    const g = ctx.createRadialGradient(0, -14, 12, 0, -14, 66);
    g.addColorStop(0, `rgba(239, 35, 60, ${face.cheekHeat * 0.36})`);
    g.addColorStop(1, 'rgba(239, 35, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -4, 60, 56, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (face.gloom > 0.2) {
    ctx.strokeStyle = `rgba(30, 58, 138, ${face.gloom * 0.52})`;
    ctx.lineWidth = 3;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 13, -54);
      ctx.lineTo(i * 13, -28);
      ctx.stroke();
    }
  }

  // Vermilion tilak + funny uncle cheek mole (til) + bouncy temple sweat drop!
  ctx.fillStyle = '#C92836';
  ctx.beginPath();
  ctx.moveTo(shiftX * 0.65, -58);
  ctx.quadraticCurveTo(shiftX * 0.65 + 5.5, -43, shiftX * 0.65, -35);
  ctx.quadraticCurveTo(shiftX * 0.65 - 5.5, -43, shiftX * 0.65, -58);
  ctx.fill();

  // Funny cheek mole
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(36 + shiftX * 0.8, 34, 2.7, 0, Math.PI * 2);
  ctx.fill();

  // Peeking springy hair curl under Safa
  ctx.strokeStyle = '#24140D';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(26, -50);
  ctx.quadraticCurveTo(38, -38 + Math.sin(t * 8) * 3, 28, -32);
  ctx.stroke();

  if (face.sweatBead > 0.2) {
    const dropSlide = (t * 28) % 18;
    ctx.save();
    ctx.translate(-52, -46 + dropSlide);
    ctx.fillStyle = '#56CCF2';
    ctx.strokeStyle = '#1D3557';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(7, 0, 7, 10, 0, 10);
    ctx.bezierCurveTo(-7, 10, -7, 0, 0, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (pose.steamEars) {
    [-1, 1].forEach((dir) => {
      for (let i = 0; i < 3; i++) {
        const phase = (t * 4.2 + i * 0.33) % 1;
        const sx = dir * (82 + phase * 52);
        const sy = 4 - phase * 28;
        const sr = 9 + phase * 15;
        ctx.save();
        ctx.globalAlpha = (1 - phase) * 0.88;
        ctx.fillStyle = '#FFFDF8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  drawWorldClassEyes(ctx, 'bantu', face, t);

  // HILARIOUS big squashy cherry-orange comedy bulbous nose (2.5D shiftX + bouncy squash!)
  const nR = 16.5 * (1 + clamp(face.nosePulse, 0, 0.5) * 0.36);
  const noseX = shiftX * 1.15;
  const nGrad = ctx.createRadialGradient(noseX - 5, 8, 2, noseX, 12, nR * 1.25);
  nGrad.addColorStop(0, '#FFCCA0');
  nGrad.addColorStop(0.55, '#F0713E');
  nGrad.addColorStop(1, '#BA431D');
  ctx.fillStyle = nGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(noseX, 12, nR * 1.2, nR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.beginPath();
  ctx.ellipse(noseX - nR * 0.36, 12 - nR * 0.32, nR * 0.32, nR * 0.17, -0.4, 0, Math.PI * 2);
  ctx.fill();

  drawWorldClassMouth(ctx, 'bantu', face, t);
  drawComicFaceAccents(ctx, 'bantu', face, t);

  // Grand jaunty lop-sided Rajasthani Safa turban with extra comic height & bouncy kalgi!
  ctx.save();
  ctx.rotate(-0.06 + clamp(pose.headRot * 0.2, -0.08, 0.08));
  const safaGrad = ctx.createLinearGradient(0, -132, 0, -42);
  safaGrad.addColorStop(0, '#EE384E');
  safaGrad.addColorStop(0.55, '#C91E32');
  safaGrad.addColorStop(1, '#8F1020');
  ctx.fillStyle = safaGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.8;
  ctx.beginPath();
  ctx.moveTo(-68, -46);
  ctx.bezierCurveTo(-92, -84, -72, -128, 0, -130);
  ctx.bezierCurveTo(74, -128, 92, -80, 68, -46);
  ctx.quadraticCurveTo(0, -66, -68, -46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F7BC40';
  ctx.beginPath();
  ctx.moveTo(-70, -58);
  ctx.quadraticCurveTo(-18, -102, 58, -106);
  ctx.quadraticCurveTo(66, -86, 52, -78);
  ctx.quadraticCurveTo(-12, -78, -60, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#D92638';
  ctx.beginPath();
  ctx.moveTo(68, -55);
  ctx.quadraticCurveTo(24, -108, -44, -114);
  ctx.quadraticCurveTo(-52, -98, -34, -88);
  ctx.quadraticCurveTo(18, -84, 60, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawBandhaniDots(ctx, [
    [-48, -68], [-30, -82], [-6, -92], [20, -104], [44, -92], [56, -72],
    [-40, -56], [32, -64], [48, -52],
  ]);

  // Extra-bouncy royal emerald kalgi + feather plume!
  ctx.save();
  ctx.translate(4, -118 - Math.abs(pose.kalgiBounce) * 0.72);
  ctx.rotate(clamp(pose.kalgiBounce * 0.02, -0.32, 0.32));
  ctx.fillStyle = '#FFFDF8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.quadraticCurveTo(-22, -40, 6, -54);
  ctx.quadraticCurveTo(24, -32, 0, -4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFD166';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.ellipse(0, 0, 8, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(-2.5, -3.5, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawTassel(ctx, -74, -46, '#2A9D8F', pose.tasselSwing * 0.9, 28);

  ctx.restore();
}

/** Babli Bhabi's glamorous, expressive, funny world-class cartoon head! */
function drawBabliHead(ctx: CanvasRenderingContext2D, pose: SkeletalPose, t: number) {
  const face = pose.face;

  const dupGrad = ctx.createLinearGradient(0, -110, 0, 106);
  dupGrad.addColorStop(0, '#FF4791');
  dupGrad.addColorStop(0.6, '#D91C67');
  dupGrad.addColorStop(1, '#9E104A');
  ctx.fillStyle = dupGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-82, 88);
  ctx.bezierCurveTo(-100, 20, -94, -88, 0, -100);
  ctx.bezierCurveTo(96, -90, 104, 18, 96, 96);
  ctx.quadraticCurveTo(0, 76, -82, 88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Extra-bouncy braided choti with jasmine flowers & bright paranda tassel!
  ctx.save();
  ctx.translate(60, 18);
  ctx.rotate(clamp(pose.braidSwing * 0.85, -0.45, 0.45));
  ctx.fillStyle = '#241410';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(9, i * 22 + 12, 14 - i * 1.4, 15.5 - i * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.arc(9 + (i % 2 === 0 ? -6.5 : 6.5), i * 22 + 8, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241410';
  }
  drawTassel(ctx, 9, 98, '#FF3E83', pose.tasselSwing * 0.85, 28);
  ctx.restore();

  // Swinging ornate golden chandelier jhumkas!
  [-65, 65].forEach((ex, idx) => {
    ctx.save();
    ctx.translate(ex, 16);
    ctx.rotate(clamp(pose.tasselSwing * (idx === 0 ? 0.72 : -0.72), -0.42, 0.42));
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.quadraticCurveTo(-14, 17, -14, 27);
    ctx.lineTo(14, 27);
    ctx.quadraticCurveTo(14, 17, 0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    [-9.5, -3.2, 3.2, 9.5].forEach((bx) => {
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.arc(bx, 30.5, 3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  });

  // Smooth expressive heart-shaped cartoon face
  const faceGrad = ctx.createRadialGradient(-14, -22, 12, 0, 8, 82);
  faceGrad.addColorStop(0, SKIN_LIGHT);
  faceGrad.addColorStop(0.7, SKIN_MID);
  faceGrad.addColorStop(1, SKIN_DARK);
  ctx.fillStyle = faceGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-60, -24);
  ctx.bezierCurveTo(-62, 20, -48, 66, 0, 74);
  ctx.bezierCurveTo(48, 66, 62, 20, 60, -24);
  ctx.bezierCurveTo(58, -76, -58, -76, -60, -24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sleek dark swept hair framing forehead
  ctx.fillStyle = '#231311';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-62, -24);
  ctx.bezierCurveTo(-64, -76, -24, -86, 0, -78);
  ctx.quadraticCurveTo(-28, -64, -54, -32);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(62, -24);
  ctx.bezierCurveTo(64, -76, 24, -86, 0, -78);
  ctx.quadraticCurveTo(28, -64, 54, -32);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,220,235,0.26)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-44, -60);
  ctx.quadraticCurveTo(-24, -72, -10, -70);
  ctx.moveTo(44, -60);
  ctx.quadraticCurveTo(24, -72, 10, -70);
  ctx.stroke();

  // Bouncy front hair-curl strand swaying beside Babli's cheek
  ctx.strokeStyle = '#231311';
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-54, -22);
  ctx.quadraticCurveTo(-63 + pose.braidSwing * 14, -2, -52 + pose.braidSwing * 18, 12);
  ctx.stroke();

  const bHeadShift = clamp(face.faceShiftX, -11, 11) * 0.7;
  // Ruby red bindi + ornate maang tikka (subtle living sparkle pulse!)
  const bindiGlow = 0.25 + 0.3 * Math.abs(Math.sin(t * 4.5));
  ctx.fillStyle = `rgba(255, 120, 145, ${bindiGlow})`;
  ctx.beginPath();
  ctx.arc(bHeadShift, -35, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E63946';
  ctx.beginPath();
  ctx.arc(bHeadShift, -35, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFDF8';
  ctx.beginPath();
  ctx.arc(bHeadShift - 2, -37, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(bHeadShift, -76);
  ctx.lineTo(bHeadShift, -54);
  ctx.stroke();
  ctx.fillStyle = '#FFD166';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(bHeadShift, -52, 8.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#E92B75';
  ctx.beginPath();
  ctx.arc(bHeadShift, -52, 4.2, 0, Math.PI * 2);
  ctx.fill();

  if (face.sweatBead > 0.2) {
    const dropSlide = (t * 26) % 16;
    ctx.save();
    ctx.translate(48, -44 + dropSlide);
    ctx.fillStyle = '#56CCF2';
    ctx.strokeStyle = '#1D3557';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(7, 0, 7, 10, 0, 10);
    ctx.bezierCurveTo(-7, 10, -7, 0, 0, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Rosy diva cheek blush
  const blushAmt = clamp(face.cheekBlush, 0.38, 0.92);
  [-38, 38].forEach((cx) => {
    const g = ctx.createRadialGradient(cx, 20, 3, cx, 20, 22);
    g.addColorStop(0, `rgba(255, 86, 132, ${blushAmt * 0.52})`);
    g.addColorStop(1, 'rgba(255, 86, 132, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 20, 22, 0, Math.PI * 2);
    ctx.fill();
  });

  if (face.cheekHeat > 0.15) {
    const g = ctx.createRadialGradient(0, -14, 12, 0, -14, 64);
    g.addColorStop(0, `rgba(239, 35, 60, ${face.cheekHeat * 0.34})`);
    g.addColorStop(1, 'rgba(239, 35, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -4, 56, 54, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (pose.steamEars) {
    [-1, 1].forEach((dir) => {
      for (let i = 0; i < 3; i++) {
        const phase = (t * 4.2 + i * 0.33) % 1;
        const sx = dir * (78 + phase * 48);
        const sy = 4 - phase * 28;
        const sr = 8.5 + phase * 14;
        ctx.save();
        ctx.globalAlpha = (1 - phase) * 0.85;
        ctx.fillStyle = '#FFFDF8';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  drawWorldClassEyes(ctx, 'babli', face, t);

  const bShiftX = clamp(face.faceShiftX, -11, 11);
  // Cute button nose + swinging gold nath hoop + pearl nathni chain!
  ctx.save();
  ctx.translate(bShiftX * 1.1, 0);
  ctx.fillStyle = '#F09D58';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.quadraticCurveTo(-8, 17, 0, 18.5);
  ctx.quadraticCurveTo(8, 17, 0, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(7, 15);
  ctx.rotate(Math.sin(t * 9) * (0.02 + face.mouthOpen * 0.08));
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(7, 2, 9.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 232, 163, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.quadraticCurveTo(36, 4, 52 - bShiftX * 0.6, -4);
  ctx.stroke();
  ctx.fillStyle = '#FFFDF8';
  [16, 29, 43].forEach((px, idx) => {
    ctx.beginPath();
    ctx.arc(px, 2 - idx * 1.6, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
  ctx.restore();

  drawWorldClassMouth(ctx, 'babli', face, t);
  drawComicFaceAccents(ctx, 'babli', face, t);

  // Glamorous cat-eye gold-trimmed sunglasses perched high on hair crown so tikka, bindi & eyes ALL shine!
  const drop = clamp(face.shadesDrop, 0, 0.24);
  const shadesPop = clamp(face.glassesPop, 0, 0.4);
  const shadesY = -82 + drop * 14 - shadesPop * 7;
  ctx.save();
  ctx.translate(bShiftX * 0.72, shadesY);
  ctx.rotate((1 - drop) * -0.04 + shadesPop * Math.sin(t * 10) * 0.038);
  if (drop > 0.32) {
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-50, -2);
    ctx.lineTo(-62, -8);
    ctx.moveTo(50, -2);
    ctx.lineTo(62, -8);
    ctx.stroke();
  }
  ctx.fillStyle = drop > 0.55 ? '#2B0F42' : '#4C1D6E';
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 4.2;
  rr(ctx, -50, -14, 42, 22, 10);
  ctx.fill();
  ctx.stroke();
  rr(ctx, 8, -14, 42, 22, 10);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  [-30, 30].forEach((lx) => {
    ctx.beginPath();
    ctx.moveTo(lx - 11, 5);
    ctx.lineTo(lx - 1, -9);
    ctx.moveTo(lx - 1, 6);
    ctx.lineTo(lx + 9, -7);
    ctx.stroke();
  });
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.lineTo(8, -4);
  ctx.stroke();

  if (drop > 0.25) {
    const twinkle = 5 + Math.sin(t * 10) * 2.2;
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.moveTo(-46, -15 - twinkle);
    ctx.lineTo(-43, -15);
    ctx.lineTo(-46 + twinkle, -15);
    ctx.lineTo(-46, -12);
    ctx.lineTo(-46 - twinkle, -15);
    ctx.lineTo(-49, -15);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 6.4;
  ctx.beginPath();
  ctx.arc(0, -14, 82, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  drawBandhaniDots(ctx, [
    [-66, -22], [-54, -54], [56, -52], [70, -18], [78, 30], [-70, 36],
  ]);
}

/** Bantu Bhaiyaa's funny lovable pear-belly comedian kurta, crimson peacock bandi & kamarbandh sash! */
function drawBantuTorso(ctx: CanvasRenderingContext2D, pose: SkeletalPose) {
  const belly = 10 + clamp(pose.bellyBounce + pose.skirtFlare * 0.25, -8, 26);

  // Cream tailored kurta skirt with comic chai-pakora pot-belly roundness!
  const kurtaGrad = ctx.createLinearGradient(-78, 0, 78, 0);
  kurtaGrad.addColorStop(0, '#FFF9ED');
  kurtaGrad.addColorStop(0.7, '#F8E6C5');
  kurtaGrad.addColorStop(1, '#DBC093');
  ctx.fillStyle = kurtaGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-54, -134);
  ctx.lineTo(54, -134);
  ctx.bezierCurveTo(80 + belly, -56, 86 + belly, -8, 78 + pose.skirtFlare * 0.28, 34);
  ctx.quadraticCurveTo(0, 50, -78 + pose.skirtFlare * 0.28, 34);
  ctx.bezierCurveTo(-86 - belly, -8, -80 - belly, -56, -54, -134);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tailored crimson Rajasthani bandi waistcoat stretched merrily over his round tummy!
  const vestGrad = ctx.createLinearGradient(-64, -142, 64, -6);
  vestGrad.addColorStop(0, '#E63248');
  vestGrad.addColorStop(1, '#9A1224');
  ctx.fillStyle = vestGrad;
  ctx.beginPath();
  ctx.moveTo(-52, -140);
  ctx.lineTo(52, -140);
  ctx.bezierCurveTo(76 + belly, -84, 74 + belly, -34, 62, -6);
  ctx.quadraticCurveTo(0, 12, -62, -6);
  ctx.bezierCurveTo(-74 - belly, -34, -76 - belly, -84, -52, -140);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold-rimmed center kurta placket + strained comedy brass buttons!
  ctx.fillStyle = '#FFF5DF';
  rr(ctx, -11, -140, 22, 136, 5);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -118 + i * 27, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Tiny comedy strain lines beside the belly button + bounce arcs when belly jiggles!
  ctx.strokeStyle = 'rgba(255, 225, 160, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18, -39);
  ctx.lineTo(-13, -37);
  ctx.moveTo(-18, -34);
  ctx.lineTo(-13, -36);
  ctx.moveTo(18, -39);
  ctx.lineTo(13, -37);
  ctx.moveTo(18, -34);
  ctx.lineTo(13, -36);
  ctx.stroke();
  if (belly > 24) {
    ctx.strokeStyle = 'rgba(255, 224, 102, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -32, 68 + belly, -0.35, 0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -32, 68 + belly, Math.PI - 0.35, Math.PI + 0.35);
    ctx.stroke();
  }

  // Twin peacock motifs
  [-35, 35].forEach((px, idx) => {
    ctx.save();
    ctx.translate(px, -70);
    ctx.scale(idx === 0 ? 1 : -1, 1);
    ctx.fillStyle = '#1D70B8';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.5, 16, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2A9D8F';
    ctx.beginPath();
    ctx.ellipse(-5, 11, 13, 8, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(3.5, -12, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Colorful striped Rajasthani kamarbandh waist sash!
  const sashGrad = ctx.createLinearGradient(-64, -16, 64, 6);
  sashGrad.addColorStop(0, '#0EA5E9');
  sashGrad.addColorStop(0.5, '#F59E0B');
  sashGrad.addColorStop(1, '#10B981');
  ctx.fillStyle = sashGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  rr(ctx, -64 - belly * 0.4, -14, 128 + belly * 0.8, 20, 9);
  ctx.fill();
  ctx.stroke();
  drawMirrorWork(ctx, 0, -4, 6);

  // Draped saffron bandhani dupatta scarf
  ctx.fillStyle = '#F2A933';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-64, -142);
  ctx.lineTo(-27, -142);
  ctx.quadraticCurveTo(-24, -44, -36, 18);
  ctx.lineTo(-70, 10);
  ctx.quadraticCurveTo(-60, -56, -64, -142);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawBandhaniDots(ctx, [[-48, -110], [-46, -78], [-48, -46], [-52, -16]], '#FFFDF5', 2.8);

  [-44, -25, 25, 44].forEach((mx) => drawMirrorWork(ctx, mx, -28, 5.4));
}

/** Babli Bhabi's glamorous sculpted choli, billowing sheer Bandhani dupatta & wide-swirling lehenga! */
function drawBabliTorso(ctx: CanvasRenderingContext2D, pose: SkeletalPose) {
  const flare = clamp(pose.skirtFlare * 0.88, -42, 42);

  // Billowing sheer Bandhani dupatta pallu behind right shoulder!
  ctx.save();
  ctx.fillStyle = 'rgba(255, 77, 142, 0.86)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(46, -138);
  ctx.quadraticCurveTo(92 + pose.braidSwing * 38, -72, 106 + flare * 0.65, -8);
  ctx.quadraticCurveTo(68 + flare * 0.4, 14, 42, -32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawBandhaniDots(ctx, [[74, -84], [84 + flare * 0.3, -44], [66, -34]], '#FFF5B8', 2.6);
  ctx.restore();

  // Warm sculpted natural waist
  ctx.fillStyle = SKIN_MID;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-34, -68);
  ctx.quadraticCurveTo(-28, -48, -36, -30);
  ctx.lineTo(36, -30);
  ctx.quadraticCurveTo(28, -48, 34, -68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Swirling hot-pink Bandhani lehenga skirt
  const skirtGrad = ctx.createLinearGradient(0, -34, 0, 86);
  skirtGrad.addColorStop(0, '#FF4791');
  skirtGrad.addColorStop(0.58, '#D91C67');
  skirtGrad.addColorStop(1, '#9E114B');
  ctx.fillStyle = skirtGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-42, -32);
  ctx.lineTo(42, -32);
  ctx.quadraticCurveTo(88, 24, 110 + flare, 74);
  ctx.quadraticCurveTo(0, 94, -110 + flare, 74);
  ctx.quadraticCurveTo(-88, 24, -42, -32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(70, 8, 34, 0.25)';
  ctx.lineWidth = 3;
  [-24, 0, 24].forEach((px, i) => {
    ctx.beginPath();
    ctx.moveTo(px * 0.85, -24);
    ctx.quadraticCurveTo(px * 1.45, 24, px * 2.2 + flare * (0.45 + i * 0.12), 76);
    ctx.stroke();
  });

  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 9.5;
  ctx.beginPath();
  ctx.moveTo(-104 + flare, 68);
  ctx.quadraticCurveTo(0, 88, 104 + flare, 68);
  ctx.stroke();

  [-58, -29, 0, 29, 58].forEach((mx) => drawMirrorWork(ctx, mx + flare * 0.35, 36, 6.4));
  drawBandhaniDots(ctx, [
    [-34 + flare * 0.12, 2], [-8 + flare * 0.12, 8], [18 + flare * 0.12, 0], [42 + flare * 0.12, 6],
  ]);

  // Gold kamarbandh belt
  ctx.fillStyle = '#FFD166';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  rr(ctx, -44, -38, 88, 15, 7);
  ctx.fill();
  ctx.stroke();
  [-28, -9, 9, 28].forEach((mx) => drawMirrorWork(ctx, mx, -30.5, 4.4));

  // Embroidered magenta choli blouse
  const choliGrad = ctx.createLinearGradient(-52, -138, 52, -64);
  choliGrad.addColorStop(0, '#FF5C99');
  choliGrad.addColorStop(1, '#C4195C');
  ctx.fillStyle = choliGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(-52, -138);
  ctx.lineTo(52, -138);
  ctx.quadraticCurveTo(46, -100, 38, -64);
  ctx.lineTo(-38, -64);
  ctx.quadraticCurveTo(-46, -100, -52, -138);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFD166';
  rr(ctx, -40, -73, 80, 10, 4);
  ctx.fill();
  ctx.stroke();
  drawMirrorWork(ctx, 0, -102, 6.8);
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.arc(0, -130, 29, 0.25, Math.PI - 0.25);
  ctx.stroke();
}

/**
 * Draws a world-class articulated Rajasthani cartoon character with grounded knee compensation,
 * squash-and-stretch, expressive hands, and exact world-space anchor points for strings & FX!
 */
export function drawSkeletalPuppet(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  pose: SkeletalPose,
  baseX: number,
  floorY: number,
  scale: number,
  t: number,
  isGhost = false,
): PuppetAnchors {
  // Unbreakable anatomical safety net so NO hyper pose, blend, or jump ever detaches/snaps a joint!
  const safeScaleY = clamp(pose.scaleY, 0.78, 1.24);
  const safeScaleX = pose.scaleX >= 0 ? clamp(pose.scaleX, 0.24, 1.28) : clamp(pose.scaleX, -1.28, -0.24);
  const safeRootY = clamp(pose.rootY, -190, 95);
  const safeHipX = clamp(pose.hipX, -64, 64);
  const safeHipY = clamp(pose.hipY, -95, 48);
  const safeHipRot = clamp(pose.hipRot, -0.32, 0.32);
  const safeTorsoRot = clamp(pose.torsoRot, -0.48, 0.48);
  const safeHeadRot = clamp(pose.headRot, -0.56, 0.56);
  const safeHeadBob = clamp(pose.headBob, -36, 22);
  const safeHeadScale = clamp(pose.headScale, 0.86, 1.22);
  const safeShoulderLift = clamp(pose.shoulderLift, -28, 22);
  const safeJoint = (j: LimbJoint, uMax = 2.85, lMax = 2.35): LimbJoint => ({
    upper: clamp(j.upper, -uMax, uMax),
    lower: clamp(j.lower, -lMax, lMax),
    end: clamp(j.end, -0.85, 0.85),
  });
  const safeArmL = safeJoint(pose.armL);
  const safeArmR = safeJoint(pose.armR);
  const safeLegL = safeJoint(pose.legL, 1.15, 1.25);
  const safeLegR = safeJoint(pose.legR, 1.15, 1.25);

  // Subtle knee-bend vertical grounding compensation gated to grounded stances so jumps soar crisply!
  const avgKneeBend = (Math.abs(safeLegL.lower) + Math.abs(safeLegR.lower)) * 0.5;
  const groundFactor = clamp(1 + safeRootY / 42, 0, 1);
  const kneeDrop = Math.min(26, avgKneeBend * 22) * groundFactor;
  const hipBaseY = -168 + kneeDrop;

  const shoulderOffX = who === 'bantu' ? 62 : 52;
  const shoulderOffY = -124 + safeShoulderLift;
  const headOffY = -208 + safeHeadBob;

  const sx = safeScaleX * scale;
  const sy = safeScaleY * scale;
  const root: M2D = { x: baseX + pose.rootX, y: floorY + safeRootY, r: 0 };
  const hip = stepTransform(root, safeHipX * sx, (hipBaseY + safeHipY) * sy, safeHipRot);
  const spine = stepTransform(hip, 0, 0, safeTorsoRot);
  const headBase = stepTransform(spine, 0, headOffY * sy, safeHeadRot);
  const crown = stepTransform(headBase, 0, -118 * sy);
  const mouth = stepTransform(headBase, pose.facing * 26 * sx, 38 * sy);

  const calcWrist = (shX: number, joint: LimbJoint) => {
    const sh = stepTransform(spine, shX * sx, shoulderOffY * sy, joint.upper);
    const el = stepTransform(sh, 0, 68 * sy, joint.lower);
    return stepTransform(el, 0, 62 * sy, joint.end);
  };
  const wristL = calcWrist(-shoulderOffX, safeArmL);
  const wristR = calcWrist(shoulderOffX, safeArmR);

  // Grounded dynamic 3D contact shadow — shrinks and softens smoothly when jumping!
  if (!isGhost) {
    const jumpLift = Math.max(0, -safeRootY);
    const shScale = clamp(1 - jumpLift / 320, 0.36, 1.06);
    const shAlpha = clamp(0.36 - jumpLift / 560, 0.11, 0.36);
    const shadowW = (who === 'bantu' ? 112 : 122) * scale * shScale * Math.max(0.75, Math.abs(safeScaleX));
    const shadowH = 22 * scale * shScale;
    const shadowX = baseX + pose.rootX + safeHipX * scale * 0.35;
    const shadowY = floorY + 8;
    ctx.save();
    const sg = ctx.createRadialGradient(shadowX, shadowY, 4, shadowX, shadowY, shadowW);
    sg.addColorStop(0, `rgba(26, 10, 6, ${shAlpha})`);
    sg.addColorStop(0.6, `rgba(26, 10, 6, ${shAlpha * 0.45})`);
    sg.addColorStop(1, 'rgba(26, 10, 6, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(shadowX, shadowY, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(root.x, root.y);
  ctx.scale(safeScaleX * scale, safeScaleY * scale);

  ctx.translate(safeHipX, hipBaseY + safeHipY);
  ctx.rotate(safeHipRot);

  // 1. Legs
  ctx.save();
  ctx.translate(-26, 8);
  drawCartoonLeg(ctx, who, safeLegL, -1);
  ctx.restore();

  ctx.save();
  ctx.translate(26, 8);
  drawCartoonLeg(ctx, who, safeLegR, 1);
  ctx.restore();

  // 2. Torso
  ctx.rotate(safeTorsoRot);
  if (who === 'bantu') drawBantuTorso(ctx, pose);
  else drawBabliTorso(ctx, pose);

  // 3. Deeper anchored neck so head tilt/bob NEVER reveals a gap!
  ctx.fillStyle = SKIN_MID;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  rr(ctx, -15, -186, 30, 58, 12);
  ctx.fill();
  ctx.stroke();

  // 4. Arms & expressive sculpted hands
  ctx.save();
  ctx.translate(-shoulderOffX, shoulderOffY);
  drawCartoonArm(ctx, who, safeArmL, pose.handL, -1, t);
  ctx.restore();

  ctx.save();
  ctx.translate(shoulderOffX, shoulderOffY);
  drawCartoonArm(ctx, who, safeArmR, pose.handR, 1, t);
  ctx.restore();

  // 5. Head & world-class cartoon face!
  ctx.save();
  ctx.translate(0, headOffY);
  ctx.rotate(safeHeadRot);
  ctx.scale(safeHeadScale, safeHeadScale);
  if (who === 'bantu') drawBantuHead(ctx, pose, t);
  else drawBabliHead(ctx, pose, t);
  ctx.restore();

  ctx.restore();

  // Stylized comic motion arcs on waving & high-velocity gesturing wrists!
  if (!isGhost && pose.handArcs) {
    [
      { pt: wristL, pose: pose.handL, side: -1 },
      { pt: wristR, pose: pose.handR, side: 1 },
    ].forEach(({ pt, pose: hp, side }, idx) => {
      if (hp === 'hip') return;
      const a0 = Math.sin(t * 14 + idx * 2.2) * 0.4 + (side === -1 ? Math.PI * 0.85 : -0.2);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.strokeStyle = hp === 'wave' ? 'rgba(255, 224, 102, 0.85)' : 'rgba(255, 255, 255, 0.68)';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 52, a0, a0 + 1.05);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 66, a0 + 0.15, a0 + 0.88);
      ctx.stroke();
      ctx.restore();
    });
  }

  // Musical notes orbiting during dance / entry wave!
  if (!isGhost && pose.musicNotes) {
    const glyphs = ['♪', '♫', '♪'];
    glyphs.forEach((g, i) => {
      const ang = t * 2.6 + i * 2.1;
      const nx = crown.x + Math.cos(ang) * 124;
      const ny = crown.y + 38 + Math.sin(ang * 1.4) * 34 - ((t * 44 + i * 32) % 76);
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(Math.sin(t * 5.2 + i) * 0.24);
      ctx.font = '900 46px "Fredoka", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 7.5;
      ctx.strokeStyle = INK;
      ctx.strokeText(g, 0, 0);
      ctx.fillStyle = i % 2 === 0 ? '#FFD166' : '#FF5D8F';
      ctx.fillText(g, 0, 0);
      ctx.restore();
    });
  }

  // Billowing cartoon floor dust puffs on skid stops, shock landings & victory bounces!
  if (!isGhost && pose.dustPuff > 0.05) {
    const dp = clamp(pose.dustPuff, 0, 1);
    const dx = baseX + pose.rootX;
    const dy = floorY + 4;
    ctx.save();
    ctx.globalAlpha = dp * 0.88;
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 3; i++) {
        const px = dx + side * (54 + i * 32 + dp * 28);
        const py = dy - 10 - i * 8 - Math.sin(dp * Math.PI) * 14;
        const pr = (16 + i * 6) * (0.55 + dp * 0.55);
        ctx.fillStyle = i === 1 ? '#FFFDF5' : '#F4E4C8';
        ctx.strokeStyle = 'rgba(62, 34, 16, 0.58)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  // Crisp 4-point cartoon victory star bursts around hands & shoulders on hero poses!
  if (!isGhost && pose.starBurst > 0.05) {
    const sb = clamp(pose.starBurst, 0, 1);
    const spots = [
      { x: wristL.x - 16, y: wristL.y - 12, col: '#FFD166', sz: 18 },
      { x: wristR.x + 16, y: wristR.y - 14, col: '#FFFDF0', sz: 21 },
      { x: crown.x - 96, y: crown.y + 42, col: '#FF9F1C', sz: 15 },
      { x: crown.x + 98, y: crown.y + 34, col: '#FF5D8F', sz: 16 },
    ];
    spots.forEach((s, idx) => {
      const pulse = 0.72 + Math.abs(Math.sin(t * 11 + idx * 1.4)) * 0.45;
      const rOuter = s.sz * sb * pulse;
      const rInner = rOuter * 0.3;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(t * 1.8 + idx * 0.6);
      ctx.globalAlpha = clamp(sb * 0.95, 0, 1);
      ctx.fillStyle = s.col;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? rOuter : rInner;
        const ang = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  return {
    crown: { x: crown.x, y: crown.y },
    wristL: { x: wristL.x, y: wristL.y },
    wristR: { x: wristR.x, y: wristR.y },
    mouth: { x: mouth.x, y: mouth.y },
  };
}
