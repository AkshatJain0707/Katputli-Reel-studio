import type { ActionEnergy, ActionId, ExpressionId, ReelScene } from '../types.ts';

export type ResolvedEnergy = 'calm' | 'normal' | 'hyper';

export interface ExpressionBeat {
  text: string;
  cleanText: string;
  speaker: 'bantu' | 'babli';
  expression: ExpressionId;
  reactionExpression: ExpressionId;
  energy: ResolvedEnergy;
  suggestedAction?: ActionId;
  reason: string;
  startRatio: number;
  endRatio: number;
}

/** Strips TTS vocal burst tags like <laugh> and optional speaker prefixes for exact subtitle matching. */
export function cleanSpokenText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/\b(?:Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface Rule {
  expr: ExpressionId;
  energy: ResolvedEnergy;
  action?: ActionId;
  reason: string;
  patterns: RegExp[];
}

const EXPRESSION_RULES: Rule[] = [
  {
    expr: 'rofl',
    energy: 'hyper',
    action: 'bounce_talk',
    reason: 'Big laugh',
    patterns: [/<laugh>/i, /\bhaha\b/i, /\bhehe\b/i, /\blol\b/i],
  },
  {
    expr: 'rofl',
    energy: 'normal',
    action: 'bounce_talk',
    reason: 'Playful humor',
    patterns: [/\bhasi\b/i, /\bmazaa?\b/i, /\bfunny\b/i],
  },
  {
    expr: 'shocked',
    energy: 'hyper',
    action: 'shock_jump',
    reason: 'Shock / gasp',
    patterns: [
      /<gasp>/i,
      /\bhey bhagwan\b/i,
      /\bbaap re\b/i,
      /\bare? baap\b/i,
      /\boh no\b/i,
      /\bshock\b/i,
      /\brok\b/i,
      /\bkahaan gaye\b/i,
      /\?!|!\?/,
    ],
  },
  {
    expr: 'angry_roast',
    energy: 'hyper',
    action: 'roast_shake',
    reason: 'Savage roast',
    patterns: [
      /\bmaama\b/i,
      /\bpagal\b/i,
      /\bbewakoof\b/i,
      /\bbakwas\b/i,
      /\broast\b/i,
      /\blagaoongi\b/i,
      /\bdukandaar\b/i,
      /\bmuft\b/i,
      /\bchuna\b/i,
      /\bullu\b/i,
      /\bbeizzati\b/i,
      /\bband baja\b/i,
      /\bscam\b/i,
      /\bjhol\b/i,
      /\bphokat\b/i,
      /\bthug\b/i,
      /\bkhatarnak\b/i,
      /\bmohalla\b/i,
      /\bwhatsapp\b/i,
      /\bburn\b/i,
      /\bchuran\b/i,
      /\bghoda\b/i,
      /\bpopat\b/i,
      /\btohfa\b/i,
      /\bhatt re\b/i,
      /\bpol khol\b/i,
      /\bsasural\b/i,
      /\bwarna\b/i,
      /\bbawaal\b/i,
      /\bkhatam\b/i,
      /\bchatur\b/i,
      /\bgolmaal\b/i,
      /\bjhoot\b/i,
      /\bred\s+flag\b/i,
      /\bkalesh\b/i,
      /\btea\s+spill\b/i,
      /\binfluencer\b/i,
    ],
  },
  {
    expr: 'dramatic_cry',
    energy: 'normal',
    action: 'facepalm_tilt',
    reason: 'Sigh / sad beat',
    patterns: [/<sigh>/i, /\bro(na|ne|ta|ti)?\b/i, /\bcry\b/i, /\bbarbaad\b/i, /\baansu\b/i, /\bafsos\b/i, /\bbechara\b/i, /\bghost\b/i, /\bcooked\b/i, /\bminus\s+ten\b/i, /\baura\b/i],
  },
  {
    expr: 'confused',
    energy: 'calm',
    action: 'scratch_head',
    reason: 'Curious doubt',
    patterns: [
      /\baye\b/i,
      /\bprocessing fee\b/i,
      /\bbill mein\b/i,
      /\bruko?\b/i,
      /\bruk jaa\b/i,
      /\bhuh\b/i,
      /\bsamajh nahi\b/i,
      /\bkaise\b/i,
      /\bkyun\b/i,
      /\bsituationship\b/i,
      /\?\s*$/,
    ],
  },
  {
    expr: 'mindblown',
    energy: 'hyper',
    action: 'shock_jump',
    reason: 'Big reveal',
    patterns: [
      /\bmind\s*blow/i,
      /\basli price\b/i,
      /\b63,?500\b/i,
      /\b68,?000\b/i,
      /\bdouble\b/i,
      /\bboom\b/i,
      /\bhosh\b/i,
      /\bteen hazaar\b/i,
      /\bbill fat\b/i,
    ],
  },
  {
    expr: 'eureka',
    energy: 'normal',
    action: 'point_explain',
    reason: 'Concept fact',
    patterns: [
      /\bsuno\b/i,
      /\bgenius\b/i,
      /\basli\b/i,
      /\bfact\b/i,
      /\bmatlab\b/i,
      /\bsamjho\b/i,
      /\bscience\b/i,
      /\bformula\b/i,
      /\bsecret\b/i,
      /\bchola pehna\b/i,
      /\b18%\b/i,
      /\bgst\b/i,
      /\brule\b/i,
      /\bsave\b/i,
      /\breal talk\b/i,
    ],
  },
  {
    expr: 'shy_smug',
    energy: 'normal',
    action: 'pop_in',
    reason: 'Proud flex',
    patterns: [
      /\bzero interest\b/i,
      /\bdimaag\b/i,
      /\bjugaad\b/i,
      /\bsmart\b/i,
      /\bghano\b/i,
      /\bbhaari\b/i,
      /\bbilkul\b/i,
      /\bfree\b/i,
      /\bdiscount\b/i,
      /\bgreen\s+flag\b/i,
      /\bmain[\s-]character\b/i,
      /\bno\s+cap\b/i,
      /\bdelulu\b/i,
      /\bpookie\b/i,
    ],
  },
  {
    expr: 'scheming',
    energy: 'calm',
    action: 'lean_whisper',
    reason: 'Sneaky tip',
    patterns: [/\bshortcut\b/i, /\bscheme\b/i, /\bchupke\b/i, /\bidea\b/i, /\btrick\b/i, /\bbataau\b/i],
  },
  {
    expr: 'starry_eyes',
    energy: 'normal',
    action: 'pop_in',
    reason: 'Excited win',
    patterns: [/\bwow\b/i, /\bwaah\b/i, /\boye hoye\b/i, /\bgajab\b/i, /\bjhakaas\b/i, /\bdhamaal\b/i, /\bmast\b/i, /\bkamaal\b/i, /\bchokho\b/i, /\bprofit\b/i, /\bjackpot\b/i, /\bsuper\b/i, /\bbach gaye\b/i],
  },
  {
    expr: 'shy_smug',
    energy: 'normal',
    action: 'wave_greet',
    reason: 'Swag welcome',
    patterns: [/\bpadhaaro\b/i, /\bnamaste\b/i, /\bkhamma ghani\b/i, /\bram ram\b/i, /\bswagat\b/i, /\bwelcome\b/i, /\bhello\b/i],
  },
  {
    expr: 'side_eye',
    energy: 'calm',
    reason: 'Suspicion',
    patterns: [/\bsach mein\b/i, /\bpakka\b/i, /\bbharosa\b/i, /\bwaise\b/i, /\bdekho\b/i, /\bclaim\b/i, /\bscout\s*op\b/i, /\blove\s*gill\b/i, /\bpatch[\s-]?up\b/i],
  },
];

const COMPLEMENTARY_REACTION: Record<ExpressionId, ExpressionId> = {
  mischievous: 'side_eye',
  shy_smug: 'side_eye',
  scheming: 'confused',
  shocked: 'confused',
  angry_roast: 'shocked',
  confused: 'rofl',
  rofl: 'starry_eyes',
  eureka: 'mindblown',
  mindblown: 'shocked',
  dramatic_cry: 'side_eye',
  starry_eyes: 'rofl',
  side_eye: 'mischievous',
};

function inferBaseEnergyFromAction(action: ActionId): ResolvedEnergy {
  if (action === 'victory_dance' || action === 'shock_jump' || action === 'spin_reveal' || action === 'roast_shake') {
    return 'hyper';
  }
  if (action === 'lean_whisper' || action === 'facepalm_tilt' || action === 'scratch_head' || action === 'point_explain') {
    return 'calm';
  }
  return 'normal';
}

function detectBeatForChunk(
  chunk: string,
  fallbackExpr: ExpressionId,
  fallbackReaction: ExpressionId,
  fallbackAction: ActionId,
  isFirstChunk: boolean,
): { expression: ExpressionId; reactionExpression: ExpressionId; energy: ResolvedEnergy; suggestedAction?: ActionId; reason: string } {
  const cleaned = chunk.trim();
  const baseEnergy = inferBaseEnergyFromAction(fallbackAction);
  if (!cleaned) {
    return {
      expression: fallbackExpr,
      reactionExpression: fallbackReaction,
      energy: baseEnergy === 'hyper' ? 'normal' : baseEnergy,
      reason: 'Scene mood',
    };
  }

  for (const rule of EXPRESSION_RULES) {
    if (rule.patterns.some((p) => p.test(cleaned))) {
      // Trigger punchy hyper comedy energy on shocks, reveals, roasts, laughs & dramatic punches!
      const isPeakRule =
        rule.expr === 'shocked' ||
        rule.expr === 'mindblown' ||
        rule.expr === 'angry_roast' ||
        (rule.expr === 'rofl' && /<laugh>|ha+ha+|lo+l/i.test(cleaned)) ||
        (rule.expr === 'starry_eyes' && /!/.test(cleaned)) ||
        (rule.expr === 'shy_smug' && /!{1,}/.test(cleaned));
      const resolved: ResolvedEnergy = isPeakRule ? 'hyper' : rule.energy === 'hyper' ? 'normal' : rule.energy;
      return {
        expression: rule.expr,
        reactionExpression: COMPLEMENTARY_REACTION[rule.expr] || fallbackReaction,
        energy: resolved,
        suggestedAction: rule.action,
        reason: rule.reason,
      };
    }
  }

  // Punctuation tone fallback when no specific keyword matched
  if (/\?!|!\?/.test(cleaned)) {
    return {
      expression: 'shocked',
      reactionExpression: 'rofl',
      energy: 'hyper',
      suggestedAction: 'shock_jump',
      reason: 'Wild surprise',
    };
  }
  if (/\?$/.test(cleaned)) {
    return {
      expression: fallbackExpr === 'confused' ? 'confused' : fallbackExpr,
      reactionExpression: fallbackReaction,
      energy: 'normal',
      suggestedAction: 'scratch_head',
      reason: 'Question',
    };
  }
  if (/!/.test(cleaned)) {
    return {
      expression: fallbackExpr,
      reactionExpression: COMPLEMENTARY_REACTION[fallbackExpr] || fallbackReaction,
      energy: /!{2,}/.test(cleaned) ? 'hyper' : 'normal',
      reason: 'High punch',
    };
  }

  return {
    expression: fallbackExpr,
    reactionExpression: isFirstChunk ? fallbackReaction : COMPLEMENTARY_REACTION[fallbackExpr] || fallbackReaction,
    energy: baseEnergy === 'hyper' ? 'normal' : baseEnergy,
    reason: 'Natural talk',
  };
}

/**
 * Splits a scene's dialogue into timed expression + energy beats so characters
 * act CALM when explaining/asking, NORMAL during playful banter, and HYPER only on big laughs/shocks/roasts!
 */
export function extractExpressionBeats(scene: ReelScene): ExpressionBeat[] {
  const raw = (scene.dialogue || scene.captionText || '').trim();
  if (!raw) {
    return [
      {
        text: '',
        cleanText: '',
        speaker: scene.speaker === 'babli' ? 'babli' : 'bantu',
        expression: scene.expression,
        reactionExpression: scene.reactionExpression,
        energy: inferBaseEnergyFromAction(scene.action),
        suggestedAction: scene.action,
        reason: 'Scene mood',
        startRatio: 0,
        endRatio: 1,
      },
    ];
  }

  const rawChunks: Array<{ speaker: 'bantu' | 'babli'; text: string }> = [];

  if (scene.speaker === 'both') {
    const dualRegex = /(Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:\s*([^]+?)(?=(?:Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:|$)/gi;
    let match: RegExpExecArray | null;
    while ((match = dualRegex.exec(raw)) !== null) {
      const sp = match[1].toLowerCase().startsWith('babli') ? 'babli' : 'bantu';
      const line = match[2].trim();
      if (line) rawChunks.push({ speaker: sp, text: line });
    }
  }

  if (rawChunks.length === 0) {
    const baseSpeaker: 'bantu' | 'babli' = scene.speaker === 'babli' ? 'babli' : 'bantu';
    const parts = raw
      .split(/(?<=[!?.])\s+|(?=<(?:laugh|gasp|sigh|breath)>)|(?<=<(?:laugh|gasp|sigh|breath)>)\s+|\.{2,}\s*/gi)
      .map((s) => s.trim())
      .filter(Boolean);

    const merged: string[] = [];
    for (const part of parts) {
      const isTag = /^<(?:laugh|gasp|sigh|breath)>$/i.test(part);
      const prev = merged[merged.length - 1] || '';
      const isBigPunch = /\?!|!\?|<laugh>|<gasp>|<sigh>/i.test(part);
      if (isTag && merged.length > 0) {
        merged[merged.length - 1] = `${prev} ${part}`;
      } else if (merged.length > 0 && !isBigPunch && (part.length < 24 || prev.length < 22)) {
        merged[merged.length - 1] = `${prev} ${part}`;
      } else {
        merged.push(part);
      }
    }

    // Keep at most 3 clear ordered narrative beats per single-speaker line (setup -> turn -> punchline)
    while (merged.length > 3) {
      const last = merged.pop()!;
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${last}`;
    }

    (merged.length > 0 ? merged : [raw]).forEach((text) => {
      rawChunks.push({ speaker: baseSpeaker, text });
    });
  }

  const weights = rawChunks.map((c) => Math.max(8, cleanSpokenText(c.text).length));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = 0;

  return rawChunks.map((c, idx) => {
    const durRatio = weights[idx] / totalWeight;
    const startRatio = cursor;
    const endRatio = idx === rawChunks.length - 1 ? 1 : cursor + durRatio;
    cursor = endRatio;
    const det = detectBeatForChunk(
      c.text,
      scene.expression,
      scene.reactionExpression,
      scene.action,
      idx === 0,
    );
    const sceneEnergy: ActionEnergy = scene.energy || 'auto';
    const resolvedEnergy: ResolvedEnergy = sceneEnergy === 'auto' ? det.energy : sceneEnergy;

    return {
      text: c.text,
      cleanText: cleanSpokenText(c.text),
      speaker: c.speaker,
      expression: det.expression,
      reactionExpression: det.reactionExpression,
      energy: resolvedEnergy,
      suggestedAction: det.suggestedAction,
      reason: det.reason,
      startRatio,
      endRatio,
    };
  });
}

export interface LiveBeatState {
  speaker: 'bantu' | 'babli';
  speakerExpr: ExpressionId;
  listenerExpr: ExpressionId;
  energy: ResolvedEnergy;
  action: ActionId;
  activeCaptionText: string;
  activeBeat: ExpressionBeat | null;
  prevSpeaker: 'bantu' | 'babli';
  prevSpeakerExpr: ExpressionId;
  prevListenerExpr: ExpressionId;
  prevEnergy: ResolvedEnergy;
  prevAction: ActionId;
  transitionBlend: number;
}

const ENTRY_HANDOFF_SEC = 1.75;
const BEAT_BLEND_SEC = 0.34;

/**
 * Returns the exact live expression, calibrated energy tier (calm/normal/hyper),
 * active action, previous beat context for silky pose morphing, and matching spoken line.
 */
export function resolveLiveExpressions(
  scene: ReelScene,
  sceneLocalTime: number,
  sceneDur: number,
  defaultSpeaker: 'bantu' | 'babli',
): LiveBeatState {
  const beats = extractExpressionBeats(scene);
  const safeDur = Math.max(0.2, sceneDur);
  const progress = Math.max(0, Math.min(0.999, sceneLocalTime / safeDur));
  const beatIdx = Math.max(
    0,
    beats.findIndex((b) => progress >= b.startRatio && progress < b.endRatio),
  );
  const beat = beats[beatIdx] || beats[beats.length - 1];
  const prevBeat = beatIdx > 0 ? beats[beatIdx - 1] : null;

  // Exact matching subtitle for whoever is currently speaking!
  const exactLineCaption =
    scene.speaker === 'both' && beat
      ? cleanSpokenText(beat.text)
      : cleanSpokenText(scene.dialogue || scene.captionText || '');

  const auto = scene.autoSyncExpression !== false;
  const sceneEnergy: ActionEnergy = scene.energy || 'auto';
  const fallbackEnergy: ResolvedEnergy =
    sceneEnergy === 'auto' ? inferBaseEnergyFromAction(scene.action) : sceneEnergy;

  if (!auto || !beat) {
    const spk = scene.speaker === 'both' && beat ? beat.speaker : defaultSpeaker;
    return {
      speaker: spk,
      speakerExpr: scene.expression,
      listenerExpr: scene.reactionExpression,
      energy: fallbackEnergy,
      action: scene.action,
      activeCaptionText: exactLineCaption,
      activeBeat: beat || null,
      prevSpeaker: spk,
      prevSpeakerExpr: scene.expression,
      prevListenerExpr: scene.reactionExpression,
      prevEnergy: fallbackEnergy,
      prevAction: scene.action,
      transitionBlend: 1,
    };
  }

  const isEntryAction =
    scene.action === 'slide_in' || scene.action === 'wave_greet' || scene.action === 'pop_in';
  const isLockedAction =
    scene.action === 'victory_dance' ||
    scene.action === 'spin_reveal' ||
    scene.action === 'mic_drop';

  // Smoothly hand off from entry wave/slide after 1.75s instead of snapping in 1 frame
  const keepSceneAction = isLockedAction || (isEntryAction && sceneLocalTime < ENTRY_HANDOFF_SEC);
  const resolvedAction = keepSceneAction ? scene.action : (beat.suggestedAction || scene.action);
  const prevBeatAction: ActionId = isLockedAction
    ? scene.action
    : isEntryAction && prevBeat && prevBeat.startRatio * safeDur < ENTRY_HANDOFF_SEC
      ? scene.action
      : (prevBeat?.suggestedAction || scene.action);

  const curSpeaker: 'bantu' | 'babli' = scene.speaker === 'both' ? beat.speaker : defaultSpeaker;

  // Check if we just crossed a beat boundary OR the 1.75s entry-action handoff
  const beatStartSec = beat.startRatio * safeDur;
  const beatElapsed = sceneLocalTime - beatStartSec;
  const handoffElapsed = sceneLocalTime - ENTRY_HANDOFF_SEC;

  if (prevBeat && beatElapsed >= 0 && beatElapsed < BEAT_BLEND_SEC) {
    return {
      speaker: curSpeaker,
      speakerExpr: beat.expression,
      listenerExpr: beat.reactionExpression,
      energy: beat.energy,
      action: resolvedAction,
      activeCaptionText: exactLineCaption,
      activeBeat: beat,
      prevSpeaker: scene.speaker === 'both' ? prevBeat.speaker : defaultSpeaker,
      prevSpeakerExpr: prevBeat.expression,
      prevListenerExpr: prevBeat.reactionExpression,
      prevEnergy: prevBeat.energy,
      prevAction: prevBeatAction,
      transitionBlend: Math.max(0, Math.min(1, beatElapsed / BEAT_BLEND_SEC)),
    };
  }

  if (isEntryAction && !keepSceneAction && handoffElapsed >= 0 && handoffElapsed < BEAT_BLEND_SEC && resolvedAction !== scene.action) {
    return {
      speaker: curSpeaker,
      speakerExpr: beat.expression,
      listenerExpr: beat.reactionExpression,
      energy: beat.energy,
      action: resolvedAction,
      activeCaptionText: exactLineCaption,
      activeBeat: beat,
      prevSpeaker: curSpeaker,
      prevSpeakerExpr: beat.expression,
      prevListenerExpr: beat.reactionExpression,
      prevEnergy: beat.energy,
      prevAction: scene.action,
      transitionBlend: Math.max(0, Math.min(1, handoffElapsed / BEAT_BLEND_SEC)),
    };
  }

  return {
    speaker: curSpeaker,
    speakerExpr: beat.expression,
    listenerExpr: beat.reactionExpression,
    energy: beat.energy,
    action: resolvedAction,
    activeCaptionText: exactLineCaption,
    activeBeat: beat,
    prevSpeaker: curSpeaker,
    prevSpeakerExpr: beat.expression,
    prevListenerExpr: beat.reactionExpression,
    prevEnergy: beat.energy,
    prevAction: resolvedAction,
    transitionBlend: 1,
  };
}
