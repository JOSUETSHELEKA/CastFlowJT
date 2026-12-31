export interface BibleVerseEntry {
  verse: number;
  text: string;
}

export interface BibleVersionDefinition {
  id: string;
  shortLabel: string;
  name: string;
  language: string;
  source: 'api' | 'local';
  apiSlug?: string;
  custom?: boolean;
  /** Stored only for source === 'local', keyed by `${bookNr}:${chapter}` */
  localChapters?: Record<string, BibleVerseEntry[]>;
}

export const BIBLE_VERSIONS_STORAGE_KEY = 'castflow-bible-versions-v1';

export const DEFAULT_BIBLE_VERSIONS: BibleVersionDefinition[] = [
  {
    id: 'ls1910',
    shortLabel: 'LSG 1910',
    name: 'Louis Segond (1910)',
    language: 'Français',
    source: 'api',
    apiSlug: 'ls1910',
  },
  {
    id: 'martin',
    shortLabel: 'Martin 1744',
    name: 'David Martin (1744)',
    language: 'Français',
    source: 'api',
    apiSlug: 'martin',
  },
  {
    id: 'ostervald',
    shortLabel: 'Ostervald',
    name: 'Ostervald (1996)',
    language: 'Français',
    source: 'api',
    apiSlug: 'ostervald',
  },
  {
    id: 'darby',
    shortLabel: 'Darby FR',
    name: 'J.N. Darby (Français)',
    language: 'Français',
    source: 'api',
    apiSlug: 'darby',
  },
  {
    id: 'kjv',
    shortLabel: 'KJV',
    name: 'King James Version',
    language: 'English',
    source: 'api',
    apiSlug: 'kjv',
  },
  {
    id: 'web',
    shortLabel: 'WEB',
    name: 'World English Bible',
    language: 'English',
    source: 'api',
    apiSlug: 'web',
  },
  {
    id: 'rv1909',
    shortLabel: 'RV 1909',
    name: 'Reina-Valera (1909)',
    language: 'Español',
    source: 'api',
    apiSlug: 'rv1909',
  },
  {
    id: 'almeida',
    shortLabel: 'Almeida',
    name: 'Almeida Atualizada',
    language: 'Português',
    source: 'api',
    apiSlug: 'almeida',
  },
  {
    id: 'swahili',
    shortLabel: 'Swahili',
    name: 'Swahili Union Version (Biblia)',
    language: 'Kiswahili',
    source: 'api',
    apiSlug: 'swahili',
  },
  {
    id: 'asv',
    shortLabel: 'ASV',
    name: 'American Standard Version',
    language: 'English',
    source: 'api',
    apiSlug: 'asv',
  },
  {
    id: 'luther1912',
    shortLabel: 'Luther 1912',
    name: 'Lutherbibel (1912)',
    language: 'Deutsch',
    source: 'api',
    apiSlug: 'luther1912',
  },
  {
    id: 'riveduta',
    shortLabel: 'Riveduta',
    name: 'Riveduta (1927)',
    language: 'Italiano',
    source: 'api',
    apiSlug: 'riveduta',
  },
  {
    id: 'synodal',
    shortLabel: 'Synodal',
    name: 'Russian Synodal',
    language: 'Русский',
    source: 'api',
    apiSlug: 'synodal',
  },
];

export function loadCustomBibleVersions(): BibleVersionDefinition[] {
  try {
    const raw = localStorage.getItem(BIBLE_VERSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomBibleVersions(versions: BibleVersionDefinition[]): void {
  try {
    localStorage.setItem(BIBLE_VERSIONS_STORAGE_KEY, JSON.stringify(versions));
  } catch {
    // ignore quota errors
  }
}

/**
 * Parses an imported custom Bible JSON file into a localChapters map.
 * Supported shapes:
 * - { "43:3": [{ "verse": 16, "text": "..." }] }
 * - { books: [{ nr: 43, chapters: [{ chapter: 3, verses: [{ verse: 16, text: "..." }] }] }] }
 */
export function parseLocalBibleJson(
  rawText: string
): Record<string, BibleVerseEntry[]> {
  const data = JSON.parse(rawText) as Record<string, unknown>;
  const map: Record<string, BibleVerseEntry[]> = {};

  if (Array.isArray(data.books)) {
    for (const book of data.books) {
      if (!book || typeof book !== 'object') continue;
      const bObj = book as Record<string, unknown>;
      const bookNr = Number(bObj.nr ?? bObj.book_nr ?? bObj.id);
      if (!Number.isInteger(bookNr) || !Array.isArray(bObj.chapters)) continue;
      for (const ch of bObj.chapters) {
        if (!ch || typeof ch !== 'object') continue;
        const cObj = ch as Record<string, unknown>;
        const chNum = Number(cObj.chapter ?? cObj.nr);
        if (!Number.isInteger(chNum) || !Array.isArray(cObj.verses)) continue;
        const verses = cObj.verses
          .map((v) => {
            if (!v || typeof v !== 'object') return null;
            const vObj = v as Record<string, unknown>;
            const vn = Number(vObj.verse ?? vObj.nr);
            const vt = String(vObj.text ?? '').trim();
            return Number.isInteger(vn) && vt ? { verse: vn, text: vt } : null;
          })
          .filter((x): x is BibleVerseEntry => x !== null);
        if (verses.length > 0) {
          map[`${bookNr}:${chNum}`] = verses;
        }
      }
    }
    return map;
  }

  for (const [key, val] of Object.entries(data)) {
    if (!/^\d{1,2}:\d{1,3}$/.test(key) || !Array.isArray(val)) continue;
    const verses = val
      .map((v) => {
        if (!v || typeof v !== 'object') return null;
        const vObj = v as Record<string, unknown>;
        const vn = Number(vObj.verse ?? vObj.nr);
        const vt = String(vObj.text ?? '').trim();
        return Number.isInteger(vn) && vt ? { verse: vn, text: vt } : null;
      })
      .filter((x): x is BibleVerseEntry => x !== null);
    if (verses.length > 0) {
      map[key] = verses;
    }
  }

  return map;
}

/**
 * Parses bulk hymns text or JSON for quick hymnbook imports.
 * In .txt mode, separate hymns with a line containing `===`.
 * First line can be `#12 Titre du cantique` or just `Titre du cantique`.
 */
export function parseBulkHymnsFile(
  rawText: string,
  fileName: string,
  nextStartNumber: number
): Array<{
  number: number;
  title: string;
  author?: string;
  slides: Array<{ label: string; lines: string }>;
}> {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) {
      throw new Error('Le fichier JSON doit contenir une liste de cantiques.');
    }
    return parsed
      .map((item, i) => {
        if (!item || typeof item !== 'object') return null;
        const obj = item as Record<string, unknown>;
        const title = String(obj.title ?? '').trim();
        const slides = Array.isArray(obj.slides)
          ? obj.slides
              .map((s, si) => {
                if (!s || typeof s !== 'object') return null;
                const sObj = s as Record<string, unknown>;
                const lines = String(sObj.lines ?? '').trim();
                if (!lines) return null;
                return {
                  label: String(sObj.label ?? `Couplet ${si + 1}`).trim(),
                  lines,
                };
              })
              .filter((x): x is { label: string; lines: string } => x !== null)
          : [];
        if (!title || slides.length === 0) return null;
        return {
          number: Number(obj.number) || nextStartNumber + i,
          title,
          author: obj.author ? String(obj.author).trim() : undefined,
          slides,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  const sections = trimmed
    .split(/^\s*={3,}\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);

  return sections
    .map((section, idx) => {
      const blocks = section
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean);
      if (blocks.length < 2) return null;
      const header = blocks[0].split('\n')[0].trim();
      const numMatch = header.match(/^#?(\d+)\s*[.:—-]?\s*(.+)$/);
      const number = numMatch
        ? parseInt(numMatch[1], 10)
        : nextStartNumber + idx;
      const title = numMatch ? numMatch[2].trim() : header;
      const slides = blocks.slice(1).map((block, sIdx) => {
        const lines = block.split('\n');
        const labelMatch = lines[0]?.match(/^\[(.+)\]$/);
        if (labelMatch) {
          return {
            label: labelMatch[1].trim() || `Couplet ${sIdx + 1}`,
            lines: lines.slice(1).join('\n').trim(),
          };
        }
        return { label: `Couplet ${sIdx + 1}`, lines: block };
      });
      return {
        number,
        title,
        slides: slides.filter((s) => s.lines.length > 0),
      };
    })
    .filter(
      (x): x is NonNullable<typeof x> => x !== null && x.slides.length > 0
    );
}
