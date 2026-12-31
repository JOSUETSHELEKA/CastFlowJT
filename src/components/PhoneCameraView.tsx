import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  BatteryLow,
  Camera,
  CameraOff,
  Check,
  FlipHorizontal2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Smartphone,
  Wifi,
  X,
  Zap,
  ZapOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  StatsPrevSample,
  VIDEO_QUALITY_PRESETS,
  applyLowLatencyReceiver,
  getDuplexWsUrl,
  getRtcConfig,
  getVideoQualityPreset,
  preferHighQualitySdp,
  preferLowLatencyCodec,
  samplePeerTelemetry,
  tuneVideoSenderQuality,
} from '../engine/duplexClient';
import { stopStream } from '../engine/mediaManager';
import {
  IntercomMessage,
  PeerTelemetry,
  TallyState,
  VideoQualityId,
} from '../types/studio';

interface PhoneCameraViewProps {
  roomId: string;
  onExit?: () => void;
}

type CamPhase = 'lobby' | 'connecting' | 'connected' | 'ended' | 'kicked' | 'error';
type LatencyMode = 'low-latency' | 'sharpness';

const CAM_NAME_STORAGE_KEY = 'castflow-phone-cam-name';
const CAM_QUALITY_STORAGE_KEY = 'castflow-phone-cam-quality';
const CAM_ID_STORAGE_KEY = 'castflow-phone-cam-id';

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const PhoneCameraView: React.FC<PhoneCameraViewProps> = ({
  roomId,
}) => {
  const [phase, setPhase] = useState<CamPhase>('lobby');
  const [closeHint, setCloseHint] = useState(false);
  const [camName, setCamName] = useState<string>(() => {
    try {
      return localStorage.getItem(CAM_NAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    'environment'
  );
  const [qualityId, setQualityId] = useState<VideoQualityId>(() => {
    try {
      const saved = localStorage.getItem(CAM_QUALITY_STORAGE_KEY) as VideoQualityId | null;
      if (saved && VIDEO_QUALITY_PRESETS.some((p) => p.id === saved)) return saved;
    } catch {
      // ignore
    }
    return '1080p30';
  });
  const [latencyMode, setLatencyMode] = useState<LatencyMode>('low-latency');
  const [showQualityPanel, setShowQualityPanel] = useState(false);

  // Zoom state (native hardware zoom when available, seamless digital crop otherwise)
  const [hwZoomSupported, setHwZoomSupported] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number }>({
    min: 1,
    max: 4,
    step: 0.1,
  });
  const [zoom, setZoom] = useState(1);

  const [mirror, setMirror] = useState(false);
  // Muted by default so multiple phones in the same room never cause echo/larsen
  const [audioMuted, setAudioMuted] = useState(true);
  const [videoMuted, setVideoMuted] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hostConnected, setHostConnected] = useState(false);
  const [tally, setTally] = useState<TallyState>('standby');
  const [telemetry, setTelemetry] = useState<PeerTelemetry | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mediaReady, setMediaReady] = useState(false);
  const [cueText, setCueText] = useState<string | null>(null);

  const [reconnecting, setReconnecting] = useState(false);
  const [uptimeSec, setUptimeSec] = useState(0);
  const [connectedSinceMs, setConnectedSinceMs] = useState<number | null>(null);

  // Battery telemetry (reported to studio control room)
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null);
  const [batteryCharging, setBatteryCharging] = useState<boolean | null>(null);

  // Private two-way off-air intercom chat with the régie
  const [intercomOpen, setIntercomOpen] = useState(false);
  const [intercomMessages, setIntercomMessages] = useState<IntercomMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [chatDraft, setChatDraft] = useState('');
  const intercomScrollRef = useRef<HTMLDivElement | null>(null);
  const intercomOpenRef = useRef(false);
  intercomOpenRef.current = intercomOpen;
  const applyZoomRef = useRef<((z: number, fromRemote?: boolean) => Promise<void>) | null>(null);
  const batteryRef = useRef<{ level: number | null; charging: boolean | null }>({
    level: null,
    charging: null,
  });

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const prevStatsRef = useRef<StatsPrevSample | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const cueTimerRef = useRef<number | null>(null);
  const zoomEmitTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const iceRestartTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const intentionalCloseRef = useRef(false);
  const connectFnRef = useRef<(() => void) | null>(null);
  const sendOfferRef = useRef<((ws: WebSocket) => Promise<void>) | null>(null);
  const prevTallyRef = useRef<TallyState>('standby');
  const pinchStartRef = useRef<{ dist: number; startZoom: number } | null>(null);
  const camIdRef = useRef<string>(
    (() => {
      try {
        const saved = sessionStorage.getItem(CAM_ID_STORAGE_KEY);
        if (saved && /^cam-[a-z0-9]{6,16}$/i.test(saved)) return saved;
        const fresh = `cam-${Math.random().toString(36).slice(2, 10)}`;
        sessionStorage.setItem(CAM_ID_STORAGE_KEY, fresh);
        return fresh;
      } catch {
        return `cam-${Math.random().toString(36).slice(2, 10)}`;
      }
    })()
  );

  const activePreset = getVideoQualityPreset(qualityId);

  // Trigger gentle vibration feedback whenever the studio switches this camera LIVE (green)
  useEffect(() => {
    if (tally === 'live' && prevTallyRef.current !== 'live') {
      try {
        navigator.vibrate?.([120, 60, 120]);
      } catch {
        // ignore unsupported vibration API
      }
    }
    prevTallyRef.current = tally;
  }, [tally]);

  // Keep phone screen awake indefinitely while acting as a studio camera
  useEffect(() => {
    let active = true;
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && phase === 'connected') {
          const lock = await navigator.wakeLock.request('screen');
          if (!active) {
            void lock.release();
            return;
          }
          wakeLockRef.current = lock;
          lock.addEventListener('release', () => {
            if (active && document.visibilityState === 'visible') {
              void requestWakeLock();
            }
          });
        }
      } catch {
        // ignore wakeLock denial
      }
    };
    void requestWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && phase === 'connected') {
        void requestWakeLock();
        // Recover camera video track automatically if the phone paused/killed it while locked
        const vTrack = localStreamRef.current?.getVideoTracks()[0];
        if (!vTrack || vTrack.readyState === 'ended') {
          void initCamera(facingMode, qualityId, latencyMode);
        }
        // Reconnect signaling immediately if dropped while in background
        if (
          !intentionalCloseRef.current &&
          (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED)
        ) {
          connectFnRef.current?.();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      void wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [phase, facingMode, qualityId, latencyMode]);

  // Continuous uptime counter (no maximum duration limit)
  useEffect(() => {
    if (!connectedSinceMs || phase !== 'connected') {
      setUptimeSec(0);
      return;
    }
    const tick = () =>
      setUptimeSec(Math.max(0, Math.floor((Date.now() - connectedSinceMs) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [connectedSinceMs, phase]);

  // Poll live WebRTC transmission metrics (LAN vs WAN, RTT, bitrate, FPS)
  useEffect(() => {
    if (phase !== 'connected') {
      setTelemetry(null);
      prevStatsRef.current = null;
      return;
    }
    const timer = window.setInterval(() => {
      const pc = pcRef.current;
      if (!pc || pc.connectionState !== 'connected') return;
      void samplePeerTelemetry(pc, 'outbound', prevStatsRef.current).then(
        ({ telemetry: nextTel, sample }) => {
          if (sample) prevStatsRef.current = sample;
          setTelemetry(nextTel);
        }
      );
    }, 2000);
    return () => window.clearInterval(timer);
  }, [phase]);

  // Monitor phone battery level & charging state and report it to the studio régie
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    type BatteryLike = {
      level: number;
      charging: boolean;
      addEventListener: (ev: string, fn: () => void) => void;
      removeEventListener: (ev: string, fn: () => void) => void;
    };
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
    if (typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((bat) => {
          const pushBattery = () => {
            const pct = Math.max(0, Math.min(100, Math.round(bat.level * 100)));
            const chg = Boolean(bat.charging);
            batteryRef.current = { level: pct, charging: chg };
            setBatteryLevel(pct);
            setBatteryCharging(chg);
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'guest:media',
                  batteryLevel: pct,
                  batteryCharging: chg,
                })
              );
            }
          };
          pushBattery();
          bat.addEventListener('levelchange', pushBattery);
          bat.addEventListener('chargingchange', pushBattery);
          const interval = window.setInterval(pushBattery, 30000);
          cleanup = () => {
            bat.removeEventListener('levelchange', pushBattery);
            bat.removeEventListener('chargingchange', pushBattery);
            window.clearInterval(interval);
          };
        })
        .catch(() => {});
    }
    return () => {
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    if (intercomOpen && intercomScrollRef.current) {
      intercomScrollRef.current.scrollTop = intercomScrollRef.current.scrollHeight;
    }
  }, [intercomOpen, intercomMessages.length]);

  const attachLocalStream = useCallback((stream: MediaStream | null) => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
      if (stream) {
        void localVideoRef.current.play().catch(() => {});
      }
    }
  }, []);

  const inspectCapabilities = useCallback((stream: MediaStream) => {
    const track = stream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') {
      setTorchSupported(false);
      setTorchOn(false);
      setHwZoomSupported(false);
      setZoomRange({ min: 1, max: 4, step: 0.1 });
      return;
    }
    const caps = track.getCapabilities() as MediaTrackCapabilities & {
      torch?: boolean;
      zoom?: { min?: number; max?: number; step?: number };
    };
    setTorchSupported(Boolean(caps.torch));
    if (!caps.torch) setTorchOn(false);

    if (
      caps.zoom &&
      typeof caps.zoom.min === 'number' &&
      typeof caps.zoom.max === 'number' &&
      caps.zoom.max > caps.zoom.min
    ) {
      setHwZoomSupported(true);
      const zMin = caps.zoom.min;
      const zMax = Math.min(8, caps.zoom.max);
      setZoomRange({
        min: zMin,
        max: zMax,
        step: caps.zoom.step && caps.zoom.step > 0 ? caps.zoom.step : 0.1,
      });
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'guest:media',
            zoomMin: zMin,
            zoomMax: zMax,
            zoomHw: true,
          })
        );
      }
    } else {
      setHwZoomSupported(false);
      setZoomRange({ min: 1, max: 4, step: 0.1 });
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'guest:media',
            zoomMin: 1,
            zoomMax: 4,
            zoomHw: false,
          })
        );
      }
    }
  }, []);

  const emitZoomMetadata = useCallback((nextZoom: number, isHardware: boolean) => {
    if (zoomEmitTimerRef.current) window.clearTimeout(zoomEmitTimerRef.current);
    zoomEmitTimerRef.current = window.setTimeout(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'guest:media',
            zoom: Number(nextZoom.toFixed(2)),
            zoomHw: isHardware,
          })
        );
      }
    }, 60);
  }, []);

  const applyZoom = useCallback(
    async (rawNext: number) => {
      const clamped = Math.max(
        zoomRange.min,
        Math.min(zoomRange.max, Number(rawNext.toFixed(2)))
      );
      setZoom(clamped);

      const track = localStreamRef.current?.getVideoTracks()[0];
      if (track && hwZoomSupported) {
        try {
          await track.applyConstraints({
            advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
          });
          emitZoomMetadata(clamped, true);
          return;
        } catch {
          setHwZoomSupported(false);
        }
      }
      // Seamless digital crop fallback synced to studio compositor
      emitZoomMetadata(clamped, false);
    },
    [emitZoomMetadata, hwZoomSupported, zoomRange.max, zoomRange.min]
  );

  applyZoomRef.current = applyZoom;

  const initCamera = useCallback(
    async (
      targetFacing: 'environment' | 'user',
      targetQuality: VideoQualityId,
      targetLatency: LatencyMode
    ) => {
      const preset = getVideoQualityPreset(targetQuality);
      try {
        stopStream(localStreamRef.current);

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: preset.width },
            height: { ideal: preset.height },
            frameRate: { ideal: preset.fps, max: preset.fps },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
            sampleRate: 48000,
          },
        });

        const vTrack = stream.getVideoTracks()[0];
        if (vTrack && 'contentHint' in vTrack) {
          vTrack.contentHint =
            targetLatency === 'low-latency' ? 'motion' : 'detail';
        }

        localStreamRef.current = stream;
        stream.getAudioTracks().forEach((t) => (t.enabled = !audioMuted));
        stream.getVideoTracks().forEach((t) => (t.enabled = !videoMuted));
        attachLocalStream(stream);
        inspectCapabilities(stream);
        setZoom(1);
        setMediaReady(true);
        setErrorMsg(null);

        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'guest:media',
              qualityLabel: preset.label,
              zoom: 1,
            })
          );
        }

        // Hot-swap tracks seamlessly if already streaming to studio
        const pc = pcRef.current;
        if (pc) {
          const newV = stream.getVideoTracks()[0];
          const newA = stream.getAudioTracks()[0];
          const swaps: Array<Promise<void>> = [];
          pc.getSenders().forEach((sender) => {
            if (sender.track?.kind === 'video' && newV) {
              swaps.push(sender.replaceTrack(newV));
            }
            if (sender.track?.kind === 'audio' && newA) {
              swaps.push(sender.replaceTrack(newA));
            }
          });
          await Promise.allSettled(swaps);
          await tuneVideoSenderQuality(pc, preset, targetLatency);
        }
      } catch {
        // Fallback gently if 4K or 60fps is rejected by the camera hardware
        if (targetQuality === '2160p30' || targetQuality === '1080p60') {
          setQualityId('1080p30');
          void initCamera(targetFacing, '1080p30', targetLatency);
          return;
        }
        setMediaReady(false);
        setErrorMsg(
          'Autorisez l’accès à la caméra pour utiliser ce téléphone comme webcam sans fil.'
        );
      }
    },
    [attachLocalStream, audioMuted, inspectCapabilities, videoMuted]
  );

  // Start camera preview immediately on mount
  useEffect(() => {
    void initCamera('environment', qualityId, latencyMode);

    fetch(`/api/duplex/room/${encodeURIComponent(roomId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { hostConnected?: boolean } | null) => {
        if (data && typeof data.hostConnected === 'boolean') {
          setHostConnected(data.hostConnected);
        }
      })
      .catch(() => {});

    return () => {
      intentionalCloseRef.current = true;
      if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current);
      if (zoomEmitTimerRef.current) window.clearTimeout(zoomEmitTimerRef.current);
      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (iceRestartTimerRef.current) window.clearTimeout(iceRestartTimerRef.current);
      pcRef.current?.close();
      wsRef.current?.close();
      stopStream(localStreamRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  useEffect(() => {
    attachLocalStream(localStreamRef.current);
  }, [phase, attachLocalStream]);

  const sendOffer = useCallback(
    async (ws: WebSocket) => {
      const stream = localStreamRef.current;
      if (!stream) return;

      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }

      pendingIceRef.current = [];
      const pc = new RTCPeerConnection(getRtcConfig());
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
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

      // Automatic WebRTC recovery if Wi-Fi/4G blips during a long session
      pc.onconnectionstatechange = () => {
        if (intentionalCloseRef.current || pcRef.current !== pc) return;
        if (pc.connectionState === 'connected') {
          if (iceRestartTimerRef.current) {
            window.clearTimeout(iceRestartTimerRef.current);
            iceRestartTimerRef.current = null;
          }
          setReconnecting(false);
        } else if (pc.connectionState === 'failed') {
          setReconnecting(true);
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            void sendOfferRef.current?.(wsRef.current);
          }
        } else if (pc.connectionState === 'disconnected') {
          if (iceRestartTimerRef.current) window.clearTimeout(iceRestartTimerRef.current);
          iceRestartTimerRef.current = window.setTimeout(() => {
            if (
              !intentionalCloseRef.current &&
              pcRef.current === pc &&
              (pc.connectionState === 'disconnected' ||
                pc.connectionState === 'failed')
            ) {
              setReconnecting(true);
              if (wsRef.current?.readyState === WebSocket.OPEN) {
                void sendOfferRef.current?.(wsRef.current);
              }
            }
          }, 3500);
        }
      };

      const preset = getVideoQualityPreset(qualityId);
      const offer = await pc.createOffer();
      const tunedSdp = preferHighQualitySdp(offer.sdp, preset.maxBitrateKbps, 128);
      await pc.setLocalDescription({ type: offer.type, sdp: tunedSdp });
      await tuneVideoSenderQuality(pc, preset, latencyMode);

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'webrtc:offer',
            sdp: pc.localDescription,
          })
        );
      }
    },
    [latencyMode, qualityId]
  );

  sendOfferRef.current = sendOffer;

  const openSignalingSocket = useCallback(
    (isRetry = false) => {
      if (intentionalCloseRef.current) return;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }

      const label = camName.trim() || 'Caméra mobile';
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }

      if (isRetry) {
        setReconnecting(true);
      } else {
        setPhase('connecting');
      }
      setErrorMsg(null);

      const ws = new WebSocket(getDuplexWsUrl());
      wsRef.current = ws;

      const scheduleReconnect = () => {
        if (intentionalCloseRef.current) return;
        setReconnecting(true);
        setHostConnected(false);
        const delayMs = Math.min(
          5000,
          1500 + reconnectAttemptsRef.current * 700
        );
        reconnectAttemptsRef.current += 1;
        if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = window.setTimeout(() => {
          openSignalingSocket(true);
        }, delayMs);
      };

      ws.onopen = () => {
        if (intentionalCloseRef.current) {
          ws.close();
          return;
        }
        reconnectAttemptsRef.current = 0;
        const slotParam =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('slot') || ''
            : '';
        ws.send(
          JSON.stringify({
            type: 'guest:join',
            roomId,
            guestId: camIdRef.current,
            inviteToken: slotParam || undefined,
            role: 'camera',
            name: label,
            audioMuted,
            videoMuted,
            zoom: zoom,
            zoomMin: zoomRange.min,
            zoomMax: zoomRange.max,
            zoomHw: hwZoomSupported,
            batteryLevel: batteryRef.current.level,
            batteryCharging: batteryRef.current.charging,
            qualityLabel: activePreset.label,
          })
        );
        // Application-level keepalive every 15s for indefinite duration
        if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 15000);
      };

      ws.onmessage = async (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(msg.type || '');
        if (type === 'pong') return;

        if (type === 'guest:joined') {
          setPhase('connected');
          setReconnecting(false);
          setConnectedSinceMs((prev) => prev || Date.now());
          await sendOfferRef.current?.(ws);
          return;
        }

        if (type === 'guest:state') {
          setHostConnected(Boolean(msg.hostConnected));
          const self = msg.self as { tally?: TallyState; onAir?: boolean } | undefined;
          if (self) {
            const nextTally: TallyState =
              self.tally === 'live' || self.tally === 'preview'
                ? self.tally
                : self.onAir
                  ? 'live'
                  : 'standby';
            setTally(nextTally);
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
            await tuneVideoSenderQuality(pcRef.current, activePreset, latencyMode);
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
          cueTimerRef.current = window.setTimeout(() => setCueText(null), 8000);
          return;
        }

        if (type === 'director:zoom' && typeof msg.zoom === 'number') {
          void applyZoomRef.current?.(msg.zoom, true);
          return;
        }

        if (type === 'intercom:history' && Array.isArray(msg.messages)) {
          const hist = msg.messages as IntercomMessage[];
          setIntercomMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev];
            for (const m of hist) {
              if (!seen.has(m.id)) merged.push(m);
            }
            return merged.slice(-100);
          });
          return;
        }

        if (type === 'intercom:message' && msg.message && typeof msg.message === 'object') {
          const incoming = msg.message as IntercomMessage;
          setIntercomMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev.slice(-99), incoming];
          });
          if (incoming.sender === 'studio' && !intercomOpenRef.current) {
            setUnreadCount((c) => c + 1);
            setCueText(incoming.text);
            if (cueTimerRef.current) window.clearTimeout(cueTimerRef.current);
            cueTimerRef.current = window.setTimeout(() => setCueText(null), 6000);
            try {
              navigator.vibrate?.([80, 40, 80]);
            } catch {
              // ignore
            }
          }
          return;
        }

        if (type === 'director:kicked') {
          intentionalCloseRef.current = true;
          if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
          if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
          pcRef.current?.close();
          ws.close();
          setPhase('kicked');
          return;
        }

        if (type === 'error') {
          setErrorMsg(String(msg.message || 'Erreur de connexion caméra.'));
        }
      };

      ws.onclose = () => {
        if (pingTimerRef.current) {
          window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        scheduleReconnect();
      };

      ws.onerror = () => {
        if (wsRef.current === ws && !intentionalCloseRef.current) {
          setReconnecting(true);
        }
      };
    },
    [
      activePreset,
      audioMuted,
      camName,
      hwZoomSupported,
      latencyMode,
      roomId,
      videoMuted,
      zoom,
    ]
  );

  connectFnRef.current = () => openSignalingSocket(true);

  const handleConnect = () => {
    if (!mediaReady) {
      void initCamera(facingMode, qualityId, latencyMode);
      return;
    }

    const label = camName.trim() || 'Caméra mobile';
    try {
      localStorage.setItem(CAM_NAME_STORAGE_KEY, label);
    } catch {
      // ignore
    }

    intentionalCloseRef.current = false;
    reconnectAttemptsRef.current = 0;
    openSignalingSocket(false);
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

  const toggleVideo = () => {
    const next = !videoMuted;
    setVideoMuted(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'guest:media', videoMuted: next })
      );
    }
  };

  const flipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    setMirror(next === 'user');
    setTorchOn(false);
    void initCamera(next, qualityId, latencyMode);
  };

  const handleSelectQuality = (nextId: VideoQualityId) => {
    setQualityId(nextId);
    try {
      localStorage.setItem(CAM_QUALITY_STORAGE_KEY, nextId);
    } catch {
      // ignore
    }
    void initCamera(facingMode, nextId, latencyMode);
  };

  const handleSelectLatencyMode = (nextMode: LatencyMode) => {
    setLatencyMode(nextMode);
    if (pcRef.current) {
      void tuneVideoSenderQuality(pcRef.current, activePreset, nextMode);
    }
  };

  const toggleTorch = async () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  // Two-finger pinch-to-zoom on viewfinder
  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { dist: Math.hypot(dx, dy), startZoom: zoom };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const ratio = Math.hypot(dx, dy) / Math.max(1, pinchStartRef.current.dist);
      void applyZoom(pinchStartRef.current.startZoom * ratio);
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
  };

  const handleLeave = () => {
    intentionalCloseRef.current = true;
    if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    if (iceRestartTimerRef.current) window.clearTimeout(iceRestartTimerRef.current);
    pcRef.current?.close();
    pcRef.current = null;
    wsRef.current?.close();
    wsRef.current = null;
    stopStream(localStreamRef.current);
    localStreamRef.current = null;
    setTally('standby');
    setConnectedSinceMs(null);
    setReconnecting(false);
    setMediaReady(false);
    setCloseHint(false);
    setPhase('ended');
  };

  const handleRestartCamera = () => {
    intentionalCloseRef.current = false;
    reconnectAttemptsRef.current = 0;
    setCloseHint(false);
    setErrorMsg(null);
    setPhase('lobby');
    void initCamera(facingMode, qualityId, latencyMode);
  };

  const handleTryCloseTab = () => {
    try {
      window.close();
    } catch {
      // ignore browser restrictions
    }
    setCloseHint(true);
  };

  const videoTransformStyle: React.CSSProperties | undefined =
    !hwZoomSupported && zoom > 1
      ? {
          transform: `${mirror ? 'scaleX(-1) ' : ''}scale(${zoom})`,
          transformOrigin: 'center center',
        }
      : mirror
        ? { transform: 'scaleX(-1)' }
        : undefined;

  const zoomPresets = [1, 1.5, 2, 3].filter((z) => z <= zoomRange.max + 0.05);

  if (phase === 'ended' || phase === 'kicked') {
    const wasKicked = phase === 'kicked';
    return (
      <div className="flex h-dvh w-full flex-col items-center justify-center bg-[#0D0F12] p-6 text-center text-[#F1F5F9]">
        <Smartphone className="h-10 w-10 text-[#64748B]" />
        <h1 className="mt-4 font-[Manrope] text-xl font-bold text-white">
          {wasKicked
            ? 'Caméra déconnectée du studio'
            : 'Session caméra terminée'}
        </h1>
        <p className="mt-2 max-w-sm text-sm text-[#94A3B8]">
          {wasKicked
            ? 'La régie a retiré ce téléphone des caméras connectées. Vous pouvez vous reconnecter ou fermer cette page.'
            : 'La caméra et le micro de votre téléphone sont arrêtés. Vous pouvez réutiliser la caméra ou fermer cet onglet.'}
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleRestartCamera}
            className="min-h-[44px] rounded-lg bg-[#16A34A] px-6 text-sm font-semibold text-white hover:bg-[#15803D]"
          >
            {wasKicked ? 'Reconnecter la caméra' : 'Réutiliser la caméra'}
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

  const isLiveTally = phase === 'connected' && tally === 'live';
  const isPreviewTally = phase === 'connected' && tally === 'preview';

  const modeBadgeLabel =
    telemetry?.mode === 'lan'
      ? 'LAN direct'
      : telemetry?.mode === 'relay'
        ? 'Relais'
        : telemetry?.mode === 'wan'
          ? 'P2P'
          : '';

  return (
    <div
      className={`flex h-dvh w-full flex-col bg-[#05070A] text-[#F1F5F9] transition-shadow duration-300 ${
        isLiveTally ? 'ring-[6px] ring-inset ring-[#22C55E]' : ''
      }`}
    >
      {/* Top Bar */}
      <header className="pt-safe flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#1E242E] bg-[#0D0F12]/95 px-3 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
          <Smartphone className="h-4 w-4 text-[#22C55E] shrink-0" />
          <span className="font-[Manrope] text-sm font-bold text-white truncate">
            JT STUDIO 2026 Cam
          </span>
          {telemetry?.mode === 'lan' && (
            <span className="flex items-center gap-1 rounded border border-[#22C55E]/50 bg-[#0F2417] px-1.5 py-0.5 text-[10px] font-semibold text-[#4ADE80] shrink-0">
              <Wifi className="h-3 w-3" />
              LAN
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowQualityPanel((v) => !v)}
          className={`flex min-h-[30px] items-center gap-1.5 rounded border px-2.5 font-mono text-[11px] font-medium transition-colors ${
            showQualityPanel
              ? 'border-[#3B82F6] bg-[#1E3A8A]/40 text-white'
              : 'border-[#2C333F] bg-[#161A22] text-[#CBD5E1]'
          }`}
          title="Régler la qualité vidéo et la latence"
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>{activePreset.shortLabel}</span>
          {activePreset.fps === 60 && (
            <span className="text-[#4ADE80]">60</span>
          )}
        </button>
      </header>

      {/* Quality & Latency Settings Sheet */}
      {showQualityPanel && (
        <div className="border-b border-[#262B34] bg-[#0F1319] px-4 py-3 text-xs shadow-xl z-30">
          <div className="mx-auto max-w-lg space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">
                Qualité vidéo & transmission
              </span>
              <button
                type="button"
                onClick={() => setShowQualityPanel(false)}
                className="flex h-7 w-7 items-center justify-center rounded text-[#94A3B8] hover:bg-[#1E242E] hover:text-white"
                aria-label="Fermer les réglages vidéo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {VIDEO_QUALITY_PRESETS.map((preset) => {
                const selected = preset.id === qualityId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectQuality(preset.id)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? 'border-[#22C55E] bg-[#0F2417] text-white'
                        : 'border-[#262B34] bg-[#161A22] text-[#CBD5E1] hover:border-[#3B82F6]/60'
                    }`}
                  >
                    <div className="font-mono text-[11px] font-bold">
                      {preset.label}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#94A3B8]">
                      {(preset.maxBitrateKbps / 1000).toFixed(1)} Mb/s · {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSelectLatencyMode('low-latency')}
                className={`flex-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  latencyMode === 'low-latency'
                    ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD]'
                    : 'border-[#262B34] bg-[#161A22] text-[#94A3B8]'
                }`}
              >
                Latence minimale (LAN)
              </button>
              <button
                type="button"
                onClick={() => handleSelectLatencyMode('sharpness')}
                className={`flex-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  latencyMode === 'sharpness'
                    ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD]'
                    : 'border-[#262B34] bg-[#161A22] text-[#94A3B8]'
                }`}
              >
                Netteté maximale
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LOBBY: Name & Connect */}
      {phase !== 'connected' ? (
        <main className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-4 sm:p-6">
          <div className="w-full max-w-md space-y-4">
            <div className="text-center">
              <h1 className="font-[Manrope] text-xl font-bold text-white">
                Caméra mobile sans fil
              </h1>
              <p className="mt-1 text-xs text-[#94A3B8]">
                {hostConnected
                  ? 'Studio JT STUDIO 2026 prêt — aucun compte ni e-mail requis, durée illimitée.'
                  : 'En attente du studio JT STUDIO 2026 — aucun compte ni e-mail requis.'}
              </p>
            </div>

            <div
              className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#262B34] bg-black touch-none"
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              <video
                ref={localVideoRef}
                muted
                playsInline
                autoPlay
                disableRemotePlayback
                style={videoTransformStyle}
                className={`h-full w-full object-cover transition-transform duration-75 ${
                  videoMuted ? 'opacity-0' : 'opacity-100'
                }`}
              />
              {videoMuted && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-[#94A3B8]">
                  Caméra en pause
                </div>
              )}

              {/* Quick Zoom badge */}
              <div className="absolute right-2.5 top-2.5 rounded-md bg-black/65 px-2 py-0.5 font-mono text-[11px] font-semibold text-white backdrop-blur-sm">
                {zoom.toFixed(1)}×
              </div>

              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2">
                <button
                  type="button"
                  onClick={flipCamera}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-md"
                  aria-label="Inverser caméra"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMirror((m) => !m)}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md ${
                    mirror
                      ? 'border-[#3B82F6] bg-[#3B82F6]/80 text-white'
                      : 'border-white/20 bg-black/60 text-white'
                  }`}
                  aria-label="Effet miroir"
                >
                  <FlipHorizontal2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md ${
                    audioMuted
                      ? 'border-[#E53935] bg-[#E53935]/80 text-white'
                      : 'border-white/20 bg-black/60 text-white'
                  }`}
                  aria-label="Micro"
                >
                  {audioMuted ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Compact lobby zoom slider */}
            <div className="flex items-center gap-2 rounded-lg border border-[#232830] bg-[#13161B] px-3 py-2">
              <ZoomOut className="h-4 w-4 text-[#94A3B8] shrink-0" />
              <input
                type="range"
                min={zoomRange.min}
                max={zoomRange.max}
                step={zoomRange.step}
                value={zoom}
                onChange={(e) => void applyZoom(parseFloat(e.target.value))}
                className="studio-slider studio-slider-accent flex-1"
                aria-label="Zoom caméra"
              />
              <ZoomIn className="h-4 w-4 text-[#94A3B8] shrink-0" />
              <span className="w-10 text-right font-mono text-[11px] font-semibold text-white">
                {zoom.toFixed(1)}×
              </span>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-[#E53935]/40 bg-[#1F1214] px-3 py-2 text-xs text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Nom de cette caméra
              </label>
              <input
                type="text"
                maxLength={32}
                value={camName}
                onChange={(e) => setCamName(e.target.value)}
                placeholder="Ex. Caméra 2 · Plan large"
                className="min-h-[44px] w-full rounded-lg border border-[#2C333F] bg-[#13161B] px-3.5 text-sm text-white placeholder:text-[#64748B] outline-none focus:border-[#22C55E]"
              />
            </div>

            <button
              type="button"
              disabled={phase === 'connecting'}
              onClick={handleConnect}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#16A34A] text-sm font-semibold text-white transition-colors hover:bg-[#15803D] disabled:opacity-60"
            >
              <Radio className="h-4 w-4" />
              <span>
                {phase === 'connecting'
                  ? 'Connexion au studio...'
                  : 'Connecter cette caméra'}
              </span>
            </button>
          </div>
        </main>
      ) : (
        /* CONNECTED LIVE COMPANION WEBCAM VIEW WITH GREEN TALLY SIGNAL BUTTON & ZOOM */
        <main
          className="relative flex-1 overflow-hidden bg-black touch-none"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <video
            ref={localVideoRef}
            muted
            playsInline
            autoPlay
            disableRemotePlayback
            style={videoTransformStyle}
            className={`h-full w-full object-cover transition-transform duration-75 ${
              videoMuted ? 'opacity-10' : 'opacity-100'
            }`}
          />

          {/* Signature Top-Center GREEN LIVE TALLY BUTTON */}
          <div className="absolute left-1/2 top-4 z-20 -translate-x-1/2">
            {isLiveTally ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-[52px] items-center gap-2.5 rounded-full border-2 border-[#86EFAC] bg-[#16A34A] px-6 text-white shadow-[0_0_32px_rgba(34,197,94,0.85)]"
              >
                <span className="h-3.5 w-3.5 rounded-full bg-white animate-pulse" />
                <span className="font-[Manrope] text-base font-extrabold tracking-wide whitespace-nowrap">
                  EN DIRECT
                </span>
                <Check className="h-4 w-4 stroke-[3]" />
              </div>
            ) : isPreviewTally ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-[42px] items-center gap-2 rounded-full border border-[#60A5FA]/70 bg-[#1E3A8A]/85 px-5 text-xs font-bold tracking-wide text-[#DBEAFE] backdrop-blur-md"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#60A5FA]" />
                <span className="whitespace-nowrap">EN APERÇU · PRÊTE</span>
              </div>
            ) : (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-[40px] items-center gap-2 rounded-full border border-white/20 bg-black/65 px-4 text-xs font-semibold text-[#E2E8F0] backdrop-blur-md"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    reconnecting || !hostConnected
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-[#94A3B8]'
                  }`}
                />
                <span className="whitespace-nowrap">
                  {reconnecting
                    ? 'RECONNEXION AUTO...'
                    : hostConnected
                      ? 'CONNECTÉE · EN VEILLE'
                      : 'EN ATTENTE DU STUDIO'}
                </span>
              </div>
            )}
          </div>

          {/* Real-time Telemetry Strip (Duration ∞ / LAN / RTT / Resolution / FPS / Bitrate) */}
          <div className="pointer-events-none absolute left-3 top-[68px] z-20 flex flex-wrap items-center gap-1.5 rounded-md border border-white/10 bg-black/60 px-2 py-1 font-mono text-[10px] text-[#E2E8F0] backdrop-blur-sm">
            <span className="text-[#86EFAC] tabular-nums">
              {formatUptime(uptimeSec)} · ∞
            </span>
            {modeBadgeLabel && (
              <span
                className={
                  telemetry?.mode === 'lan'
                    ? 'font-bold text-[#4ADE80]'
                    : telemetry?.mode === 'relay'
                      ? 'text-amber-300'
                      : 'text-[#93C5FD]'
                }
              >
                {modeBadgeLabel}
              </span>
            )}
            {telemetry?.width && telemetry?.height && (
              <span>
                {telemetry.width}×{telemetry.height}
              </span>
            )}
            {telemetry?.fps !== null && telemetry?.fps !== undefined && (
              <span>{telemetry.fps} IPS</span>
            )}
            {telemetry?.bitrateKbps !== null &&
              telemetry?.bitrateKbps !== undefined && (
                <span>{(telemetry.bitrateKbps / 1000).toFixed(1)} Mb/s</span>
              )}
            {telemetry?.rttMs !== null && telemetry?.rttMs !== undefined && (
              <span>{telemetry.rttMs} ms</span>
            )}
            {typeof batteryLevel === 'number' && (
              <span
                className={`flex items-center gap-0.5 font-bold ${
                  batteryCharging
                    ? 'text-[#38BDF8]'
                    : batteryLevel <= 20
                      ? 'text-[#F87171]'
                      : 'text-[#86EFAC]'
                }`}
              >
                {batteryCharging ? (
                  <BatteryCharging className="h-3 w-3" />
                ) : batteryLevel <= 20 ? (
                  <BatteryLow className="h-3 w-3" />
                ) : (
                  <Battery className="h-3 w-3" />
                )}
                {batteryLevel}%
              </span>
            )}
          </div>

          {/* Director Cue Banner */}
          {cueText && (
            <div className="absolute left-1/2 top-24 z-20 max-w-[90%] -translate-x-1/2 rounded-lg border border-amber-400/50 bg-[#13161B]/95 px-4 py-2 text-center shadow-xl backdrop-blur-md">
              <div className="text-[10px] font-semibold text-amber-300">
                Message régie
              </div>
              <div className="text-sm font-semibold text-white">{cueText}</div>
            </div>
          )}

          {/* Live Zoom Control Bar (presets + slider, pinch also works!) */}
          <div className="absolute bottom-[90px] left-1/2 z-20 flex w-[min(92vw,380px)] -translate-x-1/2 flex-col items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-1.5 py-1 backdrop-blur-md">
              {zoomPresets.map((presetZoom) => (
                <button
                  key={presetZoom}
                  type="button"
                  onClick={() => void applyZoom(presetZoom)}
                  className={`min-w-[36px] rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                    Math.abs(zoom - presetZoom) < 0.1
                      ? 'bg-[#22C55E] text-[#052E16]'
                      : 'text-[#E2E8F0] hover:bg-white/15'
                  }`}
                >
                  {presetZoom}×
                </button>
              ))}
            </div>
            <div className="flex w-full items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 backdrop-blur-md">
              <ZoomOut className="h-3.5 w-3.5 text-[#CBD5E1] shrink-0" />
              <input
                type="range"
                min={zoomRange.min}
                max={zoomRange.max}
                step={zoomRange.step}
                value={zoom}
                onChange={(e) => void applyZoom(parseFloat(e.target.value))}
                className="studio-slider studio-slider-accent flex-1"
                aria-label="Zoom caméra"
              />
              <ZoomIn className="h-3.5 w-3.5 text-[#CBD5E1] shrink-0" />
              <span className="w-9 text-right font-mono text-[11px] font-semibold text-white">
                {zoom.toFixed(1)}×
              </span>
            </div>
          </div>

          {/* Bottom Touch Control Dock */}
          <div className="pb-safe absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-[#2C333F] bg-[#13161B]/90 px-3.5 py-2.5 backdrop-blur-md">
            <button
              type="button"
              onClick={flipCamera}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-[#2C333F] bg-[#1A1E24] text-white"
              aria-label="Inverser caméra"
            >
              <RefreshCw className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={toggleMic}
              className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                audioMuted
                  ? 'border-[#E53935] bg-[#E53935] text-white'
                  : 'border-[#22C55E]/70 bg-[#16A34A]/25 text-[#86EFAC]'
              }`}
              aria-label="Couper ou activer le micro"
            >
              {audioMuted ? (
                <MicOff className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleVideo}
              className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                videoMuted
                  ? 'border-[#E53935] bg-[#E53935] text-white'
                  : 'border-[#2C333F] bg-[#1A1E24] text-white'
              }`}
              aria-label="Pause vidéo"
            >
              {videoMuted ? (
                <CameraOff className="h-5 w-5" />
              ) : (
                <Camera className="h-5 w-5" />
              )}
            </button>

            {torchSupported && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                  torchOn
                    ? 'border-amber-400 bg-amber-400/25 text-amber-300'
                    : 'border-[#2C333F] bg-[#1A1E24] text-white'
                }`}
                aria-label="Lampe torche"
              >
                {torchOn ? (
                  <Zap className="h-5 w-5" />
                ) : (
                  <ZapOff className="h-5 w-5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIntercomOpen((v) => !v);
                setUnreadCount(0);
              }}
              className={`relative flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                intercomOpen
                  ? 'border-[#3B82F6] bg-[#2563EB] text-white'
                  : 'border-[#2C333F] bg-[#1A1E24] text-white'
              }`}
              aria-label="Messages privés avec la régie"
            >
              <MessageSquare className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleLeave}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E53935] text-white hover:bg-[#DC2626]"
              aria-label="Déconnecter"
            >
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>

          {/* Private Off-Air Intercom Drawer (never shown on live broadcast) */}
          {intercomOpen && (
            <div className="absolute inset-x-3 bottom-[88px] z-30 mx-auto flex max-h-[55vh] max-w-md flex-col overflow-hidden rounded-2xl border border-[#2C333F] bg-[#0F1217]/95 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-[#232830] px-4 py-2.5">
                <div>
                  <div className="text-xs font-semibold text-white">
                    Intercom privé · Régie
                  </div>
                  <div className="text-[10px] text-[#94A3B8]">
                    Messages hors direct uniquement
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIntercomOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#1E242E] hover:text-white"
                  aria-label="Fermer le chat"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div
                ref={intercomScrollRef}
                className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[140px]"
              >
                {intercomMessages.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#64748B]">
                    Écrivez à la régie sans passer à l’antenne.
                  </p>
                ) : (
                  intercomMessages.map((m) => {
                    const isMe = m.sender === 'camera';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${
                          isMe ? 'items-end' : 'items-start'
                        }`}
                      >
                        <span className="mb-0.5 text-[10px] text-[#64748B]">
                          {isMe ? 'Vous' : 'Régie'}
                        </span>
                        <div
                          className={`max-w-[85%] rounded-xl px-3 py-1.5 text-xs ${
                            isMe
                              ? 'bg-[#16A34A] text-white'
                              : 'border border-[#2C333F] bg-[#181C22] text-[#F1F5F9]'
                          }`}
                        >
                          {m.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const txt = chatDraft.trim();
                  if (!txt || wsRef.current?.readyState !== WebSocket.OPEN) return;
                  wsRef.current.send(
                    JSON.stringify({ type: 'guest:message', text: txt })
                  );
                  setChatDraft('');
                }}
                className="flex items-center gap-1.5 border-t border-[#232830] p-2.5"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  maxLength={300}
                  placeholder="Répondre à la régie…"
                  className="min-w-0 flex-1 rounded-lg border border-[#2C333F] bg-[#161A20] px-3 py-2 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#22C55E]"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#16A34A] text-white hover:bg-[#15803D] disabled:opacity-40"
                  aria-label="Envoyer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}
        </main>
      )}
    </div>
  );
};
