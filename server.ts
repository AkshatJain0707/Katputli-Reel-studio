import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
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
    const retryHint = retryMatch ? ` Retry in ${retryMatch[1].trim()}` : ' Please retry later';
    const isDaily = /per day|10 requests/i.test(raw);
    return {
      status: 429,
      message: isDaily
        ? `Free Tier daily TTS limit reached (10 requests/day).${retryHint}, or add a billing-enabled Gemini API key in Settings > Secrets.`
        : `Voice rate limit reached.${retryHint}, or use a billing-enabled Gemini API key in Settings > Secrets.`,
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
  if (/<laugh>/i.test(text)) hints.push('burst into genuine infectious desi chuckling');
  if (/<gasp>/i.test(text)) hints.push('sharp startled intake of breath in shock');
  if (/<sigh>/i.test(text)) hints.push('long theatrical exasperated comedy sigh');
  if (/<breath>/i.test(text)) hints.push('dramatic comedic pause before punchline');
  // Preserve real vocal interjections for lite-tts so laughs/gasps/sighs are AUDIBLY acted rather than deleted!
  const cleanText = text
    .replace(/<laugh>/gi, ' हा-हा-हा! ')
    .replace(/<gasp>/gi, ' अरे-रे! ')
    .replace(/<sigh>/gi, ' हाय... ')
    .replace(/<breath>/gi, ' ... ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    cleanText: cleanText || text.trim(),
    cue: hints.length > 0 ? ` Vocal acting beats: ${hints.join(', ')}.` : '',
  };
}

function buildLineEmotionalArc(text: string): string {
  const arcs: string[] = [];
  if (/\?!|!\?|chuna|barbaad|kahan|beizzati|popat/i.test(text)) {
    arcs.push('swing wildly from squinting disbelief straight into soaring cracked-voice panicked drama');
  }
  if (/\.\.\./.test(text)) {
    arcs.push('stretch suspense dramatically on "..." beats then burst lightning-fast on the punchline');
  }
  if (/\?/.test(text)) {
    arcs.push('give classic Indian rising eyebrow-lift lilt ("...है ना? / ...क्या?") on questions');
  }
  if (/padhaaro|ambani|hero|zero|genius|dimaag/i.test(text)) {
    arcs.push('boom proudly like a goofy village hero flexing over kulhad chai with chest puffed out');
  }
  if (/hatt|maama|sasural|whatsapp|buffet|pol khol|ca sahab|warna|phokat/i.test(text)) {
    arcs.push('deliver blistering typical Indian mohalla teasing sass with cheeky mock-innocence and sparkling giggles');
  }
  if (/63,?500|68,?000|18%|gst|fee/i.test(text)) {
    arcs.push('punch numbers with stunned theatrical shock as if reading the electricity bill in summer');
  }
  return arcs.length > 0
    ? ` DESI EMOTIONAL ROLLERCOASTER: ${arcs.join('; ')}.`
    : ' DESI EMOTIONAL ROLLERCOASTER: swing pitch, speed, warmth, and playful sighs like a live Rajasthani puppet-master, NEVER monotone.';
}

/** Gently normalizes 16-bit mono PCM volume so alternating Bantu & Babli clips sit evenly in the same courtyard! */
function normalizePcmLoudness(pcm: Buffer, targetRms = 0.22): Buffer {
  const sampleCount = Math.floor(pcm.length / 2);
  if (sampleCount < 16) return pcm;
  let sumSq = 0;
  for (let i = 0; i < sampleCount; i++) {
    const s = pcm.readInt16LE(i * 2) / 32768;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / sampleCount);
  if (rms < 0.01) return pcm;
  const gain = Math.min(2.2, Math.max(0.55, targetRms / rms));
  const out = Buffer.allocUnsafe(pcm.length);
  for (let i = 0; i < sampleCount; i++) {
    const v = Math.round(pcm.readInt16LE(i * 2) * gain);
    out.writeInt16LE(Math.max(-32767, Math.min(32767, v)), i * 2);
  }
  return out;
}

/** Smooth 14ms cosine fade-in/out on 16-bit mono PCM chunks to eliminate clicks/pops between alternating speakers. */
function fadePcmEdges(pcm: Buffer, sampleRate: number, fadeMs = 14): Buffer {
  const sampleCount = Math.floor(pcm.length / 2);
  const fadeSamples = Math.min(Math.floor(sampleCount / 4), Math.floor((sampleRate * fadeMs) / 1000));
  if (fadeSamples < 4) return pcm;
  const out = Buffer.from(pcm);
  for (let i = 0; i < fadeSamples; i++) {
    const w = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
    const headVal = Math.round(out.readInt16LE(i * 2) * w);
    out.writeInt16LE(Math.max(-32767, Math.min(32767, headVal)), i * 2);
    const tailIdx = sampleCount - 1 - i;
    const tailVal = Math.round(out.readInt16LE(tailIdx * 2) * w);
    out.writeInt16LE(Math.max(-32767, Math.min(32767, tailVal)), tailIdx * 2);
  }
  return out;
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
  [/\bpadhaaro\b/gi, 'पधारो'],
  [/\bjugaad\b/gi, 'जुगाड़'],
  [/\bchakkar\b/gi, 'चक्कर'],
  [/\bpaisa\b/gi, 'पैसा'],
  [/\bpaiso\b/gi, 'पैसो'],
  [/\brupaye\b/gi, 'रुपये'],
  [/\bbataau\b/gi, 'बताऊँ'],
  [/\btharo\b/gi, 'थारो'],
  [/\bdost\b/gi, 'दोस्त'],
  [/\btamasha\b/gi, 'तमाशा'],
  [/\bbill\b/gi, 'बिल'],
  [/\bdiscount\b/gi, 'डिस्काउंट'],
  [/\binterest\b/gi, 'इंटरेस्ट'],
  [/\b63,?500\b/g, 'तिरेसठ हज़ार पाँच सौ'],
  [/\b60,?000\b/g, 'साठ हज़ार'],
  [/\b56,?000\b/g, 'छप्पन हज़ार'],
  [/\b50,?000\b/g, 'पचास हज़ार'],
  [/\bScout\s*OP\b/gi, 'स्काउट ओपी'],
  [/\bLove\s*Gill\b/gi, 'लवगिल'],
  [/\bdelulu\b/gi, 'डेलूलू'],
  [/\bsituationship\b/gi, 'सिचुएशनशिप'],
  [/\bred\s+flag\b/gi, 'रेड फ्लैग'],
  [/\bgreen\s+flag\b/gi, 'ग्रीन फ्लैग'],
  [/\baura\b/gi, 'ऑरा'],
  [/\bghost\b/gi, 'घोस्ट'],
  [/\bpookie\b/gi, 'पूकी'],
  [/\bkalesh\b/gi, 'कलेश'],
  [/\bno\s+cap\b/gi, 'नो कैप'],
  [/\bInsta\b/gi, 'इंस्टा'],
  [/\bcooked\b/gi, 'कुक्ड'],
  [/\b18%/g, 'अठारह परसेंट'],
  [/\b0%/g, 'ज़ीरो परसेंट'],
  [/\bzero\b/gi, 'ज़ीरो'],
  [/\bcash\b/gi, 'कैश'],
  [/\bphone\b/gi, 'फोन'],
  [/\bbank\b/gi, 'बैंक'],
  [/\bfee\b/gi, 'फीस'],
  [/\bprocessing\b/gi, 'प्रोसेसिंग'],
  [/\binfluencer\b/gi, 'इन्फ्लुएंसर'],
  [/\bfinance\b/gi, 'फाइनेंस'],
  [/\bcomment(s)?\b/gi, 'कमेंट्स'],
  [/\breels?\b/gi, 'रील'],
  [/\bpatch[\s-]?up\b/gi, 'पैच-अप'],
  [/\baesthetic\b/gi, 'एस्थेटिक'],
  [/\btea\s+spill\b/gi, 'टी स्पिल'],
  [/\breal\s+talk\b/gi, 'रियल टॉक'],
  [/\bmain[\s-]character\b/gi, 'मेन कैरेक्टर'],
  [/\benergy\b/gi, 'एनर्जी'],
  [/\bsixty\s+thousand\b/gi, 'साठ हज़ार'],
  [/\bfour\s+thousand\b/gi, 'चार हज़ार'],
  [/\bten\s+thousand\b/gi, 'दस हज़ार'],
  [/\bminus\b/gi, 'माइनस'],
  [/\btotally\b/gi, 'टोटली'],
  [/\bbro\b/gi, 'ब्रो'],
  [/\bfollow\b/gi, 'फॉलो'],
  [/\binformation\b/gi, 'इंफॉर्मेशन'],
  [/\bfor\s+more\s+such\b/gi, 'फॉर मोर सच'],
  [/\b(?:Bantu|Bunty)\s+Babli\s+ki\s+Kaksha\b/gi, 'बंटू बबली की कक्षा'],
  [/\bBantu\s+Bhaiyaa\b/gi, 'बंटू भैया'],
  [/\bBabli\s+Bhabi\b/gi, 'बबली भाभी'],
  [/\bAmbani\b/gi, 'अंबानी'],
  [/\bJaipur\b/gi, 'जयपुर'],
];

function normalizeRomanHinglishFallback(text: string): string {
  let out = text;
  for (const [pattern, replacement] of HINGLISH_PHONETIC_FALLBACK) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

const TTS_CACHE_DIR = path.resolve(__dirname, '.cache', 'tts');
const ttsMemoryCache = new Map<string, Buffer>();
const phoneticMemoryCache = new Map<string, string>();
let heliumPhoneticCooldownUntil = 0;
let liteTtsCooldownUntil = 0;
let flashTtsCooldownUntil = 0;

function ensureTtsCacheDir(): void {
  try {
    if (!fs.existsSync(TTS_CACHE_DIR)) {
      fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
    }
  } catch {
    // Non-fatal if cache dir cannot be created
  }
}

function getTtsCacheKey(payload: Record<string, string>): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function readCachedTtsWav(cacheKey: string): Buffer | null {
  const mem = ttsMemoryCache.get(cacheKey);
  if (mem) return mem;
  try {
    const filePath = path.join(TTS_CACHE_DIR, `${cacheKey}.wav`);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.length > 44) {
        if (ttsMemoryCache.size > 80) {
          const oldest = ttsMemoryCache.keys().next().value;
          if (oldest) ttsMemoryCache.delete(oldest);
        }
        ttsMemoryCache.set(cacheKey, buf);
        return buf;
      }
    }
  } catch {
    // Ignore disk read error
  }
  return null;
}

function writeCachedTtsWav(cacheKey: string, wavBuf: Buffer): void {
  if (wavBuf.length <= 44) return;
  if (ttsMemoryCache.size > 80) {
    const oldest = ttsMemoryCache.keys().next().value;
    if (oldest) ttsMemoryCache.delete(oldest);
  }
  ttsMemoryCache.set(cacheKey, wavBuf);
  try {
    ensureTtsCacheDir();
    fs.writeFileSync(path.join(TTS_CACHE_DIR, `${cacheKey}.wav`), wavBuf);
  } catch {
    // Ignore disk write error
  }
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
  const cacheKey = `${speakerLabel}|${keepTags ? '1' : '0'}|${input}`;
  const cached = phoneticMemoryCache.get(cacheKey);
  if (cached) return cached;

  // Circuit-breaker: if gemini-helium is rate-limited/exhausted, fall back INSTANTLY (0ms)!
  if (heliumPhoneticCooldownUntil > Date.now()) {
    return normalizeRomanHinglishFallback(input);
  }

  try {
    const tagInstruction = keepTags
      ? 'Keep vocal burst tags like <laugh>, <gasp>, <sigh>, <breath> in their exact positions.'
      : 'Remove any angle-bracket tags like <laugh>, <gasp>, <sigh>, <breath>.';
    const llmPromise = ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: [
        'You are an expert Rajasthani / North-Indian village comedy dialogue phoneticizer for native Indian TTS.',
        'Convert the given Roman Hinglish/Marwadi line into vivid, super-natural Devanagari script so a TTS voice actor speaks it with unmistakable typical Indian village fluency and zero robotic English flatness.',
        'RULES:',
        '- Preserve EVERY single word, joke, number, and meaning exactly. Do NOT translate, summarize, shorten, or add extra words.',
        '- Render Hindi/Marwadi words with authentic rustic North-Indian / Rajasthani spelling & cadence (e.g., bhaisaab -> भईसाब, mharo -> म्हारो, bhabi -> भाभी, ryau -> रह्यो, bis -> बीस, chuna -> चूना, beizzati -> बेइज़्ज़ती, phokat -> फोकट, bhandara -> भंडारा, jhol -> झोल, padhaaro sa -> पधारो सा, hatt re -> हट रे).',
        '- Transliterate ALL English loanwords, acronyms, Instagram slang, and creator names into exact Devanagari so the actor pronounces them in genuine small-town Indian style (e.g., Zero -> ज़ीरो, Interest -> इंटरेस्ट, Phone -> फोन, EMI -> ई-एम-आई, GST -> जी-एस-टी, CA -> सी-ए, WhatsApp -> व्हाट्सऐप, Insta -> इंस्टा, Scout OP -> स्काउट ओपी, LoveGill -> लवगिल, delulu -> डेलूलू, situationship -> सिचुएशनशिप, red flag -> रेड फ्लैग, green flag -> ग्रीन फ्लैग, aura -> ऑरा, pookie -> पूकी, ghost -> घोस्ट, cooked -> कुक्ड, no cap -> नो कैप, kalesh -> कलेश, tea spill -> टी स्पिल, Discount -> डिस्काउंट, Processing fee -> प्रोसेसिंग फी, Cash -> कैश).',
        '- Write numerals out in natural spoken Hindi words (e.g., 63,500 -> तिरेसठ हज़ार पाँच सौ, 18% -> अठारह परसेंट, 60,000 -> साठ हज़ार).',
        '- Insert natural, fluent Indian acting punctuation (commas only for real breathing pauses, `...` for comedic suspense holds, `?!` for shocked disbelief). Keep phrases connected and conversational, NEVER choppy word-by-word breaks.',
        `- ${tagInstruction}`,
        '- Output ONLY the converted Devanagari line. No quotes, no explanations.',
      ].join('\n'),
      input: `Speaker: ${speakerLabel}\nLine: ${input}`,
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
    });
    // Race with a crisp 4.5s timeout so SDK 429 retry-backoff can NEVER stall voice generation!
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timerId = setTimeout(() => reject(new Error('PHONETIC_TIMEOUT')), 4500);
    });
    let resp;
    try {
      resp = await Promise.race([llmPromise, timeoutPromise]);
    } finally {
      if (timerId) clearTimeout(timerId);
    }
    const out = resp.output_text?.trim().replace(/^["'`]+|["'`]+$/g, '');
    if (out && out.length >= Math.max(4, input.length * 0.25)) {
      if (phoneticMemoryCache.size > 300) {
        const oldest = phoneticMemoryCache.keys().next().value;
        if (oldest) phoneticMemoryCache.delete(oldest);
      }
      phoneticMemoryCache.set(cacheKey, out);
      return out;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isDaily = /per day|20 requests|retry in\s+\d+h/i.test(msg);
    if (isRateLimitError(err) || msg === 'PHONETIC_TIMEOUT') {
      // Cool down gemini-helium immediately so subsequent scenes finish in seconds!
      heliumPhoneticCooldownUntil = Date.now() + (isDaily ? 60 * 60_000 : 10 * 60_000);
    }
    console.warn('[tts-phoneticize fallback]', msg);
  }
  return normalizeRomanHinglishFallback(input);
}

const VILLAGE_ANTI_AI_RULES =
  'ULTRA-INDIAN ACTING MANDATE: Perform like a legendary Rajasthani Katputli Bhat puppeteer & village nukkad-natak comedian recording LIVE in a bustling Jaipur mohalla: ZERO AI flatness, ZERO Western accent, ZERO newsreader tone! Deliver phrases just a little BRISK, lively, and super FLUENT with crisp comedic timing: tight snappy pauses on "..." and "!" beats so jokes land punchily without dragging, breathe naturally between sentences, nail crisp retroflex ट/ड/ण/ड़/ढ़ consonants, playful rising Hindi question melodies, sudden whispered gossip drops exploding into booming punchlines, genuine throat-chuckles, and lovable rustic warmth even on English loanwords.';

async function generateSingleLiteVoice(
  text: string,
  voice: string,
  style: string,
  speakerLabel = 'Speaker',
): Promise<Buffer> {
  const { cleanText, cue } = stripVocalTagsForLite(text);
  const spokenText = await prepareSpokenIndianText(cleanText, speakerLabel, false);
  const arcCue = buildLineEmotionalArc(text);
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: spokenText,
        annotations: [
          {
            type: 'speech_metadata',
            style: `${style}${cue}${arcCue} ${VILLAGE_ANTI_AI_RULES}`.trim(),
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

async function generateSingleFlashTtsVoice(
  text: string,
  isBabli: boolean,
  bantuVoice: string,
  babliVoice: string,
  style: string,
): Promise<Buffer> {
  const speakerShort = isBabli ? 'Babli' : 'Bantu';
  const speakerLabel = isBabli ? 'Babli Bhabi' : 'Bantu Bhaiyaa';
  const spokenText = await prepareSpokenIndianText(text, speakerLabel, true);
  const arcCue = buildLineEmotionalArc(text);
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-tts',
    input: [
      {
        type: 'text',
        text: `${speakerShort}: ${spokenText}`,
        annotations: [
          {
            type: 'speech_metadata',
            speaker: speakerShort,
            style: `${style}${arcCue} ${VILLAGE_ANTI_AI_RULES}`.trim(),
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: {
        // Always include both speakers so multi_speaker_voice_config satisfies >= 2 speakers constraint
        speakers: [
          { speaker: 'Bantu', voice: bantuVoice },
          { speaker: 'Babli', voice: babliVoice },
        ],
      },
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
  'wave_greet',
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
            description: 'Detailed theatrical Indian acting direction describing the emotional arc (e.g., booming chest-thump brag into dramatic pause and cracked-voice panic, or rapid teasing roast with bubbly giggle).',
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
      'COMEDY & ROASTING MANDATE (CRITICAL, AIM FOR 2-3 MILLION VIEWS VIRALITY):',
      '- FIRST 2 SECONDS SCROLL-STOPPER HOOK: Scene 1 MUST open with an outrageous, hilarious, curiosity-sparking boast or myth + immediate visual contrast so viewers stop scrolling instantly!',
      '- COMEDY ESCALATION ARC: Build an irresistible 5-beat rhythm across the reel: (1) absurd overconfident Bantu flex -> (2) savage Babli comparison roast using desi household analogies -> (3) Bantu crooked-specs sweat panic beat -> (4) big jaw-dropping visual diagram truth bomb -> (5) callback punchline finale where Bantu tries one more shameless jugaad and gets roasted together!',
      '- Make EVERY single line genuinely laugh-out-loud funny, zero boring textbook narration! Mix classic Indian household humor (shaadi buffet, maama ji ka sasural, mohalla WhatsApp group, chai-tapri calculator, padosan aunty, WhatsApp university) WITH viral modern Indian Instagram slang and playful pop-culture hooks.',
      '- TRENDING SLANG & INSTA POP-CULTURE HOOKS (CRITICAL FOR RETENTION): Naturally sprinkle 1-2 crisp Indian Reel slang words per scene (`delulu`, `red flag`, `green flag`, `situationship`, `ghost kar diya`, `aura minus`, `cooked`, `pookie`, `no cap`, `main-character energy`, `tea spill`, `kalesh`, `real talk`, `bro`, `POV`) AND include at least one lighthearted, playful, family-safe analogy referencing trending Indian Instagram relationship/creator buzz (for example: comparing a sneaky myth or blind trust to fans waiting on *Scout OP aur LoveGill* patch-up/relationship reels, trending Insta couple *kalesh*, aesthetic-vs-reality relationship reels, or classic breakup/patch-up drama). Keep all celebrity/creator nods strictly playful, respectful, non-defamatory, and tied directly to the educational joke!',
      '- Give comicStamp savage 1-word/2-word viral punch energy (DELULU!, RED FLAG!, COOKED!, AURA -10K, NO CAP!, ROASTED!, CHUNA!, POPAT!, TEA!).',
      '- Use crisp, playful, family-safe Indian household & Gen-Z roasting (teasing ego, bad math, jugaad pride, never abusive, vulgar, or defamatory).',
      'Structure rules (OMEGA vertical Reel):',
      '- Scene 1 (MANDATORY SWAG ENTRY): MUST be `speaker: "bantu"`, `action: "slide_in"`, `energy: "normal"`. Bantu enters on a Rajasthani dholak beat waving cheerfully, introduces himself in hilarious Marwadi swag (e.g., "Padhaaro sa! Naam hai Bantu Bhaiyaa, Jaipur ka asli dimaag..."), AND drops the scroll-stopper viral hook!',
      '- Scene 2 (MANDATORY SWAG ENTRY): MUST be `speaker: "babli"`, `action: "slide_in"`, `energy: "normal"`. Babli enters on a sparkling Rajasthani ghungroo beat with a joyful wave, introduces herself in sassy bhabi swag (e.g., "Hatt re hero! Main hoon Babli Bhabi, chai-tapri ki CA..."), AND immediately roasts Bantu\'s claim!',
      '- Prefer single-speaker scenes (`bantu` or `babli`) for explanations so the opposite half of the screen showcases the big infographic illustration clearly! Save `speaker: "both"` for the funny callback finale, and use `wave_greet` or `pop_in` for enthusiastic welcoming beats!',
      '- Every scene MUST have a distinct cameraShot, high-contrast action, vivid expression + reactionExpression that STRICTLY matches the emotion of that exact spoken line, matching painted backdrop, and punchy SFX sting.',
      '- Visual teaching (CRITICAL): Every scene MUST include a rich `infographic` object to explain the concept visually! Alternate layouts across scenes between `comparison`, `stat_bars` (with `numericValue`), `formula` (3-4 pill equation breakdown), `steps` (3-4 step visual flowchart), and `diagram` (pick the closest `diagramTheme`!). Use `card` sparingly.',
      '- Factual integrity: Every educational fact, formula, or number MUST be accurate. Label analogies clearly as fun analogies.',
      '- Use expressive TTS vocal bursts inside dialogue (`<laugh>`, `<gasp>`, `<sigh>`, `<breath>`) and comedic ellipses (`...`, `?!`) for authentic Indian acting pauses and reactions. NEVER include tags inside captionText, and NEVER use em dashes anywhere in any field.',
      '- FLUENT CONVERSATION & COORDINATION: Write natural, flowing, rhythmically balanced Hindi-English sentences (like real friends roasting at a Jaipur chai stall, NEVER robotic fragments). For `both` scenes, make Bantu set up a funny line ending with a beat pause (`...` or `?`) and have Babli immediately fire a razor-sharp callback roast!',
      '- CRITICAL CAPTION MATCH: `captionText` MUST match `dialogue` word-for-word (only removing `<tags>` and `Bantu:`/`Babli:` prefixes). Never paraphrase, summarize, or drop words!',
      '- MANDATORY OUTRO SIGN-OFF: The VERY LAST scene MUST end with a cheerful, warm closing line like: "For more such information, follow Bantu Babli ki Kaksha!" (and include the exact matching words in `captionText`).',
      '- CRITICAL ENERGY CONTRAST: Give every scene genuine theatrical rhythm. Use `calm` for sneaky whispers, `normal` for expressive swag banter & punchy teaching, and `hyper` for shocks, savage roasts, huge laughs, and finale dances!',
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
      // Strip any accidental em dashes & normalize Bunty -> Bantu across generated reel copy!
      const stripEmDash = (v: unknown) =>
        typeof v === 'string'
          ? v
              .replace(/\s*—\s*/g, ', ')
              .replace(/\bBunty\s+Babli\s+ki\s+Kaksha\b/gi, 'Bantu Babli ki Kaksha')
              .replace(/,\s*,+/g, ',')
              .trim()
          : v;
      for (const sc of parsed.scenes) {
        sc.dialogue = stripEmDash(sc.dialogue);
        sc.captionText = stripEmDash(sc.captionText);
        sc.voiceStyle = stripEmDash(sc.voiceStyle);
        sc.popupTitle = stripEmDash(sc.popupTitle);
        sc.popupFact = stripEmDash(sc.popupFact);
        sc.popupLabel = stripEmDash(sc.popupLabel);
      }
      // Guarantee mandatory Bantu Babli ki Kaksha outro line at the end of EVERY video!
      const last = parsed.scenes[parsed.scenes.length - 1];
      if (last && typeof last.dialogue === 'string') {
        if (!/bantu\s+babli\s+ki\s+kaksha/i.test(last.dialogue)) {
          const outroSpoken = 'For more such information, follow Bantu Babli ki Kaksha!';
          last.dialogue = `${last.dialogue.trim()} ${outroSpoken}`;
          if (typeof last.captionText === 'string' && !/bantu\s+babli\s+ki\s+kaksha/i.test(last.captionText)) {
            last.captionText = `${last.captionText.trim()} ${outroSpoken}`;
          }
          last.durationSec = Math.max(Number(last.durationSec) || 7.0, 8.8);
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

    const cacheKey = getTtsCacheKey({
      v: 'v8_insta_slang_trends',
      speaker,
      text,
      style,
      bantuVoice: bantuVoiceName,
      babliVoice: babliVoiceName,
      bantuStyle,
      babliStyle,
    });
    const cachedWav = readCachedTtsWav(cacheKey);
    if (cachedWav) {
      res.json({
        audioBase64: cachedWav.toString('base64'),
        mimeType: 'audio/wav',
        sampleRate: 24000,
        modelUsed: 'cache',
        usedFallback: false,
        cached: true,
      });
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
      'Peak-comedy Jaipur Marwadi village tau/bhaiyaa gossiping noisily over steaming kulhad chai! Overflowing with theatrical emotion: thick rustic desi twang, bouncy Rajasthani folk singsong melody, proud hero chest-thump bravado that suddenly cracks into hilarious squeaky wide-eyed panic when exposed by bhabi!';
    const DEFAULT_VILLAGE_BABLI =
      'Peak-comedy firecracker Indian village mohalla bhabi roasting across the haveli courtyard! Electrifying desi personality: bright earthy voice, rapid-fire neighborhood wit, mock-innocent eyebrow raises, dramatic eye-roll sighs, razor-sharp upward pitch snaps, and infectious courtyard cackles!';

    if (isBoth && uniqueSpeakers.size >= 2) {
      const stitchWithLite = async () => {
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
          try {
            const partWav = await generateSingleLiteVoice(p.line, voice, partStyle, p.name);
            const extracted = extractWavPcm(partWav);
            sampleRate = extracted.sampleRate;
            if (pcmSegments.length > 0) {
              // Snappy comedic turn-taking pause: crisp 160ms cut-in for Babli roasts, 250ms breath for Bantu replies
              const gapSec = isBabli ? 0.16 : 0.25;
              pcmSegments.push(Buffer.alloc(Math.round(sampleRate * gapSec) * 2));
            }
            pcmSegments.push(fadePcmEdges(normalizePcmLoudness(extracted.pcm), sampleRate, 14));
          } catch (partErr) {
            if (isRateLimitError(partErr)) {
              liteTtsCooldownUntil = Date.now() + 60_000;
            }
            throw partErr;
          }
        }
        // Clean brisk room-tail pause before scene change
        pcmSegments.push(Buffer.alloc(Math.round(sampleRate * 0.16) * 2));
        const combinedWav = wrapPcmAsWav(Buffer.concat(pcmSegments), sampleRate);
        audioBase64 = combinedWav.toString('base64');
        mimeType = 'audio/wav';
      };

      if (flashTtsCooldownUntil > Date.now() && liteTtsCooldownUntil <= Date.now()) {
        await stitchWithLite();
      } else {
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
          flashTtsCooldownUntil = Date.now() + 60_000;
          if (liteTtsCooldownUntil > Date.now()) throw multiErr;
          console.warn('[generate-voice] gemini-3.8-flash-tts rate-limited; stitching parts via gemini-3.8-flash-lite-tts');
          await stitchWithLite();
        }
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

      let wavBuf: Buffer;
      if (liteTtsCooldownUntil > Date.now() && flashTtsCooldownUntil <= Date.now()) {
        usedFallback = true;
        modelUsed = 'gemini-3.8-flash-tts';
        try {
          wavBuf = await generateSingleFlashTtsVoice(
            singleLine,
            isBabli,
            bantuVoiceName,
            babliVoiceName,
            combinedStyle,
          );
        } catch (flashErr) {
          if (isRateLimitError(flashErr)) {
            flashTtsCooldownUntil = Date.now() + 60_000;
          }
          throw flashErr;
        }
      } else {
        try {
          wavBuf = await generateSingleLiteVoice(
            singleLine,
            chosenVoice,
            combinedStyle,
            isBabli ? 'Babli Bhabi' : 'Bantu Bhaiyaa',
          );
          modelUsed = 'gemini-3.8-flash-lite-tts';
        } catch (liteErr) {
          if (!isRateLimitError(liteErr)) throw liteErr;
          liteTtsCooldownUntil = Date.now() + 60_000;
          if (flashTtsCooldownUntil > Date.now()) throw liteErr;
          console.warn('[generate-voice] gemini-3.8-flash-lite-tts rate-limited; falling back to gemini-3.8-flash-tts');
          usedFallback = true;
          modelUsed = 'gemini-3.8-flash-tts';
          try {
            wavBuf = await generateSingleFlashTtsVoice(
              singleLine,
              isBabli,
              bantuVoiceName,
              babliVoiceName,
              combinedStyle,
            );
          } catch (flashErr) {
            if (isRateLimitError(flashErr)) {
              flashTtsCooldownUntil = Date.now() + 60_000;
            }
            throw flashErr;
          }
        }
      }
      audioBase64 = wavBuf.toString('base64');
      mimeType = 'audio/wav';
    }

    writeCachedTtsWav(cacheKey, Buffer.from(audioBase64, 'base64'));

    res.json({
      audioBase64,
      mimeType,
      sampleRate: 24000,
      modelUsed,
      usedFallback,
      cached: false,
    });
  } catch (err) {
    console.error('[generate-voice error]', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (!isProduction) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
    data: {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Kathputli Reel Studio running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
