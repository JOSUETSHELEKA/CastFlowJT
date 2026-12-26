import {
  ChromaKeySettings,
  Scene,
  SceneSource,
  ScriptureOverlayState,
  TransitionType,
} from '../types/studio';

export interface RenderMediaSources {
  cameraVideo: HTMLVideoElement | null;
  cameraActive: boolean;
  cameraVideos?: Map<string, HTMLVideoElement>;
  screenVideo: HTMLVideoElement | null;
  screenActive: boolean;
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
  zoom = 1
) {
  const sw = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
  const sh = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
  if (!sw || !sh) return;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const z = Math.max(1, Math.min(8, zoom));
  const zW = sw / z;
  const zH = sh / z;
  const zX = (sw - zW) / 2;
  const zY = (sh - zH) / 2;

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

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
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
        drawCtx.drawImage(nestedBuf.canvas, drawX, drawY, drawW, drawH);
      }
      break;
    }

    case 'image': {
      if (src.imageUrl) {
        let img = media.imageCache.get(src.imageUrl);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = src.imageUrl;
          media.imageCache.set(src.imageUrl, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          drawMediaCover(drawCtx, img, drawX, drawY, drawW, drawH, src.fitMode || 'cover');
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
          src.fitMode || 'contain'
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
      const slides = src.slides || [];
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
          'Importez un fichier .pptx ou des images'
        );
        break;
      }

      if (slide.imageUrl) {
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
          drawMediaCover(ctx, img, x, y, w, h, src.fitMode || 'contain');
        }
        // Subtle overlay caption if slide also has meaningful extracted text
        const hasTextOverlay =
          slide.bullets.length > 0 && slide.title.length > 0;
        if (hasTextOverlay) {
          const bandH = Math.max(46, h * 0.22);
          const grad = ctx.createLinearGradient(0, y + h - bandH, 0, y + h);
          grad.addColorStop(0, 'rgba(9, 11, 14, 0)');
          grad.addColorStop(1, 'rgba(9, 11, 14, 0.88)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y + h - bandH, w, bandH);
          const titleSz = Math.max(16, Math.min(34, h * 0.052));
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `700 ${titleSz}px "Manrope", "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(slide.title, x + w * 0.05, y + h - h * 0.045, w * 0.9);
        }
      } else {
        // Styled broadcast slide card for text-based PowerPoint slides
        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, '#0F172A');
        grad.addColorStop(1, '#1E293B');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Accent top bar
        ctx.fillStyle = src.accentColor || '#3B82F6';
        ctx.fillRect(x, y, w, Math.max(4, h * 0.012));

        const padX = w * 0.08;
        const maxTextW = w - padX * 2;
        const titleSize = Math.max(20, Math.min(54, h * 0.085));
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${titleSize}px "Manrope", "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const nextY = drawTopWrappedText(
          ctx,
          slide.title,
          x + padX,
          y + h * 0.14,
          maxTextW,
          titleSize * 1.25,
          'left'
        );

        const bulletSize = Math.max(14, Math.min(34, h * 0.05));
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `400 ${bulletSize}px "Plus Jakarta Sans", sans-serif`;
        let cursorY = Math.max(nextY + h * 0.05, y + h * 0.34);
        for (const bullet of slide.bullets) {
          if (cursorY > y + h * 0.88) break;
          cursorY =
            drawTopWrappedText(
              ctx,
              `• ${bullet}`,
              x + padX,
              cursorY,
              maxTextW,
              bulletSize * 1.38,
              'left'
            ) +
            bulletSize * 0.4;
        }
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
            zoom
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
            zoom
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
        drawMediaCover(drawCtx, media.screenVideo, drawX, drawY, drawW, drawH, src.fitMode || 'contain');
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
          digitalZoom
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
        drawMediaCover(drawCtx, streamVid, drawX, drawY, drawW, drawH, src.fitMode || 'contain');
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
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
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
        drawWrappedText(
          ctx,
          shownText + (anim && anim.visibleCharsRatio < 1 ? '▌' : ''),
          x + 20 * scaleFactor,
          y + h / 2,
          Math.max(40, w - 40 * scaleFactor),
          fSize * 1.18,
          src.textAlign || 'center'
        );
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
      const titleSize = Math.max(16, (src.fontSize ?? 34) * scaleFactor);
      ctx.fillStyle = src.textColor || '#F8FAFC';
      ctx.font = `700 ${titleSize}px ${fontStackFor(src.fontFamily)}`;

      if ('letterSpacing' in ctx && (src.letterSpacing ?? 0) > 0) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
          `${(src.letterSpacing ?? 0) * scaleFactor}px`;
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        titleText,
        x + padX,
        src.subText ? y + h * 0.41 : y + h * 0.53,
        w - padX * 2
      );

      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
      }

      if (src.subText) {
        const subSize = Math.max(12, titleSize * 0.54);
        ctx.fillStyle = 'rgba(203, 213, 225, 0.92)';
        ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(src.subText, x + padX, y + h * 0.72, w - padX * 2);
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
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#090B0E';
  ctx.fillRect(0, 0, cw, ch);

  const visited = visitedScenes || new Set<string>([scene.id]);
  for (const src of scene.sources) {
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
  const t = isManual ? rawT : easeOutCubic(rawT);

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
        ctx.globalAlpha = 1 - t * 2;
        ctx.drawImage(offscreenA, 0, 0);
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = (t - 0.5) * 2;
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

    case 'wipe': {
      ctx.drawImage(offscreenA, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, cw * t, ch);
      ctx.clip();
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      // Subtle crisp wipe edge bar
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(cw * t - 2, 0, 4, ch);
      break;
    }

    case 'circleWipe': {
      ctx.drawImage(offscreenA, 0, 0);
      const maxR = Math.hypot(cw, ch) * 0.55;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cw / 2, ch / 2, maxR * t, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(offscreenB, 0, 0);
      ctx.restore();
      break;
    }

    case 'zoom': {
      ctx.save();
      const sA = 1 + 0.1 * t;
      ctx.globalAlpha = 1 - t;
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(sA, sA);
      ctx.drawImage(offscreenA, -cw / 2, -ch / 2);
      ctx.restore();

      ctx.save();
      const sB = 0.88 + 0.12 * t;
      ctx.globalAlpha = t;
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(sB, sB);
      ctx.drawImage(offscreenB, -cw / 2, -ch / 2);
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
  ch: number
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
  ctx.strokeStyle = src.locked ? '#F59E0B' : '#3B82F6';
  ctx.lineWidth = Math.max(2.5, Math.min(cw, ch) * 0.003);
  ctx.strokeRect(x, y, w, h);

  if (!src.locked) {
    const corners = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ];
    for (const [hx, hy] of corners) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(
        hx - handleSize / 2,
        hy - handleSize / 2,
        handleSize,
        handleSize
      );
      ctx.strokeRect(
        hx - handleSize / 2,
        hy - handleSize / 2,
        handleSize,
        handleSize
      );
    }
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
  const alpha = Math.max(0.25, Math.min(1, overlay.bgOpacity ?? 0.88));
  const baseScale = (overlay.fontSize || 42) / 42;

  ctx.save();

  if (overlay.layout === 'fullscreen') {
    // Rich dark broadcast gradient backdrop
    const grad = ctx.createLinearGradient(0, 0, cw, ch);
    grad.addColorStop(0, hexToRgba('#090D16', alpha));
    grad.addColorStop(1, hexToRgba('#111827', Math.min(1, alpha + 0.06)));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle top & bottom framing hairlines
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

    // Main verse / lyrics text centered vertically
    ctx.font = `600 ${bodySize}px ${family}`;
    let lines = wrapParagraphLines(ctx, body, maxW);
    let actualBodySize = bodySize;
    const maxBodyH = ch * 0.58;
    while (lines.length * actualBodySize * 1.38 > maxBodyH && actualBodySize > 18) {
      actualBodySize -= 2;
      ctx.font = `600 ${actualBodySize}px ${family}`;
      lines = wrapParagraphLines(ctx, body, maxW);
    }

    const lineH = actualBodySize * 1.38;
    const totalH = lines.length * lineH;
    let y = ch * 0.56 - totalH / 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 12;
    for (const line of lines) {
      ctx.fillText(line, cw / 2, y, maxW);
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
    let lines = wrapParagraphLines(ctx, body, maxW);
    let actualBodySize = bodySize;
    const maxCardH = ch * 0.72;
    while (lines.length * actualBodySize * 1.35 + titleSize * 3.2 > maxCardH && actualBodySize > 16) {
      actualBodySize -= 2;
      ctx.font = `600 ${actualBodySize}px ${family}`;
      lines = wrapParagraphLines(ctx, body, maxW);
    }
    const lineH = actualBodySize * 1.35;
    const cardH = Math.min(maxCardH, lines.length * lineH + titleSize * 3.2 + 28);
    const cardX = (cw - cardW) / 2;
    const cardY = (ch - cardH) / 2;

    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, Math.min(24, cw * 0.02));
    ctx.fillStyle = hexToRgba('#0B0F17', alpha);
    ctx.fill();
    ctx.lineWidth = Math.max(2, cw * 0.0018);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();

    // Accent pill bar top center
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
    ctx.fillStyle = '#FFFFFF';
    let y = cardY + 28 + titleSize * 1.65;
    for (const line of lines) {
      ctx.fillText(line, cw / 2, y, maxW);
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
  let lines = wrapParagraphLines(ctx, body, maxW);
  let actualBodySize = bodySize;
  const maxBandH = ch * 0.42;
  while (lines.length * actualBodySize * 1.32 + titleSize * 2.2 > maxBandH && actualBodySize > 15) {
    actualBodySize -= 2;
    ctx.font = `600 ${actualBodySize}px ${family}`;
    lines = wrapParagraphLines(ctx, body, maxW);
  }
  const lineH = actualBodySize * 1.32;
  const bandH = Math.min(maxBandH, lines.length * lineH + titleSize * 2.1 + 26);
  const bandY = ch - bandH - ch * 0.05;

  drawRoundedRectPath(ctx, bandX, bandY, bandW, bandH, Math.min(18, cw * 0.015));
  ctx.fillStyle = hexToRgba('#0A0E16', alpha);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, cw * 0.0014);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.stroke();

  // Accent left vertical bar inside lower-third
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
  ctx.fillStyle = '#FFFFFF';
  let y = bandY + 18 + titleSize * 1.35;
  for (const line of lines) {
    ctx.fillText(line, textStartX, y, bandW - padX - 24);
    y += lineH;
  }

  ctx.restore();
}
