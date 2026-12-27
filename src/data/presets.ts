import {
  AudioChannelState,
  AudioFilterSettings,
  Scene,
  StreamDestination,
  StudioSettings,
} from '../types/studio';

export const SCENE_BG_STARTING = '/src/assets/images/scene_starting_soon_1797841276209.jpg';
export const SCENE_BG_TALK = '/src/assets/images/scene_talk_studio_1797841275081.jpg';
export const SCENE_BG_MOBILE = '/src/assets/images/scene_mobile_bg_1797841275841.jpg';

export const DEFAULT_FILTERS_MIC: AudioFilterSettings = {
  gainDb: 2,
  highPassEnabled: true,
  highPassFreq: 85,
  lowPassEnabled: false,
  lowPassFreq: 14000,
  noiseGateEnabled: true,
  noiseGateThresholdDb: -48,
  eqEnabled: true,
  eqBassDb: 1.5,
  eqMidDb: 2,
  eqTrebleDb: 2.5,
  compressorEnabled: true,
  compressorThresholdDb: -20,
  compressorRatio: 4,
};

export const DEFAULT_FILTERS_DESKTOP: AudioFilterSettings = {
  gainDb: 0,
  highPassEnabled: false,
  highPassFreq: 40,
  lowPassEnabled: false,
  lowPassFreq: 18000,
  noiseGateEnabled: false,
  noiseGateThresholdDb: -60,
  eqEnabled: false,
  eqBassDb: 0,
  eqMidDb: 0,
  eqTrebleDb: 0,
  compressorEnabled: false,
  compressorThresholdDb: -16,
  compressorRatio: 2,
};

export interface AudioFilterPreset {
  id: string;
  label: string;
  description: string;
  filters: AudioFilterSettings;
}

export const AUDIO_FILTER_PRESETS: AudioFilterPreset[] = [
  {
    id: 'voice-studio',
    label: 'Voix studio',
    description: 'Clarté vocale, coupe-bas 85 Hz et compression douce',
    filters: DEFAULT_FILTERS_MIC,
  },
  {
    id: 'podcast-pro',
    label: 'Podcast chaleureux',
    description: 'Graves présents, noise gate ferme et voix radio',
    filters: {
      gainDb: 3,
      highPassEnabled: true,
      highPassFreq: 95,
      lowPassEnabled: true,
      lowPassFreq: 12500,
      noiseGateEnabled: true,
      noiseGateThresholdDb: -44,
      eqEnabled: true,
      eqBassDb: 4,
      eqMidDb: -1,
      eqTrebleDb: 3,
      compressorEnabled: true,
      compressorThresholdDb: -24,
      compressorRatio: 6,
    },
  },
  {
    id: 'noisy-mobile',
    label: 'Extérieur / Mobile',
    description: 'Coupe les bruits de vent et d’ambiance sur Android et iOS',
    filters: {
      gainDb: 1,
      highPassEnabled: true,
      highPassFreq: 160,
      lowPassEnabled: true,
      lowPassFreq: 8500,
      noiseGateEnabled: true,
      noiseGateThresholdDb: -38,
      eqEnabled: true,
      eqBassDb: -3,
      eqMidDb: 3.5,
      eqTrebleDb: 1.5,
      compressorEnabled: true,
      compressorThresholdDb: -18,
      compressorRatio: 5,
    },
  },
  {
    id: 'flat',
    label: 'Neutre (Désactivé)',
    description: 'Signal brut sans traitement ni égalisation',
    filters: DEFAULT_FILTERS_DESKTOP,
  },
];

export const DEFAULT_AUDIO_CHANNELS: AudioChannelState[] = [
  {
    id: 'mic',
    name: 'Micro / Casque',
    volume: 1.0,
    muted: false,
    monitoring: false,
    filters: DEFAULT_FILTERS_MIC,
  },
  {
    id: 'desktop',
    name: 'Audio écran / Système',
    volume: 0.85,
    muted: false,
    monitoring: false,
    filters: DEFAULT_FILTERS_DESKTOP,
  },
];

export const DEFAULT_SCENES: Scene[] = [
  {
    id: 'scene-live',
    name: 'Écran + Caméra',
    sources: [
      {
        id: 'src-live-bg',
        name: 'Fond studio',
        type: 'image',
        visible: true,
        locked: true,
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        opacity: 1,
        flipX: false,
        maskShape: 'none',
        borderColor: '#3B82F6',
        borderWidth: 0,
        imageUrl: SCENE_BG_TALK,
      },
      {
        id: 'src-live-screen',
        name: 'Capture d’écran',
        type: 'screen',
        visible: true,
        locked: false,
        x: 0.04,
        y: 0.06,
        width: 0.92,
        height: 0.82,
        opacity: 1,
        flipX: false,
        maskShape: 'rounded',
        borderColor: '#2E3643',
        borderWidth: 2,
      },
      {
        id: 'src-live-cam',
        name: 'Caméra principale',
        type: 'camera',
        visible: true,
        locked: false,
        x: 0.72,
        y: 0.56,
        width: 0.24,
        height: 0.36,
        opacity: 1,
        flipX: true,
        maskShape: 'rounded',
        borderColor: '#3B82F6',
        borderWidth: 3,
        facingMode: 'user',
      },
      {
        id: 'src-live-banner',
        name: 'Bandeau présentateur',
        type: 'lowerThird',
        visible: true,
        locked: false,
        x: 0.04,
        y: 0.82,
        width: 0.36,
        height: 0.12,
        opacity: 1,
        flipX: false,
        maskShape: 'rounded',
        borderColor: '#3B82F6',
        borderWidth: 0,
        text: 'Session en direct',
        subText: 'Multiplateforme · HD Temps réel',
        textColor: '#F8FAFC',
        bgColor: '#0F131A',
        bgOpacity: 0.86,
        accentColor: '#3B82F6',
        fontSize: 34,
        fontFamily: 'Manrope',
        styleVariant: 'broadcast',
        animation: 'slideLeft',
        animationSpeed: 0.9,
      },
    ],
  },
  {
    id: 'scene-cam',
    name: 'Caméra plein écran',
    sources: [
      {
        id: 'src-cam-bg',
        name: 'Décor studio',
        type: 'image',
        visible: true,
        locked: true,
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        opacity: 1,
        flipX: false,
        maskShape: 'none',
        borderColor: '#3B82F6',
        borderWidth: 0,
        imageUrl: SCENE_BG_TALK,
      },
      {
        id: 'src-cam-main',
        name: 'Caméra principale',
        type: 'camera',
        visible: true,
        locked: false,
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        opacity: 1,
        flipX: true,
        maskShape: 'none',
        borderColor: '#3B82F6',
        borderWidth: 0,
        facingMode: 'user',
      },
      {
        id: 'src-cam-clock',
        name: 'Horloge direct',
        type: 'clock',
        visible: true,
        locked: false,
        x: 0.82,
        y: 0.05,
        width: 0.14,
        height: 0.08,
        opacity: 0.95,
        flipX: false,
        maskShape: 'rounded',
        borderColor: '#2E3643',
        borderWidth: 1,
        textColor: '#F8FAFC',
        bgColor: '#0D0F12',
        bgOpacity: 0.72,
        fontSize: 30,
      },
    ],
  },
  {
    id: 'scene-starting',
    name: 'Bientôt en direct',
    sources: [
      {
        id: 'src-start-bg',
        name: 'Fond d’attente',
        type: 'image',
        visible: true,
        locked: true,
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        opacity: 1,
        flipX: false,
        maskShape: 'none',
        borderColor: '#3B82F6',
        borderWidth: 0,
        imageUrl: SCENE_BG_STARTING,
      },
      {
        id: 'src-start-title',
        name: 'Titre d’attente',
        type: 'text',
        visible: true,
        locked: false,
        x: 0.18,
        y: 0.36,
        width: 0.64,
        height: 0.16,
        opacity: 1,
        flipX: false,
        maskShape: 'none',
        borderColor: '#3B82F6',
        borderWidth: 0,
        text: 'Le direct commence bientôt',
        fontSize: 72,
        textColor: '#F8FAFC',
        bgColor: '#0D0F12',
        bgOpacity: 0,
        textAlign: 'center',
        fontFamily: 'Manrope',
        styleVariant: 'cinema',
        animation: 'fade',
        animationSpeed: 1.1,
      },
      {
        id: 'src-start-sub',
        name: 'Sous-titre',
        type: 'text',
        visible: true,
        locked: false,
        x: 0.25,
        y: 0.54,
        width: 0.5,
        height: 0.08,
        opacity: 0.9,
        flipX: false,
        maskShape: 'none',
        borderColor: '#3B82F6',
        borderWidth: 0,
        text: 'Installation de l’audio et des sources en cours',
        fontSize: 30,
        textColor: '#CBD5E1',
        bgColor: '#0D0F12',
        bgOpacity: 0,
        textAlign: 'center',
      },
      {
        id: 'src-start-clock',
        name: 'Horloge locale',
        type: 'clock',
        visible: true,
        locked: false,
        x: 0.42,
        y: 0.68,
        width: 0.16,
        height: 0.09,
        opacity: 1,
        flipX: false,
        maskShape: 'rounded',
        borderColor: '#2E3643',
        borderWidth: 1,
        textColor: '#F8FAFC',
        bgColor: '#13161B',
        bgOpacity: 0.78,
        fontSize: 34,
      },
    ],
  },
  {
    id: 'scene-mobile',
    name: 'Portrait Mobile',
    sources: [
      {
        id: 'src-mob-bg',
        name: 'Fond vertical',
        type: 'image',
        visible: true,
        locked: true,
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        opacity: 1,
        flipX: false,
        maskShape: 'none',
        borderColor: '#3B82F6',
        borderWidth: 0,
        imageUrl: SCENE_BG_MOBILE,
      },
      {
        id: 'src-mob-cam',
        name: 'Caméra selfie',
        type: 'camera',
        visible: true,
        locked: false,
        x: 0.08,
        y: 0.1,
        width: 0.84,
        height: 0.52,
        opacity: 1,
        flipX: true,
        maskShape: 'rounded',
        borderColor: '#3B82F6',
        borderWidth: 3,
        facingMode: 'user',
      },
      {
        id: 'src-mob-banner',
        name: 'Bandeau mobile',
        type: 'lowerThird',
        visible: true,
        locked: false,
        x: 0.08,
        y: 0.7,
        width: 0.84,
        height: 0.14,
        opacity: 1,
        flipX: false,
        maskShape: 'rounded',
        borderColor: '#3B82F6',
        borderWidth: 0,
        text: 'En direct depuis mobile',
        subText: 'TikTok · YouTube Shorts · Reels',
        textColor: '#F8FAFC',
        bgColor: '#0F131A',
        bgOpacity: 0.85,
        accentColor: '#E53935',
        fontSize: 36,
        fontFamily: 'Plus Jakarta Sans',
        styleVariant: 'pill',
        animation: 'slideUp',
        animationSpeed: 0.85,
      },
    ],
  },
];

export const DEFAULT_DESTINATIONS: StreamDestination[] = [
  {
    id: 'dest-youtube',
    platform: 'youtube',
    name: 'YouTube Live',
    enabled: true,
    serverUrl: 'rtmp://a.rtmp.youtube.com/live2',
    streamKey: '',
    bitrateKbps: 6000,
    orientation: '16:9',
    status: 'idle',
  },
  {
    id: 'dest-twitch',
    platform: 'twitch',
    name: 'Twitch',
    enabled: true,
    serverUrl: 'rtmp://live.twitch.tv/app',
    streamKey: '',
    bitrateKbps: 6000,
    orientation: '16:9',
    status: 'idle',
  },
  {
    id: 'dest-tiktok',
    platform: 'tiktok',
    name: 'TikTok Live',
    enabled: false,
    serverUrl: 'rtmp://push.tiktokv.com/live',
    streamKey: '',
    bitrateKbps: 4000,
    orientation: '9:16',
    status: 'idle',
  },
  {
    id: 'dest-facebook',
    platform: 'facebook',
    name: 'Facebook Live',
    enabled: false,
    serverUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    streamKey: '',
    bitrateKbps: 4500,
    orientation: '16:9',
    status: 'idle',
  },
  {
    id: 'dest-kick',
    platform: 'kick',
    name: 'Kick',
    enabled: false,
    serverUrl: 'rtmps://fa723fc1b171.global-contribute.live-video.net/app/',
    streamKey: '',
    bitrateKbps: 6000,
    orientation: '16:9',
    status: 'idle',
  },
  {
    id: 'dest-x',
    platform: 'x',
    name: 'X Live',
    enabled: false,
    serverUrl: 'rtmp://va.pscp.tv:80/x',
    streamKey: '',
    bitrateKbps: 4000,
    orientation: '16:9',
    status: 'idle',
  },
];

export const ASPECT_RATIO_OPTIONS: Array<{
  id: StudioSettings['aspectRatio'];
  label: string;
  short: string;
  desc: string;
  cssAspect: string;
}> = [
  { id: '16:9', label: '16:9 Paysage', short: '16:9', desc: 'YouTube · Twitch · TV', cssAspect: '16 / 9' },
  { id: '9:16', label: '9:16 Vertical', short: '9:16', desc: 'TikTok · Reels · Shorts', cssAspect: '9 / 16' },
  { id: '1:1', label: '1:1 Carré', short: '1:1', desc: 'Instagram · LinkedIn', cssAspect: '1 / 1' },
  { id: '4:5', label: '4:5 Portrait', short: '4:5', desc: 'Fil Instagram · Facebook', cssAspect: '4 / 5' },
  { id: '4:3', label: '4:3 Classique', short: '4:3', desc: 'Projecteur · Réunion', cssAspect: '4 / 3' },
];

export const RESOLUTION_OPTIONS: Array<{
  id: StudioSettings['resolution'];
  label: string;
  base: number;
}> = [
  { id: '480p', label: 'SD (480p · Économie)', base: 480 },
  { id: '720p', label: 'HD (720p · Mobile)', base: 720 },
  { id: '1080p', label: 'Full HD (1080p)', base: 1080 },
  { id: '1440p', label: '2K QHD (1440p)', base: 1440 },
  { id: '2160p', label: '4K Ultra HD (2160p)', base: 2160 },
];

export const OUTPUT_FORMAT_OPTIONS: Array<{
  id: StudioSettings['outputFormat'];
  label: string;
  desc: string;
}> = [
  { id: 'mp4-h264', label: 'MP4 · H.264 / AAC (défaut)', desc: 'Compatible Windows / iOS / TV / Montage' },
  { id: 'auto', label: 'Automatique', desc: 'Meilleur codec supporté' },
  { id: 'webm-vp9', label: 'WebM · VP9 / Opus', desc: 'Qualité max · Fichier léger' },
  { id: 'webm-vp8', label: 'WebM · VP8 / Opus', desc: 'Faible latence universelle' },
];

export const RECORDING_FORMAT_OPTIONS: Array<{
  id: NonNullable<StudioSettings['recordingFormat']>;
  label: string;
  desc: string;
}> = [
  { id: 'mp4', label: 'MP4 (H.264 / AAC) · Recommandé', desc: 'Lecture universelle · Windows / iOS / TV' },
  { id: 'mkv', label: 'MKV (Matroska)', desc: 'Idéal contre les coupures' },
  { id: 'mov', label: 'MOV (QuickTime)', desc: 'Compatible macOS / Montage' },
  { id: 'webm', label: 'WebM (VP9 / Opus)', desc: 'Web natif · Fichier léger' },
];

export const STREAM_FORMAT_OPTIONS: Array<{
  id: NonNullable<StudioSettings['streamFormat']>;
  label: string;
  desc: string;
  recommended?: boolean;
}> = [
  {
    id: 'flv',
    label: 'FLV · H.264 / AAC (Recommandé)',
    desc: 'Standard officiel Facebook, YouTube, Twitch, Kick, TikTok',
    recommended: true,
  },
  {
    id: 'mpegts',
    label: 'MPEG-TS · H.264 / AAC',
    desc: 'Relais IP / DVB / serveurs personnalisés',
  },
  {
    id: 'mkv',
    label: 'MKV · Matroska',
    desc: 'Flux tolérant multi-codecs (serveurs compatibles)',
  },
  {
    id: 'mp4',
    label: 'MP4 fragmenté (fMP4)',
    desc: 'Diffusion HTTP / relais compatibles fMP4',
  },
];

export const VIDEO_ENCODER_OPTIONS: Array<{
  id: NonNullable<StudioSettings['videoEncoder']>;
  label: string;
  desc: string;
  hw?: boolean;
}> = [
  {
    id: 'libx264',
    label: 'x264 (H.264 logiciel · Recommandé)',
    desc: 'Compatible avec toutes les plateformes & serveurs',
  },
  {
    id: 'h264_nvenc',
    label: 'NVIDIA NVENC (H.264 matériel)',
    desc: 'GPU NVIDIA requis · charge CPU minimale',
    hw: true,
  },
  {
    id: 'h264_qsv',
    label: 'Intel QuickSync (QSV H.264)',
    desc: 'GPU intégré Intel requis',
    hw: true,
  },
  {
    id: 'h264_vaapi',
    label: 'VA-API (Linux GPU H.264)',
    desc: 'Pilote matériel Linux /dev/dri',
    hw: true,
  },
  {
    id: 'libvpx',
    label: 'VP8 (libvpx)',
    desc: 'Flux WebM/MKV alternatif (non RTMP standard)',
  },
  {
    id: 'copy',
    label: 'Copie directe (Pass-through)',
    desc: 'Sans ré-encodage si le flux entrant est déjà H.264',
  },
];

export const AUDIO_ENCODER_OPTIONS: Array<{
  id: NonNullable<StudioSettings['audioEncoder']>;
  label: string;
  desc: string;
}> = [
  { id: 'aac', label: 'AAC-LC (Recommandé)', desc: 'Standard RTMP / Facebook / YouTube' },
  { id: 'libmp3lame', label: 'MP3 (LAME)', desc: 'Compatibilité audio classique' },
  { id: 'opus', label: 'Opus', desc: 'Haute qualité faible débit (MKV / Web)' },
];

export const X264_PRESET_OPTIONS: Array<{
  id: NonNullable<StudioSettings['x264Preset']>;
  label: string;
}> = [
  { id: 'ultrafast', label: 'ultrafast (CPU minimal · Recommandé)' },
  { id: 'superfast', label: 'superfast (Très léger)' },
  { id: 'veryfast', label: 'veryfast (Équilibré)' },
  { id: 'faster', label: 'faster (Qualité +)' },
  { id: 'fast', label: 'fast (Haute qualité)' },
  { id: 'medium', label: 'medium (Qualité max · CPU élevé)' },
];

export const RECORDING_QUALITY_OPTIONS: Array<{
  id: NonNullable<StudioSettings['recordingQuality']>;
  label: string;
  bitrateKbps: number;
  desc: string;
}> = [
  { id: 'same', label: 'Identique au direct', bitrateKbps: 0, desc: 'Suit le débit du streaming' },
  { id: 'high', label: 'Haute qualité (Recommandé)', bitrateKbps: 8000, desc: '8 Mb/s · Net pour le montage' },
  { id: 'medium', label: 'Équilibrée', bitrateKbps: 4500, desc: '4.5 Mb/s · Bon compromis taille/qualité' },
  { id: 'low', label: 'Légère (économie disque)', bitrateKbps: 2500, desc: '2.5 Mb/s · Fichiers compacts' },
  { id: 'lossless', label: 'Master Pro', bitrateKbps: 14000, desc: '14 Mb/s · Archive haute fidélité' },
];

export const DEFAULT_PERFORMANCE_LIMITS: NonNullable<StudioSettings['performanceLimits']> = {
  ecoMode: false,
  maxPreviewFps: 15,
  maxProgramFps: 30,
  disableChromaKey: false,
  pausePreviewRender: false,
  chromaScale: 0.75,
};

export const DEFAULT_SHORTCUTS: NonNullable<StudioSettings['shortcuts']> = {
  transitionKey: 'Space',
  cutKey: 'KeyC',
  recordKey: 'KeyR',
  micKey: 'KeyM',
  camKey: 'KeyV',
  fitKey: 'KeyF',
  sceneKeys: {},
  sourceKeys: {},
};

export const DEFAULT_TRANSITION_PRESETS: NonNullable<
  StudioSettings['transitionPresets']
> = [
  {
    id: 'preset-fade',
    name: 'Fondu doux',
    type: 'fade',
    durationMs: 400,
    easing: 'easeOut',
  },
  {
    id: 'preset-black',
    name: 'Fondu au noir',
    type: 'fadeBlack',
    durationMs: 700,
    easing: 'easeInOut',
  },
  {
    id: 'preset-slide',
    name: 'Glissement gauche',
    type: 'slide',
    durationMs: 450,
    easing: 'easeOut',
  },
  {
    id: 'preset-zoom',
    name: 'Zoom dynamique',
    type: 'zoom',
    durationMs: 550,
    easing: 'easeInOut',
  },
  {
    id: 'preset-circle',
    name: 'Iris circulaire',
    type: 'circleWipe',
    durationMs: 650,
    easing: 'easeInOut',
  },
  {
    id: 'preset-barn',
    name: 'Portes de scène',
    type: 'barnDoor',
    durationMs: 600,
    easing: 'easeOut',
  },
];

export const DEFAULT_SETTINGS: StudioSettings = {
  aspectRatio: '16:9',
  resolution: '1080p',
  fps: 30,
  videoBitrateKbps: 4500,
  audioBitrateKbps: 128,
  outputFormat: 'mp4-h264',
  outputMode: 'simple',
  streamFormat: 'flv',
  videoEncoder: 'libx264',
  audioEncoder: 'aac',
  audioSampleRate: 44100,
  rateControl: 'CBR',
  crfValue: 23,
  x264Preset: 'ultrafast',
  x264Profile: 'main',
  x264Tune: 'zerolatency',
  keyframeIntervalSec: 2,
  recordingFormat: 'mp4',
  recordingEncoder: 'libx264',
  recordingQuality: 'high',
  recordingBitrateKbps: 8000,
  recordingAudioBitrateKbps: 192,
  studioMode: true,
  transitionType: 'fade',
  transitionDurationMs: 350,
  transitionEasing: 'easeOut',
  transitionPresets: DEFAULT_TRANSITION_PRESETS,
  shortcuts: DEFAULT_SHORTCUTS,
  showGuides: false,
  relayWsUrl: '',
  lockSceneSwitch: false,
  performanceLimits: DEFAULT_PERFORMANCE_LIMITS,
};

export function getCanvasDimensions(
  aspectRatio: StudioSettings['aspectRatio'],
  resolution: StudioSettings['resolution']
): { width: number; height: number } {
  const base =
    resolution === '2160p'
      ? 2160
      : resolution === '1440p'
        ? 1440
        : resolution === '1080p'
          ? 1080
          : resolution === '720p'
            ? 720
            : 480;
  const roundEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);

  switch (aspectRatio) {
    case '16:9':
      return { width: roundEven((base * 16) / 9), height: base };
    case '9:16':
      return { width: base, height: roundEven((base * 16) / 9) };
    case '1:1':
      return { width: base, height: base };
    case '4:5':
      return { width: base, height: roundEven((base * 5) / 4) };
    case '4:3':
      return { width: roundEven((base * 4) / 3), height: base };
    default:
      return { width: roundEven((base * 16) / 9), height: base };
  }
}
