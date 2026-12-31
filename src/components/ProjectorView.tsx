import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Tv } from 'lucide-react';

interface ProjectorViewProps {
  roomId: string;
  viewTarget: string;
}

interface ProjectorMeta {
  label?: string;
  isLive?: boolean;
  width?: number;
  height?: number;
}

export const ProjectorView: React.FC<ProjectorViewProps> = ({
  roomId,
  viewTarget,
}) => {
  const [frameSrc, setFrameSrc] = useState<string | null>(null);
  const [meta, setMeta] = useState<ProjectorMeta>({
    label:
      viewTarget === 'program'
        ? 'Programme (Direct)'
        : viewTarget === 'preview'
          ? 'Aperçu'
          : viewTarget === 'cameras'
            ? 'Retour Caméras'
            : 'Scène projetée',
  });
  const [status, setStatus] = useState<'connecting' | 'waiting' | 'live' | 'stopped'>(
    'connecting'
  );
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [showHud, setShowHud] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Same-device instant sync via BroadcastChannel + cross-device sync via WebSocket
  useEffect(() => {
    let closed = false;
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('castflow-projector-v1');
      bc.onmessage = (ev) => {
        const data = ev.data as {
          roomId?: string;
          frame?: string;
          meta?: ProjectorMeta;
          stopped?: boolean;
        };
        if (data.roomId !== roomId) return;
        if (data.stopped) {
          setStatus('stopped');
          return;
        }
        if (data.frame) {
          setFrameSrc(data.frame);
          if (data.meta) setMeta(data.meta);
          setStatus('live');
        }
      };
    } catch {
      // BroadcastChannel unavailable on older browsers
    }

    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/projector`);

      ws.onopen = () => {
        ws?.send(
          JSON.stringify({
            type: 'projector:join',
            roomId,
            role: 'viewer',
          })
        );
        pingTimer = window.setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data)) as {
            type?: string;
            frame?: string | null;
            meta?: ProjectorMeta | null;
            hostOnline?: boolean;
          };
          if (data.type === 'projector:viewer-ready') {
            if (data.meta) setMeta(data.meta);
            if (data.frame) {
              setFrameSrc(data.frame);
              setStatus('live');
            } else {
              setStatus(data.hostOnline ? 'waiting' : 'stopped');
            }
          } else if (data.type === 'projector:frame' && data.frame) {
            setFrameSrc(data.frame);
            if (data.meta) setMeta(data.meta);
            setStatus('live');
          } else if (data.type === 'projector:stopped') {
            setStatus('stopped');
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (pingTimer) window.clearInterval(pingTimer);
        if (!closed) {
          retryTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
      ws?.close();
      bc?.close();
    };
  }, [roomId]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={() => setShowHud((v) => !v)}
      className="fixed inset-0 flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-black text-white select-none"
    >
      {frameSrc ? (
        <img
          src={frameSrc}
          alt={meta.label || 'Projection en direct'}
          className={`h-full w-full ${
            fitMode === 'cover' ? 'object-cover' : 'object-contain'
          }`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 px-6 text-center">
          <Tv className="h-12 w-12 text-[#3B82F6]" />
          <h1 className="font-[Manrope] text-lg font-semibold">
            {status === 'connecting'
              ? 'Connexion à la projection…'
              : status === 'waiting'
                ? 'En attente de la première image…'
                : 'Projection en pause'}
          </h1>
          <p className="max-w-sm text-sm text-[#94A3B8]">
            {status === 'stopped'
              ? 'Lancez « Démarrer la projection » depuis le bouton Projecteur de JT STUDIO 2026.'
              : `Affichage isolé · ${meta.label || 'Sortie vidéo'}`}
          </p>
        </div>
      )}

      {/* Minimal tap-to-hide overlay controls */}
      {showHud && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-0 bottom-4 mx-auto flex w-fit max-w-[92vw] items-center gap-2 rounded-lg border border-white/15 bg-black/75 px-3 py-2 text-xs backdrop-blur-md"
        >
          <span className="truncate font-medium text-[#E2E8F0]">
            {meta.label || 'Projection'}
            {meta.isLive ? ' · DIRECT' : ''}
          </span>
          <button
            type="button"
            onClick={() =>
              setFitMode((m) => (m === 'contain' ? 'cover' : 'contain'))
            }
            className="rounded border border-white/15 px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:bg-white/10"
          >
            {fitMode === 'contain' ? 'Remplir' : 'Ajuster'}
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:bg-white/10"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span>{isFullscreen ? 'Quitter' : 'Plein écran'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
