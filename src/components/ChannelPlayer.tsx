import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ExternalLink, Play } from 'lucide-react';
import { parseStreamLink } from '../utils/streamLinks';

interface ChannelPlayerProps {
  url: string;
  title: string;
  muted: boolean;
  autoPlay?: boolean;
  compact?: boolean;
  broadcastOutput?: boolean;
  externalPlayTrigger?: number;
  className?: string;
}

function applyAutoPlayToEmbedUrl(
  embedUrl: string,
  kind: string,
  autoPlay: boolean,
  muted: boolean,
  broadcastOutput: boolean
): string {
  try {
    const parsedUrl = new URL(embedUrl);
    if (kind === 'youtube') {
      parsedUrl.searchParams.set('autoplay', autoPlay ? '1' : '0');
      if (muted) {
        parsedUrl.searchParams.set('mute', '1');
      } else {
        parsedUrl.searchParams.delete('mute');
      }
      if (broadcastOutput) {
        parsedUrl.searchParams.set('controls', '0');
        parsedUrl.searchParams.set('modestbranding', '1');
        parsedUrl.searchParams.set('iv_load_policy', '3');
        parsedUrl.searchParams.set('disablekb', '1');
        parsedUrl.searchParams.set('fs', '0');
        parsedUrl.searchParams.set('rel', '0');
        parsedUrl.searchParams.set('playsinline', '1');
      }
      return parsedUrl.toString();
    }
    if (kind === 'twitch') {
      parsedUrl.searchParams.set('autoplay', autoPlay ? 'true' : 'false');
      parsedUrl.searchParams.set('muted', muted ? 'true' : 'false');
      if (broadcastOutput) {
        parsedUrl.searchParams.set('controls', 'false');
      }
      return parsedUrl.toString();
    }
    if (kind === 'facebook') {
      parsedUrl.searchParams.set('autoplay', autoPlay ? 'true' : 'false');
      return parsedUrl.toString();
    }
    if (kind === 'vimeo') {
      parsedUrl.searchParams.set('autoplay', autoPlay ? '1' : '0');
      parsedUrl.searchParams.set('muted', muted ? '1' : '0');
      if (broadcastOutput) {
        parsedUrl.searchParams.set('controls', '0');
        parsedUrl.searchParams.set('title', '0');
        parsedUrl.searchParams.set('byline', '0');
        parsedUrl.searchParams.set('portrait', '0');
      }
      return parsedUrl.toString();
    }
    if (kind === 'dailymotion') {
      parsedUrl.searchParams.set('autoplay', autoPlay ? '1' : '0');
      if (muted) {
        parsedUrl.searchParams.set('mute', '1');
      } else {
        parsedUrl.searchParams.delete('mute');
      }
      if (broadcastOutput) {
        parsedUrl.searchParams.set('controls', '0');
        parsedUrl.searchParams.set('ui-logo', '0');
        parsedUrl.searchParams.set('ui-start-screen-info', '0');
      }
      return parsedUrl.toString();
    }
    return parsedUrl.toString();
  } catch {
    return embedUrl;
  }
}

export const ChannelPlayer: React.FC<ChannelPlayerProps> = ({
  url,
  title,
  muted,
  autoPlay = true,
  compact = false,
  broadcastOutput = false,
  externalPlayTrigger = 0,
  className = 'h-full w-full',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(muted);
  const [error, setError] = useState<string | null>(null);
  const [embedBlockedError, setEmbedBlockedError] = useState<string | null>(null);
  const [needsInteractionHint, setNeedsInteractionHint] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const nudgeTimersRef = useRef<number[]>([]);

  const parsed = parseStreamLink(url);

  // Capture initial mute preference per URL/autoPlay/broadcastOutput change so toggling mute later uses postMessage without reloading YouTube
  const lastStreamKeyRef = useRef('');
  const streamKey = `${parsed?.originalUrl || ''}|${autoPlay ? '1' : '0'}|${broadcastOutput ? 'b' : 's'}`;
  if (lastStreamKeyRef.current !== streamKey) {
    lastStreamKeyRef.current = streamKey;
    initialMutedRef.current = muted;
  }

  // Sync playback cleanly for direct <video> streams with 24/7 auto-retry on fatal error
  useEffect(() => {
    setError(null);
    setEmbedBlockedError(null);
    setNeedsInteractionHint(false);
    nudgeTimersRef.current.forEach((id) => window.clearTimeout(id));
    nudgeTimersRef.current = [];
    if (!parsed || !parsed.mediaUrl) return;
    const video = videoRef.current;
    if (!video) return;

    let hls: Hls | null = null;
    let retryTimer: number | null = null;
    let disposed = false;

    const scheduleRetry = () => {
      if (!broadcastOutput || disposed) return;
      if (retryTimer) window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => {
        if (!disposed) setRetryCount((c) => c + 1);
      }, 3500);
    };

    if (parsed.kind === 'hls') {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = parsed.mediaUrl;
        if (autoPlay) {
          void video.play().catch(() => {});
        }
      } else if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          liveSyncDurationCount: 1,
          liveMaxLatencyDurationCount: 2,
          maxLiveSyncPlaybackRate: 1.5,
          backBufferLength: 10,
        });
        hls.loadSource(parsed.mediaUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (autoPlay) {
            void video.play().catch(() => {});
          }
        });
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal) {
            if (broadcastOutput) {
              setError('Reconnexion au flux en cours...');
              scheduleRetry();
            } else {
              setError('Flux HLS inaccessible ou bloqué par le serveur distant.');
            }
          }
        });
      } else {
        setError('Votre navigateur ne prend pas en charge les flux HLS (.m3u8).');
      }
    } else if (parsed.kind === 'video') {
      video.src = parsed.mediaUrl;
      if (autoPlay) {
        void video.play().catch(() => {});
      }
    }

    return () => {
      disposed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      if (hls) {
        hls.destroy();
      }
      if (video) {
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [parsed?.kind, parsed?.mediaUrl, autoPlay, broadcastOutput, retryCount]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
    // Live mute / unMute via YouTube IFrame API postMessage
    if (parsed?.kind === 'youtube' && iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: muted ? 'mute' : 'unMute',
            args: '',
          }),
          'https://www.youtube.com'
        );
      } catch {
        // ignore cross-origin race before player init
      }
    }
  }, [muted, parsed?.kind]);

  const sendYouTubePlayCommands = (forceUnmute?: boolean) => {
    if (!iframeRef.current?.contentWindow) return;
    const shouldMute = typeof forceUnmute === 'boolean' ? !forceUnmute : muted;
    try {
      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: shouldMute ? 'mute' : 'unMute',
          args: '',
        }),
        'https://www.youtube.com'
      );
      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'playVideo',
          args: '',
        }),
        'https://www.youtube.com'
      );
    } catch {
      // ignore
    }
  };

  // Listen to YouTube IFrame API events (onReady triggers immediate play, onError handles blocked embeds)
  useEffect(() => {
    if (parsed?.kind !== 'youtube') return;
    const handleMsg = (ev: MessageEvent) => {
      if (
        ev.origin !== 'https://www.youtube.com' &&
        ev.origin !== 'https://www.youtube-nocookie.com'
      ) {
        return;
      }
      if (!iframeRef.current || ev.source !== iframeRef.current.contentWindow) {
        return;
      }
      let data: { event?: string; info?: unknown } | null = null;
      if (typeof ev.data === 'string') {
        try {
          data = JSON.parse(ev.data) as { event?: string; info?: unknown };
        } catch {
          return;
        }
      } else if (ev.data && typeof ev.data === 'object') {
        data = ev.data as { event?: string; info?: unknown };
      }
      if (!data) return;
      if (data.event === 'onReady' && autoPlay) {
        setEmbedBlockedError(null);
        sendYouTubePlayCommands();
      } else if (data.event === 'onError') {
        const code = Number(data.info);
        if (code === 101 || code === 150 || code === 153) {
          setEmbedBlockedError(
            broadcastOutput
              ? 'Ce flux externe n’autorise pas la rediffusion intégrée. Choisissez un autre lien ou un flux direct.'
              : 'Cette vidéo bloque la lecture intégrée (Erreur ' + code + '). Utilisez un autre lien ou un fichier vidéo direct.'
          );
        } else if (code === 100 || code === 2) {
          setEmbedBlockedError(
            broadcastOutput
              ? 'Source vidéo temporairement indisponible.'
              : 'Vidéo introuvable ou lien invalide.'
          );
        }
      } else if (data.event === 'infoDelivery' && data.info && typeof data.info === 'object') {
        const state = (data.info as { playerState?: number }).playerState;
        if (state === 1) {
          setEmbedBlockedError(null);
          setNeedsInteractionHint(false);
        }
      }
    };
    window.addEventListener('message', handleMsg);
    return () => {
      window.removeEventListener('message', handleMsg);
      nudgeTimersRef.current.forEach((id) => window.clearTimeout(id));
      nudgeTimersRef.current = [];
    };
  }, [parsed?.kind, parsed?.originalUrl, autoPlay, broadcastOutput, muted]);

  // Triggered synchronously when TV viewer activates sound or Studio nudges live playback
  useEffect(() => {
    if (externalPlayTrigger <= 0) return;
    if (videoRef.current) {
      videoRef.current.muted = muted;
      void videoRef.current.play().catch(() => {});
    }
    if (parsed?.kind === 'youtube') {
      sendYouTubePlayCommands(!muted);
    }
  }, [externalPlayTrigger]);

  const handleForcePlayYouTube = () => {
    setNeedsInteractionHint(false);
    setEmbedBlockedError(null);
    sendYouTubePlayCommands();
  };

  if (!parsed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#090B0E] p-3 text-center text-xs text-[#64748B] ${className}`}
      >
        Lien de chaîne invalide
      </div>
    );
  }

  if (parsed.mediaUrl) {
    return (
      <div className={`relative bg-black ${className}`}>
        <video
          ref={videoRef}
          muted={muted}
          playsInline
          autoPlay={autoPlay}
          controls={!compact && !broadcastOutput}
          crossOrigin="anonymous"
          onError={() => {
            if (broadcastOutput) {
              setError('Reconnexion au flux en cours...');
              window.setTimeout(() => setRetryCount((c) => c + 1), 3500);
            } else {
              setError('Impossible de lire ce flux vidéo (CORS ou lien expiré).');
            }
          }}
          className={`h-full w-full ${broadcastOutput ? 'object-cover pointer-events-none' : 'object-contain'}`}
        />
        {error && !broadcastOutput && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#090B0E]/90 p-3 text-center text-xs text-[#FCA5A5]">
            <span>{error}</span>
          </div>
        )}
      </div>
    );
  }

  if (parsed.embedUrl) {
    // YouTube requires strict-origin-when-cross-origin and no restrictive sandbox
    // to prevent Error 153 / blocked music playback in embedded iframes.
    if (parsed.kind === 'youtube') {
      const iframeSrc = applyAutoPlayToEmbedUrl(
        parsed.embedUrl,
        parsed.kind,
        autoPlay,
        initialMutedRef.current,
        broadcastOutput
      );
      return (
        <div className={`relative flex flex-col overflow-hidden bg-black ${className}`}>
          <iframe
            ref={iframeRef}
            key={streamKey}
            src={iframeSrc}
            title={broadcastOutput ? title : title}
            className={`h-full w-full flex-1 border-0 bg-black ${
              broadcastOutput ? 'pointer-events-none select-none' : ''
            }`}
            tabIndex={broadcastOutput ? -1 : 0}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen={!broadcastOutput}
            loading="eager"
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => {
              nudgeTimersRef.current.forEach((id) => window.clearTimeout(id));
              nudgeTimersRef.current = [];
              if (autoPlay && !broadcastOutput) {
                setNeedsInteractionHint(true);
              }
              if (iframeRef.current?.contentWindow) {
                try {
                  iframeRef.current.contentWindow.postMessage(
                    JSON.stringify({
                      event: 'listening',
                      id: 1,
                    }),
                    'https://www.youtube.com'
                  );
                  if (autoPlay) {
                    sendYouTubePlayCommands();
                    const delays = broadcastOutput
                      ? [400, 1200, 2500, 4500]
                      : [450, 1400];
                    nudgeTimersRef.current = delays.map((ms) =>
                      window.setTimeout(() => sendYouTubePlayCommands(), ms)
                    );
                  }
                } catch {
                  // ignore
                }
              }
            }}
          />
          {embedBlockedError && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[#090B0E]/95 p-4 text-center">
              <p className="max-w-sm text-xs font-medium text-[#E2E8F0]">
                {embedBlockedError}
              </p>
              {!broadcastOutput && (
                <a
                  href={parsed.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#181C22] px-3 py-1.5 text-[11px] font-medium text-[#93C5FD] hover:text-white"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Ouvrir sur YouTube</span>
                </a>
              )}
            </div>
          )}
          {broadcastOutput && (
            <div
              className="absolute inset-0 z-10 cursor-default bg-transparent select-none"
              aria-hidden="true"
              onContextMenu={(e) => e.preventDefault()}
            />
          )}
          {!compact && !broadcastOutput && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#1E242D] bg-[#0B0D11] px-2 py-1 text-[10px] text-[#94A3B8]">
              <button
                type="button"
                onClick={handleForcePlayYouTube}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[#E2E8F0] hover:bg-[#1E242D]"
                title="Relancer la lecture YouTube"
              >
                <Play className="h-2.5 w-2.5 text-[#4ADE80]" />
                <span>
                  {needsInteractionHint ? 'Lancer' : 'Lire'}
                </span>
              </button>
              <a
                href={parsed.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 truncate text-[#93C5FD] hover:text-white"
                title="Si l’éditeur bloque la lecture intégrée, ouvrez directement sur YouTube"
              >
                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">Ouvrir sur YouTube</span>
              </a>
            </div>
          )}
        </div>
      );
    }

    const embedSrc = applyAutoPlayToEmbedUrl(
      parsed.embedUrl,
      parsed.kind,
      autoPlay,
      muted,
      broadcastOutput
    );
    return (
      <div className={`relative flex flex-col overflow-hidden bg-black ${className}`}>
        <iframe
          ref={iframeRef}
          key={`${parsed.originalUrl}|${autoPlay ? '1' : '0'}|${broadcastOutput ? 'b' : 's'}`}
          src={embedSrc}
          title={title}
          className={`h-full w-full flex-1 border-0 bg-black ${
            broadcastOutput ? 'pointer-events-none select-none' : ''
          }`}
          tabIndex={broadcastOutput ? -1 : 0}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          allowFullScreen={!broadcastOutput}
          referrerPolicy="strict-origin-when-cross-origin"
        />
        {broadcastOutput && (
          <div
            className="absolute inset-0 z-10 cursor-default bg-transparent select-none"
            aria-hidden="true"
            onContextMenu={(e) => e.preventDefault()}
          />
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 bg-[#090B0E] p-4 text-center ${className}`}
    >
      <p className="text-xs font-medium text-[#CBD5E1]">
        Ce lien ({parsed.providerLabel}) ne propose pas de lecteur intégré automatique.
      </p>
      <a
        href={parsed.originalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#181C22] px-3 py-1.5 text-xs font-medium text-[#93C5FD] hover:text-white"
      >
        <ExternalLink className="h-3.5 w-3.5" />
        <span>Ouvrir la chaîne</span>
      </a>
    </div>
  );
};
