import {
  DuplexGuestInfo,
  IntercomMessage,
  PeerConnectionMode,
  PeerTelemetry,
  TallyState,
  VideoQualityId,
} from '../types/studio';

export interface VideoQualityPreset {
  id: VideoQualityId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  fps: number;
  maxBitrateKbps: number;
  description: string;
}

export const VIDEO_QUALITY_PRESETS: VideoQualityPreset[] = [
  {
    id: '480p30',
    label: '480p · 30 IPS',
    shortLabel: '480p',
    width: 854,
    height: 480,
    fps: 30,
    maxBitrateKbps: 1800,
    description: 'Économie réseau',
  },
  {
    id: '720p30',
    label: '720p · 30 IPS',
    shortLabel: '720p',
    width: 1280,
    height: 720,
    fps: 30,
    maxBitrateKbps: 4500,
    description: 'Fluide & équilibré',
  },
  {
    id: '720p60',
    label: '720p · 60 IPS',
    shortLabel: '720p60',
    width: 1280,
    height: 720,
    fps: 60,
    maxBitrateKbps: 6500,
    description: 'Ultra-fluide sport/scène',
  },
  {
    id: '1080p30',
    label: '1080p · 30 IPS',
    shortLabel: '1080p',
    width: 1920,
    height: 1080,
    fps: 30,
    maxBitrateKbps: 8500,
    description: 'Full HD studio',
  },
  {
    id: '1080p60',
    label: '1080p · 60 IPS',
    shortLabel: '1080p60',
    width: 1920,
    height: 1080,
    fps: 60,
    maxBitrateKbps: 12000,
    description: 'Pro Full HD 60 (LAN)',
  },
  {
    id: '2160p30',
    label: '4K · 30 IPS',
    shortLabel: '4K',
    width: 3840,
    height: 2160,
    fps: 30,
    maxBitrateKbps: 16000,
    description: 'Ultra HD (LAN recommandé)',
  },
];

export function getVideoQualityPreset(id: VideoQualityId): VideoQualityPreset {
  return (
    VIDEO_QUALITY_PRESETS.find((p) => p.id === id) ||
    VIDEO_QUALITY_PRESETS[3] // 1080p30 default
  );
}

/**
 * Low-latency WebRTC configuration tuned to prefer direct local LAN (host)
 * peer-to-peer candidates when both devices share the same Wi-Fi/Ethernet network.
 */
export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turns:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
  iceCandidatePoolSize: 6,
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
  iceTransportPolicy: 'all',
};

/**
 * Returns an offline-friendly WebRTC configuration (host LAN candidates only,
 * zero wait on unreachable STUN/TURN servers) when no internet connection is active.
 */
export function getRtcConfig(): RTCConfiguration {
  const isOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;
  if (isOffline) {
    return {
      iceServers: [],
      iceCandidatePoolSize: 2,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    };
  }
  return RTC_CONFIG;
}

/**
 * Minimizes receive jitter buffer delay so remote camera video stays synchronized
 * with minimal lag on both LAN and WAN connections.
 */
export function applyLowLatencyReceiver(pc: RTCPeerConnection): void {
  try {
    const receivers = pc.getReceivers();
    for (const r of receivers) {
      const ext = r as RTCRtpReceiver & {
        playoutDelayHint?: number;
        jitterBufferTarget?: number;
      };
      if ('playoutDelayHint' in ext) {
        ext.playoutDelayHint = 0;
      }
      if ('jitterBufferTarget' in ext) {
        ext.jitterBufferTarget = 0;
      }
    }
  } catch {
    // unsupported browser property
  }
}

/**
 * Prefer hardware-accelerated H264 first (lowest encoding latency & heat on
 * Android/iOS/desktop), followed by VP9 and VP8 for crisp quality.
 */
export function preferLowLatencyCodec(pc: RTCPeerConnection): void {
  try {
    if (
      typeof RTCRtpSender === 'undefined' ||
      typeof RTCRtpSender.getCapabilities !== 'function'
    ) {
      return;
    }
    const caps = RTCRtpSender.getCapabilities('video');
    if (!caps || !caps.codecs?.length) return;

    const score = (mime: string, sdpFmtpLine?: string) => {
      const m = mime.toLowerCase();
      if (m === 'video/h264') {
        const fmtp = (sdpFmtpLine || '').toLowerCase();
        // Favor Constrained Baseline / High profile packetization-mode=1
        if (fmtp.includes('packetization-mode=1') && fmtp.includes('6400')) return 100;
        if (fmtp.includes('packetization-mode=1') && fmtp.includes('42e0')) return 95;
        return 85;
      }
      if (m === 'video/vp9') return 75;
      if (m === 'video/av1') return 70;
      if (m === 'video/vp8') return 60;
      return 10;
    };

    const sorted = [...caps.codecs].sort(
      (a, b) =>
        score(b.mimeType, b.sdpFmtpLine) - score(a.mimeType, a.sdpFmtpLine)
    );
    for (const trans of pc.getTransceivers()) {
      if (
        trans.sender?.track?.kind === 'video' &&
        typeof trans.setCodecPreferences === 'function'
      ) {
        trans.setCodecPreferences(sorted);
      }
    }
  } catch {
    // ignore codec negotiation fallback
  }
}

/**
 * Applies real-time video bitrate, framerate, priority, and degradation mode
 * on active WebRTC video senders without dropping the connection.
 */
export async function tuneVideoSenderQuality(
  pc: RTCPeerConnection,
  preset: VideoQualityPreset,
  latencyMode: 'low-latency' | 'sharpness' = 'low-latency'
): Promise<void> {
  try {
    const senders = pc.getSenders();
    for (const sender of senders) {
      if (sender.track?.kind !== 'video') continue;
      if ('contentHint' in sender.track) {
        sender.track.contentHint =
          latencyMode === 'low-latency' ? 'motion' : 'detail';
      }
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0] = {
        ...params.encodings[0],
        maxBitrate: preset.maxBitrateKbps * 1000,
        maxFramerate: preset.fps,
        scaleResolutionDownBy: 1,
        priority: 'high',
        networkPriority: 'high',
      };
      (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference =
        latencyMode === 'low-latency'
          ? 'maintain-framerate'
          : 'maintain-resolution';
      await sender.setParameters(params);
    }
  } catch {
    // ignore parameter rejection on restricted mobile WebViews
  }
}

/**
 * Tunes SDP bandwidth (b=AS) and Opus high-clarity low-latency audio parameters.
 */
export function preferHighQualitySdp(
  sdp: string | undefined,
  maxVideoBitrateKbps = 8500,
  audioBitrateKbps = 128
): string | undefined {
  if (!sdp) return sdp;
  let out = sdp;

  // Boost Opus audio clarity with 10ms minimum packet time + in-band FEC
  out = out.replace(
    /a=fmtp:(\d+) minptime=10;useinbandfec=1([^\r\n]*)/g,
    (_m, pt: string) =>
      `a=fmtp:${pt} minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1;maxaveragebitrate=${audioBitrateKbps * 1000}`
  );

  // Add video b=AS & x-google-start-bitrate hint for instant HD ramp-up on LAN/Wi-Fi
  const lines = out.split('\r\n');
  const result: string[] = [];
  let inVideo = false;
  let hasBandwidth = false;
  const startKbps = Math.min(maxVideoBitrateKbps, Math.round(maxVideoBitrateKbps * 0.65));

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('m=')) {
      if (inVideo && !hasBandwidth) {
        result.push(`b=AS:${maxVideoBitrateKbps}`);
      }
      inVideo = line.startsWith('m=video');
      hasBandwidth = false;
      result.push(line);
      continue;
    }
    if (inVideo && line.startsWith('b=AS:')) {
      result.push(`b=AS:${maxVideoBitrateKbps}`);
      hasBandwidth = true;
      continue;
    }
    if (inVideo && line.startsWith('c=IN ') && !hasBandwidth) {
      result.push(line);
      result.push(`b=AS:${maxVideoBitrateKbps}`);
      hasBandwidth = true;
      continue;
    }
    if (inVideo && line.startsWith('a=fmtp:') && !line.includes('x-google-min-bitrate')) {
      result.push(
        `${line};x-google-min-bitrate=${Math.min(1500, startKbps)};x-google-start-bitrate=${startKbps};x-google-max-bitrate=${maxVideoBitrateKbps}`
      );
      continue;
    }
    result.push(line);
  }
  return result.join('\r\n');
}

function isPrivateIp(addr?: string): boolean {
  if (!addr) return false;
  if (addr.endsWith('.local')) return true;
  if (addr.startsWith('10.') || addr.startsWith('192.168.')) return true;
  if (addr.startsWith('172.')) {
    const second = Number.parseInt(addr.split('.')[1] || '', 10);
    return second >= 16 && second <= 31;
  }
  return addr.startsWith('fe80:') || addr.startsWith('fd');
}

export interface StatsPrevSample {
  bytes: number;
  tsMs: number;
}

/**
 * Samples live WebRTC connection stats to detect direct LAN vs WAN vs relay,
 * RTT latency, real bitrate, FPS, resolution, packet loss, and active codec.
 */
export async function samplePeerTelemetry(
  pc: RTCPeerConnection,
  direction: 'inbound' | 'outbound',
  prev: StatsPrevSample | null
): Promise<{ telemetry: PeerTelemetry; sample: StatsPrevSample | null }> {
  let mode: PeerConnectionMode = 'unknown';
  let rttMs: number | null = null;
  let bitrateKbps: number | null = null;
  let fps: number | null = null;
  let width: number | null = null;
  let height: number | null = null;
  let packetLossPct: number | null = null;
  let codec: string | null = null;
  let nextSample: StatsPrevSample | null = prev;

  try {
    const report = await pc.getStats();
    const candidates = new Map<string, Record<string, unknown>>();
    const codecs = new Map<string, string>();
    let selectedPair: Record<string, unknown> | null = null;

    report.forEach((raw) => {
      const s = raw as Record<string, unknown>;
      const t = s.type;
      if (t === 'local-candidate' || t === 'remote-candidate') {
        candidates.set(String(s.id), s);
      } else if (t === 'codec' && typeof s.mimeType === 'string') {
        codecs.set(String(s.id), s.mimeType.replace(/^video\//i, '').toUpperCase());
      } else if (t === 'candidate-pair') {
        if (s.nominated || s.state === 'succeeded') {
          if (!selectedPair || s.selected || s.nominated) {
            selectedPair = s;
          }
        }
      } else if (
        direction === 'inbound' &&
        t === 'inbound-rtp' &&
        s.kind === 'video'
      ) {
        const bytes = Number(s.bytesReceived || 0);
        const tsMs = Number(s.timestamp || performance.now());
        if (prev && tsMs > prev.tsMs && bytes >= prev.bytes) {
          bitrateKbps = Math.round(((bytes - prev.bytes) * 8) / (tsMs - prev.tsMs));
        }
        nextSample = { bytes, tsMs };
        if (typeof s.framesPerSecond === 'number') fps = Math.round(s.framesPerSecond);
        if (typeof s.frameWidth === 'number' && s.frameWidth > 0) width = s.frameWidth;
        if (typeof s.frameHeight === 'number' && s.frameHeight > 0) height = s.frameHeight;
        const recv = Number(s.packetsReceived || 0);
        const lost = Number(s.packetsLost || 0);
        if (recv + lost > 0) {
          packetLossPct = Math.round((lost / (recv + lost)) * 1000) / 10;
        }
        if (typeof s.codecId === 'string' && codecs.has(s.codecId)) {
          codec = codecs.get(s.codecId) || null;
        }
      } else if (
        direction === 'outbound' &&
        t === 'outbound-rtp' &&
        s.kind === 'video'
      ) {
        const bytes = Number(s.bytesSent || 0);
        const tsMs = Number(s.timestamp || performance.now());
        if (prev && tsMs > prev.tsMs && bytes >= prev.bytes) {
          bitrateKbps = Math.round(((bytes - prev.bytes) * 8) / (tsMs - prev.tsMs));
        }
        nextSample = { bytes, tsMs };
        if (typeof s.framesPerSecond === 'number') fps = Math.round(s.framesPerSecond);
        if (typeof s.frameWidth === 'number' && s.frameWidth > 0) width = s.frameWidth;
        if (typeof s.frameHeight === 'number' && s.frameHeight > 0) height = s.frameHeight;
        if (typeof s.codecId === 'string' && codecs.has(s.codecId)) {
          codec = codecs.get(s.codecId) || null;
        }
      }
    });

    if (selectedPair) {
      const pair = selectedPair as Record<string, unknown>;
      if (typeof pair.currentRoundTripTime === 'number') {
        rttMs = Math.round(pair.currentRoundTripTime * 1000);
      }
      const localCand = candidates.get(String(pair.localCandidateId || ''));
      const remoteCand = candidates.get(String(pair.remoteCandidateId || ''));
      const localType = String(localCand?.candidateType || '');
      const remoteType = String(remoteCand?.candidateType || '');
      const localAddr = String(localCand?.address || localCand?.ip || '');
      const remoteAddr = String(remoteCand?.address || remoteCand?.ip || '');

      if (localType === 'relay' || remoteType === 'relay') {
        mode = 'relay';
      } else if (
        (localType === 'host' && remoteType === 'host') ||
        (isPrivateIp(localAddr) && isPrivateIp(remoteAddr))
      ) {
        mode = 'lan';
      } else if (localType || remoteType) {
        mode = 'wan';
      }
    }
  } catch {
    // ignore stats read race
  }

  return {
    telemetry: { mode, rttMs, bitrateKbps, fps, width, height, packetLossPct, codec },
    sample: nextSample,
  };
}

export function getDuplexWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/duplex`;
}

export function buildDuplexInviteUrl(roomId: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('duplex', roomId);
  return url.toString();
}

export function buildPhoneCamUrl(
  roomId: string,
  baseOrigin?: string,
  inviteToken?: string
): string {
  const url = new URL(baseOrigin || window.location.origin);
  url.pathname = '/';
  url.search = '';
  url.hash = '';
  url.searchParams.set('cam', roomId);
  if (inviteToken) {
    url.searchParams.set('slot', inviteToken);
  }
  return url.toString();
}

export function generateInviteToken(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateClientRoomId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

interface HostCallbacks {
  onStatusChange: (status: 'connecting' | 'connected' | 'offline') => void;
  onGuestsChange: (guests: DuplexGuestInfo[]) => void;
  onGuestStream: (guestId: string, stream: MediaStream) => void;
  onGuestStreamRemoved: (guestId: string) => void;
  onIntercomMessage?: (msg: IntercomMessage) => void;
  onIntercomHistory?: (msgs: IntercomMessage[]) => void;
  onCameraSlotUsed?: (inviteToken: string, guestId: string, name: string) => void;
  onError: (msg: string) => void;
}

export class DuplexHostController {
  private ws: WebSocket | null = null;
  private roomId = '';
  private closed = false;
  private reconnectTimer: number | null = null;
  private statsTimer: number | null = null;
  private pingTimer: number | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private guestStreams = new Map<string, MediaStream>();
  private prevStats = new Map<string, StatsPrevSample>();
  private guests = new Map<string, DuplexGuestInfo>();
  private returnStream: MediaStream | null = null;
  private cb: HostCallbacks;

  constructor(callbacks: HostCallbacks) {
    this.cb = callbacks;
  }

  public start(roomId: string, returnStream: MediaStream | null): void {
    this.closed = false;
    this.roomId = roomId;
    this.returnStream = returnStream;
    this.connect();
    this.startStatsLoop();
  }

  private startStatsLoop(): void {
    if (this.statsTimer) window.clearInterval(this.statsTimer);
    this.statsTimer = window.setInterval(() => {
      if (this.closed || this.peers.size === 0) return;
      void this.pollAllStats();
    }, 2000);
  }

  private async pollAllStats(): Promise<void> {
    let changed = false;
    const entries = Array.from(this.peers.entries());
    for (const [peerId, pc] of entries) {
      if (pc.connectionState !== 'connected') continue;
      const prev = this.prevStats.get(peerId) || null;
      const { telemetry, sample } = await samplePeerTelemetry(pc, 'inbound', prev);
      if (sample) this.prevStats.set(peerId, sample);
      const guest = this.guests.get(peerId);
      if (guest) {
        guest.telemetry = telemetry;
        changed = true;
      }
    }
    if (changed) this.emitGuests();
  }

  public setReturnStream(stream: MediaStream | null): void {
    this.returnStream = stream;
    const returnPreset = getVideoQualityPreset('720p30');
    this.peers.forEach((pc, peerId) => {
      const peerInfo = this.guests.get(peerId);
      // Companion mobile cameras are upstream-only transmitters (Iriun style)
      if (peerInfo?.role === 'camera') return;
      const senders = pc.getSenders();
      const tracks = stream ? stream.getTracks() : [];

      for (const kind of ['video', 'audio'] as const) {
        const nextTrack = tracks.find((t) => t.kind === kind) || null;
        const sender = senders.find((s) => s.track?.kind === kind);
        if (sender) {
          void sender.replaceTrack(nextTrack);
        } else if (nextTrack && stream) {
          pc.addTrack(nextTrack, stream);
        }
      }
      void tuneVideoSenderQuality(pc, returnPreset, 'low-latency');
    });
  }

  private connect(): void {
    if (this.closed) return;
    this.cb.onStatusChange('connecting');

    const ws = new WebSocket(getDuplexWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      if (this.closed) {
        ws.close();
        return;
      }
      ws.send(JSON.stringify({ type: 'host:join', roomId: this.roomId }));
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 15000);
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      if (msg.type === 'pong') return;
      void this.handleMessage(msg);
    };

    ws.onclose = () => {
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.closed) return;
      this.cb.onStatusChange('offline');
      if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
    };

    ws.onerror = () => {
      this.cb.onStatusChange('offline');
    };
  }

  private emitGuests(): void {
    this.cb.onGuestsChange(Array.from(this.guests.values()));
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private createPeer(guestId: string, role: 'guest' | 'camera' = 'guest'): RTCPeerConnection {
    const existing = this.peers.get(guestId);
    if (existing) {
      existing.close();
      this.peers.delete(guestId);
      this.prevStats.delete(guestId);
    }
    this.pendingIce.delete(guestId);
    const mergedStream = new MediaStream();
    this.guestStreams.set(guestId, mergedStream);

    const pc = new RTCPeerConnection(getRtcConfig());

    // Send studio return feed (video + audio) only to duplex guests, not upstream-only phone cameras
    if (role !== 'camera' && this.returnStream) {
      this.returnStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.returnStream!);
      });
      preferLowLatencyCodec(pc);
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.send({
          type: 'webrtc:ice',
          targetId: guestId,
          candidate: ev.candidate,
        });
      }
    };

    pc.ontrack = (ev) => {
      applyLowLatencyReceiver(pc);
      const stream = this.guestStreams.get(guestId) || new MediaStream();
      this.guestStreams.set(guestId, stream);

      // Merge incoming track without overwriting existing video/audio tracks
      for (const old of stream.getTracks()) {
        if (old.kind === ev.track.kind && old.id !== ev.track.id) {
          stream.removeTrack(old);
        }
      }
      if (!stream.getTracks().some((t) => t.id === ev.track.id)) {
        stream.addTrack(ev.track);
      }

      ev.track.onunmute = () => {
        applyLowLatencyReceiver(pc);
        this.cb.onGuestStream(guestId, stream);
      };

      const g = this.guests.get(guestId);
      if (g) {
        g.stream = stream;
        g.connectionState = 'connected';
        this.emitGuests();
      }
      this.cb.onGuestStream(guestId, stream);
    };

    const syncConnectionState = () => {
      const g = this.guests.get(guestId);
      if (!g) return;
      const connected =
        pc.connectionState === 'connected' ||
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed';
      if (connected) {
        g.connectionState = 'connected';
        applyLowLatencyReceiver(pc);
        void this.pollAllStats();
      } else if (
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed' ||
        pc.connectionState === 'disconnected' ||
        pc.iceConnectionState === 'failed' ||
        pc.iceConnectionState === 'closed'
      ) {
        g.connectionState = 'disconnected';
      }
      this.emitGuests();
    };

    pc.onconnectionstatechange = syncConnectionState;
    pc.oniceconnectionstatechange = syncConnectionState;

    this.peers.set(guestId, pc);
    return pc;
  }

  private async handleMessage(msg: Record<string, unknown>): Promise<void> {
    const type = String(msg.type || '');

    if (type === 'host:joined') {
      this.cb.onStatusChange('connected');
      return;
    }

    if (type === 'error') {
      this.cb.onError(String(msg.message || 'Erreur de signalisation duplex.'));
      return;
    }

    if (type === 'room:state' && Array.isArray(msg.guests)) {
      const liveIds = new Set<string>();
      for (const raw of msg.guests as Array<Record<string, unknown>>) {
        const id = String(raw.id || '');
        if (!id) continue;
        liveIds.add(id);
        const prev = this.guests.get(id);
        const role: 'guest' | 'camera' =
          raw.role === 'camera' ? 'camera' : 'guest';
        const tally: TallyState =
          raw.tally === 'live' || raw.tally === 'preview'
            ? raw.tally
            : raw.onAir
              ? 'live'
              : 'standby';
        this.guests.set(id, {
          id,
          name: String(raw.name || (role === 'camera' ? 'Caméra mobile' : 'Invité')),
          role,
          tally,
          audioMuted: Boolean(raw.audioMuted),
          videoMuted: Boolean(raw.videoMuted),
          onAir: Boolean(raw.onAir),
          zoom:
            typeof raw.zoom === 'number' && Number.isFinite(raw.zoom)
              ? Math.max(1, Math.min(8, raw.zoom))
              : prev?.zoom ?? 1,
          zoomMin:
            typeof raw.zoomMin === 'number' && Number.isFinite(raw.zoomMin)
              ? raw.zoomMin
              : prev?.zoomMin ?? 1,
          zoomMax:
            typeof raw.zoomMax === 'number' && Number.isFinite(raw.zoomMax)
              ? raw.zoomMax
              : prev?.zoomMax ?? 4,
          zoomHw: typeof raw.zoomHw === 'boolean' ? raw.zoomHw : prev?.zoomHw,
          batteryLevel:
            typeof raw.batteryLevel === 'number' && Number.isFinite(raw.batteryLevel)
              ? raw.batteryLevel
              : raw.batteryLevel === null
                ? null
                : prev?.batteryLevel ?? null,
          batteryCharging:
            typeof raw.batteryCharging === 'boolean'
              ? raw.batteryCharging
              : raw.batteryCharging === null
                ? null
                : prev?.batteryCharging ?? null,
          qualityLabel:
            typeof raw.qualityLabel === 'string' && raw.qualityLabel
              ? raw.qualityLabel
              : prev?.qualityLabel || '',
          joinedAt: Number(raw.joinedAt || Date.now()),
          connectionState: prev?.connectionState || 'connecting',
          stream: prev?.stream,
          telemetry: prev?.telemetry,
        });
      }

      // Clean removed guests
      this.guests.forEach((_, id) => {
        if (!liveIds.has(id)) {
          this.removeGuestPeer(id);
        }
      });
      this.emitGuests();
      return;
    }

    if (type === 'guest:left') {
      const guestId = String(msg.guestId || '');
      this.removeGuestPeer(guestId);
      this.emitGuests();
      return;
    }

    if (type === 'intercom:message' && msg.message && typeof msg.message === 'object') {
      this.cb.onIntercomMessage?.(msg.message as IntercomMessage);
      return;
    }

    if (type === 'intercom:history' && Array.isArray(msg.messages)) {
      this.cb.onIntercomHistory?.(msg.messages as IntercomMessage[]);
      return;
    }

    if (type === 'camera:slot-used') {
      const slot = String(msg.inviteToken || '');
      const guestId = String(msg.guestId || '');
      const name = String(msg.name || 'Caméra mobile');
      this.cb.onCameraSlotUsed?.(slot, guestId, name);
      return;
    }

    if (type === 'webrtc:offer') {
      const fromId = String(msg.fromId || '');
      if (!fromId || !msg.sdp) return;
      const role: 'guest' | 'camera' =
        msg.role === 'camera' || this.guests.get(fromId)?.role === 'camera'
          ? 'camera'
          : 'guest';
      const pc = this.createPeer(fromId, role);
      try {
        await pc.setRemoteDescription(
          new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)
        );
        // Flush any ICE candidates that arrived before remoteDescription was ready
        const queued = this.pendingIce.get(fromId);
        if (queued && queued.length > 0) {
          this.pendingIce.delete(fromId);
          for (const cand of queued) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // ignore stale candidate
            }
          }
        }
        const answer = await pc.createAnswer();
        const tunedSdp = preferHighQualitySdp(answer.sdp, 16000, 128);
        await pc.setLocalDescription({ type: answer.type, sdp: tunedSdp });
        applyLowLatencyReceiver(pc);
        if (role !== 'camera') {
          void tuneVideoSenderQuality(
            pc,
            getVideoQualityPreset('720p30'),
            'low-latency'
          );
        }
        this.send({
          type: 'webrtc:answer',
          targetId: fromId,
          sdp: pc.localDescription,
        });
      } catch {
        this.cb.onError('Impossible d’établir le flux vidéo avec l’invité.');
      }
      return;
    }

    if (type === 'webrtc:ice') {
      const fromId = String(msg.fromId || '');
      if (!fromId || !msg.candidate) return;
      const candidate = msg.candidate as RTCIceCandidateInit;
      const pc = this.peers.get(fromId);
      if (!pc || !pc.remoteDescription) {
        const list = this.pendingIce.get(fromId) || [];
        if (list.length < 64) {
          list.push(candidate);
          this.pendingIce.set(fromId, list);
        }
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale candidate
      }
    }
  }

  private removeGuestPeer(guestId: string): void {
    const pc = this.peers.get(guestId);
    if (pc) {
      pc.close();
      this.peers.delete(guestId);
    }
    this.pendingIce.delete(guestId);
    this.guestStreams.delete(guestId);
    this.prevStats.delete(guestId);
    if (this.guests.has(guestId)) {
      this.guests.delete(guestId);
      this.cb.onGuestStreamRemoved(guestId);
    }
  }

  public setGuestOnAir(guestId: string, onAir: boolean): void {
    this.send({ type: 'host:set-onair', guestId, onAir });
  }

  public setGuestTally(guestId: string, tally: TallyState): void {
    this.send({ type: 'host:set-tally', guestId, tally });
  }

  public muteGuest(guestId: string, muted: boolean): void {
    this.send({ type: 'host:mute-guest', guestId, muted });
  }

  public kickGuest(guestId: string): void {
    this.send({ type: 'host:kick-guest', guestId });
    this.removeGuestPeer(guestId);
    this.emitGuests();
  }

  public sendCue(text: string, targetId: string | 'all' = 'all'): void {
    this.send({ type: 'host:cue', text, targetId });
  }

  public sendIntercomMessage(text: string, targetId: string | 'all' = 'all'): void {
    this.send({ type: 'host:message', text, targetId });
  }

  public setCameraZoom(guestId: string, zoom: number): void {
    this.send({ type: 'host:set-zoom', guestId, zoom });
  }

  public stop(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.statsTimer) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.peers.forEach((pc) => pc.close());
    this.peers.clear();
    this.pendingIce.clear();
    this.guestStreams.clear();
    this.prevStats.clear();
    this.guests.forEach((_, id) => this.cb.onGuestStreamRemoved(id));
    this.guests.clear();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.cb.onStatusChange('offline');
    this.cb.onGuestsChange([]);
  }
}
