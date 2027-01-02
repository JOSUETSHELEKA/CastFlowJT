import { getScriptureBackgroundById } from '../data/scriptureBackgrounds';
import { getLocalMedia, getPresentationSlides } from '../utils/mediaStore';
import {
  ChromaKeySettings,
  Scene,
  SceneSource,
  ScriptureOverlayState,
  SourceCrop,
  TransitionEasing,
  TransitionType,
  ViewerTickerState,
} from '../types/studio';

export interface RenderMediaSources {
  cameraVideo: HTMLVideoElement | null;
  cameraActive: boolean;
  cameraVideos?: Map<string, HTMLVideoElement>;
  screenVideo: HTMLVideoElement | null;
  screenActive: boolean;
  gameVideo?: HTMLVideoElement | null;
  gameActive?: boolean;
  guestVideos: Map<string, HTMLVideoElement>;
  guestZooms?: Map<string, number>;
  streamVideos: Map<string, HTMLVideoElement>;
  localVideos?: Map<string, HTMLVideoElement>;
  imageCache: Map<string, HTMLImageElement>;
}

export interface RenderOptions {
  allScenes?: Scene[];
  disableChromaKey?: boolean;
  chromaScale?: number;
  scriptureOverlay?: ScriptureOverlayState | null;
  sourceStart?: number;
  sourceEnd?: number;
  transparentBg?: boolean;
}

// Reusable offscreen buffers for real-time chroma/luma key & nested scenes
let sharedKeyCanvas: HTMLCanvasElement | null = null;
let sharedKeyCtx: CanvasRenderingContext2D | null = null;
let sharedNestedCanvas: HTMLCanvasElement | null = null;
let sharedNestedCtx: CanvasRenderingContext2D | null = null;

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#00ff00').replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 255,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  if (clean.length !== 6) return [0, 255, 0];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 255,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function getKeyBuffer(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const kw = Math.max(2, Math.round(w));
  const kh = Math.max(2, Math.round(h));
  if (!sharedKeyCanvas) {
    sharedKeyCanvas = document.createElement('canvas');
    sharedKeyCtx = sharedKeyCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!sharedKeyCtx) return null;
  if (sharedKeyCanvas.width !== kw || sharedKeyCanvas.height !== kh) {
    sharedKeyCanvas.width = kw;
    sharedKeyCanvas.height = kh;
  }
  return { canvas: sharedKeyCanvas, ctx: sharedKeyCtx };
}

function applyChromaKeyBuffer(
  kCtx: CanvasRenderingContext2D,
  kw: number,
  kh: number,
  key: ChromaKeySettings
) {
  let frame: ImageData;
  try {
    frame = kCtx.getImageData(0, 0, kw, kh);
  } catch {
    // Tainted cross-origin media cannot be pixel-read; skip keying safely
    return;
  }
  const d = frame.data;
  const [kr, kg, kb] = parseHexRgb(key.color);
  const sim = Math.max(0.02, Math.min(1, key.similarity));
  const smooth = Math.max(0.01, Math.min(0.6, key.smoothness));
  const spill = Math.max(0, Math.min(1, key.spill));

  const isGreenScreen = kg >= kr && kg >= kb;
  const isBlueScreen = kb > kr && kb > kg;

  if (key.mode === 'luma') {
    const low = sim * 255;
    const band = Math.max(4, smooth * 255);
    for (let i = 0; i < d.length; i += 4) {
      const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (luma <= low) {
        d[i + 3] = 0;
      } else if (luma < low + band) {
        d[i + 3] = Math.round(((luma - low) / band) * d[i + 3]);
      }
    }
  } else {
    // Chroma key in normalized RGB distance + gentle spill desaturation
    const maxDist = 441.67295; // sqrt(255^2 * 3)
    const lowD = sim * maxDist * 0.55;
    const highD = lowD + Math.max(8, smooth * maxDist * 0.45);
    const invRange = 1 / Math.max(1, highD - lowD);

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const dr = r - kr;
      const dg = g - kg;
      const db = b - kb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);

      if (dist <= lowD) {
        d[i + 3] = 0;
        continue;
      }
      if (dist < highD) {
        const factor = (dist - lowD) * invRange;
        d[i + 3] = Math.round(d[i + 3] * factor * factor);
      }
      if (spill > 0) {
        if (isGreenScreen && g > Math.max(r, b)) {
          const avg = (r + b) * 0.5;
          d[i + 1] = Math.round(g - (g - avg) * spill);
        } else if (isBlueScreen && b > Math.max(r, g)) {
          const avg = (r + g) * 0.5;
          d[i + 2] = Math.round(b - (b - avg) * spill);
        }
      }
    }
  }

  kCtx.putImageData(frame, 0, 0);
}

function getNestedBuffer(cw: number, ch: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  if (!sharedNestedCanvas) {
    sharedNestedCanvas = document.createElement('canvas');
    sharedNestedCtx = sharedNestedCanvas.getContext('2d');
  }
  if (!sharedNestedCtx) return null;
  if (sharedNestedCanvas.width !== cw || sharedNestedCanvas.height !== ch) {
    sharedNestedCanvas.width = cw;
    sharedNestedCanvas.height = ch;
  }
  return { canvas: sharedNestedCanvas, ctx: sharedNestedCtx };
}

export interface TransitionState {
  fromScene: Scene;
  toScene: Scene;
  type: TransitionType;
  easing?: TransitionEasing;
  startTimeMs: number;
  durationMs: number;
  /** Optional manual T-Bar progress (0..1) overrides time-based animation */
  manualProgress?: number;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawMediaCover(
  ctx: CanvasRenderingContext2D,
  el: HTMLVideoElement | HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fitMode: 'cover' | 'contain' | 'stretch' = 'cover',
  zoom = 1,
  crop?: SourceCrop
) {
  const sw = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
  const sh = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
  if (!sw || !sh) return;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';

  const cTop = Math.max(0, Math.min(0.48, crop?.top ?? 0));
  const cRight = Math.max(0, Math.min(0.48, crop?.right ?? 0));
  const cBottom = Math.max(0, Math.min(0.48, crop?.bottom ?? 0));
  const cLeft = Math.max(0, Math.min(0.48, crop?.left ?? 0));

  const baseX = sw * cLeft;
  const baseY = sh * cTop;
  const baseW = Math.max(1, sw * (1 - cLeft - cRight));
  const baseH = Math.max(1, sh * (1 - cTop - cBottom));

  const z = Math.max(1, Math.min(8, zoom));
  const zW = baseW / z;
  const zH = baseH / z;
  const zX = baseX + (baseW - zW) / 2;
  const zY = baseY + (baseH - zH) / 2;

  if (fitMode === 'stretch') {
    ctx.drawImage(el, zX, zY, zW, zH, dx, dy, dw, dh);
    return;
  }

  const srcRatio = zW / zH;
  const dstRatio = dw / dh;

  if (fitMode === 'contain') {
    let rw = dw;
    let rh = dh;
    if (srcRatio > dstRatio) {
      rh = dw / srcRatio;
    } else {
      rw = dh * srcRatio;
    }
    const rx = dx + (dw - rw) / 2;
    const ry = dy + (dh - rh) / 2;
    ctx.drawImage(el, zX, zY, zW, zH, rx, ry, rw, rh);
    return;
  }

  let sx = zX;
  let sy = zY;
  let cropW = zW;
  let cropH = zH;

  if (srcRatio > dstRatio) {
    cropW = zH * dstRatio;
    sx = zX + (zW - cropW) / 2;
  } else {
    cropH = zW / dstRatio;
    sy = zY + (zH - cropH) / 2;
  }
  ctx.drawImage(el, sx, sy, cropW, cropH, dx, dy, dw, dh);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(13, 15, 18, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function applyTransitionEasing(rawT: number, easing?: TransitionEasing): number {
  const t = Math.max(0, Math.min(1, rawT));
  if (easing === 'linear') return t;
  if (easing === 'easeInOut') return easeInOutCubic(t);
  if (easing === 'bounce') return Math.max(0, Math.min(1.06, easeOutBack(t)));
  return easeOutCubic(t);
}

function fontStackFor(family?: string): string {
  switch (family) {
    case 'JetBrains Mono':
      return '"JetBrains Mono", ui-monospace, monospace';
    case 'Georgia':
      return 'Georgia, "Times New Roman", serif';
    case 'Plus Jakarta Sans':
      return '"Plus Jakarta Sans", system-ui, sans-serif';
    default:
      return '"Manrope", "Plus Jakarta Sans", sans-serif';
  }
}

function drawPlaceholder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  sublabel: string
) {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, '#161A22');
  grad.addColorStop(1, '#0F1218');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  const cx = x + w / 2;
  const cy = y + h / 2 - Math.min(h * 0.06, 16);
  const iconR = Math.max(16, Math.min(w, h) * 0.08);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = Math.max(2, iconR * 0.09);
  ctx.beginPath();
  ctx.arc(cx, cy, iconR, 0, Math.PI * 2);
  ctx.stroke();

  const innerR = iconR * 0.35;
  ctx.fillStyle = 'rgba(59, 130, 246, 0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();

  const fontSize = Math.max(14, Math.min(36, Math.min(w, h) * 0.075));
  ctx.fillStyle = 'rgba(226, 232, 240, 0.86)';
  ctx.font = `600 ${fontSize}px "Manrope", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + iconR + fontSize * 0.95);

  const subSize = Math.max(11, fontSize * 0.62);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.font = `400 ${subSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(sublabel, cx, cy + iconR + fontSize * 1.95);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  align: 'left' | 'center' | 'right'
) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const tx =
    align === 'center'
      ? x + maxWidth / 2
      : align === 'right'
        ? x + maxWidth
        : x;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const totalH = lines.length * lineHeight;
  let startY = y - totalH / 2 + lineHeight / 2;

  for (const line of lines) {
    ctx.fillText(line, tx, startY, maxWidth);
    startY += lineHeight;
  }
}

function drawTopWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  align: 'left' | 'center' | 'right' = 'left'
): number {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const tx =
    align === 'center'
      ? x + maxWidth / 2
      : align === 'right'
        ? x + maxWidth
        : x;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  let cursorY = y;
  for (const line of lines) {
    ctx.fillText(line, tx, cursorY, maxWidth);
    cursorY += lineHeight;
  }
  return cursorY;
}

interface ComputedAnimation {
  alphaMul: number;
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  visibleCharsRatio: number;
  marqueeProgress: number; // 0..1 continuous loop
}

function computeTextAnimation(
  src: SceneSource,
  nowMs: number,
  sceneActivatedAt: number,
  w: number,
  h: number
): ComputedAnimation {
  const anim = src.animation || 'none';
  const speedSec = Math.max(0.4, src.animationSpeed ?? 1.0);
  const origin = Math.max(src.animationTrigger ?? 0, sceneActivatedAt);
  const elapsedSec = Math.max(0, (nowMs - origin) / 1000);
  const base: ComputedAnimation = {
    alphaMul: 1,
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
    visibleCharsRatio: 1,
    marqueeProgress: 0,
  };

  if (anim === 'none') return base;

  if (anim === 'fade') {
    const t = Math.min(1, elapsedSec / speedSec);
    base.alphaMul = easeOutCubic(t);
    return base;
  }

  if (anim === 'slideLeft') {
    const t = Math.min(1, elapsedSec / speedSec);
    const e = easeOutCubic(t);
    base.alphaMul = Math.min(1, t * 1.4);
    base.offsetX = -(1 - e) * Math.max(w * 0.6, 120);
    return base;
  }

  if (anim === 'slideUp') {
    const t = Math.min(1, elapsedSec / speedSec);
    const e = easeOutCubic(t);
    base.alphaMul = Math.min(1, t * 1.4);
    base.offsetY = (1 - e) * Math.max(h * 0.9, 70);
    return base;
  }

  if (anim === 'pop') {
    const t = Math.min(1, elapsedSec / speedSec);
    const s = 0.72 + 0.28 * easeOutBack(t);
    base.alphaMul = Math.min(1, t * 2.2);
    base.scaleX = s;
    base.scaleY = s;
    return base;
  }

  if (anim === 'typewriter') {
    const t = Math.min(1, elapsedSec / speedSec);
    base.visibleCharsRatio = t;
    return base;
  }

  if (anim === 'marquee') {
    const cycleSec = Math.max(3, speedSec);
    base.marqueeProgress = ((nowMs / 1000) % cycleSec) / cycleSec;
    return base;
  }

  if (anim === 'pulse') {
    const period = Math.max(1.2, speedSec);
    const phase = Math.sin((nowMs / 1000) * ((Math.PI * 2) / period));
    const scale = 1 + phase * 0.028;
    base.scaleX = scale;
    base.scaleY = scale;
    base.alphaMul = 0.92 + phase * 0.08;
    return base;
  }

  return base;
}

function drawSource(
  ctx: CanvasRenderingContext2D,
  src: SceneSource,
  cw: number,
  ch: number,
  media: RenderMediaSources,
  nowMs: number,
  sceneActivatedAt: number,
  options?: RenderOptions,
  visitedScenes?: Set<string>,
  depth = 0
) {
  if (!src.visible) return;

  const x = src.x * cw;
  const y = src.y * ch;
  const w = src.width * cw;
  const h = src.height * ch;
  const scaleFactor = Math.min(cw, ch) / 1080;

  const isTextLike = src.type === 'text' || src.type === 'lowerThird';
  const anim = isTextLike
    ? computeTextAnimation(src, nowMs, sceneActivatedAt, w, h)
    : null;

  ctx.save();
  ctx.globalAlpha = Math.max(
    0,
    Math.min(1, src.opacity * (anim ? anim.alphaMul : 1))
  );

  // Apply animation transform around source center
  if (anim && (anim.offsetX !== 0 || anim.offsetY !== 0 || anim.scaleX !== 1)) {
    ctx.translate(x + w / 2 + anim.offsetX, y + h / 2 + anim.offsetY);
    ctx.scale(anim.scaleX, anim.scaleY);
    ctx.translate(-(x + w / 2), -(y + h / 2));
  }

  // Apply mask clipping
  const effectiveMask =
    src.styleVariant === 'pill' && isTextLike ? 'rounded' : src.maskShape;
  if (effectiveMask === 'circle') {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.clip();
  } else if (effectiveMask === 'rounded') {
    const rad =
      src.styleVariant === 'pill'
        ? Math.min(w, h) * 0.48
        : Math.min(w, h) * 0.08;
    drawRoundedRectPath(ctx, x, y, w, h, rad);
    ctx.clip();
  }

  // Flip X around source center if mirrored
  if (src.flipX) {
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(-1, 1);
    ctx.translate(-(x + w / 2), -(y + h / 2));
  }

  // Optional real-time Chroma / Luma Key (only on eligible visual sources)
  const useChromaKey =
    !!src.chromaKey?.enabled &&
    !options?.disableChromaKey &&
    (src.type === 'camera' ||
      src.type === 'phoneCam' ||
      src.type === 'guest' ||
      src.type === 'video' ||
      src.type === 'screen' ||
      src.type === 'gameCapture' ||
      src.type === 'streamLink' ||
      src.type === 'image' ||
      src.type === 'scene');

  const keyScale = Math.max(0.25, Math.min(1, options?.chromaScale ?? 0.65));
  const keyTarget = useChromaKey
    ? getKeyBuffer(Math.max(48, Math.min(960, w * keyScale)), Math.max(36, Math.min(540, h * keyScale)))
    : null;
  const drawCtx = keyTarget ? keyTarget.ctx : ctx;
  const drawX = keyTarget ? 0 : x;
  const drawY = keyTarget ? 0 : y;
  const drawW = keyTarget ? keyTarget.canvas.width : w;
  const drawH = keyTarget ? keyTarget.canvas.height : h;

  if (keyTarget) {
    keyTarget.ctx.clearRect(0, 0, keyTarget.canvas.width, keyTarget.canvas.height);
  }

  switch (src.type) {
    case 'color': {
      ctx.fillStyle = src.color || '#13161B';
      ctx.fillRect(x, y, w, h);
      break;
    }

    case 'scene': {
      const targetId = src.nestedSceneId;
      const targetScene =
        targetId && options?.allScenes
          ? options.allScenes.find((s) => s.id === targetId)
          : undefined;
      if (
        !targetScene ||
        depth >= 4 ||
        (visitedScenes && visitedScenes.has(targetScene.id))
      ) {
        drawPlaceholder(
          drawCtx,
          drawX,
          drawY,
          drawW,
          drawH,
          src.name || 'Scène imbriquée',
          targetScene
            ? 'Boucle de scène détectée'
            : 'Choisissez une scène à intégrer'
        );
        break;
      }
      const nestedBuf = getNestedBuffer(Math.max(64, Math.round(cw * 0.75)), Math.max(36, Math.round(ch * 0.75)));
      if (nestedBuf) {
        const nextVisited = new Set(visitedScenes || []);
        nextVisited.add(targetScene.id);
        renderSceneToCanvas(
          nestedBuf.ctx,
          targetScene,
          nestedBuf.canvas.width,
          nestedBuf.canvas.height,
          media,
          nowMs,
          sceneActivatedAt,
          options,
          nextVisited,
          depth + 1
        );
        const nw = nestedBuf.canvas.width;
        const nh = nestedBuf.canvas.height;
        const cTop = Math.max(0, Math.min(0.48, src.crop?.top ?? 0));
        const cRight = Math.max(0, Math.min(0.48, src.crop?.right ?? 0));
        const cBottom = Math.max(0, Math.min(0.48, src.crop?.bottom ?? 0));
        const cLeft = Math.max(0, Math.min(0.48, src.crop?.left ?? 0));
        drawCtx.drawImage(
          nestedBuf.canvas,
          nw * cLeft,
          nh * cTop,
          Math.max(1, nw * (1 - cLeft - cRight)),
          Math.max(1, nh * (1 - cTop - cBottom)),
          drawX,
          drawY,
          drawW,
          drawH
        );
      }
      break;
    }

    case 'image': {
      const resolvedUrl =
        (src.mediaId ? getLocalMedia(src.mediaId)?.url : undefined) ||
        (src.imageUrl && !src.imageUrl.startsWith('blob:') ? src.imageUrl : undefined) ||
        src.imageUrl;
      if (resolvedUrl) {
        let img = media.imageCache.get(resolvedUrl);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = resolvedUrl;
          media.imageCache.set(resolvedUrl, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          drawMediaCover(drawCtx, img, drawX, drawY, drawW, drawH, src.fitMode || 'cover', src.cameraZoom ?? 1, src.crop);
        } else if (!keyTarget) {
          ctx.fillStyle = '#13161B';
          ctx.fillRect(x, y, w, h);
        }
      } else {
        drawPlaceholder(drawCtx, drawX, drawY, drawW, drawH, src.name, 'Aucune image sélectionnée');
      }
      break;
    }

    case 'video': {
      const localVid = src.mediaId
        ? media.localVideos?.get(src.mediaId)
        : undefined;
      if (localVid && localVid.readyState >= 2) {
        if (!keyTarget) {
          ctx.fillStyle = '#090B0E';
          ctx.fillRect(x, y, w, h);
        }
        drawMediaCover(
          drawCtx,
          localVid,
          drawX,
          drawY,
          drawW,
          drawH,
          src.fitMode || 'contain',
          src.cameraZoom ?? 1,
          src.crop
        );
      } else {
        drawPlaceholder(
          drawCtx,
          drawX,
          drawY,
          drawW,
          drawH,
          src.name || 'Vidéo locale',
          src.mediaName
            ? `Chargement : ${src.mediaName}`
            : 'Importez un fichier vidéo (MP4 / WebM)'
        );
      }
      break;
    }

    case 'audio': {
      // Pure audio track (MP3/WAV) — never draws visual clutter onto Programme canvas
      break;
    }

    case 'presentation': {
      const slides =
        src.slides && src.slides.length > 0
          ? src.slides
          : src.mediaId
            ? getPresentationSlides(src.mediaId) || []
            : [];
      const idx = Math.max(
        0,
        Math.min(slides.length - 1, src.activeSlideIndex ?? 0)
      );
      const slide = slides[idx];
      if (!slide) {
        drawPlaceholder(
          ctx,
          x,
          y,
          w,
          h,
          src.name || 'Présentation',
          'Importez un fichier .pptx, .pdf ou des images'
        );
        break;
      }

      const drawTextCardContent = (scrimAlpha: number) => {
        if (scrimAlpha > 0) {
          ctx.fillStyle = `rgba(9, 13, 22, ${scrimAlpha})`;
          ctx.fillRect(x, y, w, h);
        }
        // Accent top bar
        ctx.fillStyle = src.accentColor || '#3B82F6';
        ctx.fillRect(x, y, w, Math.max(4, h * 0.012));

        const padX = w * 0.075;
        const maxTextW = Math.max(100, w - padX * 2);
        const titleSize = Math.max(20, Math.min(52, h * 0.08));
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${titleSize}px "Manrope", "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 8;
        const nextY = drawTopWrappedText(
          ctx,
          slide.title,
          x + padX,
          y + h * 0.12,
          maxTextW,
          titleSize * 1.24,
          'left'
        );

        const bulletSize = Math.max(14, Math.min(32, h * 0.048));
        ctx.fillStyle = '#E2E8F0';
        ctx.font = `500 ${bulletSize}px "Plus Jakarta Sans", sans-serif`;
        let cursorY = Math.max(nextY + h * 0.045, y + h * 0.30);
        for (const bullet of slide.bullets) {
          if (cursorY > y + h * 0.89) break;
          cursorY =
            drawTopWrappedText(
              ctx,
              `• ${bullet}`,
              x + padX,
              cursorY,
              maxTextW,
              bulletSize * 1.36,
              'left'
            ) +
            bulletSize * 0.35;
        }
        ctx.shadowBlur = 0;
      };

      // Faithful pre-rendered PPTX slide: draw exact designed layout with zero overlay clutter
      if (slide.renderedImageUrl) {
        let rImg = media.imageCache.get(slide.renderedImageUrl);
        if (!rImg) {
          rImg = new Image();
          rImg.crossOrigin = 'anonymous';
          rImg.src = slide.renderedImageUrl;
          media.imageCache.set(slide.renderedImageUrl, rImg);
        }
        ctx.fillStyle = slide.bgColor || '#0B0F17';
        ctx.fillRect(x, y, w, h);
        if (rImg.complete && rImg.naturalWidth > 0) {
          drawMediaCover(
            ctx,
            rImg,
            x,
            y,
            w,
            h,
            'contain',
            src.cameraZoom ?? 1,
            src.crop
          );
          // Slide counter pill
          if (slides.length > 1) {
            const badgeText = `${idx + 1} / ${slides.length}`;
            const badgeSize = Math.max(11, Math.min(18, h * 0.028));
            ctx.font = `600 ${badgeSize}px "JetBrains Mono", monospace`;
            const tw = ctx.measureText(badgeText).width;
            const bw = tw + badgeSize * 1.3;
            const bh = badgeSize * 1.75;
            const bx = x + w - bw - w * 0.02;
            const by = y + h - bh - h * 0.025;
            ctx.fillStyle = 'rgba(9, 11, 14, 0.68)';
            drawRoundedRectPath(ctx, bx, by, bw, bh, bh / 2);
            ctx.fill();
            ctx.fillStyle = '#E2E8F0';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeText, bx + bw / 2, by + bh / 2);
          }
          break;
        }
      }

      const hasValidImageUrl = Boolean(slide.imageUrl);
      let imgLoaded = false;
      if (hasValidImageUrl && slide.imageUrl) {
        let img = media.imageCache.get(slide.imageUrl);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = slide.imageUrl;
          media.imageCache.set(slide.imageUrl, img);
        }
        ctx.fillStyle = slide.bgColor || '#0B0F17';
        ctx.fillRect(x, y, w, h);
        if (img.complete && img.naturalWidth > 0) {
          imgLoaded = true;
          drawMediaCover(
            ctx,
            img,
            x,
            y,
            w,
            h,
            src.fitMode || 'contain',
            src.cameraZoom ?? 1,
            src.crop
          );
        }
      }

      if (imgLoaded) {
        // Always show extracted text content cleanly if this slide has bullets/body text
        if (slide.bullets.length > 0) {
          drawTextCardContent(0.58);
        } else if (slide.title && !/^Diapositive\s+\d+$/i.test(slide.title) && !/—\s*Page\s+\d+\/\d+/i.test(slide.title)) {
          const bandH = Math.max(46, h * 0.18);
          const grad = ctx.createLinearGradient(0, y + h - bandH, 0, y + h);
          grad.addColorStop(0, 'rgba(9, 11, 14, 0)');
          grad.addColorStop(1, 'rgba(9, 11, 14, 0.85)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y + h - bandH, w, bandH);
          const titleSz = Math.max(16, Math.min(34, h * 0.05));
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `700 ${titleSz}px "Manrope", "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(slide.title, x + w * 0.05, y + h - h * 0.04, w * 0.9);
        }
      } else {
        // No image yet or image failed — render rich gradient broadcast slide card with ALL content!
        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, slide.bgColor || '#0F172A');
        grad.addColorStop(1, '#1E293B');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);
        drawTextCardContent(0);
      }

      // Slide counter pill
      if (slides.length > 1) {
        const badgeText = `${idx + 1} / ${slides.length}`;
        const badgeSize = Math.max(11, Math.min(18, h * 0.028));
        ctx.font = `600 ${badgeSize}px "JetBrains Mono", monospace`;
        const tw = ctx.measureText(badgeText).width;
        const bw = tw + badgeSize * 1.3;
        const bh = badgeSize * 1.75;
        const bx = x + w - bw - w * 0.025;
        const by = y + h - bh - h * 0.03;
        ctx.fillStyle = 'rgba(9, 11, 14, 0.72)';
        drawRoundedRectPath(ctx, bx, by, bw, bh, bh / 2);
        ctx.fill();
        ctx.fillStyle = '#E2E8F0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx + bw / 2, by + bh / 2);
      }
      break;
    }

    case 'camera': {
      const deviceVideo = src.deviceId
        ? media.cameraVideos?.get(src.deviceId)
        : undefined;
      const activeVideo =
        deviceVideo && deviceVideo.readyState >= 2
          ? deviceVideo
          : media.cameraActive &&
              media.cameraVideo &&
              media.cameraVideo.readyState >= 2
            ? media.cameraVideo
            : null;
      if (activeVideo) {
        const brightness = src.cameraBrightness ?? 1;
        const contrast = src.cameraContrast ?? 1;
        const saturation = src.cameraSaturation ?? 1;
        const zoom = src.cameraZoom ?? 1;
        const rotation = src.cameraRotation ?? 0;

        drawCtx.save();
        if (brightness !== 1 || contrast !== 1 || saturation !== 1) {
          drawCtx.filter = `brightness(${brightness}) contrast(${contrast}) saturate(${saturation})`;
        }
        if (rotation !== 0) {
          const cx = drawX + drawW / 2;
          const cy = drawY + drawH / 2;
          drawCtx.translate(cx, cy);
          drawCtx.rotate((rotation * Math.PI) / 180);
          const swap = rotation === 90 || rotation === 270;
          const rotW = swap ? drawH : drawW;
          const rotH = swap ? drawW : drawH;
          drawMediaCover(
            drawCtx,
            activeVideo,
            -rotW / 2,
            -rotH / 2,
            rotW,
            rotH,
            src.fitMode || 'cover',
            zoom,
            src.crop
          );
        } else {
          drawMediaCover(
            drawCtx,
            activeVideo,
            drawX,
            drawY,
            drawW,
            drawH,
            src.fitMode || 'cover',
            zoom,
            src.crop
          );
        }
        drawCtx.restore();
      } else {
        drawPlaceholder(
          drawCtx,
          drawX,
          drawY,
          drawW,
          drawH,
          src.name || 'Caméra prête',
          src.deviceId
            ? 'Périphérique en attente — ouvrez Périphériques'
            : 'Activez la caméra pour diffuser'
        );
      }
      break;
    }

    case 'screen': {
      if (
        media.screenActive &&
        media.screenVideo &&
        media.screenVideo.readyState >= 2
      ) {
        if (!keyTarget) {
          ctx.fillStyle = '#090B0E';
          ctx.fillRect(x, y, w, h);
        }
        drawMediaCover(drawCtx, media.screenVideo, drawX, drawY, drawW, drawH, src.fitMode || 'contain', 1, src.crop);
      } else {
        drawPlaceholder(
          drawCtx,
          drawX,
          drawY,
          drawW,
          drawH,
          'Capture d’écran',
          'Cliquez sur Écran dans les contrôles'
        );
      }
      break;
    }

    case 'gameCapture': {
      if (
        media.gameActive &&
        media.gameVideo &&
        media.gameVideo.readyState >= 2
      ) {
        if (!keyTarget) {
          ctx.fillStyle = '#090B0E';
          ctx.fillRect(x, y, w, h);
        }
        drawMediaCover(drawCtx, media.gameVideo, drawX, drawY, drawW, drawH, src.fitMode || 'contain', 1, src.crop);
      } else {
        drawPlaceholder(
          drawCtx,
          drawX,
          drawY,
          drawW,
          drawH,
          src.name || 'Capture de jeu',
          'Cliquez droit → Paramètres ou lancez la capture'
        );
      }
      break;
    }

    case 'guest':
    case 'phoneCam': {
      const guestVideo = src.guestId
        ? media.guestVideos.get(src.guestId)
        : Array.from(media.guestVideos.values())[0];
      const digitalZoom = src.guestId
        ? media.guestZooms?.get(src.guestId) ?? 1
        : 1;
      if (guestVideo && guestVideo.readyState >= 2) {
        drawMediaCover(
          drawCtx,
          guestVideo,
          drawX,
          drawY,
          drawW,
          drawH,
          src.fitMode || 'cover',
          digitalZoom,
          src.crop
        );
      } else {
        drawPlaceholder(
          drawCtx,
          drawX,
          drawY,
          drawW,
          drawH,
          src.name || (src.type === 'phoneCam' ? 'Caméra mobile' : 'Invité duplex'),
          src.type === 'phoneCam'
            ? 'Ouvrez le QR code dans Caméras mobiles'
            : 'En attente de connexion du lien'
        );
      }
      break;
    }

    case 'streamLink': {
      const streamVid = src.streamUrl
        ? media.streamVideos.get(src.streamUrl)
        : undefined;
      if (streamVid && streamVid.readyState >= 2) {
        if (!keyTarget) {
          ctx.fillStyle = '#090B0E';
          ctx.fillRect(x, y, w, h);
        }
        drawMediaCover(drawCtx, streamVid, drawX, drawY, drawW, drawH, src.fitMode || 'contain', 1, src.crop);
      } else {
        drawPlaceholder(
          drawCtx,
          drawX,
          drawY,
          drawW,
          drawH,
          src.name || 'Flux externe',
          src.streamUrl
            ? 'Chargement ou lecture via le lecteur intégré'
            : 'Collez un lien de chaîne ou .m3u8'
        );
      }
      break;
    }

    case 'text': {
      const variant = src.styleVariant || 'clean';
      const bgAlpha = src.bgOpacity ?? (variant === 'ticker' ? 0.92 : 0);
      if (bgAlpha > 0) {
        ctx.fillStyle = hexToRgba(src.bgColor || '#0D0F12', bgAlpha);
        ctx.fillRect(x, y, w, h);
      }

      if (variant === 'ticker') {
        const stripeH = Math.max(3, 4 * scaleFactor);
        ctx.fillStyle = src.accentColor || '#E53935';
        ctx.fillRect(x, y, w, stripeH);
      }

      const rawText = src.text || 'Texte en direct';
      const shownText =
        anim && anim.visibleCharsRatio < 1
          ? rawText.slice(0, Math.max(0, Math.ceil(rawText.length * anim.visibleCharsRatio)))
          : rawText;

      const fSize = Math.max(16, (src.fontSize ?? 48) * scaleFactor);
      const fontFamily = fontStackFor(src.fontFamily);
      ctx.font = `700 ${fSize}px ${fontFamily}`;
      ctx.fillStyle = src.textColor || '#F8FAFC';

      // Optional subtle letter spacing support (modern Chromium / Safari)
      if ('letterSpacing' in ctx && (src.letterSpacing ?? 0) > 0) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
          `${(src.letterSpacing ?? 0) * scaleFactor}px`;
      }

      if (variant === 'cinema' || bgAlpha === 0) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        ctx.shadowBlur = 16 * scaleFactor;
        ctx.shadowOffsetY = 4 * scaleFactor;
      }

      if (src.animation === 'marquee' && anim) {
        const fullText = `${rawText}    ·    `;
        const metrics = ctx.measureText(fullText);
        const textW = Math.max(metrics.width, 1);
        const startX = x + w - anim.marqueeProgress * (w + textW);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(fullText + fullText, startX, y + h / 2);
      } else {
        const hasSub = Boolean(src.subText && src.subText.trim().length > 0);
        const mainCenterY = hasSub ? y + h * 0.41 : y + h / 2;
        drawWrappedText(
          ctx,
          shownText + (anim && anim.visibleCharsRatio < 1 ? '▌' : ''),
          x + 20 * scaleFactor,
          mainCenterY,
          Math.max(40, w - 40 * scaleFactor),
          fSize * 1.18,
          src.textAlign || 'center'
        );
        if (hasSub && src.subText) {
          const isBgLight =
            bgAlpha > 0.35 &&
            (() => {
              const hex = (src.bgColor || '#0D0F12').replace('#', '');
              if (hex.length < 6) return false;
              const r = parseInt(hex.slice(0, 2), 16) || 0;
              const g = parseInt(hex.slice(2, 4), 16) || 0;
              const b = parseInt(hex.slice(4, 6), 16) || 0;
              return (0.299 * r + 0.587 * g + 0.114 * b) > 165;
            })();
          const subSize = Math.max(13, Math.min(34, fSize * 0.44));
          ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillStyle = isBgLight ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.92)';
          drawWrappedText(
            ctx,
            src.subText,
            x + 20 * scaleFactor,
            y + h * 0.72,
            Math.max(40, w - 40 * scaleFactor),
            subSize * 1.25,
            src.textAlign || 'center'
          );
        }
      }

      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
      }
      break;
    }

    case 'lowerThird': {
      const variant = src.styleVariant || 'broadcast';
      const bgAlpha = src.bgOpacity ?? 0.88;
      ctx.fillStyle = hexToRgba(src.bgColor || '#0F131A', bgAlpha);
      ctx.fillRect(x, y, w, h);

      if (variant === 'glass') {
        const sheen = ctx.createLinearGradient(x, y, x, y + h);
        sheen.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
        sheen.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, w, h);
      }

      // Accent top bar for broadcast / boxed / ticker / glass styles
      const accentH = Math.max(3, 5 * scaleFactor);
      ctx.fillStyle = src.accentColor || '#3B82F6';
      ctx.fillRect(x, y, w, accentH);

      const padX = Math.max(18, 30 * scaleFactor);
      const rawTitle = src.text || 'Nom du présentateur';
      const titleText =
        anim && anim.visibleCharsRatio < 1
          ? rawTitle.slice(
              0,
              Math.max(0, Math.ceil(rawTitle.length * anim.visibleCharsRatio))
            )
          : rawTitle;
      const titleSize = Math.max(16, Math.min(h * 0.44, (src.fontSize ?? 34) * scaleFactor));
      ctx.fillStyle = src.textColor || '#F8FAFC';
      ctx.font = `700 ${titleSize}px ${fontStackFor(src.fontFamily)}`;

      if ('letterSpacing' in ctx && (src.letterSpacing ?? 0) > 0) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
          `${(src.letterSpacing ?? 0) * scaleFactor}px`;
      }

      const align = src.textAlign || 'left';
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      const anchorX =
        align === 'center' ? x + w / 2 : align === 'right' ? x + w - padX : x + padX;
      ctx.fillText(
        titleText,
        anchorX,
        src.subText ? y + h * 0.41 : y + h * 0.53,
        w - padX * 2
      );

      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
      }

      if (src.subText) {
        const isLightBg =
          bgAlpha > 0.35 &&
          (() => {
            const hex = (src.bgColor || '#0F131A').replace('#', '');
            if (hex.length < 6) return false;
            const r = parseInt(hex.slice(0, 2), 16) || 0;
            const g = parseInt(hex.slice(2, 4), 16) || 0;
            const b = parseInt(hex.slice(4, 6), 16) || 0;
            return (0.299 * r + 0.587 * g + 0.114 * b) > 165;
          })();
        const subSize = Math.max(12, Math.min(h * 0.25, titleSize * 0.54));
        ctx.fillStyle = isLightBg ? 'rgba(30, 41, 59, 0.9)' : 'rgba(226, 232, 240, 0.92)';
        ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(src.subText, anchorX, y + h * 0.72, w - padX * 2);
      }
      break;
    }

    case 'clock': {
      const bgAlpha = src.bgOpacity ?? 0.75;
      if (bgAlpha > 0) {
        ctx.fillStyle = hexToRgba(src.bgColor || '#0D0F12', bgAlpha);
        ctx.fillRect(x, y, w, h);
      }
      const now = new Date();
      const timeStr = now.toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const fSize = Math.max(16, (src.fontSize ?? 32) * scaleFactor);
      ctx.fillStyle = src.textColor || '#F8FAFC';
      ctx.font = `600 ${fSize}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(timeStr, x + w / 2, y + h / 2, w - 16 * scaleFactor);
      break;
    }
  }

  if (keyTarget && src.chromaKey?.enabled) {
    applyChromaKeyBuffer(
      keyTarget.ctx,
      keyTarget.canvas.width,
      keyTarget.canvas.height,
      src.chromaKey
    );
    ctx.drawImage(keyTarget.canvas, x, y, w, h);
  }

  ctx.restore();

  // Optional border drawn with same animation transform
  if (src.borderWidth > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(
      0,
      Math.min(1, src.opacity * (anim ? anim.alphaMul : 1))
    );
    if (
      anim &&
      (anim.offsetX !== 0 || anim.offsetY !== 0 || anim.scaleX !== 1)
    ) {
      ctx.translate(x + w / 2 + anim.offsetX, y + h / 2 + anim.offsetY);
      ctx.scale(anim.scaleX, anim.scaleY);
      ctx.translate(-(x + w / 2), -(y + h / 2));
    }
    ctx.strokeStyle = src.borderColor || '#3B82F6';
    ctx.lineWidth = src.borderWidth * scaleFactor * 1.4;
    if (effectiveMask === 'circle') {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (effectiveMask === 'rounded') {
      const rad =
        src.styleVariant === 'pill'
          ? Math.min(w, h) * 0.48
          : Math.min(w, h) * 0.08;
      drawRoundedRectPath(ctx, x, y, w, h, rad);
      ctx.stroke();
    } else {
      ctx.strokeRect(x, y, w, h);
    }
    ctx.restore();
  }
}

export function renderSceneToCanvas(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  cw: number,
  ch: number,
  media: RenderMediaSources,
  nowMs: number = performance.now(),
  sceneActivatedAt = 0,
  options?: RenderOptions,
  visitedScenes?: Set<string>,
  depth = 0
) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  if (options?.transparentBg) {
    ctx.clearRect(0, 0, cw, ch);
  } else {
    ctx.fillStyle = '#090B0E';
    ctx.fillRect(0, 0, cw, ch);
  }

  const visited = visitedScenes || new Set<string>([scene.id]);
  const groupMap = new Map(
    (scene.groups || []).map((g) => [g.id, g])
  );
  const startIdx = Math.max(0, options?.sourceStart ?? 0);
  const endIdx = Math.min(
    scene.sources.length,
    options?.sourceEnd ?? scene.sources.length
  );
  for (let i = startIdx; i < endIdx; i++) {
    const src = scene.sources[i];
    let grpOpacity = 1;
    if (src.groupId) {
      const grp = groupMap.get(src.groupId);
      if (grp) {
        if (!grp.visible) continue;
        if (grp.opacity !== undefined && grp.opacity < 0.999) {
          grpOpacity = grp.opacity;
        }
      }
    }
    if (src.type === 'scripture') {
      if (!src.visible || !options?.scriptureOverlay) continue;
      const alpha = Math.max(0, Math.min(1, src.opacity * grpOpacity));
      if (alpha <= 0.001) continue;
      ctx.save();
      if (alpha < 0.999) ctx.globalAlpha = alpha;
      drawScriptureOverlay(ctx, options.scriptureOverlay, cw, ch);
      ctx.restore();
      continue;
    }
    if (grpOpacity < 0.999) {
      drawSource(
        ctx,
        { ...src, opacity: Math.max(0, Math.min(1, src.opacity * grpOpacity)) },
        cw,
        ch,
        media,
        nowMs,
        sceneActivatedAt,
        options,
        visited,
        depth
      );
      continue;
    }
    drawSource(ctx, src, cw, ch, media, nowMs, sceneActivatedAt, options, visited, depth);
  }
}

export function renderWithTransition(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  cw: number,
  ch: number,
  media: RenderMediaSources,
  transition: TransitionState | null,
  offscreenA: HTMLCanvasElement,
  offscreenB: HTMLCanvasElement,
  nowMs: number = performance.now(),
  programActivatedAt = 0,
  options?: RenderOptions
): boolean {
  if (!transition) {
    renderSceneToCanvas(ctx, scene, cw, ch, media, nowMs, programActivatedAt, options);
    return false;
  }

  const isManual = typeof transition.manualProgress === 'number';
  const rawT = isManual
    ? Math.max(0, Math.min(1, transition.manualProgress!))
    : Math.min(
        1,
        (nowMs - transition.startTimeMs) / Math.max(1, transition.durationMs)
      );
  const t = isManual ? rawT : applyTransitionEasing(rawT, transition.easing);

  if (transition.type === 'cut' || (!isManual && rawT >= 1)) {
    renderSceneToCanvas(
      ctx,
      transition.toScene,
      cw,
      ch,
      media,
      nowMs,
      programActivatedAt,
      options
    );
    return false;
  }

  if (offscreenA.width !== cw || offscreenA.height !== ch) {
    offscreenA.width = cw;
    offscreenA.height = ch;
  }
  if (offscreenB.width !== cw || offscreenB.height !== ch) {
    offscreenB.width = cw;
    offscreenB.height = ch;
  }

  const ctxA = offscreenA.getContext('2d');
  const ctxB = offscreenB.getContext('2d');
  if (!ctxA || !ctxB) {
    renderSceneToCanvas(
      ctx,
      transition.toScene,
      cw,
      ch,
      media,
      nowMs,
      programActivatedAt,
      options
    );
    return false;
  }

  renderSceneToCanvas(
    ctxA,
    transition.fromScene,
    cw,
    ch,
    media,
    nowMs,
    programActivatedAt,
    options
  );
  renderSceneToCanvas(
    ctxB,
    transition.toScene,
    cw,
    ch,
    media,
    nowMs,
    isManual ? nowMs - 2500 : transition.startTimeMs,
    options
  );

  ctx.clearRect(0, 0, cw, ch);

  switch (transition.type) {
    case 'fade': {
      ctx.drawImage(offscreenA, 0, 0);
      ctx.save();
      ctx.globalAlpha = t;
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      break;
    }

    case 'fadeBlack': {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, cw, ch);
      if (t < 0.5) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t * 2);
        ctx.drawImage(offscreenA, 0, 0);
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, (t - 0.5) * 2));
        ctx.drawImage(offscreenB, 0, 0);
        ctx.restore();
      }
      break;
    }

    case 'fadeWhite': {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cw, ch);
      if (t < 0.5) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t * 2);
        ctx.drawImage(offscreenA, 0, 0);
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, (t - 0.5) * 2));
        ctx.drawImage(offscreenB, 0, 0);
        ctx.restore();
      }
      break;
    }

    case 'slide': {
      const offset = cw * t;
      ctx.drawImage(offscreenA, -offset, 0);
      ctx.drawImage(offscreenB, cw - offset, 0);
      break;
    }

    case 'slideRight': {
      const offset = cw * t;
      ctx.drawImage(offscreenA, offset, 0);
      ctx.drawImage(offscreenB, -cw + offset, 0);
      break;
    }

    case 'slideUp': {
      const offset = ch * t;
      ctx.drawImage(offscreenA, 0, -offset);
      ctx.drawImage(offscreenB, 0, ch - offset);
      break;
    }

    case 'slideDown': {
      const offset = ch * t;
      ctx.drawImage(offscreenA, 0, offset);
      ctx.drawImage(offscreenB, 0, -ch + offset);
      break;
    }

    case 'wipe': {
      const p = Math.max(0, Math.min(1, t));
      ctx.drawImage(offscreenA, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, cw * p, ch);
      ctx.clip();
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(cw * p - 2, 0, 4, ch);
      break;
    }

    case 'wipeRight': {
      const p = Math.max(0, Math.min(1, t));
      ctx.drawImage(offscreenA, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(cw * (1 - p), 0, cw * p, ch);
      ctx.clip();
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(cw * (1 - p) - 2, 0, 4, ch);
      break;
    }

    case 'wipeUp': {
      const p = Math.max(0, Math.min(1, t));
      ctx.drawImage(offscreenA, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, ch * (1 - p), cw, ch * p);
      ctx.clip();
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(0, ch * (1 - p) - 2, cw, 4);
      break;
    }

    case 'circleWipe': {
      const p = Math.max(0, Math.min(1, t));
      ctx.drawImage(offscreenA, 0, 0);
      const maxR = Math.hypot(cw, ch) * 0.55;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cw / 2, ch / 2, maxR * p, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      break;
    }

    case 'diamondWipe': {
      const p = Math.max(0, Math.min(1, t));
      ctx.drawImage(offscreenA, 0, 0);
      const rx = cw * p;
      const ry = ch * p;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cw / 2, ch / 2 - ry);
      ctx.lineTo(cw / 2 + rx, ch / 2);
      ctx.lineTo(cw / 2, ch / 2 + ry);
      ctx.lineTo(cw / 2 - rx, ch / 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      break;
    }

    case 'barnDoor': {
      const p = Math.max(0, Math.min(1, t));
      ctx.drawImage(offscreenA, 0, 0);
      const halfW = (cw / 2) * p;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cw / 2 - halfW, 0, halfW * 2, ch);
      ctx.clip();
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(cw / 2 - halfW - 1, 0, 2, ch);
      ctx.fillRect(cw / 2 + halfW - 1, 0, 2, ch);
      break;
    }

    case 'zoom': {
      ctx.save();
      const sA = 1 + 0.14 * t;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(sA, sA);
      ctx.drawImage(offscreenA, -cw / 2, -ch / 2);
      ctx.restore();

      ctx.save();
      const sB = Math.max(0.1, 0.84 + 0.16 * t);
      ctx.globalAlpha = Math.max(0, Math.min(1, t));
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(sB, sB);
      ctx.drawImage(offscreenB, -cw / 2, -ch / 2);
      ctx.restore();
      break;
    }

    case 'zoomOut': {
      ctx.save();
      const sA = Math.max(0.1, 1 - 0.16 * t);
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(sA, sA);
      ctx.drawImage(offscreenA, -cw / 2, -ch / 2);
      ctx.restore();

      ctx.save();
      const sB = 1.18 - 0.18 * t;
      ctx.globalAlpha = Math.max(0, Math.min(1, t));
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(sB, sB);
      ctx.drawImage(offscreenB, -cw / 2, -ch / 2);
      ctx.restore();
      break;
    }

    case 'blurFade': {
      const p = Math.max(0, Math.min(1, t));
      const blurA = Math.round(p * 14);
      const blurB = Math.round((1 - p) * 14);
      ctx.save();
      if (blurA > 0 && 'filter' in ctx) ctx.filter = `blur(${blurA}px)`;
      ctx.globalAlpha = 1 - p;
      ctx.drawImage(offscreenA, 0, 0);
      ctx.restore();

      ctx.save();
      if (blurB > 0 && 'filter' in ctx) ctx.filter = `blur(${blurB}px)`;
      ctx.globalAlpha = p;
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      break;
    }

    case 'flip': {
      ctx.fillStyle = '#090B0E';
      ctx.fillRect(0, 0, cw, ch);
      const sx = Math.abs(Math.cos(Math.PI * t));
      const img = t < 0.5 ? offscreenA : offscreenB;
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(Math.max(0.01, sx), 0.92 + 0.08 * sx);
      ctx.drawImage(img, -cw / 2, -ch / 2);
      ctx.restore();
      break;
    }
  }

  return true;
}

export function drawEditorOverlays(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  selectedSourceId: string | null,
  showGuides: boolean,
  cw: number,
  ch: number,
  cropMode = false
) {
  if (showGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = Math.max(1.5, cw * 0.0012);
    ctx.strokeRect(cw * 0.05, ch * 0.05, cw * 0.9, ch * 0.9);
    ctx.strokeRect(cw * 0.1, ch * 0.1, cw * 0.8, ch * 0.8);
    ctx.beginPath();
    ctx.moveTo(cw / 2, 0);
    ctx.lineTo(cw / 2, ch);
    ctx.moveTo(0, ch / 2);
    ctx.lineTo(cw, ch / 2);
    ctx.stroke();
    ctx.restore();
  }

  if (!selectedSourceId) return;
  const src = scene.sources.find((s) => s.id === selectedSourceId);
  if (!src || !src.visible) return;

  const x = src.x * cw;
  const y = src.y * ch;
  const w = src.width * cw;
  const h = src.height * ch;
  const handleSize = Math.max(14, Math.min(cw, ch) * 0.02);

  ctx.save();
  ctx.strokeStyle = src.locked ? '#F59E0B' : cropMode ? '#10B981' : '#3B82F6';
  ctx.lineWidth = Math.max(2.5, Math.min(cw, ch) * 0.003);
  if (src.locked || cropMode) {
    ctx.setLineDash(cropMode ? [8, 5] : [10, 6]);
  }
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);

  if (!src.locked) {
    if (cropMode) {
      const barThick = Math.max(6, Math.min(cw, ch) * 0.008);
      const barLenH = Math.max(28, Math.min(w * 0.35, 90));
      const barLenV = Math.max(28, Math.min(h * 0.35, 90));
      ctx.fillStyle = '#10B981';
      // Top, Bottom, Left, Right crop edge bars
      ctx.fillRect(x + (w - barLenH) / 2, y - barThick / 2, barLenH, barThick);
      ctx.fillRect(x + (w - barLenH) / 2, y + h - barThick / 2, barLenH, barThick);
      ctx.fillRect(x - barThick / 2, y + (h - barLenV) / 2, barThick, barLenV);
      ctx.fillRect(x + w - barThick / 2, y + (h - barLenV) / 2, barThick, barLenV);

      const label = 'Mode rognage — Glissez un bord pour rogner';
      const fontSize = Math.max(13, Math.min(cw, ch) * 0.02);
      ctx.font = `600 ${fontSize}px Manrope, sans-serif`;
      const tw = ctx.measureText(label).width;
      const bx = Math.max(8, Math.min(cw - tw - 24, x + 8));
      const by = Math.max(8, y - fontSize - 22 > 6 ? y - fontSize - 22 : y + 8);
      ctx.fillStyle = 'rgba(6, 78, 59, 0.9)';
      ctx.fillRect(bx, by, tw + 16, fontSize + 10);
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, tw + 16, fontSize + 10);
      ctx.fillStyle = '#ECFDF5';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(label, bx + 8, by + (fontSize + 10) / 2);
    } else {
      const handles = [
        // 4 corners
        { hx: x, hy: y, edge: false },
        { hx: x + w, hy: y, edge: false },
        { hx: x, hy: y + h, edge: false },
        { hx: x + w, hy: y + h, edge: false },
        // 4 side midpoints (free width/height stretch)
        { hx: x + w / 2, hy: y, edge: true },
        { hx: x + w, hy: y + h / 2, edge: true },
        { hx: x + w / 2, hy: y + h, edge: true },
        { hx: x, hy: y + h / 2, edge: true },
      ];
      for (const pt of handles) {
        const sz = pt.edge ? handleSize * 0.92 : handleSize * 1.1;
        ctx.fillStyle = pt.edge ? '#E0F2FE' : '#FFFFFF';
        ctx.fillRect(pt.hx - sz / 2, pt.hy - sz / 2, sz, sz);
        ctx.strokeStyle = '#2563EB';
        ctx.lineWidth = Math.max(2, Math.min(cw, ch) * 0.0025);
        ctx.strokeRect(pt.hx - sz / 2, pt.hy - sz / 2, sz, sz);
      }
    }
  } else {
    const label = 'Verrouillé — Déverrouillez pour redimensionner';
    const fontSize = Math.max(14, Math.min(cw, ch) * 0.022);
    ctx.font = `600 ${fontSize}px Manrope, sans-serif`;
    const tw = ctx.measureText(label).width;
    const bx = Math.max(8, Math.min(cw - tw - 24, x + 8));
    const by = Math.max(8, y + 8);
    ctx.fillStyle = 'rgba(15, 18, 24, 0.88)';
    ctx.fillRect(bx, by, tw + 16, fontSize + 12);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, tw + 16, fontSize + 12);
    ctx.fillStyle = '#FDE68A';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + 8, by + (fontSize + 12) / 2);
  }
  ctx.restore();
}

function wrapParagraphLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\n+/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function wrapParagraphLinesWithRanges(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): Array<{ text: string; start: number; end: number }> {
  const result: Array<{ text: string; start: number; end: number }> = [];
  let cursor = 0;
  const paragraphs = text.split(/(\n+)/);
  for (const part of paragraphs) {
    if (part.includes('\n')) {
      cursor += part.length;
      continue;
    }
    const wordRegex = /\S+/g;
    let match: RegExpExecArray | null;
    let current = '';
    let currentStart = -1;
    let currentEnd = -1;

    while ((match = wordRegex.exec(part)) !== null) {
      const wStart = cursor + match.index;
      const wEnd = wStart + match[0].length;
      const word = match[0];
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        result.push({ text: current, start: currentStart, end: currentEnd });
        current = word;
        currentStart = wStart;
        currentEnd = wEnd;
      } else {
        if (!current) currentStart = wStart;
        current = test;
        currentEnd = wEnd;
      }
    }
    if (current) {
      result.push({ text: current, start: currentStart, end: currentEnd });
    }
    cursor += part.length;
  }
  return result;
}

function getHighlightIntervals(
  fullText: string,
  query?: string
): Array<[number, number]> {
  const needle = (query || '').trim().replace(/\s+/g, ' ');
  if (!needle) return [];
  const lowerFull = fullText.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  const intervals: Array<[number, number]> = [];
  let from = 0;
  while (from <= lowerFull.length - lowerNeedle.length) {
    const idx = lowerFull.indexOf(lowerNeedle, from);
    if (idx === -1) break;
    intervals.push([idx, idx + lowerNeedle.length]);
    from = idx + lowerNeedle.length;
  }
  return intervals;
}

function isBrightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 140;
}

function drawScriptureLineWithHighlight(
  ctx: CanvasRenderingContext2D,
  line: { text: string; start: number; end: number },
  anchorX: number,
  y: number,
  align: 'left' | 'center',
  fontSize: number,
  intervals: Array<[number, number]>,
  highlightColor: string
) {
  if (intervals.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = align;
    ctx.fillText(line.text, anchorX, y);
    return;
  }

  const lineW = ctx.measureText(line.text).width;
  const startX = align === 'center' ? anchorX - lineW / 2 : anchorX;

  // Clip intervals to this line
  const segs: Array<{ a: number; b: number; hl: boolean }> = [];
  let pos = 0;
  for (const [is, ie] of intervals) {
    const s = Math.max(0, is - line.start);
    const e = Math.min(line.text.length, ie - line.start);
    if (e <= s) continue;
    if (s > pos) segs.push({ a: pos, b: s, hl: false });
    segs.push({ a: s, b: e, hl: true });
    pos = e;
  }
  if (segs.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = align;
    ctx.fillText(line.text, anchorX, y);
    return;
  }
  if (pos < line.text.length) segs.push({ a: pos, b: line.text.length, hl: false });

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  let curX = startX;
  const hlTextColor = isBrightHex(highlightColor) ? '#090B0E' : '#FFFFFF';
  const padX = Math.max(4, fontSize * 0.14);
  const padY = Math.max(2, fontSize * 0.08);

  // First pass: highlight pill rectangles
  const metrics = segs.map((seg) => {
    const chunk = line.text.slice(seg.a, seg.b);
    const w = ctx.measureText(chunk).width;
    const x = curX;
    curX += w;
    return { ...seg, chunk, x, w };
  });

  ctx.save();
  ctx.shadowBlur = 0;
  for (const m of metrics) {
    if (!m.hl) continue;
    ctx.fillStyle = highlightColor;
    drawRoundedRectPath(
      ctx,
      m.x - padX * 0.6,
      y - padY,
      m.w + padX * 1.2,
      fontSize * 1.18 + padY * 2,
      Math.max(4, fontSize * 0.16)
    );
    ctx.fill();
  }
  ctx.restore();

  // Second pass: text runs
  for (const m of metrics) {
    ctx.fillStyle = m.hl ? hlTextColor : '#FFFFFF';
    ctx.fillText(m.chunk, m.x, y);
  }
  ctx.textAlign = prevAlign;
}

const scriptureBgImageCache = new Map<string, HTMLImageElement>();

function getCachedScriptureBgImage(url: string): HTMLImageElement | null {
  if (!url) return null;
  let img = scriptureBgImageCache.get(url);
  if (!img) {
    img = new Image();
    if (/^https?:\/\//i.test(url)) {
      img.crossOrigin = 'anonymous';
    }
    img.src = url;
    scriptureBgImageCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawScriptureBgFill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  overlay: ScriptureOverlayState,
  fallbackHex: string,
  alpha: number,
  radius = 0
): void {
  const hasCustomImg = Boolean(overlay.backgroundImageUrl);
  const hasPreset =
    Boolean(overlay.backgroundId) && overlay.backgroundId !== 'transparent';

  if (!hasCustomImg && !hasPreset) {
    if (radius > 0) {
      drawRoundedRectPath(ctx, x, y, w, h, radius);
    } else {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
    }
    ctx.fillStyle = hexToRgba(fallbackHex, alpha);
    ctx.fill();
    return;
  }

  ctx.save();
  if (radius > 0) {
    drawRoundedRectPath(ctx, x, y, w, h, radius);
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
  }
  ctx.clip();

  if (hasCustomImg && overlay.backgroundImageUrl) {
    const img = getCachedScriptureBgImage(overlay.backgroundImageUrl);
    if (img) {
      ctx.globalAlpha = Math.max(0.15, Math.min(1, alpha));
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      // Slight dark scrim so projected white text stays razor-sharp
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(5, 8, 15, ${Math.max(0.28, Math.min(0.62, 0.55 - (alpha - 0.8) * 0.3))})`;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
      return;
    }
  }

  const preset = getScriptureBackgroundById(overlay.backgroundId);
  const rad = ((preset.angle - 90) * Math.PI) / 180;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const diag = Math.hypot(w, h) * 0.52;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * diag,
    cy - Math.sin(rad) * diag,
    cx + Math.cos(rad) * diag,
    cy + Math.sin(rad) * diag
  );
  const stops = preset.colors.length >= 2 ? preset.colors : [fallbackHex, fallbackHex];
  stops.forEach((c, idx) => {
    grad.addColorStop(idx / Math.max(1, stops.length - 1), hexToRgba(c, alpha));
  });
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle decorative patterns rendered cleanly inside the clipped region
  if (preset.pattern === 'rays') {
    const rayGrad = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.1,
      w * 0.02,
      x + w * 0.5,
      y + h * 0.1,
      Math.max(w, h) * 0.85
    );
    rayGrad.addColorStop(0, `rgba(255, 232, 165, ${0.22 * alpha})`);
    rayGrad.addColorStop(0.5, `rgba(255, 210, 120, ${0.06 * alpha})`);
    rayGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rayGrad;
    ctx.fillRect(x, y, w, h);
  } else if (preset.pattern === 'bokeh') {
    const dots = [
      { rx: 0.18, ry: 0.25, r: 0.22, a: 0.14 },
      { rx: 0.82, ry: 0.22, r: 0.18, a: 0.12 },
      { rx: 0.52, ry: 0.78, r: 0.26, a: 0.11 },
      { rx: 0.28, ry: 0.8, r: 0.14, a: 0.09 },
      { rx: 0.76, ry: 0.72, r: 0.15, a: 0.1 },
    ];
    for (const d of dots) {
      const gx = x + w * d.rx;
      const gy = y + h * d.ry;
      const gr = Math.max(w, h) * d.r;
      const bg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      bg.addColorStop(0, hexToRgba(preset.accentSuggestion, d.a * alpha));
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
    }
  } else if (preset.pattern === 'grid') {
    ctx.strokeStyle = `rgba(255,255,255,${0.055 * alpha})`;
    ctx.lineWidth = 1;
    const step = Math.max(24, Math.min(54, Math.round(w / 24)));
    ctx.beginPath();
    for (let gx = x; gx <= x + w; gx += step) {
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
    }
    for (let gy = y; gy <= y + h; gy += step) {
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
    }
    ctx.stroke();
  } else if (preset.pattern === 'stars') {
    ctx.fillStyle = `rgba(255,255,255,${0.32 * alpha})`;
    const seedCoords = [
      [0.08, 0.14], [0.19, 0.29], [0.27, 0.09], [0.41, 0.21], [0.55, 0.11],
      [0.68, 0.24], [0.83, 0.13], [0.91, 0.34], [0.14, 0.67], [0.36, 0.78],
      [0.62, 0.72], [0.85, 0.82], [0.74, 0.45], [0.24, 0.52], [0.48, 0.38],
    ];
    for (let i = 0; i < seedCoords.length; i++) {
      const [sx, sy] = seedCoords[i];
      ctx.beginPath();
      ctx.arc(x + w * sx, y + h * sy, i % 3 === 0 ? 2 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (preset.pattern === 'cross') {
    const cxCross = x + w * 0.5;
    const cyCross = y + h * 0.46;
    const arm = Math.min(w, h) * 0.22;
    const crossGlow = ctx.createRadialGradient(
      cxCross,
      cyCross,
      4,
      cxCross,
      cyCross,
      arm * 1.9
    );
    crossGlow.addColorStop(0, `rgba(250, 204, 21, ${0.18 * alpha})`);
    crossGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = crossGlow;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = `rgba(250, 204, 21, ${0.12 * alpha})`;
    const thick = Math.max(4, Math.min(18, arm * 0.11));
    ctx.fillRect(cxCross - thick / 2, cyCross - arm, thick, arm * 2.15);
    ctx.fillRect(cxCross - arm * 0.68, cyCross - arm * 0.45, arm * 1.36, thick);
  } else if (preset.pattern === 'vignette') {
    const vg = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(w, h) * 0.15,
      cx,
      cy,
      Math.max(w, h) * 0.72
    );
    vg.addColorStop(0, 'rgba(255,255,255,0.03)');
    vg.addColorStop(1, `rgba(0,0,0,${0.42 * alpha})`);
    ctx.fillStyle = vg;
    ctx.fillRect(x, y, w, h);
  }

  ctx.restore();
}

export function drawScriptureOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: ScriptureOverlayState,
  cw: number,
  ch: number
) {
  const body = overlay.body.trim();
  if (!body) return;

  const isPortrait = ch > cw;
  const family = fontStackFor(overlay.fontFamily);
  const accent = overlay.accentColor || '#22C55E';
  const alpha = Math.max(0.15, Math.min(1, overlay.bgOpacity ?? 0.88));
  const baseScale = (overlay.fontSize || 42) / 42;
  const hlColor = overlay.highlightColor || '#FACC15';
  const hlIntervals = getHighlightIntervals(body, overlay.highlightText);

  ctx.save();

  // Apply operator 4-side crop mask (top / right / bottom / left trimmed cleanly)
  if (overlay.crop) {
    const cTop = Math.max(0, Math.min(0.45, overlay.crop.top || 0)) * ch;
    const cRight = Math.max(0, Math.min(0.45, overlay.crop.right || 0)) * cw;
    const cBottom = Math.max(0, Math.min(0.45, overlay.crop.bottom || 0)) * ch;
    const cLeft = Math.max(0, Math.min(0.45, overlay.crop.left || 0)) * cw;
    if (cTop > 0 || cRight > 0 || cBottom > 0 || cLeft > 0) {
      const clipW = Math.max(16, cw - cLeft - cRight);
      const clipH = Math.max(16, ch - cTop - cBottom);
      ctx.beginPath();
      ctx.rect(cLeft, cTop, clipW, clipH);
      ctx.clip();
    }
  }

  // Manual drag & resize override for Bible & Hymn overlays
  if (overlay.customRect) {
    const r = overlay.customRect;
    const rx = Math.max(0, Math.min(0.95, r.x)) * cw;
    const ry = Math.max(0, Math.min(0.95, r.y)) * ch;
    const rw = Math.max(0.12, Math.min(1, r.width)) * cw;
    const rh = Math.max(0.08, Math.min(1, r.height)) * ch;
    const rad = Math.max(10, Math.min(20, Math.min(rw, rh) * 0.06));
    drawScriptureBgFill(ctx, rx, ry, rw, rh, overlay, '#090D16', alpha, rad);
    drawRoundedRectPath(ctx, rx, ry, rw, rh, rad);
    ctx.lineWidth = Math.max(2, Math.round(ch * 0.003));
    ctx.strokeStyle = hexToRgba(accent, 0.9);
    ctx.stroke();

    // Accent bar left
    ctx.fillStyle = accent;
    ctx.fillRect(rx, ry + rad * 0.6, Math.max(5, rw * 0.012), Math.max(12, rh - rad * 1.2));

    const pad = Math.max(14, Math.min(34, rw * 0.04));
    const maxW = Math.max(60, rw - pad * 2);
    const titleSz = Math.max(13, Math.min(34, Math.min(rw, rh) * 0.14 * Math.min(1.2, baseScale)));
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${titleSz}px "Manrope", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(overlay.title, rx + pad, ry + pad * 0.72, maxW);

    let textStartY = ry + pad * 0.72 + titleSz * 1.28;
    if (overlay.subtitle) {
      const subSz = Math.max(10, Math.round(titleSz * 0.62));
      ctx.font = `500 ${subSz}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(overlay.subtitle, rx + pad, ry + pad * 0.72 + titleSz * 1.15, maxW);
      textStartY = ry + pad * 0.72 + titleSz * 1.15 + subSz * 1.45;
    }

    const availH = Math.max(24, ry + rh - pad * 0.7 - textStartY);
    let bSize = Math.max(12, Math.min(48, rh * 0.18 * baseScale));
    ctx.font = `600 ${bSize}px ${family}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    while (lines.length * bSize * 1.32 > availH && bSize > 11) {
      bSize -= 1.5;
      ctx.font = `600 ${bSize}px ${family}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }
    const lineH = bSize * 1.32;
    let ly = textStartY;
    for (const line of lines) {
      if (ly + bSize > ry + rh - pad * 0.4) break;
      drawScriptureLineWithHighlight(ctx, line, rx + pad, ly, 'left', bSize, hlIntervals, hlColor);
      ly += lineH;
    }
    ctx.restore();
    return;
  }

  if (overlay.layout === 'fullscreen') {
    drawScriptureBgFill(ctx, 0, 0, cw, ch, overlay, '#090D16', alpha, 0);

    ctx.fillStyle = accent;
    ctx.fillRect(cw * 0.08, ch * 0.14, Math.min(96, cw * 0.12), Math.max(4, ch * 0.006));

    const padX = cw * 0.09;
    const maxW = cw - padX * 2;
    const titleSize = Math.round(Math.min(cw, ch) * 0.048 * Math.min(1.25, baseScale));
    const bodySize = Math.round(
      Math.min(cw, ch) * (isPortrait ? 0.056 : 0.058) * baseScale
    );

    ctx.font = `700 ${titleSize}px "Manrope", sans-serif`;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(overlay.title, padX, ch * 0.17, maxW);

    if (overlay.subtitle) {
      ctx.font = `500 ${Math.round(titleSize * 0.58)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(overlay.subtitle, padX, ch * 0.17 + titleSize * 1.25, maxW);
    }

    ctx.font = `600 ${bodySize}px ${family}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    let actualBodySize = bodySize;
    const maxBodyH = ch * 0.58;
    while (lines.length * actualBodySize * 1.38 > maxBodyH && actualBodySize > 18) {
      actualBodySize -= 2;
      ctx.font = `600 ${actualBodySize}px ${family}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }

    const lineH = actualBodySize * 1.38;
    const totalH = lines.length * lineH;
    let y = ch * 0.56 - totalH / 2;
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 12;
    for (const line of lines) {
      drawScriptureLineWithHighlight(
        ctx,
        line,
        cw / 2,
        y,
        'center',
        actualBodySize,
        hlIntervals,
        hlColor
      );
      y += lineH;
    }
    ctx.restore();
    return;
  }

  if (overlay.layout === 'glass') {
    const cardW = cw * (isPortrait ? 0.9 : 0.82);
    const padX = cardW * 0.06;
    const maxW = cardW - padX * 2;
    const bodySize = Math.round(
      Math.min(cw, ch) * (isPortrait ? 0.048 : 0.044) * baseScale
    );
    const titleSize = Math.round(Math.max(16, bodySize * 0.62));

    ctx.font = `600 ${bodySize}px ${family}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    let actualBodySize = bodySize;
    const maxCardH = ch * 0.72;
    while (lines.length * actualBodySize * 1.35 + titleSize * 3.2 > maxCardH && actualBodySize > 16) {
      actualBodySize -= 2;
      ctx.font = `600 ${actualBodySize}px ${family}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }
    const lineH = actualBodySize * 1.35;
    const cardH = Math.min(maxCardH, lines.length * lineH + titleSize * 3.2 + 28);
    const cardX = (cw - cardW) / 2;
    const cardY = (ch - cardH) / 2;

    const cardRad = Math.min(24, cw * 0.02);
    drawScriptureBgFill(ctx, cardX, cardY, cardW, cardH, overlay, '#0B0F17', alpha, cardRad);
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRad);
    ctx.lineWidth = Math.max(2, cw * 0.0018);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();

    ctx.fillStyle = accent;
    drawRoundedRectPath(ctx, cw / 2 - 42, cardY + 14, 84, 5, 3);
    ctx.fill();

    ctx.font = `700 ${titleSize}px "Manrope", sans-serif`;
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      overlay.subtitle ? `${overlay.title} · ${overlay.subtitle}` : overlay.title,
      cw / 2,
      cardY + 28,
      maxW
    );

    ctx.font = `600 ${actualBodySize}px ${family}`;
    let y = cardY + 28 + titleSize * 1.65;
    for (const line of lines) {
      drawScriptureLineWithHighlight(
        ctx,
        line,
        cw / 2,
        y,
        'center',
        actualBodySize,
        hlIntervals,
        hlColor
      );
      y += lineH;
    }
    ctx.restore();
    return;
  }

  // Split-screen layouts (half-screen text leaving the other half for the camera)
  if (overlay.layout === 'splitLeft' || overlay.layout === 'splitRight') {
    const panelW = cw * (isPortrait ? 0.94 : 0.48);
    const panelX = overlay.layout === 'splitLeft' ? 0 : cw - panelW;
    const panelH = isPortrait ? ch * 0.46 : ch;
    const panelY = isPortrait ? (overlay.layout === 'splitLeft' ? 0 : ch - panelH) : 0;

    drawScriptureBgFill(ctx, panelX, panelY, panelW, panelH, overlay, '#0A101E', Math.min(1, alpha + 0.05), 0);

    ctx.fillStyle = accent;
    if (isPortrait) {
      ctx.fillRect(panelX, overlay.layout === 'splitLeft' ? panelH - 5 : panelY, panelW, 5);
    } else {
      ctx.fillRect(overlay.layout === 'splitLeft' ? panelW - 5 : panelX, 0, 5, panelH);
    }

    const padX = panelW * 0.08;
    const maxW = panelW - padX * 2;
    const titleSize = Math.round(Math.min(panelW, panelH) * 0.058 * Math.min(1.2, baseScale));
    const bodySize = Math.round(Math.min(panelW, panelH) * 0.068 * baseScale);

    ctx.font = `700 ${titleSize}px "Manrope", sans-serif`;
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(overlay.title, panelX + padX, panelY + panelH * 0.14, maxW);

    if (overlay.subtitle) {
      ctx.font = `500 ${Math.round(titleSize * 0.65)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(overlay.subtitle, panelX + padX, panelY + panelH * 0.14 + titleSize * 1.28, maxW);
    }

    ctx.font = `600 ${bodySize}px ${family}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    let actualSize = bodySize;
    const maxH = panelH * 0.62;
    while (lines.length * actualSize * 1.38 > maxH && actualSize > 16) {
      actualSize -= 2;
      ctx.font = `600 ${actualSize}px ${family}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }
    const lineH = actualSize * 1.38;
    let y = panelY + panelH * 0.56 - (lines.length * lineH) / 2;
    for (const line of lines) {
      drawScriptureLineWithHighlight(ctx, line, panelX + padX, y, 'left', actualSize, hlIntervals, hlColor);
      y += lineH;
    }
    ctx.restore();
    return;
  }

  // Side column vertical panel on the right
  if (overlay.layout === 'sideColumn') {
    const colW = cw * (isPortrait ? 0.92 : 0.32);
    const colX = cw - colW - cw * 0.025;
    const colY = ch * 0.06;
    const colH = ch * 0.88;
    drawScriptureBgFill(ctx, colX, colY, colW, colH, overlay, '#0A0E17', alpha, 18);
    drawRoundedRectPath(ctx, colX, colY, colW, colH, 18);
    ctx.lineWidth = 2;
    ctx.strokeStyle = hexToRgba(accent, 0.7);
    ctx.stroke();

    const padX = colW * 0.09;
    const maxW = colW - padX * 2;
    const titleSize = Math.round(Math.min(colW, colH) * 0.064 * Math.min(1.15, baseScale));
    const bodySize = Math.round(Math.min(colW, colH) * 0.07 * baseScale);
    ctx.fillStyle = accent;
    ctx.fillRect(colX + padX, colY + 26, Math.min(64, maxW * 0.4), 4);
    ctx.font = `700 ${titleSize}px "Manrope", sans-serif`;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(overlay.title, colX + padX, colY + 40, maxW);
    if (overlay.subtitle) {
      ctx.font = `500 ${Math.round(titleSize * 0.62)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(overlay.subtitle, colX + padX, colY + 40 + titleSize * 1.25, maxW);
    }
    ctx.font = `600 ${bodySize}px ${family}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    let actualSize = bodySize;
    while (lines.length * actualSize * 1.38 > colH * 0.68 && actualSize > 15) {
      actualSize -= 2;
      ctx.font = `600 ${actualSize}px ${family}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }
    const lineH = actualSize * 1.38;
    let y = colY + colH * 0.56 - (lines.length * lineH) / 2;
    for (const line of lines) {
      drawScriptureLineWithHighlight(ctx, line, colX + padX, y, 'left', actualSize, hlIntervals, hlColor);
      y += lineH;
    }
    ctx.restore();
    return;
  }

  // Top banner
  if (overlay.layout === 'topBanner') {
    const bandW = cw * (isPortrait ? 0.94 : 0.88);
    const bandX = (cw - bandW) / 2;
    const padX = bandW * 0.04;
    const maxW = bandW - padX * 2;
    const bodySize = Math.round(Math.min(cw, ch) * (isPortrait ? 0.04 : 0.032) * baseScale);
    const titleSize = Math.round(Math.max(15, bodySize * 0.68));
    ctx.font = `600 ${bodySize}px ${family}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    let actualSize = bodySize;
    while (lines.length * actualSize * 1.3 + titleSize * 2 > ch * 0.34 && actualSize > 15) {
      actualSize -= 2;
      ctx.font = `600 ${actualSize}px ${family}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }
    const lineH = actualSize * 1.3;
    const bandH = Math.min(ch * 0.34, lines.length * lineH + titleSize * 2 + 24);
    const bandY = ch * 0.04;
    drawScriptureBgFill(ctx, bandX, bandY, bandW, bandH, overlay, '#0A0E16', alpha, 16);
    ctx.fillStyle = accent;
    ctx.fillRect(bandX + 16, bandY, bandW - 32, 4);
    ctx.font = `700 ${titleSize}px "Manrope", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accent;
    ctx.fillText(
      overlay.subtitle ? `${overlay.title} · ${overlay.subtitle}` : overlay.title,
      cw / 2,
      bandY + 12,
      maxW
    );
    ctx.font = `600 ${actualSize}px ${family}`;
    let y = bandY + 16 + titleSize * 1.3;
    for (const line of lines) {
      drawScriptureLineWithHighlight(ctx, line, cw / 2, y, 'center', actualSize, hlIntervals, hlColor);
      y += lineH;
    }
    ctx.restore();
    return;
  }

  // Minimalist full-width bottom cinema bar
  if (overlay.layout === 'bottomBar') {
    const bodySize = Math.round(Math.min(cw, ch) * (isPortrait ? 0.036 : 0.03) * baseScale);
    const titleSize = Math.round(Math.max(14, bodySize * 0.65));
    const maxW = cw * 0.9;
    ctx.font = `600 ${bodySize}px ${family}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    let actualSize = bodySize;
    while (lines.length * actualSize * 1.28 > ch * 0.2 && actualSize > 14) {
      actualSize -= 2;
      ctx.font = `600 ${actualSize}px ${family}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }
    const lineH = actualSize * 1.28;
    const barH = Math.min(ch * 0.28, lines.length * lineH + titleSize * 1.6 + 24);
    const barY = ch - barH;
    drawScriptureBgFill(ctx, 0, barY, cw, barH, overlay, '#05070B', Math.min(1, alpha + 0.06), 0);
    ctx.fillStyle = accent;
    ctx.fillRect(0, barY, cw, 3);
    ctx.font = `700 ${titleSize}px "Manrope", sans-serif`;
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(overlay.title, cw / 2, barY + 9, maxW);
    ctx.font = `600 ${actualSize}px ${family}`;
    let y = barY + 12 + titleSize * 1.3;
    for (const line of lines) {
      drawScriptureLineWithHighlight(ctx, line, cw / 2, y, 'center', actualSize, hlIntervals, hlColor);
      y += lineH;
    }
    ctx.restore();
    return;
  }

  // Scrolling continuous bottom ticker for Bible verses / hymns
  if (overlay.layout === 'tickerScroll') {
    const barH = Math.max(46, Math.round(ch * 0.088));
    const barY = ch - barH;
    drawScriptureBgFill(ctx, 0, barY, cw, barH, overlay, '#0B0F17', Math.min(1, alpha + 0.05), 0);
    ctx.fillStyle = accent;
    ctx.fillRect(0, barY, cw, 3);
    const badgeW = Math.min(cw * 0.28, 260);
    ctx.fillRect(0, barY, badgeW, barH);
    ctx.font = `700 ${Math.round(barH * 0.34)}px "Manrope", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(overlay.title, badgeW / 2, barY + barH / 2, badgeW - 18);

    const text = `   ${body.replace(/\s+/g, ' ')}   •   `;
    const fontSize = Math.round(barH * 0.42);
    ctx.font = `600 ${fontSize}px ${family}`;
    const textW = Math.max(200, ctx.measureText(text).width);
    const scrollX = ((performance.now() / 1000) * 95) % textW;
    ctx.save();
    ctx.beginPath();
    ctx.rect(badgeW, barY, cw - badgeW, barH);
    ctx.clip();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    let x = badgeW - scrollX;
    while (x < cw + textW) {
      ctx.fillText(text, x, barY + barH / 2);
      x += textW;
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // Framed center card
  if (overlay.layout === 'centerCard') {
    const cardW = cw * (isPortrait ? 0.9 : 0.72);
    const padX = cardW * 0.07;
    const maxW = cardW - padX * 2;
    const bodySize = Math.round(Math.min(cw, ch) * 0.048 * baseScale);
    const titleSize = Math.round(Math.max(18, bodySize * 0.56));
    ctx.font = `600 ${bodySize}px ${family}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    let actualSize = bodySize;
    while (lines.length * actualSize * 1.38 + titleSize * 3.4 > ch * 0.72 && actualSize > 16) {
      actualSize -= 2;
      ctx.font = `600 ${actualSize}px ${family}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }
    const lineH = actualSize * 1.38;
    const cardH = Math.min(ch * 0.74, lines.length * lineH + titleSize * 3.2 + 40);
    const cardX = (cw - cardW) / 2;
    const cardY = (ch - cardH) / 2;
    drawScriptureBgFill(ctx, cardX, cardY, cardW, cardH, overlay, '#0F141E', alpha, 20);
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.lineWidth = 4;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.font = `700 ${titleSize}px "Manrope", sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(overlay.title, cw / 2, cardY + 26, maxW);
    if (overlay.subtitle) {
      ctx.font = `500 ${Math.round(titleSize * 0.7)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = accent;
      ctx.fillText(overlay.subtitle, cw / 2, cardY + 28 + titleSize * 1.3, maxW);
    }
    ctx.font = `600 ${actualSize}px ${family}`;
    let y = cardY + 34 + titleSize * 2.4;
    for (const line of lines) {
      drawScriptureLineWithHighlight(ctx, line, cw / 2, y, 'center', actualSize, hlIntervals, hlColor);
      y += lineH;
    }
    ctx.restore();
    return;
  }

  // Fullscreen worship gradient & golden solemn classic church layout
  if (overlay.layout === 'worshipGradient' || overlay.layout === 'goldClassic') {
    const isGold = overlay.layout === 'goldClassic';
    const hasExplicitBg =
      Boolean(overlay.backgroundImageUrl) ||
      (Boolean(overlay.backgroundId) && overlay.backgroundId !== 'transparent');
    if (hasExplicitBg) {
      drawScriptureBgFill(ctx, 0, 0, cw, ch, overlay, '#111827', Math.min(1, alpha + 0.06), 0);
    } else {
      const grad = ctx.createLinearGradient(0, 0, cw, ch);
      if (isGold) {
        grad.addColorStop(0, hexToRgba('#140D04', Math.min(1, alpha + 0.08)));
        grad.addColorStop(0.5, hexToRgba('#2B1D09', Math.min(1, alpha + 0.06)));
        grad.addColorStop(1, hexToRgba('#0E0904', Math.min(1, alpha + 0.08)));
      } else {
        grad.addColorStop(0, hexToRgba('#13072A', Math.min(1, alpha + 0.08)));
        grad.addColorStop(0.5, hexToRgba('#2E1065', alpha));
        grad.addColorStop(1, hexToRgba('#0B1120', Math.min(1, alpha + 0.08)));
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
    }

    const frameAccent = isGold ? '#F59E0B' : '#C084FC';
    if (isGold) {
      ctx.strokeStyle = hexToRgba('#F59E0B', 0.45);
      ctx.lineWidth = 3;
      ctx.strokeRect(cw * 0.04, ch * 0.05, cw * 0.92, ch * 0.9);
    }

    const padX = cw * 0.09;
    const maxW = cw - padX * 2;
    const titleSize = Math.round(Math.min(cw, ch) * 0.046 * Math.min(1.2, baseScale));
    const bodySize = Math.round(Math.min(cw, ch) * (isPortrait ? 0.056 : 0.06) * baseScale);
    const chosenFamily = isGold ? 'Georgia, serif' : family;

    ctx.font = `700 ${titleSize}px ${chosenFamily}`;
    ctx.fillStyle = frameAccent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(overlay.title, cw / 2, ch * 0.14, maxW);
    if (overlay.subtitle) {
      ctx.font = `500 ${Math.round(titleSize * 0.56)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(overlay.subtitle, cw / 2, ch * 0.14 + titleSize * 1.28, maxW);
    }

    ctx.font = `600 ${bodySize}px ${chosenFamily}`;
    let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    let actualSize = bodySize;
    while (lines.length * actualSize * 1.4 > ch * 0.58 && actualSize > 18) {
      actualSize -= 2;
      ctx.font = `600 ${actualSize}px ${chosenFamily}`;
      lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
    }
    const lineH = actualSize * 1.4;
    let y = ch * 0.55 - (lines.length * lineH) / 2;
    for (const line of lines) {
      drawScriptureLineWithHighlight(ctx, line, cw / 2, y, 'center', actualSize, hlIntervals, hlColor);
      y += lineH;
    }
    ctx.restore();
    return;
  }

  // Default: sleek broadcast lower-third band over live video
  const bandW = cw * (isPortrait ? 0.94 : 0.88);
  const bandX = (cw - bandW) / 2;
  const padX = bandW * 0.04;
  const maxW = bandW - padX * 2;
  const bodySize = Math.round(
    Math.min(cw, ch) * (isPortrait ? 0.044 : 0.036) * baseScale
  );
  const titleSize = Math.round(Math.max(15, bodySize * 0.66));

  ctx.font = `600 ${bodySize}px ${family}`;
  let lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
  let actualBodySize = bodySize;
  const maxBandH = ch * 0.42;
  while (lines.length * actualBodySize * 1.32 + titleSize * 2.2 > maxBandH && actualBodySize > 15) {
    actualBodySize -= 2;
    ctx.font = `600 ${actualBodySize}px ${family}`;
    lines = wrapParagraphLinesWithRanges(ctx, body, maxW);
  }
  const lineH = actualBodySize * 1.32;
  const bandH = Math.min(maxBandH, lines.length * lineH + titleSize * 2.1 + 26);
  const bandY = ch - bandH - ch * 0.05;

  const bandRad = Math.min(18, cw * 0.015);
  drawScriptureBgFill(ctx, bandX, bandY, bandW, bandH, overlay, '#0A0E16', alpha, bandRad);
  drawRoundedRectPath(ctx, bandX, bandY, bandW, bandH, bandRad);
  ctx.lineWidth = Math.max(1.5, cw * 0.0014);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();

  ctx.fillStyle = accent;
  drawRoundedRectPath(
    ctx,
    bandX + 12,
    bandY + 14,
    Math.max(5, cw * 0.0045),
    bandH - 28,
    3
  );
  ctx.fill();

  const textStartX = bandX + Math.max(28, padX);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${titleSize}px "Manrope", sans-serif`;
  ctx.fillStyle = accent;
  ctx.fillText(
    overlay.subtitle ? `${overlay.title}  ·  ${overlay.subtitle}` : overlay.title,
    textStartX,
    bandY + 14,
    bandW - padX - 24
  );

  ctx.font = `600 ${actualBodySize}px ${family}`;
  let y = bandY + 18 + titleSize * 1.35;
  for (const line of lines) {
    drawScriptureLineWithHighlight(
      ctx,
      line,
      textStartX,
      y,
      'left',
      actualBodySize,
      hlIntervals,
      hlColor
    );
    y += lineH;
  }

  ctx.restore();
}

export function drawViewerTicker(
  ctx: CanvasRenderingContext2D,
  ticker: ViewerTickerState,
  cw: number,
  ch: number,
  nowMs: number = performance.now()
) {
  if (!ticker.enabled || ticker.items.length === 0) return;
  const barH = Math.max(38, Math.round(ch * 0.068));
  const barY = ticker.position === 'top' ? 0 : ch - barH;
  const badgeW = Math.min(cw * 0.24, 210);
  const bg = ticker.bgColor || '#0B1220';
  const accent = ticker.accentColor || '#E53935';

  ctx.save();
  ctx.fillStyle = hexToRgba(bg, 0.94);
  ctx.fillRect(0, barY, cw, barH);
  ctx.fillStyle = accent;
  ctx.fillRect(0, ticker.position === 'top' ? barY + barH - 3 : barY, cw, 3);
  ctx.fillRect(0, barY, badgeW, barH);

  ctx.font = `700 ${Math.round(barH * 0.34)}px "Manrope", sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ticker.label || 'COMMENTAIRES', badgeW / 2, barY + barH / 2, badgeW - 14);

  const combined = ticker.items
    .map((m) => `[${m.platform.toUpperCase()}] ${m.author} : ${m.text.replace(/\s+/g, ' ')}`)
    .join('   ★   ');
  const fullText = `   ${combined}   ★   `;
  const fontSize = Math.round(barH * 0.42);
  ctx.font = `600 ${fontSize}px "Manrope", sans-serif`;
  const textW = Math.max(240, ctx.measureText(fullText).width);
  const speed = Math.max(30, Math.min(240, ticker.speed || 90));
  const offset = ((nowMs / 1000) * speed) % textW;

  ctx.beginPath();
  ctx.rect(badgeW, barY, cw - badgeW, barH);
  ctx.clip();
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  let x = badgeW - offset;
  while (x < cw + textW) {
    ctx.fillText(fullText, x, barY + barH / 2);
    x += textW;
  }
  ctx.restore();
}
