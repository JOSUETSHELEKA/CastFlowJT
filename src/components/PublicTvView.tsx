import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Maximize2,
  MessageCircle,
  Minimize2,
  Play,
  RefreshCw,
  Share2,
  Tv,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ChannelPlayer } from './ChannelPlayer';
import type { BroadcastStreamOverlay } from '../utils/streamLinks';

interface PublicTvViewProps {
  roomId: string;
}

export const PublicTvView: React.FC<PublicTvViewProps> = ({ roomId }) => {
  const [status, setStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [viewers, setViewers] = useState(0);
  const [channelName, setChannelName] = useState('JT STUDIO 2026 TV');
  const [slogan, setSlogan] = useState('Votre chaîne en direct 24h/24');
  const [nowPlaying, setNowPlaying] = useState('En attente du direct...');
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(0.9);
  const [copied, setCopied] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [broadcastMode, setBroadcastMode] = useState<'program' | 'playlist'>('program');
  const [programSchedule, setProgramSchedule] = useState<string[]>([]);
  const [streamOverlay, setStreamOverlay] = useState<BroadcastStreamOverlay | null>(null);
  const [hasOverlay, setHasOverlay] = useState(false);
  const [playTrigger, setPlayTrigger] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);

  const playerWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const sampleRateRef = useRef<number>(24000);
  const mutedRef = useRef<boolean>(true);
  const unlockedRef = useRef<boolean>(false);
  const drawingRef = useRef<boolean>(false);

  mutedRef.current = muted;
  unlockedRef.current = audioUnlocked;

  const unlockAudio = () => {
    setAudioUnlocked(true);
    setMuted(false);
    mutedRef.current = false;
    unlockedRef.current = true;
    setPlayTrigger((n) => n + 1);
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx({ latencyHint: 'playback' });
      const gain = ctx.createGain();
      gain.gain.value = volume;
      gain.connect(ctx.destination);
      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;
      nextPlayTimeRef.current = ctx.currentTime + 0.15;
    }
    void audioCtxRef.current.resume().catch(() => {});
  };

  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | null = null;
    let ws: WebSocket | null = null;
    let lastBlobUrl: string | null = null;

    const drawJpegFrame = (bytes: Uint8Array) => {
      if (drawingRef.current) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      drawingRef.current = true;

      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], { type: 'image/jpeg' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
        lastBlobUrl = url;
        if (canvas.width !== img.naturalWidth || canvas.height !== img.naturalHeight) {
          canvas.width = img.naturalWidth || 1280;
          canvas.height = img.naturalHeight || 720;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        }
        setHasFrame(true);
        drawingRef.current = false;
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        drawingRef.current = false;
      };
      img.src = url;
    };

    let overlayDrawing = false;
    let lastOverlayBlobUrl: string | null = null;
    const drawOverlayFrame = (bytes: Uint8Array) => {
      if (overlayDrawing) return;
      const oCanvas = overlayCanvasRef.current;
      if (!oCanvas) return;
      overlayDrawing = true;
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        if (lastOverlayBlobUrl) URL.revokeObjectURL(lastOverlayBlobUrl);
        lastOverlayBlobUrl = url;
        if (oCanvas.width !== img.naturalWidth || oCanvas.height !== img.naturalHeight) {
          oCanvas.width = img.naturalWidth || 1280;
          oCanvas.height = img.naturalHeight || 720;
        }
        const ctx = oCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, oCanvas.width, oCanvas.height);
          ctx.drawImage(img, 0, 0, oCanvas.width, oCanvas.height);
        }
        setHasOverlay(true);
        overlayDrawing = false;
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        overlayDrawing = false;
      };
      img.src = url;
    };
    const clearOverlayCanvas = () => {
      const oCanvas = overlayCanvasRef.current;
      if (!oCanvas) return;
      const ctx = oCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, oCanvas.width, oCanvas.height);
    };

    const schedulePcm = (bytes: Uint8Array) => {
      if (!unlockedRef.current || mutedRef.current) return;
      const ctx = audioCtxRef.current;
      const gain = gainNodeRef.current;
      if (!ctx || !gain || ctx.state !== 'running' || bytes.byteLength < 2) return;
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const int16 = new Int16Array(copy.buffer);
      if (int16.length === 0) return;
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) {
        float32[i] = int16[i] / 32768;
      }
      const audioBuffer = ctx.createBuffer(1, float32.length, sampleRateRef.current);
      audioBuffer.getChannelData(0).set(float32);
      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(gain);
      const now = ctx.currentTime;
      if (nextPlayTimeRef.current < now + 0.04 || nextPlayTimeRef.current > now + 2.0) {
        nextPlayTimeRef.current = now + 0.22;
      }
      src.start(nextPlayTimeRef.current);
      nextPlayTimeRef.current += audioBuffer.duration;
    };

    let pingTimer: number | null = null;
    let pollTimer: number | null = null;
    let liveSeen = false;
    let frameSeen = false;
    let overlaySeen = false;

    const pollStatus = async () => {
      try {
        const res = await fetch(`/api/tv/status/${encodeURIComponent(roomId)}`);
        if (!res.ok || disposed) return;
        const data = (await res.json()) as {
          onAir?: boolean;
          broadcastMode?: 'program' | 'playlist';
          channelName?: string;
          channelSlogan?: string;
          nowPlaying?: string;
          programSchedule?: string[];
          streamOverlay?: BroadcastStreamOverlay | null;
          hasOverlay?: boolean;
          hasFrame?: boolean;
          viewers?: number;
        };
        if (data.channelName) setChannelName(data.channelName);
        if (data.channelSlogan) setSlogan(data.channelSlogan);
        if (data.nowPlaying) setNowPlaying(data.nowPlaying);
        if (data.broadcastMode === 'program' || data.broadcastMode === 'playlist') {
          setBroadcastMode(data.broadcastMode);
        }
        if (Array.isArray(data.programSchedule)) setProgramSchedule(data.programSchedule);
        if (!data.onAir || data.broadcastMode === 'playlist') {
          overlaySeen = false;
          setStreamOverlay(null);
          setHasOverlay(false);
          clearOverlayCanvas();
        } else if ('streamOverlay' in data && data.streamOverlay !== undefined) {
          overlaySeen = Boolean(data.streamOverlay);
          setStreamOverlay(data.streamOverlay || null);
          if (!data.streamOverlay) {
            setHasOverlay(false);
            clearOverlayCanvas();
          }
        }
        if ('hasOverlay' in data && data.hasOverlay === false) {
          setHasOverlay(false);
          clearOverlayCanvas();
        }
        if (typeof data.hasFrame === 'boolean' && data.hasFrame) {
          frameSeen = true;
        }
        if (typeof data.viewers === 'number') setViewers(data.viewers);
        if (data.onAir) {
          liveSeen = true;
          setStatus('live');
        } else {
          liveSeen = false;
        }
      } catch {
        // ignore
      }
    };

    const connect = () => {
      if (disposed) return;
      setStatus('connecting');
      void pollStatus();
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/tv`);
      ws.binaryType = 'arraybuffer';

      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'tv:watch', roomId }));
        if (pingTimer) window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'tv:ping' }));
          }
        }, 12000);
      };

      ws.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          const raw = new Uint8Array(ev.data);
          if (raw.length < 2) return;
          const tag = raw[0];
          const payload = raw.subarray(1);
          if (tag === 0x01) {
            schedulePcm(payload);
          } else if (tag === 0x02) {
            frameSeen = true;
            liveSeen = true;
            drawJpegFrame(payload);
            setStatus('live');
          } else if (tag === 0x04) {
            drawOverlayFrame(payload);
          }
          return;
        }
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'tv:pong') return;
          if (msg.type === 'tv:meta') {
            if (msg.channelName) setChannelName(msg.channelName);
            if (msg.channelSlogan) setSlogan(msg.channelSlogan);
            if (msg.nowPlaying) setNowPlaying(msg.nowPlaying);
            if (msg.broadcastMode === 'program' || msg.broadcastMode === 'playlist') {
              setBroadcastMode(msg.broadcastMode);
            }
            if (Array.isArray(msg.programSchedule)) setProgramSchedule(msg.programSchedule);
            if ('streamOverlay' in msg) {
              overlaySeen = Boolean(msg.onAir && msg.streamOverlay);
              setStreamOverlay(msg.onAir ? (msg.streamOverlay as BroadcastStreamOverlay | null) : null);
              if (!msg.onAir || !msg.streamOverlay) {
                setHasOverlay(false);
                clearOverlayCanvas();
              }
            }
            if ('hasOverlay' in msg) {
              const ho = Boolean(msg.onAir && msg.hasOverlay);
              setHasOverlay(ho);
              if (!ho) clearOverlayCanvas();
            }
            if (typeof msg.sampleRate === 'number' && msg.sampleRate >= 8000) {
              sampleRateRef.current = msg.sampleRate;
            }
            if (typeof msg.viewers === 'number') setViewers(msg.viewers);
            liveSeen = Boolean(msg.onAir);
            setStatus(msg.onAir ? 'live' : 'offline');
            if (!msg.onAir) {
              frameSeen = false;
              overlaySeen = false;
              setHasFrame(false);
              setHasOverlay(false);
              setStreamOverlay(null);
              clearOverlayCanvas();
            }
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (disposed) return;
        liveSeen = false;
        setStatus('offline');
        reconnectTimer = window.setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();
    pollTimer = window.setInterval(() => {
      if (!liveSeen || (!frameSeen && !overlaySeen)) {
        void pollStatus();
      }
    }, 4000);

    return () => {
      disposed = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
      if (lastOverlayBlobUrl) URL.revokeObjectURL(lastOverlayBlobUrl);
      ws?.close();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [roomId, reloadTick]);

  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(
        muted ? 0 : volume,
        audioCtxRef.current.currentTime,
        0.02
      );
    }
  }, [muted, volume]);

  useEffect(() => {
    const onFsChange = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keep TV display awake for 24/7 uninterrupted viewing
  useEffect(() => {
    let sentinel: { release?: () => Promise<void> } | null = null;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
        };
        if (nav.wakeLock && document.visibilityState === 'visible') {
          sentinel = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake Lock not supported or blocked
      }
    };
    void requestWakeLock();
    const onVis = () => {
      if (document.visibilityState === 'visible') void requestWakeLock();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release?.().catch(() => {});
    };
  }, []);

  const toggleFullscreen = () => {
    const wrap = playerWrapRef.current;
    if (!wrap) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void wrap.requestFullscreen?.();
    }
  };

  const chatUrl = `${window.location.origin}/?chat=${encodeURIComponent(roomId)}`;

  return (
    <div className="flex min-h-screen flex-col bg-[#080B10] text-white select-none">
      {/* Header — strictly viewer-only, no Studio access */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0F131A]/95 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/25 text-[#60A5FA]">
            <Tv className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm sm:text-base font-bold text-white">{channelName}</h1>
              <span
                className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                  status === 'live'
                    ? 'bg-[#E53935] text-white animate-pulse'
                    : status === 'connecting'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-white/10 text-[#94A3B8]'
                }`}
              >
                {status === 'live' ? 'EN DIRECT 24H/24' : status === 'connecting' ? 'CONNEXION...' : 'HORS ONDE'}
              </span>
            </div>
            <p className="truncate text-xs text-[#94A3B8]">{slogan}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-[#CBD5E1]">
            <Users className="h-3.5 w-3.5 text-[#60A5FA]" /> {viewers}
          </span>
          <a
            href={chatUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
          >
            <MessageCircle className="h-3.5 w-3.5 text-[#4ADE80]" />
            <span className="hidden sm:inline">Commenter</span>
          </a>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(window.location.href).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copié !' : 'Partager'}</span>
          </button>
        </div>
      </header>

      {/* Main Player */}
      <main className="flex flex-1 flex-col items-center justify-center p-3 sm:p-6">
        <div
          ref={playerWrapRef}
          className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
        >
          <div className="relative aspect-video w-full overflow-hidden bg-black">
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              className={`h-full w-full object-contain bg-black transition-opacity duration-150 ${
                status === 'live' &&
                streamOverlay &&
                streamOverlay.width >= 0.98 &&
                streamOverlay.height >= 0.98
                  ? 'opacity-0'
                  : 'opacity-100'
              }`}
            />

            {status === 'live' && streamOverlay && (
              <div
                key={streamOverlay.url}
                style={{
                  left: `${Math.max(0, streamOverlay.x * 100)}%`,
                  top: `${Math.max(0, streamOverlay.y * 100)}%`,
                  width: `${Math.min(100, Math.max(8, streamOverlay.width * 100))}%`,
                  height: `${Math.min(100, Math.max(8, streamOverlay.height * 100))}%`,
                  opacity: streamOverlay.opacity ?? 1,
                  borderRadius:
                    streamOverlay.maskShape === 'circle'
                      ? '9999px'
                      : streamOverlay.maskShape === 'rounded'
                        ? '10px'
                        : '0px',
                }}
                className="absolute z-[12] overflow-hidden bg-black"
              >
                <ChannelPlayer
                  key={streamOverlay.url}
                  url={streamOverlay.url}
                  title={channelName}
                  muted={muted || streamOverlay.muted}
                  autoPlay={true}
                  compact={true}
                  broadcastOutput={true}
                  externalPlayTrigger={playTrigger}
                  className="h-full w-full"
                />
              </div>
            )}

            {/* Transparent top-layer overlay canvas (Bible, Logo, Text, Camera placed ABOVE YouTube in Sources) */}
            <canvas
              ref={overlayCanvasRef}
              width={1280}
              height={720}
              className={`pointer-events-none absolute inset-0 z-[16] h-full w-full object-contain ${
                status === 'live' && streamOverlay && hasOverlay ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {status === 'live' && (hasFrame || Boolean(streamOverlay)) && (
              <div className="pointer-events-none absolute left-3 top-3 z-[25] flex items-center gap-2 rounded-md bg-black/65 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-[#E53935] animate-pulse" />
                <span>DIRECT</span>
              </div>
            )}

            {status !== 'live' && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090D14]/92 p-6 text-center">
                <Tv className="h-12 w-12 text-[#3B82F6]/60" />
                <h2 className="mt-3 text-lg font-bold text-white">
                  {status === 'connecting'
                    ? 'Connexion à la chaîne TV...'
                    : 'La chaîne est momentanément hors onde'}
                </h2>
                <p className="mt-1 max-w-md text-xs text-[#94A3B8]">
                  Dès que le direct démarre, l’image et le son apparaîtront automatiquement ici.
                </p>
                <button
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Recharger le direct</span>
                </button>
              </div>
            )}

            {status === 'live' && !hasFrame && !streamOverlay && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090D14]/85 p-6 text-center">
                <Tv className="h-10 w-10 text-[#60A5FA] animate-pulse" />
                <p className="mt-3 text-sm font-semibold text-white">
                  Réception de la vidéo en direct…
                </p>
                <button
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Recharger</span>
                </button>
              </div>
            )}

            {status === 'live' && (hasFrame || Boolean(streamOverlay)) && !audioUnlocked && (
              <button
                type="button"
                onClick={unlockAudio}
                className="absolute bottom-4 right-4 z-30 flex items-center gap-2 rounded-full bg-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-xl hover:bg-[#1D4ED8]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Activer le son</span>
              </button>
            )}
          </div>

          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0D1118] px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-wider text-[#60A5FA]">
                {broadcastMode === 'playlist' ? 'Programme TV en cours' : 'En direct du studio'}
              </div>
              <div className="truncate text-xs sm:text-sm font-semibold text-white">
                {nowPlaying}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (!audioUnlocked) {
                    unlockAudio();
                  } else {
                    setMuted((v) => !v);
                    setPlayTrigger((n) => n + 1);
                  }
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white hover:bg-white/10"
                title={muted ? 'Activer le son' : 'Couper le son'}
              >
                {muted ? (
                  <VolumeX className="h-4 w-4 text-amber-300" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#60A5FA]" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setVolume(val);
                  if (val > 0) {
                    if (!audioUnlocked) unlockAudio();
                    else setMuted(false);
                  }
                }}
                className="w-20 sm:w-24"
                aria-label="Volume"
              />
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white hover:bg-white/10"
                title={isFs ? 'Quitter le plein écran' : 'Plein écran'}
              >
                {isFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Viewer-only Programme Schedule Strip */}
        {programSchedule.length > 0 && (
          <div className="mt-4 w-full max-w-5xl rounded-xl border border-white/10 bg-[#0F131A]/90 px-4 py-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#60A5FA] mb-2">
              Programme de la chaîne
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {programSchedule.map((title, idx) => (
                <div
                  key={`${idx}-${title}`}
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs ${
                    title === nowPlaying
                      ? 'border-[#3B82F6]/70 bg-[#3B82F6]/20 font-semibold text-white'
                      : 'border-white/10 bg-white/5 text-[#CBD5E1]'
                  }`}
                >
                  <span className="mr-1.5 font-mono text-[10px] text-[#60A5FA]">#{idx + 1}</span>
                  {title}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
