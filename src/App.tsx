import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy,
  Disc,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  Grid,
  History,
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
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import Hls from 'hls.js';
import { AudioFiltersModal } from './components/AudioFiltersModal';
import { AudioMixer } from './components/AudioMixer';
import { BibleHymnsModal } from './components/BibleHymnsModal';
import { CameraHubModal } from './components/CameraHubModal';
import { CanvasViewport } from './components/CanvasViewport';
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
import { SourceModal } from './components/SourceModal';
import { TemplatesModal } from './components/TemplatesModal';
import { VirtualSetsModal } from './components/VirtualSetsModal';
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
import { Hymn, loadHymns, saveHymns } from './data/hymns';
import {
  ASPECT_RATIO_OPTIONS,
  DEFAULT_AUDIO_CHANNELS,
  DEFAULT_DESTINATIONS,
  DEFAULT_PERFORMANCE_LIMITS,
  DEFAULT_SCENES,
  DEFAULT_SETTINGS,
  getCanvasDimensions,
} from './data/presets';
import { FONT_OPTIONS, TRANSITION_OPTIONS } from './data/textTemplates';
import { VirtualSetPreset } from './data/virtualSets';
import { StudioAudioEngine } from './engine/audioEngine';
import {
  RenderMediaSources,
  TransitionState,
  renderSceneToCanvas,
} from './engine/compositor';
import {
  DuplexHostController,
  generateClientRoomId,
} from './engine/duplexClient';
import {
  EnumeratedMediaDevices,
  listMediaDevices,
  MediaDeviceOption,
  selectSupportedRecorderMime,
  startCameraStream,
  startMicrophoneStream,
  startScreenShareStream,
  stopStream,
} from './engine/mediaManager';
import { useBibleSpeechListener } from './hooks/useBibleSpeechListener';
import {
  AspectRatioMode,
  AudioChannelId,
  AudioChannelState,
  AudioFilterSettings,
  DuplexGuestInfo,
  FollowedChannel,
  LiveChatMessage,
  LiveChatPlatform,
  PerformanceLimits,
  PerformanceStats,
  Scene,
  SceneSource,
  ScriptureOverlayState,
  SourceFitMode,
  StreamDestination,
  StudioSettings,
  TallyState,
  TextFontFamily,
  TransitionType,
} from './types/studio';
import { formatMediaTime, getLocalMedia } from './utils/mediaStore';
import { CastFlowProjectFile } from './utils/projectFile';
import { parseStreamLink } from './utils/streamLinks';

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
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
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
    () => localStorage.getItem('castflow-project-name') || 'Mon projet CastFlowJT'
  );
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
  const [duplexStatus, setDuplexStatus] = useState<
    'connecting' | 'connected' | 'offline'
  >('connecting');
  const [duplexGuests, setDuplexGuests] = useState<DuplexGuestInfo[]>([]);
  const [sourceModalState, setSourceModalState] = useState<{
    mode: 'create' | 'edit';
    source?: SceneSource;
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
  const micStreamRef = useRef<MediaStream | null>(null);
  const duplexHostRef = useRef<DuplexHostController | null>(null);
  const streamHlsRef = useRef<Map<string, Hls>>(new Map());
  const lastCameraTallyRef = useRef<Map<string, TallyState>>(new Map());

  const mediaRef = useRef<RenderMediaSources>({
    cameraVideo: null,
    cameraActive: false,
    cameraVideos: new Map(),
    screenVideo: null,
    screenActive: false,
    guestVideos: new Map(),
    guestZooms: new Map(),
    streamVideos: new Map(),
    localVideos: new Map(),
    imageCache: new Map(),
  });
  const programCanvasRef = useRef<HTMLCanvasElement | null>(null);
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

  // Sync persisted state to localStorage + auto-save timestamp + debounced Undo/Redo history
  useEffect(() => {
    try {
      const payload: PersistedState = {
        scenes,
        audioChannels,
        destinations: destinations.map((d) => ({
          ...d,
          status: 'idle',
          startedAt: undefined,
          lastError: undefined,
        })),
        settings,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setLastAutoSavedAt(Date.now());
    } catch {
      // ignore quota errors on large embedded data URLs
    }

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
  const liveDestinations = destinations.filter(
    (d) => d.status === 'live' || d.status === 'local'
  );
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
        engine?.detachMediaElement(srcId);
        programMediaElsRef.current.delete(srcId);
      }
    }

    // Create / update active program media sources (auto-play on Transition entry!)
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
          el.crossOrigin = 'anonymous';
        }
        bindLocalMediaListeners(el, mediaId);
        programMediaElsRef.current.set(src.id, el);
      }

      el.loop = !!src.mediaLoop;
      engine?.attachMediaElement(
        src.id,
        el,
        src.mediaVolume ?? 0.9,
        !!src.mediaMuted
      );

      if (src.type === 'video' && el instanceof HTMLVideoElement) {
        videoMap.set(mediaId, el);
      }

      // Auto-start cleanly when entering Programme via Transition
      if (!prevProgramMediaIdsRef.current.has(src.id)) {
        const previewEl = previewMediaElsRef.current.get(mediaId);
        if (previewEl && !previewEl.paused) {
          previewEl.pause();
        }
        engine?.resume();
        void el.play().catch(() => {
          // ignore autoplay rejections
        });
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
          pEl.crossOrigin = 'anonymous';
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
  }, [programScene, scenes, previewSceneId, bindLocalMediaListeners]);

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
          zoomMap.set(g.id, g.zoom && g.zoom > 1 ? g.zoom : 1);
        }
        setDuplexGuests(guests);
      },
      onGuestStream: (guestId, stream) => {
        let vid = mediaRef.current.guestVideos.get(guestId);
        if (!vid) {
          vid = document.createElement('video');
          vid.muted = true; // Audio routed through Web Audio mixer!
          vid.playsInline = true;
          vid.autoplay = true;
          vid.disableRemotePlayback = true;
          mediaRef.current.guestVideos.set(guestId, vid);
        }
        vid.srcObject = stream;
        void vid.play().catch(() => {});
        audioEngineRef.current?.attachGuestStream(guestId, stream);
        showToast('Un invité duplex vient de se connecter', 'success');
      },
      onGuestStreamRemoved: (guestId) => {
        const vid = mediaRef.current.guestVideos.get(guestId);
        if (vid) {
          vid.srcObject = null;
          mediaRef.current.guestVideos.delete(guestId);
        }
        mediaRef.current.guestZooms?.delete(guestId);
        audioEngineRef.current?.detachGuestStream(guestId);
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

  const handleRegenerateDuplexRoom = () => {
    const next = generateClientRoomId();
    try {
      localStorage.setItem('castflow-duplex-room', next);
    } catch {
      // ignore
    }
    setDuplexRoomId(next);
    showToast('Nouveau lien duplex généré', 'info');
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
    // Stage strictly into PREVIEW scene first — green tally lights up ONLY after Transition!
    const existingScene = scenes.find((sc) =>
      sc.sources.some((s) => s.type === 'phoneCam' && s.guestId === cam.id)
    );
    if (existingScene) {
      const updatedScene: Scene = {
        ...existingScene,
        sources: existingScene.sources.map((s) =>
          s.type === 'phoneCam' && s.guestId === cam.id
            ? { ...s, visible: true }
            : s
        ),
      };
      setScenes((prev) =>
        prev.map((sc) => (sc.id === existingScene.id ? updatedScene : sc))
      );
      setPreviewSceneId(updatedScene.id);
    } else {
      const ts = Date.now();
      const newScene: Scene = {
        id: `scene-cam-${ts}`,
        name: cam.name,
        sources: [
          {
            id: `src-${ts}-bg`,
            name: 'Fond caméra',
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
            borderColor: '#22C55E',
            borderWidth: 0,
            color: '#090B0E',
          },
          {
            id: `src-${ts}-cam`,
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
          },
        ],
      };
      setScenes((prev) => [...prev, newScene]);
      setPreviewSceneId(newScene.id);
    }
    setShowCameraHub(false);
    showToast(
      `${cam.name} prête en aperçu. Appuyez sur Transition pour passer en direct (bouton vert).`,
      'info'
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

  // Toggle Screen Share
  const handleToggleScreen = async () => {
    if (screenActive) {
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

    try {
      const stream = await startScreenShareStream(settings.resolution);
      screenStreamRef.current = stream;

      if (!mediaRef.current.screenVideo) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        mediaRef.current.screenVideo = video;
      }
      mediaRef.current.screenVideo.srcObject = stream;
      await mediaRef.current.screenVideo.play();
      mediaRef.current.screenActive = true;
      setScreenActive(true);

      const hasSysAudio =
        audioEngineRef.current?.attachStream('desktop', stream) ?? false;
      setScreenAudioActive(hasSysAudio);

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        mediaRef.current.screenActive = false;
        audioEngineRef.current?.detachStream('desktop');
        setScreenActive(false);
        setScreenAudioActive(false);
      });

      showToast(
        hasSysAudio
          ? 'Écran et audio système connectés'
          : 'Partage d’écran activé',
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Capture d’écran refusée.';
      showToast(msg, 'error');
    }
  };

  // Start or reuse a specific physical camera / capture device stream
  const ensureCameraDeviceStream = useCallback(
    async (
      deviceId: string,
      resolution?: '2160p' | '1440p' | '1080p' | '720p' | '480p'
    ) => {
      if (!deviceId) return false;
      const existing = extraCameraStreamsRef.current.get(deviceId);
      if (existing && existing.active) return true;
      try {
        const stream = await startCameraStream(
          cameraFacing,
          resolution || settings.resolution,
          deviceId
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
        video.srcObject = stream;
        await video.play();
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

  // Combine Canvas video stream + filtered Web Audio master bus
  const buildCompositeStream = (): MediaStream | null => {
    const canvas = programCanvasRef.current;
    if (!canvas) return null;
    const videoStream = canvas.captureStream(settings.fps);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    const audioStream = audioEngineRef.current?.getMasterAudioStream();
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }
    return new MediaStream(tracks);
  };

  // Start / Stop local recording (real downloadable video!)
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

    const mime = selectSupportedRecorderMime(settings.outputFormat);
    try {
      const recorder = new MediaRecorder(composite, {
        ...(mime ? { mimeType: mime } : {}),
        videoBitsPerSecond: settings.videoBitrateKbps * 1000,
        audioBitsPerSecond: settings.audioBitrateKbps * 1000,
      });

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const type = mime || 'video/webm';
        const ext = type.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(recordedChunksRef.current, { type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `castflow-${new Date()
          .toISOString()
          .slice(0, 19)
          .replace(/[:T]/g, '-')}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast(`Enregistrement téléchargé (.${ext})`, 'success');
      };

      recorder.start(1000);
      recorderRef.current = recorder;
      setIsRecording(true);
      showToast('Enregistrement local démarré', 'success');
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
      ws.onclose = null;
      ws.onerror = null;
      try {
        ws.close();
      } catch {
        // ignore
      }
      destSocketsRef.current.delete(id);
    }
  }, []);

  const handleStartDestination = (id: string) => {
    const dest = destinations.find((d) => d.id === id);
    if (!dest) return;
    if (
      dest.status === 'live' ||
      dest.status === 'local' ||
      dest.status === 'connecting'
    ) {
      return;
    }

    const relayUrl = settings.relayWsUrl.trim();
    if (relayUrl) {
      const composite = buildCompositeStream();
      if (!composite) return;

      // Status becomes 'connecting' first — timer does NOT start until confirmed 'live'
      setDestinations((prev) =>
        prev.map((d) =>
          d.id === id
            ? { ...d, status: 'connecting', startedAt: undefined, lastError: undefined }
            : d
        )
      );

      try {
        const ws = new WebSocket(relayUrl);
        destSocketsRef.current.set(id, ws);
        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'init',
              destinations: [
                {
                  id: dest.id,
                  platform: dest.platform,
                  serverUrl: dest.serverUrl,
                  streamKey: dest.streamKey,
                  bitrateKbps: dest.bitrateKbps,
                },
              ],
            })
          );
          const mime = selectSupportedRecorderMime(settings.outputFormat);
          const rec = new MediaRecorder(composite, {
            ...(mime ? { mimeType: mime } : {}),
            videoBitsPerSecond:
              (dest.bitrateKbps || settings.videoBitrateKbps) * 1000,
            audioBitsPerSecond: settings.audioBitrateKbps * 1000,
          });
          rec.ondataavailable = (ev) => {
            if (ev.data.size > 0 && ws.readyState === WebSocket.OPEN) {
              ws.send(ev.data);
            }
          };
          rec.start(250);
          destRecordersRef.current.set(id, rec);
          setDestinations((prev) =>
            prev.map((d) =>
              d.id === id ? { ...d, status: 'live', startedAt: Date.now() } : d
            )
          );
          showToast(`En direct sur ${dest.name}`, 'success');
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
            `${dest.name} : connexion au relais WebSocket impossible.`,
            'error'
          );
        };
        ws.onclose = () => {
          destRecordersRef.current.get(id)?.stop();
          destRecordersRef.current.delete(id);
          destSocketsRef.current.delete(id);
          setDestinations((prev) =>
            prev.map((d) =>
              d.id === id && (d.status === 'live' || d.status === 'connecting')
                ? { ...d, status: 'idle', startedAt: undefined }
                : d
            )
          );
        };
      } catch {
        setDestinations((prev) =>
          prev.map((d) =>
            d.id === id
              ? { ...d, status: 'error', startedAt: undefined }
              : d
          )
        );
        showToast('URL de relais WebSocket invalide.', 'error');
      }
      return;
    }

    // Honest local broadcast mode when no external WS->RTMP relay is configured
    setDestinations((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, status: 'local', startedAt: Date.now() } : d
      )
    );
    showToast(
      `${dest.name} actif en direct local (test). Ajoutez un relais wss:// pour diffuser en RTMP.`,
      'info'
    );
  };

  const handleStopDestination = (id: string) => {
    const dest = destinations.find((d) => d.id === id);
    stopDestinationInternal(id);
    setDestinations((prev) =>
      prev.map((d) =>
        d.id === id
          ? { ...d, status: 'idle', startedAt: undefined, lastError: undefined }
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
    const relayUrl = settings.relayWsUrl.trim();
    if (!relayUrl) {
      const now = Date.now();
      setDestinations((prev) =>
        prev.map((d) =>
          d.enabled && d.status !== 'live' && d.status !== 'local'
            ? { ...d, status: 'local', startedAt: now }
            : d
        )
      );
      showToast(
        `Direct local actif sur ${enabled.length} plateforme${enabled.length > 1 ? 's' : ''}. Ajoutez un relais wss:// pour pousser en RTMP.`,
        'info'
      );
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
        el.crossOrigin = 'anonymous';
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
    bypassLock = false
  ) => {
    const next = cloneScene(targetScene || previewScene);
    const sceneChanged = !areScenesEqual(next, programScene);
    const scriptureChanged =
      previewScripture !== null &&
      !isSameScripture(previewScripture, liveScripture);

    if (!sceneChanged && !scriptureChanged) return;

    // Scene protection: require explicit confirmation before switching away from the active program scene
    const programMeta = scenes.find((s) => s.id === programScene.id);
    const lockActive =
      (settings.lockSceneSwitch ?? true) || Boolean(programMeta?.locked);
    if (
      !bypassLock &&
      sceneChanged &&
      next.id !== programScene.id &&
      lockActive
    ) {
      setPendingSceneLeave({
        kind: 'transition',
        targetSceneId: next.id,
        overrideType,
        fromName: programScene.name,
        targetName: next.name,
      });
      return;
    }

    if (sceneChanged) {
      const now = performance.now();
      programActivatedAtRef.current = now;
      transitionRef.current = {
        fromScene: programScene,
        toScene: next,
        type: overrideType || settings.transitionType,
        startTimeMs: now,
        durationMs: overrideType === 'cut' ? 0 : settings.transitionDurationMs,
      };
      setProgramScene(cloneScene(next));
    }

    if (scriptureChanged && previewScripture) {
      setLiveScripture({ ...previewScripture });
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
      manualProgress: progress,
    };
  };

  const handleTBarRelease = (progress: number, bypassLock = false) => {
    transitionRef.current = null;
    if (progress >= 0.5) {
      const next = cloneScene(previewScene);
      const sceneChanged = !areScenesEqual(next, programScene);
      const programMeta = scenes.find((s) => s.id === programScene.id);
      const lockActive =
        (settings.lockSceneSwitch ?? true) || Boolean(programMeta?.locked);
      if (
        !bypassLock &&
        sceneChanged &&
        next.id !== programScene.id &&
        lockActive
      ) {
        setPendingSceneLeave({
          kind: 'tbar',
          targetSceneId: next.id,
          fromName: programScene.name,
          targetName: next.name,
        });
        return;
      }
      if (sceneChanged) {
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

  const handleSelectScene = (sceneId: string, bypassLock = false) => {
    if (sceneId === previewSceneId) return;
    const currentPreview = scenes.find((s) => s.id === previewSceneId);
    const targetScene = scenes.find((s) => s.id === sceneId);
    const lockActive =
      (settings.lockSceneSwitch ?? true) || Boolean(currentPreview?.locked);
    if (!bypassLock && currentPreview && targetScene && lockActive) {
      setPendingSceneLeave({
        kind: 'preview',
        targetSceneId: sceneId,
        fromName: currentPreview.name,
        targetName: targetScene.name,
      });
      return;
    }
    setSelectedSourceId(null);
    previewActivatedAtRef.current = performance.now();
    // Always stage in PREVIEW first — never switch Direct until operator clicks Transition
    setPreviewSceneId(sceneId);
  };

  const handleConfirmSceneLeave = () => {
    const req = pendingSceneLeave;
    setPendingSceneLeave(null);
    if (!req) return;
    if (req.kind === 'preview' && req.targetSceneId) {
      handleSelectScene(req.targetSceneId, true);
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

  const handleAddCameraDevice = (deviceId: string, label: string) => {
    const shortName = label.length > 28 ? `${label.slice(0, 27)}…` : label;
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
    void ensureCameraDeviceStream(deviceId, settings.resolution).then((ok) => {
      if (ok) {
        showToast(
          `« ${shortName} » ajoutée à l’aperçu. Appuyez sur Transition pour passer en direct.`,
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
    const target = scenes.find((s) => s.id === sceneId);
    if (target && (target.locked || (settings.lockSceneSwitch ?? true))) {
      setPendingSceneLeave({
        kind: 'delete',
        targetSceneId: sceneId,
        fromName: target.name,
        targetName: 'Supprimer définitivement',
      });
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

  const handleSendChannelToStudio = (channel: FollowedChannel) => {
    const parsed = parseStreamLink(channel.url);
    const src: SceneSource = {
      id: `src-link-${Date.now()}`,
      name: channel.name,
      type: 'streamLink',
      streamUrl: channel.url,
      visible: true,
      locked: false,
      x: 0.05,
      y: 0.08,
      width: 0.9,
      height: 0.8,
      opacity: 1,
      flipX: false,
      maskShape: 'rounded',
      borderColor: '#3B82F6',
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
    setShowMultiview(false);
    if (parsed && !parsed.canvasDirect) {
      setActiveEmbedPreview({
        name: channel.name,
        url: channel.url,
        muted: false,
      });
      showToast(
        `Lecteur « ${channel.name} » ouvert. Utilisez la capture d’écran si besoin pour l’inclure au canvas.`,
        'info'
      );
    } else {
      showToast(
        `Flux direct « ${channel.name} » ajouté à la scène`,
        'success'
      );
    }
  };

  const handleSaveSourceModal = (source: SceneSource) => {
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
    if (source.type === 'camera' && source.deviceId) {
      void ensureCameraDeviceStream(
        source.deviceId,
        source.cameraResolution || settings.resolution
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

  const handleInsertTemplate = (source: SceneSource, openEditor = false) => {
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? { ...sc, sources: [...sc.sources, source] }
          : sc
      )
    );
    setSelectedSourceId(source.id);
    setShowTemplates(false);
    if (openEditor) {
      setSourceModalState({ mode: 'edit', source });
    } else {
      showToast(`Modèle « ${source.name} » ajouté à la scène`, 'success');
    }
  };

  const handleDeleteSource = (sourceId: string) => {
    setScenes((prev) =>
      prev.map((sc) =>
        sc.id === editableScene.id
          ? { ...sc, sources: sc.sources.filter((s) => s.id !== sourceId) }
          : sc
      )
    );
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

  // Audio channel updates
  const handleUpdateAudioChannel = (
    id: AudioChannelId,
    patch: Partial<AudioChannelState>
  ) => {
    setAudioChannels((prev) =>
      prev.map((ch) => (ch.id === id ? { ...ch, ...patch } : ch))
    );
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
  }>({
    transition: () => {},
    cut: () => {},
    toggleRec: () => {},
    toggleMic: () => {},
    toggleCam: () => {},
    fitScene: () => {},
    selectSceneIndex: () => {},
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
  };

  // Live Projector streaming loop (BroadcastChannel for 2nd monitor + WebSocket /ws/projector for phones/tablets)
  const projectorRefsRef = useRef({
    scenes,
    previewScene,
    programScene,
    settings,
    projectorConfig,
  });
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
        showProjector ||
        showLicense ||
        !!pendingSceneLeave ||
        !!localFullscreenTarget ||
        !!sourceModalState ||
        !!activeFilterChannelId ||
        !!renamingSceneId
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === ' ' || key === 't') {
        e.preventDefault();
        shortcutActionsRef.current.transition();
      } else if (key === 'c') {
        e.preventDefault();
        shortcutActionsRef.current.cut();
      } else if (key === 'r') {
        e.preventDefault();
        shortcutActionsRef.current.toggleRec();
      } else if (key === 'm') {
        e.preventDefault();
        shortcutActionsRef.current.toggleMic();
      } else if (key === 'v') {
        e.preventDefault();
        shortcutActionsRef.current.toggleCam();
      } else if (key === 'f') {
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
    showProjector,
    showLicense,
    pendingSceneLeave,
    localFullscreenTarget,
    sourceModalState,
    activeFilterChannelId,
    renamingSceneId,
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
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                lockSceneSwitch: !(prev.lockSceneSwitch ?? true),
              }))
            }
            className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
              settings.lockSceneSwitch ?? true
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-transparent text-[#64748B] hover:bg-[#232830] hover:text-white'
            }`}
            title={
              settings.lockSceneSwitch ?? true
                ? 'Protection active : votre confirmation est demandée avant de quitter une scène'
                : 'Protection désactivée : clic pour exiger une confirmation avant de quitter une scène'
            }
            aria-label="Basculer le verrouillage de changement de scène"
          >
            {settings.lockSceneSwitch ?? true ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Unlock className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={handleAddScene}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            title="Nouvelle scène"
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
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (isRenaming) return;
                if (e.key === 'Enter' || e.key === ' ') handleSelectScene(sc.id);
              }}
              title="Cliquer pour préparer en aperçu · Double-cliquer pour renommer"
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
          <span className="text-xs font-semibold text-[#CBD5E1] truncate">
            Sources · {editableScene.name}
          </span>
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
          {reversed.length === 0 ? (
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
          ) : (
            reversed.map((src) => {
              const selected = src.id === selectedSourceId;
              return (
                <div
                  key={src.id}
                  onClick={() => setSelectedSourceId(src.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setSelectedSourceId(src.id);
                    }
                  }}
                  className={`flex min-h-[40px] lg:min-h-[34px] cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2 text-xs transition-colors ${
                    selected
                      ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-white'
                      : 'border-transparent text-[#CBD5E1] hover:bg-[#1C2128]'
                  }`}
                >
                  <span
                    className={`flex items-center gap-1.5 truncate font-medium min-w-0 flex-1 ${
                      !src.visible ? 'opacity-45 line-through' : ''
                    }`}
                  >
                    {src.type === 'audio' && (
                      <Music className="h-3 w-3 shrink-0 text-[#34D399]" />
                    )}
                    {src.type === 'video' && (
                      <Film className="h-3 w-3 shrink-0 text-[#60A5FA]" />
                    )}
                    {src.type === 'presentation' && (
                      <Presentation className="h-3 w-3 shrink-0 text-amber-400" />
                    )}
                    {src.type === 'scene' && (
                      <Layers className="h-3 w-3 shrink-0 text-[#93C5FD]" />
                    )}
                    <span className="truncate">{src.name}</span>
                    {src.chromaKey?.enabled && (
                      <span className="shrink-0 font-mono text-[9px] text-[#4ADE80]">
                        Incrust.
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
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
            })
          )}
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
                    d.status === 'live' ||
                    d.status === 'local' ||
                    d.status === 'connecting';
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
                          : d.status === 'local'
                            ? 'border-[#3B82F6]/70 bg-[#3B82F6]/20 text-[#93C5FD]'
                            : d.status === 'connecting'
                              ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                              : d.status === 'error'
                                ? 'border-[#E53935]/70 bg-[#E53935]/15 text-[#FCA5A5]'
                                : 'border-[#2C333F] bg-[#181C22] text-[#CBD5E1] hover:border-[#22C55E]/60 hover:text-white'
                      }`}
                      title={
                        active
                          ? `Cliquez pour arrêter ${d.name}`
                          : `Cliquez pour lancer ${d.name}`
                      }
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          d.status === 'live'
                            ? 'bg-[#22C55E] animate-pulse'
                            : d.status === 'local'
                              ? 'bg-[#60A5FA] animate-pulse'
                              : d.status === 'connecting'
                                ? 'bg-amber-400 animate-pulse'
                                : d.status === 'error'
                                  ? 'bg-[#E53935]'
                                  : 'bg-[#64748B]'
                        }`}
                      />
                      <span>{PLATFORM_SHORT_LABELS[d.platform]}</span>
                      <span className="font-normal opacity-75">
                        {active ? 'Stop' : 'Go'}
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
          onClick={() => setShowLiveChat(true)}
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
          label: `Caméras mobile${phoneCameras.length > 0 ? ` (${phoneCameras.length})` : ''}`,
          action: () => setShowCameraHub(true),
          hideOnWide: true,
        },
        {
          label: 'Bible & Cantiques',
          action: () => setShowBible(true),
          hideOnWide: true,
        },
        {
          label: `Chat en direct${unreadChatCount > 0 ? ` (${unreadChatCount})` : ''}`,
          action: () => setShowLiveChat(true),
          hideOnWide: true,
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
          label: `Projecteur${projectorConfig.active ? ' (Actif)' : ''}`,
          action: () => setShowProjector(true),
        },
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
        transitionRef={transitionRef}
        programActivatedAtRef={programActivatedAtRef}
        previewActivatedAtRef={previewActivatedAtRef}
        liveScripture={liveScripture}
        previewScripture={previewScripture}
        hasPendingPreview={hasPendingPreview}
        monitorLayoutMode={effectiveMonitorLayoutMode}
        onChangeMonitorLayoutMode={(nextMode) =>
          setLayoutConfig((prev) => ({ ...prev, monitorLayout: nextMode }))
        }
        viewportWidth={viewport.width}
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

        {/* Quick 1-tap pending preview / clear pill for Bible & Hymns */}
        {!showBible && (hasPendingScripture || liveScripture) && (
          <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-2">
            {hasPendingScripture && previewScripture && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-400/60 bg-[#1B160C]/95 px-3 py-1.5 text-xs shadow-xl backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                <button
                  type="button"
                  onClick={() => setShowBible(true)}
                  className="max-w-[180px] truncate font-semibold text-amber-200 hover:underline"
                >
                  Aperçu : {previewScripture.title}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewScripture(null)}
                  className="rounded px-1.5 py-0.5 text-[11px] text-[#CBD5E1] hover:bg-white/10"
                >
                  Annuler
                </button>
              </div>
            )}
            {liveScripture && (
              <div className="flex items-center gap-2 rounded-lg border border-[#22C55E]/60 bg-[#0D1A12]/95 px-3 py-1.5 text-xs shadow-xl backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse shrink-0" />
                <button
                  type="button"
                  onClick={() => setShowBible(true)}
                  className="max-w-[180px] truncate font-semibold text-white hover:underline"
                >
                  En direct : {liveScripture.title}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLiveScripture(null);
                    showToast('Texte retiré du direct', 'info');
                  }}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[#FCA5A5] hover:bg-[#E53935]/25"
                >
                  Retirer
                </button>
              </div>
            )}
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
          <div className="absolute bottom-3 right-3 z-30 flex w-[280px] sm:w-[340px] flex-col overflow-hidden rounded-lg border border-[#3B82F6]/60 bg-[#0D0F12] shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-[#232830] bg-[#13161B] px-2.5 py-1.5 text-xs">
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
          CastFlowJT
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
            onClick={() => setShowLiveChat(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <span>Chat</span>
            {unreadChatCount > 0 && (
              <span className="rounded-full bg-[#E53935] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white leading-none">
                {unreadChatCount}
              </span>
            )}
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
            title="Ouvrir la Bible (LSG 1910) et le recueil de cantiques"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Bible</span>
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
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                lockSceneSwitch: !(prev.lockSceneSwitch ?? true),
              }))
            }
            className={`hidden md:flex h-5 items-center gap-1 rounded px-1.5 text-[10px] whitespace-nowrap ${
              settings.lockSceneSwitch ?? true
                ? 'text-amber-300'
                : 'text-[#64748B] hover:text-white'
            }`}
            title="Protection des changements de scène"
          >
            <ShieldCheck className="h-3 w-3" />
            <span>{settings.lockSceneSwitch ?? true ? 'Verrou actif' : 'Verrou off'}</span>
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
          connected={chatConnected}
          messages={chatMessages}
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
          onClose={() => setShowLiveChat(false)}
        />
      )}

      {showFeedback && (
        <FeedbackModal onClose={() => setShowFeedback(false)} />
      )}

      {showLicense && (
        <LicenseModal
          onAccepted={() =>
            showToast('Licence d’utilisation CastFlowJT acceptée', 'success')
          }
          onClose={() => setShowLicense(false)}
        />
      )}

      {sourceModalState && (
        <SourceModal
          mode={sourceModalState.mode}
          initialSource={sourceModalState.source}
          scenes={scenes}
          currentSceneId={editableScene.id}
          onSave={handleSaveSourceModal}
          onClose={() => setSourceModalState(null)}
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
          status={duplexStatus}
          cameras={phoneCameras}
          onRegenerateRoom={handleRegenerateDuplexRoom}
          onSetCameraLive={handleSetPhoneCameraLive}
          onAddCameraToScene={handleAddPhoneCameraToScene}
          onMuteCamera={(id, muted) =>
            duplexHostRef.current?.muteGuest(id, muted)
          }
          onKickCamera={(id) => duplexHostRef.current?.kickGuest(id)}
          onClose={() => setShowCameraHub(false)}
        />
      )}

      {showDevices && (
        <DevicesModal
          onClose={() => setShowDevices(false)}
          activeMicDeviceId={audioChannels.find((c) => c.id === 'mic')?.deviceId}
          micActive={micActive}
          activeCameraDeviceIds={new Set(activeCamDeviceIds)}
          onAddCameraDevice={handleAddCameraDevice}
          onSelectMicDevice={handleSelectMicDevice}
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
          onSetPreview={setPreviewScripture}
          onGoLive={(overlay) => {
            // Strictly stage in PREVIEW only — user must press Transition to send to Direct!
            setPreviewScripture(overlay);
            setShowBible(false);
            showToast(
              `« ${overlay.title} » prêt en aperçu. Appuyez sur Transition pour passer en direct.`,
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

      {/* Scene leave confirmation dialog (requires explicit user intervention) */}
      {pendingSceneLeave && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#2C333F] bg-[#13161B] p-5 text-[#F1F5F9] shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-[Manrope] text-sm font-semibold text-white">
                  {pendingSceneLeave.kind === 'delete'
                    ? `Supprimer la scène « ${pendingSceneLeave.fromName} » ?`
                    : `Quitter la scène « ${pendingSceneLeave.fromName} » ?`}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                  {pendingSceneLeave.kind === 'preview'
                    ? `Vous êtes sur le point de quitter l’aperçu actuel pour charger « ${pendingSceneLeave.targetName} ». Confirmez pour continuer.`
                    : pendingSceneLeave.kind === 'delete'
                      ? 'Cette scène est protégée. Confirmez pour la supprimer définitivement.'
                      : `Le direct affiche actuellement « ${pendingSceneLeave.fromName} ». Confirmez la transition vers « ${pendingSceneLeave.targetName} ».`}
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSceneLeave(null)}
                className="min-h-[38px] rounded-lg border border-[#2C333F] bg-[#1A1E24] px-4 text-xs font-medium text-[#CBD5E1] hover:text-white"
              >
                Rester sur cette scène
              </button>
              <button
                type="button"
                onClick={handleConfirmSceneLeave}
                className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold text-white ${
                  pendingSceneLeave.kind === 'delete'
                    ? 'bg-[#E53935] hover:bg-[#DC2626]'
                    : 'bg-[#3B82F6] hover:bg-[#2563EB]'
                }`}
              >
                {pendingSceneLeave.kind === 'delete'
                  ? 'Confirmer la suppression'
                  : 'Confirmer le changement'}
              </button>
            </div>
          </div>
        </div>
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

      <OfflineIndicator />
    </div>
  );
}
