import React, { useState } from 'react';
import {
  Camera,
  Clock,
  Crop,
  Film,
  Gamepad2,
  Image as ImageIcon,
  Layers,
  Link2,
  Maximize2,
  Monitor,
  Music,
  Palette,
  Play,
  Presentation,
  RefreshCw,
  RotateCw,
  Search,
  Smartphone,
  Sparkles,
  Type,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  formatBytes,
  imagesToSlides,
  parseOfficeFile,
  registerLocalMedia,
  registerPresentationMedia,
} from '../utils/mediaStore';
import {
  getVideoDeviceCategoryLabel,
  listMediaDevices,
  MediaDeviceOption,
  startCameraStream,
  stopStream,
} from '../engine/mediaManager';
import { parseStreamLink } from '../utils/streamLinks';
import {
  ANIMATION_OPTIONS,
  FONT_OPTIONS,
  STYLE_VARIANT_OPTIONS,
  TEMPLATE_CATEGORIES,
  TEXT_TEMPLATES,
} from '../data/textTemplates';
import {
  ChromaKeySettings,
  MaskShape,
  PresentationSlide,
  Scene,
  SceneSource,
  SourceCrop,
  SourceFitMode,
  SourceType,
  TextAnimationType,
  TextFontFamily,
  TextStyleVariant,
} from '../types/studio';

interface SourceModalProps {
  mode: 'create' | 'edit';
  initialSource?: SceneSource;
  defaultType?: SourceType;
  scenes?: Scene[];
  currentSceneId?: string;
  onOpenTemplatesGallery?: () => void;
  onSave: (source: SceneSource) => void;
  onClose: () => void;
}

function isLightHexColor(hex: string): boolean {
  const clean = (hex || '').replace('#', '');
  if (clean.length < 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 165;
}

function getPreviewFontCss(family: string): string {
  if (family === 'JetBrains Mono') return '"JetBrains Mono", monospace';
  if (family === 'Georgia') return 'Georgia, serif';
  if (family === 'Plus Jakarta Sans') return '"Plus Jakarta Sans", sans-serif';
  return '"Manrope", sans-serif';
}

function getPreviewAnimClass(
  anim: TextAnimationType,
  isTicker: boolean,
  animate: boolean
): string {
  if (!animate || anim === 'none') return '';
  if (isTicker || anim === 'marquee') return 'tpl-anim-ticker';
  if (anim === 'slideLeft') return 'tpl-anim-slide-left';
  if (anim === 'slideUp') return 'tpl-anim-slide-up';
  if (anim === 'fade') return 'tpl-anim-fade';
  if (anim === 'pop') return 'tpl-anim-pop';
  if (anim === 'typewriter') return 'tpl-anim-typewriter';
  if (anim === 'pulse') return 'tpl-anim-pulse';
  return '';
}

const SOURCE_TYPES: {
  type: SourceType;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    type: 'camera',
    label: 'Caméra / Webcam',
    desc: 'Avant ou arrière sur Android/iOS',
    icon: Camera,
  },
  {
    type: 'phoneCam',
    label: 'Caméra mobile',
    desc: 'Téléphone sans fil (style Iriun)',
    icon: Smartphone,
  },
  {
    type: 'screen',
    label: 'Capture d’écran',
    desc: 'Écran, fenêtre ou onglet',
    icon: Monitor,
  },
  {
    type: 'gameCapture',
    label: 'Capture de jeu',
    desc: 'Jeu en 60 fps avec audio système',
    icon: Gamepad2,
  },
  {
    type: 'guest',
    label: 'Invité duplex',
    desc: 'Intervenant connecté à distance via lien',
    icon: Users,
  },
  {
    type: 'streamLink',
    label: 'Lien / Chaîne',
    desc: 'Flux .m3u8, MP4 ou lien partagé',
    icon: Link2,
  },
  {
    type: 'image',
    label: 'Image / Logo',
    desc: 'Overlay PNG, JPG ou fond',
    icon: ImageIcon,
  },
  {
    type: 'scene',
    label: 'Scène imbriquée',
    desc: 'Intégrer une autre scène dans celle-ci',
    icon: Layers,
  },
  {
    type: 'video',
    label: 'Vidéo locale',
    desc: 'Fichier MP4, WebM, MOV…',
    icon: Film,
  },
  {
    type: 'audio',
    label: 'Audio / MP3',
    desc: 'Musique ou voix en aperçu / direct',
    icon: Music,
  },
  {
    type: 'presentation',
    label: 'PowerPoint / Slides',
    desc: 'Fichier .pptx ou jeu d’images',
    icon: Presentation,
  },
  {
    type: 'lowerThird',
    label: 'Bandeau animé',
    desc: 'Nom et sous-titre présentateur',
    icon: Layers,
  },
  {
    type: 'text',
    label: 'Texte animé',
    desc: 'Titre, alerte ou bandeau défilant',
    icon: Type,
  },
  {
    type: 'clock',
    label: 'Horloge direct',
    desc: 'Heure locale en temps réel',
    icon: Clock,
  },
  {
    type: 'color',
    label: 'Couleur unie',
    desc: 'Fond ou bandeau géométrique',
    icon: Palette,
  },
];

export const SourceModal: React.FC<SourceModalProps> = ({
  mode,
  initialSource,
  defaultType,
  scenes = [],
  currentSceneId,
  onOpenTemplatesGallery,
  onSave,
  onClose,
}) => {
  const initialType: SourceType = initialSource?.type || defaultType || 'camera';
  const [type, setType] = useState<SourceType>(initialType);
  const [name, setName] = useState(
    initialSource?.name ||
      (initialType === 'gameCapture'
        ? 'Capture de jeu'
        : initialType === 'screen'
          ? 'Capture d’écran'
          : 'Nouvelle caméra')
  );
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    initialSource?.facingMode || 'user'
  );
  const [deviceId, setDeviceId] = useState<string>(
    initialSource?.deviceId || ''
  );
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceOption[]>([]);
  const [cameraResolution, setCameraResolution] = useState<
    '' | '2160p' | '1440p' | '1080p' | '720p' | '480p'
  >(initialSource?.cameraResolution || '');
  const [cameraBrightness, setCameraBrightness] = useState(
    initialSource?.cameraBrightness ?? 1
  );
  const [cameraContrast, setCameraContrast] = useState(
    initialSource?.cameraContrast ?? 1
  );
  const [cameraSaturation, setCameraSaturation] = useState(
    initialSource?.cameraSaturation ?? 1
  );
  const [cameraZoom, setCameraZoom] = useState(initialSource?.cameraZoom ?? 1);
  const [cameraRotation, setCameraRotation] = useState<0 | 90 | 180 | 270>(
    initialSource?.cameraRotation ?? 0
  );
  const [refreshingCams, setRefreshingCams] = useState(false);
  const [captureDeviceAudio, setCaptureDeviceAudio] = useState(
    Boolean(initialSource?.captureDeviceAudio)
  );
  const [camPreviewErr, setCamPreviewErr] = useState<string | null>(null);
  const [camPreviewActive, setCamPreviewActive] = useState(false);
  const camPreviewVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const camPreviewStreamRef = React.useRef<MediaStream | null>(null);

  const stopCamPreview = React.useCallback(() => {
    stopStream(camPreviewStreamRef.current);
    camPreviewStreamRef.current = null;
    if (camPreviewVideoRef.current) {
      camPreviewVideoRef.current.srcObject = null;
    }
    setCamPreviewActive(false);
  }, []);

  const loadCameraDevices = React.useCallback(async () => {
    setRefreshingCams(true);
    try {
      const res = await listMediaDevices();
      setCameraDevices(res.cameras);
    } finally {
      setRefreshingCams(false);
    }
  }, []);

  React.useEffect(() => {
    if (type !== 'camera') {
      stopCamPreview();
      return;
    }
    void loadCameraDevices();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const onChange = () => void loadCameraDevices();
    md.addEventListener('devicechange', onChange);
    return () => {
      md.removeEventListener('devicechange', onChange);
    };
  }, [type, loadCameraDevices, stopCamPreview]);

  React.useEffect(() => () => stopCamPreview(), [stopCamPreview]);

  const handleTestCameraPreview = async () => {
    setCamPreviewErr(null);
    stopCamPreview();
    try {
      const s = await startCameraStream(
        facingMode,
        cameraResolution || '720p',
        deviceId || undefined,
        { captureAudio: false }
      );
      camPreviewStreamRef.current = s;
      if (camPreviewVideoRef.current) {
        camPreviewVideoRef.current.srcObject = s;
        await camPreviewVideoRef.current.play().catch(() => {});
      }
      setCamPreviewActive(true);
    } catch (err) {
      setCamPreviewErr(
        err instanceof Error
          ? err.message
          : 'Impossible d’ouvrir ce périphérique. Vérifiez qu’il est libre et actif.'
      );
    }
  };
  const [text, setText] = useState(
    initialSource?.text || 'Session en direct'
  );
  const [subText, setSubText] = useState(
    initialSource?.subText || 'Diffusez depuis n’importe quel écran'
  );
  const [fontSize, setFontSize] = useState(initialSource?.fontSize || 42);
  const [fontFamily, setFontFamily] = useState<TextFontFamily>(
    initialSource?.fontFamily || 'Manrope'
  );
  const [letterSpacing, setLetterSpacing] = useState(
    initialSource?.letterSpacing ?? 0
  );
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>(
    initialSource?.textAlign || 'center'
  );
  const [styleVariant, setStyleVariant] = useState<TextStyleVariant>(
    initialSource?.styleVariant ||
      (initialSource?.type === 'lowerThird' ? 'broadcast' : 'clean')
  );
  const [animation, setAnimation] = useState<TextAnimationType>(
    initialSource?.animation || 'none'
  );
  const [animationSpeed, setAnimationSpeed] = useState(
    initialSource?.animationSpeed ?? 1.0
  );
  const [textColor, setTextColor] = useState(
    initialSource?.textColor || '#F8FAFC'
  );
  const [color, setColor] = useState(initialSource?.color || '#13161B');
  const [bgColor, setBgColor] = useState(initialSource?.bgColor || '#0F131A');
  const [bgOpacity, setBgOpacity] = useState(
    initialSource?.bgOpacity ?? (type === 'text' ? 0 : 0.85)
  );
  const [accentColor, setAccentColor] = useState(
    initialSource?.accentColor || '#3B82F6'
  );
  const [imageUrl, setImageUrl] = useState(initialSource?.imageUrl || '');
  const [mediaId, setMediaId] = useState(initialSource?.mediaId || '');
  const [mediaName, setMediaName] = useState(initialSource?.mediaName || '');
  const [mediaVolume, setMediaVolume] = useState(
    initialSource?.mediaVolume ?? 1
  );
  const [mediaMuted, setMediaMuted] = useState(
    initialSource?.mediaMuted ?? false
  );
  const [mediaLoop, setMediaLoop] = useState(
    initialSource?.mediaLoop ?? (initialSource?.type === 'audio' ? true : false)
  );
  const [slides, setSlides] = useState<PresentationSlide[]>(
    initialSource?.slides || []
  );
  const [activeSlideIndex, setActiveSlideIndex] = useState(
    initialSource?.activeSlideIndex ?? 0
  );
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [parsingSlides, setParsingSlides] = useState(false);
  const [streamUrl, setStreamUrl] = useState(initialSource?.streamUrl || '');
  const [streamUrlError, setStreamUrlError] = useState<string | null>(null);
  const [opacity, setOpacity] = useState(initialSource?.opacity ?? 1);
  const [flipX, setFlipX] = useState(initialSource?.flipX ?? false);
  const [maskShape, setMaskShape] = useState<MaskShape>(
    initialSource?.maskShape || 'rounded'
  );
  const [fitMode, setFitMode] = useState<SourceFitMode>(
    initialSource?.fitMode ||
      (initialSource?.type === 'screen' || initialSource?.type === 'streamLink'
        ? 'contain'
        : 'cover')
  );
  const [borderWidth, setBorderWidth] = useState(
    initialSource?.borderWidth ?? 0
  );
  const [borderColor, setBorderColor] = useState(
    initialSource?.borderColor || '#3B82F6'
  );
  const [templateId, setTemplateId] = useState<string | undefined>(
    initialSource?.templateId
  );
  const [tplCategory, setTplCategory] = useState<string>('Tous');
  const [tplSearch, setTplSearch] = useState<string>('');
  const [tplAnimate, setTplAnimate] = useState<boolean>(true);
  const [tplLargeCards, setTplLargeCards] = useState<boolean>(false);
  const [tplVisibleCount, setTplVisibleCount] = useState<number>(12);
  const [previewReplayKey, setPreviewReplayKey] = useState<number>(0);
  const selectableScenes = scenes.filter((sc) => sc.id !== currentSceneId);
  const [nestedSceneId, setNestedSceneId] = useState<string>(
    initialSource?.nestedSceneId || selectableScenes[0]?.id || ''
  );
  const [chromaKey, setChromaKey] = useState<ChromaKeySettings>(
    initialSource?.chromaKey || {
      enabled: false,
      mode: 'chroma',
      color: '#00C853',
      similarity: 0.36,
      smoothness: 0.14,
      spill: 0.35,
    }
  );
  const [screenSurface, setScreenSurface] = useState<
    'monitor' | 'window' | 'browser'
  >(initialSource?.screenSurface || 'window');
  const [screenAudioEnabled, setScreenAudioEnabled] = useState<boolean>(
    initialSource?.screenAudioEnabled ?? true
  );
  const [screenAudioMuted, setScreenAudioMuted] = useState<boolean>(
    initialSource?.screenAudioMuted ?? false
  );
  const [crop, setCrop] = useState<SourceCrop>({
    top: initialSource?.crop?.top ?? 0,
    right: initialSource?.crop?.right ?? 0,
    bottom: initialSource?.crop?.bottom ?? 0,
    left: initialSource?.crop?.left ?? 0,
  });

  const handleSelectType = (next: SourceType) => {
    setType(next);
    const found = SOURCE_TYPES.find((t) => t.type === next);
    if (found && mode === 'create') {
      setName(found.label);
    }
    if (next === 'text') {
      setBgOpacity(0);
      setStyleVariant('clean');
      setTextAlign('center');
    }
    if (next === 'lowerThird') {
      setBgOpacity(0.88);
      setStyleVariant('broadcast');
      setTextAlign('left');
    }
    if (next === 'clock') setBgOpacity(0.75);
  };

  const applyTemplate = (tplId: string) => {
    const tpl = TEXT_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setTemplateId(tpl.id);
    setType(tpl.sourceType);
    if (mode === 'create') setName(tpl.name);
    setText(tpl.defaults.text);
    setSubText(tpl.defaults.subText || '');
    setFontSize(tpl.defaults.fontSize);
    setPreviewReplayKey((k) => k + 1);
    setFontFamily(tpl.defaults.fontFamily);
    setLetterSpacing(tpl.defaults.letterSpacing);
    setTextColor(tpl.defaults.textColor);
    setBgColor(tpl.defaults.bgColor);
    setBgOpacity(tpl.defaults.bgOpacity);
    setAccentColor(tpl.defaults.accentColor);
    setTextAlign(tpl.defaults.textAlign);
    setStyleVariant(tpl.defaults.styleVariant);
    setMaskShape(tpl.defaults.maskShape);
    setBorderColor(tpl.defaults.borderColor);
    setBorderWidth(tpl.defaults.borderWidth);
    setAnimation(tpl.defaults.animation);
    setAnimationSpeed(tpl.defaults.animationSpeed);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaError(null);
    const stored = registerLocalMedia(file, 'image');
    setMediaId(stored.id);
    setMediaName(`${stored.name} (${formatBytes(stored.size)})`);
    setImageUrl(stored.url);
    if (mode === 'create' && (!name || name === 'Image / Logo')) {
      setName(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleVideoOrAudioUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'video' | 'audio'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaError(null);
    const stored = registerLocalMedia(file, kind);
    setMediaId(stored.id);
    setMediaName(`${stored.name} (${formatBytes(stored.size)})`);
    if (mode === 'create' && (!name || name === 'Vidéo locale' || name === 'Audio / MP3')) {
      setName(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handlePresentationUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setMediaError(null);
    setParsingSlides(true);
    try {
      const first = files[0];
      const lower = first.name.toLowerCase();
      const isImageOnly = Array.from(files).every((f) =>
        f.type.startsWith('image/')
      );
      if (isImageOnly && files.length >= 1) {
        const imgSlides = await imagesToSlides(files);
        const label = `${imgSlides.length} diapositive${imgSlides.length > 1 ? 's' : ''}`;
        const savedPres = registerPresentationMedia(label, imgSlides);
        setMediaId(savedPres.id);
        setSlides(imgSlides);
        setActiveSlideIndex(0);
        setMediaName(label);
      } else {
        const parsed = await parseOfficeFile(first);
        const label = `${first.name} (${parsed.length} page${parsed.length > 1 ? 's' : ''})`;
        const savedPres = registerPresentationMedia(label, parsed, first);
        setMediaId(savedPres.id);
        setSlides(parsed);
        setActiveSlideIndex(0);
        setMediaName(label);
        if (
          mode === 'create' &&
          (!name || name === 'PowerPoint / Slides' || name === 'Présentation')
        ) {
          setName(first.name.replace(/\.[^.]+$/, ''));
        }
        if (
          lower.endsWith('.ppt') ||
          lower.endsWith('.doc') ||
          lower.endsWith('.xls')
        ) {
          return;
        }
      }
    } catch (err) {
      setMediaError(
        err instanceof Error
          ? err.message
          : 'Impossible de lire ce document.'
      );
    } finally {
      setParsingSlides(false);
    }
  };

  const buildPayload = (triggerReplay = false): SceneSource => {
    const tpl = templateId
      ? TEXT_TEMPLATES.find((t) => t.id === templateId)
      : undefined;

    const defaultSize = tpl
      ? {
          x: tpl.defaults.x,
          y: tpl.defaults.y,
          width: tpl.defaults.width,
          height: tpl.defaults.height,
        }
      : type === 'color' || type === 'image'
        ? { x: 0.1, y: 0.1, width: 0.8, height: 0.8 }
        : type === 'lowerThird'
          ? { x: 0.05, y: 0.78, width: 0.42, height: 0.14 }
          : type === 'clock'
            ? { x: 0.78, y: 0.06, width: 0.16, height: 0.08 }
            : type === 'text'
              ? { x: 0.2, y: 0.35, width: 0.6, height: 0.16 }
              : type === 'screen' ||
                  type === 'gameCapture' ||
                  type === 'streamLink' ||
                  type === 'phoneCam' ||
                  type === 'video' ||
                  type === 'presentation' ||
                  type === 'scene'
                ? { x: 0.05, y: 0.08, width: 0.9, height: 0.8 }
                : type === 'audio'
                  ? { x: 0, y: 0, width: 0.1, height: 0.1 }
                  : { x: 0.66, y: 0.54, width: 0.28, height: 0.38 };

    return {
      id: initialSource?.id || `src-${Date.now()}`,
      name: name.trim() || 'Source',
      type,
      visible: initialSource?.visible ?? true,
      locked: initialSource?.locked ?? false,
      x: mode === 'create' && tpl ? defaultSize.x : (initialSource?.x ?? defaultSize.x),
      y: mode === 'create' && tpl ? defaultSize.y : (initialSource?.y ?? defaultSize.y),
      width: mode === 'create' && tpl ? defaultSize.width : (initialSource?.width ?? defaultSize.width),
      height: mode === 'create' && tpl ? defaultSize.height : (initialSource?.height ?? defaultSize.height),
      opacity,
      flipX,
      maskShape,
      fitMode,
      borderWidth,
      borderColor,
      facingMode,
      deviceId: type === 'camera' && deviceId ? deviceId : undefined,
      captureDeviceAudio: type === 'camera' ? captureDeviceAudio : undefined,
      cameraResolution:
        type === 'camera' && cameraResolution ? cameraResolution : undefined,
      cameraBrightness: type === 'camera' ? cameraBrightness : undefined,
      cameraContrast: type === 'camera' ? cameraContrast : undefined,
      cameraSaturation: type === 'camera' ? cameraSaturation : undefined,
      cameraZoom: type === 'camera' ? cameraZoom : undefined,
      cameraRotation: type === 'camera' ? cameraRotation : undefined,
      screenSurface:
        type === 'screen' || type === 'gameCapture' ? screenSurface : undefined,
      screenAudioEnabled:
        type === 'screen' || type === 'gameCapture'
          ? screenAudioEnabled
          : undefined,
      screenAudioMuted:
        type === 'screen' || type === 'gameCapture'
          ? screenAudioMuted
          : undefined,
      imageUrl,
      mediaId: mediaId || undefined,
      mediaName: mediaName || undefined,
      mediaVolume: type === 'video' || type === 'audio' ? mediaVolume : undefined,
      mediaMuted: type === 'video' || type === 'audio' ? mediaMuted : undefined,
      mediaLoop: type === 'video' || type === 'audio' ? mediaLoop : undefined,
      slides: type === 'presentation' ? slides : undefined,
      activeSlideIndex:
        type === 'presentation'
          ? Math.max(0, Math.min(Math.max(0, slides.length - 1), activeSlideIndex))
          : undefined,
      streamUrl: streamUrl.trim() || undefined,
      color,
      text,
      subText,
      fontSize,
      fontFamily,
      letterSpacing,
      textColor,
      bgColor,
      bgOpacity,
      accentColor,
      textAlign,
      styleVariant,
      animation,
      animationSpeed,
      templateId,
      nestedSceneId:
        type === 'scene' ? nestedSceneId || selectableScenes[0]?.id : undefined,
      chromaKey: supportsChromaKey ? chromaKey : undefined,
      crop:
        supportsChromaKey &&
        (crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0)
          ? crop
          : undefined,
      animationTrigger: triggerReplay
        ? performance.now()
        : (initialSource?.animationTrigger ?? performance.now()),
    };
  };

  const parsedStream = type === 'streamLink' ? parseStreamLink(streamUrl) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (type === 'streamLink') {
      const parsed = parseStreamLink(streamUrl);
      if (!parsed) {
        setStreamUrlError(
          'Veuillez saisir un lien https:// valide (ex. flux .m3u8, .mp4, YouTube, Twitch, Kick, Facebook, Vimeo ou Dailymotion).'
        );
        return;
      }
      setStreamUrlError(null);
    }
    onSave(buildPayload(true));
  };

  const isTextLike = type === 'text' || type === 'lowerThird';
  const supportsChromaKey =
    type === 'camera' ||
    type === 'phoneCam' ||
    type === 'guest' ||
    type === 'video' ||
    type === 'screen' ||
    type === 'gameCapture' ||
    type === 'streamLink' ||
    type === 'image' ||
    type === 'scene' ||
    type === 'presentation';
  const relevantTemplates = TEXT_TEMPLATES.filter((t) =>
    mode === 'create' ? true : t.sourceType === type
  );
  const filteredInlineTemplates = relevantTemplates.filter((t) => {
    if (tplCategory !== 'Tous' && t.category !== tplCategory) return false;
    const q = tplSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.defaults.text.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });
  const shownInlineTemplates = filteredInlineTemplates.slice(0, tplVisibleCount);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className={`flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl ${
          isTextLike ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <h2 className="font-[Manrope] text-base font-semibold text-white">
            {mode === 'create' ? 'Ajouter une source' : `Modifier — ${name}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {mode === 'create' && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SOURCE_TYPES.map((item) => {
                const Icon = item.icon;
                const active = type === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleSelectType(item.type)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#3B82F6] bg-[#3B82F6]/15'
                        : 'border-[#262B34] bg-[#181C22] hover:border-[#3A4352]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 mb-1.5 ${
                        active ? 'text-[#60A5FA]' : 'text-[#94A3B8]'
                      }`}
                    />
                    <div className="text-xs font-semibold text-white">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[#94A3B8]">
                      {item.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Large visual animated template picker inside Ajout de source */}
          {isTextLike && (
            <div className="space-y-3 rounded-xl border border-[#232830] bg-[#161A20] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-white">
                    Choisir un modèle de texte ({filteredInlineTemplates.length} / {relevantTemplates.length})
                  </span>
                  <p className="text-[11px] text-[#94A3B8]">
                    Prévisualisez en grand et animez ici avant d’envoyer votre texte adapté vers l’Aperçu
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTplLargeCards((v) => !v)}
                    className={`flex h-8 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                      tplLargeCards
                        ? 'border-[#3B82F6]/60 bg-[#3B82F6]/20 text-[#93C5FD]'
                        : 'border-[#2C333F] bg-[#13161B] text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>{tplLargeCards ? 'Grille 2×' : 'Très grand'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTplAnimate((v) => !v)}
                    className={`flex h-8 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                      tplAnimate
                        ? 'border-[#3B82F6]/60 bg-[#3B82F6]/20 text-[#93C5FD]'
                        : 'border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <Play className="h-3 w-3" />
                    <span>{tplAnimate ? 'Animations ON' : 'Animations OFF'}</span>
                  </button>
                  {onOpenTemplatesGallery && (
                    <button
                      type="button"
                      onClick={onOpenTemplatesGallery}
                      className="flex h-8 items-center gap-1 rounded-md border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-2.5 text-[11px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/25"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Galerie complète</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Search & category chips */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={tplSearch}
                    onChange={(e) => {
                      setTplSearch(e.target.value);
                      setTplVisibleCount(16);
                    }}
                    placeholder="Rechercher un modèle…"
                    className="h-8 w-full rounded-md border border-[#2C333F] bg-[#0D0F12] pl-8 pr-2.5 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                  />
                </div>
                <div className="flex flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                  {TEMPLATE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setTplCategory(cat);
                        setTplVisibleCount(12);
                      }}
                      className={`h-7 shrink-0 rounded-md px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        tplCategory === cat
                          ? 'bg-[#3B82F6] text-white'
                          : 'bg-[#13161B] text-[#94A3B8] hover:text-white border border-[#262B34]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Visual 16:9 animated template cards */}
              <div
                className={`grid max-h-[380px] gap-3 overflow-y-auto pr-1 ${
                  tplLargeCards ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {shownInlineTemplates.map((tpl) => {
                  const d = tpl.defaults;
                  const active = templateId === tpl.id;
                  const isTicker = d.styleVariant === 'ticker';
                  const isLT = tpl.sourceType === 'lowerThird';
                  const animClass = getPreviewAnimClass(d.animation, isTicker, tplAnimate);
                  const textIsDark = isLightHexColor(d.textColor);
                  const cardIsLight = d.bgOpacity >= 0.35 ? isLightHexColor(d.bgColor) : !textIsDark;
                  const stageBg =
                    d.bgOpacity < 0.35 && textIsDark
                      ? 'linear-gradient(135deg,#CBD5E1 0%,#E2E8F0 55%,#94A3B8 100%)'
                      : 'radial-gradient(circle at 30% 20%,#243248 0%,#0F172A 60%,#070B12 100%)';
                  const alphaHex = Math.round(Math.max(0, Math.min(1, d.bgOpacity)) * 255)
                    .toString(16)
                    .padStart(2, '0');
                  const animLabel =
                    ANIMATION_OPTIONS.find((a) => a.id === d.animation)?.label || 'Statique';
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.id)}
                      className={`group flex flex-col overflow-hidden rounded-lg border-2 text-left transition-all ${
                        active
                          ? 'border-[#3B82F6] ring-2 ring-[#3B82F6]/35 bg-[#1B2230]'
                          : 'border-[#262B34] bg-[#13161B] hover:border-[#60A5FA]/70'
                      }`}
                    >
                      <div
                        className={`relative flex w-full overflow-hidden ${
                          tplLargeCards ? 'min-h-[200px] aspect-video' : 'min-h-[145px] aspect-video'
                        }`}
                        style={{ background: stageBg }}
                      >
                        <div className="pointer-events-none absolute inset-[5%] rounded border border-white/10" />
                        <div
                          className={`relative z-10 flex w-full ${
                            isTicker
                              ? 'items-end justify-stretch px-0 pb-3'
                              : isLT
                                ? 'items-end justify-start p-3'
                                : 'items-center justify-center p-4'
                          }`}
                        >
                          <div
                            className={`max-w-full overflow-hidden ${animClass} ${
                              d.styleVariant === 'pill'
                                ? 'rounded-full px-4 py-1.5'
                                : isTicker
                                  ? 'w-full px-4 py-2'
                                  : 'rounded-md px-4 py-2.5'
                            }`}
                            style={{
                              backgroundColor: d.bgOpacity > 0 ? `${d.bgColor}${alphaHex}` : 'transparent',
                              borderTop:
                                d.styleVariant === 'broadcast' ||
                                d.styleVariant === 'ticker' ||
                                d.styleVariant === 'glass'
                                  ? `3px solid ${d.accentColor}`
                                  : undefined,
                              borderLeft:
                                d.styleVariant === 'boxed'
                                  ? `4px solid ${d.accentColor}`
                                  : undefined,
                              border:
                                d.borderWidth > 0
                                  ? `1px solid ${d.borderColor}`
                                  : undefined,
                              textAlign: d.textAlign,
                              width: isTicker ? '100%' : undefined,
                            }}
                          >
                            <div
                              className={`font-bold leading-snug ${
                                tplLargeCards
                                  ? isTicker
                                    ? 'text-lg whitespace-nowrap'
                                    : 'text-2xl'
                                  : isTicker
                                    ? 'text-xs whitespace-nowrap'
                                    : 'text-sm sm:text-base'
                              }`}
                              style={{
                                color: d.textColor,
                                fontFamily: getPreviewFontCss(d.fontFamily),
                                letterSpacing: `${d.letterSpacing * 0.4}px`,
                                textShadow:
                                  d.bgOpacity < 0.25 && !textIsDark
                                    ? '0 2px 8px rgba(0,0,0,0.85)'
                                    : undefined,
                              }}
                            >
                              {d.text}
                            </div>
                            {d.subText && (
                              <div
                                className={`mt-0.5 font-medium ${tplLargeCards ? 'text-sm' : 'text-[11px]'}`}
                                style={{
                                  color: cardIsLight ? '#1E293B' : '#E2E8F0',
                                  fontFamily: getPreviewFontCss(d.fontFamily),
                                }}
                              >
                                {d.subText}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <span className="truncate font-semibold text-white">{tpl.name}</span>
                        <span className="shrink-0 rounded bg-[#1E2530] px-1.5 py-0.5 font-mono text-[10px] text-[#93C5FD]">
                          {animLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
                {filteredInlineTemplates.length === 0 && (
                  <div className="col-span-full py-8 text-center text-xs text-[#94A3B8]">
                    Aucun modèle trouvé pour « {tplSearch} ».
                  </div>
                )}
              </div>

              {shownInlineTemplates.length < filteredInlineTemplates.length && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setTplVisibleCount((c) => c + 12)}
                    className="rounded-md border border-[#3B82F6]/50 bg-[#13161B] px-4 py-1.5 text-xs font-semibold text-[#93C5FD] hover:bg-[#3B82F6] hover:text-white transition-colors"
                  >
                    Afficher plus ({filteredInlineTemplates.length - shownInlineTemplates.length} restants)
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
              Nom de la source
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 text-sm text-white outline-none focus:border-[#3B82F6]"
            />
          </div>

          {type === 'camera' && (
            <div className="space-y-3 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  Réglages de la caméra
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCameraBrightness(1);
                    setCameraContrast(1);
                    setCameraSaturation(1);
                    setCameraZoom(1);
                    setCameraRotation(0);
                  }}
                  className="text-[11px] font-medium text-[#93C5FD] hover:text-white"
                >
                  Réinitialiser l’image
                </button>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs text-[#CBD5E1]">
                    Périphérique vidéo / carte de capture
                  </label>
                  <button
                    type="button"
                    onClick={() => void loadCameraDevices()}
                    className="flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-white"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${refreshingCams ? 'animate-spin' : ''}`}
                    />
                    <span>Rafraîchir</span>
                  </button>
                </div>
                <select
                  value={deviceId}
                  onChange={(e) => {
                    setDeviceId(e.target.value);
                    stopCamPreview();
                    setCamPreviewErr(null);
                  }}
                  className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                >
                  <option value="">Caméra principale (automatique)</option>
                  {cameraDevices.map((cam, idx) => (
                    <option key={cam.deviceId || idx} value={cam.deviceId}>
                      {cam.category && cam.category !== 'camera'
                        ? `[${getVideoDeviceCategoryLabel(cam.category)}] `
                        : ''}
                      {cam.label}
                    </option>
                  ))}
                </select>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#CBD5E1]">
                    <input
                      type="checkbox"
                      checked={captureDeviceAudio}
                      onChange={(e) => setCaptureDeviceAudio(e.target.checked)}
                      className="accent-[#3B82F6]"
                    />
                    <span>Capturer aussi l’audio (carte HDMI / USB)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      camPreviewActive
                        ? stopCamPreview()
                        : void handleTestCameraPreview()
                    }
                    className="rounded-md border border-[#3B82F6]/50 bg-[#3B82F6]/15 px-2.5 py-1 text-[11px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/25"
                  >
                    {camPreviewActive ? 'Arrêter le test' : 'Tester l’aperçu'}
                  </button>
                </div>
                {camPreviewActive && (
                  <div className="mt-2 overflow-hidden rounded-lg border border-[#22C55E]/40 bg-black aspect-video max-h-40 w-full">
                    <video
                      ref={camPreviewVideoRef}
                      muted
                      playsInline
                      autoPlay
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}
                {camPreviewErr && (
                  <p className="mt-1.5 text-[11px] text-[#FCA5A5]">
                    {camPreviewErr}
                  </p>
                )}
                <p className="mt-1.5 text-[10px] leading-relaxed text-[#64748B]">
                  Pour <strong>Iriun Webcam</strong>, <strong>DroidCam</strong> ou{' '}
                  <strong>OBS Virtual Camera</strong> : ouvrez d’abord le logiciel, puis cliquez sur{' '}
                  <strong>Rafraîchir</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs text-[#CBD5E1]">
                    Objectif par défaut (mobile)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFacingMode('user')}
                      className={`min-h-[34px] rounded-md border text-[11px] font-medium ${
                        facingMode === 'user'
                          ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                          : 'border-[#262B34] bg-[#13161B] text-[#94A3B8]'
                      }`}
                    >
                      Frontale
                    </button>
                    <button
                      type="button"
                      onClick={() => setFacingMode('environment')}
                      className={`min-h-[34px] rounded-md border text-[11px] font-medium ${
                        facingMode === 'environment'
                          ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                          : 'border-[#262B34] bg-[#13161B] text-[#94A3B8]'
                      }`}
                    >
                      Arrière
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs text-[#CBD5E1]">
                    Résolution dédiée
                  </label>
                  <select
                    value={cameraResolution}
                    onChange={(e) =>
                      setCameraResolution(
                        e.target.value as
                          | ''
                          | '2160p'
                          | '1440p'
                          | '1080p'
                          | '720p'
                          | '480p'
                      )
                    }
                    className="w-full min-h-[34px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                  >
                    <option value="">Suivre le studio</option>
                    <option value="2160p">4K (2160p)</option>
                    <option value="1440p">QHD (1440p)</option>
                    <option value="1080p">Full HD (1080p)</option>
                    <option value="720p">HD (720p)</option>
                    <option value="480p">SD (480p)</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs text-[#CBD5E1]">
                  <span className="flex items-center gap-1">
                    <RotateCw className="h-3 w-3 text-[#94A3B8]" />
                    <span>Rotation</span>
                  </span>
                  <div className="flex gap-1">
                    {([0, 90, 180, 270] as const).map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setCameraRotation(deg)}
                        className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                          cameraRotation === deg
                            ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                            : 'border-[#262B34] bg-[#13161B] text-[#94A3B8]'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Zoom ({cameraZoom.toFixed(1)}×)
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.1}
                    value={cameraZoom}
                    onChange={(e) => setCameraZoom(parseFloat(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Luminosité ({Math.round(cameraBrightness * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.05}
                    value={cameraBrightness}
                    onChange={(e) =>
                      setCameraBrightness(parseFloat(e.target.value))
                    }
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Contraste ({Math.round(cameraContrast * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.05}
                    value={cameraContrast}
                    onChange={(e) =>
                      setCameraContrast(parseFloat(e.target.value))
                    }
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Saturation ({Math.round(cameraSaturation * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={cameraSaturation}
                    onChange={(e) =>
                      setCameraSaturation(parseFloat(e.target.value))
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </div>
          )}

          {(type === 'screen' || type === 'gameCapture') && (
            <div className="space-y-3 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                {type === 'gameCapture' ? (
                  <Gamepad2 className="h-3.5 w-3.5 text-[#34D399]" />
                ) : (
                  <Monitor className="h-3.5 w-3.5 text-[#60A5FA]" />
                )}
                <span>
                  {type === 'gameCapture'
                    ? 'Capture de jeu (60 fps optimisé + son)'
                    : 'Choix de la fenêtre / capture d’écran'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'window',
                      label: 'Fenêtre',
                      desc: 'Application précise',
                    },
                    {
                      id: 'monitor',
                      label: 'Écran entier',
                      desc: 'Tout le bureau',
                    },
                    {
                      id: 'browser',
                      label: 'Onglet',
                      desc: 'Onglet + son clair',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScreenSurface(opt.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      screenSurface === opt.id
                        ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-white'
                        : 'border-[#262B34] bg-[#13161B] text-[#CBD5E1] hover:border-[#3A4352]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] text-[#94A3B8]">{opt.desc}</div>
                  </button>
                ))}
              </div>

              <div className="space-y-2 rounded-md border border-[#262B34] bg-[#13161B] p-3">
                <label className="flex items-center justify-between gap-3 text-xs text-[#E2E8F0] cursor-pointer">
                  <span className="flex items-center gap-2">
                    <Volume2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                    <span>Inclure le son de la fenêtre / du système</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={screenAudioEnabled}
                    onChange={(e) => setScreenAudioEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#3B82F6]"
                  />
                </label>

                {screenAudioEnabled && (
                  <label className="flex items-center justify-between gap-3 text-xs text-[#CBD5E1] cursor-pointer pt-1 border-t border-[#232830]">
                    <span className="flex items-center gap-2">
                      <VolumeX className="h-3.5 w-3.5 text-[#F87171]" />
                      <span>Couper ce son (muet)</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={screenAudioMuted}
                      onChange={(e) => setScreenAudioMuted(e.target.checked)}
                      className="h-4 w-4 accent-[#E53935]"
                    />
                  </label>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                En cliquant sur <strong>{mode === 'create' ? 'Ajouter à la scène' : 'Enregistrer'}</strong>, votre navigateur ouvrira le sélecteur de fenêtres pour choisir exactement la fenêtre à diffuser. Vous pourrez couper ou rallumer son son à tout moment depuis la liste des sources ou le mixeur audio.
              </p>
            </div>
          )}

          {type === 'streamLink' && (
            <div className="space-y-2.5 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                  Lien du direct ou de la chaîne à diffuser
                </label>
                <input
                  type="url"
                  value={streamUrl}
                  onChange={(e) => {
                    setStreamUrl(e.target.value);
                    if (streamUrlError) setStreamUrlError(null);
                  }}
                  placeholder="https://.../flux.m3u8, .mp4, YouTube, Twitch, Kick, Facebook..."
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 font-mono text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                />
                {streamUrlError && (
                  <p className="mt-1.5 text-[11px] text-[#FCA5A5]">
                    {streamUrlError}
                  </p>
                )}
              </div>

              {parsedStream && (
                <div
                  className={`rounded-md border px-3 py-2 text-[11px] leading-relaxed ${
                    parsedStream.canvasDirect
                      ? 'border-[#16A34A]/40 bg-[#0F1E15] text-[#86EFAC]'
                      : 'border-[#3B82F6]/40 bg-[#131C2B] text-[#BFDBFE]'
                  }`}
                >
                  <div className="font-semibold">
                    Source détectée : {parsedStream.providerLabel}
                  </div>
                  <p className="mt-0.5 text-[#CBD5E1]">
                    {parsedStream.canvasDirect
                      ? 'Flux direct compatible : l’image s’affiche directement dans le canvas et peut être enregistrée/diffusée (selon les droits CORS du serveur source).'
                      : 'Lecteur intégré : par sécurité des plateformes, ce flux externe s’ouvre dans le lecteur intégré du studio (ou dans « Chaînes »). Utilisez le bouton « Ouvrir sur YouTube » si l’éditeur restreint la lecture intégrée, ou la capture d’écran/onglet audio pour le rediffuser.'}
                  </p>
                </div>
              )}

              {!parsedStream && (
                <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                  Les liens directs <span className="font-mono text-[#CBD5E1]">.m3u8</span> (HLS) et{' '}
                  <span className="font-mono text-[#CBD5E1]">.mp4/.webm</span> sont intégrés au canvas en direct. Les liens YouTube, YouTube Music, Twitch, Kick, Facebook Live, Vimeo et Dailymotion s’ouvrent dans le lecteur intégré ou le mur de suivi.
                </p>
              )}
            </div>
          )}

          {type === 'image' && (
            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-[#CBD5E1]">
                Importer une image depuis votre appareil
              </label>
              <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#3A4352] bg-[#181C22] px-4 py-3 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white">
                <Upload className="h-4 w-4" />
                <span>Choisir un fichier PNG / JPG / WebP</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              {imageUrl && (
                <div className="space-y-1.5 overflow-hidden rounded-lg border border-[#262B34] bg-[#090B0E] p-2">
                  <img
                    src={imageUrl}
                    alt="Aperçu"
                    className="mx-auto max-h-32 rounded object-contain"
                  />
                  {mediaId && (
                    <div className="text-center text-[10px] text-[#4ADE80]">
                      Lien conservé localement — chargé automatiquement au démarrage
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {type === 'scene' && (
            <div className="space-y-2.5 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Layers className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>Scène à imbriquer</span>
              </div>
              {selectableScenes.length === 0 ? (
                <p className="text-[11px] text-[#94A3B8]">
                  Créez au moins une autre scène pour pouvoir l’imbriquer ici.
                </p>
              ) : (
                <>
                  <select
                    value={nestedSceneId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setNestedSceneId(nextId);
                      const target = selectableScenes.find(
                        (sc) => sc.id === nextId
                      );
                      if (
                        target &&
                        mode === 'create' &&
                        (!name || name === 'Scène imbriquée')
                      ) {
                        setName(`Scène · ${target.name}`);
                      }
                    }}
                    className="w-full min-h-[38px] rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                  >
                    {selectableScenes.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name} ({sc.sources.length} source
                        {sc.sources.length > 1 ? 's' : ''})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#94A3B8]">
                    La scène sélectionnée est rendue en direct comme une source classique : vous pouvez la déplacer, la redimensionner, lui appliquer un masque ou une incrustation.
                  </p>
                </>
              )}
            </div>
          )}

          {type === 'video' && (
            <div className="space-y-3 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <label className="block text-xs font-semibold text-white">
                Importer un fichier vidéo (MP4, WebM, MOV)
              </label>
              <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#3A4352] bg-[#13161B] px-4 py-3 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white">
                <Film className="h-4 w-4 text-[#60A5FA]" />
                <span>
                  {mediaName || 'Choisir une vidéo depuis cet appareil'}
                </span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => handleVideoOrAudioUpload(e, 'video')}
                  className="hidden"
                />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Volume ({Math.round(mediaVolume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={mediaVolume}
                    onChange={(e) => setMediaVolume(parseFloat(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <div className="flex items-center gap-4 pt-3 text-xs text-[#CBD5E1]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mediaLoop}
                      onChange={(e) => setMediaLoop(e.target.checked)}
                      className="h-4 w-4 accent-[#3B82F6]"
                    />
                    Lire en boucle
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mediaMuted}
                      onChange={(e) => setMediaMuted(e.target.checked)}
                      className="h-4 w-4 accent-[#3B82F6]"
                    />
                    Muet
                  </label>
                </div>
              </div>
              {mediaId && (
                <p className="text-[10px] text-[#4ADE80]">
                  Lien conservé localement — cette vidéo sera prête directement au prochain démarrage.
                </p>
              )}
              <p className="text-[11px] text-[#94A3B8]">
                La vidéo reste d’abord en aperçu avec lecture/pause indépendante avant d’appuyer sur <strong>Transition</strong>.
              </p>
            </div>
          )}

          {type === 'audio' && (
            <div className="space-y-3 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <label className="block text-xs font-semibold text-white">
                Importer un fichier audio (MP3, WAV, M4A, OGG)
              </label>
              <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#3A4352] bg-[#13161B] px-4 py-3 text-xs font-medium text-[#CBD5E1] hover:border-[#22C55E] hover:text-white">
                <Music className="h-4 w-4 text-[#22C55E]" />
                <span>
                  {mediaName || 'Choisir un fichier MP3 / audio'}
                </span>
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                  onChange={(e) => handleVideoOrAudioUpload(e, 'audio')}
                  className="hidden"
                />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Volume ({Math.round(mediaVolume * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={mediaVolume}
                    onChange={(e) => setMediaVolume(parseFloat(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <div className="flex items-center gap-4 pt-3 text-xs text-[#CBD5E1]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mediaLoop}
                      onChange={(e) => setMediaLoop(e.target.checked)}
                      className="h-4 w-4 accent-[#22C55E]"
                    />
                    Lire en boucle
                  </label>
                </div>
              </div>
              {mediaId && (
                <p className="text-[10px] text-[#4ADE80]">
                  Lien conservé localement — ce fichier audio sera prêt directement au prochain démarrage.
                </p>
              )}
              <p className="text-[11px] text-[#94A3B8]">
                Vous pouvez pré-écouter ce MP3 dans <strong>Sources</strong> en aperçu, puis le faire passer en direct avec <strong>Transition</strong> (il sera intégré à l’enregistrement et au flux).
              </p>
            </div>
          )}

          {type === 'presentation' && (
            <div className="space-y-3 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <label className="block text-xs font-semibold text-white">
                Importer un document Office (PowerPoint, Word, Excel), PDF ou images
              </label>
              <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#3A4352] bg-[#13161B] px-4 py-3 text-xs font-medium text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white">
                <Presentation className="h-4 w-4 text-[#93C5FD]" />
                <span>
                  {parsingSlides
                    ? 'Lecture du document…'
                    : mediaName ||
                      'PowerPoint (.pptx), Word (.docx), Excel (.xlsx), PDF, ODP/ODT/ODS, CSV, TXT…'}
                </span>
                <input
                  type="file"
                  accept=".pptx,.ppsx,.potx,.pptm,.ppt,.docx,.docm,.dotx,.doc,.xlsx,.xlsm,.xltx,.xls,.odp,.odt,.ods,.pdf,.csv,.tsv,.txt,.md,.rtf,.html,.htm,image/*"
                  multiple
                  onChange={(e) => void handlePresentationUpload(e)}
                  className="hidden"
                />
              </label>
              <p className="text-[10px] text-[#94A3B8]">
                Formats lus localement : PowerPoint (.pptx/.ppsx), Word (.docx), Excel (.xlsx), OpenDocument (.odp/.odt/.ods), PDF, CSV, TXT, RTF, HTML et jeux d’images.
              </p>
              {mediaError && (
                <p className="rounded-md border border-[#E53935]/40 bg-[#1F1214] px-3 py-2 text-[11px] text-[#FCA5A5]">
                  {mediaError}
                </p>
              )}
              {slides.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] text-[#4ADE80]">
                    {slides.length} diapositive{slides.length > 1 ? 's' : ''} prête{slides.length > 1 ? 's' : ''}
                    {mediaId ? ' · lien conservé pour le démarrage automatique' : ''} — changez de slide dans <strong>Sources</strong> avant d’appuyer sur Transition.
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {slides.slice(0, 16).map((sl, i) => (
                      <button
                        key={sl.id}
                        type="button"
                        onClick={() => setActiveSlideIndex(i)}
                        className={`min-w-[74px] shrink-0 overflow-hidden rounded border p-1.5 text-left text-[10px] ${
                          activeSlideIndex === i
                            ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                            : 'border-[#262B34] bg-[#0D0F12] text-[#94A3B8]'
                        }`}
                      >
                        <div className="font-mono text-[9px] text-[#60A5FA]">
                          Slide {i + 1}
                        </div>
                        <div className="truncate font-medium">{sl.title}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {isTextLike && (
            <div className="space-y-4">
              {/* Large live 16:9 animated preview BEFORE sending to Aperçu */}
              {(() => {
                const isTicker = styleVariant === 'ticker';
                const textIsDark = isLightHexColor(textColor);
                const cardIsLight = bgOpacity >= 0.35 ? isLightHexColor(bgColor) : !textIsDark;
                const stageBg =
                  bgOpacity < 0.35 && textIsDark
                    ? 'linear-gradient(135deg,#CBD5E1 0%,#E2E8F0 55%,#94A3B8 100%)'
                    : 'radial-gradient(circle at 30% 20%,#243248 0%,#0F172A 60%,#070B12 100%)';
                const alphaHex = Math.round(Math.max(0, Math.min(1, bgOpacity)) * 255)
                  .toString(16)
                  .padStart(2, '0');
                const activeAnimClass = getPreviewAnimClass(animation, isTicker, true);
                return (
                  <div className="overflow-hidden rounded-xl border border-[#2C333F] bg-[#0B0E14] shadow-xl">
                    <div className="flex items-center justify-between gap-2 border-b border-[#232830] bg-[#151921] px-3.5 py-2 text-[11px]">
                      <span className="font-semibold text-[#E2E8F0]">
                        Aperçu en grand de votre texte adapté (non envoyé à l’Aperçu tant que non validé)
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewReplayKey((k) => k + 1)}
                        className="flex items-center gap-1 rounded border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-2.5 py-1 text-[11px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/25"
                      >
                        <Play className="h-3 w-3" />
                        <span>Rejouer</span>
                      </button>
                    </div>
                    <div
                      className="relative flex aspect-video min-h-[210px] max-h-[290px] w-full overflow-hidden"
                      style={{ background: stageBg }}
                    >
                      <div className="pointer-events-none absolute inset-[5%] rounded border border-white/15" />
                      <div
                        className={`relative z-10 flex w-full ${
                          isTicker
                            ? 'items-end justify-stretch px-0 pb-5'
                            : type === 'lowerThird'
                              ? 'items-end justify-start p-5'
                              : 'items-center justify-center p-6'
                        }`}
                      >
                        <div
                          key={`${previewReplayKey}-${animation}-${styleVariant}-${animationSpeed}`}
                          className={`max-w-full overflow-hidden ${activeAnimClass} ${
                            styleVariant === 'pill'
                              ? 'rounded-full px-6 py-2.5'
                              : isTicker
                                ? 'w-full px-6 py-3'
                                : 'rounded-lg px-6 py-3.5'
                          } ${styleVariant === 'glass' ? 'backdrop-blur-md' : ''}`}
                          style={{
                            backgroundColor: bgOpacity > 0 ? `${bgColor}${alphaHex}` : 'transparent',
                            borderTop:
                              styleVariant === 'broadcast' ||
                              styleVariant === 'ticker' ||
                              styleVariant === 'glass'
                                ? `4px solid ${accentColor}`
                                : undefined,
                            borderLeft:
                              styleVariant === 'boxed'
                                ? `5px solid ${accentColor}`
                                : undefined,
                            border:
                              borderWidth > 0 ? `${Math.max(1, Math.min(3, borderWidth * 0.5))}px solid ${borderColor}` : undefined,
                            boxShadow: bgOpacity > 0 ? '0 14px 36px rgba(0,0,0,0.5)' : undefined,
                            textAlign,
                            width: isTicker ? '100%' : undefined,
                            animationDuration:
                              animation === 'marquee' || isTicker
                                ? `${Math.max(3, animationSpeed)}s`
                                : animation === 'pulse'
                                  ? `${Math.max(0.8, animationSpeed)}s`
                                  : undefined,
                          }}
                        >
                          <div
                            className={`font-bold leading-snug ${
                              isTicker ? 'text-xl whitespace-nowrap' : 'text-2xl sm:text-3xl'
                            }`}
                            style={{
                              color: textColor,
                              fontFamily: getPreviewFontCss(fontFamily),
                              letterSpacing: `${letterSpacing * 0.65}px`,
                              textShadow:
                                bgOpacity < 0.25 && !textIsDark
                                  ? '0 2px 10px rgba(0,0,0,0.85)'
                                  : undefined,
                            }}
                          >
                            {text || 'Votre texte ici'}
                          </div>
                          {subText && (
                            <div
                              className="mt-1 text-sm sm:text-base font-medium"
                              style={{
                                color: cardIsLight ? '#1E293B' : '#E2E8F0',
                                fontFamily: getPreviewFontCss(fontFamily),
                              }}
                            >
                              {subText}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                    {type === 'lowerThird' ? 'Titre principal' : 'Texte affiché'}
                  </label>
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Modifiez le texte ici…"
                    className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 text-sm text-white outline-none focus:border-[#3B82F6]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#CBD5E1]">
                    Sous-titre (optionnel)
                  </label>
                  <input
                    type="text"
                    value={subText}
                    onChange={(e) => setSubText(e.target.value)}
                    placeholder="Ex. Nom, rôle ou description…"
                    className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 text-sm text-white outline-none focus:border-[#3B82F6]"
                  />
                </div>
              </div>

              {/* Visual Live Animation Selector */}
              <div className="rounded-lg border border-[#232830] bg-[#181C22] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-white">
                    Choisir l’animation (aperçu en direct sur chaque carte)
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">
                    {ANIMATION_OPTIONS.find((a) => a.id === animation)?.desc}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {ANIMATION_OPTIONS.map((opt) => {
                    const demoClass = getPreviewAnimClass(opt.id, opt.id === 'marquee', true);
                    const isSelected = animation === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setAnimation(opt.id);
                          setPreviewReplayKey((k) => k + 1);
                        }}
                        className={`flex flex-col overflow-hidden rounded-lg border-2 text-left transition-all ${
                          isSelected
                            ? 'border-[#3B82F6] bg-[#3B82F6]/15 ring-1 ring-[#3B82F6]/40'
                            : 'border-[#2C333F] bg-[#13161B] hover:border-[#60A5FA]/70'
                        }`}
                      >
                        <div className="relative flex h-16 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#1E293B] to-[#0B0F17] px-2">
                          <span
                            className={`rounded bg-[#3B82F6]/90 px-2.5 py-1 text-[11px] font-bold text-white shadow whitespace-nowrap ${demoClass}`}
                            style={{
                              animationDuration:
                                opt.id === 'marquee' ? '3.5s' : opt.id === 'pulse' ? '1.6s' : '2.4s',
                            }}
                          >
                            JT 2026
                          </span>
                        </div>
                        <div className="px-2.5 py-1.5">
                          <div className="text-xs font-semibold text-white">{opt.label}</div>
                          <div className="truncate text-[10px] text-[#94A3B8]">{opt.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {animation !== 'none' && (
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs text-[#94A3B8]">
                      <span>
                        {animation === 'marquee'
                          ? 'Durée d’un défilement complet'
                          : animation === 'pulse'
                            ? 'Vitesse de pulsation'
                            : 'Durée de l’animation d’entrée'}
                      </span>
                      <span className="font-mono tabular-nums text-[#E2E8F0]">
                        {animationSpeed.toFixed(1)} s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={animation === 'marquee' ? 3 : 0.4}
                      max={animation === 'marquee' ? 20 : 4}
                      step={animation === 'marquee' ? 0.5 : 0.1}
                      value={animationSpeed}
                      onChange={(e) =>
                        setAnimationSpeed(parseFloat(e.target.value))
                      }
                      className="studio-slider studio-slider-accent w-full"
                    />
                  </div>
                )}
              </div>

              {/* Typography & Style */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Police
                  </label>
                  <select
                    value={fontFamily}
                    onChange={(e) =>
                      setFontFamily(e.target.value as TextFontFamily)
                    }
                    className="w-full min-h-[36px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Style de présentation
                  </label>
                  <select
                    value={styleVariant}
                    onChange={(e) =>
                      setStyleVariant(e.target.value as TextStyleVariant)
                    }
                    className="w-full min-h-[36px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                  >
                    {STYLE_VARIANT_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Taille police ({fontSize}px)
                  </label>
                  <input
                    type="range"
                    min={18}
                    max={96}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Espacement lettres ({letterSpacing}px)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={0.5}
                    value={letterSpacing}
                    onChange={(e) => setLetterSpacing(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>

                <div className="flex items-center gap-4">
                  <div>
                    <label className="mb-1 block text-xs text-[#94A3B8]">
                      Texte
                    </label>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      className="h-8 w-12 cursor-pointer rounded border border-[#2C333F] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#94A3B8]">
                      Accent
                    </label>
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="h-8 w-12 cursor-pointer rounded border border-[#2C333F] bg-transparent"
                    />
                  </div>
                </div>

                {type === 'text' && (
                  <div>
                    <label className="mb-1 block text-xs text-[#94A3B8]">
                      Alignement
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'left', label: 'Gauche' },
                          { id: 'center', label: 'Centre' },
                          { id: 'right', label: 'Droite' },
                        ] as const
                      ).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setTextAlign(a.id)}
                          className={`min-h-[32px] rounded-md border text-[11px] font-medium ${
                            textAlign === a.id
                              ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                              : 'border-[#262B34] bg-[#181C22] text-[#94A3B8]'
                          }`}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {(type === 'color' || isTextLike || type === 'clock') && (
            <div className="grid grid-cols-2 gap-3 border-t border-[#232830] pt-3">
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  Couleur de fond
                </label>
                <input
                  type="color"
                  value={type === 'color' ? color : bgColor}
                  onChange={(e) =>
                    type === 'color'
                      ? setColor(e.target.value)
                      : setBgColor(e.target.value)
                  }
                  className="h-8 w-14 cursor-pointer rounded border border-[#2C333F] bg-transparent"
                />
              </div>
              {type !== 'color' && (
                <div>
                  <label className="mb-1 block text-xs text-[#94A3B8]">
                    Opacité fond ({Math.round(bgOpacity * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={bgOpacity}
                    onChange={(e) => setBgOpacity(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
              )}
            </div>
          )}

          {/* Transform & appearance */}
          <div className="grid grid-cols-1 gap-3 border-t border-[#232830] pt-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                Forme du masque
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'none', label: 'Carré' },
                    { id: 'rounded', label: 'Arrondi' },
                    { id: 'circle', label: 'Cercle' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMaskShape(m.id)}
                    className={`min-h-[34px] rounded-md border text-xs font-medium ${
                      maskShape === m.id
                        ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                        : 'border-[#262B34] bg-[#181C22] text-[#94A3B8]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {(type === 'camera' ||
              type === 'phoneCam' ||
              type === 'screen' ||
              type === 'guest' ||
              type === 'streamLink' ||
              type === 'image' ||
              type === 'scene') && (
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                  Ajustement au format de l’écran
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'cover', label: 'Remplir (sans bandes)' },
                      { id: 'contain', label: 'Ajuster (image entière)' },
                      { id: 'stretch', label: 'Étirer (cadre exact)' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFitMode(f.id)}
                      className={`min-h-[34px] rounded-md border px-2 text-xs font-medium ${
                        fitMode === f.id
                          ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                          : 'border-[#262B34] bg-[#181C22] text-[#94A3B8]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs text-[#CBD5E1]">
                Opacité globale ({Math.round(opacity * 100)}%)
              </label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="studio-slider w-full"
              />
              <label className="mt-2 flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={flipX}
                  onChange={(e) => setFlipX(e.target.checked)}
                  className="h-4 w-4 accent-[#3B82F6]"
                />
                Effet miroir (inverser horizontalement)
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Bordure ({borderWidth}px)
              </label>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={borderWidth}
                onChange={(e) => setBorderWidth(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#94A3B8]">
                Couleur de bordure
              </label>
              <input
                type="color"
                value={borderColor}
                onChange={(e) => setBorderColor(e.target.value)}
                className="h-8 w-14 cursor-pointer rounded border border-[#2C333F] bg-transparent"
              />
            </div>
          </div>

          {supportsChromaKey && (
            <div className="space-y-3 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[#4ADE80]" />
                  <span className="text-xs font-semibold text-white">
                    Incrustation (Fond vert / bleu / luma)
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#94A3B8]">
                  {chromaKey.enabled
                    ? chromaKey.mode === 'luma'
                      ? 'Luma actif'
                      : 'Chroma actif'
                    : 'Désactivée'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() =>
                    setChromaKey((prev) => ({ ...prev, enabled: false }))
                  }
                  className={`min-h-[34px] rounded-md border text-[11px] font-medium transition-colors ${
                    !chromaKey.enabled
                      ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                      : 'border-[#262B34] bg-[#13161B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Désactivé
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setChromaKey({
                      enabled: true,
                      mode: 'chroma',
                      color: '#00C853',
                      similarity: 0.36,
                      smoothness: 0.14,
                      spill: 0.35,
                    })
                  }
                  className={`min-h-[34px] rounded-md border text-[11px] font-medium transition-colors ${
                    chromaKey.enabled &&
                    chromaKey.mode === 'chroma' &&
                    chromaKey.color.toLowerCase() === '#00c853'
                      ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#86EFAC]'
                      : 'border-[#262B34] bg-[#13161B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Fond vert
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setChromaKey({
                      enabled: true,
                      mode: 'chroma',
                      color: '#0047FF',
                      similarity: 0.36,
                      smoothness: 0.14,
                      spill: 0.35,
                    })
                  }
                  className={`min-h-[34px] rounded-md border text-[11px] font-medium transition-colors ${
                    chromaKey.enabled &&
                    chromaKey.mode === 'chroma' &&
                    chromaKey.color.toLowerCase() === '#0047ff'
                      ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD]'
                      : 'border-[#262B34] bg-[#13161B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Fond bleu
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setChromaKey({
                      enabled: true,
                      mode: 'luma',
                      color: '#000000',
                      similarity: 0.18,
                      smoothness: 0.1,
                      spill: 0,
                    })
                  }
                  className={`min-h-[34px] rounded-md border text-[11px] font-medium transition-colors ${
                    chromaKey.enabled && chromaKey.mode === 'luma'
                      ? 'border-[#CBD5E1] bg-[#2C333F] text-white'
                      : 'border-[#262B34] bg-[#13161B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Noir luma
                </button>
              </div>

              {chromaKey.enabled && (
                <div className="space-y-3 pt-1">
                  {chromaKey.mode === 'chroma' && (
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-xs text-[#CBD5E1]">
                        Couleur clé à supprimer
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-[#94A3B8]">
                          {chromaKey.color.toUpperCase()}
                        </span>
                        <input
                          type="color"
                          value={chromaKey.color}
                          onChange={(e) =>
                            setChromaKey((prev) => ({
                              ...prev,
                              color: e.target.value,
                            }))
                          }
                          className="h-7 w-11 cursor-pointer rounded border border-[#2C333F] bg-transparent"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] text-[#94A3B8]">
                        <span>Similarité</span>
                        <span className="font-mono tabular-nums text-[#E2E8F0]">
                          {Math.round(chromaKey.similarity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={0.85}
                        step={0.01}
                        value={chromaKey.similarity}
                        onChange={(e) =>
                          setChromaKey((prev) => ({
                            ...prev,
                            similarity: parseFloat(e.target.value),
                          }))
                        }
                        className="studio-slider studio-slider-accent w-full"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] text-[#94A3B8]">
                        <span>Douceur bord</span>
                        <span className="font-mono tabular-nums text-[#E2E8F0]">
                          {Math.round(chromaKey.smoothness * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.01}
                        max={0.4}
                        step={0.01}
                        value={chromaKey.smoothness}
                        onChange={(e) =>
                          setChromaKey((prev) => ({
                            ...prev,
                            smoothness: parseFloat(e.target.value),
                          }))
                        }
                        className="studio-slider w-full"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] text-[#94A3B8]">
                        <span>Anti-débord.</span>
                        <span className="font-mono tabular-nums text-[#E2E8F0]">
                          {Math.round(chromaKey.spill * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={chromaKey.spill}
                        onChange={(e) =>
                          setChromaKey((prev) => ({
                            ...prev,
                            spill: parseFloat(e.target.value),
                          }))
                        }
                        className="studio-slider w-full"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {supportsChromaKey && (
            <div className="space-y-3 rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Crop className="h-3.5 w-3.5 text-[#34D399]" />
                  <span>Rognage des bords (Crop)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCrop({ top: 0.08, right: 0.08, bottom: 0.08, left: 0.08 })
                    }
                    className="rounded border border-[#2C333F] bg-[#13161B] px-2 py-0.5 text-[10px] text-[#CBD5E1] hover:text-white"
                  >
                    8%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCrop({ top: 0, right: 0, bottom: 0, left: 0 })
                    }
                    className="rounded border border-[#2C333F] bg-[#13161B] px-2 py-0.5 text-[10px] text-[#94A3B8] hover:text-white"
                  >
                    Réinitialiser
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { key: 'top', label: 'Haut' },
                    { key: 'bottom', label: 'Bas' },
                    { key: 'left', label: 'Gauche' },
                    { key: 'right', label: 'Droite' },
                  ] as const
                ).map((side) => (
                  <div key={side.key}>
                    <div className="mb-1 flex justify-between text-[11px] text-[#94A3B8]">
                      <span>{side.label}</span>
                      <span className="font-mono text-[#34D399]">
                        {Math.round(crop[side.key] * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.45}
                      step={0.01}
                      value={crop[side.key]}
                      onChange={(e) =>
                        setCrop((prev) => ({
                          ...prev,
                          [side.key]: Number(e.target.value),
                        }))
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-[#64748B]">
                Astuce : vous pouvez aussi rogner directement à la souris depuis l’aperçu (bouton « Rogner » ou clic droit sur la source).
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#232830] px-5 py-3">
          <div>
            {mode === 'edit' && isTextLike && animation !== 'none' && (
              <button
                type="button"
                onClick={() => onSave(buildPayload(true))}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#181C22] px-3 text-xs font-medium text-[#CBD5E1] hover:text-white"
              >
                <Play className="h-3 w-3" />
                <span>Rejouer</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-[#2C333F] px-4 py-2 text-xs font-medium text-[#CBD5E1] hover:bg-[#1E232B]"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-[#3B82F6] px-5 py-2 text-xs font-medium text-white hover:bg-[#2563EB]"
            >
              {mode === 'create' ? 'Ajouter à la scène' : 'Enregistrer'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
