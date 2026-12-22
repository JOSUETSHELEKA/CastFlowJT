import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ExternalLink } from 'lucide-react';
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
  const [error, setError] = useState<string | null>(null);

  const parsed = parseStreamLink(url);

  useEffect(() => {
    setError(null);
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
  }, [muted]);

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
    return (
      <iframe
        src={parsed.embedUrl}
        title={title}
        className={`border-0 bg-black ${className}`}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      />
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
