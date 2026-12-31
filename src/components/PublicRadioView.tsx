import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Headphones,
  Play,
  Radio,
  Share2,
  Square,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface PublicRadioViewProps {
  roomId: string;
}

export const PublicRadioView: React.FC<PublicRadioViewProps> = ({ roomId }) => {
  const [status, setStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [playing, setPlaying] = useState(false);
  const [listeners, setListeners] = useState(0);
  const [stationName, setStationName] = useState('JT STUDIO 2026 Radio');
  const [slogan, setSlogan] = useState('Diffusion en direct 24h/24');
  const [nowPlaying, setNowPlaying] = useState('En attente du flux...');
  const [copied, setCopied] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const [needsInteraction, setNeedsInteraction] = useState(false);
  const [packetCount, setPacketCount] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const sampleRateRef = useRef<number>(24000);
  const channelsRef = useRef<1 | 2>(1);
  const outputFormatRef = useRef<'wav' | 'mp3'>('wav');
  const [streamInfoLabel, setStreamInfoLabel] = useState<string>('');
  const playingRef = useRef<boolean>(false);
  const useNativeStreamRef = useRef<boolean>(true);
  const [streamMode, setStreamMode] = useState<'native' | 'ws-fallback'>('native');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  // Primary native <audio> element (keeps playing when phone locks / screen sleeps!)
  const nativeAudioRef = useRef<HTMLAudioElement | null>(null);
  // Fallback Web Audio -> MediaStream -> <audio> bridge
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const sbRef = useRef<SourceBuffer | null>(null);
  const webmQueueRef = useRef<ArrayBuffer[]>([]);
  const msDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);

  const ensureAudioCtx = () => {
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx({ latencyHint: 'playback' });
      const gain = ctx.createGain();
      gain.gain.value = muted ? 0 : volume;
      // Route Web Audio fallback through MediaStreamDestination -> <audio> when supported
      // so mobile OS treats it as continuous background media playback
      try {
        const msDest = ctx.createMediaStreamDestination();
        gain.connect(msDest);
        msDestRef.current = msDest;
        if (audioElRef.current) {
          audioElRef.current.srcObject = msDest.stream;
        }
      } catch {
        gain.connect(ctx.destination);
      }
      audioCtxRef.current = ctx;
      gainNodeRef.current = gain;
      nextPlayTimeRef.current = ctx.currentTime + 0.15;
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {
        setNeedsInteraction(true);
      });
    }
    return audioCtxRef.current;
  };

  const startNativeAudio = () => {
    const el = nativeAudioRef.current;
    if (!el) return false;
    try {
      const fmt = outputFormatRef.current;
      const streamUrl = `/api/radio/stream/${encodeURIComponent(roomId)}${fmt === 'mp3' ? '.mp3' : '.wav'}?t=${Date.now()}`;
      el.src = streamUrl;
      el.volume = muted ? 0 : volume;
      el.muted = muted;
      el.load();
      void el
        .play()
        .then(() => {
          setNeedsInteraction(false);
        })
        .catch(() => {
          // If autoplay or stream blocked, switch gracefully to WS PCM fallback
          if (playingRef.current) {
            useNativeStreamRef.current = false;
            setStreamMode('ws-fallback');
            const ctx = ensureAudioCtx();
            nextPlayTimeRef.current = ctx.currentTime + 0.2;
            if (audioElRef.current && msDestRef.current) {
              void audioElRef.current.play().catch(() => setNeedsInteraction(true));
            }
          }
        });
      return true;
    } catch {
      return false;
    }
  };

  const schedulePcmChunk = (bytes: Uint8Array) => {
    if (bytes.byteLength < 2) return;
    // Copy to aligned buffer for Int16Array
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const int16 = new Int16Array(copy.buffer);
    if (int16.length === 0) return;

    // Visual VU level always updates even when native <audio> handles playback
    let sumSq = 0;
    for (let i = 0; i < int16.length; i += 4) {
      const v = int16[i] / 32768;
      sumSq += v * v;
    }
    const rms = Math.min(1, Math.sqrt(sumSq / Math.max(1, int16.length / 4)) * 3.2);
    setLevel(rms);
    setPacketCount((c) => c + 1);

    // Avoid double-playing when native HTTP WAV stream is active for background playback
    if (!playingRef.current || useNativeStreamRef.current) return;
    const ctx = audioCtxRef.current;
    const gain = gainNodeRef.current;
    if (!ctx || !gain || ctx.state !== 'running') {
      setNeedsInteraction(true);
      return;
    }

    const ch = channelsRef.current;
    const frames = Math.floor(int16.length / ch);
    if (frames <= 0) return;
    const audioBuffer = ctx.createBuffer(ch, frames, sampleRateRef.current);
    if (ch === 2) {
      const left = audioBuffer.getChannelData(0);
      const right = audioBuffer.getChannelData(1);
      for (let i = 0; i < frames; i++) {
        left[i] = int16[i * 2] / 32768;
        right[i] = int16[i * 2 + 1] / 32768;
      }
    } else {
      const mono = audioBuffer.getChannelData(0);
      for (let i = 0; i < frames; i++) {
        mono[i] = int16[i] / 32768;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(gain);

    const now = ctx.currentTime;
    // Keep a healthy 150ms–1.5s jitter buffer so sound never crackles or drifts
    if (nextPlayTimeRef.current < now + 0.04 || nextPlayTimeRef.current > now + 2.0) {
      nextPlayTimeRef.current = now + 0.22;
    }
    src.start(nextPlayTimeRef.current);
    nextPlayTimeRef.current += audioBuffer.duration;
  };

  useEffect(() => {
    let disposed = false;

    const initWebmFallback = () => {
      const el = audioElRef.current;
      if (!el || typeof MediaSource === 'undefined') return;
      if (!MediaSource.isTypeSupported('audio/webm; codecs=opus')) return;
      const ms = new MediaSource();
      el.src = URL.createObjectURL(ms);
      ms.addEventListener('sourceopen', () => {
        try {
          const sb = ms.addSourceBuffer('audio/webm; codecs=opus');
          sb.mode = 'sequence';
          sbRef.current = sb;
          sb.addEventListener('updateend', () => {
            if (!sb.updating && webmQueueRef.current.length > 0) {
              const next = webmQueueRef.current.shift()!;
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
    };

    let pingTimer: number | null = null;

    const pollStatus = async () => {
      try {
        const res = await fetch(`/api/radio/status/${encodeURIComponent(roomId)}`);
        if (!res.ok || disposed) return;
        const data = (await res.json()) as {
          onAir?: boolean;
          stationName?: string;
          stationSlogan?: string;
          nowPlaying?: string;
          sampleRate?: number;
          channels?: number;
          outputFormat?: 'wav' | 'mp3';
          bitrateKbps?: number;
          listeners?: number;
        };
        if (data.stationName) setStationName(data.stationName);
        if (data.stationSlogan) setSlogan(data.stationSlogan);
        if (data.nowPlaying) setNowPlaying(data.nowPlaying);
        if (typeof data.sampleRate === 'number' && data.sampleRate >= 8000) {
          sampleRateRef.current = data.sampleRate;
        }
        if (data.channels === 2 || data.channels === 1) {
          channelsRef.current = data.channels;
        }
        if (data.outputFormat === 'mp3' || data.outputFormat === 'wav') {
          outputFormatRef.current = data.outputFormat;
          const sr = (data.sampleRate || sampleRateRef.current) / 1000;
          const chLbl = (data.channels || channelsRef.current) === 2 ? 'Stéréo' : 'Mono';
          setStreamInfoLabel(
            data.outputFormat === 'mp3'
              ? `MP3 ${data.bitrateKbps || 128} kbps · ${sr} kHz · ${chLbl}`
              : `WAV · ${sr} kHz · ${chLbl}`
          );
        }
        if (typeof data.listeners === 'number') setListeners(data.listeners);
        if (data.onAir) setStatus('live');
      } catch {
        // ignore network errors during poll
      }
    };

    const connect = () => {
      if (disposed) return;
      setStatus('connecting');
      void pollStatus();
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/radio`);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'radio:listen', roomId }));
        if (pingTimer) window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'radio:ping' }));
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
            schedulePcmChunk(payload);
            setStatus('live');
          } else if (tag === 0x02) {
            if (!sbRef.current) initWebmFallback();
            const sb = sbRef.current;
            const copy = payload.slice().buffer;
            if (sb && !sb.updating && webmQueueRef.current.length === 0) {
              try {
                sb.appendBuffer(copy);
              } catch {
                webmQueueRef.current.push(copy);
              }
            } else if (webmQueueRef.current.length < 40) {
              webmQueueRef.current.push(copy);
            }
            if (playingRef.current && audioElRef.current?.paused) {
              void audioElRef.current.play().catch(() => {});
            }
            setStatus('live');
          }
          return;
        }
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'radio:pong') return;
          if (msg.type === 'radio:meta') {
            if (msg.stationName) setStationName(msg.stationName);
            if (msg.stationSlogan) setSlogan(msg.stationSlogan);
            if (msg.nowPlaying) setNowPlaying(msg.nowPlaying);
            const prevRate = sampleRateRef.current;
            const prevCh = channelsRef.current;
            const prevFmt = outputFormatRef.current;
            if (typeof msg.sampleRate === 'number' && msg.sampleRate >= 8000) {
              sampleRateRef.current = msg.sampleRate;
            }
            if (msg.channels === 2 || msg.channels === 1) {
              channelsRef.current = msg.channels;
            }
            if (msg.outputFormat === 'mp3' || msg.outputFormat === 'wav') {
              outputFormatRef.current = msg.outputFormat;
              const sr = sampleRateRef.current / 1000;
              const chLbl = channelsRef.current === 2 ? 'Stéréo' : 'Mono';
              setStreamInfoLabel(
                msg.outputFormat === 'mp3'
                  ? `MP3 ${msg.bitrateKbps || 128} kbps · ${sr} kHz · ${chLbl}`
                  : `WAV · ${sr} kHz · ${chLbl}`
              );
            }
            const streamChanged =
              prevRate !== sampleRateRef.current ||
              prevCh !== channelsRef.current ||
              prevFmt !== outputFormatRef.current;
            if (streamChanged && playingRef.current && useNativeStreamRef.current && msg.onAir) {
              startNativeAudio();
            }
            if (typeof msg.listeners === 'number') setListeners(msg.listeners);
            setStatus(msg.onAir ? 'live' : 'offline');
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
        setStatus('offline');
        setLevel(0);
        reconnectTimerRef.current = window.setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      if (nativeAudioRef.current) {
        nativeAudioRef.current.pause();
        nativeAudioRef.current.src = '';
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.src = '';
        audioElRef.current.srcObject = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [roomId]);

  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(
        muted ? 0 : volume,
        audioCtxRef.current.currentTime,
        0.02
      );
    }
    if (nativeAudioRef.current) {
      nativeAudioRef.current.volume = muted ? 0 : volume;
      nativeAudioRef.current.muted = muted;
    }
    if (audioElRef.current) {
      audioElRef.current.volume = muted ? 0 : volume;
      audioElRef.current.muted = muted;
    }
  }, [volume, muted]);

  // Keep OS lock-screen / Media Session metadata & controls synced for background listening
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: nowPlaying || 'Direct 24h/24',
        artist: stationName,
        album: slogan || 'Radio en direct',
      });
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        if (!playingRef.current) togglePlay();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (playingRef.current) togglePlay();
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        if (playingRef.current) togglePlay();
      });
    } catch {
      // Media Session not supported on this browser
    }
  });

  // Auto-recover native audio stream if phone wakes from sleep and connection dropped
  useEffect(() => {
    const onVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        playingRef.current &&
        useNativeStreamRef.current &&
        nativeAudioRef.current &&
        nativeAudioRef.current.paused
      ) {
        startNativeAudio();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  });

  const togglePlay = () => {
    if (playing) {
      playingRef.current = false;
      setPlaying(false);
      if (nativeAudioRef.current) {
        nativeAudioRef.current.pause();
        nativeAudioRef.current.src = '';
      }
      audioElRef.current?.pause();
      if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
        void audioCtxRef.current.suspend().catch(() => {});
      }
    } else {
      playingRef.current = true;
      setPlaying(true);
      setNeedsInteraction(false);
      useNativeStreamRef.current = true;
      setStreamMode('native');
      const ok = startNativeAudio();
      if (!ok) {
        useNativeStreamRef.current = false;
        setStreamMode('ws-fallback');
        const ctx = ensureAudioCtx();
        nextPlayTimeRef.current = ctx.currentTime + 0.18;
        if (audioElRef.current) {
          void audioElRef.current.play().catch(() => {});
        }
      }
    }
  };

  // Animated 14-bar visualizer driven by live audio RMS
  const bars = Array.from({ length: 14 }, (_, idx) => {
    const center = 6.5;
    const shape = 1 - Math.abs(idx - center) / 8;
    const liveH = status === 'live' ? Math.max(12, Math.min(100, Math.round(level * 120 * shape + (playing ? (idx % 3) * 8 : 0)))) : 10;
    return liveH;
  });

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#090B11] via-[#1B1028] to-[#0B1220] p-4 text-white select-none">
      {/* Primary native HTTP audio stream: keeps playing natively when phone locks or goes to sleep */}
      <audio
        ref={nativeAudioRef}
        playsInline
        preload="none"
        onError={() => {
          if (playingRef.current && useNativeStreamRef.current) {
            useNativeStreamRef.current = false;
            setStreamMode('ws-fallback');
            const ctx = ensureAudioCtx();
            nextPlayTimeRef.current = ctx.currentTime + 0.2;
            if (audioElRef.current) {
              void audioElRef.current.play().catch(() => setNeedsInteraction(true));
            }
          }
        }}
        className="hidden"
      />
      <audio ref={audioElRef} playsInline className="hidden" />
      <div className="w-full max-w-md rounded-2xl border border-pink-500/30 bg-[#12141E]/95 p-6 shadow-2xl backdrop-blur-md">
        <div className="flex items-center justify-between">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
              status === 'live'
                ? 'border-pink-500/50 bg-pink-500/20 text-pink-200'
                : status === 'connecting'
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  : 'border-white/15 bg-white/5 text-[#94A3B8]'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${status === 'live' ? 'animate-pulse text-pink-400' : ''}`} />
            {status === 'live' ? 'EN DIRECT 24H/24' : status === 'connecting' ? 'CONNEXION...' : 'HORS ONDE'}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-[#CBD5E1]">
            <Users className="h-3.5 w-3.5 text-pink-400" /> {listeners} auditeur{listeners > 1 ? 's' : ''}
          </span>
        </div>

        <div className="mt-6 flex flex-col items-center text-center">
          <div
            className={`flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-tr from-pink-600 to-violet-600 shadow-xl transition-transform ${
              status === 'live' && playing ? 'scale-105 ring-4 ring-pink-500/30' : ''
            }`}
          >
            <Headphones className="h-11 w-11 text-white" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-white">{stationName}</h1>
          <p className="mt-1 text-xs text-[#94A3B8]">{slogan}</p>

          {/* Live Audio Level Bars */}
          <div className="mt-5 flex h-10 w-full items-end justify-center gap-1.5 rounded-xl border border-white/10 bg-black/30 px-4 py-2">
            {bars.map((hPct, i) => (
              <div
                key={i}
                className="w-2 rounded-full bg-gradient-to-t from-pink-600 to-violet-400 transition-all duration-100"
                style={{ height: `${hPct}%` }}
              />
            ))}
          </div>

          <div className="mt-3 w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-xs">
            <div className="text-[10px] uppercase tracking-wider text-pink-300">
              En cours d’écoute
            </div>
            <div className="mt-0.5 font-semibold text-white">{nowPlaying}</div>
            {streamInfoLabel && (
              <div className="mt-1 font-mono text-[10px] text-pink-200/80">{streamInfoLabel}</div>
            )}
            {status === 'live' && packetCount === 0 && (
              <div className="mt-1 text-[10px] text-amber-300">
                Réception du flux audio en cours…
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={togglePlay}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-lg transition-colors ${
              playing
                ? 'bg-[#E53935] hover:bg-[#DC2626]'
                : 'bg-pink-600 hover:bg-pink-500'
            }`}
          >
            {playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>
              {playing
                ? 'Arrêter l’écoute'
                : needsInteraction
                  ? 'Appuyez ici pour activer le son'
                  : 'Écouter la radio en direct'}
            </span>
          </button>

          <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-white/10"
              aria-label={muted ? 'Activer le son' : 'Couper le son'}
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-amber-300" />
              ) : (
                <Volume2 className="h-4 w-4 text-pink-400" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setVolume(v);
                if (v > 0 && muted) setMuted(false);
              }}
              className="flex-1"
            />
            <span className="w-9 text-right font-mono">
              {muted ? '0%' : `${Math.round(volume * 100)}%`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(window.location.href).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              });
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-2.5 text-xs font-medium text-white hover:bg-white/10"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
            <span>{copied ? 'Lien de la radio copié !' : 'Inviter des amis à écouter'}</span>
          </button>
        </div>

        <p className="mt-4 text-center text-[10px] text-[#94A3B8]">
          {streamMode === 'native'
            ? 'Écoute continue même téléphone verrouillé ou en veille'
            : 'Mode secours actif · Gardez la page ouverte si nécessaire'}
        </p>
        <p className="mt-1 text-center text-[10px] text-[#64748B]">
          Espace auditeur · {stationName}
        </p>
      </div>
    </div>
  );
};
