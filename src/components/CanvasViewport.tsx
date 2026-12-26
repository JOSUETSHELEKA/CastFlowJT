import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Columns2,
  Lock,
  Rows2,
  Scissors,
  SlidersHorizontal,
} from 'lucide-react';
import {
  DEFAULT_PERFORMANCE_LIMITS,
  getCanvasDimensions,
} from '../data/presets';
import { TRANSITION_OPTIONS } from '../data/textTemplates';
import {
  RenderMediaSources,
  RenderOptions,
  TransitionState,
  drawEditorOverlays,
  drawScriptureOverlay,
  renderSceneToCanvas,
  renderWithTransition,
} from '../engine/compositor';
import {
  PerformanceStats,
  Scene,
  SceneSource,
  ScriptureOverlayState,
  StudioSettings,
  TransitionType,
} from '../types/studio';

interface CanvasViewportProps {
  previewScene: Scene;
  programScene: Scene;
  settings: StudioSettings;
  isLive: boolean;
  isRecording: boolean;
  selectedSourceId: string | null;
  onSelectSource: (id: string | null) => void;
  onUpdateSource: (sourceId: string, patch: Partial<SceneSource>) => void;
  onTransition: (overrideType?: TransitionType) => void;
  onChangeTransitionType: (type: TransitionType) => void;
  onTBarScrub: (progress: number) => void;
  onTBarRelease: (progress: number) => void;
  onFpsSample: (fps: number) => void;
  onPerfSample?: (stats: PerformanceStats) => void;
  allScenes?: Scene[];
  mediaRef: React.MutableRefObject<RenderMediaSources>;
  programCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  transitionRef: React.MutableRefObject<TransitionState | null>;
  programActivatedAtRef: React.MutableRefObject<number>;
  previewActivatedAtRef: React.MutableRefObject<number>;
  liveScripture?: ScriptureOverlayState | null;
  previewScripture?: ScriptureOverlayState | null;
  hasPendingPreview?: boolean;
  monitorLayoutMode?: 'auto' | 'side' | 'stacked';
  onChangeMonitorLayoutMode?: (mode: 'auto' | 'side' | 'stacked') => void;
  viewportWidth?: number;
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  previewScene,
  programScene,
  settings,
  isLive,
  isRecording,
  selectedSourceId,
  onSelectSource,
  onUpdateSource,
  onTransition,
  onChangeTransitionType,
  onTBarScrub,
  onTBarRelease,
  onFpsSample,
  onPerfSample,
  allScenes = [],
  mediaRef,
  programCanvasRef,
  transitionRef,
  programActivatedAtRef,
  previewActivatedAtRef,
  liveScripture,
  previewScripture,
  hasPendingPreview = false,
  monitorLayoutMode,
  onChangeMonitorLayoutMode,
  viewportWidth = 1280,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenARef = useRef<HTMLCanvasElement | null>(null);
  const offscreenBRef = useRef<HTMLCanvasElement | null>(null);

  const [localLayout, setLocalLayout] = useState<'auto' | 'side' | 'stacked'>(
    'auto'
  );
  const [tBarValue, setTBarValue] = useState(0);
  const [tBarFreeMode, setTBarFreeMode] = useState(false);
  const effectiveLayoutPref = monitorLayoutMode ?? localLayout;
  const handleSetLayoutPref = (next: 'auto' | 'side' | 'stacked') => {
    setLocalLayout(next);
    onChangeMonitorLayoutMode?.(next);
  };

  const previewSceneRef = useRef(previewScene);
  const programSceneRef = useRef(programScene);
  const allScenesRef = useRef(allScenes);
  const selectedIdRef = useRef(selectedSourceId);
  const settingsRef = useRef(settings);
  const liveScriptureRef = useRef(liveScripture);
  const previewScriptureRef = useRef(previewScripture);
  const onPerfSampleRef = useRef(onPerfSample);

  previewSceneRef.current = previewScene;
  programSceneRef.current = programScene;
  allScenesRef.current = allScenes;
  selectedIdRef.current = selectedSourceId;
  settingsRef.current = settings;
  liveScriptureRef.current = liveScripture;
  previewScriptureRef.current = previewScripture;
  onPerfSampleRef.current = onPerfSample;

  const dragStateRef = useRef<{
    sourceId: string;
    mode: DragMode;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const dims = getCanvasDimensions(settings.aspectRatio, settings.resolution);
  const isPortrait =
    settings.aspectRatio === '9:16' || settings.aspectRatio === '4:5';
  const isSquare = settings.aspectRatio === '1:1';
  const studioLayout: 'side' | 'stacked' =
    effectiveLayoutPref === 'auto'
      ? viewportWidth < 600 && !isPortrait
        ? 'stacked'
        : 'side'
      : effectiveLayoutPref;

  useEffect(() => {
    if (!offscreenARef.current) {
      offscreenARef.current = document.createElement('canvas');
    }
    if (!offscreenBRef.current) {
      offscreenBRef.current = document.createElement('canvas');
    }

    let rafId = 0;
    let frameCount = 0;
    let lastFpsAt = performance.now();
    let lastProgramAt = 0;
    let lastPreviewAt = 0;
    let renderMsAccum = 0;
    let renderSamples = 0;
    let droppedFrames = 0;

    // Detect GPU renderer string once safely
    let gpuRenderer: string | null = null;
    try {
      const glCanvas = document.createElement('canvas');
      const gl =
        glCanvas.getContext('webgl') ||
        glCanvas.getContext('experimental-webgl');
      if (gl && 'getExtension' in gl) {
        const wgl = gl as WebGLRenderingContext;
        const dbg = wgl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const r = wgl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
          if (typeof r === 'string' && r.trim()) gpuRenderer = r.trim();
        }
      }
    } catch {
      gpuRenderer = null;
    }

    const loop = (now: number) => {
      const cfg = settingsRef.current;
      const limits = cfg.performanceLimits ?? DEFAULT_PERFORMANCE_LIMITS;
      const targetProgramFps = Math.min(cfg.fps, limits.maxProgramFps);
      const targetPreviewFps = limits.maxPreviewFps;
      const programInterval = 1000 / Math.max(1, targetProgramFps);
      const previewInterval = 1000 / Math.max(1, targetPreviewFps);

      const { width: cw, height: ch } = getCanvasDimensions(
        cfg.aspectRatio,
        cfg.resolution
      );

      const renderOptions: RenderOptions = {
        allScenes: allScenesRef.current,
        disableChromaKey: limits.disableChromaKey,
        chromaScale: limits.chromaScale,
      };

      let didWork = false;
      const tStart = performance.now();

      // Render Program Canvas (respecting FPS limiter)
      const progCanvas = programCanvasRef.current;
      if (
        progCanvas &&
        (now - lastProgramAt >= programInterval - 2 ||
          transitionRef.current !== null)
      ) {
        lastProgramAt = now;
        didWork = true;
        if (progCanvas.width !== cw || progCanvas.height !== ch) {
          progCanvas.width = cw;
          progCanvas.height = ch;
        }
        const progCtx = progCanvas.getContext('2d');
        if (progCtx) {
          const activeTransition = transitionRef.current;
          const stillAnimating = renderWithTransition(
            progCtx,
            programSceneRef.current,
            cw,
            ch,
            mediaRef.current,
            activeTransition,
            offscreenARef.current!,
            offscreenBRef.current!,
            now,
            programActivatedAtRef.current,
            renderOptions
          );
          if (
            !stillAnimating &&
            activeTransition &&
            typeof activeTransition.manualProgress !== 'number'
          ) {
            transitionRef.current = null;
          }
          if (liveScriptureRef.current) {
            drawScriptureOverlay(progCtx, liveScriptureRef.current, cw, ch);
          }
        }
      }

      // Render Preview Canvas (when in Studio Mode & not paused)
      if (
        cfg.studioMode &&
        !limits.pausePreviewRender &&
        previewCanvasRef.current &&
        now - lastPreviewAt >= previewInterval - 2
      ) {
        lastPreviewAt = now;
        didWork = true;
        const prevCanvas = previewCanvasRef.current;
        if (prevCanvas.width !== cw || prevCanvas.height !== ch) {
          prevCanvas.width = cw;
          prevCanvas.height = ch;
        }
        const prevCtx = prevCanvas.getContext('2d');
        if (prevCtx) {
          renderSceneToCanvas(
            prevCtx,
            previewSceneRef.current,
            cw,
            ch,
            mediaRef.current,
            now,
            previewActivatedAtRef.current,
            renderOptions
          );
          if (previewScriptureRef.current) {
            drawScriptureOverlay(prevCtx, previewScriptureRef.current, cw, ch);
          }
          drawEditorOverlays(
            prevCtx,
            previewSceneRef.current,
            selectedIdRef.current,
            cfg.showGuides,
            cw,
            ch
          );
        }
      }

      if (didWork) {
        const dt = performance.now() - tStart;
        renderMsAccum += dt;
        renderSamples++;
        frameCount++;
        if (dt > programInterval * 1.15) {
          droppedFrames++;
        }
      }

      if (now - lastFpsAt >= 1000) {
        const elapsed = Math.max(1, now - lastFpsAt);
        const measuredFps = Math.round((frameCount * 1000) / elapsed);
        onFpsSample(measuredFps);

        if (onPerfSampleRef.current) {
          const avgRenderMs =
            renderSamples > 0 ? renderMsAccum / renderSamples : 0;
          const budgetMs = 1000 / Math.max(1, targetProgramFps);
          const allVisible = [
            ...programSceneRef.current.sources.filter((s) => s.visible),
            ...(cfg.studioMode
              ? previewSceneRef.current.sources.filter((s) => s.visible)
              : []),
          ];
          const activeVideos = allVisible.filter(
            (s) =>
              s.type === 'camera' ||
              s.type === 'phoneCam' ||
              s.type === 'guest' ||
              s.type === 'video' ||
              s.type === 'screen' ||
              s.type === 'streamLink'
          ).length;
          const chromaCount = limits.disableChromaKey
            ? 0
            : allVisible.filter((s) => s.chromaKey?.enabled).length;

          const cpuPct = Math.min(
            99,
            Math.max(
              1,
              Math.round((avgRenderMs / Math.max(4, budgetMs)) * 82 + activeVideos * 2.5 + chromaCount * 4)
            )
          );
          const pxRatio = (cw * ch) / (1920 * 1080);
          const gpuPct = Math.min(
            99,
            Math.max(
              2,
              Math.round(
                avgRenderMs * 2.2 * Math.max(0.5, pxRatio) +
                  activeVideos * 4 +
                  chromaCount * 7 * limits.chromaScale
              )
            )
          );
          const memPerf = (
            performance as Performance & {
              memory?: { usedJSHeapSize?: number };
            }
          ).memory;
          const memoryMb =
            typeof memPerf?.usedJSHeapSize === 'number'
              ? Math.round(memPerf.usedJSHeapSize / (1024 * 1024))
              : null;

          onPerfSampleRef.current({
            fps: measuredFps,
            targetFps: targetProgramFps,
            renderMs: Math.round(avgRenderMs * 10) / 10,
            cpuPct,
            gpuPct,
            memoryMb,
            droppedFrames,
            activeSources: allVisible.length,
            activeVideos,
            chromaCount,
            gpuRenderer,
          });
        }

        frameCount = 0;
        renderMsAccum = 0;
        renderSamples = 0;
        lastFpsAt = now;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [
    mediaRef,
    onFpsSample,
    previewActivatedAtRef,
    programActivatedAtRef,
    programCanvasRef,
    transitionRef,
  ]);

  const getPointerNorm = useCallback(
    (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left) / rect.width,
        y: (clientY - rect.top) / rect.height,
      };
    },
    []
  );

  const handlePointerDown = (
    e: React.PointerEvent<HTMLCanvasElement>,
    scene: Scene
  ) => {
    const canvas = e.currentTarget;
    const pt = getPointerNorm(canvas, e.clientX, e.clientY);
    const tol = 0.05;

    if (selectedSourceId) {
      const sel = scene.sources.find((s) => s.id === selectedSourceId);
      if (sel && sel.visible && !sel.locked) {
        const corners: { mode: DragMode; cx: number; cy: number }[] = [
          { mode: 'nw', cx: sel.x, cy: sel.y },
          { mode: 'ne', cx: sel.x + sel.width, cy: sel.y },
          { mode: 'sw', cx: sel.x, cy: sel.y + sel.height },
          { mode: 'se', cx: sel.x + sel.width, cy: sel.y + sel.height },
        ];
        for (const c of corners) {
          if (Math.abs(pt.x - c.cx) <= tol && Math.abs(pt.y - c.cy) <= tol) {
            canvas.setPointerCapture(e.pointerId);
            dragStateRef.current = {
              sourceId: sel.id,
              mode: c.mode,
              startX: pt.x,
              startY: pt.y,
              origX: sel.x,
              origY: sel.y,
              origW: sel.width,
              origH: sel.height,
            };
            return;
          }
        }
      }
    }

    for (let i = scene.sources.length - 1; i >= 0; i--) {
      const s = scene.sources[i];
      if (!s.visible) continue;
      if (
        pt.x >= s.x &&
        pt.x <= s.x + s.width &&
        pt.y >= s.y &&
        pt.y <= s.y + s.height
      ) {
        onSelectSource(s.id);
        if (!s.locked) {
          canvas.setPointerCapture(e.pointerId);
          dragStateRef.current = {
            sourceId: s.id,
            mode: 'move',
            startX: pt.x,
            startY: pt.y,
            origX: s.x,
            origY: s.y,
            origW: s.width,
            origH: s.height,
          };
        }
        return;
      }
    }

    onSelectSource(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const pt = getPointerNorm(e.currentTarget, e.clientX, e.clientY);
    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;
    const minSize = 0.06;

    let nx = drag.origX;
    let ny = drag.origY;
    let nw = drag.origW;
    let nh = drag.origH;

    if (drag.mode === 'move') {
      nx = Math.max(-0.4, Math.min(0.95, drag.origX + dx));
      ny = Math.max(-0.4, Math.min(0.95, drag.origY + dy));
    } else if (drag.mode === 'se') {
      nw = Math.max(minSize, Math.min(1.5, drag.origW + dx));
      nh = Math.max(minSize, Math.min(1.5, drag.origH + dy));
    } else if (drag.mode === 'sw') {
      const newW = Math.max(minSize, drag.origW - dx);
      nx = drag.origX + (drag.origW - newW);
      nw = newW;
      nh = Math.max(minSize, Math.min(1.5, drag.origH + dy));
    } else if (drag.mode === 'ne') {
      nw = Math.max(minSize, Math.min(1.5, drag.origW + dx));
      const newH = Math.max(minSize, drag.origH - dy);
      ny = drag.origY + (drag.origH - newH);
      nh = newH;
    } else if (drag.mode === 'nw') {
      const newW = Math.max(minSize, drag.origW - dx);
      const newH = Math.max(minSize, drag.origH - dy);
      nx = drag.origX + (drag.origW - newW);
      ny = drag.origY + (drag.origH - newH);
      nw = newW;
      nh = newH;
    }

    onUpdateSource(drag.sourceId, {
      x: nx,
      y: ny,
      width: nw,
      height: nh,
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const aspectClass =
    settings.aspectRatio === '9:16'
      ? 'aspect-[9/16]'
      : settings.aspectRatio === '1:1'
        ? 'aspect-square'
        : settings.aspectRatio === '4:5'
          ? 'aspect-[4/5]'
          : settings.aspectRatio === '4:3'
            ? 'aspect-[4/3]'
            : 'aspect-video';

  return (
    <div className="studio-canvas-bg relative flex h-full w-full flex-col items-center justify-center overflow-hidden p-2 sm:p-3 lg:p-4">
      {settings.studioMode ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 lg:gap-3">
          {/* Dual Monitors Row / Stack — BOTH Aperçu AND Programme visible on ALL screens */}
          <div
            className={`flex w-full flex-1 min-h-0 items-center justify-center gap-2 sm:gap-3 lg:gap-4 ${
              studioLayout === 'stacked' ? 'flex-col' : 'flex-row'
            }`}
          >
            {/* PREVIEW (APERÇU) — Interactive editor */}
            <div
              className={`relative flex min-h-0 min-w-0 flex-col items-center justify-center ${
                studioLayout === 'stacked'
                  ? 'w-full flex-1'
                  : isPortrait
                    ? 'h-full flex-1 max-w-[440px]'
                    : isSquare
                      ? 'h-full flex-1 max-w-[680px]'
                      : 'h-full flex-1 max-w-[1120px]'
              }`}
            >
              <div className="mb-1 flex w-full items-center justify-between gap-2 px-0.5 text-[10px] sm:text-[11px]">
                <span className="flex items-center gap-1 truncate font-medium text-[#4ADE80]">
                  {previewScene.locked && (
                    <Lock className="h-3 w-3 shrink-0 text-amber-400" />
                  )}
                  <span className="truncate">Aperçu · {previewScene.name}</span>
                </span>
                <span className="hidden sm:inline font-mono tabular-nums text-[#64748B] shrink-0">
                  {dims.width}×{dims.height}
                </span>
              </div>
              <div
                className={`relative overflow-hidden rounded-md border-2 border-[#16A34A]/70 bg-black shadow-xl ${aspectClass} ${
                  studioLayout === 'stacked'
                    ? 'h-[calc(100%-20px)] max-w-full'
                    : 'max-h-[calc(100%-20px)] max-w-full'
                }`}
              >
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={(e) => handlePointerDown(e, previewScene)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="h-full w-full touch-none cursor-move object-contain"
                />
                {settings.performanceLimits?.pausePreviewRender && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/65 text-xs font-medium text-[#CBD5E1]">
                    Rendu aperçu en pause (Mode Éco)
                  </div>
                )}
              </div>
            </div>

            {/* Central Switcher Column (Desktop side-by-side only) */}
            {studioLayout === 'side' && (
              <div className="hidden lg:flex w-[112px] shrink-0 flex-col items-center gap-2 rounded-lg border border-[#232830] bg-[#13161B]/95 p-2.5">
                <button
                  type="button"
                  onClick={() => onTransition('cut')}
                  className="flex min-h-[32px] w-full items-center justify-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] text-[11px] font-medium text-[#E2E8F0] transition-colors hover:bg-[#232830]"
                >
                  <Scissors className="h-3 w-3" />
                  <span>Coupure</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTransition()}
                  className={`flex min-h-[36px] w-full items-center justify-center gap-1 rounded-md text-[11px] font-semibold text-white transition-colors active:scale-[0.98] ${
                    hasPendingPreview
                      ? 'bg-[#2563EB] ring-2 ring-amber-400/90 hover:bg-[#1D4ED8]'
                      : 'bg-[#3B82F6] hover:bg-[#2563EB]'
                  }`}
                  title={
                    hasPendingPreview
                      ? 'Aperçu modifié — cliquez sur Transition pour passer vers Programme'
                      : 'Envoyer l’aperçu vers Programme'
                  }
                >
                  {hasPendingPreview && (
                    <span className="h-2 w-2 rounded-full bg-amber-300 animate-pulse shrink-0" />
                  )}
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>Transition</span>
                </button>

                <select
                  value={settings.transitionType}
                  onChange={(e) =>
                    onChangeTransitionType(e.target.value as TransitionType)
                  }
                  className="w-full rounded border border-[#2C333F] bg-[#0D0F12] px-1.5 py-1 text-[10px] text-[#CBD5E1] outline-none"
                  aria-label="Effet de transition"
                >
                  {TRANSITION_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.short}
                    </option>
                  ))}
                </select>

                {/* Manual T-Bar fader */}
                <div className="w-full pt-1 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] text-[#64748B]">
                    <span>Glisser</span>
                    <span className="font-mono tabular-nums text-[#CBD5E1]">
                      {Math.round(tBarValue * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={tBarValue}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setTBarValue(v);
                      onTBarScrub(v);
                    }}
                    onPointerUp={() => {
                      if (!tBarFreeMode) {
                        onTBarRelease(tBarValue);
                        setTBarValue(0);
                      }
                    }}
                    className="studio-slider studio-slider-accent w-full touch-none"
                    aria-label="Curseur manuel de transition T-Bar"
                  />
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setTBarFreeMode(false)}
                      className={`rounded border px-1 py-0.5 text-[9px] font-medium ${
                        !tBarFreeMode
                          ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                          : 'border-[#262B34] bg-[#0D0F12] text-[#64748B]'
                      }`}
                    >
                      Auto-fin
                    </button>
                    <button
                      type="button"
                      onClick={() => setTBarFreeMode(true)}
                      className={`rounded border px-1 py-0.5 text-[9px] font-medium ${
                        tBarFreeMode
                          ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                          : 'border-[#262B34] bg-[#0D0F12] text-[#64748B]'
                      }`}
                    >
                      Libre
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* PROGRAM (EN DIRECT) — Single mounted canvas */}
            <div
              className={`relative flex min-h-0 min-w-0 flex-col items-center justify-center ${
                studioLayout === 'stacked'
                  ? 'w-full flex-1'
                  : isPortrait
                    ? 'h-full flex-1 max-w-[440px]'
                    : isSquare
                      ? 'h-full flex-1 max-w-[680px]'
                      : 'h-full flex-1 max-w-[1120px]'
              }`}
            >
              <div className="mb-1 flex w-full items-center justify-between gap-2 px-0.5 text-[10px] sm:text-[11px]">
                <span
                  className={`truncate font-medium ${
                    isLive || isRecording ? 'text-[#F87171]' : 'text-[#CBD5E1]'
                  }`}
                >
                  Direct · {programScene.name}
                </span>
                <span className="hidden sm:inline font-mono tabular-nums text-[#64748B] shrink-0">
                  {isLive ? 'EN DIRECT' : isRecording ? 'REC' : 'Prêt'}
                </span>
              </div>
              <div
                className={`relative overflow-hidden rounded-md border-2 bg-black shadow-xl ${aspectClass} ${
                  isLive ? 'border-[#E53935]' : 'border-[#2E3643]'
                } ${
                  studioLayout === 'stacked'
                    ? 'h-[calc(100%-20px)] max-w-full'
                    : 'max-h-[calc(100%-20px)] max-w-full'
                }`}
              >
                <canvas
                  ref={programCanvasRef}
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          </div>

          {/* Compact Studio Mode bar below dual screens (mobile/tablet switcher + swipe T-Bar + layout toggle) */}
          <div className="flex w-full max-w-[920px] shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border border-[#232830] bg-[#13161B]/95 px-2.5 py-1.5 lg:max-w-none lg:w-full">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleSetLayoutPref('auto')}
                className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  effectiveLayoutPref === 'auto'
                    ? 'bg-[#232830] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
                title="Adapter automatiquement à l’écran"
              >
                <span>Auto</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetLayoutPref('side')}
                className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  effectiveLayoutPref === 'side'
                    ? 'bg-[#232830] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
                title="Afficher les deux écrans côte à côte"
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Côte à côte</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetLayoutPref('stacked')}
                className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  effectiveLayoutPref === 'stacked'
                    ? 'bg-[#232830] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
                title="Empiler les deux écrans"
              >
                <Rows2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Empilé</span>
              </button>
            </div>

            {/* Universal swipe / drag transition strip (visible on ALL screens!) */}
            <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-md border border-[#232830] bg-[#0D0F12] px-2.5 py-1">
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
              <span className="hidden sm:inline text-[10px] font-medium text-[#94A3B8] whitespace-nowrap">
                Glisser
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={tBarValue}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setTBarValue(v);
                  onTBarScrub(v);
                }}
                onPointerUp={() => {
                  if (!tBarFreeMode) {
                    onTBarRelease(tBarValue);
                    setTBarValue(0);
                  }
                }}
                className="studio-slider studio-slider-accent flex-1 touch-none"
                aria-label="Glisser pour effectuer une transition manuelle"
              />
              <span className="w-8 text-right font-mono text-[10px] tabular-nums text-[#E2E8F0]">
                {Math.round(tBarValue * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setTBarFreeMode((v) => !v)}
                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${
                  tBarFreeMode
                    ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                    : 'border-[#262B34] bg-[#13161B] text-[#94A3B8]'
                }`}
                title="Auto-fin valide au-delà de 50 % ; Libre permet de maintenir la transition en cours"
              >
                {tBarFreeMode ? 'Libre' : 'Auto-fin'}
              </button>
              {tBarFreeMode && tBarValue > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onTBarRelease(tBarValue >= 0.5 ? 1 : 0);
                    setTBarValue(0);
                  }}
                  className="rounded bg-[#3B82F6] px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap"
                >
                  {tBarValue >= 0.5 ? 'Valider' : 'Annuler'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 lg:hidden">
              <select
                value={settings.transitionType}
                onChange={(e) =>
                  onChangeTransitionType(e.target.value as TransitionType)
                }
                className="h-7 rounded border border-[#2C333F] bg-[#0D0F12] px-1.5 text-[11px] text-[#E2E8F0] outline-none"
                aria-label="Effet de transition"
              >
                {TRANSITION_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.short}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onTransition()}
                className={`flex h-7 items-center gap-1 rounded px-2.5 text-[11px] font-semibold text-white whitespace-nowrap ${
                  hasPendingPreview
                    ? 'bg-[#2563EB] ring-1 ring-amber-400/90'
                    : 'bg-[#3B82F6]'
                }`}
              >
                {hasPendingPreview && (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse shrink-0" />
                )}
                <ArrowRight className="h-3 w-3" />
                <span>Transition</span>
              </button>
            </div>

            {studioLayout === 'stacked' && (
              <div className="hidden lg:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTransition('cut')}
                  className="flex h-7 items-center gap-1 rounded border border-[#2C333F] bg-[#1A1E24] px-2.5 text-[11px] text-[#E2E8F0]"
                >
                  <Scissors className="h-3 w-3" />
                  <span>Coupure</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTransition()}
                  className={`flex h-7 items-center gap-1 rounded px-3 text-[11px] font-semibold text-white ${
                    hasPendingPreview
                      ? 'bg-[#2563EB] ring-2 ring-amber-400/90'
                      : 'bg-[#3B82F6]'
                  }`}
                >
                  {hasPendingPreview && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse shrink-0" />
                  )}
                  <ArrowRight className="h-3 w-3" />
                  <span>Transition</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Single Monitor Standard Mode */
        <div
          className={`relative flex h-full w-full flex-col items-center justify-center ${
            isPortrait ? 'max-w-[540px]' : 'max-w-[1680px]'
          }`}
        >
          <div className="mb-1.5 flex w-full items-center justify-between px-0.5 text-[11px]">
            <span
              className={`font-medium ${isLive ? 'text-[#F87171]' : 'text-[#CBD5E1]'}`}
            >
              {programScene.name}
            </span>
            <span className="font-mono tabular-nums text-[#64748B]">
              {dims.width}×{dims.height} · {settings.fps} IPS
            </span>
          </div>
          <div
            className={`relative overflow-hidden rounded-md border-2 bg-black shadow-2xl ${aspectClass} ${
              isLive ? 'border-[#E53935]' : 'border-[#2E3643]'
            }`}
            style={{
              maxHeight: 'calc(100% - 24px)',
              maxWidth: '100%',
            }}
          >
            <canvas
              ref={programCanvasRef}
              className="h-full w-full object-contain"
            />
          </div>
          {hasPendingPreview && (
            <div className="mt-1.5 text-[11px] font-medium text-amber-300">
              Aperçu modifié en attente · Appuyez sur Transition pour valider vers Programme
            </div>
          )}
        </div>
      )}
    </div>
  );
};
