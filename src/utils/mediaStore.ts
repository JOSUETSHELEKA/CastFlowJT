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

/**
 * Parses a PowerPoint .pptx archive client-side using JSZip + DOMParser.
 * Extracts slide titles, bullet text lines, and the largest embedded image (if any).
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
    if (out.length === 0) {
      // Fallback: collect raw <a:t> or <t> runs if paragraphs weren't matched
      const tNodes = Array.from(xmlDoc.getElementsByTagNameNS('*', 't'));
      const raw = tNodes
        .map((t) => (t.textContent || '').trim())
        .filter(Boolean);
      if (raw.length > 0) out.push(...raw);
    }
    return out;
  };

  const slides: PresentationSlide[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i].replace(/\\/g, '/');
    const xmlStr = await getEntry(slidePath)!.async('string');
    const doc = parser.parseFromString(xmlStr, 'application/xml');

    const paragraphs = extractParagraphs(doc);

    // Check slide .rels for images, SmartArt diagrams, and speaker notes
    let imageUrl: string | undefined;
    const relPath =
      slidePath.replace(/ppt\/slides\//i, 'ppt/slides/_rels/') + '.rels';
    const relFile = getEntry(relPath);
    if (relFile) {
      try {
        const relXml = await relFile.async('string');
        const relDoc = parser.parseFromString(relXml, 'application/xml');
        const nsRels = Array.from(relDoc.getElementsByTagNameNS('*', 'Relationship'));
        const rels =
          nsRels.length > 0
            ? nsRels
            : Array.from(relDoc.getElementsByTagName('Relationship'));

        // Extract SmartArt diagram text if linked from this slide
        const diagramTargets = rels
          .filter((r) => {
            const tp = (r.getAttribute('Type') || '').toLowerCase();
            return tp.includes('/diagramdata') || tp.includes('/chart');
          })
          .map((r) => r.getAttribute('Target') || '')
          .filter(Boolean);
        for (const dt of diagramTargets) {
          const fullDiag = resolveRelPath('ppt/slides', dt);
          const diagZip = getEntry(fullDiag);
          if (!diagZip) continue;
          const diagDoc = parser.parseFromString(
            await diagZip.async('string'),
            'application/xml'
          );
          for (const line of extractParagraphs(diagDoc)) {
            if (!paragraphs.includes(line)) paragraphs.push(line);
          }
        }

        // Fallback to speaker notes if slide body has no text
        if (paragraphs.length === 0) {
          const noteTargets = rels
            .filter((r) => (r.getAttribute('Type') || '').toLowerCase().includes('/notesslide'))
            .map((r) => r.getAttribute('Target') || '')
            .filter(Boolean);
          for (const nt of noteTargets) {
            const fullNote = resolveRelPath('ppt/slides', nt);
            const noteZip = getEntry(fullNote);
            if (!noteZip) continue;
            const noteDoc = parser.parseFromString(
              await noteZip.async('string'),
              'application/xml'
            );
            for (const line of extractParagraphs(noteDoc)) {
              if (!/^\d+$/.test(line) && !paragraphs.includes(line)) {
                paragraphs.push(line);
              }
            }
          }
        }

        // Embedded raster images (ignore EMF/WMF which browsers cannot draw in <img>)
        const imgTargets = rels
          .filter((r) =>
            (r.getAttribute('Type') || '').toLowerCase().includes('/image')
          )
          .map((r) => r.getAttribute('Target') || '')
          .filter((t) => /\.(png|jpe?g|webp|gif|svg)$/i.test(t));

        let bestSize = 0;
        let bestPath = '';
        for (const target of imgTargets) {
          const fullPath = resolveRelPath('ppt/slides', target);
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
      } catch {
        // ignore broken rels entry
      }
    }

    const title = paragraphs[0] || `Diapositive ${i + 1}`;
    const bullets = paragraphs.slice(1, 14);

    slides.push({
      id: `slide-${Date.now()}-${i}`,
      title,
      bullets,
      imageUrl,
      bgColor: '#0F172A',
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
