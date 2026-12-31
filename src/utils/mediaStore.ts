import JSZip from 'jszip';
import { PresentationSlide } from '../types/studio';

export type LocalMediaKind = 'video' | 'audio' | 'image';

export interface StoredLocalMedia {
  id: string;
  name: string;
  mime: string;
  size: number;
  url: string;
  kind: LocalMediaKind;
  persisted?: boolean;
}

interface PersistedFileRecord {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: LocalMediaKind;
  blob: Blob;
  savedAt: number;
}

interface PersistedPresentationRecord {
  id: string;
  name: string;
  slides: PresentationSlide[];
  fileBlob?: Blob;
  fileName?: string;
  savedAt: number;
}

const DB_NAME = 'castflow-media-db';
const DB_VERSION = 1;
const STORE_FILES = 'files';
const STORE_PRESENTATIONS = 'presentations';

const registry = new Map<string, StoredLocalMedia>();
const presentationRegistry = new Map<string, PresentationSlide[]>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          db.createObjectStore(STORE_FILES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PRESENTATIONS)) {
          db.createObjectStore(STORE_PRESENTATIONS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbPut<T>(storeName: string, value: T): Promise<boolean> {
  return openMediaDb().then((db) => {
    if (!db) return false;
    return new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  });
}

function idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
  return openMediaDb().then((db) => {
    if (!db) return undefined;
    return new Promise<T | undefined>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
  });
}

/**
 * Registers a local video, audio, or image file for immediate playback
 * AND persists the binary Blob in IndexedDB so it loads directly on startup.
 */
export function registerLocalMedia(
  file: File,
  kind: LocalMediaKind,
  customId?: string
): StoredLocalMedia {
  const id = customId || `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const url = URL.createObjectURL(file);
  const mime =
    file.type ||
    (kind === 'audio'
      ? 'audio/mpeg'
      : kind === 'image'
        ? 'image/png'
        : 'video/mp4');
  const entry: StoredLocalMedia = {
    id,
    name: file.name,
    mime,
    size: file.size,
    url,
    kind,
    persisted: false,
  };
  registry.set(id, entry);

  // Persist asynchronously to IndexedDB for instant offline restoration on reload
  const record: PersistedFileRecord = {
    id,
    name: file.name,
    mime,
    size: file.size,
    kind,
    blob: file,
    savedAt: Date.now(),
  };
  void idbPut(STORE_FILES, record).then((ok) => {
    const cur = registry.get(id);
    if (cur && ok) cur.persisted = true;
  });

  return entry;
}

/**
 * Registers parsed presentation slides (PowerPoint, Word, Excel, PDF, images)
 * AND persists both the slides and optional source file in IndexedDB.
 */
export function registerPresentationMedia(
  name: string,
  slides: PresentationSlide[],
  file?: File,
  customId?: string
): { id: string; name: string; count: number } {
  const id = customId || `pres-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  presentationRegistry.set(id, slides);

  const record: PersistedPresentationRecord = {
    id,
    name,
    slides,
    fileBlob: file,
    fileName: file?.name,
    savedAt: Date.now(),
  };
  void idbPut(STORE_PRESENTATIONS, record);

  return { id, name, count: slides.length };
}

export function getLocalMedia(mediaId?: string): StoredLocalMedia | undefined {
  if (!mediaId) return undefined;
  return registry.get(mediaId);
}

export function deleteLocalMedia(mediaId?: string): void {
  if (!mediaId) return;
  const existing = registry.get(mediaId);
  if (existing?.url?.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(existing.url);
    } catch {
      // ignore
    }
  }
  registry.delete(mediaId);
  void openMediaDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).delete(mediaId);
    } catch {
      // ignore
    }
  });
}

export function getPresentationSlides(
  mediaId?: string
): PresentationSlide[] | undefined {
  if (!mediaId) return undefined;
  return presentationRegistry.get(mediaId);
}

export interface HydratedMediaResult {
  restoredFiles: string[];
  restoredImageUrls: Map<string, string>;
  restoredPresentations: Map<string, PresentationSlide[]>;
  missingIds: string[];
}

/**
 * Rehydrates all persisted media files (video, audio, image, presentations)
 * referenced by the provided scenes from IndexedDB right at application startup.
 */
export async function hydratePersistedMedia(
  mediaRefs: Array<{
    mediaId: string;
    type: 'video' | 'audio' | 'image' | 'presentation';
  }>
): Promise<HydratedMediaResult> {
  const restoredFiles: string[] = [];
  const restoredImageUrls = new Map<string, string>();
  const restoredPresentations = new Map<string, PresentationSlide[]>();
  const missingIds: string[] = [];

  const seen = new Set<string>();
  const uniqueRefs = mediaRefs.filter((r) => {
    if (!r.mediaId || seen.has(r.mediaId)) return false;
    seen.add(r.mediaId);
    return true;
  });

  await Promise.all(
    uniqueRefs.map(async ({ mediaId, type }) => {
      if (type === 'presentation') {
        const existingSlides = presentationRegistry.get(mediaId);
        if (existingSlides && existingSlides.length > 0) {
          restoredPresentations.set(mediaId, existingSlides);
          return;
        }
        const rec = await idbGet<PersistedPresentationRecord>(
          STORE_PRESENTATIONS,
          mediaId
        );
        if (rec && Array.isArray(rec.slides) && rec.slides.length > 0) {
          presentationRegistry.set(mediaId, rec.slides);
          restoredPresentations.set(mediaId, rec.slides);
          restoredFiles.push(mediaId);
        } else {
          missingIds.push(mediaId);
        }
        return;
      }

      // video / audio / image
      const existing = registry.get(mediaId);
      if (existing) {
        if (type === 'image') restoredImageUrls.set(mediaId, existing.url);
        return;
      }

      const rec = await idbGet<PersistedFileRecord>(STORE_FILES, mediaId);
      if (rec && rec.blob) {
        const url = URL.createObjectURL(rec.blob);
        registry.set(mediaId, {
          id: rec.id,
          name: rec.name,
          mime: rec.mime,
          size: rec.size,
          url,
          kind: rec.kind,
          persisted: true,
        });
        restoredFiles.push(mediaId);
        if (type === 'image' || rec.kind === 'image') {
          restoredImageUrls.set(mediaId, url);
        }
      } else {
        missingIds.push(mediaId);
      }
    })
  );

  return {
    restoredFiles,
    restoredImageUrls,
    restoredPresentations,
    missingIds,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function formatMediaTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function guessImageMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'image/jpeg';
}

function resolveRelPath(baseDir: string, target: string): string {
  const clean = target.replace(/^\/+/, '');
  if (target.startsWith('/')) return clean;
  const stack = baseDir.split('/').filter(Boolean);
  for (const part of target.split('/')) {
    if (part === '..') stack.pop();
    else if (part && part !== '.') stack.push(part);
  }
  return stack.join('/');
}

// ─── Faithful PowerPoint (.pptx) XML → Canvas PNG Renderer ──────────────────

const EMU_PER_PT = 12700;

interface PptxTheme {
  colors: Record<string, string>;
  clrMap: Record<string, string>;
  majorFont: string;
  minorFont: string;
  fillStyles: Element[];
  bgFillStyles: Element[];
}

interface PptxBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rotDeg: number;
  flipH: boolean;
  flipV: boolean;
  chX?: number;
  chY?: number;
  chW?: number;
  chH?: number;
}

interface PptxPlaceholderInfo {
  box: PptxBox | null;
  lstStyle: Element | null;
  spPr: Element | null;
  prst: string | null;
  adjVal: number | null;
  fontRefColor: { color: string; alpha: number } | null;
  fillRef: Element | null;
}

const DEFAULT_THEME_COLORS: Record<string, string> = {
  dk1: '#000000',
  lt1: '#FFFFFF',
  dk2: '#1F2937',
  lt2: '#E5E7EB',
  accent1: '#2563EB',
  accent2: '#EA580C',
  accent3: '#64748B',
  accent4: '#CA8A04',
  accent5: '#0891B2',
  accent6: '#16A34A',
  hlink: '#2563EB',
  folHlink: '#7C3AED',
  tx1: '#000000',
  bg1: '#FFFFFF',
  tx2: '#1F2937',
  bg2: '#E5E7EB',
};

const PRESET_COLOR_MAP: Record<string, string> = {
  white: '#FFFFFF',
  black: '#000000',
  red: '#FF0000',
  green: '#008000',
  blue: '#0000FF',
  yellow: '#FFFF00',
  cyan: '#00FFFF',
  magenta: '#FF00FF',
  gray: '#808080',
  grey: '#808080',
  darkgray: '#595959',
  lightgray: '#D3D3D3',
  silver: '#C0C0C0',
  orange: '#FFA500',
  purple: '#800080',
  navy: '#000080',
  teal: '#008080',
  gold: '#FFD700',
};

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function getEmbedId(blip: Element | null): string {
  if (!blip) return '';
  return (
    blip.getAttributeNS(REL_NS, 'embed') ||
    blip.getAttribute('r:embed') ||
    blip.getAttribute('embed') ||
    ''
  );
}

function directChildrenByLocal(el: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < el.children.length; i++) {
    const child = el.children[i];
    if (child.localName === localName) out.push(child);
  }
  return out;
}

function firstChildByLocal(el: Element | null | undefined, localName: string): Element | null {
  if (!el) return null;
  for (let i = 0; i < el.children.length; i++) {
    const child = el.children[i];
    if (child.localName === localName) return child;
  }
  return null;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  const n = parseInt(clean.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function isDarkHex(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.52;
}

function rgbaStr(hex: string, alpha = 1): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function applyColorTransforms(baseHex: string, colorEl: Element): { color: string; alpha: number } {
  let [r, g, b] = hexToRgb(baseHex);
  let alpha = 1;
  for (let i = 0; i < colorEl.children.length; i++) {
    const ch = colorEl.children[i];
    const val = parseFloat(ch.getAttribute('val') || '0') / 100000;
    if (!Number.isFinite(val)) continue;
    switch (ch.localName) {
      case 'alpha':
        alpha = val;
        break;
      case 'tint':
        r = r + (255 - r) * (1 - val);
        g = g + (255 - g) * (1 - val);
        b = b + (255 - b) * (1 - val);
        break;
      case 'shade':
        r = r * val;
        g = g * val;
        b = b * val;
        break;
      case 'lumMod':
        r = r * val;
        g = g * val;
        b = b * val;
        break;
      case 'lumOff':
        r = r + 255 * val;
        g = g + 255 * val;
        b = b + 255 * val;
        break;
      case 'satMod': {
        const avg = (r + g + b) / 3;
        r = avg + (r - avg) * val;
        g = avg + (g - avg) * val;
        b = avg + (b - avg) * val;
        break;
      }
      default:
        break;
    }
  }
  const hex = `#${clampByte(r).toString(16).padStart(2, '0')}${clampByte(g).toString(16).padStart(2, '0')}${clampByte(b).toString(16).padStart(2, '0')}`;
  return { color: hex, alpha };
}

function resolvePptxColor(
  container: Element | null | undefined,
  theme: PptxTheme,
  phColorOverride?: string | null
): { color: string; alpha: number } | null {
  if (!container) return null;
  const srgb = firstChildByLocal(container, 'srgbClr');
  if (srgb) {
    const raw = srgb.getAttribute('val');
    if (raw) return applyColorTransforms(`#${raw}`, srgb);
  }
  const scheme = firstChildByLocal(container, 'schemeClr');
  if (scheme) {
    const rawName = scheme.getAttribute('val') || '';
    if (rawName === 'phClr' && phColorOverride) {
      return applyColorTransforms(phColorOverride, scheme);
    }
    const mappedSlot = theme.clrMap[rawName] || rawName;
    const mappedHex =
      theme.colors[mappedSlot] ||
      theme.colors[rawName] ||
      DEFAULT_THEME_COLORS[mappedSlot] ||
      DEFAULT_THEME_COLORS[rawName];
    if (mappedHex) return applyColorTransforms(mappedHex, scheme);
  }
  const prst = firstChildByLocal(container, 'prstClr');
  if (prst) {
    const name = (prst.getAttribute('val') || '').toLowerCase();
    const mapped = PRESET_COLOR_MAP[name];
    if (mapped) return applyColorTransforms(mapped, prst);
  }
  const sysClr = firstChildByLocal(container, 'sysClr');
  if (sysClr) {
    const hex = sysClr.getAttribute('lastClr') || sysClr.getAttribute('val');
    if (hex && /^[0-9a-fA-F]{6}$/.test(hex)) {
      return applyColorTransforms(`#${hex}`, sysClr);
    }
  }
  return null;
}

function parsePptxBox(xfrm: Element | null): PptxBox | null {
  if (!xfrm) return null;
  const off = firstChildByLocal(xfrm, 'off');
  const ext = firstChildByLocal(xfrm, 'ext');
  if (!off || !ext) return null;
  const x = parseFloat(off.getAttribute('x') || '0');
  const y = parseFloat(off.getAttribute('y') || '0');
  const w = parseFloat(ext.getAttribute('cx') || '0');
  const h = parseFloat(ext.getAttribute('cy') || '0');
  const rotDeg = parseFloat(xfrm.getAttribute('rot') || '0') / 60000;
  const flipH = xfrm.getAttribute('flipH') === '1' || xfrm.getAttribute('flipH') === 'true';
  const flipV = xfrm.getAttribute('flipV') === '1' || xfrm.getAttribute('flipV') === 'true';
  const chOff = firstChildByLocal(xfrm, 'chOff');
  const chExt = firstChildByLocal(xfrm, 'chExt');
  return {
    x,
    y,
    w,
    h,
    rotDeg,
    flipH,
    flipV,
    chX: chOff ? parseFloat(chOff.getAttribute('x') || '0') : undefined,
    chY: chOff ? parseFloat(chOff.getAttribute('y') || '0') : undefined,
    chW: chExt ? parseFloat(chExt.getAttribute('cx') || '0') : undefined,
    chH: chExt ? parseFloat(chExt.getAttribute('cy') || '0') : undefined,
  };
}

function loadImgFromDataUrl(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function parseRelsMap(
  parser: DOMParser,
  xmlStr: string
): Map<string, { target: string; type: string }> {
  const map = new Map<string, { target: string; type: string }>();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  const nodes = Array.from(doc.getElementsByTagNameNS('*', 'Relationship'));
  const rels = nodes.length > 0 ? nodes : Array.from(doc.getElementsByTagName('Relationship'));
  for (const r of rels) {
    const id = r.getAttribute('Id') || '';
    const target = r.getAttribute('Target') || '';
    const type = (r.getAttribute('Type') || '').toLowerCase();
    if (id && target) map.set(id, { target, type });
  }
  return map;
}

function partRelsPath(partPath: string): string {
  const norm = partPath.replace(/\\/g, '/');
  const idx = norm.lastIndexOf('/');
  if (idx === -1) return `_rels/${norm}.rels`;
  return `${norm.slice(0, idx)}/_rels/${norm.slice(idx + 1)}.rels`;
}

function partDir(partPath: string): string {
  const norm = partPath.replace(/\\/g, '/');
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

function parseRoundRectAdj(prstGeom: Element | null): number | null {
  if (!prstGeom) return null;
  const avLst = firstChildByLocal(prstGeom, 'avLst');
  if (!avLst) return null;
  for (const gd of directChildrenByLocal(avLst, 'gd')) {
    if (gd.getAttribute('name') === 'adj') {
      const fmla = gd.getAttribute('fmla') || '';
      const m = fmla.match(/val\s+(\d+)/i);
      if (m) return Math.max(0, Math.min(50000, parseInt(m[1], 10)));
    }
  }
  return null;
}

function createFillStyle(
  ctx: CanvasRenderingContext2D,
  parent: Element | null,
  theme: PptxTheme,
  x: number,
  y: number,
  w: number,
  h: number,
  phColorOverride?: string | null
): { style: string | CanvasGradient; dominantHex: string } | null {
  if (!parent) return null;
  if (firstChildByLocal(parent, 'noFill')) return null;

  const solid = firstChildByLocal(parent, 'solidFill');
  if (solid) {
    const c = resolvePptxColor(solid, theme, phColorOverride);
    if (c) return { style: rgbaStr(c.color, c.alpha), dominantHex: c.color };
  }

  const gradFill = firstChildByLocal(parent, 'gradFill');
  if (gradFill) {
    const gsLst = firstChildByLocal(gradFill, 'gsLst');
    const gsNodes = gsLst ? directChildrenByLocal(gsLst, 'gs') : [];
    if (gsNodes.length >= 2) {
      const stops = gsNodes
        .map((gs) => {
          const pos = Math.max(0, Math.min(1, parseFloat(gs.getAttribute('pos') || '0') / 100000));
          const col = resolvePptxColor(gs, theme, phColorOverride);
          return col ? { pos, col } : null;
        })
        .filter((s): s is { pos: number; col: { color: string; alpha: number } } => s !== null)
        .sort((a, b) => a.pos - b.pos);
      if (stops.length > 0) {
        const pathEl = firstChildByLocal(gradFill, 'path');
        if (pathEl) {
          const fillToRect = firstChildByLocal(pathEl, 'fillToRect');
          const cx = x + (fillToRect ? parseFloat(fillToRect.getAttribute('l') || '50000') / 100000 : 0.5) * w;
          const cy = y + (fillToRect ? parseFloat(fillToRect.getAttribute('t') || '50000') / 100000 : 0.5) * h;
          const rad = Math.max(w, h) * 0.72;
          const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          for (const s of stops) {
            grad.addColorStop(s.pos, rgbaStr(s.col.color, s.col.alpha));
          }
          return { style: grad, dominantHex: stops[0].col.color };
        }
        const lin = firstChildByLocal(gradFill, 'lin');
        const angleDeg = lin ? parseFloat(lin.getAttribute('ang') || '0') / 60000 : 90;
        const rad = (angleDeg * Math.PI) / 180;
        const cx = x + w / 2;
        const cy = y + h / 2;
        const half = Math.sqrt(w * w + h * h) / 2;
        const grad = ctx.createLinearGradient(
          cx - Math.cos(rad) * half,
          cy - Math.sin(rad) * half,
          cx + Math.cos(rad) * half,
          cy + Math.sin(rad) * half
        );
        for (const s of stops) {
          grad.addColorStop(s.pos, rgbaStr(s.col.color, s.col.alpha));
        }
        return { style: grad, dominantHex: stops[0].col.color };
      }
    }
  }
  return null;
}

function getDominantBgColor(bgEl: Element | null, theme: PptxTheme): string | null {
  const bgPr = firstChildByLocal(bgEl, 'bgPr');
  if (bgPr) {
    const solid = firstChildByLocal(bgPr, 'solidFill');
    const c = resolvePptxColor(solid, theme);
    if (c) return c.color;
    const grad = firstChildByLocal(bgPr, 'gradFill');
    const gsLst = firstChildByLocal(grad, 'gsLst');
    const firstGs = gsLst ? firstChildByLocal(gsLst, 'gs') : null;
    const gc = resolvePptxColor(firstGs, theme);
    if (gc) return gc.color;
  }
  const bgRef = firstChildByLocal(bgEl, 'bgRef');
  if (bgRef) {
    const c = resolvePptxColor(bgRef, theme);
    if (c) return c.color;
  }
  return null;
}

/**
 * Parses a PowerPoint .pptx archive client-side using JSZip + DOMParser,
 * faithfully rendering each slide (theme, backgrounds, shapes, groups, images,
 * tables, and rich formatted text) into a crisp PNG data URL matching the original design.
 */
export async function parsePptxFile(file: File): Promise<PresentationSlide[]> {
  const zip = await JSZip.loadAsync(file);

  // Build a case-insensitive lookup map for zip entries (some PPTX tools use uppercase/backslashes)
  const fileMap = new Map<string, JSZip.JSZipObject>();
  for (const key of Object.keys(zip.files)) {
    const norm = key.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
    fileMap.set(norm, zip.files[key]);
  }
  const getEntry = (p: string): JSZip.JSZipObject | undefined =>
    zip.file(p) || fileMap.get(p.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase());

  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p.replace(/\\/g, '/')))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('Aucune diapositive trouvée dans ce fichier PowerPoint (.pptx).');
  }

  const parser = new DOMParser();

  // 1) Read exact slide dimensions from ppt/presentation.xml
  let sldCx = 12192000; // default 16:9
  let sldCy = 6858000;
  const presEntry = getEntry('ppt/presentation.xml');
  if (presEntry) {
    try {
      const presDoc = parser.parseFromString(await presEntry.async('string'), 'application/xml');
      const sldSz = presDoc.getElementsByTagNameNS('*', 'sldSz')[0];
      if (sldSz) {
        const cx = parseFloat(sldSz.getAttribute('cx') || '0');
        const cy = parseFloat(sldSz.getAttribute('cy') || '0');
        if (cx > 100000 && cy > 100000) {
          sldCx = cx;
          sldCy = cy;
        }
      }
    } catch {
      // keep default 16:9
    }
  }

  const widthPx = 1280;
  const heightPx = Math.max(540, Math.min(1600, Math.round(widthPx * (sldCy / sldCx))));
  const scaleX = widthPx / sldCx;
  const scaleY = heightPx / sldCy;
  const pxPerPt = scaleX * EMU_PER_PT;

  // 2) Read theme colors, fonts & fmtScheme fill lists from ppt/theme/theme1.xml
  const theme: PptxTheme = {
    colors: { ...DEFAULT_THEME_COLORS },
    clrMap: {
      bg1: 'lt1',
      tx1: 'dk1',
      bg2: 'lt2',
      tx2: 'dk2',
      accent1: 'accent1',
      accent2: 'accent2',
      accent3: 'accent3',
      accent4: 'accent4',
      accent5: 'accent5',
      accent6: 'accent6',
      hlink: 'hlink',
      folHlink: 'folHlink',
    },
    majorFont: 'Manrope, "Segoe UI", Arial, sans-serif',
    minorFont: '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif',
    fillStyles: [],
    bgFillStyles: [],
  };
  const themeEntry =
    getEntry('ppt/theme/theme1.xml') ||
    Object.keys(zip.files)
      .filter((k) => /^ppt\/theme\/theme\d+\.xml$/i.test(k.replace(/\\/g, '/')))
      .map((k) => getEntry(k))[0];
  if (themeEntry) {
    try {
      const tDoc = parser.parseFromString(await themeEntry.async('string'), 'application/xml');
      const clrScheme = tDoc.getElementsByTagNameNS('*', 'clrScheme')[0];
      if (clrScheme) {
        for (let i = 0; i < clrScheme.children.length; i++) {
          const slot = clrScheme.children[i];
          const slotName = slot.localName;
          const srgb = firstChildByLocal(slot, 'srgbClr');
          const sysClr = firstChildByLocal(slot, 'sysClr');
          const hex =
            srgb?.getAttribute('val') ||
            sysClr?.getAttribute('lastClr') ||
            sysClr?.getAttribute('val');
          if (hex && /^[0-9a-fA-F]{6}$/.test(hex)) {
            theme.colors[slotName] = `#${hex}`;
          }
        }
        theme.colors.tx1 = theme.colors.dk1;
        theme.colors.bg1 = theme.colors.lt1;
        theme.colors.tx2 = theme.colors.dk2;
        theme.colors.bg2 = theme.colors.lt2;
      }
      const majLatin = tDoc.getElementsByTagNameNS('*', 'majorFont')[0]?.getElementsByTagNameNS('*', 'latin')[0]?.getAttribute('typeface');
      const minLatin = tDoc.getElementsByTagNameNS('*', 'minorFont')[0]?.getElementsByTagNameNS('*', 'latin')[0]?.getAttribute('typeface');
      if (majLatin && !majLatin.startsWith('+')) {
        theme.majorFont = `"${majLatin}", "Manrope", "Segoe UI", Arial, sans-serif`;
      }
      if (minLatin && !minLatin.startsWith('+')) {
        theme.minorFont = `"${minLatin}", "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
      }
      const fillStyleLst = tDoc.getElementsByTagNameNS('*', 'fillStyleLst')[0];
      if (fillStyleLst) {
        theme.fillStyles = Array.from(fillStyleLst.children);
      }
      const bgFillStyleLst = tDoc.getElementsByTagNameNS('*', 'bgFillStyleLst')[0];
      if (bgFillStyleLst) {
        theme.bgFillStyles = Array.from(bgFillStyleLst.children);
      }
    } catch {
      // keep defaults
    }
  }

  // Caches for parsed XML parts, rels, and decoded embedded raster images
  const docCache = new Map<string, Document | null>();
  const relsCache = new Map<string, Map<string, { target: string; type: string }>>();
  const imgCache = new Map<string, HTMLImageElement | null>();

  const loadXml = async (path: string): Promise<Document | null> => {
    const key = path.toLowerCase();
    if (docCache.has(key)) return docCache.get(key)!;
    const entry = getEntry(path);
    if (!entry) {
      docCache.set(key, null);
      return null;
    }
    try {
      const doc = parser.parseFromString(await entry.async('string'), 'application/xml');
      docCache.set(key, doc);
      return doc;
    } catch {
      docCache.set(key, null);
      return null;
    }
  };

  const loadRels = async (partPath: string): Promise<Map<string, { target: string; type: string }>> => {
    const key = partPath.toLowerCase();
    if (relsCache.has(key)) return relsCache.get(key)!;
    const relEntry = getEntry(partRelsPath(partPath));
    if (!relEntry) {
      const empty = new Map<string, { target: string; type: string }>();
      relsCache.set(key, empty);
      return empty;
    }
    try {
      const map = parseRelsMap(parser, await relEntry.async('string'));
      relsCache.set(key, map);
      return map;
    } catch {
      const empty = new Map<string, { target: string; type: string }>();
      relsCache.set(key, empty);
      return empty;
    }
  };

  const loadEmbeddedImage = async (mediaPath: string): Promise<HTMLImageElement | null> => {
    const key = mediaPath.toLowerCase();
    if (imgCache.has(key)) return imgCache.get(key)!;
    if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(mediaPath)) {
      imgCache.set(key, null);
      return null;
    }
    const entry = getEntry(mediaPath);
    if (!entry) {
      imgCache.set(key, null);
      return null;
    }
    try {
      const b64 = await entry.async('base64');
      const dataUrl = `data:${guessImageMime(mediaPath)};base64,${b64}`;
      const img = await loadImgFromDataUrl(dataUrl);
      imgCache.set(key, img);
      return img;
    } catch {
      imgCache.set(key, null);
      return null;
    }
  };

  const extractParagraphs = (xmlDoc: Document): string[] => {
    const out: string[] = [];
    const pNodes = Array.from(xmlDoc.getElementsByTagNameNS('*', 'p'));
    for (const pNode of pNodes) {
      const tNodes = Array.from(pNode.getElementsByTagNameNS('*', 't'));
      const line = tNodes
        .map((t) => t.textContent || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (line) out.push(line);
    }
    return out;
  };

  const drawShapeGeometry = (
    ctx: CanvasRenderingContext2D,
    prst: string,
    x: number,
    y: number,
    w: number,
    h: number,
    adjVal?: number | null
  ) => {
    ctx.beginPath();
    if (prst === 'ellipse' || prst === 'oval') {
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else if (prst === 'roundRect' || prst === 'snip1Rect' || prst === 'round1Rect') {
      const ratio = adjVal != null ? adjVal / 100000 : 0.14;
      const r = Math.min(w, h) * Math.max(0, Math.min(0.5, ratio));
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    } else if (prst === 'triangle') {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else if (prst === 'line') {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
    } else if (prst === 'diamond') {
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h / 2);
      ctx.lineTo(x + w / 2, y + h);
      ctx.lineTo(x, y + h / 2);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
  };

  const applyOuterShadow = (ctx: CanvasRenderingContext2D, spPr: Element | null, activeTheme: PptxTheme) => {
    const effLst = firstChildByLocal(spPr, 'effectLst');
    const shdw = firstChildByLocal(effLst, 'outerShdw');
    if (!shdw) return false;
    const distEmu = parseFloat(shdw.getAttribute('dist') || '0');
    const blurEmu = parseFloat(shdw.getAttribute('blurRad') || '0');
    const dirDeg = parseFloat(shdw.getAttribute('dir') || '0') / 60000;
    const dirRad = (dirDeg * Math.PI) / 180;
    const col = resolvePptxColor(shdw, activeTheme) || { color: '#000000', alpha: 0.25 };
    ctx.shadowColor = rgbaStr(col.color, Math.min(0.65, col.alpha));
    ctx.shadowBlur = Math.max(0, Math.min(28, blurEmu * scaleX));
    ctx.shadowOffsetX = Math.cos(dirRad) * distEmu * scaleX;
    ctx.shadowOffsetY = Math.sin(dirRad) * distEmu * scaleY;
    return true;
  };

  const clearShadow = (ctx: CanvasRenderingContext2D) => {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  };

  const drawTextBody = (
    ctx: CanvasRenderingContext2D,
    txBody: Element,
    boxX: number,
    boxY: number,
    boxW: number,
    boxH: number,
    defaultFontSizePt: number,
    defaultColor: string,
    defaultFontFamily: string,
    activeTheme: PptxTheme,
    inheritedLstStyles: (Element | null)[]
  ) => {
    const bodyPr = firstChildByLocal(txBody, 'bodyPr');
    const padL = bodyPr?.getAttribute('lIns') != null ? parseFloat(bodyPr.getAttribute('lIns')!) * scaleX : 8;
    const padR = bodyPr?.getAttribute('rIns') != null ? parseFloat(bodyPr.getAttribute('rIns')!) * scaleX : 8;
    const padT = bodyPr?.getAttribute('tIns') != null ? parseFloat(bodyPr.getAttribute('tIns')!) * scaleY : 5;
    const padB = bodyPr?.getAttribute('bIns') != null ? parseFloat(bodyPr.getAttribute('bIns')!) * scaleY : 5;
    const anchor = bodyPr?.getAttribute('anchor') || 't'; // t, ctr, b
    const innerW = Math.max(12, boxW - padL - padR);
    const innerH = Math.max(12, boxH - padT - padB);

    const pNodes = directChildrenByLocal(txBody, 'p');
    if (pNodes.length === 0) return;

    const allLstStyles = [firstChildByLocal(txBody, 'lstStyle'), ...inheritedLstStyles].filter(
      (el): el is Element => el !== null
    );

    interface StyledRun {
      text: string;
      font: string;
      sizePx: number;
      color: string;
      bold: boolean;
      italic: boolean;
    }
    interface WrappedLine {
      runs: StyledRun[];
      width: number;
      height: number;
      align: string;
      spaceAfter: number;
      marLPx: number;
    }

    const wrappedLines: WrappedLine[] = [];

    for (let pi = 0; pi < pNodes.length; pi++) {
      const pNode = pNodes[pi];
      const pPr = firstChildByLocal(pNode, 'pPr');
      const lvl = Math.max(0, Math.min(8, parseInt(pPr?.getAttribute('lvl') || '0', 10) || 0));
      const lvlTag = `lvl${lvl + 1}pPr`;

      // Cascade paragraph properties: explicit pPr → lstStyle/master lvlNpPr → defPPr
      const styleChain: Element[] = [];
      if (pPr) styleChain.push(pPr);
      for (const ls of allLstStyles) {
        const lvlNode = firstChildByLocal(ls, lvlTag);
        if (lvlNode) styleChain.push(lvlNode);
        const defNode = firstChildByLocal(ls, 'defPPr');
        if (defNode) styleChain.push(defNode);
      }

      const pickAttr = (attr: string): string | null => {
        for (const s of styleChain) {
          const v = s.getAttribute(attr);
          if (v != null) return v;
        }
        return null;
      };
      const pickChild = (tag: string): Element | null => {
        for (const s of styleChain) {
          const c = firstChildByLocal(s, tag);
          if (c) return c;
        }
        return null;
      };
      const pickDefRPrAttr = (attr: string): string | null => {
        for (const s of styleChain) {
          const d = firstChildByLocal(s, 'defRPr');
          const v = d?.getAttribute(attr);
          if (v != null) return v;
        }
        return null;
      };
      const pickDefRPrChild = (tag: string): Element | null => {
        for (const s of styleChain) {
          const d = firstChildByLocal(s, 'defRPr');
          const c = firstChildByLocal(d, tag);
          if (c) return c;
        }
        return null;
      };

      const align = pickAttr('algn') || 'l'; // l, ctr, r, just
      const marLRaw = pickAttr('marL');
      const marLPx = marLRaw ? Math.max(0, Math.min(innerW * 0.4, parseFloat(marLRaw) * scaleX)) : 0;
      const availW = Math.max(12, innerW - marLPx);

      const spcAft = pickChild('spcAft');
      const spcAftPt = firstChildByLocal(spcAft, 'spcPts');
      const spaceAfter = spcAftPt ? (parseFloat(spcAftPt.getAttribute('val') || '0') / 100) * pxPerPt : 3;

      const lnSpc = pickChild('lnSpc');
      const spcPct = firstChildByLocal(lnSpc, 'spcPct');
      const lineMul = spcPct
        ? Math.max(1.05, Math.min(2.2, parseFloat(spcPct.getAttribute('val') || '120000') / 100000))
        : 1.22;

      // Bullet prefix respecting explicit buNone override at higher priority
      let bulletPrefix = '';
      for (const s of styleChain) {
        if (firstChildByLocal(s, 'buNone')) {
          bulletPrefix = '';
          break;
        }
        const buChar = firstChildByLocal(s, 'buChar');
        if (buChar) {
          bulletPrefix = `${buChar.getAttribute('char') || '•'} `;
          break;
        }
        const buAutoNum = firstChildByLocal(s, 'buAutoNum');
        if (buAutoNum) {
          bulletPrefix = `${pi + 1}. `;
          break;
        }
      }

      const inhSzAttr = pickDefRPrAttr('sz');
      const inhSizePt = inhSzAttr ? parseFloat(inhSzAttr) / 100 : defaultFontSizePt;
      const inhBoldAttr = pickDefRPrAttr('b');
      const inhBold = inhBoldAttr === '1' || inhBoldAttr === 'true';
      const inhItalicAttr = pickDefRPrAttr('i');
      const inhItalic = inhItalicAttr === '1' || inhItalicAttr === 'true';
      const inhLatin = pickDefRPrChild('latin')?.getAttribute('typeface');
      const inhFontFamily =
        inhLatin && !inhLatin.startsWith('+')
          ? `"${inhLatin}", ${defaultFontFamily}`
          : defaultFontFamily;
      const inhSolid = pickDefRPrChild('solidFill');
      const inhColorRes = resolvePptxColor(inhSolid, activeTheme);
      const inhColor = inhColorRes ? rgbaStr(inhColorRes.color, inhColorRes.alpha) : defaultColor;

      const pRuns: StyledRun[] = [];

      for (let ci = 0; ci < pNode.children.length; ci++) {
        const ch = pNode.children[ci];
        if (ch.localName === 'br') {
          pRuns.push({
            text: '\n',
            font: `400 ${inhSizePt * pxPerPt}px ${inhFontFamily}`,
            sizePx: inhSizePt * pxPerPt,
            color: inhColor,
            bold: false,
            italic: false,
          });
          continue;
        }
        if (ch.localName !== 'r' && ch.localName !== 'fld') continue;
        const rPr = firstChildByLocal(ch, 'rPr');
        const tNode = firstChildByLocal(ch, 't');
        const txt = tNode?.textContent || '';
        if (!txt) continue;

        const szAttr = rPr?.getAttribute('sz');
        const sizePt = szAttr ? parseFloat(szAttr) / 100 : inhSizePt;
        const sizePx = Math.max(9, sizePt * pxPerPt);
        const bAttr = rPr?.getAttribute('b');
        const bold = bAttr != null ? bAttr === '1' || bAttr === 'true' : inhBold;
        const iAttr = rPr?.getAttribute('i');
        const italic = iAttr != null ? iAttr === '1' || iAttr === 'true' : inhItalic;
        const latinFont = firstChildByLocal(rPr, 'latin')?.getAttribute('typeface');
        const fontFamily =
          latinFont && !latinFont.startsWith('+')
            ? `"${latinFont}", ${inhFontFamily}`
            : inhFontFamily;
        const solidFill = firstChildByLocal(rPr, 'solidFill');
        const resolved = resolvePptxColor(solidFill, activeTheme);
        const color = resolved ? rgbaStr(resolved.color, resolved.alpha) : inhColor;

        pRuns.push({
          text: txt,
          font: `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${sizePx.toFixed(1)}px ${fontFamily}`,
          sizePx,
          color,
          bold,
          italic,
        });
      }

      if (pRuns.length === 0) {
        wrappedLines.push({
          runs: [],
          width: 0,
          height: inhSizePt * pxPerPt * 0.65,
          align,
          spaceAfter: 0,
          marLPx,
        });
        continue;
      }

      if (bulletPrefix) {
        const first = pRuns[0];
        const buClr = pickChild('buClr');
        const buColorRes = resolvePptxColor(buClr, activeTheme);
        pRuns.unshift({
          ...first,
          text: bulletPrefix,
          color: buColorRes ? rgbaStr(buColorRes.color, buColorRes.alpha) : first.color,
        });
      }

      // Word-wrap runs across availW preserving inline formatting
      let curLine: StyledRun[] = [];
      let curWidth = 0;
      let maxSz = 0;

      const pushLine = (isLastOfPara: boolean) => {
        wrappedLines.push({
          runs: curLine,
          width: curWidth,
          height: Math.max(12, maxSz * lineMul),
          align,
          spaceAfter: isLastOfPara ? spaceAfter : 0,
          marLPx,
        });
        curLine = [];
        curWidth = 0;
        maxSz = 0;
      };

      for (const run of pRuns) {
        if (run.text === '\n') {
          pushLine(false);
          continue;
        }
        ctx.font = run.font;
        const tokens = run.text.split(/(\s+)/);
        for (const tok of tokens) {
          if (!tok) continue;
          const tw = ctx.measureText(tok).width;
          if (curLine.length > 0 && curWidth + tw > availW && !/^\s+$/.test(tok)) {
            pushLine(false);
          }
          if (curLine.length === 0 && /^\s+$/.test(tok)) continue;
          curLine.push({ ...run, text: tok });
          curWidth += tw;
          if (run.sizePx > maxSz) maxSz = run.sizePx;
        }
      }
      pushLine(true);
    }

    const totalH = wrappedLines.reduce((acc, l) => acc + l.height + l.spaceAfter, 0);
    let cursorY =
      anchor === 'ctr'
        ? boxY + padT + Math.max(0, (innerH - totalH) / 2)
        : anchor === 'b'
          ? boxY + boxH - padB - totalH
          : boxY + padT;

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    for (const line of wrappedLines) {
      if (cursorY > boxY + boxH + line.height) break;
      const availW = Math.max(12, innerW - line.marLPx);
      let cursorX = boxX + padL + line.marLPx;
      if (line.align === 'ctr') cursorX = boxX + padL + line.marLPx + (availW - line.width) / 2;
      else if (line.align === 'r') cursorX = boxX + boxW - padR - line.width;

      for (const run of line.runs) {
        ctx.font = run.font;
        ctx.fillStyle = run.color;
        ctx.fillText(run.text, cursorX, cursorY);
        cursorX += ctx.measureText(run.text).width;
      }
      cursorY += line.height + line.spaceAfter;
    }
  };

  const renderBg = async (
    ctx: CanvasRenderingContext2D,
    bgEl: Element | null,
    rels: Map<string, { target: string; type: string }>,
    partPath: string,
    activeTheme: PptxTheme
  ): Promise<string | null> => {
    if (!bgEl) return null;
    const bgPr = firstChildByLocal(bgEl, 'bgPr');
    if (bgPr) {
      const blipFill = firstChildByLocal(bgPr, 'blipFill');
      if (blipFill) {
        const blip = firstChildByLocal(blipFill, 'blip');
        const embedId = getEmbedId(blip);
        const rel = rels.get(embedId);
        if (rel) {
          const mediaPath = resolveRelPath(partDir(partPath), rel.target);
          const img = await loadEmbeddedImage(mediaPath);
          if (img) {
            ctx.drawImage(img, 0, 0, widthPx, heightPx);
            return '#0F172A';
          }
        }
      }
      const fillObj = createFillStyle(ctx, bgPr, activeTheme, 0, 0, widthPx, heightPx);
      if (fillObj) {
        ctx.fillStyle = fillObj.style;
        ctx.fillRect(0, 0, widthPx, heightPx);
        return fillObj.dominantHex;
      }
    }
    const bgRef = firstChildByLocal(bgEl, 'bgRef');
    if (bgRef) {
      const idx = parseInt(bgRef.getAttribute('idx') || '0', 10);
      const refCol = resolvePptxColor(bgRef, activeTheme);
      const phOverride = refCol?.color || null;
      // idx 1001..100N maps into theme.bgFillStyles
      if (idx >= 1001 && activeTheme.bgFillStyles[idx - 1001]) {
        const styleEl = activeTheme.bgFillStyles[idx - 1001];
        const fakeWrapper = {
          children: [styleEl],
        } as unknown as Element;
        const fillObj = createFillStyle(ctx, fakeWrapper, activeTheme, 0, 0, widthPx, heightPx, phOverride);
        if (fillObj) {
          ctx.fillStyle = fillObj.style;
          ctx.fillRect(0, 0, widthPx, heightPx);
          return fillObj.dominantHex;
        }
      }
      if (refCol) {
        ctx.fillStyle = rgbaStr(refCol.color, refCol.alpha);
        ctx.fillRect(0, 0, widthPx, heightPx);
        return refCol.color;
      }
    }
    return null;
  };

  // Extract placeholder geometry & styles from a slideLayout or slideMaster
  const extractPlaceholders = (doc: Document | null, activeTheme: PptxTheme): Map<string, PptxPlaceholderInfo> => {
    const map = new Map<string, PptxPlaceholderInfo>();
    if (!doc) return map;
    const cSld = doc.getElementsByTagNameNS('*', 'cSld')[0];
    const spTree = firstChildByLocal(cSld, 'spTree');
    if (!spTree) return map;

    const walk = (container: Element) => {
      for (let i = 0; i < container.children.length; i++) {
        const node = container.children[i];
        if (node.localName === 'grpSp') {
          walk(node);
          continue;
        }
        if (node.localName !== 'sp' && node.localName !== 'graphicFrame') continue;
        const nvPr =
          firstChildByLocal(firstChildByLocal(node, 'nvSpPr'), 'nvPr') ||
          firstChildByLocal(firstChildByLocal(node, 'nvGraphicFramePr'), 'nvPr');
        const ph = firstChildByLocal(nvPr, 'ph');
        if (!ph) continue;
        const phType = ph.getAttribute('type') || '';
        const phIdx = ph.getAttribute('idx') || '';
        const spPr = firstChildByLocal(node, 'spPr');
        const xfrm =
          firstChildByLocal(spPr, 'xfrm') || firstChildByLocal(node, 'xfrm');
        const prstGeom = firstChildByLocal(spPr, 'prstGeom');
        const txBody = firstChildByLocal(node, 'txBody');
        const pStyle = firstChildByLocal(node, 'style');
        const info: PptxPlaceholderInfo = {
          box: parsePptxBox(xfrm),
          lstStyle: firstChildByLocal(txBody, 'lstStyle'),
          spPr,
          prst: prstGeom?.getAttribute('prst') || null,
          adjVal: parseRoundRectAdj(prstGeom),
          fontRefColor: resolvePptxColor(firstChildByLocal(pStyle, 'fontRef'), activeTheme),
          fillRef: firstChildByLocal(pStyle, 'fillRef'),
        };
        if (phIdx) map.set(`idx:${phIdx}`, info);
        if (phType && !map.has(`type:${phType}`)) map.set(`type:${phType}`, info);
      }
    };
    walk(spTree);
    return map;
  };

  const renderSpTree = async (
    ctx: CanvasRenderingContext2D,
    spTree: Element,
    rels: Map<string, { target: string; type: string }>,
    partPath: string,
    isMasterOrLayout: boolean,
    coordMap: (x: number, y: number, w: number, h: number) => { x: number; y: number; w: number; h: number },
    activeTheme: PptxTheme,
    slideBgHex: string,
    layoutPhMap: Map<string, PptxPlaceholderInfo>,
    masterPhMap: Map<string, PptxPlaceholderInfo>,
    masterTxStyles: { title: Element | null; body: Element | null; other: Element | null }
  ): Promise<void> => {
    const lookupPh = (map: Map<string, PptxPlaceholderInfo>, phType: string, phIdx: string) =>
      (phIdx && map.get(`idx:${phIdx}`)) || (phType && map.get(`type:${phType}`)) || null;

    for (let i = 0; i < spTree.children.length; i++) {
      const node = spTree.children[i];
      const tag = node.localName;

      // Skip placeholder text/boxes on master/layout slides so they don't render dummy "Cliquez pour ajouter..."
      if (isMasterOrLayout && (tag === 'sp' || tag === 'graphicFrame')) {
        const nvSpPr = firstChildByLocal(node, 'nvSpPr');
        const nvPr = firstChildByLocal(nvSpPr, 'nvPr');
        if (firstChildByLocal(nvPr, 'ph')) continue;
      }

      if (tag === 'grpSp') {
        const grpSpPr = firstChildByLocal(node, 'grpSpPr');
        const box = parsePptxBox(firstChildByLocal(grpSpPr, 'xfrm'));
        if (box && box.chW && box.chH && box.chW > 0 && box.chH > 0) {
          const nextMap = (cx: number, cy: number, cw: number, ch: number) => {
            const gx = box.x + ((cx - (box.chX ?? 0)) / box.chW!) * box.w;
            const gy = box.y + ((cy - (box.chY ?? 0)) / box.chH!) * box.h;
            const gw = (cw / box.chW!) * box.w;
            const gh = (ch / box.chH!) * box.h;
            return coordMap(gx, gy, gw, gh);
          };
          await renderSpTree(
            ctx,
            node,
            rels,
            partPath,
            isMasterOrLayout,
            nextMap,
            activeTheme,
            slideBgHex,
            layoutPhMap,
            masterPhMap,
            masterTxStyles
          );
        } else {
          await renderSpTree(
            ctx,
            node,
            rels,
            partPath,
            isMasterOrLayout,
            coordMap,
            activeTheme,
            slideBgHex,
            layoutPhMap,
            masterPhMap,
            masterTxStyles
          );
        }
        continue;
      }

      if (tag === 'pic') {
        const spPr = firstChildByLocal(node, 'spPr');
        const box = parsePptxBox(firstChildByLocal(spPr, 'xfrm'));
        if (!box || box.w <= 0 || box.h <= 0) continue;
        const m = coordMap(box.x, box.y, box.w, box.h);
        const blipFill = firstChildByLocal(node, 'blipFill');
        const blip = firstChildByLocal(blipFill, 'blip');
        const embedId = getEmbedId(blip);
        const rel = rels.get(embedId);
        if (!rel) continue;
        const mediaPath = resolveRelPath(partDir(partPath), rel.target);
        const img = await loadEmbeddedImage(mediaPath);
        if (!img) continue;

        const srcRect = firstChildByLocal(blipFill, 'srcRect');
        const cropL = parseFloat(srcRect?.getAttribute('l') || '0') / 100000;
        const cropT = parseFloat(srcRect?.getAttribute('t') || '0') / 100000;
        const cropR = parseFloat(srcRect?.getAttribute('r') || '0') / 100000;
        const cropB = parseFloat(srcRect?.getAttribute('b') || '0') / 100000;
        const sx = Math.max(0, cropL * img.naturalWidth);
        const sy = Math.max(0, cropT * img.naturalHeight);
        const sw = Math.max(1, img.naturalWidth * (1 - cropL - cropR));
        const sh = Math.max(1, img.naturalHeight * (1 - cropT - cropB));

        ctx.save();
        if (box.rotDeg || box.flipH || box.flipV) {
          ctx.translate(m.x + m.w / 2, m.y + m.h / 2);
          if (box.rotDeg) ctx.rotate((box.rotDeg * Math.PI) / 180);
          ctx.scale(box.flipH ? -1 : 1, box.flipV ? -1 : 1);
          ctx.drawImage(img, sx, sy, sw, sh, -m.w / 2, -m.h / 2, m.w, m.h);
        } else {
          ctx.drawImage(img, sx, sy, sw, sh, m.x, m.y, m.w, m.h);
        }
        ctx.restore();
        continue;
      }

      if (tag === 'sp' || tag === 'cxnSp') {
        const nvSpPr = firstChildByLocal(node, 'nvSpPr');
        const nvPr = firstChildByLocal(nvSpPr, 'nvPr');
        const phEl = firstChildByLocal(nvPr, 'ph');
        const phType = phEl?.getAttribute('type') || '';
        const phIdx = phEl?.getAttribute('idx') || '';
        const layoutPh = phEl ? lookupPh(layoutPhMap, phType, phIdx) : null;
        const masterPh = phEl ? lookupPh(masterPhMap, phType, phIdx) : null;

        const spPr = firstChildByLocal(node, 'spPr');
        const box =
          parsePptxBox(firstChildByLocal(spPr, 'xfrm')) ||
          layoutPh?.box ||
          masterPh?.box;
        if (!box) continue;
        const m = coordMap(box.x, box.y, box.w, box.h);

        const prstGeom = firstChildByLocal(spPr, 'prstGeom');
        const prst =
          prstGeom?.getAttribute('prst') ||
          layoutPh?.prst ||
          masterPh?.prst ||
          (tag === 'cxnSp' ? 'line' : 'rect');
        const adjVal =
          parseRoundRectAdj(prstGeom) ?? layoutPh?.adjVal ?? masterPh?.adjVal ?? null;

        ctx.save();
        if (box.rotDeg) {
          ctx.translate(m.x + m.w / 2, m.y + m.h / 2);
          ctx.rotate((box.rotDeg * Math.PI) / 180);
          ctx.translate(-(m.x + m.w / 2), -(m.y + m.h / 2));
        }

        // Shape fill (explicit → inherited placeholder → style fillRef → shape blipFill)
        let dominantShapeHex: string | null = null;
        const explicitNoFill = !!firstChildByLocal(spPr, 'noFill');
        const fillObj =
          createFillStyle(ctx, spPr, activeTheme, m.x, m.y, m.w, m.h) ||
          (!explicitNoFill && layoutPh?.spPr
            ? createFillStyle(ctx, layoutPh.spPr, activeTheme, m.x, m.y, m.w, m.h)
            : null) ||
          (!explicitNoFill && masterPh?.spPr
            ? createFillStyle(ctx, masterPh.spPr, activeTheme, m.x, m.y, m.w, m.h)
            : null);

        const hasShadow = applyOuterShadow(ctx, spPr, activeTheme);

        if (fillObj && prst !== 'line') {
          drawShapeGeometry(ctx, prst, m.x, m.y, m.w, m.h, adjVal);
          ctx.fillStyle = fillObj.style;
          ctx.fill();
          dominantShapeHex = fillObj.dominantHex;
        } else if (!explicitNoFill && prst !== 'line') {
          // Check <p:style><a:fillRef> for themed shapes
          const pStyle = firstChildByLocal(node, 'style');
          const fillRef =
            firstChildByLocal(pStyle, 'fillRef') || layoutPh?.fillRef || masterPh?.fillRef;
          const idxVal = parseInt(fillRef?.getAttribute('idx') || '0', 10);
          if (idxVal > 0 && fillRef) {
            const fc = resolvePptxColor(fillRef, activeTheme);
            if (fc) {
              drawShapeGeometry(ctx, prst, m.x, m.y, m.w, m.h, adjVal);
              ctx.fillStyle = rgbaStr(fc.color, fc.alpha);
              ctx.fill();
              dominantShapeHex = fc.color;
            }
          }
        }

        if (hasShadow) clearShadow(ctx);

        // Shape image fill (<a:blipFill> directly inside <p:sp><p:spPr>)
        const spBlipFill = firstChildByLocal(spPr, 'blipFill');
        if (spBlipFill && prst !== 'line') {
          const blip = firstChildByLocal(spBlipFill, 'blip');
          const embedId = getEmbedId(blip);
          const rel = rels.get(embedId);
          if (rel) {
            const mediaPath = resolveRelPath(partDir(partPath), rel.target);
            const img = await loadEmbeddedImage(mediaPath);
            if (img) {
              const srcRect = firstChildByLocal(spBlipFill, 'srcRect');
              const cropL = parseFloat(srcRect?.getAttribute('l') || '0') / 100000;
              const cropT = parseFloat(srcRect?.getAttribute('t') || '0') / 100000;
              const cropR = parseFloat(srcRect?.getAttribute('r') || '0') / 100000;
              const cropB = parseFloat(srcRect?.getAttribute('b') || '0') / 100000;
              const sx = Math.max(0, cropL * img.naturalWidth);
              const sy = Math.max(0, cropT * img.naturalHeight);
              const sw = Math.max(1, img.naturalWidth * (1 - cropL - cropR));
              const sh = Math.max(1, img.naturalHeight * (1 - cropT - cropB));
              ctx.save();
              drawShapeGeometry(ctx, prst, m.x, m.y, m.w, m.h, adjVal);
              ctx.clip();
              ctx.drawImage(img, sx, sy, sw, sh, m.x, m.y, m.w, m.h);
              ctx.restore();
            }
          }
        }

        const ln = firstChildByLocal(spPr, 'ln');
        if (ln && !firstChildByLocal(ln, 'noFill')) {
          const strokeCol = resolvePptxColor(firstChildByLocal(ln, 'solidFill'), activeTheme);
          if (strokeCol) {
            const lw = Math.max(1, parseFloat(ln.getAttribute('w') || '12700') * scaleX);
            drawShapeGeometry(ctx, prst, m.x, m.y, m.w, m.h, adjVal);
            ctx.strokeStyle = rgbaStr(strokeCol.color, strokeCol.alpha);
            ctx.lineWidth = lw;
            ctx.stroke();
          }
        }

        // Rich text body with full master/layout style inheritance
        const txBody = firstChildByLocal(node, 'txBody');
        if (txBody && m.w > 4 && m.h > 4) {
          const isTitle = phType === 'title' || phType === 'ctrTitle';
          const isBody = phType === 'body' || phType === 'subTitle' || phType === 'obj';
          const defaultFontPt = isTitle ? 36 : phType === 'subTitle' ? 22 : 18;
          const pStyle = firstChildByLocal(node, 'style');
          const fontRefCol =
            resolvePptxColor(firstChildByLocal(pStyle, 'fontRef'), activeTheme) ||
            layoutPh?.fontRefColor ||
            masterPh?.fontRefColor;
          const surfaceHex = dominantShapeHex || slideBgHex;
          const defaultColor = fontRefCol
            ? rgbaStr(fontRefCol.color, fontRefCol.alpha)
            : isDarkHex(surfaceHex)
              ? '#FFFFFF'
              : activeTheme.colors.tx1 || '#0F172A';
          const defaultFont = isTitle ? activeTheme.majorFont : activeTheme.minorFont;
          const inheritedStyles = [
            layoutPh?.lstStyle ?? null,
            masterPh?.lstStyle ?? null,
            isTitle
              ? masterTxStyles.title
              : isBody
                ? masterTxStyles.body
                : masterTxStyles.other,
          ];
          drawTextBody(
            ctx,
            txBody,
            m.x,
            m.y,
            m.w,
            m.h,
            defaultFontPt,
            defaultColor,
            defaultFont,
            activeTheme,
            inheritedStyles
          );
        }

        ctx.restore();
        continue;
      }

      if (tag === 'graphicFrame') {
        const nvPr = firstChildByLocal(firstChildByLocal(node, 'nvGraphicFramePr'), 'nvPr');
        const phEl = firstChildByLocal(nvPr, 'ph');
        const phType = phEl?.getAttribute('type') || '';
        const phIdx = phEl?.getAttribute('idx') || '';
        const layoutPh = phEl ? lookupPh(layoutPhMap, phType, phIdx) : null;
        const masterPh = phEl ? lookupPh(masterPhMap, phType, phIdx) : null;
        const xfrm = firstChildByLocal(node, 'xfrm');
        const box = parsePptxBox(xfrm) || layoutPh?.box || masterPh?.box;
        const tbl = node.getElementsByTagNameNS('*', 'tbl')[0];
        if (!tbl || !box) continue;
        const m = coordMap(box.x, box.y, box.w, box.h);

        const tblGrid = firstChildByLocal(tbl, 'tblGrid');
        const gridCols = tblGrid ? directChildrenByLocal(tblGrid, 'gridCol') : [];
        const rawColWidths = gridCols.map((c) => Math.max(1, parseFloat(c.getAttribute('w') || '1')));
        const sumColW = rawColWidths.reduce((a, b) => a + b, 0) || 1;
        const colWidthsPx = rawColWidths.map((cw) => (cw / sumColW) * m.w);

        const trNodes = directChildrenByLocal(tbl, 'tr');
        const rawRowHeights = trNodes.map((r) => Math.max(1, parseFloat(r.getAttribute('h') || '1')));
        const sumRowH = rawRowHeights.reduce((a, b) => a + b, 0) || 1;
        const rowHeightsPx = rawRowHeights.map((rh) => (rh / sumRowH) * m.h);

        let ry = m.y;
        for (let rIdx = 0; rIdx < trNodes.length; rIdx++) {
          const rh = rowHeightsPx[rIdx];
          const tcNodes = directChildrenByLocal(trNodes[rIdx], 'tc');
          let rx = m.x;
          for (let cIdx = 0; cIdx < tcNodes.length; cIdx++) {
            const tc = tcNodes[cIdx];
            const cw = colWidthsPx[cIdx] ?? (m.w / Math.max(1, tcNodes.length));
            const tcPr = firstChildByLocal(tc, 'tcPr');
            const isVMerge = tc.getAttribute('vMerge') === '1';
            const isHMerge = tc.getAttribute('hMerge') === '1';
            if (!isVMerge && !isHMerge) {
              const gridSpan = Math.max(1, parseInt(tc.getAttribute('gridSpan') || '1', 10));
              let cellW = cw;
              for (let s = 1; s < gridSpan; s++) {
                cellW += colWidthsPx[cIdx + s] ?? 0;
              }
              const cellFillObj = createFillStyle(ctx, tcPr, activeTheme, rx, ry, cellW, rh);
              const cellFill =
                cellFillObj?.style ||
                (rIdx === 0 ? activeTheme.colors.accent1 : rIdx % 2 === 1 ? '#F1F5F9' : '#FFFFFF');
              ctx.fillStyle = cellFill;
              ctx.fillRect(rx, ry, cellW, rh);
              ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
              ctx.lineWidth = 1;
              ctx.strokeRect(rx, ry, cellW, rh);

              const txBody = firstChildByLocal(tc, 'txBody');
              if (txBody) {
                drawTextBody(
                  ctx,
                  txBody,
                  rx,
                  ry,
                  cellW,
                  rh,
                  13,
                  rIdx === 0 ? '#FFFFFF' : '#0F172A',
                  activeTheme.minorFont,
                  activeTheme,
                  []
                );
              }
            }
            rx += cw;
          }
          ry += rh;
        }
      }
    }
  };

  const slides: PresentationSlide[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i].replace(/\\/g, '/');
    const doc = await loadXml(slidePath);
    if (!doc) continue;

    const paragraphs = extractParagraphs(doc);
    const slideRels = await loadRels(slidePath);

    // Find linked slideLayout & slideMaster for inherited background & decorative template shapes
    let layoutPath: string | null = null;
    let layoutDoc: Document | null = null;
    let layoutRels = new Map<string, { target: string; type: string }>();
    let masterPath: string | null = null;
    let masterDoc: Document | null = null;
    let masterRels = new Map<string, { target: string; type: string }>();

    for (const rel of slideRels.values()) {
      if (rel.type.includes('/slidelayout')) {
        layoutPath = resolveRelPath(partDir(slidePath), rel.target);
        break;
      }
    }
    if (layoutPath) {
      layoutDoc = await loadXml(layoutPath);
      layoutRels = await loadRels(layoutPath);
      for (const rel of layoutRels.values()) {
        if (rel.type.includes('/slidemaster')) {
          masterPath = resolveRelPath(partDir(layoutPath), rel.target);
          break;
        }
      }
      if (masterPath) {
        masterDoc = await loadXml(masterPath);
        masterRels = await loadRels(masterPath);
      }
    }

    // Fallback text extraction (SmartArt / speaker notes)
    for (const rel of slideRels.values()) {
      if (rel.type.includes('/diagramdata') || rel.type.includes('/chart')) {
        const diagDoc = await loadXml(resolveRelPath(partDir(slidePath), rel.target));
        if (diagDoc) {
          for (const line of extractParagraphs(diagDoc)) {
            if (!paragraphs.includes(line)) paragraphs.push(line);
          }
        }
      }
    }
    if (paragraphs.length === 0) {
      for (const rel of slideRels.values()) {
        if (rel.type.includes('/notesslide')) {
          const noteDoc = await loadXml(resolveRelPath(partDir(slidePath), rel.target));
          if (noteDoc) {
            for (const line of extractParagraphs(noteDoc)) {
              if (!/^\d+$/.test(line) && !paragraphs.includes(line)) paragraphs.push(line);
            }
          }
        }
      }
    }

    // Largest embedded raster image URL (fallback for thumbnails)
    let imageUrl: string | undefined;
    let bestSize = 0;
    let bestPath = '';
    for (const rel of slideRels.values()) {
      if (!rel.type.includes('/image') || !/\.(png|jpe?g|webp|gif|svg)$/i.test(rel.target)) continue;
      const fullPath = resolveRelPath(partDir(slidePath), rel.target);
      const mediaZip = getEntry(fullPath);
      if (!mediaZip) continue;
      const bytes = await mediaZip.async('uint8array');
      if (bytes.byteLength > bestSize) {
        bestSize = bytes.byteLength;
        bestPath = fullPath;
      }
    }
    if (bestPath) {
      const base64 = await getEntry(bestPath)!.async('base64');
      imageUrl = `data:${guessImageMime(bestPath)};base64,${base64}`;
    }

    // Render full faithful slide onto offscreen canvas
    let renderedImageUrl: string | undefined;
    let bgColor = theme.colors.lt1 || '#FFFFFF';
    if (typeof document !== 'undefined') {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = widthPx;
        canvas.height = heightPx;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Base default slide canvas color (PowerPoint slides default to white/lt1)
          ctx.fillStyle = bgColor;
          ctx.fillRect(0, 0, widthPx, heightPx);

          const baseMap = (x: number, y: number, w: number, h: number) => ({
            x: x * scaleX,
            y: y * scaleY,
            w: w * scaleX,
            h: h * scaleY,
          });

          const slideRoot = doc.documentElement;
          const showMasterSp = slideRoot.getAttribute('showMasterSp') !== '0';

          // Build slide-local activeTheme incorporating master <p:clrMap> (and layout/slide overrides)
          const activeClrMap = { ...theme.clrMap };
          const masterClrMapEl = masterDoc?.getElementsByTagNameNS('*', 'clrMap')[0];
          if (masterClrMapEl) {
            for (let a = 0; a < masterClrMapEl.attributes.length; a++) {
              const attr = masterClrMapEl.attributes[a];
              if (attr.name && attr.value) activeClrMap[attr.name] = attr.value;
            }
          }
          const slideClrMapOvr =
            doc.getElementsByTagNameNS('*', 'overrideClrMapping')[0] ||
            layoutDoc?.getElementsByTagNameNS('*', 'overrideClrMapping')[0];
          if (slideClrMapOvr) {
            for (let a = 0; a < slideClrMapOvr.attributes.length; a++) {
              const attr = slideClrMapOvr.attributes[a];
              if (attr.name && attr.value) activeClrMap[attr.name] = attr.value;
            }
          }
          const activeTheme: PptxTheme = { ...theme, clrMap: activeClrMap };

          // Extract master txStyles & placeholder geometry/style maps for faithful inheritance
          const txStylesEl = masterDoc?.getElementsByTagNameNS('*', 'txStyles')[0] || null;
          const masterTxStyles = {
            title: firstChildByLocal(txStylesEl, 'titleStyle'),
            body: firstChildByLocal(txStylesEl, 'bodyStyle'),
            other: firstChildByLocal(txStylesEl, 'otherStyle'),
          };
          const masterPhMap = extractPlaceholders(masterDoc, activeTheme);
          const layoutPhMap = extractPlaceholders(layoutDoc, activeTheme);

          // Cascade background: slide → slideLayout → slideMaster
          const slideCSld = doc.getElementsByTagNameNS('*', 'cSld')[0];
          const layoutCSld = layoutDoc?.getElementsByTagNameNS('*', 'cSld')[0];
          const masterCSld = masterDoc?.getElementsByTagNameNS('*', 'cSld')[0];

          const appliedBg =
            (await renderBg(ctx, firstChildByLocal(slideCSld, 'bg'), slideRels, slidePath, activeTheme)) ||
            (layoutPath && (await renderBg(ctx, firstChildByLocal(layoutCSld, 'bg'), layoutRels, layoutPath, activeTheme))) ||
            (masterPath && (await renderBg(ctx, firstChildByLocal(masterCSld, 'bg'), masterRels, masterPath, activeTheme)));

          if (appliedBg) bgColor = appliedBg;

          // Draw master/layout decorative elements behind slide content
          if (showMasterSp && masterPath && masterCSld) {
            const mTree = firstChildByLocal(masterCSld, 'spTree');
            if (mTree) {
              await renderSpTree(
                ctx,
                mTree,
                masterRels,
                masterPath,
                true,
                baseMap,
                activeTheme,
                bgColor,
                layoutPhMap,
                masterPhMap,
                masterTxStyles
              );
            }
          }
          if (layoutPath && layoutCSld) {
            const lTree = firstChildByLocal(layoutCSld, 'spTree');
            if (lTree) {
              await renderSpTree(
                ctx,
                lTree,
                layoutRels,
                layoutPath,
                true,
                baseMap,
                activeTheme,
                bgColor,
                layoutPhMap,
                masterPhMap,
                masterTxStyles
              );
            }
          }

          // Draw actual slide elements in exact z-order
          const sTree = firstChildByLocal(slideCSld, 'spTree');
          if (sTree) {
            await renderSpTree(
              ctx,
              sTree,
              slideRels,
              slidePath,
              false,
              baseMap,
              activeTheme,
              bgColor,
              layoutPhMap,
              masterPhMap,
              masterTxStyles
            );
          }

          renderedImageUrl = canvas.toDataURL('image/png');
        }
      } catch {
        // Fallback gracefully to text/image card if canvas rendering fails
      }
    }

    const title = paragraphs[0] || `Diapositive ${i + 1}`;
    const bullets = paragraphs.slice(1, 14);

    slides.push({
      id: `slide-${Date.now()}-${i}`,
      title,
      bullets,
      imageUrl,
      renderedImageUrl,
      widthPx,
      heightPx,
      bgColor,
    });
  }

  return slides;
}

function chunkItems<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

/**
 * Parses a Word (.docx / .docm / .dotx) archive client-side using JSZip + DOMParser.
 */
async function parseDocxFile(file: File): Promise<PresentationSlide[]> {
  const zip = await JSZip.loadAsync(file);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Contenu Word introuvable dans ce fichier (.docx).');
  }
  const xmlStr = await docEntry.async('string');
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');

  const paragraphs: Array<{ text: string; isHeading: boolean }> = [];
  const pNodes = Array.from(doc.getElementsByTagNameNS('*', 'p'));
  for (const pNode of pNodes) {
    const styleNode = pNode.getElementsByTagNameNS('*', 'pStyle')[0];
    const styleVal = (styleNode?.getAttribute('w:val') || styleNode?.getAttribute('val') || '').toLowerCase();
    const isHeading =
      styleVal.includes('heading') ||
      styleVal.includes('titre') ||
      styleVal === 'title' ||
      styleVal === 'subtitle';
    const tNodes = Array.from(pNode.getElementsByTagNameNS('*', 't'));
    const text = tNodes
      .map((t) => t.textContent || '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) paragraphs.push({ text, isHeading });
  }

  if (paragraphs.length === 0) {
    throw new Error('Aucun texte exploitable trouvé dans ce document Word.');
  }

  // Group into readable slides: start a new slide on headings or every 7 lines
  const groups: Array<{ title: string; bullets: string[] }> = [];
  let cur: { title: string; bullets: string[] } | null = null;
  for (const p of paragraphs) {
    if (p.isHeading) {
      if (cur) groups.push(cur);
      cur = { title: p.text, bullets: [] };
    } else if (!cur) {
      cur = { title: p.text, bullets: [] };
    } else if (cur.bullets.length >= 7) {
      groups.push(cur);
      cur = { title: stripExt(file.name), bullets: [p.text] };
    } else {
      cur.bullets.push(p.text);
    }
  }
  if (cur) groups.push(cur);

  // Grab embedded images in order (if any) as subtle background/accent per slide
  const mediaPaths = Object.keys(zip.files)
    .filter((p) => /^word\/media\/.+\.(png|jpe?g|webp|gif)$/i.test(p))
    .sort();

  const slides: PresentationSlide[] = [];
  for (let i = 0; i < groups.length; i++) {
    let imageUrl: string | undefined;
    if (i < mediaPaths.length) {
      const m = zip.file(mediaPaths[i]);
      if (m) {
        const b64 = await m.async('base64');
        imageUrl = `data:${guessImageMime(mediaPaths[i])};base64,${b64}`;
      }
    }
    slides.push({
      id: `doc-slide-${Date.now()}-${i}`,
      title: groups[i].title || `Page ${i + 1}`,
      bullets: groups[i].bullets,
      imageUrl,
      bgColor: '#111827',
    });
  }
  return slides;
}

/**
 * Parses an Excel (.xlsx / .xlsm / .xltx) workbook client-side using JSZip + DOMParser.
 */
async function parseXlsxFile(file: File): Promise<PresentationSlide[]> {
  const zip = await JSZip.loadAsync(file);
  const parser = new DOMParser();

  // Shared strings table
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = await ssFile.async('string');
    const ssDoc = parser.parseFromString(ssXml, 'application/xml');
    const siNodes = Array.from(ssDoc.getElementsByTagNameNS('*', 'si'));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagNameNS('*', 't'));
      sharedStrings.push(tNodes.map((t) => t.textContent || '').join(''));
    }
  }

  // Sheet names from workbook.xml
  const sheetNames: string[] = [];
  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    const wbXml = await wbFile.async('string');
    const wbDoc = parser.parseFromString(wbXml, 'application/xml');
    const sheets = Array.from(wbDoc.getElementsByTagNameNS('*', 'sheet'));
    sheets.forEach((s, idx) => {
      sheetNames.push(s.getAttribute('name') || `Feuille ${idx + 1}`);
    });
  }

  const sheetPaths = Object.keys(zip.files)
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/sheet(\d+)\.xml$/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/sheet(\d+)\.xml$/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (sheetPaths.length === 0) {
    throw new Error('Aucune feuille trouvée dans ce classeur Excel (.xlsx).');
  }

  const slides: PresentationSlide[] = [];
  for (let sIdx = 0; sIdx < sheetPaths.length; sIdx++) {
    const sheetXml = await zip.file(sheetPaths[sIdx])!.async('string');
    const sDoc = parser.parseFromString(sheetXml, 'application/xml');
    const rowNodes = Array.from(sDoc.getElementsByTagNameNS('*', 'row'));
    const rows: string[] = [];

    for (const row of rowNodes) {
      const cells = Array.from(row.getElementsByTagNameNS('*', 'c'));
      const vals: string[] = [];
      for (const c of cells) {
        const cType = c.getAttribute('t') || '';
        const vNode = c.getElementsByTagNameNS('*', 'v')[0];
        const isNode = c.getElementsByTagNameNS('*', 'is')[0];
        let val = '';
        if (cType === 's' && vNode) {
          const idx = parseInt(vNode.textContent || '0', 10);
          val = sharedStrings[idx] || '';
        } else if (cType === 'inlineStr' && isNode) {
          val = Array.from(isNode.getElementsByTagNameNS('*', 't'))
            .map((t) => t.textContent || '')
            .join('');
        } else if (vNode) {
          val = vNode.textContent || '';
        }
        val = val.replace(/\s+/g, ' ').trim();
        if (val) vals.push(val);
      }
      if (vals.length > 0) rows.push(vals.join('  |  '));
    }

    const sheetTitle = sheetNames[sIdx] || `Feuille ${sIdx + 1}`;
    const chunks = chunkItems(rows, 8);
    if (chunks.length === 0) continue;
    chunks.forEach((chunk, ci) => {
      slides.push({
        id: `xlsx-slide-${Date.now()}-${sIdx}-${ci}`,
        title:
          chunks.length > 1
            ? `${sheetTitle} (${ci + 1}/${chunks.length})`
            : sheetTitle,
        bullets: chunk,
        bgColor: '#0C1A24',
      });
    });
  }

  if (slides.length === 0) {
    throw new Error('Ce fichier Excel ne contient aucune cellule de texte.');
  }
  return slides;
}

/**
 * Parses OpenDocument files (.odp, .odt, .ods) client-side using JSZip + DOMParser.
 */
async function parseOpenDocumentFile(file: File): Promise<PresentationSlide[]> {
  const zip = await JSZip.loadAsync(file);
  const contentFile = zip.file('content.xml');
  if (!contentFile) {
    throw new Error('Contenu OpenDocument invalide (content.xml manquant).');
  }
  const xmlStr = await contentFile.async('string');
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  const slides: PresentationSlide[] = [];

  // Prefer draw:page blocks for .odp presentations
  const pages = Array.from(doc.getElementsByTagNameNS('*', 'page'));
  if (pages.length > 0) {
    for (let i = 0; i < pages.length; i++) {
      const pNodes = Array.from(pages[i].getElementsByTagNameNS('*', 'p'));
      const lines = pNodes
        .map((n) => (n.textContent || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
      slides.push({
        id: `odf-slide-${Date.now()}-${i}`,
        title: lines[0] || `Page ${i + 1}`,
        bullets: lines.slice(1, 10),
        bgColor: '#0F172A',
      });
    }
    return slides;
  }

  // Fallback: tables / paragraphs for .odt & .ods
  const pNodes = Array.from(doc.getElementsByTagNameNS('*', 'p'));
  const lines = pNodes
    .map((n) => (n.textContent || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (lines.length === 0) {
    throw new Error('Aucun contenu texte trouvé dans ce document OpenDocument.');
  }
  const chunks = chunkItems(lines, 8);
  chunks.forEach((chunk, i) => {
    slides.push({
      id: `odf-slide-${Date.now()}-${i}`,
      title: chunk[0] || `${stripExt(file.name)} (${i + 1})`,
      bullets: chunk.slice(1),
      bgColor: '#0F172A',
    });
  });
  return slides;
}

/**
 * Renders every page of a PDF document to high-quality canvas data URLs via pdfjs-dist.
 */
async function parsePdfFile(file: File): Promise<PresentationSlide[]> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrlMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const maxPages = Math.min(pdf.numPages, 60);
  const slides: PresentationSlide[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    }
    slides.push({
      id: `pdf-slide-${Date.now()}-${pageNum}`,
      title: `${stripExt(file.name)} — Page ${pageNum}/${pdf.numPages}`,
      bullets: [],
      imageUrl: canvas.toDataURL('image/jpeg', 0.86),
      bgColor: '#090B0E',
    });
  }
  return slides;
}

/**
 * Parses CSV / TSV / TXT / MD / RTF / HTML files into clean navigable slides.
 */
async function parseTextDocumentFile(
  file: File,
  ext: string
): Promise<PresentationSlide[]> {
  let raw = await file.text();

  if (ext === 'rtf') {
    raw = raw
      .replace(/\\par[d]?\s?/g, '\n')
      .replace(/\\line\s?/g, '\n')
      .replace(/\\tab\s?/g, '  ')
      .replace(/\{\\[^{}]*\}/g, '')
      .replace(/\\[a-z]+-?\d*\s?/gi, '')
      .replace(/[{}]/g, '');
  } else if (ext === 'html' || ext === 'htm') {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    raw = (doc.body?.innerText || doc.body?.textContent || '').trim();
  }

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new Error('Ce fichier texte est vide.');
  }

  if (ext === 'csv' || ext === 'tsv') {
    const sep = ext === 'tsv' ? '\t' : raw.includes(';') ? ';' : ',';
    const formatted = lines.map((line) =>
      line
        .split(sep)
        .map((c) => c.replace(/^"|"$/g, '').trim())
        .filter(Boolean)
        .join('  |  ')
    );
    return chunkItems(formatted, 8).map((chunk, i, arr) => ({
      id: `csv-slide-${Date.now()}-${i}`,
      title: `${stripExt(file.name)} (${i + 1}/${arr.length})`,
      bullets: chunk,
      bgColor: '#0C1A24',
    }));
  }

  return chunkItems(lines, 7).map((chunk, i, arr) => ({
    id: `txt-slide-${Date.now()}-${i}`,
    title:
      arr.length > 1
        ? `${stripExt(file.name)} (${i + 1}/${arr.length})`
        : stripExt(file.name),
    bullets: chunk,
    bgColor: '#0F172A',
  }));
}

/**
 * Unified reader supporting PowerPoint, Word, Excel, OpenDocument, PDF, CSV, TXT, MD, RTF, HTML, and images.
 */
export async function parseOfficeFile(file: File): Promise<PresentationSlide[]> {
  const lower = file.name.toLowerCase();
  const ext = lower.split('.').pop() || '';

  if (ext === 'pptx' || ext === 'ppsx' || ext === 'potx' || ext === 'pptm') {
    return parsePptxFile(file);
  }
  if (ext === 'docx' || ext === 'docm' || ext === 'dotx') {
    return parseDocxFile(file);
  }
  if (ext === 'xlsx' || ext === 'xlsm' || ext === 'xltx') {
    return parseXlsxFile(file);
  }
  if (ext === 'odp' || ext === 'odt' || ext === 'ods') {
    return parseOpenDocumentFile(file);
  }
  if (ext === 'pdf') {
    return parsePdfFile(file);
  }
  if (
    ext === 'csv' ||
    ext === 'tsv' ||
    ext === 'txt' ||
    ext === 'md' ||
    ext === 'log' ||
    ext === 'rtf' ||
    ext === 'html' ||
    ext === 'htm'
  ) {
    return parseTextDocumentFile(file, ext);
  }
  if (ext === 'ppt' || ext === 'doc' || ext === 'xls') {
    throw new Error(
      `Format ancien (.${ext}) non pris en charge directement : enregistrez-le au format moderne (.pptx, .docx ou .xlsx) ou en PDF pour l’afficher instantanément dans JT STUDIO 2026.`
    );
  }
  return imagesToSlides([file]);
}

/**
 * Converts multiple selected image files into presentation slides.
 */
export async function imagesToSlides(
  files: FileList | File[]
): Promise<PresentationSlide[]> {
  const list = Array.from(files);
  const slides: PresentationSlide[] = [];
  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Lecture image impossible'));
      reader.readAsDataURL(file);
    });
    if (dataUrl) {
      slides.push({
        id: `slide-${Date.now()}-${i}`,
        title: file.name.replace(/\.[^.]+$/, ''),
        bullets: [],
        imageUrl: dataUrl,
        bgColor: '#090B0E',
      });
    }
  }
  return slides;
}
