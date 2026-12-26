export type AspectRatioMode = '16:9' | '9:16' | '1:1' | '4:5' | '4:3';

export type SourceFitMode = 'cover' | 'contain' | 'stretch';

export type OutputFormatId = 'auto' | 'webm-vp9' | 'webm-vp8' | 'mp4-h264';

export type SourceType =
  | 'camera'
  | 'phoneCam'
  | 'screen'
  | 'guest'
  | 'streamLink'
  | 'scripture'
  | 'video'
  | 'audio'
  | 'presentation'
  | 'image'
  | 'scene'
  | 'text'
  | 'lowerThird'
  | 'clock'
  | 'color';

export interface ChromaKeySettings {
  enabled: boolean;
  mode: 'chroma' | 'luma';
  color: string; // hex color e.g. '#00FF00' or '#0047FF'
  similarity: number; // 0..1 (tolerance)
  smoothness: number; // 0..1 (edge feather)
  spill: number; // 0..1 (color spill suppression)
}

export interface PresentationSlide {
  id: string;
  title: string;
  bullets: string[];
  imageUrl?: string;
  bgColor?: string;
}

export type MaskShape = 'none' | 'rounded' | 'circle';

export type TextAnimationType =
  | 'none'
  | 'fade'
  | 'slideLeft'
  | 'slideUp'
  | 'typewriter'
  | 'marquee'
  | 'pulse'
  | 'pop';

export type TextFontFamily =
  | 'Manrope'
  | 'Plus Jakarta Sans'
  | 'JetBrains Mono'
  | 'Georgia';

export type TextStyleVariant =
  | 'clean'
  | 'broadcast'
  | 'glass'
  | 'pill'
  | 'boxed'
  | 'ticker'
  | 'cinema';

export interface SceneSource {
  id: string;
  name: string;
  type: SourceType;
  visible: boolean;
  locked: boolean;
  /** Normalized position & size relative to canvas logical dimensions (0..1) */
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  flipX: boolean;
  maskShape: MaskShape;
  fitMode?: SourceFitMode;
  borderColor: string;
  borderWidth: number;
  /** Type-specific properties */
  facingMode?: 'user' | 'environment';
  deviceId?: string;
  cameraResolution?: '2160p' | '1440p' | '1080p' | '720p' | '480p';
  cameraBrightness?: number; // 0.5 to 1.6 (default 1)
  cameraContrast?: number; // 0.5 to 1.6 (default 1)
  cameraSaturation?: number; // 0 to 2 (default 1)
  cameraZoom?: number; // 1 to 3 (default 1)
  cameraRotation?: 0 | 90 | 180 | 270;
  guestId?: string;
  streamUrl?: string;
  imageUrl?: string;
  mediaId?: string;
  mediaName?: string;
  mediaVolume?: number; // 0 to 1.5 (default 1)
  mediaMuted?: boolean;
  mediaLoop?: boolean;
  slides?: PresentationSlide[];
  activeSlideIndex?: number;
  color?: string;
  text?: string;
  subText?: string;
  fontSize?: number;
  fontFamily?: TextFontFamily;
  letterSpacing?: number;
  textColor?: string;
  bgColor?: string;
  bgOpacity?: number;
  accentColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  styleVariant?: TextStyleVariant;
  animation?: TextAnimationType;
  animationSpeed?: number; // seconds per cycle / entrance duration (0.4 to 10)
  templateId?: string;
  /** Nested scene ID when type === 'scene' */
  nestedSceneId?: string;
  /** Real-time green/blue screen or luma key incrustation */
  chromaKey?: ChromaKeySettings;
  /** Timestamp bumped to replay entrance animation on demand */
  animationTrigger?: number;
}

export interface Scene {
  id: string;
  name: string;
  locked?: boolean;
  sources: SceneSource[];
}

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'fadeBlack'
  | 'slide'
  | 'slideRight'
  | 'slideUp'
  | 'wipe'
  | 'circleWipe'
  | 'zoom'
  | 'flip';

export interface AudioFilterSettings {
  /** Input gain boost in dB (-12 to +18) */
  gainDb: number;
  /** High-pass / low-cut rumble filter (Hz) */
  highPassEnabled: boolean;
  highPassFreq: number;
  /** Noise suppression smooth roll-off (low-pass) */
  lowPassEnabled: boolean;
  lowPassFreq: number;
  /** Software noise gate */
  noiseGateEnabled: boolean;
  noiseGateThresholdDb: number; // -65 to -15
  /** 3-band EQ in dB (-12 to +12) */
  eqEnabled: boolean;
  eqBassDb: number;
  eqMidDb: number;
  eqTrebleDb: number;
  /** Dynamics compressor */
  compressorEnabled: boolean;
  compressorThresholdDb: number; // -48 to 0
  compressorRatio: number; // 1 to 16
}

export type AudioChannelId = 'mic' | 'desktop';

export interface AudioChannelState {
  id: AudioChannelId;
  name: string;
  deviceId?: string;
  volume: number; // 0 to 1.5 (1.0 = 0dB)
  muted: boolean;
  monitoring: boolean;
  filters: AudioFilterSettings;
}

export type PlatformId =
  | 'youtube'
  | 'twitch'
  | 'kick'
  | 'facebook'
  | 'tiktok'
  | 'x'
  | 'custom';

export interface StreamDestination {
  id: string;
  platform: PlatformId;
  name: string;
  enabled: boolean;
  serverUrl: string;
  streamKey: string;
  bitrateKbps: number;
  orientation: AspectRatioMode;
  status: 'idle' | 'connecting' | 'live' | 'local' | 'error';
  startedAt?: number;
  lastError?: string;
}

export interface PerformanceLimits {
  ecoMode: boolean;
  maxPreviewFps: 60 | 30 | 15 | 10;
  maxProgramFps: 60 | 30 | 24 | 15;
  disableChromaKey: boolean;
  pausePreviewRender: boolean;
  chromaScale: 1 | 0.75 | 0.5;
}

export interface PerformanceStats {
  fps: number;
  targetFps: number;
  renderMs: number;
  cpuPct: number;
  gpuPct: number;
  memoryMb: number | null;
  droppedFrames: number;
  activeSources: number;
  activeVideos: number;
  chromaCount: number;
  gpuRenderer: string | null;
}

export interface StudioSettings {
  aspectRatio: AspectRatioMode;
  resolution: '2160p' | '1440p' | '1080p' | '720p' | '480p';
  fps: 60 | 30 | 24;
  videoBitrateKbps: number;
  audioBitrateKbps: 128 | 192 | 256 | 320;
  outputFormat: OutputFormatId;
  studioMode: boolean;
  transitionType: TransitionType;
  transitionDurationMs: number;
  showGuides: boolean;
  relayWsUrl: string;
  /** Require explicit confirmation before leaving the active scene */
  lockSceneSwitch?: boolean;
  /** OBS-style resource usage limiters */
  performanceLimits?: PerformanceLimits;
}

export interface AudioMeterSnapshot {
  peakDb: number;
  rmsDb: number;
  peakHoldDb: number;
  reductionDb: number;
  gateClosed: boolean;
  waveform: Float32Array;
  spectrum: Uint8Array;
}

export interface RecordingInfo {
  isRecording: boolean;
  durationSec: number;
  bytesEstimate: number;
  mimeType: string;
}

export type TallyState = 'standby' | 'preview' | 'live';

export type VideoQualityId =
  | '480p30'
  | '720p30'
  | '720p60'
  | '1080p30'
  | '1080p60'
  | '2160p30';

export type PeerConnectionMode = 'lan' | 'wan' | 'relay' | 'unknown';

export interface PeerTelemetry {
  mode: PeerConnectionMode;
  rttMs: number | null;
  bitrateKbps: number | null;
  fps: number | null;
  width: number | null;
  height: number | null;
  packetLossPct: number | null;
  codec: string | null;
}

export interface DuplexGuestInfo {
  id: string;
  name: string;
  role?: 'guest' | 'camera';
  tally?: TallyState;
  audioMuted: boolean;
  videoMuted: boolean;
  onAir: boolean;
  joinedAt: number;
  connectionState: 'connecting' | 'connected' | 'disconnected';
  stream?: MediaStream;
  zoom?: number;
  qualityLabel?: string;
  telemetry?: PeerTelemetry;
}

export interface DuplexCue {
  id: string;
  text: string;
  at: number;
}

export interface FollowedChannel {
  id: string;
  name: string;
  url: string;
  muted: boolean;
  addedAt: number;
}

export type ScriptureLayoutMode = 'lowerThird' | 'fullscreen' | 'glass';

export interface ScriptureOverlayState {
  mode: 'bible' | 'hymn';
  title: string; // e.g. "Jean 3:16" or "Cantique #1 — À Toi la gloire"
  subtitle: string; // e.g. "Louis Segond (1910)" or "Refrain"
  body: string;
  layout: ScriptureLayoutMode;
  fontFamily: TextFontFamily;
  fontSize: number; // logical canvas px scale hint
  bgOpacity: number;
  accentColor: string;
}

export type LiveChatPlatform =
  | 'web'
  | 'youtube'
  | 'facebook'
  | 'tiktok'
  | 'twitch'
  | 'kick'
  | 'x'
  | 'manual';

export interface LiveChatMessage {
  id: string;
  author: string;
  text: string;
  platform: LiveChatPlatform;
  timestamp: number;
  read?: boolean;
  pinned?: boolean;
}

