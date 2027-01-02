import {
  EXTENDED_BRANHAM_CATALOG,
  EXTENDED_FRANK_CATALOG,
} from './messageCatalogExtended';

export type MessageAuthor = 'branham' | 'frank';

export interface MessageDocument {
  id: string;
  author: MessageAuthor;
  code: string;
  year: number;
  title: string;
  seriesOrLocation: string;
  officialUrl: string;
  paragraphs: string[];
  imported?: boolean;
  audioUrl?: string;
  audioFileName?: string;
  audioMediaKey?: string;
}

export interface MessageAudioOverride {
  docId: string;
  audioUrl?: string;
  audioFileName?: string;
  audioMediaKey?: string;
  updatedAt: number;
}

const DB_NAME = 'jtstudio-messages-db';
const DB_VERSION = 2;
const STORE_DOCS = 'documents';
const STORE_AUDIO_BLOBS = 'audioBlobs';
const STORE_AUDIO_OVERRIDES = 'audioOverrides';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openMessagesDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_DOCS)) {
          db.createObjectStore(STORE_DOCS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_AUDIO_BLOBS)) {
          db.createObjectStore(STORE_AUDIO_BLOBS);
        }
        if (!db.objectStoreNames.contains(STORE_AUDIO_OVERRIDES)) {
          db.createObjectStore(STORE_AUDIO_OVERRIDES, { keyPath: 'docId' });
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

export async function loadImportedMessageDocs(): Promise<MessageDocument[]> {
  const db = await openMessagesDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DOCS, 'readonly');
      const req = tx.objectStore(STORE_DOCS).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as MessageDocument[];
        resolve(rows.filter((r) => r && r.id && r.title));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveImportedMessageDocs(docs: MessageDocument[]): Promise<boolean> {
  const db = await openMessagesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DOCS, 'readwrite');
      const store = tx.objectStore(STORE_DOCS);
      for (const doc of docs) {
        if (doc && doc.id) store.put(doc);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function deleteImportedMessageDoc(id: string): Promise<boolean> {
  const db = await openMessagesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DOCS, 'readwrite');
      tx.objectStore(STORE_DOCS).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadMessageAudioOverrides(): Promise<
  Record<string, MessageAudioOverride>
> {
  const db = await openMessagesDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO_OVERRIDES, 'readonly');
      const req = tx.objectStore(STORE_AUDIO_OVERRIDES).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as MessageAudioOverride[];
        const map: Record<string, MessageAudioOverride> = {};
        for (const r of rows) {
          if (r && r.docId) map[r.docId] = r;
        }
        resolve(map);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function saveMessageAudioOverride(
  override: MessageAudioOverride
): Promise<boolean> {
  const db = await openMessagesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO_OVERRIDES, 'readwrite');
      tx.objectStore(STORE_AUDIO_OVERRIDES).put(override);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function deleteMessageAudioOverride(docId: string): Promise<boolean> {
  const db = await openMessagesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO_OVERRIDES, 'readwrite');
      tx.objectStore(STORE_AUDIO_OVERRIDES).delete(docId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function saveMessageAudioBlob(
  key: string,
  blob: Blob
): Promise<boolean> {
  const db = await openMessagesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO_BLOBS, 'readwrite');
      tx.objectStore(STORE_AUDIO_BLOBS).put(blob, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadMessageAudioBlob(key: string): Promise<Blob | null> {
  const db = await openMessagesDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_AUDIO_BLOBS).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteMessageAudioBlob(key: string): Promise<boolean> {
  const db = await openMessagesDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO_BLOBS, 'readwrite');
      tx.objectStore(STORE_AUDIO_BLOBS).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/**
 * Splits a brochure or circular letter plain text into clean, readable projection paragraphs.
 */
export function splitTextIntoParagraphs(rawText: string): string[] {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const block of blocks) {
    if (block.length <= 520) {
      result.push(block);
    } else {
      // Break overly long paragraphs cleanly on sentence boundaries for readable TV projection
      const sentences = block.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [block];
      let chunk = '';
      for (const s of sentences) {
        const next = chunk ? `${chunk} ${s.trim()}` : s.trim();
        if (next.length > 460 && chunk) {
          result.push(chunk);
          chunk = s.trim();
        } else {
          chunk = next;
        }
      }
      if (chunk) result.push(chunk);
    }
  }
  return result;
}

export function parseMessageImportFile(
  rawText: string,
  fileName: string,
  author: MessageAuthor
): MessageDocument[] {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.json') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { documents?: unknown[] }).documents)
          ? (parsed as { documents: unknown[] }).documents
          : parsed && typeof parsed === 'object' && Array.isArray((parsed as { brochures?: unknown[] }).brochures)
            ? (parsed as { brochures: unknown[] }).brochures
            : null;
      if (list) {
        return list
          .map((item, idx): MessageDocument | null => {
            if (!item || typeof item !== 'object') return null;
            const o = item as Record<string, unknown>;
            const title = String(o.title ?? o.titre ?? '').trim();
            const rawBody = Array.isArray(o.paragraphs)
              ? o.paragraphs.map((p) => String(p || '').trim()).filter(Boolean)
              : splitTextIntoParagraphs(String(o.text ?? o.content ?? o.body ?? ''));
            if (!title || rawBody.length === 0) return null;
            const yearNum = Number(o.year ?? o.annee) || 1963;
            return {
              id: `msg-imp-${author}-${Date.now()}-${idx}`,
              author,
              code: String(o.code ?? o.ref ?? `IMP-${idx + 1}`).trim(),
              year: yearNum,
              title,
              seriesOrLocation: String(
                o.seriesOrLocation ?? o.location ?? o.lieu ?? (author === 'branham' ? 'Brochure importée' : 'Lettre circulaire importée')
              ).trim(),
              officialUrl: String(
                o.officialUrl ?? (author === 'branham' ? 'https://branham.org/fr/MessageAudio' : 'https://www.freie-volksmission.de')
              ).trim(),
              paragraphs: rawBody,
              imported: true,
            };
          })
          .filter((x): x is MessageDocument => x !== null);
      }
    } catch {
      // fall through to plain text parsing
    }
  }

  if (lower.endsWith('.html') || lower.endsWith('.htm') || /<body[\s>]/i.test(trimmed)) {
    const cleanHtml = trimmed
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/?(p|div|br|h[1-6]|li|tr|blockquote)[^>]*>/gi, '\n\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'");
    const htmlParas = splitTextIntoParagraphs(cleanHtml);
    if (htmlParas.length > 0) {
      const baseName = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const codeMatch = baseName.match(/\b(\d{2}-\d{4}[A-Z]?)\b/i);
      const yearMatch = baseName.match(/\b(19[4-9]\d|20[0-3]\d)\b/);
      const shortYear = codeMatch ? parseInt(codeMatch[1].slice(0, 2), 10) : null;
      const inferredYear = yearMatch
        ? parseInt(yearMatch[1], 10)
        : shortYear !== null
          ? shortYear >= 40
            ? 1900 + shortYear
            : 2000 + shortYear
          : author === 'branham'
            ? 1963
            : new Date().getFullYear();
      return [
        {
          id: `msg-imp-${author}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          author,
          code: codeMatch ? codeMatch[1].toUpperCase() : String(inferredYear),
          year: inferredYear,
          title: baseName || (author === 'branham' ? 'Brochure importée' : 'Lettre circulaire importée'),
          seriesOrLocation:
            author === 'branham'
              ? 'Brochure Fr. W. M. Branham (hors ligne)'
              : 'Lettre circulaire Fr. Ewald Frank (hors ligne)',
          officialUrl:
            author === 'branham'
              ? 'https://branham.org/fr/MessageAudio'
              : 'https://www.freie-volksmission.de',
          paragraphs: htmlParas,
          imported: true,
        },
      ];
    }
  }

  const baseName = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const codeMatch = baseName.match(/\b(\d{2}-\d{4}[A-Z]?)\b/i);
  const yearMatch = baseName.match(/\b(19[4-9]\d|20[0-3]\d)\b/);
  const shortYear = codeMatch ? parseInt(codeMatch[1].slice(0, 2), 10) : null;
  const inferredYear = yearMatch
    ? parseInt(yearMatch[1], 10)
    : shortYear !== null
      ? shortYear >= 40
        ? 1900 + shortYear
        : 2000 + shortYear
      : author === 'branham'
        ? 1963
        : new Date().getFullYear();

  const paragraphs = splitTextIntoParagraphs(trimmed);
  if (paragraphs.length === 0) return [];

  return [
    {
      id: `msg-imp-${author}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      author,
      code: codeMatch ? codeMatch[1].toUpperCase() : String(inferredYear),
      year: inferredYear,
      title: baseName || (author === 'branham' ? 'Brochure importée' : 'Lettre circulaire importée'),
      seriesOrLocation:
        author === 'branham'
          ? 'Brochure Fr. W. M. Branham (hors ligne)'
          : 'Lettre circulaire Fr. Ewald Frank (hors ligne)',
      officialUrl:
        author === 'branham'
          ? 'https://branham.org/fr/MessageAudio'
          : 'https://www.freie-volksmission.de',
      paragraphs,
      imported: true,
    },
  ];
}

export const BRANHAM_OFFICIAL_ARCHIVE_URL = 'https://branham.org/fr/MessageAudio';
export const BRANHAM_FR_PORTAL_URL = 'https://branham.fr';
export const FRANK_OFFICIAL_ARCHIVE_URL = 'https://www.freie-volksmission.de';

function mergeCatalogs(
  primary: MessageDocument[],
  secondary: MessageDocument[]
): MessageDocument[] {
  const seen = new Set<string>();
  const out: MessageDocument[] = [];
  for (const item of [...primary, ...secondary]) {
    const key = `${item.author}:${item.code.toUpperCase()}:${item.title.toLowerCase()}`;
    if (seen.has(item.id) || seen.has(key)) continue;
    seen.add(item.id);
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Verified chronological index of major official VGR French brochures & sermon series (1947–1965).
 * Full copyrighted texts can be imported locally (.txt / .json / .md) for 100% offline reading & projection.
 */
const CORE_BRANHAM_CATALOG: MessageDocument[] = [
  { id: 'wmb-47-0412', author: 'branham', code: '47-0412', year: 1947, title: 'La foi est une ferme assurance', seriesOrLocation: 'Oakland, CA', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-50-0115', author: 'branham', code: '50-0115', year: 1950, title: 'Crois-tu cela ?', seriesOrLocation: 'Houston, TX', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-52-0713', author: 'branham', code: '52-0713', year: 1952, title: 'La foi qui a été transmise aux saints une fois pour toutes', seriesOrLocation: 'Hammond, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-53-0507', author: 'branham', code: '53-0507', year: 1953, title: 'Le témoignage', seriesOrLocation: 'Jonesboro, AR', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-53-0614', author: 'branham', code: '53-0614', year: 1953, title: 'La foi d’Abraham', seriesOrLocation: 'Connersville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-54-0512', author: 'branham', code: '54-0512', year: 1954, title: 'Les Sept Âges de l’Église (Introduction)', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-54-0718', author: 'branham', code: '54-0718', year: 1954, title: 'La grande commission', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-55-0109', author: 'branham', code: '55-0109', year: 1955, title: 'La communion par la rédemption', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-56-0408', author: 'branham', code: '56-0408', year: 1956, title: 'Quel est ce roc ?', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-57-0825', author: 'branham', code: '57-0825', year: 1957, title: 'Hébreux (Série)', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-58-1001', author: 'branham', code: '58-1001', year: 1958, title: 'Le faire sortir de l’histoire', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-59-0415', author: 'branham', code: '59-0415', year: 1959, title: 'La présence du Seigneur Jésus', seriesOrLocation: 'Los Angeles, CA', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-60-1204M', author: 'branham', code: '60-1204M', year: 1960, title: 'La Révélation de Jésus-Christ (Âge 1)', seriesOrLocation: 'Série des 7 Âges · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-60-1205', author: 'branham', code: '60-1205', year: 1960, title: 'L’Âge de l’Église d’Éphèse', seriesOrLocation: 'Série des 7 Âges · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-60-1206', author: 'branham', code: '60-1206', year: 1960, title: 'L’Âge de l’Église de Smyrne', seriesOrLocation: 'Série des 7 Âges · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-60-1207', author: 'branham', code: '60-1207', year: 1960, title: 'L’Âge de l’Église de Pergame', seriesOrLocation: 'Série des 7 Âges · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-60-1208', author: 'branham', code: '60-1208', year: 1960, title: 'L’Âge de l’Église de Thyatire', seriesOrLocation: 'Série des 7 Âges · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-60-1209', author: 'branham', code: '60-1209', year: 1960, title: 'L’Âge de l’Église de Sardes', seriesOrLocation: 'Série des 7 Âges · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-60-1210', author: 'branham', code: '60-1210', year: 1960, title: 'L’Âge de l’Église de Philadelphie', seriesOrLocation: 'Série des 7 Âges · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-60-1211E', author: 'branham', code: '60-1211E', year: 1960, title: 'L’Âge de l’Église de Laodicée', seriesOrLocation: 'Série des 7 Âges · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-61-0108', author: 'branham', code: '61-0108', year: 1961, title: 'Apocalypse, chapitre quatre (Série)', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-62-0318', author: 'branham', code: '62-0318', year: 1962, title: 'La Parole parlée est la Semence originelle', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-62-1230E', author: 'branham', code: '62-1230E', year: 1962, title: 'Monsieur, est-ce le signe de la fin ?', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0317E', author: 'branham', code: '63-0317E', year: 1963, title: 'La brèche entre les Sept Âges de l’Église et les Sept Sceaux', seriesOrLocation: 'Série des 7 Sceaux · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0318', author: 'branham', code: '63-0318', year: 1963, title: 'Le Premier Sceau', seriesOrLocation: 'Série des 7 Sceaux · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0319', author: 'branham', code: '63-0319', year: 1963, title: 'Le Deuxième Sceau', seriesOrLocation: 'Série des 7 Sceaux · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0320', author: 'branham', code: '63-0320', year: 1963, title: 'Le Troisième Sceau', seriesOrLocation: 'Série des 7 Sceaux · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0321', author: 'branham', code: '63-0321', year: 1963, title: 'Le Quatrième Sceau', seriesOrLocation: 'Série des 7 Sceaux · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0322', author: 'branham', code: '63-0322', year: 1963, title: 'Le Cinquième Sceau', seriesOrLocation: 'Série des 7 Sceaux · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0323', author: 'branham', code: '63-0323', year: 1963, title: 'Le Sixième Sceau', seriesOrLocation: 'Série des 7 Sceaux · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0324E', author: 'branham', code: '63-0324E', year: 1963, title: 'Le Septième Sceau', seriesOrLocation: 'Série des 7 Sceaux · Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0608', author: 'branham', code: '63-0608', year: 1963, title: 'Conférences', seriesOrLocation: 'Tucson, AZ', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-0728', author: 'branham', code: '63-0728', year: 1963, title: 'Christ est le mystère de Dieu révélé', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-63-1226', author: 'branham', code: '63-1226', year: 1963, title: 'L’ordre de l’Église', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-64-0614M', author: 'branham', code: '64-0614M', year: 1964, title: 'Dieu dévoilé', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-64-0719M', author: 'branham', code: '64-0719M', year: 1964, title: 'La fête des trompettes', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-64-0726M', author: 'branham', code: '64-0726M', year: 1964, title: 'Reconnaître votre jour et son message', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-65-0221M', author: 'branham', code: '65-0221M', year: 1965, title: 'Le mariage et le divorce', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-65-0221E', author: 'branham', code: '65-0221E', year: 1965, title: 'Qui est ce Melchisédec ?', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-65-0822M', author: 'branham', code: '65-0822M', year: 1965, title: 'Christ est révélé dans sa propre Parole', seriesOrLocation: 'Jeffersonville, IN', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-65-1127B', author: 'branham', code: '65-1127B', year: 1965, title: 'Essayer de rendre à Dieu un service sans que ce soit la volonté de Dieu', seriesOrLocation: 'Shreveport, LA', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-65-1204', author: 'branham', code: '65-1204', year: 1965, title: 'L’Enlèvement', seriesOrLocation: 'Yuma, AZ', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-65-1205', author: 'branham', code: '65-1205', year: 1965, title: 'Les choses qui sont à venir', seriesOrLocation: 'San Bernardino, CA', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-65-1207', author: 'branham', code: '65-1207', year: 1965, title: 'Le commandement', seriesOrLocation: 'Covina, CA', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
  { id: 'wmb-65-1212', author: 'branham', code: '65-1212', year: 1965, title: 'La communion', seriesOrLocation: 'Tucson, AZ', officialUrl: 'https://branham.org/fr/MessageAudio', paragraphs: [] },
];

export const DEFAULT_BRANHAM_CATALOG: MessageDocument[] = mergeCatalogs(
  EXTENDED_BRANHAM_CATALOG,
  CORE_BRANHAM_CATALOG
).sort((a, b) => a.year - b.year || a.code.localeCompare(b.code));

/**
 * Index of official circular letters & key doctrinal publications by Ewald Frank (Freie Volksmission Krefeld).
 * Full letter texts can be imported locally (.txt / .json / .md) for 100% offline reading & live projection.
 */
const CORE_FRANK_CATALOG: MessageDocument[] = [
  { id: 'ef-1969', author: 'frank', code: 'LC-1969', year: 1969, title: 'Premières lettres circulaires — Le commencement de la proclamation en Europe', seriesOrLocation: 'Freie Volksmission · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-sp-epouse', author: 'frank', code: 'ED-SP', year: 1975, title: 'À l’Église-Épouse de Jésus-Christ', seriesOrLocation: 'Édition spéciale · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-sp-parole', author: 'frank', code: 'ED-SP', year: 1982, title: 'La Parole de Dieu demeure éternellement', seriesOrLocation: 'Enseignement doctrinal · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-sp-retour', author: 'frank', code: 'ED-SP', year: 1990, title: 'Le retour de Jésus-Christ et le signe des temps', seriesOrLocation: 'Étude biblique · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-sp-60ans', author: 'frank', code: 'ED-SP', year: 2005, title: 'Soixante ans au service du Seigneur', seriesOrLocation: 'Édition spéciale · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-lc-2010', author: 'frank', code: 'LC-2010', year: 2010, title: 'Lettres circulaires 2010 (Éditions trimestrielles)', seriesOrLocation: 'Mission Populaire Libre · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-lc-2015', author: 'frank', code: 'LC-2015', year: 2015, title: 'Lettres circulaires 2015 (Enseignements & rapports missionnaires)', seriesOrLocation: 'Mission Populaire Libre · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-lc-2018', author: 'frank', code: 'LC-2018', year: 2018, title: 'Lettres circulaires 2018 (Préparation de l’Épouse)', seriesOrLocation: 'Mission Populaire Libre · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-lc-2020', author: 'frank', code: 'LC-2020', year: 2020, title: 'Lettres circulaires 2020 (Veillez et priez)', seriesOrLocation: 'Mission Populaire Libre · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-lc-2022', author: 'frank', code: 'LC-2022', year: 2022, title: 'Lettres circulaires 2022 (Rapports d’Afrique, Asie & Europe)', seriesOrLocation: 'Mission Populaire Libre · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-lc-2023', author: 'frank', code: 'LC-2023', year: 2023, title: 'Lettres circulaires 2023 (Éditions en français)', seriesOrLocation: 'Mission Populaire Libre · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
  { id: 'ef-lc-2024', author: 'frank', code: 'LC-2024', year: 2024, title: 'Lettres circulaires 2024 (Dernières éditions publiées)', seriesOrLocation: 'Mission Populaire Libre · Krefeld', officialUrl: FRANK_OFFICIAL_ARCHIVE_URL, paragraphs: [] },
];

export const DEFAULT_FRANK_CATALOG: MessageDocument[] = mergeCatalogs(
  EXTENDED_FRANK_CATALOG,
  CORE_FRANK_CATALOG
).sort((a, b) => b.year - a.year || a.code.localeCompare(b.code));
