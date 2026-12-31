import type { HandPose, LimbJoint, PuppetWho, SkeletalFace, SkeletalPose } from './skeletalPose.ts';

const INK = '#241410';
const SKIN_LIGHT = '#FFE0AE';
const SKIN_MID = '#F7BE73';
const SKIN_DARK = '#DD9446';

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
  color = '#FFF0B3',
  r = 3.1,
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
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTassel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  swing: number,
  len = 26,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(clamp(swing, -0.55, 0.55));
  ctx.strokeStyle = '#D89B2D';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, len * 0.52);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, len * 0.36);
  ctx.quadraticCurveTo(-8, len * 0.72, -7.5, len);
  ctx.quadraticCurveTo(0, len + 3.5, 7.5, len);
  ctx.quadraticCurveTo(8, len * 0.72, 0, len * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFD166';
  ctx.beginPath();
  ctx.arc(0, len * 0.38, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Smooth sculpted cartoon hand with soft warm skin shading and clean fingers */
function drawCartoonHand(
  ctx: CanvasRenderingContext2D,
  pose: HandPose,
  side: -1 | 1,
) {
  ctx.save();
  ctx.scale(side, 1);

  const skinGrad = ctx.createRadialGradient(-4, 6, 3, 0, 10, 26);
  skinGrad.addColorStop(0, SKIN_LIGHT);
  skinGrad.addColorStop(0.75, SKIN_MID);
  skinGrad.addColorStop(1, SKIN_DARK);

  ctx.fillStyle = skinGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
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

  if (pose === 'thumbs_up') {
    finger(-11, -26, 13, 30, -0.18);
    rr(ctx, -16, 2, 31, 27, 12);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      rr(ctx, -12 + i * 9.5, 11, 9.5, 16, 4.5);
      ctx.fill();
      ctx.stroke();
    }
  } else if (pose === 'peace') {
    finger(-7, -30, 10.5, 34, -0.24);
    finger(7, -28, 10.5, 32, 0.22);
    rr(ctx, -15, 3, 30, 24, 11);
    ctx.fill();
    ctx.stroke();
  } else if (pose === 'point') {
    finger(8, -36, 10.5, 40, 0.12);
    rr(ctx, -15, 2, 30, 24, 11);
    ctx.fill();
    ctx.stroke();
    // Folded fingers crease
    ctx.beginPath();
    ctx.moveTo(-10, 11);
    ctx.lineTo(3, 11);
    ctx.moveTo(-9, 18);
    ctx.lineTo(3, 18);
    ctx.stroke();
  } else if (pose === 'fist') {
    rr(ctx, -17, 1, 34, 26, 12);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-9, 10);
    ctx.lineTo(10, 10);
    ctx.moveTo(-6, 10);
    ctx.lineTo(-6, 23);
    ctx.moveTo(4, 10);
    ctx.lineTo(4, 23);
    ctx.stroke();
  } else if (pose === 'palm_stop' || pose === 'wave' || pose === 'open' || pose === 'shrug') {
    finger(-14, -19, 8.8, 25, -0.32);
    finger(-5.5, -26, 8.8, 31, -0.12);
    finger(4, -28, 8.8, 32, 0.04);
    finger(13, -22, 8.2, 26, 0.2);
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

/** Smooth tapered animated arm (NO clunky robotic wooden elbow rivet balls!) */
function drawCartoonArm(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  joint: LimbJoint,
  handPose: HandPose,
  side: -1 | 1,
) {
  const upperLen = 66;
  const lowerLen = 60;

  ctx.save();
  ctx.rotate(joint.upper);

  // Upper arm sleeve with smooth drape
  const sleeveGrad = ctx.createLinearGradient(-18, 0, 18, 0);
  if (who === 'bantu') {
    sleeveGrad.addColorStop(0, '#FFF6E3');
    sleeveGrad.addColorStop(0.65, '#F9E6C3');
    sleeveGrad.addColorStop(1, '#DFC495');
  } else {
    sleeveGrad.addColorStop(0, '#FF4D8E');
    sleeveGrad.addColorStop(0.65, '#E4256E');
    sleeveGrad.addColorStop(1, '#B81655');
  }

  ctx.fillStyle = sleeveGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-18, -4);
  ctx.quadraticCurveTo(-22, upperLen * 0.45, -16, who === 'bantu' ? upperLen + 4 : upperLen * 0.56);
  ctx.lineTo(16, who === 'bantu' ? upperLen + 4 : upperLen * 0.56);
  ctx.quadraticCurveTo(22, upperLen * 0.45, 18, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (who === 'babli') {
    // Gold zari cap-sleeve border + warm sculpted bare arm
    ctx.fillStyle = '#FFD166';
    rr(ctx, -17, upperLen * 0.5, 34, 9, 4);
    ctx.fill();
    ctx.stroke();

    const armGrad = ctx.createLinearGradient(-12, 0, 12, 0);
    armGrad.addColorStop(0, SKIN_LIGHT);
    armGrad.addColorStop(0.7, SKIN_MID);
    armGrad.addColorStop(1, SKIN_DARK);
    ctx.fillStyle = armGrad;
    rr(ctx, -12, upperLen * 0.58, 24, upperLen * 0.48, 12);
    ctx.fill();
    ctx.stroke();
  }

  // Smooth rounded elbow transition
  ctx.translate(0, upperLen);
  ctx.rotate(joint.lower);

  const foreGrad = ctx.createLinearGradient(-14, 0, 14, 0);
  if (who === 'bantu') {
    foreGrad.addColorStop(0, '#FFF6E3');
    foreGrad.addColorStop(0.68, '#F7E2BC');
    foreGrad.addColorStop(1, '#DCC090');
    ctx.fillStyle = foreGrad;
    ctx.beginPath();
    ctx.moveTo(-15, -6);
    ctx.lineTo(15, -6);
    ctx.lineTo(12.5, lowerLen - 14);
    ctx.lineTo(-12.5, lowerLen - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tailored kurta cuff + subtle wrist skin
    ctx.fillStyle = '#F7BE73';
    rr(ctx, -10.5, lowerLen - 18, 21, 20, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#C92836';
    rr(ctx, -13.5, lowerLen - 22, 27, 9, 4);
    ctx.fill();
    ctx.stroke();
  } else {
    foreGrad.addColorStop(0, SKIN_LIGHT);
    foreGrad.addColorStop(0.7, SKIN_MID);
    foreGrad.addColorStop(1, SKIN_DARK);
    ctx.fillStyle = foreGrad;
    ctx.beginPath();
    ctx.moveTo(-12, -8);
    ctx.lineTo(12, -8);
    ctx.lineTo(10, lowerLen);
    ctx.lineTo(-10, lowerLen);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Delicate colorful glass chudiyan bangles!
    const bangleColors = ['#06D6A0', '#FFD166', '#EF476F', '#38BDF8'];
    bangleColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.lineWidth = 2.6;
      rr(ctx, -13, lowerLen - 26 + i * 5.6, 26, 5.5, 3);
      ctx.fill();
      ctx.stroke();
    });
  }

  // Wrist + expressive hand
  ctx.translate(0, lowerLen);
  ctx.rotate(joint.end);
  ctx.translate(0, 4);
  ctx.scale(1, -1);
  drawCartoonHand(ctx, handPose, side);

  ctx.restore();
}

/** Smooth sculpted cartoon leg with Rajasthani dhoti/anklet & curved mojari jutti */
function drawCartoonLeg(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  joint: LimbJoint,
  side: -1 | 1,
) {
  const thighLen = 76;
  const shinLen = 72;

  ctx.save();
  ctx.rotate(joint.upper);

  if (who === 'bantu') {
    // Pleated cream Rajasthani dhoti leg
    const dGrad = ctx.createLinearGradient(-22, 0, 22, 0);
    dGrad.addColorStop(0, '#FFF8E8');
    dGrad.addColorStop(0.72, '#F7E4C1');
    dGrad.addColorStop(1, '#DCC298');
    ctx.fillStyle = dGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-22, -4);
    ctx.quadraticCurveTo(-26, thighLen * 0.5, -18, thighLen + 6);
    ctx.lineTo(18, thighLen + 6);
    ctx.quadraticCurveTo(26, thighLen * 0.5, 22, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Red woven border stripe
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

  // Tapered calf/pyjama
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

    // Delicate gold payal anklet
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

  // Polished curved Rajasthani mojari shoe!
  ctx.translate(0, shinLen);
  ctx.rotate(joint.end);
  ctx.scale(side, 1);
  ctx.fillStyle = who === 'bantu' ? '#B91C2C' : '#D61F69';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-14, -5);
  ctx.lineTo(12, -5);
  ctx.quadraticCurveTo(34, -2, 33, -16);
  ctx.quadraticCurveTo(40, 11, 14, 16);
  ctx.lineTo(-16, 16);
  ctx.quadraticCurveTo(-20, 6, -14, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden embroidery swirl on mojari
  ctx.fillStyle = '#FFD166';
  ctx.beginPath();
  ctx.ellipse(8, 5, 7, 3.8, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Rock-solid parametric cartoon eyes!
 * Every pupil, iris, eyelid, brow, and lens is strictly clamped so faces NEVER break or collide!
 */
function drawWorldClassEyes(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  face: SkeletalFace,
  t: number,
) {
  const isBantu = who === 'bantu';
  const eyeY = -6;
  const eyeSpacing = isBantu ? 28 : 27;
  const baseRx = isBantu ? 19 : 21;
  const baseRy = isBantu ? 20 : 23;

  const specs = [
    { x: -eyeSpacing, y: eyeY, open: face.eyeOpenL, size: face.eyeSizeL, isRight: false },
    { x: eyeSpacing, y: eyeY, open: face.eyeOpenR, size: face.eyeSizeR, isRight: true },
  ];

  // For Bantu, draw glasses bridge & lenses behind/around clamped eyes
  if (isBantu) {
    ctx.save();
    ctx.strokeStyle = '#3B2314';
    ctx.lineWidth = 5.5;
    // Soft tinted lens base
    specs.forEach((e) => {
      ctx.fillStyle = 'rgba(255, 252, 240, 0.25)';
      ctx.beginPath();
      ctx.arc(e.x, e.y, 24.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  specs.forEach((e) => {
    ctx.save();
    ctx.translate(e.x, e.y);

    // Strictly clamp eye growth so it NEVER explodes out of face/glasses!
    const safeSize = clamp(e.size, 0.85, isBantu ? 1.12 : 1.16);
    const rx = baseRx * safeSize;
    const effOpen = clamp(e.open * (1 - face.blink), 0.08, 1.12);
    const ry = baseRy * safeSize * effOpen;

    // Closed happy laugh arcs or cute wink
    if (face.eyeMode === 'happy_arc' || (face.eyeMode === 'wink_r' && e.isRight)) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = isBantu ? 6 : 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 5, rx * 0.78, Math.PI * 1.14, Math.PI * 1.86);
      ctx.stroke();
      // Cute laugh crinkle lash on Babli
      if (!isBantu) {
        const dir = e.isRight ? 1 : -1;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(dir * rx * 0.68, -1);
        ctx.lineTo(dir * rx * 0.96, -8);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (face.eyeMode === 'cry_squeeze') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (!e.isRight) {
        ctx.moveTo(-13, -9);
        ctx.lineTo(11, 0);
        ctx.lineTo(-13, 9);
      } else {
        ctx.moveTo(13, -9);
        ctx.lineTo(-11, 0);
        ctx.lineTo(13, 9);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Soft upper eyelid shadow on skin
    ctx.fillStyle = 'rgba(180, 96, 40, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, -1, rx + 2, ry + 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sclera white clipped cleanly!
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFEFA';
    ctx.fill();
    ctx.clip();

    if (face.eyeMode === 'spiral') {
      ctx.save();
      ctx.rotate(t * 9 * (e.isRight ? -1 : 1));
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const a = i * 0.65;
        const r = i * 1.1;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
      ctx.restore();
    } else if (face.eyeMode === 'star') {
      ctx.save();
      ctx.rotate(t * 3.8 * (e.isRight ? -1 : 1));
      ctx.fillStyle = '#FFB703';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? rx * 0.68 : rx * 0.3;
        const a = (i * Math.PI) / 5;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (face.eyeMode === 'fire') {
      const f = Math.sin(t * 22 + (e.isRight ? 1.5 : 0)) * 4;
      ctx.fillStyle = '#FFB703';
      ctx.beginPath();
      ctx.moveTo(-12, 14);
      ctx.quadraticCurveTo(0, -19 + f, 12, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#EF233C';
      ctx.beginPath();
      ctx.moveTo(-7, 14);
      ctx.quadraticCurveTo(0, -11 - f * 0.5, 7, 14);
      ctx.closePath();
      ctx.fill();
    } else {
      // High-craft rich animated cartoon iris + pupil + dual glossy catchlights!
      let px = clamp(face.pupilX, -1, 1) * rx * 0.3;
      let py = clamp(face.pupilY, -1, 1) * baseRy * 0.22;
      if (face.eyeMode === 'goofy_cross') {
        const cross = e.isRight ? -1 : 1;
        px = cross * rx * 0.36;
        py = (e.isRight ? 0.14 : -0.14) * baseRy * 0.3;
      }

      const irisR = face.eyeMode === 'shock_pin' ? rx * 0.36 : rx * 0.56;
      const irisGrad = ctx.createRadialGradient(px, py - irisR * 0.2, irisR * 0.1, px, py, irisR);
      if (isBantu) {
        irisGrad.addColorStop(0, '#5C3317');
        irisGrad.addColorStop(0.65, '#3E2210');
        irisGrad.addColorStop(1, '#221107');
      } else {
        irisGrad.addColorStop(0, '#6B3445');
        irisGrad.addColorStop(0.62, '#3A1A28');
        irisGrad.addColorStop(1, '#1E0D15');
      }
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.arc(px, py, irisR, 0, Math.PI * 2);
      ctx.fill();

      // Inner pupil core
      ctx.fillStyle = '#120806';
      ctx.beginPath();
      ctx.arc(px, py, irisR * 0.54, 0, Math.PI * 2);
      ctx.fill();

      // Sparkling Disney/Pixar dual catchlights!
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px - irisR * 0.32, py - irisR * 0.32, Math.max(2.2, irisR * 0.32), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + irisR * 0.3, py + irisR * 0.28, Math.max(1.2, irisR * 0.15), 0, Math.PI * 2);
      ctx.fill();
    }

    // Half-lidded smug / side-eye top eyelid (skin colored, smooth curve!)
    if (face.eyeMode === 'side_eye' || face.eyeMode === 'smug_half') {
      ctx.fillStyle = SKIN_MID;
      ctx.beginPath();
      ctx.rect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 0.62);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(-rx, -ry * 0.38);
      ctx.quadraticCurveTo(0, -ry * 0.26, rx, -ry * 0.38);
      ctx.stroke();
    }
    ctx.restore();

    // Eye rim outline (thick lush kajal winged liner for Babli!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBantu ? 3.6 : 4.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (!isBantu && effOpen > 0.25) {
      const dir = e.isRight ? 1 : -1;
      // Sleek upper kajal wing + fluttering eyelashes!
      ctx.strokeStyle = '#180B0C';
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rx + 0.5, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      ctx.lineWidth = 3.2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(dir * rx * (0.64 + i * 0.14), -ry * (0.66 - i * 0.2));
        ctx.lineTo(dir * rx * (1.02 + i * 0.16), -ry * (1.02 - i * 0.22));
        ctx.stroke();
      }
    }

    ctx.restore();
  });

  // Bantu's crisp stylish round tortoiseshell spectacles (NEVER clipped by eyes!)
  if (isBantu) {
    ctx.save();
    ctx.strokeStyle = '#3B2012';
    ctx.lineWidth = 5.6;
    specs.forEach((e) => {
      ctx.beginPath();
      ctx.arc(e.x, e.y, 24.5, 0, Math.PI * 2);
      ctx.stroke();
      // Subtle diagonal glass shine
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 19.5, -Math.PI * 0.82, -Math.PI * 0.54);
      ctx.stroke();
      ctx.strokeStyle = '#3B2012';
      ctx.lineWidth = 5.6;
    });
    // Bridge
    ctx.beginPath();
    ctx.moveTo(-3.5, eyeY - 1);
    ctx.quadraticCurveTo(0, eyeY - 4, 3.5, eyeY - 1);
    ctx.stroke();
    // Side arms
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-52.5, eyeY - 3);
    ctx.lineTo(-65, eyeY - 6);
    ctx.moveTo(52.5, eyeY - 3);
    ctx.lineTo(65, eyeY - 6);
    ctx.stroke();
    ctx.restore();
  }

  // Strictly clamped expressive eyebrows (sit cleanly below turban/hairline!)
  const browBaseY = isBantu ? -36 : -37;
  [
    { x: -eyeSpacing, lift: clamp(face.browLiftL, -0.55, 0.72), tilt: clamp(face.browTiltL, -0.42, 0.42), isRight: false },
    { x: eyeSpacing, lift: clamp(face.browLiftR, -0.55, 0.72), tilt: clamp(face.browTiltR, -0.42, 0.42), isRight: true },
  ].forEach((b) => {
    ctx.save();
    ctx.translate(b.x, browBaseY - b.lift * 9);
    ctx.rotate(b.tilt);
    ctx.strokeStyle = '#1E110C';
    ctx.lineWidth = isBantu ? 8.2 : 5.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, b.isRight ? -1 : 3);
    ctx.quadraticCurveTo(0, isBantu ? -7 - Math.max(0, b.lift) * 4 : -9 - Math.max(0, b.lift) * 4, 16, b.isRight ? 3 : -1);
    ctx.stroke();
    ctx.restore();
  });
}

/**
 * Clean, charming, expressive animated mouth strictly positioned BELOW nose & moustache!
 */
function drawWorldClassMouth(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  face: SkeletalFace,
  t: number,
) {
  const isBantu = who === 'bantu';
  const mouthY = isBantu ? 44 : 40;
  ctx.save();
  ctx.translate(0, mouthY);

  const openAmt = clamp(face.mouthOpen, 0, 1);
  const openH = 10 + openAmt * (isBantu ? 24 : 21);

  if (face.mouthShape === 'closed_smile') {
    if (!isBantu) {
      // Soft rose-coral smiling lips for Babli!
      ctx.fillStyle = '#E04E6D';
      ctx.beginPath();
      ctx.moveTo(-18, -1);
      ctx.quadraticCurveTo(0, 13, 18, -1);
      ctx.quadraticCurveTo(0, 4, -18, -1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBantu ? 4.4 : 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(isBantu ? -20 : -19, -2);
    ctx.quadraticCurveTo(0, 11, isBantu ? 20 : 19, -2);
    ctx.stroke();
  } else if (face.mouthShape === 'smirk') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBantu ? 4.4 : 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-19, 3);
    ctx.quadraticCurveTo(3, 10, 23, -6);
    ctx.stroke();
    if (!isBantu) {
      ctx.strokeStyle = '#E04E6D';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-10, 6);
      ctx.quadraticCurveTo(4, 11, 14, 4);
      ctx.stroke();
    }
  } else if (face.mouthShape === 'cry_wail') {
    ctx.fillStyle = '#56111A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-25, openH * 0.42);
    ctx.quadraticCurveTo(0, -openH * 0.62, 25, openH * 0.42);
    ctx.quadraticCurveTo(0, openH * 0.66, -25, openH * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(-13, -openH * 0.08, 26, 6.5);
  } else {
    ctx.save();
    ctx.beginPath();
    if (face.mouthShape === 'gasp' || face.mouthShape === 'talk_o') {
      ctx.ellipse(0, 2, face.mouthShape === 'gasp' ? 18 : 13, openH * 0.62, 0, 0, Math.PI * 2);
    } else if (face.mouthShape === 'angry_yell') {
      ctx.moveTo(-27, openH * 0.34);
      ctx.quadraticCurveTo(0, -openH * 0.56, 27, openH * 0.34);
      ctx.quadraticCurveTo(0, openH * 0.64, -27, openH * 0.34);
    } else if (face.mouthShape === 'talk_e') {
      rr(ctx, -22, -6, 44, Math.max(12, openH * 0.52), 8);
    } else {
      // Classic joyous Disney/animated grin D-shape!
      const w = face.mouthShape === 'laugh_wide' ? 29 : 24;
      ctx.moveTo(-w, -7);
      ctx.quadraticCurveTo(0, -2, w, -7);
      ctx.bezierCurveTo(w * 0.9, openH * 0.92, -w * 0.9, openH * 0.92, -w, -7);
    }
    ctx.closePath();
    ctx.fillStyle = '#56111A';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Tidy crisp white upper teeth row (tasteful tiny funny smile gap on Bantu!)
    if (face.mouthShape !== 'talk_o' && face.mouthShape !== 'gasp') {
      ctx.fillStyle = '#FFFDF9';
      rr(ctx, -20, -8, 40, 12, 4);
      ctx.fill();
      if (isBantu && face.mouthShape === 'laugh_wide') {
        // Subtle adorable signature comedy gap line
        ctx.strokeStyle = '#56111A';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(0, 4);
        ctx.stroke();
      }
    }
    // Rosy inner tongue
    ctx.fillStyle = '#EE5D75';
    ctx.beginPath();
    ctx.ellipse(0, openH * 0.58, 17, openH * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Lip contour outline
    ctx.strokeStyle = isBantu ? INK : '#A82647';
    ctx.lineWidth = isBantu ? 4 : 4.6;
    ctx.stroke();
    ctx.restore();

    // Cute subtle tongue peek ONLY on big rofl laugh (never hanging over the chin!)
    if (face.mouthShape === 'laugh_wide' && face.tongueOut > 0.6) {
      const wag = Math.sin(t * 14) * 3;
      ctx.save();
      ctx.translate(6 + wag * 0.4, openH * 0.32);
      ctx.fillStyle = '#F25C76';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 4, 9, 8.5, 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Bantu's iconic sculpted royal handlebar moustache — sits strictly ABOVE the mouth opening!
  if (isBantu) {
    const curl = clamp(face.mustacheCurl, 0, 0.85);
    const bounce = clamp(face.mustacheBounce, 0, 1) * 3.5;
    ctx.save();
    ctx.translate(0, -18 - bounce);
    const mGrad = ctx.createLinearGradient(0, -12, 0, 10);
    mGrad.addColorStop(0, '#301C12');
    mGrad.addColorStop(1, '#1A0E08');
    ctx.fillStyle = mGrad;
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(-bounce * 0.015 - curl * 0.04);
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.bezierCurveTo(14, -12 - curl * 3, 34 + curl * 4, -8 - curl * 8, 44 + curl * 7, -18 - curl * 8);
      ctx.bezierCurveTo(47 + curl * 6, -4 - curl * 4, 24, 9, 0, 4);
      ctx.closePath();
      ctx.fill();
      // Subtle shiny highlight arc along moustache!
      ctx.strokeStyle = 'rgba(255, 224, 180, 0.25)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(6, -3);
      ctx.quadraticCurveTo(22, -8, 34, -11);
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  } else {
    // Babli's adorable tiny beauty mark dot on her left cheek/chin
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-18, 17, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** Bantu Bhaiyaa's world-class cartoon head — handsome, expressive, funny, NEVER breaking! */
function drawBantuHead(ctx: CanvasRenderingContext2D, pose: SkeletalPose, t: number) {
  const face = pose.face;

  // Flowing turban tail tucked behind left side of head
  ctx.fillStyle = '#E09F3E';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-64, -46);
  ctx.quadraticCurveTo(-96, -12, -82 + pose.tasselSwing * 14, 38);
  ctx.quadraticCurveTo(-66, 26, -58, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Neat sculpted dark hair sideburns tucked beside ears
  ctx.fillStyle = '#24140D';
  [-58, 58].forEach((hx) => {
    ctx.beginPath();
    ctx.ellipse(hx, -18, 12, 22, hx < 0 ? 0.16 : -0.16, 0, Math.PI * 2);
    ctx.fill();
  });

  // Sculpted ears with inner shadow
  [-63, 63].forEach((ex) => {
    ctx.fillStyle = SKIN_MID;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(ex, 6, 13, 17, ex < 0 ? -0.1 : 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = SKIN_DARK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(ex, 6, 6.5, ex < 0 ? Math.PI * 0.4 : -Math.PI * 0.6, ex < 0 ? Math.PI * 1.4 : Math.PI * 0.6);
    ctx.stroke();
  });

  // Smooth sculpted cartoon face contour (wider cheeks, friendly warm jawline!)
  const faceGrad = ctx.createRadialGradient(-16, -24, 14, 0, 10, 82);
  faceGrad.addColorStop(0, SKIN_LIGHT);
  faceGrad.addColorStop(0.68, SKIN_MID);
  faceGrad.addColorStop(1, SKIN_DARK);
  ctx.fillStyle = faceGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-60, -28);
  ctx.bezierCurveTo(-64, 16, -54, 62, 0, 74);
  ctx.bezierCurveTo(54, 62, 64, 16, 60, -28);
  ctx.bezierCurveTo(56, -72, -56, -72, -60, -28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm rosy cheeks (smooth soft glow — zero jagged arcs!)
  const blushAmt = clamp(face.cheekBlush + face.cheekPuff * 0.25, 0.28, 0.88);
  [-38, 38].forEach((cx) => {
    const g = ctx.createRadialGradient(cx, 20, 3, cx, 20, 20);
    g.addColorStop(0, `rgba(244, 102, 102, ${blushAmt * 0.42})`);
    g.addColorStop(1, 'rgba(244, 102, 102, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 20, 20, 0, Math.PI * 2);
    ctx.fill();
  });

  // Anger heat / gloom overlays cleanly clipped to face!
  if (face.cheekHeat > 0.15) {
    const g = ctx.createRadialGradient(0, -14, 12, 0, -14, 62);
    g.addColorStop(0, `rgba(239, 35, 60, ${face.cheekHeat * 0.34})`);
    g.addColorStop(1, 'rgba(239, 35, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -4, 56, 54, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (face.gloom > 0.2) {
    ctx.strokeStyle = `rgba(30, 58, 138, ${face.gloom * 0.5})`;
    ctx.lineWidth = 3;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 12, -52);
      ctx.lineTo(i * 12, -26);
      ctx.stroke();
    }
  }

  // Subtle Rajasthani vermilion tilak on forehead
  ctx.fillStyle = '#C92836';
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.quadraticCurveTo(5, -42, 0, -35);
  ctx.quadraticCurveTo(-5, -42, 0, -56);
  ctx.fill();

  // Comic ear steam ONLY when heated/hyper!
  if (pose.steamEars) {
    [-1, 1].forEach((dir) => {
      for (let i = 0; i < 3; i++) {
        const phase = (t * 4.0 + i * 0.33) % 1;
        const sx = dir * (78 + phase * 48);
        const sy = 4 - phase * 26;
        const sr = 8 + phase * 14;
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

  // Eyes + glasses + clamped brows
  drawWorldClassEyes(ctx, 'bantu', face, t);

  // Friendly sculpted rounded cartoon nose (strictly BELOW glasses bridge, ABOVE moustache!)
  const nR = 11.5 * (1 + clamp(face.nosePulse, 0, 0.4) * 0.28);
  const nGrad = ctx.createRadialGradient(-3.5, 9, 2, 0, 12, nR * 1.2);
  nGrad.addColorStop(0, '#FFBA86');
  nGrad.addColorStop(0.6, '#EC8B55');
  nGrad.addColorStop(1, '#BE6132');
  ctx.fillStyle = nGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 12, nR * 1.08, nR * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.beginPath();
  ctx.ellipse(-nR * 0.3, 12 - nR * 0.28, nR * 0.26, nR * 0.14, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Mouth + sculpted royal handlebar moustache!
  drawWorldClassMouth(ctx, 'bantu', face, t);

  // Grand sculpted Crimson & Saffron Bandhani Rajasthani Turban (Safa)!
  ctx.save();
  const safaGrad = ctx.createLinearGradient(0, -118, 0, -40);
  safaGrad.addColorStop(0, '#E8364A');
  safaGrad.addColorStop(0.55, '#C91E32');
  safaGrad.addColorStop(1, '#961224');
  ctx.fillStyle = safaGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-64, -46);
  ctx.bezierCurveTo(-84, -76, -66, -116, 0, -118);
  ctx.bezierCurveTo(68, -116, 84, -74, 64, -46);
  ctx.quadraticCurveTo(0, -64, -64, -46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Diagonal golden-saffron cloth wrap fold
  ctx.fillStyle = '#F7BC40';
  ctx.beginPath();
  ctx.moveTo(-66, -56);
  ctx.quadraticCurveTo(-18, -94, 54, -98);
  ctx.quadraticCurveTo(62, -80, 48, -74);
  ctx.quadraticCurveTo(-12, -74, -56, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Secondary crimson overlap pleat
  ctx.fillStyle = '#D92638';
  ctx.beginPath();
  ctx.moveTo(64, -54);
  ctx.quadraticCurveTo(22, -98, -42, -104);
  ctx.quadraticCurveTo(-48, -92, -32, -84);
  ctx.quadraticCurveTo(16, -80, 56, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawBandhaniDots(ctx, [
    [-46, -66], [-28, -78], [-6, -86], [18, -96], [40, -86], [52, -70],
    [-38, -56], [30, -62], [44, -52],
  ]);

  // Royal gold-emerald kalgi jewel & white feather plume!
  ctx.save();
  ctx.translate(0, -106 - Math.abs(pose.kalgiBounce) * 0.55);
  ctx.rotate(clamp(pose.kalgiBounce * 0.014, -0.22, 0.22));
  ctx.fillStyle = '#FFFDF8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.quadraticCurveTo(-18, -34, 4, -46);
  ctx.quadraticCurveTo(20, -28, 0, -4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFD166';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.beginPath();
  ctx.arc(-2.5, -3.5, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tasteful swaying gold/teal tassel hanging off left turban
  drawTassel(ctx, -70, -46, '#2A9D8F', pose.tasselSwing * 0.75, 26);

  ctx.restore();
}

/** Babli Bhabi's world-class cartoon head — gorgeous, sleek, expressive, NEVER breaking! */
function drawBabliHead(ctx: CanvasRenderingContext2D, pose: SkeletalPose, t: number) {
  const face = pose.face;

  // Flowing hot-pink Bandhani odhani dupatta draped smoothly behind head
  const dupGrad = ctx.createLinearGradient(0, -108, 0, 104);
  dupGrad.addColorStop(0, '#F53A84');
  dupGrad.addColorStop(0.6, '#D91C67');
  dupGrad.addColorStop(1, '#A6114E');
  ctx.fillStyle = dupGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-78, 86);
  ctx.bezierCurveTo(-96, 20, -90, -86, 0, -98);
  ctx.bezierCurveTo(92, -88, 100, 18, 92, 94);
  ctx.quadraticCurveTo(0, 74, -78, 86);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Thick glossy dark braid with delicate white jasmine gajra flowers!
  ctx.save();
  ctx.translate(58, 18);
  ctx.rotate(clamp(pose.braidSwing * 0.65, -0.35, 0.35));
  ctx.fillStyle = '#241410';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(8, i * 22 + 12, 13.5 - i * 1.4, 15 - i * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.arc(8 + (i % 2 === 0 ? -6 : 6), i * 22 + 8, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241410';
  }
  drawTassel(ctx, 8, 96, '#FF5D8F', pose.tasselSwing * 0.7, 24);
  ctx.restore();

  // Ornate swinging golden Rajasthani jhumka earrings!
  [-62, 62].forEach((ex, idx) => {
    ctx.save();
    ctx.translate(ex, 16);
    ctx.rotate(clamp(pose.tasselSwing * (idx === 0 ? 0.55 : -0.55), -0.32, 0.32));
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.quadraticCurveTo(-12, 16, -12, 24);
    ctx.lineTo(12, 24);
    ctx.quadraticCurveTo(12, 16, 0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    [-8, -2.5, 2.5, 8].forEach((bx) => {
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.arc(bx, 27, 2.8, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  });

  // Smooth heart-shaped warm-golden cartoon face!
  const faceGrad = ctx.createRadialGradient(-14, -22, 12, 0, 8, 78);
  faceGrad.addColorStop(0, SKIN_LIGHT);
  faceGrad.addColorStop(0.7, SKIN_MID);
  faceGrad.addColorStop(1, SKIN_DARK);
  ctx.fillStyle = faceGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-58, -24);
  ctx.bezierCurveTo(-60, 20, -46, 64, 0, 72);
  ctx.bezierCurveTo(46, 64, 60, 20, 58, -24);
  ctx.bezierCurveTo(56, -74, -56, -74, -58, -24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sleek sculpted dark side-swept hair volume framing forehead (zero lumpy overlapping circles!)
  ctx.fillStyle = '#231311';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-60, -24);
  ctx.bezierCurveTo(-62, -74, -24, -84, 0, -76);
  ctx.quadraticCurveTo(-28, -62, -52, -32);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(60, -24);
  ctx.bezierCurveTo(62, -74, 24, -84, 0, -76);
  ctx.quadraticCurveTo(28, -62, 52, -32);
  ctx.closePath();
  ctx.fill();
  // Glossy hair sheen streaks
  ctx.strokeStyle = 'rgba(255,220,235,0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-42, -58);
  ctx.quadraticCurveTo(-24, -70, -10, -68);
  ctx.moveTo(42, -58);
  ctx.quadraticCurveTo(24, -70, 10, -68);
  ctx.stroke();

  // Ruby red bindi + dainty golden maang tikka perched cleanly on parted hairline!
  ctx.fillStyle = '#E63946';
  ctx.beginPath();
  ctx.arc(0, -34, 5.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -76);
  ctx.lineTo(0, -56);
  ctx.stroke();
  ctx.fillStyle = '#FFD166';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, -55, 8.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#E92B75';
  ctx.beginPath();
  ctx.arc(0, -55, 4.4, 0, Math.PI * 2);
  ctx.fill();

  // Soft rosy blush glow
  const blushAmt = clamp(face.cheekBlush, 0.36, 0.9);
  [-36, 36].forEach((cx) => {
    const g = ctx.createRadialGradient(cx, 20, 3, cx, 20, 21);
    g.addColorStop(0, `rgba(255, 86, 128, ${blushAmt * 0.48})`);
    g.addColorStop(1, 'rgba(255, 86, 128, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 20, 21, 0, Math.PI * 2);
    ctx.fill();
  });

  if (face.cheekHeat > 0.15) {
    const g = ctx.createRadialGradient(0, -14, 12, 0, -14, 60);
    g.addColorStop(0, `rgba(239, 35, 60, ${face.cheekHeat * 0.32})`);
    g.addColorStop(1, 'rgba(239, 35, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -4, 54, 52, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Comic ear steam when roasting at peak hyper!
  if (pose.steamEars) {
    [-1, 1].forEach((dir) => {
      for (let i = 0; i < 3; i++) {
        const phase = (t * 4.0 + i * 0.33) % 1;
        const sx = dir * (74 + phase * 46);
        const sy = 4 - phase * 26;
        const sr = 8 + phase * 14;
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

  // Gorgeous animated eyes + kajal liner + lashes + brows
  drawWorldClassEyes(ctx, 'babli', face, t);

  // Cute sculpted nose + delicate shimmering gold nath hoop (never overlaps mouth!)
  ctx.fillStyle = '#F09D58';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.quadraticCurveTo(-8, 17, 0, 18);
  ctx.quadraticCurveTo(8, 17, 0, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(7, 15);
  ctx.rotate(Math.sin(t * 9) * (0.02 + face.mouthOpen * 0.06));
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(6.5, 2, 8.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFDF8';
  ctx.beginPath();
  ctx.arc(14.5, 1, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Expressive glossy lips & mouth
  drawWorldClassMouth(ctx, 'babli', face, t);

  // Stylish rose-gold & deep-berry sunglasses: perch on forehead normally, glide onto eyes for SWAG!
  const drop = clamp(face.shadesDrop, 0, 1);
  const shadesY = -72 + drop * 66;
  ctx.save();
  ctx.translate(0, shadesY);
  ctx.rotate((1 - drop) * -0.05);
  if (drop > 0.35) {
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-48, -2);
    ctx.lineTo(-60, -8);
    ctx.moveTo(48, -2);
    ctx.lineTo(60, -8);
    ctx.stroke();
  }
  ctx.fillStyle = drop > 0.6 ? '#2B0F42' : '#4C1D6E';
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 4.2;
  rr(ctx, -49, -15, 42, 26, 11);
  ctx.fill();
  ctx.stroke();
  rr(ctx, 7, -15, 42, 26, 11);
  ctx.fill();
  ctx.stroke();
  // Diagonal white lens shine streaks
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  [-28, 28].forEach((lx) => {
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
  ctx.moveTo(-7, -4);
  ctx.lineTo(7, -4);
  ctx.stroke();
  ctx.restore();

  // Golden scalloped gota border along pink dupatta top arch
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.arc(0, -14, 79, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  drawBandhaniDots(ctx, [
    [-64, -22], [-52, -52], [54, -50], [68, -18], [76, 30], [-68, 36],
  ]);
}

/** Bantu Bhaiyaa's crisp tailored kurta, crimson peacock waistcoat & bandhani shawl */
function drawBantuTorso(ctx: CanvasRenderingContext2D, pose: SkeletalPose) {
  // Tailored cream kurta skirt hem
  const kurtaGrad = ctx.createLinearGradient(-70, 0, 70, 0);
  kurtaGrad.addColorStop(0, '#FFF8EB');
  kurtaGrad.addColorStop(0.7, '#F8E7C8');
  kurtaGrad.addColorStop(1, '#DFC49A');
  ctx.fillStyle = kurtaGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(-58, -134);
  ctx.lineTo(58, -134);
  ctx.quadraticCurveTo(68, -32, 72 + pose.skirtFlare * 0.28, 28);
  ctx.quadraticCurveTo(0, 42, -72 + pose.skirtFlare * 0.28, 28);
  ctx.quadraticCurveTo(-68, -32, -58, -134);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tailored crimson Rajasthani bandi waistcoat
  const vestGrad = ctx.createLinearGradient(-58, -142, 58, -10);
  vestGrad.addColorStop(0, '#E02F45');
  vestGrad.addColorStop(1, '#9E1426');
  ctx.fillStyle = vestGrad;
  ctx.beginPath();
  ctx.moveTo(-56, -140);
  ctx.lineTo(56, -140);
  ctx.quadraticCurveTo(64, -76, 56, -10);
  ctx.quadraticCurveTo(0, 0, -56, -10);
  ctx.quadraticCurveTo(-64, -76, -56, -140);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold zari trim around center collar & placket
  ctx.fillStyle = '#FFF5DF';
  rr(ctx, -11, -140, 22, 130, 5);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -118 + i * 26, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Twin golden embroidered peacock motifs on vest
  [-32, 32].forEach((px, idx) => {
    ctx.save();
    ctx.translate(px, -68);
    ctx.scale(idx === 0 ? 1 : -1, 1);
    ctx.fillStyle = '#1D70B8';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 15, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2A9D8F';
    ctx.beginPath();
    ctx.ellipse(-5, 11, 13, 8, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(3.5, -12, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Draped saffron bandhani dupatta scarf on left shoulder
  ctx.fillStyle = '#F2A933';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-64, -142);
  ctx.lineTo(-28, -142);
  ctx.quadraticCurveTo(-24, -44, -36, 16);
  ctx.lineTo(-68, 8);
  ctx.quadraticCurveTo(-60, -56, -64, -142);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawBandhaniDots(ctx, [[-48, -110], [-46, -78], [-48, -46], [-52, -16]], '#FFFDF5', 2.8);

  // Subtle vest mirror-work highlights
  [-42, -24, 24, 42].forEach((mx) => drawMirrorWork(ctx, mx, -26, 5.2));
}

/** Babli Bhabi's sculpted embroidered choli, sleek waist & luxuriously flared Bandhani lehenga */
function drawBabliTorso(ctx: CanvasRenderingContext2D, pose: SkeletalPose) {
  const flare = clamp(pose.skirtFlare * 0.72, -32, 32);

  // Warm sculpted natural waist (no clunky rectangle!)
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

  // Flowing pleated hot-pink Bandhani lehenga skirt!
  const skirtGrad = ctx.createLinearGradient(0, -34, 0, 82);
  skirtGrad.addColorStop(0, '#F53A84');
  skirtGrad.addColorStop(0.6, '#D91C67');
  skirtGrad.addColorStop(1, '#9E114B');
  ctx.fillStyle = skirtGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(-42, -32);
  ctx.lineTo(42, -32);
  ctx.quadraticCurveTo(82, 24, 102 + flare, 72);
  ctx.quadraticCurveTo(0, 90, -102 + flare, 72);
  ctx.quadraticCurveTo(-82, 24, -42, -32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Soft vertical skirt pleat shading lines
  ctx.strokeStyle = 'rgba(70, 8, 34, 0.25)';
  ctx.lineWidth = 3;
  [-24, 0, 24].forEach((px, i) => {
    ctx.beginPath();
    ctx.moveTo(px * 0.85, -24);
    ctx.quadraticCurveTo(px * 1.4, 24, (px * 2.1 + flare * (0.45 + i * 0.12)), 74);
    ctx.stroke();
  });

  // Luxurious gold gota hem border
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-98 + flare, 66);
  ctx.quadraticCurveTo(0, 84, 98 + flare, 66);
  ctx.stroke();

  // Mirror dots & bandhani shimmer
  [-56, -28, 0, 28, 56].forEach((mx) => drawMirrorWork(ctx, mx + flare * 0.35, 34, 6.2));
  drawBandhaniDots(ctx, [
    [-34 + flare * 0.12, 2], [-8 + flare * 0.12, 8], [18 + flare * 0.12, 0], [42 + flare * 0.12, 6],
  ]);

  // Gold kamarbandh waistband
  ctx.fillStyle = '#FFD166';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  rr(ctx, -44, -38, 88, 15, 7);
  ctx.fill();
  ctx.stroke();
  [-28, -9, 9, 28].forEach((mx) => drawMirrorWork(ctx, mx, -30.5, 4.4));

  // Fitted embroidered magenta choli blouse
  const choliGrad = ctx.createLinearGradient(-52, -138, 52, -64);
  choliGrad.addColorStop(0, '#FF4D8E');
  choliGrad.addColorStop(1, '#C4195C');
  ctx.fillStyle = choliGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(-52, -138);
  ctx.lineTo(52, -138);
  ctx.quadraticCurveTo(46, -100, 38, -64);
  ctx.lineTo(-38, -64);
  ctx.quadraticCurveTo(-46, -100, -52, -138);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold choli hem trim + necklace
  ctx.fillStyle = '#FFD166';
  rr(ctx, -40, -73, 80, 10, 4);
  ctx.fill();
  ctx.stroke();
  drawMirrorWork(ctx, 0, -102, 6.5);
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, -130, 28, 0.25, Math.PI - 0.25);
  ctx.stroke();
}

/**
 * Draws a world-class articulated Rajasthani cartoon character with smooth cel-shaded forms,
 * zero breaking facial features, and exact world-space anchor points for strings & FX!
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
  const hipBaseY = -168;
  const shoulderOffX = who === 'bantu' ? 60 : 52;
  const shoulderOffY = -124 + pose.shoulderLift;
  const headOffY = -206 + pose.headBob;

  const sx = pose.scaleX * scale;
  const sy = pose.scaleY * scale;
  const root: M2D = { x: baseX + pose.rootX, y: floorY + pose.rootY, r: 0 };
  const hip = stepTransform(root, pose.hipX * sx, (hipBaseY + pose.hipY) * sy, pose.hipRot);
  const spine = stepTransform(hip, 0, 0, pose.torsoRot);
  const headBase = stepTransform(spine, 0, headOffY * sy, pose.headRot);
  const crown = stepTransform(headBase, 0, -110 * sy);
  const mouth = stepTransform(headBase, pose.facing * 26 * sx, 38 * sy);

  const calcWrist = (shX: number, joint: LimbJoint) => {
    const sh = stepTransform(spine, shX * sx, shoulderOffY * sy, joint.upper);
    const el = stepTransform(sh, 0, 66 * sy, joint.lower);
    return stepTransform(el, 0, 60 * sy, joint.end);
  };
  const wristL = calcWrist(-shoulderOffX, pose.armL);
  const wristR = calcWrist(shoulderOffX, pose.armR);

  ctx.save();
  ctx.translate(root.x, root.y);
  ctx.scale(pose.scaleX * scale, pose.scaleY * scale);

  // Pelvis pivot
  ctx.translate(pose.hipX, hipBaseY + pose.hipY);
  ctx.rotate(pose.hipRot);

  // 1. Legs
  ctx.save();
  ctx.translate(-26, 8);
  drawCartoonLeg(ctx, who, pose.legL, -1);
  ctx.restore();

  ctx.save();
  ctx.translate(26, 8);
  drawCartoonLeg(ctx, who, pose.legR, 1);
  ctx.restore();

  // 2. Torso
  ctx.rotate(pose.torsoRot);
  if (who === 'bantu') drawBantuTorso(ctx, pose);
  else drawBabliTorso(ctx, pose);

  // 3. Smooth sculpted neck
  ctx.fillStyle = SKIN_MID;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  rr(ctx, -14, -172, 28, 38, 10);
  ctx.fill();
  ctx.stroke();

  // 4. Arms & expressive sculpted hands
  ctx.save();
  ctx.translate(-shoulderOffX, shoulderOffY);
  drawCartoonArm(ctx, who, pose.armL, pose.handL, -1);
  ctx.restore();

  ctx.save();
  ctx.translate(shoulderOffX, shoulderOffY);
  drawCartoonArm(ctx, who, pose.armR, pose.handR, 1);
  ctx.restore();

  // 5. Head & world-class cartoon face!
  ctx.save();
  ctx.translate(0, headOffY);
  ctx.rotate(pose.headRot);
  ctx.scale(pose.headScale, pose.headScale);
  if (who === 'bantu') drawBantuHead(ctx, pose, t);
  else drawBabliHead(ctx, pose, t);
  ctx.restore();

  ctx.restore();

  // Motion arcs strictly on peak hyper waving moments
  if (!isGhost && pose.handArcs) {
    [
      { pt: wristL, side: -1 },
      { pt: wristR, side: 1 },
    ].forEach(({ pt, side }, idx) => {
      const a0 = Math.sin(t * 14 + idx * 2.2) * 0.35 + (side === -1 ? Math.PI * 0.85 : -0.15);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.strokeStyle = idx === 0 ? 'rgba(255, 224, 102, 0.72)' : 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 48, a0, a0 + 0.9);
      ctx.stroke();
      ctx.restore();
    });
  }

  // Musical notes orbiting ONLY during dance / entry beat!
  if (!isGhost && pose.musicNotes) {
    const glyphs = ['♪', '♫', '♪'];
    glyphs.forEach((g, i) => {
      const ang = t * 2.4 + i * 2.1;
      const nx = crown.x + Math.cos(ang) * 116;
      const ny = crown.y + 38 + Math.sin(ang * 1.4) * 34 - ((t * 42 + i * 32) % 72);
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(Math.sin(t * 5 + i) * 0.22);
      ctx.font = '900 44px "Fredoka", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.strokeText(g, 0, 0);
      ctx.fillStyle = i % 2 === 0 ? '#FFD166' : '#FF5D8F';
      ctx.fillText(g, 0, 0);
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
