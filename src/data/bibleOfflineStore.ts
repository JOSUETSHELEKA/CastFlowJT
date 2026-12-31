import { BibleVerseEntry } from './bibleVersions';

export interface OfflineBibleChapter {
  translation: string;
  bookNr: number;
  bookName: string;
  chapter: number;
  verses: BibleVerseEntry[];
}

export interface OfflineVersionMeta {
  slug: string;
  name: string;
  chaptersCount: number;
  complete: boolean;
  downloadedAt: number;
}

const DB_NAME = 'castflow-bible-db';
const DB_VERSION = 1;
const STORE_CHAPTERS = 'chapters';
const STORE_META = 'versions_meta';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openBibleDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CHAPTERS)) {
          db.createObjectStore(STORE_CHAPTERS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'slug' });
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

// Built-in starter offline pack so Bible projection works immediately with zero internet
const OFFLINE_STARTER_CHAPTERS: Record<string, OfflineBibleChapter> = {
  'ls1910:43:3': {
    translation: 'Louis Segond (1910)',
    bookNr: 43,
    bookName: 'Jean',
    chapter: 3,
    verses: [
      { verse: 1, text: 'Mais il y eut un homme d’entre les pharisiens, nommé Nicodème, un chef des Juifs,' },
      { verse: 2, text: 'qui vint, lui, auprès de Jésus, de nuit, et lui dit : Rabbi, nous savons que tu es un docteur venu de Dieu ; car personne ne peut faire ces miracles que tu fais, si Dieu n’est avec lui.' },
      { verse: 3, text: 'Jésus lui répondit : En vérité, en vérité, je te le dis, si un homme ne naît de nouveau, il ne peut voir le royaume de Dieu.' },
      { verse: 16, text: 'Car Dieu a tant aimé le monde qu’il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu’il ait la vie éternelle.' },
      { verse: 17, text: 'Dieu, en effet, n’a pas envoyé son Fils dans le monde pour qu’il juge le monde, mais pour que le monde soit sauvé par lui.' },
      { verse: 18, text: 'Celui qui croit en lui n’est point jugé ; mais celui qui ne croit pas est déjà jugé, parce qu’il n’a pas cru au nom du Fils unique de Dieu.' },
    ],
  },
  'ls1910:19:23': {
    translation: 'Louis Segond (1910)',
    bookNr: 19,
    bookName: 'Psaumes',
    chapter: 23,
    verses: [
      { verse: 1, text: 'Cantique de David. L’Éternel est mon berger : je ne manquerai de rien.' },
      { verse: 2, text: 'Il me fait reposer dans de verts pâturages, Il me dirige près des eaux paisibles.' },
      { verse: 3, text: 'Il restaure mon âme, Il me conduit dans les sentiers de la justice, à cause de son nom.' },
      { verse: 4, text: 'Quand je marche dans la vallée de l’ombre de la mort, je ne crains aucun mal, car tu es avec moi : ta houlette et ton bâton me rassurent.' },
      { verse: 5, text: 'Tu dresses devant moi une table, en face de mes adversaires ; tu oins d’huile ma tête, et ma coupe déborde.' },
      { verse: 6, text: 'Oui, le bonheur et la grâce m’accompagneront tous les jours de ma vie, et j’habiterai dans la maison de l’Éternel jusqu’à la fin de mes jours.' },
    ],
  },
  'ls1910:19:91': {
    translation: 'Louis Segond (1910)',
    bookNr: 19,
    bookName: 'Psaumes',
    chapter: 91,
    verses: [
      { verse: 1, text: 'Celui qui demeure sous l’abri du Très-Haut repose à l’ombre du Tout-Puissant.' },
      { verse: 2, text: 'Je dis à l’Éternel : Mon refuge et ma forteresse, mon Dieu en qui je me confie !' },
      { verse: 4, text: 'Il te couvrira de ses plumes, et tu trouveras un refuge sous ses ailes ; sa fidélité est un bouclier et une cuirasse.' },
      { verse: 5, text: 'Tu ne craindras ni les terreurs de la nuit, ni la flèche qui vole de jour.' },
      { verse: 11, text: 'Car il ordonnera à ses anges de te garder dans toutes tes voies.' },
      { verse: 14, text: 'Puisqu’il m’aime, je le délivrerai ; je le protégerai, puisqu’il connaît mon nom.' },
      { verse: 15, text: 'Il m’invoquera, et je lui répondrai ; je serai avec lui dans la détresse, je le délivrerai et je le glorifierai.' },
    ],
  },
  'ls1910:1:1': {
    translation: 'Louis Segond (1910)',
    bookNr: 1,
    bookName: 'Genèse',
    chapter: 1,
    verses: [
      { verse: 1, text: 'Au commencement, Dieu créa les cieux et la terre.' },
      { verse: 2, text: 'La terre était informe et vide ; il y avait des ténèbres à la surface de l’abîme, et l’esprit de Dieu se mouvait au-dessus des eaux.' },
      { verse: 3, text: 'Dieu dit : Que la lumière soit ! Et la lumière fut.' },
      { verse: 4, text: 'Dieu vit que la lumière était bonne ; et Dieu sépara la lumière d’avec les ténèbres.' },
      { verse: 5, text: 'Dieu appela la lumière jour, et il appela les ténèbres nuit. Ainsi, il y eut un soir, et il y eut un matin : ce fut le premier jour.' },
    ],
  },
  'ls1910:43:1': {
    translation: 'Louis Segond (1910)',
    bookNr: 43,
    bookName: 'Jean',
    chapter: 1,
    verses: [
      { verse: 1, text: 'Au commencement était la Parole, et la Parole était avec Dieu, et la Parole était Dieu.' },
      { verse: 2, text: 'Elle était au commencement avec Dieu.' },
      { verse: 3, text: 'Toutes choses ont été faites par elle, et rien de ce qui a été fait n’a été fait sans elle.' },
      { verse: 4, text: 'En elle était la vie, et la vie était la lumière des hommes.' },
      { verse: 5, text: 'La lumière luit dans les ténèbres, et les ténèbres ne l’ont point reçue.' },
      { verse: 12, text: 'Mais à tous ceux qui l’ont reçue, à ceux qui croient en son nom, elle a donné le pouvoir de devenir enfants de Dieu.' },
      { verse: 14, text: 'Et la parole a été faite chair, et elle a habité parmi nous, pleine de grâce et de vérité ; et nous avons contemplé sa gloire.' },
    ],
  },
  'ls1910:45:8': {
    translation: 'Louis Segond (1910)',
    bookNr: 45,
    bookName: 'Romains',
    chapter: 8,
    verses: [
      { verse: 1, text: 'Il n’y a donc maintenant aucune condamnation pour ceux qui sont en Jésus-Christ.' },
      { verse: 28, text: 'Nous savons, du reste, que toutes choses concourent au bien de ceux qui aiment Dieu, de ceux qui sont appelés selon son dessein.' },
      { verse: 31, text: 'Que dirons-nous donc à l’égard de ces choses ? Si Dieu est pour nous, qui sera contre nous ?' },
      { verse: 37, text: 'Mais dans toutes ces choses nous sommes plus que vainqueurs par celui qui nous a aimés.' },
      { verse: 38, text: 'Car j’ai l’assurance que ni la mort ni la vie, ni les anges ni les dominations, ni les choses présentes ni les choses à venir, ni les puissances,' },
      { verse: 39, text: 'ni la hauteur ni la profondeur, ni aucune autre créature ne pourra nous séparer de l’amour de Dieu manifesté en Jésus-Christ notre Seigneur.' },
    ],
  },
  'ls1910:46:13': {
    translation: 'Louis Segond (1910)',
    bookNr: 46,
    bookName: '1 Corinthiens',
    chapter: 13,
    verses: [
      { verse: 4, text: 'La charité est patiente, elle est pleine de bonté ; la charité n’est point envieuse ; la charité ne se vante point, elle ne s’enfle point d’orgueil.' },
      { verse: 7, text: 'Elle excuse tout, elle croit tout, elle espère tout, elle supporte tout.' },
      { verse: 8, text: 'La charité ne périt jamais.' },
      { verse: 13, text: 'Maintenant donc ces trois choses demeurent : la foi, l’espérance, la charité ; mais la plus grande de ces choses, c’est la charité.' },
    ],
  },
  'kjv:43:3': {
    translation: 'King James Version',
    bookNr: 43,
    bookName: 'John',
    chapter: 3,
    verses: [
      { verse: 16, text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
      { verse: 17, text: 'For God sent not his Son into the world to condemn the world; but that the world through him might be saved.' },
    ],
  },
  'kjv:19:23': {
    translation: 'King James Version',
    bookNr: 19,
    bookName: 'Psalms',
    chapter: 23,
    verses: [
      { verse: 1, text: 'The LORD is my shepherd; I shall not want.' },
      { verse: 2, text: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.' },
      { verse: 3, text: 'He restoreth my soul: he leadeth me in the paths of righteousness for his name’s sake.' },
      { verse: 4, text: 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me; thy rod and thy staff they comfort me.' },
      { verse: 6, text: 'Surely goodness and mercy shall follow me all the days of my life: and I will dwell in the house of the LORD for ever.' },
    ],
  },
  'martin:43:3': {
    translation: 'David Martin (1744)',
    bookNr: 43,
    bookName: 'Jean',
    chapter: 3,
    verses: [
      { verse: 16, text: 'Car Dieu a tellement aimé le monde, qu’il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu’il ait la vie éternelle.' },
      { verse: 17, text: 'Car Dieu n’a point envoyé son Fils au monde pour condamner le monde, mais afin que le monde soit sauvé par lui.' },
    ],
  },
  'ostervald:43:3': {
    translation: 'Ostervald (1996)',
    bookNr: 43,
    bookName: 'Jean',
    chapter: 3,
    verses: [
      { verse: 16, text: 'Car Dieu a tant aimé le monde, qu’il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu’il ait la vie éternelle.' },
      { verse: 17, text: 'Car Dieu n’a point envoyé son Fils dans le monde pour condamner le monde, mais afin que le monde soit sauvé par lui.' },
    ],
  },
  'darby:43:3': {
    translation: 'J.N. Darby (Français)',
    bookNr: 43,
    bookName: 'Jean',
    chapter: 3,
    verses: [
      { verse: 16, text: 'Car Dieu a tant aimé le monde, qu’il a donné son Fils unique, afin que quiconque croit en lui ne périsse pas, mais qu’il ait la vie éternelle.' },
      { verse: 17, text: 'Car Dieu n’a pas envoyé son Fils dans le monde afin qu’il juge le monde, mais afin que le monde soit sauvé par lui.' },
    ],
  },
  'swahili:43:3': {
    translation: 'Swahili Union Version (Biblia)',
    bookNr: 43,
    bookName: 'Yohana',
    chapter: 3,
    verses: [
      { verse: 16, text: 'Kwa maana jinsi hii Mungu aliupenda ulimwengu, hata akamtoa Mwanawe pekee, ili kila mtu amwaminiye asipotee, bali awe na uzima wa milele.' },
      { verse: 17, text: 'Maana Mungu hakumtuma Mwana ulimwenguni ili auhukumu ulimwengu, bali ulimwengu uokolewe katika yeye.' },
    ],
  },
  'swahili:19:23': {
    translation: 'Swahili Union Version (Biblia)',
    bookNr: 19,
    bookName: 'Zaburi',
    chapter: 23,
    verses: [
      { verse: 1, text: 'Bwana ndiye mchungaji wangu, sitapungukiwa na kitu.' },
      { verse: 2, text: 'Katika malisho ya majani mabichi hunilaza, kando ya maji ya utulivu huniongoza.' },
      { verse: 3, text: 'Hunihuisha nafsi yangu; na kuniongoza katika njia za haki kwa ajili ya jina lake.' },
      { verse: 4, text: 'Naam, nijapopita kati ya bonde la uvuli wa mauti, sitaogopa mabaya; kwa maana wewe upo pamoja nami.' },
      { verse: 6, text: 'Hakika wema na fadhili zitanifuata siku zote za maisha yangu; nami nitakaa nyumbani mwa Bwana milele.' },
    ],
  },
  'valera:43:3': {
    translation: 'Reina-Valera (1909)',
    bookNr: 43,
    bookName: 'Juan',
    chapter: 3,
    verses: [
      { verse: 16, text: 'Porque de tal manera amó Dios al mundo, que ha dado á su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.' },
    ],
  },
  'almeida:43:3': {
    translation: 'Almeida Atualizada',
    bookNr: 43,
    bookName: 'João',
    chapter: 3,
    verses: [
      { verse: 16, text: 'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito, para que todo aquele que nele crê não pereça, mas tenha a vida eterna.' },
    ],
  },
};

export function getStarterChapter(
  slug: string,
  bookNr: number,
  chapter: number
): OfflineBibleChapter | null {
  return OFFLINE_STARTER_CHAPTERS[`${slug}:${bookNr}:${chapter}`] || null;
}

export async function getOfflineChapter(
  slug: string,
  bookNr: number,
  chapter: number
): Promise<OfflineBibleChapter | null> {
  const key = `${slug}:${bookNr}:${chapter}`;
  const db = await openBibleDb();
  if (!db) return getStarterChapter(slug, bookNr, chapter);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTERS, 'readonly');
      const req = tx.objectStore(STORE_CHAPTERS).get(key);
      req.onsuccess = () => {
        const res = req.result as { data?: OfflineBibleChapter } | undefined;
        resolve(res?.data || getStarterChapter(slug, bookNr, chapter));
      };
      req.onerror = () => resolve(getStarterChapter(slug, bookNr, chapter));
    } catch {
      resolve(getStarterChapter(slug, bookNr, chapter));
    }
  });
}

export async function saveOfflineChapter(
  slug: string,
  data: OfflineBibleChapter
): Promise<void> {
  const db = await openBibleDb();
  if (!db) return;
  const key = `${slug}:${data.bookNr}:${data.chapter}`;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTERS, 'readwrite');
      tx.objectStore(STORE_CHAPTERS).put({ key, slug, data });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getAllOfflineVersionMeta(): Promise<Record<string, OfflineVersionMeta>> {
  const db = await openBibleDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => {
        const map: Record<string, OfflineVersionMeta> = {};
        const rows = (req.result || []) as OfflineVersionMeta[];
        for (const r of rows) {
          if (r?.slug) map[r.slug] = r;
        }
        resolve(map);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function saveOfflineVersionMeta(meta: OfflineVersionMeta): Promise<void> {
  const db = await openBibleDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put(meta);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteOfflineVersion(slug: string): Promise<void> {
  const db = await openBibleDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_CHAPTERS, STORE_META], 'readwrite');
      tx.objectStore(STORE_META).delete(slug);
      const chStore = tx.objectStore(STORE_CHAPTERS);
      const req = chStore.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const val = cursor.value as { slug?: string };
        if (val?.slug === slug) {
          cursor.delete();
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Downloads an entire Bible translation into IndexedDB so all 66 books work
 * 100% offline. Uses backend proxy first (avoids CORS), then direct getbible API.
 */
export async function downloadBibleVersionOffline(
  slug: string,
  fallbackName: string,
  onProgress?: (pct: number, label: string) => void
): Promise<OfflineVersionMeta> {
  onProgress?.(10, `Téléchargement de ${fallbackName}…`);
  let raw: {
    translation?: string;
    books?: Array<{
      nr?: number;
      name?: string;
      chapters?: Array<{
        chapter?: number;
        verses?: Array<{ verse?: number; text?: string }>;
      }>;
    }>;
  } | null = null;

  const urls = [
    `/api/bible/full/${encodeURIComponent(slug)}`,
    `https://api.getbible.net/v2/${encodeURIComponent(slug)}.json`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        raw = await res.json();
        break;
      }
    } catch {
      // try next url
    }
  }

  if (!raw || !Array.isArray(raw.books) || raw.books.length === 0) {
    throw new Error(
      `Impossible de télécharger « ${fallbackName} ». Vérifiez votre connexion Internet.`
    );
  }

  const db = await openBibleDb();
  if (!db) {
    throw new Error('Stockage hors ligne (IndexedDB) indisponible sur ce navigateur.');
  }

  const translationName = raw.translation || fallbackName;
  const rows: Array<{ key: string; slug: string; data: OfflineBibleChapter }> = [];

  for (const book of raw.books) {
    const bookNr = Number(book.nr);
    const bookName = String(book.name || '');
    if (!Number.isInteger(bookNr) || !Array.isArray(book.chapters)) continue;
    for (const ch of book.chapters) {
      const chNum = Number(ch.chapter);
      if (!Number.isInteger(chNum) || !Array.isArray(ch.verses)) continue;
      const verses = ch.verses
        .filter((v) => typeof v.verse === 'number' && typeof v.text === 'string')
        .map((v) => ({
          verse: v.verse as number,
          text: (v.text as string).replace(/\s+/g, ' ').trim(),
        }));
      if (verses.length > 0) {
        rows.push({
          key: `${slug}:${bookNr}:${chNum}`,
          slug,
          data: {
            translation: translationName,
            bookNr,
            bookName,
            chapter: chNum,
            verses,
          },
        });
      }
    }
  }

  onProgress?.(45, `Enregistrement hors ligne (${rows.length} chapitres)…`);

  // Write in batches so the UI stays smooth and responsive
  const BATCH_SIZE = 120;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHAPTERS, 'readwrite');
      const store = tx.objectStore(STORE_CHAPTERS);
      for (const item of chunk) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Erreur IndexedDB'));
    });
    const pct = 45 + Math.round(((i + chunk.length) / Math.max(1, rows.length)) * 55);
    onProgress?.(Math.min(100, pct), `Stockage hors ligne… ${Math.min(100, pct)}%`);
  }

  const meta: OfflineVersionMeta = {
    slug,
    name: translationName,
    chaptersCount: rows.length,
    complete: rows.length >= 1000,
    downloadedAt: Date.now(),
  };
  await saveOfflineVersionMeta(meta);
  onProgress?.(100, `${translationName} prête hors ligne !`);
  return meta;
}
