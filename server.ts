import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client for script generation and structured planning.
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client required for Gemini 3.8 TTS models.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const app = express();
app.use(express.json({ limit: '2mb' }));

function isRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
  return (
    status === 429 ||
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('ratelimit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  );
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('api_key') || lower.includes('api key') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets and try again.',
    };
  }
  if (isRateLimitError(err)) {
    const retryMatch = raw.match(/retry in\s+([0-9hms.\s]+?)(?:\s+or\b|\.)/i);
    const retryHint = retryMatch ? ` Retry in ${retryMatch[1].trim()}` : ' Wait a moment';
    return {
      status: 429,
      message: `Daily voice rate limit reached.${retryHint}, or switch to a billing-enabled API key in Settings > Secrets to raise your quota.`,
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Requested Gemini model was not found: ${raw}`,
    };
  }
  return {
    status: 500,
    message: raw || 'Unexpected server error while calling Gemini API.',
  };
}

function stripVocalTagsForLite(text: string): { cleanText: string; cue: string } {
  const hints: string[] = [];
  if (/<laugh>/i.test(text)) hints.push('cheerful playful giggle energy');
  if (/<gasp>/i.test(text)) hints.push('surprised dramatic shock');
  if (/<sigh>/i.test(text)) hints.push('comedic exasperated sigh');
  if (/<breath>/i.test(text)) hints.push('natural expressive pause');
  const cleanText = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    cleanText: cleanText || text.trim(),
    cue: hints.length > 0 ? ` Expressive cues: ${hints.join(', ')}.` : '',
  };
}

function extractWavPcm(wavBuf: Buffer): { pcm: Buffer; sampleRate: number } {
  if (wavBuf.length < 44 || wavBuf.toString('ascii', 0, 4) !== 'RIFF' || wavBuf.toString('ascii', 8, 12) !== 'WAVE') {
    return { pcm: wavBuf, sampleRate: 24000 };
  }
  let offset = 12;
  let sampleRate = 24000;
  while (offset + 8 <= wavBuf.length) {
    const chunkId = wavBuf.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(wavBuf.length, dataStart + chunkSize);
    if (chunkId === 'fmt ' && chunkSize >= 16 && dataStart + 8 <= wavBuf.length) {
      sampleRate = wavBuf.readUInt32LE(dataStart + 4) || 24000;
    } else if (chunkId === 'data') {
      return { pcm: wavBuf.subarray(dataStart, dataEnd), sampleRate };
    }
    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return { pcm: wavBuf.subarray(44), sampleRate };
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

const HINGLISH_PHONETIC_FALLBACK: Array<[RegExp, string]> = [
  [/\bbhabi\b/gi, 'भाभी'],
  [/\bbhaiyaa?\b/gi, 'भैया'],
  [/\bmharo\b/gi, 'म्हारो'],
  [/\bghano\b/gi, 'घणो'],
  [/\bbhaari\b/gi, 'भारी'],
  [/\bryau\b/gi, 'रह्यो'],
  [/\baayo\b/gi, 'आयो'],
  [/\bbhandara\b/gi, 'भंडारा'],
  [/\bchuna\b/gi, 'चूना'],
  [/\bbeizzati\b/gi, 'बेइज़्ज़ती'],
  [/\bphokat\b/gi, 'फोकट'],
  [/\bbis\b/gi, 'बीस'],
  [/\brupaye\b/gi, 'रुपये'],
  [/\bmaama\b/gi, 'मामा'],
  [/\bsasural\b/gi, 'ससुराल'],
  [/\bpopat\b/gi, 'पोपट'],
  [/\bjhol\b/gi, 'झोल'],
  [/\bshaadi\b/gi, 'शादी'],
  [/\bdimaag\b/gi, 'दिमाग'],
  [/\bmohalla\b/gi, 'मोहल्ला'],
  [/\bchashma\b/gi, 'चश्मा'],
  [/\bhazaar\b/gi, 'हज़ार'],
  [/\bGST\b/g, 'जी-एस-टी'],
  [/\bEMI\b/g, 'ई-एम-आई'],
  [/\bCA\b/g, 'सी-ए'],
  [/\bMRP\b/g, 'एम-आर-पी'],
  [/\bWhatsApp\b/gi, 'व्हाट्सऐप'],
  [/\b63,?500\b/g, 'तिरेसठ हज़ार पाँच सौ'],
  [/\b60,?000\b/g, 'साठ हज़ार'],
  [/\b56,?000\b/g, 'छप्पन हज़ार'],
  [/\b50,?000\b/g, 'पचास हज़ार'],
  [/\b18%/g, 'अठारह प्रतिशत'],
  [/\b0%/g, 'ज़ीरो प्रतिशत'],
];

function normalizeRomanHinglishFallback(text: string): string {
  let out = text;
  for (const [pattern, replacement] of HINGLISH_PHONETIC_FALLBACK) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Converts Roman Hinglish/Marwadi dialogue into natural spoken Devanagari (preserving
 * exact word order, meaning, jokes, and English loanwords spoken in crisp Indian accent)
 * so Gemini TTS pronounces every Hindi/Marwadi syllable fluently like a native village actor.
 */
async function prepareSpokenIndianText(rawText: string, speakerLabel: string, keepTags: boolean): Promise<string> {
  const input = rawText.trim();
  if (!input) return input;
  // Already mostly Devanagari? Skip rewrite call to save latency!
  const devanagariChars = (input.match(/[\u0900-\u097F]/g) || []).length;
  if (devanagariChars > input.length * 0.45) {
    return input;
  }
  try {
    const tagInstruction = keepTags
      ? 'Keep vocal burst tags like <laugh>, <gasp>, <sigh>, <breath> in their exact positions.'
      : 'Remove any angle-bracket tags like <laugh>, <gasp>, <sigh>, <breath>.';
    const resp = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: [
        'You are an Indian village comedy script phoneticizer for Hindi/Marwadi TTS.',
        'Convert the given Roman Hinglish/Marwadi line into crystal-clear spoken Devanagari script for fluent, authentic native Indian pronunciation.',
        'RULES:',
        '- Preserve EVERY single word, joke, number, and meaning exactly — do NOT translate, summarize, shorten, or add jokes.',
        '- Write Hindi/Marwadi words in accurate Devanagari (e.g., mharo -> म्हारो, bhabi -> भाभी, ryau -> रह्यो, bis -> बीस, chuna -> चूना, beizzati -> बेइज़्ज़ती, phokat -> फोकट, bhandara -> भंडारा, jhol -> झोल).',
        '- Spell out English loanwords and acronyms phonetically in Devanagari so they sound naturally Indian (e.g., Zero -> ज़ीरो, Interest -> इंटरेस्ट, Phone -> फोन, EMI -> ई-एम-आई, GST -> जी-एस-टी, CA -> सी-ए, WhatsApp -> व्हाट्सऐप, University -> यूनिवर्सिटी, Discount -> डिस्काउंट, Processing fee -> प्रोसेसिंग फी, Buffet -> बुफे, Cash -> कैश).',
        '- Write numerals out in natural spoken Hindi words (e.g., 63,500 -> तिरेसठ हज़ार पाँच सौ, 18% -> अठारह परसेंट, 60,000 -> साठ हज़ार).',
        '- Use natural human rhythm punctuation (commas, ..., !, —) for comedic timing and pauses.',
        `- ${tagInstruction}`,
        '- Output ONLY the converted Devanagari line. No quotes, no explanations.',
      ].join('\n'),
      input: `Speaker: ${speakerLabel}\nLine: ${input}`,
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
    });
    const out = resp.output_text?.trim().replace(/^["'`]+|["'`]+$/g, '');
    if (out && out.length >= Math.max(4, input.length * 0.25)) {
      return out;
    }
  } catch (err) {
    console.warn('[tts-phoneticize fallback]', err instanceof Error ? err.message : err);
  }
  return normalizeRomanHinglishFallback(input);
}

const VILLAGE_ANTI_AI_RULES =
  'CRITICAL ACTING RULE: Do NOT sound like an AI, robot, narrator, newsreader, podcast host, or polished studio announcer. Sound 100% like a real, funny, typical Indian village local performing live street comedy — with earthy rustic warmth, natural micro-breaths, playful imperfect timing, organic pitch rises and drops, and crystal-clear fluent Hindi/Marwadi pronunciation of every word and syllable.';

async function generateSingleLiteVoice(
  text: string,
  voice: string,
  style: string,
  speakerLabel = 'Speaker',
): Promise<Buffer> {
  const { cleanText, cue } = stripVocalTagsForLite(text);
  const spokenText = await prepareSpokenIndianText(cleanText, speakerLabel, false);
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: spokenText,
        annotations: [
          {
            type: 'speech_metadata',
            style: `${style}${cue} ${VILLAGE_ANTI_AI_RULES}`.trim(),
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'hi-IN',
          voice,
        },
      ],
    },
    store: false,
  });
  const data = interaction.output_audio?.data;
  if (!data) {
    throw new Error('Gemini TTS returned no audio data. Please try again.');
  }
  return Buffer.from(data, 'base64');
}

const VALID_EXPRESSIONS = [
  'mischievous',
  'shocked',
  'confused',
  'rofl',
  'eureka',
  'angry_roast',
  'shy_smug',
  'mindblown',
  'dramatic_cry',
  'scheming',
  'starry_eyes',
  'side_eye',
];

const VALID_ACTIONS = [
  'bounce_talk',
  'pop_in',
  'scratch_head',
  'victory_dance',
  'shock_jump',
  'lean_whisper',
  'point_explain',
  'roast_shake',
  'facepalm_tilt',
  'spin_reveal',
  'slide_in',
  'mic_drop',
];

const VALID_BACKDROPS = [
  'haveli',
  'bazaar',
  'classroom',
  'chai_tapri',
  'desert_night',
  'science_lab',
  'news_studio',
  'puppet_stage',
];

const VALID_SHOTS = [
  'wide',
  'medium',
  'close_bantu',
  'close_babli',
  'dutch_zoom',
  'pan_reveal',
  'dramatic_push',
  'whip_pan',
];

const VALID_SFX = [
  'none',
  'dhol_hit',
  'boing',
  'record_scratch',
  'rimshot',
  'horn_honk',
  'coin_jingle',
  'whoosh',
  'pop',
  'bell_ding',
  'gasp_sting',
  'drumroll',
  'tada',
];

const VALID_PROPS = [
  'none',
  'smartphone',
  'rupee_coins',
  'calculator',
  'chai_cup',
  'lightbulb',
  'magnifying_glass',
  'rocket',
  'atom',
  'onion',
  'megaphone',
  'books',
  'crown',
  'warning_sign',
];

const VALID_TRANSITIONS = ['cut', 'whip_flash', 'iris_wipe', 'gold_shimmer', 'curtain_slash'];

const VALID_ENERGIES = ['auto', 'calm', 'normal', 'hyper'];

const VALID_INFOGRAPHIC_LAYOUTS = ['card', 'stat_bars', 'comparison', 'steps', 'formula', 'diagram'];

const VALID_DIAGRAM_THEMES = [
  'emi_leak',
  'compound_snowball',
  'onion_gas',
  'wifi_waves',
  'fan_sweat',
  'spicy_milk',
  'percent_pie',
  'process_cycle',
  'rocket_growth',
  'magnify_fact',
];

const reelResponseSchema = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Catchy 3-6 word reel title' },
    logline: { type: 'string', description: 'One-sentence comedic premise' },
    educationalTakeaway: { type: 'string', description: 'Crisp accurate educational takeaway in plain English or Hinglish' },
    styleContract: {
      type: 'object',
      properties: {
        style: { type: 'string' },
        shapeLanguage: { type: 'string' },
        materialLogic: { type: 'string' },
        palette: { type: 'string' },
        cadence: { type: 'string' },
        camera: { type: 'string' },
        sound: { type: 'string' },
        neverDo: { type: 'array', items: { type: 'string' } },
      },
      required: ['style', 'shapeLanguage', 'materialLogic', 'palette', 'cadence', 'camera', 'sound', 'neverDo'],
    },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          speaker: { type: 'string', enum: ['bantu', 'babli', 'both'] },
          dialogue: {
            type: 'string',
            description: 'Spoken Hinglish/Marwadi comedy line using occasional <laugh>, <gasp>, <sigh>, or <breath> vocal tags for TTS expressiveness.',
          },
          captionText: {
            type: 'string',
            description: 'EXACT word-for-word spoken text from dialogue with ONLY <laugh>/<gasp>/<sigh>/<breath> tags and speaker name prefixes removed. Never paraphrase or shorten.',
          },
          voiceStyle: {
            type: 'string',
            description: 'Specific comedic voice acting direction for this line.',
          },
          expression: { type: 'string', enum: VALID_EXPRESSIONS },
          reactionExpression: { type: 'string', enum: VALID_EXPRESSIONS },
          action: { type: 'string', enum: VALID_ACTIONS },
          energy: {
            type: 'string',
            enum: VALID_ENERGIES,
            description: 'Delivery/movement intensity: calm for whispers/questions/straight facts, normal for playful banter/teaching, hyper ONLY for big shocks, savage roasts, huge laughs, or dance finales.',
          },
          backdrop: { type: 'string', enum: VALID_BACKDROPS },
          cameraShot: { type: 'string', enum: VALID_SHOTS },
          sfx: { type: 'string', enum: VALID_SFX },
          prop: { type: 'string', enum: VALID_PROPS },
          transition: { type: 'string', enum: VALID_TRANSITIONS },
          comicStamp: { type: 'string', description: 'Short 1-word comic punch stamp (e.g. JUGAAD!, WAIT?!, FACT!, HAHA!, OH NO!)' },
          durationSec: { type: 'number', description: 'Scene duration between 3.5 and 8 seconds' },
          popupLabel: { type: 'string', description: 'Short 1-2 word kicker label for the educational board' },
          popupTitle: { type: 'string', description: 'Short 2-4 word educational popup headline' },
          popupFact: { type: 'string', description: 'Concise factual formula, number, or comparison (max 14 words)' },
          infographic: {
            type: 'object',
            description: 'Visual educational graphic for the upper stage board. Vary layouts across consecutive scenes!',
            properties: {
              layout: { type: 'string', enum: VALID_INFOGRAPHIC_LAYOUTS },
              diagramTheme: { type: 'string', enum: VALID_DIAGRAM_THEMES },
              leftTitle: { type: 'string', description: 'Short header for myth/claim box (comparison layout)' },
              leftText: { type: 'string', description: 'Short claim text (comparison layout)' },
              rightTitle: { type: 'string', description: 'Short header for truth/fact box (comparison layout)' },
              rightText: { type: 'string', description: 'Short accurate truth text (comparison layout)' },
              items: {
                type: 'array',
                description: '2-4 short items for stat_bars, steps, or formula layouts',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    value: { type: 'string' },
                    numericValue: { type: 'number' },
                  },
                  required: ['label', 'value'],
                },
              },
            },
            required: ['layout'],
          },
        },
        required: [
          'speaker',
          'dialogue',
          'captionText',
          'voiceStyle',
          'expression',
          'reactionExpression',
          'action',
          'backdrop',
          'cameraShot',
          'sfx',
          'prop',
          'transition',
          'comicStamp',
          'durationSec',
          'popupLabel',
          'popupTitle',
          'popupFact',
          'infographic',
        ],
      },
    },
  },
  required: ['title', 'logline', 'educationalTakeaway', 'styleContract', 'scenes'],
};

app.post('/api/generate-reel', async (req, res) => {
  try {
    const body = req.body ?? {};
    const idea = typeof body.idea === 'string' ? body.idea.trim() : '';
    const script = typeof body.script === 'string' ? body.script.trim() : '';
    const tone = typeof body.tone === 'string' ? body.tone : 'notorious_comedy';
    const languageMix = typeof body.languageMix === 'string' ? body.languageMix : 'marwadi_hinglish';
    const targetDuration = Math.min(75, Math.max(15, Number(body.targetDuration) || 30));

    if (!idea && !script) {
      res.status(400).json({ error: 'Please enter an educational idea or a script first.' });
      return;
    }

    const sceneCount = Math.max(4, Math.min(9, Math.round(targetDuration / 5.5)));

    const languageGuidance =
      languageMix === 'marwadi_hinglish'
        ? 'Use hilarious natural Marwadi-flavoured Hinglish (light authentic words like "ghano", "arre bhaisaab", "mharo", "thodo", "chokho", "bhabi sa", "kya kar ryau hai", "bataau?") mixed with crisp easy-to-understand Hindi & English educational terms.'
        : languageMix === 'rajasthani_hindi'
        ? 'Use witty conversational Rajasthani-touched Hindi in Roman script (easy to read and speak clearly by TTS) with clear simple English for technical/math terms.'
        : 'Use super punchy, notorious modern funny Hinglish with desi household metaphors, playful roasting, and crisp educational punchlines.';

    const systemInstruction = [
      'You are the showrunner, stand-up roast writer, and animation director of Kathputli Reel Studio, following OMEGA Studio v3.0 production discipline.',
      'Your two permanent hero characters are Rajasthani wooden Katputli puppets:',
      '1. Bantu Bhaiyaa (male): Overconfident, shamelessly dramatic, hilarious Jaipur Marwadi uncle in a red-gold bandhani turban, glasses, peacock waistcoat, moustache, goofy gap teeth. He ALWAYS brags like he outsmarted Ambani or Einstein, pulls out wild desi jugaad logic, gets brutally exposed, and panics comically.',
      '2. Babli Bhabi (female): Razor-sharp, fearless, savage-roasting typical Indian bhabi in a hot-pink mirror-work lehenga with sunglasses on her head, jhumkas, and swirl cheeks. She destroys Bantu with lightning-fast desi comebacks, hilarious metaphors (shaadi buffet, maama ji ka sasural, mohalla WhatsApp group, chai-tapri calculator, padosan aunty, WhatsApp university), and drops the real mind-blowing educational truth!',
      'COMEDY & ROASTING MANDATE (CRITICAL):',
      '- Make EVERY single line genuinely laugh-out-loud funny — zero boring textbook narration! Set up a ridiculous Bantu boast, then hit him with a savage Babli roast, a funny self-realization panic, and a killer callback punchline in the finale.',
      '- Give comicStamp savage 1-word punch energy (ROASTED!, CHUNA!, BURN!!, GENIUS?!, POPAT!, SCAM!, HAHA!).',
      '- Use crisp, playful, family-safe Indian household roasting (teasing ego, bad math, jugaad pride — never abusive or vulgar).',
      'Structure rules (OMEGA vertical Reel):',
      '- Scene 1 (MANDATORY SWAG ENTRY): MUST be `speaker: "bantu"`, `action: "slide_in"`, `energy: "normal"`. Bantu enters on a Rajasthani dholak beat, introduces himself in hilarious Marwadi swag (e.g., "Padhaaro sa! Naam hai Bantu Bhaiyaa — Jaipur ka asli dimaag..."), AND hooks the viewer straight into the topic!',
      '- Scene 2 (MANDATORY SWAG ENTRY): MUST be `speaker: "babli"`, `action: "slide_in"`, `energy: "normal"`. Babli enters on a sparkling Rajasthani ghungroo beat, introduces herself in sassy bhabi swag (e.g., "Hatt re hero! Main hoon Babli Bhabi — chai-tapri ki CA..."), AND immediately roasts Bantu\'s claim!',
      '- Prefer single-speaker scenes (`bantu` or `babli`) for explanations so the opposite half of the screen showcases the big infographic illustration clearly! Save `speaker: "both"` for the funny finale!',
      '- Every scene MUST have a distinct cameraShot, high-contrast action, vivid expression + reactionExpression that STRICTLY matches the emotion of that exact spoken line, matching painted backdrop, and punchy SFX sting.',
      '- Visual teaching (CRITICAL): Every scene MUST include a rich `infographic` object to explain the concept visually! Alternate layouts across scenes between `comparison`, `stat_bars` (with `numericValue`), `formula` (3-4 pill equation breakdown), `steps` (3-4 step visual flowchart), and `diagram` (pick the closest `diagramTheme`!). Use `card` sparingly.',
      '- Factual integrity: Every educational fact, formula, or number MUST be accurate. Label analogies clearly as fun analogies.',
      '- Use natural TTS vocal bursts sparingly inside dialogue (`<laugh>`, `<gasp>`, `<sigh>`, `<breath>`), NEVER inside captionText.',
      '- CRITICAL CAPTION MATCH: `captionText` MUST match `dialogue` word-for-word (only removing `<tags>` and `Bantu:`/`Babli:` prefixes). Never paraphrase, summarize, or drop words!',
      '- CRITICAL ENERGY CONTRAST: Characters must act like real, expressive people — NOT hyper maniacs in every scene! Use `calm` for questions/whispers/math checks, `normal` for intros/banter/explanations, and save `hyper` ONLY for shock punchlines, big laughs, and finale dances.',
      languageGuidance,
    ].join('\n');

    const prompt = [
      `Target duration: ~${targetDuration} seconds across ${sceneCount} punchy scenes.`,
      `Comedy tone: ${tone}.`,
      idea ? `Educational Idea / Topic: ${idea}` : '',
      script ? `User's Draft Script / Notes (adapt and supercharge comedy, timing, expressions, and scenes while keeping core facts):\n${script}` : '',
      'Create the complete structured reel production manifest now.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: reelResponseSchema,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty script response. Please try again.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    // Guarantee iconic swag entry slide_in on first Bantu & first Babli scene of EVERY generated reel!
    if (Array.isArray(parsed.scenes)) {
      let bantuEntered = false;
      let babliEntered = false;
      for (const sc of parsed.scenes) {
        if (sc.speaker === 'bantu' && !bantuEntered) {
          bantuEntered = true;
          sc.action = 'slide_in';
          sc.expression = 'shy_smug';
          if (sc.energy === 'hyper') sc.energy = 'normal';
        } else if (sc.speaker === 'babli' && !babliEntered) {
          babliEntered = true;
          sc.action = 'slide_in';
          sc.expression = 'shy_smug';
          if (sc.energy === 'hyper') sc.energy = 'normal';
        }
      }
    }
    res.json({ reel: parsed });
  } catch (err) {
    console.error('[generate-reel error]', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/generate-voice', async (req, res) => {
  try {
    const body = req.body ?? {};
    const speaker = body.speaker === 'babli' ? 'babli' : body.speaker === 'both' ? 'both' : 'bantu';
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const style = typeof body.style === 'string' ? body.style.trim() : '';
    const bantuVoiceName = typeof body.bantuVoice === 'string' ? body.bantuVoice : 'Puck';
    const babliVoiceName = typeof body.babliVoice === 'string' ? body.babliVoice : 'Kore';
    const bantuStyle = typeof body.bantuStyle === 'string' ? body.bantuStyle.trim() : '';
    const babliStyle = typeof body.babliStyle === 'string' ? body.babliStyle.trim() : '';

    if (!text) {
      res.status(400).json({ error: 'Dialogue text is required to generate voice audio.' });
      return;
    }

    const isBoth = speaker === 'both';
    const parsedParts: Array<{ name: 'Bantu Bhaiyaa' | 'Babli Bhabi'; line: string }> = [];
    if (isBoth) {
      const regex = /(Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:\s*([^]+?)(?=(?:Bantu(?:\s*Bhaiyaa)?|Babli(?:\s*Bhabi)?)\s*:|$)/gi;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const who = match[1].toLowerCase().startsWith('babli') ? 'Babli Bhabi' : 'Bantu Bhaiyaa';
        const line = match[2].trim();
        if (line) parsedParts.push({ name: who, line });
      }
    }

    const uniqueSpeakers = new Set(parsedParts.map((p) => p.name));
    let audioBase64 = '';
    let mimeType = 'audio/wav';
    let modelUsed = 'gemini-3.8-flash-lite-tts';
    let usedFallback = false;

    const DEFAULT_VILLAGE_BANTU =
      'Authentic, hilarious typical Indian village Rajasthani Marwadi chacha/tau talking over kulhad chai at a village chaupal. Earthy rustic warmth, funny slightly nasal countryside twang, bouncy singsong rhythm, theatrical pauses, cheeky throat chuckles, overconfident swagger that cracks into a panicky squeak when roasted.';
    const DEFAULT_VILLAGE_BABLI =
      'Authentic, super funny typical Indian village desi bhabi talking loudly across the courtyard wall. Lively earthy warmth, sharp fast-talking household sass, big playful pitch swings, dramatic gasps, spontaneous village giggles, witty theatrical taunts.';

    if (isBoth && uniqueSpeakers.size >= 2) {
      try {
        const phoneticParts = await Promise.all(
          parsedParts.map(async (p) => ({
            ...p,
            spokenLine: await prepareSpokenIndianText(p.line, p.name, true),
          })),
        );
        const interaction = await audioAi.interactions.create({
          model: 'gemini-3.8-flash-tts',
          input: phoneticParts.map((p) => ({
            type: 'text',
            text: `${p.name === 'Bantu Bhaiyaa' ? 'Bantu' : 'Babli'}: ${p.spokenLine}`,
            annotations: [
              {
                type: 'speech_metadata',
                speaker: p.name === 'Bantu Bhaiyaa' ? 'Bantu' : 'Babli',
                style:
                  p.name === 'Bantu Bhaiyaa'
                    ? `${bantuStyle || DEFAULT_VILLAGE_BANTU} Line mood: ${style || 'funny village banter'}. ${VILLAGE_ANTI_AI_RULES}`
                    : `${babliStyle || DEFAULT_VILLAGE_BABLI} Line mood: ${style || 'sassy funny village roast'}. ${VILLAGE_ANTI_AI_RULES}`,
              },
            ],
          })),
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: 'Bantu', voice: bantuVoiceName },
                { speaker: 'Babli', voice: babliVoiceName },
              ],
            },
          },
          store: false,
        });
        const audio = interaction.output_audio;
        if (!audio?.data) {
          throw new Error('Gemini TTS returned no audio data. Please try again.');
        }
        audioBase64 = audio.data;
        mimeType = audio.mime_type || 'audio/wav';
        modelUsed = 'gemini-3.8-flash-tts';
      } catch (multiErr) {
        if (!isRateLimitError(multiErr)) throw multiErr;
        console.warn('[generate-voice] gemini-3.8-flash-tts rate-limited; stitching parts via gemini-3.8-flash-lite-tts');
        usedFallback = true;
        modelUsed = 'gemini-3.8-flash-lite-tts';
        const pcmSegments: Buffer[] = [];
        let sampleRate = 24000;
        for (const p of parsedParts) {
          const isBabli = p.name === 'Babli Bhabi';
          const voice = isBabli ? babliVoiceName : bantuVoiceName;
          const partStyle = isBabli
            ? `${babliStyle || DEFAULT_VILLAGE_BABLI} Line mood: ${style || 'sassy funny village roast'}.`
            : `${bantuStyle || DEFAULT_VILLAGE_BANTU} Line mood: ${style || 'funny village banter'}.`;
          const partWav = await generateSingleLiteVoice(p.line, voice, partStyle, p.name);
          const extracted = extractWavPcm(partWav);
          sampleRate = extracted.sampleRate;
          if (pcmSegments.length > 0) {
            // Brief natural beat (160ms) between alternating puppet speakers.
            pcmSegments.push(Buffer.alloc(Math.round(sampleRate * 0.16) * 2));
          }
          pcmSegments.push(extracted.pcm);
        }
        const combinedWav = wrapPcmAsWav(Buffer.concat(pcmSegments), sampleRate);
        audioBase64 = combinedWav.toString('base64');
        mimeType = 'audio/wav';
      }
    } else {
      const singleLine = parsedParts.length === 1 ? parsedParts[0].line : text;
      const isBabli =
        parsedParts.length === 1
          ? parsedParts[0].name === 'Babli Bhabi'
          : speaker === 'babli';
      const chosenVoice = isBabli ? babliVoiceName : bantuVoiceName;
      const basePersona = isBabli
        ? babliStyle || DEFAULT_VILLAGE_BABLI
        : bantuStyle || DEFAULT_VILLAGE_BANTU;
      const combinedStyle = style ? `${basePersona} Line delivery: ${style}.` : basePersona;

      // Single-speaker uses high-throughput gemini-3.8-flash-lite-tts with hi-IN + Devanagari phonetics.
      const wavBuf = await generateSingleLiteVoice(
        singleLine,
        chosenVoice,
        combinedStyle,
        isBabli ? 'Babli Bhabi' : 'Bantu Bhaiyaa',
      );
      audioBase64 = wavBuf.toString('base64');
      mimeType = 'audio/wav';
      modelUsed = 'gemini-3.8-flash-lite-tts';
    }

    res.json({
      audioBase64,
      mimeType,
      sampleRate: 24000,
      modelUsed,
      usedFallback,
    });
  } catch (err) {
    console.error('[generate-voice error]', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kathputli Reel Studio running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
