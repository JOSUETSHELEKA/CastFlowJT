export type HymnCollection = string;

export const DEFAULT_HYMN_COLLECTIONS: string[] = [
  'Tous',
  'Chants de Victoire',
  'Nyimbo za Mungu',
  'Nyimbo za Wokovu',
  'Classiques',
  'Personnel',
];

export const HYMN_COLLECTIONS: string[] = DEFAULT_HYMN_COLLECTIONS;

export interface HymnSlide {
  label: string;
  lines: string;
}

export interface Hymn {
  id: string;
  number: number;
  title: string;
  collection?: string;
  author?: string;
  slides: HymnSlide[];
  custom?: boolean;
}

export const DEFAULT_HYMNS: Hymn[] = [
  // === CHANTS DE VICTOIRE ===
  {
    id: 'cdv-1',
    number: 1,
    collection: 'Chants de Victoire',
    title: 'À Toi la gloire',
    author: 'Edmond Budry (CV)',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'À toi la gloire, ô Ressuscité !\nÀ toi la victoire pour l’éternité !\nBrillant de lumière, l’ange est descendu,\nIl roule la pierre du tombeau vaincu.',
      },
      {
        label: 'Refrain',
        lines:
          'À toi la gloire, ô Ressuscité !\nÀ toi la victoire pour l’éternité !',
      },
      {
        label: 'Couplet 2',
        lines:
          'Vois-le paraître : c’est lui, c’est Jésus,\nTon Sauveur, ton Maître, oh ! ne doute plus !\nSois dans l’allégresse, peuple du Seigneur,\nEt redis sans cesse que Christ est vainqueur !',
      },
      {
        label: 'Couplet 3',
        lines:
          'Craindrais-je encore ? Il vit à jamais,\nCelui que j’adore, le Prince de paix ;\nIl est ma victoire, mon puissant soutien,\nMa vie et ma gloire : non, je ne crains rien !',
      },
    ],
  },
  {
    id: 'cdv-2',
    number: 2,
    collection: 'Chants de Victoire',
    title: 'Quel ami fidèle et tendre',
    author: 'Joseph Scriven (CV)',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'Quel ami fidèle et tendre\nNous avons en Jésus-Christ,\nToujours prêt à nous entendre,\nÀ répondre à notre cri !',
      },
      {
        label: 'Couplet 1 (suite)',
        lines:
          'Il connaît nos défaillances,\nNos chutes de chaque jour ;\nSévère en ses exigences,\nIl est riche en son amour.',
      },
      {
        label: 'Couplet 2',
        lines:
          'Quel ami fidèle et tendre\nNous avons en Jésus-Christ,\nToujours prêt à nous défendre\nQuand nous presse l’ennemi !',
      },
      {
        label: 'Couplet 3',
        lines:
          'Quel ami fidèle et tendre\nNous avons en Jésus-Christ,\nToujours prêt à nous apprendre\nÀ vaincre en comptant sur lui !',
      },
    ],
  },
  {
    id: 'cdv-3',
    number: 3,
    collection: 'Chants de Victoire',
    title: 'Grand Dieu, nous te bénissons',
    author: 'Chants de Victoire',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'Grand Dieu, nous te bénissons,\nNous célébrons tes louanges ;\nÉternel, nous t’exaltons,\nDe concert avec les anges.',
      },
      {
        label: 'Couplet 2',
        lines:
          'Et, prosternés devant toi,\nNous t’adorons, ô Grand Roi !\nEt, prosternés devant toi,\nNous t’adorons, ô Grand Roi !',
      },
      {
        label: 'Couplet 3',
        lines:
          'Saint, saint, saint est l’Éternel,\nLe Seigneur, Dieu des armées !\nSon pouvoir est immortel ;\nSes œuvres partout semées\nFont éclater sa grandeur,\nSa majesté, sa splendeur.',
      },
    ],
  },
  {
    id: 'cdv-4',
    number: 4,
    collection: 'Chants de Victoire',
    title: 'Jésus, mon Sauveur, je te donne ma vie',
    author: 'Chants de Victoire',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'Entre tes mains j’abandonne\nTout ce que j’appelle mien.\nOh ! ne permets à personne,\nSeigneur, d’en reprendre rien !',
      },
      {
        label: 'Refrain',
        lines:
          'Oui, prends tout, Seigneur !\nOui, prends tout, Seigneur !\nEntre tes mains j’abandonne\nTout avec bonheur.',
      },
      {
        label: 'Couplet 2',
        lines:
          'Je n’ai pas peur de te suivre\nSur le chemin de la croix.\nC’est pour toi que je veux vivre,\nJe connais, j’aime ta voix.',
      },
    ],
  },
  {
    id: 'cdv-5',
    number: 5,
    collection: 'Chants de Victoire',
    title: 'Dieu tout-puissant (Quand mon cœur)',
    author: 'Carl Boberg (CV)',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'Dieu tout-puissant, quand mon cœur considère\nTout l’univers créé par ton pouvoir,\nLe ciel d’azur, les éclairs, le tonnerre,\nLe clair matin ou les ombres du soir,',
      },
      {
        label: 'Refrain',
        lines:
          'De tout mon être alors s’élève un chant :\nDieu tout-puissant, que tu es grand !\nDe tout mon être alors s’élève un chant :\nDieu tout-puissant, que tu es grand !',
      },
      {
        label: 'Couplet 2',
        lines:
          'Mais quand je songe, ô sublime mystère,\nQu’un Dieu si grand a pu penser à moi,\nQue son cher Fils est devenu mon frère,\nEt que je suis l’héritier du grand Roi,',
      },
    ],
  },
  {
    id: 'cdv-6',
    number: 6,
    collection: 'Chants de Victoire',
    title: 'Mon rédempteur est vivant',
    author: 'Chants de Victoire',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'Sur le mont du Calvaire,\nLà coule une fontaine\nOù le pécheur peut venir se laver.\nPar le sang de l’Agneau,\nMon âme est rachetée.',
      },
      {
        label: 'Refrain',
        lines:
          'Oui, je le sais, mon Rédempteur est vivant !\nIl vit pour moi, il règne à tout jamais !',
      },
    ],
  },

  // === NYIMBO ZA MUNGU (Swahili) ===
  {
    id: 'nzm-1',
    number: 1,
    collection: 'Nyimbo za Mungu',
    title: 'Mungu Wetu Ni Mwema',
    author: 'Nyimbo za Mungu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Mungu wetu ni mwema sana,\nFadhili zake zadumu milele.\nTwamsifu na kumwabudu,\nYeye ni Mfalme wa wafalme.',
      },
      {
        label: 'Kiitikio',
        lines:
          'Haleluya, haleluya, sifa kwa Bwana !\nMungu wetu ni mwema, milele na milele.',
      },
      {
        label: 'Ubeti 2',
        lines:
          'Upendo wake hautushindwi,\nNeema yake yatutosha leo.\nKatika shida na furaha,\nTwamtegemea Yesu Mwokozi.',
      },
    ],
  },
  {
    id: 'nzm-2',
    number: 2,
    collection: 'Nyimbo za Mungu',
    title: 'Bwana Mungu Nashangaa Kabisa',
    author: 'Nyimbo za Mungu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Bwana Mungu, nashangaa kabisa,\nNikitazama ulivyoumba vyote :\nNyota za mbingu, radi na dhoruba,\nUwezo wako umedhihirika.',
      },
      {
        label: 'Kiitikio',
        lines:
          'Roho yangu inakuimbia,\nJinsi ulivyo mkuu, Mungu wangu !\nRoho yangu inakuimbia,\nJinsi ulivyo mkuu !',
      },
      {
        label: 'Ubeti 2',
        lines:
          'Ninapowaza jinsi Mungu Baba\nAlivyomtuma Mwanawe wa pekee,\nKufa msalabani kwa ajili yangu,\nRoho yangu inajawa na sifa.',
      },
    ],
  },
  {
    id: 'nzm-3',
    number: 3,
    collection: 'Nyimbo za Mungu',
    title: 'Yesu Rafiki Mwaminifu',
    author: 'Nyimbo za Mungu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Yesu ni rafiki wetu,\nAtubeba mzigo wote ;\nNi bahati kubwa sana\nKumpelekea maombi.',
      },
      {
        label: 'Ubeti 2',
        lines:
          'Mara nyingi twapoteza\nAmani na furaha pia,\nKwa sababu hatumombi\nYesu atusaidie.',
      },
      {
        label: 'Ubeti 3',
        lines:
          'Je, tuna majaribu leo ?\nTusiogope, tumwombe ;\nYesu ni rafiki mwema,\nAtatupa ushindi.',
      },
    ],
  },
  {
    id: 'nzm-4',
    number: 4,
    collection: 'Nyimbo za Mungu',
    title: 'Mtakatifu, Mtakatifu, Mtakatifu',
    author: 'Nyimbo za Mungu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Mtakatifu, Mtakatifu, Mtakatifu !\nBwana Mungu Mwenyezi, twakuabudu.\nAsubuhi na jioni sifa zako\nZitaimbwa duniani na mbinguni.',
      },
      {
        label: 'Ubeti 2',
        lines:
          'Mtakatifu, Mtakatifu, Mtakatifu !\nMalaika wote wakusujudia.\nUlikuweko, upo na utakuwa\nMfalme wa milele, Bwana wa majeshi.',
      },
    ],
  },
  {
    id: 'nzm-5',
    number: 5,
    collection: 'Nyimbo za Mungu',
    title: 'Karibu Nawe, Mungu Wangu',
    author: 'Nyimbo za Mungu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Karibu nawe, Mungu wangu,\nKaribu nawe zaidi !\nHata ikiwa ni msalaba,\nBado nakuomba : karibu nawe.',
      },
      {
        label: 'Ubeti 2',
        lines:
          'Kama msafiri gizani,\nNikilala juu ya jiwe,\nKatika ndoto zangu zote,\nNakuomba : karibu nawe.',
      },
    ],
  },

  // === NYIMBO ZA WOKOVU (Swahili) ===
  {
    id: 'nzw-1',
    number: 1,
    collection: 'Nyimbo za Wokovu',
    title: 'Utukufu Kwa Mungu Mkuu',
    author: 'Nyimbo za Wokovu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Utukufu kwa Mungu, utukufu kwake !\nAlipenda ulimwengu, akamtoa Yesu.\nYesu alikufa kwa ajili yetu,\nAkatufungulia mlango wa uzima.',
      },
      {
        label: 'Kiitikio',
        lines:
          'Msifuni Bwana, msifuni Bwana !\nDunia yote isikie sauti yake.\nNjooni kwa Baba kupitia Yesu,\nMpeni utukufu, mambo makuu ametenda.',
      },
      {
        label: 'Ubeti 2',
        lines:
          'Wokovu kamili kwa damu ya Kristo,\nAhadi ya Mungu kwa kila aaminiye.\nMwenye dhambi akitubu leo,\nAtapokea msamaha na amani.',
      },
    ],
  },
  {
    id: 'nzw-2',
    number: 2,
    collection: 'Nyimbo za Wokovu',
    title: 'Neema Ya Ajabu (Amazing Grace)',
    author: 'Nyimbo za Wokovu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Neema ya ajabu, tamu sana,\nIliyoniokoa mimi mnyonge.\nNilikuwa nimepotea, sasa nimepatikana ;\nNilikuwa kipofu, sasa naona.',
      },
      {
        label: 'Ubeti 2',
        lines:
          'Neema ilifundisha moyo wangu\nKumwogopa Mungu na kumwamini.\nJinsi neema ilivyoonekana\nSaa ile nilipoamini.',
      },
      {
        label: 'Ubeti 3',
        lines:
          'Kupitia hatari na taabu nyingi,\nNeema imenileta salama mpaka leo ;\nNdiyo itakayoniongoza\nMpaka nyumbani mbinguni.',
      },
    ],
  },
  {
    id: 'nzw-3',
    number: 3,
    collection: 'Nyimbo za Wokovu',
    title: 'Nimesamehewa Kwa Damu Ya Yesu',
    author: 'Nyimbo za Wokovu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Sina kitu cha kutoa, ila imani yangu,\nKwa damu ya Mwokozi nimeoshwa.\nDhambi zangu zote zimefutwa,\nNa moyo wangu umejaa furaha.',
      },
      {
        label: 'Kiitikio',
        lines:
          'Nimesamehewa, nimekombolewa !\nDamu ya Yesu inanitakasa.\nNitasimama na kuimba sifa zake,\nYesu ni Mwokozi wangu wa kweli.',
      },
    ],
  },
  {
    id: 'nzw-4',
    number: 4,
    collection: 'Nyimbo za Wokovu',
    title: 'Njooni Kwa Yesu Leo',
    author: 'Nyimbo za Wokovu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Sikia sauti ya Yesu inakuita :\nNjoo kwangu, ewe uliyechoka.\nNitakupumzisha na kukupa amani,\nWokovu ni bure kwa kila mmoja.',
      },
      {
        label: 'Kiitikio',
        lines:
          'Njoo leo, usikawie !\nYesu anakupenda, anakuita.\nFungua moyo wako apate kuingia,\nUwe mwana wa Mungu milele.',
      },
    ],
  },
  {
    id: 'nzw-5',
    number: 5,
    collection: 'Nyimbo za Wokovu',
    title: 'Ninaimba Wimbo Wa Ushindi',
    author: 'Nyimbo za Wokovu',
    slides: [
      {
        label: 'Ubeti 1',
        lines:
          'Katika Kristo nimepata ushindi,\nGiza limekwisha, nuru imefika.\nAdui hana nguvu tena juu yangu,\nKwa maana Yesu yu pamoja nami.',
      },
      {
        label: 'Kiitikio',
        lines:
          'Ushindi, ushindi katika Yesu !\nMilele na milele ninashangilia.\nMsalaba wake ni nguvu yangu,\nNinaimba wimbo wa wokovu.',
      },
    ],
  },

  // === CLASSIQUES ===
  {
    id: 'hymn-4',
    number: 1,
    collection: 'Classiques',
    title: 'Mon Dieu, plus près de Toi',
    author: 'Sarah F. Adams (trad. fr.)',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'Mon Dieu, plus près de toi,\nPlus près de toi !\nC’est le mot de ma foi :\nPlus près de toi !',
      },
      {
        label: 'Couplet 2',
        lines:
          'Plus près de toi, Seigneur,\nPlus près de toi !\nTiens-moi dans ma douleur\nTout près de toi !',
      },
    ],
  },
  {
    id: 'hymn-5',
    number: 2,
    collection: 'Classiques',
    title: 'Béni soit le lien',
    author: 'John Fawcett (trad. fr.)',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'Béni soit le lien\nQui nous unit en Christ,\nLe saint amour, le doux soutien\nDu peuple qu’il bénit.',
      },
      {
        label: 'Couplet 2',
        lines:
          'Au trône paternel\nNous présentons nos vœux ;\nUn même espoir, un même autel,\nUn seul cœur sous les cieux.',
      },
    ],
  },
];

export const HYMNS_STORAGE_KEY = 'castflow-hymns-v1';

export function loadHymns(): Hymn[] {
  try {
    const raw = localStorage.getItem(HYMNS_STORAGE_KEY);
    if (!raw) return DEFAULT_HYMNS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_HYMNS;
    // Merge newly bundled default collections without losing user's custom songs
    const byId = new Map<string, Hymn>();
    for (const d of DEFAULT_HYMNS) byId.set(d.id, d);
    for (const item of parsed as Hymn[]) {
      if (item && item.id) {
        const existingDefault = byId.get(item.id);
        byId.set(item.id, existingDefault ? { ...existingDefault, ...item, collection: item.collection || existingDefault.collection } : item);
      }
    }
    return Array.from(byId.values());
  } catch {
    return DEFAULT_HYMNS;
  }
}

export function saveHymns(hymns: Hymn[]): void {
  try {
    const serialized = JSON.stringify(hymns);
    // Large imported hymnbooks (hundreds/thousands of songs) live in IndexedDB without the 5MB localStorage cap.
    if (serialized.length > 2_000_000) return;
    localStorage.setItem(HYMNS_STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota errors; IndexedDB retains the full library
  }
}
