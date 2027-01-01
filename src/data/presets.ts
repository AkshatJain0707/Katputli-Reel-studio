import type {
  ActionEnergy,
  ActionId,
  BackdropId,
  CameraShotId,
  DiagramTheme,
  ExpressionId,
  InfographicLayout,
  LanguageMix,
  PropId,
  ReelProject,
  ReelTone,
  SfxId,
  TransitionId,
  VoiceOption,
  VoiceProfile,
} from '../types.ts';

export const BANTU_IMAGE_PATH = '/assets/aistudio/bantu_bhaiyaa_0dcd556f.png';
export const BABLI_IMAGE_PATH = '/assets/aistudio/babli_bhabi_718015f7.png';

export const DEFAULT_BANTU_VOICE: VoiceProfile = {
  speaker: 'bantu',
  name: 'Bantu Bhaiyaa',
  voice: 'Puck',
  language: 'hi-IN',
  stylePrompt:
    'Peak-comedy Jaipur Marwadi village tau/bhaiyaa gossiping live over kulhad chai — ZERO AI flatness! Thick rustic desi twang, bouncy Rajasthani folk singsong melody, puffed-chest hero bragging that cracks into squeaky wide-eyed panic when exposed, with genuine chuckles and dramatic pauses!',
  pitchHint: 1.0,
};

export const DEFAULT_BABLI_VOICE: VoiceProfile = {
  speaker: 'babli',
  name: 'Babli Bhabi',
  voice: 'Kore',
  language: 'hi-IN',
  stylePrompt:
    'Peak-comedy firecracker Indian village mohalla bhabi roasting across the haveli courtyard — ZERO flat reading! Bright earthy desi voice, rapid-fire sass, mock-innocent eyebrow lifts, theatrical eye-roll sighs, sharp upward pitch snaps, and infectious courtyard cackles!',
  pitchHint: 1.0,
};

export const MALE_VOICE_OPTIONS: { id: VoiceOption; label: string; vibe: string }[] = [
  { id: 'Puck', label: 'Puck', vibe: 'Mischievous & bouncy comedy' },
  { id: 'Fenrir', label: 'Fenrir', vibe: 'Loud dramatic uncle' },
  { id: 'Charon', label: 'Charon', vibe: 'Deadpan sarcastic baritone' },
  { id: 'Orus', label: 'Orus', vibe: 'Bold theatrical storyteller' },
];

export const FEMALE_VOICE_OPTIONS: { id: VoiceOption; label: string; vibe: string }[] = [
  { id: 'Kore', label: 'Kore', vibe: 'Bright, sharp & sassy' },
  { id: 'Zephyr', label: 'Zephyr', vibe: 'Playful rapid-fire giggle' },
  { id: 'Aoede', label: 'Aoede', vibe: 'Theatrical melody & drama' },
  { id: 'Leda', label: 'Leda', vibe: 'Cheeky sweet roast' },
];

export const EXPRESSION_OPTIONS: { id: ExpressionId; label: string }[] = [
  { id: 'mischievous', label: 'Mischievous Grin' },
  { id: 'shocked', label: 'Shocked Pop-Out' },
  { id: 'confused', label: 'Confused ?!' },
  { id: 'rofl', label: 'Laughing Tears' },
  { id: 'eureka', label: 'Eureka Lightbulb' },
  { id: 'angry_roast', label: 'Angry Roast Steam' },
  { id: 'shy_smug', label: 'Smug Swag' },
  { id: 'mindblown', label: 'Mind Blown' },
  { id: 'dramatic_cry', label: 'Drama Cry' },
  { id: 'scheming', label: 'Notorious Scheme' },
  { id: 'starry_eyes', label: 'Starry Hyped' },
  { id: 'side_eye', label: 'Suspicious Side-Eye' },
];

export const ACTION_OPTIONS: { id: ActionId; label: string }[] = [
  { id: 'bounce_talk', label: 'Bounce & Talk' },
  { id: 'pop_in', label: 'Dramatic Pop-In' },
  { id: 'wave_greet', label: 'Wave & Welcome' },
  { id: 'scratch_head', label: 'Scratch & Wobble' },
  { id: 'victory_dance', label: 'Bhangra Shimmy' },
  { id: 'shock_jump', label: 'Shocked Jump Back' },
  { id: 'lean_whisper', label: 'Lean & Secret' },
  { id: 'point_explain', label: 'Point & Teach' },
  { id: 'roast_shake', label: 'Roast Shake' },
  { id: 'facepalm_tilt', label: 'Facepalm Lean' },
  { id: 'spin_reveal', label: 'Spin Reveal' },
  { id: 'slide_in', label: 'Fast Slide Enter' },
  { id: 'mic_drop', label: 'Mic-Drop Freeze' },
];

export const ENERGY_OPTIONS: { id: ActionEnergy; label: string }[] = [
  { id: 'auto', label: 'Auto (match dialogue)' },
  { id: 'calm', label: 'Calm / Grounded' },
  { id: 'normal', label: 'Normal / Lively' },
  { id: 'hyper', label: 'Hyper / Slapstick' },
];

export const BACKDROP_OPTIONS: { id: BackdropId; label: string; accent: string }[] = [
  { id: 'haveli', label: 'Golden Haveli', accent: '#E09F3E' },
  { id: 'bazaar', label: 'Jaipur Bazaar', accent: '#D64550' },
  { id: 'chai_tapri', label: 'Chai Tapri', accent: '#D97706' },
  { id: 'classroom', label: 'Desi Classroom', accent: '#2D6A4F' },
  { id: 'science_lab', label: 'Science Lab', accent: '#0EA5E9' },
  { id: 'desert_night', label: 'Thar Desert Night', accent: '#6366F1' },
  { id: 'news_studio', label: 'Taza Khabar Desk', accent: '#DC2626' },
  { id: 'puppet_stage', label: 'Katputli Theatre', accent: '#9B2226' },
];

export const CAMERA_SHOT_OPTIONS: { id: CameraShotId; label: string }[] = [
  { id: 'wide', label: 'Wide Stage' },
  { id: 'medium', label: 'Two-Shot Medium' },
  { id: 'close_bantu', label: 'Close-Up Bantu' },
  { id: 'close_babli', label: 'Close-Up Babli' },
  { id: 'dutch_zoom', label: 'Dutch Comedy Zoom' },
  { id: 'pan_reveal', label: 'Pan Reveal' },
  { id: 'dramatic_push', label: 'Dramatic Push-In' },
  { id: 'whip_pan', label: 'Whip Pan Snap' },
];

export const SFX_OPTIONS: { id: SfxId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'dhol_hit', label: 'Dholak Thump' },
  { id: 'boing', label: 'Comic Boing' },
  { id: 'record_scratch', label: 'Record Scratch' },
  { id: 'rimshot', label: 'Comedy Rimshot' },
  { id: 'horn_honk', label: 'Clown Honk' },
  { id: 'coin_jingle', label: 'Coin Jingle' },
  { id: 'whoosh', label: 'Whip Whoosh' },
  { id: 'pop', label: 'Bubble Pop' },
  { id: 'bell_ding', label: 'Idea Ding' },
  { id: 'gasp_sting', label: 'Drama Sting' },
  { id: 'drumroll', label: 'Mini Drumroll' },
  { id: 'tada', label: 'Finale Tada' },
];

export const PROP_OPTIONS: { id: PropId; label: string }[] = [
  { id: 'none', label: 'No Prop' },
  { id: 'smartphone', label: 'Smartphone' },
  { id: 'rupee_coins', label: 'Rupee Coins' },
  { id: 'calculator', label: 'Calculator' },
  { id: 'chai_cup', label: 'Chai Kulhad' },
  { id: 'lightbulb', label: 'Idea Bulb' },
  { id: 'magnifying_glass', label: 'Magnifier' },
  { id: 'rocket', label: 'Rocket' },
  { id: 'atom', label: 'Atom Rings' },
  { id: 'onion', label: 'Drama Onion' },
  { id: 'megaphone', label: 'Megaphone' },
  { id: 'books', label: 'Book Stack' },
  { id: 'crown', label: 'Gold Crown' },
  { id: 'warning_sign', label: 'Warning Sign' },
];

export const TRANSITION_OPTIONS: { id: TransitionId; label: string }[] = [
  { id: 'cut', label: 'Hard Cut' },
  { id: 'whip_flash', label: 'Whip Flash' },
  { id: 'iris_wipe', label: 'Iris Circle' },
  { id: 'gold_shimmer', label: 'Gold Shimmer' },
  { id: 'curtain_slash', label: 'Curtain Wipe' },
];

export const TONE_OPTIONS: { id: ReelTone; label: string }[] = [
  { id: 'notorious_comedy', label: 'Notorious Comedy' },
  { id: 'myth_buster', label: 'Myth Buster' },
  { id: 'exam_hack', label: 'Exam Hack' },
  { id: 'money_logic', label: 'Money Logic' },
  { id: 'desi_science', label: 'Desi Science' },
];

export const LANGUAGE_OPTIONS: { id: LanguageMix; label: string }[] = [
  { id: 'marwadi_hinglish', label: 'Marwadi + Hinglish' },
  { id: 'funny_hinglish', label: 'Funny Hinglish' },
  { id: 'rajasthani_hindi', label: 'Rajasthani + Hindi' },
];

export const INFOGRAPHIC_LAYOUT_OPTIONS: { id: InfographicLayout; label: string }[] = [
  { id: 'card', label: 'Simple Fact Card' },
  { id: 'stat_bars', label: 'Bar Chart' },
  { id: 'comparison', label: 'Myth vs Reality' },
  { id: 'steps', label: 'Step Flowchart' },
  { id: 'formula', label: 'Formula Breakdown' },
  { id: 'diagram', label: 'Concept Diagram' },
  { id: 'image', label: 'Custom Image' },
];

export const DIAGRAM_THEME_OPTIONS: { id: DiagramTheme; label: string }[] = [
  { id: 'emi_leak', label: 'EMI Money Leak' },
  { id: 'compound_snowball', label: 'Compound Snowball' },
  { id: 'onion_gas', label: 'Onion Tear Gas' },
  { id: 'wifi_waves', label: 'Wi-Fi Through Walls' },
  { id: 'fan_sweat', label: 'Fan Evaporative Cool' },
  { id: 'spicy_milk', label: 'Chilli vs Milk' },
  { id: 'percent_pie', label: 'Cost Slice Pie' },
  { id: 'process_cycle', label: '3-Step Cycle' },
  { id: 'rocket_growth', label: 'Growth Bars' },
  { id: 'magnify_fact', label: 'Fact Zoom' },
];

export const STARTER_IDEA_PROMPTS = [
  'Why EMI makes a Rs 50,000 phone cost Rs 68,000',
  'Why onions make you cry — explained with masala drama',
  'Compound interest vs Bantu bhaiyaa ki gullak',
  'Why fans cool YOU down, not the empty room',
  'How Wi-Fi actually travels through walls without wires',
  'Why spicy food burns your mouth & why milk works, not water',
];

export const DEFAULT_PROJECT: ReelProject = {
  id: 'reel_emi_jugaad_01',
  title: 'Zero-Cost EMI Ka Chakkar',
  topic: 'How "Zero-Cost EMI" actually hides interest inside discounts & processing fees',
  logline:
    'Bantu Bhaiyaa proudly buys a Rs 60,000 phone on "Zero-Cost EMI" until Babli Bhabi pulls out a chai-stall calculator and exposes the sneaky math.',
  educationalTakeaway:
    'Zero-cost EMI simply moves the bank interest into an upfront lost discount plus processing fee + 18% GST on both.',
  tone: 'money_logic',
  languageMix: 'marwadi_hinglish',
  seed: 707,
  cadenceFps: 24,
  width: 1080,
  height: 1920,
  showIntroHook: true,
  showEndCard: true,
  styleContract: {
    style: 'Rajasthani Katputli Theatre meets modern 9:16 kinetic educational comedy',
    shapeLanguage: 'Articulated wooden puppet silhouettes with bold painted trim and comic FX bursts',
    materialLogic: 'Hand-painted wood grain, bandhani textile, brass mirror-work, warm theatre stage dust',
    palette: 'Deep charcoal theatre stage, sandstone gold #E09F3E, crimson bandhani #C9383E, peacock teal #1F7A8C',
    cadence: 'Stepped Katputli cadence on twos (12 poses/sec inside 24 fps timeline) for authentic puppet snap',
    camera: 'Vertical 9:16 safe-zone framing with whip pans, Dutch comedy zooms, and decisive close-up reactions',
    sound: 'Bantu Marwadi male + Babli expressive female voices panned left/right with Rajasthani dhol hits & foley stings',
    neverDo: [
      'Never cover character eyes or mouths with captions',
      'Never put important facts inside Instagram bottom 25% UI zone',
      'Never flatten comic timing into slow uniform crossfades',
    ],
  },
  bantuVoice: { ...DEFAULT_BANTU_VOICE },
  babliVoice: { ...DEFAULT_BABLI_VOICE },
  updatedAt: new Date().toISOString(),
  scenes: [
    {
      id: 'sc_01',
      speaker: 'bantu',
      dialogue:
        'Padhaaro sa! Naam hai Bantu Bhaiyaa — full main-character energy, Ambani se do kadam aage! <breath> Suno... sixty thousand ka phone bilkul ZERO interest pe le aayo — full green flag deal hai bhai, no cap! <laugh>',
      captionText:
        'Padhaaro sa! Naam hai Bantu Bhaiyaa — full main-character energy, Ambani se do kadam aage! Suno... sixty thousand ka phone bilkul ZERO interest pe le aayo — full green flag deal hai bhai, no cap!',
      voiceStyle: 'Booming overconfident Jaipur hero swagger with a cheeky pause on "Suno...", proud flex on "green flag deal, no cap!", and smug chuckle',
      expression: 'shy_smug',
      reactionExpression: 'side_eye',
      autoSyncExpression: true,
      energy: 'normal',
      action: 'slide_in',
      backdrop: 'chai_tapri',
      cameraShot: 'medium',
      sfx: 'dhol_hit',
      prop: 'smartphone',
      transition: 'iris_wipe',
      comicStamp: 'DELULU!',
      durationSec: 7.4,
      popupLabel: 'Bantu Logic',
      popupTitle: 'Zero-Cost EMI Trap',
      popupFact: 'MRP: ₹60,000  |  Claim: 0% Green Flag!',
      infographic: {
        layout: 'comparison',
        leftTitle: 'BANTU DELULU',
        leftText: '0% Interest! Bank mera pookie hai!',
        rightTitle: 'RED FLAG TRUTH',
        rightText: 'Interest chhupa hai lost discount mein',
      },
    },
    {
      id: 'sc_02',
      speaker: 'babli',
      dialogue:
        'Hatt re delulu king! Main hoon Babli Bhabi — Insta ki kalesh aur finance CA! <breath> Bhai, itna blind bharosa toh log Scout OP aur LoveGill ke patch-up reels pe bhi nahi karte... bank sabse bada red flag hai, discount ko ghost kar gaya! <laugh>',
      captionText:
        'Hatt re delulu king! Main hoon Babli Bhabi — Insta ki kalesh aur finance CA! Bhai, itna blind bharosa toh log Scout OP aur LoveGill ke patch-up reels pe bhi nahi karte... bank sabse bada red flag hai, discount ko ghost kar gaya!',
      voiceStyle: 'Sassy rapid-fire Rajasthani bhabi roast teasing "delulu king", playful gossip energy on the Scout OP and LoveGill reference, sharp punch on "red flag hai", and bubbly laugh',
      expression: 'shy_smug',
      reactionExpression: 'shocked',
      autoSyncExpression: true,
      energy: 'normal',
      action: 'slide_in',
      backdrop: 'bazaar',
      cameraShot: 'whip_pan',
      sfx: 'record_scratch',
      prop: 'warning_sign',
      transition: 'whip_flash',
      comicStamp: 'RED FLAG!',
      durationSec: 7.8,
      popupLabel: 'How It Leaks',
      popupTitle: 'Where Does Money Go?',
      popupFact: 'Zero-cost EMI ghosts your cash discount to pay interest.',
      infographic: {
        layout: 'diagram',
        diagramTheme: 'emi_leak',
      },
    },
    {
      id: 'sc_03',
      speaker: 'bantu',
      dialogue:
        'Aye? <gasp> Ruk jaa bhabi, bill pe chashma saaf karne de... processing fee, upar se GST, aur discount bhi gayab... <breath> Bro, ye toh full situationship nikla — pyar zero, aur aura seedha minus ten thousand! <sigh>',
      captionText:
        'Aye? Ruk jaa bhabi, bill pe chashma saaf karne de... processing fee, upar se GST, aur discount bhi gayab... Bro, ye toh full situationship nikla — pyar zero, aur aura seedha minus ten thousand!',
      voiceStyle: 'Squinting nervous mutter rising into shocked cracked-voice panic on "situationship" and dramatic defeated sigh on "minus ten thousand"',
      expression: 'confused',
      reactionExpression: 'rofl',
      autoSyncExpression: true,
      energy: 'normal',
      action: 'scratch_head',
      backdrop: 'classroom',
      cameraShot: 'dutch_zoom',
      sfx: 'boing',
      prop: 'calculator',
      transition: 'gold_shimmer',
      comicStamp: 'AURA -10K',
      durationSec: 7.6,
      popupLabel: 'Real Math',
      popupTitle: 'The Hidden Formula',
      popupFact: 'Cash discount cancelled + processing fee + 18% GST!',
      infographic: {
        layout: 'formula',
        items: [
          { label: 'Cash Price', value: '₹56k' },
          { label: 'Lost Discount', value: '₹4k' },
          { label: 'Fee + GST', value: '₹3.5k' },
          { label: 'You Actually Pay', value: '₹63.5k' },
        ],
      },
    },
    {
      id: 'sc_04',
      speaker: 'babli',
      dialogue:
        'Suno bade finance influencer! Cash pe four thousand discount gayab... fee aur 18% GST milake bill ho gaya 63,500! <breath> Real talk — bilkul trending Insta couple kalesh jaisa hai, bahar se aesthetic aur andar se poora bill fat gaya! <laugh>',
      captionText:
        'Suno bade finance influencer! Cash pe four thousand discount gayab... fee aur 18% GST milake bill ho gaya 63,500! Real talk — bilkul trending Insta couple kalesh jaisa hai, bahar se aesthetic aur andar se poora bill fat gaya!',
      voiceStyle: 'Playful rapid-fire teacher roast punching 63,500 with mock shock, brief pause on "Real talk", then joyful aesthetic-vs-bill punchline',
      expression: 'eureka',
      reactionExpression: 'mindblown',
      autoSyncExpression: true,
      energy: 'normal',
      action: 'point_explain',
      backdrop: 'science_lab',
      cameraShot: 'dramatic_push',
      sfx: 'coin_jingle',
      prop: 'rupee_coins',
      transition: 'curtain_slash',
      comicStamp: 'COOKED!',
      durationSec: 7.6,
      popupLabel: 'Price Compare',
      popupTitle: 'Cash vs Zero-Cost EMI',
      popupFact: 'You pay ₹7,500 extra over the true cash deal!',
      infographic: {
        layout: 'stat_bars',
        items: [
          { label: 'Cash Deal', value: '₹56k', numericValue: 56, accent: '#16A34A' },
          { label: 'MRP Tag', value: '₹60k', numericValue: 60, accent: '#E09F3E' },
          { label: 'EMI Total', value: '₹63.5k', numericValue: 63.5, accent: '#DC2626' },
        ],
      },
    },
    {
      id: 'sc_05',
      speaker: 'both',
      dialogue:
        'Bantu: <sigh> Thik hai bhabi, main totally cooked hoon... agli baar EMI nahi, seedha cash green flag! Babli: <breath> Haan woh sab baad mein, pookie! Pehle iss chai ke bis rupaye bhej, warna Reel comments aur mohalla group mein tea spill kar doongi! Aur dosto, for more such information follow Bunty Babli ki Kaksha! <laugh>',
      captionText:
        'Thik hai bhabi, main totally cooked hoon... agli baar EMI nahi, seedha cash green flag! Haan woh sab baad mein, pookie! Pehle iss chai ke bis rupaye bhej, warna Reel comments aur mohalla group mein tea spill kar doongi! Aur dosto, for more such information follow Bunty Babli ki Kaksha!',
      voiceStyle: 'Bantu dramatic defeated surrender with a cheeky pause, answered by Babli lightning sassy "pookie" roast, joyful sign-off for Bunty Babli ki Kaksha, and victorious cackle',
      expression: 'rofl',
      reactionExpression: 'starry_eyes',
      autoSyncExpression: true,
      energy: 'hyper',
      action: 'victory_dance',
      backdrop: 'puppet_stage',
      cameraShot: 'wide',
      sfx: 'tada',
      prop: 'chai_cup',
      transition: 'gold_shimmer',
      comicStamp: 'NO CAP!',
      durationSec: 9.6,
      popupLabel: 'Smart Rule',
      popupTitle: 'Check These 3 Before EMI',
      popupFact: 'Always compare total EMI payout vs upfront cash discount!',
      infographic: {
        layout: 'steps',
        items: [
          { label: 'Cash Price', value: 'Ask first', accent: '#1F7A8C' },
          { label: 'Add Fees', value: 'Fee + GST', accent: '#E09F3E' },
          { label: 'Compare', value: 'Save ₹7.5k', accent: '#16A34A' },
        ],
      },
    },
  ],
};
