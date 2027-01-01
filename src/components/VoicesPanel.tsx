import { Loader2, Mic, Play, Volume2, VolumeX } from 'lucide-react';
import type { AudioMixSettings, ReelProject, VoiceOption, VoiceProfile } from '../types.ts';
import {
  BABLI_IMAGE_PATH,
  BANTU_IMAGE_PATH,
  DEFAULT_BABLI_VOICE,
  DEFAULT_BANTU_VOICE,
  FEMALE_VOICE_OPTIONS,
  MALE_VOICE_OPTIONS,
} from '../data/presets.ts';

interface VoicesPanelProps {
  project: ReelProject;
  mix: AudioMixSettings;
  isBatchGenerating: boolean;
  batchProgress: { done: number; total: number };
  auditioningSpeaker: 'bantu' | 'babli' | null;
  error: string | null;
  onUpdateVoice: (speaker: 'bantu' | 'babli', patch: Partial<VoiceProfile>) => void;
  onUpdateMix: (patch: Partial<AudioMixSettings>) => void;
  onAuditionVoice: (speaker: 'bantu' | 'babli') => void;
  onGenerateAllVoices: () => void;
  onPreviewEntryMusic?: (who: 'bantu' | 'babli' | 'grand') => void;
}

export function VoicesPanel({
  project,
  mix,
  isBatchGenerating,
  batchProgress,
  auditioningSpeaker,
  error,
  onUpdateVoice,
  onUpdateMix,
  onAuditionVoice,
  onGenerateAllVoices,
  onPreviewEntryMusic,
}: VoicesPanelProps) {
  const voicedCount = project.scenes.filter((s) => Boolean(s.audioBase64)).length;

  const renderVoiceCard = (
    profile: VoiceProfile,
    imageSrc: string,
    options: { id: VoiceOption; label: string; vibe: string }[],
    roleDesc: string,
  ) => {
    const isAuditioning = auditioningSpeaker === profile.speaker;
    return (
      <div className="space-y-4 border-t border-white/[0.08] pt-5 first:border-t-0 first:pt-0">
        <div className="flex items-center gap-3.5">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#1B181E]">
            <img
              src={imageSrc}
              alt={profile.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-base font-semibold text-[#F5F1EB]">
              {profile.name}
            </h3>
            <p className="text-xs text-[#A3998E]">{roleDesc}</p>
          </div>
          <button
            type="button"
            disabled={isAuditioning || isBatchGenerating}
            onClick={() => onAuditionVoice(profile.speaker)}
            className="flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#F5F1EB] transition-colors hover:border-[#E09F3E] hover:text-[#E09F3E] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isAuditioning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>Test Voice</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`voice-${profile.speaker}`} className="block text-xs font-medium text-[#C7BEB3]">
              Voice actor
            </label>
            <select
              id={`voice-${profile.speaker}`}
              value={profile.voice}
              onChange={(e) => onUpdateVoice(profile.speaker, { voice: e.target.value as VoiceOption })}
              className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#19171C]">
                  {opt.label} — {opt.vibe}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor={`pace-${profile.speaker}`} className="font-medium text-[#C7BEB3]">
                Comedy pitch / speed
              </label>
              <span className="font-mono tabular-nums text-[#E09F3E]">
                {profile.pitchHint.toFixed(2)}×
              </span>
            </div>
            <input
              id={`pace-${profile.speaker}`}
              type="range"
              min={0.9}
              max={1.16}
              step={0.01}
              value={profile.pitchHint}
              onChange={(e) => onUpdateVoice(profile.speaker, { pitchHint: Number(e.target.value) })}
              className="mt-2 w-full accent-[#E09F3E]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`prompt-${profile.speaker}`} className="block text-xs font-medium text-[#C7BEB3]">
              Village accent &amp; comedy persona
            </label>
            <button
              type="button"
              onClick={() => {
                const preset = profile.speaker === 'bantu' ? DEFAULT_BANTU_VOICE : DEFAULT_BABLI_VOICE;
                onUpdateVoice(profile.speaker, {
                  stylePrompt: preset.stylePrompt,
                  pitchHint: preset.pitchHint,
                });
              }}
              className="text-[11px] font-medium text-[#E09F3E] hover:underline whitespace-nowrap"
            >
              Reset village style
            </button>
          </div>
          <textarea
            id={`prompt-${profile.speaker}`}
            rows={3}
            value={profile.stylePrompt}
            onChange={(e) => onUpdateVoice(profile.speaker, { stylePrompt: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-3 py-2 text-xs leading-relaxed text-[#E7DFD5] focus:border-[#E09F3E] focus:outline-none"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F5F1EB]">
              Character voices
            </h2>
            <p className="mt-0.5 text-xs text-[#A3998E]">
              {voicedCount} of {project.scenes.length} scenes have generated voice audio
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isBatchGenerating || project.scenes.length === 0}
          onClick={onGenerateAllVoices}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E09F3E] px-4 py-3 text-sm font-semibold text-[#16120D] transition-colors hover:bg-[#EEB358] disabled:opacity-50"
        >
          {isBatchGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                Generating voices ({batchProgress.done}/{batchProgress.total})
              </span>
            </>
          ) : (
            <>
              <Mic className="h-4 w-4" />
              <span>Generate All Scene Voices</span>
            </>
          )}
        </button>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
          >
            {error}
          </div>
        )}
      </div>

      {renderVoiceCard(
        project.bantuVoice,
        BANTU_IMAGE_PATH,
        MALE_VOICE_OPTIONS,
        'Funny typical Indian Marwadi-like male voice',
      )}

      {renderVoiceCard(
        project.babliVoice,
        BABLI_IMAGE_PATH,
        FEMALE_VOICE_OPTIONS,
        'Very funny typical Indian bhabi female voice',
      )}

      {/* Audio Mix */}
      <div className="space-y-4 border-t border-white/[0.08] pt-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-[#F5F1EB]">Audio mix</h3>
          <button
            type="button"
            onClick={() => onUpdateMix({ muted: !mix.muted })}
            className="flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-[#C7BEB3] hover:text-[#F5F1EB]"
          >
            {mix.muted ? <VolumeX className="h-3.5 w-3.5 text-[#F87171]" /> : <Volume2 className="h-3.5 w-3.5 text-[#E09F3E]" />}
            <span>{mix.muted ? 'Muted' : 'Sound On'}</span>
          </button>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#C7BEB3]">Voice level</span>
              <span className="font-mono tabular-nums text-[#E09F3E]">{Math.round(mix.voiceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.05}
              value={mix.voiceVolume}
              onChange={(e) => onUpdateMix({ voiceVolume: Number(e.target.value) })}
              className="w-full accent-[#E09F3E]"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-[#C7BEB3]">Comedy sound effects</span>
              <span className="font-mono tabular-nums text-[#E09F3E]">{Math.round(mix.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={mix.sfxVolume}
              onChange={(e) => onUpdateMix({ sfxVolume: Number(e.target.value) })}
              className="w-full accent-[#E09F3E]"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-[#C7BEB3]">
                <input
                  type="checkbox"
                  checked={mix.musicEnabled}
                  onChange={(e) => onUpdateMix({ musicEnabled: e.target.checked })}
                  className="accent-[#E09F3E]"
                />
                <span>Rajasthani dholak groove bed (auto-ducks under voice)</span>
              </label>
              <span className="font-mono tabular-nums text-[#E09F3E]">{Math.round(mix.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={0.5}
              step={0.02}
              disabled={!mix.musicEnabled}
              value={mix.musicVolume}
              onChange={(e) => onUpdateMix({ musicVolume: Number(e.target.value) })}
              className="w-full accent-[#E09F3E] disabled:opacity-40"
            />
          </div>

          <div className="space-y-1.5 rounded-lg border border-white/[0.08] bg-[#141216] p-3">
            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-[#E7DFD5]">
                <input
                  type="checkbox"
                  checked={mix.entryMusicEnabled !== false}
                  onChange={(e) => onUpdateMix({ entryMusicEnabled: e.target.checked })}
                  className="accent-[#E09F3E]"
                />
                <span>Entry BG Music (dholak + shehnai fanfare)</span>
              </label>
              <span className="font-mono tabular-nums text-[#E09F3E]">
                {Math.round((mix.entryMusicVolume ?? 0.42) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.9}
              step={0.02}
              disabled={mix.entryMusicEnabled === false}
              value={mix.entryMusicVolume ?? 0.42}
              onChange={(e) => onUpdateMix({ entryMusicVolume: Number(e.target.value) })}
              className="w-full accent-[#E09F3E] disabled:opacity-40"
            />
            {onPreviewEntryMusic && (
              <div className="flex items-center gap-1.5 pt-1">
                {(
                  [
                    { id: 'bantu', label: 'Bantu Entry' },
                    { id: 'babli', label: 'Babli Entry' },
                    { id: 'grand', label: 'Grand Intro' },
                  ] as const
                ).map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onPreviewEntryMusic(e.id)}
                    className="flex flex-1 items-center justify-center gap-1 rounded border border-white/10 bg-white/[0.04] py-1.5 text-[10px] font-medium text-[#E7DFD5] transition-colors hover:border-[#E09F3E]/60 hover:text-[#FFE8A3]"
                  >
                    <Play className="h-2.5 w-2.5" />
                    <span>{e.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-[#8A8177]">
        Voices are synthesized on demand and stereo-panned left (Bantu) and right (Babli) for clear headphone separation and safe mono speaker playback. Disclose synthetic voices when publishing.
      </p>
    </div>
  );
}
