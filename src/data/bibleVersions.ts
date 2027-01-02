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
  /** True if this version is a starter/import pack with no remote getbible slug */
  offlineOnly?: boolean;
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
    id: 'darby',
    shortLabel: 'Darby FR',
    name: 'J.N. Darby (Français)',
    language: 'Français',
    source: 'api',
    apiSlug: 'darby',
  },
  {
    id: 'ostervald',
    shortLabel: 'Ostervald',
    name: 'Ostervald (Extrait local)',
    language: 'Français',
    source: 'api',
    apiSlug: 'ostervald',
    offlineOnly: true,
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
    id: 'asv',
    shortLabel: 'ASV',
    name: 'American Standard Version',
    language: 'English',
    source: 'api',
    apiSlug: 'asv',
  },
  {
    id: 'akjv',
    shortLabel: 'AKJV',
    name: 'American King James Version',
    language: 'English',
    source: 'api',
    apiSlug: 'akjv',
  },
  {
    id: 'ylt',
    shortLabel: 'YLT',
    name: 'Young’s Literal Translation',
    language: 'English',
    source: 'api',
    apiSlug: 'ylt',
  },
  {
    id: 'basicenglish',
    shortLabel: 'BBE',
    name: 'Bible in Basic English',
    language: 'English',
    source: 'api',
    apiSlug: 'basicenglish',
  },
  {
    id: 'valera',
    shortLabel: 'RV 1909',
    name: 'Reina-Valera (1909)',
    language: 'Español',
    source: 'api',
    apiSlug: 'valera',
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
    id: 'livre',
    shortLabel: 'Livre PT',
    name: 'Bíblia Livre',
    language: 'Português',
    source: 'api',
    apiSlug: 'livre',
  },
  {
    id: 'luther1545',
    shortLabel: 'Luther 1545',
    name: 'Lutherbibel (1545)',
    language: 'Deutsch',
    source: 'api',
    apiSlug: 'luther1545',
  },
  {
    id: 'schlachter',
    shortLabel: 'Schlachter',
    name: 'Schlachter (1951)',
    language: 'Deutsch',
    source: 'api',
    apiSlug: 'schlachter',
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
    id: 'giovanni',
    shortLabel: 'Diodati',
    name: 'Giovanni Diodati (1649)',
    language: 'Italiano',
    source: 'api',
    apiSlug: 'giovanni',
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

export interface ImportedHymnDraft {
  number: number;
  title: string;
  author?: string;
  collection?: string;
  slides: Array<{ label: string; lines: string }>;
}

/**
 * Parses a full hymnbook or single song from:
 * - JSON (.json): array of hymns or { hymns: [...] }
 * - OpenLP / OpenSong XML (.xml)
 * - CSV / TSV (.csv): number,title,author,lyrics (or collection)
 * - ChordPro (.cho / .pro / .chopro)
 * - Plain text (.txt) or pasted hymnbook text separated by ===, ---, "#12 ", "Cantique 12", or "N° 12"
 */
export function parseBulkHymnsFile(
  rawText: string,
  fileName: string,
  nextStartNumber: number
): ImportedHymnDraft[] {
  const trimmed = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!trimmed) return [];
  const lowerName = fileName.toLowerCase();

  // 1) JSON (supports slides, stanzas, verses, lyrics, paroles, text, body, content)
  if (
    lowerName.endsWith('.json') ||
    trimmed.startsWith('[') ||
    (trimmed.startsWith('{') && /"(?:slides|hymns|songs|cantiques|stanzas|verses|paroles|lyrics)"/i.test(trimmed))
  ) {
    const parsed = JSON.parse(trimmed) as unknown;
    const objRoot = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const list = Array.isArray(parsed)
      ? parsed
      : objRoot && Array.isArray(objRoot.hymns)
        ? objRoot.hymns
        : objRoot && Array.isArray(objRoot.songs)
          ? objRoot.songs
          : objRoot && Array.isArray(objRoot.cantiques)
            ? objRoot.cantiques
            : objRoot && Array.isArray(objRoot.items)
              ? objRoot.items
              : objRoot && Array.isArray(objRoot.data)
                ? objRoot.data
                : null;
    if (!list) {
      throw new Error('Le fichier JSON doit contenir une liste de cantiques.');
    }
    return list
      .map((item, i): ImportedHymnDraft | null => {
        if (!item || typeof item !== 'object') return null;
        const obj = item as Record<string, unknown>;
        const rawTitle = String(
          obj.title ?? obj.titre ?? obj.name ?? obj.nom ?? ''
        ).trim();
        let slides: Array<{ label: string; lines: string }> = [];
        const slideArr = Array.isArray(obj.slides)
          ? obj.slides
          : Array.isArray(obj.stanzas)
            ? obj.stanzas
            : Array.isArray(obj.verses)
              ? obj.verses
              : Array.isArray(obj.couplets)
                ? obj.couplets
                : null;
        if (slideArr) {
          slides = slideArr
            .map((s, si) => {
              if (typeof s === 'string') {
                const lines = s.trim();
                return lines ? { label: `Couplet ${si + 1}`, lines } : null;
              }
              if (!s || typeof s !== 'object') return null;
              const sObj = s as Record<string, unknown>;
              const lines = String(
                sObj.lines ?? sObj.text ?? sObj.content ?? sObj.paroles ?? sObj.body ?? ''
              ).trim();
              if (!lines) return null;
              return {
                label: String(sObj.label ?? sObj.type ?? `Couplet ${si + 1}`).trim(),
                lines,
              };
            })
            .filter((x): x is { label: string; lines: string } => x !== null);
        } else {
          const textCandidate = String(
            obj.lyrics ?? obj.paroles ?? obj.text ?? obj.body ?? obj.content ?? ''
          ).trim();
          if (textCandidate) {
            slides = splitLyricsIntoSlides(textCandidate);
          }
        }
        const title = rawTitle || (slides[0]?.lines.split('\n')[0]?.slice(0, 60) || '');
        if (!title || slides.length === 0) return null;
        const rawNum = Number(obj.number ?? obj.num ?? obj.no ?? obj.id_num);
        return {
          number: Number.isFinite(rawNum) && rawNum > 0 ? Math.floor(rawNum) : nextStartNumber + i,
          title,
          author: obj.author || obj.auteur ? String(obj.author ?? obj.auteur).trim() : undefined,
          collection: obj.collection || obj.recueil ? String(obj.collection ?? obj.recueil).trim() : undefined,
          slides,
        };
      })
      .filter((x): x is ImportedHymnDraft => x !== null);
  }

  // 2) OpenLP / OpenSong XML
  if (lowerName.endsWith('.xml') || (trimmed.startsWith('<') && (trimmed.includes('<song') || trimmed.includes('<verse')))) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, 'application/xml');
    const songNodes = Array.from(doc.getElementsByTagName('song'));
    const roots = songNodes.length > 0 ? songNodes : [doc.documentElement];
    const results: ImportedHymnDraft[] = [];

    roots.forEach((node, i) => {
      const title =
        node.getElementsByTagName('title')[0]?.textContent?.trim() ||
        node.getElementsByTagName('titles')[0]?.getElementsByTagName('title')[0]?.textContent?.trim() ||
        fileName.replace(/\.[^.]+$/, '') ||
        `Cantique ${nextStartNumber + i}`;
      const author =
        node.getElementsByTagName('author')[0]?.textContent?.trim() || undefined;
      const hymnNumRaw =
        node.getElementsByTagName('hymn_number')[0]?.textContent?.trim() ||
        node.getElementsByTagName('number')[0]?.textContent?.trim() ||
        '';
      const parsedNum = parseInt(hymnNumRaw, 10);
      const slides: Array<{ label: string; lines: string }> = [];

      const verseNodes = Array.from(node.getElementsByTagName('verse'));
      if (verseNodes.length > 0) {
        verseNodes.forEach((vn, vi) => {
          const nameAttr = vn.getAttribute('name') || `v${vi + 1}`;
          const label = nameAttr.toLowerCase().startsWith('c')
            ? `Refrain${nameAttr.slice(1) ? ' ' + nameAttr.slice(1) : ''}`
            : nameAttr.toLowerCase().startsWith('v')
              ? `Couplet ${nameAttr.slice(1) || vi + 1}`
              : nameAttr;
          const linesNode = vn.getElementsByTagName('lines')[0];
          const text = (linesNode ? linesNode.innerHTML : vn.textContent || '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, '')
            .trim();
          if (text) slides.push({ label, lines: text });
        });
      } else {
        const lyricsRaw = node.getElementsByTagName('lyrics')[0]?.textContent || '';
        if (lyricsRaw.trim()) {
          slides.push(...splitLyricsIntoSlides(lyricsRaw.replace(/^\.[A-G][^\n]*$/gm, '')));
        }
      }

      if (slides.length > 0) {
        results.push({
          number: Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : nextStartNumber + i,
          title,
          author,
          slides,
        });
      }
    });
    return results;
  }

  // 3) CSV / TSV (number,title,author,lyrics or title,lyrics)
  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv')) {
    const lines = trimmed.split('\n').filter(Boolean);
    if (lines.length === 0) return [];
    const sep = lowerName.endsWith('.tsv')
      ? '\t'
      : lines[0].includes(';') && !lines[0].includes(',')
        ? ';'
        : ',';
    const parseCsvLine = (line: string): string[] => {
      const cells: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === sep && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };

    const rows = lines.map(parseCsvLine);
    const firstLower = rows[0].join(' ').toLowerCase();
    const startIdx =
      firstLower.includes('titre') ||
      firstLower.includes('title') ||
      firstLower.includes('paroles') ||
      firstLower.includes('lyrics')
        ? 1
        : 0;
    const out: ImportedHymnDraft[] = [];
    for (let i = startIdx; i < rows.length; i++) {
      const r = rows[i];
      if (r.length < 2) continue;
      const maybeNum = parseInt(r[0], 10);
      const hasNum = Number.isFinite(maybeNum) && /^\d+$/.test(r[0]);
      const number = hasNum ? maybeNum : nextStartNumber + out.length;
      const title = (hasNum ? r[1] : r[0]) || `Cantique ${number}`;
      const lyrics = (hasNum ? r[3] || r[2] : r[2] || r[1])?.replace(/\\n|\|\|/g, '\n') || '';
      const author = hasNum && r.length >= 4 ? r[2] : undefined;
      const slides = splitLyricsIntoSlides(lyrics);
      if (title && slides.length > 0) {
        out.push({ number, title, author: author || undefined, slides });
      }
    }
    return out;
  }

  // 4) ChordPro (.cho / .pro / .chopro)
  if (lowerName.endsWith('.cho') || lowerName.endsWith('.pro') || lowerName.endsWith('.chopro') || /\{title:/i.test(trimmed)) {
    const songs = trimmed.split(/^\s*(?:---+|===+|\*{3,})\s*$/m).map((s) => s.trim()).filter(Boolean);
    return songs
      .map((songText, idx): ImportedHymnDraft | null => {
        const titleMatch = songText.match(/\{(?:title|t)\s*:\s*([^}]+)\}/i);
        const authorMatch = songText.match(/\{(?:artist|author|subtitle|st)\s*:\s*([^}]+)\}/i);
        const stripped = songText
          .replace(/\{[^}]+\}/g, '')
          .replace(/\[[A-G][#b]?[a-zA-Z0-9/]*\]/g, '')
          .trim();
        const slides = splitLyricsIntoSlides(stripped);
        if (slides.length === 0) return null;
        return {
          number: nextStartNumber + idx,
          title: titleMatch?.[1]?.trim() || fileName.replace(/\.[^.]+$/, '') || `Cantique ${nextStartNumber + idx}`,
          author: authorMatch?.[1]?.trim() || undefined,
          slides,
        };
      })
      .filter((x): x is ImportedHymnDraft => x !== null);
  }

  // 5) Plain text (.txt or pasted full hymnbook text — supports ALL real-world formats!)
  let sections = trimmed
    .split(/(?:^\s*(?:={3,}|-{3,}|\*{3,}|_{3,})\s*$|\f)/m)
    .map((s) => s.trim())
    .filter(Boolean);

  // If no explicit separator lines, auto-split on song header markers:
  // - "Cantique 12", "Hymne 12", "Chant 12", "Wimbo 12", "Song 12", "Hymn 12", "N° 12", "No. 12", "#12"
  // - Plain numbered song titles after blank line: "12. TITRE", "12) TITRE", "12 - TITRE", "12 — TITRE", "12 : TITRE"
  // - Standalone song number line followed by a title line
  const headerSplitRe =
    /\n(?=(?:(?:cantique|hymne|chant|wimbo|song|hymn)\s*n?[°o.]?\s*\d+|#\d+\s+\S|n[°o.]\s*\d+\s*[-.:—)\]]|\n\s*\d{1,4}\s*[.):—-]\s+[A-ZÀ-ÖØ-Ýa-zà-öø-ÿ0-9"'«»]|\n\s*\d{1,4}\s*\n\s*[A-ZÀ-ÖØ-Ý0-9"'«»][^\n]{2,}))/i;

  if (sections.length === 1) {
    const autoParts = ('\n\n' + trimmed)
      .split(headerSplitRe)
      .map((s) => s.trim())
      .filter(Boolean);
    if (autoParts.length > 1) {
      sections = autoParts;
    }
  } else {
    // Also split any huge section that contains multiple numbered songs without === between them
    const expanded: string[] = [];
    for (const sec of sections) {
      const subParts = ('\n\n' + sec)
        .split(headerSplitRe)
        .map((s) => s.trim())
        .filter(Boolean);
      if (subParts.length > 1) {
        expanded.push(...subParts);
      } else {
        expanded.push(sec);
      }
    }
    sections = expanded;
  }

  return sections
    .map((section, idx): ImportedHymnDraft | null => {
      const blocks = section
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean);
      if (blocks.length === 0) return null;

      const firstLines = blocks[0].split('\n').map((l) => l.trim()).filter(Boolean);
      let header = firstLines[0] || '';
      let consumedLines = 1;
      // Handle standalone number line followed by title on next line
      if (/^\d{1,4}$/.test(header) && firstLines[1]) {
        header = `${header}. ${firstLines[1]}`;
        consumedLines = 2;
      }

      const numMatch = header.match(
        /^(?:(?:cantique|hymne|chant|wimbo|song|hymn)\s*)?(?:#|n[°o.]?\s*)?(\d{1,4})\s*[.):—-]?\s*(.+)$/i
      );
      const number = numMatch ? parseInt(numMatch[1], 10) : nextStartNumber + idx;
      const title = numMatch
        ? numMatch[2].trim()
        : header || fileName.replace(/\.[^.]+$/, '') || `Cantique ${number}`;

      let bodyBlocks: string[];
      if (blocks.length === 1 && firstLines.length > consumedLines) {
        bodyBlocks = [firstLines.slice(consumedLines).join('\n')];
      } else if (firstLines.length > consumedLines) {
        bodyBlocks = [firstLines.slice(consumedLines).join('\n'), ...blocks.slice(1)];
      } else {
        bodyBlocks = blocks.slice(1);
      }

      const slides = bodyBlocks
        .flatMap((block, sIdx) => {
          const lines = block.split('\n');
          const labelMatch = lines[0]?.match(/^\[(.+)\]$/);
          if (labelMatch) {
            const text = lines.slice(1).join('\n').trim();
            return text ? [{ label: labelMatch[1].trim() || `Couplet ${sIdx + 1}`, lines: text }] : [];
          }
          const colonLabel = lines[0]?.match(
            /^(couplet\s*\d*|refrain|chorus|pont|bridge|ubeti\s*\d*|kiitikio|strophe\s*\d*)\s*[:.]?$/i
          );
          if (colonLabel && lines.length > 1) {
            const text = lines.slice(1).join('\n').trim();
            return text ? [{ label: colonLabel[1].trim(), lines: text }] : [];
          }
          // Split overly long single blocks into 4-line slides for clean TV projection
          if (bodyBlocks.length === 1 && lines.length > 8) {
            const chunks: Array<{ label: string; lines: string }> = [];
            for (let i = 0; i < lines.length; i += 4) {
              const chunk = lines.slice(i, i + 4).join('\n').trim();
              if (chunk) chunks.push({ label: `Couplet ${chunks.length + 1}`, lines: chunk });
            }
            return chunks;
          }
          return [{ label: `Couplet ${sIdx + 1}`, lines: block }];
        })
        .filter((s) => s.lines.length > 0);

      if (slides.length === 0) return null;
      return { number, title, slides };
    })
    .filter((x): x is ImportedHymnDraft => x !== null);
}

function splitLyricsIntoSlides(raw: string): Array<{ label: string; lines: string }> {
  const blocks = raw
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 1) {
    const lines = blocks[0].split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length > 8) {
      const out: Array<{ label: string; lines: string }> = [];
      for (let i = 0; i < lines.length; i += 4) {
        const chunk = lines.slice(i, i + 4).join('\n').trim();
        if (chunk) out.push({ label: `Couplet ${out.length + 1}`, lines: chunk });
      }
      return out;
    }
  }
  return blocks
    .map((block, idx) => {
      const lines = block.split('\n');
      const labelMatch = lines[0]?.match(/^\[(.+)\]$/);
      if (labelMatch) {
        return {
          label: labelMatch[1].trim() || `Couplet ${idx + 1}`,
          lines: lines.slice(1).join('\n').trim(),
        };
      }
      return { label: `Couplet ${idx + 1}`, lines: block };
    })
    .filter((s) => s.lines.length > 0);
}
