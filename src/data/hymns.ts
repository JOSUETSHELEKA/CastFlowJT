export interface HymnSlide {
  label: string;
  lines: string;
}

export interface Hymn {
  id: string;
  number: number;
  title: string;
  author?: string;
  slides: HymnSlide[];
  custom?: boolean;
}

export const DEFAULT_HYMNS: Hymn[] = [
  {
    id: 'hymn-1',
    number: 1,
    title: 'À Toi la gloire',
    author: 'Edmond Budry',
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
    id: 'hymn-2',
    number: 2,
    title: 'Quel ami fidèle et tendre',
    author: 'Joseph Scriven (trad. fr.)',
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
        label: 'Couplet 2 (suite)',
        lines:
          'Il nous suit dans la mêlée,\nNous entoure de ses bras,\nEt c’est lui qui tient l’épée\nQui décide des combats.',
      },
      {
        label: 'Couplet 3',
        lines:
          'Quel ami fidèle et tendre\nNous avons en Jésus-Christ,\nToujours prêt à nous apprendre\nÀ vaincre en comptant sur lui !',
      },
    ],
  },
  {
    id: 'hymn-3',
    number: 3,
    title: 'Grand Dieu, nous te bénissons',
    author: 'Trad. française',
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
    id: 'hymn-4',
    number: 4,
    title: 'Mon Dieu, plus près de Toi',
    author: 'Sarah F. Adams (trad. fr.)',
    slides: [
      {
        label: 'Couplet 1',
        lines:
          'Mon Dieu, plus près de toi,\nPlus près de toi !\nC’est le mot de ma foi :\nPlus près de toi !',
      },
      {
        label: 'Couplet 1 (suite)',
        lines:
          'Dans le jour où l’épreuve\nDéborde comme un fleuve,\nGarde-moi près de toi,\nPlus près de toi.',
      },
      {
        label: 'Couplet 2',
        lines:
          'Plus près de toi, Seigneur,\nPlus près de toi !\nTiens-moi dans ma douleur\nTout près de toi !',
      },
      {
        label: 'Couplet 2 (suite)',
        lines:
          'Alors que la souffrance\nFait son œuvre en silence,\nToujours plus près de toi,\nSeigneur, tiens-moi !',
      },
    ],
  },
  {
    id: 'hymn-5',
    number: 5,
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
      {
        label: 'Couplet 3',
        lines:
          'Nous partageons nos deuils,\nNos travaux, nos combats ;\nEt nous versons sur nos écueils\nLes pleurs d’un doux espoir.',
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
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_HYMNS;
  } catch {
    return DEFAULT_HYMNS;
  }
}

export function saveHymns(hymns: Hymn[]): void {
  try {
    localStorage.setItem(HYMNS_STORAGE_KEY, JSON.stringify(hymns));
  } catch {
    // ignore storage quota errors
  }
}
