export type AspectRatioMode = '16:9' | '9:16' | '1:1' | '4:5' | '4:3';

export type SourceFitMode = 'cover' | 'contain' | 'stretch';

export type OutputFormatId = 'auto' | 'webm-vp9' | 'webm-vp8' | 'mp4-h264';

export type OutputMode = 'simple' | 'advanced';

export type StreamFormatId = 'flv' | 'mpegts' | 'mp4' | 'mkv';

export type VideoEncoderId =
  | 'libx264'
  | 'h264_nvenc'
  | 'h264_qsv'
  | 'h264_vaapi'
  | 'libvpx'
  | 'copy';

export type AudioEncoderId = 'aac' | 'libmp3lame' | 'opus';

export type X264PresetId =
  | 'ultrafast'
  | 'superfast'
  | 'veryfast'
  | 'faster'
  | 'fast'
  | 'medium';

export type X264ProfileId = 'baseline' | 'main' | 'high';

export type X264TuneId = 'zerolatency' | 'film' | 'animation' | 'none';

export type RateControlMode = 'CBR' | 'VBR' | 'CRF';

export type RecordingQualityId = 'same' | 'high' | 'medium' | 'low' | 'lossless';

export type RecordingFormatId = 'mp4' | 'webm' | 'mkv' | 'mov';

export type ConvertFormatId =
  | 'mp4'
  | 'webm'
  | 'mov'
  | 'mkv'
  | 'avi'
  | 'gif'
  | 'mp3'
  | 'wav';

export interface SourceCrop {
  top: number; // 0..0.48
  right: number; // 0..0.48
  bottom: number; // 0..0.48
  left: number; // 0..0.48
}

export type SourceType =
  | 'camera'
  | 'phoneCam'
  | 'screen'
  | 'gameCapture'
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
  /** High-fidelity pre-rendered slide PNG matching original PowerPoint layout */
  renderedImageUrl?: string;
  widthPx?: number;
  heightPx?: number;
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
  captureDeviceAudio?: boolean;
  cameraResolution?: '2160p' | '1440p' | '1080p' | '720p' | '480p';
  cameraBrightness?: number; // 0.5 to 1.6 (default 1)
  cameraContrast?: number; // 0.5 to 1.6 (default 1)
  cameraSaturation?: number; // 0 to 2 (default 1)
  cameraZoom?: number; // 1 to 3 (default 1)
  cameraRotation?: 0 | 90 | 180 | 270;
  guestId?: string;
  screenSurface?: 'monitor' | 'window' | 'browser';
  screenAudioEnabled?: boolean;
  screenAudioMuted?: boolean;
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
  /** Non-destructive edge crop (normalized 0..0.48 per side) */
  crop?: SourceCrop;
  /** Optional parent group ID (OBS-style folder) */
  groupId?: string;
  /** Timestamp bumped to replay entrance animation on demand */
  animationTrigger?: number;
}

export interface SourceGroup {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  collapsed?: boolean;
  opacity?: number; // 0..1
}

export interface Scene {
  id: string;
  name: string;
  locked?: boolean;
  groups?: SourceGroup[];
  sources: SceneSource[];
}

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'fadeBlack'
  | 'fadeWhite'
  | 'slide'
  | 'slideRight'
  | 'slideUp'
  | 'slideDown'
  | 'wipe'
  | 'wipeRight'
  | 'wipeUp'
  | 'circleWipe'
  | 'diamondWipe'
  | 'barnDoor'
  | 'zoom'
  | 'zoomOut'
  | 'blurFade'
  | 'flip';

export type TransitionEasing = 'easeOut' | 'easeInOut' | 'linear' | 'bounce';

export interface TransitionPreset {
  id: string;
  name: string;
  type: TransitionType;
  durationMs: number;
  easing: TransitionEasing;
  hotkey?: string;
}

export interface ShortcutBinding {
  transitionKey: string;
  cutKey: string;
  recordKey: string;
  micKey: string;
  camKey: string;
  fitKey: string;
  /** Map sceneId -> KeyboardEvent.code (e.g. 'Digit1', 'F1') */
  sceneKeys: Record<string, string>;
  /** Map sourceId -> KeyboardEvent.code to toggle source visibility */
  sourceKeys: Record<string, string>;
}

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
  liveFps?: number;
  liveBitrateKbps?: number;
  liveFrames?: number;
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
  /** Output panel mode: Simple (easy) vs Avancé (full OBS-style tuning) */
  outputMode?: OutputMode;
  /** Live publication container format (defaults to 'flv' recommended for RTMP/RTMPS) */
  streamFormat?: StreamFormatId;
  /** FFmpeg / live video encoder */
  videoEncoder?: VideoEncoderId;
  /** Audio encoder for live relay */
  audioEncoder?: AudioEncoderId;
  audioSampleRate?: 44100 | 48000;
  rateControl?: RateControlMode;
  crfValue?: number;
  x264Preset?: X264PresetId;
  x264Profile?: X264ProfileId;
  x264Tune?: X264TuneId;
  keyframeIntervalSec?: 1 | 2 | 3 | 4;
  /** Default container for local video recording (defaults to 'mp4') */
  recordingFormat?: RecordingFormatId;
  recordingEncoder?: VideoEncoderId;
  recordingQuality?: RecordingQualityId;
  recordingBitrateKbps?: number;
  recordingAudioBitrateKbps?: 128 | 192 | 256 | 320;
  studioMode: boolean;
  transitionType: TransitionType;
  transitionDurationMs: number;
  transitionEasing?: TransitionEasing;
  transitionPresets?: TransitionPreset[];
  shortcuts?: ShortcutBinding;
  showGuides: boolean;
  relayWsUrl: string;
  /** Require explicit confirmation before leaving the active scene */
  lockSceneSwitch?: boolean;
  /** Audio output device ID for studio monitoring (setSinkId) */
  monitoringOutputDeviceId?: string;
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

export interface StudioRecordingItem {
  id: string;
  name: string;
  blob: Blob;
  mimeType: string;
  format: RecordingFormatId;
  sizeBytes: number;
  createdAt: number;
  durationSec: number;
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
  zoomMin?: number;
  zoomMax?: number;
  zoomHw?: boolean;
  batteryLevel?: number | null;
  batteryCharging?: boolean | null;
  qualityLabel?: string;
  telemetry?: PeerTelemetry;
}

export interface IntercomMessage {
  id: string;
  sender: 'studio' | 'camera';
  senderId: string;
  senderName: string;
  targetId?: string;
  text: string;
  at: number;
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

export type ScriptureLayoutMode =
  | 'lowerThird'
  | 'fullscreen'
  | 'glass'
  | 'splitLeft'
  | 'splitRight'
  | 'topBanner'
  | 'bottomBar'
  | 'centerCard'
  | 'sideColumn'
  | 'tickerScroll'
  | 'worshipGradient'
  | 'goldClassic';

export interface ScriptureOverlayState {
  mode: 'bible' | 'hymn' | 'brochure' | 'letter';
  title: string; // e.g. "Jean 3:16" or "Cantique #1 — À Toi la gloire"
  subtitle: string; // e.g. "Louis Segond (1910)" or "Refrain"
  body: string;
  layout: ScriptureLayoutMode;
  fontFamily: TextFontFamily;
  fontSize: number; // logical canvas px scale hint
  bgOpacity: number;
  accentColor: string;
  backgroundId?: string;
  backgroundImageUrl?: string;
  highlightText?: string;
  highlightColor?: string;
  /** Optional list of verses/strophes enabling direct scrolling from the preview monitor */
  items?: Array<{ label: string; subtitle?: string; body: string }>;
  activeIndex?: number;
  /** Optional manual normalized bounding box (0..1) when resized/moved by operator */
  customRect?: { x: number; y: number; width: number; height: number };
  /** Optional 4-side crop margins (0..0.45) applied to trim the scripture/hymn frame */
  crop?: { top: number; right: number; bottom: number; left: number };
  /** Optional metadata for switching chapters or hymns directly from Preview */
  bibleMeta?: {
    translationSlug: string;
    translationName: string;
    bookNr: number;
    bookName: string;
    chapter: number;
    totalChapters: number;
  };
  hymnId?: string;
}

export interface ScheduledBroadcastItem {
  id: string;
  dayOfWeek: number; // 0 = Dimanche, 1 = Lundi ... 6 = Samedi
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  title: string;
  category:
    | 'live'
    | 'replay'
    | 'radio'
    | 'worship'
    | 'teaching'
    | 'verse'
    | 'interlude';
  sceneId?: string;
  notes?: string;
  enabled: boolean;
  repeatWeekly: boolean;
  specificDate?: string; // optional YYYY-MM-DD
}

export interface ScheduledDailyVerse {
  id: string;
  date: string; // YYYY-MM-DD or day-of-week label
  time: string; // "HH:MM"
  reference: string;
  version: string;
  text: string;
  layout: ScriptureLayoutMode;
  autoDisplay: boolean;
}

export interface ViewerTickerItem {
  id: string;
  author: string;
  platform: LiveChatPlatform;
  text: string;
}

export interface ViewerTickerState {
  enabled: boolean;
  items: ViewerTickerItem[];
  speed: number; // px/s
  bgColor: string;
  accentColor: string;
  position: 'bottom' | 'top';
  label: string;
}

export interface RadioTrack {
  id: string;
  title: string;
  artist: string;
  url: string;
  mediaId?: string; // IndexedDB persistent blob ID so track survives closing the app
  externalUrl?: string; // Direct http(s) link persisted across restarts
  durationSec?: number;
}

export type TvBroadcastMode = 'program' | 'playlist';

export interface TvVideoItem {
  id: string;
  title: string;
  url: string;
  mediaId?: string; // IndexedDB persistent blob ID so video survives closing the app
  externalUrl?: string; // Direct http(s) link persisted across restarts
  durationSec?: number;
  category?: string;
}

export interface ConferenceParticipant {
  id: string;
  name: string;
  role: 'host' | 'speaker' | 'participant';
  muted: boolean;
  camOff: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  joinedAt: number;
}

export type LiveChatPlatform =
  | 'web'
  | 'youtube'
  | 'facebook'
  | 'tiktok'
  | 'instagram'
  | 'whatsapp'
  | 'twitch'
  | 'kick'
  | 'x'
  | 'radio'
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

export interface WhatsAppContact {
  id: string;
  name: string;
  phone: string;
  note?: string;
}

export interface AudioBusSettings {
  studioOutGain: number; // 0..2 (Sortie Logiciel / Direct)
  studioOutMuted: boolean;
  monitorGain: number; // 0..2 (Écoute locale / Casque Régie)
  monitorMuted: boolean;
  radioOutGain: number; // 0..2 (Sortie Auditeurs Radio)
  radioOutMuted: boolean;
  radioMonitorGain: number; // 0..2 (Écoute locale Auto-DJ Radio)
  radioMonitorMuted: boolean;
  tvOutGain: number; // 0..2 (Sortie Téléspectateurs TV)
  tvOutMuted: boolean;
  tvMonitorGain: number; // 0..2 (Écoute locale Programme Vidéo TV)
  tvMonitorMuted: boolean;
}

export type RadioOutputFormat = 'mp3' | 'wav';

export interface RadioStreamConfig {
  streamId: string; // Custom slug for /?radio=<streamId> and /api/radio/stream/<streamId>
  format: RadioOutputFormat;
  sampleRate: 16000 | 24000 | 32000 | 44100 | 48000;
  channels: 1 | 2;
  bitrateKbps: number; // 32..320 kbps for MP3 stream quality
  outputDeviceId?: string; // Optional local headphone/monitor output device (setSinkId)
}
