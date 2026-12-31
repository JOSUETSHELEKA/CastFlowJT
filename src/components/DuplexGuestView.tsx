import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  RTC_CONFIG,
  applyLowLatencyReceiver,
  getDuplexWsUrl,
  getVideoQualityPreset,
  preferHighQualitySdp,
  preferLowLatencyCodec,
  tuneVideoSenderQuality,
} from '../engine/duplexClient';
import { stopStream } from '../engine/mediaManager';

interface DuplexGuestViewProps {
  roomId: string;
  onExit?: () => void;
}

type GuestPhase = 'lobby' | 'connecting' | 'connected' | 'ended' | 'kicked' | 'error';

export const DuplexGuestView: React.FC<DuplexGuestViewProps> = ({
  roomId,
}) => {
  const [phase, setPhase] = useState<GuestPhase>('lobby');
  const [closeHint, setCloseHint] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [hostConnected, setHostConnected] = useState(false);
  const [onAir, setOnAir] = useState(false);
  const [cueText, setCueText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mediaReady, setMediaReady] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const returnVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const returnStreamRef = useRef<MediaStream | null>(null);
  const iceRetriedRef = useRef(false);
  const cueTimerRef = useRef<number | null>(null);
  const guestIdRef = useRef<string>(
    `g-${Math.random().toString(36).slice(2, 10)}`
  );

  const attachLocalStream = useCallback((stream: MediaStream | null) => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
      if (stream) {
        void localVideoRef.current.play().catch(() => {});
      }
    }
  }, []);

  const initLocalMedia = useCallback(
    async (targetFacing: 'user' | 'environment') => {
      try {
        stopStream(localStreamRef.current);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        localStreamRef.current = stream;
        stream.getAudioTracks().forEach((t) => (t.enabled = !audioMuted));
        stream.getVideoTracks().forEach((t) => (t.enabled = !videoMuted));
        attachLocalStream(stream);
        setMediaReady(true);
        setErrorMsg(null);

        // If already connected in a WebRTC call, seamlessly swap the video track
        const pc = pcRef.current;
        if (pc) {
          const newVideoTrack = stream.getVideoTracks()[0];
          const newAudioTrack = stream.getAudioTracks()[0];
          pc.getSenders().forEach((sender) => {
            if (sender.track?.kind === 'video' && newVideoTrack) {
              void sender.replaceTrack(newVideoTrack);
            }
            if (sender.track?.kind === 'audio' && newAudioTrack) {
              void sender.replaceTrack(newAudioTrack);
            }
          });
        }
      } catch {
        setMediaReady(false);
        setErrorMsg(
          'Autorisez l’accès à la caméra et au microphone pour rejoindre ce duplex.'
        );
      }
    },
    [attachLocalStream, audioMuted, videoMuted]
  );

  // Start local preview immediately when opening the invite link
  useEffect(() => {
    void initLocalMedia('user');

    // Quick room availability check
    fetch(`/api/duplex/room/${encodeURIComponent(roomId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { hostConnected?: boolean } | null) => {
        if (data && typeof data.hostConnected === 'boolean') {
          setHostConnected(data.hostConnected);
        }
      })
      .catch(() => {});

    return () => {
      if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current);
      pcRef.current?.close();
      wsRef.current?.close();
      stopStream(localStreamRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  useEffect(() => {
    attachLocalStream(localStreamRef.current);
  }, [phase, attachLocalStream]);

  const sendOffer = useCallback(async (ws: WebSocket) => {
    const stream = localStreamRef.current;
    if (!stream) return;

    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }

    pendingIceRef.current = [];
    iceRetriedRef.current = false;
    returnStreamRef.current = new MediaStream();

    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => {
      if (track.kind === 'video' && 'contentHint' in track) {
        track.contentHint = 'motion';
      }
      pc.addTrack(track, stream);
    });
    preferLowLatencyCodec(pc);

    pc.onicecandidate = (ev) => {
      if (ev.candidate && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'webrtc:ice',
            candidate: ev.candidate,
          })
        );
      }
    };

    pc.ontrack = (ev) => {
      applyLowLatencyReceiver(pc);
      const remoteStream = returnStreamRef.current || new MediaStream();
      returnStreamRef.current = remoteStream;
      for (const old of remoteStream.getTracks()) {
        if (old.kind === ev.track.kind && old.id !== ev.track.id) {
          remoteStream.removeTrack(old);
        }
      }
      if (!remoteStream.getTracks().some((t) => t.id === ev.track.id)) {
        remoteStream.addTrack(ev.track);
      }
      const playReturn = () => {
        const el = returnVideoRef.current;
        if (!el) return;
        if (el.srcObject !== remoteStream) {
          el.srcObject = remoteStream;
        }
        void el.play().catch(() => {});
      };
      ev.track.onunmute = playReturn;
      playReturn();
    };

    pc.oniceconnectionstatechange = () => {
      if (pcRef.current !== pc) return;
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        iceRetriedRef.current = false;
        applyLowLatencyReceiver(pc);
      } else if (pc.iceConnectionState === 'failed' && !iceRetriedRef.current) {
        iceRetriedRef.current = true;
        if (ws.readyState === WebSocket.OPEN) {
          void pc
            .createOffer({ iceRestart: true })
            .then(async (retryOffer) => {
              await pc.setLocalDescription(retryOffer);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'webrtc:offer',
                    sdp: pc.localDescription,
                  })
                );
              }
            })
            .catch(() => {});
        }
      }
    };

    const guestPreset = getVideoQualityPreset('1080p30');
    const offer = await pc.createOffer();
    const tunedSdp = preferHighQualitySdp(offer.sdp, guestPreset.maxBitrateKbps, 128);
    await pc.setLocalDescription({ type: offer.type, sdp: tunedSdp });
    await tuneVideoSenderQuality(pc, guestPreset, 'low-latency');
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'webrtc:offer',
          sdp: pc.localDescription,
        })
      );
    }
  }, []);

  const handleJoin = () => {
    if (!mediaReady) {
      void initLocalMedia(facingMode);
      return;
    }

    setPhase('connecting');
    setErrorMsg(null);

    const ws = new WebSocket(getDuplexWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'guest:join',
          roomId,
          guestId: guestIdRef.current,
          name: displayName.trim() || 'Invité mobile',
          audioMuted,
          videoMuted,
        })
      );
    };

    ws.onmessage = async (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'guest:joined') {
        setPhase('connected');
        await sendOffer(ws);
        return;
      }

      if (type === 'guest:state') {
        const hostUp = Boolean(msg.hostConnected);
        setHostConnected(hostUp);
        const self = msg.self as { onAir?: boolean } | undefined;
        if (self && typeof self.onAir === 'boolean') {
          setOnAir(self.onAir);
        }
        return;
      }

      if (type === 'webrtc:answer' && msg.sdp && pcRef.current) {
        try {
          await pcRef.current.setRemoteDescription(
            new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)
          );
          const queued = pendingIceRef.current;
          pendingIceRef.current = [];
          for (const cand of queued) {
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // ignore stale candidate
            }
          }
          applyLowLatencyReceiver(pcRef.current);
          await tuneVideoSenderQuality(
            pcRef.current,
            getVideoQualityPreset('1080p30'),
            'low-latency'
          );
        } catch {
          // ignore
        }
        return;
      }

      if (type === 'webrtc:ice' && msg.candidate) {
        const candidate = msg.candidate as RTCIceCandidateInit;
        if (!pcRef.current || !pcRef.current.remoteDescription) {
          if (pendingIceRef.current.length < 64) {
            pendingIceRef.current.push(candidate);
          }
          return;
        }
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // ignore
        }
        return;
      }

      if (type === 'director:mute') {
        const nextMuted = Boolean(msg.muted);
        setAudioMuted(nextMuted);
        localStreamRef.current
          ?.getAudioTracks()
          .forEach((t) => (t.enabled = !nextMuted));
        return;
      }

      if (type === 'director:cue' && typeof msg.text === 'string') {
        setCueText(msg.text);
        if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current);
        cueTimerRef.current = window.setTimeout(() => setCueText(null), 9000);
        return;
      }

      if (type === 'director:kicked') {
        pcRef.current?.close();
        ws.close();
        setPhase('kicked');
        return;
      }

      if (type === 'error') {
        setErrorMsg(String(msg.message || 'Erreur de connexion.'));
        setPhase('error');
      }
    };

    ws.onerror = () => {
      setErrorMsg('Impossible de joindre le studio duplex.');
      setPhase('error');
    };
  };

  const toggleMic = () => {
    const next = !audioMuted;
    setAudioMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'guest:media', audioMuted: next })
      );
    }
  };

  const toggleCam = () => {
    const next = !videoMuted;
    setVideoMuted(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'guest:media', videoMuted: next })
      );
    }
  };

  const flipCam = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    void initLocalMedia(next);
  };

  const handleLeave = () => {
    if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current);
    pcRef.current?.close();
    pcRef.current = null;
    wsRef.current?.close();
    wsRef.current = null;
    stopStream(localStreamRef.current);
    localStreamRef.current = null;
    setOnAir(false);
    setCueText(null);
    setMediaReady(false);
    setCloseHint(false);
    setPhase('ended');
  };

  const handleRejoin = () => {
    setCloseHint(false);
    setErrorMsg(null);
    setOnAir(false);
    setCueText(null);
    setPhase('lobby');
    void initLocalMedia(facingMode);
  };

  const handleTryCloseTab = () => {
    try {
      window.close();
    } catch {
      // ignore browser restrictions
    }
    setCloseHint(true);
  };

  if (phase === 'ended' || phase === 'kicked') {
    const wasKicked = phase === 'kicked';
    return (
      <div className="flex h-dvh w-full flex-col items-center justify-center bg-[#0D0F12] p-6 text-center text-[#F1F5F9]">
        <Users className="h-10 w-10 text-[#64748B]" />
        <h1 className="mt-4 font-[Manrope] text-xl font-bold text-white">
          {wasKicked ? 'Session duplex terminée' : 'Vous avez quitté le duplex'}
        </h1>
        <p className="mt-2 max-w-sm text-sm text-[#94A3B8]">
          {wasKicked
            ? 'La régie a mis fin à votre connexion. Vous pouvez rejoindre à nouveau ou fermer cette page.'
            : 'Votre caméra et votre micro sont arrêtés. Vous pouvez rejoindre à nouveau le duplex ou fermer cet onglet.'}
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleRejoin}
            className="min-h-[44px] rounded-lg bg-[#3B82F6] px-6 text-sm font-semibold text-white hover:bg-[#2563EB]"
          >
            Rejoindre à nouveau
          </button>
          <button
            type="button"
            onClick={handleTryCloseTab}
            className="min-h-[44px] rounded-lg border border-[#2C333F] bg-[#161A20] px-6 text-sm font-medium text-[#CBD5E1] hover:text-white"
          >
            Fermer cette page
          </button>
        </div>
        {closeHint && (
          <p className="mt-4 max-w-xs text-xs text-[#94A3B8]">
            Votre navigateur empêche la fermeture automatique : vous pouvez fermer cet onglet manuellement.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col bg-[#0D0F12] text-[#F1F5F9]">
      {/* Compact top bar */}
      <header className="pt-safe flex h-12 shrink-0 items-center justify-between border-b border-[#232830] bg-[#13161B] px-4">
        <span className="font-[Manrope] text-base font-bold text-white">
          JT STUDIO 2026
        </span>

        {phase === 'connected' ? (
          <span
            className={`flex items-center gap-1.5 font-mono text-xs font-semibold ${
              onAir ? 'text-[#F87171]' : 'text-amber-300'
            }`}
          >
            {onAir && (
              <span className="h-2 w-2 rounded-full bg-[#E53935] animate-tally" />
            )}
            <span>{onAir ? 'À L’ANTENNE' : 'EN COULISSES'}</span>
          </span>
        ) : (
          <span className="font-mono text-xs text-[#94A3B8]">
            Duplex · {roomId}
          </span>
        )}
      </header>

      {/* Main Content */}
      {phase === 'lobby' || phase === 'connecting' || phase === 'error' ? (
        <main className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-4 sm:p-6">
          <div className="w-full max-w-md space-y-4">
            <div className="text-center">
              <h1 className="font-[Manrope] text-xl font-bold text-white">
                Rejoindre le duplex en direct
              </h1>
              <p className="mt-1 text-xs text-[#94A3B8]">
                {hostConnected
                  ? 'Le studio est ouvert et prêt à vous recevoir.'
                  : 'En attente de l’ouverture de la régie par le présentateur.'}
              </p>
            </div>

            {/* Camera Preview */}
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#262B34] bg-[#090B0E]">
              <video
                ref={localVideoRef}
                muted
                playsInline
                autoPlay
                className={`h-full w-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                } ${videoMuted ? 'opacity-0' : 'opacity-100'}`}
              />
              {videoMuted && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-[#94A3B8]">
                  Caméra coupée
                </div>
              )}

              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
                    audioMuted
                      ? 'border-[#E53935] bg-[#E53935]/85 text-white'
                      : 'border-white/20 bg-black/55 text-white'
                  }`}
                  aria-label="Micro"
                >
                  {audioMuted ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
                    videoMuted
                      ? 'border-[#E53935] bg-[#E53935]/85 text-white'
                      : 'border-white/20 bg-black/55 text-white'
                  }`}
                  aria-label="Caméra"
                >
                  {videoMuted ? (
                    <CameraOff className="h-4 w-4" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={flipCam}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white backdrop-blur-md"
                  aria-label="Inverser caméra"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-[#E53935]/40 bg-[#1F1214] px-3 py-2 text-xs text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Votre nom affiché à l’antenne
              </label>
              <input
                type="text"
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ex. Marie · Kinshasa"
                className="min-h-[44px] w-full rounded-lg border border-[#2C333F] bg-[#13161B] px-3.5 text-sm text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
              />
            </div>

            <button
              type="button"
              disabled={phase === 'connecting'}
              onClick={handleJoin}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-60"
            >
              <Radio className="h-4 w-4" />
              <span>
                {phase === 'connecting'
                  ? 'Connexion au studio...'
                  : 'Rejoindre le duplex'}
              </span>
            </button>
          </div>
        </main>
      ) : (
        /* CONNECTED LIVE TWO-WAY DUPLEX VIEW */
        <main className="relative flex-1 overflow-hidden bg-black">
          <div
            className={`relative h-full w-full ${
              onAir ? 'ring-4 ring-inset ring-[#E53935]' : ''
            }`}
          >
            {/* Studio Return Feed */}
            <video
              ref={returnVideoRef}
              autoPlay
              playsInline
              className="h-full w-full object-contain"
            />
            {!hostConnected && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0D0F12]/80 text-center p-6">
                <Users className="h-8 w-8 text-[#64748B]" />
                <p className="text-sm font-medium text-white">
                  En attente du retour vidéo du studio
                </p>
                <p className="text-xs text-[#94A3B8]">
                  Dès que le présentateur active sa caméra, vous la verrez ici en direct.
                </p>
              </div>
            )}

            {/* Director Backstage Cue Banner */}
            {cueText && (
              <div className="absolute left-1/2 top-4 z-20 max-w-[90%] -translate-x-1/2 rounded-lg border border-amber-400/50 bg-[#181C22]/95 px-4 py-2.5 text-center shadow-2xl backdrop-blur-md">
                <div className="text-[10px] font-semibold text-amber-300 mb-0.5">
                  Message de la régie
                </div>
                <div className="text-sm font-semibold text-white">
                  {cueText}
                </div>
              </div>
            )}

            {/* Self-view PiP */}
            <div className="absolute bottom-24 right-4 z-10 aspect-video w-32 overflow-hidden rounded-lg border border-white/25 bg-[#090B0E] shadow-xl sm:w-44">
              <video
                ref={localVideoRef}
                muted
                playsInline
                autoPlay
                className={`h-full w-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                } ${videoMuted ? 'opacity-0' : 'opacity-100'}`}
              />
              <span className="absolute bottom-1 left-1.5 text-[10px] font-medium text-white drop-shadow">
                Vous
              </span>
            </div>
          </div>

          {/* Mobile-friendly bottom control bar */}
          <div className="pb-safe absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-[#2C333F] bg-[#13161B]/90 px-4 py-2.5 backdrop-blur-md">
            <button
              type="button"
              onClick={toggleMic}
              className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                audioMuted
                  ? 'border-[#E53935] bg-[#E53935] text-white'
                  : 'border-[#2C333F] bg-[#1A1E24] text-white'
              }`}
              aria-label="Couper ou réactiver le micro"
            >
              {audioMuted ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleCam}
              className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                videoMuted
                  ? 'border-[#E53935] bg-[#E53935] text-white'
                  : 'border-[#2C333F] bg-[#1A1E24] text-white'
              }`}
              aria-label="Couper ou réactiver la caméra"
            >
              {videoMuted ? (
                <CameraOff className="h-5 w-5" />
              ) : (
                <Camera className="h-5 w-5" />
              )}
            </button>
            <button
              type="button"
              onClick={flipCam}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-[#2C333F] bg-[#1A1E24] text-white"
              aria-label="Changer caméra avant / arrière"
            >
              <RefreshCw className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleLeave}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E53935] text-white hover:bg-[#DC2626]"
              aria-label="Quitter le duplex"
            >
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </main>
      )}
    </div>
  );
};
