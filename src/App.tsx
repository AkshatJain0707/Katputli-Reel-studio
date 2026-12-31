import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ActionId,
  AudioMixSettings,
  ExpressionId,
  LanguageMix,
  ReelProject,
  ReelScene,
  ReelTone,
  SfxId,
  SpeakerId,
  VoiceProfile,
} from './types.ts';
import {
  BABLI_IMAGE_PATH,
  BANTU_IMAGE_PATH,
  DEFAULT_BABLI_VOICE,
  DEFAULT_BANTU_VOICE,
  DEFAULT_PROJECT,
} from './data/presets.ts';
import { StudioAudioEngine } from './engine/audioEngine.ts';
import { cleanSpokenText } from './engine/dialogueExpression.ts';
import { renderContactSheet, renderFrame, type StageAssets } from './engine/stageRenderer.ts';
import { ScriptPanel } from './components/ScriptPanel.tsx';
import { ScenesPanel } from './components/ScenesPanel.tsx';
import { VoicesPanel } from './components/VoicesPanel.tsx';
import { ExportPanel } from './components/ExportPanel.tsx';

type StudioTab = 'script' | 'scenes' | 'voices' | 'export';

const STORAGE_KEY = 'kathputli_reel_studio_saved_v1';

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const tenths = Math.floor((s % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`;
}

function makeSceneId(): string {
  return `sc_${Math.random().toString(36).slice(2, 8)}`;
}

function loadSavedProjects(): ReelProject[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [project, setProject] = useState<ReelProject>(DEFAULT_PROJECT);
  const [activeTab, setActiveTab] = useState<StudioTab>('script');
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sceneLocalTime, setSceneLocalTime] = useState(0);

  const [mix, setMix] = useState<AudioMixSettings>({
    voiceVolume: 1.0,
    sfxVolume: 0.72,
    musicVolume: 0.14,
    musicEnabled: true,
    muted: false,
    showSafeZone: false,
    showCaptions: true,
    showStrings: true,
  });

  const [isGeneratingReel, setIsGeneratingReel] = useState(false);
  const [reelError, setReelError] = useState<string | null>(null);

  const [generatingVoiceSceneId, setGeneratingVoiceSceneId] = useState<string | null>(null);
  const [isBatchGeneratingVoices, setIsBatchGeneratingVoices] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0 });
  const [auditioningSpeaker, setAuditioningSpeaker] = useState<'bantu' | 'babli' | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [savedProjects, setSavedProjects] = useState<ReelProject[]>(() => loadSavedProjects());

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioEngineRef = useRef<StudioAudioEngine | null>(null);
  const audioBuffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const assetsRef = useRef<StageAssets>({ bantuImg: null, babliImg: null });

  const playbackStateRef = useRef({
    isPlaying: false,
    sceneIndex: 0,
    sceneLocalTime: 0,
    globalTime: 0,
    idleTime: 0,
    lastFrameTs: 0,
    triggeredSceneAudio: -1,
    exporting: false,
  });
  const enteredCharsRef = useRef<{ bantu: boolean; babli: boolean }>({ bantu: false, babli: false });
  const entryVoiceTimerRef = useRef<number | null>(null);

  const projectRef = useRef(project);
  projectRef.current = project;
  const mixRef = useRef(mix);
  mixRef.current = mix;

  // Derived timeline math
  const sceneDurations = useMemo(
    () => project.scenes.map((s) => Math.max(0.5, s.audioDurationSec || s.durationSec)),
    [project.scenes],
  );
  const totalDuration = useMemo(
    () => sceneDurations.reduce((acc, d) => acc + d, 0),
    [sceneDurations],
  );
  const currentGlobalTime = useMemo(() => {
    let acc = 0;
    for (let i = 0; i < activeSceneIndex; i++) acc += sceneDurations[i] || 0;
    return acc + sceneLocalTime;
  }, [activeSceneIndex, sceneLocalTime, sceneDurations]);

  // Initialize audio engine once
  useEffect(() => {
    const engine = new StudioAudioEngine();
    audioEngineRef.current = engine;
    return () => {
      engine.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  // Sync audio mixer settings
  useEffect(() => {
    audioEngineRef.current?.setMix(mix.voiceVolume, mix.sfxVolume, mix.musicVolume, mix.muted);
    if (isPlaying && mix.musicEnabled && !mix.muted) {
      audioEngineRef.current?.startFolkGroove();
    } else {
      audioEngineRef.current?.stopFolkGroove();
    }
  }, [mix, isPlaying]);

  // Load both exact attached character PNG assets once
  useEffect(() => {
    const loadImg = (src: string, key: 'bantuImg' | 'babliImg') => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      img.onload = () => {
        assetsRef.current[key] = img;
      };
    };
    loadImg(BANTU_IMAGE_PATH, 'bantuImg');
    loadImg(BABLI_IMAGE_PATH, 'babliImg');
  }, []);

  // Helper to clear any pending post-entry voice playback cleanly
  const clearEntryVoiceTimer = useCallback(() => {
    if (entryVoiceTimerRef.current !== null) {
      window.clearTimeout(entryVoiceTimerRef.current);
      entryVoiceTimerRef.current = null;
    }
  }, []);

  // Helper to start a scene's audio, Rajasthani swag entry beat & SFX cue
  const triggerSceneAudio = useCallback((sceneIdx: number) => {
    const proj = projectRef.current;
    const sc = proj.scenes[sceneIdx];
    const engine = audioEngineRef.current;
    if (!sc || !engine) return;

    clearEntryVoiceTimer();

    // Detect first entry of Bantu or Babli in this reel and fire their signature Rajasthani beat!
    let entryBeatPlayed = false;
    if (sc.speaker === 'bantu' && !enteredCharsRef.current.bantu) {
      enteredCharsRef.current.bantu = true;
      engine.playRajasthaniEntry('bantu');
      entryBeatPlayed = true;
    } else if (sc.speaker === 'babli' && !enteredCharsRef.current.babli) {
      enteredCharsRef.current.babli = true;
      engine.playRajasthaniEntry('babli');
      entryBeatPlayed = true;
    } else if (sc.speaker === 'both' && (!enteredCharsRef.current.bantu || !enteredCharsRef.current.babli)) {
      if (!enteredCharsRef.current.bantu) {
        enteredCharsRef.current.bantu = true;
        engine.playRajasthaniEntry('bantu');
      } else {
        enteredCharsRef.current.babli = true;
        engine.playRajasthaniEntry('babli');
      }
      entryBeatPlayed = true;
    } else if (sc.sfx && sc.sfx !== 'none') {
      engine.playSfx(sc.sfx, sc.speaker);
    }

    const cachedBuf = audioBuffersRef.current.get(sc.id);
    if (cachedBuf) {
      const rate = sc.speaker === 'babli' ? proj.babliVoice.pitchHint : proj.bantuVoice.pitchHint;
      if (entryBeatPlayed) {
        // Give the Rajasthani dholak entry riff a punchy beat before dialogue drops!
        entryVoiceTimerRef.current = window.setTimeout(() => {
          entryVoiceTimerRef.current = null;
          if (playbackStateRef.current.isPlaying) {
            audioEngineRef.current?.playVoiceBuffer(cachedBuf, sc.speaker, rate);
          }
        }, 1050);
      } else {
        engine.playVoiceBuffer(cachedBuf, sc.speaker, rate);
      }
    } else {
      engine.stopVoice();
    }
  }, [clearEntryVoiceTimer]);

  const stopPlayback = useCallback(() => {
    clearEntryVoiceTimer();
    playbackStateRef.current.isPlaying = false;
    playbackStateRef.current.triggeredSceneAudio = -1;
    setIsPlaying(false);
    audioEngineRef.current?.stopVoice();
    audioEngineRef.current?.stopFolkGroove();
  }, [clearEntryVoiceTimer]);

  const jumpToScene = useCallback(
    (index: number, autoPlayAudio = false) => {
      clearEntryVoiceTimer();
      const clamped = Math.max(0, Math.min(projectRef.current.scenes.length - 1, index));
      if (clamped === 0) {
        enteredCharsRef.current = { bantu: false, babli: false };
      }
      let g = 0;
      for (let i = 0; i < clamped; i++) {
        const s = projectRef.current.scenes[i];
        g += Math.max(0.5, s.audioDurationSec || s.durationSec);
      }
      playbackStateRef.current.sceneIndex = clamped;
      playbackStateRef.current.sceneLocalTime = 0;
      playbackStateRef.current.globalTime = g;
      playbackStateRef.current.triggeredSceneAudio = autoPlayAudio ? clamped : -1;
      setActiveSceneIndex(clamped);
      setSceneLocalTime(0);
      if (autoPlayAudio) {
        audioEngineRef.current?.ensureContext();
        triggerSceneAudio(clamped);
      } else {
        audioEngineRef.current?.stopVoice();
      }
    },
    [triggerSceneAudio, clearEntryVoiceTimer],
  );

  // Stop recorder ref holder for end-of-reel auto-stop
  const stopExportRef = useRef<(() => void) | null>(null);

  // Main deterministic animation loop
  useEffect(() => {
    let rafId = 0;
    let lastUiSync = 0;

    const loop = (ts: number) => {
      const st = playbackStateRef.current;
      const proj = projectRef.current;
      const canvas = canvasRef.current;

      if (st.lastFrameTs === 0) st.lastFrameTs = ts;
      const dt = Math.min(0.08, (ts - st.lastFrameTs) / 1000);
      st.lastFrameTs = ts;

      if (st.isPlaying && proj.scenes.length > 0) {
        const curScene = proj.scenes[st.sceneIndex];
        const curDur = Math.max(0.5, curScene.audioDurationSec || curScene.durationSec);

        if (st.triggeredSceneAudio !== st.sceneIndex) {
          st.triggeredSceneAudio = st.sceneIndex;
          triggerSceneAudio(st.sceneIndex);
        }

        st.sceneLocalTime += dt;
        st.globalTime += dt;

        if (st.sceneLocalTime >= curDur) {
          if (st.sceneIndex < proj.scenes.length - 1) {
            st.sceneIndex += 1;
            st.sceneLocalTime = 0;
            st.triggeredSceneAudio = st.sceneIndex;
            triggerSceneAudio(st.sceneIndex);
            setActiveSceneIndex(st.sceneIndex);
          } else {
            // Reached end of reel
            if (st.exporting && stopExportRef.current) {
              stopExportRef.current();
            } else {
              st.isPlaying = false;
              st.sceneLocalTime = curDur;
              st.triggeredSceneAudio = -1;
              setIsPlaying(false);
              setSceneLocalTime(curDur);
              audioEngineRef.current?.stopVoice();
              audioEngineRef.current?.stopFolkGroove();
            }
          }
        }

        if (st.exporting) {
          const total = proj.scenes.reduce((a, s) => a + Math.max(0.5, s.audioDurationSec || s.durationSec), 0);
          setExportProgress(Math.min(1, st.globalTime / Math.max(0.5, total)));
        }

        if (ts - lastUiSync > 70) {
          setSceneLocalTime(st.sceneLocalTime);
          lastUiSync = ts;
        }
      }

      st.idleTime += dt;

      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const amp = st.isPlaying ? audioEngineRef.current?.getVoiceAmplitude() ?? 0 : 0;
          renderFrame({
            ctx,
            project: proj,
            sceneIndex: st.sceneIndex,
            sceneLocalTime: st.sceneLocalTime,
            globalTime: st.globalTime,
            idleTime: st.idleTime,
            voiceAmplitude: amp,
            isPlaying: st.isPlaying,
            assets: assetsRef.current,
            mix: mixRef.current,
          });
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [triggerSceneAudio]);

  const togglePlay = useCallback(() => {
    const st = playbackStateRef.current;
    if (st.isPlaying) {
      stopPlayback();
    } else {
      audioEngineRef.current?.ensureContext();
      // If parked at very end, rewind to start
      const curScene = projectRef.current.scenes[st.sceneIndex];
      const curDur = Math.max(0.5, curScene?.audioDurationSec || curScene?.durationSec || 5);
      if (st.sceneIndex >= projectRef.current.scenes.length - 1 && st.sceneLocalTime >= curDur - 0.08) {
        st.sceneIndex = 0;
        st.sceneLocalTime = 0;
        st.globalTime = 0;
        setActiveSceneIndex(0);
        setSceneLocalTime(0);
      }
      if (st.sceneIndex === 0 && st.sceneLocalTime <= 0.1) {
        enteredCharsRef.current = { bantu: false, babli: false };
      }
      st.isPlaying = true;
      st.lastFrameTs = 0;
      st.triggeredSceneAudio = st.sceneIndex;
      setIsPlaying(true);
      triggerSceneAudio(st.sceneIndex);
      if (mixRef.current.musicEnabled && !mixRef.current.muted) {
        audioEngineRef.current?.startFolkGroove();
      }
    }
  }, [stopPlayback, triggerSceneAudio]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        jumpToScene(activeSceneIndex + 1, false);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        jumpToScene(activeSceneIndex - 1, false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, jumpToScene, activeSceneIndex]);

  // Generate Reel Script via Server Gemini Helium API
  const handleGenerateReel = async (params: {
    idea: string;
    script: string;
    tone: ReelTone;
    languageMix: LanguageMix;
    targetDuration: number;
  }) => {
    stopPlayback();
    setIsGeneratingReel(true);
    setReelError(null);
    try {
      const res = await fetch('/api/generate-reel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          bantuVoiceStyle: project.bantuVoice.stylePrompt,
          babliVoiceStyle: project.babliVoice.stylePrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate reel script.');
      }
      const generated = data.reel;
      audioBuffersRef.current.clear();

      const scenes: ReelScene[] = (generated.scenes || []).map((s: Omit<ReelScene, 'id'>) => ({
        ...s,
        id: makeSceneId(),
        captionText: cleanSpokenText(s.dialogue || s.captionText || ''),
        autoSyncExpression: true,
        energy: s.energy || 'auto',
        durationSec: Math.max(2.5, Math.min(12, Number(s.durationSec) || 5)),
      }));

      setProject((prev) => ({
        ...prev,
        id: `reel_${Date.now().toString(36)}`,
        title: generated.title || 'Untitled Katputli Reel',
        topic: params.idea || params.script.slice(0, 120),
        logline: generated.logline || '',
        educationalTakeaway: generated.educationalTakeaway || '',
        tone: params.tone,
        languageMix: params.languageMix,
        styleContract: generated.styleContract || prev.styleContract,
        scenes,
        updatedAt: new Date().toISOString(),
      }));

      jumpToScene(0, false);
      setActiveTab('scenes');
    } catch (err) {
      setReelError(err instanceof Error ? err.message : 'Failed to generate reel script.');
    } finally {
      setIsGeneratingReel(false);
    }
  };

  // Generate voice audio for a single scene via Gemini 3.8 Flash TTS
  const generateVoiceForScene = useCallback(async (sceneIndex: number): Promise<boolean> => {
    const proj = projectRef.current;
    const sc = proj.scenes[sceneIndex];
    if (!sc || !sc.dialogue.trim()) return false;

    setGeneratingVoiceSceneId(sc.id);
    setVoiceError(null);
    try {
      const res = await fetch('/api/generate-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          speaker: sc.speaker,
          text: sc.dialogue,
          style: sc.voiceStyle,
          bantuVoice: proj.bantuVoice.voice,
          babliVoice: proj.babliVoice.voice,
          bantuStyle: proj.bantuVoice.stylePrompt,
          babliStyle: proj.babliVoice.stylePrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voice generation failed.');
      }

      const engine = audioEngineRef.current;
      if (!engine) throw new Error('Audio engine not ready.');
      const buffer = await engine.decodeBase64Audio(data.audioBase64);
      audioBuffersRef.current.set(sc.id, buffer);
      const rate = sc.speaker === 'babli' ? proj.babliVoice.pitchHint : proj.bantuVoice.pitchHint;
      const syncedDuration = Math.max(2.0, Number((buffer.duration / rate + 0.25).toFixed(2)));

      setProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((item) =>
          item.id === sc.id
            ? {
                ...item,
                audioBase64: data.audioBase64,
                audioMimeType: data.mimeType || 'audio/wav',
                audioDurationSec: syncedDuration,
              }
            : item,
        ),
        updatedAt: new Date().toISOString(),
      }));

      // Play preview immediately when triggered individually
      if (!playbackStateRef.current.isPlaying && !isBatchGeneratingVoices) {
        engine.playVoiceBuffer(buffer, sc.speaker, rate);
      }
      return true;
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Could not generate voice.');
      return false;
    } finally {
      setGeneratingVoiceSceneId(null);
    }
  }, [isBatchGeneratingVoices]);

  const handleGenerateAllVoices = async () => {
    stopPlayback();
    setIsBatchGeneratingVoices(true);
    setVoiceError(null);
    const total = project.scenes.length;
    setBatchProgress({ done: 0, total });

    for (let i = 0; i < total; i++) {
      await generateVoiceForScene(i);
      setBatchProgress({ done: i + 1, total });
    }
    setIsBatchGeneratingVoices(false);
  };

  const handleAuditionVoice = async (speaker: 'bantu' | 'babli') => {
    setAuditioningSpeaker(speaker);
    setVoiceError(null);
    try {
      const sampleText =
        speaker === 'bantu'
          ? 'Arre bhabi sa! <laugh> Mharo dimaag toh bilkul rocket jaisa chaale hai, bataau aaj ka naya jugaad?'
          : '<gasp> Hey Bhagwan Bantu bhaiyaa! Ruk jaao warna poora mohalla has-has ke lot jaayega! <laugh>';
      const profile = speaker === 'bantu' ? project.bantuVoice : project.babliVoice;
      const res = await fetch('/api/generate-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          speaker,
          text: sampleText,
          style: 'Short punchy audition sample with high comedy energy',
          bantuVoice: project.bantuVoice.voice,
          babliVoice: project.babliVoice.voice,
          bantuStyle: project.bantuVoice.stylePrompt,
          babliStyle: project.babliVoice.stylePrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice audition failed.');
      const engine = audioEngineRef.current;
      if (!engine) return;
      const buffer = await engine.decodeBase64Audio(data.audioBase64);
      engine.playVoiceBuffer(buffer, speaker, profile.pitchHint);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Voice audition failed.');
    } finally {
      setAuditioningSpeaker(null);
    }
  };

  const handleUpdateScene = (index: number, patch: Partial<ReelScene>) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc, i) => {
        if (i !== index) return sc;
        if ('audioBase64' in patch && !patch.audioBase64) {
          audioBuffersRef.current.delete(sc.id);
        }
        return { ...sc, ...patch };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAddScene = () => {
    const newScene: ReelScene = {
      id: makeSceneId(),
      speaker: activeSceneIndex % 2 === 0 ? 'babli' : 'bantu',
      dialogue: 'Arre suno ji, ek zabardast twist abhi baaki hai! <laugh>',
      captionText: 'Arre suno ji, ek zabardast twist abhi baaki hai!',
      voiceStyle: 'Playful teasing comedy setup',
      expression: 'mischievous',
      reactionExpression: 'shocked',
      autoSyncExpression: true,
      energy: 'auto',
      action: 'pop_in',
      backdrop: project.scenes[activeSceneIndex]?.backdrop || 'haveli',
      cameraShot: 'dutch_zoom',
      sfx: 'pop',
      durationSec: 4.5,
      popupLabel: 'Next Twist',
      popupTitle: 'Wait For It',
      popupFact: 'Add your key educational point here.',
    };
    setProject((prev) => ({
      ...prev,
      scenes: [...prev.scenes, newScene],
      updatedAt: new Date().toISOString(),
    }));
    jumpToScene(project.scenes.length, false);
  };

  const handleDeleteScene = (index: number) => {
    if (project.scenes.length <= 1) return;
    const removed = project.scenes[index];
    if (removed) audioBuffersRef.current.delete(removed.id);
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.filter((_, i) => i !== index),
      updatedAt: new Date().toISOString(),
    }));
    jumpToScene(Math.max(0, index - 1), false);
  };

  const handleMoveScene = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= project.scenes.length) return;
    setProject((prev) => {
      const next = [...prev.scenes];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, scenes: next, updatedAt: new Date().toISOString() };
    });
    jumpToScene(target, false);
  };

  const handleUpdateVoice = (speaker: 'bantu' | 'babli', patch: Partial<VoiceProfile>) => {
    setProject((prev) => ({
      ...prev,
      bantuVoice: speaker === 'bantu' ? { ...prev.bantuVoice, ...patch } : prev.bantuVoice,
      babliVoice: speaker === 'babli' ? { ...prev.babliVoice, ...patch } : prev.babliVoice,
      updatedAt: new Date().toISOString(),
    }));
  };

  // Export OMEGA Studio v3.0 compliant project manifest JSON
  const handleExportManifest = () => {
    let cursor = 0;
    const shots = project.scenes.map((sc, i) => {
      const dur = Number((sc.audioDurationSec || sc.durationSec).toFixed(2));
      const start = Number(cursor.toFixed(2));
      const end = Number((cursor + dur).toFixed(2));
      cursor = end;
      return {
        id: `SH_${String(i + 1).padStart(3, '0')}`,
        start,
        end,
        purpose: `${sc.speaker} delivers ${sc.popupTitle || 'comedic educational beat'}`,
        size: sc.cameraShot.startsWith('close') ? 'close' : sc.cameraShot === 'wide' ? 'wide' : 'medium',
        action: `${sc.action} with expression ${sc.expression}`,
        light: `Katputli stage spotlight on ${sc.backdrop}`,
        sound_cue: `${sc.sfx} + ${sc.speaker} voice`,
        transition: sc.cameraShot === 'whip_pan' ? 'Whip pan' : 'Cut on beat',
        camera: {
          from: sc.cameraShot === 'close_bantu' ? [-1.5, 0.2, 6] : sc.cameraShot === 'close_babli' ? [1.5, 0.2, 6] : [0, 0, 8],
          to: sc.cameraShot === 'close_bantu' ? [-1.2, 0.2, 4.8] : sc.cameraShot === 'close_babli' ? [1.2, 0.2, 4.8] : [0, 0, 7.2],
          target: [0, 0, 0],
          lens_mm: sc.cameraShot.startsWith('close') ? 85 : 35,
        },
      };
    });

    const audioCues = project.scenes.map((sc, i) => ({
      sound: sc.sfx === 'none' ? 'dialogue' : 'custom',
      start: shots[i].start,
      end: shots[i].end,
      azimuth: sc.speaker === 'bantu' ? [-24, -24] : sc.speaker === 'babli' ? [24, 24] : [0, 0],
      gain: 0.9,
      label: `${sc.speaker}: ${sc.captionText}`,
    }));

    const manifest = {
      title: project.title,
      fps: project.cadenceFps === 12 ? 24 : project.cadenceFps,
      width: project.width,
      height: project.height,
      duration: Number(cursor.toFixed(2)),
      seed: project.seed,
      render: {
        backend: 'web-webgl',
        tone_mapping: 'Neutral',
        output_format: 'PNG',
      },
      style: {
        name: 'Katputli Rajasthani Educational Comedy',
        cadence_fps: project.cadenceFps,
        art_direction: project.styleContract.style,
        never_does: project.styleContract.neverDo,
      },
      shots,
      audio: audioCues,
      assets: [
        {
          name: 'Bantu Bhaiyaa Puppet',
          route: 'ASSET',
          source: BANTU_IMAGE_PATH,
          licence: 'USER_SUPPLIED',
        },
        {
          name: 'Babli Bhabi Puppet',
          route: 'ASSET',
          source: BABLI_IMAGE_PATH,
          licence: 'USER_SUPPLIED',
        },
      ],
    };

    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_manifest.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportStatus('Saved OMEGA manifest JSON.');
  };

  // Real WebM video recording (Canvas + synced Web Audio!)
  const handleExportVideo = () => {
    const canvas = canvasRef.current;
    const engine = audioEngineRef.current;
    if (!canvas || !engine || isExporting) return;

    if (typeof MediaRecorder === 'undefined') {
      setExportStatus('Video recording is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    stopPlayback();
    setActiveTab('export');
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus('Recording vertical 9:16 reel with voices and sound effects...');

    const canvasStream = canvas.captureStream(30);
    const audioStream = engine.getStream();
    const combined = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...(audioStream ? audioStream.getAudioTracks() : []),
    ]);

    const preferredTypes = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const recorder = new MediaRecorder(combined, mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : undefined);
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectRef.current.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.webm`;
      a.click();
      URL.revokeObjectURL(url);

      playbackStateRef.current.exporting = false;
      playbackStateRef.current.isPlaying = false;
      setIsPlaying(false);
      setIsExporting(false);
      setExportProgress(1);
      setExportStatus(`Video downloaded (${(blob.size / (1024 * 1024)).toFixed(1)} MB WebM).`);
      engine.stopVoice();
      engine.stopFolkGroove();
    };

    stopExportRef.current = () => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      stopExportRef.current = null;
    };

    // Rewind & start recording
    jumpToScene(0, false);
    playbackStateRef.current.exporting = true;
    playbackStateRef.current.isPlaying = true;
    playbackStateRef.current.lastFrameTs = 0;
    playbackStateRef.current.triggeredSceneAudio = 0;
    setIsPlaying(true);

    engine.ensureContext();
    triggerSceneAudio(0);
    if (mixRef.current.musicEnabled && !mixRef.current.muted) {
      engine.startFolkGroove();
    }
    recorder.start(250);
  };

  // localStorage Draft Saving (strips heavy base64 audio to stay comfortably within quota)
  const handleSaveProject = () => {
    const slim: ReelProject = {
      ...project,
      updatedAt: new Date().toISOString(),
      scenes: project.scenes.map(({ audioBase64: _b, audioUrl: _u, ...rest }) => rest),
    };
    const nextList = [slim, ...savedProjects.filter((p) => p.id !== slim.id)].slice(0, 12);
    setSavedProjects(nextList);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
      setExportStatus('Draft saved in browser.');
    } catch {
      setExportStatus('Could not save draft — browser storage is full.');
    }
  };

  const handleLoadProject = (proj: ReelProject) => {
    stopPlayback();
    audioBuffersRef.current.clear();
    setProject({
      ...proj,
      bantuVoice: proj.bantuVoice || { ...DEFAULT_BANTU_VOICE },
      babliVoice: proj.babliVoice || { ...DEFAULT_BABLI_VOICE },
    });
    jumpToScene(0, false);
    setActiveTab('scenes');
  };

  const handleDeleteSavedProject = (id: string) => {
    const next = savedProjects.filter((p) => p.id !== id);
    setSavedProjects(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage failure
    }
  };

  const handlePlaySceneVoice = useCallback((index: number) => {
    const proj = projectRef.current;
    const sc = proj.scenes[index];
    const engine = audioEngineRef.current;
    if (!sc || !engine) return;
    const buf = audioBuffersRef.current.get(sc.id);
    if (buf) {
      const rate = sc.speaker === 'babli' ? proj.babliVoice.pitchHint : proj.bantuVoice.pitchHint;
      engine.ensureContext();
      engine.playVoiceBuffer(buf, sc.speaker, rate);
    }
  }, []);

  const handleDownloadSceneWav = useCallback((index: number) => {
    const sc = projectRef.current.scenes[index];
    if (!sc?.audioBase64) return;
    const bin = atob(sc.audioBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: sc.audioMimeType || 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scene_${String(index + 1).padStart(2, '0')}_${sc.speaker}.wav`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleExportContactSheet = useCallback(() => {
    const sheet = renderContactSheet(projectRef.current, assetsRef.current, mixRef.current);
    sheet.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${projectRef.current.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_storyboard.png`;
      a.click();
      URL.revokeObjectURL(url);
      setExportStatus('Saved Storyboard Contact Sheet PNG.');
    }, 'image/png');
  }, []);

  const handleExportEditableJson = useCallback(() => {
    const slim: ReelProject = {
      ...projectRef.current,
      scenes: projectRef.current.scenes.map(({ audioBase64: _b, audioUrl: _u, ...rest }) => rest),
    };
    const blob = new Blob([JSON.stringify(slim, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectRef.current.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_episode.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportStatus('Saved editable episode backup JSON.');
  }, []);

  const handleImportEditableJson = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
          setExportStatus('Invalid episode JSON file.');
          return;
        }
        stopPlayback();
        audioBuffersRef.current.clear();
        setProject({
          ...parsed,
          bantuVoice: parsed.bantuVoice || { ...DEFAULT_BANTU_VOICE },
          babliVoice: parsed.babliVoice || { ...DEFAULT_BABLI_VOICE },
        });
        jumpToScene(0, false);
        setExportStatus(`Imported "${parsed.title || 'Episode'}".`);
      } catch {
        setExportStatus('Could not read episode JSON file.');
      }
    };
    reader.readAsText(file);
  }, [jumpToScene, stopPlayback]);

  const triggerQuickReaction = useCallback(
    (expression: ExpressionId, action: ActionId, sfx: SfxId, comicStamp: string) => {
      handleUpdateScene(activeSceneIndex, { expression, action, sfx, comicStamp });
      playbackStateRef.current.sceneLocalTime = 0;
      playbackStateRef.current.idleTime = 0;
      setSceneLocalTime(0);
      audioEngineRef.current?.playSfx(sfx, projectRef.current.scenes[activeSceneIndex]?.speaker || 'both');
    },
    [activeSceneIndex],
  );

  const activeScene = project.scenes[activeSceneIndex];

  return (
    <div className="flex min-h-screen flex-col bg-[#111013] text-[#F5F1EB]">
      {/* Exact 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-8 border-b border-white/[0.08] bg-[#141216] px-6 py-4">
        <span className="font-display text-lg font-bold tracking-tight text-[#F5F1EB] whitespace-nowrap shrink-0">
          Kathputli Reel Studio
        </span>

        <nav aria-label="Studio workspace" className="hidden items-center gap-6 text-sm font-medium md:flex">
          {(
            [
              { id: 'script', label: 'Script' },
              { id: 'scenes', label: 'Scenes' },
              { id: 'voices', label: 'Voices' },
              { id: 'export', label: 'Export' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`border-b-2 pb-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'border-[#E09F3E] text-[#F5F1EB]'
                  : 'border-transparent text-[#9B9186] hover:text-[#F5F1EB]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button
          type="button"
          disabled={isExporting}
          onClick={handleExportVideo}
          className="flex items-center gap-2 rounded-lg bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#16120D] transition-colors hover:bg-[#EEB358] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Video className="h-3.5 w-3.5" />
          <span>{isExporting ? `Recording ${Math.round(exportProgress * 100)}%` : 'Export Video'}</span>
        </button>
      </header>

      {/* Main Two-Zone Sandbox Layout */}
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Left Zone: Interactive 9:16 Vertical Reel Stage (~58%) */}
        <section
          aria-label="Live animation stage"
          className="flex flex-col items-center justify-between gap-4 border-b border-white/[0.08] bg-[#111013] px-5 py-5 lg:col-span-7 lg:border-b-0 lg:border-r lg:py-6"
        >
          {/* Unboxed metadata header above stage */}
          <div className="flex w-full max-w-[500px] items-baseline justify-between gap-4 text-xs text-[#9B9186]">
            <span className="truncate font-medium text-[#E7DFD5]">{project.title}</span>
            <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
              1080×1920 · {project.cadenceFps} fps
            </span>
          </div>

          {/* Crisp 9:16 Theatre Canvas */}
          <div className="relative flex w-full flex-1 items-center justify-center">
            <div className="relative aspect-[9/16] h-[min(68vh,680px)] max-w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A080B] shadow-2xl shadow-black/60">
              <canvas
                ref={canvasRef}
                width={1080}
                height={1920}
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          {/* Clean Playback Transport & Scene Timeline */}
          <div className="w-full max-w-[500px] space-y-2.5">
            {/* Timeline bar segmented by scene durations */}
            <div className="flex h-2 w-full gap-1 overflow-hidden rounded-full bg-white/[0.08]">
              {project.scenes.map((sc, i) => {
                const dur = sceneDurations[i];
                const flexPct = (dur / Math.max(0.1, totalDuration)) * 100;
                const fillPct =
                  i < activeSceneIndex
                    ? 100
                    : i === activeSceneIndex
                      ? Math.min(100, (sceneLocalTime / dur) * 100)
                      : 0;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    aria-label={`Jump to scene ${i + 1}`}
                    onClick={() => jumpToScene(i, false)}
                    style={{ width: `${flexPct}%` }}
                    className="relative h-full overflow-hidden bg-white/[0.08] transition-opacity hover:opacity-100"
                  >
                    <span
                      className="block h-full bg-[#E09F3E]"
                      style={{ width: `${fillPct}%` }}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => jumpToScene(0, false)}
                  aria-label="Restart reel"
                  className="rounded-lg border border-white/10 p-2 text-[#C7BEB3] transition-colors hover:border-white/25 hover:text-[#F5F1EB]"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToScene(activeSceneIndex - 1, false)}
                  disabled={activeSceneIndex === 0}
                  aria-label="Previous scene"
                  className="rounded-lg border border-white/10 p-2 text-[#C7BEB3] transition-colors hover:border-white/25 hover:text-[#F5F1EB] disabled:opacity-35"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause reel' : 'Play reel'}
                  className="flex items-center gap-2 rounded-lg bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#16120D] transition-colors hover:bg-[#EEB358] whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToScene(activeSceneIndex + 1, false)}
                  disabled={activeSceneIndex >= project.scenes.length - 1}
                  aria-label="Next scene"
                  className="rounded-lg border border-white/10 p-2 text-[#C7BEB3] transition-colors hover:border-white/25 hover:text-[#F5F1EB] disabled:opacity-35"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-xs tabular-nums text-[#C7BEB3]">
                  {formatTime(currentGlobalTime)} / {formatTime(totalDuration)}
                </span>
                <button
                  type="button"
                  onClick={() => setMix((m) => ({ ...m, muted: !m.muted }))}
                  aria-label={mix.muted ? 'Unmute audio' : 'Mute audio'}
                  className="rounded-lg border border-white/10 p-2 text-[#C7BEB3] hover:text-[#F5F1EB]"
                >
                  {mix.muted ? <VolumeX className="h-4 w-4 text-[#F87171]" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {activeScene && (
              <div className="space-y-2.5 pt-0.5">
                <p className="text-center text-xs text-[#8A8177]">
                  Scene {activeSceneIndex + 1} of {project.scenes.length} · {activeScene.speaker === 'bantu' ? 'Bantu Bhaiyaa' : activeScene.speaker === 'babli' ? 'Babli Bhabi' : 'Both'} · {activeScene.audioBase64 ? 'Voice ready' : 'Silent timing preview'}
                </p>
                {/* Live Quick Reaction Strip */}
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {(
                    [
                      { label: 'Shocked', expr: 'shocked', act: 'shock_jump', sfx: 'record_scratch', stamp: 'WAIT?!' },
                      { label: 'ROFL', expr: 'rofl', act: 'roast_shake', sfx: 'rimshot', stamp: 'HAHA!' },
                      { label: 'Roast', expr: 'angry_roast', act: 'roast_shake', sfx: 'horn_honk', stamp: 'OHO!' },
                      { label: 'Eureka', expr: 'eureka', act: 'point_explain', sfx: 'bell_ding', stamp: 'FACT!' },
                      { label: 'Mind Blown', expr: 'mindblown', act: 'spin_reveal', sfx: 'gasp_sting', stamp: 'BOOM!' },
                      { label: 'Dance', expr: 'starry_eyes', act: 'victory_dance', sfx: 'tada', stamp: 'WAH!' },
                    ] as const
                  ).map((rx) => (
                    <button
                      key={rx.label}
                      type="button"
                      onClick={() => triggerQuickReaction(rx.expr, rx.act, rx.sfx, rx.stamp)}
                      className="rounded-md border border-white/10 bg-[#18161B] px-2.5 py-1 text-[11px] font-medium text-[#C7BEB3] transition-colors hover:border-[#E09F3E]/60 hover:text-[#F5F1EB] whitespace-nowrap"
                    >
                      {rx.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Zone: Control & Director Deck (~42%) */}
        <aside className="flex flex-col bg-[#18161B] lg:col-span-5 lg:h-[calc(100vh-65px)]">
          {/* Segmented workspace tabs (shown prominently on mobile too) */}
          <div className="grid grid-cols-4 gap-1 border-b border-white/[0.08] bg-[#141216] p-1.5">
            {(
              [
                { id: 'script', label: 'Script' },
                { id: 'scenes', label: 'Scenes' },
                { id: 'voices', label: 'Voices' },
                { id: 'export', label: 'Export' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-[#26222B] text-[#F5F1EB]'
                    : 'text-[#9B9186] hover:text-[#F5F1EB]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto px-6 pt-5">
            {activeTab === 'script' && (
              <ScriptPanel
                project={project}
                isGenerating={isGeneratingReel}
                error={reelError}
                onGenerateReel={handleGenerateReel}
              />
            )}

            {activeTab === 'scenes' && (
              <ScenesPanel
                scenes={project.scenes}
                activeSceneIndex={activeSceneIndex}
                generatingVoiceSceneId={generatingVoiceSceneId}
                voiceError={voiceError}
                onSelectScene={(idx) => jumpToScene(idx, false)}
                onUpdateScene={handleUpdateScene}
                onAddScene={handleAddScene}
                onDeleteScene={handleDeleteScene}
                onMoveScene={handleMoveScene}
                onGenerateSceneVoice={generateVoiceForScene}
                onPlaySceneVoice={handlePlaySceneVoice}
                onDownloadSceneWav={handleDownloadSceneWav}
                onPreviewSfx={(sfx: SfxId, speaker: SpeakerId) => audioEngineRef.current?.playSfx(sfx, speaker)}
              />
            )}

            {activeTab === 'voices' && (
              <VoicesPanel
                project={project}
                mix={mix}
                isBatchGenerating={isBatchGeneratingVoices}
                batchProgress={batchProgress}
                auditioningSpeaker={auditioningSpeaker}
                error={voiceError}
                onUpdateVoice={handleUpdateVoice}
                onUpdateMix={(patch) => setMix((prev) => ({ ...prev, ...patch }))}
                onAuditionVoice={handleAuditionVoice}
                onGenerateAllVoices={handleGenerateAllVoices}
              />
            )}

            {activeTab === 'export' && (
              <ExportPanel
                project={project}
                mix={mix}
                savedProjects={savedProjects}
                isExporting={isExporting}
                exportProgress={exportProgress}
                exportStatus={exportStatus}
                onExportVideo={handleExportVideo}
                onExportContactSheet={handleExportContactSheet}
                onExportManifest={handleExportManifest}
                onExportEditableJson={handleExportEditableJson}
                onImportEditableJson={handleImportEditableJson}
                onUpdateProject={(patch) => setProject((prev) => ({ ...prev, ...patch }))}
                onUpdateMix={(patch) => setMix((prev) => ({ ...prev, ...patch }))}
                onSaveProject={handleSaveProject}
                onLoadProject={handleLoadProject}
                onDeleteSavedProject={handleDeleteSavedProject}
              />
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
