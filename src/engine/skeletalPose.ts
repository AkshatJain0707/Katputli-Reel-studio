import type { ActionId, ExpressionId } from '../types.ts';
import { clamp01, easeOutBack, easeOutElastic, lerp } from './math.ts';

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
  face: SkeletalFace;
}

function computeBlink(t: number, offset: number): number {
  const period = 3.1;
  const p = (t + offset) % period;
  if (p < 0.14) return Math.sin((p / 0.14) * Math.PI);
  return 0;
}

function solveFace(
  who: PuppetWho,
  expr: ExpressionId,
  action: ActionId,
  t: number,
  isSpeaker: boolean,
  talkAmp: number,
): SkeletalFace {
  // In single-speaker scenes look toward the explanation board / viewer gently!
  const boardDir = who === 'bantu' ? 0.36 : -0.36;
  const blink = computeBlink(t, who === 'bantu' ? 0.3 : 1.55);

  const syllPhase = Math.floor(t * 7.8 + (who === 'bantu' ? 0 : 1.7)) % 4;
  let talkMouth: MouthShape = 'closed_smile';
  if (isSpeaker && talkAmp > 0.18) {
    if (talkAmp > 0.72) talkMouth = 'laugh_wide';
    else if (syllPhase === 0) talkMouth = 'talk_o';
    else if (syllPhase === 1) talkMouth = 'talk_e';
    else if (syllPhase === 2) talkMouth = 'grin';
    else talkMouth = 'talk_e';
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
    pupilX: boardDir + Math.sin(t * 1.4 + (who === 'bantu' ? 0 : 1.6)) * 0.12,
    pupilY: Math.cos(t * 1.2) * 0.08,
    browLiftL: isSpeaker ? 0.12 + talkAmp * 0.24 : 0.05,
    browLiftR: isSpeaker ? 0.08 + talkAmp * 0.2 : 0.05,
    browTiltL: 0,
    browTiltR: 0,
    mouthShape: talkMouth,
    mouthOpen: isSpeaker ? clamp01(0.14 + talkAmp * 0.76) : 0.08,
    tongueOut: 0,
    mustacheBounce: isSpeaker ? talkAmp * 0.65 : 0.05,
    mustacheCurl: isSpeaker ? talkAmp * 0.35 : 0.1,
    cheekBlush: 0.42,
    cheekHeat: 0,
    cheekPuff: 0,
    gloom: 0,
    shadesDrop: 0,
    nosePulse: isSpeaker ? talkAmp * 0.18 : 0,
  };

  // Smooth sunglasses swag drop for Babli on intro/swag/mic-drop moments!
  if (who === 'babli' && (action === 'mic_drop' || action === 'slide_in' || expr === 'shy_smug')) {
    const enterDrop = clamp01((t - 0.15) / 0.45);
    face.shadesDrop = action === 'mic_drop' ? 1 : easeOutBack(enterDrop) * (expr === 'shy_smug' ? 0.96 : 0.9);
    if (action === 'slide_in' && t > 2.0) {
      // Lift shades back up cleanly after the swag entrance so eyes show while explaining!
      face.shadesDrop = Math.max(0, 1 - (t - 2.0) / 0.45);
    }
  }

  switch (expr) {
    case 'shocked':
      face.blink = 0;
      face.eyeMode = 'shock_pin';
      face.eyeOpenL = 1.12;
      face.eyeOpenR = 1.12;
      face.eyeSizeL = 1.09;
      face.eyeSizeR = 1.09;
      face.pupilX = 0;
      face.pupilY = 0;
      face.browLiftL = 0.68;
      face.browLiftR = 0.68;
      face.browTiltL = -0.22;
      face.browTiltR = 0.22;
      face.mouthShape = 'gasp';
      face.mouthOpen = 0.85;
      face.mustacheCurl = 0.72;
      face.nosePulse = 0.25;
      break;
    case 'confused':
      face.eyeMode = 'goofy_cross';
      face.eyeOpenL = 1.08;
      face.eyeOpenR = 0.82;
      face.eyeSizeL = 1.04;
      face.eyeSizeR = 0.96;
      face.browLiftL = 0.56;
      face.browLiftR = -0.28;
      face.browTiltL = -0.26;
      face.browTiltR = 0.28;
      face.mouthShape = isSpeaker && talkAmp > 0.35 ? 'talk_o' : 'smirk';
      face.mouthOpen = isSpeaker ? clamp01(0.2 + talkAmp * 0.55) : 0.14;
      break;
    case 'rofl':
      face.eyeMode = 'happy_arc';
      face.browLiftL = 0.45;
      face.browLiftR = 0.45;
      face.mouthShape = 'laugh_wide';
      face.mouthOpen = 0.76 + Math.abs(Math.sin(t * 12)) * 0.16;
      face.tongueOut = 0.82;
      face.cheekBlush = 0.82;
      face.mustacheCurl = 0.62;
      face.nosePulse = 0.26;
      break;
    case 'eureka':
      face.eyeOpenL = 1.1;
      face.eyeOpenR = 1.1;
      face.eyeSizeL = 1.05;
      face.eyeSizeR = 1.05;
      face.pupilY = -0.28;
      face.browLiftL = 0.58;
      face.browLiftR = 0.58;
      face.mouthShape = isSpeaker && talkAmp > 0.25 ? (syllPhase % 2 === 0 ? 'grin' : 'talk_e') : 'grin';
      face.mouthOpen = isSpeaker ? clamp01(0.32 + talkAmp * 0.5) : 0.48;
      face.cheekBlush = 0.56;
      face.mustacheCurl = 0.55;
      break;
    case 'angry_roast':
      face.eyeMode = 'fire';
      face.eyeOpenL = 0.88;
      face.eyeOpenR = 0.88;
      face.browLiftL = -0.45;
      face.browLiftR = -0.45;
      face.browTiltL = 0.36;
      face.browTiltR = -0.36;
      face.mouthShape = isSpeaker && talkAmp > 0.22 ? 'angry_yell' : 'smirk';
      face.mouthOpen = isSpeaker ? clamp01(0.45 + talkAmp * 0.42) : 0.35;
      face.cheekHeat = 0.68;
      face.mustacheBounce = 0.4 + Math.abs(Math.sin(t * 16)) * 0.32;
      face.mustacheCurl = 0.8;
      break;
    case 'shy_smug': {
      const wink = Math.sin(t * 2.2) > 0.35;
      face.eyeMode = wink ? 'wink_r' : 'smug_half';
      face.browLiftL = 0.44 + Math.sin(t * 3.2) * 0.12;
      face.browLiftR = -0.2;
      face.mouthShape = isSpeaker && talkAmp > 0.36 ? 'talk_e' : 'smirk';
      face.cheekBlush = 0.68;
      face.mustacheCurl = 0.72;
      break;
    }
    case 'mindblown':
      face.blink = 0;
      face.eyeMode = 'spiral';
      face.eyeSizeL = 1.08;
      face.eyeSizeR = 1.08;
      face.eyeOpenL = 1.1;
      face.eyeOpenR = 1.1;
      face.browLiftL = 0.66;
      face.browLiftR = 0.66;
      face.mouthShape = 'gasp';
      face.mouthOpen = 0.82;
      face.cheekHeat = 0.4;
      face.mustacheCurl = 0.78;
      break;
    case 'dramatic_cry':
      face.eyeMode = 'cry_squeeze';
      face.browLiftL = 0.4;
      face.browLiftR = 0.4;
      face.browTiltL = -0.34;
      face.browTiltR = 0.34;
      face.mouthShape = 'cry_wail';
      face.mouthOpen = 0.64 + Math.sin(t * 10) * 0.12;
      face.gloom = 0.65;
      break;
    case 'scheming':
      face.eyeMode = 'smug_half';
      face.pupilX = boardDir + Math.sin(t * 2.2) * 0.35;
      face.browLiftL = -0.28;
      face.browLiftR = 0.48;
      face.browTiltL = 0.3;
      face.browTiltR = -0.18;
      face.mouthShape = isSpeaker && talkAmp > 0.38 ? 'talk_e' : 'smirk';
      face.mustacheCurl = 0.68;
      break;
    case 'starry_eyes':
      face.eyeMode = 'star';
      face.eyeSizeL = 1.06;
      face.eyeSizeR = 1.06;
      face.browLiftL = 0.52;
      face.browLiftR = 0.52;
      face.mouthShape = isSpeaker && talkAmp > 0.25 ? 'laugh_wide' : 'grin';
      face.mouthOpen = isSpeaker ? clamp01(0.42 + talkAmp * 0.42) : 0.55;
      face.cheekBlush = 0.68;
      break;
    case 'side_eye':
      face.eyeMode = 'side_eye';
      face.pupilX = who === 'bantu' ? 0.72 : -0.72;
      face.pupilY = 0;
      face.browLiftL = -0.24;
      face.browLiftR = 0.42;
      face.browTiltL = 0.2;
      face.browTiltR = -0.16;
      face.mouthShape = isSpeaker && talkAmp > 0.38 ? 'talk_o' : 'smirk';
      break;
    case 'mischievous':
    default:
      face.eyeOpenL = 1.04;
      face.eyeOpenR = 0.9;
      face.browLiftL = 0.38 + Math.sin(t * 3.0) * 0.1;
      face.browLiftR = -0.14;
      face.cheekBlush = 0.52;
      face.mustacheCurl = 0.52;
      break;
  }

  return face;
}

export type PoseEnergy = 'calm' | 'normal' | 'hyper';

/**
 * Natural, well-paced, Pixar/Disney-inspired Rajasthani cartoon acting solver:
 * - calm:   Grounded stance, gentle breath, poised single-hand gestures, natural blinks (zero chaos!)
 * - normal: Expressive comedian acting — planted feet, crisp intentional gestures, lively face & smooth follow-through
 * - hyper:  Controlled theatrical comedy peaks — big jumps, swag slides, dance bursts, ear steam & music notes!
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
): SkeletalPose {
  const facing: 1 | -1 = who === 'bantu' ? 1 : -1;
  const phase = who === 'bantu' ? 0 : 1.75;
  const isCalm = energy === 'calm';
  const isHyper = energy === 'hyper';
  // Tight, tasteful motion multiplier so normal NEVER feels chaotic!
  const k = isCalm ? 0.26 : isHyper ? 0.94 : 0.48;
  const breath = Math.sin(t * (isCalm ? 2.1 : isHyper ? 4.2 : 2.9) + phase);
  const sway = Math.sin(t * (isCalm ? 1.4 : isHyper ? 3.8 : 2.1) + phase);

  const rawFace = solveFace(who, expr, action, t, isSpeaker, talkAmp);
  const face: SkeletalFace =
    isHyper
      ? {
          ...rawFace,
          eyeSizeL: Math.min(1.12, rawFace.eyeSizeL * 1.04),
          eyeSizeR: Math.min(1.12, rawFace.eyeSizeR * 1.04),
          browLiftL: rawFace.browLiftL * 1.12,
          browLiftR: rawFace.browLiftR * 1.12,
          mustacheBounce: rawFace.mustacheBounce * 1.2,
          nosePulse: rawFace.nosePulse * 1.15,
        }
      : {
          ...rawFace,
          eyeSizeL: lerp(1, rawFace.eyeSizeL, isCalm ? 0.2 : 0.55),
          eyeSizeR: lerp(1, rawFace.eyeSizeR, isCalm ? 0.2 : 0.55),
          mustacheCurl: rawFace.mustacheCurl * (isCalm ? 0.35 : 0.65),
          nosePulse: rawFace.nosePulse * (isCalm ? 0.2 : 0.55),
          tongueOut: isCalm ? 0 : rawFace.tongueOut * 0.72,
        };

  // Grounded natural resting base pose (planted feet, warm relaxed arms!)
  const pose: SkeletalPose = {
    rootX: 0,
    rootY: 0,
    scaleX: 1,
    scaleY: 1,
    facing,
    hipX: sway * 7 * k,
    hipY: breath * 4 * k,
    hipRot: sway * 0.03 * k,
    torsoRot: Math.sin(t * 2.0 + phase) * 0.045 * k,
    shoulderLift: breath * 3.5 * k,
    headRot: Math.sin(t * 2.2 + phase) * 0.055 * k,
    headBob: breath * -3 * k,
    headScale: 1,
    armL: { upper: 0.36 + Math.sin(t * 2.4 + phase) * 0.1 * k, lower: -0.78 + Math.cos(t * 2.5 + phase) * 0.12 * k, end: 0.1 },
    armR: { upper: -0.36 - Math.cos(t * 2.2 + phase) * 0.1 * k, lower: 0.78 - Math.sin(t * 2.4 + phase) * 0.12 * k, end: -0.1 },
    handL: who === 'bantu' ? 'open' : 'hip',
    handR: who === 'bantu' ? 'open' : 'open',
    legL: { upper: 0.05, lower: 0.02, end: 0 },
    legR: { upper: -0.05, lower: -0.02, end: 0 },
    tasselSwing: Math.sin(t * 3.2 + phase - 0.6) * (0.08 + 0.2 * k),
    skirtFlare: Math.sin(t * 2.6 + phase - 0.5) * 9 * k,
    braidSwing: Math.sin(t * 2.6 + phase - 0.8) * (0.07 + 0.18 * k),
    kalgiBounce: Math.sin(t * 4.5 + phase) * 3.5 * k,
    smearStrength: 0,
    smearDirX: 0,
    smearDirY: 0,
    handArcs: false,
    musicNotes: isHyper && (action === 'victory_dance' || action === 'slide_in'),
    steamEars: isHyper && expr === 'angry_roast' && action === 'roast_shake',
    face,
  };

  // Reactive listener (only shown during `both` duet scenes!)
  if (!isSpeaker) {
    const lt = t * (isCalm ? 1.8 : isHyper ? 4.2 : 2.8) + phase;
    pose.hipX += Math.sin(lt * 0.5) * 7 * k;
    pose.headRot += Math.sin(lt * 0.8) * 0.08 * k - facing * 0.05;
    if (who === 'babli') {
      pose.armL = { upper: 0.58, lower: -1.42, end: 0.2 };
      pose.handL = 'hip';
      pose.armR = { upper: -0.45 + Math.sin(lt) * 0.08 * k, lower: 1.05, end: 0.1 };
      pose.handR = expr === 'side_eye' ? 'palm_stop' : 'open';
    } else {
      pose.armL = { upper: 0.4 + Math.sin(lt) * 0.08 * k, lower: -1.0, end: 0.1 };
      pose.handL = 'open';
      pose.armR = { upper: -0.42, lower: 1.05, end: 0.08 };
      pose.handR = 'open';
    }
    if (isHyper && (expr === 'shocked' || expr === 'mindblown')) {
      pose.rootX -= facing * 26;
      pose.torsoRot -= facing * 0.16;
      pose.armL = { upper: 1.85, lower: -0.45, end: 0 };
      pose.armR = { upper: -1.85, lower: 0.45, end: 0 };
      pose.handL = 'open';
      pose.handR = 'open';
    } else if (expr === 'rofl' && !isCalm) {
      pose.hipY -= Math.abs(Math.sin(t * 7.5)) * 18 * k;
      pose.torsoRot -= facing * 0.12;
      pose.armL = { upper: 0.72, lower: -1.5, end: 0 };
      pose.armR = { upper: -0.72, lower: 1.5, end: 0 };
      pose.handL = 'fist';
      pose.handR = 'fist';
    }
    return pose;
  }

  // Subtle grounded speaking cadence (smooth, alive, NOT vibrating/hyper!)
  const talkBeat = t * (isCalm ? 4.2 : isHyper ? 8.2 : 5.6);
  const sq = Math.sin(talkBeat) * (isCalm ? 0.008 : isHyper ? 0.058 : 0.022) * talkAmp;
  pose.scaleY += sq;
  pose.scaleX -= sq * 0.85;
  pose.hipY -= talkAmp * (isCalm ? 2 : isHyper ? 18 : 6);
  pose.headBob -= talkAmp * (isCalm ? 2.5 : isHyper ? 10 : 5);
  pose.shoulderLift -= talkAmp * (isCalm ? 1.5 : isHyper ? 7 : 3);
  pose.torsoRot += Math.sin(t * (isCalm ? 2.0 : isHyper ? 4.8 : 2.9)) * (0.02 + talkAmp * 0.04) * k;
  pose.headRot += Math.sin(talkBeat * 0.5) * (0.025 + talkAmp * 0.045) * k;
  pose.tasselSwing += Math.sin(talkBeat * 0.5 - 0.5) * (0.06 + talkAmp * 0.18) * k;
  pose.braidSwing += Math.sin(talkBeat * 0.5 - 0.6) * (0.06 + talkAmp * 0.16) * k;
  pose.kalgiBounce += talkAmp * 6 * k;

  const u = clamp01(t / Math.max(0.1, dur));
  const enter = clamp01(t / 0.5);
  const pop = easeOutBack(enter);

  switch (action) {
    case 'pop_in': {
      // Smooth confident pop-in entrance that settles cleanly into talking pose!
      const b = t * (isHyper ? 5.6 : 3.2);
      const settle = clamp01(1 - Math.max(0, t - 0.7) / 0.6);
      pose.scaleX *= lerp(0.84, 1, pop);
      pose.scaleY *= lerp(0.84, 1, pop);
      pose.rootY += (1 - pop) * (isHyper ? 95 : 55);
      pose.hipY -= Math.abs(Math.sin(b)) * (14 * settle + 6) * k;
      if (facing === 1) {
        pose.armR = { upper: -1.18 + Math.sin(b) * 0.18 * k, lower: 0.48 + Math.cos(b) * 0.15 * k, end: 0.12 };
        pose.handR = 'wave';
        pose.armL = { upper: 0.68, lower: -1.48, end: 0.16 };
        pose.handL = 'hip';
      } else {
        pose.armL = { upper: 1.18 - Math.sin(b) * 0.18 * k, lower: -0.48 - Math.cos(b) * 0.15 * k, end: -0.12 };
        pose.handL = 'wave';
        pose.armR = { upper: -0.68, lower: 1.48, end: -0.16 };
        pose.handR = 'hip';
      }
      pose.skirtFlare += Math.abs(Math.sin(b)) * 14 * k;
      break;
    }
    case 'slide_in': {
      // ICONIC RAJASHTHANI SWAG ENTRY! Slides smoothly onto stage, strikes royal pose, then talks naturally!
      const slide = easeOutElastic(clamp01(t / 0.85));
      const stride = t < 0.85 ? Math.sin(t * 14) * (1 - clamp01(t / 0.85)) : 0;
      const inSwag = t < 1.8;
      pose.rootX = (1 - slide) * -facing * 320;
      pose.hipY -= Math.abs(stride) * 20;
      pose.torsoRot = (1 - enter) * -facing * 0.18 + (inSwag ? -facing * 0.08 : Math.sin(t * 2.6) * 0.04);
      pose.headRot = inSwag ? -facing * 0.06 + Math.sin(t * 4.5) * 0.05 : Math.sin(t * 2.5) * 0.05;
      pose.legL = { upper: stride * 0.34, lower: Math.max(0, stride) * 0.35, end: 0 };
      pose.legR = { upper: -stride * 0.34, lower: Math.max(0, -stride) * 0.35, end: 0 };

      if (who === 'bantu') {
        // Confident hero entry: waving right arm + proud hip left arm -> smooth point toward stage!
        pose.armR = inSwag
          ? { upper: -1.45 + Math.sin(t * 7) * 0.18, lower: 0.55, end: Math.sin(t * 7) * 0.15 }
          : { upper: -1.15 + Math.sin(t * 3.5) * 0.16, lower: 0.42, end: 0.08 };
        pose.handR = inSwag ? 'thumbs_up' : 'point';
        pose.armL = { upper: 0.68, lower: -1.52, end: 0.16 };
        pose.handL = 'hip';
      } else {
        // Iconic Babli bhabi swag entry: hand on hip + cheeky peace/wave + glasses drop!
        pose.armL = inSwag
          ? { upper: 1.52 - Math.sin(t * 7) * 0.16, lower: -0.62, end: -0.1 }
          : { upper: 1.18 - Math.sin(t * 3.5) * 0.16, lower: -0.45, end: -0.08 };
        pose.handL = inSwag ? 'peace' : 'point';
        pose.armR = { upper: -0.72, lower: 1.55, end: -0.16 };
        pose.handR = 'hip';
      }
      pose.skirtFlare += Math.abs(stride) * 26 + (inSwag ? Math.sin(t * 6) * 8 : 0);
      pose.smearStrength = t < 0.35 ? (1 - t / 0.35) * 0.38 : 0;
      pose.smearDirX = -facing * 26;
      pose.musicNotes = t < 1.9;
      break;
    }
    case 'victory_dance': {
      // Joyful, rhythmic Rajasthani folk dance (clean silhouettes, not messy!)
      const beat = t * (isHyper ? 7.6 : 5.2);
      const kick = Math.sin(beat * 0.5);
      const jump = Math.abs(Math.sin(beat));
      pose.hipY = -jump * (isHyper ? 42 : 18);
      pose.hipX = Math.sin(beat * 0.5) * 18 * k;
      pose.hipRot = Math.sin(beat * 0.5) * 0.1 * k;
      pose.torsoRot = -Math.sin(beat * 0.5) * 0.11 * k;
      pose.headRot = Math.sin(beat * 0.5) * 0.12 * k;
      pose.armL = { upper: lerp(1.2, 2.25, k) + Math.sin(beat) * 0.28 * k, lower: -0.72 + Math.cos(beat) * 0.25 * k, end: 0.16 };
      pose.armR = { upper: -lerp(1.2, 2.25, k) - Math.sin(beat) * 0.28 * k, lower: 0.72 - Math.cos(beat) * 0.25 * k, end: -0.16 };
      pose.handL = who === 'bantu' ? 'thumbs_up' : 'peace';
      pose.handR = who === 'bantu' ? 'open' : 'peace';
      pose.legL = {
        upper: (kick > 0 ? -0.45 * kick : 0.12 * -kick) * k,
        lower: (kick > 0 ? 0.65 * kick : 0.08) * k,
        end: 0,
      };
      pose.legR = {
        upper: (kick < 0 ? 0.45 * kick : -0.12 * kick) * k,
        lower: (kick < 0 ? -0.65 * kick : -0.08) * k,
        end: 0,
      };
      pose.skirtFlare = (14 + jump * 24) * k;
      pose.musicNotes = true;
      break;
    }
    case 'scratch_head': {
      // Charming confused head-scratch — calm & relatable!
      const s = t * (isHyper ? 7.5 : 4.8);
      pose.torsoRot = facing * 0.05;
      pose.headRot = facing * 0.12 + Math.sin(s * 0.5) * 0.05;
      pose.armR = { upper: -2.28, lower: 1.72 + Math.sin(s) * 0.12, end: Math.sin(s) * 0.1 };
      pose.handR = 'open';
      pose.armL = { upper: 0.62, lower: -1.12, end: -0.16 };
      pose.handL = 'shrug';
      break;
    }
    case 'shock_jump': {
      // Clean comic reaction jump on hyper, poised startled recoil on normal/calm!
      if (isHyper) {
        const jt = clamp01((t % 1.3) / 0.56);
        const arc = Math.sin(jt * Math.PI);
        pose.rootY = -arc * 120;
        pose.scaleY = 1 + arc * 0.12;
        pose.scaleX = 1 - arc * 0.09;
        pose.armL = { upper: 2.15, lower: -0.45, end: 0.15 };
        pose.armR = { upper: -2.15, lower: 0.45, end: -0.15 };
        pose.handL = 'open';
        pose.handR = 'open';
        pose.legL = { upper: -0.35 * arc, lower: 0.65 * arc, end: 0 };
        pose.legR = { upper: -0.35 * arc, lower: 0.65 * arc, end: 0 };
        pose.smearStrength = arc * 0.4;
        pose.smearDirY = 26;
      } else {
        pose.torsoRot = -facing * 0.1;
        pose.armL = { upper: 1.4, lower: -0.75, end: 0.12 };
        pose.armR = { upper: -1.4, lower: 0.75, end: -0.12 };
        pose.handL = 'open';
        pose.handR = 'open';
      }
      break;
    }
    case 'point_explain': {
      // Classic teacher gesture pointing cleanly toward the BIG open explanation board!
      const b = t * (isHyper ? 5.2 : isCalm ? 2.4 : 3.4);
      pose.torsoRot = facing * 0.08 + Math.sin(b * 0.5) * 0.03 * k;
      pose.headRot = facing * 0.05 + Math.sin(b * 0.5) * 0.04 * k;
      if (facing === 1) {
        pose.armR = { upper: -1.32 + Math.sin(b) * 0.12, lower: 0.28 + Math.cos(b) * 0.1, end: 0.08 };
        pose.handR = 'point';
        pose.armL = { upper: 0.68, lower: -1.52, end: 0.14 };
        pose.handL = 'hip';
      } else {
        pose.armL = { upper: 1.32 - Math.sin(b) * 0.12, lower: -0.28 - Math.cos(b) * 0.1, end: -0.08 };
        pose.handL = 'point';
        pose.armR = { upper: -0.68, lower: 1.52, end: -0.14 };
        pose.handR = 'hip';
      }
      break;
    }
    case 'roast_shake': {
      // Expressive finger-wagging desi roast! Confident and funny — NOT chaotic seizure shaking!
      const rk = Math.max(0.75, 1 - u * 0.15) * k;
      const wag = t * (isHyper ? 10.5 : 6.2);
      pose.rootX = facing * 18 * k;
      pose.hipY -= Math.abs(Math.sin(wag * 0.5)) * (isHyper ? 18 : 6);
      pose.torsoRot = facing * 0.16 * rk + Math.sin(wag * 0.5) * 0.05 * rk;
      pose.headRot = Math.sin(wag) * 0.09 * rk;
      if (facing === 1) {
        pose.armR = { upper: -1.48 + Math.sin(wag) * 0.18 * rk, lower: 0.35 + Math.cos(wag) * 0.18 * rk, end: Math.sin(wag) * 0.14 };
        pose.handR = 'point';
        pose.armL = { upper: 0.72, lower: -1.55, end: 0.18 };
        pose.handL = 'hip';
      } else {
        pose.armL = { upper: 1.48 - Math.sin(wag) * 0.18 * rk, lower: -0.35 - Math.cos(wag) * 0.18 * rk, end: -Math.sin(wag) * 0.14 };
        pose.handL = 'point';
        pose.armR = { upper: -0.72, lower: 1.55, end: -0.18 };
        pose.handR = 'hip';
      }
      pose.steamEars = isHyper && expr === 'angry_roast';
      pose.handArcs = isHyper;
      break;
    }
    case 'lean_whisper': {
      const w = 0.65 + 0.35 * Math.sin(t * 2.2);
      pose.torsoRot = facing * 0.14 * w;
      pose.headRot = -facing * 0.08 * w;
      if (facing === 1) {
        pose.armR = { upper: -1.62, lower: 1.54, end: 0.1 };
        pose.handR = 'whisper';
        pose.armL = { upper: 0.58, lower: -1.25, end: 0.1 };
        pose.handL = 'hip';
      } else {
        pose.armL = { upper: 1.62, lower: -1.54, end: -0.1 };
        pose.handL = 'whisper';
        pose.armR = { upper: -0.58, lower: 1.25, end: -0.1 };
        pose.handR = 'hip';
      }
      break;
    }
    case 'facepalm_tilt': {
      const p = 0.8 + 0.2 * Math.sin(t * 2.2);
      pose.hipY = 12 * p;
      pose.torsoRot = facing * 0.11 * p;
      pose.headRot = facing * 0.16 * p;
      pose.armR = { upper: -2.02 * p, lower: 1.72 * p, end: 0.18 };
      pose.handR = 'palm_stop';
      pose.armL = { upper: 0.78, lower: -0.85, end: -0.18 };
      pose.handL = 'shrug';
      break;
    }
    case 'spin_reveal': {
      const cycle = (t % 2.6) / 0.65;
      if (cycle <= 1 && isHyper) {
        const c = Math.cos(cycle * Math.PI * 2);
        pose.scaleX = Math.abs(c) < 0.24 ? Math.sign(c || 1) * 0.24 : c;
        pose.rootY = -Math.sin(cycle * Math.PI) * 65;
        pose.armL = { upper: 1.85, lower: -0.32, end: 0 };
        pose.armR = { upper: -1.85, lower: 0.32, end: 0 };
        pose.skirtFlare = 34 * Math.sin(cycle * Math.PI);
        pose.smearStrength = 0.32 * Math.sin(cycle * Math.PI);
        pose.smearDirX = Math.sin(cycle * Math.PI * 2) * 20;
      } else {
        pose.armL = { upper: 1.45, lower: -0.55, end: 0.14 };
        pose.armR = { upper: -1.45, lower: 0.55, end: -0.14 };
        pose.handL = who === 'bantu' ? 'thumbs_up' : 'peace';
        pose.handR = who === 'bantu' ? 'thumbs_up' : 'peace';
      }
      break;
    }
    case 'mic_drop': {
      const drop = clamp01(t / 0.55);
      pose.torsoRot = -facing * 0.1 * drop;
      pose.headRot = -facing * 0.08 * drop;
      if (facing === 1) {
        pose.armR = { upper: lerp(-1.55, -0.38, drop), lower: lerp(0.5, 0.12, drop), end: 0 };
        pose.handR = drop > 0.6 ? 'open' : 'fist';
        pose.armL = { upper: 0.72, lower: -1.55, end: 0.16 };
        pose.handL = 'hip';
      } else {
        pose.armL = { upper: lerp(1.55, 0.38, drop), lower: lerp(-0.5, -0.12, drop), end: 0 };
        pose.handL = drop > 0.6 ? 'open' : 'fist';
        pose.armR = { upper: -0.72, lower: 1.55, end: -0.16 };
        pose.handR = 'hip';
      }
      break;
    }
    case 'bounce_talk':
    default: {
      // Natural warm talking gestures — grounded feet, expressive hands!
      const b = t * (isHyper ? 5.8 : isCalm ? 2.6 : 3.8);
      pose.hipY -= Math.abs(Math.sin(b)) * (isHyper ? 18 : isCalm ? 3 : 8);
      pose.torsoRot += Math.sin(b * 0.5) * 0.06 * k;
      pose.headRot += Math.sin(b * 0.5) * 0.065 * k;
      pose.armL = { upper: 0.58 + Math.sin(b) * 0.24 * k, lower: -1.08 + Math.cos(b) * 0.22 * k, end: Math.sin(b) * 0.12 * k };
      pose.armR = { upper: -0.58 - Math.cos(b) * 0.24 * k, lower: 1.08 - Math.sin(b) * 0.22 * k, end: -Math.cos(b) * 0.12 * k };
      pose.handL = who === 'bantu' ? 'open' : 'hip';
      pose.handR = who === 'bantu' ? 'thumbs_up' : 'open';
      pose.skirtFlare += Math.abs(Math.sin(b)) * 10 * k;
      break;
    }
  }

  return pose;
}
