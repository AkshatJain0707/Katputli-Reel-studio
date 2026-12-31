import React, { useState } from 'react';
import { Loader2, Wand2 } from 'lucide-react';
import type { LanguageMix, ReelProject, ReelTone } from '../types.ts';
import {
  LANGUAGE_OPTIONS,
  STARTER_IDEA_PROMPTS,
  TONE_OPTIONS,
} from '../data/presets.ts';

interface ScriptPanelProps {
  project: ReelProject;
  isGenerating: boolean;
  error: string | null;
  onGenerateReel: (params: {
    idea: string;
    script: string;
    tone: ReelTone;
    languageMix: LanguageMix;
    targetDuration: number;
  }) => void;
}

export function ScriptPanel({
  project,
  isGenerating,
  error,
  onGenerateReel,
}: ScriptPanelProps) {
  const [idea, setIdea] = useState(project.topic);
  const [script, setScript] = useState('');
  const [tone, setTone] = useState<ReelTone>(project.tone);
  const [languageMix, setLanguageMix] = useState<LanguageMix>(project.languageMix);
  const [targetDuration, setTargetDuration] = useState(30);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerateReel({ idea, script, tone, languageMix, targetDuration });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-8">
      <div className="space-y-1.5">
        <h2 className="font-display text-xl font-semibold text-[#F5F1EB]">
          Turn any idea into a reel
        </h2>
        <p className="text-sm leading-relaxed text-[#B3A99E]">
          Drop a topic or your rough script. We direct Bantu Bhaiyaa and Babli Bhabi with scenes, comic expressions, camera moves, facts, and voice cues.
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor="reel-idea" className="block text-sm font-medium text-[#E7DFD5]">
          Educational idea or topic
        </label>
        <textarea
          id="reel-idea"
          rows={3}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder="Example: Why onions make you cry, explained with funny kitchen drama"
          className="w-full rounded-lg border border-white/10 bg-[#141216] px-3.5 py-2.5 text-sm text-[#F5F1EB] placeholder-[#7B7268] focus:border-[#E09F3E] focus:outline-none"
        />
        <div className="flex flex-wrap gap-2 pt-1">
          {STARTER_IDEA_PROMPTS.slice(0, 4).map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => setIdea(prompt)}
              className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left text-xs text-[#C7BEB3] transition-colors hover:border-[#E09F3E]/50 hover:text-[#F5F1EB]"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="reel-script" className="block text-sm font-medium text-[#E7DFD5]">
          Optional rough script or key lines
        </label>
        <textarea
          id="reel-script"
          rows={4}
          value={script}
          onChange={(e) => setScript(e.target.value)}
          placeholder="Paste your own Hinglish/Marwadi dialogue or bullet notes here (optional). Leave blank to let the writer craft it from scratch."
          className="w-full rounded-lg border border-white/10 bg-[#141216] px-3.5 py-2.5 text-sm text-[#F5F1EB] placeholder-[#7B7268] focus:border-[#E09F3E] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="reel-tone" className="block text-sm font-medium text-[#E7DFD5]">
            Comedy tone
          </label>
          <select
            id="reel-tone"
            value={tone}
            onChange={(e) => setTone(e.target.value as ReelTone)}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-3 py-2.5 text-sm text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {TONE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-[#19171C]">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="reel-lang" className="block text-sm font-medium text-[#E7DFD5]">
            Language flavor
          </label>
          <select
            id="reel-lang"
            value={languageMix}
            onChange={(e) => setLanguageMix(e.target.value as LanguageMix)}
            className="w-full rounded-lg border border-white/10 bg-[#141216] px-3 py-2.5 text-sm text-[#F5F1EB] focus:border-[#E09F3E] focus:outline-none"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-[#19171C]">
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <label htmlFor="reel-duration" className="font-medium text-[#E7DFD5]">
            Target reel length
          </label>
          <span className="font-mono text-xs tabular-nums text-[#E09F3E]">
            {targetDuration} s · ~{Math.max(4, Math.min(9, Math.round(targetDuration / 5.5)))} scenes
          </span>
        </div>
        <input
          id="reel-duration"
          type="range"
          min={15}
          max={60}
          step={5}
          value={targetDuration}
          onChange={(e) => setTargetDuration(Number(e.target.value))}
          className="w-full accent-[#E09F3E]"
        />
        <div className="flex justify-between font-mono text-[11px] tabular-nums text-[#8A8177]">
          <span>15 s</span>
          <span>30 s</span>
          <span>45 s</span>
          <span>60 s</span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-sm text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isGenerating || (!idea.trim() && !script.trim())}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E09F3E] px-4 py-3 text-sm font-semibold text-[#16120D] transition-colors hover:bg-[#EEB358] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isGenerating ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Directing scenes...</span>
          </>
        ) : (
          <>
            <Wand2 className="h-4 w-4" />
            <span>Generate Reel Script</span>
          </>
        )}
      </button>

      <div className="border-t border-white/[0.08] pt-5">
        <div className="text-xs font-medium text-[#A3998E]">Current story</div>
        <div className="mt-1.5 font-display text-base font-semibold text-[#F5F1EB]">
          {project.title}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-[#B3A99E]">
          {project.logline}
        </p>
        <p className="mt-2.5 text-xs leading-relaxed text-[#E09F3E]">
          Key takeaway: {project.educationalTakeaway}
        </p>
      </div>
    </form>
  );
}
