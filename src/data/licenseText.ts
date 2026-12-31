export const LICENSE_VERSION = '1.0.0';
export const LICENSE_UPDATED_AT = '22 décembre 2026';
export const CONTACT_EMAIL = 'josuetsheleka@gmail.com';
export const LICENSE_STORAGE_KEY = 'castflow-license-accepted-v1';

export interface LicenseSection {
  title: string;
  body: string;
}

export const LICENSE_SECTIONS: LicenseSection[] = [
  {
    title: '1. Octroi de licence',
    body: 'Sous réserve du respect du présent contrat, l’Éditeur accorde à l’utilisateur une licence non exclusive, non transférable et révocable permettant d’installer et d’utiliser JT STUDIO 2026 sur Windows, Android, iOS et Web à des fins personnelles, associatives, éducatives ou professionnelles de diffusion audio/vidéo en direct.',
  },
  {
    title: '2. Propriété intellectuelle',
    body: 'Le logiciel JT STUDIO 2026, son interface, son code source, ses icônes et sa documentation restent la propriété exclusive de l’Éditeur. Aucun droit de propriété intellectuelle n’est transféré à l’utilisateur.',
  },
  {
    title: '3. Restrictions d’utilisation',
    body: 'Il est interdit de supprimer les mentions de licence, de revendre ou sous-licencier des copies modifiées sans accord écrit préalable, de contourner les mécanismes de sécurité ou d’utiliser l’application à des fins illicites ou portant atteinte aux droits de tiers.',
  },
  {
    title: '4. Responsabilité des contenus diffusés',
    body: 'L’utilisateur est seul responsable des vidéos, musiques (MP3), images, diapositives PowerPoint, textes et flux diffusés ou enregistrés via JT STUDIO 2026. Il garantit disposer des droits d’auteur, droits voisins et autorisations de droit à l’image nécessaires.',
  },
  {
    title: '5. Caméras mobiles & confidentialité',
    body: 'Les téléphones utilisés comme caméras se connectent sans adresse e-mail ni création de compte. Les scènes, préférences et clés RTMP sont stockées localement sur l’appareil. Les fichiers médias locaux sont traités sur l’appareil de l’utilisateur.',
  },
  {
    title: '6. Plateformes et relais tiers',
    body: 'La diffusion vers YouTube, Facebook, Twitch, TikTok, Kick, X ou des serveurs relais RTMP/WebSocket dépend des conditions d’utilisation et de la disponibilité de ces services tiers.',
  },
  {
    title: '7. Absence de garantie',
    body: 'JT STUDIO 2026 est fourni « en l’état », sans garantie expresse ou implicite d’absence d’interruption ou de perte de données. L’Éditeur ne peut être tenu responsable des dommages indirects liés à l’usage du logiciel.',
  },
  {
    title: '8. Résiliation',
    body: 'La licence prend fin automatiquement en cas de non-respect substantiel des présentes clauses. L’utilisateur doit alors cesser d’utiliser l’application et supprimer les copies installées.',
  },
];

export const LICENSE_PLAIN_TEXT = [
  `CONTRAT DE LICENCE UTILISATEUR FINAL (CLUF) — CASTFLOWJT`,
  `Version : ${LICENSE_VERSION}`,
  `Dernière mise à jour : ${LICENSE_UPDATED_AT}`,
  `Éditeur : [Nom de votre organisation / éditeur]`,
  `Contact : ${CONTACT_EMAIL}`,
  ``,
  ...LICENSE_SECTIONS.flatMap((s) => [s.title, s.body, '']),
  `Remarque : remplacez les mentions entre crochets par vos coordonnées légales avant publication sur Google Play, App Store ou Microsoft Store.`,
].join('\n');

export interface SavedLicenseAcceptance {
  version: string;
  acceptedAt: string;
}

export function loadLicenseAcceptance(): SavedLicenseAcceptance | null {
  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLicenseAcceptance;
    if (parsed && parsed.version && parsed.acceptedAt) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveLicenseAcceptance(): SavedLicenseAcceptance {
  const record: SavedLicenseAcceptance = {
    version: LICENSE_VERSION,
    acceptedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
  return record;
}
