import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Maximize2,
  MessageCircle,
  Minimize2,
  Play,
  Share2,
  Tv,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface PublicTvViewProps {
  roomId: string;
  onExit: () => void;
}

export const PublicTvView: React.FC<PublicTvViewProps> = ({ roomId, onExit }) => {
  const [status, setStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [viewers, setViewers] = useState(0);
  const [channelName, setChannelName] = useState('JT STUDIO 2026 TV');
  const [slogan, setSlogan] = useState('Votre chaîne en direct 24h/24');
  const [nowPlaying, setNowPlaying] = useState('En attente du direct...');
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(0.9);
  const [copied, setCopied] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [needsClick, setNeedsClick] = useState(false);

  const playerWrapRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sbRef = useRef<SourceBuffer | null>(null);
  const queueRef = useRef<ArrayBuffer[]>([]);
  const mediaSourceRef = useRef<MediaSource | null>(null);
  const currentMimeRef = useRef<string>('video/webm;codecs=vp8,opus');

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/tv`);
    ws.binaryType = 'arraybuffer';

    const initMediaSource = (preferredMime?: string) => {
      queueRef.current = [];
      sbRef.current = null;
      const el = videoRef.current;
      if (!el) return;
      if (typeof MediaSource === 'undefined') return;

      const candidates = [
        preferredMime || currentMimeRef.current,
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const chosen = candidates.find((m) => m && MediaSource.isTypeSupported(m));
      if (!chosen) return;
      currentMimeRef.current = chosen;

      const ms = new MediaSource();
      mediaSourceRef.current = ms;
      el.src = URL.createObjectURL(ms);
      ms.addEventListener('sourceopen', () => {
        try {
          const sb = ms.addSourceBuffer(chosen);
          sb.mode = 'sequence';
          sbRef.current = sb;
          sb.addEventListener('updateend', () => {
            if (!sb.updating && queueRef.current.length > 0) {
              const next = queueRef.current.shift()!;
              try {
                sb.appendBuffer(next);
              } catch {
                // ignore
              }
            }
          });
          // Drain any chunks that arrived before sourceopen
          if (!sb.updating && queueRef.current.length > 0) {
            const first = queueRef.current.shift()!;
            try {
              sb.appendBuffer(first);
            } catch {
              // ignore
            }
          }
        } catch {
          // ignore
        }
      });
    };

    initMediaSource();

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'tv:watch', roomId }));
    };

    ws.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) {
        const sb = sbRef.current;
        if (!sb) {
          if (queueRef.current.length < 30) queueRef.current.push(ev.data);
          return;
        }
        if (!sb.updating && queueRef.current.length === 0) {
          try {
            sb.appendBuffer(ev.data);
          } catch {
            if (queueRef.current.length < 30) queueRef.current.push(ev.data);
          }
        } else if (queueRef.current.length < 30) {
          queueRef.current.push(ev.data);
        }
        const el = videoRef.current;
        if (el && el.paused) {
          void el.play().then(() => setNeedsClick(false)).catch(() => setNeedsClick(true));
        }
        return;
      }

      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'tv:meta') {
          if (msg.channelName) setChannelName(msg.channelName);
          if (msg.channelSlogan) setSlogan(msg.channelSlogan);
          if (msg.nowPlaying) setNowPlaying(msg.nowPlaying);
          if (typeof msg.viewers === 'number') setViewers(msg.viewers);
          if (msg.mimeType && msg.mimeType !== currentMimeRef.current && msg.onAir) {
            initMediaSource(msg.mimeType);
          }
          setStatus(msg.onAir ? 'live' : 'offline');
        }
      } catch {
        // ignore
      }
    };

    ws.onclose = () => setStatus('offline');

    return () => {
      ws.close();
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.src = '';
      }
    };
  }, [roomId]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
      videoRef.current.volume = volume;
    }
  }, [muted, volume]);

  useEffect(() => {
    const onFsChange = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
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

  const handlePlayNow = () => {
    const el = videoRef.current;
    if (!el) return;
    setMuted(false);
    el.muted = false;
    void el.play().then(() => setNeedsClick(false)).catch(() => {});
  };

  const chatUrl = `${window.location.origin}/?chat=${encodeURIComponent(roomId)}`;

  return (
    <div className="flex min-h-screen flex-col bg-[#080B10] text-white">
      {/* Header */}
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
            <span className="hidden sm:inline">Chat en direct</span>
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
          <button
            type="button"
            onClick={onExit}
            className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-white"
          >
            Studio
          </button>
        </div>
      </header>

      {/* Main Player */}
      <main className="flex flex-1 flex-col items-center justify-center p-3 sm:p-6">
        <div
          ref={playerWrapRef}
          className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl"
        >
          <div className="relative aspect-video w-full bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted={muted}
              className="h-full w-full object-contain bg-black"
            />

            {status !== 'live' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#090D14]/90 p-6 text-center">
                <Tv className="h-12 w-12 text-[#3B82F6]/60" />
                <h2 className="mt-3 text-lg font-bold text-white">
                  {status === 'connecting'
                    ? 'Connexion à la chaîne TV...'
                    : 'La chaîne est momentanément hors onde'}
                </h2>
                <p className="mt-1 max-w-md text-xs text-[#94A3B8]">
                  Dès que la régie JT STUDIO 2026 lance le direct, la vidéo et le son apparaîtront automatiquement ici.
                </p>
              </div>
            )}

            {status === 'live' && needsClick && (
              <button
                type="button"
                onClick={handlePlayNow}
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white hover:bg-black/40"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#2563EB] shadow-xl">
                  <Play className="h-8 w-8 pl-1" />
                </span>
                <span className="mt-3 text-sm font-semibold">Lancer la lecture (avec le son)</span>
              </button>
            )}
          </div>

          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0D1118] px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-wider text-[#60A5FA]">
                En cours de diffusion
              </div>
              <div className="truncate text-xs sm:text-sm font-semibold text-white">
                {nowPlaying}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMuted((v) => !v)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white hover:bg-white/10"
                title={muted ? 'Activer le son' : 'Couper le son'}
              >
                {muted ? <VolumeX className="h-4 w-4 text-amber-300" /> : <Volume2 className="h-4 w-4 text-[#60A5FA]" />}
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
                  if (val > 0 && muted) setMuted(false);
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
      </main>
    </div>
  );
};
