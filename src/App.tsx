import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Crop,
  Disc,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal,
  Folder,
  FolderMinus,
  FolderOpen,
  FolderPlus,
  Gamepad2,
  Grid,
  History,
  Keyboard,
  Layers,
  LayoutGrid,
  Lock,
  Maximize2,
  Menu,
  MessageCircle,
  MessageSquarePlus,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  MonitorPlay,
  Music,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  Presentation,
  Radio,
  RectangleHorizontal,
  RectangleVertical,
  Redo2,
  RefreshCw,
  RotateCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Tv,
  Undo2,
  Unlock,
  Users,
  Calendar,
  FileText,
  Headphones,
  Palette,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import Hls from 'hls.js';
import { AudioFiltersModal } from './components/AudioFiltersModal';
import { AudioMixer } from './components/AudioMixer';
import { BibleHymnsModal } from './components/BibleHymnsModal';
import { CameraHubModal } from './components/CameraHubModal';
import { CameraReturnModal } from './components/CameraReturnModal';
import { CanvasViewport } from './components/CanvasViewport';
import { ContextMenu, ContextMenuItem } from './components/ContextMenu';
import { ChannelPlayer } from './components/ChannelPlayer';
import { DestinationsModal } from './components/DestinationsModal';
import { DevicesModal } from './components/DevicesModal';
import { DuplexModal } from './components/DuplexModal';
import { FeedbackModal } from './components/FeedbackModal';
import { HistoryModal } from './components/HistoryModal';
import { LayoutPanelModal } from './components/LayoutPanelModal';
import { LicenseModal } from './components/LicenseModal';
import { LiveChatModal } from './components/LiveChatModal';
import { MultiviewWall } from './components/MultiviewWall';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PerformanceModal } from './components/PerformanceModal';
import { ProjectModal } from './components/ProjectModal';
import { ProjectorConfig, ProjectorModal } from './components/ProjectorModal';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutsTransitionsModal } from './components/ShortcutsTransitionsModal';
import { SourceModal } from './components/SourceModal';
import { ConferenceModal } from './components/ConferenceModal';
import { PreLiveMonitorModal } from './components/PreLiveMonitorModal';
import { RadioModal } from './components/RadioModal';
import { TvChannelModal } from './components/TvChannelModal';
import { ScheduleModal } from './components/ScheduleModal';
import { useStudioOwnerAuth } from './components/StudioOwnerGate';
import { TemplatesModal } from './components/TemplatesModal';
import { UserManagementModal } from './components/UserManagementModal';
import { VideoStudioModal } from './components/VideoStudioModal';
import { VirtualSetsModal } from './components/VirtualSetsModal';
import { WorshipPresetsModal } from './components/WorshipPresetsModal';
import { WorshipPreset } from './data/worshipPresets';
import { ParsedBibleRef } from './data/bibleBooks';
import { saveCustomBibleVersions } from './data/bibleVersions';
import {
  MAX_HISTORY_SNAPSHOTS,
  StudioHistoryEntry,
  buildSnapshotFingerprint,
  createHistoryEntry,
  formatSavedTime,
  loadHistoryEntries,
  saveHistoryEntries,
} from './data/historyStore';
import {
  DEFAULT_LAYOUT_CONFIG,
  DockPanelId,
  PANEL_META,
  StudioLayoutConfig,
  clampNumber,
  getAutoDockHeight,
  getAutoSideWidth,
  loadLayoutConfig,
  resolveUiScale,
  saveLayoutConfig,
} from './data/layoutConfig';
import {
  OfflineBibleChapter,
  getOfflineChapter,
  saveOfflineChapter,
} from './data/bibleOfflineStore';
import { Hymn, loadHymns, saveHymns } from './data/hymns';
import { loadAllHymnsOffline, saveAllHymnsOffline } from './data/hymnsOfflineStore';
import {
  ASPECT_RATIO_OPTIONS,
  DEFAULT_AUDIO_CHANNELS,
  DEFAULT_DESTINATIONS,
  DEFAULT_PERFORMANCE_LIMITS,
  DEFAULT_SCENES,
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUTS,
  DEFAULT_TRANSITION_PRESETS,
  getCanvasDimensions,
} from './data/presets';
import { FONT_OPTIONS, TRANSITION_OPTIONS } from './data/textTemplates';
import { VirtualSetPreset } from './data/virtualSets';
import { StudioAudioEngine } from './engine/audioEngine';
import {
  CameraFeedItem,
  CameraReturnConfig,
  renderCameraReturnCanvas,
} from './engine/cameraReturnRenderer';
import {
  RenderMediaSources,
  TransitionState,
  renderSceneToCanvas,
} from './engine/compositor';
import {
  DuplexHostController,
  generateClientRoomId,
  generateInviteToken,
} from './engine/duplexClient';
import {
  EnumeratedMediaDevices,
  listMediaDevices,
  MediaDeviceOption,
  selectSupportedRecorderMime,
  startAudioOutputCaptureStream,
  startCameraStream,
  startGameCaptureStream,
  startMicrophoneStream,
  startScreenShareStream,
  stopStream,
} from './engine/mediaManager';
import { useBibleSpeechListener } from './hooks/useBibleSpeechListener';
import {
  AspectRatioMode,
  AudioBusSettings,
  AudioChannelId,
  AudioChannelState,
  AudioFilterSettings,
  DuplexGuestInfo,
  FollowedChannel,
  IntercomMessage,
  LiveChatMessage,
  LiveChatPlatform,
  PerformanceLimits,
  PerformanceStats,
  RadioStreamConfig,
  RadioTrack,
  Scene,
  SceneSource,
  ScheduledBroadcastItem,
  ScheduledDailyVerse,
  ScriptureOverlayState,
  SourceFitMode,
  SourceGroup,
  SourceType,
  StreamDestination,
  StudioRecordingItem,
  StudioSettings,
  TallyState,
  TextFontFamily,
  TransitionEasing,
  TransitionPreset,
  TransitionType,
  TvBroadcastMode,
  TvVideoItem,
  ViewerTickerState,
} from './types/studio';
import {
  deleteLocalMedia,
  formatMediaTime,
  getLocalMedia,
  hydratePersistedMedia,
  registerLocalMedia,
} from './utils/mediaStore';
import { CastFlowProjectFile } from './utils/projectFile';
import { BroadcastStreamOverlay, parseStreamLink } from './utils/streamLinks';

const PLATFORM_SHORT_LABELS: Record<StreamDestination['platform'], string> = {
  youtube: 'YT',
  twitch: 'TW',
  kick: 'KK',
  facebook: 'FB',
  tiktok: 'TT',
  x: 'X',
  custom: 'RTMP',
};

const PLATFORM_BADGE_COLORS: Record<StreamDestination['platform'], string> = {
  youtube: '#DC2626',
  twitch: '#7C3AED',
  kick: '#16A34A',
  facebook: '#2563EB',
  tiktok: '#E11D48',
  x: '#475569',
  custom: '#3B82F6',
};

const STORAGE_KEY = 'castflow-studio-v1';
const CHANNELS_STORAGE_KEY = 'castflow-followed-channels';

function loadFollowedChannels(): FollowedChannel[] {
  try {
    const raw = localStorage.getItem(CHANNELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

type MobileTab = 'scenes' | 'sources' | 'audio' | 'streams' | 'controls';

interface PersistedState {
  scenes: Scene[];
  audioChannels: AudioChannelState[];
  destinations: StreamDestination[];
  settings: StudioSettings;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        scenes: DEFAULT_SCENES,
        audioChannels: DEFAULT_AUDIO_CHANNELS,
        destinations: DEFAULT_DESTINATIONS,
        settings: DEFAULT_SETTINGS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      scenes:
        Array.isArray(parsed.scenes) && parsed.scenes.length > 0
          ? parsed.scenes
          : DEFAULT_SCENES,
      audioChannels:
        Array.isArray(parsed.audioChannels) && parsed.audioChannels.length > 0
          ? parsed.audioChannels
          : DEFAULT_AUDIO_CHANNELS,
      destinations:
        Array.isArray(parsed.destinations) && parsed.destinations.length > 0
          ? parsed.destinations
          : DEFAULT_DESTINATIONS,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        // Never prompt for confirmation when switching scenes
        lockSceneSwitch: false,
      },
    };
  } catch {
    return {
      scenes: DEFAULT_SCENES,
      audioChannels: DEFAULT_AUDIO_CHANNELS,
      destinations: DEFAULT_DESTINATIONS,
      settings: DEFAULT_SETTINGS,
    };
  }
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function isSameScripture(
  a: ScriptureOverlayState | null,
  b: ScriptureOverlayState | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.mode === b.mode &&
    a.title === b.title &&
    a.subtitle === b.subtitle &&
    a.body === b.body &&
    a.layout === b.layout &&
    a.fontFamily === b.fontFamily &&
    a.fontSize === b.fontSize &&
    a.bgOpacity === b.bgOpacity &&
    a.accentColor === b.accentColor
  );
}

function cloneScene(scene: Scene): Scene {
  return JSON.parse(JSON.stringify(scene)) as Scene;
}

function areScenesEqual(a: Scene, b: Scene): boolean {
  if (a.id !== b.id || a.name !== b.name) return false;
  if (a.sources.length !== b.sources.length) return false;
  return JSON.stringify(a.sources) === JSON.stringify(b.sources);
}

/**
 * Strips ephemeral blob: URLs and huge embedded slide images before writing to
 * localStorage so saves stay fast and never overflow the 5 MB quota.
 * All linked files are stored in IndexedDB and restored automatically on startup.
 */
function sanitizeScenesForStorage(list: Scene[]): Scene[] {
  return list.map((sc) => ({
    ...sc,
    sources: sc.sources.map((src) => {
      if (src.type === 'image' && src.mediaId) {
        if (
          src.imageUrl &&
          (src.imageUrl.startsWith('blob:') || src.imageUrl.length > 32768)
        ) {
          return { ...src, imageUrl: undefined };
        }
      }
      if (src.type === 'presentation' && src.mediaId && src.slides?.length) {
        return {
          ...src,
          slides: src.slides.map((sl) =>
            sl.imageUrl &&
            (sl.imageUrl.startsWith('blob:') || sl.imageUrl.length > 24576)
              ? { ...sl, imageUrl: undefined }
              : sl
          ),
        };
      }
      return src;
    }),
  }));
}

export default function App() {
  const initialRef = useRef<PersistedState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialState();
  }

  const [scenes, setScenes] = useState<Scene[]>(initialRef.current.scenes);
  const [previewSceneId, setPreviewSceneId] = useState<string>(
    initialRef.current.scenes[0]?.id || DEFAULT_SCENES[0].id
  );
  // Frozen immutable snapshot — Programme NEVER mutates from Aperçu edits until Transition is pressed
  const [programScene, setProgramScene] = useState<Scene>(() =>
    cloneScene(initialRef.current!.scenes[0] || DEFAULT_SCENES[0])
  );
  const programSceneRef = useRef<Scene>(programScene);
  programSceneRef.current = programScene;
  const scenesRef = useRef<Scene[]>(scenes);
  scenesRef.current = scenes;
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  const [audioChannels, setAudioChannels] = useState<AudioChannelState[]>(
    initialRef.current.audioChannels
  );
  const [destinations, setDestinations] = useState<StreamDestination[]>(
    initialRef.current.destinations
  );
  const [settings, setSettings] = useState<StudioSettings>(
    initialRef.current.settings
  );
  const [mediaHydrationTick, setMediaHydrationTick] = useState(0);

  // Live hardware capture states
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>(
    'user'
  );
  const [screenActive, setScreenActive] = useState(false);
  const [screenAudioActive, setScreenAudioActive] = useState(false);
  const [micActive, setMicActive] = useState(false);

  // Broadcast & recording states
  const [isLive, setIsLive] = useState(false);
  const [liveSec, setLiveSec] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [measuredFps, setMeasuredFps] = useState<number>(30);

  // UI modals & mobile navigation
  const [mobileTab, setMobileTab] = useState<MobileTab>('scenes');
  const [activeFilterChannelId, setActiveFilterChannelId] =
    useState<AudioChannelId | null>(null);
  const [showDestinations, setShowDestinations] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showDuplex, setShowDuplex] = useState(false);
  const [showCameraHub, setShowCameraHub] = useState(false);
  const [showCameraReturn, setShowCameraReturn] = useState(false);
  const [showDevices, setShowDevices] = useState(false);
  const [showMultiview, setShowMultiview] = useState(false);
  const [showBible, setShowBible] = useState(false);
  const [showLiveChat, setShowLiveChat] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showProject, setShowProject] = useState(false);
  const [showLayout, setShowLayout] = useState(false);
  const [showVirtualSets, setShowVirtualSets] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showPerformance, setShowPerformance] = useState(false);
  const [showProjector, setShowProjector] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showVideoStudio, setShowVideoStudio] = useState(false);
  const [showWorshipPresets, setShowWorshipPresets] = useState(false);
  const [activeWorshipPresetId, setActiveWorshipPresetId] = useState<string | undefined>(undefined);
  const [showPreLiveMonitor, setShowPreLiveMonitor] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduleInitialTab, setScheduleInitialTab] = useState<'program' | 'verses'>('program');
  const [showRadio, setShowRadio] = useState(false);
  const [showTvChannel, setShowTvChannel] = useState(false);
  const [showConference, setShowConference] = useState(false);
  const [showQuickLyricsBar, setShowQuickLyricsBar] = useState(false);
  const [bottomStripLarge, setBottomStripLarge] = useState<boolean>(() => {
    try {
      return localStorage.getItem('jtstudio-bottom-strip-large') === '1';
    } catch {
      return false;
    }
  });
  const [quickLyricsDraft, setQuickLyricsDraft] = useState('');
  const [quickLyricsIndex, setQuickLyricsIndex] = useState(0);
  const [videoStudioRecId, setVideoStudioRecId] = useState<string | null>(null);
  const [recentRecordings, setRecentRecordings] = useState<StudioRecordingItem[]>([]);
  const [liveChatInitialTab, setLiveChatInitialTab] = useState<'live' | 'whatsapp'>('live');
  const [cropMode, setCropMode] = useState(false);
  const [gameActive, setGameActive] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    title?: string;
    items: ContextMenuItem[];
  } | null>(null);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const ownerAuth = useStudioOwnerAuth();
  const [showOwnerMenu, setShowOwnerMenu] = useState(false);
  const [showUsersModal, setShowUsersModal] = useState(false);
  useEffect(() => {
    if (!ownerAuth.isPrimaryAdmin && showUsersModal) {
      setShowUsersModal(false);
    }
  }, [ownerAuth.isPrimaryAdmin, showUsersModal]);
  const [ownerMenuTab, setOwnerMenuTab] = useState<'members' | 'devices'>('members');
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberLabel, setNewMemberLabel] = useState('');
  const [newMemberPassword, setNewMemberPassword] = useState('');
  const [memberActionBusy, setMemberActionBusy] = useState(false);
  const [intercomMessages, setIntercomMessages] = useState<IntercomMessage[]>([]);
  const [unreadIntercomCount, setUnreadIntercomCount] = useState(0);
  const showCameraHubRef = useRef(false);
  useEffect(() => {
    showCameraHubRef.current = showCameraHub;
    if (showCameraHub) {
      setUnreadIntercomCount(0);
    }
  }, [showCameraHub]);
  const [perfStats, setPerfStats] = useState<PerformanceStats>({
    fps: 0,
    targetFps: 30,
    renderMs: 0,
    cpuPct: 0,
    gpuPct: 0,
    memoryMb: null,
    droppedFrames: 0,
    activeSources: 0,
    activeVideos: 0,
    chromaCount: 0,
    gpuRenderer: null,
  });
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<number | null>(null);
  const [historyEntries, setHistoryEntries] = useState<StudioHistoryEntry[]>(
    () => loadHistoryEntries()
  );
  const [historyIndex, setHistoryIndex] = useState<number>(() => {
    const loaded = loadHistoryEntries();
    return loaded.length > 0 ? 0 : -1;
  });
  const isRestoringHistoryRef = useRef(false);
  const historyDebounceRef = useRef<number | null>(null);
  const [pendingSceneLeave, setPendingSceneLeave] = useState<{
    kind: 'preview' | 'transition' | 'tbar' | 'delete';
    targetSceneId?: string;
    overrideType?: TransitionType;
    targetName: string;
    fromName: string;
  } | null>(null);
  const [localFullscreenTarget, setLocalFullscreenTarget] = useState<
    'program' | 'preview' | string | null
  >(null);
  const localFsOverlayRef = useRef<HTMLDivElement | null>(null);
  const localFsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [projectorConfig, setProjectorConfig] = useState<ProjectorConfig>(() => ({
    active: false,
    roomId: generateClientRoomId(),
    target: 'program',
    fps: 10,
    quality: 0.65,
  }));
  const [projectorViewers, setProjectorViewers] = useState(0);
  const [projectorWsConnected, setProjectorWsConnected] = useState(false);
  const projectorWsRef = useRef<WebSocket | null>(null);
  const projectorBcRef = useRef<BroadcastChannel | null>(null);
  const projectorOffscreenRef = useRef<HTMLCanvasElement | null>(null);
  const projectorScaleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraReturnConfig, setCameraReturnConfig] =
    useState<CameraReturnConfig>(() => {
      const defaults: CameraReturnConfig = {
        active: false,
        roomId: generateClientRoomId(),
        fps: 10,
        quality: 0.65,
        layoutMode: 'auto',
        customCols: 2,
        pinnedFeedId: null,
        hiddenFeedIds: [],
        feedOrder: [],
        tileAspect: '16:9',
        gap: 10,
        showLabels: true,
        showTally: true,
        showBattery: true,
        showClock: true,
        mirrorAll: false,
        bgColor: '#090B0E',
      };
      try {
        const raw = localStorage.getItem('castflow-camera-return-v1');
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<CameraReturnConfig>;
          return {
            ...defaults,
            ...parsed,
            active: false, // require explicit start each session
            roomId: parsed.roomId || defaults.roomId,
          };
        }
      } catch {
        // ignore
      }
      return defaults;
    });
  const [camReturnViewers, setCamReturnViewers] = useState(0);
  const [camReturnWsConnected, setCamReturnWsConnected] = useState(false);
  const camReturnWsRef = useRef<WebSocket | null>(null);
  const camReturnBcRef = useRef<BroadcastChannel | null>(null);
  const camReturnCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [renameGroupDraft, setRenameGroupDraft] = useState('');
  const [layoutConfig, setLayoutConfig] = useState<StudioLayoutConfig>(() =>
    loadLayoutConfig()
  );
  const [viewport, setViewport] = useState<{ width: number; height: number }>(
    () => ({
      width: typeof window !== 'undefined' ? window.innerWidth : 1440,
      height: typeof window !== 'undefined' ? window.innerHeight : 900,
    })
  );
  const [projectName, setProjectName] = useState(
    () => localStorage.getItem('castflow-project-name') || 'Mon projet JT STUDIO 2026'
  );
  // JT STUDIO 2026 — Schedule, Daily Verses, Viewer Ticker & 24/7 Web Radio
  const [scheduleItems, setScheduleItems] = useState<ScheduledBroadcastItem[]>(() => {
    try {
      const raw = localStorage.getItem('jtstudio-schedule-items');
      return raw ? (JSON.parse(raw) as ScheduledBroadcastItem[]) : [];
    } catch {
      return [];
    }
  });
  const [dailyVerses, setDailyVerses] = useState<ScheduledDailyVerse[]>(() => {
    try {
      const raw = localStorage.getItem('jtstudio-daily-verses');
      return raw ? (JSON.parse(raw) as ScheduledDailyVerse[]) : [];
    } catch {
      return [];
    }
  });
  const [scheduleAutomationEnabled, setScheduleAutomationEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('jtstudio-schedule-auto') === '1';
    } catch {
      return false;
    }
  });
  const lastTriggeredScheduleRef = useRef<string>('');
  const lastTriggeredVerseRef = useRef<string>('');
  const [viewerTicker, setViewerTicker] = useState<ViewerTickerState>({
    enabled: false,
    items: [],
    speed: 95,
    bgColor: '#0F172A',
    accentColor: '#3B82F6',
    position: 'bottom',
    label: 'EN DIRECT · COMMENTAIRES',
  });
  const DEFAULT_AUDIO_BUSES: AudioBusSettings = {
    studioOutGain: 1.0,
    studioOutMuted: false,
    monitorGain: 1.0,
    monitorMuted: false,
    radioOutGain: 1.0,
    radioOutMuted: false,
    radioMonitorGain: 0.85,
    radioMonitorMuted: false,
    tvOutGain: 1.0,
    tvOutMuted: false,
    tvMonitorGain: 0.85,
    tvMonitorMuted: false,
  };
  const [audioBuses, setAudioBuses] = useState<AudioBusSettings>(() => {
    try {
      const raw = localStorage.getItem('jtstudio-audio-buses');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioBusSettings>;
        return { ...DEFAULT_AUDIO_BUSES, ...parsed };
      }
    } catch {
      // ignore
    }
    return DEFAULT_AUDIO_BUSES;
  });
  const audioBusesRef = useRef<AudioBusSettings>(audioBuses);
  const autoDjMonitorGainRef = useRef<GainNode | null>(null);
  const tvPlaylistMonitorGainRef = useRef<GainNode | null>(null);

  const handleUpdateAudioBuses = useCallback((patch: Partial<AudioBusSettings>) => {
    setAudioBuses((prev) => {
      const next = { ...prev, ...patch };
      audioBusesRef.current = next;
      try {
        localStorage.setItem('jtstudio-audio-buses', JSON.stringify(next));
      } catch {
        // ignore
      }
      audioEngineRef.current?.setBusGains({
        studioOutGain: next.studioOutGain,
        studioOutMuted: next.studioOutMuted,
        monitorGain: next.monitorGain,
        monitorMuted: next.monitorMuted,
      });
      if (autoDjMonitorGainRef.current && autoDjCtxRef.current) {
        autoDjMonitorGainRef.current.gain.setTargetAtTime(
          next.radioMonitorMuted ? 0 : next.radioMonitorGain,
          autoDjCtxRef.current.currentTime,
          0.02
        );
      }
      if (tvPlaylistMonitorGainRef.current && tvPlaylistAudioCtxRef.current) {
        tvPlaylistMonitorGainRef.current.gain.setTargetAtTime(
          next.tvMonitorMuted ? 0 : next.tvMonitorGain,
          tvPlaylistAudioCtxRef.current.currentTime,
          0.02
        );
      }
      return next;
    });
  }, []);

  useEffect(() => {
    audioBusesRef.current = audioBuses;
    audioEngineRef.current?.setBusGains({
      studioOutGain: audioBuses.studioOutGain,
      studioOutMuted: audioBuses.studioOutMuted,
      monitorGain: audioBuses.monitorGain,
      monitorMuted: audioBuses.monitorMuted,
    });
  }, [audioBuses]);

  const [radioOnAir, setRadioOnAir] = useState(false);
  const [radioWsStatus, setRadioWsStatus] = useState<
    'connecting' | 'connected' | 'reconnecting' | 'offline'
  >('offline');
  const [radioListeners, setRadioListeners] = useState(0);
  const [radioStationName, setRadioStationName] = useState(
    () => localStorage.getItem('jtstudio-radio-name') || 'JT STUDIO 2026 Radio'
  );
  const [radioStationSlogan, setRadioStationSlogan] = useState(
    () => localStorage.getItem('jtstudio-radio-slogan') || 'Louange, Parole & Direct 24h/24'
  );
  const [radioNowPlaying, setRadioNowPlaying] = useState(
    () => localStorage.getItem('jtstudio-radio-now-playing') || 'Programme en direct'
  );
  const [radioTracks, setRadioTracks] = useState<RadioTrack[]>([]);
  const [radioLoop, setRadioLoop] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jtstudio-radio-loop');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const radioLoopRef = useRef<boolean>(radioLoop);
  useEffect(() => {
    radioLoopRef.current = radioLoop;
    try {
      localStorage.setItem('jtstudio-radio-loop', radioLoop ? '1' : '0');
    } catch {
      // ignore
    }
  }, [radioLoop]);
  const [radioActiveTrackId, setRadioActiveTrackId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('jtstudio-radio-active-track') || null;
    } catch {
      return null;
    }
  });
  const radioHydratedRef = useRef(false);
  const [radioAudioLevel, setRadioAudioLevel] = useState(0);
  const radioWsRef = useRef<WebSocket | null>(null);
  const radioRecorderRef = useRef<MediaRecorder | null>(null);
  const radioPcmStopRef = useRef<(() => void) | null>(null);
  const radioPingTimerRef = useRef<number | null>(null);
  const radioReconnectTimerRef = useRef<number | null>(null);
  const radioWantedOnAirRef = useRef(false);
  const radioActiveSourceRef = useRef<'studio' | 'autodj' | 'tv'>('studio');
  const [tvAudioToRadio, setTvAudioToRadio] = useState<boolean>(() => {
    try {
      return localStorage.getItem('jtstudio-tv-audio-to-radio') === '1';
    } catch {
      return false;
    }
  });
  const tvAudioToRadioRef = useRef<boolean>(tvAudioToRadio);
  const [radioSourceMode, setRadioSourceMode] = useState<'studio' | 'autodj' | 'tv'>('studio');
  const [radioStreamConfig, setRadioStreamConfig] = useState<RadioStreamConfig>(() => {
    const fallback: RadioStreamConfig = {
      streamId: '',
      format: 'wav',
      sampleRate: 24000,
      channels: 1,
      bitrateKbps: 128,
      outputDeviceId: '',
    };
    try {
      const raw = localStorage.getItem('jtstudio-radio-stream-config');
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<RadioStreamConfig>;
      const validRates = [16000, 24000, 32000, 44100, 48000];
      const savedBr = Number(parsed.bitrateKbps);
      return {
        streamId:
          typeof parsed.streamId === 'string' && /^[A-Za-z0-9_-]{0,32}$/.test(parsed.streamId)
            ? parsed.streamId
            : '',
        format: parsed.format === 'mp3' ? 'mp3' : 'wav',
        sampleRate: validRates.includes(Number(parsed.sampleRate))
          ? (Number(parsed.sampleRate) as RadioStreamConfig['sampleRate'])
          : 24000,
        channels: parsed.channels === 2 ? 2 : 1,
        bitrateKbps:
          Number.isFinite(savedBr) && savedBr >= 32 && savedBr <= 320
            ? Math.round(savedBr)
            : 128,
        outputDeviceId: typeof parsed.outputDeviceId === 'string' ? parsed.outputDeviceId : '',
      };
    } catch {
      return fallback;
    }
  });
  const radioStreamConfigRef = useRef<RadioStreamConfig>(radioStreamConfig);
  useEffect(() => {
    radioStreamConfigRef.current = radioStreamConfig;
  }, [radioStreamConfig]);
  useEffect(() => {
    tvAudioToRadioRef.current = tvAudioToRadio;
  }, [tvAudioToRadio]);
  const radioTracksRef = useRef<RadioTrack[]>([]);
  const radioStationNameRef = useRef(radioStationName);
  const radioStationSloganRef = useRef(radioStationSlogan);
  const radioNowPlayingRef = useRef(radioNowPlaying);
  const autoDjAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoDjCtxRef = useRef<AudioContext | null>(null);
  const autoDjTrackIdxRef = useRef<number>(0);

  const [tvOnAir, setTvOnAir] = useState(false);
  const [tvWsStatus, setTvWsStatus] = useState<
    'connecting' | 'connected' | 'reconnecting' | 'offline'
  >('offline');
  const [tvViewers, setTvViewers] = useState(0);
  const [tvAudioLevel, setTvAudioLevel] = useState(0);
  const [tvChannelName, setTvChannelName] = useState(
    () => localStorage.getItem('jtstudio-tv-name') || 'JT STUDIO 2026 TV'
  );
  const [tvChannelSlogan, setTvChannelSlogan] = useState(
    () => localStorage.getItem('jtstudio-tv-slogan') || 'Votre chaîne en direct 24h/24'
  );
  const [tvNowPlaying, setTvNowPlaying] = useState(
    () => localStorage.getItem('jtstudio-tv-now-playing') || 'Émission en direct'
  );
  const [tvBitrateKbps, setTvBitrateKbps] = useState<number>(() => {
    const saved = Number(localStorage.getItem('jtstudio-tv-bitrate'));
    return Number.isFinite(saved) && saved >= 100 ? saved : 1500;
  });
  const [tvBroadcastMode, setTvBroadcastMode] = useState<TvBroadcastMode>(() => {
    try {
      return localStorage.getItem('jtstudio-tv-mode') === 'playlist' ? 'playlist' : 'program';
    } catch {
      return 'program';
    }
  });
  const [tvVideoPlaylist, setTvVideoPlaylist] = useState<TvVideoItem[]>([]);
  const [tvActiveVideoId, setTvActiveVideoId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('jtstudio-tv-active-video') || null;
    } catch {
      return null;
    }
  });
  const [tvPlaylistLoop, setTvPlaylistLoop] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jtstudio-tv-loop');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const tvHydratedRef = useRef(false);
  const tvWsRef = useRef<WebSocket | null>(null);
  const tvRecorderRef = useRef<MediaRecorder | null>(null);
  const tvPcmStopRef = useRef<(() => void) | null>(null);
  const tvFrameTimerRef = useRef<number | null>(null);
  const tvFrameWorkerRef = useRef<Worker | null>(null);
  const tvPushFrameRef = useRef<(() => void) | null>(null);
  const tvFrameCountRef = useRef<number>(0);
  const tvFpsTickRef = useRef<number>(0);
  const tvPingTimerRef = useRef<number | null>(null);
  const tvReconnectTimerRef = useRef<number | null>(null);
  const tvWantedOnAirRef = useRef(false);
  const [tvFramesPerSec, setTvFramesPerSec] = useState<number>(0);
  const [tvCaptureError, setTvCaptureError] = useState<string | null>(null);
  const messageLiveAudioRef = useRef<HTMLAudioElement | null>(null);
  const [messageLiveAudio, setMessageLiveAudio] = useState<{
    title: string;
    artist: string;
    url: string;
    playing: boolean;
  } | null>(null);
  const tvPlaylistVideoRef = useRef<HTMLVideoElement | null>(null);
  const tvPlaylistAudioCtxRef = useRef<AudioContext | null>(null);
  const tvPlaylistMediaSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const tvBroadcastModeRef = useRef<TvBroadcastMode>(tvBroadcastMode);
  const tvVideoPlaylistRef = useRef<TvVideoItem[]>([]);
  const tvActiveVideoIdRef = useRef<string | null>(tvActiveVideoId);
  const tvPlaylistLoopRef = useRef(true);
  const tvBitrateKbpsRef = useRef(tvBitrateKbps);
  const tvChannelNameRef = useRef(tvChannelName);
  const tvChannelSloganRef = useRef(tvChannelSlogan);
  const tvNowPlayingRef = useRef(tvNowPlaying);
  const [showLicense, setShowLicense] = useState(false);
  const [chatConnected, setChatConnected] = useState(false);
  const [chatMessages, setChatMessages] = useState<LiveChatMessage[]>([]);
  const chatWsRef = useRef<WebSocket | null>(null);
  const [renamingSceneId, setRenamingSceneId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [availableMics, setAvailableMics] = useState<MediaDeviceOption[]>([]);
  const [activeCamDeviceIds, setActiveCamDeviceIds] = useState<string[]>([]);
  const [hymns, setHymns] = useState<Hymn[]>(() => loadHymns());
  const [liveScripture, setLiveScripture] =
    useState<ScriptureOverlayState | null>(null);
  const [previewScripture, setPreviewScripture] =
    useState<ScriptureOverlayState | null>(null);
  const [bibleVoiceEnabled, setBibleVoiceEnabled] = useState(false);
  const [pendingVoiceRef, setPendingVoiceRef] = useState<ParsedBibleRef | null>(
    null
  );
  const [followedChannels, setFollowedChannels] = useState<FollowedChannel[]>(
    () => loadFollowedChannels()
  );
  const [activeEmbedPreview, setActiveEmbedPreview] = useState<{
    name: string;
    url: string;
    muted: boolean;
    expanded?: boolean;
  } | null>(null);
  const [duplexRoomId, setDuplexRoomId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('castflow-duplex-room');
      if (saved && /^[A-Za-z0-9_-]{6,32}$/.test(saved)) return saved;
    } catch {
      // ignore
    }
    const fresh = generateClientRoomId();
    try {
      localStorage.setItem('castflow-duplex-room', fresh);
    } catch {
      // ignore
    }
    return fresh;
  });
  const effectiveRadioRoomId = /^[A-Za-z0-9_-]{6,32}$/.test(radioStreamConfig.streamId)
    ? radioStreamConfig.streamId
    : duplexRoomId;
  const effectiveRadioRoomIdRef = useRef<string>(effectiveRadioRoomId);
  useEffect(() => {
    effectiveRadioRoomIdRef.current = effectiveRadioRoomId;
  }, [effectiveRadioRoomId]);
  const [tvStreamId, setTvStreamId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('jtstudio-tv-stream-id') || '';
      return /^[A-Za-z0-9_-]{3,40}$/.test(saved) ? saved : '';
    } catch {
      return '';
    }
  });
  const effectiveTvRoomId = /^[A-Za-z0-9_-]{3,40}$/.test(tvStreamId)
    ? tvStreamId
    : duplexRoomId;
  const effectiveTvRoomIdRef = useRef<string>(effectiveTvRoomId);
  useEffect(() => {
    effectiveTvRoomIdRef.current = effectiveTvRoomId;
  }, [effectiveTvRoomId]);
  const [duplexStatus, setDuplexStatus] = useState<
    'connecting' | 'connected' | 'offline'
  >('connecting');
  const [cameraInviteToken, setCameraInviteToken] = useState<string>(() =>
    generateInviteToken()
  );
  const [cameraSlotRotatedAt, setCameraSlotRotatedAt] = useState<
    number | undefined
  >(undefined);
  const [duplexGuests, setDuplexGuests] = useState<DuplexGuestInfo[]>([]);
  const [sourceModalState, setSourceModalState] = useState<{
    mode: 'create' | 'edit';
    source?: SceneSource;
    defaultType?: SourceType;
  } | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);

  // Refs for real media engines
  const audioEngineRef = useRef<StudioAudioEngine | null>(null);
  if (!audioEngineRef.current) {
    audioEngineRef.current = new StudioAudioEngine();
  }
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const extraCameraStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const screenStreamRef = useRef<MediaStream | null>(null);
  const gameStreamRef = useRef<MediaStream | null>(null);
  const audioOutputStreamRef = useRef<MediaStream | null>(null);
  const recordingStartAtRef = useRef<number>(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const duplexHostRef = useRef<DuplexHostController | null>(null);
  const cameraInviteTokenRef = useRef<string>(cameraInviteToken);
  cameraInviteTokenRef.current = cameraInviteToken;
  const streamHlsRef = useRef<Map<string, Hls>>(new Map());
  const lastCameraTallyRef = useRef<Map<string, TallyState>>(new Map());

  const mediaRef = useRef<RenderMediaSources>({
    cameraVideo: null,
    cameraActive: false,
    cameraVideos: new Map(),
    screenVideo: null,
    screenActive: false,
    gameVideo: null,
    gameActive: false,
    guestVideos: new Map(),
    guestZooms: new Map(),
    streamVideos: new Map(),
    localVideos: new Map(),
    imageCache: new Map(),
  });
  const programCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const programOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCompositeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveTabCaptureStreamRef = useRef<MediaStream | null>(null);
  const [liveTabCaptureActive, setLiveTabCaptureActive] = useState(false);
  const mediaSinkRef = useRef<HTMLDivElement | null>(null);
  const saveDebounceRef = useRef<number | null>(null);
  const transitionRef = useRef<TransitionState | null>(null);
  const programActivatedAtRef = useRef<number>(performance.now());
  const previewActivatedAtRef = useRef<number>(performance.now());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const destSocketsRef = useRef<Map<string, WebSocket>>(new Map());
  const destRecordersRef = useRef<Map<string, MediaRecorder>>(new Map());
  const previewMediaElsRef = useRef<Map<string, HTMLMediaElement>>(new Map());
  const programMediaElsRef = useRef<Map<string, HTMLMediaElement>>(new Map());
  const prevProgramMediaIdsRef = useRef<Set<string>>(new Set());
  const [mediaPlayback, setMediaPlayback] = useState<
    Record<string, { playing: boolean; time: number; duration: number }>
  >({});
  const toastTimerRef = useRef<number | null>(null);

  const mountHiddenVideo = useCallback((vid: HTMLVideoElement) => {
    const sink = mediaSinkRef.current;
    if (!sink || vid.parentElement === sink) return;
    vid.muted = true;
    vid.playsInline = true;
    vid.autoplay = true;
    vid.disableRemotePlayback = true;
    vid.style.width = '16px';
    vid.style.height = '16px';
    sink.appendChild(vid);
  }, []);

  const unmountHiddenVideo = useCallback((vid: HTMLVideoElement | null | undefined) => {
    if (vid && vid.parentElement) {
      vid.parentElement.removeChild(vid);
    }
  }, []);

  const showToast = useCallback(
    (text: string, tone: 'info' | 'success' | 'error' = 'info') => {
      setToast({ text, tone });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 4200);
    },
    []
  );

  // Continuous French voice detection for Bible reading cues (NEVER auto-broadcasts!)
  const {
    supported: bibleVoiceSupported,
    listening: bibleVoiceListening,
    lastTranscript: bibleLastTranscript,
  } = useBibleSpeechListener({
    enabled: bibleVoiceEnabled,
    onDetectReference: (ref) => {
      setPendingVoiceRef(ref);
      setShowBible(true);
      showToast(
        `Bible détectée : ${ref.bookName} ${ref.chapter}:${ref.verseStart} — vérifiez avant de passer en direct`,
        'info'
      );
    },
    onError: (msg) => {
      setBibleVoiceEnabled(false);
      showToast(msg, 'error');
    },
  });

  const handleSaveHymns = useCallback((next: Hymn[]) => {
    setHymns(next);
    saveHymns(next);
    void saveAllHymnsOffline(next);
  }, []);

  // Track screen/window resolution live for automatic layout adaptation
  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Persist user layout preferences
  useEffect(() => {
    saveLayoutConfig(layoutConfig);
  }, [layoutConfig]);

  // Adapt root UI scale subtly to screen resolution / density preference
  useEffect(() => {
    const scale = resolveUiScale(
      layoutConfig.uiDensity,
      viewport.width,
      viewport.height
    );
    document.documentElement.style.fontSize = `${Math.round(scale * 160) / 10}px`;
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [layoutConfig.uiDensity, viewport.width, viewport.height]);

  // Drag-to-resize state for dock height / side width and panel splitters
  const dockResizeRef = useRef<{
    kind: 'bottom' | 'left' | 'right';
    startPos: number;
    startSize: number;
  } | null>(null);
  const panelSplitRef = useRef<{
    leftId: DockPanelId;
    rightId: DockPanelId;
    startX: number;
    containerWidth: number;
    startLeftWeight: number;
    startRightWeight: number;
    totalWeight: number;
  } | null>(null);
  const dockRowRef = useRef<HTMLDivElement | null>(null);

  const handleDockResizePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    kind: 'bottom' | 'left' | 'right',
    currentSize: number
  ) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dockResizeRef.current = {
      kind,
      startPos: kind === 'bottom' ? e.clientY : e.clientX,
      startSize: currentSize,
    };
  };

  const handleDockResizePointerMove = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const drag = dockResizeRef.current;
    if (!drag) return;
    if (drag.kind === 'bottom') {
      const delta = drag.startPos - e.clientY;
      const maxH = Math.max(240, viewport.height - 220);
      const nextH = clampNumber(drag.startSize + delta, 150, maxH);
      setLayoutConfig((prev) => ({
        ...prev,
        autoAdapt: false,
        dockHeightPx: nextH,
      }));
    } else {
      const delta =
        drag.kind === 'right'
          ? drag.startPos - e.clientX
          : e.clientX - drag.startPos;
      const maxW = Math.max(320, viewport.width - 380);
      const nextW = clampNumber(drag.startSize + delta, 250, maxW);
      setLayoutConfig((prev) => ({
        ...prev,
        autoAdapt: false,
        dockSideWidthPx: nextW,
      }));
    }
  };

  const handleDockResizePointerUp = () => {
    dockResizeRef.current = null;
  };

  const handlePanelSplitPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    leftId: DockPanelId,
    rightId: DockPanelId
  ) => {
    if (!dockRowRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const visible = layoutConfig.panelOrder.filter(
      (id) => layoutConfig.visiblePanels[id]
    );
    const totalWeight = visible.reduce(
      (acc, id) => acc + layoutConfig.panelWeights[id],
      0
    );
    panelSplitRef.current = {
      leftId,
      rightId,
      startX: e.clientX,
      containerWidth: dockRowRef.current.getBoundingClientRect().width || 1000,
      startLeftWeight: layoutConfig.panelWeights[leftId],
      startRightWeight: layoutConfig.panelWeights[rightId],
      totalWeight,
    };
  };

  const handlePanelSplitPointerMove = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const drag = panelSplitRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const weightDelta = (dx / drag.containerWidth) * drag.totalWeight;
    const pairTotal = drag.startLeftWeight + drag.startRightWeight;
    const minW = Math.max(1.1, pairTotal * 0.22);
    const nextLeft = clampNumber(
      drag.startLeftWeight + weightDelta,
      minW,
      pairTotal - minW
    );
    const nextRight = pairTotal - nextLeft;
    setLayoutConfig((prev) => ({
      ...prev,
      panelWeights: {
        ...prev.panelWeights,
        [drag.leftId]: nextLeft,
        [drag.rightId]: nextRight,
      },
    }));
  };

  const handlePanelSplitPointerUp = () => {
    panelSplitRef.current = null;
  };

  // Real-time viewer Live Chat WebSocket connection (/ws/chat)
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/chat`);
      chatWsRef.current = ws;

      ws.onopen = () => {
        setChatConnected(true);
        ws.send(JSON.stringify({ type: 'chat:join', roomId: duplexRoomId }));
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data)) as {
            type?: string;
            messages?: LiveChatMessage[];
            message?: LiveChatMessage;
            messageId?: string;
          };
          if (data.type === 'chat:history' && Array.isArray(data.messages)) {
            setChatMessages(data.messages.map((m) => ({ ...m, read: true })));
          } else if (data.type === 'chat:message' && data.message) {
            const incoming = data.message;
            setChatMessages((prev) =>
              prev.some((m) => m.id === incoming.id)
                ? prev
                : [...prev, { ...incoming, read: false }]
            );
          } else if (data.type === 'chat:deleted' && data.messageId) {
            setChatMessages((prev) =>
              prev.filter((m) => m.id !== data.messageId)
            );
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setChatConnected(false);
        if (pingTimer) window.clearInterval(pingTimer);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      chatWsRef.current?.close();
    };
  }, [duplexRoomId]);

  const unreadChatCount = chatMessages.filter((m) => !m.read).length;

  const handleSendManualChatMessage = (
    author: string,
    text: string,
    platform: LiveChatPlatform
  ) => {
    const ws = chatWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'chat:send',
          roomId: duplexRoomId,
          author,
          text,
          platform,
        })
      );
    } else {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `manual-${Date.now()}`,
          author,
          text,
          platform,
          timestamp: Date.now(),
          read: false,
        },
      ]);
    }
  };

  const handleStageChatMessageToPreview = (msg: LiveChatMessage) => {
    const sourceId = 'src-live-chat-overlay';
    const overlaySource: SceneSource = {
      id: sourceId,
      name: `Commentaire · ${msg.author}`,
      type: 'lowerThird',
      visible: true,
      locked: false,
      x: 0.04,
      y: 0.75,
      width: 0.62,
      height: 0.16,
      opacity: 1,
      flipX: false,
      maskShape: 'rounded',
      borderColor: '#3B82F6',
      borderWidth: 0,
      text: msg.text,
      subText: `${msg.author} · ${msg.platform.toUpperCase()}`,
      fontSize: 32,
      fontFamily: 'Manrope',
      letterSpacing: 0,
      textColor: '#FFFFFF',
      bgColor: '#0B1220',
      bgOpacity: 0.92,
      accentColor: '#3B82F6',
      textAlign: 'left',
      styleVariant: 'broadcast',
      animation: 'slideLeft',
      animationSpeed: 0.85,
      animationTrigger: performance.now(),
    };
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== previewSceneId) return sc;
        const exists = sc.sources.some((s) => s.id === sourceId);
        return {
          ...sc,
          sources: exists
            ? sc.sources.map((s) => (s.id === sourceId ? overlaySource : s))
            : [...sc.sources, overlaySource],
        };
      })
    );
    setChatMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, read: true } : m))
    );
    setSelectedSourceId(sourceId);
    setShowLiveChat(false);
    showToast(
      `Commentaire de ${msg.author} prêt en aperçu — appuyez sur Transition pour passer en direct.`,
      'success'
    );
  };

  const handleDeleteChatMessage = (id: string) => {
    setChatMessages((prev) => prev.filter((m) => m.id !== id));
    const ws = chatWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'chat:delete',
          roomId: duplexRoomId,
          messageId: id,
        })
      );
    }
  };

  // Sync persisted state to localStorage (debounced to prevent UI jank/CPU spikes) + Undo/Redo history
  useEffect(() => {
    if (saveDebounceRef.current) {
      window.clearTimeout(saveDebounceRef.current);
    }
    saveDebounceRef.current = window.setTimeout(() => {
      try {
        const payload: PersistedState = {
          scenes: sanitizeScenesForStorage(scenes),
          audioChannels,
          destinations: destinations.map((d) => ({
            ...d,
            status: 'idle',
            startedAt: undefined,
            lastError: undefined,
            liveFps: undefined,
            liveBitrateKbps: undefined,
            liveFrames: undefined,
          })),
          settings,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        setLastAutoSavedAt(Date.now());
      } catch {
        // ignore quota errors on legacy large embedded data URLs
      }
    }, 800);

    if (isRestoringHistoryRef.current) {
      isRestoringHistoryRef.current = false;
      return;
    }

    if (historyDebounceRef.current) {
      window.clearTimeout(historyDebounceRef.current);
    }
    historyDebounceRef.current = window.setTimeout(() => {
      const snapData = {
        scenes,
        audioChannels,
        destinations,
        settings,
        previewSceneId,
      };
      const fp = buildSnapshotFingerprint(snapData);
      setHistoryEntries((prev) => {
        const currentIdx = Math.max(0, Math.min(historyIndex, prev.length - 1));
        if (prev[currentIdx]?.fingerprint === fp) return prev;
        const activeSceneName =
          scenes.find((s) => s.id === previewSceneId)?.name || 'Studio';
        const entry = createHistoryEntry(
          `Auto · ${activeSceneName}`,
          snapData
        );
        const branch = historyIndex > 0 ? prev.slice(historyIndex) : prev;
        const next = [entry, ...branch].slice(0, MAX_HISTORY_SNAPSHOTS);
        saveHistoryEntries(next);
        setHistoryIndex(0);
        return next;
      });
    }, 700);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenes, audioChannels, destinations, settings, previewSceneId]);

  // Keep Web Audio DSP engine in sync with React state
  useEffect(() => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    audioChannels.forEach((ch) => engine.applyChannelConfig(ch.id, ch));
  }, [audioChannels]);

  // Derive active live destinations strictly from confirmed 'live' or 'local' statuses
  // Live timer & EN DIRECT tally trigger ONLY when at least one platform confirms actual live reception
  const liveDestinations = destinations.filter((d) => d.status === 'live');
  const connectingDestinations = destinations.filter(
    (d) => d.status === 'connecting'
  );
  const hasLiveDestination = liveDestinations.length > 0;

  useEffect(() => {
    setIsLive(hasLiveDestination);
  }, [hasLiveDestination]);

  // Live timer counts ONLY while at least one platform is actually live
  useEffect(() => {
    if (!isLive) {
      setLiveSec(0);
      return;
    }
    const id = window.setInterval(() => setLiveSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isLive]);

  const bindLocalMediaListeners = useCallback(
    (el: HTMLMediaElement, mediaId: string) => {
      const update = () => {
        setMediaPlayback((prev) => ({
          ...prev,
          [mediaId]: {
            playing: !el.paused && !el.ended,
            time: el.currentTime || 0,
            duration: Number.isFinite(el.duration) ? el.duration : 0,
          },
        }));
      };
      el.addEventListener('timeupdate', update);
      el.addEventListener('loadedmetadata', update);
      el.addEventListener('play', update);
      el.addEventListener('pause', update);
      el.addEventListener('ended', update);
    },
    []
  );

  // Automatically rehydrate all linked local files (video, audio, image, presentations) from IndexedDB on startup
  useEffect(() => {
    let active = true;
    const refs: Array<{
      mediaId: string;
      type: 'video' | 'audio' | 'image' | 'presentation';
    }> = [];
    for (const sc of initialRef.current?.scenes || []) {
      for (const src of sc.sources) {
        if (
          src.mediaId &&
          (src.type === 'video' ||
            src.type === 'audio' ||
            src.type === 'image' ||
            src.type === 'presentation')
        ) {
          refs.push({ mediaId: src.mediaId, type: src.type });
        }
      }
    }
    if (refs.length === 0) return;

    void hydratePersistedMedia(refs).then((result) => {
      if (!active) return;
      const patchScene = (sc: Scene): Scene => {
        let changed = false;
        const nextSources = sc.sources.map((src) => {
          if (src.type === 'image' && src.mediaId) {
            const url = result.restoredImageUrls.get(src.mediaId);
            if (url && src.imageUrl !== url) {
              changed = true;
              return { ...src, imageUrl: url };
            }
          }
          if (src.type === 'presentation' && src.mediaId) {
            const restoredSlides = result.restoredPresentations.get(src.mediaId);
            if (restoredSlides && restoredSlides.length > 0) {
              changed = true;
              return { ...src, slides: restoredSlides };
            }
          }
          return src;
        });
        return changed ? { ...sc, sources: nextSources } : sc;
      };

      if (
        result.restoredImageUrls.size > 0 ||
        result.restoredPresentations.size > 0
      ) {
        isRestoringHistoryRef.current = true;
        setScenes((prev) => prev.map(patchScene));
        setProgramScene((prev) => patchScene(prev));
      }

      if (result.restoredFiles.length > 0) {
        setMediaHydrationTick((t) => t + 1);
      }

      if (result.missingIds.length > 0) {
        showToast(
          `${result.missingIds.length} fichier(s) local(aux) introuvable(s) sur cet appareil — ouvrez la source pour le relier.`,
          'info'
        );
      }
    });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync local video & MP3 audio elements strictly isolating Aperçu vs Programme
  useEffect(() => {
    if (!mediaRef.current.localVideos) {
      mediaRef.current.localVideos = new Map();
    }
    const videoMap = mediaRef.current.localVideos;
    const engine = audioEngineRef.current;

    const progMediaSources = programScene.sources.filter(
      (s) =>
        (s.type === 'video' || s.type === 'audio') && s.visible && !!s.mediaId
    );
    const activeProgIds = new Set(progMediaSources.map((s) => s.id));
    const activeProgMediaIds = new Set(
      progMediaSources.map((s) => s.mediaId!)
    );

    // Pause & detach program media sources that left programScene or were hidden
    for (const [srcId, el] of programMediaElsRef.current.entries()) {
      if (!activeProgIds.has(srcId)) {
        el.pause();
        try {
          el.muted = true;
        } catch {
          // ignore
        }
        engine?.setMediaElementVolume(srcId, 0, true);
        engine?.detachMediaElement(srcId);
        programMediaElsRef.current.delete(srcId);
      }
    }

    // Create / update active program media sources (auto-play on Transition entry, instant stop when audio disabled!)
    const nextPrevIds = new Set<string>();
    for (const src of progMediaSources) {
      const mediaId = src.mediaId!;
      nextPrevIds.add(src.id);
      const stored = getLocalMedia(mediaId);
      if (!stored) continue;

      let el = programMediaElsRef.current.get(src.id);
      if (!el) {
        el = document.createElement(
          src.type === 'video' ? 'video' : 'audio'
        ) as HTMLMediaElement;
        el.src = stored.url;
        el.preload = 'auto';
        if (el instanceof HTMLVideoElement) {
          el.playsInline = true;
          mountHiddenVideo(el);
        }
        bindLocalMediaListeners(el, mediaId);
        programMediaElsRef.current.set(src.id, el);
      }

      el.loop = !!src.mediaLoop;
      const isMuted = !!src.mediaMuted;
      engine?.attachMediaElement(
        src.id,
        el,
        src.mediaVolume ?? 0.9,
        isMuted
      );

      if (src.type === 'video' && el instanceof HTMLVideoElement) {
        videoMap.set(mediaId, el);
      }

      // Immediately stop standalone audio when audio is disabled/muted
      if (src.type === 'audio' && isMuted) {
        if (!el.paused) el.pause();
        engine?.setMediaElementVolume(src.id, 0, true);
        continue;
      }

      // Auto-start cleanly when entering Programme via Transition OR when unmuted while live
      const enteringProgram = !prevProgramMediaIdsRef.current.has(src.id);
      if (enteringProgram) {
        const previewEl = previewMediaElsRef.current.get(mediaId);
        if (previewEl && !previewEl.paused) {
          previewEl.pause();
        }
        if (isMuted && src.type === 'video') {
          engine?.setMediaElementVolume(src.id, 0, true);
        } else {
          engine?.resume();
        }
        void el.play().catch(() => {
          // ignore autoplay rejections
        });
      } else if (!isMuted && el.paused) {
        engine?.resume();
        void el.play().catch(() => {
          // ignore autoplay rejections
        });
      } else if (isMuted) {
        engine?.setMediaElementVolume(src.id, 0, true);
      }
    }
    prevProgramMediaIdsRef.current = nextPrevIds;

    // Ensure preview video elements exist in localVideos ONLY when NOT active in Programme
    const currentPreviewScene =
      scenes.find((s) => s.id === previewSceneId) || scenes[0];
    const previewMediaSources = (currentPreviewScene?.sources || []).filter(
      (s) => (s.type === 'video' || s.type === 'audio') && !!s.mediaId
    );
    const activePreviewMediaIds = new Set(
      previewMediaSources.map((s) => s.mediaId!)
    );

    for (const src of previewMediaSources) {
      const mediaId = src.mediaId!;
      const stored = getLocalMedia(mediaId);
      if (!stored) continue;

      let pEl = previewMediaElsRef.current.get(mediaId);
      if (!pEl) {
        pEl = document.createElement(
          src.type === 'video' ? 'video' : 'audio'
        ) as HTMLMediaElement;
        pEl.src = stored.url;
        pEl.preload = 'metadata';
        if (pEl instanceof HTMLVideoElement) {
          pEl.playsInline = true;
          mountHiddenVideo(pEl);
        }
        bindLocalMediaListeners(pEl, mediaId);
        previewMediaElsRef.current.set(mediaId, pEl);
      }

      pEl.loop = !!src.mediaLoop;
      // Preview elements play locally (never routed to broadcast stream)
      pEl.volume = Math.max(0, Math.min(1, src.mediaVolume ?? 0.9));
      pEl.muted = !!src.mediaMuted;

      if (
        src.type === 'video' &&
        pEl instanceof HTMLVideoElement &&
        !activeProgMediaIds.has(mediaId)
      ) {
        videoMap.set(mediaId, pEl);
      }
    }

    // Remove unused video entries from canvas map
    for (const key of Array.from(videoMap.keys())) {
      if (!activeProgMediaIds.has(key) && !activePreviewMediaIds.has(key)) {
        videoMap.delete(key);
      }
    }
  }, [programScene, scenes, previewSceneId, bindLocalMediaListeners, mountHiddenVideo, mediaHydrationTick]);

  useEffect(() => {
    if (!isRecording) {
      setRecSec(0);
      return;
    }
    const id = window.setInterval(() => setRecSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  // Keep followed channels synced across tabs & second screen (?multiview=1)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CHANNELS_STORAGE_KEY) {
        setFollowedChannels(loadFollowedChannels());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Load real HLS / MP4 streamLink videos into mediaRef.current.streamVideos for canvas compositing
  useEffect(() => {
    const activeUrls = new Set<string>();
    const activeScenes = [
      scenes.find((s) => s.id === previewSceneId),
      programScene,
    ].filter((s): s is Scene => Boolean(s));

    for (const sc of activeScenes) {
      for (const src of sc.sources) {
        if (src.type !== 'streamLink' || !src.streamUrl) continue;
        const parsed = parseStreamLink(src.streamUrl);
        if (parsed?.canvasDirect && parsed.mediaUrl) {
          activeUrls.add(src.streamUrl);
        }
      }
    }

    const videos = mediaRef.current.streamVideos;
    const hlsMap = streamHlsRef.current;

    // Tear down streams no longer referenced in active scenes
    for (const [url, vid] of Array.from(videos.entries())) {
      if (!activeUrls.has(url)) {
        const hls = hlsMap.get(url);
        if (hls) {
          hls.destroy();
          hlsMap.delete(url);
        }
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
        unmountHiddenVideo(vid);
        videos.delete(url);
      }
    }

    // Create & play active direct streams
    for (const url of activeUrls) {
      if (videos.has(url)) continue;
      const parsed = parseStreamLink(url);
      if (!parsed?.mediaUrl) continue;

      const vid = document.createElement('video');
      vid.crossOrigin = 'anonymous';
      vid.muted = true; // Allow reliable autoplay across mobile & desktop
      vid.playsInline = true;
      vid.autoplay = true;
      vid.loop = parsed.kind === 'video';
      mountHiddenVideo(vid);

      if (parsed.kind === 'hls') {
        if (vid.canPlayType('application/vnd.apple.mpegurl')) {
          vid.src = parsed.mediaUrl;
          void vid.play().catch(() => {});
        } else if (Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: true,
            liveSyncDurationCount: 1,
            liveMaxLatencyDurationCount: 2,
            maxLiveSyncPlaybackRate: 1.5,
            backBufferLength: 10,
          });
          hls.loadSource(parsed.mediaUrl);
          hls.attachMedia(vid);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            void vid.play().catch(() => {});
          });
          hlsMap.set(url, hls);
        }
      } else {
        vid.src = parsed.mediaUrl;
        void vid.play().catch(() => {});
      }

      videos.set(url, vid);
    }
  }, [scenes, previewSceneId, programScene]);

  // Load available microphones & refresh on device plug/unplug
  useEffect(() => {
    const syncMics = async () => {
      try {
        const res = await listMediaDevices();
        setAvailableMics(res.microphones);
      } catch {
        // ignore
      }
    };
    void syncMics();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const onChange = () => void syncMics();
    md.addEventListener('devicechange', onChange);
    return () => md.removeEventListener('devicechange', onChange);
  }, [micActive]);

  // Cleanup hardware streams on unmount
  useEffect(() => {
    const engine = audioEngineRef.current;
    const streamVideos = mediaRef.current.streamVideos;
    const cameraVideos = mediaRef.current.cameraVideos;
    const extraCamStreams = extraCameraStreamsRef.current;
    const hlsMap = streamHlsRef.current;
    const destSockets = destSocketsRef.current;
    const destRecorders = destRecordersRef.current;
    const previewEls = previewMediaElsRef.current;
    const programEls = programMediaElsRef.current;
    const localVideos = mediaRef.current.localVideos;
    return () => {
      stopStream(cameraStreamRef.current);
      stopStream(audioOutputStreamRef.current);
      audioOutputStreamRef.current = null;
      for (const s of extraCamStreams.values()) {
        stopStream(s);
      }
      extraCamStreams.clear();
      if (cameraVideos) {
        for (const vid of cameraVideos.values()) {
          vid.pause();
          vid.srcObject = null;
        }
        cameraVideos.clear();
      }
      stopStream(screenStreamRef.current);
      stopStream(gameStreamRef.current);
      stopStream(micStreamRef.current);
      for (const rec of destRecorders.values()) {
        try {
          if (rec.state !== 'inactive') rec.stop();
        } catch {
          // ignore
        }
      }
      destRecorders.clear();
      for (const ws of destSockets.values()) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
      destSockets.clear();
      for (const el of previewEls.values()) {
        el.pause();
      }
      previewEls.clear();
      for (const [key, el] of programEls.entries()) {
        el.pause();
        engine?.detachMediaElement(key);
      }
      programEls.clear();
      localVideos?.clear();
      duplexHostRef.current?.stop();
      for (const hls of hlsMap.values()) {
        hls.destroy();
      }
      hlsMap.clear();
      for (const vid of streamVideos.values()) {
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
      }
      streamVideos.clear();
      engine?.dispose();
    };
  }, []);

  // Helper to build the two-way return feed sent to remote duplex guests
  const getDuplexReturnStream = useCallback((): MediaStream | null => {
    const tracks: MediaStreamTrack[] = [];
    const camTrack = cameraStreamRef.current?.getVideoTracks()[0];
    if (camTrack && camTrack.readyState === 'live') tracks.push(camTrack);
    const micTrack = micStreamRef.current?.getAudioTracks()[0];
    if (micTrack && micTrack.readyState === 'live') tracks.push(micTrack);
    return tracks.length > 0 ? new MediaStream(tracks) : null;
  }, []);

  // Connect Host Duplex signaling server automatically
  useEffect(() => {
    const ctrl = new DuplexHostController({
      onStatusChange: (status) => setDuplexStatus(status),
      onGuestsChange: (guests) => {
        if (!mediaRef.current.guestZooms) {
          mediaRef.current.guestZooms = new Map();
        }
        const zoomMap = mediaRef.current.guestZooms;
        for (const g of guests) {
          zoomMap.set(g.id, !g.zoomHw && g.zoom && g.zoom > 1 ? g.zoom : 1);
        }
        setDuplexGuests(guests);
      },
      onIntercomHistory: (messages) => {
        setIntercomMessages((prev) => {
          const merged = new Map<string, IntercomMessage>();
          for (const m of prev) merged.set(m.id, m);
          for (const m of messages) merged.set(m.id, m);
          return Array.from(merged.values())
            .sort((a, b) => a.at - b.at)
            .slice(-100);
        });
      },
      onIntercomMessage: (msg) => {
        let added = false;
        setIntercomMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          added = true;
          return [...prev, msg].slice(-100);
        });
        if (added && msg.sender === 'camera' && !showCameraHubRef.current) {
          setUnreadIntercomCount((c) => c + 1);
          showToast(`${msg.senderName} : ${msg.text}`, 'info');
        }
      },
      onGuestStream: (guestId, stream) => {
        let vid = mediaRef.current.guestVideos.get(guestId);
        const isNew = !vid;
        if (!vid) {
          vid = document.createElement('video');
          vid.muted = true; // Audio routed through Web Audio mixer!
          vid.playsInline = true;
          vid.autoplay = true;
          vid.disableRemotePlayback = true;
          vid.onloadedmetadata = () => {
            void vid?.play().catch(() => {});
          };
          vid.oncanplay = () => {
            void vid?.play().catch(() => {});
          };
          mediaRef.current.guestVideos.set(guestId, vid);
        }
        mountHiddenVideo(vid);
        if (vid.srcObject !== stream) {
          vid.srcObject = stream;
        }
        for (const track of stream.getTracks()) {
          track.onunmute = () => {
            void vid?.play().catch(() => {});
          };
        }
        void vid.play().catch(() => {});
        audioEngineRef.current?.attachGuestStream(guestId, stream);
        if (isNew) {
          showToast('Un invité duplex vient de se connecter', 'success');
        }
      },
      onGuestStreamRemoved: (guestId) => {
        const vid = mediaRef.current.guestVideos.get(guestId);
        if (vid) {
          vid.srcObject = null;
          unmountHiddenVideo(vid);
          mediaRef.current.guestVideos.delete(guestId);
        }
        mediaRef.current.guestZooms?.delete(guestId);
        audioEngineRef.current?.detachGuestStream(guestId);
      },
      onCameraSlotUsed: (usedToken, _guestId, camName) => {
        if (!usedToken || usedToken === cameraInviteTokenRef.current) {
          const fresh = generateInviteToken();
          cameraInviteTokenRef.current = fresh;
          setCameraInviteToken(fresh);
          setCameraSlotRotatedAt(Date.now());
          showToast(
            `${camName} connecté ! Nouveau lien généré pour un autre téléphone.`,
            'success'
          );
        }
      },
      onError: (msg) => showToast(msg, 'error'),
    });
    duplexHostRef.current = ctrl;
    ctrl.start(duplexRoomId, getDuplexReturnStream());
    return () => {
      ctrl.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duplexRoomId]);

  // Keep two-way return feed updated whenever Host camera or microphone toggles
  useEffect(() => {
    duplexHostRef.current?.setReturnStream(getDuplexReturnStream());
  }, [cameraActive, micActive, getDuplexReturnStream]);

  // Apply persisted monitoring audio output device if supported by the browser
  useEffect(() => {
    if (settings.monitoringOutputDeviceId) {
      void audioEngineRef.current?.setOutputDevice(
        settings.monitoringOutputDeviceId
      );
    }
  }, [settings.monitoringOutputDeviceId]);

  const handleRotateCameraInviteToken = useCallback(() => {
    const fresh = generateInviteToken();
    cameraInviteTokenRef.current = fresh;
    setCameraInviteToken(fresh);
    setCameraSlotRotatedAt(Date.now());
    showToast('Nouveau lien caméra prêt pour un autre téléphone', 'info');
  }, [showToast]);

  const handleSelectScriptureIndex = useCallback(
    (nextIndex: number) => {
      const applyAt = (
        prev: ScriptureOverlayState | null
      ): ScriptureOverlayState | null => {
        if (!prev?.items || prev.items.length === 0) return prev;
        const clamped = Math.max(0, Math.min(prev.items.length - 1, nextIndex));
        const item = prev.items[clamped];
        if (!item) return prev;
        return {
          ...prev,
          title: item.label,
          subtitle: item.subtitle ?? prev.subtitle,
          body: item.body,
          activeIndex: clamped,
        };
      };

      if (previewScripture?.items && previewScripture.items.length > 0) {
        setPreviewScripture((prev) => applyAt(prev));
      } else if (liveScripture?.items && liveScripture.items.length > 0) {
        setLiveScripture((prev) => applyAt(prev));
      }
    },
    [previewScripture, liveScripture]
  );

  const formatScriptureSourceName = useCallback(
    (overlay: ScriptureOverlayState): string => {
      const prefix =
        overlay.mode === 'hymn'
          ? 'Cantique'
          : overlay.mode === 'brochure'
            ? 'Brochure'
            : overlay.mode === 'letter'
              ? 'Lettre'
              : 'Bible';
      const title = (overlay.title || '').trim();
      const shortTitle = title.length > 34 ? `${title.slice(0, 33)}…` : title;
      return shortTitle ? `${prefix} · ${shortTitle}` : prefix;
    },
    []
  );

  // Create or update a real type='scripture' source in the target scene.
  // If absent, append it so it appears at the TOP of Sources (frontmost layer).
  // If already present, preserve its existing index so operator z-order stays intact.
  const ensureScriptureSourceInScene = useCallback(
    (targetSceneId: string, overlay: ScriptureOverlayState) => {
      const nextName = formatScriptureSourceName(overlay);
      setScenes((prev) => {
        let changed = false;
        const next = prev.map((sc) => {
          if (sc.id !== targetSceneId) return sc;
          const idx = sc.sources.findIndex((s) => s.type === 'scripture');
          if (idx >= 0) {
            const existing = sc.sources[idx];
            if (existing.visible && existing.name === nextName) return sc;
            changed = true;
            const updatedSources = sc.sources.map((s, i) =>
              i === idx ? { ...s, name: nextName, visible: true } : s
            );
            return { ...sc, sources: updatedSources };
          }
          changed = true;
          const scriptureSrc: SceneSource = {
            id: `src-scripture-${sc.id}`,
            name: nextName,
            type: 'scripture',
            visible: true,
            locked: false,
            x: 0,
            y: 0,
            width: 1,
            height: 1,
            opacity: 1,
            flipX: false,
            maskShape: 'none',
            borderColor: '#3B82F6',
            borderWidth: 0,
          };
          return { ...sc, sources: [...sc.sources, scriptureSrc] };
        });
        return changed ? next : prev;
      });
    },
    [formatScriptureSourceName]
  );

  const handlePushScriptureLive = useCallback(() => {
    if (!previewScripture) return;
    setLiveScripture({ ...previewScripture });
    showToast(`En direct : ${previewScripture.title}`, 'success');
  }, [previewScripture, showToast]);

  // JT STUDIO 2026 — Persistence for schedule & daily verses
  const handleSaveScheduleItems = useCallback((items: ScheduledBroadcastItem[]) => {
    setScheduleItems(items);
    try {
      localStorage.setItem('jtstudio-schedule-items', JSON.stringify(items));
    } catch {
      // ignore
    }
  }, []);

  const handleSaveDailyVerses = useCallback((items: ScheduledDailyVerse[]) => {
    setDailyVerses(items);
    try {
      localStorage.setItem('jtstudio-daily-verses', JSON.stringify(items));
    } catch {
      // ignore
    }
  }, []);

  const handleToggleScheduleAutomation = useCallback(() => {
    setScheduleAutomationEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('jtstudio-schedule-auto', next ? '1' : '0');
      } catch {
        // ignore
      }
      showToast(
        next ? 'Automatisation 24h/24 activée' : 'Automatisation 24h/24 désactivée',
        next ? 'success' : 'info'
      );
      return next;
    });
  }, [showToast]);

  const handleStageDailyVerse = useCallback(
    (verse: ScheduledDailyVerse, goLive = false) => {
      const overlay: ScriptureOverlayState = {
        mode: 'bible',
        title: verse.reference,
        subtitle: verse.version || 'Verset du jour',
        body: verse.text,
        layout: verse.layout || 'worshipGradient',
        fontFamily: 'Manrope',
        fontSize: 42,
        bgOpacity: 0.88,
        accentColor: '#3B82F6',
      };
      setPreviewScripture(overlay);
      ensureScriptureSourceInScene(previewSceneId, overlay);
      if (goLive) {
        setLiveScripture(overlay);
        showToast(`Verset du jour en direct : ${verse.reference}`, 'success');
      } else {
        showToast(`Verset prêt en aperçu : ${verse.reference}`, 'info');
      }
    },
    [ensureScriptureSourceInScene, previewSceneId, showToast]
  );

  // Automatic 24/7 broadcast program & daily verse trigger
  useEffect(() => {
    if (!scheduleAutomationEnabled) return;
    const timer = window.setInterval(() => {
      const now = new Date();
      const day = now.getDay();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const hhmm = `${hh}:${mm}`;
      const dateStr = now.toISOString().slice(0, 10);

      // 1) Programmed broadcast slots
      const slot = scheduleItems.find(
        (it) => it.enabled && it.dayOfWeek === day && it.startTime === hhmm
      );
      if (slot) {
        const key = `${dateStr}-${day}-${hhmm}-${slot.id}`;
        if (lastTriggeredScheduleRef.current !== key) {
          lastTriggeredScheduleRef.current = key;
          if (slot.sceneId) {
            setPreviewSceneId(slot.sceneId);
            showToast(`Programmation : « ${slot.title} » chargé en aperçu`, 'info');
          }
        }
      }

      // 2) Daily Bible verses with auto-display
      const verse = dailyVerses.find(
        (v) => v.autoDisplay && v.date === dateStr && v.time === hhmm
      );
      if (verse) {
        const vKey = `${dateStr}-${hhmm}-${verse.id}`;
        if (lastTriggeredVerseRef.current !== vKey) {
          lastTriggeredVerseRef.current = vKey;
          handleStageDailyVerse(verse, true);
        }
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [scheduleAutomationEnabled, scheduleItems, dailyVerses, handleStageDailyVerse, showToast]);

  // JT STUDIO 2026 — 10 Church Audio & Video Presets
  const handleApplyWorshipPreset = useCallback(
    (preset: WorshipPreset) => {
      setActiveWorshipPresetId(preset.id);
      if (preset.audioFilters) {
        setAudioChannels((prev) =>
          prev.map((ch) => {
            if (ch.id !== 'mic') return ch;
            const mergedFilters = { ...ch.filters, ...preset.audioFilters };
            audioEngineRef.current?.applyFilters('mic', mergedFilters);
            return { ...ch, filters: mergedFilters };
          })
        );
      }
      if (preset.videoAdjust) {
        const adj = preset.videoAdjust;
        setScenes((prev) =>
          prev.map((sc) =>
            sc.id !== previewSceneId
              ? sc
              : {
                  ...sc,
                  sources: sc.sources.map((src) =>
                    src.type === 'camera' || src.type === 'phoneCam' || src.type === 'guest'
                      ? { ...src, ...adj }
                      : src
                  ),
                }
          )
        );
      }
      showToast(`Préréglage appliqué : ${preset.name}`, 'success');
    },
    [previewSceneId, showToast]
  );

  // JT STUDIO 2026 — Viewer Comments Scrolling Ticker
  const handleToggleTicker = useCallback(() => {
    setViewerTicker((prev) => {
      const next = !prev.enabled;
      if (next && prev.items.length === 0 && chatMessages.length > 0) {
        const recent = chatMessages.slice(-6).map((m) => ({
          id: m.id,
          author: m.author,
          text: m.text,
          platform: m.platform,
        }));
        showToast('Bande défilante activée avec les commentaires récents', 'success');
        return { ...prev, enabled: true, items: recent };
      }
      showToast(next ? 'Bande défilante activée' : 'Bande défilante masquée', next ? 'success' : 'info');
      return { ...prev, enabled: next };
    });
  }, [chatMessages, showToast]);

  const handleToggleMessageInTicker = useCallback(
    (msg: LiveChatMessage) => {
      setViewerTicker((prev) => {
        const exists = prev.items.some((it) => it.id === msg.id);
        const items = exists
          ? prev.items.filter((it) => it.id !== msg.id)
          : [
              ...prev.items,
              { id: msg.id, author: msg.author, text: msg.text, platform: msg.platform },
            ];
        return {
          ...prev,
          enabled: exists ? prev.enabled : true,
          items,
        };
      });
    },
    []
  );

  // Hydrate full offline hymnbook library from IndexedDB on startup
  useEffect(() => {
    void loadAllHymnsOffline().then((rows) => {
      if (rows && rows.length > 0) {
        setHymns((prev) => {
          const map = new Map<string, Hymn>();
          for (const h of prev) map.set(h.id, h);
          for (const h of rows) if (h?.id) map.set(h.id, h);
          return Array.from(map.values()).sort((a, b) => a.number - b.number);
        });
      }
    });
  }, []);

  // Helper to send a 1-byte tagged binary frame over WebSocket
  const sendTaggedBinary = useCallback((ws: WebSocket | null, tag: number, payload: Uint8Array) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 1024 * 1024) return;
    const frame = new Uint8Array(1 + payload.byteLength);
    frame[0] = tag;
    frame.set(payload, 1);
    ws.send(frame.buffer);
  }, []);

  // Keep live refs synced for WebSocket keepalive / reconnect handlers
  useEffect(() => {
    radioTracksRef.current = radioTracks;
  }, [radioTracks]);
  useEffect(() => {
    radioStationNameRef.current = radioStationName;
  }, [radioStationName]);
  useEffect(() => {
    radioStationSloganRef.current = radioStationSlogan;
  }, [radioStationSlogan]);
  useEffect(() => {
    radioNowPlayingRef.current = radioNowPlaying;
  }, [radioNowPlaying]);

  useEffect(() => {
    tvBroadcastModeRef.current = tvBroadcastMode;
  }, [tvBroadcastMode]);
  useEffect(() => {
    tvVideoPlaylistRef.current = tvVideoPlaylist;
  }, [tvVideoPlaylist]);
  useEffect(() => {
    tvActiveVideoIdRef.current = tvActiveVideoId;
  }, [tvActiveVideoId]);
  useEffect(() => {
    tvPlaylistLoopRef.current = tvPlaylistLoop;
  }, [tvPlaylistLoop]);
  useEffect(() => {
    tvBitrateKbpsRef.current = tvBitrateKbps;
  }, [tvBitrateKbps]);
  useEffect(() => {
    tvChannelNameRef.current = tvChannelName;
  }, [tvChannelName]);
  useEffect(() => {
    tvChannelSloganRef.current = tvChannelSlogan;
  }, [tvChannelSlogan]);
  useEffect(() => {
    tvNowPlayingRef.current = tvNowPlaying;
  }, [tvNowPlaying]);

  // JT STUDIO 2026 — 24/7 Web Radio broadcaster via /ws/radio (universal Int16 PCM + keepalive/reconnect)
  const teardownRadioConnection = useCallback((keepAutoDjAudio = false) => {
    if (radioPingTimerRef.current) {
      window.clearInterval(radioPingTimerRef.current);
      radioPingTimerRef.current = null;
    }
    if (radioPcmStopRef.current) {
      radioPcmStopRef.current();
      radioPcmStopRef.current = null;
    }
    try {
      radioRecorderRef.current?.stop();
    } catch {
      // ignore
    }
    radioRecorderRef.current = null;
    if (!keepAutoDjAudio) {
      if (autoDjAudioRef.current) {
        autoDjAudioRef.current.pause();
        autoDjAudioRef.current.src = '';
        autoDjAudioRef.current = null;
      }
      try {
        void autoDjCtxRef.current?.close();
      } catch {
        // ignore
      }
      autoDjCtxRef.current = null;
    }
    if (radioWsRef.current) {
      const oldWs = radioWsRef.current;
      radioWsRef.current = null;
      oldWs.onclose = null;
      oldWs.onerror = null;
      try {
        if (oldWs.readyState === WebSocket.OPEN && !keepAutoDjAudio) {
          oldWs.send(JSON.stringify({ type: 'radio:host-stop' }));
        }
        oldWs.close();
      } catch {
        // ignore
      }
    }
  }, []);

  const handleStopRadio = useCallback(
    (silent = false) => {
      radioWantedOnAirRef.current = false;
      if (radioReconnectTimerRef.current) {
        window.clearTimeout(radioReconnectTimerRef.current);
        radioReconnectTimerRef.current = null;
      }
      teardownRadioConnection(false);
      setRadioAudioLevel(0);
      setRadioWsStatus('offline');
      setRadioOnAir(false);
      if (!silent) showToast('Radio 24h/24 arrêtée', 'info');
    },
    [showToast, teardownRadioConnection]
  );

  const openRadioSocket = useCallback(
    (source: 'studio' | 'autodj' | 'tv', isReconnect: boolean) => {
      const cfg = radioStreamConfigRef.current;
      const TARGET_RATE = cfg.sampleRate;
      const CHANNELS: 1 | 2 = cfg.channels;
      const targetRoomId = effectiveRadioRoomIdRef.current || duplexRoomId;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/radio`);
      ws.binaryType = 'arraybuffer';
      radioWsRef.current = ws;
      setRadioSourceMode(source);
      setRadioWsStatus(isReconnect ? 'reconnecting' : 'connecting');

      ws.onopen = () => {
        if (!radioWantedOnAirRef.current || radioWsRef.current !== ws) {
          ws.close();
          return;
        }
        setRadioWsStatus('connected');
        const activeTracks = radioTracksRef.current;
        const currentTrack = activeTracks[autoDjTrackIdxRef.current] || activeTracks[0];
        ws.send(
          JSON.stringify({
            type: 'radio:host-start',
            roomId: targetRoomId,
            stationName: radioStationNameRef.current,
            stationSlogan: radioStationSloganRef.current,
            nowPlaying:
              source === 'autodj'
                ? currentTrack?.title || radioNowPlayingRef.current
                : source === 'tv'
                  ? `TV · ${tvNowPlayingRef.current}`
                  : radioNowPlayingRef.current,
            sampleRate: TARGET_RATE,
            channels: CHANNELS,
            outputFormat: cfg.format,
            bitrateKbps: cfg.bitrateKbps,
            audioMode: 'pcm',
          })
        );

        // Keepalive ping every 12s to prevent proxy idle disconnects
        if (radioPingTimerRef.current) window.clearInterval(radioPingTimerRef.current);
        radioPingTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'radio:ping' }));
          }
        }, 12000);

        let lastUiMeter = 0;
        const matchesTvPcm = TARGET_RATE === 24000 && CHANNELS === 1;

        if (source === 'tv') {
          // Mirror TV PCM frames directly ONLY when format matches 24kHz mono; otherwise run dedicated radio tap
          if (tvWsRef.current?.readyState === WebSocket.OPEN && matchesTvPcm) {
            radioPcmStopRef.current = null;
          } else if (tvBroadcastModeRef.current === 'program') {
            const tap = audioEngineRef.current?.startMasterPcmTap(
              (pcm, rms) => {
                if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 512 * 1024) {
                  sendTaggedBinary(ws, 0x01, new Uint8Array(pcm.buffer));
                }
                const now = performance.now();
                if (now - lastUiMeter > 90) {
                  lastUiMeter = now;
                  setRadioAudioLevel(rms);
                }
              },
              TARGET_RATE,
              () => {
                const b = audioBusesRef.current;
                const studioFactor = b.studioOutMuted ? 0 : b.studioOutGain;
                const radioFactor = b.radioOutMuted ? 0 : b.radioOutGain;
                return studioFactor * radioFactor;
              },
              CHANNELS
            );
            radioPcmStopRef.current = tap ? tap.stop : null;
          } else {
            radioPcmStopRef.current = null;
          }
        } else if (source === 'studio') {
          const tap = audioEngineRef.current?.startMasterPcmTap(
            (pcm, rms) => {
              if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 512 * 1024) {
                sendTaggedBinary(ws, 0x01, new Uint8Array(pcm.buffer));
              }
              const now = performance.now();
              if (now - lastUiMeter > 90) {
                lastUiMeter = now;
                setRadioAudioLevel(rms);
              }
            },
            TARGET_RATE,
            () => {
              const b = audioBusesRef.current;
              const studioFactor = b.studioOutMuted ? 0 : b.studioOutGain;
              const radioFactor = b.radioOutMuted ? 0 : b.radioOutGain;
              return studioFactor * radioFactor;
            },
            CHANNELS
          );
          if (!tap) {
            showToast('Impossible de capter le mixeur audio.', 'error');
            handleStopRadio(true);
            return;
          }
          radioPcmStopRef.current = tap.stop;
        } else {
          const audioEl = new Audio();
          audioEl.crossOrigin = 'anonymous';
          autoDjAudioRef.current = audioEl;
          const Ctx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new Ctx({ latencyHint: 'playback' });
          autoDjCtxRef.current = ctx;
          if (cfg.outputDeviceId) {
            const sinkCtx = ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
            if (typeof sinkCtx.setSinkId === 'function') {
              void sinkCtx.setSinkId(cfg.outputDeviceId).catch(() => {});
            }
          }
          const srcNode = ctx.createMediaElementSource(audioEl);
          // Independent local monitor gain node so operator can lower local audition without lowering listener output
          const localMonGain = ctx.createGain();
          localMonGain.gain.value = audioBusesRef.current.radioMonitorMuted
            ? 0
            : audioBusesRef.current.radioMonitorGain;
          autoDjMonitorGainRef.current = localMonGain;

          const processor = ctx.createScriptProcessor(4096, 2, 1);
          const silentGain = ctx.createGain();
          silentGain.gain.value = 0;
          const ratio = ctx.sampleRate / TARGET_RATE;

          processor.onaudioprocess = (ev) => {
            const left = ev.inputBuffer.getChannelData(0);
            const right =
              ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : left;
            const frames = Math.max(1, Math.floor(left.length / ratio));
            const pcm = new Int16Array(frames * CHANNELS);
            const outBusGain = audioBusesRef.current.radioOutMuted
              ? 0
              : Math.max(0, Math.min(2.5, audioBusesRef.current.radioOutGain));
            let sumSq = 0;
            const softClip = (v: number) => {
              let s = v * outBusGain;
              if (s > 0.9 || s < -0.9) s = Math.tanh(s);
              return Math.max(-1, Math.min(1, s));
            };
            for (let i = 0; i < frames; i++) {
              const start = Math.floor(i * ratio);
              const end = Math.min(left.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
              const count = end - start;
              if (CHANNELS === 2) {
                let accL = 0;
                let accR = 0;
                for (let j = start; j < end; j++) {
                  accL += left[j];
                  accR += right[j];
                }
                const sL = softClip(accL / count);
                const sR = softClip(accR / count);
                sumSq += 0.5 * (sL * sL + sR * sR);
                pcm[i * 2] = sL < 0 ? Math.round(sL * 32768) : Math.round(sL * 32767);
                pcm[i * 2 + 1] = sR < 0 ? Math.round(sR * 32768) : Math.round(sR * 32767);
              } else {
                let acc = 0;
                for (let j = start; j < end; j++) acc += 0.5 * (left[j] + right[j]);
                const sample = softClip(acc / count);
                sumSq += sample * sample;
                pcm[i] = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
              }
            }
            if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 512 * 1024) {
              sendTaggedBinary(ws, 0x01, new Uint8Array(pcm.buffer));
            }
            const now = performance.now();
            if (now - lastUiMeter > 90) {
              lastUiMeter = now;
              setRadioAudioLevel(Math.min(1, Math.sqrt(sumSq / frames) * 3.2));
            }
          };

          srcNode.connect(localMonGain);
          localMonGain.connect(ctx.destination);
          srcNode.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(ctx.destination);

          radioPcmStopRef.current = () => {
            autoDjMonitorGainRef.current = null;
            try {
              processor.onaudioprocess = null;
              srcNode.disconnect();
              localMonGain.disconnect();
              processor.disconnect();
              silentGain.disconnect();
            } catch {
              // ignore
            }
          };

          const playIdx = (idx: number) => {
            const list = radioTracksRef.current;
            if (!list.length) return;
            if (!radioLoopRef.current && idx >= list.length) {
              audioEl.pause();
              return;
            }
            const safe = ((idx % list.length) + list.length) % list.length;
            autoDjTrackIdxRef.current = safe;
            const track = list[safe];
            setRadioActiveTrackId(track.id);
            audioEl.src = track.url;
            setRadioNowPlaying(track.title);
            void ctx.resume();
            void audioEl.play().catch(() => {});
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'radio:host-meta',
                  stationName: radioStationNameRef.current,
                  stationSlogan: radioStationSloganRef.current,
                  nowPlaying: track.title,
                })
              );
            }
          };
          audioEl.onended = () => playIdx(autoDjTrackIdxRef.current + 1);
          playIdx(isReconnect ? autoDjTrackIdxRef.current : 0);
        }

        setRadioOnAir(true);
        if (!isReconnect) {
          showToast(
            source === 'autodj'
              ? `Radio Auto-DJ 24h/24 EN ONDE (${cfg.format.toUpperCase()} · ${CHANNELS === 2 ? 'Stéréo' : 'Mono'}) !`
              : source === 'tv'
                ? 'Son de la TV transmis en direct sur la Radio !'
                : `Radio 24h/24 EN ONDE (${cfg.format.toUpperCase()} · ${CHANNELS === 2 ? 'Stéréo' : 'Mono'}) !`,
            'success'
          );
        }
      };

      ws.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        try {
          const msg = JSON.parse(ev.data) as { type?: string; listeners?: number };
          if (msg.type === 'radio:meta' && typeof msg.listeners === 'number') {
            setRadioListeners(msg.listeners);
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        if (!radioWantedOnAirRef.current) {
          showToast('Connexion au serveur radio impossible.', 'error');
          setRadioWsStatus('offline');
          setRadioOnAir(false);
        }
      };

      ws.onclose = () => {
        if (radioWsRef.current !== ws) return;
        teardownRadioConnection(false);
        if (radioWantedOnAirRef.current) {
          setRadioWsStatus('reconnecting');
          if (radioReconnectTimerRef.current) window.clearTimeout(radioReconnectTimerRef.current);
          radioReconnectTimerRef.current = window.setTimeout(() => {
            if (radioWantedOnAirRef.current) {
              openRadioSocket(radioActiveSourceRef.current, true);
            }
          }, 2000);
        } else {
          setRadioWsStatus('offline');
          setRadioOnAir(false);
        }
      };
    },
    [duplexRoomId, handleStopRadio, sendTaggedBinary, showToast, teardownRadioConnection]
  );

  const handleStartRadio = useCallback(
    (source: 'studio' | 'autodj' | 'tv') => {
      handleStopRadio(true);

      if (source === 'tv') {
        setTvAudioToRadio(true);
        tvAudioToRadioRef.current = true;
        try {
          localStorage.setItem('jtstudio-tv-audio-to-radio', '1');
        } catch {
          // ignore
        }
        if (tvBroadcastModeRef.current === 'program') {
          audioEngineRef.current?.ensureMasterAudioStream();
        }
      } else {
        setTvAudioToRadio(false);
        tvAudioToRadioRef.current = false;
        try {
          localStorage.setItem('jtstudio-tv-audio-to-radio', '0');
        } catch {
          // ignore
        }
        if (source === 'studio') {
          const stream = audioEngineRef.current?.ensureMasterAudioStream();
          if (!stream || stream.getAudioTracks().length === 0) {
            showToast('Audio du studio indisponible — vérifiez les permissions audio.', 'error');
            return;
          }
        } else if (radioTracksRef.current.length === 0) {
          showToast('Ajoutez au moins un fichier MP3/WAV dans la playlist Auto-DJ.', 'error');
          return;
        }
      }

      radioWantedOnAirRef.current = true;
      radioActiveSourceRef.current = source;
      setRadioSourceMode(source);
      openRadioSocket(source, false);
    },
    [handleStopRadio, openRadioSocket, showToast]
  );

  const handleToggleTvAudioToRadio = useCallback(
    (enabled: boolean) => {
      setTvAudioToRadio(enabled);
      tvAudioToRadioRef.current = enabled;
      try {
        localStorage.setItem('jtstudio-tv-audio-to-radio', enabled ? '1' : '0');
      } catch {
        // ignore
      }
      if (enabled) {
        if (radioOnAir && radioActiveSourceRef.current !== 'tv') {
          // Hot-switch active Radio over to TV audio cleanly
          handleStartRadio('tv');
        } else if (!radioOnAir) {
          handleStartRadio('tv');
        } else {
          showToast('Son de la TV diffusé sur la Radio', 'success');
        }
      } else {
        if (radioActiveSourceRef.current === 'tv' && radioOnAir) {
          handleStopRadio(true);
        }
        showToast('Relais son TV → Radio désactivé', 'info');
      }
    },
    [handleStartRadio, handleStopRadio, radioOnAir, showToast]
  );

  // Persist & hydrate Radio Auto-DJ programme (metadata + IndexedDB audio blobs + external URLs)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = localStorage.getItem('jtstudio-radio-tracks');
        if (!raw) {
          radioHydratedRef.current = true;
          return;
        }
        const saved = JSON.parse(raw) as Array<{
          id: string;
          title: string;
          artist: string;
          mediaId?: string;
          externalUrl?: string;
          durationSec?: number;
        }>;
        if (!Array.isArray(saved) || saved.length === 0) {
          radioHydratedRef.current = true;
          return;
        }
        const refs = saved
          .filter((t) => Boolean(t.mediaId))
          .map((t) => ({ mediaId: t.mediaId!, type: 'audio' as const }));
        if (refs.length > 0) {
          await hydratePersistedMedia(refs);
        }
        if (cancelled) return;
        const restored: RadioTrack[] = [];
        for (const item of saved) {
          if (item.externalUrl && /^https?:\/\//i.test(item.externalUrl)) {
            restored.push({
              id: item.id,
              title: item.title,
              artist: item.artist || 'JT STUDIO 2026',
              url: item.externalUrl,
              externalUrl: item.externalUrl,
              durationSec: item.durationSec,
            });
          } else if (item.mediaId) {
            const stored = getLocalMedia(item.mediaId);
            if (stored?.url) {
              restored.push({
                id: item.id,
                title: item.title,
                artist: item.artist || 'JT STUDIO 2026',
                url: stored.url,
                mediaId: item.mediaId,
                durationSec: item.durationSec,
              });
            }
          }
        }
        if (restored.length > 0) {
          setRadioTracks(restored);
          radioTracksRef.current = restored;
          const savedActive = localStorage.getItem('jtstudio-radio-active-track');
          const foundIdx = savedActive ? restored.findIndex((t) => t.id === savedActive) : 0;
          if (foundIdx >= 0) {
            autoDjTrackIdxRef.current = foundIdx;
            setRadioActiveTrackId(restored[foundIdx].id);
          }
        }
      } catch {
        // ignore corrupt saved radio playlist
      } finally {
        radioHydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!radioHydratedRef.current) return;
    try {
      const serializable = radioTracks.map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.artist,
        mediaId: t.mediaId,
        externalUrl: t.externalUrl,
        durationSec: t.durationSec,
      }));
      localStorage.setItem('jtstudio-radio-tracks', JSON.stringify(serializable));
    } catch {
      // ignore storage quota errors
    }
  }, [radioTracks]);

  useEffect(() => {
    try {
      localStorage.setItem('jtstudio-radio-now-playing', radioNowPlaying);
    } catch {
      // ignore
    }
  }, [radioNowPlaying]);

  useEffect(() => {
    try {
      if (radioActiveTrackId) {
        localStorage.setItem('jtstudio-radio-active-track', radioActiveTrackId);
      } else {
        localStorage.removeItem('jtstudio-radio-active-track');
      }
    } catch {
      // ignore
    }
  }, [radioActiveTrackId]);

  const handleAddRadioTracks = useCallback(
    (files: FileList) => {
      const added: RadioTrack[] = Array.from(files).map((file, i) => {
        const id = `rt-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
        const stored = registerLocalMedia(file, 'audio', `radio-${id}`);
        return {
          id,
          title: file.name.replace(/\.[^/.]+$/, ''),
          artist: 'JT STUDIO 2026',
          url: stored.url,
          mediaId: stored.id,
        };
      });
      setRadioTracks((prev) => {
        const next = [...prev, ...added];
        radioTracksRef.current = next;
        return next;
      });
      if (added[0]) {
        setRadioNowPlaying(added[0].title);
        setRadioActiveTrackId((cur) => cur || added[0].id);
      }
      showToast(`${added.length} fichier(s) audio enregistré(s) dans le programme Radio`, 'success');
    },
    [showToast]
  );

  const handleAddRadioLink = useCallback(
    (url: string, title?: string) => {
      const trimmed = url.trim();
      if (!/^https?:\/\//i.test(trimmed)) {
        showToast('Veuillez saisir une URL audio http(s):// valide.', 'error');
        return;
      }
      const parsedStream = parseStreamLink(trimmed);
      if (parsedStream && !parsedStream.canvasDirect && parsedStream.embedUrl) {
        setActiveEmbedPreview({
          name: title?.trim() || `${parsedStream.providerLabel} (Audio/Vidéo)`,
          url: trimmed,
          muted: false,
          expanded: true,
        });
        showToast(
          `Lien ${parsedStream.providerLabel} ouvert dans le lecteur intégré. Pour diffuser son audio en radio 24h/24, utilisez un fichier MP3/WAV ou partagez l’onglet audio.`,
          'info'
        );
        return;
      }
      const fallbackTitle =
        title?.trim() ||
        trimmed.split('/').pop()?.split('?')[0]?.replace(/\.[^/.]+$/, '') ||
        'Flux audio';
      const item: RadioTrack = {
        id: `rt-url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: fallbackTitle,
        artist: 'Lien externe',
        url: trimmed,
        externalUrl: trimmed,
      };
      setRadioTracks((prev) => {
        const next = [...prev, item];
        radioTracksRef.current = next;
        return next;
      });
      setRadioActiveTrackId((cur) => cur || item.id);
      showToast(`Lien « ${item.title} » ajouté et enregistré dans la Radio`, 'success');
    },
    [showToast]
  );

  const handleRemoveRadioTrack = useCallback((id: string) => {
    setRadioTracks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.mediaId) {
        deleteLocalMedia(target.mediaId);
      } else if (target?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }
      const next = prev.filter((t) => t.id !== id);
      radioTracksRef.current = next;
      return next;
    });
  }, []);

  const handleMoveRadioTrack = useCallback((id: string, dir: -1 | 1) => {
    setRadioTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      const targetIdx = idx + dir;
      if (idx === -1 || targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      radioTracksRef.current = next;
      const curIdx = next.findIndex((t) => t.id === radioActiveTrackId);
      if (curIdx >= 0) autoDjTrackIdxRef.current = curIdx;
      return next;
    });
  }, [radioActiveTrackId]);

  const handleReorderRadioTrack = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      setRadioTracks((prev) => {
        const fromIdx = prev.findIndex((t) => t.id === fromId);
        const toIdx = prev.findIndex((t) => t.id === toId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        radioTracksRef.current = next;
        const curIdx = next.findIndex((t) => t.id === radioActiveTrackId);
        if (curIdx >= 0) autoDjTrackIdxRef.current = curIdx;
        return next;
      });
    },
    [radioActiveTrackId]
  );

  const handleUpdateRadioTrack = useCallback(
    (id: string, patch: { title?: string; artist?: string }) => {
      setRadioTracks((prev) => {
        const next = prev.map((t) => (t.id === id ? { ...t, ...patch } : t));
        radioTracksRef.current = next;
        return next;
      });
    },
    []
  );

  const handlePlayRadioTrackNow = useCallback(
    (id: string) => {
      const idx = radioTracksRef.current.findIndex((t) => t.id === id);
      if (idx < 0) return;
      const track = radioTracksRef.current[idx];
      autoDjTrackIdxRef.current = idx;
      setRadioActiveTrackId(track.id);
      setRadioNowPlaying(track.title);
      if (radioOnAir && radioActiveSourceRef.current === 'autodj' && autoDjAudioRef.current) {
        autoDjAudioRef.current.src = track.url;
        void autoDjCtxRef.current?.resume();
        void autoDjAudioRef.current.play().catch(() => {});
        if (radioWsRef.current?.readyState === WebSocket.OPEN) {
          radioWsRef.current.send(
            JSON.stringify({
              type: 'radio:host-meta',
              stationName: radioStationNameRef.current,
              stationSlogan: radioStationSloganRef.current,
              nowPlaying: track.title,
            })
          );
        }
      } else {
        handleStartRadio('autodj');
      }
    },
    [handleStartRadio, radioOnAir]
  );

  const handleSendMessageAudioToRadio = useCallback(
    (title: string, url: string, artist: string, audioBlob?: Blob | null) => {
      let trackUrl = url;
      let mediaId: string | undefined;
      if (audioBlob) {
        const ext = audioBlob.type.includes('wav')
          ? 'wav'
          : audioBlob.type.includes('ogg')
            ? 'ogg'
            : audioBlob.type.includes('mp4') || audioBlob.type.includes('m4a')
              ? 'm4a'
              : 'mp3';
        const safeName = title.replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 60) || 'brochure';
        const file = new File([audioBlob], `${safeName}.${ext}`, {
          type: audioBlob.type || 'audio/mpeg',
        });
        const id = `rt-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const stored = registerLocalMedia(file, 'audio', `radio-${id}`);
        trackUrl = stored.url;
        mediaId = stored.id;
      }
      const existing = radioTracksRef.current.find(
        (t) => t.title === title && (t.externalUrl === url || (mediaId && t.mediaId === mediaId))
      );
      if (existing) {
        handlePlayRadioTrackNow(existing.id);
        showToast(`« ${title} » relancé sur la Radio !`, 'success');
        return;
      }
      const newTrack: RadioTrack = {
        id: `rt-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        artist: artist || 'Brochure / Lettre',
        url: trackUrl,
        mediaId,
        externalUrl: mediaId ? undefined : url,
      };
      const next = [...radioTracksRef.current, newTrack];
      radioTracksRef.current = next;
      setRadioTracks(next);
      autoDjTrackIdxRef.current = next.length - 1;
      setRadioActiveTrackId(newTrack.id);
      setRadioNowPlaying(newTrack.title);
      if (radioOnAir && radioActiveSourceRef.current === 'autodj' && autoDjAudioRef.current) {
        autoDjAudioRef.current.src = newTrack.url;
        void autoDjCtxRef.current?.resume();
        void autoDjAudioRef.current.play().catch(() => {});
        if (radioWsRef.current?.readyState === WebSocket.OPEN) {
          radioWsRef.current.send(
            JSON.stringify({
              type: 'radio:host-meta',
              stationName: radioStationNameRef.current,
              stationSlogan: radioStationSloganRef.current,
              nowPlaying: newTrack.title,
            })
          );
        }
      } else {
        handleStartRadio('autodj');
      }
      showToast(`Audio « ${title} » envoyé sur la Radio !`, 'success');
    },
    [handlePlayRadioTrackNow, handleStartRadio, radioOnAir, showToast]
  );

  const handlePlayMessageAudioLive = useCallback(
    (title: string, audioUrl: string, artist: string) => {
      const el = messageLiveAudioRef.current;
      if (!el) return;
      try {
        el.src = audioUrl;
        el.crossOrigin = 'anonymous';
        audioEngineRef.current?.resume();
        audioEngineRef.current?.attachMediaElement('message-live', el, 0.95, false);
        void el
          .play()
          .then(() => {
            setMessageLiveAudio({ title, artist, url: audioUrl, playing: true });
            showToast(`Audio « ${title} » lancé en Direct (Régie & TV) !`, 'success');
          })
          .catch(() => {
            showToast(
              'Lecture audio bloquée par le navigateur : cliquez sur Lecture dans le lecteur en bas.',
              'info'
            );
            setMessageLiveAudio({ title, artist, url: audioUrl, playing: false });
          });
      } catch {
        showToast('Impossible de lancer cet audio en direct.', 'error');
      }
    },
    [showToast]
  );

  const handleStopMessageAudioLive = useCallback(() => {
    const el = messageLiveAudioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setMessageLiveAudio(null);
  }, []);

  const handleToggleRadioLoop = useCallback(() => {
    setRadioLoop((prev) => !prev);
  }, []);

  const handleUpdateRadioStation = useCallback(
    (patch: { stationName?: string; stationSlogan?: string; nowPlaying?: string }) => {
      if (patch.stationName !== undefined) {
        setRadioStationName(patch.stationName);
        try {
          localStorage.setItem('jtstudio-radio-name', patch.stationName);
        } catch {
          // ignore
        }
      }
      if (patch.stationSlogan !== undefined) {
        setRadioStationSlogan(patch.stationSlogan);
        try {
          localStorage.setItem('jtstudio-radio-slogan', patch.stationSlogan);
        } catch {
          // ignore
        }
      }
      if (patch.nowPlaying !== undefined) setRadioNowPlaying(patch.nowPlaying);
      if (radioWsRef.current?.readyState === WebSocket.OPEN) {
        radioWsRef.current.send(
          JSON.stringify({
            type: 'radio:host-meta',
            stationName: patch.stationName ?? radioStationName,
            stationSlogan: patch.stationSlogan ?? radioStationSlogan,
            nowPlaying: patch.nowPlaying ?? radioNowPlaying,
          })
        );
      }
    },
    [radioNowPlaying, radioStationName, radioStationSlogan]
  );

  const handleUpdateRadioStreamConfig = useCallback(
    (patch: Partial<RadioStreamConfig>) => {
      const prev = radioStreamConfigRef.current;
      const next: RadioStreamConfig = {
        ...prev,
        ...patch,
      };
      radioStreamConfigRef.current = next;
      setRadioStreamConfig(next);
      try {
        localStorage.setItem('jtstudio-radio-stream-config', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (patch.outputDeviceId !== undefined) {
        const sinkCtx = autoDjCtxRef.current as
          | (AudioContext & { setSinkId?: (id: string) => Promise<void> })
          | null;
        if (sinkCtx && typeof sinkCtx.setSinkId === 'function') {
          void sinkCtx.setSinkId(patch.outputDeviceId || '').catch(() => {});
        }
      }
      const prevRoom = /^[A-Za-z0-9_-]{6,32}$/.test(prev.streamId) ? prev.streamId : duplexRoomId;
      const nextRoom = /^[A-Za-z0-9_-]{6,32}$/.test(next.streamId) ? next.streamId : duplexRoomId;
      effectiveRadioRoomIdRef.current = nextRoom;

      if (!radioOnAir) return;

      const needsReconnect =
        prevRoom !== nextRoom ||
        prev.sampleRate !== next.sampleRate ||
        prev.channels !== next.channels;
      if (needsReconnect) {
        teardownRadioConnection(false);
        openRadioSocket(radioActiveSourceRef.current, true);
        showToast(
          `Flux radio mis à jour : ${next.format.toUpperCase()} · ${next.sampleRate / 1000} kHz · ${next.channels === 2 ? 'Stéréo' : 'Mono'}`,
          'success'
        );
      } else if (radioWsRef.current?.readyState === WebSocket.OPEN) {
        radioWsRef.current.send(
          JSON.stringify({
            type: 'radio:host-config',
            sampleRate: next.sampleRate,
            channels: next.channels,
            outputFormat: next.format,
            bitrateKbps: next.bitrateKbps,
          })
        );
        showToast(
          `Sortie radio : ${next.format.toUpperCase()}${next.format === 'mp3' ? ` ${next.bitrateKbps} kbps` : ''} appliqué en direct`,
          'success'
        );
      }
    },
    [duplexRoomId, openRadioSocket, radioOnAir, showToast, teardownRadioConnection]
  );

  // Compute the primary visible non-canvas embedded stream overlay from programScene for TV viewers
  // Traverses top-to-bottom in Sources order (highest layer first), respecting group visibility and nested scenes.
  const getProgramStreamOverlay = useCallback(
    (scene: Scene, ignoreMode = false): BroadcastStreamOverlay | null => {
      if (!ignoreMode && tvBroadcastModeRef.current !== 'program') return null;

      const findTopEmbed = (
        sc: Scene,
        visited: Set<string>,
        depth: number
      ): SceneSource | null => {
        if (depth > 4 || visited.has(sc.id)) return null;
        visited.add(sc.id);
        const groupMap = new Map((sc.groups || []).map((g) => [g.id, g]));
        const topDown = [...sc.sources].reverse();
        for (const s of topDown) {
          if (!s.visible) continue;
          if (s.groupId) {
            const grp = groupMap.get(s.groupId);
            if (grp && !grp.visible) continue;
          }
          if (s.type === 'streamLink' && s.streamUrl) {
            const parsed = parseStreamLink(s.streamUrl);
            if (parsed && !parsed.canvasDirect && parsed.embedUrl) {
              return s;
            }
          } else if (s.type === 'scene' && s.nestedSceneId) {
            const child = scenesRef.current.find((x) => x.id === s.nestedSceneId);
            if (child) {
              const nestedHit = findTopEmbed(child, visited, depth + 1);
              if (nestedHit) return nestedHit;
            }
          }
        }
        return null;
      };

      const activeEmbed = findTopEmbed(scene, new Set<string>(), 0);
      if (!activeEmbed || !activeEmbed.streamUrl) return null;
      return {
        url: activeEmbed.streamUrl,
        title: activeEmbed.name || tvChannelNameRef.current || 'Diffusion en direct',
        muted: Boolean(activeEmbed.mediaMuted),
        x: activeEmbed.x,
        y: activeEmbed.y,
        width: Math.max(0.08, Math.min(1, activeEmbed.width)),
        height: Math.max(0.08, Math.min(1, activeEmbed.height)),
        opacity: typeof activeEmbed.opacity === 'number' ? activeEmbed.opacity : 1,
        maskShape: activeEmbed.maskShape || 'none',
        startedAt: Date.now(),
      };
    },
    []
  );

  const programHasTopOverlay = useCallback(
    (scene: Scene): boolean => {
      const groupMap = new Map((scene.groups || []).map((g) => [g.id, g]));
      let firstEmbedIdx = -1;
      for (let i = 0; i < scene.sources.length; i++) {
        const s = scene.sources[i];
        if (!s.visible) continue;
        if (s.groupId) {
          const grp = groupMap.get(s.groupId);
          if (grp && !grp.visible) continue;
        }
        if (s.type === 'streamLink' && s.streamUrl) {
          const p = parseStreamLink(s.streamUrl);
          if (p && !p.canvasDirect && p.embedUrl) {
            firstEmbedIdx = i;
            break;
          }
        }
      }
      if (firstEmbedIdx < 0) return false;
      if (viewerTicker.enabled) return true;
      for (let i = firstEmbedIdx + 1; i < scene.sources.length; i++) {
        const s = scene.sources[i];
        if (!s.visible) continue;
        if (s.groupId) {
          const grp = groupMap.get(s.groupId);
          if (grp && !grp.visible) continue;
        }
        if (s.type === 'scripture' && !liveScripture) continue;
        if (s.type === 'audio') continue;
        return true;
      }
      return Boolean(
        liveScripture && !scene.sources.some((s) => s.type === 'scripture')
      );
    },
    [liveScripture, viewerTicker.enabled]
  );
  const programHasTopOverlayRef = useRef<boolean>(false);
  programHasTopOverlayRef.current = programHasTopOverlay(programScene);

  const programStreamOverlayRef = useRef<BroadcastStreamOverlay | null>(null);
  programStreamOverlayRef.current = getProgramStreamOverlay(programScene);

  // JT STUDIO 2026 — 24/7 Online TV Channel broadcaster via /ws/tv (Écran Direct + Programme Vidéo + keepalive/reconnect)
  const syncTvMeta = useCallback(
    (overrides?: {
      channelName?: string;
      channelSlogan?: string;
      nowPlaying?: string;
      bitrateKbps?: number;
      broadcastMode?: TvBroadcastMode;
      playlist?: TvVideoItem[];
      streamOverlay?: BroadcastStreamOverlay | null;
      hasOverlay?: boolean;
    }) => {
      const ws = tvWsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const list = overrides?.playlist ?? tvVideoPlaylistRef.current;
      ws.send(
        JSON.stringify({
          type: 'tv:host-meta',
          channelName: overrides?.channelName ?? tvChannelNameRef.current,
          channelSlogan: overrides?.channelSlogan ?? tvChannelSloganRef.current,
          nowPlaying: overrides?.nowPlaying ?? tvNowPlayingRef.current,
          bitrateKbps: overrides?.bitrateKbps ?? tvBitrateKbpsRef.current,
          broadcastMode: overrides?.broadcastMode ?? tvBroadcastModeRef.current,
          programSchedule: list.map((v) => v.title).slice(0, 30),
          streamOverlay:
            overrides && 'streamOverlay' in overrides
              ? overrides.streamOverlay
              : programStreamOverlayRef.current,
          hasOverlay:
            overrides && 'hasOverlay' in overrides
              ? overrides.hasOverlay
              : programHasTopOverlayRef.current,
        })
      );
    },
    []
  );

  // Keep TV viewers synced immediately whenever Direct switches to/from a YouTube stream or top overlay layers change
  const lastTvOverlaySigRef = useRef<string>('');
  useEffect(() => {
    if (!tvOnAir) {
      lastTvOverlaySigRef.current = '';
      return;
    }
    const overlay = getProgramStreamOverlay(programScene);
    const hasTop = programHasTopOverlay(programScene);
    const sig = `${
      overlay
        ? `${overlay.url}|${overlay.muted ? 1 : 0}|${overlay.x}|${overlay.y}|${overlay.width}|${overlay.height}|${overlay.opacity}`
        : 'none'
    }|ov:${hasTop ? 1 : 0}`;
    if (sig !== lastTvOverlaySigRef.current) {
      lastTvOverlaySigRef.current = sig;
      syncTvMeta({ streamOverlay: overlay, hasOverlay: hasTop });
    }
    if (tvBroadcastMode === 'program') {
      tvPushFrameRef.current?.();
    }
  }, [
    programScene,
    liveScripture,
    viewerTicker.enabled,
    tvOnAir,
    tvBroadcastMode,
    getProgramStreamOverlay,
    programHasTopOverlay,
    syncTvMeta,
  ]);

  // Keep broadcast Studio PC awake 24/7 while TV or Radio is ON AIR
  useEffect(() => {
    if (!tvOnAir && !radioOnAir) return;
    let sentinel: { release?: () => Promise<void> } | null = null;
    const lockScreen = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
        };
        if (nav.wakeLock && document.visibilityState === 'visible') {
          sentinel = await nav.wakeLock.request('screen');
        }
      } catch {
        // ignore unsupported
      }
    };
    void lockScreen();
    const onVis = () => {
      if (document.visibilityState === 'visible') void lockScreen();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void sentinel?.release?.().catch(() => {});
    };
  }, [tvOnAir, radioOnAir]);

  const attachTvAudioTap = useCallback(
    (ws: WebSocket, mode: TvBroadcastMode) => {
      if (tvPcmStopRef.current) {
        tvPcmStopRef.current();
        tvPcmStopRef.current = null;
      }
      const TARGET_RATE = 24000;
      let lastMeter = 0;

      if (mode === 'program') {
        // Stop duplicate standalone TV-radio tap only when radio matches TV's 24kHz mono PCM
        const rCfg = radioStreamConfigRef.current;
        const radioMatchesTv = rCfg.sampleRate === TARGET_RATE && rCfg.channels === 1;
        if (radioActiveSourceRef.current === 'tv' && radioMatchesTv && radioPcmStopRef.current) {
          radioPcmStopRef.current();
          radioPcmStopRef.current = null;
        }
        const tap = audioEngineRef.current?.startMasterPcmTap(
          (pcm, rms) => {
            if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 512 * 1024) {
              sendTaggedBinary(ws, 0x01, new Uint8Array(pcm.buffer));
            }
            const curCfg = radioStreamConfigRef.current;
            const rWs = radioWsRef.current;
            if (
              tvAudioToRadioRef.current &&
              radioActiveSourceRef.current === 'tv' &&
              curCfg.sampleRate === TARGET_RATE &&
              curCfg.channels === 1 &&
              rWs &&
              rWs.readyState === WebSocket.OPEN &&
              rWs.bufferedAmount < 512 * 1024
            ) {
              // Forward live TV program audio scaled by radioOutGain / tvOutGain ratio
              const b = audioBusesRef.current;
              const tvF = b.tvOutMuted ? 0 : b.tvOutGain;
              const radioF = b.radioOutMuted ? 0 : b.radioOutGain;
              if (Math.abs(radioF - tvF) < 0.02) {
                sendTaggedBinary(rWs, 0x01, new Uint8Array(pcm.buffer));
              } else if (tvF > 0.001) {
                const ratioGain = Math.min(2.5, radioF / tvF);
                const scaled = new Int16Array(pcm.length);
                for (let i = 0; i < pcm.length; i++) {
                  const v = pcm[i] * ratioGain;
                  scaled[i] = Math.max(-32768, Math.min(32767, Math.round(v)));
                }
                sendTaggedBinary(rWs, 0x01, new Uint8Array(scaled.buffer));
              }
            }
            const now = performance.now();
            if (now - lastMeter > 90) {
              lastMeter = now;
              setTvAudioLevel(rms);
              if (
                tvAudioToRadioRef.current &&
                radioActiveSourceRef.current === 'tv' &&
                curCfg.sampleRate === TARGET_RATE &&
                curCfg.channels === 1
              ) {
                setRadioAudioLevel(rms);
              }
            }
          },
          TARGET_RATE,
          () => {
            const b = audioBusesRef.current;
            const studioFactor = b.studioOutMuted ? 0 : b.studioOutGain;
            const tvFactor = b.tvOutMuted ? 0 : b.tvOutGain;
            return studioFactor * tvFactor;
          }
        );
        if (tap) tvPcmStopRef.current = tap.stop;
        return;
      }

      // Playlist video mode — reuse single MediaElementAudioSourceNode per <video> element
      const videoEl = tvPlaylistVideoRef.current;
      if (!videoEl) return;
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!tvPlaylistAudioCtxRef.current || tvPlaylistAudioCtxRef.current.state === 'closed') {
          tvPlaylistAudioCtxRef.current = new Ctx({ latencyHint: 'playback' });
          tvPlaylistMediaSrcRef.current = null;
        }
        const ctx = tvPlaylistAudioCtxRef.current;
        if (!tvPlaylistMediaSrcRef.current) {
          tvPlaylistMediaSrcRef.current = ctx.createMediaElementSource(videoEl);
        }
        const srcNode = tvPlaylistMediaSrcRef.current;
        // Independent local monitor gain node so operator can lower local audition without lowering TV viewer output
        const localMonGain = ctx.createGain();
        localMonGain.gain.value = audioBusesRef.current.tvMonitorMuted
          ? 0
          : audioBusesRef.current.tvMonitorGain;
        tvPlaylistMonitorGainRef.current = localMonGain;

        const processor = ctx.createScriptProcessor(4096, 2, 1);
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        const ratio = ctx.sampleRate / TARGET_RATE;

        processor.onaudioprocess = (ev) => {
          if (videoEl.paused || videoEl.ended) return;
          const left = ev.inputBuffer.getChannelData(0);
          const right =
            ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : left;
          const outLen = Math.max(1, Math.floor(left.length / ratio));
          const pcm = new Int16Array(outLen);
          const mirrorToRadio =
            tvAudioToRadioRef.current &&
            radioActiveSourceRef.current === 'tv' &&
            radioWsRef.current?.readyState === WebSocket.OPEN &&
            radioWsRef.current.bufferedAmount < 512 * 1024;
          const rCfg = radioStreamConfigRef.current;
          const rRatio = ctx.sampleRate / rCfg.sampleRate;
          const rFrames = mirrorToRadio ? Math.max(1, Math.floor(left.length / rRatio)) : 0;
          const rCh = rCfg.channels;
          const radioPcm = mirrorToRadio ? new Int16Array(rFrames * rCh) : null;
          const outBusGain = audioBusesRef.current.tvOutMuted
            ? 0
            : Math.max(0, Math.min(2.5, audioBusesRef.current.tvOutGain));
          const radioBusGain = audioBusesRef.current.radioOutMuted
            ? 0
            : Math.max(0, Math.min(2.5, audioBusesRef.current.radioOutGain));
          let sumSq = 0;
          let radioSumSq = 0;
          for (let i = 0; i < outLen; i++) {
            const start = Math.floor(i * ratio);
            const end = Math.min(left.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
            let acc = 0;
            for (let j = start; j < end; j++) acc += 0.5 * (left[j] + right[j]);
            const raw = acc / (end - start);
            let sample = raw * outBusGain;
            if (sample > 0.9 || sample < -0.9) sample = Math.tanh(sample);
            sample = Math.max(-1, Math.min(1, sample));
            sumSq += sample * sample;
            pcm[i] = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
          }
          if (radioPcm) {
            const clipRadio = (v: number) => {
              let s = v * radioBusGain;
              if (s > 0.9 || s < -0.9) s = Math.tanh(s);
              return Math.max(-1, Math.min(1, s));
            };
            for (let i = 0; i < rFrames; i++) {
              const start = Math.floor(i * rRatio);
              const end = Math.min(left.length, Math.max(start + 1, Math.floor((i + 1) * rRatio)));
              const count = end - start;
              if (rCh === 2) {
                let accL = 0;
                let accR = 0;
                for (let j = start; j < end; j++) {
                  accL += left[j];
                  accR += right[j];
                }
                const sL = clipRadio(accL / count);
                const sR = clipRadio(accR / count);
                radioSumSq += 0.5 * (sL * sL + sR * sR);
                radioPcm[i * 2] = sL < 0 ? Math.round(sL * 32768) : Math.round(sL * 32767);
                radioPcm[i * 2 + 1] = sR < 0 ? Math.round(sR * 32768) : Math.round(sR * 32767);
              } else {
                let acc = 0;
                for (let j = start; j < end; j++) acc += 0.5 * (left[j] + right[j]);
                const rSample = clipRadio(acc / count);
                radioSumSq += rSample * rSample;
                radioPcm[i] = rSample < 0 ? Math.round(rSample * 32768) : Math.round(rSample * 32767);
              }
            }
          }
          if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 512 * 1024) {
            sendTaggedBinary(ws, 0x01, new Uint8Array(pcm.buffer));
          }
          if (radioPcm && radioWsRef.current?.readyState === WebSocket.OPEN) {
            sendTaggedBinary(radioWsRef.current, 0x01, new Uint8Array(radioPcm.buffer));
          }
          const now = performance.now();
          if (now - lastMeter > 90) {
            lastMeter = now;
            setTvAudioLevel(Math.min(1, Math.sqrt(sumSq / outLen) * 3.2));
            if (radioPcm) {
              setRadioAudioLevel(Math.min(1, Math.sqrt(radioSumSq / rFrames) * 3.2));
            }
          }
        };

        srcNode.connect(localMonGain);
        localMonGain.connect(ctx.destination);
        srcNode.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(ctx.destination);
        void ctx.resume();

        tvPcmStopRef.current = () => {
          tvPlaylistMonitorGainRef.current = null;
          try {
            processor.onaudioprocess = null;
            processor.disconnect();
            silentGain.disconnect();
            localMonGain.disconnect();
            srcNode.disconnect(processor);
            srcNode.disconnect(localMonGain);
          } catch {
            // ignore
          }
        };
      } catch {
        // Video element may not have an audio track or context blocked
      }
    },
    [sendTaggedBinary]
  );

  const playTvVideoById = useCallback(
    (videoId: string, broadcast = true) => {
      const list = tvVideoPlaylistRef.current;
      const item = list.find((v) => v.id === videoId);
      const videoEl = tvPlaylistVideoRef.current;
      if (!item || !videoEl) return;
      setTvActiveVideoId(item.id);
      tvActiveVideoIdRef.current = item.id;
      setTvNowPlaying(item.title);
      tvNowPlayingRef.current = item.title;
      if (videoEl.src !== item.url) {
        videoEl.src = item.url;
        videoEl.load();
      }
      videoEl.muted = false;
      videoEl.volume = 1;
      void tvPlaylistAudioCtxRef.current?.resume();
      void videoEl.play().catch(() => {});
      if (broadcast) {
        syncTvMeta({ nowPlaying: item.title, broadcastMode: tvBroadcastModeRef.current });
      }
    },
    [syncTvMeta]
  );

  // Wire playlist video ended / metadata events
  useEffect(() => {
    const videoEl = tvPlaylistVideoRef.current;
    if (!videoEl) return;
    const onEnded = () => {
      if (!tvWantedOnAirRef.current && tvBroadcastModeRef.current !== 'playlist') return;
      const list = tvVideoPlaylistRef.current;
      if (list.length === 0) return;
      const curIdx = list.findIndex((v) => v.id === tvActiveVideoIdRef.current);
      const nextIdx = curIdx + 1;
      if (nextIdx < list.length) {
        playTvVideoById(list[nextIdx].id, true);
      } else if (tvPlaylistLoopRef.current) {
        playTvVideoById(list[0].id, true);
      }
    };
    videoEl.addEventListener('ended', onEnded);
    return () => {
      videoEl.removeEventListener('ended', onEnded);
    };
  }, [playTvVideoById]);

  const teardownTvConnection = useCallback((pauseVideo = true) => {
    if (tvPingTimerRef.current) {
      window.clearInterval(tvPingTimerRef.current);
      tvPingTimerRef.current = null;
    }
    if (tvFrameTimerRef.current) {
      window.clearInterval(tvFrameTimerRef.current);
      tvFrameTimerRef.current = null;
    }
    if (tvFrameWorkerRef.current) {
      try {
        tvFrameWorkerRef.current.terminate();
      } catch {
        // ignore
      }
      tvFrameWorkerRef.current = null;
    }
    tvPushFrameRef.current = null;
    setTvFramesPerSec(0);
    if (tvPcmStopRef.current) {
      tvPcmStopRef.current();
      tvPcmStopRef.current = null;
    }
    try {
      tvRecorderRef.current?.stop();
    } catch {
      // ignore
    }
    tvRecorderRef.current = null;
    if (pauseVideo && tvPlaylistVideoRef.current) {
      tvPlaylistVideoRef.current.pause();
    }
    if (tvWsRef.current) {
      const oldWs = tvWsRef.current;
      tvWsRef.current = null;
      oldWs.onclose = null;
      oldWs.onerror = null;
      try {
        if (oldWs.readyState === WebSocket.OPEN && pauseVideo) {
          oldWs.send(JSON.stringify({ type: 'tv:host-stop' }));
        }
        oldWs.close();
      } catch {
        // ignore
      }
    }
  }, []);

  const handleStopTvChannel = useCallback(
    (silent = false) => {
      tvWantedOnAirRef.current = false;
      if (tvReconnectTimerRef.current) {
        window.clearTimeout(tvReconnectTimerRef.current);
        tvReconnectTimerRef.current = null;
      }
      teardownTvConnection(true);
      setTvAudioLevel(0);
      setTvWsStatus('offline');
      setTvOnAir(false);
      if (!silent) showToast('Chaîne TV 24h/24 arrêtée', 'info');
    },
    [showToast, teardownTvConnection]
  );

  const openTvSocket = useCallback(
    (isReconnect: boolean) => {
      const TARGET_RATE = 24000;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/tv`);
      ws.binaryType = 'arraybuffer';
      tvWsRef.current = ws;
      setTvWsStatus(isReconnect ? 'reconnecting' : 'connecting');

      const snapCanvas = document.createElement('canvas');
      const getTvProfile = (kbps: number) => {
        if (kbps <= 250) return { width: 426, height: 240, quality: 0.45, intervalMs: 220 };
        if (kbps <= 600) return { width: 640, height: 360, quality: 0.58, intervalMs: 140 };
        if (kbps <= 1500) return { width: 854, height: 480, quality: 0.68, intervalMs: 90 };
        if (kbps <= 4000) return { width: 1024, height: 576, quality: 0.74, intervalMs: 75 };
        return { width: 1280, height: 720, quality: 0.8, intervalMs: 66 };
      };
      let busyEncoding = false;
      let corsWarned = false;
      tvFrameCountRef.current = 0;
      tvFpsTickRef.current = performance.now();
      setTvCaptureError(null);

      const overlaySnapCanvas = document.createElement('canvas');
      let busyOverlayEncoding = false;
      let lastOverlaySentAt = 0;

      const pushOverlayFrameIfNeeded = () => {
        if (
          busyOverlayEncoding ||
          ws.readyState !== WebSocket.OPEN ||
          ws.bufferedAmount > 1024 * 1024 ||
          tvBroadcastModeRef.current !== 'program' ||
          !programHasTopOverlayRef.current
        ) {
          return;
        }
        const now = performance.now();
        if (now - lastOverlaySentAt < 220) return;
        const ovSrc = programOverlayCanvasRef.current;
        if (!ovSrc || !ovSrc.width || !ovSrc.height) return;
        const profile = getTvProfile(tvBitrateKbpsRef.current);
        const ovH = Math.max(120, Math.round((ovSrc.height / ovSrc.width) * profile.width));
        if (overlaySnapCanvas.width !== profile.width || overlaySnapCanvas.height !== ovH) {
          overlaySnapCanvas.width = profile.width;
          overlaySnapCanvas.height = ovH;
        }
        const octx = overlaySnapCanvas.getContext('2d');
        if (!octx) return;
        try {
          octx.clearRect(0, 0, overlaySnapCanvas.width, overlaySnapCanvas.height);
          octx.drawImage(ovSrc, 0, 0, overlaySnapCanvas.width, overlaySnapCanvas.height);
          busyOverlayEncoding = true;
          lastOverlaySentAt = now;
          overlaySnapCanvas.toBlob(
            (blob) => {
              busyOverlayEncoding = false;
              if (!blob || ws.readyState !== WebSocket.OPEN) return;
              void blob.arrayBuffer().then((ab) => {
                sendTaggedBinary(ws, 0x04, new Uint8Array(ab));
              });
            },
            'image/png'
          );
        } catch {
          busyOverlayEncoding = false;
        }
      };

      const pushFrame = () => {
        if (busyEncoding || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 1024 * 1024) {
          return;
        }
        const profile = getTvProfile(tvBitrateKbpsRef.current);
        const mode = tvBroadcastModeRef.current;

        try {
          if (mode === 'playlist') {
            const vid = tvPlaylistVideoRef.current;
            if (!vid || vid.readyState < 2 || !vid.videoWidth || !vid.videoHeight) return;
            const outW = profile.width;
            const outH = Math.round((outW * 9) / 16);
            if (snapCanvas.width !== outW || snapCanvas.height !== outH) {
              snapCanvas.width = outW;
              snapCanvas.height = outH;
            }
            const sctx = snapCanvas.getContext('2d');
            if (!sctx) return;
            sctx.fillStyle = '#000000';
            sctx.fillRect(0, 0, outW, outH);
            const ratio = Math.min(outW / vid.videoWidth, outH / vid.videoHeight);
            const dw = vid.videoWidth * ratio;
            const dh = vid.videoHeight * ratio;
            sctx.drawImage(vid, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
          } else {
            const src = programCanvasRef.current;
            if (!src || !src.width || !src.height) return;
            const scaleH = Math.round((src.height / src.width) * profile.width);
            if (snapCanvas.width !== profile.width || snapCanvas.height !== scaleH) {
              snapCanvas.width = profile.width;
              snapCanvas.height = Math.max(120, scaleH);
            }
            const sctx = snapCanvas.getContext('2d');
            if (!sctx) return;
            sctx.drawImage(src, 0, 0, snapCanvas.width, snapCanvas.height);
            // Send transparent top overlay PNG (layers placed ABOVE YouTube) separately as tag 0x04
            pushOverlayFrameIfNeeded();
          }

          busyEncoding = true;
          snapCanvas.toBlob(
            (blob) => {
              busyEncoding = false;
              if (!blob || ws.readyState !== WebSocket.OPEN) return;
              if (corsWarned) {
                corsWarned = false;
                setTvCaptureError(null);
              }
              tvFrameCountRef.current += 1;
              const now = performance.now();
              if (now - tvFpsTickRef.current >= 1500) {
                const fps = Math.round(
                  (tvFrameCountRef.current * 1000) / (now - tvFpsTickRef.current)
                );
                setTvFramesPerSec(fps);
                tvFrameCountRef.current = 0;
                tvFpsTickRef.current = now;
              }
              void blob.arrayBuffer().then((ab) => {
                sendTaggedBinary(ws, 0x02, new Uint8Array(ab));
              });
            },
            'image/jpeg',
            profile.quality
          );
        } catch (err) {
          busyEncoding = false;
          const msg = err instanceof Error ? err.message : String(err);
          const isCors = /tainted|SecurityError|cross-origin/i.test(msg);
          if (!corsWarned) {
            corsWarned = true;
            setTvCaptureError(
              isCors
                ? 'Une image ou vidéo externe bloque la capture directe (CORS). Retirez la source externe ou importez le fichier localement.'
                : `Erreur de capture Direct TV : ${msg}`
            );
          }
        }
      };

      tvPushFrameRef.current = pushFrame;

      const startFrameTicker = (intervalMs: number) => {
        if (tvFrameTimerRef.current) {
          window.clearInterval(tvFrameTimerRef.current);
          tvFrameTimerRef.current = null;
        }
        if (tvFrameWorkerRef.current) {
          try {
            tvFrameWorkerRef.current.terminate();
          } catch {
            // ignore
          }
          tvFrameWorkerRef.current = null;
        }
        // Use an inline Blob Web Worker so switching to the ?tv= tab does not throttle frames
        try {
          const workerCode = `
            let t = null;
            self.onmessage = function(e) {
              if (e.data && e.data.cmd === 'start') {
                if (t) clearInterval(t);
                t = setInterval(() => self.postMessage(1), e.data.ms || 90);
              } else if (e.data && e.data.cmd === 'stop') {
                if (t) { clearInterval(t); t = null; }
              }
            };
          `;
          const blob = new Blob([workerCode], { type: 'application/javascript' });
          const workerUrl = URL.createObjectURL(blob);
          const worker = new Worker(workerUrl);
          URL.revokeObjectURL(workerUrl);
          worker.onmessage = () => pushFrame();
          worker.postMessage({ cmd: 'start', ms: intervalMs });
          tvFrameWorkerRef.current = worker;
        } catch {
          tvFrameTimerRef.current = window.setInterval(pushFrame, intervalMs);
        }
      };

      ws.onopen = () => {
        if (!tvWantedOnAirRef.current || tvWsRef.current !== ws) {
          ws.close();
          return;
        }
        setTvWsStatus('connected');
        lastTvOverlaySigRef.current = '';
        const mode = tvBroadcastModeRef.current;
        const list = tvVideoPlaylistRef.current;
        const targetRoomId = effectiveTvRoomIdRef.current;
        const liveOverlay =
          mode === 'program'
            ? getProgramStreamOverlay(programSceneRef.current)
            : null;
        ws.send(
          JSON.stringify({
            type: 'tv:host-start',
            roomId: targetRoomId,
            channelName: tvChannelNameRef.current,
            channelSlogan: tvChannelSloganRef.current,
            nowPlaying: tvNowPlayingRef.current,
            bitrateKbps: tvBitrateKbpsRef.current,
            sampleRate: TARGET_RATE,
            broadcastMode: mode,
            programSchedule: list.map((v) => v.title).slice(0, 30),
            streamOverlay: liveOverlay,
            hasOverlay: mode === 'program' && programHasTopOverlayRef.current,
          })
        );

        // Keepalive ping every 12s to prevent idle disconnects
        if (tvPingTimerRef.current) window.clearInterval(tvPingTimerRef.current);
        tvPingTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'tv:ping' }));
          }
        }, 12000);

        // Start playback automatically in playlist mode
        if (mode === 'playlist' && list.length > 0) {
          const targetId =
            tvActiveVideoIdRef.current && list.some((v) => v.id === tvActiveVideoIdRef.current)
              ? tvActiveVideoIdRef.current
              : list[0].id;
          playTvVideoById(targetId, true);
        }

        // Attach universal PCM audio tap for active mode
        attachTvAudioTap(ws, mode);

        // Push live video frames immediately & continuously (unthrottled in background tabs)
        pushFrame();
        const profile = getTvProfile(tvBitrateKbpsRef.current);
        startFrameTicker(profile.intervalMs);

        setTvOnAir(true);
        if (!isReconnect) {
          showToast(
            mode === 'playlist'
              ? 'Programme Vidéo TV 24h/24 EN DIRECT !'
              : 'Écran Direct TV 24h/24 EN DIRECT (vidéo + son universels) !',
            'success'
          );
        }
      };

      ws.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        try {
          const msg = JSON.parse(ev.data) as { type?: string; viewers?: number };
          if (msg.type === 'tv:meta' && typeof msg.viewers === 'number') {
            setTvViewers(msg.viewers);
          } else if (msg.type === 'tv:viewer-joined') {
            pushFrame();
            if (tvBroadcastModeRef.current === 'program') {
              syncTvMeta({
                broadcastMode: 'program',
                streamOverlay: getProgramStreamOverlay(programSceneRef.current),
                hasOverlay: programHasTopOverlayRef.current,
              });
            }
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        if (!tvWantedOnAirRef.current) {
          showToast('Connexion au serveur TV impossible.', 'error');
          setTvWsStatus('offline');
          setTvOnAir(false);
        }
      };

      ws.onclose = () => {
        if (tvWsRef.current !== ws) return;
        teardownTvConnection(false);
        if (tvWantedOnAirRef.current) {
          setTvWsStatus('reconnecting');
          if (tvReconnectTimerRef.current) window.clearTimeout(tvReconnectTimerRef.current);
          tvReconnectTimerRef.current = window.setTimeout(() => {
            if (tvWantedOnAirRef.current) {
              openTvSocket(true);
            }
          }, 2000);
        } else {
          setTvWsStatus('offline');
          setTvOnAir(false);
        }
      };
    },
    [attachTvAudioTap, playTvVideoById, sendTaggedBinary, showToast, teardownTvConnection]
  );

  const handleStartTvChannel = useCallback(
    (forceMode?: TvBroadcastMode) => {
      handleStopTvChannel(true);
      let modeToUse: TvBroadcastMode = forceMode || tvBroadcastModeRef.current;
      // Fallback automatically to Direct Écran if playlist is empty
      if (modeToUse === 'playlist' && tvVideoPlaylistRef.current.length === 0) {
        modeToUse = 'program';
        showToast('Programme vidéo vide : bascule automatique sur l’Écran Direct (Régie).', 'info');
      }
      if (modeToUse !== tvBroadcastModeRef.current) {
        setTvBroadcastMode(modeToUse);
        tvBroadcastModeRef.current = modeToUse;
      }
      if (modeToUse === 'program' && !programCanvasRef.current) {
        showToast('Écran Direct introuvable.', 'error');
        return;
      }
      tvWantedOnAirRef.current = true;
      openTvSocket(false);
    },
    [handleStopTvChannel, openTvSocket, showToast]
  );

  const handleUpdateTvStreamId = useCallback(
    (nextId: string) => {
      const clean = nextId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
      if (clean && clean.length < 3) {
        showToast('L’identifiant TV doit contenir au moins 3 caractères.', 'error');
        return;
      }
      setTvStreamId(clean);
      try {
        if (clean) localStorage.setItem('jtstudio-tv-stream-id', clean);
        else localStorage.removeItem('jtstudio-tv-stream-id');
      } catch {
        // ignore
      }
      const resolved = clean || duplexRoomId;
      effectiveTvRoomIdRef.current = resolved;
      showToast(`Identifiant TV mis à jour : ${resolved}`, 'success');
      if (tvOnAir) {
        tvWantedOnAirRef.current = true;
        teardownTvConnection(false);
        openTvSocket(false);
      }
    },
    [duplexRoomId, openTvSocket, showToast, teardownTvConnection, tvOnAir]
  );

  const handleChangeTvMode = useCallback(
    (mode: TvBroadcastMode) => {
      if (mode === 'playlist' && tvVideoPlaylistRef.current.length === 0 && tvOnAir) {
        showToast('Ajoutez d’abord une vidéo dans le Programme TV.', 'info');
      }
      setTvBroadcastMode(mode);
      tvBroadcastModeRef.current = mode;

      if (mode === 'playlist') {
        const list = tvVideoPlaylistRef.current;
        if (list.length > 0 && tvOnAir) {
          const targetId =
            tvActiveVideoIdRef.current && list.some((v) => v.id === tvActiveVideoIdRef.current)
              ? tvActiveVideoIdRef.current
              : list[0].id;
          playTvVideoById(targetId, false);
        }
      } else {
        tvPlaylistVideoRef.current?.pause();
        setTvNowPlaying('Émission en direct (Régie)');
        tvNowPlayingRef.current = 'Émission en direct (Régie)';
        setTvCaptureError(null);
      }

      // Hot-switch audio tap live with zero viewer disconnect
      if (tvOnAir && tvWsRef.current?.readyState === WebSocket.OPEN) {
        attachTvAudioTap(tvWsRef.current, mode);
        syncTvMeta({
          broadcastMode: mode,
          nowPlaying: mode === 'program' ? 'Émission en direct (Régie)' : tvNowPlayingRef.current,
          streamOverlay: mode === 'program' ? programStreamOverlayRef.current : null,
        });
        if (mode === 'program') {
          tvPushFrameRef.current?.();
        }
        showToast(
          mode === 'program'
            ? 'TV basculée sur l’Écran Direct (Régie)'
            : 'TV basculée sur le Programme Vidéo',
          'success'
        );
      }
    },
    [attachTvAudioTap, playTvVideoById, showToast, syncTvMeta, tvOnAir]
  );

  const handleToggleTvLoop = useCallback(() => {
    setTvPlaylistLoop((prev) => {
      tvPlaylistLoopRef.current = !prev;
      return !prev;
    });
  }, []);

  // Persist & hydrate TV Programme (metadata + IndexedDB video blobs + external URLs)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = localStorage.getItem('jtstudio-tv-playlist');
        if (!raw) {
          tvHydratedRef.current = true;
          return;
        }
        const saved = JSON.parse(raw) as Array<{
          id: string;
          title: string;
          mediaId?: string;
          externalUrl?: string;
          durationSec?: number;
          category?: string;
        }>;
        if (!Array.isArray(saved) || saved.length === 0) {
          tvHydratedRef.current = true;
          return;
        }
        const refs = saved
          .filter((v) => Boolean(v.mediaId))
          .map((v) => ({ mediaId: v.mediaId!, type: 'video' as const }));
        if (refs.length > 0) {
          await hydratePersistedMedia(refs);
        }
        if (cancelled) return;
        const restored: TvVideoItem[] = [];
        for (const item of saved) {
          if (item.externalUrl && /^https?:\/\//i.test(item.externalUrl)) {
            restored.push({
              id: item.id,
              title: item.title,
              url: item.externalUrl,
              externalUrl: item.externalUrl,
              durationSec: item.durationSec,
              category: item.category,
            });
          } else if (item.mediaId) {
            const stored = getLocalMedia(item.mediaId);
            if (stored?.url) {
              restored.push({
                id: item.id,
                title: item.title,
                url: stored.url,
                mediaId: item.mediaId,
                durationSec: item.durationSec,
                category: item.category,
              });
            }
          }
        }
        if (restored.length > 0) {
          setTvVideoPlaylist(restored);
          tvVideoPlaylistRef.current = restored;
          const savedActiveId = localStorage.getItem('jtstudio-tv-active-video');
          const active = restored.find((v) => v.id === savedActiveId) || restored[0];
          setTvActiveVideoId(active.id);
          tvActiveVideoIdRef.current = active.id;
          if (tvPlaylistVideoRef.current) {
            tvPlaylistVideoRef.current.src = active.url;
          }
        }
      } catch {
        // ignore corrupt saved TV playlist
      } finally {
        tvHydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!tvHydratedRef.current) return;
    try {
      const serializable = tvVideoPlaylist.map((v) => ({
        id: v.id,
        title: v.title,
        mediaId: v.mediaId,
        externalUrl: v.externalUrl,
        durationSec: v.durationSec,
        category: v.category,
      }));
      localStorage.setItem('jtstudio-tv-playlist', JSON.stringify(serializable));
    } catch {
      // ignore storage quota errors
    }
  }, [tvVideoPlaylist]);

  useEffect(() => {
    try {
      localStorage.setItem('jtstudio-tv-mode', tvBroadcastMode);
      localStorage.setItem('jtstudio-tv-loop', tvPlaylistLoop ? '1' : '0');
      localStorage.setItem('jtstudio-tv-now-playing', tvNowPlaying);
      if (tvActiveVideoId) {
        localStorage.setItem('jtstudio-tv-active-video', tvActiveVideoId);
      } else {
        localStorage.removeItem('jtstudio-tv-active-video');
      }
    } catch {
      // ignore
    }
  }, [tvActiveVideoId, tvBroadcastMode, tvNowPlaying, tvPlaylistLoop]);

  const handleAddTvVideos = useCallback(
    (files: FileList) => {
      const added: TvVideoItem[] = Array.from(files).map((file, i) => {
        const id = `tvv-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
        const stored = registerLocalMedia(file, 'video', `tv-${id}`);
        return {
          id,
          title: file.name.replace(/\.[^/.]+$/, ''),
          url: stored.url,
          mediaId: stored.id,
        };
      });
      setTvVideoPlaylist((prev) => {
        const next = [...prev, ...added];
        tvVideoPlaylistRef.current = next;
        if (!tvActiveVideoIdRef.current && added[0]) {
          setTvActiveVideoId(added[0].id);
          tvActiveVideoIdRef.current = added[0].id;
          if (tvPlaylistVideoRef.current) {
            tvPlaylistVideoRef.current.src = added[0].url;
          }
        }
        syncTvMeta({ playlist: next });
        return next;
      });
      // Read duration asynchronously
      added.forEach((item) => {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = item.url;
        probe.onloadedmetadata = () => {
          if (Number.isFinite(probe.duration) && probe.duration > 0) {
            setTvVideoPlaylist((prev) =>
              prev.map((v) =>
                v.id === item.id ? { ...v, durationSec: probe.duration } : v
              )
            );
          }
          probe.src = '';
        };
      });
      showToast(`${added.length} vidéo(s) ajoutée(s) et enregistrée(s) au Programme TV`, 'success');
    },
    [showToast, syncTvMeta]
  );

  const handleAddTvLink = useCallback(
    (url: string, title?: string) => {
      const trimmed = url.trim();
      if (!/^https?:\/\//i.test(trimmed)) {
        showToast('Veuillez saisir une URL vidéo http(s):// valide.', 'error');
        return;
      }
      const parsedStream = parseStreamLink(trimmed);
      if (parsedStream && !parsedStream.canvasDirect && parsedStream.embedUrl) {
        setActiveEmbedPreview({
          name: title?.trim() || `${parsedStream.providerLabel}`,
          url: trimmed,
          muted: false,
          expanded: true,
        });
        showToast(
          `Lien ${parsedStream.providerLabel} ouvert dans le lecteur intégré. Pour l’inclure directement dans le programme TV, utilisez un fichier MP4/WebM ou la capture d’écran.`,
          'info'
        );
        return;
      }
      const fallbackTitle =
        title?.trim() ||
        trimmed.split('/').pop()?.split('?')[0]?.replace(/\.[^/.]+$/, '') ||
        'Vidéo externe';
      const item: TvVideoItem = {
        id: `tvv-url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: fallbackTitle,
        url: trimmed,
        externalUrl: trimmed,
      };
      setTvVideoPlaylist((prev) => {
        const next = [...prev, item];
        tvVideoPlaylistRef.current = next;
        if (!tvActiveVideoIdRef.current) {
          setTvActiveVideoId(item.id);
          tvActiveVideoIdRef.current = item.id;
          if (tvPlaylistVideoRef.current) {
            tvPlaylistVideoRef.current.src = item.url;
          }
        }
        syncTvMeta({ playlist: next });
        return next;
      });
      showToast(`Lien vidéo « ${item.title} » ajouté et enregistré`, 'success');
    },
    [showToast, syncTvMeta]
  );

  const handleRemoveTvVideo = useCallback(
    (id: string) => {
      setTvVideoPlaylist((prev) => {
        const target = prev.find((v) => v.id === id);
        if (target?.mediaId) {
          deleteLocalMedia(target.mediaId);
        } else if (target?.url?.startsWith('blob:')) {
          URL.revokeObjectURL(target.url);
        }
        const next = prev.filter((v) => v.id !== id);
        tvVideoPlaylistRef.current = next;
        if (tvActiveVideoIdRef.current === id) {
          if (next[0]) {
            setTvActiveVideoId(next[0].id);
            tvActiveVideoIdRef.current = next[0].id;
            if (tvOnAir && tvBroadcastModeRef.current === 'playlist') {
              playTvVideoById(next[0].id, true);
            }
          } else {
            setTvActiveVideoId(null);
            tvActiveVideoIdRef.current = null;
            if (tvPlaylistVideoRef.current) {
              tvPlaylistVideoRef.current.pause();
              tvPlaylistVideoRef.current.src = '';
            }
          }
        }
        syncTvMeta({ playlist: next });
        return next;
      });
    },
    [playTvVideoById, syncTvMeta, tvOnAir]
  );

  const handleMoveTvVideo = useCallback(
    (id: string, dir: -1 | 1) => {
      setTvVideoPlaylist((prev) => {
        const idx = prev.findIndex((v) => v.id === id);
        const targetIdx = idx + dir;
        if (idx === -1 || targetIdx < 0 || targetIdx >= prev.length) return prev;
        const next = [...prev];
        const [moved] = next.splice(idx, 1);
        next.splice(targetIdx, 0, moved);
        tvVideoPlaylistRef.current = next;
        syncTvMeta({ playlist: next });
        return next;
      });
    },
    [syncTvMeta]
  );

  const handleReorderTvVideo = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      setTvVideoPlaylist((prev) => {
        const fromIdx = prev.findIndex((v) => v.id === fromId);
        const toIdx = prev.findIndex((v) => v.id === toId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        tvVideoPlaylistRef.current = next;
        syncTvMeta({ playlist: next });
        return next;
      });
    },
    [syncTvMeta]
  );

  const handleUpdateTvVideo = useCallback(
    (id: string, patch: { title?: string }) => {
      setTvVideoPlaylist((prev) => {
        const next = prev.map((v) => (v.id === id ? { ...v, ...patch } : v));
        tvVideoPlaylistRef.current = next;
        syncTvMeta({ playlist: next });
        return next;
      });
    },
    [syncTvMeta]
  );

  const handlePlayTvVideoNow = useCallback(
    (id: string) => {
      setTvBroadcastMode('playlist');
      tvBroadcastModeRef.current = 'playlist';
      playTvVideoById(id, true);
      if (tvOnAir && tvWsRef.current?.readyState === WebSocket.OPEN) {
        attachTvAudioTap(tvWsRef.current, 'playlist');
        syncTvMeta({ broadcastMode: 'playlist' });
      }
      showToast('Lecture vidéo lancée sur la chaîne TV', 'success');
    },
    [attachTvAudioTap, playTvVideoById, showToast, syncTvMeta, tvOnAir]
  );

  const handleUpdateTvChannel = useCallback(
    (patch: {
      channelName?: string;
      channelSlogan?: string;
      nowPlaying?: string;
      bitrateKbps?: number;
    }) => {
      if (patch.channelName !== undefined) {
        setTvChannelName(patch.channelName);
        tvChannelNameRef.current = patch.channelName;
        try {
          localStorage.setItem('jtstudio-tv-name', patch.channelName);
        } catch {
          // ignore
        }
      }
      if (patch.channelSlogan !== undefined) {
        setTvChannelSlogan(patch.channelSlogan);
        tvChannelSloganRef.current = patch.channelSlogan;
        try {
          localStorage.setItem('jtstudio-tv-slogan', patch.channelSlogan);
        } catch {
          // ignore
        }
      }
      if (patch.nowPlaying !== undefined) {
        setTvNowPlaying(patch.nowPlaying);
        tvNowPlayingRef.current = patch.nowPlaying;
      }
      if (patch.bitrateKbps !== undefined) {
        const clamped = Math.max(100, Math.min(100000, Math.round(patch.bitrateKbps)));
        setTvBitrateKbps(clamped);
        tvBitrateKbpsRef.current = clamped;
        try {
          localStorage.setItem('jtstudio-tv-bitrate', String(clamped));
        } catch {
          // ignore
        }
      }
      syncTvMeta(patch);
    },
    [syncTvMeta]
  );

  // Cleanup radio & TV on unmount
  useEffect(() => {
    return () => {
      radioWantedOnAirRef.current = false;
      tvWantedOnAirRef.current = false;
      if (radioReconnectTimerRef.current) window.clearTimeout(radioReconnectTimerRef.current);
      if (tvReconnectTimerRef.current) window.clearTimeout(tvReconnectTimerRef.current);
      if (radioPingTimerRef.current) window.clearInterval(radioPingTimerRef.current);
      if (tvPingTimerRef.current) window.clearInterval(tvPingTimerRef.current);
      if (radioPcmStopRef.current) radioPcmStopRef.current();
      if (tvPcmStopRef.current) tvPcmStopRef.current();
      if (tvFrameTimerRef.current) window.clearInterval(tvFrameTimerRef.current);
      if (tvFrameWorkerRef.current) {
        try {
          tvFrameWorkerRef.current.terminate();
        } catch {
          // ignore
        }
      }
      try {
        radioRecorderRef.current?.stop();
      } catch {
        // ignore
      }
      radioWsRef.current?.close();
      try {
        void autoDjCtxRef.current?.close();
      } catch {
        // ignore
      }
      try {
        void tvPlaylistAudioCtxRef.current?.close();
      } catch {
        // ignore
      }
      try {
        tvRecorderRef.current?.stop();
      } catch {
        // ignore
      }
      tvWsRef.current?.close();
    };
  }, []);

  // JT STUDIO 2026 — Quick Direct Lyrics Bar (bottom of screen)
  const quickLyricsLines = quickLyricsDraft
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const handleProjectQuickLyrics = useCallback(
    (toLive: boolean, forcedIndex?: number) => {
      if (quickLyricsLines.length === 0) {
        showToast('Saisissez au moins une ligne de paroles.', 'info');
        return;
      }
      const idx = Math.max(
        0,
        Math.min(quickLyricsLines.length - 1, forcedIndex ?? quickLyricsIndex)
      );
      setQuickLyricsIndex(idx);
      const overlay: ScriptureOverlayState = {
        mode: 'hymn',
        title: 'Paroles en direct',
        subtitle: `Ligne ${idx + 1}/${quickLyricsLines.length}`,
        body: quickLyricsLines[idx],
        layout: 'bottomBar',
        fontFamily: 'Manrope',
        fontSize: 40,
        bgOpacity: 0.88,
        accentColor: '#3B82F6',
        items: quickLyricsLines.map((line, i) => ({
          label: `Ligne ${i + 1}`,
          subtitle: `Ligne ${i + 1}/${quickLyricsLines.length}`,
          body: line,
        })),
        activeIndex: idx,
      };
      setPreviewScripture(overlay);
      ensureScriptureSourceInScene(previewSceneId, overlay);
      if (toLive) {
        setLiveScripture(overlay);
        showToast(`Paroles en direct (${idx + 1}/${quickLyricsLines.length})`, 'success');
      } else {
        showToast(`Paroles en aperçu (${idx + 1}/${quickLyricsLines.length})`, 'info');
      }
    },
    [ensureScriptureSourceInScene, previewSceneId, quickLyricsIndex, quickLyricsLines, showToast]
  );

  const handleChangeScriptureChapter = useCallback(
    async (delta: number) => {
      const target = previewScripture?.bibleMeta
        ? previewScripture
        : liveScripture?.bibleMeta
          ? liveScripture
          : null;
      const meta = target?.bibleMeta;
      if (!target || !meta) return;
      const nextChapter = Math.max(
        1,
        Math.min(meta.totalChapters, meta.chapter + delta)
      );
      if (nextChapter === meta.chapter) return;

      let loaded: OfflineBibleChapter | null = await getOfflineChapter(
        meta.translationSlug,
        meta.bookNr,
        nextChapter
      );

      if (!loaded) {
        try {
          const res = await fetch(
            `/api/bible/${meta.bookNr}/${nextChapter}?translation=${encodeURIComponent(
              meta.translationSlug
            )}`
          );
          if (res.ok) {
            const json = (await res.json()) as OfflineBibleChapter;
            if (json?.verses?.length) {
              loaded = json;
              void saveOfflineChapter(meta.translationSlug, json);
            }
          }
        } catch {
          // ignore network errors offline
        }
      }

      if (!loaded || !loaded.verses.length) {
        showToast(
          `Chapitre ${meta.bookName} ${nextChapter} indisponible hors ligne.`,
          'error'
        );
        return;
      }

      const items = loaded.verses.map((v) => ({
        label: `${meta.bookName} ${nextChapter}:${v.verse}`,
        subtitle: meta.translationName,
        body: v.text,
      }));
      const first = items[0];
      const nextOverlay: ScriptureOverlayState = {
        ...target,
        mode: 'bible',
        title: first.label,
        subtitle: meta.translationName,
        body: first.body,
        items,
        activeIndex: 0,
        bibleMeta: {
          ...meta,
          chapter: nextChapter,
        },
      };
      setPreviewScripture(nextOverlay);
      ensureScriptureSourceInScene(previewSceneId, nextOverlay);
      showToast(`Aperçu : ${meta.bookName} ${nextChapter}`, 'info');
    },
    [ensureScriptureSourceInScene, previewSceneId, previewScripture, liveScripture, showToast]
  );

  const handleSelectHymnById = useCallback(
    (hymnId: string) => {
      const hymn = hymns.find((h) => h.id === hymnId);
      if (!hymn || !hymn.slides.length) return;
      const base = previewScripture || liveScripture;
      const items = hymn.slides.map((s) => ({
        label: `Cantique #${hymn.number} — ${hymn.title}`,
        subtitle: s.label,
        body: s.lines,
      }));
      const first = items[0];
      const nextHymnOverlay: ScriptureOverlayState = {
        mode: 'hymn',
        title: first.label,
        subtitle: first.subtitle || 'Strophe 1',
        body: first.body,
        layout: base?.layout || 'lowerThird',
        fontFamily: base?.fontFamily || 'Manrope',
        fontSize: base?.fontSize || 42,
        bgOpacity: base?.bgOpacity ?? 0.85,
        accentColor: base?.accentColor || '#3B82F6',
        items,
        activeIndex: 0,
        hymnId: hymn.id,
      };
      setPreviewScripture(nextHymnOverlay);
      ensureScriptureSourceInScene(previewSceneId, nextHymnOverlay);
      showToast(`Aperçu : Cantique #${hymn.number}`, 'info');
    },
    [ensureScriptureSourceInScene, hymns, previewSceneId, previewScripture, liveScripture, showToast]
  );

  const handleRegenerateDuplexRoom = () => {
    const next = generateClientRoomId();
    try {
      localStorage.setItem('castflow-duplex-room', next);
    } catch {
      // ignore
    }
    const freshToken = generateInviteToken();
    cameraInviteTokenRef.current = freshToken;
    setCameraInviteToken(freshToken);
    setCameraSlotRotatedAt(undefined);
    setDuplexRoomId(next);
    showToast('Nouvelle salle caméra générée', 'info');
  };

  const handleToggleGuestOnAir = (guest: DuplexGuestInfo) => {
    const isInPreview = previewScene.sources.some(
      (s) => s.type === 'guest' && s.guestId === guest.id && s.visible
    );

    if (!isInPreview) {
      // Stage strictly into PREVIEW scene first — nothing goes live until Transition!
      setScenes((prev) =>
        prev.map((sc) => {
          if (sc.id !== previewScene.id) return sc;
          const exists = sc.sources.some(
            (s) => s.type === 'guest' && s.guestId === guest.id
          );
          if (exists) {
            return {
              ...sc,
              sources: sc.sources.map((s) =>
                s.type === 'guest' && s.guestId === guest.id
                  ? { ...s, visible: true }
                  : s
              ),
            };
          }
          const guestSource: SceneSource = {
            id: `src-guest-${guest.id}`,
            name: guest.name,
            type: 'guest',
            guestId: guest.id,
            visible: true,
            locked: false,
            x: 0.56,
            y: 0.14,
            width: 0.4,
            height: 0.46,
            opacity: 1,
            flipX: false,
            maskShape: 'rounded',
            borderColor: '#3B82F6',
            borderWidth: 3,
          };
          return { ...sc, sources: [...sc.sources, guestSource] };
        })
      );
      showToast(
        `${guest.name} placé en aperçu. Appuyez sur Transition pour passer en direct.`,
        'info'
      );
    } else {
      setScenes((prev) =>
        prev.map((sc) =>
          sc.id === previewScene.id
            ? {
                ...sc,
                sources: sc.sources.map((s) =>
                  s.type === 'guest' && s.guestId === guest.id
                    ? { ...s, visible: false }
                    : s
                ),
              }
            : sc
        )
      );
      showToast(
        `${guest.name} masqué en aperçu. Appuyez sur Transition pour appliquer en direct.`,
        'info'
      );
    }
  };

  const handleCreateSplitDuplex = (guest: DuplexGuestInfo) => {
    const ts = Date.now();
    const newScene: Scene = {
      id: `scene-duplex-${ts}`,
      name: `Duplex · ${guest.name}`,
      sources: [
        {
          id: `src-${ts}-bg`,
          name: 'Fond duplex',
          type: 'color',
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
          color: '#0B0E14',
        },
        {
          id: `src-${ts}-host`,
          name: 'Présentateur (Vous)',
          type: 'camera',
          visible: true,
          locked: false,
          x: 0.03,
          y: 0.14,
          width: 0.455,
          height: 0.72,
          opacity: 1,
          flipX: true,
          maskShape: 'rounded',
          borderColor: '#3B82F6',
          borderWidth: 3,
          facingMode: cameraFacing,
        },
        {
          id: `src-${ts}-guest`,
          name: guest.name,
          type: 'guest',
          guestId: guest.id,
          visible: true,
          locked: false,
          x: 0.515,
          y: 0.14,
          width: 0.455,
          height: 0.72,
          opacity: 1,
          flipX: false,
          maskShape: 'rounded',
          borderColor: '#E53935',
          borderWidth: 3,
        },
        {
          id: `src-${ts}-label-host`,
          name: 'Bandeau présentateur',
          type: 'lowerThird',
          visible: true,
          locked: false,
          x: 0.04,
          y: 0.8,
          width: 0.34,
          height: 0.11,
          opacity: 1,
          flipX: false,
          maskShape: 'rounded',
          borderColor: '#3B82F6',
          borderWidth: 0,
          text: 'Studio',
          subText: 'Présentateur',
          fontSize: 28,
          fontFamily: 'Manrope',
          styleVariant: 'broadcast',
          textColor: '#F8FAFC',
          bgColor: '#0F131A',
          bgOpacity: 0.9,
          accentColor: '#3B82F6',
          animation: 'slideLeft',
          animationSpeed: 0.7,
        },
        {
          id: `src-${ts}-label-guest`,
          name: `Bandeau ${guest.name}`,
          type: 'lowerThird',
          visible: true,
          locked: false,
          x: 0.525,
          y: 0.8,
          width: 0.34,
          height: 0.11,
          opacity: 1,
          flipX: false,
          maskShape: 'rounded',
          borderColor: '#E53935',
          borderWidth: 0,
          text: guest.name,
          subText: 'En duplex direct',
          fontSize: 28,
          fontFamily: 'Manrope',
          styleVariant: 'broadcast',
          textColor: '#F8FAFC',
          bgColor: '#0F131A',
          bgOpacity: 0.9,
          accentColor: '#E53935',
          animation: 'slideLeft',
          animationSpeed: 0.85,
        },
      ],
    };
    setScenes((prev) => [...prev, newScene]);
    setPreviewSceneId(newScene.id);
    setShowDuplex(false);
    showToast(
      `Scène Duplex 50/50 prête en aperçu. Appuyez sur Transition pour passer en direct.`,
      'info'
    );
  };

  const previewScene =
    scenes.find((s) => s.id === previewSceneId) || scenes[0];
  // Strictly edit PREVIEW first — Program is an immutable frozen snapshot
  const editableScene = previewScene;

  // Separate wireless companion mobile cameras (Iriun style) from Duplex guests
  const phoneCameras = duplexGuests.filter((g) => g.role === 'camera');
  const remoteGuests = duplexGuests.filter((g) => g.role !== 'camera');

  const previewSceneDirty = !areScenesEqual(previewScene, programScene);
  const hasPendingScripture =
    previewScripture !== null &&
    !isSameScripture(previewScripture, liveScripture);
  const hasPendingPreview = previewSceneDirty || hasPendingScripture;

  // Automatically sync real-time tally lights on mobile cameras AND duplex guests from PROGRAM only
  useEffect(() => {
    const ctrl = duplexHostRef.current;
    if (!ctrl || duplexGuests.length === 0) return;

    const programCamIds = new Set(
      programScene.sources
        .filter(
          (s) => (s.type === 'phoneCam' || s.type === 'guest') && s.visible && s.guestId
        )
        .map((s) => s.guestId!)
    );
    const previewCamIds = new Set(
      previewScene.sources
        .filter(
          (s) => (s.type === 'phoneCam' || s.type === 'guest') && s.visible && s.guestId
        )
        .map((s) => s.guestId!)
    );

    const activeIds = new Set<string>();
    for (const peer of duplexGuests) {
      activeIds.add(peer.id);
      const desired: TallyState = programCamIds.has(peer.id)
        ? 'live'
        : previewCamIds.has(peer.id)
          ? 'preview'
          : 'standby';
      const prevSent = lastCameraTallyRef.current.get(peer.id);
      if (prevSent !== desired) {
        lastCameraTallyRef.current.set(peer.id, desired);
        ctrl.setGuestTally(peer.id, desired);
      }
    }

    // Prune disconnected IDs from tracking map
    for (const id of Array.from(lastCameraTallyRef.current.keys())) {
      if (!activeIds.has(id)) {
        lastCameraTallyRef.current.delete(id);
      }
    }
  }, [duplexGuests, programScene, previewScene]);

  const handleSetPhoneCameraLive = (cam: DuplexGuestInfo) => {
    // Always place cameras into Sources of the active Aperçu scene — never create a new Scene!
    const targetScene = editableScene;
    const existingSrc = targetScene.sources.find(
      (s) => s.type === 'phoneCam' && s.guestId === cam.id
    );
    if (existingSrc) {
      setScenes((prev) =>
        prev.map((sc) =>
          sc.id === targetScene.id
            ? {
                ...sc,
                sources: sc.sources.map((s) =>
                  s.id === existingSrc.id ? { ...s, visible: true } : s
                ),
              }
            : sc
        )
      );
      setSelectedSourceId(existingSrc.id);
    } else {
      const src: SceneSource = {
        id: `src-${Date.now()}-cam`,
        name: cam.name,
        type: 'phoneCam',
        guestId: cam.id,
        visible: true,
        locked: false,
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        opacity: 1,
        flipX: false,
        maskShape: 'none',
        borderColor: '#22C55E',
        borderWidth: 0,
      };
      setScenes((prev) =>
        prev.map((sc) =>
          sc.id === targetScene.id
            ? { ...sc, sources: [...sc.sources, src] }
            : sc
        )
      );
      setSelectedSourceId(src.id);
    }
    setShowCameraHub(false);
    showToast(
      `Caméra « ${cam.name} » ajoutée dans Sources (${targetScene.name}). Appuyez sur Transition pour passer en direct.`,
      'success'
    );
  };

  const handleAddPhoneCameraToScene = (cam: DuplexGuestInfo) => {
    const src: SceneSource = {
      id: `src-phonecam-${Date.now()}`,
      name: cam.name,
      type: 'phoneCam',
      guestId: cam.id,
      visible: true,
      locked: false,
      x: 0.6,
      y: 0.5,
      width: 0.34,
      height: 0.42,
      opacity: 1,
      flipX: false,
      maskShape: 'rounded',
      borderColor: '#22C55E',
      borderWidth: 2,
    };
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? { ...sc, sources: [...sc.sources, src] }
          : sc
      )
    );
    setSelectedSourceId(src.id);
    setShowCameraHub(false);
    showToast(
      `Calque « ${cam.name} » ajouté en aperçu. Validez la transition pour passer en direct.`,
      'info'
    );
  };

  // Toggle Camera
  const handleToggleCamera = async (
    overrideFacing?: 'user' | 'environment'
  ) => {
    const targetFacing = overrideFacing || cameraFacing;

    if (cameraActive && !overrideFacing) {
      stopStream(cameraStreamRef.current);
      cameraStreamRef.current = null;
      if (mediaRef.current.cameraVideo) {
        mediaRef.current.cameraVideo.srcObject = null;
      }
      mediaRef.current.cameraActive = false;
      setCameraActive(false);
      showToast('Caméra désactivée', 'info');
      return;
    }

    try {
      stopStream(cameraStreamRef.current);
      const stream = await startCameraStream(targetFacing, settings.resolution);
      cameraStreamRef.current = stream;

      if (!mediaRef.current.cameraVideo) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        mediaRef.current.cameraVideo = video;
      }
      mountHiddenVideo(mediaRef.current.cameraVideo);
      mediaRef.current.cameraVideo.srcObject = stream;
      await mediaRef.current.cameraVideo.play();
      mediaRef.current.cameraActive = true;
      setCameraFacing(targetFacing);
      setCameraActive(true);
      showToast(
        targetFacing === 'user'
          ? 'Caméra frontale activée'
          : 'Caméra arrière activée',
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Impossible d’accéder à la caméra.';
      showToast(msg, 'error');
    }
  };

  const handleFlipCamera = () => {
    const next = cameraFacing === 'user' ? 'environment' : 'user';
    if (cameraActive) {
      void handleToggleCamera(next);
    } else {
      setCameraFacing(next);
      showToast(
        next === 'user' ? 'Caméra frontale sélectionnée' : 'Caméra arrière sélectionnée',
        'info'
      );
    }
  };

  // Toggle Screen Share (supports choosing window / monitor / tab and controlling captured audio)
  const handleToggleScreen = async (opts?: {
    surface?: 'monitor' | 'window' | 'browser';
    captureAudio?: boolean;
    muted?: boolean;
    forceRepick?: boolean;
  }) => {
    const forceRepick = Boolean(opts?.forceRepick);
    if (screenActive && !forceRepick) {
      stopStream(screenStreamRef.current);
      screenStreamRef.current = null;
      if (mediaRef.current.screenVideo) {
        mediaRef.current.screenVideo.srcObject = null;
      }
      mediaRef.current.screenActive = false;
      audioEngineRef.current?.detachStream('desktop');
      setScreenActive(false);
      setScreenAudioActive(false);
      showToast('Partage d’écran arrêté', 'info');
      return;
    }

    // Close previous capture before re-opening the window picker
    if (screenActive && forceRepick) {
      stopStream(screenStreamRef.current);
      screenStreamRef.current = null;
      if (mediaRef.current.screenVideo) {
        mediaRef.current.screenVideo.srcObject = null;
      }
      mediaRef.current.screenActive = false;
      audioEngineRef.current?.detachStream('desktop');
      setScreenActive(false);
      setScreenAudioActive(false);
    }

    const captureAudio = opts?.captureAudio !== false;
    const surface = opts?.surface ?? 'window';

    try {
      const stream = await startScreenShareStream(settings.resolution, {
        surface,
        captureAudio,
      });
      screenStreamRef.current = stream;

      if (!mediaRef.current.screenVideo) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        mediaRef.current.screenVideo = video;
      }
      mountHiddenVideo(mediaRef.current.screenVideo);
      mediaRef.current.screenVideo.srcObject = stream;
      await mediaRef.current.screenVideo.play();
      mediaRef.current.screenActive = true;
      setScreenActive(true);

      const audioTracks = stream.getAudioTracks();
      const shouldMute =
        opts?.muted !== undefined
          ? opts.muted
          : Boolean(audioChannels.find((c) => c.id === 'desktop')?.muted);

      if (audioTracks.length > 0) {
        audioTracks.forEach((t) => {
          t.enabled = !shouldMute;
        });
      }

      const hasSysAudio =
        audioEngineRef.current?.attachStream('desktop', stream) ?? false;
      setScreenAudioActive(hasSysAudio);

      if (opts?.muted !== undefined) {
        setAudioChannels((prev) =>
          prev.map((ch) =>
            ch.id === 'desktop' ? { ...ch, muted: shouldMute } : ch
          )
        );
      }

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        mediaRef.current.screenActive = false;
        audioEngineRef.current?.detachStream('desktop');
        setScreenActive(false);
        setScreenAudioActive(false);
      });

      const surfaceLabel =
        surface === 'window'
          ? 'Fenêtre'
          : surface === 'browser'
            ? 'Onglet'
            : 'Écran';

      if (hasSysAudio) {
        showToast(
          shouldMute
            ? `${surfaceLabel} capturé (audio inclus, coupé)`
            : `${surfaceLabel} et audio capturés`,
          'success'
        );
      } else if (captureAudio) {
        showToast(
          `${surfaceLabel} capturé (aucun son détecté sur cette source)`,
          'info'
        );
      } else {
        showToast(`${surfaceLabel} capturé (sans audio)`, 'success');
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Capture d’écran refusée.';
      showToast(msg, 'error');
    }
  };

  const handleToggleScreenAudioMute = (source?: SceneSource) => {
    const desktopCh = audioChannels.find((c) => c.id === 'desktop');
    const currentlyMuted =
      source?.screenAudioMuted !== undefined
        ? source.screenAudioMuted
        : Boolean(desktopCh?.muted);
    const nextMuted = !currentlyMuted;

    screenStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });

    setAudioChannels((prev) =>
      prev.map((ch) =>
        ch.id === 'desktop' ? { ...ch, muted: nextMuted } : ch
      )
    );

    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? {
              ...sc,
              sources: sc.sources.map((s) =>
                s.type === 'screen' ? { ...s, screenAudioMuted: nextMuted } : s
              ),
            }
          : sc
      )
    );

    showToast(
      nextMuted ? 'Son de la fenêtre coupé' : 'Son de la fenêtre réactivé',
      'info'
    );
  };

  // Start or reuse a specific physical/virtual camera or capture card stream
  const ensureCameraDeviceStream = useCallback(
    async (
      deviceId: string,
      resolution?: '2160p' | '1440p' | '1080p' | '720p' | '480p',
      options?: { captureAudio?: boolean }
    ) => {
      if (!deviceId) return false;
      const existing = extraCameraStreamsRef.current.get(deviceId);
      const wantsAudio = Boolean(options?.captureAudio);
      if (
        existing &&
        existing.active &&
        (!wantsAudio || existing.getAudioTracks().length > 0)
      ) {
        return true;
      }
      if (existing) {
        stopStream(existing);
        audioEngineRef.current?.detachGuestStream(`cam-dev-${deviceId}`);
      }
      try {
        const stream = await startCameraStream(
          cameraFacing,
          resolution || settings.resolution,
          deviceId,
          { captureAudio: wantsAudio }
        );
        extraCameraStreamsRef.current.set(deviceId, stream);
        if (!mediaRef.current.cameraVideos) {
          mediaRef.current.cameraVideos = new Map();
        }
        let video = mediaRef.current.cameraVideos.get(deviceId);
        if (!video) {
          video = document.createElement('video');
          video.muted = true;
          video.playsInline = true;
          video.autoplay = true;
          mediaRef.current.cameraVideos.set(deviceId, video);
        }
        mountHiddenVideo(video);
        video.srcObject = stream;
        await video.play();
        if (stream.getAudioTracks().length > 0) {
          audioEngineRef.current?.resume();
          audioEngineRef.current?.attachGuestStream(
            `cam-dev-${deviceId}`,
            stream
          );
        }
        setActiveCamDeviceIds(Array.from(extraCameraStreamsRef.current.keys()));
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Impossible d’ouvrir ce périphérique vidéo.';
        showToast(msg, 'error');
        return false;
      }
    },
    [cameraFacing, settings.resolution, showToast]
  );

  // Toggle Microphone + Web Audio DSP Engine
  const handleToggleMic = async (overrideDeviceId?: string) => {
    const micCfg = audioChannels.find((c) => c.id === 'mic');
    const targetDeviceId =
      overrideDeviceId !== undefined ? overrideDeviceId : micCfg?.deviceId;

    if (micActive && overrideDeviceId === undefined) {
      stopStream(micStreamRef.current);
      micStreamRef.current = null;
      audioEngineRef.current?.detachStream('mic');
      setMicActive(false);
      showToast('Microphone coupé', 'info');
      return;
    }

    try {
      stopStream(micStreamRef.current);
      const stream = await startMicrophoneStream(targetDeviceId || undefined);
      micStreamRef.current = stream;
      audioEngineRef.current?.resume();
      audioEngineRef.current?.attachStream('mic', stream);
      if (micCfg) {
        audioEngineRef.current?.applyChannelConfig('mic', micCfg);
      }
      setMicActive(true);
      showToast('Microphone actif avec filtres temps réel', 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Impossible d’accéder au microphone.';
      showToast(msg, 'error');
    }
  };

  const handleToggleTabCaptureForLive = useCallback(async () => {
    if (liveTabCaptureStreamRef.current) {
      liveTabCaptureStreamRef.current.getTracks().forEach((t) => t.stop());
      liveTabCaptureStreamRef.current = null;
      setLiveTabCaptureActive(false);
      showToast('Capture d’onglet pour le Live arrêtée.', 'info');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showToast('La capture d’onglet n’est pas disponible sur ce navigateur.', 'error');
      return;
    }
    try {
      const displayOpts = {
        video: { frameRate: settings.fps },
        audio: true,
        preferCurrentTab: true,
      } as DisplayMediaStreamOptions;
      const stream = await navigator.mediaDevices.getDisplayMedia(displayOpts);
      liveTabCaptureStreamRef.current = stream;
      setLiveTabCaptureActive(true);
      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        vTrack.onended = () => {
          liveTabCaptureStreamRef.current = null;
          setLiveTabCaptureActive(false);
        };
      }
      showToast(
        'Capture active ! YouTube, l’audio et vos textes Bible/Logo seront diffusés sur vos plateformes Live.',
        'success'
      );
    } catch {
      showToast('Capture d’onglet annulée.', 'info');
    }
  }, [settings.fps, showToast]);

  // Combine Canvas video stream (or captured tab stream with YouTube) + filtered Web Audio master bus
  const buildCompositeStream = (): MediaStream | null => {
    const tabStream = liveTabCaptureStreamRef.current;
    if (tabStream && tabStream.getVideoTracks().some((t) => t.readyState === 'live')) {
      const tracks: MediaStreamTrack[] = [...tabStream.getVideoTracks()];
      const tabAudio = tabStream.getAudioTracks().filter((t) => t.readyState === 'live');
      const studioAudio = audioEngineRef.current?.getMasterAudioStream()?.getAudioTracks() || [];
      if (tabAudio.length > 0) {
        tracks.push(...tabAudio);
      } else if (studioAudio.length > 0) {
        tracks.push(...studioAudio);
      }
      return new MediaStream(tracks);
    }
    const canvas = programCanvasRef.current;
    if (!canvas) return null;
    const ovCanvas = programOverlayCanvasRef.current;
    const hasTop = programHasTopOverlayRef.current && ovCanvas && ovCanvas.width > 0;
    let sourceCanvas: HTMLCanvasElement = canvas;
    if (hasTop && ovCanvas) {
      if (!liveCompositeCanvasRef.current) {
        liveCompositeCanvasRef.current = document.createElement('canvas');
      }
      const comp = liveCompositeCanvasRef.current;
      if (comp.width !== canvas.width || comp.height !== canvas.height) {
        comp.width = canvas.width || 1280;
        comp.height = canvas.height || 720;
      }
      const cctx = comp.getContext('2d');
      if (cctx) {
        cctx.drawImage(canvas, 0, 0, comp.width, comp.height);
        cctx.drawImage(ovCanvas, 0, 0, comp.width, comp.height);
      }
      sourceCanvas = comp;
    }
    const videoStream = sourceCanvas.captureStream(settings.fps);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    const audioStream = audioEngineRef.current?.getMasterAudioStream();
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }
    return new MediaStream(tracks);
  };

  // Toggle Game Capture (60 fps optimized window/fullscreen capture with system audio)
  const handleToggleGameCapture = async (opts?: {
    surface?: 'monitor' | 'window' | 'browser';
    captureAudio?: boolean;
    muted?: boolean;
    forceRepick?: boolean;
  }) => {
    const forceRepick = Boolean(opts?.forceRepick);
    if (gameActive && !forceRepick) {
      stopStream(gameStreamRef.current);
      gameStreamRef.current = null;
      if (mediaRef.current.gameVideo) {
        mediaRef.current.gameVideo.srcObject = null;
      }
      mediaRef.current.gameActive = false;
      setGameActive(false);
      showToast('Capture de jeu arrêtée', 'info');
      return;
    }

    if (gameActive && forceRepick) {
      stopStream(gameStreamRef.current);
      gameStreamRef.current = null;
      if (mediaRef.current.gameVideo) {
        mediaRef.current.gameVideo.srcObject = null;
      }
      mediaRef.current.gameActive = false;
      setGameActive(false);
    }

    const captureAudio = opts?.captureAudio !== false;
    const surface = opts?.surface ?? 'window';

    try {
      const stream = await startGameCaptureStream(settings.resolution, {
        surface,
        captureAudio,
      });
      gameStreamRef.current = stream;

      if (!mediaRef.current.gameVideo) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        mediaRef.current.gameVideo = video;
      }
      mountHiddenVideo(mediaRef.current.gameVideo);
      mediaRef.current.gameVideo.srcObject = stream;
      await mediaRef.current.gameVideo.play();
      mediaRef.current.gameActive = true;
      setGameActive(true);

      const audioTracks = stream.getAudioTracks();
      const shouldMute =
        opts?.muted !== undefined
          ? opts.muted
          : Boolean(audioChannels.find((c) => c.id === 'desktop')?.muted);
      audioTracks.forEach((t) => {
        t.enabled = !shouldMute;
      });
      if (audioTracks.length > 0 && !screenAudioActive) {
        audioEngineRef.current?.attachStream('desktop', stream);
      }

      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        vTrack.onended = () => {
          stopStream(gameStreamRef.current);
          gameStreamRef.current = null;
          if (mediaRef.current.gameVideo) {
            mediaRef.current.gameVideo.srcObject = null;
          }
          mediaRef.current.gameActive = false;
          setGameActive(false);
          showToast('Capture de jeu terminée', 'info');
        };
      }
      showToast(
        audioTracks.length > 0
          ? 'Capture de jeu active (60 fps + audio)'
          : 'Capture de jeu active (60 fps)',
        'success'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'NotAllowedError') return;
      showToast(
        err instanceof Error
          ? err.message
          : 'Impossible de démarrer la capture de jeu.',
        'error'
      );
    }
  };

  // Start / Stop local recording (configurable format, MP4 by default + Studio Vidéo)
  const handleToggleRecording = () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const composite = buildCompositeStream();
    if (!composite) {
      showToast('Canvas de sortie indisponible.', 'error');
      return;
    }

    const preferredFmt = settings.recordingFormat || 'mp4';
    const recEnc = settings.recordingEncoder || settings.videoEncoder || 'libx264';
    const codecPref =
      preferredFmt === 'webm'
        ? recEnc === 'libvpx' || settings.outputFormat === 'webm-vp8'
          ? 'webm-vp8'
          : 'webm-vp9'
        : 'mp4-h264';
    const mime = selectSupportedRecorderMime(codecPref);
    const recQuality = settings.recordingQuality || 'high';
    const targetRecBitrateKbps =
      recQuality === 'same'
        ? settings.videoBitrateKbps
        : recQuality === 'lossless'
          ? 14000
          : recQuality === 'medium'
            ? 4500
            : recQuality === 'low'
              ? 2500
              : Math.max(settings.recordingBitrateKbps || 8000, 1500);
    const targetRecAudioKbps =
      settings.recordingAudioBitrateKbps || settings.audioBitrateKbps;
    try {
      const recorder = new MediaRecorder(composite, {
        ...(mime ? { mimeType: mime } : {}),
        videoBitsPerSecond: targetRecBitrateKbps * 1000,
        audioBitsPerSecond: targetRecAudioKbps * 1000,
      });

      recordedChunksRef.current = [];
      recordingStartAtRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const type = mime || 'video/webm';
        const isNativeMp4 = type.includes('mp4');
        const actualExt = isNativeMp4 ? 'mp4' : 'webm';
        const blob = new Blob(recordedChunksRef.current, { type });
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartAtRef.current) / 1000)
        );
        const recName = `castflow-${new Date()
          .toISOString()
          .slice(0, 19)
          .replace(/[:T]/g, '-')}.${actualExt}`;
        const recItem: StudioRecordingItem = {
          id: `rec-${Date.now()}`,
          name: recName,
          blob,
          mimeType: type,
          format: isNativeMp4 ? 'mp4' : 'webm',
          sizeBytes: blob.size,
          createdAt: Date.now(),
          durationSec,
        };
        setRecentRecordings((prev) => [recItem, ...prev].slice(0, 10));

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = recName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);

        if (preferredFmt !== actualExt) {
          setVideoStudioRecId(recItem.id);
          setShowVideoStudio(true);
          showToast(
            `Enregistré en .${actualExt} — Studio Vidéo ouvert pour convertir en .${preferredFmt.toUpperCase()}`,
            'info'
          );
        } else {
          showToast(
            `Enregistrement téléchargé (.${actualExt}) · Disponible dans Studio Vidéo`,
            'success'
          );
        }
      };

      recorder.start(1000);
      recorderRef.current = recorder;
      setIsRecording(true);
      showToast(
        `Enregistrement démarré (format cible : ${preferredFmt.toUpperCase()})`,
        'success'
      );
    } catch {
      showToast(
        'Votre navigateur ne prend pas en charge l’enregistrement vidéo.',
        'error'
      );
    }
  };

  // Per-platform live broadcast helpers (launch all OR each platform individually)
  const stopDestinationInternal = useCallback((id: string) => {
    const rec = destRecordersRef.current.get(id);
    if (rec) {
      try {
        if (rec.state !== 'inactive') rec.stop();
      } catch {
        // ignore
      }
      destRecordersRef.current.delete(id);
    }
    const ws = destSocketsRef.current.get(id);
    if (ws) {
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'stop' }));
        }
        ws.close();
      } catch {
        // ignore
      }
      destSocketsRef.current.delete(id);
    }
  }, []);

  const pickLiveRelayMime = (): string => {
    const preferH264 =
      settings.videoEncoder === 'copy' || settings.outputFormat === 'mp4-h264';
    const candidates = preferH264
      ? [
          'video/webm;codecs=h264,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9,opus',
          'video/webm',
          'video/webm;codecs=vp8',
        ]
      : [
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=h264,opus',
          'video/webm;codecs=vp9,opus',
          'video/webm',
          'video/webm;codecs=vp8',
        ];
    if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
      for (const mime of candidates) {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      }
    }
    return selectSupportedRecorderMime('auto');
  };

  const handleStartDestination = (id: string) => {
    const dest = destinations.find((d) => d.id === id);
    if (!dest) return;
    if (dest.status === 'live' || dest.status === 'connecting') {
      return;
    }

    const serverUrl = (dest.serverUrl || '').trim();
    const streamKey = (dest.streamKey || '').trim();

    if (!/^rtmps?:\/\//i.test(serverUrl)) {
      setDestinations((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                status: 'error',
                startedAt: undefined,
                lastError: 'URL RTMP/RTMPS invalide',
              }
            : d
        )
      );
      showToast(
        `${dest.name} : renseignez une URL rtmp:// ou rtmps:// valide.`,
        'error'
      );
      setShowDestinations(true);
      return;
    }

    if (!streamKey) {
      setDestinations((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                status: 'error',
                startedAt: undefined,
                lastError: 'Clé de stream manquante',
              }
            : d
        )
      );
      showToast(
        `${dest.name} : ajoutez votre clé de stream avant de lancer le direct.`,
        'error'
      );
      setShowDestinations(true);
      return;
    }

    const composite = buildCompositeStream();
    if (!composite) {
      showToast('Aperçu programme indisponible pour démarrer le flux.', 'error');
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const relayUrl =
      settings.relayWsUrl.trim() || `${proto}//${window.location.host}/ws/rtmp`;
    const hasAudio = composite.getAudioTracks().length > 0;

    // Status becomes 'connecting' first — chrono does NOT start until confirmed 'rtmp:live' by the platform
    setDestinations((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              status: 'connecting',
              startedAt: undefined,
              lastError: undefined,
              liveFps: undefined,
              liveBitrateKbps: undefined,
              liveFrames: undefined,
            }
          : d
      )
    );
    showToast(`Connexion directe vers ${dest.name}…`, 'info');

    try {
      const ws = new WebSocket(relayUrl);
      destSocketsRef.current.set(id, ws);

      ws.onopen = () => {
        const mime = pickLiveRelayMime();
        ws.send(
          JSON.stringify({
            type: 'init',
            hasAudio,
            inputMime: mime,
            fps: settings.fps,
            audioBitrateKbps: settings.audioBitrateKbps,
            streamFormat: settings.streamFormat || 'flv',
            videoEncoder: settings.videoEncoder || 'libx264',
            audioEncoder: settings.audioEncoder || 'aac',
            audioSampleRate: settings.audioSampleRate || 44100,
            rateControl: settings.rateControl || 'CBR',
            crfValue: settings.crfValue ?? 23,
            x264Preset: settings.x264Preset || 'ultrafast',
            x264Profile: settings.x264Profile || 'main',
            x264Tune: settings.x264Tune || 'zerolatency',
            keyframeIntervalSec: settings.keyframeIntervalSec || 2,
            destination: {
              id: dest.id,
              platform: dest.platform,
              serverUrl,
              streamKey,
              bitrateKbps: dest.bitrateKbps || settings.videoBitrateKbps,
              audioBitrateKbps: settings.audioBitrateKbps,
            },
            destinations: [
              {
                id: dest.id,
                platform: dest.platform,
                serverUrl,
                streamKey,
                bitrateKbps: dest.bitrateKbps || settings.videoBitrateKbps,
              },
            ],
          })
        );

        const rec = new MediaRecorder(composite, {
          ...(mime ? { mimeType: mime } : {}),
          videoBitsPerSecond:
            (dest.bitrateKbps || settings.videoBitrateKbps) * 1000,
          audioBitsPerSecond: settings.audioBitrateKbps * 1000,
        });
        rec.ondataavailable = (ev) => {
          if (
            ev.data.size > 0 &&
            ws.readyState === WebSocket.OPEN &&
            ws.bufferedAmount < 4_000_000
          ) {
            ws.send(ev.data);
          }
        };
        rec.start(250);
        destRecordersRef.current.set(id, rec);
      };

      ws.onmessage = (ev) => {
        let msg: {
          type?: string;
          startedAt?: number;
          fps?: number;
          bitrateKbps?: number;
          frames?: number;
          message?: string;
        };
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.type === 'rtmp:live' || msg.type === 'live') {
          const confirmedAt = msg.startedAt || Date.now();
          setDestinations((prev) =>
            prev.map((d) =>
              d.id === id
                ? {
                    ...d,
                    status: 'live',
                    startedAt: d.startedAt || confirmedAt,
                    lastError: undefined,
                    liveFps: msg.fps,
                    liveBitrateKbps: msg.bitrateKbps,
                    liveFrames: msg.frames,
                  }
                : d
            )
          );
          showToast(
            `En direct sur ${dest.name} ! Le chrono a démarré.`,
            'success'
          );
        } else if (msg.type === 'rtmp:stats') {
          setDestinations((prev) =>
            prev.map((d) =>
              d.id === id && d.status === 'live'
                ? {
                    ...d,
                    liveFps: msg.fps ?? d.liveFps,
                    liveBitrateKbps: msg.bitrateKbps ?? d.liveBitrateKbps,
                    liveFrames: msg.frames ?? d.liveFrames,
                  }
                : d
            )
          );
        } else if (msg.type === 'rtmp:error' || msg.type === 'error') {
          const errMsg =
            msg.message || `Connexion refusée par ${dest.name}.`;
          stopDestinationInternal(id);
          setDestinations((prev) =>
            prev.map((d) =>
              d.id === id
                ? {
                    ...d,
                    status: 'error',
                    startedAt: undefined,
                    lastError: errMsg,
                    liveFps: undefined,
                    liveBitrateKbps: undefined,
                  }
                : d
            )
          );
          showToast(`${dest.name} : ${errMsg}`, 'error');
        } else if (msg.type === 'rtmp:stopped') {
          stopDestinationInternal(id);
          setDestinations((prev) =>
            prev.map((d) =>
              d.id === id
                ? {
                    ...d,
                    status: 'idle',
                    startedAt: undefined,
                    liveFps: undefined,
                    liveBitrateKbps: undefined,
                  }
                : d
            )
          );
        }
      };

      ws.onerror = () => {
        stopDestinationInternal(id);
        setDestinations((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: 'error',
                  startedAt: undefined,
                  lastError: 'Connexion au relais impossible',
                }
              : d
          )
        );
        showToast(
          `${dest.name} : connexion au relais RTMP impossible.`,
          'error'
        );
      };

      ws.onclose = () => {
        const rec = destRecordersRef.current.get(id);
        if (rec) {
          try {
            if (rec.state !== 'inactive') rec.stop();
          } catch {
            // ignore
          }
          destRecordersRef.current.delete(id);
        }
        destSocketsRef.current.delete(id);
        setDestinations((prev) =>
          prev.map((d) =>
            d.id === id && (d.status === 'live' || d.status === 'connecting')
              ? {
                  ...d,
                  status: d.status === 'connecting' ? 'error' : 'idle',
                  lastError:
                    d.status === 'connecting'
                      ? d.lastError || 'Connexion fermée avant réception du flux'
                      : d.lastError,
                  startedAt: undefined,
                  liveFps: undefined,
                  liveBitrateKbps: undefined,
                }
              : d
          )
        );
      };
    } catch {
      setDestinations((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                status: 'error',
                startedAt: undefined,
                lastError: 'URL de relais invalide',
              }
            : d
        )
      );
      showToast('URL de relais WebSocket invalide.', 'error');
    }
  };

  const handleStopDestination = (id: string) => {
    const dest = destinations.find((d) => d.id === id);
    stopDestinationInternal(id);
    setDestinations((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              status: 'idle',
              startedAt: undefined,
              lastError: undefined,
              liveFps: undefined,
              liveBitrateKbps: undefined,
              liveFrames: undefined,
            }
          : d
      )
    );
    if (dest) {
      showToast(`Diffusion arrêtée sur ${dest.name}`, 'info');
    }
  };

  const handleStartAllDestinations = () => {
    const enabled = destinations.filter((d) => d.enabled);
    if (enabled.length === 0) {
      showToast('Activez au moins une plateforme dans Multi-flux.', 'error');
      setShowDestinations(true);
      return;
    }
    const missingKey = enabled.filter((d) => !(d.streamKey || '').trim());
    if (missingKey.length === enabled.length) {
      showToast(
        'Ajoutez au moins une clé de stream (Facebook, YouTube, Twitch…) avant de lancer.',
        'error'
      );
      setShowDestinations(true);
      return;
    }
    enabled.forEach((d) => {
      if (d.status !== 'live' && d.status !== 'connecting') {
        handleStartDestination(d.id);
      }
    });
  };

  const handleStopAllDestinations = () => {
    for (const id of Array.from(destRecordersRef.current.keys())) {
      stopDestinationInternal(id);
    }
    for (const id of Array.from(destSocketsRef.current.keys())) {
      stopDestinationInternal(id);
    }
    setDestinations((prev) =>
      prev.map((d) => ({
        ...d,
        status: 'idle',
        startedAt: undefined,
        lastError: undefined,
      }))
    );
    setIsLive(false);
    setLiveSec(0);
    showToast('Diffusion terminée sur toutes les plateformes', 'info');
  };

  const handleToggleLive = () => {
    if (hasLiveDestination || connectingDestinations.length > 0) {
      handleStopAllDestinations();
      return;
    }
    handleStartAllDestinations();
  };

  // Dedicated Stop button (stops active Live broadcast and/or active Recording)
  const handleStopAll = () => {
    const anyDestActive = destinations.some(
      (d) =>
        d.status === 'live' ||
        d.status === 'local' ||
        d.status === 'connecting'
    );
    if (!anyDestActive && !isRecording) {
      showToast('Aucun direct ni enregistrement actif à stopper.', 'info');
      return;
    }

    const stopped: string[] = [];
    if (anyDestActive) {
      for (const id of Array.from(destRecordersRef.current.keys())) {
        stopDestinationInternal(id);
      }
      for (const id of Array.from(destSocketsRef.current.keys())) {
        stopDestinationInternal(id);
      }
      setDestinations((prev) =>
        prev.map((d) => ({
          ...d,
          status: 'idle',
          startedAt: undefined,
          lastError: undefined,
        }))
      );
      setIsLive(false);
      setLiveSec(0);
      stopped.push('direct');
    }
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      stopped.push('enregistrement');
    }
    showToast(`Arrêt effectué : ${stopped.join(' et ')}.`, 'info');
  };

  // Local Video / MP3 Audio / PowerPoint slide transport controls
  const getActiveMediaEl = (src: SceneSource): HTMLMediaElement | undefined => {
    const progEl = programMediaElsRef.current.get(src.id);
    if (progEl) return progEl;
    if (src.mediaId) return previewMediaElsRef.current.get(src.mediaId);
    return undefined;
  };

  const handleToggleLocalMediaPlay = (src: SceneSource) => {
    if (!src.mediaId) return;
    const stored = getLocalMedia(src.mediaId);
    if (!stored) {
      showToast(
        'Fichier local introuvable. Rechargez le fichier depuis « Modifier ».',
        'error'
      );
      return;
    }

    let el = getActiveMediaEl(src);
    if (!el) {
      el = document.createElement(
        src.type === 'video' ? 'video' : 'audio'
      ) as HTMLMediaElement;
      el.src = stored.url;
      el.preload = 'auto';
      el.loop = !!src.mediaLoop;
      el.volume = Math.max(0, Math.min(1, src.mediaVolume ?? 0.9));
      el.muted = !!src.mediaMuted;
      if (el instanceof HTMLVideoElement) {
        el.playsInline = true;
        mountHiddenVideo(el);
        mediaRef.current.localVideos?.set(src.mediaId, el);
      }
      bindLocalMediaListeners(el, src.mediaId);
      previewMediaElsRef.current.set(src.mediaId, el);
    }

    if (el.paused || el.ended) {
      audioEngineRef.current?.resume();
      void el.play().catch(() => {
        showToast('Lecture bloquée par le navigateur.', 'error');
      });
    } else {
      el.pause();
    }
  };

  const handleSeekLocalMedia = (src: SceneSource, time: number) => {
    const el = getActiveMediaEl(src);
    if (!el || !Number.isFinite(time)) return;
    el.currentTime = Math.max(0, time);
    if (src.mediaId) {
      setMediaPlayback((prev) => ({
        ...prev,
        [src.mediaId!]: {
          playing: !el.paused && !el.ended,
          time: el.currentTime,
          duration: Number.isFinite(el.duration) ? el.duration : 0,
        },
      }));
    }
  };

  const handleChangeLocalMediaVolume = (src: SceneSource, volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    handleUpdateSource(src.id, { mediaVolume: clamped });
    const progEl = programMediaElsRef.current.get(src.id);
    if (progEl) {
      audioEngineRef.current?.setMediaElementVolume(
        src.id,
        clamped,
        !!src.mediaMuted
      );
    } else if (src.mediaId) {
      const pEl = previewMediaElsRef.current.get(src.mediaId);
      if (pEl) pEl.volume = clamped;
    }
  };

  const handleToggleLocalMediaMuted = (src: SceneSource) => {
    const nextMuted = !src.mediaMuted;
    handleUpdateSource(src.id, { mediaMuted: nextMuted });
    const progEl = programMediaElsRef.current.get(src.id);
    if (progEl) {
      audioEngineRef.current?.setMediaElementVolume(
        src.id,
        src.mediaVolume ?? 0.9,
        nextMuted
      );
    } else if (src.mediaId) {
      const pEl = previewMediaElsRef.current.get(src.mediaId);
      if (pEl) pEl.muted = nextMuted;
    }
  };

  const handleStepSlide = (src: SceneSource, delta: number) => {
    const total = src.slides?.length ?? 0;
    if (total === 0) return;
    const current = src.activeSlideIndex ?? 0;
    const next = Math.max(0, Math.min(total - 1, current + delta));
    handleUpdateSource(src.id, { activeSlideIndex: next });
  };

  // History (Undo / Redo / Restore) handlers
  const applyHistoryEntry = useCallback(
    (entry: StudioHistoryEntry, nextIdx: number) => {
      isRestoringHistoryRef.current = true;
      setScenes(entry.data.scenes.map(cloneScene));
      setAudioChannels(entry.data.audioChannels);
      setDestinations((prev) =>
        entry.data.destinations.map((d) => {
          const existing = prev.find((p) => p.id === d.id);
          return existing && (existing.status === 'live' || existing.status === 'local')
            ? { ...d, status: existing.status, startedAt: existing.startedAt }
            : d;
        })
      );
      setSettings(entry.data.settings);
      if (
        entry.data.scenes.some((s) => s.id === entry.data.previewSceneId)
      ) {
        setPreviewSceneId(entry.data.previewSceneId);
      } else if (entry.data.scenes[0]) {
        setPreviewSceneId(entry.data.scenes[0].id);
      }
      setHistoryIndex(nextIdx);
      showToast(`Configuration restaurée : ${entry.label}`, 'info');
    },
    [showToast]
  );

  const canUndo =
    historyEntries.length > 1 && historyIndex < historyEntries.length - 1;
  const canRedo = historyIndex > 0;

  const handleUndo = useCallback(() => {
    if (!canUndo) {
      showToast('Aucun état précédent à restaurer.', 'info');
      return;
    }
    const nextIdx = historyIndex + 1;
    const entry = historyEntries[nextIdx];
    if (entry) applyHistoryEntry(entry, nextIdx);
  }, [applyHistoryEntry, canUndo, historyEntries, historyIndex, showToast]);

  const handleRedo = useCallback(() => {
    if (!canRedo) {
      showToast('Déjà sur la configuration la plus récente.', 'info');
      return;
    }
    const nextIdx = historyIndex - 1;
    const entry = historyEntries[nextIdx];
    if (entry) applyHistoryEntry(entry, nextIdx);
  }, [applyHistoryEntry, canRedo, historyEntries, historyIndex, showToast]);

  const handleSaveManualSnapshot = () => {
    const entry = createHistoryEntry(
      `Point manuel · ${previewScene.name}`,
      {
        scenes,
        audioChannels,
        destinations,
        settings,
        previewSceneId,
      }
    );
    const next = [entry, ...historyEntries].slice(0, MAX_HISTORY_SNAPSHOTS);
    setHistoryEntries(next);
    setHistoryIndex(0);
    saveHistoryEntries(next);
    showToast('Point de retour enregistré', 'success');
  };

  const handleClearHistory = () => {
    const current = historyEntries[0]
      ? [historyEntries[0]]
      : [
          createHistoryEntry('État actuel', {
            scenes,
            audioChannels,
            destinations,
            settings,
            previewSceneId,
          }),
        ];
    setHistoryEntries(current);
    setHistoryIndex(0);
    saveHistoryEntries(current);
    showToast('Anciens points de retour supprimés', 'info');
  };

  const handleToggleSceneLock = (sceneId: string) => {
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === sceneId ? { ...sc, locked: !sc.locked } : sc
      )
    );
  };

  // Virtual sets handlers
  const handleCreateVirtualScene = (newScene: Scene) => {
    setScenes((prev) => [...prev, newScene]);
    setPreviewSceneId(newScene.id);
    setSelectedSourceId(null);
    previewActivatedAtRef.current = performance.now();
    setShowVirtualSets(false);
    showToast(`Plateau « ${newScene.name} » prêt en aperçu`, 'success');
  };

  const handleApplyBackgroundToPreview = (preset: VirtualSetPreset) => {
    const bgId = `src-bg-${Date.now()}`;
    const bgSource: SceneSource = {
      id: bgId,
      name: `Fond · ${preset.name}`,
      type: preset.imageUrl ? 'image' : 'color',
      visible: true,
      locked: true,
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      opacity: 1,
      flipX: false,
      maskShape: 'none',
      fitMode: 'cover',
      borderColor: preset.accentColor,
      borderWidth: 0,
      imageUrl: preset.imageUrl,
      color: preset.fallbackColor,
    };
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? {
              ...sc,
              sources: [
                bgSource,
                ...sc.sources.filter(
                  (s) => !(s.name.startsWith('Fond · ') || s.name === 'Fond sombre')
                ),
              ],
            }
          : sc
      )
    );
    setShowVirtualSets(false);
    showToast(`Décor « ${preset.name} » appliqué à l’aperçu`, 'success');
  };

  const handleUpdatePerformanceLimits = (patch: Partial<PerformanceLimits>) => {
    setSettings((prev) => ({
      ...prev,
      performanceLimits: {
        ...DEFAULT_PERFORMANCE_LIMITS,
        ...(prev.performanceLimits || {}),
        ...patch,
      },
    }));
  };

  // Scene selection & transitions (STRICT snapshot isolation: Aperçu -> Transition -> Programme)
  const triggerTransition = (
    targetScene?: Scene,
    overrideType?: TransitionType,
    bypassLock = false,
    overrideDurationMs?: number,
    overrideEasing?: TransitionEasing
  ) => {
    const next = cloneScene(targetScene || previewScene);
    const sceneChanged = !areScenesEqual(next, programScene);
    const scriptureChanged =
      previewScripture !== null &&
      !isSameScripture(previewScripture, liveScripture);

    if (!sceneChanged && !scriptureChanged) return;

    // Instant scene transitions with zero confirmation dialog
    void bypassLock;

    // Synchronously unlock Web Audio inside user gesture so new live audio starts immediately
    audioEngineRef.current?.resume();

    if (sceneChanged) {
      // Stop any preview audio/video playback immediately when transitioning
      for (const [, pEl] of previewMediaElsRef.current.entries()) {
        if (!pEl.paused) pEl.pause();
      }
      // Pause & silence outgoing program media sources that are removed, hidden, or audio-disabled
      const nextActiveIds = new Set(
        next.sources
          .filter(
            (s) =>
              (s.type === 'video' || s.type === 'audio') &&
              s.visible &&
              !!s.mediaId &&
              !(s.type === 'audio' && s.mediaMuted)
          )
          .map((s) => s.id)
      );
      for (const [srcId, el] of programMediaElsRef.current.entries()) {
        if (!nextActiveIds.has(srcId)) {
          el.pause();
          audioEngineRef.current?.setMediaElementVolume(srcId, 0, true);
        }
      }
      const now = performance.now();
      programActivatedAtRef.current = now;
      const chosenType = overrideType || settings.transitionType;
      transitionRef.current = {
        fromScene: programScene,
        toScene: next,
        type: chosenType,
        startTimeMs: now,
        durationMs:
          chosenType === 'cut'
            ? 0
            : (overrideDurationMs ?? settings.transitionDurationMs),
        easing: overrideEasing || settings.transitionEasing || 'easeOut',
      };
      setProgramScene(cloneScene(next));
    }

    if (scriptureChanged && previewScripture) {
      setLiveScripture({ ...previewScripture });
      const progWithScripture = sceneChanged ? next : programScene;
      if (!progWithScripture.sources.some((s) => s.type === 'scripture')) {
        const sSrc: SceneSource = {
          id: `src-scripture-${progWithScripture.id}`,
          name: formatScriptureSourceName(previewScripture),
          type: 'scripture',
          visible: true,
          locked: false,
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          opacity: 1,
          flipX: false,
          maskShape: 'none',
          borderColor: '#3B82F6',
          borderWidth: 0,
        };
        setProgramScene((prev) =>
          prev.sources.some((s) => s.type === 'scripture')
            ? prev
            : { ...prev, sources: [...prev.sources, sSrc] }
        );
      }
      showToast(`En direct : ${previewScripture.title}`, 'success');
    } else if (sceneChanged) {
      showToast(`En direct : ${next.name}`, 'success');
    }
  };

  const handleTBarScrub = (progress: number) => {
    if (areScenesEqual(previewScene, programScene)) return;
    transitionRef.current = {
      fromScene: programScene,
      toScene: previewScene,
      type: settings.transitionType === 'cut' ? 'fade' : settings.transitionType,
      startTimeMs: performance.now(),
      durationMs: settings.transitionDurationMs,
      easing: settings.transitionEasing || 'easeOut',
      manualProgress: progress,
    };
  };

  const handleTBarRelease = (progress: number, bypassLock = false) => {
    void bypassLock;
    transitionRef.current = null;
    if (progress >= 0.5) {
      audioEngineRef.current?.resume();
      const next = cloneScene(previewScene);
      const sceneChanged = !areScenesEqual(next, programScene);
      if (sceneChanged) {
        for (const [, pEl] of previewMediaElsRef.current.entries()) {
          if (!pEl.paused) pEl.pause();
        }
        const nextActiveIds = new Set(
          next.sources
            .filter(
              (s) =>
                (s.type === 'video' || s.type === 'audio') &&
                s.visible &&
                !!s.mediaId &&
                !(s.type === 'audio' && s.mediaMuted)
            )
            .map((s) => s.id)
        );
        for (const [srcId, el] of programMediaElsRef.current.entries()) {
          if (!nextActiveIds.has(srcId)) {
            el.pause();
            audioEngineRef.current?.setMediaElementVolume(srcId, 0, true);
          }
        }
        programActivatedAtRef.current = performance.now();
        setProgramScene(next);
      }
      if (
        previewScripture !== null &&
        !isSameScripture(previewScripture, liveScripture)
      ) {
        setLiveScripture({ ...previewScripture });
      }
    }
  };

  const handleSelectScene = (sceneId: string) => {
    if (sceneId === previewSceneId) return;
    setSelectedSourceId(null);
    previewActivatedAtRef.current = performance.now();
    // Instant cursor selection in Aperçu with zero confirmation dialog
    setPreviewSceneId(sceneId);
  };

  const handleConfirmSceneLeave = () => {
    const req = pendingSceneLeave;
    setPendingSceneLeave(null);
    if (!req) return;
    if (req.kind === 'preview' && req.targetSceneId) {
      handleSelectScene(req.targetSceneId);
    } else if (req.kind === 'transition') {
      const target = req.targetSceneId
        ? scenes.find((s) => s.id === req.targetSceneId)
        : undefined;
      triggerTransition(target, req.overrideType, true);
    } else if (req.kind === 'tbar') {
      handleTBarRelease(1, true);
    } else if (req.kind === 'delete' && req.targetSceneId) {
      const nextList = scenes.filter((s) => s.id !== req.targetSceneId);
      setScenes(nextList);
      if (previewSceneId === req.targetSceneId && nextList[0]) {
        setPreviewSceneId(nextList[0].id);
      }
      setSelectedSourceId(null);
      showToast(`Scène « ${req.fromName} » supprimée`, 'info');
    }
  };

  const handleAddScene = () => {
    const idx = scenes.length + 1;
    const newScene: Scene = {
      id: `scene-${Date.now()}`,
      name: `Scène ${idx}`,
      sources: [
        {
          id: `src-${Date.now()}-bg`,
          name: 'Fond sombre',
          type: 'color',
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
          color: '#11151B',
        },
        {
          id: `src-${Date.now()}-cam`,
          name: 'Caméra',
          type: 'camera',
          visible: true,
          locked: false,
          x: 0.12,
          y: 0.12,
          width: 0.76,
          height: 0.76,
          opacity: 1,
          flipX: true,
          maskShape: 'rounded',
          borderColor: '#3B82F6',
          borderWidth: 2,
          facingMode: cameraFacing,
        },
      ],
    };
    setScenes((prev) => [...prev, newScene]);
    setPreviewSceneId(newScene.id);
    showToast(
      `« ${newScene.name} » créée en aperçu. Appuyez sur Transition pour passer en direct.`,
      'info'
    );
  };

  const handleDuplicateScene = (scene: Scene) => {
    const copy: Scene = {
      id: `scene-${Date.now()}`,
      name: `${scene.name} (copie)`,
      sources: scene.sources.map((s) => ({
        ...s,
        id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      })),
    };
    setScenes((prev) => [...prev, copy]);
    setPreviewSceneId(copy.id);
  };

  const handleRenameScene = (sceneId: string, nextNameRaw: string) => {
    const cleaned = nextNameRaw.trim();
    setRenamingSceneId(null);
    if (!cleaned) return;
    setScenes((prev) =>
      prev.map((sc) => (sc.id === sceneId ? { ...sc, name: cleaned } : sc))
    );
    setProgramScene((prev) =>
      prev.id === sceneId ? { ...prev, name: cleaned } : prev
    );
    showToast(`Scène renommée en « ${cleaned} »`, 'success');
  };

  const handleSelectMicDevice = (deviceId: string, label: string) => {
    setAudioChannels((prev) =>
      prev.map((ch) =>
        ch.id === 'mic' ? { ...ch, deviceId: deviceId || undefined } : ch
      )
    );
    void handleToggleMic(deviceId).then(() => {
      showToast(`Micro : ${label}`, 'info');
    });
  };

  const handleSelectOutputDevice = (deviceId: string, label: string) => {
    setSettings((prev) => ({
      ...prev,
      monitoringOutputDeviceId: deviceId || undefined,
    }));
    void audioEngineRef.current?.setOutputDevice(deviceId).then((supported) => {
      showToast(
        supported
          ? `Sortie audio : ${label}`
          : 'Sortie enregistrée (ce navigateur utilise la sortie système par défaut).',
        supported ? 'success' : 'info'
      );
    });
  };

  const handleCaptureAudioOutput = async () => {
    try {
      stopStream(audioOutputStreamRef.current);
      const stream = await startAudioOutputCaptureStream();
      audioOutputStreamRef.current = stream;
      audioEngineRef.current?.resume();
      const attached =
        audioEngineRef.current?.attachStream('desktop', stream) ?? false;
      setScreenAudioActive(attached);
      stream.getAudioTracks()[0]?.addEventListener('ended', () => {
        audioOutputStreamRef.current = null;
        if (!screenStreamRef.current?.getAudioTracks().length) {
          audioEngineRef.current?.detachStream('desktop');
          setScreenAudioActive(false);
        }
      });
      if (attached) {
        showToast(
          'Sortie audio (son système) capturée dans le mixeur !',
          'success'
        );
      } else {
        showToast(
          'Aucun flux audio détecté — cochez « Partager l’audio système » dans la fenêtre.',
          'info'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Capture de la sortie audio annulée.';
      showToast(msg, 'error');
    }
  };

  const handleAddCameraDevice = (
    deviceId: string,
    label: string,
    options?: { captureAudio?: boolean }
  ) => {
    const shortName = label.length > 28 ? `${label.slice(0, 27)}…` : label;
    const captureAudio = Boolean(options?.captureAudio);
    const newSource: SceneSource = {
      id: `src-${Date.now()}-cam`,
      name: shortName || 'Caméra / Capture',
      type: 'camera',
      visible: true,
      locked: false,
      x: 0.08,
      y: 0.08,
      width: 0.84,
      height: 0.84,
      opacity: 1,
      flipX: false,
      maskShape: 'rounded',
      fitMode: 'cover',
      borderColor: '#3B82F6',
      borderWidth: 0,
      deviceId,
      captureDeviceAudio: captureAudio,
      facingMode: cameraFacing,
      cameraBrightness: 1,
      cameraContrast: 1,
      cameraSaturation: 1,
      cameraZoom: 1,
      cameraRotation: 0,
    };
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? { ...sc, sources: [...sc.sources, newSource] }
          : sc
      )
    );
    setSelectedSourceId(newSource.id);
    void ensureCameraDeviceStream(deviceId, settings.resolution, {
      captureAudio,
    }).then((ok) => {
      if (ok) {
        showToast(
          captureAudio
            ? `« ${shortName} » (vidéo + audio) ajoutée à l’aperçu.`
            : `« ${shortName} » ajoutée à l’aperçu. Appuyez sur Transition pour passer en direct.`,
          'success'
        );
      }
    });
    setShowDevices(false);
  };

  const handleDeleteScene = (sceneId: string) => {
    if (scenes.length <= 1) {
      showToast('Vous devez conserver au moins une scène.', 'info');
      return;
    }
    const nextList = scenes.filter((s) => s.id !== sceneId);
    setScenes(nextList);
    if (previewSceneId === sceneId) setPreviewSceneId(nextList[0].id);
    // Do NOT mutate the live programScene snapshot when removing a scene from the list
    setSelectedSourceId(null);
  };

  // Source CRUD on editableScene
  const handleUpdateSource = useCallback(
    (sourceId: string, patch: Partial<SceneSource>) => {
      setScenes((prev) =>
        prev.map((sc) =>
          sc.id === editableScene.id
            ? {
                ...sc,
                sources: sc.sources.map((s) =>
                  s.id === sourceId ? { ...s, ...patch } : s
                ),
              }
            : sc
        )
      );
    },
    [editableScene.id]
  );

  const persistFollowedChannels = useCallback((next: FollowedChannel[]) => {
    setFollowedChannels(next);
    try {
      localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const handleAddFollowedChannel = useCallback(
    (name: string, url: string): boolean => {
      const parsed = parseStreamLink(url);
      if (!parsed) {
        showToast('Lien de chaîne invalide.', 'error');
        return false;
      }
      const next: FollowedChannel[] = [
        ...followedChannels,
        {
          id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          url: parsed.originalUrl,
          muted: true,
          addedAt: Date.now(),
        },
      ];
      persistFollowedChannels(next);
      showToast(`Chaîne « ${name} » ajoutée au suivi`, 'success');
      return true;
    },
    [followedChannels, persistFollowedChannels, showToast]
  );

  const handleRemoveFollowedChannel = useCallback(
    (id: string) => {
      persistFollowedChannels(followedChannels.filter((c) => c.id !== id));
      showToast('Chaîne retirée du suivi', 'info');
    },
    [followedChannels, persistFollowedChannels, showToast]
  );

  const handleToggleFollowedMute = useCallback(
    (id: string) => {
      persistFollowedChannels(
        followedChannels.map((c) =>
          c.id === id ? { ...c, muted: !c.muted } : c
        )
      );
    },
    [followedChannels, persistFollowedChannels]
  );

  const normalizeStreamUrl = (raw?: string): string => {
    if (!raw) return '';
    return parseStreamLink(raw)?.originalUrl || raw.trim();
  };

  const handleSendChannelToStudio = (
    channel: FollowedChannel,
    goLive = false
  ) => {
    const targetNorm = normalizeStreamUrl(channel.url);
    const existingSrc = editableScene.sources.find(
      (s) =>
        s.type === 'streamLink' &&
        normalizeStreamUrl(s.streamUrl) === targetNorm
    );

    const targetSrc: SceneSource = existingSrc
      ? {
          ...existingSrc,
          name: channel.name || existingSrc.name,
          streamUrl: channel.url,
          visible: true,
          mediaMuted: false,
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          opacity: 1,
          maskShape: 'none',
          borderWidth: 0,
        }
      : {
          id: `src-link-${Date.now()}`,
          name: channel.name,
          type: 'streamLink',
          streamUrl: channel.url,
          visible: true,
          locked: false,
          mediaMuted: false,
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          opacity: 1,
          flipX: false,
          maskShape: 'none',
          borderColor: '#3B82F6',
          borderWidth: 0,
        };

    const nextSources = existingSrc
      ? editableScene.sources.map((s) =>
          s.id === existingSrc.id ? targetSrc : s
        )
      : [...editableScene.sources, targetSrc];

    const updatedScene: Scene = {
      ...editableScene,
      sources: nextSources,
    };

    setScenes((prev) =>
      prev.map((sc) => (sc.id === editableScene.id ? updatedScene : sc))
    );
    setSelectedSourceId(targetSrc.id);
    setShowMultiview(false);
    setActiveEmbedPreview((prev) =>
      prev &&
      (prev.url === channel.url || normalizeStreamUrl(prev.url) === targetNorm)
        ? null
        : prev
    );

    if (goLive) {
      triggerTransition(updatedScene);
      if (tvOnAir) {
        if (tvBroadcastModeRef.current !== 'program') {
          tvBroadcastModeRef.current = 'program';
          setTvBroadcastMode('program');
        }
        const liveOverlay = getProgramStreamOverlay(updatedScene, true);
        const sig = liveOverlay
          ? `${liveOverlay.url}|${liveOverlay.muted ? 1 : 0}|${liveOverlay.x}|${liveOverlay.y}|${liveOverlay.width}|${liveOverlay.height}|${liveOverlay.opacity}`
          : 'none';
        lastTvOverlaySigRef.current = sig;
        setTvNowPlaying(channel.name);
        tvNowPlayingRef.current = channel.name;
        syncTvMeta({
          broadcastMode: 'program',
          streamOverlay: liveOverlay,
          nowPlaying: channel.name,
        });
      }
      showToast(`« ${channel.name} » diffusé en Direct !`, 'success');
    } else {
      showToast(
        existingSrc
          ? `« ${channel.name} » réactivé en Aperçu — appuyez sur Transition pour diffuser en Direct.`
          : `« ${channel.name} » ajouté en haut des Sources et prêt en Aperçu — appuyez sur Transition pour diffuser en Direct.`,
        'success'
      );
    }
  };

  const handleSaveSourceModal = (source: SceneSource) => {
    const alreadyExists = editableScene.sources.some((s) => s.id === source.id);
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== editableScene.id) return sc;
        const exists = sc.sources.some((s) => s.id === source.id);
        return {
          ...sc,
          sources: exists
            ? sc.sources.map((s) => (s.id === source.id ? source : s))
            : [...sc.sources, source],
        };
      })
    );
    setSelectedSourceId(source.id);
    setSourceModalState(null);
    if (source.type === 'screen') {
      const muted = Boolean(source.screenAudioMuted);
      const captureAudio = source.screenAudioEnabled !== false;
      const surface = source.screenSurface || 'window';
      if (!alreadyExists || !screenActive) {
        void handleToggleScreen({
          surface,
          captureAudio,
          muted,
          forceRepick: false,
        });
      } else {
        screenStreamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = !muted;
        });
        setAudioChannels((prev) =>
          prev.map((ch) => (ch.id === 'desktop' ? { ...ch, muted } : ch))
        );
        showToast(
          muted
            ? 'Capture mise à jour (son coupé)'
            : 'Capture d’écran mise à jour',
          'success'
        );
      }
    } else if (source.type === 'gameCapture') {
      const muted = Boolean(source.screenAudioMuted);
      const captureAudio = source.screenAudioEnabled !== false;
      const surface = source.screenSurface || 'window';
      if (!alreadyExists || !gameActive) {
        void handleToggleGameCapture({
          surface,
          captureAudio,
          muted,
          forceRepick: false,
        });
      } else {
        gameStreamRef.current?.getAudioTracks().forEach((t) => {
          t.enabled = !muted;
        });
        showToast(
          muted
            ? 'Capture de jeu mise à jour (son coupé)'
            : 'Capture de jeu mise à jour',
          'success'
        );
      }
    } else if (source.type === 'camera' && source.deviceId) {
      void ensureCameraDeviceStream(
        source.deviceId,
        source.cameraResolution || settings.resolution,
        { captureAudio: Boolean(source.captureDeviceAudio) }
      );
      showToast(`Caméra « ${source.name} » enregistrée en aperçu`, 'success');
    } else if (source.type === 'streamLink' && source.streamUrl) {
      const parsed = parseStreamLink(source.streamUrl);
      if (parsed && !parsed.canvasDirect) {
        setActiveEmbedPreview({
          name: source.name,
          url: source.streamUrl,
          muted: false,
        });
        showToast(
          'Lien externe ouvert dans le lecteur intégré du studio.',
          'info'
        );
      } else {
        showToast('Flux direct ajouté au canvas', 'success');
      }
    }
  };

  const handleInsertTemplate = (source: SceneSource, openEditor = true) => {
    setShowTemplates(false);
    if (openEditor) {
      // Keep Aperçu clean: let the user adapt text, style & animation inside SourceModal first
      setSourceModalState({ mode: 'create', source, defaultType: source.type });
      return;
    }
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? { ...sc, sources: [...sc.sources, source] }
          : sc
      )
    );
    setSelectedSourceId(source.id);
    showToast(`Modèle « ${source.name} » ajouté à la scène`, 'success');
  };

  const handleDeleteSource = (sourceId: string) => {
    const targetSrc = editableScene.sources.find((s) => s.id === sourceId);
    const remaining = editableScene.sources.filter((s) => s.id !== sourceId);
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? { ...sc, sources: remaining }
          : sc
      )
    );
    if (
      targetSrc?.type === 'scripture' &&
      !remaining.some((s) => s.type === 'scripture')
    ) {
      setPreviewScripture(null);
      if (programScene.id === editableScene.id) {
        setLiveScripture(null);
      }
    }
    if (selectedSourceId === sourceId) setSelectedSourceId(null);
  };

  const handleMoveSource = (sourceId: string, direction: 'up' | 'down') => {
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== editableScene.id) return sc;
        const idx = sc.sources.findIndex((s) => s.id === sourceId);
        if (idx === -1) return sc;
        const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= sc.sources.length) return sc;
        const next = [...sc.sources];
        const [item] = next.splice(idx, 1);
        next.splice(targetIdx, 0, item);
        return { ...sc, sources: next };
      })
    );
  };

  const handleDuplicateSource = (sourceId: string) => {
    const src = editableScene.sources.find((s) => s.id === sourceId);
    if (!src) return;
    const copy: SceneSource = {
      ...src,
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: `${src.name} (copie)`,
      x: Math.min(0.85, src.x + 0.03),
      y: Math.min(0.85, src.y + 0.03),
      crop: src.crop ? { ...src.crop } : undefined,
      chromaKey: src.chromaKey ? { ...src.chromaKey } : undefined,
    };
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? { ...sc, sources: [...sc.sources, copy] }
          : sc
      )
    );
    setSelectedSourceId(copy.id);
    showToast(`Source « ${src.name} » dupliquée`, 'success');
  };

  const handleOrderSourceExtreme = (
    sourceId: string,
    position: 'front' | 'back'
  ) => {
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== editableScene.id) return sc;
        const idx = sc.sources.findIndex((s) => s.id === sourceId);
        if (idx === -1) return sc;
        const next = [...sc.sources];
        const [item] = next.splice(idx, 1);
        if (position === 'front') next.push(item);
        else next.unshift(item);
        return { ...sc, sources: next };
      })
    );
  };

  // --- OBS-style Source Groups ---
  const handleCreateGroup = (name?: string, initialSourceId?: string) => {
    const existingCount = (editableScene.groups || []).length;
    const grp: SourceGroup = {
      id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: (name || `Groupe ${existingCount + 1}`).trim() || `Groupe ${existingCount + 1}`,
      visible: true,
      locked: false,
      collapsed: false,
      opacity: 1,
    };
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== editableScene.id) return sc;
        return {
          ...sc,
          groups: [...(sc.groups || []), grp],
          sources: initialSourceId
            ? sc.sources.map((s) =>
                s.id === initialSourceId ? { ...s, groupId: grp.id } : s
              )
            : sc.sources,
        };
      })
    );
    showToast(`Groupe « ${grp.name} » créé`, 'success');
    return grp.id;
  };

  const handleRenameGroup = (groupId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? {
              ...sc,
              groups: (sc.groups || []).map((g) =>
                g.id === groupId ? { ...g, name: trimmed } : g
              ),
            }
          : sc
      )
    );
  };

  const handleUpdateGroup = (groupId: string, patch: Partial<SourceGroup>) => {
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? {
              ...sc,
              groups: (sc.groups || []).map((g) =>
                g.id === groupId ? { ...g, ...patch } : g
              ),
            }
          : sc
      )
    );
  };

  const handleAssignSourceToGroup = (
    sourceId: string,
    groupId: string | undefined
  ) => {
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? {
              ...sc,
              sources: sc.sources.map((s) =>
                s.id === sourceId ? { ...s, groupId } : s
              ),
            }
          : sc
      )
    );
    const targetGrp = (editableScene.groups || []).find((g) => g.id === groupId);
    showToast(
      targetGrp
        ? `Source ajoutée au groupe « ${targetGrp.name} »`
        : 'Source retirée du groupe',
      'info'
    );
  };

  const handleMoveGroupLayer = (groupId: string, direction: 'up' | 'down') => {
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== editableScene.id) return sc;
        const next = [...sc.sources];
        if (direction === 'up') {
          for (let i = next.length - 2; i >= 0; i--) {
            if (next[i].groupId === groupId && next[i + 1].groupId !== groupId) {
              const tmp = next[i];
              next[i] = next[i + 1];
              next[i + 1] = tmp;
            }
          }
        } else {
          for (let i = 1; i < next.length; i++) {
            if (next[i].groupId === groupId && next[i - 1].groupId !== groupId) {
              const tmp = next[i];
              next[i] = next[i - 1];
              next[i - 1] = tmp;
            }
          }
        }
        return { ...sc, sources: next };
      })
    );
  };

  const handleDuplicateGroup = (groupId: string) => {
    const grp = (editableScene.groups || []).find((g) => g.id === groupId);
    if (!grp) return;
    const newGrpId = `grp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const newGrp: SourceGroup = { ...grp, id: newGrpId, name: `${grp.name} (copie)` };
    const copies = editableScene.sources
      .filter((s) => s.groupId === groupId)
      .map((s) => ({
        ...s,
        id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${s.name} (copie)`,
        groupId: newGrpId,
        x: Math.min(0.85, s.x + 0.025),
        y: Math.min(0.85, s.y + 0.025),
        crop: s.crop ? { ...s.crop } : undefined,
        chromaKey: s.chromaKey ? { ...s.chromaKey } : undefined,
      }));
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? {
              ...sc,
              groups: [...(sc.groups || []), newGrp],
              sources: [...sc.sources, ...copies],
            }
          : sc
      )
    );
    showToast(`Groupe « ${grp.name} » dupliqué`, 'success');
  };

  const handleDeleteGroup = (groupId: string, deleteSources: boolean) => {
    const grp = (editableScene.groups || []).find((g) => g.id === groupId);
    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== editableScene.id) return sc;
        return {
          ...sc,
          groups: (sc.groups || []).filter((g) => g.id !== groupId),
          sources: deleteSources
            ? sc.sources.filter((s) => s.groupId !== groupId)
            : sc.sources.map((s) =>
                s.groupId === groupId ? { ...s, groupId: undefined } : s
              ),
        };
      })
    );
    showToast(
      deleteSources
        ? `Groupe « ${grp?.name || ''} » et ses sources supprimés`
        : `Groupe dissous (sources conservées)`,
      'info'
    );
  };

  const openGroupContextMenu = (
    grp: SourceGroup,
    clientX: number,
    clientY: number
  ) => {
    setContextMenu({
      x: clientX,
      y: clientY,
      title: `Groupe · ${grp.name}`,
      items: [
        {
          id: 'grp-rename',
          label: 'Renommer le groupe',
          icon: Pencil,
          onSelect: () => {
            setRenamingGroupId(grp.id);
            setRenameGroupDraft(grp.name);
          },
        },
        {
          id: 'grp-vis',
          label: grp.visible ? 'Masquer tout le groupe' : 'Afficher tout le groupe',
          icon: grp.visible ? EyeOff : Eye,
          onSelect: () => handleUpdateGroup(grp.id, { visible: !grp.visible }),
        },
        {
          id: 'grp-lock',
          label: grp.locked ? 'Déverrouiller le groupe' : 'Verrouiller le groupe',
          icon: grp.locked ? Unlock : Lock,
          onSelect: () => handleUpdateGroup(grp.id, { locked: !grp.locked }),
        },
        {
          id: 'grp-up',
          label: 'Monter tout le groupe',
          icon: ArrowUp,
          dividerAbove: true,
          onSelect: () => handleMoveGroupLayer(grp.id, 'up'),
        },
        {
          id: 'grp-down',
          label: 'Descendre tout le groupe',
          icon: ArrowDown,
          onSelect: () => handleMoveGroupLayer(grp.id, 'down'),
        },
        {
          id: 'grp-dup',
          label: 'Dupliquer le groupe',
          icon: Copy,
          onSelect: () => handleDuplicateGroup(grp.id),
        },
        {
          id: 'grp-ungroup',
          label: 'Dégrouper (conserver les sources)',
          icon: FolderMinus,
          dividerAbove: true,
          onSelect: () => handleDeleteGroup(grp.id, false),
        },
        {
          id: 'grp-delete-all',
          label: 'Supprimer le groupe et ses sources',
          icon: Trash2,
          danger: true,
          onSelect: () => handleDeleteGroup(grp.id, true),
        },
      ],
    });
  };

  const openSourceContextMenu = (
    sourceId: string | null,
    clientX: number,
    clientY: number
  ) => {
    if (!sourceId) {
      setContextMenu({
        x: clientX,
        y: clientY,
        title: `Scène · ${editableScene.name}`,
        items: [
          {
            id: 'add-source',
            label: 'Ajouter une source…',
            icon: Plus,
            onSelect: () => setSourceModalState({ mode: 'create' }),
          },
          {
            id: 'add-game',
            label: 'Ajouter une capture de jeu…',
            icon: Gamepad2,
            onSelect: () =>
              setSourceModalState({ mode: 'create', defaultType: 'gameCapture' }),
          },
          {
            id: 'fit-scene',
            label: 'Adapter la scène au format',
            icon: Maximize2,
            onSelect: () => handleFitSceneToFormat(),
          },
          {
            id: 'open-video-studio',
            label: 'Ouvrir Studio Vidéo / Convertisseur',
            icon: Film,
            dividerAbove: true,
            onSelect: () => setShowVideoStudio(true),
          },
          {
            id: 'open-whatsapp',
            label: 'Ouvrir l’onglet WhatsApp',
            icon: Phone,
            onSelect: () => {
              setLiveChatInitialTab('whatsapp');
              setShowLiveChat(true);
            },
          },
        ],
      });
      return;
    }

    const src = editableScene.sources.find((s) => s.id === sourceId);
    if (!src) return;
    setSelectedSourceId(src.id);
    const hasCrop = Boolean(
      src.crop &&
        (src.crop.top > 0 ||
          src.crop.right > 0 ||
          src.crop.bottom > 0 ||
          src.crop.left > 0)
    );
    const isMediaLike =
      src.type === 'camera' ||
      src.type === 'phoneCam' ||
      src.type === 'guest' ||
      src.type === 'video' ||
      src.type === 'screen' ||
      src.type === 'gameCapture' ||
      src.type === 'streamLink' ||
      src.type === 'image' ||
      src.type === 'presentation' ||
      src.type === 'scene';

    const items: ContextMenuItem[] = [
      {
        id: 'edit-params',
        label: 'Paramètres de l’élément…',
        icon: Settings,
        onSelect: () => setSourceModalState({ mode: 'edit', source: src }),
      },
      ...(isMediaLike
        ? [
            {
              id: 'toggle-crop',
              label:
                cropMode && selectedSourceId === src.id
                  ? 'Quitter le mode rognage'
                  : 'Rogner sur l’aperçu',
              icon: Crop,
              active: cropMode && selectedSourceId === src.id,
              disabled: src.locked,
              onSelect: () => {
                setSelectedSourceId(src.id);
                setCropMode((prev) =>
                  selectedSourceId === src.id ? !prev : true
                );
              },
            },
          ]
        : []),
      ...(hasCrop
        ? [
            {
              id: 'reset-crop',
              label: 'Réinitialiser le rognage',
              icon: RefreshCw,
              onSelect: () => handleUpdateSource(src.id, { crop: undefined }),
            },
          ]
        : []),
      ...(src.type === 'gameCapture'
        ? [
            {
              id: 'repick-game',
              label: 'Choisir / changer le jeu capturé',
              icon: Gamepad2,
              onSelect: () =>
                void handleToggleGameCapture({
                  surface: src.screenSurface || 'window',
                  captureAudio: src.screenAudioEnabled !== false,
                  muted: Boolean(src.screenAudioMuted),
                  forceRepick: true,
                }),
            },
          ]
        : []),
      ...(src.type === 'screen'
        ? [
            {
              id: 'repick-screen',
              label: 'Choisir / changer la fenêtre',
              icon: Monitor,
              onSelect: () =>
                void handleToggleScreen({
                  surface: src.screenSurface || 'window',
                  captureAudio: src.screenAudioEnabled !== false,
                  muted: Boolean(src.screenAudioMuted),
                  forceRepick: true,
                }),
            },
          ]
        : []),
      {
        id: 'visibility',
        label: src.visible ? 'Masquer' : 'Afficher',
        icon: src.visible ? EyeOff : Eye,
        dividerAbove: true,
        onSelect: () => handleUpdateSource(src.id, { visible: !src.visible }),
      },
      {
        id: 'lock',
        label: src.locked ? 'Déverrouiller' : 'Verrouiller la position',
        icon: src.locked ? Unlock : Lock,
        onSelect: () => handleUpdateSource(src.id, { locked: !src.locked }),
      },
      {
        id: 'flip',
        label: 'Miroir horizontal',
        icon: FlipHorizontal,
        active: src.flipX,
        onSelect: () => handleUpdateSource(src.id, { flipX: !src.flipX }),
      },
      {
        id: 'fullscreen',
        label: 'Adapter plein écran (100%)',
        icon: Maximize2,
        onSelect: () =>
          handleUpdateSource(src.id, { x: 0, y: 0, width: 1, height: 1 }),
      },
      {
        id: 'duplicate',
        label: 'Dupliquer',
        icon: Copy,
        dividerAbove: true,
        onSelect: () => handleDuplicateSource(src.id),
      },
      {
        id: 'front',
        label: 'Mettre au premier plan',
        icon: ArrowUp,
        onSelect: () => handleOrderSourceExtreme(src.id, 'front'),
      },
      {
        id: 'back',
        label: 'Mettre à l’arrière-plan',
        icon: ArrowDown,
        onSelect: () => handleOrderSourceExtreme(src.id, 'back'),
      },
      {
        id: 'group-new',
        label: 'Nouveau groupe avec cette source',
        icon: FolderPlus,
        dividerAbove: true,
        onSelect: () => handleCreateGroup(undefined, src.id),
      },
      ...(editableScene.groups || [])
        .filter((g) => g.id !== src.groupId)
        .map((g) => ({
          id: `group-move-${g.id}`,
          label: `Déplacer vers « ${g.name} »`,
          icon: Folder,
          onSelect: () => handleAssignSourceToGroup(src.id, g.id),
        })),
      ...(src.groupId
        ? [
            {
              id: 'group-remove',
              label: 'Retirer du groupe',
              icon: FolderMinus,
              onSelect: () => handleAssignSourceToGroup(src.id, undefined),
            },
          ]
        : []),
      {
        id: 'delete',
        label: 'Supprimer la source',
        icon: Trash2,
        danger: true,
        dividerAbove: true,
        onSelect: () => handleDeleteSource(src.id),
      },
    ];

    setContextMenu({
      x: clientX,
      y: clientY,
      title: src.name,
      items,
    });
  };

  const openSceneContextMenu = (
    scene: Scene,
    clientX: number,
    clientY: number
  ) => {
    setContextMenu({
      x: clientX,
      y: clientY,
      title: `Scène · ${scene.name}`,
      items: [
        {
          id: 'preview',
          label: 'Ouvrir dans l’aperçu',
          icon: Eye,
          onSelect: () => handleSelectScene(scene.id),
        },
        {
          id: 'live',
          label: 'Passer directement en direct',
          icon: Radio,
          onSelect: () => triggerTransition(scene, undefined, true),
        },
        {
          id: 'rename',
          label: 'Renommer',
          icon: Pencil,
          dividerAbove: true,
          onSelect: () => {
            setRenamingSceneId(scene.id);
            setRenameDraft(scene.name);
          },
        },
        {
          id: 'add-src',
          label: 'Ajouter une source…',
          icon: Plus,
          onSelect: () => {
            handleSelectScene(scene.id);
            setSourceModalState({ mode: 'create' });
          },
        },
        {
          id: 'lock-scene',
          label: scene.locked ? 'Déverrouiller la scène' : 'Verrouiller la scène',
          icon: scene.locked ? Unlock : Lock,
          onSelect: () =>
            setScenes((prev) =>
              prev.map((sc) =>
                sc.id === scene.id ? { ...sc, locked: !sc.locked } : sc
              )
            ),
        },
        {
          id: 'delete-scene',
          label: 'Supprimer la scène',
          icon: Trash2,
          danger: true,
          dividerAbove: true,
          disabled: scenes.length <= 1,
          onSelect: () => handleDeleteScene(scene.id),
        },
      ],
    });
  };

  // Audio channel updates
  const handleUpdateAudioChannel = (
    id: AudioChannelId,
    patch: Partial<AudioChannelState>
  ) => {
    setAudioChannels((prev) =>
      prev.map((ch) => (ch.id === id ? { ...ch, ...patch } : ch))
    );
    if (id === 'desktop' && patch.muted !== undefined) {
      const nextMuted = patch.muted;
      screenStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
      setScenes((prev) =>
        prev.map((sc) =>
          sc.sources.some((s) => s.type === 'screen')
            ? {
                ...sc,
                sources: sc.sources.map((s) =>
                  s.type === 'screen' ? { ...s, screenAudioMuted: nextMuted } : s
                ),
              }
            : sc
        )
      );
    }
  };

  const handleChangeFilters = (
    id: AudioChannelId,
    filters: AudioFilterSettings
  ) => {
    setAudioChannels((prev) =>
      prev.map((ch) => (ch.id === id ? { ...ch, filters } : ch))
    );
  };

  // Destinations updates
  const handleUpdateDestination = (
    id: string,
    patch: Partial<StreamDestination>
  ) => {
    setDestinations((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
  };

  const handleAddCustomDestination = () => {
    setDestinations((prev) => [
      ...prev,
      {
        id: `dest-custom-${Date.now()}`,
        platform: 'custom',
        name: 'Serveur RTMP',
        enabled: true,
        serverUrl: 'rtmp://',
        streamKey: '',
        bitrateKbps: 4500,
        orientation: settings.aspectRatio,
        status: 'idle',
      },
    ]);
  };

  const handleResetStudio = () => {
    localStorage.removeItem(STORAGE_KEY);
    setScenes(DEFAULT_SCENES);
    setPreviewSceneId(DEFAULT_SCENES[0].id);
    setProgramScene(cloneScene(DEFAULT_SCENES[0]));
    setPreviewScripture(null);
    setLiveScripture(null);
    setAudioChannels(DEFAULT_AUDIO_CHANNELS);
    setDestinations(DEFAULT_DESTINATIONS);
    setSettings(DEFAULT_SETTINGS);
    setSelectedSourceId(null);
    setShowSettings(false);
    showToast('Studio réinitialisé avec les scènes par défaut', 'info');
  };

  const handleLoadProject = (project: CastFlowProjectFile) => {
    setProjectName(project.projectName);
    try {
      localStorage.setItem('castflow-project-name', project.projectName);
    } catch {
      // ignore
    }
    setScenes(project.scenes);
    const firstScene = project.scenes[0];
    setPreviewSceneId(firstScene.id);
    setProgramScene(cloneScene(firstScene));
    setSelectedSourceId(null);
    setPreviewScripture(null);
    setLiveScripture(null);

    if (project.audioChannels.length > 0) {
      setAudioChannels(project.audioChannels);
    }
    if (project.destinations.length > 0) {
      setDestinations(
        project.destinations.map((d) => ({
          ...d,
          status: 'idle',
          startedAt: undefined,
          lastError: undefined,
        }))
      );
    }
    if (project.settings && Object.keys(project.settings).length > 0) {
      setSettings((prev) => ({ ...prev, ...project.settings }));
    }
    if (project.hymns.length > 0) {
      handleSaveHymns(project.hymns);
    }
    if (project.customBibleVersions.length > 0) {
      saveCustomBibleVersions(project.customBibleVersions);
    }
    if (project.followedChannels.length > 0) {
      setFollowedChannels(project.followedChannels);
      try {
        localStorage.setItem(
          CHANNELS_STORAGE_KEY,
          JSON.stringify(project.followedChannels)
        );
      } catch {
        // ignore
      }
    }

    const mediaNotice =
      project.referencedLocalMedia.length > 0
        ? ` (${project.referencedLocalMedia.length} média(s) local/locaux à relier si besoin)`
        : '';
    showToast(
      `Projet « ${project.projectName} » ouvert avec succès${mediaNotice}.`,
      'success'
    );
  };

  const activeFilterChannel = activeFilterChannelId
    ? audioChannels.find((c) => c.id === activeFilterChannelId) || null
    : null;
  const enabledDestCount = destinations.filter((d) => d.enabled).length;

  const shortcutActionsRef = useRef<{
    transition: () => void;
    cut: () => void;
    toggleRec: () => void;
    toggleMic: () => void;
    toggleCam: () => void;
    fitScene: () => void;
    selectSceneIndex: (idx: number) => void;
    selectSceneById: (sceneId: string) => void;
    toggleSourceVisible: (sourceId: string) => void;
    runPreset: (preset: TransitionPreset) => void;
    stepPreviewSlide: (delta: number) => boolean;
  }>({
    transition: () => {},
    cut: () => {},
    toggleRec: () => {},
    toggleMic: () => {},
    toggleCam: () => {},
    fitScene: () => {},
    selectSceneIndex: () => {},
    selectSceneById: () => {},
    toggleSourceVisible: () => {},
    runPreset: () => {},
    stepPreviewSlide: () => false,
  });

  shortcutActionsRef.current = {
    transition: () => triggerTransition(),
    cut: () => triggerTransition(undefined, 'cut'),
    toggleRec: () => handleToggleRecording(),
    toggleMic: () => void handleToggleMic(),
    toggleCam: () => void handleToggleCamera(),
    fitScene: () => handleFitSceneToFormat(),
    selectSceneIndex: (idx: number) => {
      const target = scenes[idx];
      if (target) handleSelectScene(target.id);
    },
    selectSceneById: (sceneId: string) => {
      if (scenes.some((s) => s.id === sceneId)) handleSelectScene(sceneId);
    },
    toggleSourceVisible: (sourceId: string) => {
      setScenes((prev) =>
        prev.map((sc) =>
          sc.id === editableScene.id
            ? {
                ...sc,
                sources: sc.sources.map((src) =>
                  src.id === sourceId ? { ...src, visible: !src.visible } : src
                ),
              }
            : sc
        )
      );
    },
    runPreset: (preset: TransitionPreset) => {
      triggerTransition(
        undefined,
        preset.type,
        true,
        preset.durationMs,
        preset.easing
      );
    },
    stepPreviewSlide: (delta: number) => {
      const presList = previewScene.sources.filter(
        (s) => s.type === 'presentation' && (s.slides?.length ?? 0) > 0
      );
      if (presList.length === 0) return false;
      const target =
        presList.find((s) => s.id === selectedSourceId) ||
        presList.find((s) => s.visible) ||
        presList[0];
      const total = target.slides?.length ?? 0;
      if (total <= 1) return false;
      const current = target.activeSlideIndex ?? 0;
      const next = Math.max(0, Math.min(total - 1, current + delta));
      if (next !== current) {
        setScenes((prev) =>
          prev.map((sc) =>
            sc.id === previewScene.id
              ? {
                  ...sc,
                  sources: sc.sources.map((s) =>
                    s.id === target.id ? { ...s, activeSlideIndex: next } : s
                  ),
                }
              : sc
          )
        );
      }
      return true;
    },
  };

  // Live Projector streaming loop (BroadcastChannel for 2nd monitor + WebSocket /ws/projector for phones/tablets)
  const projectorRefsRef = useRef({
    scenes,
    previewScene,
    programScene,
    settings,
    projectorConfig,
  });
  // Persist adaptable Camera Return Wall configuration
  useEffect(() => {
    try {
      const { active: _a, ...toSave } = cameraReturnConfig;
      void _a;
      localStorage.setItem('castflow-camera-return-v1', JSON.stringify(toSave));
    } catch {
      // ignore
    }
  }, [cameraReturnConfig]);

  // Build unified live camera feeds list for Camera Return Wall
  const buildCameraReturnFeeds = useCallback((): CameraFeedItem[] => {
    const items: CameraFeedItem[] = [];
    const media = mediaRef.current;

    const programSourceIds = new Set(
      programScene.sources.filter((s) => s.visible).map((s) => s.id)
    );
    const previewSourceIds = new Set(
      previewScene.sources.filter((s) => s.visible).map((s) => s.id)
    );

    const tallyFor = (
      match: (s: SceneSource) => boolean
    ): TallyState => {
      if (programScene.sources.some((s) => s.visible && match(s) && programSourceIds.has(s.id))) {
        return 'live';
      }
      if (previewScene.sources.some((s) => s.visible && match(s) && previewSourceIds.has(s.id))) {
        return 'preview';
      }
      return 'standby';
    };

    // Primary local webcam
    items.push({
      id: 'local-camera',
      name: 'Webcam principale',
      kind: 'camera',
      video: media.cameraVideo,
      active: cameraActive,
      tally: tallyFor((s) => s.type === 'camera' && !s.deviceId),
    });

    // Extra local webcams (if multiple USB cameras attached)
    if (media.cameraVideos) {
      let idx = 2;
      for (const [deviceId, video] of media.cameraVideos.entries()) {
        const matched = scenes
          .flatMap((sc) => sc.sources)
          .find((s) => s.type === 'camera' && s.deviceId === deviceId);
        items.push({
          id: `cam-dev-${deviceId}`,
          name: matched?.name || `Webcam ${idx++}`,
          kind: 'camera',
          video,
          active: video.readyState >= 2,
          tally: tallyFor((s) => s.type === 'camera' && s.deviceId === deviceId),
        });
      }
    }

    // All connected wireless phone cameras
    for (const cam of phoneCameras) {
      items.push({
        id: `phone-${cam.id}`,
        name: cam.name,
        kind: 'phoneCam',
        video: media.guestVideos.get(cam.id) || null,
        active: cam.connectionState === 'connected' && !cam.videoMuted,
        tally: cam.tally || tallyFor((s) => s.type === 'phoneCam' && s.guestId === cam.id),
        batteryPct: cam.batteryLevel,
        batteryCharging: Boolean(cam.batteryCharging),
        zoom: cam.zoom ?? media.guestZooms?.get(cam.id) ?? 1,
        guestId: cam.id,
      });
    }

    // All connected remote Duplex guests
    for (const g of remoteGuests) {
      items.push({
        id: `guest-${g.id}`,
        name: g.name,
        kind: 'guest',
        video: media.guestVideos.get(g.id) || null,
        active: g.connectionState === 'connected' && !g.videoMuted,
        tally: g.tally || tallyFor((s) => s.type === 'guest' && s.guestId === g.id),
        guestId: g.id,
      });
    }

    // Screen capture
    if (screenActive || scenes.some((sc) => sc.sources.some((s) => s.type === 'screen'))) {
      items.push({
        id: 'local-screen',
        name: 'Capture d’écran',
        kind: 'screen',
        video: media.screenVideo,
        active: screenActive,
        tally: tallyFor((s) => s.type === 'screen'),
      });
    }

    // Game capture 60 fps
    if (gameActive || scenes.some((sc) => sc.sources.some((s) => s.type === 'gameCapture'))) {
      items.push({
        id: 'local-game',
        name: 'Capture de jeu',
        kind: 'gameCapture',
        video: media.gameVideo || null,
        active: gameActive,
        tally: tallyFor((s) => s.type === 'gameCapture'),
      });
    }

    // Active stream link feeds
    for (const [srcId, vid] of media.streamVideos.entries()) {
      const matched = scenes
        .flatMap((sc) => sc.sources)
        .find((s) => s.id === srcId);
      items.push({
        id: `stream-${srcId}`,
        name: matched?.name || 'Flux externe',
        kind: 'streamLink',
        video: vid,
        active: vid.readyState >= 2,
        tally: tallyFor((s) => s.id === srcId),
      });
    }

    return items;
  }, [cameraActive, gameActive, phoneCameras, previewScene, programScene, remoteGuests, scenes, screenActive]);

  const cameraReturnActive =
    showCameraReturn ||
    cameraReturnConfig.active ||
    localFullscreenTarget === 'cameras' ||
    (projectorConfig.active && projectorConfig.target === 'cameras');
  const cameraReturnFeeds = cameraReturnActive ? buildCameraReturnFeeds() : [];
  const cameraReturnFeedsRef = useRef(cameraReturnFeeds);
  cameraReturnFeedsRef.current = cameraReturnFeeds;
  const cameraReturnConfigRef = useRef(cameraReturnConfig);
  cameraReturnConfigRef.current = cameraReturnConfig;

  // Dedicated streaming loop for Camera Return Wall (2nd monitor + phone/tablet via /ws/projector)
  useEffect(() => {
    if (!cameraReturnConfig.active) {
      if (camReturnWsRef.current) {
        try {
          camReturnWsRef.current.send(JSON.stringify({ type: 'projector:stop' }));
          camReturnWsRef.current.close();
        } catch {
          // ignore
        }
        camReturnWsRef.current = null;
      }
      if (camReturnBcRef.current) {
        try {
          camReturnBcRef.current.postMessage({
            roomId: cameraReturnConfig.roomId,
            stopped: true,
          });
          camReturnBcRef.current.close();
        } catch {
          // ignore
        }
        camReturnBcRef.current = null;
      }
      setCamReturnWsConnected(false);
      setCamReturnViewers(0);
      return;
    }

    let closed = false;
    try {
      camReturnBcRef.current = new BroadcastChannel('castflow-projector-v1');
    } catch {
      camReturnBcRef.current = null;
    }

    const connectWs = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/projector`);
      camReturnWsRef.current = ws;
      ws.onopen = () => {
        setCamReturnWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'projector:join',
            role: 'host',
            roomId: cameraReturnConfigRef.current.roomId,
          })
        );
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            count?: number;
            viewers?: number;
          };
          if (msg.type === 'projector:viewers' && typeof msg.count === 'number') {
            setCamReturnViewers(msg.count);
          } else if (
            msg.type === 'projector:host-ready' &&
            typeof msg.viewers === 'number'
          ) {
            setCamReturnViewers(msg.viewers);
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        setCamReturnWsConnected(false);
        if (!closed) window.setTimeout(connectWs, 2500);
      };
      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };
    };
    connectWs();

    if (!camReturnCanvasRef.current) {
      camReturnCanvasRef.current = document.createElement('canvas');
    }
    const intervalMs = Math.max(66, Math.round(1000 / cameraReturnConfig.fps));
    const timer = window.setInterval(() => {
      const cfg = cameraReturnConfigRef.current;
      const outW = 960;
      const outH = 540;
      const c = camReturnCanvasRef.current!;
      if (c.width !== outW || c.height !== outH) {
        c.width = outW;
        c.height = outH;
      }
      const ctx = c.getContext('2d');
      if (!ctx) return;
      renderCameraReturnCanvas(
        ctx,
        outW,
        outH,
        cameraReturnFeedsRef.current,
        cfg,
        performance.now()
      );
      let frame = '';
      try {
        frame = c.toDataURL('image/jpeg', cfg.quality);
      } catch {
        return;
      }
      const meta = {
        label: 'Retour Caméras',
        width: outW,
        height: outH,
        viewTarget: 'cameras',
      };
      try {
        camReturnBcRef.current?.postMessage({
          roomId: cfg.roomId,
          frame,
          meta,
        });
      } catch {
        // ignore
      }
      const ws = camReturnWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 1_000_000) {
        try {
          ws.send(JSON.stringify({ type: 'projector:frame', frame, meta }));
        } catch {
          // ignore
        }
      }
    }, intervalMs);

    return () => {
      closed = true;
      window.clearInterval(timer);
    };
  }, [cameraReturnConfig.active, cameraReturnConfig.fps, cameraReturnConfig.roomId]);

  projectorRefsRef.current = {
    scenes,
    previewScene,
    programScene,
    settings,
    projectorConfig,
  };

  useEffect(() => {
    if (!projectorConfig.active) {
      if (projectorWsRef.current) {
        try {
          projectorWsRef.current.send(
            JSON.stringify({ type: 'projector:stop' })
          );
          projectorWsRef.current.close();
        } catch {
          // ignore
        }
        projectorWsRef.current = null;
      }
      if (projectorBcRef.current) {
        try {
          projectorBcRef.current.postMessage({
            roomId: projectorConfig.roomId,
            stopped: true,
          });
          projectorBcRef.current.close();
        } catch {
          // ignore
        }
        projectorBcRef.current = null;
      }
      setProjectorWsConnected(false);
      setProjectorViewers(0);
      return;
    }

    let closed = false;
    try {
      projectorBcRef.current = new BroadcastChannel('castflow-projector-v1');
    } catch {
      projectorBcRef.current = null;
    }

    const connectWs = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/projector`);
      projectorWsRef.current = ws;
      ws.onopen = () => {
        setProjectorWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'projector:join',
            role: 'host',
            roomId: projectorRefsRef.current.projectorConfig.roomId,
          })
        );
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            count?: number;
            viewers?: number;
          };
          if (msg.type === 'projector:viewers' && typeof msg.count === 'number') {
            setProjectorViewers(msg.count);
          } else if (
            msg.type === 'projector:host-ready' &&
            typeof msg.viewers === 'number'
          ) {
            setProjectorViewers(msg.viewers);
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        setProjectorWsConnected(false);
        if (!closed) {
          window.setTimeout(connectWs, 2500);
        }
      };
      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };
    };
    connectWs();

    if (!projectorOffscreenRef.current) {
      projectorOffscreenRef.current = document.createElement('canvas');
    }
    if (!projectorScaleCanvasRef.current) {
      projectorScaleCanvasRef.current = document.createElement('canvas');
    }

    const intervalMs = Math.max(66, Math.round(1000 / projectorConfig.fps));
    const timer = window.setInterval(() => {
      const {
        scenes: scList,
        previewScene: prevSc,
        programScene: progSc,
        settings: cfg,
        projectorConfig: pCfg,
      } = projectorRefsRef.current;

      const dims = getCanvasDimensions(cfg.aspectRatio, cfg.resolution);
      const maxW = 960;
      const scale = dims.width > maxW ? maxW / dims.width : 1;
      const outW = Math.max(2, Math.round(dims.width * scale));
      const outH = Math.max(2, Math.round(dims.height * scale));

      let label = 'Direct · Programme';
      let srcCanvas: HTMLCanvasElement | null = null;
      if (pCfg.target === 'program' && programCanvasRef.current) {
        srcCanvas = programCanvasRef.current;
        label = `Direct · ${progSc.name}`;
      } else if (pCfg.target === 'cameras') {
        const off = projectorOffscreenRef.current!;
        if (off.width !== outW || off.height !== outH) {
          off.width = outW;
          off.height = outH;
        }
        const ctx = off.getContext('2d');
        if (ctx) {
          renderCameraReturnCanvas(
            ctx,
            outW,
            outH,
            cameraReturnFeedsRef.current,
            cameraReturnConfigRef.current,
            performance.now()
          );
          srcCanvas = off;
        }
        label = 'Retour Caméras';
      } else {
        const chosen =
          pCfg.target === 'preview'
            ? prevSc
            : scList.find((s) => s.id === pCfg.target) || progSc;
        label =
          pCfg.target === 'preview'
            ? `Aperçu · ${chosen.name}`
            : `Scène · ${chosen.name}`;
        const off = projectorOffscreenRef.current!;
        if (off.width !== outW || off.height !== outH) {
          off.width = outW;
          off.height = outH;
        }
        const ctx = off.getContext('2d');
        if (ctx) {
          renderSceneToCanvas(
            ctx,
            chosen,
            outW,
            outH,
            mediaRef.current,
            performance.now(),
            programActivatedAtRef.current,
            {
              allScenes: scList,
              disableChromaKey: cfg.performanceLimits?.disableChromaKey,
              chromaScale: cfg.performanceLimits?.chromaScale,
            }
          );
          srcCanvas = off;
        }
      }

      if (!srcCanvas || srcCanvas.width === 0 || srcCanvas.height === 0) return;
      const scaleCanvas = projectorScaleCanvasRef.current!;
      if (scaleCanvas.width !== outW || scaleCanvas.height !== outH) {
        scaleCanvas.width = outW;
        scaleCanvas.height = outH;
      }
      const sCtx = scaleCanvas.getContext('2d');
      if (!sCtx) return;
      sCtx.drawImage(srcCanvas, 0, 0, outW, outH);

      let frame = '';
      try {
        frame = scaleCanvas.toDataURL('image/jpeg', pCfg.quality);
      } catch {
        return;
      }
      const meta = {
        label,
        width: outW,
        height: outH,
        viewTarget: pCfg.target,
      };
      try {
        projectorBcRef.current?.postMessage({
          roomId: pCfg.roomId,
          frame,
          meta,
        });
      } catch {
        // ignore
      }
      const ws = projectorWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 1_000_000) {
        try {
          ws.send(
            JSON.stringify({
              type: 'projector:frame',
              frame,
              meta,
            })
          );
        } catch {
          // ignore
        }
      }
    }, intervalMs);

    return () => {
      closed = true;
      window.clearInterval(timer);
    };
  }, [projectorConfig.active, projectorConfig.fps, projectorConfig.roomId]);

  // Local Fullscreen Projection overlay loop
  useEffect(() => {
    if (!localFullscreenTarget) return;
    if (localFsOverlayRef.current?.requestFullscreen) {
      localFsOverlayRef.current.requestFullscreen().catch(() => {});
    }
    let rafId = 0;
    const draw = (now: number) => {
      const canvas = localFsCanvasRef.current;
      if (canvas) {
        const {
          scenes: scList,
          previewScene: prevSc,
          programScene: progSc,
          settings: cfg,
        } = projectorRefsRef.current;
        const dims = getCanvasDimensions(cfg.aspectRatio, cfg.resolution);
        if (canvas.width !== dims.width || canvas.height !== dims.height) {
          canvas.width = dims.width;
          canvas.height = dims.height;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          if (localFullscreenTarget === 'program' && programCanvasRef.current) {
            ctx.drawImage(
              programCanvasRef.current,
              0,
              0,
              dims.width,
              dims.height
            );
          } else if (localFullscreenTarget === 'cameras') {
            renderCameraReturnCanvas(
              ctx,
              dims.width,
              dims.height,
              cameraReturnFeedsRef.current,
              cameraReturnConfigRef.current,
              now
            );
          } else {
            const targetScene =
              localFullscreenTarget === 'preview'
                ? prevSc
                : scList.find((s) => s.id === localFullscreenTarget) || progSc;
            renderSceneToCanvas(
              ctx,
              targetScene,
              dims.width,
              dims.height,
              mediaRef.current,
              now,
              programActivatedAtRef.current,
              {
                allScenes: scList,
                disableChromaKey: cfg.performanceLimits?.disableChromaKey,
                chromaScale: cfg.performanceLimits?.chromaScale,
              }
            );
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);

    const onFsKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLocalFullscreenTarget(null);
    };
    const onFsChange = () => {
      if (!document.fullscreenElement) setLocalFullscreenTarget(null);
    };
    window.addEventListener('keydown', onFsKey);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onFsKey);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [localFullscreenTarget]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setShowProject(true);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        showSettings ||
        showDestinations ||
        showTemplates ||
        showDuplex ||
        showCameraHub ||
        showDevices ||
        showBible ||
        showMultiview ||
        showLiveChat ||
        showFeedback ||
        showProject ||
        showLayout ||
        showVirtualSets ||
        showHistory ||
        showPerformance ||
        showCameraReturn ||
        showProjector ||
        showShortcuts ||
        showVideoStudio ||
        showWorshipPresets ||
        showPreLiveMonitor ||
        showSchedule ||
        showRadio ||
        showTvChannel ||
        showConference ||
        showLicense ||
        !!contextMenu ||
        !!localFullscreenTarget ||
        !!sourceModalState ||
        !!activeFilterChannelId ||
        !!renamingSceneId ||
        !!renamingGroupId
      ) {
        return;
      }

      const code = e.code;
      const key = e.key.toLowerCase();

      if (e.key === 'ArrowLeft') {
        if (shortcutActionsRef.current.stepPreviewSlide(-1)) {
          e.preventDefault();
          return;
        }
      } else if (e.key === 'ArrowRight') {
        if (shortcutActionsRef.current.stepPreviewSlide(1)) {
          e.preventDefault();
          return;
        }
      }

      // Custom programmable transition presets
      const presetsList = settings.transitionPresets || DEFAULT_TRANSITION_PRESETS;
      const matchedPreset = presetsList.find(
        (p) => p.hotkey && p.hotkey === code
      );
      if (matchedPreset) {
        e.preventDefault();
        shortcutActionsRef.current.runPreset(matchedPreset);
        return;
      }

      const sc = {
        ...DEFAULT_SHORTCUTS,
        ...(settings.shortcuts || {}),
        sceneKeys: settings.shortcuts?.sceneKeys || {},
        sourceKeys: settings.shortcuts?.sourceKeys || {},
      };

      // Custom scene hotkeys
      const matchedSceneEntry = Object.entries(sc.sceneKeys).find(
        ([, assigned]) => assigned && assigned === code
      );
      if (matchedSceneEntry) {
        e.preventDefault();
        shortcutActionsRef.current.selectSceneById(matchedSceneEntry[0]);
        return;
      }

      // Custom source visibility hotkeys
      const matchedSourceEntry = Object.entries(sc.sourceKeys).find(
        ([, assigned]) => assigned && assigned === code
      );
      if (matchedSourceEntry) {
        e.preventDefault();
        shortcutActionsRef.current.toggleSourceVisible(matchedSourceEntry[0]);
        return;
      }

      // Custom global hotkeys
      if (sc.transitionKey && code === sc.transitionKey) {
        e.preventDefault();
        shortcutActionsRef.current.transition();
      } else if (sc.cutKey && code === sc.cutKey) {
        e.preventDefault();
        shortcutActionsRef.current.cut();
      } else if (sc.recordKey && code === sc.recordKey) {
        e.preventDefault();
        shortcutActionsRef.current.toggleRec();
      } else if (sc.micKey && code === sc.micKey) {
        e.preventDefault();
        shortcutActionsRef.current.toggleMic();
      } else if (sc.camKey && code === sc.camKey) {
        e.preventDefault();
        shortcutActionsRef.current.toggleCam();
      } else if (sc.fitKey && code === sc.fitKey) {
        e.preventDefault();
        shortcutActionsRef.current.fitScene();
      } else if (key >= '1' && key <= '9') {
        shortcutActionsRef.current.selectSceneIndex(parseInt(key, 10) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showSettings,
    showDestinations,
    showTemplates,
    showDuplex,
    showCameraHub,
    showDevices,
    showBible,
    showLiveChat,
    showFeedback,
    showProject,
    showLayout,
    showVirtualSets,
    showHistory,
    showPerformance,
    showCameraReturn,
    showProjector,
    showShortcuts,
    showVideoStudio,
    showLicense,
    contextMenu,
    localFullscreenTarget,
    sourceModalState,
    activeFilterChannelId,
    renamingSceneId,
    renamingGroupId,
    settings.shortcuts,
    settings.transitionPresets,
    handleUndo,
    handleRedo,
  ]);

  // Reusable dock sub-panels (shared cleanly between Desktop Dock and Mobile Tabs)
  const renderScenesPanel = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#232830] px-3 py-2 shrink-0 gap-1">
        <span className="text-xs font-semibold text-[#CBD5E1]">Scènes</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleAddScene}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            title="Nouvelle scène (sélection instantanée sans confirmation)"
            aria-label="Nouvelle scène"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
        {scenes.map((sc, idx) => {
          const isPreview = sc.id === previewSceneId;
          const isProgram = sc.id === programScene.id;
          const isModified = isProgram && isPreview && previewSceneDirty;
          const isRenaming = renamingSceneId === sc.id;
          return (
            <div
              key={sc.id}
              onClick={() => {
                if (!isRenaming) handleSelectScene(sc.id);
              }}
              onDoubleClick={() => {
                setRenamingSceneId(sc.id);
                setRenameDraft(sc.name);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                openSceneContextMenu(sc, e.clientX, e.clientY);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (isRenaming) return;
                if (e.key === 'Enter' || e.key === ' ') handleSelectScene(sc.id);
              }}
              title="Cliquer pour préparer · Double-cliquer pour renommer · Clic droit : options"
              className={`group flex min-h-[40px] lg:min-h-[34px] cursor-pointer items-center justify-between gap-2 rounded-md border px-2 text-xs transition-colors ${
                isProgram && !settings.studioMode
                  ? 'border-[#E53935]/60 bg-[#E53935]/15 text-white'
                  : isPreview
                    ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-white'
                    : isProgram
                      ? 'border-[#E53935]/40 bg-[#1A1E24] text-[#F8FAFC]'
                      : 'border-transparent bg-transparent text-[#CBD5E1] hover:bg-[#1C2128] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                {idx < 9 && !isRenaming && (
                  <span className="hidden lg:inline font-mono text-[9px] text-[#64748B] shrink-0">
                    {idx + 1}
                  </span>
                )}
                {isRenaming ? (
                  <input
                    type="text"
                    autoFocus
                    value={renameDraft}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => handleRenameScene(sc.id, renameDraft)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        handleRenameScene(sc.id, renameDraft);
                      } else if (e.key === 'Escape') {
                        setRenamingSceneId(null);
                      }
                    }}
                    aria-label="Nouveau nom de la scène"
                    className="w-full min-w-0 rounded border border-[#3B82F6] bg-[#0D0F12] px-1.5 py-0.5 text-xs text-white outline-none"
                  />
                ) : (
                  <span className="truncate font-medium">{sc.name}</span>
                )}
              </div>
              {!isRenaming && (
                <div className="flex items-center gap-0.5 shrink-0">
                  {isModified && (
                    <span className="font-mono text-[9px] text-amber-300 mr-0.5">
                      Modifié
                    </span>
                  )}
                  {isProgram && settings.studioMode && (
                    <span className="font-mono text-[10px] text-[#F87171] mr-0.5">
                      PGM
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleSceneLock(sc.id);
                    }}
                    className={`h-6 w-6 items-center justify-center rounded ${
                      sc.locked
                        ? 'flex text-amber-300 hover:bg-amber-500/20'
                        : 'flex lg:hidden text-[#64748B] hover:bg-[#2A313C] hover:text-white lg:group-hover:flex'
                    }`}
                    title={
                      sc.locked
                        ? 'Scène protégée (cliquez pour déverrouiller)'
                        : 'Protéger cette scène'
                    }
                    aria-label="Protéger cette scène"
                  >
                    {sc.locked ? (
                      <Lock className="h-3 w-3" />
                    ) : (
                      <Unlock className="h-3 w-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRenamingSceneId(sc.id);
                      setRenameDraft(sc.name);
                    }}
                    className="flex lg:hidden h-6 w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white lg:group-hover:flex"
                    title="Renommer la scène"
                    aria-label="Renommer la scène"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDuplicateScene(sc);
                    }}
                    className="hidden h-6 w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white lg:group-hover:flex"
                    title="Dupliquer"
                    aria-label="Dupliquer la scène"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  {scenes.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteScene(sc.id);
                      }}
                      className="hidden h-6 w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#E53935]/20 hover:text-[#F87171] lg:group-hover:flex"
                      title="Supprimer"
                      aria-label="Supprimer la scène"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const handleFitSceneToFormat = (overrideAspect?: AspectRatioMode) => {
    const ratio = overrideAspect || settings.aspectRatio;
    const isTall = ratio === '9:16' || ratio === '4:5';
    const isSquare = ratio === '1:1';

    setScenes((prev) =>
      prev.map((sc) => {
        if (sc.id !== editableScene.id) return sc;
        const visibleVideos = sc.sources.filter(
          (s) =>
            s.visible &&
            (s.type === 'camera' ||
              s.type === 'phoneCam' ||
              s.type === 'guest' ||
              s.type === 'screen' ||
              s.type === 'streamLink')
        );
        const multiVideo = visibleVideos.length > 1;
        let vidIdx = 0;

        return {
          ...sc,
          sources: sc.sources.map((s) => {
            if (!s.visible) return s;
            if (s.type === 'color') {
              return { ...s, x: 0, y: 0, width: 1, height: 1 };
            }
            if (s.type === 'image') {
              return {
                ...s,
                x: 0,
                y: 0,
                width: 1,
                height: 1,
                fitMode: s.fitMode || 'cover',
              };
            }
            if (
              s.type === 'camera' ||
              s.type === 'phoneCam' ||
              s.type === 'guest' ||
              s.type === 'screen' ||
              s.type === 'streamLink'
            ) {
              const preferredFit: SourceFitMode =
                s.type === 'screen' || s.type === 'streamLink'
                  ? 'contain'
                  : 'cover';
              if (!multiVideo) {
                return {
                  ...s,
                  x: 0,
                  y: 0,
                  width: 1,
                  height: 1,
                  fitMode: preferredFit,
                };
              }
              const count = visibleVideos.length;
              const i = vidIdx++;
              if (isTall) {
                const h = 1 / count;
                return {
                  ...s,
                  x: 0,
                  y: i * h,
                  width: 1,
                  height: h,
                  fitMode: preferredFit,
                };
              }
              if (isSquare && count === 2) {
                return {
                  ...s,
                  x: 0,
                  y: i * 0.5,
                  width: 1,
                  height: 0.5,
                  fitMode: preferredFit,
                };
              }
              const w = 1 / count;
              return {
                ...s,
                x: i * w,
                y: 0,
                width: w,
                height: 1,
                fitMode: preferredFit,
              };
            }
            if (s.type === 'lowerThird') {
              return {
                ...s,
                x: isTall ? 0.04 : 0.05,
                y: isTall ? 0.78 : 0.76,
                width: isTall ? 0.92 : isSquare ? 0.84 : 0.56,
                height: isTall ? 0.14 : 0.16,
              };
            }
            if (s.type === 'clock') {
              return {
                ...s,
                x: isTall ? 0.64 : 0.78,
                y: 0.04,
                width: isTall ? 0.32 : 0.18,
                height: 0.08,
              };
            }
            return {
              ...s,
              x: Math.max(0.02, Math.min(0.95 - Math.min(0.96, s.width), s.x)),
              y: Math.max(0.02, Math.min(0.95 - Math.min(0.96, s.height), s.y)),
              width: Math.min(0.96, s.width),
              height: Math.min(0.96, s.height),
            };
          }),
        };
      })
    );
    showToast(
      `Scène « ${editableScene.name} » adaptée en aperçu au format ${ratio}. Appuyez sur Transition pour passer en direct.`,
      'info'
    );
  };

  const applySourceQuickLayout = (
    sourceId: string,
    preset: 'full' | 'center' | 'left' | 'right' | 'top' | 'bottom' | 'pip'
  ) => {
    const src = editableScene.sources.find((s) => s.id === sourceId);
    if (!src) return;
    if (preset === 'full') {
      handleUpdateSource(sourceId, { x: 0, y: 0, width: 1, height: 1 });
    } else if (preset === 'center') {
      handleUpdateSource(sourceId, {
        x: Math.max(0, (1 - src.width) / 2),
        y: Math.max(0, (1 - src.height) / 2),
      });
    } else if (preset === 'left') {
      handleUpdateSource(sourceId, { x: 0, y: 0, width: 0.5, height: 1 });
    } else if (preset === 'right') {
      handleUpdateSource(sourceId, { x: 0.5, y: 0, width: 0.5, height: 1 });
    } else if (preset === 'top') {
      handleUpdateSource(sourceId, { x: 0, y: 0, width: 1, height: 0.5 });
    } else if (preset === 'bottom') {
      handleUpdateSource(sourceId, { x: 0, y: 0.5, width: 1, height: 0.5 });
    } else if (preset === 'pip') {
      const isTall =
        settings.aspectRatio === '9:16' || settings.aspectRatio === '4:5';
      handleUpdateSource(
        sourceId,
        isTall
          ? { x: 0.58, y: 0.62, width: 0.36, height: 0.28 }
          : { x: 0.68, y: 0.56, width: 0.28, height: 0.38 }
      );
    }
  };

  const renderSourcesPanel = () => {
    // Display top layer first (matching OBS / Photoshop intuition)
    const reversed = [...editableScene.sources].reverse();
    const selectedSrc = editableScene.sources.find(
      (s) => s.id === selectedSourceId
    );
    const isMediaFitSource =
      selectedSrc &&
      (selectedSrc.type === 'camera' ||
        selectedSrc.type === 'phoneCam' ||
        selectedSrc.type === 'screen' ||
        selectedSrc.type === 'guest' ||
        selectedSrc.type === 'streamLink' ||
        selectedSrc.type === 'video' ||
        selectedSrc.type === 'presentation' ||
        selectedSrc.type === 'image');

    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-[#232830] px-3 py-2 shrink-0 gap-2">
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-[#CBD5E1] truncate">
              Sources · {editableScene.name}
            </span>
            <span className="block text-[9px] text-[#64748B] truncate">
              Ordre de lecture : haut = dessus
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleFitSceneToFormat()}
              className="flex h-7 items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2 text-[11px] font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white whitespace-nowrap"
              title={`Adapter toutes les sources au format ${settings.aspectRatio}`}
            >
              <Maximize2 className="h-3 w-3" />
              <span>Adapter</span>
            </button>
            <button
              type="button"
              onClick={() => setShowTemplates(true)}
              className="flex h-7 items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2 text-[11px] font-medium text-[#93C5FD] hover:bg-[#232830] hover:text-white whitespace-nowrap"
              title="Insérer un modèle de texte animé"
            >
              <Sparkles className="h-3 w-3" />
              <span>Modèles</span>
            </button>
            <button
              type="button"
              onClick={() => handleCreateGroup()}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-[#60A5FA]"
              title="Créer un groupe de sources (dossier)"
              aria-label="Créer un groupe de sources"
            >
              <FolderPlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSourceModalState({ mode: 'create' })}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
              title="Ajouter une source"
              aria-label="Ajouter une source"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
          {reversed.length === 0 && (editableScene.groups || []).length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-4 text-center">
              <p className="text-xs text-[#64748B]">Aucune source dans cette scène</p>
              <button
                type="button"
                onClick={() => setSourceModalState({ mode: 'create' })}
                className="mt-2 rounded-md bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2563EB]"
              >
                Ajouter une source
              </button>
            </div>
          ) : (() => {
            const groups = editableScene.groups || [];
            const groupMap = new Map(groups.map((g) => [g.id, g]));
            const renderedGroups = new Set<string>();
            const nodes: React.ReactNode[] = [];

            const layerOrderMap = new Map(
              reversed.map((item, idx) => [item.id, idx + 1])
            );

            const renderSourceItem = (src: SceneSource, indented: boolean) => {
              const selected = src.id === selectedSourceId;
              const parentGrp = src.groupId ? groupMap.get(src.groupId) : undefined;
              const effectivelyHidden = !src.visible || (parentGrp && !parentGrp.visible);
              const layerRank = layerOrderMap.get(src.id) ?? 0;
              return (
                <div
                  key={src.id}
                  onClick={() => setSelectedSourceId(src.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openSourceContextMenu(src.id, e.clientX, e.clientY);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setSelectedSourceId(src.id);
                    }
                  }}
                  title="Clic droit : paramètres, rognage, grouper, dupliquer et ordre (haut = dessus)"
                  className={`flex min-h-[40px] lg:min-h-[34px] cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2 text-xs transition-colors ${
                    indented ? 'ml-4 border-l-[#3B82F6]/35' : ''
                  } ${
                    selected
                      ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-white'
                      : 'border-transparent text-[#CBD5E1] hover:bg-[#1C2128]'
                  }`}
                >
                  <span
                    className={`flex items-center gap-1.5 truncate font-medium min-w-0 flex-1 ${
                      effectivelyHidden ? 'opacity-45 line-through' : ''
                    }`}
                  >
                    <span className="shrink-0 font-mono text-[9px] text-[#64748B] w-4 text-right">
                      {layerRank}
                    </span>
                    {src.type === 'audio' && (
                      <Music className="h-3 w-3 shrink-0 text-[#34D399]" />
                    )}
                    {src.type === 'video' && (
                      <Film className="h-3 w-3 shrink-0 text-[#60A5FA]" />
                    )}
                    {src.type === 'presentation' && (
                      <Presentation className="h-3 w-3 shrink-0 text-amber-400" />
                    )}
                    {src.type === 'screen' && (
                      <Monitor className="h-3 w-3 shrink-0 text-sky-400" />
                    )}
                    {src.type === 'gameCapture' && (
                      <Gamepad2 className="h-3 w-3 shrink-0 text-[#34D399]" />
                    )}
                    {src.type === 'scene' && (
                      <Layers className="h-3 w-3 shrink-0 text-[#93C5FD]" />
                    )}
                    {src.type === 'scripture' && (
                      <BookOpen className="h-3 w-3 shrink-0 text-[#4ADE80]" />
                    )}
                    <span className="truncate">{src.name}</span>
                    {src.crop &&
                      (src.crop.top > 0 ||
                        src.crop.right > 0 ||
                        src.crop.bottom > 0 ||
                        src.crop.left > 0) && (
                        <span className="shrink-0 font-mono text-[9px] text-[#34D399]">
                          Rogné
                        </span>
                      )}
                    {src.chromaKey?.enabled && (
                      <span className="shrink-0 font-mono text-[9px] text-[#4ADE80]">
                        Incrust.
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {src.type === 'gameCapture' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleGameCapture({
                            surface: src.screenSurface || 'window',
                            captureAudio: src.screenAudioEnabled !== false,
                            muted: Boolean(src.screenAudioMuted),
                            forceRepick: true,
                          });
                        }}
                        className={`flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded ${
                          gameActive
                            ? 'bg-[#10B981]/25 text-[#6EE7B7]'
                            : 'text-[#34D399] hover:bg-[#10B981]/20 hover:text-white'
                        }`}
                        title="Choisir / changer la fenêtre de jeu"
                        aria-label="Choisir la fenêtre de jeu"
                      >
                        <Gamepad2 className="h-3 w-3" />
                      </button>
                    )}
                    {src.type === 'screen' && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleScreen({
                              surface: src.screenSurface || 'window',
                              captureAudio: src.screenAudioEnabled !== false,
                              muted: Boolean(src.screenAudioMuted),
                              forceRepick: true,
                            });
                          }}
                          className={`flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded ${
                            screenActive
                              ? 'bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 hover:text-white'
                              : 'text-[#60A5FA] hover:bg-[#3B82F6]/20 hover:text-white'
                          }`}
                          title="Choisir / changer la fenêtre capturée"
                          aria-label="Choisir la fenêtre capturée"
                        >
                          <Monitor className="h-3 w-3" />
                        </button>
                        {(src.screenAudioEnabled !== false ||
                          screenAudioActive) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleScreenAudioMute(src);
                            }}
                            className={`flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded ${
                              src.screenAudioMuted ||
                              audioChannels.find((c) => c.id === 'desktop')
                                ?.muted
                                ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
                                : 'text-[#34D399] hover:bg-[#22C55E]/20 hover:text-white'
                            }`}
                            title={
                              src.screenAudioMuted ||
                              audioChannels.find((c) => c.id === 'desktop')
                                ?.muted
                                ? 'Réactiver le son de la fenêtre'
                                : 'Couper le son de la fenêtre'
                            }
                            aria-label="Couper ou réactiver le son de la fenêtre"
                          >
                            {src.screenAudioMuted ||
                            audioChannels.find((c) => c.id === 'desktop')
                              ?.muted ? (
                              <VolumeX className="h-3 w-3" />
                            ) : (
                              <Volume2 className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      </>
                    )}
                    {(src.type === 'audio' || src.type === 'video') &&
                      src.mediaId && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleLocalMediaPlay(src);
                          }}
                          className={`flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded ${
                            mediaPlayback[src.mediaId]?.playing
                              ? 'bg-[#22C55E]/20 text-[#4ADE80]'
                              : 'text-[#60A5FA] hover:bg-[#3B82F6]/20 hover:text-white'
                          }`}
                          title={
                            mediaPlayback[src.mediaId]?.playing
                              ? 'Mettre en pause'
                              : programScene.sources.some((p) => p.id === src.id)
                                ? 'Lire en direct'
                                : 'Écouter / lire en aperçu'
                          }
                          aria-label={
                            mediaPlayback[src.mediaId]?.playing
                              ? 'Mettre en pause'
                              : 'Lire'
                          }
                        >
                          {mediaPlayback[src.mediaId]?.playing ? (
                            <Pause className="h-3 w-3" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    {src.type === 'streamLink' && src.streamUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveEmbedPreview({
                            name: src.name,
                            url: src.streamUrl!,
                            muted: false,
                          });
                        }}
                        className="flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded text-[#60A5FA] hover:bg-[#3B82F6]/20 hover:text-white"
                        title="Ouvrir le lecteur du lien"
                        aria-label="Ouvrir le lecteur du lien"
                      >
                        <Play className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMoveSource(src.id, 'up');
                      }}
                      className="flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                      title="Monter le calque"
                      aria-label="Monter le calque"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMoveSource(src.id, 'down');
                      }}
                      className="flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                      title="Descendre le calque"
                      aria-label="Descendre le calque"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSourceModalState({ mode: 'edit', source: src });
                      }}
                      className="flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                      title="Modifier"
                      aria-label="Modifier la source"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleUpdateSource(src.id, { visible: !src.visible });
                      }}
                      className="flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                      title={src.visible ? 'Masquer' : 'Afficher'}
                      aria-label={src.visible ? 'Masquer' : 'Afficher'}
                    >
                      {src.visible ? (
                        <Eye className="h-3 w-3" />
                      ) : (
                        <EyeOff className="h-3 w-3 text-amber-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleUpdateSource(src.id, { locked: !src.locked });
                      }}
                      className="flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                      title={src.locked ? 'Déverrouiller' : 'Verrouiller'}
                      aria-label={src.locked ? 'Déverrouiller' : 'Verrouiller'}
                    >
                      {src.locked ? (
                        <Lock className="h-3 w-3 text-amber-400" />
                      ) : (
                        <Unlock className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSource(src.id);
                      }}
                      className="flex h-7 w-7 lg:h-6 lg:w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#E53935]/20 hover:text-[#F87171]"
                      title="Supprimer"
                      aria-label="Supprimer la source"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            };

            const renderGroupBlock = (grp: SourceGroup) => {
              const members = reversed.filter((s) => s.groupId === grp.id);
              const isRenaming = renamingGroupId === grp.id;
              return (
                <div key={`grp-${grp.id}`} className="space-y-0.5">
                  <div
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openGroupContextMenu(grp, e.clientX, e.clientY);
                    }}
                    onDoubleClick={() => {
                      setRenamingGroupId(grp.id);
                      setRenameGroupDraft(grp.name);
                    }}
                    title="Groupe de sources · Double-clic pour renommer · Clic droit pour options"
                    className="flex min-h-[36px] lg:min-h-[32px] items-center justify-between gap-1.5 rounded-md border border-[#2A313D] bg-[#161B23] px-2 text-xs text-[#E2E8F0] hover:bg-[#1C222D]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateGroup(grp.id, { collapsed: !grp.collapsed })
                      }
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      {grp.collapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                      )}
                      {grp.collapsed ? (
                        <Folder className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                      ) : (
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                      )}
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameGroupDraft}
                          onChange={(e) => setRenameGroupDraft(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={() => {
                            handleRenameGroup(grp.id, renameGroupDraft);
                            setRenamingGroupId(null);
                          }}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              handleRenameGroup(grp.id, renameGroupDraft);
                              setRenamingGroupId(null);
                            } else if (e.key === 'Escape') {
                              setRenamingGroupId(null);
                            }
                          }}
                          className="w-full min-w-0 rounded border border-[#3B82F6] bg-[#0D0F12] px-1.5 py-0.5 text-xs text-white focus:outline-none"
                        />
                      ) : (
                        <span
                          className={`truncate font-semibold ${
                            !grp.visible ? 'opacity-45 line-through' : ''
                          }`}
                        >
                          {grp.name}
                        </span>
                      )}
                      <span className="shrink-0 font-mono text-[10px] text-[#64748B]">
                        ({members.length})
                      </span>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveGroupLayer(grp.id, 'up')}
                        className="flex h-6 w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                        title="Monter le groupe"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveGroupLayer(grp.id, 'down')}
                        className="flex h-6 w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                        title="Descendre le groupe"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateGroup(grp.id, { visible: !grp.visible })
                        }
                        className="flex h-6 w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                        title={grp.visible ? 'Masquer tout le groupe' : 'Afficher tout le groupe'}
                      >
                        {grp.visible ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3 text-amber-400" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateGroup(grp.id, { locked: !grp.locked })
                        }
                        className="flex h-6 w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-white"
                        title={grp.locked ? 'Déverrouiller le groupe' : 'Verrouiller le groupe'}
                      >
                        {grp.locked ? (
                          <Lock className="h-3 w-3 text-amber-400" />
                        ) : (
                          <Unlock className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(grp.id, false)}
                        className="flex h-6 w-6 items-center justify-center rounded text-[#64748B] hover:bg-[#2A313C] hover:text-amber-300"
                        title="Dégrouper (conserver les sources)"
                      >
                        <FolderMinus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  {!grp.collapsed &&
                    (members.length === 0 ? (
                      <div className="ml-5 rounded border border-dashed border-[#262B34] px-2 py-1.5 text-[10px] text-[#64748B]">
                        Vide · Clic droit sur une source pour la déplacer ici
                      </div>
                    ) : (
                      members.map((m) => renderSourceItem(m, true))
                    ))}
                </div>
              );
            };

            for (const src of reversed) {
              if (src.groupId && groupMap.has(src.groupId)) {
                if (!renderedGroups.has(src.groupId)) {
                  renderedGroups.add(src.groupId);
                  nodes.push(renderGroupBlock(groupMap.get(src.groupId)!));
                }
              } else {
                nodes.push(renderSourceItem(src, false));
              }
            }
            for (const grp of groups) {
              if (!renderedGroups.has(grp.id)) {
                nodes.push(renderGroupBlock(grp));
              }
            }
            return nodes;
          })()}
        </div>

        {/* Selected source quick fit & alignment bar */}
        {selectedSrc && (
          <div className="shrink-0 border-t border-[#232830] bg-[#101318] px-2.5 py-2 space-y-1.5">
            {isMediaFitSource && (
              <div className="flex items-center gap-1">
                <span className="mr-1 text-[10px] text-[#64748B] shrink-0">
                  Cadrage
                </span>
                {(
                  [
                    { id: 'cover', label: 'Remplir' },
                    { id: 'contain', label: 'Ajuster' },
                    { id: 'stretch', label: 'Étirer' },
                  ] as const
                ).map((m) => {
                  const activeMode =
                    selectedSrc.fitMode ||
                    (selectedSrc.type === 'screen' ||
                    selectedSrc.type === 'streamLink'
                      ? 'contain'
                      : 'cover');
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        handleUpdateSource(selectedSrc.id, { fitMode: m.id })
                      }
                      className={`flex-1 rounded border py-1 text-[10px] font-medium transition-colors ${
                        activeMode === m.id
                          ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                          : 'border-[#262B34] bg-[#161A20] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'full', label: 'Plein' },
                  { id: 'center', label: 'Centrer' },
                  { id: 'left', label: 'Gauche' },
                  { id: 'right', label: 'Droite' },
                  { id: 'top', label: 'Haut' },
                  { id: 'bottom', label: 'Bas' },
                  { id: 'pip', label: 'PiP' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applySourceQuickLayout(selectedSrc.id, p.id)}
                  className="rounded border border-[#262B34] bg-[#161A20] px-1.5 py-0.5 text-[10px] font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white"
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => applySourceQuickLayout(selectedSrc.id, 'full')}
                className="ml-auto rounded border border-[#262B34] bg-[#161A20] px-1.5 py-0.5 text-[10px] font-medium text-[#93C5FD] hover:border-[#3B82F6]/60 hover:text-white"
                title="Réinitialiser la taille et la position"
              >
                Réinitialiser
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <label className="flex items-center gap-1.5 text-[10px] text-[#94A3B8]">
                <span className="w-3 shrink-0 font-mono">L</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.02}
                  value={selectedSrc.width}
                  onChange={(e) => {
                    const nextW = parseFloat(e.target.value);
                    const nextX = Math.min(
                      selectedSrc.x,
                      Math.max(0, 1 - nextW)
                    );
                    handleUpdateSource(selectedSrc.id, {
                      width: nextW,
                      x: nextX,
                    });
                  }}
                  aria-label="Largeur de la source"
                  className="h-1 flex-1 accent-[#3B82F6] cursor-pointer"
                />
                <span className="w-7 text-right font-mono tabular-nums text-[#CBD5E1]">
                  {Math.round(selectedSrc.width * 100)}%
                </span>
              </label>
              <label className="flex items-center gap-1.5 text-[10px] text-[#94A3B8]">
                <span className="w-3 shrink-0 font-mono">H</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.02}
                  value={selectedSrc.height}
                  onChange={(e) => {
                    const nextH = parseFloat(e.target.value);
                    const nextY = Math.min(
                      selectedSrc.y,
                      Math.max(0, 1 - nextH)
                    );
                    handleUpdateSource(selectedSrc.id, {
                      height: nextH,
                      y: nextY,
                    });
                  }}
                  aria-label="Hauteur de la source"
                  className="h-1 flex-1 accent-[#3B82F6] cursor-pointer"
                />
                <span className="w-7 text-right font-mono tabular-nums text-[#CBD5E1]">
                  {Math.round(selectedSrc.height * 100)}%
                </span>
              </label>
            </div>
            {selectedSrc.type === 'camera' && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[#1E232B] pt-1.5">
                <label className="flex min-w-[120px] flex-1 items-center gap-1.5 text-[10px] text-[#94A3B8]">
                  <span className="shrink-0">Zoom</span>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.1}
                    value={selectedSrc.cameraZoom ?? 1}
                    onChange={(e) =>
                      handleUpdateSource(selectedSrc.id, {
                        cameraZoom: parseFloat(e.target.value),
                      })
                    }
                    aria-label="Zoom de la caméra"
                    className="h-1 flex-1 accent-[#3B82F6] cursor-pointer"
                  />
                  <span className="w-7 text-right font-mono tabular-nums text-[#CBD5E1]">
                    {(selectedSrc.cameraZoom ?? 1).toFixed(1)}×
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const nextRot = ((((selectedSrc.cameraRotation ?? 0) + 90) %
                      360) as 0 | 90 | 180 | 270);
                    handleUpdateSource(selectedSrc.id, {
                      cameraRotation: nextRot,
                    });
                  }}
                  className="flex items-center gap-1 rounded border border-[#262B34] bg-[#161A20] px-1.5 py-0.5 text-[10px] font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white"
                  title="Pivoter la caméra de 90°"
                >
                  <RotateCw className="h-2.5 w-2.5" />
                  <span>{selectedSrc.cameraRotation ?? 0}°</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateSource(selectedSrc.id, {
                      flipX: !selectedSrc.flipX,
                    })
                  }
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                    selectedSrc.flipX
                      ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                      : 'border-[#262B34] bg-[#161A20] text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  Miroir
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSourceModalState({ mode: 'edit', source: selectedSrc })
                  }
                  className="rounded border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/25 hover:text-white"
                >
                  Modifier caméra
                </button>
              </div>
            )}

            {/* Inline quick editor for Text & Lower Third sources */}
            {(selectedSrc.type === 'text' ||
              selectedSrc.type === 'lowerThird') && (
              <div className="space-y-1.5 border-t border-[#1E232B] pt-1.5">
                <input
                  type="text"
                  value={selectedSrc.text || ''}
                  onChange={(e) =>
                    handleUpdateSource(selectedSrc.id, { text: e.target.value })
                  }
                  placeholder="Texte affiché…"
                  className="w-full rounded border border-[#262B34] bg-[#0D0F12] px-2 py-1 text-[11px] text-white outline-none focus:border-[#3B82F6]"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={selectedSrc.fontFamily || 'Manrope'}
                    onChange={(e) =>
                      handleUpdateSource(selectedSrc.id, {
                        fontFamily: e.target.value as TextFontFamily,
                      })
                    }
                    aria-label="Police du texte"
                    className="min-w-[92px] flex-1 rounded border border-[#262B34] bg-[#0D0F12] px-1.5 py-1 text-[10px] text-[#E2E8F0] outline-none focus:border-[#3B82F6]"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="color"
                    value={selectedSrc.textColor || '#FFFFFF'}
                    onChange={(e) =>
                      handleUpdateSource(selectedSrc.id, {
                        textColor: e.target.value,
                      })
                    }
                    title="Couleur du texte"
                    aria-label="Couleur du texte"
                    className="h-6 w-7 cursor-pointer rounded border border-[#262B34] bg-[#0D0F12] p-0.5"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSourceModalState({
                        mode: 'edit',
                        source: selectedSrc,
                      })
                    }
                    className="rounded border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-1.5 py-1 text-[10px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/25 hover:text-white whitespace-nowrap"
                  >
                    Plus d’options
                  </button>
                </div>
                <label className="flex items-center gap-1.5 text-[10px] text-[#94A3B8]">
                  <span className="shrink-0">Taille</span>
                  <input
                    type="range"
                    min={18}
                    max={96}
                    step={2}
                    value={selectedSrc.fontSize ?? 42}
                    onChange={(e) =>
                      handleUpdateSource(selectedSrc.id, {
                        fontSize: Number(e.target.value),
                      })
                    }
                    aria-label="Taille de police"
                    className="h-1 flex-1 accent-[#3B82F6] cursor-pointer"
                  />
                  <span className="w-8 text-right font-mono tabular-nums text-[#CBD5E1]">
                    {selectedSrc.fontSize ?? 42}px
                  </span>
                </label>
              </div>
            )}

            {/* Inline transport controls for local MP3 Audio & Video */}
            {(selectedSrc.type === 'audio' || selectedSrc.type === 'video') &&
              (() => {
                const mediaId = selectedSrc.mediaId || '';
                const pb = mediaPlayback[mediaId] || {
                  playing: false,
                  time: 0,
                  duration: 0,
                };
                const isOnAir = programScene.sources.some(
                  (p) => p.id === selectedSrc.id && p.visible
                );
                return (
                  <div className="space-y-1.5 border-t border-[#1E232B] pt-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[10px] text-[#CBD5E1]">
                        {selectedSrc.mediaName || selectedSrc.name}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                          isOnAir
                            ? 'bg-[#E53935]/20 text-[#FCA5A5]'
                            : 'bg-[#3B82F6]/20 text-[#93C5FD]'
                        }`}
                      >
                        {isOnAir ? 'EN DIRECT' : 'APERÇU'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleLocalMediaPlay(selectedSrc)}
                        className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold text-white whitespace-nowrap ${
                          pb.playing
                            ? 'bg-[#D97706] hover:bg-[#B45309]'
                            : 'bg-[#16A34A] hover:bg-[#15803D]'
                        }`}
                      >
                        {pb.playing ? (
                          <Pause className="h-3 w-3" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                        <span>
                          {pb.playing
                            ? 'Pause'
                            : isOnAir
                              ? 'Lire'
                              : 'Écouter aperçu'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateSource(selectedSrc.id, {
                            mediaLoop: !selectedSrc.mediaLoop,
                          })
                        }
                        className={`rounded border px-1.5 py-1 text-[10px] font-medium ${
                          selectedSrc.mediaLoop
                            ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                            : 'border-[#262B34] bg-[#161A20] text-[#94A3B8] hover:text-white'
                        }`}
                        title="Lire en boucle"
                      >
                        Boucle
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleLocalMediaMuted(selectedSrc)}
                        className={`flex h-6 w-6 items-center justify-center rounded border ${
                          selectedSrc.mediaMuted
                            ? 'border-[#E53935]/60 bg-[#E53935]/20 text-[#FCA5A5]'
                            : 'border-[#262B34] bg-[#161A20] text-[#CBD5E1] hover:text-white'
                        }`}
                        title={
                          selectedSrc.mediaMuted
                            ? 'Réactiver le son'
                            : 'Couper le son'
                        }
                        aria-label="Couper ou réactiver le son"
                      >
                        {selectedSrc.mediaMuted ? (
                          <VolumeX className="h-3 w-3" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={selectedSrc.mediaVolume ?? 0.9}
                        onChange={(e) =>
                          handleChangeLocalMediaVolume(
                            selectedSrc,
                            parseFloat(e.target.value)
                          )
                        }
                        aria-label="Volume du média"
                        className="h-1 flex-1 accent-[#34D399] cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[9px] tabular-nums text-[#94A3B8]">
                        {formatMediaTime(pb.time)}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(pb.duration || 0, 1)}
                        step={0.2}
                        value={Math.min(pb.time, Math.max(pb.duration || 0, 1))}
                        onChange={(e) =>
                          handleSeekLocalMedia(
                            selectedSrc,
                            parseFloat(e.target.value)
                          )
                        }
                        disabled={!pb.duration}
                        aria-label="Position de lecture"
                        className="h-1 flex-1 accent-[#3B82F6] cursor-pointer disabled:opacity-40"
                      />
                      <span className="font-mono text-[9px] tabular-nums text-[#94A3B8]">
                        {formatMediaTime(pb.duration)}
                      </span>
                    </div>
                  </div>
                );
              })()}

            {/* Inline slide controls for PowerPoint / image presentations */}
            {selectedSrc.type === 'presentation' &&
              (() => {
                const slides = selectedSrc.slides || [];
                const activeIdx = Math.min(
                  selectedSrc.activeSlideIndex ?? 0,
                  Math.max(0, slides.length - 1)
                );
                const currentSlide = slides[activeIdx];
                return (
                  <div className="space-y-1.5 border-t border-[#1E232B] pt-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStepSlide(selectedSrc, -1)}
                        disabled={activeIdx <= 0}
                        className="flex items-center gap-0.5 rounded border border-[#262B34] bg-[#161A20] px-2 py-1 text-[10px] font-medium text-[#E2E8F0] hover:border-[#3B82F6] disabled:opacity-35"
                      >
                        <ChevronLeft className="h-3 w-3" />
                        <span>Préc.</span>
                      </button>
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-amber-300">
                        {slides.length > 0
                          ? `${activeIdx + 1} / ${slides.length}`
                          : '0 diapo'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStepSlide(selectedSrc, 1)}
                        disabled={activeIdx >= slides.length - 1}
                        className="flex items-center gap-0.5 rounded border border-[#262B34] bg-[#161A20] px-2 py-1 text-[10px] font-medium text-[#E2E8F0] hover:border-[#3B82F6] disabled:opacity-35"
                      >
                        <span>Suiv.</span>
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </div>
                    {currentSlide?.title && (
                      <p className="truncate text-[10px] text-[#CBD5E1]">
                        {currentSlide.title}
                      </p>
                    )}
                    {slides.length > 1 && (
                      <div className="flex flex-wrap gap-1">
                        {slides.slice(0, 16).map((sl, i) => (
                          <button
                            key={sl.id}
                            type="button"
                            onClick={() =>
                              handleUpdateSource(selectedSrc.id, {
                                activeSlideIndex: i,
                              })
                            }
                            className={`h-5 min-w-[22px] rounded px-1 font-mono text-[10px] font-semibold transition-colors ${
                              i === activeIdx
                                ? 'bg-amber-500 text-black'
                                : 'border border-[#262B34] bg-[#161A20] text-[#94A3B8] hover:text-white'
                            }`}
                          >
                            {i + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
          </div>
        )}
      </div>
    );
  };

  const renderAudioPanel = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#232830] px-3 py-2 shrink-0">
        <span className="text-xs font-semibold text-[#CBD5E1]">
          Mélangeur audio
        </span>
        <button
          type="button"
          onClick={() => setActiveFilterChannelId('mic')}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#60A5FA] hover:bg-[#3B82F6]/15 whitespace-nowrap"
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>Filtres</span>
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2.5">
        <AudioMixer
          channels={audioChannels}
          audioEngine={audioEngineRef.current!}
          micActive={micActive}
          screenAudioActive={screenAudioActive}
          onToggleMic={() => void handleToggleMic()}
          onUpdateChannel={handleUpdateAudioChannel}
          onOpenFilters={(id) => setActiveFilterChannelId(id)}
          microphones={availableMics}
          onSelectMicrophone={handleSelectMicDevice}
          audioBuses={audioBuses}
          onUpdateAudioBuses={handleUpdateAudioBuses}
        />
      </div>
    </div>
  );

  const renderControlsPanel = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#232830] px-3 py-2 shrink-0">
        <span className="text-xs font-semibold text-[#CBD5E1]">Commandes</span>
        <select
          value={settings.transitionType}
          onChange={(e) =>
            setSettings((prev) => ({
              ...prev,
              transitionType: e.target.value as TransitionType,
            }))
          }
          className="rounded border border-[#2C333F] bg-[#0D0F12] px-1.5 py-0.5 text-[11px] text-[#E2E8F0] outline-none"
          aria-label="Type de transition"
        >
          {TRANSITION_OPTIONS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.short}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!isRecording) handleToggleRecording();
            }}
            className={`flex min-h-[38px] lg:min-h-[34px] items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap ${
              isRecording
                ? 'border-[#E53935] bg-[#E53935]/20 text-[#FCA5A5]'
                : 'border-[#2C333F] bg-[#1A1E24] text-[#E2E8F0] hover:bg-[#232830]'
            }`}
          >
            <Disc
              className={`h-3.5 w-3.5 shrink-0 ${isRecording ? 'text-[#E53935] animate-tally' : 'text-[#F87171]'}`}
            />
            <span>{isRecording ? `REC ${formatDuration(recSec)}` : 'Enregistrer'}</span>
          </button>

          <button
            type="button"
            onClick={handleStartAllDestinations}
            className={`flex min-h-[38px] lg:min-h-[34px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              isLive
                ? 'bg-[#E53935] text-white'
                : connectingDestinations.length > 0
                  ? 'bg-amber-600 text-white'
                  : 'bg-[#1F2A3C] text-white hover:bg-[#E53935] border border-[#3B82F6]/40 hover:border-[#E53935]'
            }`}
          >
            <Radio
              className={`h-3.5 w-3.5 shrink-0 ${isLive ? 'animate-tally' : ''}`}
            />
            <span>
              {isLive
                ? formatDuration(liveSec)
                : connectingDestinations.length > 0
                  ? 'Connexion…'
                  : 'Tout lancer'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleStopAll}
            disabled={
              !isLive && connectingDestinations.length === 0 && !isRecording
            }
            className="flex min-h-[38px] lg:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-[#E53935]/50 bg-[#1F1214] text-xs font-semibold text-[#FCA5A5] transition-colors hover:bg-[#E53935] hover:text-white disabled:cursor-not-allowed disabled:border-[#262B34] disabled:bg-[#171B21] disabled:text-[#64748B] whitespace-nowrap"
          >
            <Square className="h-3 w-3 shrink-0 fill-current" />
            <span>Stopper</span>
          </button>

          <button
            type="button"
            onClick={() => triggerTransition()}
            className={`flex min-h-[38px] lg:min-h-[34px] items-center justify-center gap-1.5 rounded-md text-xs font-semibold text-white transition-colors whitespace-nowrap ${
              hasPendingPreview
                ? 'bg-[#2563EB] ring-1 ring-amber-400/80 hover:bg-[#1D4ED8]'
                : 'bg-[#3B82F6] hover:bg-[#2563EB]'
            }`}
            title={
              hasPendingPreview
                ? 'Modifications en attente en aperçu — cliquez pour passer en direct'
                : 'Envoyer l’aperçu en direct'
            }
          >
            {hasPendingPreview && (
              <span className="h-2 w-2 rounded-full bg-amber-300 animate-pulse shrink-0" />
            )}
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            <span>Transition</span>
          </button>
        </div>

        {/* Compact per-platform live status & quick launch strip */}
        {destinations.some((d) => d.enabled || d.status !== 'idle') && (
          <div className="rounded-md border border-[#232830] bg-[#101318] p-1.5 space-y-1">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                {liveDestinations.length > 0
                  ? `En direct (${liveDestinations.length})`
                  : 'Plateformes prêtes'}
              </span>
              <button
                type="button"
                onClick={() => setShowDestinations(true)}
                className="text-[10px] font-medium text-[#60A5FA] hover:underline"
              >
                Gérer
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {destinations
                .filter((d) => d.enabled || d.status !== 'idle')
                .map((d) => {
                  const active =
                    d.status === 'live' || d.status === 'connecting';
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        active
                          ? handleStopDestination(d.id)
                          : handleStartDestination(d.id)
                      }
                      className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                        d.status === 'live'
                          ? 'border-[#22C55E]/70 bg-[#16A34A]/20 text-[#4ADE80]'
                          : d.status === 'connecting'
                            ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                            : d.status === 'error'
                              ? 'border-[#E53935]/70 bg-[#E53935]/15 text-[#FCA5A5]'
                              : 'border-[#2C333F] bg-[#181C22] text-[#CBD5E1] hover:border-[#22C55E]/60 hover:text-white'
                      }`}
                      title={
                        d.status === 'live'
                          ? `En direct sur ${d.name} — cliquez pour arrêter`
                          : d.status === 'connecting'
                            ? `Connexion à ${d.name}… — cliquez pour annuler`
                            : d.status === 'error'
                              ? `${d.name} : ${d.lastError || 'Erreur de connexion'}`
                              : `Cliquez pour lancer directement sur ${d.name}`
                      }
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          d.status === 'live'
                            ? 'bg-[#22C55E] animate-pulse'
                            : d.status === 'connecting'
                              ? 'bg-amber-400 animate-pulse'
                              : d.status === 'error'
                                ? 'bg-[#E53935]'
                                : 'bg-[#64748B]'
                        }`}
                      />
                      <span>{PLATFORM_SHORT_LABELS[d.platform]}</span>
                      <span className="font-normal opacity-75">
                        {d.status === 'live'
                          ? 'Stop'
                          : d.status === 'connecting'
                            ? 'Conn.'
                            : 'Go'}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            setSettings((prev) => ({ ...prev, studioMode: !prev.studioMode }))
          }
          className={`flex min-h-[34px] w-full items-center justify-between rounded-md border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
            settings.studioMode
              ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
              : 'border-[#2C333F] bg-[#1A1E24] text-[#CBD5E1] hover:bg-[#232830]'
          }`}
        >
          <span>Mode Studio (2 écrans)</span>
          <Columns2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setShowDuplex(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">
            Duplex ({remoteGuests.length})
          </span>
          <Users className="h-3.5 w-3.5 text-[#60A5FA]" />
        </button>

        <button
          type="button"
          onClick={() => setShowDevices(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">
            Périphériques (Caméras / Audio)
          </span>
          <Camera className="h-3.5 w-3.5 text-[#60A5FA]" />
        </button>

        <button
          type="button"
          onClick={() => setShowCameraHub(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">
            Caméras mobiles ({phoneCameras.length})
          </span>
          <Smartphone className="h-3.5 w-3.5 text-[#22C55E]" />
        </button>

        <button
          type="button"
          onClick={() => setShowBible(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">Bible & Cantiques</span>
          <BookOpen className="h-3.5 w-3.5 text-[#22C55E]" />
        </button>

        <button
          type="button"
          onClick={() => {
            setLiveChatInitialTab('live');
            setShowLiveChat(true);
          }}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span>Chat en direct</span>
            {unreadChatCount > 0 && (
              <span className="rounded-full bg-[#E53935] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                {unreadChatCount}
              </span>
            )}
          </span>
          <MessageCircle className="h-3.5 w-3.5 text-[#60A5FA]" />
        </button>

        <button
          type="button"
          onClick={() => {
            setLiveChatInitialTab('whatsapp');
            setShowLiveChat(true);
          }}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#25D366]/35 bg-[#0F1F16] px-3 text-xs font-medium text-[#86EFAC] hover:bg-[#143020] hover:text-white"
        >
          <span className="whitespace-nowrap">Tchat WhatsApp</span>
          <Phone className="h-3.5 w-3.5 text-[#25D366]" />
        </button>

        <button
          type="button"
          onClick={() => setShowVideoStudio(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">
            Studio Vidéo{recentRecordings.length > 0 ? ` (${recentRecordings.length})` : ''}
          </span>
          <Film className="h-3.5 w-3.5 text-[#60A5FA]" />
        </button>

        <button
          type="button"
          onClick={() => setShowShortcuts(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">Raccourcis & transitions</span>
          <Keyboard className="h-3.5 w-3.5 text-[#60A5FA]" />
        </button>

        <button
          type="button"
          onClick={() => setShowFeedback(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">Signaler / Améliorer</span>
          <MessageSquarePlus className="h-3.5 w-3.5 text-amber-400" />
        </button>

        <button
          type="button"
          onClick={() => setShowProject(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#3B82F6]/35 bg-[#131C2B] px-3 text-xs font-medium text-[#93C5FD] hover:bg-[#1A2638] hover:text-white"
        >
          <span className="whitespace-nowrap">Projet (.cfjt)</span>
          <FolderOpen className="h-3.5 w-3.5 text-[#60A5FA]" />
        </button>

        <button
          type="button"
          onClick={() => setShowMultiview(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">
            Suivi chaînes ({followedChannels.length})
          </span>
          <Tv className="h-3.5 w-3.5 text-[#60A5FA]" />
        </button>

        <button
          type="button"
          onClick={() => setShowDestinations(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">
            Multi-flux ({enabledDestCount})
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
        </button>

        <div className="flex items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#14171C] p-1.5">
          <select
            value={settings.aspectRatio}
            onChange={(e) => {
              const next = e.target.value as AspectRatioMode;
              setSettings((prev) => ({ ...prev, aspectRatio: next }));
              showToast(
                `Format de sortie : ${next} — cliquez sur « Adapter » pour recadrer l’aperçu.`
              );
            }}
            aria-label="Format d’écran"
            className="min-w-0 flex-1 rounded bg-[#1A1E24] px-2 py-1 text-[11px] font-medium text-[#E2E8F0] outline-none cursor-pointer"
          >
            {ASPECT_RATIO_OPTIONS.map((opt) => (
              <option
                key={opt.id}
                value={opt.id}
                className="bg-[#13161B] text-white"
              >
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => handleFitSceneToFormat()}
            className="flex h-7 shrink-0 items-center gap-1 rounded bg-[#3B82F6]/20 border border-[#3B82F6]/40 px-2 text-[11px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/30 hover:text-white whitespace-nowrap"
            title={`Adapter toutes les sources au format ${settings.aspectRatio}`}
          >
            <Maximize2 className="h-3 w-3" />
            <span>Adapter</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowSettings(true)}
          className="flex min-h-[34px] w-full items-center justify-between rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
        >
          <span className="whitespace-nowrap">Format &amp; Flux</span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] text-[#94A3B8]">
            <span>
              {settings.aspectRatio} · {settings.resolution} · {settings.fps}
            </span>
            <Settings className="h-3.5 w-3.5 text-[#64748B]" />
          </span>
        </button>

        <PWAInstallButton variant="panel" />
      </div>
    </div>
  );

  const renderStreamsSummaryMobile = () => (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[#CBD5E1]">
          Plateformes configurées ({enabledDestCount})
        </span>
        <button
          type="button"
          onClick={() => setShowDestinations(true)}
          className="text-xs font-medium text-[#60A5FA]"
        >
          Configurer
        </button>
      </div>
      <div className="divide-y divide-[#232830] rounded-lg border border-[#232830] bg-[#161A20]">
        {destinations.map((dest) => (
          <div
            key={dest.id}
            className="flex min-h-[52px] items-center justify-between px-3.5 py-2"
          >
            <div>
              <div className="text-sm font-medium text-white">{dest.name}</div>
              <div className="text-[11px] font-mono text-[#94A3B8]">
                {dest.orientation} · {dest.bitrateKbps} kbps
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                handleUpdateDestination(dest.id, { enabled: !dest.enabled })
              }
              className={`min-h-[36px] rounded-md border px-3 text-xs font-medium ${
                dest.enabled
                  ? 'border-[#16A34A]/50 bg-[#16A34A]/20 text-[#4ADE80]'
                  : 'border-[#2C333F] bg-[#1A1E24] text-[#94A3B8]'
              }`}
            >
              {dest.enabled ? 'On' : 'Off'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const isDesktopLayout = viewport.width >= 1024;
  const isWideHeader = viewport.width >= 1340;
  const visiblePanelIds = layoutConfig.panelOrder.filter(
    (id) => layoutConfig.visiblePanels[id]
  );
  const effectiveDockHeight = layoutConfig.autoAdapt
    ? getAutoDockHeight(viewport.height)
    : clampNumber(
        layoutConfig.dockHeightPx,
        150,
        Math.max(240, viewport.height - 220)
      );
  const effectiveSideWidth = layoutConfig.autoAdapt
    ? getAutoSideWidth(viewport.width)
    : clampNumber(
        layoutConfig.dockSideWidthPx,
        250,
        Math.max(320, viewport.width - 380)
      );
  const isSideDock =
    isDesktopLayout &&
    layoutConfig.showDock &&
    (layoutConfig.dockPosition === 'left' ||
      layoutConfig.dockPosition === 'right');
  const effectiveMonitorLayoutMode =
    layoutConfig.monitorLayout === 'auto'
      ? isSideDock
        ? 'stacked'
        : 'auto'
      : layoutConfig.monitorLayout;

  const renderDockPanelById = (id: DockPanelId) => {
    switch (id) {
      case 'scenes':
        return renderScenesPanel();
      case 'sources':
        return renderSourcesPanel();
      case 'audio':
        return renderAudioPanel();
      case 'controls':
        return renderControlsPanel();
    }
  };

  const renderHeaderMenuItems = () => (
    <div
      className="absolute right-0 top-full z-50 mt-1.5 w-56 overflow-hidden rounded-xl border border-[#232830] bg-[#13161B] py-1.5 shadow-2xl"
      role="menu"
    >
      {[
        {
          label: `Caméras mobile${phoneCameras.length > 0 ? ` (${phoneCameras.length})` : ''}${unreadIntercomCount > 0 ? ` · ${unreadIntercomCount} msg` : ''}`,
          action: () => setShowCameraHub(true),
          hideOnWide: true,
        },
        {
          label: 'Bible, Cantiques & Brochures',
          action: () => setShowBible(true),
          hideOnWide: true,
        },
        {
          label: `Chat en direct${unreadChatCount > 0 ? ` (${unreadChatCount})` : ''}`,
          action: () => {
            setLiveChatInitialTab('live');
            setShowLiveChat(true);
          },
          hideOnWide: true,
        },
        {
          label: 'Tchat WhatsApp',
          action: () => {
            setLiveChatInitialTab('whatsapp');
            setShowLiveChat(true);
          },
        },
        {
          label: `Studio Vidéo & Conversion${recentRecordings.length > 0 ? ` (${recentRecordings.length})` : ''}`,
          action: () => setShowVideoStudio(true),
        },
        {
          label: '10 Préréglages Culte (Son/Vidéo)',
          action: () => setShowWorshipPresets(true),
        },
        {
          label: 'Retour Vidéo & Audio (Test)',
          action: () => setShowPreLiveMonitor(true),
        },
        {
          label: `Programmation 24h/24 (7 jours)${scheduleAutomationEnabled ? ' · AUTO' : ''}`,
          action: () => {
            setScheduleInitialTab('program');
            setShowSchedule(true);
          },
        },
        {
          label: 'Versets bibliques du jour',
          action: () => {
            setScheduleInitialTab('verses');
            setShowSchedule(true);
          },
        },
        {
          label: `Radio 24h/24${radioOnAir ? ' (EN ONDE)' : ''}`,
          action: () => setShowRadio(true),
        },
        {
          label: `Chaîne TV 24h/24${tvOnAir ? ' (EN DIRECT)' : ''}`,
          action: () => setShowTvChannel(true),
        },
        {
          label: 'Visioconférence (jusqu’à 100)',
          action: () => setShowConference(true),
        },
        {
          label: 'Paroles rapides en bas',
          action: () => setShowQuickLyricsBar((v) => !v),
        },
        {
          label: 'Capture de jeu (60 fps)',
          action: () =>
            setSourceModalState({ mode: 'create', defaultType: 'gameCapture' }),
        },
        {
          label: `Duplex${remoteGuests.length > 0 ? ` (${remoteGuests.length})` : ''}`,
          action: () => setShowDuplex(true),
        },
        {
          label: `Chaînes${followedChannels.length > 0 ? ` (${followedChannels.length})` : ''}`,
          action: () => setShowMultiview(true),
        },
        {
          label: 'Plateaux virtuels',
          action: () => setShowVirtualSets(true),
        },
        {
          label: `Écran retour caméras${cameraReturnConfig.active ? ' (Actif)' : ''}`,
          action: () => setShowCameraReturn(true),
        },
        {
          label: `Projecteur${projectorConfig.active ? ' (Actif)' : ''}`,
          action: () => setShowProjector(true),
        },
        ...(ownerAuth.isPrimaryAdmin
          ? [
              {
                label: `Utilisateurs & accès (${ownerAuth.members.length + 1})`,
                action: () => setShowUsersModal(true),
              },
            ]
          : []),
        {
          label: `CPU/GPU · ${perfStats.cpuPct}% / ${perfStats.gpuPct}%`,
          action: () => setShowPerformance(true),
        },
        {
          label: 'Historique (Retour)',
          action: () => setShowHistory(true),
        },
        {
          label: 'Modèles & titres',
          action: () => setShowTemplates(true),
        },
        {
          label: 'Raccourcis & transitions',
          action: () => setShowShortcuts(true),
        },
        {
          label: 'Multi-flux RTMP',
          action: () => setShowDestinations(true),
        },
        {
          label: 'Filtres audio',
          action: () => setActiveFilterChannelId('mic'),
        },
        {
          label: 'Projet (.cfjt)',
          action: () => setShowProject(true),
        },
        {
          label: 'Disposition & écran',
          action: () => setShowLayout(true),
        },
        {
          label: 'Paramètres & format',
          action: () => setShowSettings(true),
        },
      ]
        .filter((item) => !(isWideHeader && item.hideOnWide))
        .map((item) => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            onClick={() => {
              setShowHeaderMenu(false);
              item.action();
            }}
            className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium text-[#CBD5E1] hover:bg-[#1F2530] hover:text-white"
          >
            <span>{item.label}</span>
          </button>
        ))}
    </div>
  );

  const renderMainViewport = () => (
    <main
      className={`relative min-h-0 overflow-hidden ${
        isDesktopLayout
          ? 'min-w-0 flex-1'
          : 'h-[38vh] min-h-[220px] max-h-[440px] shrink-0 md:h-[44vh]'
      }`}
    >
      <CanvasViewport
        previewScene={previewScene}
        programScene={programScene}
        settings={settings}
        isLive={isLive}
        isRecording={isRecording}
        tvOnAir={tvOnAir}
        selectedSourceId={selectedSourceId}
        onSelectSource={setSelectedSourceId}
        onUpdateSource={handleUpdateSource}
        onTransition={(overrideType) =>
          triggerTransition(undefined, overrideType)
        }
        onChangeTransitionType={(transitionType) =>
          setSettings((prev) => ({ ...prev, transitionType }))
        }
        onTBarScrub={handleTBarScrub}
        onTBarRelease={(p) => handleTBarRelease(p)}
        onFpsSample={setMeasuredFps}
        onPerfSample={setPerfStats}
        allScenes={scenes}
        mediaRef={mediaRef}
        programCanvasRef={programCanvasRef}
        programOverlayCanvasRef={programOverlayCanvasRef}
        transitionRef={transitionRef}
        programActivatedAtRef={programActivatedAtRef}
        previewActivatedAtRef={previewActivatedAtRef}
        liveScripture={liveScripture}
        previewScripture={previewScripture}
        viewerTicker={viewerTicker}
        hymns={hymns}
        onSelectScriptureIndex={handleSelectScriptureIndex}
        onChangeScriptureChapter={(delta) =>
          void handleChangeScriptureChapter(delta)
        }
        onSelectHymnById={handleSelectHymnById}
        onPushScriptureLive={handlePushScriptureLive}
        onClearPreviewScripture={() => setPreviewScripture(null)}
        onClearLiveScripture={() => {
          setLiveScripture(null);
          showToast('Texte retiré du direct', 'info');
        }}
        onOpenBibleModal={() => setShowBible(true)}
        hasPendingPreview={hasPendingPreview}
        monitorLayoutMode={effectiveMonitorLayoutMode}
        onChangeMonitorLayoutMode={(nextMode) =>
          setLayoutConfig((prev) => ({ ...prev, monitorLayout: nextMode }))
        }
        viewportWidth={viewport.width}
        cropMode={cropMode}
        onToggleCropMode={() => setCropMode((c) => !c)}
        onContextMenuSource={openSourceContextMenu}
      />

      {isDesktopLayout && !layoutConfig.showDock && (
        <button
          type="button"
          onClick={() =>
            setLayoutConfig((prev) => ({
              ...prev,
              showDock: true,
              showToolbar: true,
            }))
          }
          className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-lg border border-[#3B82F6]/50 bg-[#13161B]/95 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] shadow-xl backdrop-blur-md hover:border-[#3B82F6] hover:text-white"
        >
          <LayoutGrid className="h-3.5 w-3.5 text-[#60A5FA]" />
          <span>Afficher les panneaux</span>
        </button>
      )}

        {/* Quick live clear indicator only when a live scripture differs from the preview bar */}
        {!showBible && liveScripture && previewScripture && (
          <div className="pointer-events-auto absolute right-3 top-3 z-20 flex items-center gap-2 rounded-lg border border-[#22C55E]/60 bg-[#0D1A12]/95 px-2.5 py-1 text-[11px] shadow-xl backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse shrink-0" />
            <button
              type="button"
              onClick={() => setShowBible(true)}
              className="max-w-[150px] truncate font-semibold text-white hover:underline"
            >
              En direct : {liveScripture.title}
            </button>
            <button
              type="button"
              onClick={() => {
                setLiveScripture(null);
                showToast('Texte retiré du direct', 'info');
              }}
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-[#FCA5A5] hover:bg-[#E53935]/25"
            >
              Retirer
            </button>
          </div>
        )}

        {/* Toast Feedback */}
        {toast && (
          <div
            className={`absolute left-1/2 top-3 z-30 -translate-x-1/2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-xl backdrop-blur-md whitespace-nowrap max-w-[92%] truncate ${
              toast.tone === 'error'
                ? 'border-[#E53935]/50 bg-[#1F1214]/95 text-[#FCA5A5]'
                : toast.tone === 'success'
                  ? 'border-[#16A34A]/50 bg-[#0F1E15]/95 text-[#86EFAC]'
                  : 'border-[#2C333F] bg-[#161A20]/95 text-[#E2E8F0]'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Floating Integrated Player Preview for External Shared Links */}
        {activeEmbedPreview && (
          <div
            className={`absolute bottom-3 right-3 z-30 flex flex-col overflow-hidden rounded-xl border border-[#3B82F6]/60 bg-[#0D0F12] shadow-2xl transition-all ${
              activeEmbedPreview.expanded
                ? 'w-[340px] sm:w-[560px]'
                : 'w-[300px] sm:w-[380px]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#232830] bg-[#13161B] px-3 py-1.5 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <Tv className="h-3.5 w-3.5 text-[#60A5FA] shrink-0" />
                <span className="truncate font-semibold text-white">
                  {activeEmbedPreview.name}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setActiveEmbedPreview((prev) =>
                      prev ? { ...prev, expanded: !prev.expanded } : null
                    )
                  }
                  className="flex h-6 w-6 items-center justify-center rounded text-[#94A3B8] hover:bg-[#232830] hover:text-white"
                  title={
                    activeEmbedPreview.expanded
                      ? 'Réduire le lecteur'
                      : 'Agrandir le lecteur'
                  }
                >
                  <Maximize2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveEmbedPreview((prev) =>
                      prev ? { ...prev, muted: !prev.muted } : null
                    )
                  }
                  className="flex h-6 w-6 items-center justify-center rounded text-[#94A3B8] hover:bg-[#232830] hover:text-white"
                  title={
                    activeEmbedPreview.muted
                      ? 'Activer le son'
                      : 'Couper le son'
                  }
                >
                  {activeEmbedPreview.muted ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#F87171]" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEmbedPreview(null)}
                  className="flex h-6 w-6 items-center justify-center rounded text-[#94A3B8] hover:bg-[#232830] hover:text-white"
                  aria-label="Fermer le lecteur"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="aspect-video w-full bg-black">
              <ChannelPlayer
                url={activeEmbedPreview.url}
                title={activeEmbedPreview.name}
                muted={activeEmbedPreview.muted}
                className="h-full w-full"
              />
            </div>
          </div>
        )}
    </main>
  );

  const renderSideDock = () => (
    <aside
      style={{ width: `${effectiveSideWidth}px` }}
      className={`flex shrink-0 flex-col divide-y divide-[#232830] overflow-y-auto bg-[#13161B] ${
        layoutConfig.dockPosition === 'left'
          ? 'border-r border-[#232830]'
          : 'border-l border-[#232830]'
      }`}
    >
      {visiblePanelIds.map((panelId) => (
        <div
          key={panelId}
          className={`flex min-h-[180px] flex-col ${
            panelId === 'audio' ? 'flex-[1.2]' : 'flex-1'
          }`}
        >
          {renderDockPanelById(panelId)}
        </div>
      ))}
    </aside>
  );

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#0D0F12] text-[#F1F5F9]">
      {/* RESPONSIVE HEADER — Adapts seamlessly from phone to 4K monitors */}
      <header className="pt-safe relative z-40 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#232830] bg-[#13161B] px-3 sm:px-5 lg:gap-6">
        <a
          href="/"
          className="font-[Manrope] text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          JT STUDIO 2026
        </a>

        <nav className="hidden lg:flex items-center gap-4 xl:gap-5 text-xs font-medium text-[#94A3B8] min-w-0">
          <button
            type="button"
            onClick={() => setShowCameraHub(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            {phoneCameras.some((c) => c.tally === 'live' || c.onAir) && (
              <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
            )}
            <span>
              Caméras{phoneCameras.length > 0 ? ` (${phoneCameras.length})` : ''}
            </span>
            {unreadIntercomCount > 0 && (
              <span className="rounded-full bg-[#3B82F6] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white leading-none">
                {unreadIntercomCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowCameraReturn(true)}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
              cameraReturnConfig.active ? 'text-[#4ADE80]' : ''
            }`}
            title="Écran de retour adaptable de toutes les caméras (PC, téléphone, tablette)"
          >
            {cameraReturnConfig.active && (
              <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
            )}
            <Grid className="h-3 w-3" />
            <span>Retour Cam.</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBible(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            {(bibleVoiceListening || liveScripture) && (
              <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
            )}
            <span>Bible</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLiveChatInitialTab('live');
              setShowLiveChat(true);
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <span>Chat</span>
            {unreadChatCount > 0 && (
              <span className="rounded-full bg-[#E53935] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white leading-none">
                {unreadChatCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setLiveChatInitialTab('whatsapp');
              setShowLiveChat(true);
            }}
            className="hover:text-[#4ADE80] text-[#86EFAC] transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
            title="Ouvrir l’onglet tchat WhatsApp"
          >
            <Phone className="h-3 w-3" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={() => setShowVideoStudio(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
            title="Rogner, traiter et convertir vos vidéos (MP4, WebM, MOV, MKV, MP3…)"
          >
            <Film className="h-3 w-3" />
            <span>Studio Vidéo</span>
          </button>
          {isWideHeader && (
            <>
              <button
                type="button"
                onClick={() => setShowDuplex(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Duplex{remoteGuests.length > 0 ? ` (${remoteGuests.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setShowMultiview(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Chaînes{followedChannels.length > 0 ? ` (${followedChannels.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setShowVirtualSets(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Plateaux
              </button>
              <button
                type="button"
                onClick={() => setShowProjector(true)}
                className={`hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                  projectorConfig.active ? 'text-[#4ADE80]' : ''
                }`}
              >
                {projectorConfig.active && (
                  <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
                )}
                <span>Projecteur</span>
              </button>
              <button
                type="button"
                onClick={() => setShowTemplates(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Modèles
              </button>
              <button
                type="button"
                onClick={() => setShowDestinations(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Multi-flux
              </button>
              <button
                type="button"
                onClick={() => setShowProject(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
                title="Enregistrer ou ouvrir un projet (.cfjt)"
              >
                Projet
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Paramètres
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowShortcuts(true)}
            className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0"
            title="Configurer les raccourcis clavier et les transitions programmables"
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>Raccourcis</span>
          </button>
          {ownerAuth.isPrimaryAdmin && (
            <button
              type="button"
              onClick={() => setShowUsersModal(true)}
              className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 text-[#86EFAC]"
              title="Gérer les utilisateurs autorisés, leurs accès et leurs appareils"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Utilisateurs</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowLayout(true)}
            className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 text-[#93C5FD]"
            title="Modifier et adapter la disposition à la résolution de l’écran"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Disposition</span>
          </button>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {liveDestinations.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDestinations(true)}
              className="hidden sm:flex items-center gap-1 rounded-md border border-[#22C55E]/40 bg-[#16A34A]/15 px-2 py-1 text-[10px] font-bold text-[#4ADE80] hover:bg-[#16A34A]/25 whitespace-nowrap"
              title="Plateformes actuellement en direct"
            >
              {liveDestinations.map((d) => (
                <span
                  key={d.id}
                  className="rounded px-1 py-0.5 text-[9px] text-white"
                  style={{
                    backgroundColor: PLATFORM_BADGE_COLORS[d.platform],
                  }}
                >
                  {PLATFORM_SHORT_LABELS[d.platform]}
                </span>
              ))}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowLayout(true)}
            className="flex lg:hidden h-8 w-8 items-center justify-center rounded-md border border-[#2C333F] bg-[#1A1E24] text-[#CBD5E1] hover:text-white"
            title="Disposition & écran"
            aria-label="Disposition & écran"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          {!isWideHeader && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowHeaderMenu((prev) => !prev)}
                className="flex h-8 items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2 text-xs font-medium text-[#CBD5E1] hover:text-white whitespace-nowrap"
                aria-expanded={showHeaderMenu}
                aria-label="Plus d’outils"
              >
                <Menu className="h-4 w-4" />
                <span className="hidden sm:inline">Outils</span>
              </button>
              {showHeaderMenu && (
                <>
                  <button
                    type="button"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setShowHeaderMenu(false)}
                    aria-label="Fermer le menu"
                  />
                  {renderHeaderMenuItems()}
                </>
              )}
            </div>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                const next = !showOwnerMenu;
                setShowOwnerMenu(next);
                if (next && ownerAuth.isPrimaryAdmin) {
                  void ownerAuth.refreshSessions();
                  void ownerAuth.refreshMembers();
                }
              }}
              className={`flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                ownerAuth.isPrimaryAdmin && ownerAuth.activeSessionsCount > 1
                  ? 'border-[#F59E0B]/50 bg-[#78350F]/30 text-[#FCD34D] hover:bg-[#78350F]/50'
                  : 'border-[#2C333F] bg-[#1A1E24] text-[#93C5FD] hover:text-white'
              }`}
              title={
                ownerAuth.isPrimaryAdmin
                  ? 'Administrateur principal — Gérer les accès e-mails et appareils'
                  : 'Votre session autorisée'
              }
              aria-expanded={showOwnerMenu}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">
                {ownerAuth.isPrimaryAdmin ? 'Sécurité' : 'Compte'}
              </span>
              {ownerAuth.isPrimaryAdmin && ownerAuth.activeSessionsCount > 0 && (
                <span className="rounded bg-[#0D0F12]/80 px-1 py-0.5 font-mono text-[9px] leading-none">
                  {ownerAuth.activeSessionsCount}
                </span>
              )}
            </button>
            {showOwnerMenu && (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setShowOwnerMenu(false)}
                  aria-label="Fermer le menu sécurité"
                />
                <div className="absolute right-0 top-10 z-50 w-80 sm:w-96 max-h-[82vh] overflow-y-auto rounded-xl border border-[#2C333F] bg-[#13161B] p-3.5 shadow-2xl">
                  <div className="flex items-center justify-between gap-2 border-b border-[#232830] pb-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        {ownerAuth.isPrimaryAdmin
                          ? 'Administrateur principal'
                          : 'Accès autorisé'}
                      </p>
                      <p className="truncate text-[10px] text-[#94A3B8]">
                        {ownerAuth.ownerEmail || 'Connecté'}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                        ownerAuth.isPrimaryAdmin
                          ? 'border-[#3B82F6]/40 bg-[#1D4ED8]/25 text-[#93C5FD]'
                          : 'border-[#22C55E]/40 bg-[#14532D]/40 text-[#86EFAC]'
                      }`}
                    >
                      {ownerAuth.isPrimaryAdmin ? 'Admin principal' : 'Autorisé'}
                    </span>
                  </div>

                      {ownerAuth.isPrimaryAdmin ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setShowOwnerMenu(false);
                          setShowUsersModal(true);
                        }}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#3B82F6]/40 bg-[#1D4ED8]/20 px-2.5 py-2 text-[11px] font-semibold text-[#BFDBFE] hover:bg-[#1D4ED8]/35"
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>Ouvrir la gestion des utilisateurs</span>
                      </button>
                      <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#0D0F12] p-1 border border-[#232830]">
                        <button
                          type="button"
                          onClick={() => {
                            setOwnerMenuTab('members');
                            void ownerAuth.refreshMembers();
                          }}
                          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                            ownerMenuTab === 'members'
                              ? 'bg-[#2563EB] text-white'
                              : 'text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          <Users className="h-3 w-3" />
                          <span>Accès e-mails ({ownerAuth.members.length + 1})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOwnerMenuTab('devices');
                            void ownerAuth.refreshSessions();
                          }}
                          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                            ownerMenuTab === 'devices'
                              ? 'bg-[#2563EB] text-white'
                              : 'text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" />
                          <span>
                            Appareils ({ownerAuth.sessions.length || ownerAuth.activeSessionsCount})
                          </span>
                        </button>
                      </div>

                      {ownerMenuTab === 'members' ? (
                        <div className="mt-3 space-y-3">
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!newMemberEmail.trim()) return;
                              setMemberActionBusy(true);
                              const result = await ownerAuth.grantMemberAccess(
                                newMemberEmail,
                                newMemberLabel,
                                newMemberPassword
                              );
                              setMemberActionBusy(false);
                              if (result.ok) {
                                setNewMemberEmail('');
                                setNewMemberLabel('');
                                setNewMemberPassword('');
                                showToast(
                                  'Accès accordé à cette adresse e-mail',
                                  'success'
                                );
                              } else {
                                showToast(
                                  result.error || 'Impossible d’ajouter cet e-mail',
                                  'error'
                                );
                              }
                            }}
                            className="space-y-2 rounded-lg border border-[#232830] bg-[#0D0F12] p-2.5"
                          >
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#93C5FD]">
                              Donner accès à une adresse e-mail
                            </p>
                            <input
                              type="email"
                              required
                              value={newMemberEmail}
                              onChange={(e) => setNewMemberEmail(e.target.value)}
                              placeholder="collaborateur@gmail.com"
                              className="w-full rounded-md border border-[#2C333F] bg-[#13161B] px-2.5 py-1.5 text-xs text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                            />
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={newMemberLabel}
                                onChange={(e) => setNewMemberLabel(e.target.value)}
                                placeholder="Nom (optionnel)"
                                className="w-full rounded-md border border-[#2C333F] bg-[#13161B] px-2 py-1.5 text-[11px] text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                              />
                              <input
                                type="password"
                                minLength={8}
                                value={newMemberPassword}
                                onChange={(e) => setNewMemberPassword(e.target.value)}
                                placeholder="Mot de passe (opt.)"
                                className="w-full rounded-md border border-[#2C333F] bg-[#13161B] px-2 py-1.5 text-[11px] text-white placeholder-[#475569] focus:border-[#3B82F6] focus:outline-none"
                              />
                            </div>
                            <p className="text-[10px] leading-snug text-[#64748B]">
                              Laissez le mot de passe vide pour laisser la
                              personne créer le sien à sa première connexion
                              (8 caractères min.).
                            </p>
                            <button
                              type="submit"
                              disabled={memberActionBusy}
                              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#2563EB] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>
                                {memberActionBusy ? 'Ajout…' : 'Autoriser cet e-mail'}
                              </span>
                            </button>
                          </form>

                          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                            <div className="flex items-center justify-between gap-2 rounded-md border border-[#3B82F6]/35 bg-[#1E3A8A]/20 px-2.5 py-2 text-[11px]">
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-white">
                                  {ownerAuth.primaryAdminEmail || ownerAuth.ownerEmail}
                                </p>
                                <p className="text-[10px] text-[#93C5FD]">
                                  Administrateur principal (protégé)
                                </p>
                              </div>
                              <Lock className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                            </div>

                            {ownerAuth.members.length === 0 ? (
                              <p className="py-2 text-center text-[11px] text-[#64748B]">
                                Aucune autre adresse e-mail autorisée.
                              </p>
                            ) : (
                              ownerAuth.members.map((m) => (
                                <div
                                  key={m.email}
                                  className="rounded-md border border-[#232830] bg-[#0D0F12] p-2 space-y-1.5"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="truncate text-[11px] font-semibold text-[#E2E8F0]">
                                        {m.label ? `${m.label} · ` : ''}
                                        {m.email}
                                      </p>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px]">
                                        {m.active ? (
                                          <span className="rounded bg-[#14532D]/50 px-1.5 py-0.5 font-semibold text-[#86EFAC]">
                                            Actif
                                          </span>
                                        ) : (
                                          <span className="rounded bg-[#7F1D1D]/50 px-1.5 py-0.5 font-semibold text-[#FCA5A5]">
                                            Suspendu
                                          </span>
                                        )}
                                        {m.activeSessions > 0 && (
                                          <span className="rounded bg-[#78350F]/60 px-1.5 py-0.5 font-semibold text-[#FCD34D]">
                                            En ligne ({m.activeSessions})
                                          </span>
                                        )}
                                        {!m.hasPassword && (
                                          <span className="rounded bg-[#1E293B] px-1.5 py-0.5 text-[#94A3B8]">
                                            Mot de passe à créer
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={memberActionBusy}
                                      title="Retirer définitivement cet accès"
                                      onClick={async () => {
                                        setMemberActionBusy(true);
                                        const r = await ownerAuth.removeMember(m.email);
                                        setMemberActionBusy(false);
                                        if (r.ok) {
                                          showToast(
                                            `Accès retiré et déconnecté : ${m.email}`,
                                            'success'
                                          );
                                        } else {
                                          showToast(r.error || 'Erreur', 'error');
                                        }
                                      }}
                                      className="shrink-0 rounded p-1 text-[#94A3B8] hover:bg-[#7F1D1D]/40 hover:text-[#FCA5A5]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={memberActionBusy}
                                      onClick={async () => {
                                        setMemberActionBusy(true);
                                        const r = await ownerAuth.disconnectMember(
                                          m.email,
                                          false
                                        );
                                        setMemberActionBusy(false);
                                        if (r.ok) {
                                          showToast(
                                            `Sessions déconnectées : ${m.email}`,
                                            'success'
                                          );
                                        } else {
                                          showToast(r.error || 'Erreur', 'error');
                                        }
                                      }}
                                      className="flex-1 rounded border border-[#D97706]/40 bg-[#78350F]/30 px-2 py-1 text-[10px] font-semibold text-[#FCD34D] hover:bg-[#78350F]/50 disabled:opacity-50"
                                    >
                                      Déconnecter
                                    </button>
                                    <button
                                      type="button"
                                      disabled={memberActionBusy}
                                      onClick={async () => {
                                        setMemberActionBusy(true);
                                        const r = await ownerAuth.setMemberActive(
                                          m.email,
                                          !m.active
                                        );
                                        setMemberActionBusy(false);
                                        if (r.ok) {
                                          showToast(
                                            m.active
                                              ? `Accès suspendu : ${m.email}`
                                              : `Accès réactivé : ${m.email}`,
                                            'success'
                                          );
                                        } else {
                                          showToast(r.error || 'Erreur', 'error');
                                        }
                                      }}
                                      className="flex-1 rounded border border-[#2C333F] bg-[#1A1E24] px-2 py-1 text-[10px] font-medium text-[#E2E8F0] hover:bg-[#232830] disabled:opacity-50"
                                    >
                                      {m.active ? 'Suspendre' : 'Réactiver'}
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3">
                          <div className="max-h-44 space-y-1.5 overflow-y-auto">
                            {ownerAuth.sessions.length === 0 ? (
                              <p className="text-[11px] text-[#94A3B8]">
                                Cet appareil uniquement.
                              </p>
                            ) : (
                              ownerAuth.sessions.map((s) => (
                                <div
                                  key={s.id}
                                  className="flex items-center justify-between gap-2 rounded-md border border-[#232830] bg-[#0D0F12] px-2.5 py-1.5 text-[11px]"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-[#E2E8F0] font-medium">
                                      {s.deviceLabel}
                                    </p>
                                    <p className="truncate text-[10px] text-[#94A3B8]">
                                      {s.email} ·{' '}
                                      <span
                                        className={
                                          s.role === 'owner'
                                            ? 'text-[#60A5FA]'
                                            : 'text-[#86EFAC]'
                                        }
                                      >
                                        {s.role === 'owner' ? 'Admin' : 'Autorisé'}
                                      </span>
                                    </p>
                                  </div>
                                  {s.current ? (
                                    <span className="shrink-0 text-[9px] font-semibold text-[#4ADE80]">
                                      Cet appareil
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const ok =
                                          await ownerAuth.revokeSessionById(s.id);
                                        if (ok) {
                                          showToast(
                                            `Appareil déconnecté : ${s.deviceLabel}`,
                                            'success'
                                          );
                                        }
                                      }}
                                      className="shrink-0 rounded border border-[#7F1D1D]/60 bg-[#450A0A]/50 px-1.5 py-0.5 text-[9px] font-semibold text-[#FCA5A5] hover:bg-[#7F1D1D]/60"
                                    >
                                      Déconnecter
                                    </button>
                                  )}
                                </div>
                              ))
                            )}
                          </div>

                          <div className="mt-3 space-y-1.5 border-t border-[#232830] pt-2.5">
                            <button
                              type="button"
                              disabled={revokingOthers}
                              onClick={async () => {
                                setRevokingOthers(true);
                                const ok =
                                  await ownerAuth.revokeAllOtherDevices();
                                setRevokingOthers(false);
                                if (ok) {
                                  void ownerAuth.refreshSessions();
                                  void ownerAuth.refreshMembers();
                                  showToast(
                                    'Tous les autres téléphones et PC ont été déconnectés',
                                    'success'
                                  );
                                } else {
                                  showToast(
                                    'Impossible de révoquer les autres sessions',
                                    'error'
                                  );
                                }
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#D97706] px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-[#B45309] disabled:opacity-60"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>
                                {revokingOthers
                                  ? 'Déconnexion…'
                                  : 'Déconnecter tous les autres'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowOwnerMenu(false);
                                void ownerAuth.lockNow(true);
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#7F1D1D]/60 bg-[#450A0A]/40 px-2.5 py-1.5 text-[11px] font-medium text-[#FCA5A5] hover:bg-[#7F1D1D]/50"
                            >
                              <Lock className="h-3 w-3" />
                              <span>Tout déconnecter et verrouiller</span>
                            </button>
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setShowOwnerMenu(false);
                          void ownerAuth.lockNow(false);
                        }}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] hover:bg-[#232830]"
                      >
                        <Lock className="h-3 w-3" />
                        <span>Verrouiller cet appareil</span>
                      </button>
                    </>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                        Votre compte est autorisé par l’administrateur principal.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowOwnerMenu(false);
                          void ownerAuth.lockNow(false);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#7F1D1D]/60 bg-[#450A0A]/40 px-2.5 py-2 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#7F1D1D]/50"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>Se déconnecter</span>
                      </button>
                    </div>
                  )}

                  <p className="mt-2 text-[10px] leading-snug text-[#64748B]">
                    La Radio, la TV et la Caméra restent accessibles aux autres
                    téléphones sans accès à la régie.
                  </p>
                </div>
              </>
            )}
          </div>
          <PWAInstallButton />
          <button
            type="button"
            onClick={handleToggleLive}
            className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
              isLive
                ? 'bg-[#E53935] hover:bg-[#DC2626]'
                : connectingDestinations.length > 0
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-[#E53935] hover:bg-[#DC2626]'
            }`}
          >
            {isLive && (
              <span className="h-2 w-2 rounded-full bg-white animate-tally" />
            )}
            <span>
              {isLive
                ? `En direct · ${formatDuration(liveSec)}`
                : connectingDestinations.length > 0
                  ? 'Connexion…'
                  : 'Diffuser'}
            </span>
          </button>
        </div>
      </header>

      {/* MAIN ADAPTIVE WORKSPACE (Supports bottom dock, left/right side dock, and Cinema mode) */}
      {isSideDock ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {layoutConfig.dockPosition === 'left' && (
            <>
              {renderSideDock()}
              <div
                onPointerDown={(e) =>
                  handleDockResizePointerDown(e, 'left', effectiveSideWidth)
                }
                onPointerMove={handleDockResizePointerMove}
                onPointerUp={handleDockResizePointerUp}
                onPointerCancel={handleDockResizePointerUp}
                onDoubleClick={() =>
                  setLayoutConfig((prev) => ({
                    ...prev,
                    autoAdapt: true,
                    dockSideWidthPx: getAutoSideWidth(viewport.width),
                  }))
                }
                className="group relative flex w-2 shrink-0 cursor-col-resize items-center justify-center bg-[#0D0F12] hover:bg-[#3B82F6]/30 transition-colors touch-none"
                title="Glisser pour redimensionner le panneau · Double-clic : taille auto"
              >
                <div className="h-10 w-0.5 rounded-full bg-[#2C333F] group-hover:bg-[#60A5FA]" />
              </div>
            </>
          )}
          {renderMainViewport()}
          {layoutConfig.dockPosition === 'right' && (
            <>
              <div
                onPointerDown={(e) =>
                  handleDockResizePointerDown(e, 'right', effectiveSideWidth)
                }
                onPointerMove={handleDockResizePointerMove}
                onPointerUp={handleDockResizePointerUp}
                onPointerCancel={handleDockResizePointerUp}
                onDoubleClick={() =>
                  setLayoutConfig((prev) => ({
                    ...prev,
                    autoAdapt: true,
                    dockSideWidthPx: getAutoSideWidth(viewport.width),
                  }))
                }
                className="group relative flex w-2 shrink-0 cursor-col-resize items-center justify-center bg-[#0D0F12] hover:bg-[#3B82F6]/30 transition-colors touch-none"
                title="Glisser pour redimensionner le panneau · Double-clic : taille auto"
              >
                <div className="h-10 w-0.5 rounded-full bg-[#2C333F] group-hover:bg-[#60A5FA]" />
              </div>
              {renderSideDock()}
            </>
          )}
        </div>
      ) : (
        renderMainViewport()
      )}

      {/* BOTTOM SCREEN & CAMERA INPUT THUMBNAIL STRIP — Large clear cards to click straight to Aperçu */}
      <div className="flex shrink-0 items-center gap-2.5 border-t border-[#232830] bg-[#0F1216] px-2.5 py-2 sm:px-4">
        <div className="hidden sm:flex flex-col items-start gap-1 shrink-0 pr-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
            Entrées &amp; Écrans
          </span>
          <button
            type="button"
            onClick={() => {
              setBottomStripLarge((v) => {
                const next = !v;
                try {
                  localStorage.setItem('jtstudio-bottom-strip-large', next ? '1' : '0');
                } catch {
                  // ignore
                }
                return next;
              });
            }}
            className="rounded border border-[#2C333F] bg-[#181C22] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white transition-colors"
            title="Agrandir ou réduire la taille des miniatures"
          >
            {bottomStripLarge ? 'Taille normale' : 'Agrandir +'}
          </button>
        </div>
        <div className="flex flex-1 items-center gap-2.5 overflow-x-auto pb-0.5">
          {scenes.map((sc) => {
            const isPrev = sc.id === previewSceneId;
            const isProg = sc.id === programScene.id;
            const visibleLink = [...sc.sources]
              .reverse()
              .find((s) => s.visible && s.type === 'streamLink' && s.streamUrl);
            const parsedLink = visibleLink?.streamUrl
              ? parseStreamLink(visibleLink.streamUrl)
              : null;
            const ytThumb = parsedLink?.videoId
              ? `https://img.youtube.com/vi/${parsedLink.videoId}/hqdefault.jpg`
              : null;
            const bgImgSrc = sc.sources.find(
              (s) => s.visible && s.type === 'image' && s.imageUrl
            );
            const bgColorSrc = sc.sources.find(
              (s) => s.visible && s.type === 'color' && s.color
            );
            const textSrc = sc.sources.find(
              (s) => s.visible && s.type === 'text' && s.text?.trim()
            );
            const camCount = sc.sources.filter(
              (s) =>
                s.visible &&
                (s.type === 'camera' ||
                  s.type === 'screen' ||
                  s.type === 'phoneCam' ||
                  s.type === 'video' ||
                  s.type === 'streamLink')
            ).length;
            const audioOn = sc.sources.some(
              (s) =>
                s.visible &&
                (s.type === 'video' ||
                  s.type === 'audio' ||
                  s.type === 'streamLink') &&
                !s.mediaMuted
            );
            const cardBackground = ytThumb
              ? `url(${ytThumb}) center/cover no-repeat`
              : bgImgSrc?.imageUrl
                ? `url(${bgImgSrc.imageUrl}) center/cover no-repeat`
                : bgColorSrc?.color ||
                  (parsedLink?.kind === 'youtube'
                    ? 'linear-gradient(135deg,#7F1D1D 0%,#18181B 100%)'
                    : parsedLink?.kind === 'twitch'
                      ? 'linear-gradient(135deg,#581C87 0%,#0F172A 100%)'
                      : 'linear-gradient(135deg,#1E293B 0%,#0F172A 100%)');
            return (
              <div
                key={sc.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectScene(sc.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectScene(sc.id);
                  }
                }}
                className={`group relative flex shrink-0 cursor-pointer flex-col justify-between overflow-hidden rounded-lg border-2 text-left transition-all shadow-md ${
                  bottomStripLarge
                    ? 'h-28 w-52 sm:h-32 sm:w-56'
                    : 'h-20 w-36 sm:h-24 sm:w-44'
                } ${
                  isProg
                    ? 'border-[#E53935] ring-2 ring-[#E53935]/40'
                    : isPrev
                      ? 'border-[#3B82F6] ring-2 ring-[#3B82F6]/40'
                      : 'border-[#2B313C] hover:border-[#60A5FA]'
                }`}
                style={{ background: cardBackground }}
                title={`Envoyer « ${sc.name} » en aperçu`}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/35" />
                <div className="relative z-10 flex items-center justify-between gap-1 px-1.5 pt-1.5">
                  {isProg || isPrev ? (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide leading-none text-white shadow ${
                        isProg ? 'bg-[#E53935]' : 'bg-[#3B82F6]'
                      }`}
                    >
                      {isProg ? 'DIRECT' : 'APERÇU'}
                    </span>
                  ) : (
                    <span className="truncate rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-medium text-[#CBD5E1]">
                      {parsedLink
                        ? parsedLink.providerLabel
                        : camCount > 0
                          ? `${camCount} source${camCount > 1 ? 's' : ''}`
                          : 'Scène'}
                    </span>
                  )}
                  <div className="flex items-center gap-1">
                    {audioOn && (
                      <span
                        className="rounded bg-emerald-500/90 px-1 py-0.5 text-[8px] font-bold text-black leading-none"
                        title="Audio actif"
                      >
                        SON
                      </span>
                    )}
                    {!isProg && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerTransition(sc);
                        }}
                        className="inline-flex items-center gap-0.5 rounded bg-[#E53935]/90 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white shadow transition hover:bg-[#EF4444]"
                        title={`Envoyer « ${sc.name} » directement en Direct`}
                      >
                        <Play className="h-2 w-2 fill-current" />
                        <span>Direct</span>
                      </button>
                    )}
                  </div>
                </div>
                {!ytThumb && !bgImgSrc && textSrc?.text && (
                  <div className="relative z-10 px-2 text-center">
                    <span className="line-clamp-2 text-[9px] font-medium text-white/85 drop-shadow">
                      {textSrc.text.trim()}
                    </span>
                  </div>
                )}
                <div className="relative z-10 flex items-center justify-between gap-1.5 px-2 pb-1.5">
                  <span
                    className={`truncate font-semibold text-white drop-shadow ${
                      bottomStripLarge ? 'text-xs' : 'text-[11px]'
                    }`}
                  >
                    {sc.name}
                  </span>
                </div>
              </div>
            );
          })}

          {followedChannels.length > 0 && (
            <div
              className="mx-0.5 h-14 w-px shrink-0 bg-[#2C333F]"
              aria-hidden="true"
            />
          )}

          {followedChannels.map((ch) => {
            const parsedCh = parseStreamLink(ch.url);
            const chNorm = normalizeStreamUrl(ch.url);
            const chOnLive = programScene.sources.some(
              (s) =>
                s.visible &&
                s.type === 'streamLink' &&
                normalizeStreamUrl(s.streamUrl) === chNorm
            );
            const chOnPreview = previewScene.sources.some(
              (s) =>
                s.visible &&
                s.type === 'streamLink' &&
                normalizeStreamUrl(s.streamUrl) === chNorm
            );
            const chThumb = parsedCh?.videoId
              ? `https://img.youtube.com/vi/${parsedCh.videoId}/hqdefault.jpg`
              : null;
            const chBackground = chThumb
              ? `url(${chThumb}) center/cover no-repeat`
              : parsedCh?.kind === 'youtube'
                ? 'linear-gradient(135deg,#991B1B 0%,#111827 100%)'
                : parsedCh?.kind === 'twitch'
                  ? 'linear-gradient(135deg,#6B21A8 0%,#111827 100%)'
                  : parsedCh?.kind === 'kick'
                    ? 'linear-gradient(135deg,#065F46 0%,#111827 100%)'
                    : parsedCh?.kind === 'facebook'
                      ? 'linear-gradient(135deg,#1D4ED8 0%,#111827 100%)'
                      : 'linear-gradient(135deg,#0F172A 0%,#1E293B 100%)';

            return (
              <div
                key={`strip-ch-${ch.id}`}
                role="button"
                tabIndex={0}
                onClick={() => handleSendChannelToStudio(ch, false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSendChannelToStudio(ch, false);
                  }
                }}
                className={`group relative flex shrink-0 cursor-pointer flex-col justify-between overflow-hidden rounded-lg border-2 text-left transition-all shadow-md ${
                  bottomStripLarge
                    ? 'h-28 w-52 sm:h-32 sm:w-56'
                    : 'h-20 w-36 sm:h-24 sm:w-44'
                } ${
                  chOnLive
                    ? 'border-[#E53935] ring-2 ring-[#E53935]/40'
                    : chOnPreview
                      ? 'border-[#3B82F6] ring-2 ring-[#3B82F6]/40'
                      : 'border-[#2B313C] hover:border-[#60A5FA]'
                }`}
                style={{ background: chBackground }}
                title={`Charger « ${ch.name} » dans Sources et Aperçu`}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/35" />
                <div className="relative z-10 flex items-center justify-between gap-1 px-1.5 pt-1.5">
                  <span
                    className={`truncate rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide leading-none text-white shadow ${
                      chOnLive
                        ? 'bg-[#E53935]'
                        : chOnPreview
                          ? 'bg-[#3B82F6]'
                          : 'bg-black/65 text-[#E2E8F0]'
                    }`}
                  >
                    {chOnLive
                      ? 'DIRECT'
                      : chOnPreview
                        ? 'APERÇU'
                        : parsedCh?.providerLabel || 'Chaîne'}
                  </span>
                  {!chOnLive && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSendChannelToStudio(ch, true);
                      }}
                      className="inline-flex items-center gap-0.5 rounded bg-[#E53935]/90 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white shadow transition hover:bg-[#EF4444]"
                      title={`Diffuser « ${ch.name} » immédiatement en Direct`}
                    >
                      <Play className="h-2 w-2 fill-current" />
                      <span>Direct</span>
                    </button>
                  )}
                </div>
                {!chThumb && (
                  <div className="relative z-10 flex items-center justify-center">
                    <Tv className="h-5 w-5 text-white/55" />
                  </div>
                )}
                <div className="relative z-10 flex items-center justify-between gap-1.5 px-2 pb-1.5">
                  <span
                    className={`truncate font-semibold text-white drop-shadow ${
                      bottomStripLarge ? 'text-xs' : 'text-[11px]'
                    }`}
                  >
                    {ch.name}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setShowQuickLyricsBar((v) => !v)}
          className={`flex h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
            showQuickLyricsBar
              ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD]'
              : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
          }`}
          title="Saisir directement les paroles en bas de l’écran"
        >
          <FileText className="h-4 w-4" />
          <span className="hidden sm:inline">Paroles</span>
        </button>
      </div>

      {/* QUICK DIRECT LYRICS BAR — Type/paste lyrics and project straight to bottom of screen */}
      {showQuickLyricsBar && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[#232830] bg-[#131720] px-3 py-2 sm:px-4">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#93C5FD] shrink-0">
            <Music className="h-3.5 w-3.5" />
            <span>Paroles directes</span>
          </div>
          <textarea
            value={quickLyricsDraft}
            onChange={(e) => {
              setQuickLyricsDraft(e.target.value);
              setQuickLyricsIndex(0);
            }}
            rows={1}
            placeholder="Collez ou saisissez vos paroles (une ligne = un affichage en bas)…"
            className="min-w-[200px] flex-1 resize-y rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 py-1.5 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
          />
          {quickLyricsLines.length > 0 && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleProjectQuickLyrics(true, quickLyricsIndex - 1)}
                disabled={quickLyricsIndex <= 0}
                className="flex h-8 w-8 items-center justify-center rounded border border-[#2C333F] bg-[#181C22] text-white disabled:opacity-40 hover:bg-[#232830]"
                aria-label="Ligne précédente"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[44px] text-center font-mono text-[11px] text-[#CBD5E1]">
                {quickLyricsIndex + 1}/{quickLyricsLines.length}
              </span>
              <button
                type="button"
                onClick={() => handleProjectQuickLyrics(true, quickLyricsIndex + 1)}
                disabled={quickLyricsIndex >= quickLyricsLines.length - 1}
                className="flex h-8 w-8 items-center justify-center rounded border border-[#2C333F] bg-[#181C22] text-white disabled:opacity-40 hover:bg-[#232830]"
                aria-label="Ligne suivante"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => handleProjectQuickLyrics(false)}
            className="h-8 rounded-md border border-[#3B82F6]/60 bg-[#3B82F6]/15 px-3 text-[11px] font-semibold text-[#93C5FD] hover:bg-[#3B82F6]/25 whitespace-nowrap"
          >
            Aperçu bas
          </button>
          <button
            type="button"
            onClick={() => handleProjectQuickLyrics(true)}
            className="h-8 rounded-md bg-[#E53935] px-3 text-[11px] font-semibold text-white hover:bg-[#DC2626] whitespace-nowrap"
          >
            Projeter Direct
          </button>
          <button
            type="button"
            onClick={() => {
              setLiveScripture(null);
              setPreviewScripture(null);
            }}
            className="h-8 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 text-[11px] text-[#94A3B8] hover:text-white whitespace-nowrap"
          >
            Masquer
          </button>
          <button
            type="button"
            onClick={() => setShowQuickLyricsBar(false)}
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            aria-label="Fermer les paroles directes"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* DEDICATED 4-BUTTON BROADCAST DECK (toggleable via Disposition) */}
      {layoutConfig.showBroadcastDeck && (
      <div className="grid shrink-0 grid-cols-4 gap-1.5 border-t border-[#232830] bg-[#13161B] px-2.5 py-2 sm:px-4 lg:flex lg:items-center lg:justify-center lg:gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (!isRecording) handleToggleRecording();
          }}
          className={`flex min-h-[40px] lg:min-h-[36px] lg:min-w-[146px] items-center justify-center gap-1.5 rounded-md border px-2 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
            isRecording
              ? 'border-[#E53935] bg-[#E53935]/20 text-[#FCA5A5]'
              : 'border-[#2C333F] bg-[#1A1E24] text-[#F1F5F9] hover:border-[#E53935]/70 hover:bg-[#232830]'
          }`}
        >
          <Disc
            className={`h-3.5 w-3.5 shrink-0 ${isRecording ? 'text-[#E53935] animate-tally' : 'text-[#F87171]'}`}
          />
          {isRecording ? (
            <span className="font-mono tabular-nums">{formatDuration(recSec)}</span>
          ) : (
            <>
              <span className="sm:hidden">REC</span>
              <span className="hidden sm:inline">Enregistrer</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleStartAllDestinations}
          className={`flex min-h-[40px] lg:min-h-[36px] lg:min-w-[164px] items-center justify-center gap-1.5 rounded-md border px-2 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
            isLive
              ? 'border-[#E53935] bg-[#E53935] text-white'
              : connectingDestinations.length > 0
                ? 'border-amber-500 bg-amber-600 text-white'
                : 'border-[#E53935]/70 bg-[#E53935]/90 text-white hover:bg-[#DC2626]'
          }`}
        >
          <Radio className={`h-3.5 w-3.5 shrink-0 ${isLive ? 'animate-tally' : ''}`} />
          {isLive ? (
            <span className="font-mono tabular-nums">
              {formatDuration(liveSec)} ({liveDestinations.length})
            </span>
          ) : connectingDestinations.length > 0 ? (
            <span>Connexion…</span>
          ) : (
            <>
              <span className="sm:hidden">Direct</span>
              <span className="hidden sm:inline">Tout lancer</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleStopAll}
          disabled={
            !isLive && connectingDestinations.length === 0 && !isRecording
          }
          className="flex min-h-[40px] lg:min-h-[36px] lg:min-w-[132px] items-center justify-center gap-1.5 rounded-md border border-[#E53935]/50 bg-[#1F1214] px-2 text-[11px] sm:text-xs font-semibold text-[#FCA5A5] transition-colors hover:bg-[#E53935] hover:text-white disabled:cursor-not-allowed disabled:border-[#262B34] disabled:bg-[#171B21] disabled:text-[#64748B] whitespace-nowrap"
        >
          <Square className="h-3 w-3 shrink-0 fill-current" />
          <span>Stopper</span>
        </button>

        <button
          type="button"
          onClick={() => triggerTransition()}
          className={`flex min-h-[40px] lg:min-h-[36px] lg:min-w-[144px] items-center justify-center gap-1.5 rounded-md px-2 text-[11px] sm:text-xs font-semibold text-white transition-colors whitespace-nowrap ${
            hasPendingPreview
              ? 'bg-[#2563EB] ring-2 ring-amber-400/90 hover:bg-[#1D4ED8]'
              : 'bg-[#3B82F6] hover:bg-[#2563EB]'
          }`}
          title={
            hasPendingPreview
              ? 'Des éléments sont prêts en aperçu — cliquez pour passer en direct'
              : 'Envoyer l’aperçu en direct'
          }
        >
          {hasPendingPreview && (
            <span className="h-2 w-2 rounded-full bg-amber-300 animate-pulse shrink-0" />
          )}
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          <span>Transition</span>
        </button>
      </div>
      )}

      {/* QUICK CAPTURE & FORMAT TOOLBAR (toggleable via Disposition) */}
      {layoutConfig.showToolbar && (
      <div className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-t border-[#232830] bg-[#111419] px-3 py-1.5 sm:px-4">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleToggleCamera()}
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              cameraActive
                ? 'border-[#16A34A]/50 bg-[#16A34A]/15 text-[#4ADE80]'
                : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
            }`}
          >
            {cameraActive ? (
              <Camera className="h-3.5 w-3.5" />
            ) : (
              <CameraOff className="h-3.5 w-3.5" />
            )}
            <span>Caméra</span>
          </button>

          <button
            type="button"
            onClick={handleFlipCamera}
            className="flex min-h-[36px] lg:min-h-[28px] items-center gap-1 rounded-md border border-[#262B34] bg-[#181C22] px-2.5 text-xs font-medium text-[#CBD5E1] hover:text-white whitespace-nowrap shrink-0"
            title="Basculer caméra avant / arrière"
          >
            <RefreshCw className="h-3 w-3" />
            <span className="hidden sm:inline">
              {cameraFacing === 'user' ? 'Avant' : 'Arrière'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleScreen()}
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              screenActive
                ? 'border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#93C5FD]'
                : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
            }`}
          >
            {screenActive ? (
              <Monitor className="h-3.5 w-3.5" />
            ) : (
              <MonitorOff className="h-3.5 w-3.5" />
            )}
            <span>Écran</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDevices(true)}
            className="flex min-h-[36px] lg:min-h-[28px] items-center gap-1 rounded-md border border-[#262B34] bg-[#181C22] px-2.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white whitespace-nowrap shrink-0"
            title="Ajouter des webcams, cartes de capture et microphones"
          >
            <Plus className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span className="hidden sm:inline">Périphériques</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCameraHub(true)}
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              phoneCameras.some((c) => c.tally === 'live' || c.onAir)
                ? 'border-[#22C55E]/60 bg-[#16A34A]/20 text-[#86EFAC]'
                : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
            }`}
            title="Connecter d’autres téléphones comme caméras sans fil"
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Caméras mobile</span>
            {phoneCameras.length > 0 && (
              <span className="font-mono text-[10px]">({phoneCameras.length})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowBible(true)}
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              liveScripture || bibleVoiceListening
                ? 'border-[#22C55E]/60 bg-[#16A34A]/20 text-[#86EFAC]'
                : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
            }`}
            title="Bible, Cantiques, Brochures (Fr. Branham) & Lettres circulaires (Fr. Frank) + 25 fonds"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Bible</span>
          </button>

          <button
            type="button"
            onClick={() => setShowWorshipPresets(true)}
            className="flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border border-[#262B34] bg-[#181C22] px-2.5 text-xs font-medium text-amber-300 hover:border-amber-400/60 hover:text-white whitespace-nowrap shrink-0"
            title="10 préréglages audio et vidéo pour les cultes"
          >
            <Palette className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Préréglages</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPreLiveMonitor(true)}
            className="flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border border-[#262B34] bg-[#181C22] px-2.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white whitespace-nowrap shrink-0"
            title="Auditionner l’image et le son avant le direct ou l’enregistrement"
          >
            <Headphones className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span className="hidden xl:inline">Retour Test</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setScheduleInitialTab('program');
              setShowSchedule(true);
            }}
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              scheduleAutomationEnabled
                ? 'border-[#22C55E]/60 bg-[#16A34A]/20 text-[#86EFAC]'
                : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
            }`}
            title="Programmation 24h/24 sur 7 jours et versets bibliques du jour"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Prog. 24/7</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRadio(true)}
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              radioOnAir
                ? 'border-[#EC4899]/70 bg-[#EC4899]/20 text-[#F9A8D4]'
                : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
            }`}
            title="Radio web en ligne 24h/24"
          >
            <Radio className={`h-3.5 w-3.5 ${radioOnAir ? 'animate-pulse text-[#EC4899]' : ''}`} />
            <span className="hidden xl:inline">{radioOnAir ? 'Radio ON' : 'Radio'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTvChannel(true)}
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              tvOnAir
                ? 'border-[#3B82F6]/80 bg-[#2563EB]/25 text-[#93C5FD]'
                : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
            }`}
            title="Chaîne TV en ligne 24h/24"
          >
            <Tv className={`h-3.5 w-3.5 ${tvOnAir ? 'animate-pulse text-[#60A5FA]' : ''}`} />
            <span className="hidden xl:inline">{tvOnAir ? 'TV ON' : 'TV 24/7'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowConference(true)}
            className="flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border border-[#262B34] bg-[#181C22] px-2.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white whitespace-nowrap shrink-0"
            title="Visioconférence jusqu’à 100 personnes avec projection d’écran"
          >
            <Video className="h-3.5 w-3.5 text-[#818CF8]" />
            <span className="hidden xl:inline">Visio 100</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleMic()}
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              micActive
                ? 'border-[#16A34A]/50 bg-[#16A34A]/15 text-[#4ADE80]'
                : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:text-white'
            }`}
          >
            {micActive ? (
              <Mic className="h-3.5 w-3.5" />
            ) : (
              <MicOff className="h-3.5 w-3.5" />
            )}
            <span>Micro</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                studioMode: !prev.studioMode,
              }))
            }
            className={`flex min-h-[36px] lg:min-h-[28px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              settings.studioMode
                ? 'border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#93C5FD]'
                : 'border-[#262B34] bg-[#181C22] text-[#94A3B8] hover:text-white'
            }`}
            title="Afficher les deux écrans (Aperçu / Direct)"
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Studio</span>
          </button>

          <div className="flex items-center gap-1 rounded-md border border-[#262B34] bg-[#181C22] px-1.5 min-h-[36px] lg:min-h-[28px] shrink-0">
            {settings.aspectRatio === '9:16' ||
            settings.aspectRatio === '4:5' ? (
              <RectangleVertical className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
            ) : (
              <RectangleHorizontal className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
            )}
            <select
              value={settings.aspectRatio}
              onChange={(e) => {
                const next = e.target.value as AspectRatioMode;
                setSettings((prev) => ({ ...prev, aspectRatio: next }));
                showToast(
                  `Format : ${next} — cliquez sur « Adapter » pour ajuster les sources.`
                );
              }}
              aria-label="Format de sortie"
              className="bg-transparent font-mono text-[11px] font-medium text-[#CBD5E1] outline-none cursor-pointer"
            >
              {ASPECT_RATIO_OPTIONS.map((opt) => (
                <option
                  key={opt.id}
                  value={opt.id}
                  className="bg-[#13161B] text-white"
                >
                  {opt.short}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => handleFitSceneToFormat()}
            className="flex min-h-[36px] lg:min-h-[28px] items-center gap-1 rounded-md border border-[#262B34] bg-[#181C22] px-2 text-[11px] font-medium text-[#93C5FD] hover:border-[#3B82F6]/60 hover:text-white whitespace-nowrap shrink-0"
            title={`Adapter toutes les sources au format ${settings.aspectRatio}`}
          >
            <Maximize2 className="h-3 w-3" />
            <span>Adapter</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="flex min-h-[36px] lg:min-h-[28px] items-center gap-1 rounded-md border border-[#262B34] bg-[#181C22] px-2 font-mono text-[11px] font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white whitespace-nowrap shrink-0"
            title="Modifier le format de sortie, la résolution et les réglages du flux"
          >
            <span>
              {settings.resolution} · {settings.fps}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({ ...prev, showGuides: !prev.showGuides }))
            }
            className={`hidden sm:flex min-h-[28px] items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              settings.showGuides
                ? 'border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#93C5FD]'
                : 'border-[#262B34] bg-[#181C22] text-[#94A3B8] hover:text-white'
            }`}
            title="Guides de cadrage"
          >
            <Grid className="h-3 w-3" />
            <span>Guides</span>
          </button>

          <div className="hidden md:flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#64748B] pl-1">
            <span>{measuredFps} IPS</span>
            {isRecording && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#F87171]">
                  REC {formatDuration(recSec)}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
      )}

      {/* DESKTOP BOTTOM DOCK CONSOLE — Fully resizable, reorderable, and customizable */}
      {isDesktopLayout && !isSideDock && layoutConfig.showDock && (
        <>
          <div
            onPointerDown={(e) =>
              handleDockResizePointerDown(e, 'bottom', effectiveDockHeight)
            }
            onPointerMove={handleDockResizePointerMove}
            onPointerUp={handleDockResizePointerUp}
            onPointerCancel={handleDockResizePointerUp}
            onDoubleClick={() =>
              setLayoutConfig((prev) => ({
                ...prev,
                autoAdapt: true,
                dockHeightPx: getAutoDockHeight(viewport.height),
              }))
            }
            className="group relative flex h-2 shrink-0 cursor-row-resize items-center justify-center border-t border-[#232830] bg-[#0F1216] hover:bg-[#3B82F6]/30 transition-colors touch-none"
            title="Glisser pour ajuster la hauteur des panneaux · Double-clic : hauteur auto"
          >
            <div className="h-0.5 w-14 rounded-full bg-[#334155] group-hover:bg-[#60A5FA]" />
          </div>
          <section
            ref={dockRowRef}
            style={{ height: `${effectiveDockHeight}px` }}
            className="flex shrink-0 items-stretch overflow-hidden bg-[#13161B]"
          >
            {visiblePanelIds.map((panelId, idx) => {
              const weight = layoutConfig.panelWeights[panelId];
              const nextId = visiblePanelIds[idx + 1];
              return (
                <React.Fragment key={panelId}>
                  <div
                    style={{ flex: `${weight} 1 0%` }}
                    className="min-h-0 min-w-[150px] overflow-hidden"
                    aria-label={PANEL_META[panelId].label}
                  >
                    {renderDockPanelById(panelId)}
                  </div>
                  {nextId && (
                    <div
                      onPointerDown={(e) =>
                        handlePanelSplitPointerDown(e, panelId, nextId)
                      }
                      onPointerMove={handlePanelSplitPointerMove}
                      onPointerUp={handlePanelSplitPointerUp}
                      onPointerCancel={handlePanelSplitPointerUp}
                      onDoubleClick={() =>
                        setLayoutConfig((prev) => ({
                          ...prev,
                          panelWeights: { ...DEFAULT_LAYOUT_CONFIG.panelWeights },
                        }))
                      }
                      className="group relative flex w-1.5 shrink-0 cursor-col-resize items-center justify-center bg-[#1B2028] hover:bg-[#3B82F6]/40 transition-colors touch-none"
                      title="Glisser pour redimensionner les panneaux · Double-clic : réinitialiser"
                    >
                      <div className="h-8 w-px bg-[#2C333F] group-hover:bg-[#60A5FA]" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </section>
        </>
      )}

      {/* MOBILE / TABLET SCROLLABLE ACTIVE PANEL */}
      <section className="flex-1 min-h-0 overflow-y-auto border-t border-[#232830] bg-[#13161B] lg:hidden">
        {mobileTab === 'scenes' && renderScenesPanel()}
        {mobileTab === 'sources' && renderSourcesPanel()}
        {mobileTab === 'audio' && renderAudioPanel()}
        {mobileTab === 'streams' && (
          <div className="p-3">{renderStreamsSummaryMobile()}</div>
        )}
        {mobileTab === 'controls' && renderControlsPanel()}
      </section>

      {/* OBS-style Compact Status Bar (CPU/GPU, Auto-save + Undo/Redo, Scene Lock, Virtual Sets, Projector) */}
      <footer className="hidden sm:flex h-7 shrink-0 items-center justify-between gap-2 border-t border-[#232830] bg-[#0D0F12] px-3 text-[11px] text-[#94A3B8]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setShowPerformance(true)}
            className="flex items-center gap-2 font-mono tabular-nums hover:text-white transition-colors whitespace-nowrap"
            title="Voir l’utilisation processeur/GPU et configurer les limites"
          >
            <Activity
              className={`h-3 w-3 ${
                perfStats.cpuPct >= 80 || perfStats.gpuPct >= 80
                  ? 'text-[#F87171]'
                  : perfStats.cpuPct >= 55 || perfStats.gpuPct >= 55
                    ? 'text-amber-400'
                    : 'text-[#4ADE80]'
              }`}
            />
            <span>CPU {perfStats.cpuPct}%</span>
            <span className="text-[#475569]">·</span>
            <span>GPU~ {perfStats.gpuPct}%</span>
            <span className="text-[#475569]">·</span>
            <span>{measuredFps} IPS</span>
            <span className="hidden lg:inline text-[#475569]">·</span>
            <span className="hidden lg:inline">{perfStats.renderMs.toFixed(1)} ms</span>
            {settings.performanceLimits?.ecoMode && (
              <span className="rounded bg-[#16A34A]/20 px-1 text-[9px] font-semibold text-[#4ADE80]">
                Éco
              </span>
            )}
          </button>

          <span className="hidden md:inline text-[#262B34]">|</span>

          <div className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className="flex h-5 items-center gap-1 rounded px-1.5 text-[10px] hover:bg-[#1A1E24] hover:text-white disabled:opacity-35"
              title="Revenir à la configuration précédente (Ctrl+Z)"
            >
              <Undo2 className="h-3 w-3" />
              <span>Retour</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              className="flex h-5 items-center gap-1 rounded px-1.5 text-[10px] hover:bg-[#1A1E24] hover:text-white disabled:opacity-35"
              title="Rétablir (Ctrl+Y)"
            >
              <Redo2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              className="flex h-5 items-center gap-1 rounded px-1.5 font-mono text-[10px] tabular-nums hover:bg-[#1A1E24] hover:text-white whitespace-nowrap"
              title="Ouvrir l’historique de sauvegarde automatique"
            >
              <History className="h-3 w-3 text-[#60A5FA]" />
              <span>
                {lastAutoSavedAt
                  ? `Sauvé ${formatSavedTime(lastAutoSavedAt)}`
                  : 'Auto-sauve'}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowVirtualSets(true)}
            className="hidden lg:flex h-5 items-center gap-1 rounded px-1.5 text-[10px] hover:bg-[#1A1E24] hover:text-white whitespace-nowrap"
          >
            <MonitorPlay className="h-3 w-3 text-[#60A5FA]" />
            <span>Plateaux</span>
          </button>
          <button
            type="button"
            onClick={() => setShowProjector(true)}
            className={`flex h-5 items-center gap-1 rounded px-1.5 text-[10px] hover:bg-[#1A1E24] whitespace-nowrap ${
              projectorConfig.active ? 'text-[#4ADE80]' : 'hover:text-white'
            }`}
          >
            <Tv className="h-3 w-3" />
            <span>
              {projectorConfig.active
                ? `Projection${projectorViewers > 0 ? ` (${projectorViewers})` : ''}`
                : 'Projecteur'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowCameraReturn(true)}
            className={`flex h-5 items-center gap-1 rounded px-1.5 text-[10px] hover:bg-[#1A1E24] whitespace-nowrap ${
              cameraReturnConfig.active ? 'text-[#4ADE80]' : 'hover:text-white'
            }`}
            title="Ouvrir l’écran de retour de toutes les caméras"
          >
            <Grid className="h-3 w-3" />
            <span>
              {cameraReturnConfig.active
                ? `Retour Cam.${camReturnViewers > 0 ? ` (${camReturnViewers})` : ''}`
                : 'Retour Cam.'}
            </span>
          </button>
        </div>
      </footer>

      {/* MOBILE BOTTOM TAB BAR (Thumb Zone Ergonomics, >= 44px targets) */}
      <nav
        className="pb-safe grid h-16 shrink-0 grid-cols-5 items-center border-t border-[#232830] bg-[#13161B]/95 backdrop-blur-md lg:hidden"
        aria-label="Navigation principale du studio"
      >
        {(
          [
            { id: 'scenes', label: 'Scènes', icon: Layers },
            { id: 'sources', label: 'Sources', icon: Monitor },
            { id: 'audio', label: 'Audio', icon: SlidersHorizontal },
            { id: 'streams', label: 'Flux', icon: Radio },
            { id: 'controls', label: 'Contrôles', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#60A5FA]' : 'text-[#94A3B8]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-medium tracking-tight">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* MODALS */}
      {activeFilterChannel && (
        <AudioFiltersModal
          channel={activeFilterChannel}
          audioEngine={audioEngineRef.current!}
          isMicActive={micActive}
          onActivateMic={() => void handleToggleMic()}
          onChangeFilters={(filters) =>
            handleChangeFilters(activeFilterChannel.id, filters)
          }
          onClose={() => setActiveFilterChannelId(null)}
        />
      )}

      {showDestinations && (
        <DestinationsModal
          destinations={destinations}
          relayWsUrl={settings.relayWsUrl}
          onChangeRelayUrl={(relayWsUrl) =>
            setSettings((prev) => ({ ...prev, relayWsUrl }))
          }
          onUpdateDestination={handleUpdateDestination}
          onStartDestination={handleStartDestination}
          onStopDestination={handleStopDestination}
          onStartAll={handleStartAllDestinations}
          onStopAll={handleStopAllDestinations}
          onAddCustom={handleAddCustomDestination}
          onDeleteDestination={(id) => {
            stopDestinationInternal(id);
            setDestinations((prev) => prev.filter((d) => d.id !== id));
          }}
          externalStreamTitle={programStreamOverlayRef.current?.title || null}
          tabCaptureActive={liveTabCaptureActive}
          onToggleTabCapture={() => void handleToggleTabCaptureForLive()}
          onClose={() => setShowDestinations(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onUpdate={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
          onFitSceneToFormat={() => handleFitSceneToFormat()}
          onOpenLicense={() => {
            setShowSettings(false);
            setShowLicense(true);
          }}
          onOpenFeedback={() => {
            setShowSettings(false);
            setShowFeedback(true);
          }}
          onOpenProject={() => {
            setShowSettings(false);
            setShowProject(true);
          }}
          onOpenLayout={() => {
            setShowSettings(false);
            setShowLayout(true);
          }}
          onOpenPerformance={() => {
            setShowSettings(false);
            setShowPerformance(true);
          }}
          onOpenHistory={() => {
            setShowSettings(false);
            setShowHistory(true);
          }}
          tvRoomId={effectiveTvRoomId}
          defaultTvRoomId={duplexRoomId}
          tvOnAir={tvOnAir}
          tvWsStatus={tvWsStatus}
          tvBroadcastMode={tvBroadcastMode}
          tvBitrateKbps={tvBitrateKbps}
          tvViewers={tvViewers}
          tvFramesPerSec={tvFramesPerSec}
          tvCaptureError={tvCaptureError}
          tvAudioToRadio={tvAudioToRadio}
          onUpdateTvStreamId={handleUpdateTvStreamId}
          onUpdateTvChannel={handleUpdateTvChannel}
          onChangeTvMode={handleChangeTvMode}
          onStartTvProgram={() => handleStartTvChannel('program')}
          onStopTv={() => handleStopTvChannel(false)}
          onToggleTvAudioToRadio={handleToggleTvAudioToRadio}
          onOpenTvModal={() => setShowTvChannel(true)}
          onResetStudio={handleResetStudio}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showLayout && (
        <LayoutPanelModal
          config={layoutConfig}
          viewport={viewport}
          onChange={setLayoutConfig}
          onReset={() => {
            setLayoutConfig(DEFAULT_LAYOUT_CONFIG);
            showToast('Disposition réinitialisée (auto écran)', 'info');
          }}
          onClose={() => setShowLayout(false)}
        />
      )}

      {showProject && (
        <ProjectModal
          currentProjectName={projectName}
          onChangeProjectName={(nextName) => {
            setProjectName(nextName);
            try {
              localStorage.setItem('castflow-project-name', nextName);
            } catch {
              // ignore
            }
          }}
          scenes={scenes}
          audioChannels={audioChannels}
          destinations={destinations}
          settings={settings}
          hymns={hymns}
          followedChannels={followedChannels}
          onLoadProject={handleLoadProject}
          onClose={() => setShowProject(false)}
        />
      )}

      {showLiveChat && (
        <LiveChatModal
          roomId={duplexRoomId}
          radioRoomId={effectiveRadioRoomId}
          connected={chatConnected}
          messages={chatMessages}
          initialTab={liveChatInitialTab}
          onSendManualMessage={handleSendManualChatMessage}
          onStageMessageToPreview={handleStageChatMessageToPreview}
          onToggleRead={(id) =>
            setChatMessages((prev) =>
              prev.map((m) => (m.id === id ? { ...m, read: !m.read } : m))
            )
          }
          onTogglePin={(id) =>
            setChatMessages((prev) =>
              prev.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : m))
            )
          }
          onDeleteMessage={handleDeleteChatMessage}
          onMarkAllRead={() =>
            setChatMessages((prev) => prev.map((m) => ({ ...m, read: true })))
          }
          tickerEnabled={viewerTicker.enabled}
          tickerItemIds={new Set(viewerTicker.items.map((it) => it.id))}
          onToggleTicker={handleToggleTicker}
          onToggleMessageInTicker={handleToggleMessageInTicker}
          onClose={() => setShowLiveChat(false)}
        />
      )}

      {showVideoStudio && (
        <VideoStudioModal
          recordings={recentRecordings}
          initialRecordingId={videoStudioRecId}
          onNotify={showToast}
          onClose={() => setShowVideoStudio(false)}
        />
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={contextMenu.title}
          items={contextMenu.items}
          onClose={() => setContextMenu(null)}
        />
      )}

      {showFeedback && (
        <FeedbackModal onClose={() => setShowFeedback(false)} />
      )}

      {showUsersModal && ownerAuth.isPrimaryAdmin && (
        <UserManagementModal
          radioRoomId={effectiveRadioRoomId}
          tvRoomId={effectiveTvRoomId}
          camRoomId={duplexRoomId}
          onNotify={showToast}
          onClose={() => setShowUsersModal(false)}
        />
      )}

      {showLicense && (
        <LicenseModal
          onAccepted={() =>
            showToast('Licence d’utilisation JT STUDIO 2026 acceptée', 'success')
          }
          onClose={() => setShowLicense(false)}
        />
      )}

      {sourceModalState && (
        <SourceModal
          mode={sourceModalState.mode}
          initialSource={sourceModalState.source}
          defaultType={sourceModalState.defaultType}
          scenes={scenes}
          currentSceneId={editableScene.id}
          onSave={handleSaveSourceModal}
          onClose={() => setSourceModalState(null)}
          onOpenTemplatesGallery={() => {
            setSourceModalState(null);
            setShowTemplates(true);
          }}
        />
      )}

      {showTemplates && (
        <TemplatesModal
          onInsert={handleInsertTemplate}
          onClose={() => setShowTemplates(false)}
        />
      )}

      {showDuplex && (
        <DuplexModal
          roomId={duplexRoomId}
          status={duplexStatus}
          guests={remoteGuests}
          onRegenerateRoom={handleRegenerateDuplexRoom}
          onToggleGuestOnAir={handleToggleGuestOnAir}
          onCreateSplitDuplex={handleCreateSplitDuplex}
          onMuteGuest={(id, muted) =>
            duplexHostRef.current?.muteGuest(id, muted)
          }
          onKickGuest={(id) => duplexHostRef.current?.kickGuest(id)}
          onSendCue={(text, target) => {
            duplexHostRef.current?.sendCue(text, target);
            showToast('Message envoyé en régie', 'success');
          }}
          onClose={() => setShowDuplex(false)}
        />
      )}

      {showCameraHub && (
        <CameraHubModal
          roomId={duplexRoomId}
          inviteToken={cameraInviteToken}
          slotRotatedAt={cameraSlotRotatedAt}
          status={duplexStatus}
          cameras={phoneCameras}
          intercomMessages={intercomMessages}
          onRegenerateRoom={handleRegenerateDuplexRoom}
          onRotateInviteToken={handleRotateCameraInviteToken}
          onSetCameraLive={handleSetPhoneCameraLive}
          onAddCameraToScene={handleAddPhoneCameraToScene}
          onMuteCamera={(id, muted) =>
            duplexHostRef.current?.muteGuest(id, muted)
          }
          onKickCamera={(id) => duplexHostRef.current?.kickGuest(id)}
          onZoomCamera={(id, zoom) =>
            duplexHostRef.current?.setCameraZoom(id, zoom)
          }
          onSendIntercom={(text, targetId) =>
            duplexHostRef.current?.sendIntercomMessage(text, targetId)
          }
          onClose={() => setShowCameraHub(false)}
        />
      )}

      {showDevices && (
        <DevicesModal
          onClose={() => setShowDevices(false)}
          activeMicDeviceId={audioChannels.find((c) => c.id === 'mic')?.deviceId}
          micActive={micActive}
          desktopActive={screenAudioActive}
          activeOutputDeviceId={settings.monitoringOutputDeviceId}
          activeCameraDeviceIds={new Set(activeCamDeviceIds)}
          onAddCameraDevice={handleAddCameraDevice}
          onSelectMicDevice={handleSelectMicDevice}
          onSelectOutputDevice={handleSelectOutputDevice}
          onCaptureAudioOutput={() => void handleCaptureAudioOutput()}
          onToggleScreen={() => void handleToggleScreen()}
          onDevicesUpdated={(d: EnumeratedMediaDevices) =>
            setAvailableMics(d.microphones)
          }
        />
      )}

      {showBible && (
        <BibleHymnsModal
          hymns={hymns}
          onSaveHymns={handleSaveHymns}
          liveScripture={liveScripture}
          previewScripture={previewScripture}
          onSetPreview={(overlay) => {
            setPreviewScripture(overlay);
            if (overlay) {
              ensureScriptureSourceInScene(previewSceneId, overlay);
            }
          }}
          onGoLive={(overlay) => {
            // Strictly stage in PREVIEW only — user must press Transition to send to Direct!
            setPreviewScripture(overlay);
            ensureScriptureSourceInScene(previewSceneId, overlay);
            setShowBible(false);
            showToast(
              `« ${overlay.title} » ajouté en haut des Sources et prêt en aperçu. Appuyez sur Transition pour passer en direct.`,
              'info'
            );
          }}
          onClearLive={() => {
            setLiveScripture(null);
            showToast('Texte retiré du direct', 'info');
          }}
          voiceEnabled={bibleVoiceEnabled}
          voiceSupported={bibleVoiceSupported}
          voiceListening={bibleVoiceListening}
          lastTranscript={bibleLastTranscript}
          onToggleVoice={() => {
            setBibleVoiceEnabled((prev) => {
              const next = !prev;
              showToast(
                next
                  ? 'Écoute vocale Bible activée (validation manuelle avant direct)'
                  : 'Écoute vocale Bible arrêtée',
                next ? 'success' : 'info'
              );
              return next;
            });
          }}
          pendingVoiceRef={pendingVoiceRef}
          onDismissPendingVoice={() => setPendingVoiceRef(null)}
          onPlayAudioLive={handlePlayMessageAudioLive}
          onSendAudioToRadio={handleSendMessageAudioToRadio}
          onClose={() => setShowBible(false)}
        />
      )}

      {showMultiview && (
        <MultiviewWall
          channels={followedChannels}
          onAddChannel={handleAddFollowedChannel}
          onRemoveChannel={handleRemoveFollowedChannel}
          onToggleMute={handleToggleFollowedMute}
          onSendToStudio={handleSendChannelToStudio}
          onClose={() => setShowMultiview(false)}
        />
      )}

      {showVirtualSets && (
        <VirtualSetsModal
          onCreateVirtualScene={handleCreateVirtualScene}
          onApplyBackgroundToPreview={handleApplyBackgroundToPreview}
          onClose={() => setShowVirtualSets(false)}
        />
      )}

      {showWorshipPresets && (
        <WorshipPresetsModal
          activePresetId={activeWorshipPresetId}
          onApplyPreset={handleApplyWorshipPreset}
          onClose={() => setShowWorshipPresets(false)}
        />
      )}

      {showPreLiveMonitor && (
        <PreLiveMonitorModal
          programCanvasRef={programCanvasRef}
          audioEngine={audioEngineRef.current!}
          cameraActive={cameraActive}
          micActive={micActive}
          isOnline={typeof navigator !== 'undefined' ? navigator.onLine : true}
          onStartLive={() => {
            setShowPreLiveMonitor(false);
            handleStartAllDestinations();
          }}
          onStartRecord={() => {
            setShowPreLiveMonitor(false);
            if (!isRecording) handleToggleRecording();
          }}
          onClose={() => setShowPreLiveMonitor(false)}
        />
      )}

      {showSchedule && (
        <ScheduleModal
          scenes={scenes}
          scheduleItems={scheduleItems}
          onSaveSchedule={handleSaveScheduleItems}
          dailyVerses={dailyVerses}
          onSaveDailyVerses={handleSaveDailyVerses}
          automationEnabled={scheduleAutomationEnabled}
          onToggleAutomation={handleToggleScheduleAutomation}
          onStageDailyVerse={handleStageDailyVerse}
          onTriggerScene={(sceneId) => {
            handleSelectScene(sceneId);
            setShowSchedule(false);
          }}
          initialTab={scheduleInitialTab}
          onClose={() => setShowSchedule(false)}
        />
      )}

      {showRadio && (
        <RadioModal
          roomId={effectiveRadioRoomId}
          defaultRoomId={duplexRoomId}
          streamConfig={radioStreamConfig}
          onUpdateStreamConfig={handleUpdateRadioStreamConfig}
          isOnAir={radioOnAir}
          wsStatus={radioWsStatus}
          audioLevel={radioAudioLevel}
          listenerCount={radioListeners}
          stationName={radioStationName}
          stationSlogan={radioStationSlogan}
          nowPlaying={radioNowPlaying}
          tracks={radioTracks}
          activeTrackId={radioActiveTrackId}
          loop={radioLoop}
          onToggleLoop={handleToggleRadioLoop}
          activeSource={radioSourceMode}
          tvOnAir={tvOnAir}
          tvAudioToRadio={tvAudioToRadio}
          onToggleTvAudioToRadio={handleToggleTvAudioToRadio}
          audioBuses={audioBuses}
          onUpdateAudioBuses={handleUpdateAudioBuses}
          onUpdateStation={handleUpdateRadioStation}
          onAddTracks={handleAddRadioTracks}
          onAddTrackLink={handleAddRadioLink}
          onRemoveTrack={handleRemoveRadioTrack}
          onMoveTrack={handleMoveRadioTrack}
          onReorderTrack={handleReorderRadioTrack}
          onUpdateTrack={handleUpdateRadioTrack}
          onPlayTrackNow={handlePlayRadioTrackNow}
          onStartRadio={handleStartRadio}
          onStopRadio={() => handleStopRadio(false)}
          onClose={() => setShowRadio(false)}
        />
      )}

      {showTvChannel && (
        <TvChannelModal
          roomId={effectiveTvRoomId}
          defaultRoomId={duplexRoomId}
          onUpdateStreamId={handleUpdateTvStreamId}
          framesPerSec={tvFramesPerSec}
          captureError={tvCaptureError}
          activeRelayStreamTitle={programStreamOverlayRef.current?.title || null}
          onForceStartProgram={() => handleStartTvChannel('program')}
          isOnAir={tvOnAir}
          wsStatus={tvWsStatus}
          audioLevel={tvAudioLevel}
          programCanvasRef={programCanvasRef}
          playlistVideoRef={tvPlaylistVideoRef}
          viewerCount={tvViewers}
          channelName={tvChannelName}
          channelSlogan={tvChannelSlogan}
          nowPlaying={tvNowPlaying}
          bitrateKbps={tvBitrateKbps}
          radioOnAir={radioOnAir}
          tvAudioToRadio={tvAudioToRadio}
          onToggleTvAudioToRadio={handleToggleTvAudioToRadio}
          audioBuses={audioBuses}
          onUpdateAudioBuses={handleUpdateAudioBuses}
          broadcastMode={tvBroadcastMode}
          videoPlaylist={tvVideoPlaylist}
          activeVideoId={tvActiveVideoId}
          playlistLoop={tvPlaylistLoop}
          onChangeMode={handleChangeTvMode}
          onToggleLoop={handleToggleTvLoop}
          onAddVideos={handleAddTvVideos}
          onAddVideoLink={handleAddTvLink}
          onRemoveVideo={handleRemoveTvVideo}
          onMoveVideo={handleMoveTvVideo}
          onReorderVideo={handleReorderTvVideo}
          onUpdateVideo={handleUpdateTvVideo}
          onPlayVideoNow={handlePlayTvVideoNow}
          onUpdateChannel={handleUpdateTvChannel}
          onStartTv={() => handleStartTvChannel()}
          onStopTv={() => handleStopTvChannel(false)}
          onOpenRadio={() => setShowRadio(true)}
          onClose={() => setShowTvChannel(false)}
        />
      )}

      {showConference && (
        <ConferenceModal
          roomId={duplexRoomId}
          onClose={() => setShowConference(false)}
        />
      )}

      {showHistory && (
        <HistoryModal
          entries={historyEntries}
          currentIndex={historyIndex}
          lastSavedAt={lastAutoSavedAt}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onRestoreEntry={(idx) => {
            const entry = historyEntries[idx];
            if (entry) applyHistoryEntry(entry, idx);
          }}
          onSaveManualSnapshot={handleSaveManualSnapshot}
          onClearHistory={handleClearHistory}
          onClose={() => setShowHistory(false)}
        />
      )}

      {showPerformance && (
        <PerformanceModal
          stats={perfStats}
          settings={settings}
          onUpdateLimits={handleUpdatePerformanceLimits}
          onUpdateSettings={(patch) =>
            setSettings((prev) => ({ ...prev, ...patch }))
          }
          onClose={() => setShowPerformance(false)}
        />
      )}

      {showProjector && (
        <ProjectorModal
          scenes={scenes}
          config={projectorConfig}
          viewersCount={projectorViewers}
          connected={projectorWsConnected}
          onChangeConfig={(patch) =>
            setProjectorConfig((prev) => ({ ...prev, ...patch }))
          }
          onEnterLocalFullscreen={(target) => {
            setShowProjector(false);
            setLocalFullscreenTarget(target);
          }}
          onClose={() => setShowProjector(false)}
        />
      )}

      {showShortcuts && (
        <ShortcutsTransitionsModal
          settings={settings}
          scenes={scenes}
          activeScene={editableScene}
          onUpdateSettings={(patch) =>
            setSettings((prev) => ({ ...prev, ...patch }))
          }
          onTestTransition={(type, durationMs, easing) => {
            triggerTransition(undefined, type, true, durationMs, easing);
          }}
          onClose={() => setShowShortcuts(false)}
        />
      )}

      {showCameraReturn && (
        <CameraReturnModal
          feeds={cameraReturnFeeds}
          config={cameraReturnConfig}
          viewersCount={camReturnViewers}
          connected={camReturnWsConnected}
          onChangeConfig={(patch) =>
            setCameraReturnConfig((prev) => ({ ...prev, ...patch }))
          }
          onEnterFullscreen={() => {
            setShowCameraReturn(false);
            setLocalFullscreenTarget('cameras');
          }}
          onSetPhoneZoom={(guestId, zoom) => {
            duplexHostRef.current?.setCameraZoom(guestId, zoom);
          }}
          onSelectFeedForPreview={(feed) => {
            const match = scenes.find((sc) =>
              sc.sources.some(
                (s) =>
                  (feed.kind === 'phoneCam' && s.type === 'phoneCam' && s.guestId === feed.guestId) ||
                  (feed.kind === 'guest' && s.type === 'guest' && s.guestId === feed.guestId) ||
                  (feed.kind === 'camera' && feed.id === 'local-camera' && s.type === 'camera' && !s.deviceId) ||
                  (feed.kind === 'screen' && s.type === 'screen') ||
                  (feed.kind === 'gameCapture' && s.type === 'gameCapture')
              )
            );
            if (match) {
              setPreviewSceneId(match.id);
              setShowCameraReturn(false);
              showToast(`Scène « ${match.name} » chargée en aperçu`, 'success');
            } else {
              showToast(`Aucune scène ne contient encore « ${feed.name} »`, 'info');
            }
          }}
          onClose={() => setShowCameraReturn(false)}
        />
      )}

      {/* Local Fullscreen Projection Overlay */}
      {localFullscreenTarget && (
        <div
          ref={localFsOverlayRef}
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black"
        >
          <canvas
            ref={localFsCanvasRef}
            className="h-full w-full object-contain"
          />
          <button
            type="button"
            onClick={() => {
              if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
              }
              setLocalFullscreenTarget(null);
            }}
            className="fixed right-4 top-4 flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/70 px-3 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-black"
          >
            <X className="h-3.5 w-3.5" />
            <span>Quitter la projection (Échap)</span>
          </button>
        </div>
      )}

      {/* Offscreen DOM sink keeps WebRTC/camera/capture <video> elements decoding smoothly */}
      <div
        ref={mediaSinkRef}
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] -top-[9999px] h-4 w-4 overflow-hidden opacity-0"
      />

      {/* Hidden TV 24/7 playlist video element (stays mounted while modal is closed) */}
      <video
        ref={tvPlaylistVideoRef}
        playsInline
        crossOrigin="anonymous"
        className="hidden"
      />

      {/* Hidden brochure/letter live audio routed into StudioAudioEngine master bus */}
      <audio
        ref={messageLiveAudioRef}
        crossOrigin="anonymous"
        onPlay={() =>
          setMessageLiveAudio((cur) => (cur ? { ...cur, playing: true } : cur))
        }
        onPause={() =>
          setMessageLiveAudio((cur) => (cur ? { ...cur, playing: false } : cur))
        }
        onEnded={() => setMessageLiveAudio(null)}
        className="hidden"
      />

      {/* Compact live audio bar while a brochure/letter audio plays in Direct */}
      {messageLiveAudio && (
        <div className="fixed bottom-3 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-[#F59E0B]/60 bg-[#12161E]/95 px-4 py-2 text-xs text-white shadow-2xl backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-[#F59E0B] animate-pulse shrink-0" />
          <span className="max-w-[200px] truncate font-semibold">
            {messageLiveAudio.title}
          </span>
          <button
            type="button"
            onClick={() => {
              const el = messageLiveAudioRef.current;
              if (!el) return;
              if (el.paused) {
                audioEngineRef.current?.resume();
                void el.play().catch(() => {});
              } else {
                el.pause();
              }
            }}
            className="rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-[10px] font-bold text-[#0A0C0F] hover:bg-[#FBBF24]"
          >
            {messageLiveAudio.playing ? 'Pause' : 'Lecture'}
          </button>
          <button
            type="button"
            onClick={handleStopMessageAudioLive}
            className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] text-[#FCA5A5] hover:bg-[#E53935] hover:text-white"
          >
            Arrêter
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
