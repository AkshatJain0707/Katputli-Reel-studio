import type { ActionId, ExpressionId } from '../types.ts';
import { clamp01, easeInOutCubic, easeOutBack, easeOutElastic, lerp, springAt } from './math.ts';

export type PuppetWho = 'bantu' | 'babli';

export interface PuppetRigPose {
  // Root stage body transform
  rootX: number;
  rootY: number;
  rootSX: number;
  rootSY: number;
  rootRot: number;
  // Smooth watertight elastic puppet-pin offsets (in 1080x1920 stage px space)
  headDx: number;
  headDy: number;
  headTilt: number;
  leftHandDx: number;
  leftHandDy: number;
  rightHandDx: number;
  rightHandDy: number;
  chestBreath: number;
  hipSway: number;
  hemLag: number;
  // High-visibility organic facial mesh warp (deforms the REAL painted face!)
  jawDrop: number; // 0..1.6
  mouthWide: number; // -0.25..0.5
  mouthSkew: number; // -1..1
  eyeScaleL: number; // 0.55..1.52
  eyeScaleR: number; // 0.55..1.52
  eyeGazeX: number; // -1..1
  eyeGazeY: number; // -1..1
  cheekPuff: number; // 0..1.3
  // Comic fast-motion smear trail
  smearStrength: number;
  smearDirX: number;
  smearDirY: number;
  face: LiveFaceState;
}

export interface LiveFaceState {
  blink: number;
  eyeOverlay:
    | 'none'
    | 'happy_squint'
    | 'cry_wince'
    | 'wink_r'
    | 'star_eyes'
    | 'spiral_eyes'
    | 'fire_eyes'
    | 'shock_pop'
    | 'side_glare';
  browLiftL: number; // -1..1
  browLiftR: number;
  browTiltL: number; // radians (+ angry V inward)
  browTiltR: number;
  cheekHeat: number;
  cheekBlush: number;
  gloom: number;
  sparkle: number;
  talkPulse: number;
}

interface PinSpec {
  headCenter: [number, number];
  neckCenter: [number, number];
  leftHand: [number, number];
  rightHand: [number, number];
  chest: [number, number];
  hips: [number, number];
  leftEye: [number, number];
  rightEye: [number, number];
  eyeRad: [number, number];
  browL: [number, number];
  browR: [number, number];
  mouthCenter: [number, number];
  headTiltRad: number;
  skinMid: string;
  skinShade: string;
  outline: string;
  hasGlasses: boolean;
}

// Measured directly from the attached 1199x1312 character PNGs
const PIN_SPECS: Record<PuppetWho, PinSpec> = {
  bantu: {
    headCenter: [0.44, 0.30],
    neckCenter: [0.46, 0.50],
    leftHand: [0.16, 0.57],
    rightHand: [0.85, 0.34],
    chest: [0.47, 0.72],
    hips: [0.48, 0.90],
    leftEye: [0.402, 0.312],
    rightEye: [0.514, 0.289],
    eyeRad: [0.044, 0.043],
    browL: [0.386, 0.228],
    browR: [0.512, 0.205],
    mouthCenter: [0.495, 0.442],
    headTiltRad: -0.165,
    skinMid: '#F9B83A',
    skinShade: '#DC8E1E',
    outline: '#24120A',
    hasGlasses: true,
  },
  babli: {
    headCenter: [0.50, 0.26],
    neckCenter: [0.49, 0.46],
    leftHand: [0.15, 0.54],
    rightHand: [0.85, 0.36],
    chest: [0.46, 0.67],
    hips: [0.46, 0.88],
    leftEye: [0.436, 0.278],
    rightEye: [0.554, 0.253],
    eyeRad: [0.052, 0.05],
    browL: [0.420, 0.186],
    browR: [0.546, 0.164],
    mouthCenter: [0.525, 0.390],
    headTiltRad: -0.21,
    skinMid: '#FBC03D',
    skinShade: '#DC931D',
    outline: '#25120A',
    hasGlasses: false,
  },
};

function computeBlink(t: number, seedOffset: number): number {
  const period = 2.55;
  const phase = (t + seedOffset) % period;
  if (phase < 0.15) return Math.sin((phase / 0.15) * Math.PI);
  const dbl = (t + seedOffset * 1.7) % 6.2;
  if (dbl > 0.22 && dbl < 0.36) return Math.sin(((dbl - 0.22) / 0.14) * Math.PI);
  return 0;
}

/**
 * High-energy, unmistakably animated puppet-pin choreography!
 * Every single action loops with bold, hilarious Rajasthani comedy energy
 * while deforming the INTACT original PNG smoothly (zero broken hands or tears).
 */
export function computeRigPose(
  who: PuppetWho,
  action: ActionId,
  expr: ExpressionId,
  t: number,
  dur: number,
  isSpeaker: boolean,
  talkAmp: number,
  side: -1 | 1,
): PuppetRigPose {
  const phase = side === -1 ? 0 : 1.7;
  const partnerDir = who === 'bantu' ? 1 : -1;
  const breath = Math.sin(t * 3.1 + phase);
  const groove = Math.sin(t * 2.8 + phase);
  const blinkBase = computeBlink(t, who === 'bantu' ? 0.3 : 1.45);

  const pose: PuppetRigPose = {
    rootX: groove * 10,
    rootY: breath * 14,
    rootSX: 1 - breath * 0.025,
    rootSY: 1 + breath * 0.032,
    rootRot: groove * 0.06,
    headDx: Math.sin(t * 3.2 + phase) * 18,
    headDy: breath * -14,
    headTilt: Math.sin(t * 3.0 + phase) * 0.14,
    leftHandDx: Math.sin(t * 4.2 + phase) * 28,
    leftHandDy: Math.cos(t * 3.8 + phase) * 34,
    rightHandDx: Math.cos(t * 3.9 + phase) * 28,
    rightHandDy: Math.sin(t * 4.1 + phase) * 34,
    chestBreath: breath * 0.09,
    hipSway: groove * 34,
    hemLag: Math.sin(t * 2.8 + phase - 0.7) * 44,
    jawDrop: isSpeaker ? 0.25 + talkAmp * 1.05 : 0.12 + Math.max(0, breath) * 0.16,
    mouthWide: isSpeaker ? (talkAmp - 0.2) * 0.28 : 0.08,
    mouthSkew: 0,
    eyeScaleL: 1,
    eyeScaleR: 1,
    eyeGazeX: partnerDir * 0.55 + Math.sin(t * 2.2 + phase) * 0.3,
    eyeGazeY: Math.cos(t * 1.8 + phase) * 0.22,
    cheekPuff: isSpeaker ? 0.2 + talkAmp * 0.55 : 0.12,
    smearStrength: 0,
    smearDirX: 0,
    smearDirY: 0,
    face: {
      blink: blinkBase,
      eyeOverlay: 'none',
      browLiftL: isSpeaker ? 0.2 + talkAmp * 0.55 : 0.12 * breath,
      browLiftR: isSpeaker ? 0.15 + talkAmp * 0.5 : -0.1 * breath,
      browTiltL: 0,
      browTiltR: 0,
      cheekHeat: 0,
      cheekBlush: 0.26,
      gloom: 0,
      sparkle: 0.9,
      talkPulse: isSpeaker ? talkAmp : 0,
    },
  };

  // --- BOLD, HILARIOUS, INSTANTLY READABLE FACIAL EXPRESSIONS ---
  switch (expr) {
    case 'shocked':
      pose.face.blink = 0;
      pose.face.eyeOverlay = 'shock_pop';
      pose.eyeScaleL = 1.48;
      pose.eyeScaleR = 1.48;
      pose.jawDrop = 1.35 + Math.sin(t * 26) * 0.22;
      pose.mouthWide = -0.18;
      pose.face.browLiftL = 1.0;
      pose.face.browLiftR = 1.0;
      pose.face.browTiltL = -0.28;
      pose.face.browTiltR = 0.28;
      pose.face.gloom = 0.38;
      pose.headDy -= 24 + Math.sin(t * 30) * 8;
      break;
    case 'confused':
      pose.eyeScaleL = 1.36;
      pose.eyeScaleR = 0.62;
      pose.mouthSkew = 1.0;
      pose.mouthWide = -0.16;
      pose.face.browLiftL = 0.95;
      pose.face.browLiftR = -0.58;
      pose.face.browTiltL = -0.42;
      pose.face.browTiltR = 0.45;
      pose.headTilt += 0.22 * side + Math.sin(t * 4.5) * 0.1;
      break;
    case 'rofl':
      pose.face.eyeOverlay = 'happy_squint';
      pose.jawDrop = 1.15 + Math.abs(Math.sin(t * 16)) * 0.4;
      pose.mouthWide = 0.42;
      pose.cheekPuff = 1.05;
      pose.face.browLiftL = 0.7;
      pose.face.browLiftR = 0.7;
      pose.face.cheekBlush = 0.85;
      pose.chestBreath += Math.abs(Math.sin(t * 16)) * 0.2;
      break;
    case 'eureka':
      pose.eyeScaleL = 1.36;
      pose.eyeScaleR = 1.36;
      pose.eyeGazeY = -0.75;
      pose.face.browLiftL = 1.0;
      pose.face.browLiftR = 1.0;
      pose.mouthWide = 0.32;
      pose.face.sparkle = 1.0;
      pose.face.cheekBlush = 0.52;
      pose.headDy -= 14;
      break;
    case 'angry_roast':
      pose.face.eyeOverlay = 'fire_eyes';
      pose.eyeScaleL = 0.76;
      pose.eyeScaleR = 0.76;
      pose.jawDrop = 0.75 + Math.abs(Math.sin(t * 24)) * 0.5;
      pose.mouthWide = 0.34;
      pose.mouthSkew = -0.35;
      pose.cheekPuff = 0.95;
      pose.face.browLiftL = -0.72;
      pose.face.browLiftR = -0.72;
      pose.face.browTiltL = 0.56;
      pose.face.browTiltR = -0.56;
      pose.face.cheekHeat = 0.95;
      break;
    case 'shy_smug': {
      // Rhythmic cheeky wink every ~1.8s so it's unmistakably alive!
      const winkOn = Math.sin(t * 2.8) > -0.2;
      pose.face.eyeOverlay = winkOn ? 'wink_r' : 'none';
      pose.eyeScaleL = 1.15;
      pose.mouthSkew = 0.75 + Math.sin(t * 5) * 0.2;
      pose.face.browLiftL = 0.58 + Math.sin(t * 5.2) * 0.25;
      pose.face.browLiftR = -0.34;
      pose.face.cheekBlush = 0.9;
      pose.cheekPuff = 0.65;
      break;
    }
    case 'mindblown':
      pose.face.eyeOverlay = 'spiral_eyes';
      pose.eyeScaleL = 1.44;
      pose.eyeScaleR = 1.44;
      pose.jawDrop = 1.48 + Math.sin(t * 22) * 0.16;
      pose.mouthWide = 0.26;
      pose.face.browLiftL = 1.0;
      pose.face.browLiftR = 1.0;
      pose.face.cheekHeat = 0.55;
      break;
    case 'dramatic_cry':
      pose.face.eyeOverlay = 'cry_wince';
      pose.jawDrop = 1.1 + Math.sin(t * 14) * 0.32;
      pose.mouthSkew = -0.35;
      pose.mouthWide = 0.3;
      pose.face.browLiftL = 0.55;
      pose.face.browLiftR = 0.55;
      pose.face.browTiltL = -0.52;
      pose.face.browTiltR = 0.52;
      pose.face.gloom = 0.88;
      pose.cheekPuff = 0.55;
      break;
    case 'scheming':
      pose.eyeScaleL = 0.68;
      pose.eyeScaleR = 0.76;
      pose.eyeGazeX = partnerDir * 1.0;
      pose.mouthSkew = 0.95;
      pose.face.browLiftL = -0.45;
      pose.face.browLiftR = 0.68 + Math.sin(t * 6) * 0.18;
      pose.face.browTiltL = 0.44;
      pose.face.browTiltR = -0.26;
      break;
    case 'starry_eyes':
      pose.face.eyeOverlay = 'star_eyes';
      pose.eyeScaleL = 1.32;
      pose.eyeScaleR = 1.32;
      pose.jawDrop = 0.65 + Math.abs(Math.sin(t * 8)) * 0.3;
      pose.mouthWide = 0.34;
      pose.face.browLiftL = 0.82;
      pose.face.browLiftR = 0.82;
      pose.face.cheekBlush = 0.82;
      pose.cheekPuff = 0.65;
      break;
    case 'side_eye':
      pose.face.eyeOverlay = 'side_glare';
      pose.eyeScaleL = 0.74;
      pose.eyeScaleR = 0.74;
      pose.eyeGazeX = partnerDir * 1.0;
      pose.mouthSkew = -0.9;
      pose.mouthWide = -0.2;
      pose.face.browLiftL = -0.42;
      pose.face.browLiftR = 0.66;
      pose.face.browTiltL = 0.34;
      pose.face.browTiltR = -0.3;
      break;
    case 'mischievous':
    default:
      pose.eyeScaleL = 1.18;
      pose.eyeScaleR = 0.86;
      pose.mouthWide = 0.24 + (isSpeaker ? talkAmp * 0.22 : 0.1);
      pose.mouthSkew = 0.45;
      pose.face.browLiftL = 0.55 + Math.sin(t * 6) * 0.2;
      pose.face.browLiftR = -0.28;
      pose.face.browTiltL = -0.24;
      pose.face.browTiltR = 0.36;
      pose.face.cheekBlush = 0.5;
      pose.face.sparkle = 1.0;
      break;
  }

  // --- NON-SPEAKING LISTENER: BIG LIVELY REACTION, NEVER A STATUE! ---
  if (!isSpeaker) {
    const lt = t * 4.6 + phase;
    pose.rootY -= Math.abs(Math.sin(lt)) * 26;
    pose.hipSway += Math.sin(lt * 0.5) * 28;
    pose.headTilt += Math.sin(lt) * 0.18 - side * 0.08;
    pose.leftHandDy -= Math.abs(Math.sin(lt)) * 34;
    pose.rightHandDy -= Math.abs(Math.cos(lt)) * 34;
    if (expr === 'shocked' || expr === 'mindblown') {
      pose.rootX += side * 26;
      pose.rootY -= 24 + Math.abs(Math.sin(t * 12)) * 22;
      pose.leftHandDy -= 56;
      pose.rightHandDy -= 56;
      pose.leftHandDx -= 36;
      pose.rightHandDx += 36;
    } else if (expr === 'rofl') {
      pose.rootY -= Math.abs(Math.sin(t * 13)) * 56;
      pose.headTilt += Math.sin(t * 13) * 0.28;
      pose.hipSway += Math.sin(t * 6.5) * 48;
      pose.leftHandDy -= Math.abs(Math.sin(t * 13)) * 52;
      pose.rightHandDy -= Math.abs(Math.cos(t * 13)) * 52;
    } else if (expr === 'angry_roast') {
      pose.rootX += Math.sin(t * 26) * 14;
      pose.leftHandDx -= 30;
      pose.rightHandDx += 30;
    } else if (expr === 'dramatic_cry') {
      pose.rootY += 22 + Math.sin(t * 12) * 16;
      pose.headDy += 20;
    }
    return pose;
  }

  // --- ACTIVE SPEAKER: UNMISTAKABLE, WILD, FUNNY DESI BODY ACTION ---
  pose.rootY -= talkAmp * 46;
  pose.rootSY += talkAmp * 0.12;
  pose.rootSX -= talkAmp * 0.07;
  pose.headDy -= talkAmp * 26;
  pose.headTilt += Math.sin(t * 9.5) * (0.14 + talkAmp * 0.12);
  pose.chestBreath += talkAmp * 0.18;
  pose.hipSway += Math.sin(t * 5.8) * (36 + talkAmp * 26);
  pose.hemLag += Math.sin(t * 5.8 - 0.8) * 52;
  pose.leftHandDy -= Math.sin(t * 8.2) * (38 + talkAmp * 34);
  pose.leftHandDx -= Math.cos(t * 7.4) * (26 + talkAmp * 20);
  pose.rightHandDy -= Math.cos(t * 8.8) * (42 + talkAmp * 36);
  pose.rightHandDx += Math.sin(t * 7.9) * (26 + talkAmp * 20);

  const u = clamp01(t / Math.max(0.1, dur));
  const enter = clamp01(t / 0.44);
  const pop = easeOutBack(enter);

  switch (action) {
    case 'pop_in': {
      // Dramatic pop-in entrance + continuous proud strut & wavy swag bounce so it NEVER stops!
      const b = t * 7.2;
      pose.rootSX *= lerp(0.5, 1, pop);
      pose.rootSY *= lerp(0.4, 1, pop);
      pose.rootY += (1 - pop) * 180 - Math.abs(Math.sin(b)) * 42;
      pose.rootRot += (1 - enter) * side * 0.28 + Math.sin(b * 0.5) * 0.1;
      pose.hipSway += Math.sin(b * 0.5) * 44;
      pose.leftHandDy -= 30 + Math.abs(Math.sin(b)) * 48;
      pose.leftHandDx -= Math.cos(b) * 32;
      pose.rightHandDy -= 24 + Math.abs(Math.cos(b)) * 42;
      pose.rightHandDx += Math.sin(b) * 28;
      pose.headTilt += Math.sin(b * 0.5) * 0.2;
      pose.smearStrength = Math.max(0.18, 1 - t / 0.36);
      pose.smearDirY = 24;
      break;
    }
    case 'slide_in': {
      const slide = easeOutElastic(clamp01(t / 0.65));
      const b = t * 6.8;
      pose.rootX += (1 - slide) * side * 420 + Math.sin(b * 0.5) * 28;
      pose.rootY -= Math.abs(Math.sin(b)) * 38;
      pose.leftHandDy -= 28 + Math.sin(b) * 44;
      pose.rightHandDy -= 28 - Math.sin(b) * 44;
      pose.hemLag += (1 - enter) * -side * 58 + Math.sin(b * 0.5 - 0.6) * 40;
      pose.smearStrength = Math.max(0.12, 1 - t / 0.42);
      pose.smearDirX = -side * 36;
      break;
    }
    case 'scratch_head':
      pose.headTilt += Math.sin(t * 9.2) * 0.26;
      pose.headDx += Math.sin(t * 9.2) * 28;
      pose.rootY -= Math.abs(Math.sin(t * 6)) * 34;
      pose.rightHandDx = -42 + Math.sin(t * 17) * 34;
      pose.rightHandDy = -46 + Math.cos(t * 17) * 36;
      pose.leftHandDx = -24 + Math.sin(t * 5) * 24;
      pose.leftHandDy += Math.sin(t * 5) * 32;
      break;
    case 'victory_dance': {
      const beat = t * 10.6;
      pose.rootX += Math.sin(beat * 0.5) * 68;
      pose.rootY -= Math.abs(Math.sin(beat)) * 96;
      pose.rootRot += Math.sin(beat * 0.5) * 0.16;
      pose.hipSway += Math.sin(beat * 0.5) * 66;
      pose.hemLag += Math.sin(beat * 0.5 - 0.85) * 78;
      pose.headDx -= Math.sin(beat * 0.5) * 42;
      pose.headTilt -= Math.sin(beat * 0.5) * 0.28;
      pose.leftHandDy -= 46 + Math.sin(beat) * 68;
      pose.leftHandDx -= 34 + Math.cos(beat) * 34;
      pose.rightHandDy -= 46 - Math.sin(beat) * 68;
      pose.rightHandDx += 34 - Math.cos(beat) * 34;
      pose.smearStrength = 0.42;
      pose.smearDirX = Math.cos(beat * 0.5) * 26;
      break;
    }
    case 'shock_jump': {
      const jt = clamp01((t % 1.35) / 0.56);
      const sp = springAt(t, 10, 0.5);
      const arc = Math.sin(jt * Math.PI);
      pose.rootY -= arc * 210;
      pose.rootX += side * sp * 42;
      pose.rootSY *= 1 + arc * 0.22;
      pose.rootSX *= 1 - arc * 0.15;
      pose.leftHandDy -= 40 + arc * 85;
      pose.leftHandDx -= 20 + arc * 48;
      pose.rightHandDy -= 40 + arc * 85;
      pose.rightHandDx += 20 + arc * 48;
      pose.headDy -= arc * 36;
      pose.smearStrength = arc * 0.72;
      pose.smearDirY = 38;
      break;
    }
    case 'lean_whisper': {
      const wave = 0.5 + 0.5 * Math.sin(t * 2.8);
      const lean = Math.max(0.45, wave);
      pose.rootX += -side * 90 * lean;
      pose.headDx += -side * 46 * lean;
      pose.headTilt += -side * 0.24 * lean;
      pose.rootRot += -side * 0.15 * lean;
      pose.leftHandDx += -side * 38 * lean;
      pose.leftHandDy -= Math.sin(t * 6.5) * 28;
      pose.rightHandDx += -side * 38 * lean;
      pose.rightHandDy -= Math.cos(t * 6.5) * 28;
      break;
    }
    case 'point_explain': {
      const beat = t * 6.8;
      pose.rootY -= Math.abs(Math.sin(beat)) * 46;
      pose.headDx += -side * 24 + Math.sin(beat) * 24;
      pose.headTilt += Math.sin(beat) * 0.2;
      pose.leftHandDx = -42 + Math.sin(beat * 1.4) * 58;
      pose.leftHandDy = -48 + Math.cos(beat * 1.4) * 52;
      pose.rightHandDx = 34 + Math.cos(beat * 1.2) * 38;
      pose.rightHandDy = -34 + Math.sin(beat * 1.2) * 40;
      pose.rootSX *= 1.07;
      pose.rootSY *= 1.07;
      break;
    }
    case 'roast_shake': {
      const k = Math.max(0.65, 1 - u * 0.25);
      pose.rootX += Math.sin(t * 26) * 28 * k;
      pose.rootY -= Math.abs(Math.sin(t * 9)) * 34;
      pose.headDx += Math.sin(t * 28) * 28 * k;
      pose.headTilt += Math.sin(t * 15) * 0.28 * k;
      pose.leftHandDx += Math.sin(t * 20) * 48 * k;
      pose.leftHandDy += Math.cos(t * 20) * 44 * k;
      pose.rightHandDx -= Math.sin(t * 20) * 48 * k;
      pose.rightHandDy -= Math.cos(t * 20) * 44 * k;
      pose.smearStrength = 0.52 * k;
      pose.smearDirX = Math.cos(t * 26) * 26;
      break;
    }
    case 'facepalm_tilt': {
      const p = 0.65 + 0.35 * Math.sin(t * 3.4);
      pose.rootY += 48 * p;
      pose.rootRot += side * 0.24 * p;
      pose.headDy += 30 * p;
      pose.headTilt += side * 0.28 * p + Math.sin(t * 9) * 0.08;
      pose.rightHandDx = -76 * p;
      pose.rightHandDy = -24 * p;
      pose.leftHandDy += 34 * p;
      break;
    }
    case 'spin_reveal': {
      const cycle = (t % 2.4) / 0.68;
      if (cycle <= 1) {
        const spin = easeOutBack(cycle);
        const c = Math.cos((1 - spin) * Math.PI * 2);
        pose.rootSX *= Math.abs(c) < 0.22 ? Math.sign(c || 1) * 0.22 : c;
        const arc = Math.sin(cycle * Math.PI);
        pose.rootY -= arc * 135;
        pose.leftHandDx -= arc * 48;
        pose.rightHandDx += arc * 48;
        pose.smearStrength = arc * 0.78;
        pose.smearDirX = Math.sin((1 - spin) * Math.PI * 2) * 42;
      } else {
        const b = t * 7.2;
        pose.rootY -= Math.abs(Math.sin(b)) * 42;
        pose.leftHandDy -= 36 + Math.sin(b) * 32;
        pose.rightHandDy -= 36 - Math.sin(b) * 32;
      }
      break;
    }
    case 'mic_drop': {
      const drop = 0.5 + 0.5 * Math.sin(t * 3.0);
      pose.rootY -= 44 * (1 - drop * 0.5);
      pose.headTilt += -side * 0.24 * drop;
      pose.leftHandDy += 68 * drop - 28 * (1 - drop);
      pose.leftHandDx += -32 * drop;
      pose.rightHandDy -= 38 * (1 - drop);
      break;
    }
    case 'bounce_talk':
    default: {
      const b = t * 7.4;
      pose.rootY -= Math.abs(Math.sin(b)) * 52;
      pose.hipSway += Math.sin(b * 0.5) * 46;
      pose.hemLag += Math.sin(b * 0.5 - 0.7) * 56;
      pose.headTilt += Math.sin(b * 0.5) * 0.22;
      pose.leftHandDy -= 20 + Math.abs(Math.sin(b)) * 54;
      pose.rightHandDy -= 20 + Math.abs(Math.cos(b)) * 54;
      break;
    }
  }

  return pose;
}

function gauss(dx: number, dy: number, r: number): number {
  const d2 = dx * dx + dy * dy;
  return Math.exp(-d2 / (2 * r * r));
}

/** Watertight elastic puppet-pin vertex deformation (zero tearing, zero broken hands!) */
function deformVertex(
  u: number,
  v: number,
  spec: PinSpec,
  pose: PuppetRigPose,
  cw: number,
  ch: number,
): [number, number] {
  let x = (u - 0.5) * cw;
  let y = (v - 1.0) * ch;

  // 1. Torso/hip/hem continuous S-curve sway
  const waistW = Math.sin(v * Math.PI);
  const hemW = Math.pow(v, 1.85);
  x += pose.hipSway * waistW + pose.hemLag * hemW;

  // 2. Chest inhale / laugh radial swell
  const dcx = u - spec.chest[0];
  const dcy = v - spec.chest[1];
  const cwgt = gauss(dcx, dcy, 0.22);
  x += dcx * cw * pose.chestBreath * cwgt;
  y += dcy * ch * pose.chestBreath * 0.75 * cwgt;

  // 3. Head pin translation + neck-centered smooth head tilt
  const dhx = u - spec.neckCenter[0];
  const dhy = v - spec.neckCenter[1];
  const headMask = clamp01((spec.neckCenter[1] + 0.08 - v) / 0.26);
  const headRadial = gauss(u - spec.headCenter[0], v - spec.headCenter[1], 0.29);
  const hw = Math.max(headMask * 0.9, headRadial);
  if (hw > 0.005) {
    const ang = pose.headTilt * hw;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const rx = dhx * cw;
    const ry = dhy * ch;
    x += rx * (cosA - 1) - ry * sinA + pose.headDx * hw;
    y += rx * sinA + ry * (cosA - 1) + pose.headDy * hw;
  }

  // 4. Big Elastic Left Hand / Arm swing (100% attached!)
  const lw = gauss(u - spec.leftHand[0], v - spec.leftHand[1], 0.19);
  x += pose.leftHandDx * lw;
  y += pose.leftHandDy * lw;

  // 5. Big Elastic Right Hand / Arm swing (100% attached!)
  const rw = gauss(u - spec.rightHand[0], v - spec.rightHand[1], 0.19);
  x += pose.rightHandDx * rw;
  y += pose.rightHandDy * rw;

  // 6. HIGH-VISIBILITY Real Painted Facial Mesh Deformation!
  const eyeR = spec.hasGlasses ? 0.068 : 0.082;
  const lew = gauss(u - spec.leftEye[0], v - spec.leftEye[1], eyeR);
  const rew = gauss(u - spec.rightEye[0], v - spec.rightEye[1], eyeR);
  if (lew > 0.01) {
    x += (u - spec.leftEye[0]) * cw * (pose.eyeScaleL - 1) * lew + pose.eyeGazeX * 14 * lew;
    y += (v - spec.leftEye[1]) * ch * (pose.eyeScaleL - 1) * lew + pose.eyeGazeY * 11 * lew;
  }
  if (rew > 0.01) {
    x += (u - spec.rightEye[0]) * cw * (pose.eyeScaleR - 1) * rew + pose.eyeGazeX * 14 * rew;
    y += (v - spec.rightEye[1]) * ch * (pose.eyeScaleR - 1) * rew + pose.eyeGazeY * 11 * rew;
  }

  // Real painted jaw / mouth / tongue elastic lip-sync bounce!
  const dmx = u - spec.mouthCenter[0];
  const dmy = v - spec.mouthCenter[1];
  const mwgt = gauss(dmx, dmy, 0.11);
  if (mwgt > 0.01) {
    const lowerBias = clamp01((dmy + 0.05) / 0.095);
    y += pose.jawDrop * 48 * lowerBias * mwgt;
    x += dmx * cw * pose.mouthWide * mwgt + pose.mouthSkew * 24 * lowerBias * mwgt;
  }

  // Elastic cheek puff on laugh / shout / blush
  if (Math.abs(pose.cheekPuff) > 0.01) {
    const chL = gauss(u - (spec.leftEye[0] - 0.02), v - (spec.mouthCenter[1] - 0.02), 0.085);
    const chR = gauss(u - (spec.rightEye[0] + 0.04), v - (spec.mouthCenter[1] - 0.02), 0.085);
    x -= pose.cheekPuff * 22 * chL;
    x += pose.cheekPuff * 22 * chR;
  }

  return [x, y];
}

const scaledSourceCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

function getScaledSource(img: HTMLImageElement): HTMLCanvasElement {
  const cached = scaledSourceCache.get(img);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = Math.round((img.naturalHeight / img.naturalWidth) * 560);
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  scaledSourceCache.set(img, c);
  return c;
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  sx0: number, sy0: number,
  sx1: number, sy1: number,
  sx2: number, sy2: number,
  dx0: number, dy0: number,
  dx1: number, dy1: number,
  dx2: number, dy2: number,
) {
  const denom = sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1);
  if (Math.abs(denom) < 1e-4) return;

  const cx = (dx0 + dx1 + dx2) / 3;
  const cy = (dy0 + dy1 + dy2) / 3;
  const grow = (x: number, y: number): [number, number] => {
    const vx = x - cx;
    const vy = y - cy;
    const len = Math.hypot(vx, vy) || 1;
    return [x + (vx / len) * 0.9, y + (vy / len) * 0.9];
  };
  const [px0, py0] = grow(dx0, dy0);
  const [px1, py1] = grow(dx1, dy1);
  const [px2, py2] = grow(dx2, dy2);

  const a = (dx0 * (sy1 - sy2) + dx1 * (sy2 - sy0) + dx2 * (sy0 - sy1)) / denom;
  const b = (dy0 * (sy1 - sy2) + dy1 * (sy2 - sy0) + dy2 * (sy0 - sy1)) / denom;
  const c = (dx0 * (sx2 - sx1) + dx1 * (sx0 - sx2) + dx2 * (sx1 - sx0)) / denom;
  const d = (dy0 * (sx2 - sx1) + dy1 * (sx0 - sx2) + dy2 * (sx1 - sx0)) / denom;
  const e = (dx0 * (sx1 * sy2 - sx2 * sy1) + dx1 * (sx2 * sy0 - sx0 * sy2) + dx2 * (sx0 * sy1 - sx1 * sy0)) / denom;
  const f = (dy0 * (sx1 * sy2 - sx2 * sy1) + dy1 * (sx2 * sy0 - sx0 * sy2) + dy2 * (sx0 * sy1 - sx1 * sy0)) / denom;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(px0, py0);
  ctx.lineTo(px1, py1);
  ctx.lineTo(px2, py2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/** Fast, silky-smooth 10x12 watertight textured triangle grid warp */
function drawMeshPuppet(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  spec: PinSpec,
  pose: PuppetRigPose,
  cw: number,
  ch: number,
) {
  const src = getScaledSource(img);
  const cols = 10;
  const rows = 12;
  const iw = src.width;
  const ih = src.height;

  const verts: Array<Array<[number, number]>> = [];
  for (let r = 0; r <= rows; r++) {
    const rowArr: Array<[number, number]> = [];
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      rowArr.push(deformVertex(u, v, spec, pose, cw, ch));
    }
    verts.push(rowArr);
  }

  for (let r = 0; r < rows; r++) {
    const v0 = (r / rows) * ih;
    const v1 = ((r + 1) / rows) * ih;
    for (let c = 0; c < cols; c++) {
      const u0 = (c / cols) * iw;
      const u1 = ((c + 1) / cols) * iw;
      const p00 = verts[r][c];
      const p10 = verts[r][c + 1];
      const p01 = verts[r + 1][c];
      const p11 = verts[r + 1][c + 1];

      drawTexturedTriangle(ctx, src, u0, v0, u1, v0, u0, v1, p00[0], p00[1], p10[0], p10[1], p01[0], p01[1]);
      drawTexturedTriangle(ctx, src, u1, v0, u1, v1, u0, v1, p10[0], p10[1], p11[0], p11[1], p01[0], p01[1]);
    }
  }
}

/** Bold, hilarious, comic expression accents drawn cleanly over the deformed real painted face */
function drawExpressiveFaceAccents(
  ctx: CanvasRenderingContext2D,
  spec: PinSpec,
  pose: PuppetRigPose,
  cw: number,
  ch: number,
  t: number,
) {
  const face = pose.face;
  const pt = (u: number, v: number) => deformVertex(u, v, spec, pose, cw, ch);

  const lEye = pt(spec.leftEye[0], spec.leftEye[1]);
  const rEye = pt(spec.rightEye[0], spec.rightEye[1]);
  const lBrow = pt(spec.browL[0], spec.browL[1]);
  const rBrow = pt(spec.browR[0], spec.browR[1]);
  const rx = spec.eyeRad[0] * cw;
  const ry = spec.eyeRad[1] * ch;

  // 1. Vivid blush / fiery anger heat / sad gloom
  if (face.cheekBlush > 0.14) {
    [lEye, rEye].forEach(([ex, ey], i) => {
      const cx = ex + (i === 0 ? -20 : 22);
      const cy = ey + ry * 1.7;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
      g.addColorStop(0, `rgba(255, 64, 114, ${face.cheekBlush * 0.44})`);
      g.addColorStop(1, 'rgba(255, 64, 114, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 38, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (face.cheekHeat > 0.1) {
    const mx = (lEye[0] + rEye[0]) / 2;
    const my = (lEye[1] + rEye[1]) / 2;
    const g = ctx.createRadialGradient(mx, my, 12, mx, my, cw * 0.28);
    g.addColorStop(0, `rgba(239, 35, 60, ${face.cheekHeat * 0.48})`);
    g.addColorStop(1, 'rgba(239, 35, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, cw * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  if (face.gloom > 0.14) {
    const mx = (lBrow[0] + rBrow[0]) / 2;
    const my = (lBrow[1] + rBrow[1]) / 2;
    ctx.save();
    ctx.strokeStyle = `rgba(30, 58, 138, ${face.gloom * 0.72})`;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(mx + i * 18, my - 22);
      ctx.lineTo(mx + i * 18, my + 28);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. High-visibility animated eyes & comic modes
  const drawEyeFx = (center: [number, number], isRight: boolean) => {
    const [ex, ey] = center;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(spec.headTiltRad + pose.headTilt * 0.8);

    const lidScale = spec.hasGlasses ? 0.86 : 0.96;
    const drawSkinLid = () => {
      const grad = ctx.createRadialGradient(0, -ry * 0.2, 4, 0, 0, rx * lidScale * 1.15);
      grad.addColorStop(0, spec.skinMid);
      grad.addColorStop(1, spec.skinShade);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * lidScale, ry * lidScale, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    if (face.eyeOverlay === 'happy_squint' || (face.eyeOverlay === 'wink_r' && isRight)) {
      drawSkinLid();
      ctx.strokeStyle = spec.outline;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, ry * 0.32, rx * 0.78, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (face.eyeOverlay === 'cry_wince') {
      drawSkinLid();
      ctx.strokeStyle = spec.outline;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (!isRight) {
        ctx.moveTo(-rx * 0.68, -ry * 0.44);
        ctx.lineTo(rx * 0.56, 0);
        ctx.lineTo(-rx * 0.68, ry * 0.44);
      } else {
        ctx.moveTo(rx * 0.68, -ry * 0.44);
        ctx.lineTo(-rx * 0.56, 0);
        ctx.lineTo(rx * 0.68, ry * 0.44);
      }
      ctx.stroke();
    } else if (face.eyeOverlay === 'shock_pop') {
      // Hilarious cartoon white pop-out eyes with vibrating tiny pupils!
      ctx.fillStyle = '#FFFDF5';
      ctx.strokeStyle = spec.outline;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.12, ry * 1.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const px = Math.sin(t * 42 + (isRight ? 1.5 : 0)) * 5;
      const py = Math.cos(t * 36) * 4;
      ctx.fillStyle = '#140B06';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(5, rx * 0.24), 0, Math.PI * 2);
      ctx.fill();
    } else if (face.eyeOverlay === 'star_eyes') {
      ctx.save();
      ctx.rotate(t * 5 * (isRight ? -1 : 1));
      ctx.fillStyle = '#FFD166';
      ctx.strokeStyle = spec.outline;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? rx * 0.96 : rx * 0.4;
        const a = (i * Math.PI) / 5;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (face.eyeOverlay === 'spiral_eyes') {
      ctx.save();
      ctx.fillStyle = '#FFFDF5';
      ctx.strokeStyle = spec.outline;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.0, ry * 1.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.rotate(t * 11 * (isRight ? -1 : 1));
      ctx.strokeStyle = spec.outline;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      for (let i = 0; i < 22; i++) {
        const a = i * 0.56;
        const r = i * 1.2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.stroke();
      ctx.restore();
    } else if (face.eyeOverlay === 'fire_eyes') {
      const f = Math.sin(t * 26 + (isRight ? 1.5 : 0)) * 7;
      ctx.fillStyle = 'rgba(255, 190, 11, 0.92)';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.62, ry * 0.35);
      ctx.quadraticCurveTo(0, -ry * 1.55 + f, rx * 0.62, ry * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(239, 35, 60, 0.92)';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.34, ry * 0.35);
      ctx.quadraticCurveTo(0, -ry * 1.0 - f * 0.6, rx * 0.34, ry * 0.35);
      ctx.closePath();
      ctx.fill();
    } else if (face.eyeOverlay === 'side_glare') {
      ctx.fillStyle = spec.skinMid;
      ctx.beginPath();
      ctx.rect(-rx * 0.95, -ry * 0.95, rx * 1.9, ry * 0.62);
      ctx.fill();
      ctx.strokeStyle = spec.outline;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.85, -ry * 0.3);
      ctx.lineTo(rx * 0.85, -ry * 0.3);
      ctx.stroke();
    } else if (face.blink > 0.35) {
      drawSkinLid();
      ctx.strokeStyle = spec.outline;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.78, 2);
      ctx.quadraticCurveTo(0, 12 * face.blink, rx * 0.78, 2);
      ctx.stroke();
    } else if (face.sparkle > 0.4) {
      const glX = -rx * 0.28 + Math.sin(t * 3.8) * 3.5;
      const glY = -ry * 0.28 + Math.cos(t * 3.1) * 3;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(glX, glY, Math.max(4.5, rx * 0.28), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(glX + rx * 0.28, glY + ry * 0.26, Math.max(2.2, rx * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  drawEyeFx(lEye, false);
  drawEyeFx(rEye, true);

  // 3. Bold, always-animated Expressive Eyebrows dancing with every word & emotion!
  const drawBrow = (ptXY: [number, number], lift: number, tilt: number, isRight: boolean) => {
    ctx.save();
    ctx.translate(ptXY[0], ptXY[1] - lift * 26);
    ctx.rotate(spec.headTiltRad + pose.headTilt * 0.8 + tilt);
    ctx.strokeStyle = '#1B0E07';
    ctx.lineWidth = spec.hasGlasses ? 13 : 11;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.moveTo(-27, isRight ? -3 : 5);
    ctx.quadraticCurveTo(0, -14 - Math.max(0, lift) * 9, 27, isRight ? 5 : -3);
    ctx.stroke();
    ctx.restore();
  };
  drawBrow(lBrow, face.browLiftL, face.browTiltL, false);
  drawBrow(rBrow, face.browLiftR, face.browTiltR, true);
}

/**
 * Watertight, ultra-expressive, high-energy puppet renderer.
 * Preserves 100% of the exact uploaded PNGs with zero torn hands or broken edges!
 */
export function drawLiveArticulatedPuppet(
  ctx: CanvasRenderingContext2D,
  who: PuppetWho,
  img: HTMLImageElement,
  pose: PuppetRigPose,
  cw: number,
  ch: number,
  t: number,
): void {
  const spec = PIN_SPECS[who];

  if (pose.smearStrength > 0.08) {
    ctx.save();
    ctx.globalAlpha = pose.smearStrength * 0.3;
    ctx.translate(pose.smearDirX, pose.smearDirY);
    drawMeshPuppet(ctx, img, spec, pose, cw, ch);
    ctx.restore();
  }

  drawMeshPuppet(ctx, img, spec, pose, cw, ch);
  drawExpressiveFaceAccents(ctx, spec, pose, cw, ch, t);
}
