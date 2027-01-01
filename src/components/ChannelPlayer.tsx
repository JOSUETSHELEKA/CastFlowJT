import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ExternalLink, Play } from 'lucide-react';
import { parseStreamLink } from '../utils/streamLinks';

interface ChannelPlayerProps {
  url: string;
  title: string;
  muted: boolean;
  className?: string;
}

export const ChannelPlayer: React.FC<ChannelPlayerProps> = ({
  url,
  title,
  muted,
  className = 'h-full w-full',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsInteractionHint, setNeedsInteractionHint] = useState(false);

  const parsed = parseStreamLink(url);

  // Sync mute state cleanly for direct <video> streams
  useEffect(() => {
    setError(null);
    setNeedsInteractionHint(false);
    if (!parsed || !parsed.mediaUrl) return;
    const video = videoRef.current;
    if (!video) return;

    let hls: Hls | null = null;

    if (parsed.kind === 'hls') {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = parsed.mediaUrl;
        void video.play().catch(() => {});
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
          void video.play().catch(() => {});
        });
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal) {
            setError('Flux HLS inaccessible ou bloqué par le serveur distant.');
          }
        });
      } else {
        setError('Votre navigateur ne prend pas en charge les flux HLS (.m3u8).');
      }
    } else if (parsed.kind === 'video') {
      video.src = parsed.mediaUrl;
      void video.play().catch(() => {});
    }

    return () => {
      if (hls) {
        hls.destroy();
      }
      if (video) {
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [parsed?.kind, parsed?.mediaUrl]);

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

  const handleForcePlayYouTube = () => {
    setNeedsInteractionHint(false);
    if (iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: muted ? 'mute' : 'unMute',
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
    }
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
          autoPlay
          controls
          crossOrigin="anonymous"
          onError={() =>
            setError('Impossible de lire ce flux vidéo (CORS ou lien expiré).')
          }
          className="h-full w-full object-contain"
        />
        {error && (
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
      const iframeSrc = parsed.embedUrl + (muted ? '&mute=1' : '');
      return (
        <div className={`relative flex flex-col bg-black ${className}`}>
          <iframe
            ref={iframeRef}
            key={parsed.originalUrl}
            src={iframeSrc}
            title={title}
            className="h-full w-full flex-1 border-0 bg-black"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => {
              setNeedsInteractionHint(true);
              if (iframeRef.current?.contentWindow) {
                try {
                  iframeRef.current.contentWindow.postMessage(
                    JSON.stringify({
                      event: 'listening',
                      id: 1,
                    }),
                    'https://www.youtube.com'
                  );
                } catch {
                  // ignore
                }
              }
            }}
          />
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
        </div>
      );
    }

    return (
      <div className={`relative flex flex-col bg-black ${className}`}>
        <iframe
          ref={iframeRef}
          src={parsed.embedUrl}
          title={title}
          className="h-full w-full flex-1 border-0 bg-black"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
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
