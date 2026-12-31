import {
  ArrowDown,
  ArrowUp,
  Download,
  ImagePlus,
  Loader2,
  Mic,
  Play,
  Plus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ActionEnergy,
  ActionId,
  BackdropId,
  CameraShotId,
  DiagramTheme,
  ExpressionId,
  InfographicItem,
  InfographicLayout,
  PropId,
  ReelScene,
  SceneInfographic,
  SfxId,
  SpeakerId,
  TransitionId,
} from '../types.ts';
import {
  ACTION_OPTIONS,
  BACKDROP_OPTIONS,
  CAMERA_SHOT_OPTIONS,
  DIAGRAM_THEME_OPTIONS,
  ENERGY_OPTIONS,
  EXPRESSION_OPTIONS,
  INFOGRAPHIC_LAYOUT_OPTIONS,
  PROP_OPTIONS,
  SFX_OPTIONS,
  TRANSITION_OPTIONS,
} from '../data/presets.ts';
import { cleanSpokenText, extractExpressionBeats } from '../engine/dialogueExpression.ts';

interface ScenesPanelProps {
  scenes: ReelScene[];
  activeSceneIndex: number;
  generatingVoiceSceneId: string | null;
  voiceError: string | null;
  onSelectScene: (index: number) => void;
  onUpdateScene: (index: number, patch: Partial<ReelScene>) => void;
  onAddScene: () => void;
  onDeleteScene: (index: number) => void;
  onMoveScene: (index: number, dir: -1 | 1) => void;
  onGenerateSceneVoice: (index: number) => void;
  onPlaySceneVoice: (index: number) => void;
  onDownloadSceneWav: (index: number) => void;
  onPreviewSfx: (sfx: SfxId, speaker: SpeakerId) => void;
}

const VOCAL_TAGS = ['<laugh>', '<gasp>', '<sigh>', '<breath>'];

export function ScenesPanel({
  scenes,
  activeSceneIndex,
  generatingVoiceSceneId,
  voiceError,
  onSelectScene,
  onUpdateScene,
  onAddScene,
  onDeleteScene,
  onMoveScene,
  onGenerateSceneVoice,
  onPlaySceneVoice,
  onDownloadSceneWav,
  onPreviewSfx,
}: ScenesPanelProps) {
  const scene = scenes[activeSceneIndex];
  if (!scene) return null;

  const isGeneratingThis = generatingVoiceSceneId === scene.id;

  const insertTag = (tag: string) => {
    const next = scene.dialogue.trim() ? `${scene.dialogue.trim()} ${tag}` : tag;
    onUpdateScene(activeSceneIndex, {
      dialogue: next,
      captionText: cleanSpokenText(next),
    });
  };

  const detectedBeats = extractExpressionBeats(scene);
  const autoSync = scene.autoSyncExpression !== false;
  const info: SceneInfographic = scene.infographic || { layout: 'card' };

  const updateInfographic = (patch: Partial<SceneInfographic>) => {
    onUpdateScene(activeSceneIndex, {
      infographic: {
        ...info,
        ...patch,
      },
    });
  };

  const handleLayoutChange = (nextLayout: InfographicLayout) => {
    const patch: Partial<SceneInfographic> = { layout: nextLayout };
    if ((nextLayout === 'stat_bars' || nextLayout === 'steps' || nextLayout === 'formula') && (!info.items || info.items.length === 0)) {
      patch.items =
        nextLayout === 'stat_bars'
          ? [
              { label: 'Before', value: '50', numericValue: 50, accent: '#16A34A' },
              { label: 'After', value: '85', numericValue: 85, accent: '#DC2626' },
            ]
          : nextLayout === 'formula'
            ? [
                { label: 'Base', value: 'A' },
                { label: 'Extra', value: 'B' },
                { label: 'Total', value: 'A+B' },
              ]
            : [
                { label: 'Step 1', value: 'Notice', accent: '#1F7A8C' },
                { label: 'Step 2', value: 'Check', accent: '#E09F3E' },
                { label: 'Result', value: 'Win!', accent: '#16A34A' },
              ];
    }
    if (nextLayout === 'comparison' && !info.leftTitle) {
      patch.leftTitle = 'MYTH';
      patch.leftText = 'Common guess';
      patch.rightTitle = 'TRUTH';
      patch.rightText = scene.popupFact || 'Real accurate fact';
    }
    if (nextLayout === 'diagram' && !info.diagramTheme) {
      patch.diagramTheme = 'magnify_fact';
    }
    updateInfographic(patch);
  };

  const updateItem = (idx: number, patch: Partial<InfographicItem>) => {
    const items = [...(info.items || [])];
    items[idx] = { ...items[idx], ...patch };
    updateInfographic({ items });
  };

  const addItem = () => {
    const items = [...(info.items || [])];
    if (items.length >= 4) return;
    items.push({ label: `Item ${items.length + 1}`, value: '10', numericValue: 10 });
    updateInfographic({ items });
  };

  const removeItem = (idx: number) => {
    const items = (info.items || []).filter((_, i) => i !== idx);
    updateInfographic({ items });
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateInfographic({
          layout: 'image',
          imageUrl: reader.result,
          imageCaption: info.imageCaption || scene.popupFact || file.name.replace(/\.[^.]+$/, ''),
        });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Scene selector strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-[#E7DFD5]">
            Scenes ({scenes.length})
          </span>
          <button
            type="button"
            onClick={onAddScene}
            className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-[#F5F1EB] transition-colors hover:border-[#E09F3E]/60 hover:text-[#E09F3E] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Scene</span>
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {scenes.map((sc, idx) => {
            const active = idx === activeSceneIndex;
            const speakerShort = sc.speaker === 'bantu' ? 'Bantu' : sc.speaker === 'babli' ? 'Babli' : 'Both';
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScene(idx)}
                className={`flex min-w-[92px] flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors shrink-0 ${
                  active
                    ? 'border-[#E09F3E] bg-[#E09F3E]/12 text-[#F5F1EB]'
                    : 'border-white/[0.08] bg-[#141216] text-[#B3A99E] hover:border-white/20 hover:text-[#F5F1EB]'
                }`}
              >
                <span className="font-mono text-[11px] tabular-nums">
                  {String(idx + 1).padStart(2, '0')} · {Math.round((sc.audioDurationSec || sc.durationSec) * 10) / 10}s
                </span>
                <span className="mt-0.5 text-xs font-medium whitespace-nowrap">
                  {speakerShort}
                  {sc.audioBase64 ? ' · Voiced' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reorder / Delete actions */}
      <div className="flex items-center justify-between border-y border-white/[0.08] py-3">
        <div className="text-sm font-medium text-[#F5F1EB]">
          Editing Scene {activeSceneIndex + 1}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onMoveScene(activeSceneIndex, -1)}
            disabled={activeSceneIndex === 0}
            aria-label="Move scene earlier"
            className="rounded-md border border-white/10 p-1.5 text-[#C7BEB3] hover:text-[#F5F1EB] disabled:opacity-35"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMoveScene(activeSceneIndex, 1)}
            disabled={activeSceneIndex === scenes.length - 1}
            aria-label="Move scene later"
            className="rounded-md border border-white/10 p-1.5 text-[#C7BEB3] hover:text-[#F5F1EB] disabled:opacity-35"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteScene(activeSceneIndex)}
            disabled={scenes.length <= 1}
            aria-label="Delete scene"
            className="rounded-md border border-white/10 p-1.5 text-[#F87171] hover:bg-[#DC2626]/15 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Speaker toggle */}
      <div className="space-y-2">
        <span className="block text-sm font-medium text-[#E7DFD5]">Speaker</span>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#141216] p-1">
          {(['bantu', 'babli', 'both'] as SpeakerId[]).map((sp) => {
            const label = sp === 'bantu' ? 'Bantu' : sp === 'babli' ? 'Babli' : 'Both';
            const active = scene.speaker === sp;
            return (
              <button
                key={sp}
                type="button"
                onClick={() => onUpdateScene(activeSceneIndex, { speaker: sp })}
                className={`rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E09F3E] text-[#16120D]'
                    : 'text-[#B3A99E] hover:text-[#F5F1EB]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dialogue + vocal bursts + Voice action row */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="scene-dialogue" className="text-sm font-medium text-[#E7DFD5]">
            Spoken dialogue
          </label>
          <div className="flex items-center gap-1">
            {VOCAL_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => insertTag(tag)}
                className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[11px] text-[#C7BEB3] hover:border-[#E09F3E]/60 hover:text-[#E09F3E]"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
        <textarea
          id="scene-dialogue"
          rows={3}
          value={scene.dialogue}
          onChange={(e) =>
            onUpdateScene(activeSceneIndex, {
              dialogue: e.target.value,
              captionText: cleanSpokenText(e.target.value),
              audioBase64: undefined,
              audioUrl: undefined,
              audioDurationSec: undefined,
            })
          }
          className="w-full rounded-lg border border-white/10 bg-[#141216] px-3 py-2 text-sm text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
        />

        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={isGeneratingThis || !scene.dialogue.trim()}
            onClick={() => onGenerateSceneVoice(activeSceneIndex)}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#E09F3E] px-3.5 py-2 text-xs font-semibold text-[#16120D] transition-colors hover:bg-[#EEB358] disabled:opacity-50 whitespace-nowrap"
          >
            {isGeneratingThis ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Generating voice...</span>
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                <span>{scene.audioBase64 ? 'Regenerate Voice' : 'Generate Voice'}</span>
              </>
            )}
          </button>
          {scene.audioBase64 && (
            <>
              <button
                type="button"
                onClick={() => onPlaySceneVoice(activeSceneIndex)}
                aria-label="Play generated scene voice"
                className="rounded-lg border border-white/15 bg-[#141216] p-2 text-[#E09F3E] hover:border-[#E09F3E]"
              >
                <Play className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDownloadSceneWav(activeSceneIndex)}
                aria-label="Download scene WAV audio"
                className="rounded-lg border border-white/15 bg-[#141216] p-2 text-[#C7BEB3] hover:border-[#E09F3E] hover:text-[#F5F1EB]"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
        {voiceError && (
          <p className="text-xs text-[#FCA5A5]">{voiceError}</p>
        )}

        {/* Live Dialogue → Expression Beat Sync strip */}
        <div className="rounded-lg border border-white/[0.08] bg-[#141216] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#E7DFD5]">
              Dialogue-synced expressions
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-[#E09F3E] cursor-pointer">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => onUpdateScene(activeSceneIndex, { autoSyncExpression: e.target.checked })}
                className="accent-[#E09F3E]"
              />
              <span>Auto-sync</span>
            </label>
          </div>
          {autoSync && detectedBeats.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {detectedBeats.map((b, i) => {
                const energyBadge =
                  b.energy === 'hyper'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-400/30'
                    : b.energy === 'calm'
                      ? 'bg-sky-500/20 text-sky-300 border-sky-400/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-400/30';
                const energyLabel = b.energy === 'hyper' ? 'Hyper' : b.energy === 'calm' ? 'Calm' : 'Normal';
                return (
                  <div
                    key={`${i}-${b.expression}`}
                    className="flex flex-wrap items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-[#C7BEB3]"
                  >
                    <span className="font-mono text-[#E09F3E]">
                      {i + 1}. {b.speaker === 'babli' ? 'Babli' : 'Bantu'}:
                    </span>
                    <span className="font-medium text-[#F5F1EB]">
                      {EXPRESSION_OPTIONS.find((e) => e.id === b.expression)?.label || b.expression}
                    </span>
                    <span className={`rounded border px-1 py-px text-[9px] font-medium ${energyBadge}`}>
                      {energyLabel}
                    </span>
                    <span className="text-[#8A8177]">({b.reason})</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Caption & voice delivery */}
      <div className="grid grid-cols-1 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="scene-caption" className="block text-sm font-medium text-[#E7DFD5]">
            On-screen caption
          </label>
          <input
            id="scene-caption"
            type="text"
            value={scene.captionText}
            onChange={(e) => onUpdateScene(activeSceneIndex, { captionText: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-3 py-2 text-sm text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="scene-vstyle" className="block text-sm font-medium text-[#E7DFD5]">
            Delivery direction
          </label>
          <input
            id="scene-vstyle"
            type="text"
            value={scene.voiceStyle}
            onChange={(e) => onUpdateScene(activeSceneIndex, { voiceStyle: e.target.value })}
            placeholder="e.g. Loud proud Marwadi uncle giggling at his own shortcut"
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-3 py-2 text-sm text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          />
        </div>
      </div>

      {/* Stage Direction dropdowns */}
      <div className="grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-5">
        <div className="space-y-1.5">
          <label htmlFor="sc-expr" className="block text-xs font-medium text-[#C7BEB3]">
            Speaker expression
          </label>
          <select
            id="sc-expr"
            value={scene.expression}
            onChange={(e) => onUpdateScene(activeSceneIndex, { expression: e.target.value as ExpressionId })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {EXPRESSION_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sc-rexpr" className="block text-xs font-medium text-[#C7BEB3]">
            Listener reaction
          </label>
          <select
            id="sc-rexpr"
            value={scene.reactionExpression}
            onChange={(e) => onUpdateScene(activeSceneIndex, { reactionExpression: e.target.value as ExpressionId })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {EXPRESSION_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sc-action" className="block text-xs font-medium text-[#C7BEB3]">
            Puppet action
          </label>
          <select
            id="sc-action"
            value={scene.action}
            onChange={(e) => onUpdateScene(activeSceneIndex, { action: e.target.value as ActionId })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {ACTION_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sc-energy" className="block text-xs font-medium text-[#C7BEB3]">
            Action energy
          </label>
          <select
            id="sc-energy"
            value={scene.energy || 'auto'}
            onChange={(e) => onUpdateScene(activeSceneIndex, { energy: e.target.value as ActionEnergy })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {ENERGY_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sc-backdrop" className="block text-xs font-medium text-[#C7BEB3]">
            Stage backdrop
          </label>
          <select
            id="sc-backdrop"
            value={scene.backdrop}
            onChange={(e) => onUpdateScene(activeSceneIndex, { backdrop: e.target.value as BackdropId })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {BACKDROP_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sc-shot" className="block text-xs font-medium text-[#C7BEB3]">
            Camera move
          </label>
          <select
            id="sc-shot"
            value={scene.cameraShot}
            onChange={(e) => onUpdateScene(activeSceneIndex, { cameraShot: e.target.value as CameraShotId })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {CAMERA_SHOT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sc-sfx" className="block text-xs font-medium text-[#C7BEB3]">
            Sound effect
          </label>
          <div className="flex gap-1.5">
            <select
              id="sc-sfx"
              value={scene.sfx}
              onChange={(e) => onUpdateScene(activeSceneIndex, { sfx: e.target.value as SfxId })}
              className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
            >
              {SFX_OPTIONS.map((o) => (
                <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onPreviewSfx(scene.sfx, scene.speaker)}
              aria-label="Preview sound effect"
              className="rounded-lg border border-white/10 bg-[#141216] px-2.5 text-[#E09F3E] hover:border-[#E09F3E]/60"
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sc-prop" className="block text-xs font-medium text-[#C7BEB3]">
            Animated prop
          </label>
          <select
            id="sc-prop"
            value={scene.prop || 'none'}
            onChange={(e) => onUpdateScene(activeSceneIndex, { prop: e.target.value as PropId })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {PROP_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sc-trans" className="block text-xs font-medium text-[#C7BEB3]">
            Scene transition
          </label>
          <select
            id="sc-trans"
            value={scene.transition || 'cut'}
            onChange={(e) => onUpdateScene(activeSceneIndex, { transition: e.target.value as TransitionId })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {TRANSITION_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Comic starburst stamp */}
      <div className="space-y-1.5">
        <label htmlFor="sc-stamp" className="block text-xs font-medium text-[#C7BEB3]">
          Comic reaction stamp (optional)
        </label>
        <input
          id="sc-stamp"
          type="text"
          maxLength={12}
          value={scene.comicStamp || ''}
          onChange={(e) => onUpdateScene(activeSceneIndex, { comicStamp: e.target.value })}
          placeholder="e.g. JUGAAD!, WAIT?!, FACT!, HAHA!"
          className="w-full rounded-lg border border-white/10 bg-[#141216] px-3 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
        />
      </div>

      {/* Concept Infographic & Visual Board */}
      <div className="space-y-3 border-t border-white/[0.08] pt-5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-[#E7DFD5]">Concept infographic & visuals</span>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#E09F3E] hover:border-[#E09F3E]/60">
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Upload Image</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleImageUpload(e.target.files?.[0])}
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label htmlFor="sc-info-layout" className="block text-[11px] text-[#B3A99E]">
              Visual layout
            </label>
            <select
              id="sc-info-layout"
              value={info.layout}
              onChange={(e) => handleLayoutChange(e.target.value as InfographicLayout)}
              className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
            >
              {INFOGRAPHIC_LAYOUT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
              ))}
            </select>
          </div>
          {info.layout === 'diagram' && (
            <div className="space-y-1">
              <label htmlFor="sc-diag-theme" className="block text-[11px] text-[#B3A99E]">
                Animated diagram
              </label>
              <select
                id="sc-diag-theme"
                value={info.diagramTheme || 'emi_leak'}
                onChange={(e) => updateInfographic({ diagramTheme: e.target.value as DiagramTheme })}
                className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
              >
                {DIAGRAM_THEME_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id} className="bg-[#19171C]">{o.label}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <input
            type="text"
            aria-label="Board kicker label"
            value={scene.popupLabel}
            onChange={(e) => onUpdateScene(activeSceneIndex, { popupLabel: e.target.value })}
            placeholder="Label"
            className="rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          />
          <input
            type="text"
            aria-label="Board headline"
            value={scene.popupTitle}
            onChange={(e) => onUpdateScene(activeSceneIndex, { popupTitle: e.target.value })}
            placeholder="Board headline"
            className="col-span-2 rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          />
        </div>
        <input
          type="text"
          aria-label="Board fact"
          value={scene.popupFact}
          onChange={(e) => onUpdateScene(activeSceneIndex, { popupFact: e.target.value })}
          placeholder="Key fact, number, or formula"
          className="w-full rounded-lg border border-white/10 bg-[#141216] px-2.5 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
        />

        {info.layout === 'comparison' && (
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/[0.08] bg-[#141216] p-2.5">
            <div className="space-y-1.5">
              <input
                type="text"
                value={info.leftTitle || ''}
                onChange={(e) => updateInfographic({ leftTitle: e.target.value })}
                placeholder="MYTH"
                className="w-full rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-[#FCA5A5] focus:outline-none"
              />
              <input
                type="text"
                value={info.leftText || ''}
                onChange={(e) => updateInfographic({ leftText: e.target.value })}
                placeholder="Left claim..."
                className="w-full rounded border border-white/10 bg-[#19171C] px-2 py-1 text-[11px] text-[#F5F1EB] focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <input
                type="text"
                value={info.rightTitle || ''}
                onChange={(e) => updateInfographic({ rightTitle: e.target.value })}
                placeholder="TRUTH"
                className="w-full rounded border border-green-500/30 bg-green-500/10 px-2 py-1 text-[11px] font-semibold text-[#86EFAC] focus:outline-none"
              />
              <input
                type="text"
                value={info.rightText || ''}
                onChange={(e) => updateInfographic({ rightText: e.target.value })}
                placeholder="Right fact..."
                className="w-full rounded border border-white/10 bg-[#19171C] px-2 py-1 text-[11px] text-[#F5F1EB] focus:outline-none"
              />
            </div>
          </div>
        )}

        {(info.layout === 'stat_bars' || info.layout === 'steps' || info.layout === 'formula') && (
          <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#141216] p-2.5">
            {(info.items || []).map((it, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={it.label}
                  onChange={(e) => updateItem(idx, { label: e.target.value })}
                  placeholder="Label"
                  className="min-w-0 flex-1 rounded border border-white/10 bg-[#19171C] px-2 py-1 text-[11px] text-[#F5F1EB] focus:outline-none"
                />
                <input
                  type="text"
                  value={it.value}
                  onChange={(e) => updateItem(idx, { value: e.target.value })}
                  placeholder="Value"
                  className="w-20 rounded border border-white/10 bg-[#19171C] px-2 py-1 text-[11px] font-mono text-[#E09F3E] focus:outline-none"
                />
                {info.layout === 'stat_bars' && (
                  <input
                    type="number"
                    value={it.numericValue ?? ''}
                    onChange={(e) => updateItem(idx, { numericValue: Number(e.target.value) || 0 })}
                    placeholder="#"
                    className="w-14 rounded border border-white/10 bg-[#19171C] px-1.5 py-1 text-[11px] font-mono text-[#C7BEB3] focus:outline-none"
                  />
                )}
                <button
                  type="button"
                  aria-label="Remove item"
                  onClick={() => removeItem(idx)}
                  className="rounded p-1 text-[#A3998E] hover:text-[#FCA5A5]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {(info.items || []).length < 4 && (
              <button
                type="button"
                onClick={addItem}
                className="flex items-center gap-1 text-[11px] font-medium text-[#E09F3E] hover:underline"
              >
                <Plus className="h-3 w-3" />
                <span>Add item</span>
              </button>
            )}
          </div>
        )}

        {info.layout === 'image' && (
          <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#141216] p-2.5">
            {info.imageUrl ? (
              <div className="relative overflow-hidden rounded-md border border-white/10">
                <img
                  src={info.imageUrl}
                  alt="Concept visual preview"
                  className="h-28 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => updateInfographic({ imageUrl: undefined, layout: 'card' })}
                  aria-label="Remove uploaded image"
                  className="absolute right-1.5 top-1.5 rounded-full bg-black/75 p-1 text-white hover:bg-red-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-[#A3998E]">
                Click Upload Image above to display a diagram, screenshot, or photo right inside this scene&apos;s board.
              </p>
            )}
            <input
              type="text"
              value={info.imageCaption || ''}
              onChange={(e) => updateInfographic({ imageCaption: e.target.value })}
              placeholder="Short image caption..."
              className="w-full rounded border border-white/10 bg-[#19171C] px-2 py-1 text-[11px] text-[#F5F1EB] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Scene duration slider */}
      <div className="space-y-1.5 border-t border-white/[0.08] pt-4">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="sc-dur" className="font-medium text-[#C7BEB3]">
            Scene timing {scene.audioDurationSec ? '(synced to voice)' : ''}
          </label>
          <span className="font-mono tabular-nums text-[#E09F3E]">
            {(scene.audioDurationSec || scene.durationSec).toFixed(1)} s
          </span>
        </div>
        <input
          id="sc-dur"
          type="range"
          min={2.5}
          max={12}
          step={0.5}
          value={scene.durationSec}
          onChange={(e) => onUpdateScene(activeSceneIndex, { durationSec: Number(e.target.value) })}
          className="w-full accent-[#E09F3E]"
        />
      </div>
    </div>
  );
}
