import { Copy, ImagePlus, Palette, RotateCcw, X } from 'lucide-react';
import type { BackdropId, BackdropPatternId, CustomBackdropConfig, ReelScene } from '../types.ts';
import { BACKDROP_PATTERN_OPTIONS, BACKGROUND_THEME_PRESETS } from '../engine/backdrops.ts';
import { BACKDROP_OPTIONS } from '../data/presets.ts';

interface BackgroundDesignerPanelProps {
  scenes: ReelScene[];
  activeSceneIndex: number;
  onSelectScene: (index: number) => void;
  onUpdateScene: (index: number, patch: Partial<ReelScene>) => void;
  onApplyBackdropToAll: (customBackdrop: CustomBackdropConfig | undefined, baseBackdrop?: BackdropId) => void;
}

const DEFAULT_CUSTOM_CONFIG: CustomBackdropConfig = {
  ...BACKGROUND_THEME_PRESETS[0].config,
  enabled: true,
};

export function BackgroundDesignerPanel({
  scenes,
  activeSceneIndex,
  onSelectScene,
  onUpdateScene,
  onApplyBackdropToAll,
}: BackgroundDesignerPanelProps) {
  const scene = scenes[activeSceneIndex];
  if (!scene) return null;

  const cfg: CustomBackdropConfig = scene.customBackdrop
    ? { ...DEFAULT_CUSTOM_CONFIG, ...scene.customBackdrop }
    : { ...DEFAULT_CUSTOM_CONFIG, enabled: false };

  const isCustomActive = Boolean(scene.customBackdrop?.enabled);

  const patchCustom = (patch: Partial<CustomBackdropConfig>) => {
    onUpdateScene(activeSceneIndex, {
      customBackdrop: {
        ...cfg,
        enabled: true,
        ...patch,
      },
    });
  };

  const applyTheme = (themeConfig: CustomBackdropConfig) => {
    onUpdateScene(activeSceneIndex, {
      customBackdrop: {
        ...themeConfig,
        customImageUrl: cfg.customImageUrl,
        enabled: true,
      },
    });
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        patchCustom({
          enabled: true,
          customImageUrl: reader.result,
          customImageDim: cfg.customImageDim ?? 0.25,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const resetToPreset = () => {
    onUpdateScene(activeSceneIndex, {
      customBackdrop: undefined,
    });
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Scene Strip */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F5F1EB]">
              Background designer
            </h2>
            <p className="mt-0.5 text-xs text-[#A3998E]">
              Design Scene {activeSceneIndex + 1}&apos;s stage live — colors, patterns, lights, curtains, or your own image.
            </p>
          </div>
          {isCustomActive && (
            <button
              type="button"
              onClick={resetToPreset}
              className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-[#C7BEB3] transition-colors hover:border-[#E09F3E]/60 hover:text-[#E09F3E] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Use Preset</span>
            </button>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {scenes.map((sc, idx) => {
            const active = idx === activeSceneIndex;
            const customTag = sc.customBackdrop?.enabled ? ' · Custom' : '';
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScene(idx)}
                className={`flex min-w-[88px] flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-colors shrink-0 ${
                  active
                    ? 'border-[#E09F3E] bg-[#E09F3E]/12 text-[#F5F1EB]'
                    : 'border-white/[0.08] bg-[#141216] text-[#B3A99E] hover:border-white/20 hover:text-[#F5F1EB]'
                }`}
              >
                <span className="font-mono text-[11px] tabular-nums">
                  Scene {idx + 1}
                </span>
                <span className="mt-0.5 text-[10px] text-[#9B9186] whitespace-nowrap">
                  {(BACKDROP_OPTIONS.find((b) => b.id === sc.backdrop)?.label || sc.backdrop).split(' ')[0]}
                  {customTag}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode toggle: Custom Designer vs Illustrated Preset */}
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#141216] p-1">
        <button
          type="button"
          onClick={() => patchCustom({ enabled: true })}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors ${
            isCustomActive
              ? 'bg-[#E09F3E] text-[#16120D]'
              : 'text-[#B3A99E] hover:text-[#F5F1EB]'
          }`}
        >
          <Palette className="h-3.5 w-3.5" />
          <span>Custom Design</span>
        </button>
        <button
          type="button"
          onClick={resetToPreset}
          className={`rounded-md py-2 text-xs font-medium transition-colors ${
            !isCustomActive
              ? 'bg-[#26222B] text-[#F5F1EB]'
              : 'text-[#B3A99E] hover:text-[#F5F1EB]'
          }`}
        >
          Illustrated Preset
        </button>
      </div>

      {!isCustomActive && (
        <div className="space-y-2.5">
          <span className="block text-xs font-medium text-[#C7BEB3]">
            Built-in illustrated backdrops
          </span>
          <div className="grid grid-cols-2 gap-2">
            {BACKDROP_OPTIONS.map((opt) => {
              const active = scene.backdrop === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateScene(activeSceneIndex, { backdrop: opt.id, customBackdrop: undefined })}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#E09F3E] bg-[#E09F3E]/12 text-[#F5F1EB]'
                      : 'border-white/[0.08] bg-[#141216] text-[#B3A99E] hover:border-white/20 hover:text-[#F5F1EB]'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20"
                    style={{ backgroundColor: opt.accent }}
                  />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* One-click Curated Designer Themes */}
      <div className="space-y-2.5 border-t border-white/[0.08] pt-5">
        <span className="block text-xs font-medium text-[#E7DFD5]">
          One-click stage themes
        </span>
        <div className="grid grid-cols-2 gap-2">
          {BACKGROUND_THEME_PRESETS.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => applyTheme(theme.config)}
              className="group flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-[#141216] p-2 text-left transition-colors hover:border-[#E09F3E]/60"
            >
              <span
                className="h-8 w-8 shrink-0 rounded-md border border-white/15 shadow-inner"
                style={{
                  background: `linear-gradient(180deg, ${theme.config.skyTop} 0%, ${theme.config.skyMid} 55%, ${theme.config.skyBottom} 100%)`,
                }}
              />
              <span className="min-w-0 truncate text-xs font-medium text-[#E7DFD5] group-hover:text-[#FFE8A3]">
                {theme.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Color Palette Controls */}
      <div className="space-y-3 border-t border-white/[0.08] pt-5">
        <span className="block text-xs font-medium text-[#E7DFD5]">Stage colors</span>
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { key: 'skyTop', label: 'Sky Top' },
              { key: 'skyMid', label: 'Wall Mid' },
              { key: 'skyBottom', label: 'Horizon' },
              { key: 'floorColor', label: 'Stage Floor' },
              { key: 'curtainColor', label: 'Curtains' },
              { key: 'accentColor', label: 'Gold / Glow' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer flex-col gap-1.5 rounded-lg border border-white/[0.08] bg-[#141216] p-2"
            >
              <span className="text-[11px] text-[#B3A99E]">{item.label}</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={cfg[item.key]}
                  onChange={(e) => patchCustom({ [item.key]: e.target.value })}
                  className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span className="font-mono text-[10px] uppercase text-[#C7BEB3]">
                  {cfg[item.key]}
                </span>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Architecture Pattern & Glow */}
      <div className="space-y-4 border-t border-white/[0.08] pt-5">
        <div className="space-y-1.5">
          <label htmlFor="bg-pattern" className="block text-xs font-medium text-[#E7DFD5]">
            Backdrop pattern / architecture
          </label>
          <select
            id="bg-pattern"
            value={cfg.pattern}
            onChange={(e) => patchCustom({ pattern: e.target.value as BackdropPatternId })}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-3 py-2 text-xs text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {BACKDROP_PATTERN_OPTIONS.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#19171C]">
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="bg-glow" className="font-medium text-[#C7BEB3]">
              Center spotlight glow
            </label>
            <span className="font-mono tabular-nums text-[#E09F3E]">
              {Math.round(cfg.glowIntensity * 100)}%
            </span>
          </div>
          <input
            id="bg-glow"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={cfg.glowIntensity}
            onChange={(e) => patchCustom({ glowIntensity: Number(e.target.value) })}
            className="w-full accent-[#E09F3E]"
          />
        </div>
      </div>

      {/* Stage Decorations Toggles */}
      <div className="space-y-2.5 border-t border-white/[0.08] pt-5">
        <span className="block text-xs font-medium text-[#E7DFD5]">Stage decorations</span>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { key: 'showCurtains', label: 'Velvet Curtains' },
              { key: 'showToran', label: 'Marigold Toran' },
              { key: 'showFairyLights', label: 'Fairy Lights' },
              { key: 'showSpotlight', label: 'Stage Spotlight' },
              { key: 'showMotes', label: 'Floating Sparkles' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/[0.08] bg-[#141216] px-3 py-2 text-xs text-[#E7DFD5]"
            >
              <input
                type="checkbox"
                checked={Boolean(cfg[item.key])}
                onChange={(e) => patchCustom({ [item.key]: e.target.checked })}
                className="accent-[#E09F3E]"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Upload Custom Image Background */}
      <div className="space-y-3 border-t border-white/[0.08] pt-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#E7DFD5]">Custom background image</span>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-[#E09F3E] transition-colors hover:border-[#E09F3E]/60">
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

        {cfg.customImageUrl ? (
          <div className="space-y-2.5 rounded-lg border border-white/[0.08] bg-[#141216] p-2.5">
            <div className="relative overflow-hidden rounded-md border border-white/10">
              <img
                src={cfg.customImageUrl}
                alt="Custom stage backdrop preview"
                className="h-28 w-full object-cover"
              />
              <button
                type="button"
                aria-label="Remove background image"
                onClick={() => patchCustom({ customImageUrl: undefined })}
                className="absolute right-1.5 top-1.5 rounded-full bg-black/75 p-1 text-white hover:bg-red-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#C7BEB3]">Overlay dim (for readability)</span>
                <span className="font-mono tabular-nums text-[#E09F3E]">
                  {Math.round((cfg.customImageDim ?? 0.25) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.85}
                step={0.05}
                value={cfg.customImageDim ?? 0.25}
                onChange={(e) => patchCustom({ customImageDim: Number(e.target.value) })}
                className="w-full accent-[#E09F3E]"
              />
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-[#8A8177]">
            Upload any photo, wallpaper, or AI-generated scene to replace the background wall while keeping curtains, toran, and stage lighting on top.
          </p>
        )}
      </div>

      {/* Apply to All Scenes */}
      <div className="border-t border-white/[0.08] pt-4">
        <button
          type="button"
          onClick={() =>
            onApplyBackdropToAll(
              isCustomActive ? { ...cfg, enabled: true } : undefined,
              scene.backdrop,
            )
          }
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E09F3E]/50 bg-[#E09F3E]/12 px-4 py-2.5 text-xs font-semibold text-[#FFE8A3] transition-colors hover:bg-[#E09F3E]/22"
        >
          <Copy className="h-3.5 w-3.5" />
          <span>Apply This Background to All {scenes.length} Scenes</span>
        </button>
      </div>
    </div>
  );
}
