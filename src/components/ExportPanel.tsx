import { useMemo, useRef } from 'react';
import {
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  Save,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import type { AudioMixSettings, ReelProject } from '../types.ts';
import { runReelQaChecks } from '../engine/qaCheck.ts';

interface ExportPanelProps {
  project: ReelProject;
  mix: AudioMixSettings;
  savedProjects: ReelProject[];
  isExporting: boolean;
  exportProgress: number;
  exportStatus: string | null;
  exportQuality: 'standard' | 'hd' | 'ultra';
  onChangeExportQuality: (q: 'standard' | 'hd' | 'ultra') => void;
  exportFps: 30 | 60;
  onChangeExportFps: (fps: 30 | 60) => void;
  onExportVideo: () => void;
  onCancelExport: () => void;
  onExportContactSheet: () => void;
  onExportManifest: () => void;
  onExportEditableJson: () => void;
  onImportEditableJson: (file: File) => void;
  onUpdateProject: (patch: Partial<ReelProject>) => void;
  onUpdateMix: (patch: Partial<AudioMixSettings>) => void;
  onSaveProject: () => void;
  onLoadProject: (proj: ReelProject) => void;
  onDeleteSavedProject: (id: string) => void;
}

export function ExportPanel({
  project,
  mix,
  savedProjects,
  isExporting,
  exportProgress,
  exportStatus,
  exportQuality,
  onChangeExportQuality,
  exportFps,
  onChangeExportFps,
  onExportVideo,
  onCancelExport,
  onExportContactSheet,
  onExportManifest,
  onExportEditableJson,
  onImportEditableJson,
  onUpdateProject,
  onUpdateMix,
  onSaveProject,
  onLoadProject,
  onDeleteSavedProject,
}: ExportPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const totalSec = project.scenes.reduce((acc, s) => acc + (s.audioDurationSec || s.durationSec), 0);
  const qaResults = useMemo(() => runReelQaChecks(project), [project]);

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-1.5">
        <h2 className="font-display text-xl font-semibold text-[#F5F1EB]">
          Export reel
        </h2>
        <p className="text-sm text-[#A3998E]">
          9:16 vertical · {exportQuality === 'standard' ? '720×1280 (Fast)' : '1080×1920'} · {totalSec.toFixed(1)} s · {project.scenes.length} scenes
        </p>
      </div>

      {/* Primary Video Export */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[#C7BEB3]">Frame rate (zero dropped frames)</span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#141216] p-1">
            {(
              [
                { id: 30, label: '30 fps Smooth' },
                { id: 60, label: '60 fps Ultra' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isExporting}
                onClick={() => onChangeExportFps(opt.id)}
                className={`rounded-md py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                  exportFps === opt.id
                    ? 'bg-[#E09F3E] text-[#16120D]'
                    : 'text-[#B3A99E] hover:text-[#F5F1EB]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[#C7BEB3]">Export quality (H.264 MP4)</span>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#141216] p-1">
            {(
              [
                { id: 'standard', label: 'Fast 720p' },
                { id: 'hd', label: 'HD 1080p' },
                { id: 'ultra', label: 'Ultra' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isExporting}
                onClick={() => onChangeExportQuality(opt.id)}
                className={`rounded-md py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                  exportQuality === opt.id
                    ? 'bg-[#E09F3E] text-[#16120D]'
                    : 'text-[#B3A99E] hover:text-[#F5F1EB]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={onExportVideo}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#E09F3E] px-4 py-3 text-sm font-semibold text-[#16120D] transition-colors hover:bg-[#EEB358] disabled:opacity-60"
          >
            <Video className="h-4 w-4" />
            <span>
              {isExporting
                ? `Rendering ${Math.round(exportProgress * 100)}%`
                : `Export Smooth MP4 (${exportFps} fps)`}
            </span>
          </button>
          {isExporting && (
            <button
              type="button"
              onClick={onCancelExport}
              className="rounded-lg border border-white/20 bg-white/[0.04] px-3 py-3 text-xs font-medium text-[#F87171] transition-colors hover:bg-[#DC2626]/15 whitespace-nowrap"
            >
              Cancel
            </button>
          )}
        </div>

        {isExporting && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-[#E09F3E] transition-all duration-150"
              style={{ width: `${Math.round(exportProgress * 100)}%` }}
            />
          </div>
        )}

        {exportStatus && (
          <p className="text-xs text-[#C7BEB3]">{exportStatus}</p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportContactSheet}
            className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-[#F5F1EB] transition-colors hover:border-[#E09F3E]/60 whitespace-nowrap"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[#E09F3E]" />
            <span>Contact Sheet PNG</span>
          </button>
          <button
            type="button"
            onClick={onExportManifest}
            className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-[#F5F1EB] transition-colors hover:border-[#E09F3E]/60 whitespace-nowrap"
          >
            <FileJson className="h-3.5 w-3.5 text-[#E09F3E]" />
            <span>OMEGA Manifest</span>
          </button>
          <button
            type="button"
            onClick={onSaveProject}
            className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-[#F5F1EB] transition-colors hover:border-[#E09F3E]/60 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5 text-[#E09F3E]" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            onClick={onExportEditableJson}
            className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-[#F5F1EB] transition-colors hover:border-[#E09F3E]/60 whitespace-nowrap"
          >
            <FileJson className="h-3.5 w-3.5 text-[#C7BEB3]" />
            <span>Backup Episode</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportEditableJson(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-transparent px-3 py-2 text-xs text-[#C7BEB3] transition-colors hover:border-white/25 hover:text-[#F5F1EB]"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Import Episode JSON</span>
        </button>
      </div>

      {/* Pre-Release QA Checklist */}
      <div className="space-y-3 border-t border-white/[0.08] pt-5">
        <h3 className="text-sm font-medium text-[#F5F1EB]">Pre-release checks</h3>
        <div className="divide-y divide-white/[0.06]">
          {qaResults.map((check) => {
            const labelColor =
              check.status === 'PASS'
                ? 'text-[#34D399]'
                : check.status === 'FAIL'
                  ? 'text-[#F87171]'
                  : 'text-[#FBBF24]';
            return (
              <div key={check.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[#E7DFD5]">{check.label}</div>
                  <div className="mt-0.5 leading-relaxed text-[#9B9186]">{check.detail}</div>
                </div>
                <span className={`font-mono font-medium whitespace-nowrap shrink-0 ${labelColor}`}>
                  {check.status}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stage & Cadence Controls */}
      <div className="space-y-4 border-t border-white/[0.08] pt-5">
        <h3 className="text-sm font-medium text-[#F5F1EB]">Stage settings</h3>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-[#C7BEB3]">Animation cadence</span>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#141216] p-1">
            {([12, 24, 30] as const).map((fps) => (
              <button
                key={fps}
                type="button"
                onClick={() => onUpdateProject({ cadenceFps: fps })}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  project.cadenceFps === fps
                    ? 'bg-[#E09F3E] text-[#16120D]'
                    : 'text-[#B3A99E] hover:text-[#F5F1EB]'
                }`}
              >
                {fps === 12 ? '12 fps Twos' : fps === 24 ? '24 fps Film' : '30 fps Smooth'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 text-sm text-[#D6CEC3]">
          <label className="flex items-center justify-between">
            <span>Intro title hook banner</span>
            <input
              type="checkbox"
              checked={project.showIntroHook !== false}
              onChange={(e) => onUpdateProject({ showIntroHook: e.target.checked })}
              className="h-4 w-4 accent-[#E09F3E]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>End-card episode stamp</span>
            <input
              type="checkbox"
              checked={project.showEndCard !== false}
              onChange={(e) => onUpdateProject({ showEndCard: e.target.checked })}
              className="h-4 w-4 accent-[#E09F3E]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Katputli stage strings</span>
            <input
              type="checkbox"
              checked={mix.showStrings}
              onChange={(e) => onUpdateMix({ showStrings: e.target.checked })}
              className="h-4 w-4 accent-[#E09F3E]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Word-highlight captions</span>
            <input
              type="checkbox"
              checked={mix.showCaptions}
              onChange={(e) => onUpdateMix({ showCaptions: e.target.checked })}
              className="h-4 w-4 accent-[#E09F3E]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Reels safe-zone guide</span>
            <input
              type="checkbox"
              checked={mix.showSafeZone}
              onChange={(e) => onUpdateMix({ showSafeZone: e.target.checked })}
              className="h-4 w-4 accent-[#E09F3E]"
            />
          </label>
        </div>
      </div>

      {/* Saved Drafts Library */}
      <div className="space-y-3 border-t border-white/[0.08] pt-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-[#F5F1EB]">Saved reels</h3>
          <span className="font-mono text-xs tabular-nums text-[#8A8177]">{savedProjects.length}</span>
        </div>

        {savedProjects.length === 0 ? (
          <p className="text-xs text-[#8A8177]">
            Save a draft to keep multiple Bantu & Babli episodes ready here.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
            {savedProjects.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[#F5F1EB]">{p.title}</div>
                  <div className="font-mono text-[11px] tabular-nums text-[#8A8177]">
                    {p.scenes.length} scenes · {new Date(p.updatedAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadProject(p)}
                    aria-label={`Load ${p.title}`}
                    className="rounded-md border border-white/10 p-1.5 text-[#E09F3E] hover:border-[#E09F3E]/60"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedProject(p.id)}
                    aria-label={`Delete ${p.title}`}
                    className="rounded-md border border-white/10 p-1.5 text-[#F87171] hover:bg-[#DC2626]/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Style Contract Summary */}
      <div className="space-y-2.5 border-t border-white/[0.08] pt-5">
        <h3 className="text-sm font-medium text-[#F5F1EB]">Style contract</h3>
        <dl className="space-y-2 text-xs leading-relaxed">
          <div>
            <dt className="text-[#8A8177]">Visual style</dt>
            <dd className="text-[#D6CEC3]">{project.styleContract.style}</dd>
          </div>
          <div>
            <dt className="text-[#8A8177]">Cadence</dt>
            <dd className="text-[#D6CEC3]">{project.styleContract.cadence}</dd>
          </div>
          <div>
            <dt className="text-[#8A8177]">Camera & framing</dt>
            <dd className="text-[#D6CEC3]">{project.styleContract.camera}</dd>
          </div>
          <div>
            <dt className="text-[#8A8177]">Never do</dt>
            <dd className="mt-1 space-y-1 text-[#C7BEB3]">
              {project.styleContract.neverDo.map((rule, i) => (
                <div key={i}>— {rule}</div>
              ))}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
