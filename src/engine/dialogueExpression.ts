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
    ],
  },
  {
    expr: 'dramatic_cry',
    energy: 'normal',
    action: 'facepalm_tilt',
    reason: 'Sigh / sad beat',
    patterns: [/<sigh>/i, /\bro(na|ne|ta|ti)?\b/i, /\bcry\b/i, /\bbarbaad\b/i, /\baansu\b/i, /\bafsos\b/i, /\bbechara\b/i],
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
    patterns: [/\bwow\b/i, /\bmast\b/i, /\bkamaal\b/i, /\bchokho\b/i, /\bprofit\b/i, /\bjackpot\b/i, /\bsuper\b/i, /\bbach gaye\b/i],
  },
  {
    expr: 'side_eye',
    energy: 'calm',
    reason: 'Suspicion',
    patterns: [/\bsach mein\b/i, /\bpakka\b/i, /\bbharosa\b/i, /\bwaise\b/i, /\bdekho\b/i, /\bclaim\b/i],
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
      // Only genuine punchlines / gasps / laughs go hyper — normal dialogue stays grounded!
      const isPeakRule =
        rule.expr === 'shocked' ||
        rule.expr === 'mindblown' ||
        (rule.expr === 'rofl' && /<laugh>|ha+ha+/i.test(cleaned)) ||
        (rule.expr === 'angry_roast' && /!/.test(cleaned));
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
  if (/\?$/.test(cleaned)) {
    return {
      expression: fallbackExpr,
      reactionExpression: fallbackReaction,
      energy: 'calm',
      reason: 'Question',
    };
  }
  if (/!{2,}/.test(cleaned)) {
    return {
      expression: fallbackExpr,
      reactionExpression: fallbackReaction,
      energy: 'hyper',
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
      if (isTag && merged.length > 0) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${part}`;
      } else if (part.length < 10 && merged.length > 0 && !/[!?]/.test(merged[merged.length - 1])) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${part}`;
      } else {
        merged.push(part);
      }
    }

    (merged.length > 0 ? merged : [raw]).slice(0, 5).forEach((text) => {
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
}

/**
 * Returns the exact live expression, calibrated energy tier (calm/normal/hyper),
 * active action, and exact matching spoken line synced to playback time.
 */
export function resolveLiveExpressions(
  scene: ReelScene,
  sceneLocalTime: number,
  sceneDur: number,
  defaultSpeaker: 'bantu' | 'babli',
): LiveBeatState {
  const beats = extractExpressionBeats(scene);
  const progress = Math.max(0, Math.min(0.999, sceneLocalTime / Math.max(0.2, sceneDur)));
  const beat = beats.find((b) => progress >= b.startRatio && progress < b.endRatio) || beats[beats.length - 1];

  // Exact matching subtitle for whoever is currently speaking!
  const exactLineCaption =
    scene.speaker === 'both' && beat
      ? cleanSpokenText(beat.text)
      : cleanSpokenText(scene.dialogue || scene.captionText || '');

  const auto = scene.autoSyncExpression !== false;
  const sceneEnergy: ActionEnergy = scene.energy || 'auto';
  const fallbackEnergy: ResolvedEnergy =
    sceneEnergy === 'auto' ? inferBaseEnergyFromAction(scene.action) : sceneEnergy;

  if (!auto) {
    return {
      speaker: scene.speaker === 'both' && beat ? beat.speaker : defaultSpeaker,
      speakerExpr: scene.expression,
      listenerExpr: scene.reactionExpression,
      energy: fallbackEnergy,
      action: scene.action,
      activeCaptionText: exactLineCaption,
      activeBeat: beat || null,
    };
  }

  if (!beat) {
    return {
      speaker: defaultSpeaker,
      speakerExpr: scene.expression,
      listenerExpr: scene.reactionExpression,
      energy: fallbackEnergy,
      action: scene.action,
      activeCaptionText: exactLineCaption,
      activeBeat: null,
    };
  }

  // Keep user's signature stage action during dance/spin/mic-drop/slide, otherwise adapt to beat!
  const keepSceneAction =
    scene.action === 'victory_dance' ||
    scene.action === 'spin_reveal' ||
    scene.action === 'slide_in' ||
    scene.action === 'mic_drop';

  return {
    speaker: scene.speaker === 'both' ? beat.speaker : defaultSpeaker,
    speakerExpr: beat.expression,
    listenerExpr: beat.reactionExpression,
    energy: beat.energy,
    action: keepSceneAction ? scene.action : (beat.suggestedAction || scene.action),
    activeCaptionText: exactLineCaption,
    activeBeat: beat,
  };
}
