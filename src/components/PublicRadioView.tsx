import React, { useEffect, useRef, useState } from 'react';
import { Check, Headphones, Play, Radio, Share2, Square, Users, Volume2 } from 'lucide-react';

interface PublicRadioViewProps {
  roomId: string;
  onExit: () => void;
}

export const PublicRadioView: React.FC<PublicRadioViewProps> = ({ roomId, onExit }) => {
  const [status, setStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [playing, setPlaying] = useState(false);
  const [listeners, setListeners] = useState(0);
  const [stationName, setStationName] = useState('JT STUDIO 2026 Radio');
  const [slogan, setSlogan] = useState('Diffusion en direct 24h/24');
  const [nowPlaying, setNowPlaying] = useState('En attente du flux...');
  const [copied, setCopied] = useState(false);
  const [volume, setVolume] = useState(0.9);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const sbRef = useRef<SourceBuffer | null>(null);
  const queueRef = useRef<ArrayBuffer[]>([]);
  const mediaSourceRef = useRef<MediaSource | null>(null);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/radio`);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    const resetAudio = () => {
      queueRef.current = [];
      sbRef.current = null;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      if (typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('audio/webm; codecs=opus')) {
        const ms = new MediaSource();
        mediaSourceRef.current = ms;
        if (audioRef.current) {
          audioRef.current.src = URL.createObjectURL(ms);
        }
        ms.addEventListener('sourceopen', () => {
          try {
            const sb = ms.addSourceBuffer('audio/webm; codecs=opus');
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
          } catch {
            // ignore
          }
        });
      }
    };

    resetAudio();

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'radio:listen', roomId }));
    };

    ws.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) {
        const sb = sbRef.current;
        if (!sb) return;
        if (!sb.updating && queueRef.current.length === 0) {
          try {
            sb.appendBuffer(ev.data);
          } catch {
            queueRef.current.push(ev.data);
          }
        } else if (queueRef.current.length < 40) {
          queueRef.current.push(ev.data);
        }
        return;
      }
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'radio:meta') {
          if (msg.stationName) setStationName(msg.stationName);
          if (msg.stationSlogan) setSlogan(msg.stationSlogan);
          if (msg.nowPlaying) setNowPlaying(msg.nowPlaying);
          if (typeof msg.listeners === 'number') setListeners(msg.listeners);
          setStatus(msg.onAir ? 'live' : 'offline');
        }
      } catch {
        // ignore
      }
    };

    ws.onclose = () => setStatus('offline');

    return () => {
      ws.close();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, [roomId]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#090B11] via-[#1B1028] to-[#0B1220] p-4 text-white">
      <audio ref={audioRef} playsInline className="hidden" />
      <div className="w-full max-w-md rounded-2xl border border-pink-500/30 bg-[#12141E]/95 p-6 shadow-2xl backdrop-blur-md">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-500/40 bg-pink-500/15 px-3 py-1 text-[11px] font-bold text-pink-300">
            <Radio className="h-3.5 w-3.5" />
            {status === 'live' ? 'EN DIRECT 24H/24' : status === 'connecting' ? 'CONNEXION...' : 'HORS ONDE'}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-[#94A3B8]">
            <Users className="h-3.5 w-3.5" /> {listeners}
          </span>
        </div>

        <div className="mt-6 flex flex-col items-center text-center">
          <div className={`flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-tr from-pink-600 to-violet-600 shadow-xl ${status === 'live' && playing ? 'animate-pulse' : ''}`}>
            <Headphones className="h-11 w-11 text-white" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-white">{stationName}</h1>
          <p className="mt-1 text-xs text-[#94A3B8]">{slogan}</p>
          <div className="mt-4 w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-xs">
            <div className="text-[10px] uppercase tracking-wider text-pink-300">En cours d’écoute</div>
            <div className="mt-0.5 font-semibold text-white">{nowPlaying}</div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={togglePlay}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-pink-600 py-3.5 text-sm font-bold text-white shadow-lg hover:bg-pink-500"
          >
            {playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{playing ? 'Mettre en pause' : 'Écouter la radio en direct'}</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
            <Volume2 className="h-4 w-4 shrink-0 text-pink-400" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="flex-1"
            />
            <span className="w-9 text-right font-mono">{Math.round(volume * 100)}%</span>
          </div>

          <div className="mt-1 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(window.location.href).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                });
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-2 text-xs font-medium text-white hover:bg-white/10"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Share2 className="h-3.5 w-3.5" />}
              <span>{copied ? 'Lien copié !' : 'Inviter des amis'}</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg border border-white/10 bg-transparent px-3 py-2 text-xs text-[#94A3B8] hover:text-white"
            >
              Studio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
