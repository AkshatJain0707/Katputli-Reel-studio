export type SpeakerId = 'bantu' | 'babli' | 'both';

export type ExpressionId =
  | 'mischievous'
  | 'shocked'
  | 'confused'
  | 'rofl'
  | 'eureka'
  | 'angry_roast'
  | 'shy_smug'
  | 'mindblown'
  | 'dramatic_cry'
  | 'scheming'
  | 'starry_eyes'
  | 'side_eye';

export type ActionId =
  | 'bounce_talk'
  | 'pop_in'
  | 'wave_greet'
  | 'scratch_head'
  | 'victory_dance'
  | 'shock_jump'
  | 'lean_whisper'
  | 'point_explain'
  | 'roast_shake'
  | 'facepalm_tilt'
  | 'spin_reveal'
  | 'slide_in'
  | 'mic_drop';

export type BackdropId =
  | 'haveli'
  | 'bazaar'
  | 'classroom'
  | 'chai_tapri'
  | 'desert_night'
  | 'science_lab'
  | 'news_studio'
  | 'puppet_stage';

export type CameraShotId =
  | 'wide'
  | 'medium'
  | 'close_bantu'
  | 'close_babli'
  | 'dutch_zoom'
  | 'pan_reveal'
  | 'dramatic_push'
  | 'whip_pan';

export type SfxId =
  | 'none'
  | 'dhol_hit'
  | 'boing'
  | 'record_scratch'
  | 'whoosh'
  | 'pop'
  | 'bell_ding'
  | 'gasp_sting'
  | 'drumroll'
  | 'tada'
  | 'coin_jingle'
  | 'rimshot'
  | 'horn_honk';

export type PropId =
  | 'none'
  | 'smartphone'
  | 'rupee_coins'
  | 'calculator'
  | 'chai_cup'
  | 'lightbulb'
  | 'magnifying_glass'
  | 'rocket'
  | 'atom'
  | 'onion'
  | 'megaphone'
  | 'books'
  | 'crown'
  | 'warning_sign';

export type TransitionId =
  | 'cut'
  | 'whip_flash'
  | 'iris_wipe'
  | 'gold_shimmer'
  | 'curtain_slash';

export type ReelTone =
  | 'notorious_comedy'
  | 'myth_buster'
  | 'exam_hack'
  | 'money_logic'
  | 'desi_science';

export type LanguageMix =
  | 'marwadi_hinglish'
  | 'funny_hinglish'
  | 'rajasthani_hindi';

export type VoiceOption = 'Puck' | 'Charon' | 'Fenrir' | 'Orus' | 'Kore' | 'Zephyr' | 'Aoede' | 'Leda';

export interface VoiceProfile {
  speaker: 'bantu' | 'babli';
  name: string;
  voice: VoiceOption;
  language: string;
  stylePrompt: string;
  pitchHint: number; // subtle WebAudio playback rate tuning if desired (0.9 - 1.15)
}

export interface StyleContract {
  style: string;
  shapeLanguage: string;
  materialLogic: string;
  palette: string;
  cadence: string;
  camera: string;
  sound: string;
  neverDo: string[];
}

export type InfographicLayout =
  | 'card'
  | 'stat_bars'
  | 'comparison'
  | 'steps'
  | 'formula'
  | 'diagram'
  | 'image';

export type DiagramTheme =
  | 'emi_leak'
  | 'compound_snowball'
  | 'onion_gas'
  | 'wifi_waves'
  | 'fan_sweat'
  | 'spicy_milk'
  | 'percent_pie'
  | 'process_cycle'
  | 'rocket_growth'
  | 'magnify_fact';

export interface InfographicItem {
  label: string;
  value: string;
  numericValue?: number; // used for stat_bars height scaling
  accent?: string;
}

export interface SceneInfographic {
  layout: InfographicLayout;
  diagramTheme?: DiagramTheme;
  leftTitle?: string;
  rightTitle?: string;
  leftText?: string;
  rightText?: string;
  items?: InfographicItem[];
  imageUrl?: string; // data URL or local image path for real concept art/photos
  imageCaption?: string;
}

export type ActionEnergy = 'auto' | 'calm' | 'normal' | 'hyper';

export type BackdropPatternId =
  | 'none'
  | 'jaali_arches'
  | 'jharokha'
  | 'mela_stripes'
  | 'polka_mandala'
  | 'starfield'
  | 'brick_courtyard'
  | 'chalk_grid'
  | 'speed_rays';

export interface CustomBackdropConfig {
  enabled?: boolean;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  floorColor: string;
  accentColor: string;
  curtainColor: string;
  showCurtains: boolean;
  showToran: boolean;
  showFairyLights: boolean;
  showSpotlight: boolean;
  showMotes: boolean;
  pattern: BackdropPatternId;
  glowIntensity: number; // 0 to 1
  customImageUrl?: string;
  customImageDim?: number; // 0 to 0.85
}

export interface ReelScene {
  id: string;
  speaker: SpeakerId;
  dialogue: string;
  captionText: string;
  voiceStyle: string;
  expression: ExpressionId;
  reactionExpression: ExpressionId;
  autoSyncExpression?: boolean;
  energy?: ActionEnergy;
  action: ActionId;
  backdrop: BackdropId;
  customBackdrop?: CustomBackdropConfig;
  cameraShot: CameraShotId;
  sfx: SfxId;
  prop?: PropId;
  transition?: TransitionId;
  comicStamp?: string;
  durationSec: number;
  popupTitle: string;
  popupFact: string;
  popupLabel: string;
  infographic?: SceneInfographic;
  audioUrl?: string; // blob URL or data URL for generated WAV
  audioBase64?: string;
  audioMimeType?: string;
  audioDurationSec?: number;
  voiceSignature?: string;
}

export interface ReelProject {
  id: string;
  title: string;
  topic: string;
  logline: string;
  educationalTakeaway: string;
  tone: ReelTone;
  languageMix: LanguageMix;
  seed: number;
  cadenceFps: 12 | 24 | 30;
  width: 1080;
  height: 1920;
  showIntroHook?: boolean;
  showEndCard?: boolean;
  styleContract: StyleContract;
  scenes: ReelScene[];
  bantuVoice: VoiceProfile;
  babliVoice: VoiceProfile;
  updatedAt: string;
}

export interface AudioMixSettings {
  voiceVolume: number;
  sfxVolume: number;
  musicVolume: number;
  musicEnabled: boolean;
  entryMusicEnabled?: boolean;
  entryMusicVolume?: number;
  muted: boolean;
  showSafeZone: boolean;
  showCaptions: boolean;
  showStrings: boolean;
}
