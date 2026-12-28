export interface CaptureCapabilities {
  hasCamera: boolean;
  hasMicrophone: boolean;
  hasScreenShare: boolean;
  isMobile: boolean;
  isIOS: boolean;
  isAndroid: boolean;
}

export function detectCapabilities(): CaptureCapabilities {
  const ua =
    typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (typeof navigator !== 'undefined' &&
      navigator.platform === 'MacIntel' &&
      navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(ua);
  const isMobile = isIOS || isAndroid || /mobile/.test(ua);

  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  return {
    hasCamera: !!md?.getUserMedia,
    hasMicrophone: !!md?.getUserMedia,
    hasScreenShare: !!md?.getDisplayMedia,
    isMobile,
    isIOS,
    isAndroid,
  };
}

export type VideoDeviceCategory = 'virtual' | 'captureCard' | 'camera';

export function classifyVideoDevice(label: string): VideoDeviceCategory {
  const low = (label || '').toLowerCase();
  if (
    /iriun|droidcam|obs virtual|virtual cam|manycam|snap camera|camo|ndi virtual|xsplit|vcam|epoccam|ivcam|mmhmm|splitcam/.test(
      low
    )
  ) {
    return 'virtual';
  }
  if (
    /capture|elgato|cam link|camlink|avermedia|magewell|blackmagic|decklink|hdmi|usb video|usb3\.0|usb 3|game capture|uvc|video grabber|ezcap|mirabox/.test(
      low
    )
  ) {
    return 'captureCard';
  }
  return 'camera';
}

export function getVideoDeviceCategoryLabel(cat: VideoDeviceCategory): string {
  if (cat === 'virtual') return 'Webcam virtuelle';
  if (cat === 'captureCard') return 'Carte de capture';
  return 'Caméra';
}

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
  kind: 'videoinput' | 'audioinput' | 'audiooutput';
  category?: VideoDeviceCategory;
}

export interface EnumeratedMediaDevices {
  cameras: MediaDeviceOption[];
  microphones: MediaDeviceOption[];
  speakers: MediaDeviceOption[];
  hasLabels: boolean;
}

export async function listMediaDevices(): Promise<EnumeratedMediaDevices> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.enumerateDevices
  ) {
    return { cameras: [], microphones: [], speakers: [], hasLabels: false };
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const cameras: MediaDeviceOption[] = [];
  const microphones: MediaDeviceOption[] = [];
  const speakers: MediaDeviceOption[] = [];
  let hasLabels = false;

  devices.forEach((d) => {
    if (d.label) hasLabels = true;
    if (d.kind === 'videoinput') {
      const label = d.label || `Caméra / Capture ${cameras.length + 1}`;
      cameras.push({
        deviceId: d.deviceId,
        label,
        kind: 'videoinput',
        category: classifyVideoDevice(label),
      });
    } else if (d.kind === 'audioinput') {
      microphones.push({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${microphones.length + 1}`,
        kind: 'audioinput',
      });
    } else if (d.kind === 'audiooutput') {
      speakers.push({
        deviceId: d.deviceId,
        label: d.label || `Sortie audio ${speakers.length + 1}`,
        kind: 'audiooutput',
      });
    }
  });

  return { cameras, microphones, speakers, hasLabels };
}

export async function requestMediaPermissions(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) return;
  try {
    const tmp = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
    stopStream(tmp);
  } catch {
    try {
      const vOnly = await navigator.mediaDevices.getUserMedia({ video: true });
      stopStream(vOnly);
    } catch {
      // ignore
    }
    try {
      const aOnly = await navigator.mediaDevices.getUserMedia({ audio: true });
      stopStream(aOnly);
    } catch {
      // ignore
    }
  }
}

export async function startCameraStream(
  facingMode: 'user' | 'environment',
  resolution: '2160p' | '1440p' | '1080p' | '720p' | '480p',
  deviceId?: string,
  options: { captureAudio?: boolean } = {}
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      'Votre navigateur ne prend pas en charge l’accès à la caméra.'
    );
  }

  const targetW =
    resolution === '2160p'
      ? 3840
      : resolution === '1440p'
        ? 2560
        : resolution === '1080p'
          ? 1920
          : resolution === '720p'
            ? 1280
            : 854;
  const targetH =
    resolution === '2160p'
      ? 2160
      : resolution === '1440p'
        ? 1440
        : resolution === '1080p'
          ? 1080
          : resolution === '720p'
            ? 720
            : 480;

  const wantAudio = Boolean(options.captureAudio);

  // Progressive attempts so virtual cameras (Iriun, DroidCam, OBS Virtual Cam)
  // and HDMI/USB capture cards never fail due to strict resolution/fps constraints
  const attempts: MediaStreamConstraints[] = deviceId
    ? [
        {
          video: {
            deviceId: { exact: deviceId },
            width: { ideal: targetW },
            height: { ideal: targetH },
            frameRate: { ideal: 30 },
          },
          audio: wantAudio,
        },
        {
          video: {
            deviceId: { exact: deviceId },
            width: { ideal: targetW },
            height: { ideal: targetH },
          },
          audio: false,
        },
        {
          // Crucial for Iriun Webcam, DroidCam, OBS Virtual Camera, capture cards
          video: {
            deviceId: { exact: deviceId },
          },
          audio: false,
        },
        {
          video: {
            deviceId: { ideal: deviceId },
          },
          audio: false,
        },
      ]
    : [
        {
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: targetW },
            height: { ideal: targetH },
            frameRate: { ideal: 30 },
          },
          audio: wantAudio,
        },
        {
          video: {
            facingMode: { ideal: facingMode },
          },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

  let lastErr: unknown = null;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const vt = stream.getVideoTracks()[0];
      if (vt && 'contentHint' in vt) vt.contentHint = 'motion';
      return stream;
    } catch (err) {
      lastErr = err;
      const name = err instanceof DOMException ? err.name : '';
      // If user explicitly refused permission, don't loop further
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw err;
      }
      // Otherwise (OverconstrainedError, NotReadableError, TypeError, etc.) try next fallback
    }
  }

  throw (
    lastErr instanceof Error
      ? lastErr
      : new Error('Impossible d’ouvrir ce périphérique vidéo. Vérifiez qu’Iriun / la carte n’est pas utilisé par une autre application.')
  );
}

export async function startMicrophoneStream(
  deviceId?: string
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Votre navigateur ne prend pas en charge le microphone.');
  }

  const attempts: MediaStreamConstraints[] = deviceId
    ? [
        {
          audio: {
            deviceId: { exact: deviceId },
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: false,
          },
          video: false,
        },
        {
          audio: {
            deviceId: { exact: deviceId },
          },
          video: false,
        },
        {
          audio: {
            deviceId: { ideal: deviceId },
          },
          video: false,
        },
      ]
    : [
        {
          audio: {
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: false,
          },
          video: false,
        },
        {
          audio: true,
          video: false,
        },
      ];

  let lastErr: unknown = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw err;
      }
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Impossible d’ouvrir ce périphérique audio.');
}

/**
 * Captures system / audio output (loopback) via DisplayMedia API.
 * Immediately stops the temporary video track if only audio is required.
 */
export async function startAudioOutputCaptureStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error(
      'La capture de la sortie audio (son système) n’est pas prise en charge par ce navigateur. Utilisez Chrome ou Edge sur ordinateur.'
    );
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
    systemAudio: 'include',
  } as DisplayMediaStreamOptions);

  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) {
    stopStream(stream);
    throw new Error(
      'Aucun flux audio de sortie détecté. Cochez « Partager l’audio du système » ou « Partager l’audio de l’onglet » dans la fenêtre de sélection.'
    );
  }
  // Keep only audio tracks so CPU/GPU isn't wasted decoding video
  stream.getVideoTracks().forEach((vt) => {
    try {
      vt.stop();
      stream.removeTrack(vt);
    } catch {
      // ignore
    }
  });
  return new MediaStream(audioTracks);
}

export interface ScreenShareOptions {
  surface?: 'monitor' | 'window' | 'browser';
  captureAudio?: boolean;
}

export async function startScreenShareStream(
  resolution: '2160p' | '1440p' | '1080p' | '720p' | '480p',
  options: ScreenShareOptions = {}
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    const caps = detectCapabilities();
    if (caps.isIOS) {
      throw new Error(
        'Sur iOS Safari, le partage d’écran web est bloqué par Apple. Utilisez la caméra, importez une vidéo/image ou installez la passerelle mobile.'
      );
    }
    throw new Error(
      'Le partage d’écran n’est pas disponible sur ce navigateur mobile. Essayez Chrome sur ordinateur ou un navigateur compatible.'
    );
  }

  const targetW =
    resolution === '2160p'
      ? 3840
      : resolution === '1440p'
        ? 2560
        : resolution === '1080p'
          ? 1920
          : resolution === '720p'
            ? 1280
            : 854;
  const targetH =
    resolution === '2160p'
      ? 2160
      : resolution === '1440p'
        ? 1440
        : resolution === '1080p'
          ? 1080
          : resolution === '720p'
            ? 720
            : 480;

  const captureAudio = options.captureAudio !== false;
  const videoConstraints: MediaTrackConstraints & {
    displaySurface?: 'monitor' | 'window' | 'browser';
  } = {
    width: { ideal: targetW },
    height: { ideal: targetH },
    frameRate: { ideal: 30, max: 60 },
  };
  if (options.surface) {
    videoConstraints.displaySurface = options.surface;
  }

  const displayOptions: DisplayMediaStreamOptions & {
    systemAudio?: 'include' | 'exclude';
    surfaceSwitching?: 'include' | 'exclude';
    selfBrowserSurface?: 'include' | 'exclude';
    preferCurrentTab?: boolean;
  } = {
    video: videoConstraints,
    audio: captureAudio
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        }
      : false,
    systemAudio: captureAudio ? 'include' : 'exclude',
    surfaceSwitching: 'include',
    selfBrowserSurface: options.surface === 'browser' ? 'include' : 'exclude',
  };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(displayOptions);
  } catch (err) {
    // Fallback if a browser rejects extended displayMedia hints
    if (err instanceof TypeError) {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: targetW },
          height: { ideal: targetH },
          frameRate: { ideal: 30, max: 60 },
        },
        audio: captureAudio,
      });
    } else {
      throw err;
    }
  }
  const vt = stream.getVideoTracks()[0];
  if (vt && 'contentHint' in vt) vt.contentHint = 'detail';
  return stream;
}

export async function startGameCaptureStream(
  resolution: '2160p' | '1440p' | '1080p' | '720p' | '480p',
  options: ScreenShareOptions = {}
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    const caps = detectCapabilities();
    if (caps.isIOS) {
      throw new Error(
        'La capture de jeu web n’est pas disponible sur iOS Safari. Utilisez un ordinateur ou un flux vidéo.'
      );
    }
    throw new Error(
      'La capture de jeu n’est pas disponible sur ce navigateur. Utilisez Chrome, Edge ou Brave sur ordinateur.'
    );
  }

  const targetW =
    resolution === '2160p'
      ? 3840
      : resolution === '1440p'
        ? 2560
        : resolution === '1080p'
          ? 1920
          : resolution === '720p'
            ? 1280
            : 854;
  const targetH =
    resolution === '2160p'
      ? 2160
      : resolution === '1440p'
        ? 1440
        : resolution === '1080p'
          ? 1080
          : resolution === '720p'
            ? 720
            : 480;

  const captureAudio = options.captureAudio !== false;
  const videoConstraints: MediaTrackConstraints & {
    displaySurface?: 'monitor' | 'window' | 'browser';
    cursor?: 'always' | 'motion' | 'never';
  } = {
    width: { ideal: targetW },
    height: { ideal: targetH },
    frameRate: { ideal: 60, max: 60 },
    displaySurface: options.surface || 'window',
    cursor: 'always',
  };

  const displayOptions: DisplayMediaStreamOptions & {
    systemAudio?: 'include' | 'exclude';
    surfaceSwitching?: 'include' | 'exclude';
    selfBrowserSurface?: 'include' | 'exclude';
  } = {
    video: videoConstraints,
    audio: captureAudio
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        }
      : false,
    systemAudio: captureAudio ? 'include' : 'exclude',
    surfaceSwitching: 'include',
    selfBrowserSurface: options.surface === 'browser' ? 'include' : 'exclude',
  };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia(displayOptions);
  } catch (err) {
    if (err instanceof TypeError) {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: targetW },
          height: { ideal: targetH },
          frameRate: { ideal: 60, max: 60 },
        },
        audio: captureAudio,
      });
    } else {
      throw err;
    }
  }
  const vt = stream.getVideoTracks()[0];
  if (vt && 'contentHint' in vt) vt.contentHint = 'motion';
  return stream;
}

export function stopStream(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // ignore
    }
  });
}

export function selectSupportedRecorderMime(
  preferred: 'auto' | 'webm-vp9' | 'webm-vp8' | 'mp4-h264' = 'mp4-h264'
): string {
  const byPref: Record<typeof preferred, string[]> = {
    auto: [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=h264,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ],
    'mp4-h264': [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=h264,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ],
    'webm-vp9': [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4;codecs=avc1,mp4a.40.2',
    ],
    'webm-vp8': [
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
      'video/mp4;codecs=avc1,mp4a.40.2',
    ],
  };
  if (typeof MediaRecorder === 'undefined') return '';
  for (const mime of byPref[preferred] || byPref['mp4-h264']) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}
