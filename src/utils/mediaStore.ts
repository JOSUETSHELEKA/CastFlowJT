import JSZip from 'jszip';
import { PresentationSlide } from '../types/studio';

export interface StoredLocalMedia {
  id: string;
  name: string;
  mime: string;
  size: number;
  url: string;
  kind: 'video' | 'audio';
}

const registry = new Map<string, StoredLocalMedia>();

export function registerLocalMedia(
  file: File,
  kind: 'video' | 'audio'
): StoredLocalMedia {
  const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const url = URL.createObjectURL(file);
  const entry: StoredLocalMedia = {
    id,
    name: file.name,
    mime: file.type || (kind === 'audio' ? 'audio/mpeg' : 'video/mp4'),
    size: file.size,
    url,
    kind,
  };
  registry.set(id, entry);
  return entry;
}

export function getLocalMedia(mediaId?: string): StoredLocalMedia | undefined {
  if (!mediaId) return undefined;
  return registry.get(mediaId);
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
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('Aucune diapositive trouvée dans ce fichier PowerPoint (.pptx).');
  }

  const parser = new DOMParser();
  const slides: PresentationSlide[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    const xmlStr = await zip.file(slidePath)!.async('string');
    const doc = parser.parseFromString(xmlStr, 'application/xml');

    // Collect paragraphs (<a:p>) and join their text runs (<a:t>)
    const paragraphs: string[] = [];
    const pNodes = Array.from(doc.getElementsByTagNameNS('*', 'p'));
    for (const pNode of pNodes) {
      const tNodes = Array.from(pNode.getElementsByTagNameNS('*', 't'));
      const line = tNodes
        .map((t) => t.textContent || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (line) paragraphs.push(line);
    }

    const title = paragraphs[0] || `Diapositive ${i + 1}`;
    const bullets = paragraphs.slice(1, 10);

    // Try finding an embedded image referenced by this slide's .rels file
    let imageUrl: string | undefined;
    const relPath = slidePath.replace(
      'ppt/slides/',
      'ppt/slides/_rels/'
    ) + '.rels';
    const relFile = zip.file(relPath);
    if (relFile) {
      try {
        const relXml = await relFile.async('string');
        const relDoc = parser.parseFromString(relXml, 'application/xml');
        const rels = Array.from(relDoc.getElementsByTagName('Relationship'));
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
          const mediaZip = zip.file(fullPath);
          if (!mediaZip) continue;
          const bytes = await mediaZip.async('uint8array');
          if (bytes.byteLength > bestSize) {
            bestSize = bytes.byteLength;
            bestPath = fullPath;
          }
        }
        if (bestPath) {
          const base64 = await zip.file(bestPath)!.async('base64');
          imageUrl = `data:${guessImageMime(bestPath)};base64,${base64}`;
        }
      } catch {
        // ignore broken rels entry
      }
    }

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
