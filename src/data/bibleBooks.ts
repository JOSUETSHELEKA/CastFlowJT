export interface BibleBook {
  nr: number;
  name: string;
  testament: 'AT' | 'NT';
  chapters: number;
  aliases: string[];
}

export const BIBLE_BOOKS: BibleBook[] = [
  // Ancien Testament
  { nr: 1, name: 'Genèse', testament: 'AT', chapters: 50, aliases: ['genese', 'gen', 'gn'] },
  { nr: 2, name: 'Exode', testament: 'AT', chapters: 40, aliases: ['exode', 'ex'] },
  { nr: 3, name: 'Lévitique', testament: 'AT', chapters: 27, aliases: ['levitique', 'lev', 'lv'] },
  { nr: 4, name: 'Nombres', testament: 'AT', chapters: 36, aliases: ['nombres', 'nombre', 'nb', 'nom'] },
  { nr: 5, name: 'Deutéronome', testament: 'AT', chapters: 34, aliases: ['deuteronome', 'deut', 'dt'] },
  { nr: 6, name: 'Josué', testament: 'AT', chapters: 24, aliases: ['josue', 'jos'] },
  { nr: 7, name: 'Juges', testament: 'AT', chapters: 21, aliases: ['juges', 'juge', 'jg'] },
  { nr: 8, name: 'Ruth', testament: 'AT', chapters: 4, aliases: ['ruth', 'rt'] },
  { nr: 9, name: '1 Samuel', testament: 'AT', chapters: 31, aliases: ['1 samuel', '1samuel', '1 sam', '1sm', 'premier samuel', 'un samuel', '1er samuel'] },
  { nr: 10, name: '2 Samuel', testament: 'AT', chapters: 24, aliases: ['2 samuel', '2samuel', '2 sam', '2sm', 'deuxieme samuel', 'deux samuel', 'second samuel', '2e samuel'] },
  { nr: 11, name: '1 Rois', testament: 'AT', chapters: 22, aliases: ['1 rois', '1rois', '1 roi', '1 r', 'premier rois', 'un rois', '1er rois', 'premier livre des rois'] },
  { nr: 12, name: '2 Rois', testament: 'AT', chapters: 25, aliases: ['2 rois', '2rois', '2 roi', '2 r', 'deuxieme rois', 'deux rois', 'second rois', 'deuxieme livre des rois'] },
  { nr: 13, name: '1 Chroniques', testament: 'AT', chapters: 29, aliases: ['1 chroniques', '1chroniques', '1 ch', '1 chr', 'premier chroniques', 'un chroniques'] },
  { nr: 14, name: '2 Chroniques', testament: 'AT', chapters: 36, aliases: ['2 chroniques', '2chroniques', '2 ch', '2 chr', 'deuxieme chroniques', 'deux chroniques'] },
  { nr: 15, name: 'Esdras', testament: 'AT', chapters: 10, aliases: ['esdras', 'esd'] },
  { nr: 16, name: 'Néhémie', testament: 'AT', chapters: 13, aliases: ['nehemie', 'neh', 'ne'] },
  { nr: 17, name: 'Esther', testament: 'AT', chapters: 10, aliases: ['esther', 'est'] },
  { nr: 18, name: 'Job', testament: 'AT', chapters: 42, aliases: ['job', 'jb'] },
  { nr: 19, name: 'Psaumes', testament: 'AT', chapters: 150, aliases: ['psaumes', 'psaume', 'ps', 'psa'] },
  { nr: 20, name: 'Proverbes', testament: 'AT', chapters: 31, aliases: ['proverbes', 'proverbe', 'prov', 'pr'] },
  { nr: 21, name: 'Ecclésiaste', testament: 'AT', chapters: 12, aliases: ['ecclesiaste', 'ecc', 'ec', 'qoh'] },
  { nr: 22, name: 'Cantique des Cantiques', testament: 'AT', chapters: 8, aliases: ['cantique des cantiques', 'cantiques', 'cantique', 'ct'] },
  { nr: 23, name: 'Ésaïe', testament: 'AT', chapters: 66, aliases: ['esaie', 'isaie', 'es', 'is'] },
  { nr: 24, name: 'Jérémie', testament: 'AT', chapters: 52, aliases: ['jeremie', 'jer', 'jr'] },
  { nr: 25, name: 'Lamentations', testament: 'AT', chapters: 5, aliases: ['lamentations', 'lamentation', 'lam', 'la'] },
  { nr: 26, name: 'Ézéchiel', testament: 'AT', chapters: 48, aliases: ['ezechiel', 'ez', 'ezek'] },
  { nr: 27, name: 'Daniel', testament: 'AT', chapters: 12, aliases: ['daniel', 'dan', 'da', 'dn'] },
  { nr: 28, name: 'Osée', testament: 'AT', chapters: 14, aliases: ['osee', 'os'] },
  { nr: 29, name: 'Joël', testament: 'AT', chapters: 3, aliases: ['joel', 'jl'] },
  { nr: 30, name: 'Amos', testament: 'AT', chapters: 9, aliases: ['amos', 'am'] },
  { nr: 31, name: 'Abdias', testament: 'AT', chapters: 1, aliases: ['abdias', 'ab', 'abd'] },
  { nr: 32, name: 'Jonas', testament: 'AT', chapters: 4, aliases: ['jonas', 'jon'] },
  { nr: 33, name: 'Michée', testament: 'AT', chapters: 7, aliases: ['michee', 'mi', 'mic'] },
  { nr: 34, name: 'Nahum', testament: 'AT', chapters: 3, aliases: ['nahum', 'na'] },
  { nr: 35, name: 'Habakuk', testament: 'AT', chapters: 3, aliases: ['habakuk', 'habacuc', 'ha', 'hab'] },
  { nr: 36, name: 'Sophonie', testament: 'AT', chapters: 3, aliases: ['sophonie', 'so', 'soph'] },
  { nr: 37, name: 'Aggée', testament: 'AT', chapters: 2, aliases: ['aggee', 'ag'] },
  { nr: 38, name: 'Zacharie', testament: 'AT', chapters: 14, aliases: ['zacharie', 'za', 'zach'] },
  { nr: 39, name: 'Malachie', testament: 'AT', chapters: 4, aliases: ['malachie', 'ma', 'mal'] },
  // Nouveau Testament
  { nr: 40, name: 'Matthieu', testament: 'NT', chapters: 28, aliases: ['matthieu', 'mathieu', 'mat', 'mt'] },
  { nr: 41, name: 'Marc', testament: 'NT', chapters: 16, aliases: ['marc', 'mc', 'mr'] },
  { nr: 42, name: 'Luc', testament: 'NT', chapters: 24, aliases: ['luc', 'lc', 'lk'] },
  { nr: 43, name: 'Jean', testament: 'NT', chapters: 21, aliases: ['evangile selon jean', 'evangile de jean', 'jean', 'jn'] },
  { nr: 44, name: 'Actes', testament: 'NT', chapters: 28, aliases: ['actes des apotres', 'actes', 'acte', 'ac', 'act'] },
  { nr: 45, name: 'Romains', testament: 'NT', chapters: 16, aliases: ['romains', 'romain', 'rom', 'rm'] },
  { nr: 46, name: '1 Corinthiens', testament: 'NT', chapters: 16, aliases: ['1 corinthiens', '1corinthiens', '1 co', '1 cor', 'premier corinthiens', 'premiere corinthiens', 'un corinthiens', '1er corinthiens'] },
  { nr: 47, name: '2 Corinthiens', testament: 'NT', chapters: 13, aliases: ['2 corinthiens', '2corinthiens', '2 co', '2 cor', 'deuxieme corinthiens', 'deux corinthiens', 'second corinthiens', 'seconde corinthiens'] },
  { nr: 48, name: 'Galates', testament: 'NT', chapters: 6, aliases: ['galates', 'galate', 'gal', 'ga'] },
  { nr: 49, name: 'Éphésiens', testament: 'NT', chapters: 6, aliases: ['ephesiens', 'ephesien', 'eph', 'ep'] },
  { nr: 50, name: 'Philippiens', testament: 'NT', chapters: 4, aliases: ['philippiens', 'philippien', 'phil', 'ph'] },
  { nr: 51, name: 'Colossiens', testament: 'NT', chapters: 4, aliases: ['colossiens', 'colossien', 'col'] },
  { nr: 52, name: '1 Thessaloniciens', testament: 'NT', chapters: 5, aliases: ['1 thessaloniciens', '1thessaloniciens', '1 th', '1 thes', 'premier thessaloniciens', 'un thessaloniciens'] },
  { nr: 53, name: '2 Thessaloniciens', testament: 'NT', chapters: 3, aliases: ['2 thessaloniciens', '2thessaloniciens', '2 th', '2 thes', 'deuxieme thessaloniciens', 'deux thessaloniciens'] },
  { nr: 54, name: '1 Timothée', testament: 'NT', chapters: 6, aliases: ['1 timothee', '1timothee', '1 tm', '1 tim', 'premier timothee', 'un timothee'] },
  { nr: 55, name: '2 Timothée', testament: 'NT', chapters: 4, aliases: ['2 timothee', '2timothee', '2 tm', '2 tim', 'deuxieme timothee', 'deux timothee'] },
  { nr: 56, name: 'Tite', testament: 'NT', chapters: 3, aliases: ['tite', 'tt'] },
  { nr: 57, name: 'Philémon', testament: 'NT', chapters: 1, aliases: ['philemon', 'phm'] },
  { nr: 58, name: 'Hébreux', testament: 'NT', chapters: 13, aliases: ['hebreux', 'heb', 'he'] },
  { nr: 59, name: 'Jacques', testament: 'NT', chapters: 5, aliases: ['jacques', 'jac', 'jc'] },
  { nr: 60, name: '1 Pierre', testament: 'NT', chapters: 5, aliases: ['1 pierre', '1pierre', '1 p', '1 pi', 'premier pierre', 'premiere pierre', 'un pierre'] },
  { nr: 61, name: '2 Pierre', testament: 'NT', chapters: 3, aliases: ['2 pierre', '2pierre', '2 p', '2 pi', 'deuxieme pierre', 'deux pierre'] },
  { nr: 62, name: '1 Jean', testament: 'NT', chapters: 5, aliases: ['1 jean', '1jean', '1 jn', 'premier jean', 'premiere jean', 'premiere epitre de jean', 'un jean'] },
  { nr: 63, name: '2 Jean', testament: 'NT', chapters: 1, aliases: ['2 jean', '2jean', '2 jn', 'deuxieme jean', 'deux jean'] },
  { nr: 64, name: '3 Jean', testament: 'NT', chapters: 1, aliases: ['3 jean', '3jean', '3 jn', 'troisieme jean', 'trois jean'] },
  { nr: 65, name: 'Jude', testament: 'NT', chapters: 1, aliases: ['jude', 'jd'] },
  { nr: 66, name: 'Apocalypse', testament: 'NT', chapters: 22, aliases: ['apocalypse', 'apoc', 'ap'] },
];

export interface ParsedBibleRef {
  bookNr: number;
  bookName: string;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
  cueDetected: boolean;
  rawMatch: string;
}

function normalizeFr(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[-–—]/g, ' ')
    .replace(/[^a-z0-9:.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const FR_UNITS: Record<string, number> = {
  zero: 0,
  un: 1,
  une: 1,
  premier: 1,
  premiere: 1,
  deux: 2,
  deuxieme: 2,
  second: 2,
  seconde: 2,
  trois: 3,
  troisieme: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
};

const FR_TENS: Record<string, number> = {
  vingt: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
};

/**
 * Convert French spoken number phrases (e.g. "vingt trois", "soixante dix neuf", "cent dix neuf")
 * into digits so voice transcripts parse cleanly.
 */
function replaceFrenchNumberWords(norm: string): string {
  const tokens = norm.split(' ');
  const out: string[] = [];
  let i = 0;

  const parseNumAt = (idx: number): { value: number; consumed: number } | null => {
    const t = tokens[idx];
    if (!t) return null;

    if (/^\d+$/.test(t)) return { value: parseInt(t, 10), consumed: 1 };

    // "cent ..."
    if (t === 'cent' || t === 'cents') {
      const rest = parseNumAt(idx + 1);
      if (rest && rest.value < 100) {
        return { value: 100 + rest.value, consumed: 1 + rest.consumed };
      }
      return { value: 100, consumed: 1 };
    }

    // "quatre vingt ..."
    if (t === 'quatre' && (tokens[idx + 1] === 'vingt' || tokens[idx + 1] === 'vingts')) {
      const next = tokens[idx + 2];
      if (next && next in FR_UNITS && FR_UNITS[next] >= 1 && FR_UNITS[next] <= 16) {
        return { value: 80 + FR_UNITS[next], consumed: 3 };
      }
      if (next === 'dix' && tokens[idx + 3] && tokens[idx + 3] in FR_UNITS && FR_UNITS[tokens[idx + 3]] >= 7 && FR_UNITS[tokens[idx + 3]] <= 9) {
        return { value: 90 + FR_UNITS[tokens[idx + 3]], consumed: 4 };
      }
      return { value: 80, consumed: 2 };
    }

    // "soixante ...", "vingt ...", etc.
    if (t in FR_TENS) {
      const base = FR_TENS[t];
      let cur = idx + 1;
      if (tokens[cur] === 'et') cur += 1;
      const next = tokens[cur];
      if (next === 'dix' && (base === 60)) {
        const sub = tokens[cur + 1];
        if (sub && sub in FR_UNITS && FR_UNITS[sub] >= 7 && FR_UNITS[sub] <= 9) {
          return { value: 70 + FR_UNITS[sub], consumed: cur + 2 - idx };
        }
        return { value: 70, consumed: cur + 1 - idx };
      }
      if (next && next in FR_UNITS) {
        const val = FR_UNITS[next];
        if (base === 60 && val >= 11 && val <= 16) {
          return { value: 60 + val, consumed: cur + 1 - idx };
        }
        if (val >= 1 && val <= 9) {
          return { value: base + val, consumed: cur + 1 - idx };
        }
      }
      return { value: base, consumed: 1 };
    }

    // "dix sept / huit / neuf"
    if (t === 'dix') {
      const sub = tokens[idx + 1];
      if (sub && sub in FR_UNITS && FR_UNITS[sub] >= 7 && FR_UNITS[sub] <= 9) {
        return { value: 10 + FR_UNITS[sub], consumed: 2 };
      }
      return { value: 10, consumed: 1 };
    }

    if (t in FR_UNITS) {
      return { value: FR_UNITS[t], consumed: 1 };
    }

    return null;
  };

  while (i < tokens.length) {
    // Preserve numbered Bible book ordinals like "1 jean", "2 corinthiens"
    const parsed = parseNumAt(i);
    if (parsed) {
      out.push(String(parsed.value));
      i += parsed.consumed;
    } else {
      out.push(tokens[i]);
      i += 1;
    }
  }
  return out.join(' ');
}

const CUE_WORDS_RE =
  /\b(nous lisons|lisons|lire|lecture|bible|paroles? de dieu|ouvrez|livre de|evangile|epitre|chapitre|verset)\b/;

// Pre-build alias list sorted longest-first so "1 jean" matches before "jean"
const SORTED_ALIASES = BIBLE_BOOKS.flatMap((b) =>
  b.aliases.map((alias) => ({ book: b, alias: normalizeFr(alias) }))
).sort((a, b) => b.alias.length - a.alias.length);

/**
 * Parse either typed shorthand ("Jn 3:16", "Ps 23:1-4") or spoken French speech
 * ("nous lisons la bible dans jean chapitre trois verset seize").
 */
export function parseBibleReference(rawInput: string): ParsedBibleRef | null {
  const normalizedRaw = normalizeFr(rawInput);
  if (!normalizedRaw) return null;

  const cueDetected = CUE_WORDS_RE.test(normalizedRaw);
  const converted = replaceFrenchNumberWords(normalizedRaw);

  for (const { book, alias } of SORTED_ALIASES) {
    // Escape regex chars just in case
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|\\s)${escaped}\\s+(?:chapitre\\s+|ch\\s+|chap\\s+)?(\\d{1,3})(?:\\s*(?::|\\.|versets?|vers|v|au)\\s*(\\d{1,3})(?:\\s*(?:a|au|jusqu a|jusqu au|\\s)\\s*(\\d{1,3}))?)?`);
    const match = converted.match(re);
    if (!match) continue;

    const chapter = parseInt(match[1], 10);
    if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) {
      continue;
    }
    const verseStart = match[2] ? parseInt(match[2], 10) : 1;
    if (!Number.isInteger(verseStart) || verseStart < 1 || verseStart > 176) {
      continue;
    }
    let verseEnd: number | undefined;
    if (match[3]) {
      const candidateEnd = parseInt(match[3], 10);
      if (candidateEnd > verseStart && candidateEnd <= 176 && candidateEnd - verseStart <= 12) {
        verseEnd = candidateEnd;
      }
    }

    return {
      bookNr: book.nr,
      bookName: book.name,
      chapter,
      verseStart,
      verseEnd,
      cueDetected,
      rawMatch: match[0].trim(),
    };
  }

  return null;
}

export function getBibleBookByNr(nr: number): BibleBook {
  return BIBLE_BOOKS.find((b) => b.nr === nr) || BIBLE_BOOKS[42]; // Jean par défaut
}
