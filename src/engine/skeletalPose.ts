import type { ActionId, ExpressionId } from '../types.ts';
import { clamp01, easeInOutCubic, easeOutBack, easeOutElastic, lerp } from './math.ts';

export type PuppetWho = 'bantu' | 'babli';

export type HandPose =
  | 'open'
  | 'wave'
  | 'point'
  | 'thumbs_up'
  | 'peace'
  | 'fist'
  | 'palm_stop'
  | 'shrug'
  | 'hip'
  | 'whisper';

export type MouthShape =
  | 'grin'
  | 'laugh_wide'
  | 'talk_o'
  | 'talk_e'
  | 'smirk'
  | 'gasp'
  | 'angry_yell'
  | 'cry_wail'
  | 'closed_smile';

export type EyeMode =
  | 'normal'
  | 'happy_arc'
  | 'wink_r'
  | 'cry_squeeze'
  | 'shock_pin'
  | 'star'
  | 'spiral'
  | 'fire'
  | 'side_eye'
  | 'smug_half'
  | 'goofy_cross';

export interface LimbJoint {
  upper: number;
  lower: number;
  end: number;
}

export interface SkeletalFace {
  blink: number;
  eyeMode: EyeMode;
  eyeOpenL: number;
  eyeOpenR: number;
  eyeSizeL: number;
  eyeSizeR: number;
  pupilX: number;
  pupilY: number;
  faceShiftX: number;
  glassesPop: number;
  glassesTilt: number;
  sweatBead: number;
  cryTears: number;
  browLiftL: number;
  browLiftR: number;
  browTiltL: number;
  browTiltR: number;
  mouthShape: MouthShape;
  mouthOpen: number;
  tongueOut: number;
  mustacheBounce: number;
  mustacheCurl: number;
  cheekBlush: number;
  cheekHeat: number;
  cheekPuff: number;
  gloom: number;
  shadesDrop: number;
  nosePulse: number;
  lensGlint: number;
  winkHeart: number;
  laughSquint: number;
  angerVein: number;
  cheekLines: number;
  shockLines: number;
  browCrease: number;
  smileLift: number;
}

export interface SkeletalPose {
  rootX: number;
  rootY: number;
  scaleX: number;
  scaleY: number;
  facing: 1 | -1;
  hipX: number;
  hipY: number;
  hipRot: number;
  torsoRot: number;
  shoulderLift: number;
  headRot: number;
  headBob: number;
  headScale: number;
  earWiggle: number;
  bellyBounce: number;
  armL: LimbJoint;
  armR: LimbJoint;
  handL: HandPose;
  handR: HandPose;
  legL: LimbJoint;
  legR: LimbJoint;
  tasselSwing: number;
  skirtFlare: number;
  braidSwing: number;
  kalgiBounce: number;
  smearStrength: number;
  smearDirX: number;
  smearDirY: number;
  handArcs: boolean;
  musicNotes: boolean;
  steamEars: boolean;
  dustPuff: number;
  starBurst: number;
  face: SkeletalFace;
}

function lerpJoint(a: LimbJoint, b: LimbJoint, k: number): LimbJoint {
  return {
    upper: lerp(a.upper, b.upper, k),
    lower: lerp(a.lower, b.lower, k),
    end: lerp(a.end, b.end, k),
  };
}

/** Smoothly cycles between N poses with eased transitions so limbs glide fluidly instead of snapping! */
function smoothCyclePoses(t: number, beatDur: number, count: number): { a: number; b: number; blend: number } {
  const scaled = t / beatDur;
  const idx = Math.floor(scaled) % count;
  const next = (idx + 1) % count;
  const frac = scaled - Math.floor(scaled);
  // Hold cleanly for first 68% of each gesture so audience reads it clearly, then glide smoothly over last 32%!
  const glide = frac > 0.68 ? clamp01((frac - 0.68) / 0.32) : 0;
  const eased = glide * glide * (3 - 2 * glide);
  return { a: idx, b: next, blend: eased };
}

function computeBlink(t: number, offset: number): number {
  const period = 3.25;
  const p = (t + offset) % period;
  if (p < 0.13) return Math.sin((p / 0.13) * Math.PI);
  // Natural occasional double-blink for living cartoon warmth!
  const dblCycle = Math.floor((t + offset) / period) % 3 === 1;
  if (dblCycle && p > 0.22 && p < 0.34) return Math.sin(((p - 0.22) / 0.12) * Math.PI);
  return 0;
}

function rawEyeSaccadeTarget(step: number, offset: number): { x: number; y: number } {
  const hash = Math.sin(step * 127.1 + offset * 311.7) * 43758.5453;
  const frac = hash - Math.floor(hash);
  const fracY = ((Math.sin(step * 269.5 + offset * 183.3) * 43758.5453) % 1 + 1) % 1;
  // Bias toward partner/board, camera lens, and quick playful peeks
  if (frac < 0.3) return { x: 0, y: -0.05 };
  if (frac < 0.62) return { x: 0.42, y: (fracY - 0.5) * 0.26 };
  if (frac < 0.85) return { x: -0.35, y: (fracY - 0.5) * 0.24 };
  return { x: 0.22, y: -0.28 };
}

/** Smooth fast-glide eye saccades (~95ms cubic dart) so eyes feel alive without single-frame teleporting. */
function computeEyeSaccade(t: number, offset: number): { x: number; y: number } {
  const scaled = (t + offset) * 1.45;
  const step = Math.floor(scaled);
  const frac = scaled - step;
  const prev = rawEyeSaccadeTarget(step - 1, offset);
  const curr = rawEyeSaccadeTarget(step, offset);
  const glide = easeInOutCubic(clamp01(frac / 0.14));
  return {
    x: lerp(prev.x, curr.x, glide),
    y: lerp(prev.y, curr.y, glide),
  };
}

function solveFace(
  who: PuppetWho,
  expr: ExpressionId,
  action: ActionId,
  t: number,
  isSpeaker: boolean,
  talkAmp: number,
): SkeletalFace {
  // In single-speaker scenes look toward the explanation board / viewer gently with living eye darts!
  const boardDir = who === 'bantu' ? 0.36 : -0.36;
  const blink = computeBlink(t, who === 'bantu' ? 0.3 : 1.55);
  const saccade = computeEyeSaccade(t, who === 'bantu' ? 0.7 : 2.9);

  const syllPhase = Math.floor(t * 10.4 + (who === 'bantu' ? 0 : 1.7)) % 5;
  let talkMouth: MouthShape = 'closed_smile';
  if (isSpeaker && talkAmp > 0.12) {
    if (talkAmp > 0.7) talkMouth = 'laugh_wide';
    else if (syllPhase === 0) talkMouth = 'talk_o';
    else if (syllPhase === 1) talkMouth = 'talk_e';
    else if (syllPhase === 2) talkMouth = 'grin';
    else if (syllPhase === 3) talkMouth = 'talk_e';
    else talkMouth = 'talk_o';
  } else if (isSpeaker) {
    talkMouth = 'closed_smile';
  }

  const face: SkeletalFace = {
    blink,
    eyeMode: 'normal',
    eyeOpenL: 1.0,
    eyeOpenR: 1.0,
    eyeSizeL: 1.0,
    eyeSizeR: 1.0,
    pupilX: boardDir * 0.65 + saccade.x * 0.58 + Math.sin(t * 1.9 + (who === 'bantu' ? 0 : 1.6)) * 0.1,
    pupilY: saccade.y * 0.52 + Math.cos(t * 1.5) * 0.08,
    faceShiftX: who === 'bantu' ? 5.5 : -5.5,
    glassesPop: 0,
    glassesTilt: 0,
    sweatBead: 0,
    cryTears: 0,
    browLiftL: isSpeaker ? 0.24 + talkAmp * 0.52 : 0.1 + Math.sin(t * 2.8 + (who === 'bantu' ? 0 : 1.4)) * 0.1,
    browLiftR: isSpeaker ? 0.14 + talkAmp * 0.42 : 0.08 + Math.cos(t * 2.4) * 0.08,
    browTiltL: 0,
    browTiltR: 0,
    mouthShape: talkMouth,
    mouthOpen: isSpeaker ? clamp01(0.18 + talkAmp * 0.84) : 0.08,
    tongueOut: 0,
    mustacheBounce: isSpeaker ? talkAmp * 1.0 : 0.08 + Math.abs(Math.sin(t * 3.1)) * 0.08,
    mustacheCurl: isSpeaker ? 0.18 + talkAmp * 0.62 : 0.16,
    cheekBlush: 0.54,
    cheekHeat: 0,
    cheekPuff: isSpeaker ? talkAmp * 0.36 : 0,
    gloom: 0,
    shadesDrop: 0,
    nosePulse: isSpeaker ? talkAmp * 0.4 : 0,
    lensGlint: 0,
    winkHeart: 0,
    laughSquint: 0,
    angerVein: 0,
    cheekLines: 0,
    shockLines: 0,
    browCrease: 0,
    smileLift: 0,
  };

  // Keep Babli's glamorous cat-eye sunglasses stylishly perched on her forehead/upper brow
  // so her expressive eyes & emotions are ALWAYS 100% readable!
  if (who === 'babli' && (action === 'mic_drop' || expr === 'shy_smug' || expr === 'side_eye')) {
    const enterDrop = clamp01((t - 0.14) / 0.4);
    face.shadesDrop =
      action === 'mic_drop'
        ? 0.24
        : easeOutBack(enterDrop) * 0.14;
  }

  switch (expr) {
    case 'shocked': {
      const panicTremble = Math.sin(t * 32) * 0.08;
      const jawBounce = Math.abs(Math.sin(t * 14)) * 0.1;
      face.blink = 0;
      face.eyeMode = 'shock_pin';
      face.eyeOpenL = 1.14;
      face.eyeOpenR = 1.14;
      face.eyeSizeL = 1.14;
      face.eyeSizeR = 1.14;
      face.pupilX = Math.sin(t * 24) * 0.1;
      face.pupilY = Math.cos(t * 20) * 0.08;
      face.faceShiftX = Math.sin(t * 36) * 2.2;
      face.glassesPop = 0.44 + Math.abs(Math.sin(t * 11)) * 0.08;
      face.glassesTilt = panicTremble * 1.4;
      face.sweatBead = 1.0;
      face.shockLines = 1.0;
      face.browLiftL = 0.72;
      face.browLiftR = 0.72;
      face.browTiltL = -0.32 + panicTremble;
      face.browTiltR = 0.32 - panicTremble;
      face.mouthShape = 'gasp';
      face.mouthOpen = clamp01(0.9 + jawBounce);
      face.mustacheCurl = 0.85;
      face.mustacheBounce = 0.65 + Math.abs(Math.sin(t * 18)) * 0.3;
      face.nosePulse = 0.38;
      face.cheekPuff = 0.44;
      face.shadesDrop = 0;
      break;
    }
    case 'confused': {
      const twitch = Math.sin(t * 9.5) > 0.72 ? -0.14 : 0;
      face.eyeMode = 'normal';
      face.eyeOpenL = 1.12;
      face.eyeOpenR = 0.68 + twitch * 0.4;
      face.eyeSizeL = 1.12;
      face.eyeSizeR = 0.92;
      face.pupilX = boardDir * 0.55 + Math.sin(t * 3.8) * 0.22;
      face.pupilY = -0.3 + Math.cos(t * 3.2) * 0.12;
      face.glassesPop = 0.14;
      face.glassesTilt = 0.13 + Math.sin(t * 3.6) * 0.035;
      face.sweatBead = 0.92;
      face.browCrease = 0.85;
      face.browLiftL = 0.68 + Math.sin(t * 4.2) * 0.04;
      face.browLiftR = -0.38;
      face.browTiltL = -0.36;
      face.browTiltR = 0.4;
      face.mouthShape = isSpeaker && talkAmp > 0.2 ? 'talk_o' : 'smirk';
      face.mouthOpen = isSpeaker ? clamp01(0.28 + talkAmp * 0.54) : 0.18;
      face.tongueOut = 0;
      face.cheekPuff = 0.42;
      face.nosePulse = 0.22;
      break;
    }
    case 'rofl':
      face.eyeMode = 'happy_arc';
      face.glassesPop = 0.18 + Math.abs(Math.sin(t * 9)) * 0.12;
      face.glassesTilt = Math.sin(t * 7) * 0.08;
      face.browLiftL = 0.58;
      face.browLiftR = 0.58;
      face.mouthShape = 'laugh_wide';
      face.mouthOpen = 0.86 + Math.abs(Math.sin(t * 11)) * 0.14;
      face.tongueOut = 0.88;
      face.cheekBlush = 0.92;
      face.cheekLines = 0.9;
      face.cheekPuff = 0.64;
      face.smileLift = 1.0;
      face.mustacheCurl = 0.85;
      face.mustacheBounce = 0.6 + Math.abs(Math.sin(t * 12)) * 0.24;
      face.nosePulse = 0.28;
      face.laughSquint = 1.0;
      break;
    case 'eureka':
      face.eyeMode = 'normal';
      face.eyeOpenL = 1.1;
      face.eyeOpenR = 1.1;
      face.eyeSizeL = 1.09;
      face.eyeSizeR = 1.09;
      face.pupilX = boardDir * 0.38;
      face.pupilY = -0.24;
      face.glassesPop = 0.09;
      face.browLiftL = 0.62;
      face.browLiftR = 0.62;
      face.mouthShape = isSpeaker && talkAmp > 0.2 ? (syllPhase % 2 === 0 ? 'grin' : 'talk_e') : 'grin';
      face.mouthOpen = isSpeaker ? clamp01(0.38 + talkAmp * 0.52) : 0.5;
      face.tongueOut = 0;
      face.cheekBlush = 0.72;
      face.smileLift = 0.8;
      face.mustacheCurl = 0.76;
      face.lensGlint = 0.72;
      break;
    case 'angry_roast': {
      const rageShake = Math.sin(t * 38) * 0.05;
      face.eyeMode = 'fire';
      face.eyeOpenL = 0.94;
      face.eyeOpenR = 0.94;
      face.faceShiftX = (who === 'bantu' ? 7.5 : -7.5) + Math.sin(t * 34) * 1.8;
      face.glassesTilt = -0.1 + rageShake * 1.6;
      face.angerVein = 1.0;
      face.browCrease = 1.0;
      face.browLiftL = -0.45;
      face.browLiftR = -0.45;
      face.browTiltL = 0.45;
      face.browTiltR = -0.45;
      face.mouthShape = 'angry_yell';
      face.mouthOpen = isSpeaker ? clamp01(0.62 + talkAmp * 0.38) : 0.52 + Math.abs(Math.sin(t * 14)) * 0.16;
      face.tongueOut = 0;
      face.cheekHeat = 0.95;
      face.cheekPuff = 0.62;
      face.mustacheBounce = 0.64 + Math.abs(Math.sin(t * 18)) * 0.32;
      face.mustacheCurl = 0.95;
      face.nosePulse = 0.36;
      face.laughSquint = 0.38;
      break;
    }
    case 'shy_smug': {
      // Classic Bollywood cheeky eyebrow double-flick!
      const flickPhase = (t * 0.85) % 1;
      const browFlick =
        flickPhase > 0.12 && flickPhase < 0.34
          ? Math.abs(Math.sin(((flickPhase - 0.12) / 0.22) * Math.PI * 2)) * 0.24
          : 0;
      face.eyeMode = 'smug_half';
      face.glassesTilt = -0.08 + browFlick * 0.08;
      face.browLiftL = clamp01(0.5 + browFlick);
      face.browLiftR = -0.26;
      face.browTiltL = -0.18;
      face.browTiltR = 0.22;
      face.mouthShape = isSpeaker && talkAmp > 0.26 ? 'talk_e' : 'smirk';
      face.tongueOut = 0;
      face.cheekBlush = 0.84;
      face.cheekLines = 0.78;
      face.smileLift = 0.88;
      face.mustacheCurl = 0.92;
      face.nosePulse = 0.22;
      face.lensGlint = 1.0;
      face.winkHeart = who === 'babli' && action === 'wave_greet' ? 0.8 : 0;
      face.laughSquint = 0.58;
      break;
    }
    case 'mindblown':
      face.blink = 0;
      face.eyeMode = 'spiral';
      face.eyeSizeL = 1.12;
      face.eyeSizeR = 1.12;
      face.eyeOpenL = 1.1;
      face.eyeOpenR = 1.1;
      face.faceShiftX = 0;
      face.glassesPop = 0.44 + Math.abs(Math.sin(t * 7)) * 0.1;
      face.glassesTilt = Math.sin(t * 8) * 0.1;
      face.sweatBead = 0.9;
      face.shockLines = 0.95;
      face.browLiftL = 0.7;
      face.browLiftR = 0.7;
      face.mouthShape = 'gasp';
      face.mouthOpen = 0.9;
      face.tongueOut = 0;
      face.cheekHeat = 0.54;
      face.mustacheCurl = 0.86;
      face.nosePulse = 0.28;
      break;
    case 'dramatic_cry':
      face.eyeMode = 'cry_squeeze';
      face.cryTears = 1.0;
      face.sweatBead = 0.85;
      face.browCrease = 0.85;
      face.glassesTilt = 0.1 + Math.sin(t * 6) * 0.03;
      face.browLiftL = 0.48;
      face.browLiftR = 0.48;
      face.browTiltL = -0.4;
      face.browTiltR = 0.4;
      face.mouthShape = 'cry_wail';
      face.mouthOpen = 0.78 + Math.sin(t * 10) * 0.14;
      face.tongueOut = 0;
      face.gloom = 0.85;
      face.mustacheCurl = 0.05;
      face.laughSquint = 0.68;
      break;
    case 'scheming':
      face.eyeMode = 'smug_half';
      face.pupilX = boardDir + Math.sin(t * 2.2) * 0.28;
      face.faceShiftX = who === 'bantu' ? 7 : -7;
      face.browCrease = 0.55;
      face.browLiftL = -0.28;
      face.browLiftR = 0.58;
      face.browTiltL = 0.36;
      face.browTiltR = -0.22;
      face.mouthShape = isSpeaker && talkAmp > 0.28 ? 'talk_e' : 'smirk';
      face.tongueOut = 0;
      face.smileLift = 0.5;
      face.mustacheCurl = 0.86;
      face.lensGlint = 0.95;
      break;
    case 'starry_eyes':
      face.eyeMode = 'star';
      face.eyeSizeL = 1.1;
      face.eyeSizeR = 1.1;
      face.browLiftL = 0.6;
      face.browLiftR = 0.6;
      face.mouthShape = isSpeaker && talkAmp > 0.22 ? 'laugh_wide' : 'grin';
      face.mouthOpen = isSpeaker ? clamp01(0.48 + talkAmp * 0.44) : 0.62;
      face.tongueOut = 0;
      face.cheekBlush = 0.86;
      face.cheekLines = 0.75;
      face.smileLift = 0.95;
      face.laughSquint = 0.65;
      break;
    case 'side_eye': {
      const dart = Math.sin(t * 2.8) > 0.45 ? 0.92 : 0.72;
      face.eyeMode = 'side_eye';
      face.pupilX = who === 'bantu' ? dart : -dart;
      face.pupilY = Math.sin(t * 3.1) * 0.08;
      face.faceShiftX = who === 'bantu' ? 8.5 : -8.5;
      face.glassesTilt = -0.12 + Math.sin(t * 5) * 0.03;
      face.sweatBead = 0.82;
      face.browCrease = 0.68;
      face.browLiftL = -0.32;
      face.browLiftR = 0.62 + (Math.sin(t * 6.4) > 0.65 ? 0.1 : 0);
      face.browTiltL = 0.34;
      face.browTiltR = -0.26;
      face.mouthShape = isSpeaker && talkAmp > 0.24 ? 'talk_o' : 'smirk';
      face.cheekPuff = 0.36;
      face.tongueOut = 0;
      face.lensGlint = 0.72;
      break;
    }
    case 'mischievous':
    default: {
      const winkBounce = Math.sin(t * 6.5) * 0.08;
      face.eyeMode = 'normal';
      face.eyeOpenL = 1.09;
      face.eyeOpenR = 0.84 + winkBounce;
      face.browLiftL = 0.58 + Math.abs(winkBounce);
      face.browLiftR = -0.22;
      face.browTiltL = -0.18;
      face.browTiltR = 0.24;
      face.tongueOut = 0;
      face.cheekBlush = 0.74;
      face.cheekLines = 0.42;
      face.smileLift = 0.72;
      face.mustacheCurl = 0.82;
      face.lensGlint = 0.68;
      face.laughSquint = 0.48;
      break;
    }
  }

  return face;
}

export type PoseEnergy = 'calm' | 'normal' | 'hyper';

/**
 * World-class 12-Principles Rajasthani cartoon acting solver:
 * - Full-body weight shifts, hip-to-torso contrapposto, knee bends & footwork,
 *   squash-and-stretch landings, and overlapping follow-through on wrists/tassels/lehenga.
 * - Big joyful hand-waving entrances on slide_in, pop_in, and wave_greet!
 * - Tuned by energy ('calm' | 'normal' | 'hyper') so motion stays big & readable, never jittery chaos.
 */
export function solveSkeletalPose(
  who: PuppetWho,
  action: ActionId,
  expr: ExpressionId,
  t: number,
  dur: number,
  isSpeaker: boolean,
  talkAmp: number,
  energy: PoseEnergy = 'normal',
  beatAge = 99,
): SkeletalPose {
  const facing: 1 | -1 = who === 'bantu' ? 1 : -1;
  const phase = who === 'bantu' ? 0 : 1.75;
  const isCalm = energy === 'calm';
  const isHyper = energy === 'hyper';
  // Peak dynamicity: bold anticipation + whip snap across all modes so characters burst with personality!
  const k = isCalm ? 0.64 : isHyper ? 1.56 : 1.24;
  const breath = Math.sin(t * (isCalm ? 2.8 : isHyper ? 6.2 : 4.4) + phase);
  const sway = Math.sin(t * (isCalm ? 2.1 : isHyper ? 5.2 : 3.6) + phase);
  const bouncePulse = Math.abs(Math.sin(t * (isCalm ? 3.0 : isHyper ? 8.0 : 5.6) + phase));
  // Anticipation dip (0..0.09s) -> explosive elastic rebound (0.09..0.44s) on every beat switch!
  const beatDip = beatAge >= 0 && beatAge < 0.09 ? Math.sin((beatAge / 0.09) * Math.PI) : 0;
  const beatHit = beatAge >= 0.09 && beatAge < 0.44 ? Math.sin(((beatAge - 0.09) / 0.35) * Math.PI) : 0;

  const rawFace = solveFace(who, expr, action, t, isSpeaker, talkAmp);
  const face: SkeletalFace =
    isHyper
      ? {
          ...rawFace,
          eyeSizeL: Math.min(1.12, rawFace.eyeSizeL * 1.04),
          eyeSizeR: Math.min(1.12, rawFace.eyeSizeR * 1.04),
          browLiftL: Math.max(-0.45, Math.min(0.72, rawFace.browLiftL * 1.08)),
          browLiftR: Math.max(-0.45, Math.min(0.72, rawFace.browLiftR * 1.08)),
          glassesPop: Math.min(0.52, rawFace.glassesPop),
          glassesTilt: Math.max(-0.14, Math.min(0.14, rawFace.glassesTilt)),
          mustacheBounce: Math.min(0.95, rawFace.mustacheBounce * 1.18),
          nosePulse: Math.min(0.42, rawFace.nosePulse * 1.15),
          cheekPuff: Math.min(0.85, rawFace.cheekPuff + 0.16),
          tongueOut: expr === 'rofl' ? rawFace.tongueOut : 0,
        }
      : {
          ...rawFace,
          eyeSizeL: lerp(1, rawFace.eyeSizeL, isCalm ? 0.5 : 0.9),
          eyeSizeR: lerp(1, rawFace.eyeSizeR, isCalm ? 0.5 : 0.9),
          browLiftL: Math.max(-0.45, Math.min(0.72, rawFace.browLiftL)),
          browLiftR: Math.max(-0.45, Math.min(0.72, rawFace.browLiftR)),
          glassesPop: Math.min(0.52, rawFace.glassesPop),
          glassesTilt: Math.max(-0.14, Math.min(0.14, rawFace.glassesTilt)),
          mustacheCurl: rawFace.mustacheCurl * (isCalm ? 0.68 : 1.0),
          nosePulse: Math.min(0.38, rawFace.nosePulse * (isCalm ? 0.55 : 0.9)),
          tongueOut: expr === 'rofl' ? rawFace.tongueOut : 0,
        };

  // Dynamic grounded base pose with lively knee bounce, hip sway, ear wiggle & belly jiggle!
  const baseKnee = bouncePulse * 0.36 * k;
  const roflJiggle = expr === 'rofl' ? Math.abs(Math.sin(t * 18)) * 20 : 0;
  const pose: SkeletalPose = {
    rootX: 0,
    rootY: 0,
    scaleX: 1,
    scaleY: 1,
    facing,
    hipX: sway * 28 * k,
    hipY: breath * 9 * k - bouncePulse * 16 * k,
    hipRot: sway * 0.14 * k,
    torsoRot: -sway * 0.11 * k + Math.sin(t * 3.8 + phase) * 0.1 * k,
    shoulderLift: breath * 8.5 * k,
    headRot: Math.sin(t * 3.8 + phase - 0.45) * 0.15 * k,
    headBob: breath * -7.5 * k,
    headScale: 1,
    earWiggle:
      expr === 'rofl' || expr === 'shocked' || beatHit > 0.25
        ? Math.sin(t * 20) * 0.4
        : Math.sin(t * 6.8 + phase) * 0.18 * k,
    bellyBounce: bouncePulse * 16 * k + talkAmp * 13 * k + roflJiggle,
    armL: { upper: 0.68 + Math.sin(t * 3.9 + phase) * 0.36 * k, lower: -1.06 + Math.cos(t * 3.9 + phase) * 0.34 * k, end: 0.24 },
    armR: { upper: -0.68 - Math.cos(t * 3.7 + phase) * 0.36 * k, lower: 1.06 - Math.sin(t * 3.7 + phase) * 0.34 * k, end: -0.24 },
    handL: who === 'bantu' ? 'open' : 'hip',
    handR: who === 'bantu' ? 'open' : 'open',
    legL: { upper: 0.16 + baseKnee * 0.72, lower: -baseKnee, end: baseKnee * 0.35 },
    legR: { upper: -0.16 - baseKnee * 0.72, lower: baseKnee, end: -baseKnee * 0.35 },
    tasselSwing: Math.sin(t * 5.4 + phase - 0.6) * (0.28 + 0.46 * k),
    skirtFlare: Math.sin(t * 4.4 + phase - 0.5) * 32 * k,
    braidSwing: Math.sin(t * 4.4 + phase - 0.8) * (0.26 + 0.44 * k),
    kalgiBounce: Math.sin(t * 6.8 + phase) * 14 * k,
    smearStrength: 0,
    smearDirX: 0,
    smearDirY: 0,
    handArcs: false,
    musicNotes: isHyper && (action === 'victory_dance' || action === 'slide_in' || action === 'wave_greet'),
    steamEars: (isHyper || action === 'roast_shake') && expr === 'angry_roast',
    dustPuff: 0,
    starBurst: expr === 'eureka' || expr === 'starry_eyes' ? 0.55 + Math.abs(Math.sin(t * 7)) * 0.25 : 0,
    face,
  };

  // Reactive listener during `both` duet scenes — hilarious expression-matched acting with distinct Bantu vs Babli personality!
  if (!isSpeaker) {
    const lt = t * (isCalm ? 2.9 : isHyper ? 6.0 : 4.4) + phase;
    const lBounce = Math.abs(Math.sin(lt * 1.25));
    const reactK = Math.min(1.28, k);
    pose.hipX += Math.sin(lt * 0.9) * 24 * reactK;
    pose.hipRot = Math.sin(lt * 0.9) * 0.13 * reactK;
    pose.headRot += Math.sin(lt * 1.2) * 0.18 * reactK - facing * 0.16;
    pose.legL = { upper: 0.18 + lBounce * 0.24 * reactK, lower: -lBounce * 0.36 * reactK, end: 0 };
    pose.legR = { upper: -0.18 - lBounce * 0.24 * reactK, lower: lBounce * 0.36 * reactK, end: 0 };
    if (action === 'victory_dance') {
      const jg = Math.abs(Math.sin(t * 8.8 + phase));
      pose.rootY = -jg * (who === 'babli' ? 40 : 28);
      pose.hipY = -jg * 30 * reactK;
      pose.torsoRot += Math.sin(t * 7.2 + phase) * 0.2 * reactK;
      pose.headRot += Math.sin(t * 8.8 + phase) * 0.18 * reactK;
      pose.skirtFlare = 34 + jg * 38;
      pose.musicNotes = true;
      if (who === 'bantu') {
        pose.armL = { upper: 1.54 + Math.sin(t * 10) * 0.34, lower: -1.14 + Math.cos(t * 10) * 0.28, end: -0.26 };
        pose.armR = { upper: -1.54 - Math.sin(t * 10) * 0.34, lower: 1.14 - Math.cos(t * 10) * 0.28, end: 0.26 };
        pose.handL = 'shrug';
        pose.handR = expr === 'rofl' ? 'shrug' : 'thumbs_up';
      } else {
        pose.armL = { upper: 2.38 + Math.sin(t * 8.8) * 0.38, lower: -0.56, end: 0.32 };
        pose.armR = { upper: -0.92, lower: 1.62, end: -0.22 };
        pose.handL = 'peace';
        pose.handR = 'hip';
      }
      return pose;
    }
    if (who === 'babli') {
      pose.armL = { upper: 0.88, lower: -1.66, end: 0.24 };
      pose.handL = 'hip';
      pose.armR = { upper: -0.88 + Math.sin(lt) * 0.36 * reactK, lower: 1.28 + Math.cos(lt) * 0.28 * reactK, end: 0.24 + Math.sin(lt * 2) * 0.14 };
      pose.handR = expr === 'side_eye' ? 'palm_stop' : 'shrug';
    } else {
      pose.armL = { upper: 0.82 + Math.sin(lt) * 0.36 * reactK, lower: -1.26 + Math.cos(lt) * 0.28 * reactK, end: 0.24 + Math.sin(lt * 2) * 0.14 };
      pose.handL = 'shrug';
      pose.armR = { upper: -0.86, lower: 1.58, end: -0.22 };
      pose.handR = 'hip';
    }
    if (expr === 'shocked' || expr === 'mindblown') {
      const shudder = Math.sin(t * 28) * (isHyper ? 0.06 : 0.03);
      pose.rootX -= facing * 58 * reactK;
      pose.hipY -= Math.abs(Math.sin(t * 9.5)) * 22 * reactK;
      pose.torsoRot -= facing * 0.3 * reactK + shudder;
      pose.headRot += facing * 0.16 + shudder;
      pose.scaleY = 1.07;
      pose.scaleX = 0.94;
      pose.armL = { upper: 2.38, lower: -0.44, end: 0.26 };
      pose.armR = { upper: -2.38, lower: 0.44, end: -0.26 };
      pose.handL = 'open';
      pose.handR = 'open';
      pose.face.glassesPop = Math.min(0.48, Math.max(pose.face.glassesPop, 0.42));
      pose.earWiggle = Math.sin(t * 22) * 0.32;
    } else if (expr === 'rofl') {
      const chortle = Math.abs(Math.sin(t * 11.4));
      pose.hipY -= chortle * 38 * reactK;
      pose.torsoRot -= facing * 0.24 * reactK + Math.sin(t * 11.4) * 0.08;
      pose.headRot -= facing * 0.12 + Math.sin(t * 11.4 - 0.3) * 0.14;
      pose.bellyBounce += chortle * 22;
      pose.scaleY = 1 - chortle * 0.08;
      pose.scaleX = 1 + chortle * 0.07;
      if (who === 'bantu') {
        // Bantu holds his bouncing belly while laughing!
        pose.armL = { upper: 1.05, lower: -1.72, end: 0.12 };
        pose.armR = { upper: -1.05, lower: 1.72, end: -0.12 };
        pose.handL = 'open';
        pose.handR = 'open';
      } else {
        pose.armL = { upper: 1.18, lower: -1.82, end: 0.1 };
        pose.armR = { upper: -1.18, lower: 1.82, end: -0.1 };
        pose.handL = 'fist';
        pose.handR = 'fist';
      }
    } else if (expr === 'angry_roast') {
      pose.rootX -= facing * 34 * reactK;
      pose.torsoRot -= facing * 0.22 * reactK;
      pose.headRot -= facing * 0.08;
      if (facing === 1) {
        pose.armR = { upper: -2.08, lower: 1.66, end: 0.18 };
        pose.handR = 'palm_stop';
        pose.armL = { upper: 0.96, lower: -1.42, end: -0.18 };
        pose.handL = 'shrug';
      } else {
        pose.armL = { upper: 2.08, lower: -1.66, end: -0.18 };
        pose.handL = 'palm_stop';
        pose.armR = { upper: -0.96, lower: 1.42, end: 0.18 };
        pose.handR = 'shrug';
      }
    } else if (expr === 'eureka' || expr === 'starry_eyes') {
      const cheer = Math.abs(Math.sin(t * 7.8 + phase));
      pose.hipY -= cheer * 24 * reactK;
      pose.headRot += Math.sin(t * 7.8) * 0.12;
      pose.starBurst = Math.max(pose.starBurst, 0.42);
      if (facing === 1) {
        pose.armR = { upper: -2.18 + cheer * 0.22, lower: 0.42, end: 0.22 };
        pose.handR = 'thumbs_up';
      } else {
        pose.armL = { upper: 2.18 - cheer * 0.22, lower: -0.42, end: -0.22 };
        pose.handL = 'peace';
      }
    } else if (expr === 'confused') {
      pose.torsoRot += facing * 0.12 * reactK;
      pose.headRot += facing * 0.22 * reactK + Math.sin(t * 3.8) * 0.06;
      if (facing === 1) {
        pose.armR = { upper: -2.18, lower: 1.68 + Math.sin(t * 7) * 0.12, end: 0.12 };
        pose.handR = 'open';
      } else {
        pose.armL = { upper: 2.18, lower: -1.68 - Math.sin(t * 7) * 0.12, end: -0.12 };
        pose.handL = 'open';
      }
    } else if (expr === 'dramatic_cry') {
      pose.hipY += 8;
      pose.torsoRot += facing * 0.1;
      pose.headRot = Math.sin(t * 3.6) * 0.14;
      pose.armL = { upper: 1.06, lower: -1.04, end: -0.2 };
      pose.armR = { upper: -1.06, lower: 1.04, end: 0.2 };
      pose.handL = 'shrug';
      pose.handR = 'shrug';
    } else if (expr === 'side_eye' || expr === 'shy_smug' || expr === 'scheming' || expr === 'mischievous') {
      // Sassy knowing hip-pop & eyebrow-raise reaction!
      pose.hipX -= facing * 18 * reactK;
      pose.hipRot = facing * 0.12 * reactK;
      pose.torsoRot -= facing * 0.1 * reactK;
      pose.headRot = facing * 0.1 + Math.sin(t * 4.5 + phase) * 0.08;
      pose.face.browLiftL = Math.max(pose.face.browLiftL, 0.42);
      pose.face.browLiftR = Math.min(pose.face.browLiftR, -0.1);
    }
    return pose;
  }

  // Voice-locked speaking cadence + anticipation-and-elastic beat snap + 4th-wall punchline camera glance!
  const talkBeat = t * (isCalm ? 6.0 : isHyper ? 11.4 : 8.4);
  const sq = Math.sin(talkBeat) * (isCalm ? 0.04 : isHyper ? 0.12 : 0.085) * talkAmp;
  const voicePunch = Math.max(0, talkAmp - 0.46) / 0.54;
  pose.scaleY = Math.max(0.84, Math.min(1.18, pose.scaleY + sq - beatDip * 0.12 + beatHit * (isHyper ? 0.15 : isCalm ? 0.05 : 0.1)));
  // Volume-conserving squash & stretch so silhouettes stay solid and Disney-elastic!
  pose.scaleX = Math.max(0.84, Math.min(1.18, 1 / Math.sqrt(pose.scaleY)));
  pose.hipY += beatDip * 18 - talkAmp * (isCalm ? 11 : isHyper ? 34 : 24) - beatHit * (isHyper ? 32 : isCalm ? 10 : 22);
  pose.headBob -= talkAmp * (isCalm ? 7 : isHyper ? 20 : 14);
  pose.headScale = 1 + talkAmp * (isHyper ? 0.1 : 0.075) * Math.sin(talkBeat) + beatHit * 0.1;
  pose.shoulderLift -= talkAmp * (isCalm ? 5.5 : isHyper ? 16 : 11);
  // Subtle character contrast: Bantu's jolly belly laugh wobble vs Babli's sassy shoulder roll!
  const charTilt = who === 'bantu'
    ? Math.sin(talkBeat * 0.5) * 0.05 * talkAmp
    : Math.cos(talkBeat * 0.5) * 0.07 * talkAmp;
  pose.torsoRot += Math.sin(t * (isCalm ? 3.4 : isHyper ? 7.0 : 4.8)) * (0.08 + talkAmp * 0.15) * k + charTilt;
  // Classic expressive Desi head-waggle layered gently during animated speaking!
  const indianWaggle =
    isSpeaker && (expr === 'eureka' || expr === 'shy_smug' || expr === 'mischievous' || action === 'roast_shake' || action === 'point_explain')
      ? Math.sin(t * (isHyper ? 7.4 : 5.4) + phase) * (0.06 + talkAmp * 0.085)
      : 0;
  pose.headRot += Math.sin(talkBeat * 0.5 - 0.35) * (0.08 + talkAmp * 0.12) * k + indianWaggle;
  pose.tasselSwing += Math.sin(talkBeat * 0.5 - 0.5) * (0.24 + talkAmp * 0.42) * k;
  pose.braidSwing += Math.sin(talkBeat * 0.5 - 0.6) * (0.24 + talkAmp * 0.42) * k;
  pose.kalgiBounce += talkAmp * 18 * k + beatHit * 16;
  // Comedy "double-take toward audience" glance on punchline hits!
  if (beatHit > 0.25 && (expr === 'shy_smug' || expr === 'rofl' || expr === 'mischievous' || expr === 'shocked')) {
    pose.face.pupilX = lerp(pose.face.pupilX, 0, beatHit * 0.85);
    pose.face.faceShiftX = lerp(pose.face.faceShiftX, 0, beatHit * 0.7);
  }
  if ((voicePunch > 0.14 || beatHit > 0.3) && !isCalm) {
    pose.smearStrength = Math.max(pose.smearStrength, Math.max(voicePunch, beatHit) * (isHyper ? 0.38 : 0.2));
    pose.smearDirX += facing * 18 * Math.max(voicePunch, beatHit);
  }

  const u = clamp01(t / Math.max(0.1, dur));
  const enter = clamp01(t / 0.55);
  const pop = easeOutBack(enter);

  switch (action) {
    case 'pop_in': {
      const b = t * (isHyper ? 6.8 : 4.8);
      const settle = clamp01(1 - Math.max(0, t - 0.75) / 0.6);
      const squash = t > 0.36 && t < 0.76 ? Math.sin(((t - 0.36) / 0.4) * Math.PI) * 0.18 : 0;
      const waving = t < 1.95;
      const waveOsc = Math.sin(t * 15);
      const wristLag = Math.sin(t * 15 - 0.7);
      const knee = Math.abs(Math.sin(b)) * 0.42 * k + squash * 1.5;

      pose.scaleX *= lerp(0.72, 1, pop) + squash;
      pose.scaleY *= lerp(1.2, 1, pop) - squash * 0.92;
      pose.rootY += (1 - pop) * (isHyper ? 155 : 108);
      pose.hipY -= Math.abs(Math.sin(b)) * (28 * settle + 14) * k - squash * 42;
      pose.hipX += Math.sin(b * 0.5) * 24 * k;
      pose.hipRot = Math.sin(b * 0.5) * 0.1 * k;
      pose.torsoRot = -facing * 0.1 * (1 - settle * 0.4) + Math.sin(b * 0.5) * 0.11 * k;
      pose.headRot = Math.sin(b * 0.5 - 0.4) * 0.13 * k;
      pose.legL = { upper: 0.2 + knee * 0.55, lower: -knee, end: knee * 0.28 };
      pose.legR = { upper: -0.2 - knee * 0.55, lower: knee, end: -knee * 0.28 };

      if (facing === 1) {
        pose.armR = waving
          ? { upper: -2.35 + waveOsc * 0.2, lower: 0.52 + waveOsc * 0.52, end: wristLag * 0.42 }
          : { upper: -1.45 + Math.sin(b) * 0.28 * k, lower: 0.48 + Math.cos(b) * 0.26 * k, end: 0.18 };
        pose.handR = waving ? 'wave' : 'thumbs_up';
        pose.armL = { upper: 0.84, lower: -1.56, end: 0.2 };
        pose.handL = 'hip';
      } else {
        pose.armL = waving
          ? { upper: 2.35 - waveOsc * 0.2, lower: -0.52 - waveOsc * 0.52, end: -wristLag * 0.42 }
          : { upper: 1.45 - Math.sin(b) * 0.28 * k, lower: -0.48 - Math.cos(b) * 0.26 * k, end: -0.18 };
        pose.handL = waving ? 'wave' : 'peace';
        pose.armR = { upper: -0.84, lower: 1.56, end: -0.2 };
        pose.handR = 'hip';
      }
      pose.handArcs = waving;
      pose.skirtFlare += Math.abs(Math.sin(b)) * 26 * k;
      break;
    }
    case 'wave_greet': {
      // Energetic hop + big two-beat welcome hand wave + cheerful leg kick!
      const beat = t * (isHyper ? 7.2 : 5.4);
      const hop = Math.abs(Math.sin(beat));
      const waveOsc = Math.sin(t * 15);
      const wristLag = Math.sin(t * 15 - 0.75);
      const kick = Math.sin(beat * 0.5);
      const knee = hop * 0.38 * k;

      pose.rootY -= t < 1.8 ? hop * 24 : 0;
      pose.hipX = Math.sin(beat * 0.5) * 28 * k;
      pose.hipY = -hop * 24 * k;
      pose.hipRot = Math.sin(beat * 0.5) * 0.12 * k;
      pose.torsoRot = -facing * 0.12 + Math.sin(beat * 0.5) * 0.1 * k;
      pose.headRot = facing * 0.09 + Math.sin(beat * 0.5 - 0.4) * 0.12 * k;
      pose.legL = { upper: 0.2 + Math.max(0, kick) * 0.26 * k, lower: -knee, end: 0.14 };
      pose.legR = { upper: -0.2 - Math.max(0, -kick) * 0.26 * k, lower: knee, end: -0.14 };

      if (facing === 1) {
        pose.armR = { upper: -2.4 + waveOsc * 0.2, lower: 0.48 + waveOsc * 0.54, end: wristLag * 0.45 };
        pose.handR = 'wave';
        pose.armL = { upper: 0.96 + Math.sin(beat * 0.5) * 0.28, lower: -1.36, end: 0.2 };
        pose.handL = 'thumbs_up';
      } else {
        pose.armL = { upper: 2.4 - waveOsc * 0.2, lower: -0.48 - waveOsc * 0.54, end: -wristLag * 0.45 };
        pose.handL = 'wave';
        pose.armR = { upper: -0.96 - Math.sin(beat * 0.5) * 0.28, lower: 1.36, end: -0.2 };
        pose.handR = 'peace';
      }
      pose.handArcs = true;
      pose.musicNotes = t < 2.4;
      pose.skirtFlare += hop * 30 * k;
      break;
    }
    case 'slide_in': {
      // ICONIC DYNAMIC ENTRY! Sprints onstage, screeches to a leaning stop with landing squash, & BIG HAND WAVE!
      const slide = easeOutElastic(clamp01(t / 0.85));
      const strideFade = 1 - clamp01(t / 0.88);
      const stride = t < 0.88 ? Math.sin(t * 16.5) * strideFade : 0;
      const landSquash = t > 0.54 && t < 0.92 ? Math.sin(((t - 0.54) / 0.38) * Math.PI) * 0.18 : 0;
      const inWave = t < 2.35;
      const waveOsc = Math.sin(t * 15.2);
      const wristLag = Math.sin(t * 15.2 - 0.72);
      const bounceTalk = Math.abs(Math.sin(t * 5.2));

      pose.rootX = (1 - slide) * -facing * 410;
      pose.rootY -= t < 0.85 ? Math.abs(stride) * 18 : 0;
      pose.scaleY *= 1 - landSquash + (t < 0.35 ? 0.1 : 0);
      pose.scaleX *= 1 + landSquash - (t < 0.35 ? 0.08 : 0);
      pose.hipX += Math.sin(t * 4.2) * 20 * k;
      pose.hipY -= Math.abs(stride) * 32 + bounceTalk * 18 * k - landSquash * 38;
      pose.hipRot = Math.sin(t * 4.2) * 0.1 * k;
      pose.torsoRot =
        (1 - enter) * -facing * 0.3 +
        (inWave ? -facing * 0.13 + Math.sin(t * 5.4) * 0.09 : Math.sin(t * 3.8) * 0.11);
      pose.headRot = inWave ? facing * 0.09 + Math.sin(t * 6.2) * 0.11 : Math.sin(t * 3.8 - 0.4) * 0.1;

      const kneeL = Math.max(0, stride) * 0.6 + (inWave ? bounceTalk * 0.28 : 0.16);
      const kneeR = Math.max(0, -stride) * 0.6 + (inWave ? bounceTalk * 0.28 : 0.16);
      pose.legL = { upper: stride * 0.54 + 0.15, lower: -kneeL, end: stride * 0.24 };
      pose.legR = { upper: -stride * 0.54 - 0.15, lower: kneeR, end: -stride * 0.24 };

      if (who === 'bantu') {
        pose.armR = inWave
          ? { upper: -2.42 + waveOsc * 0.22, lower: 0.52 + waveOsc * 0.56, end: wristLag * 0.48 }
          : { upper: -1.48 + Math.sin(t * 5.6) * 0.38, lower: 0.42 + Math.cos(t * 5.6) * 0.32, end: Math.sin(t * 5.6) * 0.22 };
        pose.handR = inWave ? 'wave' : Math.sin(t * 2.4) > 0 ? 'point' : 'thumbs_up';
        pose.armL = { upper: 0.92 + Math.sin(t * 4.8) * 0.26, lower: -1.46 + Math.cos(t * 4.8) * 0.2, end: 0.22 };
        pose.handL = inWave ? 'hip' : 'thumbs_up';
      } else {
        pose.armL = inWave
          ? { upper: 2.42 - waveOsc * 0.22, lower: -0.52 - waveOsc * 0.56, end: -wristLag * 0.48 }
          : { upper: 1.48 - Math.sin(t * 5.6) * 0.38, lower: -0.42 - Math.cos(t * 5.6) * 0.32, end: -Math.sin(t * 5.6) * 0.22 };
        pose.handL = inWave ? 'wave' : Math.sin(t * 2.4) > 0 ? 'point' : 'peace';
        pose.armR = { upper: -0.92 - Math.sin(t * 4.8) * 0.26, lower: 1.46 - Math.cos(t * 4.8) * 0.2, end: -0.22 };
        pose.handR = 'hip';
      }
      pose.handArcs = inWave || talkAmp > 0.58;
      pose.skirtFlare += Math.abs(stride) * 44 + (inWave ? Math.sin(t * 8.2) * 22 : 16);
      pose.smearStrength = Math.max(pose.smearStrength, t < 0.46 ? (1 - t / 0.46) * 0.56 : 0);
      pose.smearDirX = -facing * 40;
      pose.dustPuff = t > 0.42 && t < 1.1 ? Math.sin(((t - 0.42) / 0.68) * Math.PI) : 0;
      pose.starBurst = t > 0.68 && t < 1.35 ? Math.sin(((t - 0.68) / 0.67) * Math.PI) : 0;
      pose.musicNotes = t < 2.45;
      break;
    }
    case 'victory_dance': {
      // Final Showdown Asymmetric Comedy Dance!
      // Bantu alternates dramatic chest-thump hero bounce -> comical humble shrug-kick;
      // Babli unleashes boss-mode victory hip-groove, finger-jab & sky-high lehenga twirl!
      const beat = t * (isHyper ? 9.4 : 7.0);
      const kick = Math.sin(beat * 0.5);
      const jump = Math.abs(Math.sin(beat));

      pose.rootY = -jump * (isHyper ? (who === 'babli' ? 56 : 44) : 28);
      pose.hipY = -jump * (isHyper ? 66 : 40);
      pose.hipX = Math.sin(beat * 0.5) * (who === 'babli' ? 46 : 36) * k;
      pose.hipRot = Math.sin(beat * 0.5) * 0.21 * k;
      pose.torsoRot = -Math.sin(beat * 0.5) * 0.24 * k + (who === 'bantu' ? 0.08 : -0.1);
      pose.headRot = Math.sin(beat * 0.5 - 0.38) * 0.22 * k;
      pose.scaleY += jump * 0.13 * k;
      pose.scaleX -= jump * 0.1 * k;

      // Smoothly glide between heroic chest-puff & goofy shrug-bhangra!
      const cyc = smoothCyclePoses(t, 1.35, 2);
      if (who === 'bantu') {
        const aL0 = { upper: 2.38 + Math.sin(beat) * 0.4 * k, lower: -0.62 + Math.cos(beat) * 0.32 * k, end: Math.sin(beat) * 0.3 };
        const aR0 = { upper: -2.38 - Math.sin(beat) * 0.4 * k, lower: 0.62 - Math.cos(beat) * 0.32 * k, end: -Math.sin(beat) * 0.3 };
        const aL1 = { upper: 1.56 + Math.sin(beat) * 0.32, lower: -1.16 + Math.cos(beat) * 0.28, end: -0.28 };
        const aR1 = { upper: -1.56 - Math.sin(beat) * 0.32, lower: 1.16 - Math.cos(beat) * 0.28, end: 0.28 };
        pose.armL = lerpJoint(cyc.a === 0 ? aL0 : aL1, cyc.b === 0 ? aL0 : aL1, cyc.blend);
        pose.armR = lerpJoint(cyc.a === 0 ? aR0 : aR1, cyc.b === 0 ? aR0 : aR1, cyc.blend);
        pose.handL = cyc.a === 0 ? 'thumbs_up' : 'shrug';
        pose.handR = cyc.a === 0 ? 'wave' : 'shrug';
      } else {
        const aL0 = { upper: 2.55 - Math.sin(beat) * 0.38 * k, lower: -0.46 + Math.cos(beat) * 0.32 * k, end: -Math.sin(beat) * 0.32 };
        const aR0 = { upper: -0.94, lower: 1.62, end: -0.22 };
        const aL1 = { upper: 2.68 + Math.sin(beat) * 0.42 * k, lower: -0.58 + Math.cos(beat) * 0.36 * k, end: Math.sin(beat) * 0.34 };
        const aR1 = { upper: -2.68 - Math.sin(beat) * 0.42 * k, lower: 0.58 - Math.cos(beat) * 0.36 * k, end: -Math.sin(beat) * 0.34 };
        pose.armL = lerpJoint(cyc.a === 0 ? aL0 : aL1, cyc.b === 0 ? aL0 : aL1, cyc.blend);
        pose.armR = lerpJoint(cyc.a === 0 ? aR0 : aR1, cyc.b === 0 ? aR0 : aR1, cyc.blend);
        pose.handL = cyc.a === 0 ? 'point' : 'peace';
        pose.handR = cyc.a === 0 ? 'hip' : 'wave';
      }

      pose.legL = {
        upper: (kick > 0 ? -0.74 * kick : 0.28 * -kick) * Math.min(1.24, k),
        lower: (kick > 0 ? 1.02 * kick : 0.22) * Math.min(1.24, k),
        end: kick * 0.28,
      };
      pose.legR = {
        upper: (kick < 0 ? 0.74 * kick : -0.28 * kick) * Math.min(1.24, k),
        lower: (kick < 0 ? -1.02 * kick : -0.22) * Math.min(1.24, k),
        end: kick * 0.28,
      };
      pose.handArcs = true;
      pose.skirtFlare = (38 + jump * 52) * Math.min(1.3, k);
      pose.smearStrength = Math.max(pose.smearStrength, jump * 0.38);
      pose.smearDirY = 22;
      pose.dustPuff = jump < 0.22 ? 0.65 : 0;
      pose.starBurst = jump > 0.75 ? 0.6 : 0;
      pose.musicNotes = true;
      break;
    }
    case 'scratch_head': {
      // Comical off-balance tilt + impatient foot tap + puzzled shrug!
      const s = t * (isHyper ? 8.4 : 5.8);
      pose.hipX = -facing * 32 * k;
      pose.hipRot = -facing * 0.13 * k;
      pose.torsoRot = facing * 0.16 * k;
      pose.headRot = facing * 0.24 * k + Math.sin(s * 0.5) * 0.1 * k;
      pose.legL = { upper: 0.26, lower: -0.36, end: Math.sin(t * 9) * 0.16 };
      pose.legR = { upper: -0.12, lower: 0.16, end: 0 };
      if (facing === 1) {
        pose.armR = { upper: -2.46, lower: 1.84 + Math.sin(s) * 0.22, end: Math.sin(s) * 0.18 };
        pose.handR = 'open';
        pose.armL = { upper: 0.98, lower: -1.16, end: -0.28 };
        pose.handL = 'shrug';
      } else {
        pose.armL = { upper: 2.46, lower: -1.84 - Math.sin(s) * 0.22, end: -Math.sin(s) * 0.18 };
        pose.handL = 'open';
        pose.armR = { upper: -0.98, lower: 1.16, end: 0.28 };
        pose.handR = 'shrug';
      }
      break;
    }
    case 'shock_jump': {
      // Deep anticipation crouch -> skyrocket jump with popped glasses -> pancake squash landing!
      const cycleT = t % 1.35;
      if (cycleT < 0.22) {
        const ant = cycleT / 0.22;
        pose.scaleY = 1 - ant * 0.2;
        pose.scaleX = 1 + ant * 0.18;
        pose.hipY = ant * 28;
        pose.legL = { upper: 0.38 * ant, lower: -0.68 * ant, end: 0 };
        pose.legR = { upper: -0.38 * ant, lower: 0.68 * ant, end: 0 };
        pose.armL = { upper: 0.7, lower: -1.25, end: 0 };
        pose.armR = { upper: -0.7, lower: 1.25, end: 0 };
      } else if (cycleT < 0.92) {
        const jt = clamp01((cycleT - 0.22) / 0.7);
        const arc = Math.sin(jt * Math.PI);
        const height = isHyper ? 164 : 96;
        pose.rootY = -arc * height;
        pose.scaleY = 1 + arc * (isHyper ? 0.18 : 0.11);
        pose.scaleX = 1 - arc * (isHyper ? 0.14 : 0.08);
        pose.torsoRot = -facing * 0.18 * arc;
        pose.armL = { upper: 2.34 * (0.65 + 0.35 * arc), lower: -0.42, end: 0.22 };
        pose.armR = { upper: -2.34 * (0.65 + 0.35 * arc), lower: 0.42, end: -0.22 };
        pose.handL = 'open';
        pose.handR = 'open';
        pose.legL = { upper: -0.44 * arc + 0.16, lower: 0.78 * arc, end: 0 };
        pose.legR = { upper: 0.44 * arc - 0.16, lower: -0.78 * arc, end: 0 };
        pose.face.glassesPop = Math.min(0.52, Math.max(pose.face.glassesPop, arc * 0.48));
        pose.earWiggle = arc * 0.32 * Math.sin(t * 18);
        pose.smearStrength = arc * (isHyper ? 0.56 : 0.3);
        pose.smearDirY = 34;
      } else {
        const land = Math.sin(((cycleT - 0.92) / 0.43) * Math.PI);
        pose.scaleY = 1 - land * 0.16;
        pose.scaleX = 1 + land * 0.15;
        pose.hipY = land * 22;
        pose.dustPuff = Math.max(pose.dustPuff, land * 0.95);
        pose.legL = { upper: 0.26 * land, lower: -0.46 * land, end: 0 };
        pose.legR = { upper: -0.26 * land, lower: 0.46 * land, end: 0 };
      }
      break;
    }
    case 'point_explain': {
      // Dynamic teacher lunge pointing diagonally up at the smart prop & explanation board!
      const b = t * (isHyper ? 6.6 : isCalm ? 3.5 : 5.2);
      const jab = Math.sin(b);
      const hop = Math.abs(Math.sin(b * 0.5));
      pose.rootX = facing * (32 * k + jab * 10 * k);
      pose.hipX = facing * 24 * k;
      pose.hipY -= hop * 18 * k;
      pose.hipRot = -facing * 0.12 * k;
      pose.torsoRot = facing * 0.2 * k + jab * 0.08 * k;
      pose.headRot = facing * 0.12 + Math.sin(b * 0.5 - 0.3) * 0.1 * k;
      pose.legL = { upper: facing === 1 ? -0.26 : 0.34, lower: facing === 1 ? 0.32 : -0.52, end: 0 };
      pose.legR = { upper: facing === 1 ? 0.34 : -0.26, lower: facing === 1 ? -0.52 : 0.32, end: 0 };
      if (facing === 1) {
        pose.armR = { upper: -1.94 + jab * 0.34 * k, lower: 0.24 + Math.cos(b) * 0.28 * k, end: jab * 0.24 };
        pose.handR = 'point';
        pose.armL = { upper: 0.92, lower: -1.58, end: 0.2 };
        pose.handL = 'hip';
      } else {
        pose.armL = { upper: 1.94 - jab * 0.34 * k, lower: -0.24 - Math.cos(b) * 0.28 * k, end: -jab * 0.24 };
        pose.handL = 'point';
        pose.armR = { upper: -0.92, lower: 1.58, end: -0.2 };
        pose.handR = 'hip';
      }
      pose.handArcs = !isCalm && (talkAmp > 0.48 || beatHit > 0.2);
      break;
    }
    case 'roast_shake': {
      // Aggressive forward comedy roast lunge + rapid double-jab + sassy hip slam!
      const rk = Math.max(0.85, 1 - u * 0.1) * k;
      const wag = t * (isHyper ? 10.6 : 7.4);
      const stepBounce = Math.abs(Math.sin(wag * 0.5));
      pose.rootX = facing * (36 * rk + Math.sin(wag * 0.5) * 10);
      pose.hipY -= stepBounce * (isHyper ? 28 : 16);
      pose.hipRot = Math.sin(wag * 0.5) * 0.12 * rk;
      pose.torsoRot = facing * 0.24 * rk + Math.sin(wag * 0.5) * 0.1 * rk;
      pose.headRot = Math.sin(wag * 0.5 - 0.35) * 0.14 * rk;
      pose.legL = { upper: 0.26, lower: -0.28 - stepBounce * 0.18, end: 0 };
      pose.legR = { upper: -0.26, lower: 0.28 + stepBounce * 0.18, end: 0 };
      if (facing === 1) {
        pose.armR = { upper: -1.74 + Math.sin(wag) * 0.32 * rk, lower: 0.34 + Math.cos(wag) * 0.32 * rk, end: Math.sin(wag - 0.5) * 0.26 };
        pose.handR = Math.sin(wag) > 0.2 ? 'point' : 'palm_stop';
        pose.armL = { upper: 0.9, lower: -1.62, end: 0.2 };
        pose.handL = 'hip';
      } else {
        pose.armL = { upper: 1.74 - Math.sin(wag) * 0.32 * rk, lower: -0.34 - Math.cos(wag) * 0.32 * rk, end: -Math.sin(wag - 0.5) * 0.26 };
        pose.handL = Math.sin(wag) > 0.2 ? 'point' : 'palm_stop';
        pose.armR = { upper: -0.9, lower: 1.62, end: -0.2 };
        pose.handR = 'hip';
      }
      pose.steamEars = expr === 'angry_roast';
      pose.dustPuff = Math.max(pose.dustPuff, isHyper && stepBounce < 0.25 ? 0.72 : 0);
      pose.handArcs = true;
      break;
    }
    case 'lean_whisper': {
      // Dramatic sneaky tiptoe gossip crouch!
      const w = 0.72 + 0.28 * Math.sin(t * 3.0);
      pose.rootX += Math.sin(t * 2.4) * 22;
      pose.hipX = facing * 22 * w;
      pose.hipY = 20 * w;
      pose.torsoRot = facing * 0.25 * w;
      pose.headRot = -facing * 0.14 * w;
      pose.legL = { upper: 0.3 * w, lower: -0.5 * w, end: 0.16 };
      pose.legR = { upper: -0.3 * w, lower: 0.5 * w, end: -0.16 };
      if (facing === 1) {
        pose.armR = { upper: -1.74, lower: 1.58, end: 0.12 };
        pose.handR = 'whisper';
        pose.armL = { upper: 0.86, lower: -0.98, end: -0.2 };
        pose.handL = 'palm_stop';
      } else {
        pose.armL = { upper: 1.74, lower: -1.58, end: -0.12 };
        pose.handL = 'whisper';
        pose.armR = { upper: -0.86, lower: 0.98, end: 0.2 };
        pose.handR = 'palm_stop';
      }
      break;
    }
    case 'facepalm_tilt': {
      // Theatrical comedy slump with buckling knees & helpless shrug!
      const p = 0.84 + 0.16 * Math.sin(t * 3.0);
      pose.scaleY = 0.91;
      pose.scaleX = 1.07;
      pose.hipY = 28 * p;
      pose.hipRot = -facing * 0.1 * p;
      pose.torsoRot = facing * 0.21 * p;
      pose.headRot = facing * 0.26 * p + Math.sin(t * 4.4) * 0.06;
      pose.legL = { upper: 0.28 * p, lower: -0.48 * p, end: 0 };
      pose.legR = { upper: -0.28 * p, lower: 0.48 * p, end: 0 };
      if (facing === 1) {
        pose.armR = { upper: -2.06 * p, lower: 1.56 * p, end: 0.18 };
        pose.handR = 'palm_stop';
        pose.armL = { upper: 1.12, lower: -0.62, end: -0.28 };
        pose.handL = 'shrug';
      } else {
        pose.armL = { upper: 2.06 * p, lower: -1.56 * p, end: -0.18 };
        pose.handL = 'palm_stop';
        pose.armR = { upper: -1.12, lower: 0.62, end: 0.28 };
        pose.handR = 'shrug';
      }
      break;
    }
    case 'spin_reveal': {
      const cycle = (t % 2.2) / 0.65;
      if (cycle <= 1) {
        const c = Math.cos(cycle * Math.PI * 2);
        pose.scaleX = Math.abs(c) < 0.24 ? Math.sign(c || 1) * 0.24 : c;
        pose.rootY = -Math.sin(cycle * Math.PI) * (isHyper ? 96 : 56);
        pose.armL = { upper: 2.05, lower: -0.35, end: 0 };
        pose.armR = { upper: -2.05, lower: 0.35, end: 0 };
        pose.skirtFlare = 46 * Math.sin(cycle * Math.PI);
        pose.smearStrength = 0.48 * Math.sin(cycle * Math.PI);
        pose.smearDirX = Math.sin(cycle * Math.PI * 2) * 28;
      } else {
        const hit = Math.sin(t * 5.4) * 0.14;
        pose.hipX = facing * 18;
        pose.torsoRot = -facing * 0.1;
        pose.armL = { upper: 1.82 + hit, lower: -0.52, end: 0.2 };
        pose.armR = { upper: -1.82 - hit, lower: 0.52, end: -0.2 };
        pose.handL = who === 'bantu' ? 'thumbs_up' : 'peace';
        pose.handR = who === 'bantu' ? 'thumbs_up' : 'peace';
        pose.starBurst = 0.85;
        pose.handArcs = true;
      }
      break;
    }
    case 'mic_drop': {
      const drop = clamp01(t / 0.56);
      pose.hipX = -facing * 20 * drop;
      pose.hipRot = facing * 0.1 * drop;
      pose.torsoRot = -facing * 0.18 * drop;
      pose.headRot = -facing * 0.14 * drop;
      pose.legL = { upper: 0.2, lower: -0.24, end: 0 };
      pose.legR = { upper: -0.16, lower: 0.18, end: 0 };
      if (facing === 1) {
        pose.armR = { upper: lerp(-1.95, -0.34, drop), lower: lerp(0.68, 0.08, drop), end: 0 };
        pose.handR = drop > 0.56 ? 'open' : 'fist';
        pose.armL = { upper: 0.9, lower: -1.62, end: 0.2 };
        pose.handL = 'hip';
      } else {
        pose.armL = { upper: lerp(1.95, 0.34, drop), lower: lerp(-0.68, -0.08, drop), end: 0 };
        pose.handL = drop > 0.56 ? 'open' : 'fist';
        pose.armR = { upper: -0.9, lower: 1.62, end: -0.2 };
        pose.handR = 'hip';
      }
      break;
    }
    case 'bounce_talk':
    default: {
      // Smoothly eased 4-beat storytelling choreography — readable, hilarious & zero hard snaps!
      const b = t * (isHyper ? 7.2 : isCalm ? 3.5 : 5.4);
      const cyc = smoothCyclePoses(t, 1.25, 4);
      const knee = Math.abs(Math.sin(b)) * (isHyper ? 0.44 : isCalm ? 0.18 : 0.34);
      const step = Math.sin(b * 0.5);

      pose.rootX += step * 22 * k;
      pose.hipX += step * 26 * k;
      pose.hipY -= Math.abs(Math.sin(b)) * (isHyper ? 32 : isCalm ? 9 : 20);
      pose.hipRot += step * 0.12 * k;
      pose.torsoRot += step * 0.15 * k;
      pose.headRot += Math.sin(b * 0.5 - 0.35) * 0.14 * k;
      pose.legL = { upper: 0.18 + knee * 0.52, lower: -knee, end: 0.12 };
      pose.legR = { upper: -0.18 - knee * 0.52, lower: knee, end: -0.12 };

      const getLead = (idx: number): { main: LimbJoint; off: LimbJoint; mh: HandPose; oh: HandPose } => {
        if (idx === 0) {
          return {
            main: { upper: -1.48 + Math.sin(b) * 0.34 * k, lower: 0.52 + Math.cos(b) * 0.3 * k, end: 0.22 },
            off: { upper: 1.28 - Math.sin(b) * 0.26 * k, lower: -0.74 + Math.cos(b) * 0.24 * k, end: -0.18 },
            mh: 'shrug',
            oh: 'open',
          };
        }
        if (idx === 1) {
          return {
            main: { upper: -1.66 + Math.sin(b) * 0.32 * k, lower: 0.32 + Math.cos(b) * 0.28 * k, end: 0.2 },
            off: { upper: 0.9, lower: -1.58, end: 0.2 },
            mh: 'point',
            oh: 'hip',
          };
        }
        if (idx === 2) {
          return {
            main: { upper: -1.44 + Math.sin(b) * 0.32 * k, lower: 0.66 + Math.cos(b) * 0.28 * k, end: 0.18 },
            off: { upper: 0.94 + Math.sin(b * 0.5) * 0.24 * k, lower: -1.24, end: 0.22 },
            mh: facing === 1 ? 'thumbs_up' : 'peace',
            oh: facing === 1 ? 'open' : 'hip',
          };
        }
        return {
          main: { upper: -1.78 + Math.sin(b) * 0.34 * k, lower: 0.58 + Math.cos(b) * 0.28 * k, end: 0.2 },
          off: { upper: 1.56 - Math.sin(b) * 0.3 * k, lower: -0.58 - Math.cos(b) * 0.26 * k, end: -0.2 },
          mh: 'open',
          oh: 'shrug',
        };
      };

      const gA = getLead(cyc.a);
      const gB = getLead(cyc.b);
      const mainJ = lerpJoint(gA.main, gB.main, cyc.blend);
      const offJ = lerpJoint(gA.off, gB.off, cyc.blend);

      if (facing === 1) {
        pose.armR = mainJ;
        pose.armL = offJ;
        pose.handR = gA.mh;
        pose.handL = gA.oh;
      } else {
        pose.armL = { upper: -mainJ.upper, lower: -mainJ.lower, end: -mainJ.end };
        pose.armR = { upper: -offJ.upper, lower: -offJ.lower, end: -offJ.end };
        pose.handL = gA.mh;
        pose.handR = gA.oh;
      }
      pose.handArcs = !isCalm && (talkAmp > 0.54 || beatHit > 0.2);
      pose.skirtFlare += Math.abs(Math.sin(b)) * 28 * k;
      break;
    }
  }

  // Subtle 2.5D head-turn parallax + expressive speaking wrist flicks so hands never feel stiff!
  if (isSpeaker && talkAmp > 0.08 && action !== 'mic_drop') {
    const wristPulse = Math.sin(t * (isHyper ? 12.5 : 8.6) + phase) * talkAmp * (isHyper ? 0.2 : 0.14);
    pose.armL.end = Math.max(-0.78, Math.min(0.78, pose.armL.end + wristPulse * 0.75));
    pose.armR.end = Math.max(-0.78, Math.min(0.78, pose.armR.end - wristPulse));
  }
  pose.face.faceShiftX = Math.max(-10.5, Math.min(10.5, pose.face.faceShiftX + (pose.torsoRot + pose.headRot) * 14));

  return pose;
}

function blendFace(a: SkeletalFace, b: SkeletalFace, k: number): SkeletalFace {
  const pick = k < 0.5 ? a : b;
  // Smooth micro-blink & mouth-squeeze curve around k=0.5 hides discrete eyeMode/mouthShape swaps completely!
  const midBell = Math.sin(k * Math.PI);
  const eyeSwapDip = a.eyeMode !== b.eyeMode ? midBell * midBell * 0.72 : 0;
  const mouthSwapDip = a.mouthShape !== b.mouthShape ? midBell * midBell * 0.42 : 0;
  return {
    blink: Math.min(1, lerp(a.blink, b.blink, k) + eyeSwapDip * 0.65),
    eyeMode: pick.eyeMode,
    eyeOpenL: Math.max(0.12, lerp(a.eyeOpenL, b.eyeOpenL, k) * (1 - eyeSwapDip)),
    eyeOpenR: Math.max(0.12, lerp(a.eyeOpenR, b.eyeOpenR, k) * (1 - eyeSwapDip)),
    eyeSizeL: lerp(a.eyeSizeL, b.eyeSizeL, k),
    eyeSizeR: lerp(a.eyeSizeR, b.eyeSizeR, k),
    pupilX: lerp(a.pupilX, b.pupilX, k),
    pupilY: lerp(a.pupilY, b.pupilY, k),
    faceShiftX: lerp(a.faceShiftX, b.faceShiftX, k),
    glassesPop: lerp(a.glassesPop, b.glassesPop, k),
    glassesTilt: lerp(a.glassesTilt, b.glassesTilt, k),
    sweatBead: lerp(a.sweatBead, b.sweatBead, k),
    cryTears: lerp(a.cryTears, b.cryTears, k),
    browLiftL: lerp(a.browLiftL, b.browLiftL, k),
    browLiftR: lerp(a.browLiftR, b.browLiftR, k),
    browTiltL: lerp(a.browTiltL, b.browTiltL, k),
    browTiltR: lerp(a.browTiltR, b.browTiltR, k),
    mouthShape: pick.mouthShape,
    mouthOpen: Math.max(0, lerp(a.mouthOpen, b.mouthOpen, k) * (1 - mouthSwapDip)),
    tongueOut: lerp(a.tongueOut, b.tongueOut, k),
    mustacheBounce: lerp(a.mustacheBounce, b.mustacheBounce, k),
    mustacheCurl: lerp(a.mustacheCurl, b.mustacheCurl, k),
    cheekBlush: lerp(a.cheekBlush, b.cheekBlush, k),
    cheekHeat: lerp(a.cheekHeat, b.cheekHeat, k),
    cheekPuff: lerp(a.cheekPuff, b.cheekPuff, k),
    gloom: lerp(a.gloom, b.gloom, k),
    shadesDrop: lerp(a.shadesDrop, b.shadesDrop, k),
    nosePulse: lerp(a.nosePulse, b.nosePulse, k),
    lensGlint: lerp(a.lensGlint, b.lensGlint, k),
    winkHeart: lerp(a.winkHeart, b.winkHeart, k),
    laughSquint: lerp(a.laughSquint, b.laughSquint, k),
    angerVein: lerp(a.angerVein, b.angerVein, k),
    cheekLines: lerp(a.cheekLines, b.cheekLines, k),
    shockLines: lerp(a.shockLines, b.shockLines, k),
    browCrease: lerp(a.browCrease, b.browCrease, k),
    smileLift: lerp(a.smileLift, b.smileLift, k),
  };
}

/** Smoothly cross-blends two full skeletal poses & facial expressions so beat/action changes glide like Pixar animation. */
export function blendSkeletalPose(from: SkeletalPose, to: SkeletalPose, rawT: number): SkeletalPose {
  const k = easeInOutCubic(clamp01(rawT));
  if (k <= 0.001) return from;
  if (k >= 0.999) return to;
  const pick = k < 0.5 ? from : to;
  return {
    rootX: lerp(from.rootX, to.rootX, k),
    rootY: lerp(from.rootY, to.rootY, k),
    scaleX: lerp(from.scaleX, to.scaleX, k),
    scaleY: lerp(from.scaleY, to.scaleY, k),
    facing: pick.facing,
    hipX: lerp(from.hipX, to.hipX, k),
    hipY: lerp(from.hipY, to.hipY, k),
    hipRot: lerp(from.hipRot, to.hipRot, k),
    torsoRot: lerp(from.torsoRot, to.torsoRot, k),
    shoulderLift: lerp(from.shoulderLift, to.shoulderLift, k),
    headRot: lerp(from.headRot, to.headRot, k),
    headBob: lerp(from.headBob, to.headBob, k),
    headScale: lerp(from.headScale, to.headScale, k),
    earWiggle: lerp(from.earWiggle, to.earWiggle, k),
    bellyBounce: lerp(from.bellyBounce, to.bellyBounce, k),
    armL: lerpJoint(from.armL, to.armL, k),
    armR: lerpJoint(from.armR, to.armR, k),
    handL: pick.handL,
    handR: pick.handR,
    legL: lerpJoint(from.legL, to.legL, k),
    legR: lerpJoint(from.legR, to.legR, k),
    tasselSwing: lerp(from.tasselSwing, to.tasselSwing, k),
    skirtFlare: lerp(from.skirtFlare, to.skirtFlare, k),
    braidSwing: lerp(from.braidSwing, to.braidSwing, k),
    kalgiBounce: lerp(from.kalgiBounce, to.kalgiBounce, k),
    smearStrength: lerp(from.smearStrength, to.smearStrength, k),
    smearDirX: lerp(from.smearDirX, to.smearDirX, k),
    smearDirY: lerp(from.smearDirY, to.smearDirY, k),
    handArcs: k > 0.35 ? to.handArcs : from.handArcs,
    musicNotes: k > 0.35 ? to.musicNotes : from.musicNotes,
    steamEars: k > 0.35 ? to.steamEars : from.steamEars,
    dustPuff: lerp(from.dustPuff, to.dustPuff, k),
    starBurst: lerp(from.starBurst, to.starBurst, k),
    face: blendFace(from.face, to.face, k),
  };
}
